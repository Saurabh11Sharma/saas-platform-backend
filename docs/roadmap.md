# Delivery Roadmap

This roadmap separates verified implementation from target architecture. A checkbox is complete only when behavior exists and relevant automated or manual verification evidence is available. The [Project Engineering Wiki](wiki/README.md) explains the project process and quality rules.

## Verified baseline

- **Repository foundation — implemented:** npm workspaces, shared TypeScript configuration, lockfile, Prettier formatting, and GitHub Actions CI.
- **Five runnable NestJS processes — implemented as service shells:** API Gateway, Identity, Tenant, Project, and Billing build and start independently.
- **Gateway health aggregation — implemented:** strict downstream readiness contract validation, bounded timeouts, failure reporting, and no exposure of internal service URLs.
- **Identity domain/application — implemented foundation:** EmailAddress and Identity domain models, PasswordHash value object, RegisterIdentity use case, and application-owned repository/password-hashing ports. Unit tests cover validation, NFC normalization, Unicode-code-point policy, use-case orchestration, and redaction.
- **Identity PostgreSQL persistence — implemented and CI verified:** service-owned database, versioned migration, DML-only runtime identity, parameterized repository adapter, database-enforced normalized-email uniqueness, and real PostgreSQL integration tests including concurrent duplicate handling.
- **Field Operations product foundation — implemented in the open shared PR #45, not merged:** persisted Customer/Site/Asset registry; Service Request intake, triage and cancellation; atomic Service Request-to-Work-Order handoff; priority-based SLA deadline snapshots; Work Order lifecycle; technician profiles, qualifications and declared availability; and conflict-safe technician assignments with retained release history. Work Orders persist required qualification codes. Assignment eligibility checks technician status, qualification matching and availability; PostgreSQL tenant-scoped transactions serialize technician schedule reservations and prevent overlapping active assignments, with forced RLS, tenant-aware composite foreign keys and optimistic concurrency. Exact-head CI passed on commit `b45bb42d4e744fd8ea22efea0674f9f67b4dcd65` in [run #52345828519](https://github.com/Saurabh11Sharma/saas-platform-backend/actions/runs/52345828519): Node 22.12.0, Node 26 and Docker Compose all succeeded. There is still no running Field Operations process, authenticated inbound adapter, public API contract, membership authorization, or public tenant-data endpoint.
- **Identity password hashing — implemented and merged in PR #25:** application-owned hash/verify port, Infrastructure Argon2id adapter, standard PHC output, strict bounded PHC validation, sanitized operational/capacity errors, two active native operations and eight queued operations per process, and real hashing/verification/overload tests. Exact-head PR CI and post-merge `main` CI passed on Node 22.12.0, Node 26, and Docker Compose, including native hashing and verification inside the Identity Bookworm runtime container. Production capacity benchmarking remains required before production use.
- **Hexagonal Architecture — adopted:** application-owned ports, infrastructure-owned adapters, explicit composition roots, provider-specific integration tests, and no arbitrary runtime plugin loader. See [ADR-0004](architecture/decisions/0004-hexagonal-architecture-and-adapter-selection.md).
- **HTTP API contract policy — adopted (documentation only):** OpenAPI 3.2.1 for service-owned HTTP contracts, RFC 9457 Problem Details for errors, and a major-version `/api/v1` route convention. No public Identity/business API or OpenAPI contract file exists yet. See [ADR-0005](architecture/decisions/0005-http-api-contracts-and-error-semantics.md) and the [HTTP API Contract Standards](api/http-api-contract-standards.md).
- **Reliable event delivery policy — adopted as target guidance (documentation only):** at-least-once processing, service-owned transactional outbox/inbox, idempotent consumers, bounded retries, dead-letter handling, explicit replay, and compatibility rules. No application publisher, consumer, outbox, inbox, or replay worker exists. See [ADR-0006](architecture/decisions/0006-reliable-event-delivery.md) and [Reliable Data and Event Delivery](architecture/reliable-data-and-event-delivery.md).
- **Codespaces environment — added and manually validated:** Node 22 Bookworm development container, pinned npm, Docker-in-Docker, dependency installation, unit/build checks, database isolation/persistence checks, and Compose smoke checks. The current exact-head PR and post-merge `main` CI runs passed; future changes remain subject to the same gates.
- **Engineering handbook — documented in this change:** source-controlled wiki covering product scope, technology policy, architecture, coding, testing, security, data, integration, operations, environments, and project delivery. This does not claim planned application capabilities are implemented.
- **Observability instrumentation policy — adopted (documentation only):** OpenTelemetry is the target standard for traces, metrics, and logs, with instrumentation confined to service boundaries/infrastructure and explicit privacy, cardinality, propagation, and bounded-export requirements. No SDKs, collectors, dashboards, alerts, or production telemetry backend are implemented. See [ADR-0008](architecture/decisions/0008-opentelemetry-instrumentation.md).
- **Backup and recovery — local procedure documented; production capability not configured:** a safe local Identity PostgreSQL dump/restore validation procedure is documented. No scheduled backups, protected backup destination, WAL archive/PITR, retention policy, or restore drill exists.

## Current service status

