# Field Operations implementation guide

## Product journey

Field Operations is one bounded context for field-service work:

`Customer → Site → Asset → Service Request → Work Order/SLA → Technician assignment → Parts → Field execution → Verification → Service history`

The first persisted foundations are in the shared, unmerged PR #45. This guide describes what
exists in that branch; it does not claim the PR is merged or publicly usable.

## Implemented in the current PR

| Capability                   | Persisted behaviour                                                                     |
| ---------------------------- | --------------------------------------------------------------------------------------- |
| Customer/Site/Asset Registry | Tenant-scoped create/find/list workflows and same-tenant parent constraints             |
| Service Requests             | Submission, triage, priority, cancellation and tenant-scoped listing                    |
| Work Orders                  | One-per-request atomic handoff, SLA deadline snapshots, start/complete/cancel lifecycle |
| Technicians                  | Profile, normalized email, qualification codes, declared availability and deactivation  |

Domain and application code is framework-independent in `packages/field-operations-domain`.
The PostgreSQL adapter, migrations and integration tests live in
`apps/services/field-operations`.

## Persistence and isolation

The service owns `field_operations_db` and the `field_operations` schema. The current migration
sequence is:

- `001_create_registry`
- `002_create_service_requests`
- `003_create_work_orders`
- `004_create_technicians`

Tenant-owned records use tenant-aware composite foreign keys, forced row-level security, explicit
tenant predicates, and transaction-local `app.tenant_id`. Work Order creation updates the source
request and inserts the Work Order in one transaction. Technician updates write the profile,
qualifications and availability atomically with optimistic version checking.

The custom tenant setting can be set by the database runtime role itself. RLS is therefore only
defense in depth. It does not authenticate a request or authorize a user. The tenant value must
come from a verified principal, and membership/resource authorization must happen before any
inbound adapter can call these use cases. There is no public Field Operations API yet.

## Domain rules currently covered

- A Site belongs to a Customer in the same tenant.
- An Asset belongs to a Site in the same tenant.
- A Service Request references a Customer and one of that customer's Sites; an optional Asset
  must belong to that same tenant and Site.
- A Work Order can be created only from a triaged request, and only one Work Order can exist for
  each tenant/request pair.
- SLA response and resolution deadlines are snapshotted at Work Order creation.
- Work Order and Service Request transitions reject invalid states and stale versions.
- Technician qualification codes are normalized and unique.
- Declared availability windows must be valid, ordered and non-overlapping.
- A technician must be active and hold every required qualification to be considered capable.
- Declared availability is not a reservation. It does not prevent two Work Orders being assigned
  to the same technician at overlapping times.

## Validation

The Field Operations PostgreSQL smoke script applies all four migrations and runs real repository
integration tests for Registry, Service Requests, Work Orders and Technicians. The Node CI matrix
also type-checks, builds and runs the configured workspace unit tests. See the
[Testing and Quality strategy](../wiki/testing-and-quality.md) and [delivery roadmap](../roadmap.md)
for current exact-head evidence.

## Next implementation slice

Implement conflict-safe technician assignment to Work Orders:

1. Model assignment and its lifecycle/history without leaking persistence concerns into the domain.
2. Require active technician status and qualification compatibility.
3. Validate the requested schedule against declared availability.
4. Prevent overlapping active assignments under concurrent requests using database-enforced
   constraints or transactional locking—not only a read-before-write check.
5. Make assignment, reassignment and unassignment versioned and auditable.
6. Add tenant-isolation, qualification, inactive-technician, overlap and concurrency integration
   tests before exposing any API.

Parts reservation and field execution follow after assignment is reliable. Authentication,
membership/resource authorization, an inbound API and a real web workflow remain separate
release gates before any tenant data is exposed publicly.
