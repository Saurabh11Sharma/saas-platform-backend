# SaaS Platform — Distributed Systems Reference Implementation

A TypeScript SaaS platform repository being developed toward an independently deployable, multi-tenant microservices architecture. The current runnable slice is the NestJS API Gateway plus Identity, Tenant, Project, and Billing service processes, packaged independently and exercised by GitHub Actions. Identity now has service-owned PostgreSQL persistence through a versioned migration and a `postgres.js` repository adapter, with real PostgreSQL integration coverage in CI. The public registration endpoint, concrete adaptive password-hashing adapter, remaining business APIs, RabbitMQ application integration, audit read model, OpenTelemetry instrumentation, and AWS deployment remain unimplemented; see the [delivery roadmap](docs/roadmap.md) for verified status.

## Target technology stack

| Area            | Technology                                       | Responsibility                                                               |
| --------------- | ------------------------------------------------ | ---------------------------------------------------------------------------- |
| Web             | Next.js App Router, React, TypeScript            | SaaS user experience                                                         |
| Backend         | NestJS, TypeScript                               | Independently deployable domain services                                     |
| Edge            | API Gateway / BFF                                | Routing, request policies, frontend composition                              |
| Relational data | PostgreSQL (Identity currently uses postgres.js) | Service-owned transactional data                                             |
| Document data   | MongoDB                                          | Audit/activity read models where appropriate                                 |
| Cache           | Redis                                            | Caching, rate limits, distributed coordination                               |
| Messaging       | RabbitMQ                                         | Domain events and background work                                            |
| Contracts       | OpenAPI, versioned event schemas                 | Explicit service contracts                                                   |
| Runtime         | Docker, Docker Compose                           | Reproducible local environment                                               |
| Cloud           | AWS                                              | Container hosting, managed data, storage, secrets                            |
| CI/CD           | GitHub Actions                                   | CI gates; deployment not configured                                          |
| Testing         | node:test via tsx; PostgreSQL integration        | Unit and Identity repository integration tests; broader contract/e2e planned |
| Observability   | OpenTelemetry, Prometheus, Grafana, Loki         | Traces, metrics, logs                                                        |

The table describes the target stack, not a claim that every component is integrated. Current implementation and validation status are tracked in the [delivery roadmap](docs/roadmap.md). RabbitMQ is the selected broker. Kafka is not added alongside it without a concrete streaming requirement; operating two brokers would add unnecessary complexity.

## Target high-level architecture

Next.js Web → NestJS API Gateway/BFF → independently deployable NestJS services → service-owned databases. Services are intended to publish and consume integration events through RabbitMQ. PostgreSQL is the default transactional store; MongoDB is reserved for an audit/activity document read model; Redis is for cache and ephemeral coordination. This is the target topology: currently, only Identity has an application persistence adapter, and no service has RabbitMQ application integration.

See [System Architecture](docs/architecture/system-architecture.md), [Service Boundaries](docs/architecture/service-boundaries.md), and [Hexagonal Architecture and Adapters](docs/architecture/hexagonal-and-adapters.md).

## Service boundaries and current implementation status

