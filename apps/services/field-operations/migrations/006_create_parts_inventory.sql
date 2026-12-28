BEGIN;
SET LOCAL ROLE field_operations_owner;

CREATE OR REPLACE FUNCTION field_operations.prevent_work_order_close_with_reserved_parts()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.status IN ('completed', 'cancelled') AND NEW.status IS DISTINCT FROM OLD.status
     AND EXISTS (
       SELECT 1
       FROM field_operations.parts_reservations AS reservation
       WHERE reservation.tenant_id = NEW.tenant_id
         AND reservation.work_order_id = NEW.id
         AND reservation.status = 'reserved'
     ) THEN
    RAISE EXCEPTION 'Work Order cannot close while parts remain reserved'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$function$;

CREATE OR REPLACE FUNCTION field_operations.prevent_stock_movement_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  RAISE EXCEPTION 'stock movement history is append-only'
    USING ERRCODE = '55000';
END
$function$;

CREATE OR REPLACE FUNCTION field_operations.validate_stock_movement_reservation()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  v_work_order_id uuid;
  v_location_id uuid;
  v_part_id uuid;
  v_quantity numeric(14,3);
  v_status varchar(16);
BEGIN
  IF NEW.reservation_id IS NOT NULL THEN
    SELECT work_order_id, location_id, part_id, quantity, status
      INTO v_work_order_id, v_location_id, v_part_id, v_quantity, v_status
    FROM field_operations.parts_reservations
    WHERE tenant_id = NEW.tenant_id
      AND id = NEW.reservation_id;

    IF NOT FOUND
       OR v_work_order_id IS DISTINCT FROM NEW.work_order_id
       OR v_location_id IS DISTINCT FROM NEW.location_id
       OR v_part_id IS DISTINCT FROM NEW.part_id
       OR v_quantity IS DISTINCT FROM NEW.quantity THEN
      RAISE EXCEPTION 'stock movement does not match its reservation'
        USING ERRCODE = '23514';
    END IF;

    IF (NEW.movement_type = 'reservation' AND v_status <> 'reserved')
       OR (NEW.movement_type = 'release' AND v_status <> 'released')
       OR (NEW.movement_type = 'consumption' AND v_status <> 'consumed') THEN
      RAISE EXCEPTION 'stock movement does not match reservation lifecycle state'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END
