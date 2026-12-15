# ADR-0006: Reliable event delivery with service-owned outbox and inbox

- **Status:** Accepted as the target design baseline; implementation deferred until a real asynchronous business use case is approved.
- **Date:** 2026-12-11
- **Related:** [ADR-0002](0002-rabbitmq.md), [ADR-0003](0003-service-owned-persistence.md), [ADR-0004](0004-hexagonal-architecture-and-adapter-selection.md).

## Context

The platform has service-owned PostgreSQL persistence for Identity and a RabbitMQ container in local Compose. No application currently publishes or consumes messages. A future asynchronous workflow must not lose a business event between committing local state and publishing to a broker, and consumers must tolerate redelivery and process crashes.

A database transaction and broker publish are separate resource operations. Performing them sequentially creates a dual-write failure window. Exactly-once delivery across independently failing systems is not a realistic default guarantee.

## Decision

1. **Assume at-least-once delivery.** Duplicate publication and delivery are expected; business effects must be idempotent.
2. **Use a transactional outbox per producing service.** Commit business state and immutable outbox record in one local database transaction. A relay publishes the record and marks it delivered only after broker confirmation. Ambiguous outcomes may be published again.
3. **Use a consumer-owned inbox/deduplication record.** Commit inbox identity and consumer local side effect in one local transaction. Acknowledge the broker message only after commit.
4. **Keep data ownership local.** Outbox and inbox state live in the owning service's database. No shared cross-service database or distributed transaction is introduced by default.
5. **Use RabbitMQ as the initial broker**, consistent with ADR-0002. Configure and test durability, publisher confirms, acknowledgements, prefetch, retry, dead-lettering, and ordering requirements explicitly. Application contracts must not hide broker-specific guarantees.
6. **Keep architecture technology-decoupled.** Application-owned event contracts and narrow ports define the capability. RabbitMQ clients, topology, serialization, and delivery mechanics live in Infrastructure adapters selected at the service composition root. No runtime plugin loader or speculative multi-broker abstraction is introduced.
7. **Version contracts deliberately.** Prefer backward-compatible evolution; retain old readers for the supported replay horizon. Use a new version/type for incompatible semantics.
8. **Bound retries and operationalize failures.** Classify transient/permanent/ambiguous failures, use bounded exponential backoff with jitter, dead-letter exhausted/invalid messages, and make replay explicit, authorized, observable, and idempotent.
9. **Use sagas only for justified multi-service workflows.** Each step is locally committed; compensation is an explicit business action. Do not default to distributed transactions.

## Alternatives considered

- **Direct publish after database commit:** rejected because a crash between commit and publish can lose the event.
- **Publish before database commit:** rejected because consumers may observe an event for a transaction that later rolls back.
- **Distributed transaction / two-phase commit:** rejected as the default because it couples availability and operational complexity across services and broker.
- **Exactly-once delivery claim:** rejected because transport guarantees do not make arbitrary business side effects exactly once. Idempotency and durable deduplication are required.
- **Shared event database:** rejected because it violates service data ownership and creates a central coupling point.
- **Broker-specific application logic:** rejected because business rules must not depend on RabbitMQ SDKs or topology details.
- **Universal event bus or multi-broker runtime:** deferred until a concrete use case proves multiple broker implementations are required.

## Consequences

- Each service publishing or consuming durable events owns additional schema, migrations, retention, operational procedures, and integration tests.
- Outbox relays can publish duplicates after ambiguous confirmation; consumers must deduplicate.
- Inbox retention must cover the broker redelivery and supported replay horizon.
- Delivery latency and eventual consistency become explicit product/operational properties.
- Ordering is not global by default; use cases must specify per-aggregate ordering if needed.
- RabbitMQ durability and routing semantics remain visible in Infrastructure and runbooks.
- This decision does not mean messaging is implemented or that every workflow should be asynchronous.

## Implementation gate

Before implementation, identify a real producer/consumer workflow, business invariant, event contract, tenant/data classification, consistency and ordering requirements, retry/DLQ/replay ownership, retention horizon, recovery objectives, and integration-test evidence. Implement one vertical slice and update this ADR if measured requirements invalidate the decision.
