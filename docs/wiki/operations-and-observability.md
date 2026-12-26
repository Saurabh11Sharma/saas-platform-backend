# Operations, Observability, and Reliability

## Operational readiness

A service is not production-ready merely because its container starts. Before production use, every service needs a named owner, dependency map, validated config, health semantics, resource limits, telemetry, runbooks, backup/recovery plan, alerting, release/rollback procedure and support expectations.

## Service ownership and handoff

Each service should have a reviewed ownership record before production operation is proposed. Use the [Service Ownership and Operational Handoff template](templates/service-ownership.md) to capture the bounded-context boundary, source-of-truth data, dependency/failure responsibilities, security stewardship, operational evidence, support model, and incoming-owner handoff.

The record assigns no owner by itself. Names, support hours, escalation contacts, access, and recovery authority must be agreed through the organization's approved internal process. Keep this public repository free of private contact details, credentials, and customer information.

The current repository documents target responsibilities in [Service Boundaries](../architecture/service-boundaries.md); it does not establish named production owners, on-call coverage, service-level objectives, or a production support model. Do not mark an ownership or operational gate as passed until accountable roles and evidence are established.

## Health checks

Keep liveness and readiness distinct:

- **Liveness** answers whether the process is functioning and should not normally depend on every external service.
- **Readiness** answers whether the instance can serve its required workload and may verify mandatory dependencies.
- A degraded optional dependency should be represented explicitly; do not hide it as success.
- Timeouts must be bounded and probes must not perform expensive business operations.

Identity readiness checks its required PostgreSQL connection. Gateway readiness and aggregate health are implemented; the aggregate validates downstream service identity/status and uses bounded timeouts. Current health checks are not a complete monitoring system.

## Logs, metrics and traces

Target observability:

- structured logs with timestamp, severity, service, version, environment, trace/correlation ID and safe event name;
- metrics for request count, latency, errors, saturation, queue age/depth, retries, database pool, and resource usage;
- distributed traces across HTTP, database and message boundaries;
- dashboards by service and critical user journey;
- alerts with actionable thresholds and an owner/runbook.

Do not record secrets, authorization headers, plaintext passwords, password hashes, tokens, payment data, or unnecessary personal data. Avoid high-cardinality and sensitive metric labels.

OpenTelemetry and dashboard/alert integration are planned, not implemented in the current baseline. The target instrumentation boundary, trace-context rules, privacy controls, and exporter failure requirements are recorded in [ADR-0008](../architecture/decisions/0008-opentelemetry-instrumentation.md).

## Reliability controls

Use explicit timeouts/cancellation; bounded retry with exponential backoff/jitter only for transient failures; idempotency for retried commands/events; connection pool and concurrency limits; graceful shutdown and in-flight work handling; bulkheads/circuit breakers where they materially isolate failures; dead-letter and replay procedures for asynchronous workflows; and backup/restore tests for durable data.

A retry can amplify load. Do not retry non-idempotent work without an idempotency strategy.

## Service-level indicators and objectives

Define SLIs/SLOs before production traffic. Typical indicators include successful request ratio, latency percentiles, freshness/age of asynchronous work, availability of critical dependencies, and restore-test success. Set targets from product expectations and workload evidence rather than copying arbitrary percentages. Define error budgets and release policy only after metrics are trustworthy.

## Incident management

Every incident should record impact and affected tenants/capabilities; detection and resolution times; timeline/evidence; mitigation/recovery actions; root/contributing causes; data/security impact; follow-up work with owner and due date; and lessons incorporated into tests, alerts, and runbooks.

See [Runbooks](runbooks.md) for current local diagnostics. Production incident management is a target process and must be operationalized before deployment.

## Messaging operations (future capability)

Before a producer/consumer workflow is production-capable, its runbook must cover outbox backlog and oldest pending age, broker publish-confirm failures, queue depth and oldest message age, consumer lag, redelivery/retry counts, dead-letter volume, schema rejection, and idempotency hits. Define alert ownership and thresholds, bounded retry/backoff, poison-message handling, access-controlled dead-letter retention, and an auditable replay procedure.

