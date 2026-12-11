# SaaS Platform — Technology-Independent Distributed Systems Reference

A public reference implementation for a multi-tenant SaaS platform. The project is being built around stable business capabilities, explicit service boundaries, replaceable infrastructure adapters, and evidence-based operations.

**The architecture is the long-lived contract; technology choices are implementations of that contract.** Hexagonal Architecture (Ports and Adapters) keeps business rules independent from web frameworks, databases, brokers, cloud vendors, and external providers wherever those are integration choices. Application-owned ports describe capabilities, infrastructure adapters implement them, and each service composition root selects and wires supported implementations.

This does not promise arbitrary provider interchangeability through one environment variable. A real provider swap requires a compatible adapter, tests, migration and operational evidence. The project does not use a speculative universal plugin loader.

> **Implementation status:** the API Gateway and Identity, Tenant, Project, and Billing NestJS processes are runnable. Identity has a framework-independent registration domain/application slice and service-owned PostgreSQL persistence through a postgres.js adapter. The concrete password-hashing adapter, public registration endpoint, remaining business APIs, application messaging integrations, Web, Audit, Notification, OpenTelemetry instrumentation, infrastructure-as-code, and production deployment remain outstanding. See the [delivery roadmap](docs/roadmap.md).

## Start here — project handbook

The source-controlled [Project Engineering Wiki](docs/wiki/README.md) is the central guide for product scope, architecture, technology policy, coding, testing, security, data, operations, delivery, and project management.

| Need                                           | Read                                                                                          |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Understand the project and current status      | [Product and requirements](docs/wiki/product-and-requirements.md)                             |
| Avoid hard-coupling to a provider              | [Technology and portability policy](docs/wiki/technology-and-portability.md)                  |
| Understand ports, adapters, provider selection | [Hexagonal Architecture guide](docs/architecture/hexagonal-and-adapters.md)                   |
| Understand services and domain ownership       | [Architecture and domain model](docs/wiki/architecture-and-domain-model.md)                   |
| Write or review code                           | [Coding standards](docs/wiki/coding-and-engineering-standards.md)                             |
| Design tests and quality gates                 | [Testing strategy](docs/wiki/testing-and-quality.md)                                          |
| Handle data, migrations, and persistence       | [Data and migrations](docs/wiki/data-and-migrations.md)                                       |
| Design APIs and asynchronous integration       | [API and event contracts](docs/wiki/api-events-and-integration.md)                            |
| Assess security and privacy                    | [Security and privacy](docs/wiki/security-and-privacy.md)                                     |
| Operate and troubleshoot                       | [Operations](docs/wiki/operations-and-observability.md) and [runbooks](docs/wiki/runbooks.md) |
| Plan work, PRs, releases, and milestones       | [Project management and delivery](docs/wiki/project-management-and-delivery.md)               |

## Technology policy: capability first, provider second

The table describes current choices and status, not a mandatory stack every service must use.

| Capability                        | Current implementation or candidate                         | Status and portability boundary                                                                         |
| --------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Business rules and use cases      | Domain model, application services, application-owned ports | Implemented in Identity; no infrastructure SDKs or framework decorators in the core                     |
| Service runtime and language      | Node.js and TypeScript                                      | Current repository implementation and CI baseline; changing language/runtime is a service migration     |
| HTTP application framework        | NestJS                                                      | Current Gateway and backend service processes; framework-specific code stays outside domain/application |
| Web presentation                  | Next.js and React                                           | Target choice; Web workspace is not implemented                                                         |
| Transactional persistence         | PostgreSQL through postgres.js                              | Implemented for Identity only; each service owns its database, migrations, credentials, and adapter     |
| Document/read model               | MongoDB                                                     | Local infrastructure only; no backend application adapter yet                                           |
| Cache/ephemeral coordination      | Redis                                                       | Local infrastructure only; no backend application adapter yet                                           |
| Asynchronous messaging            | RabbitMQ                                                    | Selected initial broker and local infrastructure; no application publisher/consumer yet                 |
| External storage, email, payments | Capability-specific ports when a real use case exists       | No concrete provider selected or integrated                                                             |
| Cloud/runtime                     | AWS is a possible deployment target                         | No infrastructure-as-code or production deployment configured                                           |
| Quality automation                | GitHub Actions, npm, TypeScript, node:test, Prettier        | CI implemented; lint, broader security scans, contract/E2E/load suites remain future work               |

A port does not make providers semantically identical. A second provider is supported only after implementation, configuration validation, shared conformance tests, provider-specific integration tests, security/performance review, and operational documentation. See the [technology policy](docs/wiki/technology-and-portability.md) and [ADR-0004](docs/architecture/decisions/0004-hexagonal-architecture-and-adapter-selection.md).

## Architecture at a glance

    Web / external clients
             |
             v
    Driving adapters (HTTP, events, jobs, CLI)
             |
             v
    Application use cases ---- application-owned outbound ports
             |                              |
             v                              v
         Domain model             Infrastructure adapters
                                      |   |   |   |
                                     SQL Broker Cloud Vendor
                                      |
                            Service-local composition root

