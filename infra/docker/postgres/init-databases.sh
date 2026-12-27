#!/usr/bin/env bash
set -Eeuo pipefail

: "${IDENTITY_DB_USER:=identity_app}"
: "${IDENTITY_DB_PASSWORD:?IDENTITY_DB_PASSWORD must be set}"

if [[ ! "$IDENTITY_DB_USER" =~ ^[a-z_][a-z0-9_]{0,62}$ ]]; then
  echo "IDENTITY_DB_USER must be a lowercase PostgreSQL role identifier" >&2
  exit 1
fi

if [[ "$IDENTITY_DB_USER" == "$POSTGRES_USER" || "$IDENTITY_DB_USER" == "identity_owner" ]]; then
  echo "IDENTITY_DB_USER must be separate from the PostgreSQL bootstrap and owner roles" >&2
  exit 1
fi

if [[ "$POSTGRES_USER" == "identity_owner" ]]; then
  echo "POSTGRES_USER must be separate from the Identity database owner role" >&2
  exit 1
fi

databases=(identity_db tenant_db project_db billing_db notification_db)
for database in "${databases[@]}"; do
  if [[ "$POSTGRES_DB" == "$database" ]]; then
    echo "POSTGRES_DB must not reuse a service-owned database name" >&2
    exit 1
  fi
done

admin_psql() {
  psql --no-psqlrc --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
    --set=ON_ERROR_STOP=1 --quiet "$@"
}

# Keep every service's database owner separate from its runtime login.
owner_roles=(identity_owner tenant_owner project_owner billing_owner notification_owner)
for owner_role in "${owner_roles[@]}"; do
  admin_psql --set=owner_role="$owner_role" <<'SQL'
SELECT format(
  'CREATE ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS',
  :'owner_role'
)
WHERE NOT EXISTS (
  SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = :'owner_role'
)
\gexec
SELECT format(
  'ALTER ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS',
  :'owner_role'
)
\gexec
SQL
done

# Refuse to reuse an existing privileged role or a role that owns another database.
role_exists="$(
  admin_psql --tuples-only --no-align --set=identity_user="$IDENTITY_DB_USER" <<'SQL'
SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = :'identity_user';
SQL
)"

if [[ "$role_exists" == "1" ]]; then
  role_has_privileges="$(
    admin_psql --tuples-only --no-align --set=identity_user="$IDENTITY_DB_USER" <<'SQL'
SELECT 1
FROM pg_catalog.pg_roles AS role
WHERE role.rolname = :'identity_user'
  AND (
    role.rolsuper
    OR role.rolcreatedb
    OR role.rolcreaterole
    OR role.rolreplication
    OR role.rolbypassrls
    OR EXISTS (
      SELECT 1 FROM pg_catalog.pg_auth_members AS membership
      WHERE membership.member = role.oid
    )
    OR EXISTS (
      SELECT 1 FROM pg_catalog.pg_database AS database
      WHERE database.datdba = role.oid
    )
  );
SQL
  )"

  if [[ "$role_has_privileges" == "1" ]]; then
    echo "IDENTITY_DB_USER already exists with elevated privileges or database ownership; choose a dedicated role name" >&2
    exit 1
  fi

  admin_psql --set=identity_user="$IDENTITY_DB_USER" <<'SQL'
\getenv identity_password IDENTITY_DB_PASSWORD
SELECT format('ALTER ROLE %I LOGIN PASSWORD %L', :'identity_user', :'identity_password')
\gexec
SQL
else
  admin_psql --set=identity_user="$IDENTITY_DB_USER" <<'SQL'
\getenv identity_password IDENTITY_DB_PASSWORD
SELECT format(
  'CREATE ROLE %I LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS',
  :'identity_user',
  :'identity_password'
)
\gexec
SQL
fi

for database in "${databases[@]}"; do
  case "$database" in
    identity_db) owner_role=identity_owner ;;
    tenant_db) owner_role=tenant_owner ;;
    project_db) owner_role=project_owner ;;
    billing_db) owner_role=billing_owner ;;
    notification_db) owner_role=notification_owner ;;
    *) echo "No database owner is defined for $database" >&2; exit 1 ;;
  esac

  exists="$(admin_psql --tuples-only --no-align \
    --command="SELECT 1 FROM pg_catalog.pg_database WHERE datname = '$database'")"

  if [[ "$exists" != "1" ]]; then
    echo "Creating service database: $database"
    admin_psql --command="CREATE DATABASE \\"$database\\" OWNER \\"$owner_role\\""
  else
    admin_psql --command="ALTER DATABASE \\"$database\\" OWNER TO \\"$owner_role\\""
  fi
done

revoke_database_access() {
  local database="$1"

  admin_psql --set=database="$database" --set=identity_user="$IDENTITY_DB_USER" <<'SQL'
SELECT format('REVOKE CONNECT ON DATABASE %I FROM PUBLIC', :'database')
\gexec
SELECT format('REVOKE ALL PRIVILEGES ON DATABASE %I FROM %I', :'database', :'identity_user')
\gexec
SQL
}

# PUBLIC must not provide a route from the Identity login into another service database.
restricted_databases=("$POSTGRES_DB" postgres template1 tenant_db project_db billing_db notification_db)
for database in "${restricted_databases[@]}"; do
  if [[ "$database" != "identity_db" ]]; then
    revoke_database_access "$database"
  fi
done

admin_psql --set=identity_user="$IDENTITY_DB_USER" <<'SQL'
REVOKE ALL PRIVILEGES ON DATABASE identity_db FROM PUBLIC;
REVOKE ALL PRIVILEGES ON DATABASE identity_db FROM :"identity_user";
GRANT CONNECT ON DATABASE identity_db TO :"identity_user";
SQL

psql --no-psqlrc --username "$POSTGRES_USER" --dbname identity_db \
  --set=ON_ERROR_STOP=1 --set=identity_user="$IDENTITY_DB_USER" --quiet <<'SQL'
CREATE SCHEMA IF NOT EXISTS identity AUTHORIZATION identity_owner;
ALTER SCHEMA identity OWNER TO identity_owner;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM :"identity_user";
REVOKE ALL ON SCHEMA identity FROM :"identity_user";
GRANT USAGE ON SCHEMA identity TO :"identity_user";
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA identity FROM :"identity_user";
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA identity FROM :"identity_user";
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA identity TO :"identity_user";
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA identity TO :"identity_user";
ALTER DEFAULT PRIVILEGES FOR ROLE identity_owner IN SCHEMA identity
  REVOKE ALL ON TABLES FROM :"identity_user";
ALTER DEFAULT PRIVILEGES FOR ROLE identity_owner IN SCHEMA identity
  REVOKE ALL ON SEQUENCES FROM :"identity_user";
ALTER DEFAULT PRIVILEGES FOR ROLE identity_owner IN SCHEMA identity
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"identity_user";
ALTER DEFAULT PRIVILEGES FOR ROLE identity_owner IN SCHEMA identity
  GRANT USAGE, SELECT ON SEQUENCES TO :"identity_user";
SQL
