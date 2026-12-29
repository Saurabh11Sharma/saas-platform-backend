# Field Operations Product Guide

## Product journey

`Customer → Site → Asset → Service Request → Work Order/SLA → Technician assignment → Parts → Field execution → Verification → Asset service history`

The capabilities are implemented in one Field Operations bounded context. The project deliberately avoids creating a microservice per entity.

## Implemented capabilities

1. **Registry:** tenant-scoped Customer, Site and Asset workflows; same-tenant parent constraints.
2. **Service Requests:** request submission, triage, priority, cancellation and listing.
3. **Work Orders:** one-per-request handoff, SLA deadline snapshots and explicit lifecycle.
4. **Technicians:** profiles, qualification codes, availability and deactivation.
5. **Assignments:** qualification/availability checks, schedule conflict prevention and retained assignment history.
6. **Parts Inventory:** part catalog, stock locations, fixed-precision balances, receipts/adjustments, Work Order reservations, release/consumption and append-only stock movement ledger.
7. **Field Execution:** versioned checklists, required-item validation, retained answers and rework, technician labour entries, break-adjusted durations and evidence metadata.
8. **Verification:** immutable approval/rework decisions, database-gated Work Order completion and append-only Asset service history.

## Persistence and concurrency

Migrations 001–007 create the service-owned Field Operations schema. Tenant-aware foreign keys and forced RLS are applied. PostgreSQL triggers/transactions defend business invariants under concurrency, including assignment eligibility, inventory oversell prevention, labour-overlap prevention and completion preconditions.

A Work Order cannot complete until every checklist is submitted, labour and evidence exist, the latest verification is approved, reservations are cleared and the assignment is completed. Approval and completion share one transaction.

## Explicitly not implemented

- A running Field Operations application process or authenticated inbound HTTP adapter.
- Public Field Operations endpoints or a public tenant-data API.
- Trusted principal propagation, tenant membership and resource-owner authorization.
- Binary evidence upload, object-storage adapter, malware scanning or secure evidence downloads.
- A user-facing Web workflow.

See the [Field Operations implementation guide](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/field-operations/README.md) and [Issue #43](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/43) for acceptance scope and next gates.
