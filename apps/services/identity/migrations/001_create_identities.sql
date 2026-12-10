BEGIN;
SET LOCAL ROLE identity_owner;

CREATE TABLE IF NOT EXISTS identity.schema_migrations (
  version text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT transaction_timestamp()
);

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM identity.schema_migrations
    WHERE version = '001_create_identities'
  ) THEN
    CREATE TABLE identity.identities (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      email varchar(254) NOT NULL,
      password_hash varchar(512) NOT NULL,
      created_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
      CONSTRAINT identities_email_normalized_check
        CHECK (email = lower(email) AND email = btrim(email)),
      CONSTRAINT identities_password_hash_length_check
        CHECK (length(password_hash) BETWEEN 1 AND 512),
      CONSTRAINT identities_email_unique UNIQUE (email)
    );
    INSERT INTO identity.schema_migrations (version)
    VALUES ('001_create_identities');
  END IF;
END
$migration$;

COMMIT;
