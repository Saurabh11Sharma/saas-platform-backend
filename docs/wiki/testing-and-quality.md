# Testing and Quality Engineering

## Testing objectives

Tests provide evidence for behavior at the layer where it exists. A passing unit test is not proof of a database, broker, container, or production integration. A green container health check is not proof of a business workflow.

## Test layers

| Layer                  | Purpose                                                          | Typical approach                     | Current status                           |
| ---------------------- | ---------------------------------------------------------------- | ------------------------------------ | ---------------------------------------- |
| Domain unit            | Invariants, value objects, state transitions                     | Node node:test, pure TypeScript      | Identity has focused coverage            |
| Application unit       | Use-case orchestration, ports, error behavior                    | Test doubles at application boundary | RegisterIdentity coverage exists         |
| Adapter integration    | Real provider semantics, mappings, migrations, permissions       | Disposable PostgreSQL in CI          | Identity persistence covered             |
| Port conformance       | Same behavior across supported adapters                          | Shared test suite                    | Add only when a second adapter exists    |
| API contract           | Schema, status, error envelope, compatibility                    | OpenAPI and contract tests           | Not yet configured broadly               |
| Messaging contract     | Schema compatibility and consumer behavior                       | Versioned schemas and consumer tests | Not yet implemented                      |
| End-to-end             | Critical journeys across processes                               | API/browser tests                    | Not yet configured                       |
| Security               | Authorization, tenant isolation, abuse, dependency/secret checks | Negative tests and scanners          | Partial; broaden before public endpoints |
| Performance/resilience | Latency, throughput, saturation, retries, failover               | Repeatable load/fault tests          | Not yet configured                       |

## What each test must prove

- **Unit tests:** fast, deterministic and isolated; do not start NestJS or external processes for domain/application tests.
- **Integration tests:** use real provider behavior when it matters, including SQL constraints, transactions, permissions and driver mapping.
- **Contract tests:** validate public API/event shapes and compatibility across producer/consumer boundaries.
- **End-to-end tests:** cover high-value user journeys, not every internal code path.
- **Security tests:** include negative cases, cross-tenant access denial, credential redaction and malformed stored/external inputs.
- **Performance tests:** use realistic data and concurrency; record environment, configuration and percentile results.

## Current CI gates

The current GitHub Actions workflow uses Node 22.12.0 and Node 26. It pins npm 11.6.2, installs via the lockfile, and runs:

1. Domain/Application dependency-boundary check (rejects framework, database, broker, cloud and Infrastructure imports).
2. Workspace TypeScript typecheck.
3. Workspace build.
4. Configured unit tests.
5. Prettier formatting check.
6. High-severity npm audit.
7. PostgreSQL role-isolation smoke.
8. Identity migration and real repository integration test.
9. Field Operations migrations and real repository integration for Registry, Service Requests, Work Orders, technicians, assignments and parts inventory.
10. Standalone process readiness and Gateway aggregate smoke.
11. Docker Compose configuration, build/start, PostgreSQL checks, readiness/aggregate smoke and cleanup.

The configured baseline suite historically contained 24 Identity and 4 Gateway unit tests. Verify live counts from the exact run rather than copying a historical number into reports. Lint, broad API/event contract suites, browser E2E, load tests, and full security scanning are not yet CI gates.

## Local verification

For package/unit checks:

    npm ci --no-audit --no-fund
    npm run format:check
    npm run typecheck
    npm run build
    npm test
    npm audit --audit-level=high

The standalone service smoke requires Identity's PostgreSQL environment. Start PostgreSQL and set the Identity connection variables as shown in [Runbooks](runbooks.md).

For full Compose testing:

    docker compose config --quiet
    docker compose up --detach --build --wait --wait-timeout 240
    bash scripts/ci/smoke-postgres-identity-isolation.sh
    bash scripts/ci/smoke-postgres-identity-repository.sh
    bash scripts/ci/smoke-postgres-field-operations.sh
    npm run smoke:compose
    docker compose down

## Test design standards

- Test success, expected rejection, invalid shape, boundary values, and failure propagation.
- Test concurrency when an invariant depends on database uniqueness or idempotency.
- Test inventory reservation races against real PostgreSQL row locks and verify the stock balance cannot be oversold.
- Test that every inventory balance change and its movement record commit or roll back together; verify append-only movement history and Work Order close guards.
- Avoid sleep-based timing tests when deterministic synchronization is possible.
- Use isolated data and cleanup; never run destructive tests against shared/staging/production systems.
- Do not mock the provider behavior the integration test is intended to verify.
- Test the same public port contract against every adapter that is claimed as supported.
- Keep test names behavior-focused and reports safe for public CI logs.
- Do not weaken security parameters or skip required tests to get a green build.

## Test completeness

A feature is not test-complete until acceptance criteria map to explicit tests and the relevant CI job runs on the current exact commit. A passing workflow on an older SHA does not validate a newer PR head. Record untested paths and known limitations in the PR.
