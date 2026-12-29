# Field Operations implementation guide

## Product journey

Field Operations is one bounded context for field-service work:

`Customer → Site → Asset → Service Request → Work Order/SLA → Technician assignment → Parts → Field execution → Verification → Service history`

The Registry, Service Request, Work Order/SLA, technician and assignment foundation was merged
in PR #45. Parts inventory and Work Order reservations were added in PR #46. Field execution,
checklists, labour, evidence metadata, verification and Asset service history were added in PR #49.
The persisted workflow is covered by real PostgreSQL integration tests, but Field Operations is still
not a running service process and has no authenticated inbound adapter or public tenant-data API.

## Implemented in the current PR

| Capability                   | Persisted behaviour                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Customer/Site/Asset Registry | Tenant-scoped create/find/list workflows and same-tenant parent constraints                                         |
| Service Requests             | Submission, triage, priority, cancellation and tenant-scoped listing                                                |
| Work Orders                  | One-per-request atomic handoff, SLA deadline snapshots, start/complete/cancel lifecycle                             |
| Technicians                  | Profile, normalized email, qualification codes, declared availability and deactivation                              |
| Technician assignments       | Qualified Work Order assignment, schedule validation, conflict prevention and release history                       |
| Field execution              | Versioned checklists, checklist answers/submission/rework, assigned-technician labour entries and evidence metadata |
| Verification and history     | Immutable approval/rework decisions, database-gated completion and append-only Asset service history                |

Domain and application code is framework-independent in `packages/field-operations-domain`.
The PostgreSQL adapter, migrations and integration tests live in
`apps/services/field-operations`.

## Parts inventory in PR #46

The inventory increment adds tenant-scoped part and stock-location catalogs, on-hand/reserved/available balances with three-decimal precision, stock receipts and audited adjustments, Work Order reservations, release and consumption, and append-only stock movement history. Every balance mutation and its movement record share one PostgreSQL transaction. Reservations lock the Work Order and balance rows so concurrent requests cannot oversell; the database also prevents completion/cancellation while reservations remain outstanding. This inventory increment was merged in PR #46.

## Field execution and verification in PR #49

Migration `007_create_field_execution` adds versioned Work Order checklists and items, technician
labour entries, evidence metadata, immutable verification decisions and Asset service history.
The domain/application layer requires every required checklist item to pass or be explicitly marked
not applicable before submission. Failed and not-applicable answers require an explanation. A rework
decision reopens submitted checklists while retaining their previous answers and advancing their
version.

Labour duration is derived from start/end time minus break minutes. PostgreSQL locks the Work Order
and Technician when labour/evidence is inserted, requires an active Technician and active assignment,
and rejects overlapping labour intervals for the same technician. Evidence is currently metadata
only: the stored record includes a storage key, MIME type, byte size, SHA-256 and capture/upload
metadata. Binary upload, object storage, malware scanning and evidence download are not implemented.

Approval and Work Order completion occur in one transaction. The database requires all Work Order
checklists to be submitted, labour and evidence to exist, the latest verification to be approved,
parts reservations to be cleared, and the active assignment to be completed. Labour, evidence,
verification and Asset service-history records are append-only. When an approved Work Order
completes against an Asset, PostgreSQL appends the Asset service-history entry.

## Persistence and isolation

The service owns `field_operations_db` and the `field_operations` schema. The current migration
sequence is:

- `001_create_registry`
- `002_create_service_requests`
- `003_create_work_orders`
- `004_create_technicians`
- `005_create_work_order_assignments`
- `006_create_parts_inventory`
- `007_create_field_execution`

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
- Every required checklist item must pass or be explicitly marked not applicable before submission;
  failed/not-applicable answers require an explanation. Rework retains prior responses and reopens the
  checklist with a new version.
- Labour and evidence can be recorded only for an in-progress Work Order by an active assigned
  technician. PostgreSQL prevents overlapping labour intervals for the same technician.
- Work Order completion requires all checklists submitted, labour and evidence present, latest
  verification approved, no active parts reservations, and completed technician assignment.
- Completion approval, assignment completion and Work Order completion share one transaction;
  approved completion appends immutable Asset service history.

## Validation

The Field Operations PostgreSQL smoke script applies all seven migrations and runs real repository
integration tests for Registry, Service Requests, Work Orders, Technicians, assignments, parts
inventory and field execution. Coverage includes concurrent stock-reservation and labour-overlap
races, checklist failure/rework/resubmission, evidence metadata, verification history, approved
completion, append-only records, Asset service history and tenant isolation. The Node CI matrix also
type-checks, builds and runs the configured workspace unit tests. Exact-head PR #49 CI run
[#392](https://github.com/Saurabh11Sharma/saas-platform-backend/actions/runs/52496687286) and
post-merge `main` CI run [#393](https://github.com/Saurabh11Sharma/saas-platform-backend/actions/runs/52497132061)
passed Node 22.12.0, Node 26 and Docker Compose. See the
[Testing and Quality strategy](../wiki/testing-and-quality.md) and [delivery roadmap](../roadmap.md)
for current exact-head evidence.

## Next implementation slice

Implement the trusted authentication and authorization boundary before creating public Field
Operations routes. The server must derive the principal from a verified credential/session, derive
tenant context from current authenticated membership, and enforce resource ownership at the
Field Operations service boundary. Add negative cross-tenant and unauthorized-member tests plus
API contract tests. Never treat a client-supplied tenant, user or role header as proof of identity.

After those gates pass, add the authenticated Field Operations process/API and a real web workflow.
Implement binary evidence upload/download through a service-owned object-storage adapter only with
access control, content validation, malware scanning and lifecycle/retention rules.
