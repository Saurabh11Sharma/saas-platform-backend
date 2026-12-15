# API, Events, and Service Integration

## Service-to-service boundary

A service exposes capabilities through explicit, versioned contracts. Do not import another service's implementation classes or query its database. The owning service remains authoritative for its data and authorization.

## HTTP/API design

Use the [HTTP API Contract Standards](../api/http-api-contract-standards.md) for route versioning, OpenAPI descriptions, status codes, Problem Details, compatibility, idempotency, pagination, and contract-test requirements. ADR-0005 records the platform decision to use OpenAPI 3.2.1 and RFC 9457.

When an API is introduced:

- Define resource and use-case semantics before route syntax.
- Publish a service-owned OpenAPI 3.2.1 contract and version breaking changes deliberately.
- Use RFC 9457 Problem Details (`application/problem+json`) for machine-readable API errors.
- Validate request shape, size, encoding, and semantic constraints at the inbound boundary.
- Do not expose stack traces, SQL, vendor details, secrets, or account-enumeration outcomes.
- Define pagination, filtering, sorting, rate limits and maximum payload sizes.
- Set explicit connection/request/response timeouts.
- Propagate correlation/trace context without trusting arbitrary identity claims.
- Enforce authorization and tenant ownership inside the service that owns the resource.
- Use idempotency keys for operations where client retries could duplicate side effects.

The current Gateway exposes health endpoints/aggregation only. There is no public registration or general business API in the baseline.

## Event design

Use asynchronous messaging when a workflow benefits from decoupling, buffering, independent processing, or eventual consistency. RabbitMQ is the selected initial broker, but applications do not currently publish or consume messages.

An integration event should include, where applicable:

- globally unique event ID;
- event type and schema version;
- occurred-at timestamp in a defined format;
- producer/service identity;
- aggregate/entity identifier;
- correlation and causation IDs;
- tenant context derived from trusted service state;
- minimal payload required by consumers.

Events describe facts that happened, not commands disguised as facts. Avoid exposing internal aggregate shape and sensitive data.

## Delivery semantics and reliability

The target delivery contract is at-least-once, not exactly-once business effects. Consumers must be idempotent. Use a consumer-owned inbox/deduplication key, bounded retry with exponential backoff/jitter, and a dead-letter workflow for permanently invalid or exhausted messages. Acknowledge only after the consumer's local transaction commits.

For reliable publication, use a transactional outbox so the business write and immutable event record commit in the same service-owned transaction. The relay marks delivery only after broker confirmation; an ambiguous result can cause a duplicate, which the inbox must safely absorb. Do not perform a database/broker dual-write and call it atomic.

Do not promise global ordering. Specify per-aggregate ordering only where a business invariant requires it. Define contract version compatibility, replay horizon, retention, operator-controlled replay, and observability before release. For cross-service business processes, use an explicit saga/process manager only when justified by real workflow state, timeout, compensation, and operator visibility. Do not introduce distributed transactions by default.

See [Reliable Data and Event Delivery](../architecture/reliable-data-and-event-delivery.md) and [ADR-0006](../architecture/decisions/0006-reliable-event-delivery.md).

## Contract evolution

- Add fields in backward-compatible ways where possible.
- Define default/optional semantics and enum evolution.
- Version when meaning or structure breaks compatibility.
- Keep old consumers working during rolling deployment.
- Test producers and consumers against the contract/schema.
- Store representative, non-sensitive contract fixtures.
- Document deprecation windows and replay compatibility.

## External provider adapters

Payment, email, SMS, storage, search, and identity providers are separate capabilities. Define only operations a business use case needs. Keep provider types and webhook verification in infrastructure/transport boundaries. Verify signatures, timestamps, replay windows, idempotency and reconciliation before acting on provider callbacks.

Do not select a vendor in a domain rule. The service composition root chooses the configured supported adapter.
