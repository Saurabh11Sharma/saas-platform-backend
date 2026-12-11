# Reliable Data and Event Delivery

- **Status:** Target architecture guidance; no application publisher or consumer is implemented.
- **Scope:** Service-owned persistence, asynchronous integration, and recovery practices for future business workflows.
- **Related decisions:** [ADR-0002](decisions/0002-rabbitmq.md), [ADR-0003](decisions/0003-service-owned-persistence.md), and [ADR-0006](decisions/0006-reliable-event-delivery.md).

## 1. Current state and design intent

Identity's service-owned PostgreSQL database, migration, least-privilege runtime role, and repository adapter are implemented. RabbitMQ exists in local Compose infrastructure, but no application publishes or consumes messages. There is no application outbox, inbox, retry worker, dead-letter processor, or replay implementation.

This document is a design baseline, not authorization to build generic messaging infrastructure before a real producer, consumer, business invariant, and operational owner are identified.

The initial broker decision remains RabbitMQ. Application code depends on capability-oriented ports and application-owned event contracts. Broker SDKs, routing, topology, serialization, and delivery mechanics belong in Infrastructure adapters and service composition. Do not add a universal abstraction that hides broker-specific delivery, ordering, acknowledgement, or failure semantics.

## 2. Data ownership and transaction boundaries

Each service is authoritative for its own records and schema. A service must not query or mutate another service's database, even when databases share a server or cluster.

A local transaction can atomically change records owned by one service. It cannot atomically commit a database transaction and a remote broker publish. Sequential operations are not one atomic operation.

When a business change must produce an event, write business state and an outbox record in the same database transaction:

1. Validate the command and authorization in the owning service.
2. Start a local database transaction.
3. Apply the business state transition.
4. Insert an outbox row containing the immutable event envelope and delivery metadata.
5. Commit both records together.
6. Let a relay publish committed outbox records.
7. Mark a record delivered only after the broker confirms acceptance under the selected durability configuration.

If the transaction rolls back, neither record is visible. If the relay publishes and crashes before recording success, it may publish again. This is expected; consumers must tolerate duplicates.

Outbox rows are owned by the producing service and live in that service's database. Do not create a shared cross-service outbox database. Relay access must be limited to the service-owned outbox records it needs.

## 3. Event contract

An integration event is an immutable statement of a fact that occurred. It is not a command, database-row dump, or internal domain event exposed without review.

Define a service-owned, versioned contract before publishing. Include, where applicable:

| Field          | Purpose                                                              |
| -------------- | -------------------------------------------------------------------- |
| id             | Globally unique event identifier, stable across retries and replays. |
| type           | Stable event name owned by a bounded context.                        |
| specversion    | Envelope specification version when adopting CloudEvents.            |
| source         | Producing service or bounded context.                                |
| subject        | Aggregate/resource identity without leaking sensitive identifiers.   |
| time           | Event occurrence time in a documented UTC format.                    |
| dataschema     | Versioned schema or contract reference.                              |
| correlationid  | Identifier connecting work across a business journey.                |
| causationid    | Command or prior event that caused this event.                       |
| tenant context | Trusted tenant scope; never authorization proof by itself.           |
| data           | Minimum business facts required by intended consumers.               |

Never include passwords, password hashes, access/refresh tokens, session secrets, payment credentials, full request objects, or unnecessary personal data. Prefer identifiers and minimum facts. Consumers authorize access to their own resources; event tenant metadata is context, not permission.

Use CloudEvents when the first event contract is designed and envelope requirements are understood. Use AsyncAPI when actual message channels and operations exist. Do not add empty contract files merely because standards are available.

## 4. Delivery and acknowledgement semantics

Design for **at-least-once processing**, not exactly-once business effects. Network failures, process crashes, broker redelivery, and acknowledgement loss can produce duplicates.

For RabbitMQ, explicitly configure and test durability and delivery properties: durable topology, persistent messages where required, publisher confirms, consumer acknowledgements, prefetch/concurrency bounds, and suitable queue type/replication for the operational target. A successful client write call alone does not prove durable broker acceptance.

The relay must publish the same event ID and payload on retries, wait for publisher confirmation before marking delivery, retain retryable state when confirmation is missing or ambiguous, use bounded concurrency/batches, and expose backlog size, oldest pending age, and publish failures.

