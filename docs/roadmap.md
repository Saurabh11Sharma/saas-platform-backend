# Delivery Roadmap

This roadmap separates verified implementation from target architecture. A checkbox is complete only when behavior exists and relevant automated or manual verification evidence is available. The [Project Engineering Wiki](wiki/README.md) explains the project process and quality rules.

## Verified baseline

- **Repository foundation — implemented:** npm workspaces, shared TypeScript configuration, lockfile, Prettier formatting, and GitHub Actions CI.
- **Five runnable NestJS processes — implemented as service shells:** API Gateway, Identity, Tenant, Project, and Billing build and start independently.
- **Gateway health aggregation — implemented:** strict downstream readiness contract validation, bounded timeouts, failure reporting, and no exposure of internal service URLs.
- **Identity domain/application — implemented foundation:** EmailAddress and Identity domain models, PasswordHash value object, RegisterIdentity use case, and application-owned repository/password-hashing ports. Unit tests cover validation, NFC normalization, Unicode-code-point policy, use-case orchestration, and redaction.
- **Identity PostgreSQL persistence — implemented and CI verified:** service-owned database, versioned migration, DML-only runtime identity, parameterized repository adapter, database-enforced normalized-email uniqueness, and real PostgreSQL integration tests including concurrent duplicate handling.
- **Field Operations foundation — implemented and merged in PR #45:** persisted Customer/Site/Asset registry; Service Request intake, triage and cancellation; atomic Service Request-to-Work-Order handoff; priority-based SLA deadline snapshots; Work Order lifecycle; technician profiles, qualifications and declared availability; and conflict-safe technician assignments with retained release history. Work Orders persist required qualification codes. Assignment eligibility is rechecked by a database trigger while locking Work Order and Technician rows. Exact-head PR CI and post-merge `main` CI passed on Node 22.12.0, Node 26 and Docker Compose. There is still no running Field Operations process, authenticated inbound adapter, public API contract, membership authorization, or public tenant-data endpoint.
- **Field Operations parts inventory — implemented and merged in PR #46:** tenant-scoped part catalog and stock locations, fixed-precision balances, receipts and adjustments, Work Order reservations, release/consumption lifecycle, and an append-only stock movement ledger. Migration 006 adds tenant-aware keys, forced RLS, balance constraints, row-locked transactional reservations and a database guard that prevents Work Orders closing while reservations remain outstanding. Exact-head CI run [#52354050555](https://github.com/Saurabh11Sharma/saas-platform-backend/actions/runs/52354050555) passed on commit `ce5db37d0924604d75a472f7c45524b43f22c59c`: Node 22.12.0, Node 26 and Docker Compose all succeeded. PR #46 merged as `80c23e10c6f2fe9e475186caf336a3925c0f520c`. Tenant data remains unavailable through a public API.
- **Field Operations field execution — implemented and merged in PR #49:** migration 007 adds versioned checklists, retained checklist answers/rework, technician labour entries, validated evidence metadata, immutable verification decisions and append-only Asset service history. PostgreSQL enforces assigned-technician eligibility, overlapping-labour prevention, checklist submission rules and verified Work Order completion; completion requires all checklists submitted, labour/evidence present, latest verification approved, reservations cleared and assignment completed. Evidence binaries/object storage are not implemented. Exact-head CI run [#52496687286](https://github.com/Saurabh11Sharma/saas-platform-backend/actions/runs/52496687286) passed on `897cff776ac3dd2e4aa1f76192dea79f32961c79`; post-merge `main` CI run [#52497132061](https://github.com/Saurabh11Sharma/saas-platform-backend/actions/runs/52497132061) also passed all three jobs. PR #49 merged as `d73c8c0bdbfb71741cf20b5afc06052e95b0e6ba`. Field Operations still has no running process or public tenant-data API.
- **Identity password hashing — implemented and merged in PR #25:** application-owned hash/verify port, Infrastructure Argon2id adapter, standard PHC output, strict bounded PHC validation, sanitized operational/capacity errors, two active native operations and eight queued operations per process, and real hashing/verification/overload tests. Exact-head PR CI and post-merge `main` CI passed on Node 22.12.0, Node 26, and Docker Compose, including native hashing and verification inside the Identity Bookworm runtime container. Production capacity benchmarking remains required before production use.
- **Hexagonal Architecture — adopted:** application-owned ports, infrastructure-owned adapters, explicit composition roots, provider-specific integration tests, and no arbitrary runtime plugin loader. See [ADR-0004](architecture/decisions/0004-hexagonal-architecture-and-adapter-selection.md).
- **HTTP API contract policy — adopted (documentation only):** OpenAPI 3.2.1 for service-owned HTTP contracts, RFC 9457 Problem Details for errors, and a major-version `/api/v1` route convention. No public Identity/business API or OpenAPI contract file exists yet. See [ADR-0005](architecture/decisions/0005-http-api-contracts-and-error-semantics.md) and the [HTTP API Contract Standards](api/http-api-contract-standards.md).
- **Reliable event delivery policy — adopted as target guidance (documentation only):** at-least-once processing, service-owned transactional outbox/inbox, idempotent consumers, bounded retries, dead-letter handling, explicit replay, and compatibility rules. No application publisher, consumer, outbox, inbox, or replay worker exists. See [ADR-0006](architecture/decisions/0006-reliable-event-delivery.md) and [Reliable Data and Event Delivery](architecture/reliable-data-and-event-delivery.md).
- **Codespaces environment — added and manually validated:** Node 22 Bookworm development container, pinned npm, Docker-in-Docker, dependency installation, unit/build checks, database isolation/persistence checks, and Compose smoke checks. The current exact-head PR and post-merge `main` CI runs passed; future changes remain subject to the same gates.
- **Engineering handbook — documented in this change:** source-controlled wiki covering product scope, technology policy, architecture, coding, testing, security, data, integration, operations, environments, and project delivery. This does not claim planned application capabilities are implemented.
- **Observability instrumentation policy — adopted (documentation only):** OpenTelemetry is the target standard for traces, metrics, and logs, with instrumentation confined to service boundaries/infrastructure and explicit privacy, cardinality, propagation, and bounded-export requirements. No SDKs, collectors, dashboards, alerts, or production telemetry backend are implemented. See [ADR-0008](architecture/decisions/0008-opentelemetry-instrumentation.md).
- **Backup and recovery — local procedure documented; production capability not configured:** a safe local Identity PostgreSQL dump/restore validation procedure is documented. No scheduled backups, protected backup destination, WAL archive/PITR, retention policy, or restore drill exists.

