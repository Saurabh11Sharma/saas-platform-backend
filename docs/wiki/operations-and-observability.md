# Operations, Observability, and Reliability

## Operational readiness

A service is not production-ready merely because its container starts. Before production use, every service needs a named owner, dependency map, validated config, health semantics, resource limits, telemetry, runbooks, backup/recovery plan, alerting, release/rollback procedure and support expectations.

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

OpenTelemetry and dashboard/alert integration are planned, not implemented in the current baseline.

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
