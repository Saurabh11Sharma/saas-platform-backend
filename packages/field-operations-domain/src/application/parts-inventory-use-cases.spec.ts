import assert from 'node:assert/strict';
import { it } from 'node:test';
import {
  InsufficientStockError,
  InventoryBalance,
  PartCatalogItem,
  PartsInventoryRepository,
  PartsInventoryUseCases,
  PartsReservation,
  StockLocation,
  StockMovement,
  WorkOrderNotReservableError,
} from '../index';
import { WorkOrder } from '../domain/work-order';

const at = (value: string) => new Date(value);
const tenantId = 'tenant-1';
const locationId = 'location-1';
const partId = 'part-1';
const workOrderId = 'work-order-1';

function fixture(status: 'open' | 'in_progress' | 'completed' | 'cancelled' = 'open') {
  const createdAt = at('2026-12-28T08:00:00Z');
  const part = PartCatalogItem.create({
    id: partId,
    tenantId,
    sku: 'FILTER-22',
    name: 'Air filter',
    unit: 'EA',
    createdAt,
  });
  const location = StockLocation.create({
    id: locationId,
    tenantId,
    code: 'MAIN',
    name: 'Main warehouse',
    createdAt,
  });
  const workOrder = WorkOrder.create({
    id: workOrderId,
    tenantId,
    serviceRequestId: 'request-1',
    customerId: 'customer-1',
    siteId: 'site-1',
    title: 'Repair',
    description: 'Repair equipment',
    priority: 'normal',
    status,
    createdAt,
    responseDueAt: at('2026-12-28T09:00:00Z'),
    resolutionDueAt: at('2026-12-28T12:00:00Z'),
    completedAt: status === 'completed' ? at('2026-12-28T10:00:00Z') : undefined,
    cancellationReason: status === 'cancelled' ? 'No longer required' : undefined,
  });

  let balance = InventoryBalance.create({
    tenantId,
    locationId,
    partId,
    onHand: 0,
    reserved: 0,
    version: 1,
  });
  const parts = new Map([[partId, part]]);
  const locations = new Map([[locationId, location]]);
  const reservations = new Map<string, PartsReservation>();
  const movements: StockMovement[] = [];
  let reserveCalls = 0;

  const repository: PartsInventoryRepository = {
    createPart: async (item) => {
      parts.set(item.id, item);
    },
    findPartById: async (scope, id) => (scope === tenantId ? (parts.get(id) ?? null) : null),
    listParts: async (scope) => (scope === tenantId ? [...parts.values()] : []),
    deactivatePart: async (scope, id) => {
      if (scope !== tenantId || !parts.has(id)) return false;
      const item = parts.get(id)!;
      if (!item.active) return false;
      item.deactivate();
      return true;
    },
    createLocation: async (item) => {
      locations.set(item.id, item);
    },
    findLocationById: async (scope, id) =>
      scope === tenantId ? (locations.get(id) ?? null) : null,
    listLocations: async (scope) => (scope === tenantId ? [...locations.values()] : []),
    deactivateLocation: async (scope, id) => {
      if (scope !== tenantId || !locations.has(id)) return false;
      const item = locations.get(id)!;
      if (!item.active) return false;
      item.deactivate();
      return true;
    },
    findBalance: async (scope, loc, partKey) =>
      scope === tenantId && loc === locationId && partKey === partId ? balance : null,
    listBalances: async (scope) => (scope === tenantId ? [balance] : []),
    receiveStock: async (movement) => {
      movements.push(movement);
      balance = InventoryBalance.create({
        tenantId,
        locationId,
        partId,
        onHand: balance.onHand + movement.quantity,
        reserved: balance.reserved,
        version: balance.version + 1,
      });
      return balance;
    },
    adjustStock: async (movement) => {
      if (balance.onHand + movement.deltaOnHand < balance.reserved) {
        throw new InsufficientStockError();
      }
      movements.push(movement);
      balance = InventoryBalance.create({
        tenantId,
        locationId,
        partId,
        onHand: balance.onHand + movement.deltaOnHand,
        reserved: balance.reserved,
        version: balance.version + 1,
      });
      return balance;
    },
    reserveStock: async (reservation, movement) => {
      reserveCalls += 1;
      if (balance.available < reservation.quantity) throw new InsufficientStockError();
      reservations.set(reservation.id, reservation);
      movements.push(movement);
      balance = InventoryBalance.create({
        tenantId,
        locationId,
        partId,
        onHand: balance.onHand,
        reserved: balance.reserved + reservation.quantity,
        version: balance.version + 1,
      });
      return balance;
    },
    releaseStock: async (reservation, movement, expectedVersion) => {
      if (
        reservation.version !== expectedVersion ||
        reservations.get(reservation.id)?.status !== 'released'
      ) return false;
      movements.push(movement);
      balance = InventoryBalance.create({
        tenantId,
        locationId,
        partId,
        onHand: balance.onHand,
        reserved: balance.reserved - reservation.quantity,
        version: balance.version + 1,
      });
      return true;
    },
    consumeStock: async (reservation, movement, expectedVersion) => {
      if (
        reservation.version !== expectedVersion ||
        reservations.get(reservation.id)?.status !== 'consumed'
      ) return false;
      movements.push(movement);
      balance = InventoryBalance.create({
        tenantId,
        locationId,
        partId,
        onHand: balance.onHand - reservation.quantity,
        reserved: balance.reserved - reservation.quantity,
        version: balance.version + 1,
      });
      return true;
    },
    findReservation: async (scope, id) =>
      scope === tenantId ? (reservations.get(id) ?? null) : null,
    listReservationsForWorkOrder: async (scope, id) =>
      scope === tenantId
        ? [...reservations.values()].filter((item) => item.workOrderId === id)
        : [],
    listMovements: async (scope) => (scope === tenantId ? [...movements] : []),
  };

  let nextId = 0;
  const useCases = new PartsInventoryUseCases({
    repository,
    workOrders: {
      findById: async (scope, id) =>
        scope === tenantId && id === workOrderId ? workOrder : null,
    },
    ids: { generate: () => `generated-${++nextId}` },
    clock: { now: () => at('2026-12-28T10:00:00Z') },
  });
  return {
    useCases,
    balance: () => balance,
    movements: () => movements,
    reservations: () => [...reservations.values()],
    reserveCalls: () => reserveCalls,
  };
}

