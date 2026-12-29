BEGIN;
SET LOCAL ROLE field_operations_owner;

CREATE OR REPLACE FUNCTION field_operations.validate_work_order_checklist_item()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  v_work_order_id uuid;
  v_checklist_status text;
  v_work_order_status text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.checklist_id IS DISTINCT FROM OLD.checklist_id
       OR NEW.item_code IS DISTINCT FROM OLD.item_code
       OR NEW.description IS DISTINCT FROM OLD.description
       OR NEW.required IS DISTINCT FROM OLD.required
       OR NEW.position IS DISTINCT FROM OLD.position THEN
      RAISE EXCEPTION 'Checklist item definitions are immutable after creation'
        USING ERRCODE = '55000';
    END IF;
  END IF;

  SELECT checklist.work_order_id, checklist.status, work_order.status
    INTO v_work_order_id, v_checklist_status, v_work_order_status
  FROM field_operations.work_order_checklists AS checklist
  JOIN field_operations.work_orders AS work_order
    ON work_order.tenant_id = checklist.tenant_id
   AND work_order.id = checklist.work_order_id
  WHERE checklist.tenant_id = NEW.tenant_id
    AND checklist.id = NEW.checklist_id
  FOR UPDATE OF checklist, work_order;

  IF NOT FOUND OR v_checklist_status <> 'open' OR v_work_order_status <> 'in_progress' THEN
    RAISE EXCEPTION 'Checklist items can only be changed on an open checklist for an in-progress Work Order'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$function$;

CREATE OR REPLACE FUNCTION field_operations.prevent_work_order_checklist_definition_change()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
     OR NEW.work_order_id IS DISTINCT FROM OLD.work_order_id
     OR NEW.checklist_code IS DISTINCT FROM OLD.checklist_code
     OR NEW.template_version IS DISTINCT FROM OLD.template_version
     OR NEW.title IS DISTINCT FROM OLD.title
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Checklist template snapshot is immutable'
      USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END
$function$;

CREATE OR REPLACE FUNCTION field_operations.validate_work_order_checklist_submission()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  v_work_order_status text;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    SELECT status INTO v_work_order_status
    FROM field_operations.work_orders
    WHERE tenant_id = NEW.tenant_id
      AND id = NEW.work_order_id
    FOR UPDATE;

    IF NOT FOUND OR v_work_order_status <> 'in_progress' THEN
      RAISE EXCEPTION 'Checklist status can only change while its Work Order is in progress'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF NEW.status = 'submitted' AND OLD.status IS DISTINCT FROM NEW.status THEN
    IF NOT EXISTS (
      SELECT 1 FROM field_operations.work_order_checklist_items AS item
      WHERE item.tenant_id = NEW.tenant_id
        AND item.checklist_id = NEW.id
    ) THEN
      RAISE EXCEPTION 'A checklist must contain at least one item before submission'
        USING ERRCODE = '23514';
    END IF;

    IF EXISTS (
      SELECT 1 FROM field_operations.work_order_checklist_items AS item
      WHERE item.tenant_id = NEW.tenant_id
        AND item.checklist_id = NEW.id
        AND item.required = true
        AND item.result NOT IN ('pass', 'not_applicable')
    ) THEN
      RAISE EXCEPTION 'All required checklist items must pass or be marked not applicable'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END
$function$;

CREATE OR REPLACE FUNCTION field_operations.validate_field_execution_entry()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  v_work_order_status text;
  v_technician_status text;
