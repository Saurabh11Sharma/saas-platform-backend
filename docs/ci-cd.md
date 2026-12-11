# Continuous Integration and Delivery

## CI workflow

The GitHub Actions workflow at `.github/workflows/ci.yml` runs on pushes to `main`, pull requests targeting `main`, and manual dispatch. It is read-only and requires no deployment secrets.

### TypeScript and quality matrix

The `verify` job runs on the declared minimum Node.js version (22.12.0) and Node.js 26. It pins npm to 11.6.2 and third-party Actions to full commit SHAs. It uses the committed root `package-lock.json`, `npm ci`, and npm caching keyed by the lockfile.

Each matrix job runs:

1. Type-check every workspace that defines a `typecheck` script.
2. Compile every workspace that defines a `build` script.
3. Run tests for every workspace that defines a `test` script.
4. Verify repository formatting with Prettier.
5. Run `npm audit --audit-level=high`.
6. Start Identity, Tenant, Project, Billing, and the API Gateway as processes; verify readiness and gateway aggregation.

The configured unit tests use Node.js's built-in `node:test` runner through `tsx --test`. The current unit suite contains 35 tests (31 Identity and 4 Gateway). Gateway coverage includes contract-compliant aggregation, unavailable downstream responses (non-success HTTP status, malformed or empty bodies, mismatched service names, and non-ready status), and downstream timeout handling. Identity unit coverage includes domain invariants, `PasswordHash` redaction, `RegisterIdentity` orchestration, strict registration-input validation, and password-policy boundaries (15–128 Unicode code points after NFC normalization, including supplementary-plane characters); malformed UTF-16 is rejected before outbound dependencies are invoked. Argon2 adapter tests exercise real PHC hashing, per-password unique salts, successful and failed verification, Unicode behavior, strict resource/profile validation, sanitized failures, and bounded concurrency/queue admission. These tests do not establish a public registration or authentication flow.

In addition, each Node matrix job starts PostgreSQL and runs two separate database checks: `smoke-postgres-identity-isolation.sh` validates least-privilege database/schema access, and `smoke-postgres-identity-repository.sh` applies the versioned Identity migration and runs the real PostgreSQL repository integration test. The latter covers persistence, database-generated UUID/timestamp values, password-hash redaction, and concurrent duplicate-email handling. The Docker Compose job runs both scripts against its live PostgreSQL container as well. RabbitMQ contract tests, Testcontainers, Supertest, browser end-to-end, and load tests are not currently wired into CI.

### Docker Compose build and runtime

The `container-smoke` job validates `compose.yaml`, builds the current application images from `infra/docker/node-service.Dockerfile`, and starts the full local stack with Docker Compose. Compose waits for PostgreSQL, MongoDB, Redis, RabbitMQ, the four backend services, and the Gateway to become healthy. CI then executes a real Argon2id PHC hash, successful verification, and wrong-password verification inside the Identity Bookworm runtime container, proving that the native addon can perform work in the target image. Before application readiness checks, CI runs both `bash scripts/ci/smoke-postgres-identity-isolation.sh` and `bash scripts/ci/smoke-postgres-identity-repository.sh` against the live PostgreSQL container. The first script checks role/database/schema privileges and DML grants. The second applies the versioned Identity migration and executes the real repository integration test. The `npm run smoke:compose` script then verifies all five application readiness endpoints and confirms that the Gateway sees all four implemented downstream services as healthy without exposing internal URLs. CI collects logs on failure and tears down containers and temporary volumes afterward.

The shared Dockerfile produces a separate image per service using build arguments. It builds with the committed lockfile, prunes development dependencies, copies only the selected compiled application into the runtime image, runs as the non-root `node` user, and defines a readiness health check.

### Current coverage boundaries

The runnable workspaces currently include the Gateway and four backend services. The planned Web, Notification, and Audit applications do not yet have runnable package manifests and are not represented as built or healthy containers. The gateway reports a degraded platform while Notification and Audit are absent.

Compose verifies that the database and broker containers start and become healthy. The Docker CI job also executes the PostgreSQL role-isolation smoke and the Identity migration/repository integration test against its disposable database. Identity is the only backend service currently connected to persistence: it uses its own PostgreSQL database through a `postgres.js` adapter, a versioned migration, and a DML-only runtime role. The Node matrix jobs and Compose job exercise that migration and repository adapter. Tenant, Project, and Billing remain service shells without business persistence. No backend application currently connects to RabbitMQ, MongoDB, or Redis. Readiness for services without a required connected dependency remains a process-level signal; Identity readiness checks PostgreSQL connectivity. RabbitMQ contract tests, Testcontainers, Supertest, browser end-to-end, and load tests are not currently wired into CI.

## Run locally

Use Node.js 22.12.0 or newer and npm 11.6.2.

```bash
npm ci
npm run typecheck
npm run build
npm test
npm run format:check
npm audit --audit-level=high
npm run smoke:services

docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 240
bash scripts/ci/smoke-postgres-identity-isolation.sh
bash scripts/ci/smoke-postgres-identity-repository.sh
npm run smoke:compose
docker compose ps
```

Stop the local stack with `docker compose down`. This retains persistent volumes. Use `docker compose down --volumes` only when intentionally deleting local database data. Default credentials are for local development only; override them through environment variables or a local `.env` file and never commit real secrets.

## CD / deployment status

Continuous deployment is deliberately not enabled. Docker images are currently built locally and in CI only; they are not pushed to a container registry. The repository has no configured deployment target or verified environment-specific infrastructure, secrets, approvals, and rollback path.

A future release workflow should publish immutable images and deploy them independently per service only after a target runtime and infrastructure-as-code configuration are chosen, health checks and rollback behavior are documented, and least-privilege credentials and approval policies are configured. Pull-request CI must remain secret-free and read-only.
