BEGIN;
SET LOCAL ROLE field_operations_owner;

CREATE TABLE IF NOT EXISTS field_operations.schema_migrations (
  version text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT transaction_timestamp()
);

DO $migration$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM field_operations.schema_migrations WHERE version = '001_create_registry') THEN
    CREATE TABLE field_operations.customers (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      name varchar(160) NOT NULL,
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT customers_pk PRIMARY KEY (id),
      CONSTRAINT customers_tenant_id_id_unique UNIQUE (tenant_id, id),
      CONSTRAINT customers_tenant_id_check CHECK (length(btrim(tenant_id)) BETWEEN 1 AND 160),
      CONSTRAINT customers_name_check CHECK (length(btrim(name)) BETWEEN 1 AND 160)
    );
    CREATE TABLE field_operations.sites (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      customer_id uuid NOT NULL,
      name varchar(160) NOT NULL,
      address_line1 varchar(200) NOT NULL,
      city varchar(120) NOT NULL,
      postal_code varchar(32) NOT NULL,
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT sites_pk PRIMARY KEY (id),
      CONSTRAINT sites_tenant_id_id_unique UNIQUE (tenant_id, id),
      CONSTRAINT sites_customer_same_tenant_fk FOREIGN KEY (tenant_id, customer_id)
        REFERENCES field_operations.customers (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT sites_name_check CHECK (length(btrim(name)) BETWEEN 1 AND 160),
      CONSTRAINT sites_address_check CHECK (length(btrim(address_line1)) BETWEEN 1 AND 200),
      CONSTRAINT sites_city_check CHECK (length(btrim(city)) BETWEEN 1 AND 120),
      CONSTRAINT sites_postal_code_check CHECK (length(btrim(postal_code)) BETWEEN 1 AND 32)
    );
    CREATE TABLE field_operations.assets (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      site_id uuid NOT NULL,
      name varchar(160) NOT NULL,
      serial_number varchar(100) NOT NULL,
      status varchar(24) NOT NULL DEFAULT 'in_service',
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT assets_pk PRIMARY KEY (id),
      CONSTRAINT assets_tenant_id_id_unique UNIQUE (tenant_id, id),
      CONSTRAINT assets_site_same_tenant_fk FOREIGN KEY (tenant_id, site_id)
        REFERENCES field_operations.sites (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT assets_status_check CHECK (status IN ('in_service', 'out_of_service', 'retired')),
      CONSTRAINT assets_name_check CHECK (length(btrim(name)) BETWEEN 1 AND 160),
      CONSTRAINT assets_serial_number_check CHECK (serial_number = upper(btrim(serial_number)) AND length(serial_number) BETWEEN 1 AND 100),
      CONSTRAINT assets_tenant_serial_unique UNIQUE (tenant_id, serial_number)
    );
    CREATE INDEX sites_tenant_customer_idx ON field_operations.sites (tenant_id, customer_id);
    CREATE INDEX assets_tenant_site_idx ON field_operations.assets (tenant_id, site_id);

    ALTER TABLE field_operations.customers ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.customers FORCE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.sites ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.sites FORCE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.assets ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.assets FORCE ROW LEVEL SECURITY;

    CREATE POLICY customers_tenant_isolation ON field_operations.customers
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
    CREATE POLICY sites_tenant_isolation ON field_operations.sites
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
    CREATE POLICY assets_tenant_isolation ON field_operations.assets
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
    INSERT INTO field_operations.schema_migrations (version) VALUES ('001_create_registry');
  END IF;
END
$migration$;

COMMIT;
