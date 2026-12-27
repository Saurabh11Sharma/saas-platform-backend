# Delivery Roadmap

This roadmap separates verified implementation from target architecture. A checkbox is complete only when behavior exists and relevant automated or manual verification evidence is available. The [Project Engineering Wiki](wiki/README.md) explains the project process and quality rules.

## Immediate priority — Core Platform Foundation

**Issue #44 is the active engineering milestone.** The repository has a substantial starter base, but repeatable configuration, transport validation/error handling, a second service's owned-database/migration example, transactional integration tests and a one-command local seed/reset path still need to be closed.

Finish only the bounded items in [Issue #44](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/44). Do not turn this phase into an open-ended platform rewrite. Build a reusable pattern by proving it in real services, keep optional technology out until a use case requires it, and require exact-head CI evidence.

**Explicitly later:** public login/session/refresh rollout, business UI/workflows, advanced telemetry/monitoring, geospatial providers, Capability Centre/load/fault labs, and cloud deployment.

## Verified baseline

- **Repository foundation — implemented:** npm workspaces, shared TypeScript configuration, lockfile, Prettier formatting, and GitHub Actions CI.
- **Five runnable NestJS processes — implemented as service shells:** API Gateway, Identity, Tenant, Project, and Billing build and start independently.
- **Gateway health aggregation — implemented:** strict downstream readiness contract validation, bounded timeouts, failure reporting, and no exposure of internal service URLs.
- **Identity domain/application — implemented foundation:** EmailAddress and Identity domain models, PasswordHash value object, RegisterIdentity use case, and application-owned repository/password-hashing ports. Unit tests cover validation, NFC normalization, Unicode-code-point policy, use-case orchestration, and redaction.
- **Identity PostgreSQL persistence — implemented and CI verified:** service-owned database, versioned migration, DML-only runtime identity, parameterized repository adapter, database-enforced normalized-email uniqueness, and real PostgreSQL integration tests including concurrent duplicate handling.
- **Identity password hashing — implemented and merged in PR #25:** application-owned hash/verify port, Infrastructure Argon2id adapter, standard PHC output, strict bounded PHC validation, sanitized operational/capacity errors, two active native operations and eight queued operations per process, and real hashing/verification/overload tests. Exact-head PR CI and post-merge `main` CI passed on Node 22.12.0, Node 26, and Docker Compose, including native hashing and verification inside the Identity Bookworm runtime container. Production capacity benchmarking remains required before production use.
- **Hexagonal Architecture — adopted:** application-owned ports, infrastructure-owned adapters, explicit composition roots, provider-specific integration tests, and no arbitrary runtime plugin loader. See [ADR-0004](architecture/decisions/0004-hexagonal-architecture-and-adapter-selection.md).
- **HTTP API contract policy — adopted (documentation only):** OpenAPI 3.2.1 for service-owned HTTP contracts, RFC 9457 Problem Details for errors, and a major-version `/api/v1` route convention. No public Identity/business API or OpenAPI contract file exists yet. See [ADR-0005](architecture/decisions/0005-http-api-contracts-and-error-semantics.md) and the [HTTP API Contract Standards](api/http-api-contract-standards.md).
- **Reliable event delivery policy — adopted as target guidance (documentation only):** at-least-once processing, service-owned transactional outbox/inbox, idempotent consumers, bounded retries, dead-letter handling, explicit replay, and compatibility rules. No application publisher, consumer, outbox, inbox, or replay worker exists. See [ADR-0006](architecture/decisions/0006-reliable-event-delivery.md) and [Reliable Data and Event Delivery](architecture/reliable-data-and-event-delivery.md).
- **Codespaces environment — added and manually validated:** Node 22 Bookworm development container, pinned npm, Docker-in-Docker, dependency installation, unit/build checks, database isolation/persistence checks, and Compose smoke checks. The current exact-head PR and post-merge `main` CI runs passed; future changes remain subject to the same gates.
- **Engineering handbook — documented in this change:** source-controlled wiki covering product scope, technology policy, architecture, coding, testing, security, data, integration, operations, environments, and project delivery. This does not claim planned application capabilities are implemented.
- **Observability instrumentation policy — adopted (documentation only):** OpenTelemetry is the target standard for traces, metrics, and logs, with instrumentation confined to service boundaries/infrastructure and explicit privacy, cardinality, propagation, and bounded-export requirements. No SDKs, collectors, dashboards, alerts, or production telemetry backend are implemented. See [ADR-0008](architecture/decisions/0008-opentelemetry-instrumentation.md).
- **Backup and recovery — local procedure documented; production capability not configured:** a safe local Identity PostgreSQL dump/restore validation procedure is documented. No scheduled backups, protected backup destination, WAL archive/PITR, retention policy, or restore drill exists.

## Current service status

| Area           | Status              | Verified boundary                                                                                                                               |
| -------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| API Gateway    | Partial             | Readiness and aggregate health only; no public business routing/auth policy                                                                     |
| Identity       | Partial             | Domain/application registration slice, PostgreSQL persistence, and Argon2id hash/verify adapter; no public registration/authentication endpoint |
| Tenant         | Shell               | Health endpoint only; no memberships, authorization, or persistence                                                                             |
| Project        | Shell               | Health endpoint only; no project/task workflows or persistence                                                                                  |
| Billing        | Shell               | Health endpoint only; no subscriptions or provider integration                                                                                  |
| Web            | Planned             | No runnable workspace                                                                                                                           |
| Notification   | Planned             | No runnable workspace or delivery adapter                                                                                                       |
| Audit          | Planned             | No runnable workspace or read model                                                                                                             |
| Messaging      | Infrastructure only | RabbitMQ container exists; no application publisher/consumer                                                                                    |
| Cache          | Infrastructure only | Redis container exists; no application integration                                                                                              |
| Document store | Infrastructure only | MongoDB container exists; no application integration                                                                                            |
| Observability  | Planned             | No OpenTelemetry implementation or dashboards                                                                                                   |
| Deployment     | Planned             | No infrastructure-as-code, registry publishing, or production CD                                                                                |


## Flagship interactive product — Field Service & Asset Operations

**Status: product direction selected; business workflows and Web experience not implemented.** Tracking: [Issue #43](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/43). See the [product brief](product/field-service-asset-operations-demo.md).

The flagship demo is a multi-tenant Field Service & Asset Operations Platform. Its connected workflow is site/asset → service request → work order/SLA → qualified technician assignment → parts reservation → field execution → completion and service history. Maps/address lookup, warehouse/fleet capabilities, tenant administration, audit and operational observability extend that same scenario.

The first implementation priority is real service-management domain/application logic and invariant tests, followed by service-owned PostgreSQL persistence and versioned APIs, then a runnable Web workspace integrated with real APIs. Do not prioritize dashboard appearance over business behavior or mark static mock data as implemented. Issues #40 and #41 remain prerequisites for exposing authenticated tenant data. Local development and CI must remain usable without paid providers or a credit card; use synthetic data and deterministic geospatial test adapters.

## Later phase — Platform Capability Centre

**Status: planned; no operational lab, telemetry backend or scenario runner is implemented.** See the [design](product/platform-capability-centre.md) and [Issue #43](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/43).

The client-facing lab must provide hands-on evidence for availability, scalability, reliability, operability, performance, security, recovery, integration and portability. Build in this order: instrument real service paths; live topology/health view; bounded load tests; reversible demo-only fault scenarios; correlated logs/traces/metrics; SLO/incident/runbook workflows; disposable restore drills; tenant-isolation/security and event reliability scenarios; then real replica scale-out. Every run must capture expected vs actual outcome and recovery evidence. Clearly separate measured runtime observations, generated traffic and simulated failures.

## Delivery priorities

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