- **API Gateway / BFF — partial:** a runnable NestJS process with liveness/readiness endpoints and aggregate downstream health checks. The aggregate accepts a downstream response only when it is HTTP-successful JSON with the expected `service` name and `status: "ready"`. Invalid or empty bodies, mismatched service names, non-ready statuses, HTTP errors, network failures, and timeouts are reported as unavailable. Public business routing, authentication context, throttling, and frontend composition are not implemented.
- **Identity — partial registration foundation:** a runnable NestJS process plus framework-independent `EmailAddress` and `Identity` domain models, a redaction-safe `PasswordHash` value object, the `RegisterIdentity` use case, and outbound `IdentityRepository` / `PasswordHasher` ports. Identity owns `identity_db`, applies a versioned PostgreSQL migration as `identity_owner`, and persists through a parameterized `postgres.js` adapter using the DML-only `identity_app` runtime role. Both Node CI matrix jobs and the Docker Compose job run the real PostgreSQL migration/repository integration test. The configured unit-test suite contains 28 tests (24 Identity and 4 Gateway). Identity unit tests cover domain invariants, use-case orchestration, registration-input validation, and the 15–128 Unicode-code-point password policy with NFC normalization. The concrete adaptive password-hashing adapter, public registration HTTP endpoint, sessions, and tokens are not implemented.
- **Tenant — service shell:** a runnable NestJS process with health endpoints; tenant lifecycle, memberships, roles, authorization, and persistence are not implemented.
- **Project — service shell:** a runnable NestJS process with health endpoints; project/task APIs and persistence are not implemented.
- **Billing — service shell:** a runnable NestJS process with health endpoints; subscription workflows, provider integration, and persistence are not implemented.
- **Web, Notification, and Audit — planned:** no runnable workspace or container is present yet.

The intended ownership model remains service-owned data and versioned integration events. Identity persistence is implemented as described above; Tenant, Project, and Billing still have service shells without business persistence. No service-to-service database access or application messaging integration is implemented.

## Repository layout

```text
apps/
  gateway/                     # NestJS API Gateway / BFF
  services/
    identity/                  # NestJS process + registration domain/application slice
    tenant/                    # NestJS service shell
    project/                   # NestJS service shell
    billing/                   # NestJS service shell
infra/
  docker/                      # Node service image and local PostgreSQL setup
docs/
  architecture/
    decisions/
  progress/
scripts/
  ci/
```

## Architectural principles

1. Bounded contexts: each service owns a business capability and its domain model.
2. Database per service: no shared-table integration.
3. Hexagonal Architecture: domain and application logic depend on capability-oriented ports, not NestJS or vendor SDKs. Infrastructure adapters implement those ports and each service composition root wires the selected adapters. Identity currently uses a PostgreSQL adapter built with postgres.js.
4. DDD where useful: aggregates, value objects, domain events, and ubiquitous language.
5. Reliable messaging: transactional outbox/inbox, idempotent consumers, retries, dead-letter queues, and schema versioning.
6. Tenant isolation: derive tenant identity from verified authentication context and enforce it at every data boundary.
7. Security by default: least privilege, secure password hashing, short-lived access tokens, rotating refresh tokens, and secrets management.
8. Resilience: explicit timeouts, bounded retries, circuit breakers where appropriate, health checks, and graceful shutdown.
9. Observability: correlated structured logs, metrics, and distributed traces across HTTP and messaging.
10. Test pyramid: domain, infrastructure-backed integration, contract, and end-to-end tests.

## Delivery roadmap

- [x] npm workspaces, shared TypeScript configuration, Prettier formatting, lockfile, and CI build/test/smoke baseline
- [ ] Linting and broader static analysis
- [x] Docker Compose infrastructure and local developer experience for the five runnable NestJS processes
- [x] NestJS liveness/readiness endpoints and Gateway platform-health aggregation with strict downstream readiness-contract validation
- [ ] Next.js web shell
- [ ] Identity registration: domain/application use case, outbound ports, Identity-owned PostgreSQL migration/repository adapter, and real database integration tests are implemented; concrete adaptive password hashing, validated HTTP API, rate limiting, and safe account lifecycle remain outstanding
- [ ] Identity: credentials, access/refresh tokens, rotation, revocation
- [ ] Tenant: organizations, memberships, invitations, RBAC
- [ ] Project: tenant-scoped project/task workflows
- [ ] RabbitMQ event contracts, outbox/inbox, retries, dead-letter handling
- [ ] Notification service and asynchronous delivery
- [ ] Audit service and MongoDB-backed activity read model
- [ ] Billing service and payment webhook idempotency
- [ ] OpenTelemetry, metrics, dashboards, logs, and runbooks
- [ ] Integration/contract/e2e tests, security checks, and load testing
- [ ] AWS infrastructure as code, container deployment, and release pipeline

