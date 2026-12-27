import postgres = require('postgres');

type Customer = {
  readonly id: string;
  readonly tenantId: string;
  readonly name: string;
  readonly createdAt: Date;
};

type Site = {
  readonly id: string;
  readonly tenantId: string;
  readonly customerId: string;
  readonly name: string;
  readonly addressLine1: string;
  readonly city: string;
  readonly postalCode: string;
  readonly createdAt: Date;
};

type Asset = {
  readonly id: string;
  readonly tenantId: string;
  readonly siteId: string;
  readonly name: string;
  readonly serialNumber: string;
  readonly status: 'in_service' | 'out_of_service' | 'retired';
  readonly createdAt: Date;
};

interface CustomerRow {
  id: string;
  tenant_id: string;
  name: string;
  created_at: Date;
}

interface SiteRow extends CustomerRow {
  customer_id: string;
  address_line1: string;
  city: string;
  postal_code: string;
}

interface AssetRow extends CustomerRow {
  site_id: string;
  serial_number: string;
  status: 'in_service' | 'out_of_service' | 'retired';
}

function tenantScope(scope: string, entityTenant?: string): string {
  const value = scope.trim();
  if (!value || (entityTenant !== undefined && value !== entityTenant)) {
    throw new Error('Registry persistence requires a matching tenant scope');
  }
  return value;
}

function mapCustomer(row: CustomerRow): Customer {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    createdAt: row.created_at,
  };
}

function mapSite(row: SiteRow): Site {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    customerId: row.customer_id,
    name: row.name,
    addressLine1: row.address_line1,
    city: row.city,
    postalCode: row.postal_code,
    createdAt: row.created_at,
  };
}

function mapAsset(row: AssetRow): Asset {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    siteId: row.site_id,
    name: row.name,
    serialNumber: row.serial_number,
    status: row.status,
    createdAt: row.created_at,
  };
}

/** Structural implementation of the domain repository port. */
export class PostgresRegistryRepository {
  constructor(private readonly sql: postgres.Sql) {}

  async createCustomer(tenantId: string, customer: Customer): Promise<void> {
    const scope = tenantScope(tenantId, customer.tenantId);
    await this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      await tx.unsafe(
        'INSERT INTO field_operations.customers (id, tenant_id, name, created_at) VALUES ($1, $2, $3, $4)',
        [customer.id, scope, customer.name, customer.createdAt],
      );
    });
  }

  async findCustomerById(
    tenantId: string,
    customerId: string,
  ): Promise<Customer | null> {
    const scope = tenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const rows = await tx.unsafe<CustomerRow[]>(
        'SELECT id::text AS id, tenant_id, name, created_at FROM field_operations.customers WHERE tenant_id = $1 AND id = $2::uuid',
        [scope, customerId],
      );
      const row = rows[0];
      return row ? mapCustomer(row) : null;
    });
  }

  async listCustomers(tenantId: string): Promise<Customer[]> {
    const scope = tenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const rows = await tx.unsafe<CustomerRow[]>(
        'SELECT id::text AS id, tenant_id, name, created_at FROM field_operations.customers WHERE tenant_id = $1 ORDER BY created_at, id',
        [scope],
      );
      return rows.map(mapCustomer);
    });
  }

  async createSite(tenantId: string, site: Site): Promise<void> {
    const scope = tenantScope(tenantId, site.tenantId);
    await this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      await tx.unsafe(
        'INSERT INTO field_operations.sites (id, tenant_id, customer_id, name, address_line1, city, postal_code, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
        [
          site.id,
          scope,
          site.customerId,
          site.name,
          site.addressLine1,
          site.city,
          site.postalCode,
          site.createdAt,
        ],
      );
    });
  }

  async findSiteById(tenantId: string, siteId: string): Promise<Site | null> {
    const scope = tenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const rows = await tx.unsafe<SiteRow[]>(
        'SELECT id::text AS id, tenant_id, customer_id::text AS customer_id, name, address_line1, city, postal_code, created_at FROM field_operations.sites WHERE tenant_id = $1 AND id = $2::uuid',
        [scope, siteId],
      );
      const row = rows[0];
      return row ? mapSite(row) : null;
    });
  }

  async listSitesForCustomer(tenantId: string, customerId: string): Promise<Site[]> {
    const scope = tenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const rows = await tx.unsafe<SiteRow[]>(
        'SELECT id::text AS id, tenant_id, customer_id::text AS customer_id, name, address_line1, city, postal_code, created_at FROM field_operations.sites WHERE tenant_id = $1 AND customer_id = $2::uuid ORDER BY created_at, id',
        [scope, customerId],
      );
      return rows.map(mapSite);
    });
  }

  async createAsset(tenantId: string, asset: Asset): Promise<void> {
    const scope = tenantScope(tenantId, asset.tenantId);
    await this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      await tx.unsafe(
        'INSERT INTO field_operations.assets (id, tenant_id, site_id, name, serial_number, status, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [
          asset.id,
          scope,
          asset.siteId,
          asset.name,
          asset.serialNumber,
          asset.status,
          asset.createdAt,
        ],
      );
    });
  }

  async listAssetsForSite(tenantId: string, siteId: string): Promise<Asset[]> {
    const scope = tenantScope(tenantId);
    return this.sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [scope]);
      const rows = await tx.unsafe<AssetRow[]>(
        'SELECT id::text AS id, tenant_id, site_id::text AS site_id, name, serial_number, status, created_at FROM field_operations.assets WHERE tenant_id = $1 AND site_id = $2::uuid ORDER BY created_at, id',
        [scope, siteId],
      );
      return rows.map(mapAsset);
    });
  }
}
