BEGIN;
SET LOCAL ROLE field_operations_owner;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM field_operations.schema_migrations WHERE version = '004_create_technicians'
  ) THEN
    CREATE TABLE field_operations.technicians (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      name varchar(160) NOT NULL,
      email varchar(254) NOT NULL,
      status varchar(16) NOT NULL DEFAULT 'active',
      version integer NOT NULL DEFAULT 1,
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      updated_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT technicians_pk PRIMARY KEY (id),
      CONSTRAINT technicians_tenant_id_id_unique UNIQUE (tenant_id, id),
      CONSTRAINT technicians_tenant_email_unique UNIQUE (tenant_id, email),
      CONSTRAINT technicians_tenant_check CHECK (length(btrim(tenant_id)) BETWEEN 1 AND 160),
      CONSTRAINT technicians_name_check CHECK (length(btrim(name)) BETWEEN 1 AND 160),
      CONSTRAINT technicians_email_check CHECK (email = lower(email) AND email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
      CONSTRAINT technicians_status_check CHECK (status IN ('active', 'inactive')),
      CONSTRAINT technicians_version_check CHECK (version >= 1)
    );

    CREATE TABLE field_operations.technician_qualifications (
      tenant_id text NOT NULL,
      technician_id uuid NOT NULL,
      code varchar(64) NOT NULL,
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT technician_qualifications_pk PRIMARY KEY (tenant_id, technician_id, code),
      CONSTRAINT technician_qualifications_technician_fk
        FOREIGN KEY (tenant_id, technician_id)
        REFERENCES field_operations.technicians (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE CASCADE,
      CONSTRAINT technician_qualifications_code_check
        CHECK (code = upper(code) AND code ~ '^[A-Z0-9][A-Z0-9._-]{1,63}$')
    );

    CREATE TABLE field_operations.technician_availability (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      technician_id uuid NOT NULL,
      start_at timestamptz NOT NULL,
      end_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT technician_availability_pk PRIMARY KEY (id),
      CONSTRAINT technician_availability_technician_fk
        FOREIGN KEY (tenant_id, technician_id)
        REFERENCES field_operations.technicians (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE CASCADE,
      CONSTRAINT technician_availability_window_check CHECK (end_at > start_at)
    );

    CREATE INDEX technician_qualifications_tenant_code_idx
      ON field_operations.technician_qualifications (tenant_id, code, technician_id);
    CREATE INDEX technician_availability_tenant_technician_start_idx
      ON field_operations.technician_availability (tenant_id, technician_id, start_at, end_at);

    ALTER TABLE field_operations.technicians ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.technicians FORCE ROW LEVEL SECURITY;
    CREATE POLICY technicians_tenant_isolation
      ON field_operations.technicians
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

    ALTER TABLE field_operations.technician_qualifications ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.technician_qualifications FORCE ROW LEVEL SECURITY;
    CREATE POLICY technician_qualifications_tenant_isolation
      ON field_operations.technician_qualifications
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

    ALTER TABLE field_operations.technician_availability ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.technician_availability FORCE ROW LEVEL SECURITY;
    CREATE POLICY technician_availability_tenant_isolation
      ON field_operations.technician_availability
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

    INSERT INTO field_operations.schema_migrations (version)
      VALUES ('004_create_technicians');
  END IF;
END
$migration$;

COMMIT;
