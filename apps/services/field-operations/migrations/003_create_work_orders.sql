BEGIN;
SET LOCAL ROLE field_operations_owner;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM field_operations.schema_migrations WHERE version = '003_create_work_orders'
  ) THEN
    CREATE TABLE field_operations.work_orders (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      service_request_id uuid NOT NULL,
      customer_id uuid NOT NULL,
      site_id uuid NOT NULL,
      asset_id uuid,
      title varchar(160) NOT NULL,
      description varchar(5000) NOT NULL,
      priority varchar(16) NOT NULL,
      status varchar(24) NOT NULL DEFAULT 'open',
      response_due_at timestamptz NOT NULL,
      resolution_due_at timestamptz NOT NULL,
      completed_at timestamptz,
      cancellation_reason varchar(2000),
      version integer NOT NULL DEFAULT 1,
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      updated_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT work_orders_pk PRIMARY KEY (id),
      CONSTRAINT work_orders_tenant_id_id_unique UNIQUE (tenant_id, id),
      CONSTRAINT work_orders_one_per_request_unique UNIQUE (tenant_id, service_request_id),
      CONSTRAINT work_orders_request_same_tenant_fk
        FOREIGN KEY (tenant_id, service_request_id)
        REFERENCES field_operations.service_requests (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT work_orders_customer_site_same_tenant_fk
        FOREIGN KEY (tenant_id, customer_id, site_id)
        REFERENCES field_operations.sites (tenant_id, customer_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT work_orders_asset_same_site_fk
        FOREIGN KEY (tenant_id, site_id, asset_id)
        REFERENCES field_operations.assets (tenant_id, site_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT work_orders_tenant_check
        CHECK (length(btrim(tenant_id)) BETWEEN 1 AND 160),
      CONSTRAINT work_orders_title_check
        CHECK (length(btrim(title)) BETWEEN 1 AND 160),
      CONSTRAINT work_orders_description_check
        CHECK (length(btrim(description)) BETWEEN 1 AND 5000),
      CONSTRAINT work_orders_priority_check
        CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
      CONSTRAINT work_orders_status_check
        CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled')),
      CONSTRAINT work_orders_sla_order_check
        CHECK (response_due_at >= created_at AND resolution_due_at >= response_due_at),
      CONSTRAINT work_orders_completed_at_check
        CHECK ((status = 'completed' AND completed_at IS NOT NULL) OR
               (status <> 'completed' AND completed_at IS NULL)),
      CONSTRAINT work_orders_cancellation_reason_check
        CHECK ((status = 'cancelled' AND cancellation_reason IS NOT NULL AND length(btrim(cancellation_reason)) BETWEEN 1 AND 2000) OR
               (status <> 'cancelled' AND cancellation_reason IS NULL)),
      CONSTRAINT work_orders_version_check CHECK (version >= 1)
    );

    CREATE INDEX work_orders_tenant_status_created_idx
      ON field_operations.work_orders (tenant_id, status, created_at DESC, id);
    CREATE INDEX work_orders_tenant_site_created_idx
      ON field_operations.work_orders (tenant_id, site_id, created_at DESC, id);

    ALTER TABLE field_operations.work_orders ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.work_orders FORCE ROW LEVEL SECURITY;
    CREATE POLICY work_orders_tenant_isolation
      ON field_operations.work_orders
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

    INSERT INTO field_operations.schema_migrations (version)
      VALUES ('003_create_work_orders');
  END IF;
END
$migration$;

COMMIT;
