#!/usr/bin/env bash
set -Eeuo pipefail

docker compose exec -T postgres sh -s <<'CONTAINER_SCRIPT'
set -eu

admin_psql() {
  PGPASSWORD="$POSTGRES_PASSWORD" psql --no-psqlrc --no-password --host=127.0.0.1 \
    --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" --set=ON_ERROR_STOP=1 --quiet "$@"
}

for database in "$POSTGRES_DB" postgres template1 identity_db tenant_db project_db billing_db notification_db; do
  if PGPASSWORD="$FIELD_OPERATIONS_DB_PASSWORD" psql --no-psqlrc --no-password --host=127.0.0.1 \
    --username="$FIELD_OPERATIONS_DB_USER" --dbname="$database" --command="SELECT 1" >/dev/null 2>&1; then
    echo "FAIL Field Operations role unexpectedly connected to $database" >&2
    exit 1
  fi
done
echo "PASS Field Operations role is denied access to databases owned by other services"

owner_state="$(admin_psql --tuples-only --no-align --field-separator='|' --set=database=field_operations_db <<'SQL'
SELECT role.rolname, role.rolcanlogin, role.rolsuper, role.rolcreatedb,
       role.rolcreaterole, role.rolreplication, role.rolbypassrls
FROM pg_catalog.pg_database AS database
JOIN pg_catalog.pg_roles AS role ON role.oid = database.datdba
WHERE database.datname = :'database';
SQL
)"
if [ "$owner_state" != "field_operations_owner|f|f|f|f|f|f" ]; then
  echo "FAIL Field Operations database owner is not a restricted NOLOGIN role (actual=$owner_state)" >&2
  exit 1
fi
echo "PASS Field Operations database has a restricted NOLOGIN owner"

runtime_state="$(PGPASSWORD="$FIELD_OPERATIONS_DB_PASSWORD" psql --no-psqlrc --no-password --host=127.0.0.1 \
  --username="$FIELD_OPERATIONS_DB_USER" --dbname=field_operations_db --tuples-only --no-align --field-separator='|' <<'SQL'
SELECT current_database(), current_user,
       has_database_privilege(current_user, current_database(), 'CONNECT'),
       has_schema_privilege(current_user, 'field_operations', 'USAGE'),
       has_schema_privilege(current_user, 'field_operations', 'CREATE'),
       role.rolsuper, role.rolcreatedb, role.rolcreaterole, role.rolreplication, role.rolbypassrls
FROM pg_catalog.pg_roles AS role
WHERE role.rolname = current_user;
SQL
)"
if [ "$runtime_state" != "field_operations_db|$FIELD_OPERATIONS_DB_USER|t|t|f|f|f|f|f|f" ]; then
  echo "FAIL Field Operations runtime role is not least-privilege (actual=$runtime_state)" >&2
  exit 1
fi
echo "PASS Field Operations runtime role has database connect and schema usage without elevated privileges"
CONTAINER_SCRIPT

docker compose exec -T postgres sh -eu -c '
  psql --no-psqlrc --username "$POSTGRES_USER" --dbname field_operations_db \
    --set=ON_ERROR_STOP=1 --file /migrations/field-operations/001_create_registry.sql
  psql --no-psqlrc --username "$POSTGRES_USER" --dbname field_operations_db \
    --set=ON_ERROR_STOP=1 --file /migrations/field-operations/002_create_service_requests.sql
  psql --no-psqlrc --username "$POSTGRES_USER" --dbname field_operations_db \
    --set=ON_ERROR_STOP=1 --file /migrations/field-operations/003_create_work_orders.sql
  psql --no-psqlrc --username "$POSTGRES_USER" --dbname field_operations_db \
    --set=ON_ERROR_STOP=1 --file /migrations/field-operations/004_create_technicians.sql
  psql --no-psqlrc --username "$POSTGRES_USER" --dbname field_operations_db \
    --set=ON_ERROR_STOP=1 --file /migrations/field-operations/005_create_work_order_assignments.sql
  psql --no-psqlrc --username "$POSTGRES_USER" --dbname field_operations_db \
    --set=ON_ERROR_STOP=1 --file /migrations/field-operations/006_create_parts_inventory.sql
  psql --no-psqlrc --username "$POSTGRES_USER" --dbname field_operations_db \
    --set=ON_ERROR_STOP=1 --file /migrations/field-operations/007_create_field_execution.sql
  psql --no-psqlrc --username "$POSTGRES_USER" --dbname field_operations_db \
    --set=ON_ERROR_STOP=1 --file /migrations/field-operations/007_create_field_execution.sql
'

FIELD_OPERATIONS_DB_HOST=127.0.0.1 \
FIELD_OPERATIONS_DB_PORT=5432 \
FIELD_OPERATIONS_DB_NAME=field_operations_db \
FIELD_OPERATIONS_DB_USER=field_operations_app \
FIELD_OPERATIONS_DB_PASSWORD=change_me_for_local_development \
FIELD_OPERATIONS_DB_SSL=false \
  node --test \
    apps/services/field-operations/dist/infrastructure/postgres-registry-repository.integration.spec.js \
    apps/services/field-operations/dist/infrastructure/postgres-service-request-repository.integration.spec.js \
    apps/services/field-operations/dist/infrastructure/postgres-work-order-repository.integration.spec.js \
    apps/services/field-operations/dist/infrastructure/postgres-technician-repository.integration.spec.js \
    apps/services/field-operations/dist/infrastructure/postgres-work-order-assignment-repository.integration.spec.js \
    apps/services/field-operations/dist/infrastructure/postgres-parts-inventory-repository.integration.spec.js \
    apps/services/field-operations/dist/infrastructure/postgres-field-execution-repository.integration.spec.js \
    apps/services/field-operations/dist/infrastructure/postgres-field-execution-repository.integration.spec.js