| Area             | Status               | Verified boundary                                                                                                                                                                                     |
| ---------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API Gateway      | Partial              | Readiness and aggregate health only; no public business routing/auth policy                                                                                                                           |
| Identity         | Partial              | Domain/application registration slice, PostgreSQL persistence, and Argon2id hash/verify adapter; no public registration/authentication endpoint                                                       |
| Field Operations | In progress (PR #45) | Persisted registry, service requests, SLA-backed work orders, technicians and conflict-safe assignments; no running process, authenticated inbound API, or public tenant-data API                     |
| Tenant           | Shell                | Health endpoint only; no memberships, authorization, or persistence                                                                                                                                   |
| Project          | Shell                | Health endpoint only; no project/task workflows or persistence                                                                                                                                        |
| Billing          | Shell                | Health endpoint only; no subscriptions or provider integration                                                                                                                                        |
| Web              | Planned              | No runnable workspace                                                                                                                                                                                 |
| Notification     | Planned              | No runnable workspace or delivery adapter                                                                                                                                                             |
| Audit            | Planned              | No runnable workspace or read model                                                                                                                                                                   |
| Messaging        | Infrastructure only  | RabbitMQ container exists; no application publisher/consumer                                                                                                                                          |
| Cache            | Infrastructure only  | Redis container exists; no application integration                                                                                                                                                    |
| Document store   | Infrastructure only  | MongoDB container exists; no application integration                                                                                                                                                  |
| Observability    | Planned              | No OpenTelemetry implementation or dashboards                                                                                                                                                         |
| Deployment       | Planned              | No infrastructure-as-code, registry publishing, or production CD                                                                                                                                      |

## Delivery priorities

### Active product delivery — Field Service & Asset Operations (Issue #43)

The current product direction is a persisted field-service journey, not additional empty service shells. The shared PR #45 now contains the persisted Registry, Service Request, Work Order/SLA, technician profile/qualification/availability and conflict-safe assignment foundations in one Field Operations bounded context. It includes tenant-scoped application workflows, real PostgreSQL isolation tests and concurrent schedule-reservation coverage, but remains unmerged and is not externally accessible. See the [Field Operations implementation guide](field-operations/README.md).

To complete the first registry slice, resolve the coordinated principal/trust contract in [Issue #40](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/40) and [Issue #41](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/41), then implement the authenticated inbound boundary, request validation, API contract tests, and negative membership/resource-authorization tests. Do not accept tenant identity from request bodies or arbitrary headers, and do not expose registry data before those checks exist.

The next business slice is tenant-safe parts reservation against Work Orders and Assets, followed by field execution, completion evidence, verification and service history as separate tested increments.

### 1. Identity credential foundation

**Implemented and merged in PR #25:** the application-owned PasswordHasher port exposes hash and verify; Infrastructure supplies the Argon2id adapter, explicit parameters, standard PHC encoding, strict bounded verification validation, sanitized failures, bounded operation admission, and native tests. The existing NFC normalization and 15–128 Unicode-code-point registration policy remain application-owned. Exact-head PR CI and post-merge `main` CI passed on Node 22.12.0, Node 26, and the Docker Compose runtime job. Production capacity benchmarking remains a prerequisite before production use.

Remaining credential work belongs to the account-lifecycle slices below: compromised-password screening, authentication use cases, recovery, abuse controls, audit behavior, and operational capacity testing. Do not expose registration or login until the complete security and abuse-control design is verified.

### 2. Identity account lifecycle

Use the [Identity Account Lifecycle Threat Model](security/identity-account-lifecycle-threat-model.md) as the design baseline for authentication, sessions, token rotation/revocation, account recovery, compromised-password checks, public HTTP contracts, rate limiting, audit events, and tenant-safe error behavior. Resolve its open client, assurance, provider, and session decisions before implementation. Deliver each capability as a reviewed vertical slice and keep public endpoints disabled until its release gates are verified.

### 3. Tenant and authorization foundations

Implement organization lifecycle, memberships, invitations, roles/permissions, verified principal context, tenant scoping, and cross-tenant denial tests. The owning services must enforce authorization; the gateway is not the only security boundary. Before persistence or public tenant-scoped endpoints, resolve the trust and consistency prerequisites tracked in [Issue #41](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/41): authenticated workload identity, end-user principal assertions, membership source/freshness, revocation, and fail-closed outage semantics.

### 4. Product capabilities

Add Project and Billing workflows only when bounded contexts, persistence needs, APIs/events, failure semantics, and integration tests are defined. Avoid placeholder APIs that imply completeness.

### 5. Reliable data and asynchronous integration

The target architecture and release gate are documented in [Reliable Data and Event Delivery](architecture/reliable-data-and-event-delivery.md) and [ADR-0006](architecture/decisions/0006-reliable-event-delivery.md). Implementation remains deferred until a real producer/consumer workflow is selected. The first vertical slice must include versioned contracts, service-owned outbox/inbox persistence, broker confirms and acknowledgements, idempotency, bounded retries and dead-letter handling, explicit replay/reconciliation, schema compatibility, migration/retention policy, real integration/contract tests, and operational ownership. RabbitMQ is currently infrastructure only; no application publisher, consumer, outbox, inbox, or replay worker exists.

### 6. Operations and delivery maturity

Add structured logs, correlation/trace propagation, OpenTelemetry, metrics/dashboards, SLOs, alerting, runbooks, load/security testing, infrastructure-as-code, release/rollback design, and deployment only after environment and cost controls exist.

## Completion rules

A milestone is complete only when:

- scope and acceptance criteria are agreed;
- code follows architecture and security rules;
- appropriate unit, integration, contract, and end-to-end coverage exists;
- migrations and compatibility have been verified;
- configuration, documentation, and operational procedures are updated;
- exact-head required CI checks pass;
- status is accurately reflected in this roadmap and the daily log.

Do not mark a target architecture component implemented because its container, dependency, interface, or documentation exists.
