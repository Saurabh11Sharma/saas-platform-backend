# Platform Capability Centre

**Status:** Product requirement/design only. The runtime lab, telemetry backend and scenario controls are not implemented yet.  
**Product:** [Field Service & Asset Operations](field-service-asset-operations-demo.md)  
**Tracking:** [Issue #43](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/43)

## Purpose

The Platform Capability Centre is the technical demonstration area of the SaaS product. It lets a client manually explore how the platform behaves under normal operation, traffic growth, dependency failure, data pressure, security attempts and recovery.

It is not a static status dashboard. A user chooses a guided scenario, sees its preconditions and expected behavior, runs it against isolated synthetic resources, watches actual service behavior and telemetry, inspects the evidence and follows recovery guidance.

The product has two connected experiences:

- **Business workspace:** customer/site/asset management, service requests, work orders, technician scheduling, parts and service history.
- **Capability Centre:** availability, scalability/performance, reliability, operability, security, recovery, integration and portability experiments.

## Main areas

### 1. Availability and service topology

An interactive dependency map shows each service, its owner, dependencies, version/build, liveness/readiness, health reason, latency/error indicators and incident links.

Users can stop/restart a demo-only service or make a dependency slow/unavailable, observe the impact on business journeys, then restore it. The UI distinguishes liveness (process exists) from readiness (safe to receive work) and identifies blast radius.

### 2. Load and scalability lab

A bounded load-test console lets a user select a named business journey and configure concurrency, ramp-up and short duration. It displays:
- request rate and successful throughput;
- success/error rate;
- p50/p95/p99 latency;
- queue depth and saturation/resource signals where available;
- baseline vs loaded comparisons and measured bottlenecks.

Begin with a bounded Node-based runner against a local synthetic work-order workload. Later, scale stateless service replicas behind a real local load balancer and compare one replica with multiple replicas. Do not claim autoscaling until an actual autoscaler is implemented and observed.

No arbitrary target URLs, shell commands, public third-party targets or production traffic. Enforce strict concurrency, duration, request-count and user quotas, auto-stop and a global stop control.

### 3. Reliability and fault-injection lab

Guided, reversible demo-only scenarios:
- downstream latency/jitter, 5xx, timeout or connection unavailable;
- pause/restart a demo dependency;
- cache outage or stale cache;
- pause a background consumer and accumulate backlog;
- duplicate event/webhook;
- poison/malformed message and dead-letter handling;
- transient failure followed by bounded retry and safe replay;
- rate-limit exhaustion and backpressure.

For each scenario show healthy baseline, injected condition, expected behavior, actual behavior, affected journey, retry/circuit-breaker state, mitigation and final recovery.

All faults are permission-checked, time-bounded, audited and automatically reverted. Test hooks are disabled by default and unavailable in production. No arbitrary command execution or destructive database operations.

### 4. Observability explorer

A user starts a synthetic business action (create a work order, assign a technician, reserve a part or send a webhook) and follows its correlation/trace identifier across service boundaries.

Show structured logs, trace/span waterfall, dependency hops, request counts, error rates, latency histograms, queue/worker metrics, exporter health and links to incidents/runbooks. Redact passwords, tokens, secrets, authorization headers and sensitive personal/customer payloads. Domain/application code must not depend on a telemetry vendor SDK.

### 5. SLO, alerts and incident workflow

Define SLIs such as:
- availability: eligible successful requests / eligible requests;
- latency: p50/p95/p99 for a named operation;
- correctness: accepted/rejected state transitions and invariant violations;
- asynchronous completion: completed jobs / accepted jobs within a stated window;
- freshness: age of the latest processed event/location observation.

Show target, observed result, measurement window, sample size and limitations. Show error-budget/burn-rate views only when enough real observations exist.

Manual incident journey: trigger controlled alert → acknowledge → assign owner → add timeline notes → attach logs/traces → follow runbook → resolve → save incident record.

A configured target such as 99.9% is not proof of achieved availability or a contractual SLA.

### 6. Data durability and recovery lab

Demonstrate service-owned database boundaries and migration history; create and verify a backup of a disposable synthetic database; restore to a separate disposable target; measure restore time and recovered data point; compare observed results with explicitly stated sample RPO/RTO targets; replay pending jobs/events without duplicate effects; and explain migration rollback vs forward-fix.

Never execute destructive restore/migration experiments against production or customer data.

### 7. Security and tenant-isolation lab

Safe negative tests using synthetic principals and tenants:
- cross-tenant object access;
- forged user/tenant/role headers;
- wrong role or missing permission;
- expired/invalid assertion;
- replayed idempotency key;
- bounded credential-guessing/rate-limit attempt;
- malformed/oversized input;
- secret/PII redaction in logs and traces.

Show expected vs actual HTTP result, enforcement boundary and security/audit event. This demonstrates selected controls; it is not a certification or independent penetration test.

### 8. Integration and portability lab

Show versioned HTTP/event contracts, webhook signature verification, duplicate delivery, retry/backoff, dead-letter and safe replay, outbox/inbox health, reconciliation and adapter conformance results.

Only offer provider choices that are actually implemented and tested. A replacement requires an adapter, conformance tests, migration where necessary and operational verification; there is no magic universal provider switch.

### 9. Administration and operations

Keep platform operator, tenant administrator, service operator, dispatcher and technician permissions separate.

The operator view includes service/build status, active incidents and scenarios, background job/queue age, dead-letter review, runbooks, safe stop/restore controls, demo seed/reset, maintenance/feature flags with expiry, quotas and experiment evidence export.

Every privileged operation is checked server-side and audited. It must be reversible or time-bounded.

## Guided scenario catalogue

| Problem a client triggers | Observable behavior | Control/solution being demonstrated |
|---|---|---|
| Downstream slow | Latency percentiles rise; request timeout boundary becomes visible | Timeouts, bounded retry, circuit breaker, graceful degradation |
| Downstream unavailable | Dependency and affected journey become degraded | Bulkhead, fail-fast, safe fallback and recovery |
| Traffic burst | Throughput, latency, errors and saturation change under load | Backpressure, rate limits, capacity management and measured scale-out |
| Replica scale-out | Requests distribute across real replicas | Stateless service, load balancer and before/after measurements |
| Database unavailable | Writes/readiness fail safely; recovery is observable | Connection timeouts, pool health and bounded recovery |
| Connection pool exhausted | Queueing/latency increases within safe bounds | Admission control, pool sizing and backpressure |
| Consumer paused | Queue depth and age rise | Durable work, backlog alert and consumer recovery |
| Duplicate event | One business side effect despite repeated delivery | Idempotency and inbox/deduplication |
| Poison message | Bounded retry then quarantine/DLQ | Retry ceiling, DLQ and controlled replay |
| Webhook receiver fails | Delivery attempts remain pending and retry | Signing, exponential backoff and idempotency |
| Cache unavailable | Database load increases; operations remain correct | Cache-aside fallback and resource bounds |
| Tenant boundary attack | Cross-tenant read/update is denied without data leakage | Resource-owner authorization and tenant isolation |
| Rate abuse | Excess requests get throttled and audited | Rate limits, quotas and abuse controls |
| Bad release | Compatibility/readiness verification fails | Release gates and rollback/forward-fix |
| Restore drill | Recovery duration and recovered checkpoint are measured | Backup validation, restore procedure, sample RPO/RTO |
| Telemetry exporter fails | Application remains bounded; exporter health degrades | Non-blocking export, bounded queue and safe telemetry failure |

Add scenarios only when the corresponding control exists in code and has test evidence.

## Evidence contract

Each scenario run stores: scenario/version, environment, actor, authorization outcome, synthetic tenant/data-set, bounded parameters, start/end times, baseline observations, injected condition/TTL, metric/log/trace references, expected vs actual outcome, recovery/cleanup result, code/build identity and limitations.

Display three different labels consistently:
- **Measured:** directly observed from instrumented runtime behavior.
- **Synthetic:** generated traffic or synthetic test data.
- **Simulated:** a deliberately modelled failure/state, not a real infrastructure event.

Never blend these categories or invent uptime, throughput, latency, SLO compliance, recovery or certification claims.

## Delivery order

1. Instrument real Gateway/Field Operations paths with structured redacted logs, correlation, traces and basic metrics.
2. Build live service topology and health/readiness view.
3. Add bounded load test for a synthetic work-order journey.
4. Add test-only dependency latency/5xx/unavailable scenarios and demonstrate timeout/circuit-breaker/recovery.
5. Add consumer/backlog/DLQ experiments only after a real outbox/inbox producer-consumer workflow exists.
6. Add SLO, alerts, incident workflow and actionable runbooks.
7. Add disposable database restore and schema-compatibility drills.
8. Add security/tenant-isolation, webhook/integration and adapter-conformance scenarios.
9. Add replica scale-out, rollout and more advanced failure experiments only with real implementation and measured evidence.

## Definition of done

A client can start a named safe scenario without writing code, understand its expected result, observe actual system behavior, inspect supporting telemetry, see whether the control worked, recover the environment and read the associated runbook.

A simulated condition must be labelled simulated; live observations must come from instrumentation; targets must not be presented as achieved results; and documentation alone is not an implemented capability.