BEGIN
  SELECT status INTO v_work_order_status
  FROM field_operations.work_orders
  WHERE tenant_id = NEW.tenant_id
    AND id = NEW.work_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_work_order_status <> 'in_progress' THEN
    RAISE EXCEPTION 'Field execution entries require an in-progress Work Order'
      USING ERRCODE = '23514';
  END IF;

  SELECT status INTO v_technician_status
  FROM field_operations.technicians
  WHERE tenant_id = NEW.tenant_id
    AND id = NEW.technician_id
  FOR UPDATE;

  IF NOT FOUND OR v_technician_status <> 'active' THEN
    RAISE EXCEPTION 'Field execution entries require an active technician'
      USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM field_operations.work_order_assignments AS assignment
    WHERE assignment.tenant_id = NEW.tenant_id
      AND assignment.work_order_id = NEW.work_order_id
      AND assignment.technician_id = NEW.technician_id
      AND assignment.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Field execution entries require an active technician assignment'
      USING ERRCODE = '23514';
  END IF;

  IF TG_TABLE_NAME = 'work_order_labour_entries' THEN
    IF EXISTS (
      SELECT 1
      FROM field_operations.work_order_labour_entries AS existing
      WHERE existing.tenant_id = NEW.tenant_id
        AND existing.technician_id = NEW.technician_id
        AND existing.started_at < NEW.ended_at
        AND existing.ended_at > NEW.started_at
    ) THEN
      RAISE EXCEPTION 'Technician labour entries cannot overlap'
        USING ERRCODE = '23P01';
    END IF;
  END IF;

  RETURN NEW;
END
$function$;

CREATE OR REPLACE FUNCTION field_operations.prevent_field_execution_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  RAISE EXCEPTION 'Field execution audit records are append-only'
    USING ERRCODE = '55000';
END
$function$;

CREATE OR REPLACE FUNCTION field_operations.prevent_checklist_definition_deletion()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  RAISE EXCEPTION 'Checklist definitions and responses are retained for audit'
    USING ERRCODE = '55000';
END
$function$;

CREATE OR REPLACE FUNCTION field_operations.validate_work_order_completion()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  v_verification_id uuid;
  v_verification_decision text;
BEGIN
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM NEW.status THEN
    SELECT verification.id, verification.decision
      INTO v_verification_id, v_verification_decision
    FROM field_operations.work_order_verifications AS verification
    WHERE verification.tenant_id = NEW.tenant_id
      AND verification.work_order_id = NEW.id
    ORDER BY verification.verified_at DESC, verification.created_at DESC, verification.id DESC
    LIMIT 1;

    IF v_verification_id IS NULL OR v_verification_decision <> 'approved' THEN
      RAISE EXCEPTION 'Work Order completion requires the latest verification to be approved'
        USING ERRCODE = '23514';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM field_operations.work_order_checklists AS checklist
      WHERE checklist.tenant_id = NEW.tenant_id
        AND checklist.work_order_id = NEW.id
        AND checklist.status = 'submitted'
    ) THEN
      RAISE EXCEPTION 'Work Order completion requires a submitted checklist'
        USING ERRCODE = '23514';
    END IF;

    IF EXISTS (
      SELECT 1 FROM field_operations.work_order_checklists AS checklist
      WHERE checklist.tenant_id = NEW.tenant_id
        AND checklist.work_order_id = NEW.id
        AND checklist.status <> 'submitted'
    ) THEN
      RAISE EXCEPTION 'All Work Order checklists must be submitted before completion'
        USING ERRCODE = '23514';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM field_operations.work_order_labour_entries AS labour
      WHERE labour.tenant_id = NEW.tenant_id
        AND labour.work_order_id = NEW.id
    ) THEN
      RAISE EXCEPTION 'Work Order completion requires a labour entry'
        USING ERRCODE = '23514';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM field_operations.work_order_evidence AS evidence
      WHERE evidence.tenant_id = NEW.tenant_id
        AND evidence.work_order_id = NEW.id
    ) THEN
      RAISE EXCEPTION 'Work Order completion requires evidence'
        USING ERRCODE = '23514';
    END IF;

    IF EXISTS (
      SELECT 1 FROM field_operations.parts_reservations AS reservation
      WHERE reservation.tenant_id = NEW.tenant_id
        AND reservation.work_order_id = NEW.id
        AND reservation.status = 'reserved'
    ) THEN
      RAISE EXCEPTION 'Work Order cannot complete while parts remain reserved'
        USING ERRCODE = '23514';
    END IF;

    IF EXISTS (
      SELECT 1 FROM field_operations.work_order_assignments AS assignment
      WHERE assignment.tenant_id = NEW.tenant_id
        AND assignment.work_order_id = NEW.id
        AND assignment.status = 'active'
    ) THEN
      RAISE EXCEPTION 'Work Order cannot complete while an active technician assignment remains'
        USING ERRCODE = '23514';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM field_operations.work_order_assignments AS assignment
      WHERE assignment.tenant_id = NEW.tenant_id
        AND assignment.work_order_id = NEW.id
        AND assignment.status = 'completed'
    ) THEN
      RAISE EXCEPTION 'Work Order completion requires a completed technician assignment'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END
