# Delivery Roadmap

This roadmap distinguishes verified implementation from the intended target architecture. A checkbox is complete only when the corresponding behavior exists and the relevant CI or integration evidence is available.

## Verified baseline

- **npm workspaces and CI — implemented:** the committed lockfile, strict TypeScript builds, Prettier checks, high-severity dependency audit, and Node 22.12.0 / Node 26 matrix use `npm ci`.
- **Five runnable NestJS processes — implemented as service shells:** API Gateway, Identity, Tenant, Project, and Billing build and start independently. Identity now also has a framework-independent registration domain/application slice in progress; Gateway has bounded-timeout aggregate health behavior.
- **Liveness/readiness and gateway aggregate health — implemented:** process smoke tests and the Compose smoke test exercise readiness. The Gateway accepts only successful JSON responses with the expected service name and `status: "ready"`; malformed, empty, mismatched, non-ready, HTTP-error, network-error, and timed-out responses are unavailable. The aggregate reports service availability without returning internal service URLs.
- **Local Docker Compose stack — implemented for the current runnable slice:** five application containers plus PostgreSQL, MongoDB, Redis, and RabbitMQ start in CI. Infrastructure health does not mean application persistence or messaging integration.
- **Identity email-address invariant — implemented:** framework-independent value object and focused Node test-runner coverage.
- **Identity registration application slice — in progress:** Identity aggregate, redaction-safe PasswordHash value object, RegisterIdentity use case, and IdentityRepository / PasswordHasher outbound ports are implemented and covered by 24 Identity unit tests (28 total across Identity and Gateway). Coverage includes the 15–128 Unicode-code-point password policy, NFC normalization, and rejection of unpaired UTF-16 surrogates before outbound dependencies. The PostgreSQL adapter and migration now persist identities with database-enforced normalized-email uniqueness and real integration coverage. A concrete adaptive password hasher, compromised-password screening, validated registration HTTP endpoint, rate limiting, and token/session lifecycle remain outstanding.
- **Identity PostgreSQL role isolation — implemented on main:** Compose provisions a non-login `identity_owner` and a dedicated `identity_app` runtime role. Docker CI verifies the runtime role is limited to `identity_db`, has schema USAGE without CREATE, has no elevated role attributes, and cannot connect to the other initialized databases. Docker CI also verifies owner-created table DML grants and schema-object creation denial. These checks verify access control, not service persistence.
- **Hexagonal Architecture and adapter selection — adopted:** Identity demonstrates an application-owned repository port, an infrastructure-owned PostgreSQL adapter, and explicit service-local dependency wiring. The guide and ADR distinguish replaceable adapters from a true third-party plugin runtime; no general plugin loader or alternate provider is implemented. See [Hexagonal Architecture and Adapters](architecture/hexagonal-and-adapters.md) and [ADR-0004](architecture/decisions/0004-hexagonal-architecture-and-adapter-selection.md).
- **Identity PostgreSQL persistence foundation — implemented and CI verified:** Identity now connects to its own `identity_db` using the DML-only `identity_app` role, applies a versioned schema migration as `identity_owner`, and persists through an atomic repository adapter. The database enforces canonical email and a named unique constraint; CI tests persistence and concurrent duplicate-email handling against real PostgreSQL. Persistence for Tenant, Project, Billing, and other services remains planned.
- **RabbitMQ publishing/consuming and versioned event contracts — planned:** RabbitMQ is selected and containerized, but applications do not connect to it.
- **Next.js Web, Notification, and Audit applications — planned:** no runnable workspaces or containers exist for these applications.
- **OpenTelemetry instrumentation and AWS deployment — planned:** no verified instrumentation, infrastructure-as-code deployment target, or CD workflow exists.

## Service implementation status

- **Gateway:** process health, readiness, and bounded-timeout aggregate downstream health checks are implemented. The aggregate validates the versioned readiness response's service identity and `ready` status before reporting a downstream service healthy. Public business routing, authentication/authorization policies, request correlation, and BFF composition remain future work.
- **Identity:** `EmailAddress`, the Identity aggregate, PasswordHash value object, and framework-independent `RegisterIdentity` use case are implemented. The use case and domain are covered by 24 Identity unit tests (28 total across Identity and Gateway), including the 15–128 Unicode-code-point password policy and NFC normalization. Identity now connects to its own PostgreSQL database through a concrete repository adapter; a versioned migration creates the identities table and migration ledger, and PostgreSQL enforces normalized-email uniqueness. Both Node CI jobs and the Compose job execute real repository integration coverage for persistence and concurrent duplicate conflicts. Runtime access remains DML-only and readiness checks database connectivity. No registration HTTP endpoint is exposed. A vetted adaptive password hasher, compromised-password screening, request validation, rate limiting, and token/session lifecycle remain outstanding.
- **Tenant:** runnable process and health endpoints only. Tenant lifecycle, membership, role/permission checks, and tenant-isolation tests remain future work.
- **Project:** runnable process and health endpoints only. Project/task use cases, persistence, and tenant authorization remain future work.
- **Billing:** runnable process and health endpoints only. Subscription/entitlement workflows, webhook verification, idempotency, and provider adapters remain future work.
- **Web, Notification, Audit:** planned; do not represent them as runnable services.

## Next end-to-end milestone

**Complete the public Identity registration vertical slice on top of the verified persistence foundation.**

Acceptance criteria:

1. Keep registration rules and application orchestration framework-independent; define only the repository ports needed by the use case. **Complete.**
2. Add an explicit, repeatable Identity-owned schema migration and repository adapter. No other service may read or write the Identity database. **Complete.**
3. Implement vetted adaptive password hashing and verification, compromised-password screening, a validated HTTP boundary, effective rate limiting, and token/session behavior before exposing registration. **Outstanding.**
4. Add domain/application unit tests and integration tests against a disposable real PostgreSQL instance; execute those integration tests in CI. **Repository integration complete; API and end-to-end coverage follows the HTTP boundary.**
5. Document configuration, migration/startup failure behavior, duplicate registration behavior, and local verification commands. **Persistence documentation complete; expand operational guidance with the public API.**

The existing `EmailAddress` value object and the new RegisterIdentity application slice are foundations, not a completed registration flow. Keep the first slice narrow and do not add persistence to every service at once.

## Platform maturity after the first vertical slice

- [ ] Add linting and broader static analysis without weakening strict TypeScript or existing gates.
- [ ] Validate environment configuration at process boundaries and document local-only defaults versus production secrets.
- [ ] Make readiness reflect required dependency connectivity once services actually use those dependencies; retain separate liveness checks.
- [ ] Add structured logs, correlation/trace propagation, and OpenTelemetry instrumentation across HTTP and messaging.
- [ ] Add versioned RabbitMQ contracts, then idempotent consumers and bounded retry/dead-letter behavior where a real use case requires them.
- [ ] Implement tenant authorization and isolation tests at the owning service boundary.
- [ ] Add Project and Billing workflows only after their contracts, persistence ownership, and tests are defined.
- [ ] Build the Next.js frontend with accessible loading, empty, and error states and end-to-end coverage.
- [ ] Add Notification and Audit only with real use cases, owned storage, privacy-aware retention, and operational tests.
- [ ] Define AWS infrastructure, release and rollback procedures only after an approved target, access model, budget, and security controls exist. Production CD remains disabled.
