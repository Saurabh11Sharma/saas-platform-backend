import {
  InsufficientStockError,
  InventoryBalance,
  PartCatalogItem,
  PartsInventoryNotFoundError,
  PartsInventoryRepository,
  PartsReservation,
  PartsReservationConflictError,
  StockLocation,
  StockMovement,
  StockMovementFilter,
  WorkOrderNotReservableError,
} from '@saas/field-operations-domain';
import postgres = require('postgres');

interface PartRow {
  id: string;
  tenant_id: string;
  sku: string;
  name: string;
  unit: string;
  active: boolean;
  created_at: Date;
}

interface LocationRow {
  id: string;
  tenant_id: string;
  code: string;
  name: string;
  active: boolean;
  created_at: Date;
}

interface BalanceRow {
  tenant_id: string;
  location_id: string;
  part_id: string;
  on_hand_quantity: number | string;
  reserved_quantity: number | string;
  version: number;
}

interface ReservationRow {
  id: string;
  tenant_id: string;
  work_order_id: string;
  location_id: string;
  part_id: string;
  quantity: number | string;
  status: 'reserved' | 'released' | 'consumed';
  released_at: Date | null;
  release_reason: string | null;
  consumed_at: Date | null;
  version: number;
  created_at: Date;
}

interface MovementRow {
  id: string;
  tenant_id: string;
  movement_type: 'receipt' | 'adjustment' | 'reservation' | 'release' | 'consumption';
  location_id: string;
  part_id: string;
  work_order_id: string | null;
  reservation_id: string | null;
  quantity: number | string;
  delta_on_hand: number | string;
  delta_reserved: number | string;
  reason: string | null;
  reference: string | null;
  created_at: Date;
}

const partColumns = 'id::text AS id, tenant_id, sku, name, unit, active, created_at';
const locationColumns = 'id::text AS id, tenant_id, code, name, active, created_at';
const balanceColumns =
  'tenant_id, location_id::text AS location_id, part_id::text AS part_id, on_hand_quantity, reserved_quantity, version';
const reservationColumns =
  'id::text AS id, tenant_id, work_order_id::text AS work_order_id, location_id::text AS location_id, part_id::text AS part_id, quantity, status, released_at, release_reason, consumed_at, version, created_at';
const movementColumns =
  'id::text AS id, tenant_id, movement_type, location_id::text AS location_id, part_id::text AS part_id, work_order_id::text AS work_order_id, reservation_id::text AS reservation_id, quantity, delta_on_hand, delta_reserved, reason, reference, created_at';

function requireTenantScope(tenantId: string, entityTenantId?: string): string {
  const scope = tenantId.trim();
  if (!scope || (entityTenantId !== undefined && scope !== entityTenantId)) {
    throw new Error('Parts inventory persistence requires a matching tenant scope');
  }
  return scope;
}

function mapPart(row: PartRow): PartCatalogItem {
  return PartCatalogItem.create({
    id: row.id,
    tenantId: row.tenant_id,
    sku: row.sku,
    name: row.name,
    unit: row.unit,
    active: row.active,
    createdAt: row.created_at,
  });
}

function mapLocation(row: LocationRow): StockLocation {
  return StockLocation.create({
    id: row.id,
    tenantId: row.tenant_id,
    code: row.code,
    name: row.name,
    active: row.active,
    createdAt: row.created_at,
  });
}

function mapBalance(row: BalanceRow): InventoryBalance {
  return InventoryBalance.create({
    tenantId: row.tenant_id,
    locationId: row.location_id,
    partId: row.part_id,
    onHand: Number(row.on_hand_quantity),
    reserved: Number(row.reserved_quantity),
    version: row.version,
  });
}

function mapReservation(row: ReservationRow): PartsReservation {
  return PartsReservation.create({
    id: row.id,
    tenantId: row.tenant_id,
    workOrderId: row.work_order_id,
    locationId: row.location_id,
    partId: row.part_id,
    quantity: Number(row.quantity),
    status: row.status,
    releasedAt: row.released_at ?? undefined,
    releaseReason: row.release_reason ?? undefined,
    consumedAt: row.consumed_at ?? undefined,
    version: row.version,
    createdAt: row.created_at,
  });
}

