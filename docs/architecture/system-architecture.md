# System Architecture

> **Status:** This describes target architecture unless a component is explicitly marked implemented. Verified status is tracked in the [delivery roadmap](../roadmap.md). The system is capability-first: technology choices are adapter implementations, not domain invariants.

## System context

The platform is intended to serve multiple organizations (tenants). Users authenticate, belong to one or more organizations, and access tenant-scoped capabilities according to membership and permissions.

The target Web application communicates with the API Gateway over HTTPS. The gateway is the frontend-facing entry point: it applies edge policies, propagates verified request context, and composes responses when a screen needs multiple services.

## Architecture and technology policy

The platform adopts service-local Hexagonal Architecture. Domain and application code depend on application-owned contracts, not transport frameworks, database drivers, message SDKs, cloud SDKs, or vendor APIs. Infrastructure adapters implement those contracts. Each service has its own composition root that validates configuration and wires supported adapters.

The architecture does not require every service to use one database, broker, framework, or cloud vendor. A provider may be selected per capability and service when a supported adapter exists. A provider is not supported merely because its name appears in configuration. Every supported alternative needs implementation, configuration validation, conformance tests, integration tests, security review, performance evidence, and operational documentation.

Changing a database, language runtime, or cloud platform is not a free environment toggle. It is a migration that must preserve behavior, data, security, availability, and operational properties. See [Hexagonal Architecture and Adapters](hexagonal-and-adapters.md) and [ADR-0004](decisions/0004-hexagonal-architecture-and-adapter-selection.md).

## Target runtime components

These are capability allocations and initial implementation choices, not mandatory dependencies for every service:

- **Web presentation:** Next.js is the current target choice; the Web workspace is not implemented.
- **HTTP entrypoint:** NestJS is used by the current Gateway and backend service processes. Framework-specific controllers remain outside domain/application.
- **Domain services:** independently deployable bounded-context services with their own domain model, persistence adapters, and transport adapters. Identity has PostgreSQL persistence; Tenant, Project, and Billing remain service shells.
- **Asynchronous integration:** RabbitMQ is the selected initial broker and exists in local Compose. No application publisher/consumer integration exists yet.
- **Transactional persistence:** PostgreSQL is currently used by Identity. Other services choose storage when their consistency and query needs are known.
- **Document/read model:** MongoDB is present in local Compose as a future audit/activity option, not a platform-wide requirement.
- **Cache/ephemeral coordination:** Redis is present in local Compose but not connected to backend workflows.
- **Cloud/runtime:** AWS is a possible target, not an implemented deployment commitment.
- **Cross-cutting capabilities:** observability, secrets, authentication, authorization, resilience, and audit are requirements to implement through explicit service boundaries and adapters.

## Communication

Synchronous HTTP/REST is for immediate request-response interactions. Define OpenAPI contracts, explicit timeouts, consistent errors, pagination, and compatibility policy. Avoid long synchronous chains.

RabbitMQ is the initial target for asynchronous integration and background work. Events describe facts that happened and include stable IDs, schema versions, timestamps, correlation IDs, and causation IDs. Consumers must be idempotent. Broker usage remains unimplemented until application ports, adapters, contracts, and CI tests exist.

## Reliability patterns

- Transactional outbox: commit business changes and outgoing event records in one local transaction; publish asynchronously.
- Inbox/deduplication: record processed message IDs to prevent duplicate effects.
- Retry transient failures with bounded exponential backoff and jitter; route poison messages to dead-letter queues.
- Use saga/process-manager workflows for business processes spanning services.
- Design for at-least-once delivery and idempotent effects; do not claim global exactly-once delivery.
- Define timeouts and cancellation for network operations; avoid unbounded retries.
- Apply bulkheads and circuit breakers only where they materially isolate failures.

## Data ownership

**Target rule:** each service owns its database, migrations, runtime identity, and schema. Other services must not query its tables directly. Required data is obtained through a documented API or propagated through events into an explicitly owned local read model.

**Implemented today:** Identity owns identity_db, its versioned migration, and its PostgreSQL repository adapter. Tenant, Project, and Billing do not yet persist business data. MongoDB, Redis, and RabbitMQ are local infrastructure but are not connected to backend application workflows.

PostgreSQL is the current default transactional store for Identity, not a universal mandate. MongoDB is a candidate for an audit/activity read model where its model is useful. Redis is not the source of truth for durable business records.

## Security and tenant isolation

The target enforcement model is recorded in [ADR-0007: Tenant context and service-level authorization](decisions/0007-tenant-context-and-service-authorization.md). Authentication establishes a principal; each resource-owning service must independently authorize tenant membership and resource access. This is a target decision, not an implemented flow.

- Authenticate at the gateway and verify credentials at relevant service trust boundaries.
- Never trust a client-supplied tenant ID by itself.
- Resolve active tenant from authenticated membership and authorize every operation against it.
- Enforce tenant scope in repositories and database constraints; consider row-level security as defense in depth after threat/operations review.
- Hash passwords with a vetted adaptive algorithm and test the actual runtime configuration before exposing registration.
- Rotate refresh tokens, detect reuse, revoke sessions, and avoid storing raw refresh tokens when implemented.
- Use least-privilege service identities, TLS, secret rotation, and audit security-sensitive actions.

## Architecture inside a service

Inbound adapter → application use case → domain model. Application code defines purpose-specific outbound ports; infrastructure adapters implement them. The Identity example is IdentityRepository → PostgresIdentityRepository, backed by postgres.js. AppModule is the service-local composition root and binds the adapter through NestJS custom providers. Prisma, RabbitMQ, AWS, and Redis are not implemented Identity adapters.

NestJS modules and dependency injection are delivery mechanisms, not the architecture itself. Domain rules must be testable without booting NestJS or connecting infrastructure.

## Observability and operations

Propagate trace context across HTTP and message boundaries. Emit structured logs without credentials or sensitive payloads. Instrument HTTP, database, and message operations with OpenTelemetry when implemented. Provide liveness/readiness checks, queue-depth alerts, latency/error dashboards, and runbooks. Do not mark observability complete because health endpoints exist.

## Deployment

Build one immutable image per deployable application/service. Deploy independently with health checks, resource limits, graceful shutdown, and backward-compatible database/event changes. Infrastructure-as-code and environment-specific configuration belong outside application images. Production deployment and CD are not configured today.

## Current implementation boundary

Runnable applications are the Gateway and Identity, Tenant, Project, and Billing NestJS processes. Identity has PostgreSQL persistence; the other backend services are health-capable shells. Web, Notification, and Audit are planned. RabbitMQ, MongoDB, and Redis are infrastructure containers only until application integration is implemented and tested.

## Avoiding premature complexity

Microservices are an explicit architecture objective, but boundaries must correspond to meaningful business capabilities. Do not split every entity into a service. Do not build a generic plugin marketplace, universal database abstraction, service mesh, or multi-provider matrix without a concrete requirement and an owner for the operational burden.
