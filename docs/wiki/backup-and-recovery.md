# Backup and Recovery

- **Status:** Local PostgreSQL backup/restore instructions are documented; scheduled backups, managed backup storage, point-in-time recovery, and restore drills are not implemented.
- **Current scope:** Identity's PostgreSQL database is the only application-connected durable store.
- **Related:** [Identity PostgreSQL persistence](../identity-persistence.md), [Data and migrations](data-and-migrations.md), [Reliable Data and Event Delivery](../architecture/reliable-data-and-event-delivery.md), and [Engineering Runbooks](runbooks.md).

## 1. Current state: do not confuse persistence with backup

Identity uses the service-owned identity_db database in the local PostgreSQL 17 Compose container. Its named Compose volume survives a normal docker compose down, but a volume is not a backup: disk loss, accidental volume deletion, corruption, or host loss can still destroy it.

No scheduled backup job, backup repository, encryption/key-management workflow, retention policy, WAL archive, point-in-time recovery configuration, production database, or tested restore drill currently exists. CI PostgreSQL instances are disposable test databases and are deliberately removed after each run.

MongoDB, Redis, and RabbitMQ containers are not connected to application workflows in the current baseline. Do not imply that their volumes contain authoritative application data. When a real application integration is introduced, its data owner must define backup and recovery for that capability too.

## 2. Local Identity database backup

These commands are for local development data only. Use synthetic test identities; do not copy real customer data into an unmanaged local backup.

Run from the repository root with Docker Compose and the PostgreSQL service running and healthy. Store the dump outside the repository so it cannot be committed accidentally:

```bash
backup_dir="$HOME/saas-platform-backups"
mkdir -p "$backup_dir"
chmod 700 "$backup_dir"

backup_file="$backup_dir/identity_db-$(date -u +%Y%m%dT%H%M%SZ).dump"

docker compose exec -T postgres sh -eu -c '
  pg_dump     --format=custom     --no-owner     --no-privileges     --username "$POSTGRES_USER"     --dbname identity_db
' > "$backup_file"

chmod 600 "$backup_file"
test -s "$backup_file"

docker compose exec -T postgres pg_restore --list < "$backup_file" >/dev/null
printf 'Created and inspected: %s\n' "$backup_file"
```

The custom-format archive can be inspected and selectively restored with pg_restore. This command dumps the Identity database's schema and data. The no-owner/no-privileges options intentionally omit role ownership and grants; they must be recreated through controlled database provisioning, not assumed to be contained in this dump. Do not export PostgreSQL global role/password data into the same backup without a separate security review.

Protect the backup directory and the host account. A file permission mode is not encryption. If backups leave the local machine, use an approved encrypted destination and separately managed keys.

## 3. Verify a backup by restoring to a separate local database

A backup is not proven usable until a restore has been tested. The following creates a separate validation database and does not overwrite identity_db. Confirm the name identity_restore_check is unused before running it.

```bash
docker compose exec -T postgres sh -eu -c '
  createdb --username "$POSTGRES_USER" identity_restore_check
'

docker compose exec -T postgres sh -eu -c '
  pg_restore     --no-owner     --no-privileges     --username "$POSTGRES_USER"     --dbname identity_restore_check
' < "$backup_file"

docker compose exec -T postgres sh -eu -c '
  psql --no-psqlrc     --username "$POSTGRES_USER"     --dbname identity_restore_check     --set=ON_ERROR_STOP=1     --command "SELECT version FROM identity.schema_migrations ORDER BY version; SELECT count(*) AS restored_identity_count FROM identity.identities;"
'
```

Check that the expected migration version is present and that the restored row count matches the source snapshot. Use only synthetic local data. This restore validates archive readability and schema/data reconstruction; because ownership and ACLs were excluded, it does not prove the Identity runtime role has the correct grants or that a production service can safely resume.

After recording the result, remove only the validation database you created, and only after confirming its exact name:

```bash
docker compose exec -T postgres sh -eu -c '
  dropdb --if-exists --username "$POSTGRES_USER" identity_restore_check
'
```

Never substitute identity_db or a shared/production database name in the cleanup command. If restore fails, preserve the archive and diagnostics; do not delete the source database or volume.

## 4. Restore a local development environment

For a disposable local environment, start the Compose database, apply the versioned Identity migration using the documented migration procedure, and restore synthetic test data only into a deliberately selected empty database. Confirm database ownership, schema ownership, role grants, and runtime connection settings before starting Identity.