## Current service status

- **API Gateway — Partial:** Readiness and aggregate health only; no public business routing or authentication policy.
- **Identity — Partial:** Domain/application registration, PostgreSQL persistence and Argon2id hash/verify adapter. ADR-0009 selects a browser-first, same-origin BFF and opaque server-side session as the initial design; no public registration/login endpoint, session implementation, BFF, or downstream principal assertion exists.
- **Field Operations — Persisted business workflow implemented; inbound/security boundary outstanding:** Registry, Service Requests, SLA-backed Work Orders, technician assignments, parts inventory/reservations, checklists, labour, evidence metadata, verification and Asset service history are persisted and PostgreSQL integration-tested. No running Field Operations process, authenticated inbound API, verified principal propagation, membership/resource-owner authorization or public tenant-data API exists.
- **Tenant — Shell:** Health endpoint only; no memberships, authorization or persistence.
- **Project — Shell:** Health endpoint only; no project/task workflows or persistence.
- **Billing — Shell:** Health endpoint only; no subscriptions or provider integration.
- **Web — Planned:** No runnable workspace.
- **Notification — Planned:** No runnable workspace or delivery adapter.
- **Audit — Planned:** No runnable workspace or read model.
- **Messaging — Infrastructure only:** RabbitMQ container exists; no application publisher or consumer.
- **Cache — Infrastructure only:** Redis container exists; no application integration.
- **Document store — Infrastructure only:** MongoDB container exists; no application integration.
- **Observability — Planned:** No OpenTelemetry implementation or dashboards.
- **Deployment — Planned:** No infrastructure-as-code, registry publishing or production CD.

## Delivery priorities

### Active product delivery — Field Service & Asset Operations (Issue #43)

The persisted Field Operations journey now covers Registry, Service Requests, SLA-backed Work Orders, technician profiles/assignments, inventory and reservations, checklists, labour, evidence metadata, verification and Asset service history across PRs #45, #46 and #49. These capabilities remain in one bounded context and are backed by real PostgreSQL integration tests. No running Field Operations process or public tenant-data API exists. See the [Field Operations implementation guide](field-operations/README.md).

