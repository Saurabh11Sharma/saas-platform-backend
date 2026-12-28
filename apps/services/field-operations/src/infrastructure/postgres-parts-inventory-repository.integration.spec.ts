import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, it } from 'node:test';
import postgres = require('postgres');
import {
  ConfiguredSlaPolicy,
  PartsInventoryUseCases,
  ServiceRequest,
  WorkOrderUseCases,
  WorkOrderNotReservableError,
} from '@saas/field-operations-domain';
import { createFieldOperationsPostgresClient } from './postgres-client';
import { PostgresRegistryRepository } from './postgres-registry-repository';
import { PostgresServiceRequestRepository } from './postgres-service-request-repository';
import { PostgresWorkOrderRepository } from './postgres-work-order-repository';
import { PostgresPartsInventoryRepository } from './postgres-parts-inventory-repository';

const sql: postgres.Sql = createFieldOperationsPostgresClient();
const registry = new PostgresRegistryRepository(sql);
const requests = new PostgresServiceRequestRepository(sql);
const orders = new PostgresWorkOrderRepository(sql);
const inventory = new PostgresPartsInventoryRepository(sql);

after(async () => {
  await sql.end({ timeout: 5 });
});

it('prevents overselling and atomically reserves, releases and consumes parts with immutable movement history', async () => {
  const tenantId = randomUUID();
  const customerId = randomUUID();
  const siteId = randomUUID();
  const requestIds = [randomUUID(), randomUUID(), randomUUID()];
  const workOrderIds = [...requestIds].map(() => randomUUID());
  const now = new Date('2026-12-28T08:00:00Z');
  const orderIdQueue = [...workOrderIds];
  const sla = new ConfiguredSlaPolicy({
    low: { responseMinutes: 60, resolutionMinutes: 480 },
    normal: { responseMinutes: 60, resolutionMinutes: 480 },
    high: { responseMinutes: 60, resolutionMinutes: 480 },
    urgent: { responseMinutes: 30, resolutionMinutes: 240 },
  });

  try {
    await registry.createCustomer(tenantId, {
      id: customerId,
      tenantId,
      name: 'Parts customer',
      createdAt: now,
    });
    await registry.createSite(tenantId, {
      id: siteId,
      tenantId,
      customerId,
      name: 'Factory',
      addressLine1: '1 Industrial Way',
      city: 'Pune',
      postalCode: '411001',
      createdAt: now,
    });

    for (const id of requestIds) {
      const request = ServiceRequest.submit({
        id,
        tenantId,
        customerId,
        siteId,
        title: 'Equipment repair',
        description: 'Replace worn component',
        createdAt: now,
      });
      await requests.create(request);
      const current = await requests.findById(tenantId, id);
      assert.ok(current);
      current.triage('normal', 'Repair accepted');
      assert.equal(await requests.transition(current, 'submitted', current.version), true);
    }

    const workOrderCases = new WorkOrderUseCases(
      requests,
      orders,
      { generate: () => orderIdQueue.shift()! },
      { now: () => new Date('2026-12-28T09:00:00Z') },
      sla,
    );
    const workOrders = await Promise.all(
      requestIds.map((id) => workOrderCases.createFromServiceRequest(tenantId, id)),
    );

    let nextId = 0;
    const useCases = new PartsInventoryUseCases({
      repository: inventory,
      workOrders: orders,
      ids: { generate: () => randomUUID() },
      clock: { now: () => new Date(Date.now() + nextId++ * 1000) },
    });

    const part = await useCases.createPart({
      tenantId,
      sku: 'FILTER-22',
      name: 'Air filter',
      unit: 'EA',
    });
    assert.equal(part.id.length > 0, true);
    const location = await useCases.createLocation({
      tenantId,
      code: 'MAIN',
      name: 'Main warehouse',
    });
    assert.equal(location.id.length > 0, true);

    const received = await useCases.receiveStock({
      tenantId,
      partId: part.id,
      locationId: location.id,
      quantity: 10,
      reference: 'GRN-100',
    });
    assert.equal(received.onHand, 10);
    assert.equal(received.reserved, 0);

    const race = await Promise.allSettled([
      useCases.reserve({
        tenantId,
        workOrderId: workOrders[0].id,
        partId: part.id,
        locationId: location.id,
        quantity: 7,
      }),
      useCases.reserve({
        tenantId,
        workOrderId: workOrders[1].id,
        partId: part.id,
        locationId: location.id,
        quantity: 7,
      }),
    ]);
    assert.equal(race.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(race.filter((result) => result.status === 'rejected').length, 1);
    const winner = race.find(
      (result): result is PromiseFulfilledResult<Awaited<ReturnType<typeof useCases.reserve>>> =>
        result.status === 'fulfilled',
    )!.value;
    const winnerIndex = race.findIndex((result) => result.status === 'fulfilled');
    const winnerOrder = workOrders[winnerIndex];
    const otherOrder = workOrders[winnerIndex === 0 ? 1 : 0];

    let balance = await useCases.balance(tenantId, location.id, part.id);
    assert.equal(balance.onHand, 10);
    assert.equal(balance.reserved, 7);
    assert.equal(balance.available, 3);
    assert.equal(
      await inventory.findBalance(randomUUID(), location.id, part.id),
      null,
    );

    await assert.rejects(
      useCases.adjustStock({
        tenantId,
        partId: part.id,
        locationId: location.id,
        deltaOnHand: -4,
        reason: 'Attempt to reduce stock below reservations',
      }),
      /Available stock is insufficient/,
    );

    const released = await useCases.release(tenantId, winner.id, 'Part returned to shelf');
    assert.equal(released.status, 'released');
    balance = await useCases.balance(tenantId, location.id, part.id);
    assert.equal(balance.available, 10);
    assert.equal(balance.reserved, 0);

    const secondReservation = await useCases.reserve({
      tenantId,
      workOrderId: otherOrder.id,
      partId: part.id,
      locationId: location.id,
      quantity: 4,
    });
    const consumed = await useCases.consume(tenantId, secondReservation.id);
    assert.equal(consumed.status, 'consumed');
    balance = await useCases.balance(tenantId, location.id, part.id);
    assert.equal(balance.onHand, 6);
    assert.equal(balance.reserved, 0);

    const completionReservation = await useCases.reserve({
      tenantId,
      workOrderId: winnerOrder.id,
      partId: part.id,
      locationId: location.id,
      quantity: 2,
    });
    const inProgress = await orders.findById(tenantId, winnerOrder.id);
    assert.ok(inProgress);
    inProgress.start();
    assert.equal(await orders.transition(inProgress, 'open', inProgress.version), true);

    const completing = await orders.findById(tenantId, winnerOrder.id);
    assert.ok(completing);
    completing.complete(new Date('2026-12-28T12:00:00Z'));
    await assert.rejects(
      orders.transition(completing, 'in_progress', completing.version),
      /Work Order cannot close while parts remain reserved/,
    );

    await useCases.release(tenantId, completionReservation.id, 'Unused after inspection');
    const readyToComplete = await orders.findById(tenantId, winnerOrder.id);
    assert.ok(readyToComplete);
    readyToComplete.complete(new Date('2026-12-28T13:00:00Z'));
    assert.equal(
      await orders.transition(readyToComplete, 'in_progress', readyToComplete.version),
      true,
    );
    await assert.rejects(
      useCases.reserve({
        tenantId,
        workOrderId: winnerOrder.id,
        partId: part.id,
        locationId: location.id,
        quantity: 1,
      }),
      WorkOrderNotReservableError,
    );

    const history = await useCases.movementHistory(tenantId, { workOrderId: winnerOrder.id });
    assert.ok(history.some((movement) => movement.type === 'reservation'));
    assert.ok(history.some((movement) => movement.type === 'release'));
    assert.equal(await useCases.reservationsForWorkOrder(tenantId, winnerOrder.id).then((items) => items.length), 2);

    await assert.rejects(
      sql.begin(async (tx) => {
        await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
        await tx.unsafe(
          'UPDATE field_operations.stock_movements SET reason = $1 WHERE tenant_id = $2 AND id = $3::uuid',
          ['tampered', tenantId, history[0].id],
        );
      }),
      /stock movement history is append-only/,
    );
  } finally {
    await sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
      await tx.unsafe('DELETE FROM field_operations.stock_movements WHERE tenant_id = $1', [tenantId]);
      await tx.unsafe('DELETE FROM field_operations.parts_reservations WHERE tenant_id = $1', [tenantId]);
      await tx.unsafe('DELETE FROM field_operations.inventory_balances WHERE tenant_id = $1', [tenantId]);
      await tx.unsafe('DELETE FROM field_operations.parts WHERE tenant_id = $1', [tenantId]);
      await tx.unsafe('DELETE FROM field_operations.stock_locations WHERE tenant_id = $1', [tenantId]);
      await tx.unsafe('DELETE FROM field_operations.work_orders WHERE tenant_id = $1', [tenantId]);
      await tx.unsafe('DELETE FROM field_operations.service_requests WHERE tenant_id = $1', [tenantId]);
      await tx.unsafe('DELETE FROM field_operations.sites WHERE tenant_id = $1', [tenantId]);
      await tx.unsafe('DELETE FROM field_operations.customers WHERE tenant_id = $1', [tenantId]);
    });
  }
});
