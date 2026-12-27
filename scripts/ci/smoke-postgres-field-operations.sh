#!/usr/bin/env bash
set -Eeuo pipefail

docker compose exec -T postgres sh -eu -c '
for database in "$POSTGRES_DB" postgres template1 identity_db tenant_db project_db billing_db notification_db; do
  if PGPASSWORD="$FIELD_OPERATIONS_DB_PASSWORD" psql --no-psqlrc --no-password --host=127.0.0.1 \
    --username="$FIELD_OPERATIONS_DB_USER" --dbname="$database" --command="SELECT 1" >/dev/null 2>&1; then
    echo "FAIL Field Operations role unexpectedly connected to $database" >&2
    exit 1
  fi
done
echo "PASS Field Operations role is denied access to databases owned by other services"
'

docker compose exec -T postgres sh -eu -c '
owner_state="$(PGPASSWORD="$POSTGRES_PASSWORD" psql --no-psqlrc --no-password --host=127.0.0.1 \
  --username="$POSTGRES_USER" --dbname=field_operations_db --tuples-only --no-align --field-separator="|" \
  --command="SELECT role.rolname, role.rolcanlogin, role.rolsuper, role.rolcreatedb, role.rolcreaterole, role.rolreplication, role.rolbypassrls FROM pg_catalog.pg_database AS database JOIN pg_catalog.pg_roles AS role ON role.oid = database.datdba WHERE database.datname = '''field_operations_db'''")"
if [ "$owner_state" != "field_operations_owner|f|f|f|f|f|f" ]; then
  echo "FAIL Field Operations database owner is not a restricted NOLOGIN role (actual=$owner_state)" >&2
  exit 1
fi
echo "PASS Field Operations database has a restricted NOLOGIN owner"
'

docker compose exec -T postgres sh -eu -c '
  psql --no-psqlrc --username "$POSTGRES_USER" --dbname field_operations_db \
    --set=ON_ERROR_STOP=1 --file /migrations/field-operations/001_create_registry.sql
'

FIELD_OPERATIONS_DB_HOST=127.0.0.1 \
FIELD_OPERATIONS_DB_PORT=5432 \
FIELD_OPERATIONS_DB_NAME=field_operations_db \
FIELD_OPERATIONS_DB_USER=field_operations_app \
FIELD_OPERATIONS_DB_PASSWORD=change_me_for_local_development \
FIELD_OPERATIONS_DB_SSL=false \
  node --test apps/services/field-operations/dist/infrastructure/postgres-registry-repository.integration.spec.js
