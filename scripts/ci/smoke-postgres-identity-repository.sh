#!/usr/bin/env bash
set -Eeuo pipefail

docker compose exec -T postgres sh -eu -c '
  psql --no-psqlrc --username "$POSTGRES_USER" --dbname identity_db \
    --set=ON_ERROR_STOP=1 --file /migrations/identity/001_create_identities.sql
'

if [[ -d node_modules/postgres ]]; then
  IDENTITY_DB_HOST="${IDENTITY_DB_HOST:-127.0.0.1}" \
  IDENTITY_DB_PORT="${IDENTITY_DB_PORT:-5432}" \
  IDENTITY_DB_NAME="${IDENTITY_DB_NAME:-identity_db}" \
  IDENTITY_DB_USER="${IDENTITY_DB_USER:-identity_app}" \
  IDENTITY_DB_PASSWORD="${IDENTITY_DB_PASSWORD:-change_me_for_local_development}" \
  IDENTITY_DB_SSL="${IDENTITY_DB_SSL:-false}" \
    node --test apps/services/identity/dist/infrastructure/postgres-identity-repository.integration.spec.js
else
  docker compose exec -T identity node --test \
    apps/services/identity/dist/infrastructure/postgres-identity-repository.integration.spec.js
fi