it(
  'receives, reserves, releases and consumes stock with a movement for every balance change',
  async () => {
    const test = fixture();
    const received = await test.useCases.receiveStock({
      tenantId,
      partId,
      locationId,
      quantity: 10,
      reference: 'GRN-100',
    });
    assert.equal(received.onHand, 10);
    assert.equal(received.available, 10);

    const reserved = await test.useCases.reserve({
      tenantId,
      workOrderId,
      partId,
      locationId,
      quantity: 6,
    });
    assert.equal(reserved.status, 'reserved');
    assert.equal(test.balance().reserved, 6);
    assert.equal(test.balance().available, 4);

    const released = await test.useCases.release(tenantId, reserved.id, 'Part returned to shelf');
    assert.equal(released.status, 'released');
    assert.equal(test.balance().reserved, 0);
    assert.equal(test.balance().available, 10);

    const next = await test.useCases.reserve({
      tenantId,
      workOrderId,
      partId,
      locationId,
      quantity: 3,
    });
    const consumed = await test.useCases.consume(tenantId, next.id);
    assert.equal(consumed.status, 'consumed');
    assert.equal(test.balance().onHand, 7);
    assert.equal(test.balance().reserved, 0);
    assert.deepEqual(
      test.movements().map((movement) => movement.type),
      ['receipt', 'reservation', 'release', 'reservation', 'consumption'],
    );
  },
);

it('rejects insufficient stock before recording a reservation', async () => {
  const test = fixture();
  await test.useCases.receiveStock({ tenantId, partId, locationId, quantity: 2 });
  await assert.rejects(
    test.useCases.reserve({
      tenantId,
      workOrderId,
      partId,
      locationId,
      quantity: 3,
    }),
    InsufficientStockError,
  );
  assert.equal(test.reserveCalls(), 1);
  assert.equal(test.reservations().length, 0);
  assert.equal(test.balance().reserved, 0);
});

it('does not allow parts to be reserved for completed or cancelled Work Orders', async () => {
  for (const status of ['completed', 'cancelled'] as const) {
    const test = fixture(status);
    await assert.rejects(
      test.useCases.reserve({
        tenantId,
        workOrderId,
        partId,
        locationId,
        quantity: 1,
      }),
      WorkOrderNotReservableError,
    );
    assert.equal(test.reserveCalls(), 0);
  }
});

it(
  'supports audited positive and negative stock adjustments without consuming reserved stock',
  async () => {
    const test = fixture();
    await test.useCases.receiveStock({ tenantId, partId, locationId, quantity: 10 });
    const adjusted = await test.useCases.adjustStock({
      tenantId,
      partId,
      locationId,
      deltaOnHand: -2,
      reason: 'Cycle count correction',
    });
    assert.equal(adjusted.onHand, 8);
    await test.useCases.reserve({
      tenantId,
      workOrderId,
      partId,
      locationId,
      quantity: 6,
    });
    await assert.rejects(
      test.useCases.adjustStock({
        tenantId,
        partId,
        locationId,
        deltaOnHand: -3,
        reason: 'Invalid shrinkage correction',
      }),
      InsufficientStockError,
    );
    assert.equal(test.balance().onHand, 8);
    assert.equal(test.balance().reserved, 6);
  },
);
