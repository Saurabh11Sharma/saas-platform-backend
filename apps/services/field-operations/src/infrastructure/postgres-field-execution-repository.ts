import {
  AssetServiceHistoryEntry,
  FieldExecutionRepository,
  WorkOrder,
  WorkOrderChecklist,
  WorkOrderEvidence,
  WorkOrderLabourEntry,
  WorkOrderStatus,
  WorkOrderVerification,
} from '@saas/field-operations-domain';
import postgres = require('postgres');

interface ChecklistRow {
  id: string;
  tenant_id: string;
  work_order_id: string;
  checklist_code: string;
  template_version: number;
  title: string;
  status: 'open' | 'submitted';
  submitted_at: Date | null;
  version: number;
  created_at: Date;
}

interface ChecklistItemRow {
  item_code: string;
  description: string;
  required: boolean;
  position: number;
  result: 'pending' | 'pass' | 'fail' | 'not_applicable';
  notes: string | null;
  answered_at: Date | null;
}

interface LabourRow {
  id: string;
  tenant_id: string;
  work_order_id: string;
  technician_id: string;
  started_at: Date;
  ended_at: Date;
  break_minutes: number;
  notes: string | null;
  created_at: Date;
}

interface EvidenceRow {
  id: string;
  tenant_id: string;
  work_order_id: string;
  technician_id: string;
  evidence_type: 'before_photo' | 'after_photo' | 'document' | 'checklist_photo' | 'customer_signature';
  storage_key: string;
  media_type: string;
  byte_size: number | string;
  sha256: string;
  captured_at: Date;
  uploaded_at: Date;
  caption: string | null;
}

interface VerificationRow {
  id: string;
  tenant_id: string;
  work_order_id: string;
  decision: 'approved' | 'rework';
  verified_by: string;
  notes: string;
  verified_at: Date;
}

interface AssetServiceHistoryRow {
  id: string;
  tenant_id: string;
  asset_id: string;
  work_order_id: string;
  verification_id: string;
  summary: string;
  completed_at: Date;
}

const checklistColumns =
  'id::text AS id, tenant_id, work_order_id::text AS work_order_id, checklist_code, template_version, title, status, submitted_at, version, created_at';
const labourColumns =
  'id::text AS id, tenant_id, work_order_id::text AS work_order_id, technician_id::text AS technician_id, started_at, ended_at, break_minutes, notes, created_at';
const evidenceColumns =
  'id::text AS id, tenant_id, work_order_id::text AS work_order_id, technician_id::text AS technician_id, evidence_type, storage_key, media_type, byte_size, sha256, captured_at, uploaded_at, caption';
const verificationColumns =
  'id::text AS id, tenant_id, work_order_id::text AS work_order_id, decision, verified_by, notes, verified_at';
const historyColumns =
  'id::text AS id, tenant_id, asset_id::text AS asset_id, work_order_id::text AS work_order_id, verification_id::text AS verification_id, summary, completed_at';

function requireTenantScope(tenantId: string, entityTenantId?: string): string {
  const scope = tenantId.trim();
  if (!scope || (entityTenantId !== undefined && scope !== entityTenantId)) {
    throw new Error('Field execution persistence requires a matching tenant scope');
  }
  return scope;
}

function mapChecklist(row: ChecklistRow, items: ChecklistItemRow[]): WorkOrderChecklist {
  return WorkOrderChecklist.create({
    id: row.id,
    tenantId: row.tenant_id,
    workOrderId: row.work_order_id,
    checklistCode: row.checklist_code,
    templateVersion: row.template_version,
    title: row.title,
    status: row.status,
    submittedAt: row.submitted_at ?? undefined,
    version: row.version,
    createdAt: row.created_at,
    items: items.map((item) => ({
      code: item.item_code,
      description: item.description,
      required: item.required,
      position: item.position,
      result: item.result,
      notes: item.notes ?? undefined,
      answeredAt: item.answered_at ?? undefined,
    })),
  });
}