See the [detailed delivery roadmap](docs/roadmap.md) for the current implementation boundary, acceptance criteria, and next vertical slice.

## Containerized local runtime

The local Compose stack builds independent containers for the currently runnable API Gateway, Identity, Tenant, Project, and Billing applications. It also starts PostgreSQL, MongoDB, Redis, and RabbitMQ with container health checks.

```bash
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 240
bash scripts/ci/smoke-postgres-identity-isolation.sh
docker compose ps
npm run smoke:compose
```

The applications use separate images built from `infra/docker/node-service.Dockerfile`. The runtime stage contains compiled application output and production dependencies, runs as the unprivileged `node` user, and defines a readiness health check. Host ports are bound to `127.0.0.1` by default. Local development credentials can be overridden with environment variables or a local `.env` file; never reuse the defaults outside a local development environment.

The PostgreSQL initializer creates an `identity_owner` database owner and a separate `identity_app` runtime role. The Identity process connects only with `identity_app`; migrations run with the owner/migration principal. The runtime role can connect to `identity_db`, has schema usage without schema-creation privilege, and receives DML grants for objects created by `identity_owner`. The initializer revokes `PUBLIC` connection access from the current service and maintenance databases. Override `IDENTITY_DB_USER` and `IDENTITY_DB_PASSWORD` for local development; defaults are disposable-local-only and must never be reused in production. PostgreSQL initialization scripts run only for a new data directory. For an existing volume, apply the initializer with `docker compose exec -T postgres bash /docker-entrypoint-initdb.d/10-init-databases.sh`. Do not remove the volume unless you intend to discard local database data. The Node CI matrix and Docker Compose CI job both run `scripts/ci/smoke-postgres-identity-repository.sh`, which applies the versioned Identity migration and exercises the real repository adapter, including persistence, database-generated fields, redaction, and concurrent duplicate-email handling. The separate `smoke-postgres-identity-isolation.sh` check verifies role/database/schema privileges and DML grants; it is a privilege smoke, not a substitute for the repository integration test.

The Web, Notification, and Audit applications are not runnable implementations yet and are not included in Compose. The gateway therefore reports a degraded platform while Notification and Audit are unavailable. Identity is the only backend service currently connected to its service-owned PostgreSQL database. Tenant, Project, and Billing do not yet have business persistence; no backend application currently connects to MongoDB, Redis, or RabbitMQ. Compose verifies infrastructure/container startup and application readiness, while the separate Identity CI integration step verifies its actual PostgreSQL migration and repository behavior.

Stop the stack with `docker compose down`. Persistent volumes are retained. Use `docker compose down --volumes` only when you intend to delete local database data.

## GitHub Codespaces

A preconfigured cloud development environment is available through [GitHub Codespaces](docs/development/codespaces.md). It installs the repository-pinned npm version and dependencies, and provides Docker Engine for Compose integration and native-container validation.

## Development

Use Node.js 22.12.0 or newer and npm 11.6.2 for the same toolchain as CI. Install the committed dependency graph and run the current backend verification suite:

```bash
npm ci
npm run typecheck
npm run build
npm test
npm run format:check
npm audit --audit-level=high
npm run smoke:services
```

The service smoke test starts the implemented Identity, Tenant, Project, Billing, and API Gateway applications and checks their readiness and gateway aggregation. Identity readiness includes PostgreSQL connectivity when database configuration is supplied. The repository integration test is separate and requires PostgreSQL: start the Compose PostgreSQL service, then run `bash scripts/ci/smoke-postgres-identity-repository.sh`. Identity's registration use case still has no concrete password-hashing adapter or public HTTP endpoint, so persisted identities are not yet available through a public registration flow. See [CI and delivery](docs/ci-cd.md) for workflow coverage and the current deployment status.

Never commit real credentials. Production secrets belong in AWS Secrets Manager or an equivalent secret store.

## Engineering standards

See [Development Standards](docs/development-standards.md) and [Architecture Decision Records](docs/architecture/decisions/README.md).
