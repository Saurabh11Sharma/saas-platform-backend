# Data Ownership, Persistence, and Migrations

## Ownership rules

- Each service owns its business data, schema, migrations, credentials, and persistence adapters.
- No service reads or writes another service's database directly.
- Cross-service data is obtained through an API or a versioned event that populates an explicitly owned local read model.
- A shared database server may host multiple service databases, but database/schema/user permissions must preserve service isolation.
- Cache and search/read models are derived data, not the source of truth for durable business records.

## Repository and persistence boundaries

The application owns the repository port. Infrastructure owns provider-specific clients, queries, mapping, migrations and error translation. Do not expose SQL rows, ORM types, database sessions, driver error objects, or connection details through application contracts.

Repository contracts must state aggregate ownership, uniqueness/concurrency semantics, transaction boundaries, ordering/pagination guarantees, consistency expectations, retry/failure categories, and idempotency where relevant.

Use database constraints for concurrency-sensitive invariants. A read-before-write check cannot guarantee uniqueness under concurrent requests.

## Identity reference implementation

Identity owns identity_db and the identity schema. The versioned migration is applied using a migration/owner principal. The process uses the least-privilege identity_app runtime role. PostgresIdentityRepository uses postgres.js, performs a parameterized insert, and maps only the known normalized-email unique constraint to the application conflict error.

The database integration test proves persistence, generated identity fields, hash redaction, and concurrent duplicate-email handling. The separate role-isolation test proves access boundaries; it is not a substitute for repository integration.

See [Identity PostgreSQL persistence](../identity-persistence.md).

## Migration process

For every schema change:

1. State why the change is required and which service owns the data.
2. Create a versioned migration in that service.
3. Prefer additive, backward-compatible changes first.
4. Apply and test migration against a disposable database with the intended migration role.
5. Test application behavior against the migrated schema using the actual runtime role.
6. Verify uniqueness, constraints, indexes, backfill correctness and concurrency.
7. Document locks, expected duration, operational impact and rollback/forward-fix strategy.
8. Ensure mixed-version compatibility during rolling deployments.
9. Keep migration execution separate from normal runtime DML permissions.
10. Record migration and CI evidence in the PR.

Do not edit a migration already applied to shared environments unless an explicit safe repair policy exists. Add a follow-up migration.

## Field Operations persistence

Field Operations owns the dedicated `field_operations_db` and its `field_operations` schema.
Migrations are applied in order:

1. `001_create_registry` — customers, sites and assets.
2. `002_create_service_requests` — request intake and tenant-aware customer/site/asset links.
3. `003_create_work_orders` — SLA snapshots, lifecycle state and unique request handoff.
4. `004_create_technicians` — technician profiles, qualifications and declared availability.
5. `005_create_work_order_assignments` — required Work Order qualifications and tenant-scoped assignment history.
6. `006_create_parts_inventory` — tenant-scoped parts, stock locations, inventory balances, Work Order reservations and append-only stock movement ledger.

All tenant-owned tables use forced row-level security and tenant-aware keys. Runtime repository
operations use a transaction-local `app.tenant_id` setting, parameterized SQL, explicit tenant
predicates and version-checked updates. Request-to-Work-Order creation is one transaction;
technician profile/qualification/availability changes are one transaction. Assignment writes use a
transaction-scoped advisory lock per tenant/technician, followed by a separate overlap query and
insert; this makes concurrent reservations serialize under READ COMMITTED. A database trigger
provides an additional overlap check, and a partial unique index allows only one active assignment
per Work Order. Release changes status and records reason/time; history is retained.

Migration 006 adds fixed-precision (three decimal place) inventory balances with the invariant
`0 <= reserved_quantity <= on_hand_quantity`. Receipts and positive/negative adjustments update
the balance and append a stock movement in one transaction; negative adjustments cannot reduce
on-hand stock below reserved stock. Reservation transactions lock the Work Order and balance rows,
validate available stock, then update the balance, insert the reservation and append the movement
atomically. This serializes concurrent reservations for the same part/location so stock cannot be
oversold. Release and consumption use optimistic reservation versions and atomically update the
reservation, balance and movement ledger. A database trigger rejects updates/deletes to movement
history and prevents a Work Order from completing or cancelling while any reservation remains
active. Real PostgreSQL integration coverage races reservations, verifies release/consume balances,
checks the Work Order close guard and proves the movement ledger is append-only.

The runtime role can set its own PostgreSQL custom tenant setting. Therefore, this RLS policy is
defense in depth, not proof of caller identity or authorization. A future inbound adapter must
derive tenant scope from a verified principal and enforce membership plus resource-owner
authorization before calling application workflows. The current service has no public data API.

## Provider migration

Switching PostgreSQL to another database provider is not only an adapter implementation. Review:

- type and constraint mapping;
- transaction isolation and locking behavior;
- uniqueness/collation/normalization;
- query and index semantics;
- migration and backfill tooling;
- data export/import and integrity reconciliation;
- downtime or dual-write strategy;
- rollback and provider decommissioning;
- performance and cost under representative workload.

Do not claim another data provider is supported until this work and its tests are complete.

## Backups, retention and privacy

Before production data exists, define backup/restore objectives, encryption, retention, legal deletion, export, audit retention and recovery testing. Avoid putting secrets or excessive personal data in event payloads, logs, caches or analytics stores. Every data domain needs a documented owner and retention rationale.

## Reliable event state and consistency

When a real asynchronous use case is introduced, keep outbox/inbox records in the owning service database. Commit business state and outbox rows together; commit inbox deduplication and consumer side effects together; acknowledge only after the consumer transaction commits. Assume at-least-once delivery and make side effects idempotent. Do not use a shared event database or claim exactly-once business processing.

Use expand/contract migrations and preserve old/new application compatibility during rolling deployments. Outbox/inbox retention must cover the supported retry and replay horizon. Backup and restore plans must account for in-flight events, broker state, schema versions, and reconciliation—not only primary tables.

See [Reliable Data and Event Delivery](../architecture/reliable-data-and-event-delivery.md) and [ADR-0006](../architecture/decisions/0006-reliable-event-delivery.md). These are target design rules; no application publisher, consumer, outbox, or inbox is currently implemented.

## Backup and restore

The local Identity PostgreSQL database can be exported with a custom-format logical dump and restored into a separate validation database. Store dumps outside the repository and use synthetic data only. The documented command intentionally excludes database object ownership and grants; role provisioning and runtime permissions must be recreated and verified separately.

A persistent Compose volume is not a backup. Production recovery requires service-owned RPO/RTO, protected off-boundary backups, retention/deletion policy, restore drills, and a tested schema/role recovery sequence. If asynchronous workflows are added, include outbox/inbox and broker state in the recovery design.

See [Backup and Recovery](backup-and-recovery.md). No scheduled backup, PITR, managed backup storage, or production restore process is currently configured.
