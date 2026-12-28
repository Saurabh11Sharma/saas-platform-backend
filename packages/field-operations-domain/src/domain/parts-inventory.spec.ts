import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  InventoryBalance,
  PartCatalogItem,
  PartsInventoryValidationError,
  PartsReservation,
  StockLocation,
  StockMovement,
  validateInventoryQuantity,
} from './parts-inventory';

const at = (value: string) => new Date(value);
const createdAt = at('2026-12-28T08:00:00Z');

describe('Parts inventory domain', () => {
  it('normalizes part SKUs and stock location codes', () => {
    const part = PartCatalogItem.create({
      id: 'part-1',
      tenantId: 'tenant-1',
      sku: ' filter-22 ',
      name: 'Air filter',
      unit: ' ea ',
      createdAt,
    });
    const location = StockLocation.create({
      id: 'location-1',
      tenantId: 'tenant-1',
      code: ' main ',
      name: 'Main warehouse',
      createdAt,
    });
    assert.equal(part.sku, 'FILTER-22');
    assert.equal(part.unit, 'EA');
    assert.equal(location.code, 'MAIN');
    assert.equal(part.active, true);
    assert.equal(location.active, true);
  });

  it('rejects invalid codes and quantities with unsupported precision', () => {
    assert.throws(
      () =>
        PartCatalogItem.create({
          id: 'part-1',
          tenantId: 'tenant-1',
          sku: 'bad sku',
          name: 'Air filter',
          unit: 'EA',
          createdAt,
        }),
      PartsInventoryValidationError,
    );
    assert.throws(() => validateInventoryQuantity(0), PartsInventoryValidationError);
    assert.throws(() => validateInventoryQuantity(1.0001), PartsInventoryValidationError);
    assert.equal(validateInventoryQuantity(1.125), 1.125);
  });

  it('keeps reserved stock within on-hand quantity and exposes available stock', () => {
    const balance = InventoryBalance.create({
      tenantId: 'tenant-1',
      locationId: 'location-1',
      partId: 'part-1',
      onHand: 10,
      reserved: 4.25,
      version: 3,
    });
    assert.equal(balance.available, 5.75);
    assert.throws(
      () =>
        InventoryBalance.create({
          tenantId: 'tenant-1',
          locationId: 'location-1',
          partId: 'part-1',
          onHand: 2,
          reserved: 3,
          version: 1,
        }),
      PartsInventoryValidationError,
    );
  });

  it('retains release or consumption history with valid lifecycle metadata', () => {
    const released = PartsReservation.create({
      id: 'reservation-1',
      tenantId: 'tenant-1',
      workOrderId: 'work-order-1',
      locationId: 'location-1',
      partId: 'part-1',
      quantity: 2,
      createdAt,
    });
    released.release('Part no longer required', at('2026-12-28T09:00:00Z'));
    assert.equal(released.status, 'released');
    assert.equal(released.releaseReason, 'Part no longer required');
    assert.throws(
      () => released.release('Again', at('2026-12-28T10:00:00Z')),
      PartsInventoryValidationError,
    );

    const consumed = PartsReservation.create({
      id: 'reservation-2',
      tenantId: 'tenant-1',
      workOrderId: 'work-order-1',
      locationId: 'location-1',
      partId: 'part-1',
      quantity: 1,
      createdAt,
    });
    consumed.consume(at('2026-12-28T10:00:00Z'));
    assert.equal(consumed.status, 'consumed');
    assert.throws(
      () => consumed.release('Too late', at('2026-12-28T11:00:00Z')),
      PartsInventoryValidationError,
    );
  });

  it('rejects incomplete reservation release metadata and impossible dates', () => {
    assert.throws(
      () =>
        PartsReservation.create({
          id: 'reservation-1',
          tenantId: 'tenant-1',
          workOrderId: 'work-order-1',
          locationId: 'location-1',
          partId: 'part-1',
          quantity: 1,
          status: 'released',
          releasedAt: at('2026-12-28T09:00:00Z'),
          createdAt,
        }),
      PartsInventoryValidationError,
    );
    assert.throws(
      () =>
        PartsReservation.create({
          id: 'reservation-2',
          tenantId: 'tenant-1',
          workOrderId: 'work-order-1',
          locationId: 'location-1',
          partId: 'part-1',
          quantity: 1,
          status: 'consumed',
          consumedAt: at('2026-12-28T07:00:00Z'),
          createdAt,
        }),
      PartsInventoryValidationError,
    );
  });

  it('validates append-only movement semantics and signed balance deltas', () => {
    const receipt = StockMovement.create({
      id: 'movement-1',
      tenantId: 'tenant-1',
      type: 'receipt',
      locationId: 'location-1',
      partId: 'part-1',
      quantity: 5,
      deltaOnHand: 5,
      deltaReserved: 0,
      createdAt,
    });
    assert.equal(receipt.deltaOnHand, 5);
    const consumption = StockMovement.create({
      id: 'movement-2',
      tenantId: 'tenant-1',
      type: 'consumption',
      locationId: 'location-1',
      partId: 'part-1',
      workOrderId: 'work-order-1',
      reservationId: 'reservation-1',
      quantity: 2,
      deltaOnHand: -2,
      deltaReserved: -2,
      createdAt,
    });
    assert.equal(consumption.deltaReserved, -2);
    assert.throws(
      () =>
        StockMovement.create({
          id: 'movement-3',
          tenantId: 'tenant-1',
          type: 'consumption',
          locationId: 'location-1',
          partId: 'part-1',
          workOrderId: 'work-order-1',
          reservationId: 'reservation-1',
          quantity: 2,
          deltaOnHand: 0,
          deltaReserved: -2,
          createdAt,
        }),
      PartsInventoryValidationError,
    );
  });
});