function mapMovement(row: MovementRow): StockMovement {
  return StockMovement.create({
    id: row.id,
    tenantId: row.tenant_id,
    type: row.movement_type,
    locationId: row.location_id,
    partId: row.part_id,
    workOrderId: row.work_order_id ?? undefined,
    reservationId: row.reservation_id ?? undefined,
    quantity: Number(row.quantity),
    deltaOnHand: Number(row.delta_on_hand),
    deltaReserved: Number(row.delta_reserved),
    reason: row.reason ?? undefined,
    reference: row.reference ?? undefined,
    createdAt: row.created_at,
  });
}

async function setTenant(tx: postgres.TransactionSql, tenantId: string): Promise<void> {
  await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
}

async function lockActivePartAndLocation(
  tx: postgres.TransactionSql,
  tenantId: string,
  partId: string,
  locationId: string,
): Promise<void> {
  const parts = await tx.unsafe<{ active: boolean }[]>(
    'SELECT active FROM field_operations.parts WHERE tenant_id = $1 AND id = $2::uuid FOR UPDATE',
    [tenantId, partId],
  );
  if (!parts[0]) {
    throw new PartsInventoryNotFoundError('Part');
  }
  if (!parts[0].active) {
    throw new Error('Inactive parts cannot receive or reserve stock');
  }
  const locations = await tx.unsafe<{ active: boolean }[]>(
    'SELECT active FROM field_operations.stock_locations WHERE tenant_id = $1 AND id = $2::uuid FOR UPDATE',
    [tenantId, locationId],
  );
  if (!locations[0]) {
    throw new PartsInventoryNotFoundError('Stock location');
  }
  if (!locations[0].active) {
    throw new Error('Inactive stock locations cannot receive or reserve stock');
  }
}

async function lockReservableWorkOrder(
  tx: postgres.TransactionSql,
  tenantId: string,
  workOrderId: string,
): Promise<void> {
  const rows = await tx.unsafe<{ status: string }[]>(
    'SELECT status FROM field_operations.work_orders WHERE tenant_id = $1 AND id = $2::uuid FOR UPDATE',
    [tenantId, workOrderId],
  );
  if (!rows[0]) {
    throw new PartsInventoryNotFoundError('Work Order');
  }
  if (rows[0].status !== 'open' && rows[0].status !== 'in_progress') {
    throw new WorkOrderNotReservableError();
  }
}

async function insertMovement(
  tx: postgres.TransactionSql,
  movement: StockMovement,
): Promise<void> {
  await tx.unsafe(
    'INSERT INTO field_operations.stock_movements (id, tenant_id, movement_type, location_id, part_id, work_order_id, reservation_id, quantity, delta_on_hand, delta_reserved, reason, reference, created_at) VALUES ($1, $2, $3, $4::uuid, $5::uuid, $6::uuid, $7::uuid, $8, $9, $10, $11, $12, $13)',
    [
      movement.id,
      movement.tenantId,
      movement.type,
      movement.locationId,
      movement.partId,
      movement.workOrderId ?? null,
      movement.reservationId ?? null,
      movement.quantity,
      movement.deltaOnHand,
      movement.deltaReserved,
      movement.reason ?? null,
      movement.reference ?? null,
      movement.createdAt,
    ],
  );
}

/** PostgreSQL adapter; balance updates, reservations and ledger inserts share one transaction. */
export class PostgresPartsInventoryRepository implements PartsInventoryRepository {
  constructor(private readonly sql: postgres.Sql) {}

