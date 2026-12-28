import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Asset, Customer, Site } from '../domain/registry';
import { RegistryResourceNotFoundError, RegistryUseCases } from './registry-use-cases';
import { RegistryRepository } from './ports/registry-repository';

const now = new Date('2026-12-27T12:00:00.000Z');

function harness() {
  const customers = new Map<string, Customer>();
  const sites = new Map<string, Site>();
  const assets = new Map<string, Asset>();
  const writes: string[] = [];
  let nextId = 0;

  const repository: RegistryRepository = {
    async createCustomer(tenantId, value) {
      assert.equal(value.tenantId, tenantId);
      customers.set(`${tenantId}:${value.id}`, value);
      writes.push('customer');
    },
    async findCustomerById(tenantId, id) {
      return customers.get(`${tenantId}:${id}`) ?? null;
    },
    async listCustomers(tenantId) {
      return [...customers.values()].filter((customer) => customer.tenantId === tenantId);
    },
    async createSite(tenantId, value) {
      assert.equal(value.tenantId, tenantId);
      sites.set(`${tenantId}:${value.id}`, value);
      writes.push('site');
    },
    async findSiteById(tenantId, id) {
      return sites.get(`${tenantId}:${id}`) ?? null;
    },
    async listSitesForCustomer(tenantId, customerId) {
      return [...sites.values()].filter(
        (site) => site.tenantId === tenantId && site.customerId === customerId,
      );
    },
    async createAsset(tenantId, value) {
      assert.equal(value.tenantId, tenantId);
      assets.set(`${tenantId}:${value.id}`, value);
      writes.push('asset');
    },
    async listAssetsForSite(tenantId, siteId) {
      return [...assets.values()].filter(
        (asset) => asset.tenantId === tenantId && asset.siteId === siteId,
      );
    },
  };

  const useCases = new RegistryUseCases({
    repository,
    ids: { generate: () => `registry-${++nextId}` },
    clock: { now: () => new Date(now) },
  });
  return { useCases, customers, sites, assets, writes };
}

describe('RegistryUseCases', () => {
  it('creates a customer in the explicit tenant scope', async () => {
    const h = harness();
    const customer = await h.useCases.createCustomer({
      tenantId: 'tenant-a',
      name: 'Acme',
    });
    assert.equal(customer.tenantId, 'tenant-a');
    assert.equal(h.customers.get('tenant-a:registry-1'), customer);
    assert.deepEqual(h.writes, ['customer']);
  });

  it('lists only customers in the requested tenant', async () => {
    const h = harness();
    await h.useCases.createCustomer({ tenantId: 'tenant-a', name: 'Acme' });
    await h.useCases.createCustomer({ tenantId: 'tenant-b', name: 'Private' });
    const customers = await h.useCases.listCustomers('tenant-a');
    assert.deepEqual(
      customers.map((customer) => customer.name),
      ['Acme'],
    );
  });

  it('creates a site only when its customer exists in the same tenant', async () => {
    const h = harness();
    const customer = await h.useCases.createCustomer({
      tenantId: 'tenant-a',
      name: 'Acme',
    });
    const site = await h.useCases.createSite({
      tenantId: 'tenant-a',
      customerId: customer.id,
      name: 'Plant',
      addressLine1: '1 Industrial Way',
      city: 'Pune',
      postalCode: '411001',
    });
    assert.equal(site.customerId, customer.id);
    assert.equal(h.sites.get(`tenant-a:${site.id}`), site);
  });

  it('lists sites only for an existing customer in the requested tenant', async () => {
    const h = harness();
    const customer = await h.useCases.createCustomer({ tenantId: 'tenant-a', name: 'Acme' });
    await h.useCases.createSite({
      tenantId: 'tenant-a',
      customerId: customer.id,
      name: 'Plant',
      addressLine1: '1 Industrial Way',
      city: 'Pune',
      postalCode: '411001',
    });
    assert.equal((await h.useCases.listSitesForCustomer('tenant-a', customer.id)).length, 1);
    await assert.rejects(
      h.useCases.listSitesForCustomer('tenant-b', customer.id),
      RegistryResourceNotFoundError,
    );
  });

  it('does not resolve a customer from another tenant', async () => {
    const h = harness();
    const customer = await h.useCases.createCustomer({
      tenantId: 'tenant-a',
      name: 'Private',
    });
    await assert.rejects(
      h.useCases.createSite({
        tenantId: 'tenant-b',
        customerId: customer.id,
        name: 'Intruder',
        addressLine1: '1 Industrial Way',
        city: 'Pune',
        postalCode: '411001',
      }),
      RegistryResourceNotFoundError,
    );
    assert.deepEqual(h.writes, ['customer']);
  });

  it('creates an asset only when its site exists in the same tenant', async () => {
    const h = harness();
    const customer = await h.useCases.createCustomer({
      tenantId: 'tenant-a',
      name: 'Acme',
    });
    const site = await h.useCases.createSite({
      tenantId: 'tenant-a',
      customerId: customer.id,
      name: 'Plant',
      addressLine1: '1 Industrial Way',
      city: 'Pune',
      postalCode: '411001',
    });
    const asset = await h.useCases.createAsset({
      tenantId: 'tenant-a',
      siteId: site.id,
      name: 'HVAC',
      serialNumber: 'hvac-001',
    });
    assert.equal(asset.siteId, site.id);
    assert.equal(h.assets.get(`tenant-a:${asset.id}`), asset);
    assert.equal(asset.serialNumber, 'HVAC-001');
  });

  it('lists assets only for an existing site in the requested tenant', async () => {
    const h = harness();
    const customer = await h.useCases.createCustomer({ tenantId: 'tenant-a', name: 'Acme' });
    const site = await h.useCases.createSite({
      tenantId: 'tenant-a',
      customerId: customer.id,
      name: 'Plant',
      addressLine1: '1 Industrial Way',
      city: 'Pune',
      postalCode: '411001',
    });
    await h.useCases.createAsset({
      tenantId: 'tenant-a',
      siteId: site.id,
      name: 'HVAC',
      serialNumber: 'HVAC-001',
    });
    assert.equal((await h.useCases.listAssetsForSite('tenant-a', site.id)).length, 1);
    await assert.rejects(
      h.useCases.listAssetsForSite('tenant-b', site.id),
      RegistryResourceNotFoundError,
    );
  });

  it('does not resolve a site from another tenant for asset creation', async () => {
    const h = harness();
    const customer = await h.useCases.createCustomer({
      tenantId: 'tenant-a',
      name: 'Acme',
    });
    const site = await h.useCases.createSite({
      tenantId: 'tenant-a',
      customerId: customer.id,
      name: 'Plant',
      addressLine1: '1 Industrial Way',
      city: 'Pune',
      postalCode: '411001',
    });
    await assert.rejects(
      h.useCases.createAsset({
        tenantId: 'tenant-b',
        siteId: site.id,
        name: 'Intruder',
        serialNumber: 'A-1',
      }),
      RegistryResourceNotFoundError,
    );
    assert.deepEqual(h.writes, ['customer', 'site']);
  });

  it('uses the clock port for creation timestamps', async () => {
    const h = harness();
    const customer = await h.useCases.createCustomer({
      tenantId: 'tenant-a',
      name: 'Acme',
    });
    assert.equal(customer.createdAt.toISOString(), now.toISOString());
  });
});
