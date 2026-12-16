# Service Boundaries and Ownership

This table records the **target ownership model**, not a claim that every deployable, database, or workflow is implemented. The status column reflects the current repository baseline.

| Deployable        | Current status                                                                                        | Owns / target capability                                                                                  | Primary store (target)                      |
| ----------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Web (Next.js)     | Planned; no runnable workspace                                                                        | UI and presentation                                                                                       | None                                        |
| API Gateway / BFF | Partial; runnable NestJS process and health aggregation                                               | Edge policies, public API boundary, frontend composition                                                  | No business database                        |
| Identity          | Partial; registration foundation, PostgreSQL repository, and Argon2id hash/verify adapter implemented | Identity records and credentials; public authentication, sessions, and token lifecycle remain future work | PostgreSQL (`identity_db` implemented)      |
| Tenant            | Service shell; no business persistence                                                                | Organizations, memberships, invitations, roles                                                            | PostgreSQL (target)                         |
| Project           | Service shell; no business persistence                                                                | Projects, tasks, assignments                                                                              | PostgreSQL (target)                         |
| Billing           | Service shell; no business persistence                                                                | Plans, subscriptions, invoices, provider references                                                       | PostgreSQL (target)                         |
| Notification      | Planned; no runnable workspace                                                                        | Templates, preferences, delivery attempts                                                                 | PostgreSQL + Redis transient state (target) |
| Audit             | Planned; no runnable workspace                                                                        | Append-oriented audit records and query model                                                             | MongoDB (target)                            |

Only Identity currently connects to its service-owned PostgreSQL database. Tenant, Project, and Billing are runnable process shells; their target stores are not provisioned as application persistence. MongoDB, Redis, and RabbitMQ are currently local infrastructure dependencies, not integrated backend capabilities.

## Accountability and operational ownership

The table above describes bounded-context responsibility, not assigned personnel or production support. Use the [Service Ownership and Operational Handoff record](../wiki/templates/service-ownership.md) when a service owner is formally established. Until then, treat ownership, on-call coverage, escalation, SLOs, and recovery authority as unassigned/not established; do not infer them from a service name or team boundary.

## Boundary rules

- A service is the sole writer and schema owner for its business data. Identity is the only service with implemented business persistence today.
- Shared packages contain contracts and technical utilities, not shared domain entities or repositories. Capability ports belong to the application/service that owns the use case; infrastructure adapters stay within that service.
- A service may keep a local projection of another service's published facts; that projection is not the source of truth.
- The gateway must not become a second domain layer. Business decisions stay in owning services.
- Cross-service workflows use events or sagas; never distributed database transactions.
- Every event has an owner, schema version, compatibility policy, and documented consumers.

## Example interactions

- Identity authenticates a user; gateway validates access credentials and propagates verified claims.
- Tenant resolves memberships and active organization.
- Project authorizes operations against tenant membership/permissions through a bounded API or versioned local projection.
- Project commits business data and an outbox record atomically, then publishes a project-created event.
- Notification consumes relevant events and schedules delivery. Duplicate deliveries are harmless through inbox/idempotency keys.
- Audit consumes security and business events and builds an append-oriented searchable activity model.
- Billing consumes tenant lifecycle events and owns provider webhooks, subscription state, and reconciliation.

These are target interactions, not evidence of completed integrations. At present, Identity PostgreSQL persistence is the implemented data path; the listed cross-service API/event workflows remain planned until their owning services, contracts, and tests exist.
