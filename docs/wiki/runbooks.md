# Engineering Runbooks

These runbooks cover the current local/Codespaces baseline. They are not production incident procedures. Never run destructive cleanup against shared or production resources.

## 1. Bootstrap and verify the toolchain

    node --version
    npm --version
    docker info
    docker compose version
    npm ci --no-audit --no-fund

Use Node.js 22.12.0 or newer and npm 11.6.2. The exact CI compatibility matrix is Node 22.12.0 and Node 26.

## 2. Unit/build/format checks

    npm run format:check
    npm run typecheck
    npm run build
    npm test
    npm audit --audit-level=high

Stop at the first failure and preserve the full diagnostic output. Do not skip tests or edit the generated lockfile manually.

## 3. Standalone service smoke

Identity readiness depends on PostgreSQL. Start only the database and wait for health:

    docker compose up --detach --wait --wait-timeout 120 postgres

Then run the smoke command with its required environment:

    IDENTITY_DB_HOST=127.0.0.1 IDENTITY_DB_PORT=5432 IDENTITY_DB_NAME=identity_db IDENTITY_DB_USER=identity_app IDENTITY_DB_PASSWORD=change_me_for_local_development IDENTITY_DB_SSL=false npm run smoke:services

Expected behavior: Identity, Tenant, Project, Billing, and API Gateway readiness checks pass; the Gateway reports all four implemented downstream services healthy. Then stop the temporary database container:

    docker compose down

The named database volume is retained. Do not use --volumes unless local database data may be discarded.

## 4. Full Compose integration

    docker compose config --quiet
    docker compose up --detach --build --wait --wait-timeout 240
    docker compose ps
    bash scripts/ci/smoke-postgres-identity-isolation.sh
    bash scripts/ci/smoke-postgres-identity-repository.sh
    npm run smoke:compose
    docker compose logs --no-color --tail=120
    docker compose down

Use docker compose logs before teardown when investigating a failure. The Identity repository script applies its versioned migration and runs the actual integration test. The role-isolation script is a separate least-privilege check.

## 5. Identity database checks

- Verify PostgreSQL container is healthy.
- Inspect container logs with docker compose logs postgres.
- Confirm Identity uses identity_app runtime credentials, not bootstrap/admin credentials.
- Run isolation and repository integration scripts separately.
- Do not manually edit production database state or delete a persistent volume to fix a migration failure.
- For schema changes, create a new versioned migration and test from a clean disposable database.

## 6. Common failures

| Symptom                                      | Likely cause                                           | Action                                                                                       |
| -------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Identity exits with missing IDENTITY_DB_HOST | Standalone smoke started without DB environment        | Start PostgreSQL and pass documented IDENTITY_DB_* variables                                 |
| docker info cannot connect                   | Docker-in-Docker engine is not ready                   | Check Codespaces feature logs and post-start script; verify daemon before Compose            |
| npm ci fails                                 | Registry/network, Node/npm mismatch, lockfile mismatch | Check tool versions and registry connectivity; do not edit lockfile by hand                  |
| Compose port already allocated               | Another process/container uses local port              | Inspect docker compose ps and local listeners; use documented port overrides                 |
| PostgreSQL integration fails                 | Migration, credentials, role grants, or schema drift   | Preserve full output and inspect database logs; use a fresh disposable volume only when safe |
| Format check fails                           | Markdown/source does not match Prettier                | Run npx prettier --write on changed files and review the diff                                |
| Native module fails in service image         | OS/libc/Node ABI or install-script issue               | Validate in exact service Docker image; do not rely only on host install                     |

## 7. Failure reporting

When handing off a blocker, include exact command and environment (Node/npm/Docker); exact branch and commit SHA; full error output with secrets redacted; whether failure reproduces after clean install/build; relevant container logs and CI run link; and whether local state/data was changed.

Never paste passwords, tokens, cookies, private keys, or customer data into an issue or chat.


## 8. Local Identity backup and restore validation

The repository documents a safe local-only PostgreSQL backup and restore check in [Backup and Recovery](backup-and-recovery.md). It stores custom-format dumps outside the repository, restores into a separate validation database, and does not overwrite identity_db. Use synthetic local data only. This is not a configured backup schedule or production recovery procedure.

Do not remove the Compose PostgreSQL volume as a substitute for backup. A normal docker compose down retains the named volume; docker compose down --volumes deletes it. The latter is destructive and must only be used when all data in the selected local project volume is intentionally disposable.
