import {
  ServiceRequest,
  ServiceRequestRepository,
  ServiceRequestStatus,
} from '@saas/field-operations-domain';
import postgres = require('postgres');

interface ServiceRequestRow {
  id: string;
  tenant_id: string;
  customer_id: string;
  site_id: string;
  asset_id: string | null;
  title: string;
  description: string;
  status: ServiceRequestStatus;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  triage_note: string | null;
  cancellation_reason: string | null;
  version: number;
  created_at: Date;
}

function requireTenantScope(tenantId: string, entityTenantId?: string): string {
  const scope = tenantId.trim();
  if (!scope || (entityTenantId !== undefined && scope !== entityTenantId)) {
    throw new Error('Service request persistence requires a matching tenant scope');
  }
  return scope;
}

function mapServiceRequest(row: ServiceRequestRow): ServiceRequest {
  return ServiceRequest.submit({
    id: row.id,
    tenantId: row.tenant_id,
    customerId: row.customer_id,
    siteId: row.site_id,
    assetId: row.asset_id ?? undefined,
    title: row.title,
    description: row.description,
    createdAt: row.created_at,
    status: row.status,
    priority: row.priority,
    triageNote: row.triage_note ?? undefined,
    cancellationReason: row.cancellation_reason ?? undefined,
    version: row.version,
  });
}

const serviceRequestColumns =
  'id::text AS id, tenant_id, customer_id::text AS customer_id, site_id::text AS site_id, asset_id::text AS asset_id, title, description, status, priority, triage_note, cancellation_reason, version, created_at';

/** PostgreSQL adapter; every operation establishes transaction-local tenant scope. */
export class PostgresServiceRequestRepository implements ServiceRequestRepository {
  constructor(private readonly sql: postgres.Sql) {}

  async create(request: ServiceRequest): Promise<void> {
    const tenantId = requireTenantScope(request.tenantId, request.tenantId);
    await this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
      await tx.unsafe(
        'INSERT INTO field_operations.service_requests (id, tenant_id, customer_id, site_id, asset_id, title, description, status, priority, triage_note, cancellation_reason, version, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)',
        [
          request.id,
          tenantId,
          request.customerId,
          request.siteId,
          request.assetId ?? null,
          request.title,
          request.description,
          request.status,
          request.priority,
          request.triageNote ?? null,
          request.cancellationReason ?? null,
          request.version,
          request.createdAt,
        ],
      );
    });
  }

  async findById(tenantId: string, requestId: string): Promise<ServiceRequest | null> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const rows = await tx.unsafe<ServiceRequestRow[]>(
        `SELECT ${serviceRequestColumns} FROM field_operations.service_requests WHERE tenant_id = $1 AND id = $2::uuid`,
        [scope, requestId],
      );
      return rows[0] ? mapServiceRequest(rows[0]) : null;
    });
  }

  async list(tenantId: string, limit = 50): Promise<ServiceRequest[]> {
    const scope = requireTenantScope(tenantId);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new RangeError('Service request list limit must be between 1 and 100');
    }
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const rows = await tx.unsafe<ServiceRequestRow[]>(
        `SELECT ${serviceRequestColumns} FROM field_operations.service_requests WHERE tenant_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2`,
        [scope, limit],
      );
      return rows.map(mapServiceRequest);
    });
  }

  async transition(
    request: ServiceRequest,
    expectedStatus: ServiceRequestStatus,
    expectedVersion: number,
  ): Promise<boolean> {
    const scope = requireTenantScope(request.tenantId, request.tenantId);
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const rows = await tx.unsafe<{ id: string }[]>(
        'UPDATE field_operations.service_requests SET status = $1, priority = $2, triage_note = $3, cancellation_reason = $4, version = version + 1, updated_at = transaction_timestamp() WHERE tenant_id = $5 AND id = $6::uuid AND status = $7 AND version = $8 RETURNING id::text AS id',
        [
          request.status,
          request.priority,
          request.triageNote ?? null,
          request.cancellationReason ?? null,
          scope,
          request.id,
          expectedStatus,
          expectedVersion,
        ],
      );
      return rows.length === 1;
    });
  }
}
