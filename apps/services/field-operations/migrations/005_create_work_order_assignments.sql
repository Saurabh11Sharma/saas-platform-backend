BEGIN;
SET LOCAL ROLE field_operations_owner;

CREATE OR REPLACE FUNCTION field_operations.prevent_technician_assignment_overlap()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  v_work_order_status text;
  v_required_qualifications text[];
  v_technician_status text;
BEGIN
  IF NEW.status = 'active' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(NEW.tenant_id || ':' || NEW.technician_id::text, 0));

    -- Serialize against Work Order transitions and technician profile updates.
    SELECT work_orders.status, work_orders.required_qualifications
      INTO v_work_order_status, v_required_qualifications
    FROM field_operations.work_orders AS work_orders
    WHERE work_orders.tenant_id = NEW.tenant_id
      AND work_orders.id = NEW.work_order_id
    FOR UPDATE;

    IF NOT FOUND OR v_work_order_status <> 'open' THEN
      RAISE EXCEPTION 'only open work orders can be assigned'
        USING ERRCODE = '23514';
    END IF;

    SELECT technicians.status
      INTO v_technician_status
    FROM field_operations.technicians AS technicians
    WHERE technicians.tenant_id = NEW.tenant_id
      AND technicians.id = NEW.technician_id
    FOR UPDATE;

    IF NOT FOUND OR v_technician_status <> 'active' THEN
      RAISE EXCEPTION 'technician is not active'
        USING ERRCODE = '23514';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM unnest(v_required_qualifications) AS required(code)
      WHERE NOT EXISTS (
        SELECT 1
        FROM field_operations.technician_qualifications AS qualification
        WHERE qualification.tenant_id = NEW.tenant_id
          AND qualification.technician_id = NEW.technician_id
          AND qualification.code = required.code
      )
    ) THEN
      RAISE EXCEPTION 'technician does not hold all required qualifications'
        USING ERRCODE = '23514';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM field_operations.technician_availability AS availability
      WHERE availability.tenant_id = NEW.tenant_id
        AND availability.technician_id = NEW.technician_id
        AND availability.start_at <= NEW.scheduled_start_at
        AND availability.end_at >= NEW.scheduled_end_at
    ) THEN
      RAISE EXCEPTION 'scheduled window is outside technician availability'
        USING ERRCODE = '23514';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM field_operations.work_order_assignments AS existing
      WHERE existing.tenant_id = NEW.tenant_id
        AND existing.technician_id = NEW.technician_id
        AND existing.status = 'active'
        AND existing.id <> NEW.id
        AND existing.scheduled_start_at < NEW.scheduled_end_at
        AND existing.scheduled_end_at > NEW.scheduled_start_at
    ) THEN
      RAISE EXCEPTION 'technician assignment overlaps an existing active assignment'
        USING ERRCODE = '23P01';
    END IF;
  END IF;
  RETURN NEW;
END
$function$;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM field_operations.schema_migrations WHERE version = '005_create_work_order_assignments'
  ) THEN
    ALTER TABLE field_operations.work_orders
      ADD COLUMN required_qualifications text[] NOT NULL DEFAULT '{}';
    ALTER TABLE field_operations.work_orders
      ADD CONSTRAINT work_orders_required_qualifications_check
      CHECK (cardinality(required_qualifications) <= 100);

    CREATE TABLE field_operations.work_order_assignments (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      work_order_id uuid NOT NULL,
      technician_id uuid NOT NULL,
      scheduled_start_at timestamptz NOT NULL,
      scheduled_end_at timestamptz NOT NULL,
      status varchar(16) NOT NULL DEFAULT 'active',
      released_at timestamptz,
      release_reason varchar(2000),
      version integer NOT NULL DEFAULT 1,
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      updated_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT work_order_assignments_pk PRIMARY KEY (id),
      CONSTRAINT work_order_assignments_tenant_id_id_unique UNIQUE (tenant_id, id),
      CONSTRAINT work_order_assignments_work_order_fk
        FOREIGN KEY (tenant_id, work_order_id)
        REFERENCES field_operations.work_orders (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT work_order_assignments_technician_fk
        FOREIGN KEY (tenant_id, technician_id)
        REFERENCES field_operations.technicians (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT work_order_assignments_window_check CHECK (scheduled_end_at > scheduled_start_at),
      CONSTRAINT work_order_assignments_status_check CHECK (status IN ('active', 'released', 'completed')),
      CONSTRAINT work_order_assignments_release_check CHECK (
        (status = 'released' AND released_at IS NOT NULL AND length(btrim(release_reason)) BETWEEN 1 AND 2000)
        OR (status <> 'released' AND released_at IS NULL AND release_reason IS NULL)
      ),
      CONSTRAINT work_order_assignments_version_check CHECK (version >= 1)
    );

    CREATE UNIQUE INDEX work_order_assignments_one_active_per_work_order
      ON field_operations.work_order_assignments (tenant_id, work_order_id)
      WHERE status = 'active';
    CREATE INDEX work_order_assignments_technician_schedule_idx
      ON field_operations.work_order_assignments (tenant_id, technician_id, scheduled_start_at, scheduled_end_at)
      WHERE status = 'active';



    CREATE TRIGGER work_order_assignments_no_overlap
      BEFORE INSERT OR UPDATE OF tenant_id, technician_id, scheduled_start_at, scheduled_end_at, status
      ON field_operations.work_order_assignments
      FOR EACH ROW EXECUTE FUNCTION field_operations.prevent_technician_assignment_overlap();

    ALTER TABLE field_operations.work_order_assignments ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.work_order_assignments FORCE ROW LEVEL SECURITY;
    CREATE POLICY work_order_assignments_tenant_isolation
      ON field_operations.work_order_assignments
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

    INSERT INTO field_operations.schema_migrations (version)
      VALUES ('005_create_work_order_assignments');
  END IF;
END
$migration$;

COMMIT;