The current init-databases script provisions identity_db, identity_owner, and identity_app only when PostgreSQL initializes a new data directory. Initialization scripts do not rerun automatically against an existing volume. Do not delete a volume to force initialization unless all data in that volume is intentionally disposable.

Use [Identity PostgreSQL persistence](../identity-persistence.md) for the migration and role boundary. Use [Runbooks](runbooks.md) for service smoke and integration checks.

## 5. Production backup policy requirements (not implemented)

Before production data is accepted, every service owner must document and approve:

- **Data inventory:** authoritative databases, object storage, queues, outbox/inbox, audit records, secrets/configuration dependencies, and derived read models.
- **Recovery objectives:** business-approved recovery point objective (maximum tolerable data loss) and recovery time objective (maximum tolerable restoration time). Do not invent generic targets.
- **Backup method:** logical backups, physical/base backups, and continuous WAL archiving/point-in-time recovery as justified by database size and RPO. A periodic pg_dump alone cannot provide arbitrary point-in-time recovery.
- **Consistency:** transactionally consistent database snapshots and a recovery order for databases, broker state, outbox/inbox, and external provider state.
- **Protection:** encryption in transit and at rest, key rotation/recovery, least-privilege access, separate backup administration, audit trails, and immutability where appropriate.
- **Isolation:** backups stored outside the primary failure/security boundary, with separate credentials and protected deletion controls.
- **Retention:** approved daily/weekly/monthly or business-specific retention, legal hold, privacy/deletion requirements, and documented backup expiry.
- **Monitoring:** backup freshness, job success/failure, archive/WAL lag, storage capacity, integrity checks, and actionable alert ownership.
- **Restore drills:** scheduled restore into an isolated environment, measured recovery time, data-integrity checks, access-control verification, application smoke tests, and evidence retained with the service owner.
- **Runbooks:** incident authority, escalation, decision log, recovery steps, communication, validation, and return-to-service criteria.

Backups are not a substitute for high availability, replication is not a backup, and a successful backup job is not proof of recoverability.

## 6. Recovery procedure for a future production incident

1. Declare the incident, assign an incident/recovery lead, and identify affected services, tenants, data classes, and business operations.
2. Stop or constrain writes to the affected data boundary when continued writes could worsen corruption or make recovery inconsistent. Preserve forensic evidence and relevant logs.
3. Identify the last known-good recovery point, backup integrity, WAL/archive continuity, and estimated data-loss window. Record the decision and approvals.
4. Provision an isolated recovery target with approved network, identity, encryption keys, database engine version, and service-owned roles.
5. Restore the database and required schema/roles/configuration. Apply only migrations compatible with the selected recovery point; do not blindly run the newest application against an old schema.
6. Reconcile cross-service workflows, outbox/inbox records, broker messages, idempotency ledgers, and external-provider effects. Expect duplicate delivery and use the reliable event-delivery rules.
7. Validate schema/migration state, constraints, row counts or domain invariants, tenant isolation, authorization, data freshness, and application readiness. Obtain service-owner approval.
8. Shift traffic gradually, monitor service and business SLIs, and keep the original source immutable until recovery is accepted.
9. Record actual RPO/RTO, data loss, recovery actions, follow-up work, and lessons. Test the corrected procedure.

Never restore directly over the only surviving source before a verified recovery copy exists. Do not expose restored customer data in a developer environment.

## 7. Event and multi-service recovery

When asynchronous integrations are implemented, a database restore may rewind outbox/inbox state relative to broker queues and consumer side effects. Recovery must explicitly handle:

- replay of outbox rows that may already have been published;
- redelivery of messages whose consumer side effect committed before acknowledgement;
- deduplication records retained for the replay horizon;
- queue topology, persistent messages, and dead-letter retention;
- schema versions supported by consumers at the recovery point;
- reconciliation with payment/email/other external providers;
- rebuilding projections and verifying tenant boundaries.

Use stable event IDs and idempotent consumers. Do not claim exactly-once recovery. Follow [Reliable Data and Event Delivery](../architecture/reliable-data-and-event-delivery.md).

## 8. References

- [PostgreSQL 17: pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html)
- [PostgreSQL 17: pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html)
- [PostgreSQL 17: Continuous Archiving and Point-in-Time Recovery](https://www.postgresql.org/docs/17/continuous-archiving.html)
- [NIST SP 800-34 Rev. 1: Contingency Planning Guide](https://csrc.nist.gov/pubs/sp/800/34/r1/upd1/final)
