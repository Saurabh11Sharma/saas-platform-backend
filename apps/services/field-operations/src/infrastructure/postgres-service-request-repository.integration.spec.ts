import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, it } from 'node:test';
import postgres = require('postgres');
import { ServiceRequest } from '@saas/field-operations-domain';
import { createFieldOperationsPostgresClient } from './postgres-client';
import { PostgresRegistryRepository } from './postgres-registry-repository';
import { PostgresServiceRequestRepository } from './postgres-service-request-repository';

const sql: postgres.Sql = createFieldOperationsPostgresClient();
const registry = new PostgresRegistryRepository(sql);
const requests = new PostgresServiceRequestRepository(sql);

after(async () => {
  await sql.end({ timeout: 5 });
});

it(
  'persists service requests with tenant isolation, same-site asset references and versioned transitions',
  async () => {
    const tenantA = randomUUID();
    const tenantB = randomUUID();
    const customerId = randomUUID();
    const siteId = randomUUID();
    const assetId = randomUUID();
    const requestId = randomUUID();
    const createdAt = new Date();

    try {
      await registry.createCustomer(tenantA, {
        id: customerId,
        tenantId: tenantA,
        name: 'Acme',
        createdAt,
      });
      await registry.createSite(tenantA, {
        id: siteId,
        tenantId: tenantA,
        customerId,
        name: 'Plant',
        addressLine1: '1 Industrial Way',
        city: 'Pune',
        postalCode: '411001',
        createdAt,
      });
      await registry.createAsset(tenantA, {
        id: assetId,
        tenantId: tenantA,
        siteId,
        name: 'Cooling unit',
        serialNumber: 'COOL-001',
        status: 'in_service',
        createdAt,
      });

      const request = ServiceRequest.submit({
        id: requestId,
        tenantId: tenantA,
        customerId,
        siteId,
        assetId,
        title: 'Cooling failure',
        description: 'The unit is not maintaining temperature.',
        createdAt,
      });
      await requests.create(request);

      const found = await requests.findById(tenantA, requestId);
      assert.ok(found);
      assert.equal(found.assetId, assetId);
      assert.equal(found.status, 'submitted');
      assert.equal(found.version, 1);
      assert.equal(await requests.findById(tenantB, requestId), null);
      assert.equal((await requests.list(tenantA)).length, 1);
      assert.equal((await requests.list(tenantB)).length, 0);

      found.triage('normal', 'Initial assessment complete');
      assert.equal(await requests.transition(found, 'submitted', found.version), true);

      const competingCopyA = await requests.findById(tenantA, requestId);
      const competingCopyB = await requests.findById(tenantA, requestId);
      assert.ok(competingCopyA);
      assert.ok(competingCopyB);
      assert.equal(competingCopyA.status, 'triaged');
      assert.equal(competingCopyA.version, 2);

      competingCopyA.triage('high', 'Production impact confirmed');
      assert.equal(
        await requests.transition(competingCopyA, 'triaged', competingCopyA.version),
        true,
      );
      competingCopyB.triage('urgent', 'Safety risk identified');
      assert.equal(
        await requests.transition(competingCopyB, 'triaged', competingCopyB.version),
        false,
      );

      const persisted = await requests.findById(tenantA, requestId);
      assert.ok(persisted);
      assert.equal(persisted.status, 'triaged');
      assert.equal(persisted.priority, 'high');
      assert.equal(persisted.triageNote, 'Production impact confirmed');
      assert.equal(persisted.cancellationReason, undefined);
      assert.equal(persisted.version, 3);

      await assert.rejects(
        requests.create(
          ServiceRequest.submit({
            id: randomUUID(),
            tenantId: tenantB,
            customerId,
            siteId,
            title: 'Cross-tenant request',
            description: 'This must be rejected.',
            createdAt,
          }),
        ),
        (error: unknown) =>
          typeof error === 'object' &&
          error !== null &&
          (error as { code?: string }).code === '23503',
      );
    } finally {
      await sql.begin(async (tx) => {
        await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [tenantA]);
        await tx.unsafe(
          'DELETE FROM field_operations.service_requests WHERE tenant_id = $1 AND id = $2',
          [tenantA, requestId],
        );
        await tx.unsafe(
          'DELETE FROM field_operations.assets WHERE tenant_id = $1 AND id = $2',
          [tenantA, assetId],
        );
        await tx.unsafe(
          'DELETE FROM field_operations.sites WHERE tenant_id = $1 AND id = $2',
          [tenantA, siteId],
        );
        await tx.unsafe(
          'DELETE FROM field_operations.customers WHERE tenant_id = $1 AND id = $2',
          [tenantA, customerId],
        );
      });
    }
  },
);
