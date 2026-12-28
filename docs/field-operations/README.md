# Field Operations implementation guide

## Product journey

Field Operations is one bounded context for field-service work:

`Customer → Site → Asset → Service Request → Work Order/SLA → Technician assignment → Parts → Field execution → Verification → Service history`

The Registry, Service Request, Work Order/SLA, technician and assignment foundation was merged
in PR #45. Parts inventory and Work Order reservations were added and merged in PR #46.
Field Operations is still not a running service process and has no authenticated inbound adapter or
public tenant-data API.

## Implemented in the current PR

| Capability                   | Persisted behaviour                                                                           |
| ---------------------------- | --------------------------------------------------------------------------------------------- |
| Customer/Site/Asset Registry | Tenant-scoped create/find/list workflows and same-tenant parent constraints                   |
| Service Requests             | Submission, triage, priority, cancellation and tenant-scoped listing                          |
| Work Orders                  | One-per-request atomic handoff, SLA deadline snapshots, start/complete/cancel lifecycle       |
| Technicians                  | Profile, normalized email, qualification codes, declared availability and deactivation        |
| Technician assignments       | Qualified Work Order assignment, schedule validation, conflict prevention and release history |

Domain and application code is framework-independent in `packages/field-operations-domain`.
The PostgreSQL adapter, migrations and integration tests live in
`apps/services/field-operations`.

## Parts inventory in PR #46

The inventory increment adds tenant-scoped part and stock-location catalogs, on-hand/reserved/available balances with three-decimal precision, stock receipts and audited adjustments, Work Order reservations, release and consumption, and append-only stock movement history. Every balance mutation and its movement record share one PostgreSQL transaction. Reservations lock the Work Order and balance rows so concurrent requests cannot oversell; the database also prevents completion/cancellation while reservations remain outstanding. This inventory increment was merged in PR #46.

## Persistence and isolation

The service owns `field_operations_db` and the `field_operations` schema. The current migration
sequence is:

- `001_create_registry`
- `002_create_service_requests`
- `003_create_work_orders`
- `004_create_technicians`
- `005_create_work_order_assignments`
- `006_create_parts_inventory`

Tenant-owned records use tenant-aware composite foreign keys, forced row-level security, explicit
tenant predicates, and transaction-local `app.tenant_id`. Work Order creation updates the source
request and inserts the Work Order in one transaction. Work Orders persist normalized required
qualification codes. Technician updates write the profile, qualifications and availability
atomically with optimistic version checking. Assignment creation and release use tenant-scoped
transactions and version checks. Before an active assignment is inserted or reactivated, a database
trigger locks the referenced Work Order and Technician rows and rechecks Work Order state,
technician activity, qualification coverage and full-window availability. The trigger also rejects
overlapping technician windows; a partial unique index prevents multiple active assignments for
one Work Order.

Inventory balances, reservations and stock movements are tenant-scoped with forced RLS and
composite tenant foreign keys. Reservation transactions lock the Work Order and inventory balance,
validate available stock, then update the balance, insert the reservation and append its movement
atomically. Release and consumption use version-checked reservation updates and adjust both
reserved and on-hand quantities in the same transaction. Stock movements reject UPDATE/DELETE;
a Work Order cannot complete or cancel while reserved parts remain outstanding.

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
- A technician must be active, hold every required qualification, and have declared availability
  covering the requested assignment window.
- The PostgreSQL assignment trigger independently rechecks Work Order state, technician activity,
  qualifications and availability while holding row locks. This prevents concurrent Work Order or
  technician-profile changes from invalidating the application pre-checks.
- Only one active assignment can exist per Work Order.
- A technician cannot have overlapping active assignments. The PostgreSQL adapter serializes
  schedule reservations with a tenant/technician advisory transaction lock and checks overlap
  before insert; a database trigger provides a second enforcement boundary.
- Assignment history is retained. Releasing an assignment records its timestamp and reason rather
  than deleting the record. Adjacent half-open schedule windows are allowed.
- Part SKUs, stock-location codes and inventory units are normalized; stock quantities use at most
  three decimal places and reserved stock can never exceed on-hand stock.
- Reservations are allowed only for open or in-progress Work Orders and only when available stock
  covers the requested quantity. Concurrent reservations serialize on the inventory-balance row.
- Receipt, adjustment, reservation, release and consumption changes append an immutable movement
  record with signed on-hand/reserved deltas. Work Orders cannot close while a reservation remains
  active.

## Validation

The Field Operations PostgreSQL smoke script applies all six migrations and runs real repository
integration tests for Registry, Service Requests, Work Orders, Technicians, assignments and parts
inventory. Inventory integration coverage races concurrent stock reservations, proves no oversell,
checks release and consumption balances, rejects stock reductions below reserved quantities,
prevents Work Order closure while parts remain reserved, and verifies movement history is append-only.
Assignment coverage checks concurrent overlap, adjacent windows, tenant isolation, release history,
and database-side rejection of inactive technicians, missing qualifications, unavailable windows
and non-open Work Orders. The Node CI matrix
also type-checks, builds and runs the configured workspace unit tests. See the
[Testing and Quality strategy](../wiki/testing-and-quality.md) and [delivery roadmap](../roadmap.md)
for current exact-head evidence.

## Next implementation slice

Next implement field execution: parts-used/returned records, labour entries, checklists, completion
evidence, verification and asset service history. Authentication,
membership/resource authorization, an inbound API and a real web workflow remain separate
release gates before any tenant data is exposed publicly.
