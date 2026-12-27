import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Asset, Customer, RegistryValidationError, Site } from './registry';

const createdAt = new Date('2026-01-01T00:00:00.000Z');

describe('Field Operations registry domain', () => {
  it('creates a customer with normalized required values', () => {
    const customer = Customer.create({
      id: 'customer-1',
      tenantId: 'tenant-1',
      name: '  Acme Services  ',
      createdAt,
    });
    assert.equal(customer.name, 'Acme Services');
    assert.equal(customer.tenantId, 'tenant-1');
  });

  it('rejects blank customer names and invalid timestamps', () => {
    assert.throws(
      () =>
        Customer.create({
          id: 'customer-1',
          tenantId: 'tenant-1',
          name: '  ',
          createdAt,
        }),
      RegistryValidationError,
    );
    assert.throws(
      () =>
        Customer.create({
          id: 'customer-1',
          tenantId: 'tenant-1',
          name: 'Acme',
          createdAt: new Date('invalid'),
        }),
      RegistryValidationError,
    );
  });

  it('validates tenant identifiers using the database character limit', () => {
    assert.throws(
      () =>
        Customer.create({
          id: 'customer-1',
          tenantId: 't'.repeat(161),
          name: 'Acme',
          createdAt,
        }),
      RegistryValidationError,
    );

    assert.doesNotThrow(() =>
      Customer.create({
        id: 'customer-1',
        tenantId: '租'.repeat(160),
        name: '客户',
        createdAt,
      }),
    );
  });

  it('requires a site customer to match both customer id and tenant', () => {
    const customer = Customer.create({
      id: 'customer-1',
      tenantId: 'tenant-1',
      name: 'Acme',
      createdAt,
    });
    const site = Site.create({
      id: 'site-1',
      tenantId: 'tenant-1',
      customerId: 'customer-1',
      name: 'North plant',
      addressLine1: '1 Industrial Way',
      city: 'Pune',
      postalCode: '411001',
      createdAt,
    });
    assert.doesNotThrow(() => site.assertCustomer(customer));

    const otherTenantCustomer = Customer.create({
      id: 'customer-1',
      tenantId: 'tenant-2',
      name: 'Other tenant',
      createdAt,
    });
    assert.throws(() => site.assertCustomer(otherTenantCustomer), RegistryValidationError);
  });

  it('normalizes asset serial numbers and defaults new assets to in service', () => {
    const asset = Asset.create({
      id: 'asset-1',
      tenantId: 'tenant-1',
      siteId: 'site-1',
      name: '  HVAC Unit  ',
      serialNumber: '  ab-123  ',
      createdAt,
    });
    assert.equal(asset.name, 'HVAC Unit');
    assert.equal(asset.serialNumber, 'AB-123');
    assert.equal(asset.status, 'in_service');
  });

  it('enforces the serial-number limit after uppercase normalization', () => {
    assert.throws(
      () =>
        Asset.create({
          id: 'asset-1',
          tenantId: 'tenant-1',
          siteId: 'site-1',
          name: 'Pump',
          serialNumber: 'ß'.repeat(51),
          createdAt,
        }),
      RegistryValidationError,
    );
  });

  it('prevents an asset from referencing a site in another tenant', () => {
    const asset = Asset.create({
      id: 'asset-1',
      tenantId: 'tenant-1',
      siteId: 'site-1',
      name: 'Pump',
      serialNumber: 'P-100',
      createdAt,
    });
    const otherTenantSite = Site.create({
      id: 'site-1',
      tenantId: 'tenant-2',
      customerId: 'customer-2',
      name: 'Other site',
      addressLine1: '2 Other Road',
      city: 'Delhi',
      postalCode: '110001',
      createdAt,
    });
    assert.throws(() => asset.assertSite(otherTenantSite), RegistryValidationError);
  });

  it('rejects an invalid asset lifecycle status', () => {
    assert.throws(
      () =>
        Asset.create({
          id: 'asset-1',
          tenantId: 'tenant-1',
          siteId: 'site-1',
          name: 'Pump',
          serialNumber: 'P-100',
          status: 'unknown' as never,
          createdAt,
        }),
      RegistryValidationError,
    );
  });
});