$function$;

CREATE OR REPLACE FUNCTION field_operations.record_asset_service_history()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  v_verification_id uuid;
  v_summary text;
BEGIN
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM NEW.status
     AND NEW.asset_id IS NOT NULL THEN
    SELECT verification.id, verification.notes
      INTO v_verification_id, v_summary
    FROM field_operations.work_order_verifications AS verification
    WHERE verification.tenant_id = NEW.tenant_id
      AND verification.work_order_id = NEW.id
      AND verification.decision = 'approved'
    ORDER BY verification.verified_at DESC, verification.created_at DESC, verification.id DESC
    LIMIT 1;

    IF v_verification_id IS NULL THEN
      RAISE EXCEPTION 'Asset service history requires an approved verification'
        USING ERRCODE = '23514';
    END IF;

    INSERT INTO field_operations.asset_service_history
      (id, tenant_id, asset_id, work_order_id, verification_id, summary, completed_at)
    VALUES
      (gen_random_uuid(), NEW.tenant_id, NEW.asset_id, NEW.id, v_verification_id, v_summary, NEW.completed_at);
  END IF;
  RETURN NEW;
END
$function$;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM field_operations.schema_migrations
    WHERE version = '007_create_field_execution'
  ) THEN
    CREATE TABLE field_operations.work_order_checklists (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      work_order_id uuid NOT NULL,
      checklist_code varchar(80) NOT NULL,
      template_version integer NOT NULL,
      title varchar(160) NOT NULL,
      status varchar(16) NOT NULL DEFAULT 'open',
      submitted_at timestamptz,
      version integer NOT NULL DEFAULT 1,
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      updated_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT work_order_checklists_pk PRIMARY KEY (id),
      CONSTRAINT work_order_checklists_tenant_id_id_unique UNIQUE (tenant_id, id),
      CONSTRAINT work_order_checklists_work_order_code_unique UNIQUE (tenant_id, work_order_id, checklist_code),
      CONSTRAINT work_order_checklists_work_order_fk
        FOREIGN KEY (tenant_id, work_order_id)
        REFERENCES field_operations.work_orders (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT work_order_checklists_code_check CHECK (checklist_code = upper(btrim(checklist_code)) AND checklist_code ~ '^[A-Z0-9][A-Z0-9._/-]*$'),
      CONSTRAINT work_order_checklists_template_version_check CHECK (template_version >= 1),
      CONSTRAINT work_order_checklists_title_check CHECK (length(btrim(title)) BETWEEN 1 AND 160),
      CONSTRAINT work_order_checklists_status_check CHECK (
        (status = 'open' AND submitted_at IS NULL)
        OR (status = 'submitted' AND submitted_at IS NOT NULL)
      ),
      CONSTRAINT work_order_checklists_version_check CHECK (version >= 1)
    );

    CREATE TABLE field_operations.work_order_checklist_items (
      tenant_id text NOT NULL,
      checklist_id uuid NOT NULL,
      item_code varchar(80) NOT NULL,
      description varchar(500) NOT NULL,
      required boolean NOT NULL DEFAULT true,
      position integer NOT NULL,
      result varchar(24) NOT NULL DEFAULT 'pending',
      notes varchar(2000),
      answered_at timestamptz,
      CONSTRAINT work_order_checklist_items_pk PRIMARY KEY (tenant_id, checklist_id, item_code),
      CONSTRAINT work_order_checklist_items_checklist_fk
        FOREIGN KEY (tenant_id, checklist_id)
        REFERENCES field_operations.work_order_checklists (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT work_order_checklist_items_code_check CHECK (item_code = upper(btrim(item_code)) AND item_code ~ '^[A-Z0-9][A-Z0-9._/-]*$'),
      CONSTRAINT work_order_checklist_items_description_check CHECK (length(btrim(description)) BETWEEN 1 AND 500),
      CONSTRAINT work_order_checklist_items_position_check CHECK (position BETWEEN 0 AND 999),
      CONSTRAINT work_order_checklist_items_result_check CHECK (
        (result = 'pending' AND notes IS NULL AND answered_at IS NULL)
        OR (result IN ('pass', 'fail', 'not_applicable') AND answered_at IS NOT NULL)
      ),
      CONSTRAINT work_order_checklist_items_explanation_check CHECK (
        result NOT IN ('fail', 'not_applicable') OR (notes IS NOT NULL AND length(btrim(notes)) BETWEEN 1 AND 2000)
      )
    );

    CREATE TABLE field_operations.work_order_labour_entries (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      work_order_id uuid NOT NULL,
      technician_id uuid NOT NULL,
      started_at timestamptz NOT NULL,
      ended_at timestamptz NOT NULL,
      break_minutes integer NOT NULL DEFAULT 0,
      duration_minutes integer NOT NULL,
      notes varchar(2000),
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT work_order_labour_entries_pk PRIMARY KEY (id),
      CONSTRAINT work_order_labour_entries_tenant_id_id_unique UNIQUE (tenant_id, id),
      CONSTRAINT work_order_labour_entries_work_order_fk
        FOREIGN KEY (tenant_id, work_order_id)
        REFERENCES field_operations.work_orders (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT work_order_labour_entries_technician_fk
        FOREIGN KEY (tenant_id, technician_id)
        REFERENCES field_operations.technicians (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT work_order_labour_entries_time_check CHECK (
        ended_at > started_at
        AND break_minutes >= 0
        AND break_minutes < floor(extract(epoch FROM (ended_at - started_at)) / 60)
        AND duration_minutes = floor(extract(epoch FROM (ended_at - started_at)) / 60) - break_minutes
      ),
      CONSTRAINT work_order_labour_entries_notes_check CHECK (notes IS NULL OR length(btrim(notes)) BETWEEN 1 AND 2000)
    );

    CREATE TABLE field_operations.work_order_evidence (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      work_order_id uuid NOT NULL,
      technician_id uuid NOT NULL,
      evidence_type varchar(24) NOT NULL,
      storage_key varchar(512) NOT NULL,
      media_type varchar(100) NOT NULL,
      byte_size bigint NOT NULL,
      sha256 varchar(64) NOT NULL,
      captured_at timestamptz NOT NULL,
      uploaded_at timestamptz NOT NULL,
      caption varchar(1000),
      CONSTRAINT work_order_evidence_pk PRIMARY KEY (id),
      CONSTRAINT work_order_evidence_tenant_id_id_unique UNIQUE (tenant_id, id),
      CONSTRAINT work_order_evidence_storage_key_unique UNIQUE (tenant_id, storage_key),
      CONSTRAINT work_order_evidence_work_order_fk
        FOREIGN KEY (tenant_id, work_order_id)
        REFERENCES field_operations.work_orders (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT work_order_evidence_technician_fk
        FOREIGN KEY (tenant_id, technician_id)
        REFERENCES field_operations.technicians (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT work_order_evidence_type_check CHECK (
        evidence_type IN ('before_photo', 'after_photo', 'document', 'checklist_photo', 'customer_signature')
      ),
      CONSTRAINT work_order_evidence_storage_key_check CHECK (
        length(btrim(storage_key)) BETWEEN 1 AND 512
        AND left(storage_key, 1) <> '/'
        AND position('..' IN storage_key) = 0
      ),
      CONSTRAINT work_order_evidence_media_type_check CHECK (
        media_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
      ),
      CONSTRAINT work_order_evidence_size_check CHECK (byte_size BETWEEN 1 AND 26214400),
      CONSTRAINT work_order_evidence_sha256_check CHECK (sha256 ~ '^[a-f0-9]{64}$'),
      CONSTRAINT work_order_evidence_dates_check CHECK (uploaded_at >= captured_at),
      CONSTRAINT work_order_evidence_caption_check CHECK (caption IS NULL OR length(btrim(caption)) BETWEEN 1 AND 1000)
    );

    CREATE TABLE field_operations.work_order_verifications (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      work_order_id uuid NOT NULL,
      decision varchar(16) NOT NULL,
      verified_by varchar(160) NOT NULL,
      notes varchar(5000) NOT NULL,
      verified_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT work_order_verifications_pk PRIMARY KEY (id),
      CONSTRAINT work_order_verifications_tenant_id_id_unique UNIQUE (tenant_id, id),
      CONSTRAINT work_order_verifications_work_order_fk
        FOREIGN KEY (tenant_id, work_order_id)
        REFERENCES field_operations.work_orders (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT work_order_verifications_decision_check CHECK (decision IN ('approved', 'rework')),
      CONSTRAINT work_order_verifications_verifier_check CHECK (length(btrim(verified_by)) BETWEEN 1 AND 160),
      CONSTRAINT work_order_verifications_notes_check CHECK (length(btrim(notes)) BETWEEN 1 AND 5000)
    );

    CREATE TABLE field_operations.asset_service_history (
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      tenant_id text NOT NULL,
      asset_id uuid NOT NULL,
      work_order_id uuid NOT NULL,
      verification_id uuid NOT NULL,
      summary varchar(5000) NOT NULL,
      completed_at timestamptz NOT NULL,
      CONSTRAINT asset_service_history_pk PRIMARY KEY (id),
      CONSTRAINT asset_service_history_tenant_id_id_unique UNIQUE (tenant_id, id),
      CONSTRAINT asset_service_history_work_order_unique UNIQUE (tenant_id, work_order_id),
      CONSTRAINT asset_service_history_asset_fk
        FOREIGN KEY (tenant_id, asset_id)
        REFERENCES field_operations.assets (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT asset_service_history_work_order_fk
        FOREIGN KEY (tenant_id, work_order_id)
        REFERENCES field_operations.work_orders (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT asset_service_history_verification_fk
        FOREIGN KEY (tenant_id, verification_id)
        REFERENCES field_operations.work_order_verifications (tenant_id, id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      CONSTRAINT asset_service_history_summary_check CHECK (length(btrim(summary)) BETWEEN 1 AND 5000)
    );

    CREATE INDEX work_order_checklists_work_order_idx
      ON field_operations.work_order_checklists (tenant_id, work_order_id, created_at);
    CREATE INDEX work_order_labour_work_order_idx
      ON field_operations.work_order_labour_entries (tenant_id, work_order_id, started_at);
    CREATE INDEX work_order_evidence_work_order_idx
      ON field_operations.work_order_evidence (tenant_id, work_order_id, uploaded_at);
    CREATE INDEX work_order_verifications_work_order_idx
      ON field_operations.work_order_verifications (tenant_id, work_order_id, verified_at DESC, created_at DESC, id DESC);
    CREATE INDEX asset_service_history_asset_idx
      ON field_operations.asset_service_history (tenant_id, asset_id, completed_at DESC, id DESC);

    ALTER TABLE field_operations.work_order_checklists ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.work_order_checklists FORCE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.work_order_checklist_items ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.work_order_checklist_items FORCE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.work_order_labour_entries ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.work_order_labour_entries FORCE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.work_order_evidence ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.work_order_evidence FORCE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.work_order_verifications ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.work_order_verifications FORCE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.asset_service_history ENABLE ROW LEVEL SECURITY;
    ALTER TABLE field_operations.asset_service_history FORCE ROW LEVEL SECURITY;

    CREATE POLICY work_order_checklists_tenant_isolation ON field_operations.work_order_checklists
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
    CREATE POLICY work_order_checklist_items_tenant_isolation ON field_operations.work_order_checklist_items
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
    CREATE POLICY work_order_labour_entries_tenant_isolation ON field_operations.work_order_labour_entries
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
    CREATE POLICY work_order_evidence_tenant_isolation ON field_operations.work_order_evidence
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
    CREATE POLICY work_order_verifications_tenant_isolation ON field_operations.work_order_verifications
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
    CREATE POLICY asset_service_history_tenant_isolation ON field_operations.asset_service_history
      USING (tenant_id = current_setting('app.tenant_id', true))
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

    CREATE TRIGGER work_order_checklist_items_validate
      BEFORE INSERT OR UPDATE ON field_operations.work_order_checklist_items
      FOR EACH ROW EXECUTE FUNCTION field_operations.validate_work_order_checklist_item();
    CREATE TRIGGER work_order_checklist_items_no_delete
      BEFORE DELETE ON field_operations.work_order_checklist_items
      FOR EACH ROW EXECUTE FUNCTION field_operations.prevent_checklist_definition_deletion();
    CREATE TRIGGER work_order_checklists_no_delete
      BEFORE DELETE ON field_operations.work_order_checklists
      FOR EACH ROW EXECUTE FUNCTION field_operations.prevent_checklist_definition_deletion();
    CREATE TRIGGER work_order_checklist_definition_immutable
      BEFORE UPDATE ON field_operations.work_order_checklists
      FOR EACH ROW EXECUTE FUNCTION field_operations.prevent_work_order_checklist_definition_change();
    CREATE TRIGGER work_order_checklist_submission_validate
      BEFORE UPDATE OF status ON field_operations.work_order_checklists
      FOR EACH ROW EXECUTE FUNCTION field_operations.validate_work_order_checklist_submission();
    CREATE TRIGGER work_order_labour_entries_validate
      BEFORE INSERT ON field_operations.work_order_labour_entries
      FOR EACH ROW EXECUTE FUNCTION field_operations.validate_field_execution_entry();
    CREATE TRIGGER work_order_evidence_validate
      BEFORE INSERT ON field_operations.work_order_evidence
      FOR EACH ROW EXECUTE FUNCTION field_operations.validate_field_execution_entry();
    CREATE TRIGGER work_order_labour_entries_immutable
      BEFORE UPDATE OR DELETE ON field_operations.work_order_labour_entries
      FOR EACH ROW EXECUTE FUNCTION field_operations.prevent_field_execution_mutation();
    CREATE TRIGGER work_order_evidence_immutable
      BEFORE UPDATE OR DELETE ON field_operations.work_order_evidence
      FOR EACH ROW EXECUTE FUNCTION field_operations.prevent_field_execution_mutation();
    CREATE TRIGGER work_order_verifications_immutable
      BEFORE UPDATE OR DELETE ON field_operations.work_order_verifications
      FOR EACH ROW EXECUTE FUNCTION field_operations.prevent_field_execution_mutation();
    CREATE TRIGGER asset_service_history_immutable
      BEFORE UPDATE OR DELETE ON field_operations.asset_service_history
      FOR EACH ROW EXECUTE FUNCTION field_operations.prevent_field_execution_mutation();
    CREATE TRIGGER work_orders_z_completion_validate
      BEFORE UPDATE OF status ON field_operations.work_orders
      FOR EACH ROW EXECUTE FUNCTION field_operations.validate_work_order_completion();
    CREATE TRIGGER work_order_asset_service_history
      AFTER UPDATE OF status ON field_operations.work_orders
      FOR EACH ROW EXECUTE FUNCTION field_operations.record_asset_service_history();

    INSERT INTO field_operations.schema_migrations (version)
      VALUES ('007_create_field_execution');
  END IF;
END
$migration$;

COMMIT;