function mapLabour(row: LabourRow): WorkOrderLabourEntry {
  return WorkOrderLabourEntry.create({
    id: row.id,
    tenantId: row.tenant_id,
    workOrderId: row.work_order_id,
    technicianId: row.technician_id,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    breakMinutes: row.break_minutes,
    notes: row.notes ?? undefined,
    createdAt: row.created_at,
  });
}

function mapEvidence(row: EvidenceRow): WorkOrderEvidence {
  const byteSize = Number(row.byte_size);
  if (!Number.isSafeInteger(byteSize)) {
    throw new Error('Stored evidence byte size is not a safe integer');
  }
  return WorkOrderEvidence.create({
    id: row.id,
    tenantId: row.tenant_id,
    workOrderId: row.work_order_id,
    technicianId: row.technician_id,
    evidenceType: row.evidence_type,
    storageKey: row.storage_key,
    mediaType: row.media_type,
    byteSize,
    sha256: row.sha256,
    capturedAt: row.captured_at,
    uploadedAt: row.uploaded_at,
    caption: row.caption ?? undefined,
  });
}

function mapVerification(row: VerificationRow): WorkOrderVerification {
  return WorkOrderVerification.create({
    id: row.id,
    tenantId: row.tenant_id,
    workOrderId: row.work_order_id,
    decision: row.decision,
    verifiedBy: row.verified_by,
    notes: row.notes,
    verifiedAt: row.verified_at,
  });
}

function mapHistory(row: AssetServiceHistoryRow): AssetServiceHistoryEntry {
  return AssetServiceHistoryEntry.create({
    id: row.id,
    tenantId: row.tenant_id,
    assetId: row.asset_id,
    workOrderId: row.work_order_id,
    verificationId: row.verification_id,
    summary: row.summary,
    completedAt: row.completed_at,
  });
}

async function setTenant(tx: postgres.TransactionSql, tenantId: string): Promise<void> {
  await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
}

async function loadChecklist(
  tx: postgres.TransactionSql,
  tenantId: string,
  workOrderId: string,
  checklistCode: string,
): Promise<WorkOrderChecklist | null> {
  const rows = await tx.unsafe<ChecklistRow[]>(
    `SELECT ${checklistColumns} FROM field_operations.work_order_checklists
     WHERE tenant_id = $1 AND work_order_id = $2::uuid AND checklist_code = $3`,
    [tenantId, workOrderId, checklistCode.toUpperCase()],
  );
  if (!rows[0]) {
    return null;
  }
  const items = await tx.unsafe<ChecklistItemRow[]>(
    'SELECT item_code, description, required, position, result, notes, answered_at FROM field_operations.work_order_checklist_items WHERE tenant_id = $1 AND checklist_id = $2::uuid ORDER BY position, item_code',
    [tenantId, rows[0].id],
  );
  return mapChecklist(rows[0], items);
}

/** PostgreSQL adapter for technician field execution, verification and asset history. */
export class PostgresFieldExecutionRepository implements FieldExecutionRepository {
  constructor(private readonly sql: postgres.Sql) {}

