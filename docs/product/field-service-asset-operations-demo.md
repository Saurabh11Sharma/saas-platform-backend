# Field Service & Asset Operations Platform — Flagship Demo Product

**Status:** Product direction selected; business implementation intentionally follows the Core Platform Foundation in [Issue #44](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/44).  
**Tracking:** [Issue #43 — interactive Field Service & Asset Operations Platform](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/43)

## Implementation priority

This document defines the product destination, not the current engineering queue. First finish the finite platform baseline tracked by [Issue #44](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/44): service runtime/configuration, HTTP validation/errors/contracts, service-owned persistence/migrations/transactions, local seed/reset, and integration/contract testing. Then implement business capabilities in complete vertical slices.

Public login/session rollout, advanced telemetry/monitoring, maps/geospatial providers and the Platform Capability Centre are intentionally later. Do not block core foundation on optional provider integrations or cloud hosting.

## Product intent

The flagship reference application will be a multi-tenant **Field Service & Asset Operations Platform**. It gives prospective clients one coherent business to operate: manage customer sites and physical assets, receive service requests, plan and dispatch technicians, use maps and location intelligence, consume spare parts, complete work, and measure service performance.

This is deliberately broader and more reusable than a pure fleet or warehouse application. It can demonstrate relevant capabilities for facilities management, industrial maintenance, utilities, equipment servicing and IT/field support without building unrelated sample pages.

The product must be genuinely interactive. Users perform actions, business rules decide what is allowed, records persist, and activity/metrics update from those records. A blank dashboard, a collection of health endpoints, static mock counters or an unconnected SDK is not a demo.

## Personas and trust boundaries

- **Platform operator:** manages platform/tenant lifecycle and sees service health and aggregate usage, but does not automatically gain unrestricted access to customer business data.
- **Organization administrator:** manages members, roles, customers, sites, assets, operating settings and tenant audit history.
- **Service coordinator / dispatcher:** triages requests, prioritizes work, schedules qualified technicians, assigns vehicles and handles exceptions.
- **Field technician:** sees assigned work, navigates to sites, follows checklists and records diagnosis, labor, parts and completion evidence.
- **Warehouse operator:** receives, transfers, reserves, issues and returns spare parts.
- **Customer / site contact:** submits service requests and tracks authorized request/work-order status.

Platform administration and tenant administration are separate security boundaries. Every customer, site, asset, work order and inventory record is tenant-scoped and authorized by the resource-owning service.

## First end-to-end demonstration journey

1. An organization administrator opens a seeded demo workspace containing customers, sites, assets, technicians, vehicles and parts.
2. The user finds a site by address, selects a suggestion, confirms the map pin and saves structured address and coordinates with source/verification metadata.
3. A site contact raises a service request for an asset, describes the fault and attaches synthetic evidence.
4. A coordinator triages the request, chooses priority and SLA, then creates a work order.
5. The scheduler assigns a technician whose skills/certifications match and whose working schedule has no conflicting active job.
6. Required spare parts are reserved from an eligible stock location. Duplicate commands are idempotent; concurrent reservations cannot oversell.
7. The technician views the job and destination on a map, follows a checklist, records diagnosis/work notes/labor/parts, and submits completion evidence.
8. The coordinator verifies and closes the work order. Asset service history, inventory, SLA outcomes, audit history and reports update from persisted data.
9. Operations users inspect real service health, logs, metrics, traces and processing status. Simulated vehicle movement is explicitly labelled simulated, never presented as real GPS telemetry.

## Capability catalogue

| Capability | Demonstrable behavior |
|---|---|
| Multi-tenancy and RBAC | Separate organizations, memberships, roles, permissions and protected actions |
| Customer and site management | Customer records, multiple sites, contacts, structured addresses and location confirmation |
| Address and geospatial tools | Address suggestions, geocoding, map pins, nearby search, route/distance display and geofence support |
| Asset management | Asset register, serial/model, site ownership, lifecycle, warranty, service history and maintenance schedules |
| Service management | Request intake, triage, priority, SLA deadlines, work orders, checklists, status transitions and closure |
| Scheduling and dispatch | Technician skills/certifications, availability, conflict prevention, vehicle assignment and dispatch |
| Warehouse and inventory | Parts catalogue, receipts, stock ledger, reservations, issues, consumption, returns and transfers |
| Fleet basics | Vehicle availability, assignment, service location and clearly labelled simulated observations |
| Audit and compliance | Actor/action/target/time/correlation history with tenant-scoped reads |
| Notifications | In-app inbox first; email/SMS adapters only when explicitly configured |
| Integrations | Versioned APIs, webhooks, import/export, idempotency, retry and reconciliation visibility |
| Reports | SLA attainment, first-time-fix rate, backlog, asset downtime, technician utilization and parts consumption |
| Platform operations | Real service readiness, logs, metrics, traces, dependency health and background processing status |
| Administration | Tenant configuration, roles, service catalogue, feature entitlements and platform operations controls |

This is a capability roadmap, not a mandate to implement everything at once. Add a capability when it strengthens the end-to-end journey or proves a meaningful reusable platform feature.

## Business invariants

### Work orders and service lifecycle

- A work order belongs to one tenant and references customer, site and asset records authorized within that tenant.
- Status changes follow an explicit state machine. Invalid transitions fail with stable machine-readable errors.
- Priority/SLA policy creates a recorded due time and breach state; SLA dashboards are computed from real work-order records.
- Assignment validates technician skills/certifications, working availability and conflicting active work.
- Completion requires the configured checklist/evidence and a clear outcome. Reopen, verification and cancellation transitions record reasons and actors.
- Repeated create/assign/complete commands use idempotency keys where the contract requires them.

### Inventory and parts

- On-hand, reserved and available quantities are distinct for each tenant/warehouse/location/part.
- Available quantity cannot become negative, including under concurrent reservations.
- Reservations link to work orders and have explicit issue, release, expiry and return semantics.
- Each receipt, movement, issue, consumption, adjustment and return appends a ledger entry; history is never silently overwritten.
- A work order cannot consume unavailable/unreserved stock without an explicit authorized exception.

### Assets, sites and geography

- Assets are owned by a tenant and linked to a tenant-owned customer/site.
- Structured postal address, coordinates, geocoding source, confidence/verification and user-confirmed pin are separate fields/concepts.
- Provider outage or low-confidence match cannot silently change a stored address or coordinate.
- Location observations include source and timestamp; stale/out-of-order observations cannot overwrite newer positions.
- Precise personal/device location is not collected unless a defined workflow requires it.

### Scheduling and fleet

- Technicians and vehicles cannot be double-booked unless a documented capacity policy permits overlap.
- Skill/certification validity is checked when assigning work.
- Route/distance is provided by a dedicated adapter; straight-line distance is not marketed as route optimization.
- Simulated telemetry is labelled in API records and UI.

## Geospatial provider policy

- Address lookup/geocoding and route/distance are separate application-owned ports.
- Map rendering is a frontend adapter. The map renderer, tile provider, geocoder and routing engine are distinct dependencies with different licensing, attribution, quotas and privacy constraints.
- Prefer open standards and local/demo options that do not require a credit card. Validate current service terms and rate limits before choosing a hosted provider.
- Throttle and cache only as provider terms permit, attribute map data correctly, and provide a deterministic local adapter for tests/offline development.
- Automated tests must not depend on public map/geocoding availability.

## Operations and administration experience

- Organization admins see only their tenant's users, configuration, customers, sites, assets, work orders, stock and audit records.
- Platform operators see health and aggregate system metrics, not arbitrary tenant details by default.
- Logs are structured, correlated and redacted for credentials, tokens, personal data and sensitive headers.
- Metrics and traces come from instrumented runtime behavior and use bounded-cardinality dimensions.
- Scalability/availability demonstrations use repeatable load profiles, concurrency tests, failure injection, latency/error percentiles and resource bounds. Separate measured results from design targets.

## Delivery sequence

1. **Trust and access foundation:** coordinate Issues #40 and #41. #40 owns Identity user authentication, sessions and assertion issuance; #41 owns workload identity and downstream principal/membership validation. No public tenant data before these boundaries are implemented and tested.
2. **Service-management core:** customer/site and asset register, service-request intake, work-order state machine, SLA policy and real persistence/API tests.
3. **Scheduling and field execution:** skill/availability-aware assignment, checklists, work notes, completion and asset service history.
4. **Parts and warehouse:** service-owned parts/inventory model, atomic reservations/issues/returns and concurrency tests.
5. **Runnable Web experience:** frontend connected to real APIs, seeded demo organization/roles, useful operational views, map-enabled sites/work orders and meaningful loading/empty/error states.
6. **Geospatial:** provider-neutral address suggestions/geocoding, confirmed map pins, nearby search and route adapter.
7. **Administration and observability:** scoped admin, audit, logs/metrics/traces, background processing and service status.
8. **Fleet, notifications and integrations:** vehicle/dispatch workflow, visibly simulated tracking, in-app notices, webhooks and retries.
9. **Demo hardening:** reproducible setup/seed/reset, end-to-end journeys, tenant isolation, load/failure tests, runbooks and documented free-tier constraints.

## Architecture constraints

- Preserve DDD, Hexagonal Architecture, replaceable adapters, explicit composition roots and service-owned databases.
- Do not create a microservice for each entity or split services just to increase the count. Start with coherent service-management ownership; extract bounded contexts when independent data ownership, load or deployment requirements justify it.
- Keep domain/application independent from NestJS, React, map SDKs, geocoders, routing vendors, database drivers, broker SDKs and hosting providers.
- No service reads another service's database. Cross-service operations use versioned contracts/events with idempotency, timeouts and explicit failure/recovery semantics.
- Authorization is enforced at the resource-owning service, not only by the frontend or gateway.
- Use synthetic seed data. No paid provider, credit card, production customer data or secrets in Git are required for local development.

## Demo-ready acceptance

A fresh environment can start and seed the application. An authorized user can complete service request → triage → qualified scheduling → parts reservation → field execution → completion/verification through the UI. State persists across refresh/restart. Invalid transitions, double-booking, duplicate commands, stock oversell and cross-tenant access are rejected by server controls and tests. Address/map workflows work with a policy-compliant adapter. Audit records show real actions. Operational panels show real signals. End-to-end and integration tests pass on exact-head CI.

A screen backed only by static arrays, a health endpoint, a container, an unconnected SDK or fabricated metrics does not meet this definition.


## Platform Capability Centre

The business workspace is paired with a first-class technical demonstration environment. Clients should be able to run safe, bounded load tests; inject reversible faults into demo-only dependencies; inspect service topology and availability; correlate logs/traces/metrics; explore SLO/error-budget and incident/runbook workflows; run disposable data-recovery drills; test tenant isolation/security controls; and inspect event/webhook retry and dead-letter behavior. The lab must show problem → expected impact → measured observation → control → recovery evidence. It must distinguish live measurements from synthetic traffic and simulated faults. See the [Platform Capability Centre design](platform-capability-centre.md). This is planned capability, not implemented functionality.
