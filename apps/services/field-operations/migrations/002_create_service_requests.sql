BEGIN;
SET LOCAL ROLE field_operations_owner;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM field_operations.schema_migrations WHERE version = '002_create_service_requests'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_constraint WHERE conname = 'sites_tenant_customer_id_unique'
    ) THEN
      ALTER TABLE field_operations.sites
        ADD CONSTRAINT sites_tenant_customer_id_unique UNIQUE (tenant_id, customer_id, id);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_constraint WHERE conname = 'assets_tenant_site_id_unique'
    ) THEN
      ALTER TABLE field_operations.assets
        ADD CONSTRAINT assets_tenant_site_id_unique UNIQUE (tenant_id, site_id, id);
    END IF;

    CREATE TABLE field_operations.service_requests (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      customer_id uuid NOT NULL,
      site_id uuid NOT NULL,
      asset_id uuid,
      title varchar(160) NOT NULL,
      description varchar(5000) NOT NULL,
      status varchar(32) NOT NULL DEFAULT 'submitted',
      priority varchar(16) NOT NULL DEFAULT 'normal',
      triage_note varchar(2000),
      cancellation_reason varchar(2000),
      version integer NOT NULL DEFAULT 1,
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      updated_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT service_requests_pk PRIMARY KEY (id),
      CONSTRAINT service_requests_tenant_id_id_unique UNIQUE (tenant_id, id),
      CONSTRAINT service_requests_customer_site_same_tenant_fk
        FOREIGN KEY (tenant_id, customer_id, site_id)
        REFERENCES field_operations.sites (tenant_id, customer_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT service_requests_asset_same_site_fk
        FOREIGN KEY (tenant_id, site_id, asset_id)
        REFERENCES field_operations.assets (tenant_id, site_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT service_requests_tenant_check
        CHECK (length(btrim(tenant_id)) BETWEEN 1 AND 160),
      CONSTRAINT service_requests_title_check
        CHECK (length(btrim(title)) BETWEEN 1 AND 160),
      CONSTRAINT service_requests_description_check
        CHECK (length(btrim(description)) BETWEEN 1 AND 5000),
      CONSTRAINT service_requests_status_check
        CHECK (status IN ('submitted', 'triaged', 'work_order_created', 'cancelled')),
      CONSTRAINT service_requests_priority_check
        CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
      CONSTRAINT service_requests_triage_note_check
        CHECK (triage_note IS NULL OR length(btrim(triage_note)) BETWEEN 1 AND 2000),
      CONSTRAINT service_requests_cancellation_reason_check
        CHECK (cancellation_reason IS NULL OR length(btrim(cancellation_reason)) BETWEEN 1 AND 2000),
      CONSTRAINT service_requests_version_check CHECK (version >= 1)
    );

    CREATE INDEX service_requests_tenant_status_created_idx
      ON field_operations.service_requests (tenant_id, status, created_at DESC, id);
    CREATE INDEX service_requests_tenant_site_created_idx
      ON field_operations.service_requests (tenant_id, site_id, created_at DESC, id);

    ALTER TABLE field_operations.service_requests ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.service_requests FORCE ROW LEVEL SECURITY;
    CREATE POLICY service_requests_tenant_isolation
      ON field_operations.service_requests
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

    INSERT INTO field_operations.schema_migrations (version)
      VALUES ('002_create_service_requests');
  END IF;
END
$migration$;

COMMIT;
