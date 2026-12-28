import {
  ServiceRequest,
  WorkOrder,
  WorkOrderRepository,
  WorkOrderStatus,
} from '@saas/field-operations-domain';
import postgres = require('postgres');

interface WorkOrderRow {
  id: string;
  tenant_id: string;
  service_request_id: string;
  customer_id: string;
  site_id: string;
  asset_id: string | null;
  title: string;
  description: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: WorkOrderStatus;
  response_due_at: Date;
  resolution_due_at: Date;
  completed_at: Date | null;
  cancellation_reason: string | null;
  version: number;
  created_at: Date;
  required_qualifications: string[];
}

function requireTenantScope(tenantId: string, entityTenantId?: string): string {
  const scope = tenantId.trim();
  if (!scope || (entityTenantId !== undefined && scope !== entityTenantId)) {
    throw new Error('Work order persistence requires a matching tenant scope');
  }
  return scope;
}

function mapWorkOrder(row: WorkOrderRow): WorkOrder {
  return WorkOrder.create({
    id: row.id,
    tenantId: row.tenant_id,
    serviceRequestId: row.service_request_id,
    customerId: row.customer_id,
    siteId: row.site_id,
    assetId: row.asset_id ?? undefined,
    title: row.title,
    description: row.description,
    priority: row.priority,
    status: row.status,
    responseDueAt: row.response_due_at,
    resolutionDueAt: row.resolution_due_at,
    completedAt: row.completed_at ?? undefined,
    cancellationReason: row.cancellation_reason ?? undefined,
    version: row.version,
    createdAt: row.created_at,
    requiredQualifications: row.required_qualifications ?? [],
  });
}

const workOrderColumns =
  'id::text AS id, tenant_id, service_request_id::text AS service_request_id, customer_id::text AS customer_id, site_id::text AS site_id, asset_id::text AS asset_id, title, description, priority, status, response_due_at, resolution_due_at, completed_at, cancellation_reason, version, created_at, required_qualifications';

/** PostgreSQL adapter that atomically creates work orders and closes their source request. */
export class PostgresWorkOrderRepository implements WorkOrderRepository {
  constructor(private readonly sql: postgres.Sql) {}

  async createFromServiceRequest(
    request: ServiceRequest,
    workOrder: WorkOrder,
    expectedRequestVersion: number,
  ): Promise<boolean> {
    const scope = requireTenantScope(request.tenantId, workOrder.tenantId);
    if (
      request.id !== workOrder.serviceRequestId ||
      request.customerId !== workOrder.customerId ||
      request.siteId !== workOrder.siteId ||
      request.assetId !== workOrder.assetId ||
      request.title !== workOrder.title ||
      request.description !== workOrder.description ||
      request.priority !== workOrder.priority ||
      workOrder.createdAt.getTime() < request.createdAt.getTime()
    ) {
      throw new Error('Work order must preserve its source service request relationships');
    }
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const updated = await tx.unsafe<{ id: string }[]>(
        "UPDATE field_operations.service_requests SET status = 'work_order_created', version = version + 1, updated_at = transaction_timestamp() WHERE tenant_id = $1 AND id = $2::uuid AND status = 'triaged' AND version = $3 RETURNING id::text AS id",
        [scope, request.id, expectedRequestVersion],
      );
      if (updated.length !== 1) {
        return false;
      }
      await tx.unsafe(
        'INSERT INTO field_operations.work_orders (id, tenant_id, service_request_id, customer_id, site_id, asset_id, title, description, priority, status, response_due_at, resolution_due_at, version, created_at, required_qualifications) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)',
        [
          workOrder.id,
          scope,
          workOrder.serviceRequestId,
          workOrder.customerId,
          workOrder.siteId,
          workOrder.assetId ?? null,
          workOrder.title,
          workOrder.description,
          workOrder.priority,
          workOrder.status,
          workOrder.responseDueAt,
          workOrder.resolutionDueAt,
          workOrder.version,
          workOrder.createdAt,
          workOrder.requiredQualifications,
        ],
      );
      return true;
    });
  }

  async findById(tenantId: string, workOrderId: string): Promise<WorkOrder | null> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const rows = await tx.unsafe<WorkOrderRow[]>(
        `SELECT ${workOrderColumns} FROM field_operations.work_orders WHERE tenant_id = $1 AND id = $2::uuid`,
        [scope, workOrderId],
      );
      return rows[0] ? mapWorkOrder(rows[0]) : null;
    });
  }

  async list(tenantId: string, limit = 50): Promise<WorkOrder[]> {
    const scope = requireTenantScope(tenantId);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new RangeError('Work order list limit must be between 1 and 100');
    }
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const rows = await tx.unsafe<WorkOrderRow[]>(
        `SELECT ${workOrderColumns} FROM field_operations.work_orders WHERE tenant_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2`,
        [scope, limit],
      );
      return rows.map(mapWorkOrder);
    });
  }

  async transition(
    workOrder: WorkOrder,
    expectedStatus: WorkOrderStatus,
    expectedVersion: number,
  ): Promise<boolean> {
    const scope = requireTenantScope(workOrder.tenantId, workOrder.tenantId);
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const rows = await tx.unsafe<{ id: string }[]>(
        'UPDATE field_operations.work_orders SET status = $1, completed_at = $2, cancellation_reason = $3, version = version + 1, updated_at = transaction_timestamp() WHERE tenant_id = $4 AND id = $5::uuid AND status = $6 AND version = $7 RETURNING id::text AS id',
        [
          workOrder.status,
          workOrder.completedAt ?? null,
          workOrder.cancellationReason ?? null,
          scope,
          workOrder.id,
          expectedStatus,
          expectedVersion,
        ],
      );
      return rows.length === 1;
    });
  }
}