A restore plan must include service database outbox/inbox state, broker topology and persistent messages, schema versions, and external-provider reconciliation. Test duplicate delivery and crash points before relying on recovery behavior. RabbitMQ's presence and health in local Compose do not establish application-level messaging readiness. No application publisher/consumer, dashboards, or messaging alerts are currently implemented.

See [Reliable Data and Event Delivery](../architecture/reliable-data-and-event-delivery.md) and [ADR-0006](../architecture/decisions/0006-reliable-event-delivery.md).

## Backup and recovery readiness

The local PostgreSQL named volume is persistent across ordinary Compose teardown, but it is not a backup. No scheduled backup, managed backup destination, encryption/key-management workflow, WAL archive/PITR, retention policy, or restore drill is configured. CI databases are disposable and removed after each run.

Before production, each service owner must approve RPO/RTO, backup frequency and method, off-boundary storage, encryption/key recovery, retention/deletion rules, backup monitoring, restore validation, and incident ownership. Recovery must include schema/role provisioning and, when messaging is implemented, outbox/inbox, broker state, and external-provider reconciliation.

See [Backup and Recovery](backup-and-recovery.md) for the local Identity-only validation procedure and future production gates. The local procedure is not a production backup service.

## Release-readiness gate

A successful build or healthy local Compose stack is not authorization to release. Before any shared staging or production deployment is proposed, the service and platform owners must review a release record containing evidence for every applicable gate below. A missing item is a blocker, not an assumed pass. Use the [Release Record template](templates/release-record.md) to capture the scope, evidence, ownership, compatibility, rollout, recovery, approvals, and post-release outcome for each proposed release. The template is a review artifact, not a deployment mechanism or authorization.

### Scope and ownership

- **Required evidence:** Named service owner, supported user journey, dependency/data-flow map, and accountable on-call contact.
- **Current baseline:** Not established for production.

### Security and privacy

- **Required evidence:** Threat review, authentication/authorization and tenant-isolation tests, secret handling, dependency/container findings, and data-retention decision.
- **Current baseline:** Partial Identity foundation; public account flows and tenant authorization remain unimplemented.

### Configuration and supply chain

- **Required evidence:** Validated environment-specific configuration, external secrets, reproducible locked build, pinned images/actions, and artifact provenance appropriate to the target.
- **Current baseline:** Locked CI install and pinned Actions; no release artifact/provenance pipeline.

### Runtime health

- **Required evidence:** Bounded liveness/readiness probes, dependency failure behavior, resource limits, graceful shutdown, and tested startup ordering.
- **Current baseline:** Process/Identity database readiness and local Compose health checks; full production behavior not established.

### Observability

- **Required evidence:** Service/traffic/error/saturation signals, trace propagation, dashboards, actionable alerts, and alert ownership.
- **Current baseline:** OpenTelemetry instrumentation, dashboards, and alerts are not implemented.

### Reliability

- **Required evidence:** Timeout/retry/idempotency behavior, overload limits, dependency-failure tests, and recovery behavior for durable/asynchronous work.
- **Current baseline:** Some local smoke coverage; application messaging and production resilience evidence remain absent.

### Data protection

- **Required evidence:** Approved RPO/RTO, protected backups, encryption/key recovery, retention, and a successful restore drill for each owned store.
- **Current baseline:** Local Identity backup/restore procedure is documented; no managed backup or production restore drill.

### Release and rollback

- **Required evidence:** Immutable versioned artifacts, migration compatibility plan, health-based rollout, tested rollback/forward-fix, and data rollback limitations.
- **Current baseline:** CI builds and tests only; no image publishing or deployment workflow.

### Operational acceptance

- **Required evidence:** Runbooks, incident escalation, support window, capacity evidence, cost owner, and explicit release approval.
- **Current baseline:** Local engineering runbooks exist; production operations and approval model are not established.

For each gate, record one of **pass**, **not applicable with rationale**, or **blocked**, with a link to evidence and an owner for remediation. Do not use a percentage score to conceal a critical blocker. Database migrations require a reviewed expand/contract and recovery plan; restoring a database backup does not automatically restore broker state or reconcile external side effects.

This checklist is a design and review control, not an implemented release-management system. The repository currently has no deployment target, production credentials, image registry workflow, production monitoring, or production rollback mechanism. Production CD remains disabled until the target, access model, cost/security approvals, and rollback path are explicitly established.
