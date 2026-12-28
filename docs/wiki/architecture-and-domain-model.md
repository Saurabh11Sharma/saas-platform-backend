# Architecture and Domain Model

## Architectural style

The platform is organized around bounded contexts and independently deployable services. Within each service, use Hexagonal Architecture and DDD where they make business invariants clearer.

    Inbound adapter -> application use case -> domain model
                             |
                             v
                     outbound application port
                             |
                             v
                    infrastructure adapter
                             |
                       provider system

The dependency direction is inward. Infrastructure and delivery frameworks are details at the edge. See [System Architecture](../architecture/system-architecture.md) and [Hexagonal Architecture](../architecture/hexagonal-and-adapters.md).

## Domain-driven design guidance

- Use the ubiquitous language of the business capability.
- Model invariants inside aggregates/value objects, not in controllers or persistence code.
- Keep aggregates small and transactional boundaries explicit.
- Use domain services only when behavior does not naturally belong to an entity/value object.
- Keep application use cases explicit and focused on orchestration.
- Use domain events for facts meaningful within a bounded context; use versioned integration events for cross-service communication.
- Do not create a service for each table/entity. Service boundaries follow independent business capability and ownership.

## Target service ownership

| Service      | Owns                                                                        | Current implementation                                                                                                           |
| ------------ | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Identity     | Accounts, credentials, identity proof, sessions/token lifecycle             | Domain/application registration foundation, PostgreSQL persistence, and Argon2id hasher adapter; no public registration/auth API |
| Tenant       | Organizations, memberships, invitations, roles/permissions                  | Health-capable shell only                                                                                                        |
| Project      | Projects, tasks, assignments, collaboration                                 | Health-capable shell only                                                                                                        |
| Billing      | Plans, subscriptions, invoices, entitlements, payment references            | Health-capable shell only                                                                                                        |
| Gateway      | External API edge, routing, authentication context and response composition | Liveness/readiness and downstream health aggregation only                                                                        |
| Web          | Presentation and client experience                                          | Planned                                                                                                                          |
| Notification | Delivery preferences, templates, delivery attempts                          | Planned                                                                                                                          |
| Audit        | Security and business activity read model                                   | Planned                                                                                                                          |

Ownership is a target boundary, not a statement that each service is implemented.

## Service boundaries

- One service owns each business aggregate and its transactional persistence.
- A service must not read or write another service's tables.
- Synchronous requests use explicit APIs with timeouts and stable error contracts.
- Asynchronous workflows use versioned integration events and idempotent consumers when a business case requires them.
- Shared code must not expose private domain models or bypass service ownership.
- Cross-service workflows need explicit consistency/recovery design; do not use distributed transactions by default.

## Cross-cutting architecture

- **Identity and access:** authentication establishes a trusted principal; the resource-owning service enforces authorization and tenant ownership.
- **Configuration:** parsed and validated at service startup. Secrets are not committed or logged.
- **Persistence:** repository ports express application needs; adapters contain data mapping, SQL and provider codes.
- **Messaging:** define event schemas, outbox/inbox semantics, retries and dead-letter handling.
- **Observability:** correlation context follows HTTP and message boundaries; sensitive values are redacted.
- **Resilience:** explicit timeouts, bounded retries, idempotency and graceful shutdown.

## Current example: Identity

Identity currently demonstrates:

- framework-independent EmailAddress and Identity domain types;
- a RegisterIdentity application use case;
- application-owned IdentityRepository and PasswordHasher ports;
- a PostgreSQL repository adapter using postgres.js;
- an Argon2id adapter behind the PasswordHasher port, with bounded PHC validation and native-operation concurrency limiting;
- a versioned Identity-owned migration;
- a dedicated runtime database role separate from schema ownership;
- real PostgreSQL persistence/uniqueness integration testing in CI.

The hashing adapter does not add an authentication use case, sessions, or a public registration endpoint. The native package/container matrix and real workload capacity still require CI and deployment-environment verification.

## Field Operations bounded context

Field Operations owns the connected customer-service workflow rather than creating a service
for every entity. The current persisted domain slices are:

- **Registry:** Customer, Site and Asset with tenant-safe parent relationships.
- **Service Requests:** intake, triage, priority and cancellation.
- **Work Orders:** one-per-request handoff, priority-based SLA deadline snapshots and lifecycle.
- **Technicians:** profile, normalized qualification codes and declared availability windows.
- **Assignments:** qualification-checked Work Order assignment, availability validation, overlap prevention under concurrent requests, and retained release history.
- **Parts inventory:** tenant-scoped part and location catalogs, stock balances, reservations, release/consumption lifecycle, and append-only stock movement history (merged in PR #46).

Domain and application code lives in `@saas/field-operations-domain`. PostgreSQL migrations,
repository adapters and integration tests live under
`apps/services/field-operations`. The service uses its own `field_operations_db`; no other
service reads this schema. Composite foreign keys protect tenant/customer/site/asset relationships,
while repository transactions set tenant context and forced RLS adds defense in depth.

Optimistic version checks reject stale edits. Request-to-Work-Order handoff commits the source
request transition and Work Order insert in one database transaction. Technician profile updates
persist the profile, qualifications and availability atomically. Work Orders persist their required
qualification codes. Assignment use cases verify active status, all required qualifications and
availability coverage. The PostgreSQL adapter serializes reservations per tenant/technician, checks
overlap in a fresh transaction snapshot, and retains release history. The database also enforces
one active assignment per Work Order and uses tenant-scoped foreign keys/RLS. The parts inventory
adapter keeps PostgreSQL SQL, row locking, fixed-precision column mapping and transaction details
inside Infrastructure; application ports express atomic stock operations without exposing SQL or
driver types. Migration and adapter SQL are intentionally provider-specific, not portable domain
logic. A different database would require a separately implemented and verified adapter/migration
strategy rather than a configuration-only switch.

There is not yet a running Field Operations process, HTTP adapter, trusted principal boundary,
membership/resource authorization, or public tenant-data API. Never expose these repositories
through a route until the owning service validates a verified principal and authorizes the
specific tenant resource.

## Boundaries to avoid

Do not leak ORM entities or database row types into domain/application; import NestJS into domain/application; make a shared common package the owner of every domain type; use the gateway as the only authorization enforcement point; couple multiple services to one shared database schema; add a broker/plugin abstraction without a use case; or make use cases depend on environment variables/provider selection.