The consumer acknowledges only after its local transaction commits. If processing fails before commit, do not acknowledge. If acknowledgement is lost after commit, redelivery is possible; the inbox makes it safe.

Do not promise global ordering. If a use case requires order, define its scope (normally per aggregate), include an aggregate sequence/version, and detect gaps or stale events. Broker ordering depends on topology, routing, concurrency, and retry behavior; document and test the exact guarantee.

## 5. Inbox, deduplication, and consumer transactions

Every consumer that performs durable side effects must be idempotent. A common design is a consumer-owned inbox table with a unique key on consumer identity plus event ID.

Process a message in one local transaction:

1. Insert the inbox/deduplication record.
2. If the unique key already exists in a completed state, treat the delivery as a duplicate and acknowledge it.
3. Apply the consumer's local business state change.
4. Record completion and any next outbox event in the same transaction.
5. Commit, then acknowledge the broker delivery.

If a consumer calls an external provider, the database transaction cannot include that remote side effect. Use a durable local workflow/outbox, provider idempotency key where supported, and reconciliation for ambiguous outcomes. Do not hold a database transaction open across a network call.

Inbox retention must cover the maximum broker redelivery, replay, and recovery horizon. Deleting deduplication records too early can cause an old replay to execute a side effect again. If full inbox retention is too expensive, retain a compact event-ID ledger or business-level idempotency record for the required horizon.

## 6. Retry, poison messages, and dead-letter handling

Classify failures before retrying:

- **Transient:** temporary network interruption, broker unavailability, or bounded dependency overload. Retry with exponential backoff and jitter.
- **Permanent:** invalid schema, unsupported event version, failed invariant, or irrecoverable authorization/data issue. Do not retry indefinitely.
- **Ambiguous:** a remote side effect may have succeeded but its response was lost. Reconcile or retry only with a stable idempotency key.

Bound retries by attempt count and/or elapsed time. Bound delay, total queue age, consumer concurrency, and downstream request rate. Avoid immediate requeue loops and synchronized retry storms.

After exhaustion, route messages to a dead-letter path with original event ID/type, producer/consumer/correlation identifiers, first/last failure time, attempt count, sanitized failure category, diagnostic reference, and schema metadata. Do not copy secrets or sensitive payloads into logs or alert text. Restrict access and define retention. Alert on oldest message age, DLQ growth, poison events, and consumer inactivity.

Replay must be explicit, authorized, and auditable. Before replay, establish partial-processing status, idempotency of downstream effects, contract support, and ordering implications. Preserve the original event ID for retrying the same event; create a new ID only for a genuinely new business fact.

## 7. Schema evolution and compatibility

Treat event schemas as contracts between independently deployed services.

- Prefer additive optional fields with safe defaults.
- Do not change the meaning of an existing field or event type in place.
- Consumers should tolerate unknown optional fields and safely reject unsupported required semantics.
- Avoid enum changes that unexpectedly break older consumers.
- Use a new schema version or event type for incompatible changes.
- Deploy consumers that can read old and new forms before producers emit the new form.
- Retain old readers for the supported replay/retention horizon.
- Test producer output and consumer behavior against versioned fixtures or a schema registry if justified.
- Document ownership, compatibility policy, deprecation dates, and removal criteria.

An envelope version is not the same as the business meaning of an event. A syntactically compatible schema can still be semantically breaking.

## 8. Database schema evolution

Use service-owned expand/contract migrations:

1. **Expand:** add nullable columns, tables, or compatible indexes without removing old behavior.
2. Deploy code that can operate with both old and new schema forms.
3. Backfill in bounded, observable batches with restart/resume support.
4. Switch reads/writes only after reconciliation and compatibility checks.
5. **Contract:** remove obsolete schema only after old application versions and rollback windows have expired.

For large tables, assess lock duration, index-build behavior, write amplification, backfill load, replication lag, and query plans. A migration that works against an empty local database is not evidence of safe production execution.

Migration execution uses a dedicated owner principal. Normal service processes use least-privilege runtime identities without DDL privileges. Migrations are versioned, immutable once shared, and tested against fresh and upgrade paths.

## 9. Consistency, workflows, and compensation

