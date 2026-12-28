import {
  AvailabilityWindow,
  Technician,
  TechnicianRepository,
} from '@saas/field-operations-domain';
import postgres = require('postgres');

interface TechnicianRow {
  id: string;
  tenant_id: string;
  name: string;
  email: string;
  status: 'active' | 'inactive';
  version: number;
  created_at: Date;
}

interface QualificationRow {
  code: string;
}

interface AvailabilityRow {
  start_at: Date;
  end_at: Date;
}

function requireTenantScope(tenantId: string, entityTenantId?: string): string {
  const scope = tenantId.trim();
  if (!scope || (entityTenantId !== undefined && scope !== entityTenantId)) {
    throw new Error('Technician persistence requires a matching tenant scope');
  }
  return scope;
}

function mapTechnician(
  row: TechnicianRow,
  qualifications: QualificationRow[],
  availability: AvailabilityRow[],
): Technician {
  return Technician.register({
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    email: row.email,
    status: row.status,
    version: row.version,
    createdAt: row.created_at,
    qualifications: qualifications.map((item) => item.code),
    availability: availability.map((item) => ({
      startAt: item.start_at,
      endAt: item.end_at,
    })),
  });
}

const technicianColumns =
  'id::text AS id, tenant_id, name, email, status, version, created_at';

async function loadTechnician(
  tx: postgres.TransactionSql,
  tenantId: string,
  technicianId: string,
): Promise<Technician | null> {
  const rows = await tx.unsafe<TechnicianRow[]>(
    `SELECT ${technicianColumns} FROM field_operations.technicians WHERE tenant_id = $1 AND id = $2::uuid`,
    [tenantId, technicianId],
  );
  if (!rows[0]) {
    return null;
  }
  const qualifications = await tx.unsafe<QualificationRow[]>(
    'SELECT code FROM field_operations.technician_qualifications WHERE tenant_id = $1 AND technician_id = $2::uuid ORDER BY code',
    [tenantId, technicianId],
  );
  const availability = await tx.unsafe<AvailabilityRow[]>(
    'SELECT start_at, end_at FROM field_operations.technician_availability WHERE tenant_id = $1 AND technician_id = $2::uuid ORDER BY start_at',
    [tenantId, technicianId],
  );
  return mapTechnician(rows[0], qualifications, availability);
}

/** PostgreSQL adapter for tenant-scoped technician profiles and their child records. */
export class PostgresTechnicianRepository implements TechnicianRepository {
  constructor(private readonly sql: postgres.Sql) {}

  async create(technician: Technician): Promise<void> {
    const scope = requireTenantScope(technician.tenantId, technician.tenantId);
    await this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      await tx.unsafe(
        'INSERT INTO field_operations.technicians (id, tenant_id, name, email, status, version, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [
          technician.id,
          scope,
          technician.name,
          technician.email,
          technician.status,
          technician.version,
          technician.createdAt,
        ],
      );
      for (const code of technician.qualifications) {
        await tx.unsafe(
          'INSERT INTO field_operations.technician_qualifications (tenant_id, technician_id, code) VALUES ($1, $2, $3)',
          [scope, technician.id, code],
        );
      }
      for (const window of technician.availability) {
        await tx.unsafe(
          'INSERT INTO field_operations.technician_availability (tenant_id, technician_id, start_at, end_at) VALUES ($1, $2, $3, $4)',
          [scope, technician.id, window.startAt, window.endAt],
        );
      }
    });
  }

  async findById(tenantId: string, technicianId: string): Promise<Technician | null> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      return loadTechnician(tx, scope, technicianId);
    });
  }

  async list(tenantId: string, limit = 50): Promise<Technician[]> {
    const scope = requireTenantScope(tenantId);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new RangeError('Technician list limit must be between 1 and 100');
    }
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const rows = await tx.unsafe<{ id: string }[]>(
        'SELECT id::text AS id FROM field_operations.technicians WHERE tenant_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2',
        [scope, limit],
      );
      const technicians: Technician[] = [];
      for (const row of rows) {
        const technician = await loadTechnician(tx, scope, row.id);
        if (technician) {
          technicians.push(technician);
        }
      }
      return technicians;
    });
  }

  async save(technician: Technician, expectedVersion: number): Promise<boolean> {
    const scope = requireTenantScope(technician.tenantId, technician.tenantId);
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const updated = await tx.unsafe<{ id: string }[]>(
        'UPDATE field_operations.technicians SET status = $1, version = version + 1, updated_at = transaction_timestamp() WHERE tenant_id = $2 AND id = $3::uuid AND version = $4 RETURNING id::text AS id',
        [technician.status, scope, technician.id, expectedVersion],
      );
      if (updated.length !== 1) {
        return false;
      }
      await tx.unsafe(
        'DELETE FROM field_operations.technician_qualifications WHERE tenant_id = $1 AND technician_id = $2::uuid',
        [scope, technician.id],
      );
      await tx.unsafe(
        'DELETE FROM field_operations.technician_availability WHERE tenant_id = $1 AND technician_id = $2::uuid',
        [scope, technician.id],
      );
      for (const code of technician.qualifications) {
        await tx.unsafe(
          'INSERT INTO field_operations.technician_qualifications (tenant_id, technician_id, code) VALUES ($1, $2, $3)',
          [scope, technician.id, code],
        );
      }
      for (const window of technician.availability) {
        await tx.unsafe(
          'INSERT INTO field_operations.technician_availability (tenant_id, technician_id, start_at, end_at) VALUES ($1, $2, $3, $4)',
          [scope, technician.id, window.startAt, window.endAt],
        );
      }
      return true;
    });
  }
}
