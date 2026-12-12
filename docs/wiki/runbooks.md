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


## 9. Production incident response (future operating procedure)

This section is a preparation template, not evidence that an on-call rota, incident tooling, production environment, or response authority exists. Do not use it to access or modify a live system until the service owner has approved the environment-specific procedure and responders have the required access and training.

### Declare and coordinate

1. Record the detection source, first observed time (UTC), affected service/version/environment, and the person coordinating the response.
2. Assess severity from demonstrated customer and business impact: scope of affected tenants and journeys, duration, data integrity/confidentiality/availability, safety or legal implications, and whether impact is spreading. Record uncertainty; do not downgrade an incident solely because telemetry is incomplete.
3. Assign explicit roles where staffing permits: incident lead (coordinates decisions and timeline), technical lead (directs diagnosis and mitigation), communications owner (approved stakeholder updates), and scribe (records evidence and decisions). One person may cover multiple roles in a small team, but decision ownership must remain clear.
4. Establish one authoritative incident record. Keep timestamps in UTC, distinguish observations from hypotheses, and link dashboards, sanitized logs, traces, deployments, changes, and relevant runbooks.

### Triage and contain

- Confirm impact using more than one independent signal when possible. Identify affected tenant/service boundaries and dependencies; do not query another service's database to diagnose an incident.
- Check recent releases, configuration changes, dependency health, resource saturation, error/latency trends, queue age (if messaging exists), and database connection/migration state.
- Prefer reversible, narrowly scoped mitigations with an identified owner, expected effect, risk, verification signal, and rollback step. Preserve evidence before restarting, deleting, replaying, or changing state when safe to do so.
- Do not disable authentication, authorization, tenant isolation, validation, audit controls, or security checks as a shortcut. Do not run destructive SQL, delete persistent volumes, purge queues, replay messages, rotate production credentials, or restore backups without explicit environment-specific authorization and a verified recovery plan.
- If compromise or exposure is suspected, preserve relevant evidence, restrict access through the approved security process, avoid copying sensitive data into tickets/chat, and involve the designated security/privacy and legal contacts. Do not conduct ad hoc forensic collection that alters evidence.

### Recover and verify

1. State the recovery hypothesis and the precise change/action before execution; record who authorized it and when.
2. Verify the affected user journey and service-owned data invariants, not just process health. Check neighboring services through their supported contracts/health signals.
3. For database recovery, use the approved service-specific recovery procedure and validate schema/version, roles/privileges, row counts or domain invariants, and application compatibility. A database restore does not restore broker state or reverse external side effects.
4. For asynchronous workflows, only use a documented idempotent replay/reconciliation procedure with bounded scope and duplicate-effect checks. The current platform has no application publisher/consumer, outbox/inbox, or replay worker; do not infer these capabilities from the RabbitMQ container.
5. Keep the incident open until the technical lead and service owner agree that impact has stopped, recovery checks pass, and residual risk/monitoring ownership is explicit.

### Communicate and close

- The communications owner uses only the organization's approved channels, audience, cadence, and reviewed wording. This repository procedure does not authorize external customer, regulator, media, or vendor communications.
- Record material decisions, rejected alternatives, mitigation start/end, impact window, affected capabilities, and any data/security assessment. Redact secrets, tokens, personal data, and customer content from shared records.
- Within the service owner's agreed review window, produce a blameless review: impact, detection, timeline, contributing conditions, what worked/failed, recovery evidence, data/security implications, and prioritized corrective actions with accountable owners and target dates.
- Convert corrective actions into tests, alerts, capacity work, runbook changes, or product backlog items. Track them to verified closure; do not treat the review document itself as remediation.

### Incident record template

| Field | Record |
| --- | --- |
| Incident ID / coordinator | Unique reference and accountable incident lead |
| Start, detection, mitigation, recovery (UTC) | Observed timestamps; mark unknown values explicitly |
| Environment / services / versions | Exact affected boundary; no credentials |
| Impact and confidence | Affected journeys/tenants, duration, data/security impact, known unknowns |
| Signals and evidence | Links to sanitized logs, traces, metrics, deployment and change records |
| Decisions and actions | Owner, authorization, timestamp, expected result, rollback and observed result |
| Recovery verification | User journey, service-owned data invariants, dependencies and residual risk |
| Follow-up | Action, accountable owner, target date, verification evidence and status |

Before this becomes an operational production procedure, each service needs a named owner, approved severity/escalation model, staffed response coverage, secure incident record location, approved communications path, tested access and recovery procedures, and a tabletop or restore exercise. None is asserted to exist by this documentation.