  async createPart(part: PartCatalogItem): Promise<void> {
    const scope = requireTenantScope(part.tenantId, part.tenantId);
    await this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      await tx.unsafe(
        'INSERT INTO field_operations.parts (id, tenant_id, sku, name, unit, active, created_at) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7)',
        [part.id, scope, part.sku, part.name, part.unit, part.active, part.createdAt],
      );
    });
  }

  async findPartById(tenantId: string, partId: string): Promise<PartCatalogItem | null> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const rows = await tx.unsafe<PartRow[]>(
        `SELECT ${partColumns} FROM field_operations.parts WHERE tenant_id = $1 AND id = $2::uuid`,
        [scope, partId],
      );
      return rows[0] ? mapPart(rows[0]) : null;
    });
  }

  async listParts(tenantId: string, limit: number): Promise<PartCatalogItem[]> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const rows = await tx.unsafe<PartRow[]>(
        `SELECT ${partColumns} FROM field_operations.parts WHERE tenant_id = $1 ORDER BY sku, id LIMIT $2`,
        [scope, limit],
      );
      return rows.map(mapPart);
    });
  }

  async deactivatePart(tenantId: string, partId: string): Promise<boolean> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const rows = await tx.unsafe<{ id: string }[]>(
        'UPDATE field_operations.parts SET active = false WHERE tenant_id = $1 AND id = $2::uuid AND active = true RETURNING id::text AS id',
        [scope, partId],
      );
      return rows.length === 1;
    });
  }

  async createLocation(location: StockLocation): Promise<void> {
    const scope = requireTenantScope(location.tenantId, location.tenantId);
    await this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      await tx.unsafe(
        'INSERT INTO field_operations.stock_locations (id, tenant_id, code, name, active, created_at) VALUES ($1::uuid, $2, $3, $4, $5, $6)',
        [location.id, scope, location.code, location.name, location.active, location.createdAt],
      );
    });
  }

  async findLocationById(tenantId: string, locationId: string): Promise<StockLocation | null> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const rows = await tx.unsafe<LocationRow[]>(
        `SELECT ${locationColumns} FROM field_operations.stock_locations WHERE tenant_id = $1 AND id = $2::uuid`,
        [scope, locationId],
      );
      return rows[0] ? mapLocation(rows[0]) : null;
    });
  }

  async listLocations(tenantId: string, limit: number): Promise<StockLocation[]> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const rows = await tx.unsafe<LocationRow[]>(
        `SELECT ${locationColumns} FROM field_operations.stock_locations WHERE tenant_id = $1 ORDER BY code, id LIMIT $2`,
        [scope, limit],
      );
      return rows.map(mapLocation);
    });
  }

  async deactivateLocation(tenantId: string, locationId: string): Promise<boolean> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const rows = await tx.unsafe<{ id: string }[]>(
        'UPDATE field_operations.stock_locations SET active = false WHERE tenant_id = $1 AND id = $2::uuid AND active = true RETURNING id::text AS id',
        [scope, locationId],
      );
      return rows.length === 1;
    });
  }

  async findBalance(
    tenantId: string,
    locationId: string,
    partId: string,
  ): Promise<InventoryBalance | null> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const rows = await tx.unsafe<BalanceRow[]>(
        `SELECT ${balanceColumns} FROM field_operations.inventory_balances WHERE tenant_id = $1 AND location_id = $2::uuid AND part_id = $3::uuid`,
        [scope, locationId, partId],
      );
      return rows[0] ? mapBalance(rows[0]) : null;
    });
  }

  async listBalances(
    tenantId: string,
    locationId: string | undefined,
    limit: number,
  ): Promise<InventoryBalance[]> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const rows = locationId
        ? await tx.unsafe<BalanceRow[]>(
            `SELECT ${balanceColumns} FROM field_operations.inventory_balances WHERE tenant_id = $1 AND location_id = $2::uuid ORDER BY part_id LIMIT $3`,
            [scope, locationId, limit],
          )
        : await tx.unsafe<BalanceRow[]>(
            `SELECT ${balanceColumns} FROM field_operations.inventory_balances WHERE tenant_id = $1 ORDER BY location_id, part_id LIMIT $2`,
            [scope, limit],
          );
      return rows.map(mapBalance);
    });
  }

  async receiveStock(movement: StockMovement): Promise<InventoryBalance> {
    const scope = requireTenantScope(movement.tenantId, movement.tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      await lockActivePartAndLocation(tx, scope, movement.partId, movement.locationId);
      const rows = await tx.unsafe<BalanceRow[]>(
        `INSERT INTO field_operations.inventory_balances
          (tenant_id, location_id, part_id, on_hand_quantity, reserved_quantity, version)
         VALUES ($1, $2::uuid, $3::uuid, $4, 0, 1)
         ON CONFLICT (tenant_id, location_id, part_id)
         DO UPDATE SET on_hand_quantity = field_operations.inventory_balances.on_hand_quantity + EXCLUDED.on_hand_quantity,
                       version = field_operations.inventory_balances.version + 1,
                       updated_at = transaction_timestamp()
         RETURNING ${balanceColumns}`,
        [scope, movement.locationId, movement.partId, movement.quantity],
      );
      await insertMovement(tx, movement);
      return mapBalance(rows[0]);
    });
  }

  async adjustStock(movement: StockMovement): Promise<InventoryBalance> {
    const scope = requireTenantScope(movement.tenantId, movement.tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      await lockActivePartAndLocation(tx, scope, movement.partId, movement.locationId);
      let rows: BalanceRow[];
      if (movement.deltaOnHand > 0) {
        rows = await tx.unsafe<BalanceRow[]>(
          `INSERT INTO field_operations.inventory_balances
            (tenant_id, location_id, part_id, on_hand_quantity, reserved_quantity, version)
           VALUES ($1, $2::uuid, $3::uuid, $4, 0, 1)
           ON CONFLICT (tenant_id, location_id, part_id)
           DO UPDATE SET on_hand_quantity = field_operations.inventory_balances.on_hand_quantity + EXCLUDED.on_hand_quantity,
                         version = field_operations.inventory_balances.version + 1,
                         updated_at = transaction_timestamp()
           RETURNING ${balanceColumns}`,
          [scope, movement.locationId, movement.partId, movement.deltaOnHand],
        );
      } else {
        rows = await tx.unsafe<BalanceRow[]>(
          `UPDATE field_operations.inventory_balances
           SET on_hand_quantity = on_hand_quantity + $4,
               version = version + 1,
               updated_at = transaction_timestamp()
           WHERE tenant_id = $1 AND location_id = $2::uuid AND part_id = $3::uuid
             AND on_hand_quantity + $4 >= reserved_quantity
           RETURNING ${balanceColumns}`,
          [scope, movement.locationId, movement.partId, movement.deltaOnHand],
        );
      }
      if (rows.length !== 1) {
        throw new InsufficientStockError();
      }
      await insertMovement(tx, movement);
      return mapBalance(rows[0]);
    });
  }

  async reserveStock(
    reservation: PartsReservation,
    movement: StockMovement,
  ): Promise<InventoryBalance> {
    const scope = requireTenantScope(reservation.tenantId, movement.tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      await lockReservableWorkOrder(tx, scope, reservation.workOrderId);
      await lockActivePartAndLocation(tx, scope, reservation.partId, reservation.locationId);
      const balances = await tx.unsafe<BalanceRow[]>(
        `SELECT ${balanceColumns} FROM field_operations.inventory_balances
         WHERE tenant_id = $1 AND location_id = $2::uuid AND part_id = $3::uuid
         FOR UPDATE`,
        [scope, reservation.locationId, reservation.partId],
      );
      if (
        !balances[0] ||
        Number(balances[0].on_hand_quantity) - Number(balances[0].reserved_quantity) <
          reservation.quantity
      ) {
        throw new InsufficientStockError();
      }
      const updated = await tx.unsafe<BalanceRow[]>(
        `UPDATE field_operations.inventory_balances
         SET reserved_quantity = reserved_quantity + $4,
             version = version + 1,
             updated_at = transaction_timestamp()
         WHERE tenant_id = $1 AND location_id = $2::uuid AND part_id = $3::uuid
         RETURNING ${balanceColumns}`,
        [scope, reservation.locationId, reservation.partId, reservation.quantity],
      );
      await tx.unsafe(
        'INSERT INTO field_operations.parts_reservations (id, tenant_id, work_order_id, location_id, part_id, quantity, status, version, created_at) VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6, $7, $8, $9)',
        [
          reservation.id,
          scope,
          reservation.workOrderId,
          reservation.locationId,
          reservation.partId,
          reservation.quantity,
          reservation.status,
          reservation.version,
          reservation.createdAt,
        ],
      );
      await insertMovement(tx, movement);
      return mapBalance(updated[0]);
    });
  }

  async releaseStock(
    reservation: PartsReservation,
    movement: StockMovement,
    expectedVersion: number,
  ): Promise<boolean> {
    const scope = requireTenantScope(reservation.tenantId, movement.tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      await lockReservableWorkOrder(tx, scope, reservation.workOrderId);
      const current = await tx.unsafe<ReservationRow[]>(
        `SELECT ${reservationColumns} FROM field_operations.parts_reservations
         WHERE tenant_id = $1 AND id = $2::uuid FOR UPDATE`,
        [scope, reservation.id],
      );
      if (
        !current[0] ||
        current[0].status !== 'reserved' ||
        current[0].version !== expectedVersion
      ) {
        return false;
      }
      const updated = await tx.unsafe<{ id: string }[]>(
        `UPDATE field_operations.parts_reservations
         SET status = 'released', released_at = $1, release_reason = $2,
             version = version + 1, updated_at = transaction_timestamp()
         WHERE tenant_id = $3 AND id = $4::uuid AND status = 'reserved' AND version = $5
         RETURNING id::text AS id`,
        [
          reservation.releasedAt ?? null,
          reservation.releaseReason ?? null,
          scope,
          reservation.id,
          expectedVersion,
        ],
      );
      if (updated.length !== 1) {
        return false;
      }
      const balances = await tx.unsafe<{ tenant_id: string }[]>(
        `UPDATE field_operations.inventory_balances
         SET reserved_quantity = reserved_quantity - $4,
             version = version + 1,
             updated_at = transaction_timestamp()
         WHERE tenant_id = $1 AND location_id = $2::uuid AND part_id = $3::uuid
           AND reserved_quantity >= $4
         RETURNING tenant_id`,
        [scope, reservation.locationId, reservation.partId, reservation.quantity],
      );
      if (balances.length !== 1) {
        throw new Error('Inventory balance does not contain the reserved quantity');
      }
      await insertMovement(tx, movement);
      return true;
    });
  }

  async consumeStock(
    reservation: PartsReservation,
    movement: StockMovement,
    expectedVersion: number,
  ): Promise<boolean> {
    const scope = requireTenantScope(reservation.tenantId, movement.tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      await lockReservableWorkOrder(tx, scope, reservation.workOrderId);
      const current = await tx.unsafe<ReservationRow[]>(
        `SELECT ${reservationColumns} FROM field_operations.parts_reservations
         WHERE tenant_id = $1 AND id = $2::uuid FOR UPDATE`,
        [scope, reservation.id],
      );
      if (
        !current[0] ||
        current[0].status !== 'reserved' ||
        current[0].version !== expectedVersion
      ) {
        return false;
      }
      const updated = await tx.unsafe<{ id: string }[]>(
        `UPDATE field_operations.parts_reservations
         SET status = 'consumed', consumed_at = $1,
             version = version + 1, updated_at = transaction_timestamp()
         WHERE tenant_id = $2 AND id = $3::uuid AND status = 'reserved' AND version = $4
         RETURNING id::text AS id`,
        [reservation.consumedAt ?? null, scope, reservation.id, expectedVersion],
      );
      if (updated.length !== 1) {
        return false;
      }
      const balances = await tx.unsafe<{ tenant_id: string }[]>(
        `UPDATE field_operations.inventory_balances
         SET on_hand_quantity = on_hand_quantity - $4,
             reserved_quantity = reserved_quantity - $4,
             version = version + 1,
             updated_at = transaction_timestamp()
         WHERE tenant_id = $1 AND location_id = $2::uuid AND part_id = $3::uuid
           AND on_hand_quantity >= $4 AND reserved_quantity >= $4
         RETURNING tenant_id`,
        [scope, reservation.locationId, reservation.partId, reservation.quantity],
      );
      if (balances.length !== 1) {
        throw new Error('Inventory balance does not contain the reserved quantity');
      }
      await insertMovement(tx, movement);
      return true;
    });
  }

  async findReservation(
    tenantId: string,
    reservationId: string,
  ): Promise<PartsReservation | null> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const rows = await tx.unsafe<ReservationRow[]>(
        `SELECT ${reservationColumns} FROM field_operations.parts_reservations WHERE tenant_id = $1 AND id = $2::uuid`,
        [scope, reservationId],
      );
      return rows[0] ? mapReservation(rows[0]) : null;
    });
  }

  async listReservationsForWorkOrder(
    tenantId: string,
    workOrderId: string,
  ): Promise<PartsReservation[]> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const rows = await tx.unsafe<ReservationRow[]>(
        `SELECT ${reservationColumns} FROM field_operations.parts_reservations
         WHERE tenant_id = $1 AND work_order_id = $2::uuid
         ORDER BY created_at, id`,
        [scope, workOrderId],
      );
      return rows.map(mapReservation);
    });
  }

  async listMovements(
    tenantId: string,
    filter: StockMovementFilter,
    limit: number,
  ): Promise<StockMovement[]> {
    const scope = requireTenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await setTenant(tx, scope);
      const conditions = ['tenant_id = $1'];
      const parameters: (string | number)[] = [scope];
      for (const [column, value] of [
        ['work_order_id', filter.workOrderId],
        ['part_id', filter.partId],
        ['location_id', filter.locationId],
      ] as const) {
        if (value !== undefined) {
          parameters.push(value);
          conditions.push(`${column} = $${parameters.length}::uuid`);
        }
      }
      parameters.push(limit);
      const rows = await tx.unsafe<MovementRow[]>(
        `SELECT ${movementColumns} FROM field_operations.stock_movements
         WHERE ${conditions.join(' AND ')}
         ORDER BY created_at DESC, id DESC LIMIT $${parameters.length}`,
        parameters,
      );
      return rows.map(mapMovement);
    });
  }
}