The next active product increment is the trusted authentication and authorization boundary. Use [ADR-0009](architecture/decisions/0009-browser-first-authentication-and-server-sessions.md) as the accepted initial client/session direction: first-party browser via same-origin BFF and opaque server-side sessions; mobile, CLI and partner clients are deferred. Resolve the remaining coordinated principal/trust contract in [Issue #40](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/40) and [Issue #41](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/41). Implement server-verified principal propagation, authenticated tenant membership, active membership/revocation semantics, and resource-owner authorization at the service that owns each resource. Do not accept tenant identity from request bodies or arbitrary headers. Add negative cross-tenant, unauthorized-member and resource-owner tests plus API contract tests before exposing any tenant-scoped routes.

The Field Operations persistence journey is implemented, but the authenticated inbound process, usable public API and real web workflow remain outstanding. Binary evidence upload/storage is also a later slice; current evidence records are metadata only.

### 1. Identity credential foundation

**Implemented and merged in PR #25:** the application-owned PasswordHasher port exposes hash and verify; Infrastructure supplies the Argon2id adapter, explicit parameters, standard PHC encoding, strict bounded verification validation, sanitized failures, bounded operation admission, and native tests. The existing NFC normalization and 15–128 Unicode-code-point registration policy remain application-owned. Exact-head PR CI and post-merge `main` CI passed on Node 22.12.0, Node 26, and the Docker Compose runtime job. Production capacity benchmarking remains a prerequisite before production use.

Remaining credential work belongs to the account-lifecycle slices below: compromised-password screening, authentication use cases, recovery, abuse controls, audit behavior, and operational capacity testing. Do not expose registration or login until the complete security and abuse-control design is verified.

### 2. Identity account lifecycle

Use the [Identity Account Lifecycle Threat Model](security/identity-account-lifecycle-threat-model.md) as the design baseline for authentication, sessions, token rotation/revocation, account recovery, compromised-password checks, public HTTP contracts, rate limiting, audit events, and tenant-safe error behavior. The initial client and browser session direction are recorded in [ADR-0009](architecture/decisions/0009-browser-first-authentication-and-server-sessions.md). Remaining decisions include downstream assertion format, workload authentication, assurance policy, contact verification, recovery, abuse controls and operational ownership; resolve them before public endpoints. Deliver each capability as a reviewed vertical slice and keep public endpoints disabled until its release gates are verified.

### 3. Tenant and authorization foundations

Implement organization lifecycle, memberships, invitations, roles/permissions, verified principal context, tenant scoping, and cross-tenant denial tests. The owning services must enforce authorization; the gateway is not the only security boundary. Before persistence or public tenant-scoped endpoints, resolve the trust and consistency prerequisites tracked in [Issue #41](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/41): authenticated workload identity, end-user principal assertions, membership source/freshness, revocation, and fail-closed outage semantics.

### 4. Product capabilities

Add Project and Billing workflows only when bounded contexts, persistence needs, APIs/events, failure semantics, and integration tests are defined. Avoid placeholder APIs that imply completeness.

### 5. Reliable data and asynchronous integration

The target architecture and release gate are documented in [Reliable Data and Event Delivery](architecture/reliable-data-and-event-delivery.md) and [ADR-0006](architecture/decisions/0006-reliable-event-delivery.md). Implementation remains deferred until a real producer/consumer workflow is selected. The first vertical slice must include versioned contracts, service-owned outbox/inbox persistence, broker confirms and acknowledgements, idempotency, bounded retries and dead-letter handling, explicit replay/reconciliation, schema compatibility, migration/retention policy, real integration/contract tests, and operational ownership. RabbitMQ is currently infrastructure only; no application publisher, consumer, outbox, inbox, or replay worker exists.

### 6. Operations and delivery maturity

Add structured logs, correlation/trace propagation, OpenTelemetry, metrics/dashboards, SLOs, alerting, runbooks, load/security testing, infrastructure-as-code, release/rollback design, and deployment only after environment and cost controls exist.

## Documentation and language editions

- **English reader-facing Wiki — published:** nine maintained pages cover overview, architecture, setup, Field Operations, security, history, references and roadmap.
- **Simple Hindi reader-facing Wiki — published as a separate edition:** an independent Hindi home page and eight Hindi guides use their own navigation group. English articles remain English-only; the two sections are connected only through a language entry point.
- **Wiki navigation — implemented:** `_Sidebar.md` contains distinct English and सरल हिन्दी groups. The automated publisher syncs 18 reader-facing pages plus the sidebar while preserving unrelated Wiki pages.
- **History — reconciled through merged PR #54:** the changelog and English/Hindi release-history pages record 109 reachable commits on `main` and 46 merged PRs. No formal release or version tag exists.
- **Source of truth:** English and Hindi page sources are maintained under `docs/github-wiki/pages/`; the separate Engineering Handbook remains under `docs/wiki/`.
- **Publishing:** `.github/workflows/publish-wiki.yml` copies maintained pages and the Wiki sidebar to the initialized GitHub Wiki when source pages change on `main`.
- **History and tracking:** the root `CHANGELOG.md`, Wiki release-history page, daily log and Issue #22 record merged documentation milestones and verification evidence. No formal release versions are created until an actual release/tag is published.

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
