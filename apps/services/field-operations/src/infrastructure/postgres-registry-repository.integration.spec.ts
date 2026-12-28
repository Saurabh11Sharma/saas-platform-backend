import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, it } from 'node:test';
import postgres = require('postgres');
import { createFieldOperationsPostgresClient } from './postgres-client';
import { PostgresRegistryRepository } from './postgres-registry-repository';

const sql: postgres.Sql = createFieldOperationsPostgresClient();
const repository = new PostgresRegistryRepository(sql);

after(async () => {
  await sql.end({ timeout: 5 });
});

it('enforces row-level tenant isolation and composite same-tenant foreign keys', async () => {
  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const customerId = randomUUID();
  const siteId = randomUUID();
  const assetId = randomUUID();
  const createdAt = new Date();

  try {
    const customer = {
      id: customerId,
      tenantId: tenantA,
      name: 'Acme',
      createdAt,
    };
    await repository.createCustomer(tenantA, customer);
    assert.equal((await repository.findCustomerById(tenantA, customerId))?.name, 'Acme');
    assert.equal(await repository.findCustomerById(tenantB, customerId), null);

    const rlsHiddenRows = await sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [tenantB]);
      return tx.unsafe('SELECT id FROM field_operations.customers WHERE id = $1', [customerId]);
    });
    assert.equal(rlsHiddenRows.length, 0);
    assert.equal((await repository.listCustomers(tenantA)).length, 1);
    assert.equal((await repository.listCustomers(tenantB)).length, 0);

    const site = {
      id: siteId,
      tenantId: tenantA,
      customerId,
      name: 'Plant',
      addressLine1: '1 Industrial Way',
      city: 'Pune',
      postalCode: '411001',
      createdAt,
    };
    await repository.createSite(tenantA, site);
    assert.equal((await repository.findSiteById(tenantA, siteId))?.customerId, customerId);
    assert.equal(await repository.findSiteById(tenantB, siteId), null);
    assert.equal((await repository.listSitesForCustomer(tenantA, customerId)).length, 1);
    assert.equal((await repository.listSitesForCustomer(tenantB, customerId)).length, 0);

    await repository.createAsset(tenantA, {
      id: assetId,
      tenantId: tenantA,
      siteId,
      name: 'HVAC',
      serialNumber: 'HVAC-001',
      status: 'in_service',
      createdAt,
    });

    assert.equal((await repository.listAssetsForSite(tenantA, siteId)).length, 1);
    assert.equal((await repository.listAssetsForSite(tenantB, siteId)).length, 0);

    await assert.rejects(repository.createCustomer(tenantB, customer), /matching tenant scope/);
    await assert.rejects(
      sql.begin(async (tx) => {
        await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [tenantB]);
        await tx.unsafe(
          'INSERT INTO field_operations.sites (tenant_id, customer_id, name, address_line1, city, postal_code) VALUES ($1, $2, $3, $4, $5, $6)',
          [tenantB, customerId, 'Cross-tenant site', '1 Road', 'Pune', '411001'],
        );
      }),
      (error: unknown) =>
        typeof error === 'object' &&
        error !== null &&
        (error as { code?: string }).code === '23503',
    );
  } finally {
    await sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [tenantA]);
      await tx.unsafe('DELETE FROM field_operations.assets WHERE tenant_id = $1 AND id = $2', [
        tenantA,
        assetId,
      ]);
      await tx.unsafe('DELETE FROM field_operations.sites WHERE tenant_id = $1 AND id = $2', [
        tenantA,
        siteId,
      ]);
      await tx.unsafe('DELETE FROM field_operations.customers WHERE tenant_id = $1 AND id = $2', [
        tenantA,
        customerId,
      ]);
    });
  }
});
