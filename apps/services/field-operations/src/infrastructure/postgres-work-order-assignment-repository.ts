import {
  WorkOrderAssignment,
  WorkOrderAssignmentRepository,
} from '@saas/field-operations-domain';
import postgres = require('postgres');

interface AssignmentRow {
  id: string;
  tenant_id: string;
  work_order_id: string;
  technician_id: string;
  scheduled_start_at: Date;
  scheduled_end_at: Date;
  status: 'active' | 'released' | 'completed';
  released_at: Date | null;
  release_reason: string | null;
  version: number;
  created_at: Date;
}

function requireTenantScope(tenantId: string, entityTenantId?: string): string {
  const scope = tenantId.trim();
  if (!scope || (entityTenantId !== undefined && scope !== entityTenantId)) {
    throw new Error('Assignment persistence requires a matching tenant scope');
  }
  return scope;
}

function mapAssignment(row: AssignmentRow): WorkOrderAssignment {
  return WorkOrderAssignment.create({
    id: row.id,
    tenantId: row.tenant_id,
    workOrderId: row.work_order_id,
    technicianId: row.technician_id,
    scheduledStartAt: row.scheduled_start_at,
    scheduledEndAt: row.scheduled_end_at,
    status: row.status,
    releasedAt: row.released_at ?? undefined,
    releaseReason: row.release_reason ?? undefined,
    version: row.version,
    createdAt: row.created_at,
  });
}

const columns =
  'id::text AS id, tenant_id, work_order_id::text AS work_order_id, technician_id::text AS technician_id, scheduled_start_at, scheduled_end_at, status, released_at, release_reason, version, created_at';

export class PostgresWorkOrderAssignmentRepository implements WorkOrderAssignmentRepository {
  constructor(private readonly sql: postgres.Sql) {}

  async create(assignment: WorkOrderAssignment): Promise<void> {
    const scope = requireTenantScope(assignment.tenantId, assignment.tenantId);
    await this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      // Acquire a transaction-scoped technician lock as a separate statement so
      // the following overlap query receives a fresh READ COMMITTED snapshot.
      await tx.unsafe(
        "SELECT pg_advisory_xact_lock(hashtextextended($1 || ':' || $2, 0))",
        [scope, assignment.technicianId],
      );
      const overlaps = await tx.unsafe<{ id: string }[]>(
        "SELECT id::text AS id FROM field_operations.work_order_assignments WHERE tenant_id = $1 AND technician_id = $2::uuid AND status = 'active' AND scheduled_start_at < $4 AND scheduled_end_at > $3 LIMIT 1",
        [scope, assignment.technicianId, assignment.scheduledStartAt, assignment.scheduledEndAt],
      );
      if (overlaps.length > 0) {
        throw new Error('technician assignment overlaps an existing active assignment');
      }
      await tx.unsafe(
        'INSERT INTO field_operations.work_order_assignments (id, tenant_id, work_order_id, technician_id, scheduled_start_at, scheduled_end_at, status, version, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
        [
          assignment.id,
          scope,
          assignment.workOrderId,
          assignment.technicianId,
          assignment.scheduledStartAt,
          assignment.scheduledEndAt,
          assignment.status,
          assignment.version,
          assignment.createdAt,
        ],
      );
    });
  }

  async findById(tenantId: string, assignmentId: string): Promise<WorkOrderAssignment | null> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const rows = await tx.unsafe<AssignmentRow[]>(
        `SELECT ${columns} FROM field_operations.work_order_assignments WHERE tenant_id = $1 AND id = $2::uuid`,
        [scope, assignmentId],
      );
      return rows[0] ? mapAssignment(rows[0]) : null;
    });
  }

  async findActiveByWorkOrder(
    tenantId: string,
    workOrderId: string,
  ): Promise<WorkOrderAssignment | null> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const rows = await tx.unsafe<AssignmentRow[]>(
        `SELECT ${columns} FROM field_operations.work_order_assignments WHERE tenant_id = $1 AND work_order_id = $2::uuid AND status = 'active'`,
        [scope, workOrderId],
      );
      return rows[0] ? mapAssignment(rows[0]) : null;
    });
  }

  async listByWorkOrder(tenantId: string, workOrderId: string): Promise<WorkOrderAssignment[]> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const rows = await tx.unsafe<AssignmentRow[]>(
        `SELECT ${columns} FROM field_operations.work_order_assignments WHERE tenant_id = $1 AND work_order_id = $2::uuid ORDER BY created_at, id`,
        [scope, workOrderId],
      );
      return rows.map(mapAssignment);
    });
  }

  async release(assignment: WorkOrderAssignment, expectedVersion: number): Promise<boolean> {
    const scope = requireTenantScope(assignment.tenantId, assignment.tenantId);
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const rows = await tx.unsafe<{ id: string }[]>(
        "UPDATE field_operations.work_order_assignments SET status = 'released', released_at = $1, release_reason = $2, version = version + 1, updated_at = transaction_timestamp() WHERE tenant_id = $3 AND id = $4::uuid AND status = 'active' AND version = $5 RETURNING id::text AS id",
        [
          assignment.releasedAt ?? null,
          assignment.releaseReason ?? null,
          scope,
          assignment.id,
          expectedVersion,
        ],
      );
      return rows.length === 1;
    });
  }
}
