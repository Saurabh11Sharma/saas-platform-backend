# ADR-0008: OpenTelemetry instrumentation and telemetry export boundary

- **Status:** Accepted as the target instrumentation standard; not yet implemented
- **Date:** 2026-12-24
- **Owners:** Platform architecture; operational owner not yet assigned
- **Related:** [Operations, Observability, and Reliability](../../wiki/operations-and-observability.md), [Service Boundaries](../service-boundaries.md), [ADR-0004](0004-hexagonal-architecture-and-adapter-selection.md)

## Context

The platform needs consistent service-level telemetry to diagnose request failures, dependency latency, saturation, and future asynchronous work across independently deployed services. The current repository has process and dependency readiness checks, but no OpenTelemetry instrumentation, collector, telemetry backend, dashboards, alert rules, or production operating environment.

A service-local instrumentation standard should preserve correlation across HTTP and future messaging boundaries without making domain/application code depend on a telemetry vendor or deployment-specific collector. It must also avoid turning trace metadata into an authentication or authorization mechanism, and must not leak credentials, personal data, or tenant-sensitive information.

## Decision

1. **Adopt OpenTelemetry as the platform instrumentation standard** for traces, metrics, and logs when telemetry is implemented. Use the language/runtime APIs and SDKs appropriate to each service; this is an instrumentation convention, not a mandate that every service use one framework or deployment.
2. **Keep instrumentation at service boundaries and infrastructure adapters.** HTTP controllers/clients, database adapters, broker adapters, and process entrypoints may create spans and record operational measurements. Domain entities and business rules must not import OpenTelemetry SDK types or vendor telemetry clients. If a use case needs a business outcome to be observable, expose a narrow application event/port only when a concrete requirement justifies it; do not add telemetry calls to domain logic.
3. **Propagate standard trace context across trusted service calls.** Use W3C Trace Context for trace propagation where supported. Validate and bound inbound context, and treat all propagated trace/baggage values as untrusted diagnostic metadata. They must never establish caller identity, tenant membership, permissions, or service trust. Do not put secrets, raw user identifiers, credentials, or sensitive tenant data in baggage.
4. **Use stable, low-cardinality measurements.** Record request count, duration, outcome, dependency latency/failure, saturation, and queue age/depth when those capabilities exist. Do not use user IDs, tenant IDs, resource IDs, raw URLs, exception messages, or other unbounded/sensitive values as metric labels. Define service-specific names and units with the relevant OpenTelemetry semantic conventions.
5. **Make telemetry export an infrastructure concern.** Services may export using OTLP to an explicitly configured collector or compatible backend. The collector, backend/vendor, hosting location, retention, sampling, access model, and cost limits are not selected by this ADR. Do not add a vendor SDK, endpoint, credential, or exporter until a real environment and owner are approved.
6. **Make telemetry failure non-fatal by default.** Export queues and network timeouts must be bounded. Exporter outages must not block request handling or business transactions; use bounded buffering and drop/health signals rather than unbounded memory or retries. A service may fail startup only when a separately reviewed security or operational requirement explicitly makes telemetry mandatory.
7. **Protect telemetry as sensitive operational data.** Redact authorization headers, cookies, passwords, password hashes, tokens, payment details, and unnecessary personal data. Apply access control, retention, and deletion policy to traces and logs as well as primary data. Avoid recording full request/response bodies by default.
8. **Instrument only implemented capabilities.** Do not add queue, database, cache, or provider metrics for integrations that do not exist. Do not claim distributed tracing, SLOs, dashboards, or alerting until instrumentation, export, queries, ownership, and tests are present.

## Consequences

- Services can use a common trace and metric vocabulary while retaining service-local composition roots and provider-specific exporter configuration.
- Instrumentation can be added incrementally without coupling domain/application packages to a telemetry vendor.
- Trace propagation improves diagnosis but is not a security boundary; identity and tenant authorization remain governed by their own reviewed contracts and ADR-0007.
- Exporter and collector outages require explicit bounded behavior and operational visibility so telemetry does not become a new availability dependency.
- Telemetry data creates privacy, access-control, retention, and cost obligations that must be approved before a backend is selected.
- This ADR does not implement instrumentation, choose a collector/backend, define SLO targets, or establish production monitoring.

## Alternatives considered

- **Vendor-specific SDKs in service code:** Rejected because they couple service implementation and domain/application packages to a telemetry provider and complicate migration.
- **Logs only:** Rejected as the platform-wide standard because logs alone do not provide consistent distributed trace context or aggregatable latency/saturation measurements.
- **A central observability service owned by the platform:** Deferred. It would introduce a deployable service, availability dependency, data store, and operational ownership before a real workload or staffing model exists. A collector/backend is an infrastructure capability, not automatically a business microservice.
- **Choose a hosted telemetry vendor now:** Deferred because no production target, data classification approval, retention requirement, budget, or operational owner exists.
- **Instrument domain entities directly:** Rejected because it introduces technical concerns into business rules and risks making core behavior depend on telemetry availability.

## Verification before implementation

A service adopting this ADR must provide:

- tests that verify trace context is propagated across its actual inbound/outbound transport adapters without accepting it as an identity assertion;
- tests that sensitive headers, credentials, and request data are not exported;
- bounded exporter queue, timeout, shutdown, and outage behavior;
- stable metric dimensions with cardinality review;
- resource/service identity and version attributes sourced from validated runtime configuration;
- evidence that telemetry export failure does not fail business requests or transactions;
- documented retention, access, deletion, sampling, and cost policy for the selected environment;
- dashboards, actionable alert thresholds, runbook links, and accountable alert ownership before production traffic.

## Revisit when

- The first business endpoint or cross-service workflow needs end-to-end diagnosis.
- A production or staging environment, telemetry data classification, retention policy, budget, and operational owner are approved.
- A concrete exporter/backend requirement changes the service deployment or data-residency model.
- Service-level objectives and alert policies can be based on representative workload and trustworthy measurements.

## References

- [OpenTelemetry documentation](https://opentelemetry.io/docs/)
- [OpenTelemetry semantic conventions](https://opentelemetry.io/docs/specs/semconv/)
- [W3C Trace Context](https://www.w3.org/TR/trace-context/)
