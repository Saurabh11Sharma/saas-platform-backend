#!/usr/bin/env bash
set -Eeuo pipefail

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
