# Architecture and Project Structure

## Architectural model

The service-local dependency rule is:

```text
Inbound adapters (HTTP / jobs / events / CLI)
                 |
                 v
       Application use cases + ports
              /       \
             v         v
       Domain model  Outbound ports
                         |
                         v
             Infrastructure adapters
      (PostgreSQL / broker / storage / vendors)
                         |
                         v
                Composition root
```

Dependencies point inward. Domain and Application must not import NestJS, request/response DTOs, SQL clients, ORM entities, cloud SDKs or provider exceptions. A service's composition root wires approved adapters.

This is technology independence at the business-core boundary—not a universal runtime plugin loader and not a claim that every database or runtime is interchangeable.

## Repository layout

```text
apps/
  gateway/                         # NestJS API Gateway; health/readiness aggregation
  services/
    identity/                       # Identity domain/application + PostgreSQL + Argon2id
    tenant/                         # Tenant process shell; membership is not implemented
    project/                        # Project process shell
    billing/                        # Billing process shell
    field-operations/               # Field Operations PostgreSQL migrations/adapters/tests
packages/
  field-operations-domain/          # Framework-independent Field Operations domain/application
infra/
  docker/                           # Shared container build assets
scripts/
  ci/                               # PostgreSQL, service and Compose smoke checks
docs/
  architecture/                     # System architecture and ADRs
  api/                              # HTTP contract standards
  development/                      # Codespaces setup
  field-operations/                 # Product and persistence guide
  security/                         # Threat model and security policy
  progress/                         # Chronological engineering daily log
  wiki/                             # Project Engineering handbook
  roadmap.md                        # Verified status and priorities
.github/
  workflows/                        # Repository CI
```

There is currently no runnable Web workspace, Notification service, or Audit service in the repository tree. These remain planned capabilities rather than shipped services.

## Current runtimes and persistence

- Node.js / TypeScript across the current application processes.
- NestJS at the current Gateway and service-process boundaries.
- npm workspaces and npm 11.6.2.
- PostgreSQL for Identity and Field Operations persistence.
- Docker Compose for local infrastructure and integration verification.
- RabbitMQ, Redis and MongoDB may exist as local infrastructure containers, but no application integration should be inferred from a container alone.

## Database and service ownership

Identity owns `identity_db`. Field Operations owns `field_operations_db` and the `field_operations` schema. Runtime database roles are distinct from schema/migration owners. Field Operations tenant-owned rows use tenant-aware keys, forced RLS, explicit tenant predicates and transaction-local context.

RLS and `app.tenant_id` are defense in depth only. They do not authenticate a caller or authorize a user. See [ADR-0003](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0003-service-owned-persistence.md), [ADR-0004](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0004-hexagonal-architecture-and-adapter-selection.md) and [ADR-0007](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0007-tenant-context-and-service-authorization.md).

## NestJS policy

Keep NestJS for the current Node.js HTTP/process boundaries. Keep Domain and Application framework-independent. A future service may choose another framework when its requirements justify it; do not migrate existing code merely to make the stack look different.