Choose consistency based on the business invariant:

- Keep a strong invariant inside one service and one local transaction where possible.
- Use synchronous APIs only when an immediate authoritative answer is required and dependency coupling is acceptable.
- Use asynchronous events for independent downstream reactions, buffering, and eventual read-model updates.
- Make projection freshness visible; do not present stale read models as authoritative writes.
- Define reconciliation for projections that can drift or miss events.

A saga/process manager is justified only for a real multi-service workflow with independently committed steps. Define its state machine, timeout, retry policy, compensation semantics, terminal/manual-review states, and operator controls. Compensation is a new business action, not a database rollback. Do not introduce a saga framework for simple workflows.

## 10. Backup, restore, retention, and deletion

Each service owner must define recovery point and recovery time objectives from business impact before production data exists. Document backup frequency, encryption, access control, retention, off-account/off-region strategy where appropriate, restore ownership, and restore-drill evidence.

A database backup alone may not recover an asynchronous workflow. Include outbox/inbox state, broker topology/configuration, persistent messages, schema versions, and external-provider reconciliation in recovery plans. Define recovery order and how duplicate delivery remains safe after restore.

Retention applies to primary records, outbox/inbox rows, broker queues, dead-letter stores, backups, logs, and derived read models. Consider legal deletion and retention exceptions across all copies. Document backup expiry behavior; do not promise immediate physical deletion from immutable backups.

## 11. Observability and operational controls

For every producer, relay, broker, and consumer, define throughput and success/failure counts; outbox backlog and oldest pending age; publish-confirm latency/failures; queue depth and oldest message age; consumer lag/processing latency/in-flight count; retry/redelivery counts; dead-letter volume; schema rejection and idempotency-hit counts; database pool saturation; and transaction duration.

Propagate validated, bounded trace/correlation context across HTTP and message boundaries. Avoid high-cardinality labels and sensitive payloads in spans/logs. Alerts need an owner, runbook, severity, and actionable threshold; a queue-depth graph alone is not an operational response plan.

## 12. Required tests before production

Verify at minimum:

- Business state and outbox row commit or roll back together.
- Relay crash before publish, after publish, and before marking delivered.
- Publisher-confirm loss and duplicate publication.
- Consumer crash before commit and after commit but before acknowledgement.
- Duplicate delivery does not duplicate business effects.
- Transient failure, bounded retry, poison-message handling, and DLQ routing.
- Authorized replay and replay after schema evolution.
- Per-aggregate ordering/gap behavior when required.
- Old/new producer-consumer compatibility during rolling deployment.
- Migration from an empty database and the previous supported schema.
- Backup restore and recovery of in-flight work.
- Tenant isolation and sensitive-data redaction across events, inbox, logs, and DLQ.

Use real broker/database integration tests for relied-upon semantics. Mocks and container health checks do not prove persistence, confirms, redelivery, ordering, or recovery behavior.

## 13. Implementation gate

Do not build this as a speculative platform layer. Before implementation, a feature proposal must identify producer/consumer bounded contexts; the business fact and reason for asynchronous delivery; event owner, consumers, data classification, and tenant boundary; consistency and ordering requirements; idempotency key and retention horizon; retry/DLQ/replay owner and runbook; broker configuration and failure semantics; migration/rollback plan; metrics, alerts, capacity limits, recovery objectives; and integration-test/release criteria.

Implement the smallest vertical slice. Keep event contracts and application ports technology-neutral; put RabbitMQ-specific adapters in Infrastructure; bind them in the owning service composition root. Do not add a runtime plugin loader, cross-service database, universal event bus, or second broker without a new evidence-backed ADR.

## References

- [RabbitMQ Reliability Guide](https://www.rabbitmq.com/docs/reliability)
- [RabbitMQ Publisher Confirms](https://www.rabbitmq.com/docs/confirms)
- [RabbitMQ Dead Letter Exchanges](https://www.rabbitmq.com/docs/dlx)
- [CloudEvents Specification](https://cloudevents.io/)
- [AsyncAPI Specification](https://www.asyncapi.com/docs/reference/specification/latest)
- [AWS Prescriptive Guidance: Transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)
- [AWS Prescriptive Guidance: Saga orchestration](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/saga-orchestration.html)
