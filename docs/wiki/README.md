# Project Engineering Wiki

This is the source-controlled, versioned engineering wiki for the SaaS Platform. It is stored with the code so architecture, implementation, tests, delivery rules, and operating procedures can be reviewed and changed together.

It is the **single navigation point** for product and engineering knowledge. Focused documents under docs/architecture, docs/ci-cd.md, docs/roadmap.md, and docs/identity-persistence.md remain the authoritative detailed records for their specific topics; this wiki connects them and provides the wider operating model.

> **Important:** the wiki describes both rules and target capabilities. A design or plan is not evidence that software exists. Use the status labels below and verify the [roadmap](../roadmap.md) before relying on a capability.

## Start here

| Audience / task                                          | Guide                                                                                   |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| New contributor or project overview                      | [Product and requirements](product-and-requirements.md)                                 |
| Keep business logic independent of technology            | [Technology and portability policy](technology-and-portability.md)                      |
| Understand bounded contexts and service responsibilities | [Architecture and domain model](architecture-and-domain-model.md)                       |
| Implement or review code                                 | [Coding and engineering standards](coding-and-engineering-standards.md)                 |
| Decide what and how to test                              | [Testing and quality](testing-and-quality.md)                                           |
| Change schemas or data providers                         | [Data and migrations](data-and-migrations.md)                                           |
| Design reliable asynchronous workflows                   | [Reliable data and event delivery](../architecture/reliable-data-and-event-delivery.md) |
| Plan database backup and recovery                        | [Backup and recovery](backup-and-recovery.md)                                           |
| Integrate services or external providers                 | [API, events, and integration](api-events-and-integration.md)                           |
| Design versioned HTTP API contracts                      | [HTTP API contract standards](../api/http-api-contract-standards.md)                    |
| Assess security and privacy                              | [Security and privacy](security-and-privacy.md)                                         |
| Operate and troubleshoot the platform                    | [Operations and observability](operations-and-observability.md)                         |
| Plan features, PRs, releases, and milestones             | [Project management and delivery](project-management-and-delivery.md)                   |
| Configure local/CI/production environments               | [Environments and deployment](environments-and-deployment.md)                           |
| Run common diagnostics                                   | [Runbooks](runbooks.md)                                                                 |

## Current implementation snapshot

| Capability                                                  | Status                                                                                   |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| API Gateway, Identity, Tenant, Project, Billing processes   | Runnable processes; business capability completeness varies                              |
| Identity domain/application registration foundation         | Implemented and unit-tested                                                              |
| Identity-owned PostgreSQL persistence                       | Implemented and real-database integration-tested                                         |
| Identity Argon2id password hashing and verification         | Implemented in Infrastructure; PR and main CI passed                                     |
| Field Operations Registry, Service Requests and Work Orders | Persisted in merged PR #45; exact-head CI passed                                          |
| Field Operations technician profiles and availability       | Persisted in merged PR #45; exact-head CI passed                                          |
| Field Operations technician assignments                     | Persisted in merged PR #45; qualification/schedule checks and concurrent overlap test pass |
| Field Operations parts inventory and reservations            | Persisted in draft PR #46; transactional stock ledger and oversell test pass               |
| Public registration/authentication/session APIs             | Not implemented                                                                          |
| Tenant membership and authorization                         | Planned                                                                                  |
| Project and Billing business workflows                      | Planned                                                                                  |
| RabbitMQ application integration                            | Not implemented; local broker container exists                                           |
| MongoDB/Redis application integration                       | Not implemented; local containers exist                                                  |
| Web, Notification, Audit applications                       | Planned                                                                                  |
| OpenTelemetry, dashboards, alerting                         | Planned                                                                                  |
| Infrastructure-as-code and production deployment            | Not configured                                                                           |

The source of truth for current status is [Delivery Roadmap](../roadmap.md). Update this table when implementation evidence changes.

## Governance and source of truth

When sources disagree, use this order:

1. Running code and exact-head tests for what currently executes.
2. Accepted Architecture Decision Records for durable design decisions.
3. Service contracts and focused engineering guides for detailed rules.
4. This wiki for project-wide workflows and navigation.
5. Roadmap and daily log for verified status and chronology.

A planned provider, adapter, API, or service must be labelled planned until code, tests, and CI evidence exist. If an architecture decision changes, create a new ADR that supersedes the old one; do not silently replace history.

## Templates

- [ADR template](templates/adr-template.md)
- [Feature/work-item template](templates/feature-template.md)
- [Test-plan template](templates/test-plan-template.md)
- [Release record template](templates/release-record.md)
- [Service ownership and operational handoff](templates/service-ownership.md)

## Related documentation

- [System architecture](../architecture/system-architecture.md)
- [Service boundaries](../architecture/service-boundaries.md)
- [Hexagonal Architecture and Adapters](../architecture/hexagonal-and-adapters.md)
- [Reliable Data and Event Delivery](../architecture/reliable-data-and-event-delivery.md)
- [Backup and Recovery](backup-and-recovery.md)
- [Architecture Decision Records](../architecture/decisions/README.md)
- [HTTP API Contract Standards](../api/http-api-contract-standards.md)
- [CI/CD guide](../ci-cd.md)
- [Identity PostgreSQL persistence](../identity-persistence.md)
- [Field Operations implementation guide](../field-operations/README.md)
- [Identity account lifecycle threat model](../security/identity-account-lifecycle-threat-model.md)
- [Security reporting policy](../../SECURITY.md)
- [Development Standards](../development-standards.md)
- [Codespaces setup](../development/codespaces.md)
- [Delivery Roadmap](../roadmap.md)
- [Engineering daily log](../progress/daily-log.md)
