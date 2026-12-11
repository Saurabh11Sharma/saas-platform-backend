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