  async hasActiveAssignment(
    tenantId: string,
    workOrderId: string,
    technicianId?: string,
  ): Promise<boolean> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const rows = technicianId === undefined
        ? await tx.unsafe<{ id: string }[]>(
            "SELECT id::text AS id FROM field_operations.work_order_assignments WHERE tenant_id = $1 AND work_order_id = $2::uuid AND status = 'active' LIMIT 1",
            [scope, workOrderId],
          )
        : await tx.unsafe<{ id: string }[]>(
            "SELECT id::text AS id FROM field_operations.work_order_assignments WHERE tenant_id = $1 AND work_order_id = $2::uuid AND technician_id = $3::uuid AND status = 'active' LIMIT 1",
            [scope, workOrderId, technicianId],
          );
      return rows.length === 1;
    });
  }

  async createChecklist(checklist: WorkOrderChecklist): Promise<void> {
    const scope = requireTenantScope(checklist.tenantId, checklist.tenantId);
    await this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const workOrders = await tx.unsafe<{ status: string }[]>(
        "SELECT status FROM field_operations.work_orders WHERE tenant_id = $1 AND id = $2::uuid FOR UPDATE",
        [scope, checklist.workOrderId],
      );
      if (!workOrders[0] || workOrders[0].status !== 'in_progress') {
        throw new Error('Checklist can only be created for an in-progress Work Order');
      }
      await tx.unsafe(
        'INSERT INTO field_operations.work_order_checklists (id, tenant_id, work_order_id, checklist_code, template_version, title, status, version, created_at) VALUES ($1::uuid, $2, $3::uuid, $4, $5, $6, $7, $8, $9)',
        [
          checklist.id,
          scope,
          checklist.workOrderId,
          checklist.checklistCode,
          checklist.templateVersion,
          checklist.title,
          checklist.status,
          checklist.version,
          checklist.createdAt,
        ],
      );
      for (const item of checklist.items) {
        await tx.unsafe(
          'INSERT INTO field_operations.work_order_checklist_items (tenant_id, checklist_id, item_code, description, required, position, result, notes, answered_at) VALUES ($1, $2::uuid, $3, $4, $5, $6, $7, $8, $9)',
          [
            scope,
            checklist.id,
            item.code,
            item.description,
            item.required ?? true,
            item.position,
            item.result ?? 'pending',
            item.notes ?? null,
            item.answeredAt ?? null,
          ],
        );
      }
    });
  }

  async findChecklist(
    tenantId: string,
    workOrderId: string,
    checklistCode: string,
  ): Promise<WorkOrderChecklist | null> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      return loadChecklist(tx, scope, workOrderId, checklistCode);
    });
  }

  async listChecklists(tenantId: string, workOrderId: string): Promise<WorkOrderChecklist[]> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const rows = await tx.unsafe<ChecklistRow[]>(
        `SELECT ${checklistColumns} FROM field_operations.work_order_checklists
         WHERE tenant_id = $1 AND work_order_id = $2::uuid
         ORDER BY created_at, id`,
        [scope, workOrderId],
      );
      const result: WorkOrderChecklist[] = [];
      for (const row of rows) {
        const items = await tx.unsafe<ChecklistItemRow[]>(
          'SELECT item_code, description, required, position, result, notes, answered_at FROM field_operations.work_order_checklist_items WHERE tenant_id = $1 AND checklist_id = $2::uuid ORDER BY position, item_code',
          [scope, row.id],
        );
        result.push(mapChecklist(row, items));
      }
      return result;
    });
  }

  async saveChecklist(checklist: WorkOrderChecklist, expectedVersion: number): Promise<boolean> {
    const scope = requireTenantScope(checklist.tenantId, checklist.tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const current = await tx.unsafe<{ status: string; version: number }[]>(
        'SELECT status, version FROM field_operations.work_order_checklists WHERE tenant_id = $1 AND id = $2::uuid FOR UPDATE',
        [scope, checklist.id],
      );
      if (!current[0] || current[0].status !== 'open' || current[0].version !== expectedVersion) {
        return false;
      }
      for (const item of checklist.items) {
        const updatedItems = await tx.unsafe<{ item_code: string }[]>(
          'UPDATE field_operations.work_order_checklist_items SET result = $1, notes = $2, answered_at = $3 WHERE tenant_id = $4 AND checklist_id = $5::uuid AND item_code = $6 RETURNING item_code',
          [
            item.result ?? 'pending',
            item.notes ?? null,
            item.answeredAt ?? null,
            scope,
            checklist.id,
            item.code,
          ],
        );
        if (updatedItems.length !== 1) {
          throw new Error('Checklist item disappeared during an update');
        }
      }
      const rows = await tx.unsafe<{ id: string }[]>(
        'UPDATE field_operations.work_order_checklists SET status = $1, submitted_at = $2, version = version + 1, updated_at = transaction_timestamp() WHERE tenant_id = $3 AND id = $4::uuid AND status = $5 AND version = $6 RETURNING id::text AS id',
        [
          checklist.status,
          checklist.submittedAt ?? null,
          scope,
          checklist.id,
          'open',
          expectedVersion,
        ],
      );
      return rows.length === 1;
    });
  }

  async addLabourEntry(entry: WorkOrderLabourEntry): Promise<void> {
    const scope = requireTenantScope(entry.tenantId, entry.tenantId);
    await this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      await tx.unsafe(
        'INSERT INTO field_operations.work_order_labour_entries (id, tenant_id, work_order_id, technician_id, started_at, ended_at, break_minutes, duration_minutes, notes, created_at) VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5, $6, $7, $8, $9, $10)',
        [
          entry.id,
          scope,
          entry.workOrderId,
          entry.technicianId,
          entry.startedAt,
          entry.endedAt,
          entry.breakMinutes,
          entry.durationMinutes,
          entry.notes ?? null,
          entry.createdAt,
        ],
      );
    });
  }

  async listLabourEntries(tenantId: string, workOrderId: string): Promise<WorkOrderLabourEntry[]> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const rows = await tx.unsafe<LabourRow[]>(
        `SELECT ${labourColumns} FROM field_operations.work_order_labour_entries
         WHERE tenant_id = $1 AND work_order_id = $2::uuid
         ORDER BY started_at, id`,
        [scope, workOrderId],
      );
      return rows.map(mapLabour);
    });
  }

  async addEvidence(evidence: WorkOrderEvidence): Promise<void> {
    const scope = requireTenantScope(evidence.tenantId, evidence.tenantId);
    await this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      await tx.unsafe(
        'INSERT INTO field_operations.work_order_evidence (id, tenant_id, work_order_id, technician_id, evidence_type, storage_key, media_type, byte_size, sha256, captured_at, uploaded_at, caption) VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5, $6, $7, $8, $9, $10, $11, $12)',
        [
          evidence.id,
          scope,
          evidence.workOrderId,
          evidence.technicianId,
          evidence.evidenceType,
          evidence.storageKey,
          evidence.mediaType,
          evidence.byteSize,
          evidence.sha256,
          evidence.capturedAt,
          evidence.uploadedAt,
          evidence.caption ?? null,
        ],
      );
    });
  }

  async listEvidence(tenantId: string, workOrderId: string): Promise<WorkOrderEvidence[]> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const rows = await tx.unsafe<EvidenceRow[]>(
        `SELECT ${evidenceColumns} FROM field_operations.work_order_evidence
         WHERE tenant_id = $1 AND work_order_id = $2::uuid
         ORDER BY uploaded_at, id`,
        [scope, workOrderId],
      );
      return rows.map(mapEvidence);
    });
  }

  async recordRework(
    verification: WorkOrderVerification,
    expectedWorkOrderStatus: WorkOrderStatus,
    expectedWorkOrderVersion: number,
  ): Promise<boolean> {
    const scope = requireTenantScope(verification.tenantId, verification.tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const workOrders = await tx.unsafe<{ id: string }[]>(
        'SELECT id::text AS id FROM field_operations.work_orders WHERE tenant_id = $1 AND id = $2::uuid AND status = $3 AND version = $4 FOR UPDATE',
        [scope, verification.workOrderId, expectedWorkOrderStatus, expectedWorkOrderVersion],
      );
      if (workOrders.length !== 1) {
        return false;
      }
      await tx.unsafe(
        'INSERT INTO field_operations.work_order_verifications (id, tenant_id, work_order_id, decision, verified_by, notes, verified_at) VALUES ($1::uuid, $2, $3::uuid, $4, $5, $6, $7)',
        [
          verification.id,
          scope,
          verification.workOrderId,
          verification.decision,
          verification.verifiedBy,
          verification.notes,
          verification.verifiedAt,
        ],
      );
      await tx.unsafe(
        "UPDATE field_operations.work_order_checklists SET status = 'open', submitted_at = NULL, version = version + 1, updated_at = transaction_timestamp() WHERE tenant_id = $1 AND work_order_id = $2::uuid AND status = 'submitted'",
        [scope, verification.workOrderId],
      );
      return true;
    });
  }

  async approveAndComplete(
    workOrder: WorkOrder,
    expectedWorkOrderStatus: WorkOrderStatus,
    expectedWorkOrderVersion: number,
    verification: WorkOrderVerification,
  ): Promise<boolean> {
    const scope = requireTenantScope(workOrder.tenantId, verification.tenantId);
    const completedAt = workOrder.completedAt;
    if (workOrder.status !== 'completed' || completedAt === undefined) {
      throw new Error('Completed Work Orders require a completion timestamp');
    }
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const current = await tx.unsafe<{ id: string }[]>(
        'SELECT id::text AS id FROM field_operations.work_orders WHERE tenant_id = $1 AND id = $2::uuid AND status = $3 AND version = $4 FOR UPDATE',
        [scope, workOrder.id, expectedWorkOrderStatus, expectedWorkOrderVersion],
      );
      if (current.length !== 1) {
        return false;
      }

      const assignments = await tx.unsafe<{ id: string }[]>(
        "UPDATE field_operations.work_order_assignments SET status = 'completed', version = version + 1, updated_at = transaction_timestamp() WHERE tenant_id = $1 AND work_order_id = $2::uuid AND status = 'active' RETURNING id::text AS id",
        [scope, workOrder.id],
      );
      if (assignments.length === 0) {
        throw new Error('Work Order completion requires an active technician assignment');
      }

      await tx.unsafe(
        'INSERT INTO field_operations.work_order_verifications (id, tenant_id, work_order_id, decision, verified_by, notes, verified_at) VALUES ($1::uuid, $2, $3::uuid, $4, $5, $6, $7)',
        [
          verification.id,
          scope,
          workOrder.id,
          verification.decision,
          verification.verifiedBy,
          verification.notes,
          verification.verifiedAt,
        ],
      );

      const completed = await tx.unsafe<{ id: string }[]>(
        "UPDATE field_operations.work_orders SET status = 'completed', completed_at = $1, version = version + 1, updated_at = transaction_timestamp() WHERE tenant_id = $2 AND id = $3::uuid AND status = $4 AND version = $5 RETURNING id::text AS id",
        [
          completedAt,
          scope,
          workOrder.id,
          expectedWorkOrderStatus,
          expectedWorkOrderVersion,
        ],
      );
      return completed.length === 1;
    });
  }

  async listVerifications(
    tenantId: string,
    workOrderId: string,
  ): Promise<WorkOrderVerification[]> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const rows = await tx.unsafe<VerificationRow[]>(
        `SELECT ${verificationColumns} FROM field_operations.work_order_verifications
         WHERE tenant_id = $1 AND work_order_id = $2::uuid
         ORDER BY verified_at, created_at, id`,
        [scope, workOrderId],
      );
      return rows.map(mapVerification);
    });
  }

  async listAssetServiceHistory(
    tenantId: string,
    assetId: string,
    limit: number,
  ): Promise<AssetServiceHistoryEntry[]> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const rows = await tx.unsafe<AssetServiceHistoryRow[]>(
        `SELECT ${historyColumns} FROM field_operations.asset_service_history
         WHERE tenant_id = $1 AND asset_id = $2::uuid
         ORDER BY completed_at DESC, id DESC LIMIT $3`,
        [scope, assetId, limit],
      );
      return rows.map(mapHistory);
    });
  }
}