$function$;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM field_operations.schema_migrations
    WHERE version = '006_create_parts_inventory'
  ) THEN
    CREATE TABLE field_operations.parts (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      sku varchar(80) NOT NULL,
      name varchar(160) NOT NULL,
      unit varchar(16) NOT NULL,
      active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT parts_pk PRIMARY KEY (id),
      CONSTRAINT parts_tenant_id_id_unique UNIQUE (tenant_id, id),
      CONSTRAINT parts_tenant_sku_unique UNIQUE (tenant_id, sku),
      CONSTRAINT parts_tenant_check CHECK (length(btrim(tenant_id)) BETWEEN 1 AND 160),
      CONSTRAINT parts_sku_check CHECK (sku = upper(btrim(sku)) AND sku ~ '^[A-Z0-9][A-Z0-9._/-]*$'),
      CONSTRAINT parts_name_check CHECK (length(btrim(name)) BETWEEN 1 AND 160),
      CONSTRAINT parts_unit_check CHECK (unit = upper(btrim(unit)) AND unit ~ '^[A-Z][A-Z0-9._/-]*$')
    );

    CREATE TABLE field_operations.stock_locations (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      code varchar(40) NOT NULL,
      name varchar(160) NOT NULL,
      active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT stock_locations_pk PRIMARY KEY (id),
      CONSTRAINT stock_locations_tenant_id_id_unique UNIQUE (tenant_id, id),
      CONSTRAINT stock_locations_tenant_code_unique UNIQUE (tenant_id, code),
      CONSTRAINT stock_locations_tenant_check CHECK (length(btrim(tenant_id)) BETWEEN 1 AND 160),
      CONSTRAINT stock_locations_code_check CHECK (code = upper(btrim(code)) AND code ~ '^[A-Z0-9][A-Z0-9._/-]*$'),
      CONSTRAINT stock_locations_name_check CHECK (length(btrim(name)) BETWEEN 1 AND 160)
    );

    CREATE TABLE field_operations.inventory_balances (
      tenant_id text NOT NULL,
      location_id uuid NOT NULL,
      part_id uuid NOT NULL,
      on_hand_quantity numeric(14,3) NOT NULL DEFAULT 0,
      reserved_quantity numeric(14,3) NOT NULL DEFAULT 0,
      version integer NOT NULL DEFAULT 1,
      updated_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT inventory_balances_pk PRIMARY KEY (tenant_id, location_id, part_id),
      CONSTRAINT inventory_balances_location_fk
        FOREIGN KEY (tenant_id, location_id)
        REFERENCES field_operations.stock_locations (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT inventory_balances_part_fk
        FOREIGN KEY (tenant_id, part_id)
        REFERENCES field_operations.parts (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT inventory_balances_quantity_check
        CHECK (
          on_hand_quantity BETWEEN 0 AND 999999999.999
          AND reserved_quantity BETWEEN 0 AND on_hand_quantity
        ),
      CONSTRAINT inventory_balances_version_check CHECK (version >= 1)
    );

    CREATE TABLE field_operations.parts_reservations (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      work_order_id uuid NOT NULL,
      location_id uuid NOT NULL,
      part_id uuid NOT NULL,
      quantity numeric(14,3) NOT NULL,
      status varchar(16) NOT NULL DEFAULT 'reserved',
      released_at timestamptz,
      release_reason varchar(2000),
      consumed_at timestamptz,
      version integer NOT NULL DEFAULT 1,
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      updated_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT parts_reservations_pk PRIMARY KEY (id),
      CONSTRAINT parts_reservations_tenant_id_id_unique UNIQUE (tenant_id, id),
      CONSTRAINT parts_reservations_work_order_fk
        FOREIGN KEY (tenant_id, work_order_id)
        REFERENCES field_operations.work_orders (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT parts_reservations_location_fk
        FOREIGN KEY (tenant_id, location_id)
        REFERENCES field_operations.stock_locations (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT parts_reservations_part_fk
        FOREIGN KEY (tenant_id, part_id)
        REFERENCES field_operations.parts (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT parts_reservations_quantity_check CHECK (quantity > 0 AND quantity <= 999999999.999),
      CONSTRAINT parts_reservations_status_check CHECK (status IN ('reserved', 'released', 'consumed')),
      CONSTRAINT parts_reservations_lifecycle_check CHECK (
        (status = 'reserved' AND released_at IS NULL AND release_reason IS NULL AND consumed_at IS NULL)
        OR (status = 'released' AND released_at IS NOT NULL AND release_reason IS NOT NULL AND length(btrim(release_reason)) BETWEEN 1 AND 2000 AND consumed_at IS NULL)
        OR (status = 'consumed' AND released_at IS NULL AND release_reason IS NULL AND consumed_at IS NOT NULL)
      ),
      CONSTRAINT parts_reservations_date_check CHECK (
        (released_at IS NULL OR released_at >= created_at)
        AND (consumed_at IS NULL OR consumed_at >= created_at)
      ),
      CONSTRAINT parts_reservations_version_check CHECK (version >= 1)
    );

    CREATE TABLE field_operations.stock_movements (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      movement_type varchar(16) NOT NULL,
      location_id uuid NOT NULL,
      part_id uuid NOT NULL,
      work_order_id uuid,
      reservation_id uuid,
      quantity numeric(14,3) NOT NULL,
      delta_on_hand numeric(14,3) NOT NULL,
      delta_reserved numeric(14,3) NOT NULL,
      reason varchar(2000),
      reference varchar(160),
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT stock_movements_pk PRIMARY KEY (id),
      CONSTRAINT stock_movements_tenant_id_id_unique UNIQUE (tenant_id, id),
      CONSTRAINT stock_movements_location_fk
        FOREIGN KEY (tenant_id, location_id)
        REFERENCES field_operations.stock_locations (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT stock_movements_part_fk
        FOREIGN KEY (tenant_id, part_id)
        REFERENCES field_operations.parts (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT stock_movements_work_order_fk
        FOREIGN KEY (tenant_id, work_order_id)
        REFERENCES field_operations.work_orders (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT stock_movements_reservation_fk
        FOREIGN KEY (tenant_id, reservation_id)
        REFERENCES field_operations.parts_reservations (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT stock_movements_quantity_check CHECK (quantity > 0 AND quantity <= 999999999.999),
      CONSTRAINT stock_movements_type_check CHECK (
        (movement_type = 'receipt' AND delta_on_hand = quantity AND delta_reserved = 0 AND work_order_id IS NULL AND reservation_id IS NULL)
        OR (movement_type = 'adjustment' AND delta_on_hand <> 0 AND abs(delta_on_hand) = quantity AND delta_reserved = 0 AND work_order_id IS NULL AND reservation_id IS NULL AND reason IS NOT NULL AND length(btrim(reason)) BETWEEN 1 AND 2000)
        OR (movement_type = 'reservation' AND delta_on_hand = 0 AND delta_reserved = quantity AND work_order_id IS NOT NULL AND reservation_id IS NOT NULL)
        OR (movement_type = 'release' AND delta_on_hand = 0 AND delta_reserved = -quantity AND work_order_id IS NOT NULL AND reservation_id IS NOT NULL AND reason IS NOT NULL AND length(btrim(reason)) BETWEEN 1 AND 2000)
        OR (movement_type = 'consumption' AND delta_on_hand = -quantity AND delta_reserved = -quantity AND work_order_id IS NOT NULL AND reservation_id IS NOT NULL)
      )
    );

    CREATE UNIQUE INDEX stock_movements_reservation_type_unique
      ON field_operations.stock_movements (tenant_id, reservation_id, movement_type)
      WHERE reservation_id IS NOT NULL;
    CREATE INDEX stock_movements_part_history_idx
      ON field_operations.stock_movements (tenant_id, part_id, created_at DESC, id DESC);
    CREATE INDEX stock_movements_work_order_history_idx
      ON field_operations.stock_movements (tenant_id, work_order_id, created_at DESC, id DESC)
      WHERE work_order_id IS NOT NULL;
    CREATE INDEX parts_reservations_work_order_idx
      ON field_operations.parts_reservations (tenant_id, work_order_id, created_at, id);
    CREATE INDEX inventory_balances_location_idx
      ON field_operations.inventory_balances (tenant_id, location_id, part_id);

    ALTER TABLE field_operations.parts ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.parts FORCE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.stock_locations ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.stock_locations FORCE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.inventory_balances ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.inventory_balances FORCE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.parts_reservations ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.parts_reservations FORCE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.stock_movements ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.stock_movements FORCE ROW LEVEL SECURITY;

    CREATE POLICY parts_tenant_isolation ON field_operations.parts
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
    CREATE POLICY stock_locations_tenant_isolation ON field_operations.stock_locations
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
    CREATE POLICY inventory_balances_tenant_isolation ON field_operations.inventory_balances
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
    CREATE POLICY parts_reservations_tenant_isolation ON field_operations.parts_reservations
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
    CREATE POLICY stock_movements_tenant_isolation ON field_operations.stock_movements
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

    CREATE TRIGGER work_orders_block_reserved_parts_on_close
      BEFORE UPDATE OF status ON field_operations.work_orders
      FOR EACH ROW EXECUTE FUNCTION field_operations.prevent_work_order_close_with_reserved_parts();

    CREATE TRIGGER stock_movements_match_reservation
      BEFORE INSERT ON field_operations.stock_movements
      FOR EACH ROW EXECUTE FUNCTION field_operations.validate_stock_movement_reservation();
    CREATE TRIGGER stock_movements_append_only
      BEFORE UPDATE OR DELETE ON field_operations.stock_movements
      FOR EACH ROW EXECUTE FUNCTION field_operations.prevent_stock_movement_mutation();

    INSERT INTO field_operations.schema_migrations (version)
      VALUES ('006_create_parts_inventory');
  END IF;
END
$migration$;

COMMIT;
