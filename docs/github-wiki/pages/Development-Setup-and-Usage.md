# Development Setup and Usage

## Prerequisites

- Node.js 22.12.0 or newer for the declared minimum; CI also verifies Node 26.
- npm 11.6.2 (pinned by the repository).
- Docker Engine and Docker Compose plugin.
- Git and access to the repository.

A reproducible cloud development environment is documented in [GitHub Codespaces](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/development/codespaces.md).

## Install and run quality checks

From the repository root:

```bash
npm ci --no-audit --no-fund
npm run format:check
npm run typecheck
npm run build
npm test
npm audit --audit-level=high
```

## Start the full local Compose stack

```bash
docker compose config --quiet
docker compose up --detach --build --wait --wait-timeout 240
bash scripts/ci/smoke-postgres-identity-isolation.sh
bash scripts/ci/smoke-postgres-identity-repository.sh
bash scripts/ci/smoke-postgres-field-operations.sh
npm run smoke:compose
docker compose down
```

Use `docker compose down --volumes` only when you intentionally want to delete local database volumes.

## Standalone service readiness

The standalone service smoke expects PostgreSQL to be running and the Identity database configuration to match local Compose values:

```bash
docker compose up --detach --wait --wait-timeout 120 postgres

IDENTITY_DB_HOST=127.0.0.1 \
IDENTITY_DB_PORT=5432 \
IDENTITY_DB_NAME=identity_db \
IDENTITY_DB_USER=identity_app \
IDENTITY_DB_PASSWORD=change_me_for_local_development \
IDENTITY_DB_SSL=false \
npm run smoke:services

docker compose down
```

The default values are disposable local-development credentials only. Never reuse them in shared or production environments.

## Useful root scripts

| Script                   | Purpose                                                         |

| ------------------------ | --------------------------------------------------------------- |

| `npm run dev:gateway`    | Start the API Gateway                                           |

| `npm run dev:identity`   | Start Identity                                                  |

| `npm run dev:tenant`     | Start Tenant shell                                              |

| `npm run dev:project`    | Start Project shell                                             |

| `npm run dev:billing`    | Start Billing shell                                             |

| `npm run smoke:services` | Start/check implemented service processes and gateway readiness |

| `npm run smoke:compose`  | Check the Compose runtime and gateway integration               |

| `npm run format:check`   | Verify Prettier formatting                                      |

| `npm run typecheck`      | Type-check configured workspaces                                |

| `npm run build`          | Build configured workspaces                                     |

| `npm test`               | Run configured unit suites                                      |

## Database integration suites

The Field Operations smoke script applies migrations 001–007 and runs real PostgreSQL integration suites for Registry, Service Requests, Work Orders, Technicians, Assignments, Parts Inventory and Field Execution.

The Identity smoke scripts separately validate database-role isolation and migration/repository integration. These checks are distinct from unit tests and should remain in CI.

## CI workflow

The CI workflow runs on pushes to `main`, pull requests targeting `main`, and manual dispatch. It verifies Node 22.12.0, Node 26, formatting, dependency audit, PostgreSQL integration, service readiness, and Docker Compose runtime. Deployment/CD is not configured.
