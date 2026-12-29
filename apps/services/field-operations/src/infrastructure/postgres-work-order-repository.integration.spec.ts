import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, it } from 'node:test';
import postgres = require('postgres');
import {
  ConfiguredSlaPolicy,
  ServiceRequest,
  WorkOrderUseCases,
} from '@saas/field-operations-domain';
import { createFieldOperationsPostgresClient } from './postgres-client';
import { PostgresRegistryRepository } from './postgres-registry-repository';
import { PostgresServiceRequestRepository } from './postgres-service-request-repository';
import { PostgresWorkOrderRepository } from './postgres-work-order-repository';

const sql: postgres.Sql = createFieldOperationsPostgresClient();
const registry = new PostgresRegistryRepository(sql);
const requests = new PostgresServiceRequestRepository(sql);
const workOrders = new PostgresWorkOrderRepository(sql);

after(async () => {
  await sql.end({ timeout: 5 });
});

it('creates work orders atomically from triaged requests and applies SLA targets', async () => {
  const tenantId = randomUUID();
  const customerId = randomUUID();
  const siteId = randomUUID();
  const assetId = randomUUID();
  const requestId = randomUUID();
  const workOrderId = randomUUID();
  const createdAt = new Date('2026-12-28T10:00:00.000Z');

  try {
    await registry.createCustomer(tenantId, {
      id: customerId,
      tenantId,
      name: 'Acme',
      createdAt,
    });
    await registry.createSite(tenantId, {
      id: siteId,
      tenantId,
      customerId,
      name: 'Plant',
      addressLine1: '1 Industrial Way',
      city: 'Pune',
      postalCode: '411001',
      createdAt,
    });
    await registry.createAsset(tenantId, {
      id: assetId,
      tenantId,
      siteId,
      name: 'Cooling unit',
      serialNumber: 'COOL-002',
      status: 'in_service',
      createdAt,
    });

    const request = ServiceRequest.submit({
      id: requestId,
      tenantId,
      customerId,
      siteId,
      assetId,
      title: 'Cooling failure',
      description: 'The unit is not maintaining temperature.',
      createdAt,
    });
    await requests.create(request);
    const submitted = await requests.findById(tenantId, requestId);
    assert.ok(submitted);
    submitted.triage('high', 'Production impact confirmed');
    assert.equal(await requests.transition(submitted, 'submitted', submitted.version), true);

    const useCases = new WorkOrderUseCases(
      requests,
      workOrders,
      { generate: () => workOrderId },
      { now: () => new Date('2026-12-28T11:00:00.000Z') },
      new ConfiguredSlaPolicy({
        low: { responseMinutes: 2880, resolutionMinutes: 14400 },
        normal: { responseMinutes: 1440, resolutionMinutes: 7200 },
        high: { responseMinutes: 240, resolutionMinutes: 2880 },
        urgent: { responseMinutes: 60, resolutionMinutes: 480 },
      }),
    );

    const workOrder = await useCases.createFromServiceRequest(tenantId, requestId);
    assert.equal(workOrder.id, workOrderId);
    assert.equal(workOrder.status, 'open');
    assert.equal(workOrder.version, 1);
    assert.equal(workOrder.priority, 'high');
    assert.equal(workOrder.responseDueAt.toISOString(), '2026-12-28T15:00:00.000Z');
    assert.equal(workOrder.resolutionDueAt.toISOString(), '2026-12-30T11:00:00.000Z');
    assert.equal((await useCases.list(tenantId)).length, 1);
    assert.equal(await workOrders.findById(randomUUID(), workOrderId), null);

    const source = await requests.findById(tenantId, requestId);
    assert.ok(source);
    assert.equal(source.status, 'work_order_created');
    assert.equal(source.version, 3);

    const started = await useCases.start(tenantId, workOrderId);
    assert.equal(started.status, 'in_progress');
    assert.equal(started.version, 2);
    await assert.rejects(
      useCases.complete(tenantId, workOrderId),
      /Work Order completion requires the latest verification to be approved/,
    );
    const remainsInProgress = await useCases.find(tenantId, workOrderId);
    assert.equal(remainsInProgress.status, 'in_progress');
    assert.equal(remainsInProgress.version, 2);

    await assert.rejects(useCases.createFromServiceRequest(tenantId, requestId));
    assert.equal((await useCases.list(tenantId)).length, 1);
  } finally {
    await sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
      await tx.unsafe('DELETE FROM field_operations.work_orders WHERE tenant_id = $1 AND id = $2', [
        tenantId,
        workOrderId,
      ]);
      await tx.unsafe(
        'DELETE FROM field_operations.service_requests WHERE tenant_id = $1 AND id = $2',
        [tenantId, requestId],
      );
      await tx.unsafe('DELETE FROM field_operations.assets WHERE tenant_id = $1 AND id = $2', [
        tenantId,
        assetId,
      ]);
      await tx.unsafe('DELETE FROM field_operations.sites WHERE tenant_id = $1 AND id = $2', [
        tenantId,
        siteId,
      ]);
      await tx.unsafe('DELETE FROM field_operations.customers WHERE tenant_id = $1 AND id = $2', [
        tenantId,
        customerId,
      ]);
    });
  }
});
