# SaaS Platform

A public, evolving reference implementation for a secure, multi-tenant SaaS platform built around business capabilities, independently owned services, and replaceable infrastructure.

> **Design principle:** business rules define what the platform does. Technology choices define how a service delivers those capabilities. The architecture keeps those concerns separate; it does not pretend that every database, runtime, or cloud provider is interchangeable without engineering work.

## What this project is

- A practical reference for service boundaries, domain modelling, and distributed-system engineering.
- A capability-first architecture using Hexagonal Architecture (Ports and Adapters).
- A service-owned data model: a service never reads or writes another service's database.
- A documented engineering process covering design, implementation, testing, security, operations, and delivery.
- A working codebase whose roadmap distinguishes implemented features from planned capabilities.

## Start here

New to the repository? Follow this sequence:

1. **Understand the product:** [Product scope and requirements](docs/wiki/product-and-requirements.md).
2. **Understand the architecture:** [Architecture and domain model](docs/wiki/architecture-and-domain-model.md).
3. **Understand technology independence:** [Technology and portability policy](docs/wiki/technology-and-portability.md) and [Hexagonal Architecture](docs/architecture/hexagonal-and-adapters.md).
4. **Set up your environment:** [Codespaces guide](docs/development/codespaces.md) or the [local development steps](#quick-start).
5. **Learn how to contribute:** [Contributing guide](CONTRIBUTING.md) and [coding standards](docs/wiki/coding-and-engineering-standards.md).
6. **Verify changes:** [Testing and quality strategy](docs/wiki/testing-and-quality.md).
7. **Find the next work:** [Delivery roadmap](docs/roadmap.md).

The [Field Operations implementation guide](docs/field-operations/README.md) documents the current product slice, persistence model, boundaries, and next work. The [Project Engineering Wiki](docs/wiki/README.md) is the handbook index. It links product management, architecture, coding, testing, security, data, APIs/events, operations, runbooks, environments, and delivery templates.

## Technology independence

There is **no platform-wide mandatory vendor stack** for future services. Choose an implementation for each capability based on its requirements, then isolate provider-specific code behind explicit boundaries.

- Domain and Application own business rules and capability-oriented ports.
- Infrastructure contains database, broker, cloud, framework, and vendor adapters.
- Inbound adapters translate HTTP, messaging, jobs, or CLI input into application calls.
- Each service composition root validates configuration and wires its supported implementations.
- Provider selection is explicit and allow-listed. A selector is introduced only when multiple implementations are genuinely supported.
- A provider change requires adapter implementation, compatibility/conformance tests, migration where needed, security/performance checks, and operational evidence.

This is **not** a universal runtime plugin loader. Hexagonal Architecture does not make a TypeScript service runnable on another programming language by changing a setting. Replacing a language/runtime or a provider with different data or delivery semantics is a service migration. See [ADR-0004](docs/architecture/decisions/0004-hexagonal-architecture-and-adapter-selection.md).

The repository currently contains TypeScript/Node.js and NestJS applications, with PostgreSQL persistence implemented for Identity and a persisted Field Operations workflow covering registry, service requests, SLA-backed work orders, technician assignments, parts inventory, field execution, verification and Asset service history. These are facts about the existing code, **not a requirement that every future service use the same technology**. Other infrastructure containers or target technologies are not considered application integrations until working adapters and tests exist. See the [current implementation status](docs/roadmap.md).

## Architecture at a glance

```text
                 External clients / Web
                           |
                    Inbound adapters
                 (HTTP / events / jobs)
                           |
                    Application layer
                    use cases + ports
                       /       \
                      /         \
              Domain model   Outbound ports
                                  |
                         Infrastructure adapters
                       (data / broker / cloud / vendor)
                                  |
                        Service composition root
```

Dependencies point inward. Business rules do not import framework decorators, transport DTOs, database clients, ORM entities, broker SDKs, cloud SDKs, or vendor exceptions. Services communicate through versioned contracts—not shared internal classes or another service's database.

## Current implementation

The runnable baseline includes the API Gateway and Identity, Tenant, Project, and Billing service processes. Identity has a tested domain/application registration foundation, service-owned PostgreSQL persistence, and a concrete Argon2id password-hashing and verification adapter behind the application-owned `PasswordHasher` port. The adapter passed the Node 22.12.0 and Node 26 CI matrix and a real native hash/verify smoke test inside the Identity Bookworm runtime container. The persisted Field Operations workflow now covers the Customer/Site/Asset registry, Service Requests, SLA-backed Work Orders, technicians and conflict-safe assignments (PR #45), tenant-scoped inventory and reservations (PR #46), and field execution with versioned checklists, labour entries, evidence metadata, verification and Asset service history (PR #49). All three increments are merged and covered by exact-head CI; PR #49 post-merge CI also passed on Node 22.12.0, Node 26 and Docker Compose. The domain/application layer remains framework-independent; PostgreSQL adapters use a dedicated service-owned database, tenant-scoped transactions, forced RLS, tenant-aware constraints, row locking and optimistic concurrency. Field Operations is still not a running service process and has no authenticated inbound adapter, verified membership/resource authorization or public tenant-data API. Binary evidence storage is not implemented. Tenant, Project, and Billing remain health-only shells.

Public registration and authentication flows, sessions/tokens, password recovery, compromised-password screening, rate limiting and abuse controls, most business workflows, application-level messaging, Web, Audit, Notification, full observability, infrastructure-as-code, and production deployment are not yet implemented. Do not infer feature completeness from a container, package, port, or design document.

For exact status and next milestones, see the [delivery roadmap](docs/roadmap.md).

## Quick start

**Prerequisites:** Node.js 22.12.0 or newer, npm 11.6.2, and Docker with the Compose plugin. A ready-to-use environment is available through [GitHub Codespaces](docs/development/codespaces.md).

```bash
npm ci --no-audit --no-fund
npm run format:check
npm run typecheck
npm run build
npm test
```

Run the complete local integration environment:

```bash
docker compose config --quiet
docker compose up --detach --build --wait --wait-timeout 240
bash scripts/ci/smoke-postgres-identity-isolation.sh
bash scripts/ci/smoke-postgres-identity-repository.sh
bash scripts/ci/smoke-postgres-field-operations.sh
npm run smoke:compose
docker compose down
```

For the standalone service readiness check, start PostgreSQL and provide Identity's local database configuration first. The exact commands and troubleshooting steps are in the [Codespaces guide](docs/development/codespaces.md) and [runbooks](docs/wiki/runbooks.md).

The default database credentials are disposable local-development values only. Never reuse them in shared or production environments.

## Repository map

| Path                | Purpose                                          |
| ------------------- | ------------------------------------------------ |
| `apps/gateway`      | API Gateway process                              |
| `apps/services`     | Independently owned service applications         |
| `infra`             | Local infrastructure and container configuration |
| `scripts/ci`        | Integration and smoke-test scripts               |
| `docs/architecture` | Architecture guidance and decision records       |
| `docs/wiki`         | Project Engineering Wiki                         |
| `docs/progress`     | Append-only engineering history                  |

## Engineering standards

- Keep business logic independent from infrastructure and delivery frameworks.
- Define narrow ports for real application needs; avoid speculative abstractions.
- Keep provider-specific code inside infrastructure adapters.
- Preserve service-owned data and enforce tenant isolation at the owning service.
- Test behavior at the appropriate level: unit, integration, contract, and end-to-end.
- Treat security, privacy, operability, and compatibility as design requirements.
- Update documentation and roadmap status with evidence, not assumptions.
- Require green exact-head CI before merging changes.

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a change. The [Project Engineering Wiki](docs/wiki/README.md) contains the full coding, testing, security, project-management, and operations guidance.

## Project governance

- [GitHub Wiki — English](https://github.com/Saurabh11Sharma/saas-platform-backend/wiki) — reader-facing project overview, architecture, setup, release history and ongoing updates.
- [GitHub Wiki — सरल हिन्दी](https://github.com/Saurabh11Sharma/saas-platform-backend/wiki/Hindi-Home) — a separate Hindi landing page and independent Hindi guides.
- Both language editions are maintained in `docs/github-wiki/pages/` and published by `.github/workflows/publish-wiki.yml`.
- [Changelog](CHANGELOG.md) — verified merged-PR delivery history; no formal version releases are published yet.
- [Project Engineering Wiki](docs/wiki/README.md) — detailed source-controlled handbook and navigation.
- [Delivery roadmap](docs/roadmap.md) — verified status, priorities, and acceptance criteria.
- [Architecture Decision Records](docs/architecture/decisions/README.md) — decisions and trade-offs, including [ADR-0009](docs/architecture/decisions/0009-browser-first-authentication-and-server-sessions.md) for the initial browser-first authentication/session direction.
- Initial authentication is browser-first by design only; public login, sessions, BFF, and tenant authorization are not implemented.
- [CI/CD guide](docs/ci-cd.md) — implemented checks and delivery boundaries.
- [Development standards](docs/development-standards.md) — concise engineering rules.
- [Engineering daily log](docs/progress/daily-log.md) — chronological implementation and validation record.

Production deployment is intentionally out of scope until security, infrastructure, cost controls, release approvals, rollback, and operational ownership are designed and verified.