Within a service, dependencies point inward: domain and application code do not import NestJS, ORM models, database drivers, broker SDKs, cloud SDKs, or vendor-specific errors. The composition root wires concrete adapters. Across service boundaries, use versioned HTTP or event contracts; do not share internal classes or query another service's database.

Target topology: Web → API Gateway/BFF → independently deployable bounded-context services → service-owned data stores. RabbitMQ is the initial asynchronous broker choice. This is a target topology, not evidence that every component is implemented.

## Current runnable services

- **API Gateway / BFF — partial:** NestJS process with liveness/readiness and bounded-timeout aggregate downstream health checks. Business routing, authentication context, rate limiting, and frontend composition are not implemented.
- **Identity — partial:** framework-independent EmailAddress and Identity domain models, redaction-safe PasswordHash, RegisterIdentity use case, and outbound repository/hasher ports. Identity owns identity_db, a versioned migration, and a parameterized postgres.js repository adapter. CI executes real PostgreSQL persistence and duplicate-email integration tests. A concrete adaptive password hasher, public registration endpoint, and session/token lifecycle are not implemented.
- **Tenant — service shell:** health endpoints only; memberships, roles, authorization, and persistence are not implemented.
- **Project — service shell:** health endpoints only; project/task workflows, authorization, and persistence are not implemented.
- **Billing — service shell:** health endpoints only; subscriptions, payment-provider integration, and persistence are not implemented.
- **Web, Notification, Audit — planned:** no runnable workspace or application integration yet.

## Repository layout

    apps/
      gateway/                  # API Gateway process and inbound adapters
      services/
        identity/               # Identity domain, application, ports, infrastructure
        tenant/                 # Tenant service shell
        project/                # Project service shell
        billing/                # Billing service shell
    infra/
      docker/                   # Current local container build and database bootstrap
    docs/
      architecture/             # System architecture and decision records
      wiki/                     # Source-controlled project engineering handbook
      progress/                 # Append-only engineering history
    scripts/
      ci/                       # Integration and smoke checks

## Architectural principles

1. **Business capabilities first:** model bounded contexts and use cases before choosing providers.
2. **Dependency rule:** domain/application remain independent of delivery frameworks and infrastructure SDKs.
3. **Explicit ports:** application-owned contracts describe only required capabilities and semantics.
4. **Replaceable adapters:** provider-specific code lives in infrastructure and is selected at a service composition root.
5. **No speculative plugin platform:** no generic registries, arbitrary dynamic imports, or customer-executable runtime without a real requirement and threat model.
6. **Service-owned data:** each service controls its database, migrations, credentials, and schema evolution.
7. **Versioned integration contracts:** explicit HTTP and event schemas, idempotency, bounded retries, and compatibility policy.
8. **Tenant isolation:** derive tenant context from verified identity and authorize at the service that owns the resource.
9. **Security by default:** least privilege, safe credential handling, secret management, and auditable privileged actions.
10. **Evidence-based delivery:** a roadmap item is complete only when implementation, tests, documentation, and CI evidence support it.

## Local development

Use Node.js 22.12.0 or newer and npm 11.6.2.

    npm ci --no-audit --no-fund
    npm run format:check
    npm run typecheck
    npm run build
    npm test
    npm audit --audit-level=high

Identity readiness requires PostgreSQL configuration. Start PostgreSQL before the standalone process smoke check:

    docker compose up --detach --wait --wait-timeout 120 postgres

    IDENTITY_DB_HOST=127.0.0.1 IDENTITY_DB_PORT=5432 IDENTITY_DB_NAME=identity_db IDENTITY_DB_USER=identity_app IDENTITY_DB_PASSWORD=change_me_for_local_development IDENTITY_DB_SSL=false npm run smoke:services

    docker compose down

For the complete container and database verification:

    docker compose config --quiet
    docker compose up --detach --build --wait --wait-timeout 240
    bash scripts/ci/smoke-postgres-identity-isolation.sh
    bash scripts/ci/smoke-postgres-identity-repository.sh
    npm run smoke:compose
    docker compose down

Default credentials are disposable local-development values only. Never use them outside an isolated local environment. See [Codespaces setup](docs/development/codespaces.md), [Identity persistence](docs/identity-persistence.md), and the [runbooks](docs/wiki/runbooks.md).

## Engineering, roadmap, and governance

- [Project Engineering Wiki](docs/wiki/README.md) — single navigation point for the project.
- [Architecture Decision Records](docs/architecture/decisions/README.md) — durable architecture decisions and alternatives.
- [Delivery roadmap](docs/roadmap.md) — verified current state, milestones, and acceptance criteria.
- [Development standards](docs/development-standards.md) — concise repository coding rules.
- [CI/CD guide](docs/ci-cd.md) — implemented CI gates and explicit deployment limitations.
- [Engineering daily log](docs/progress/daily-log.md) — chronological record of work and validation evidence.

Production deployment is intentionally disabled until infrastructure, security, cost controls, release approvals, rollback, and operational ownership are designed and verified.
