# Hexagonal Architecture, Replaceable Adapters, and Plugin Boundaries

## Purpose and architectural promise

This is the platform-wide dependency rule for keeping business capabilities independent from delivery frameworks, databases, brokers, cloud providers, and external vendors.

The objective is **technology independence at the business-core boundary**, not a claim that every technology can be switched freely or that a generic plugin runtime exists. Ports define the capabilities the application needs; adapters implement them; a composition root wires a deliberately supported implementation. The current Identity PostgreSQL repository and Argon2id password hasher are concrete examples.

The repository currently has one concrete persistence adapter for Identity and one password-hashing provider. It does not yet have multiple interchangeable providers, a provider marketplace, hot-swappable modules, or a public extension system.

## The dependency rule

    Driving / primary adapters
    HTTP | event handler | job | CLI
                  |
                  v
          Application use cases
             /          \
       Domain model   Outbound ports
                           |
                           v
                 Driven / secondary adapters
              SQL | broker | cloud | external API

Dependencies point inward:

- **Domain:** business concepts, invariants, and behavior. It must not import NestJS, transport frameworks, database clients, ORM models, broker SDKs, cloud SDKs, or vendor error types.
- **Application:** use cases and orchestration. It defines capability-oriented ports required by those use cases. It depends on domain types and application-owned contracts.
- **Driving adapters:** translate external input into application commands and translate outcomes to protocol responses. Examples include HTTP controllers, message consumers, scheduled jobs, and CLI handlers.
- **Driven adapters:** implement outbound capabilities. Examples include repositories, password hashing, event publishing, object storage, payment collection, and email delivery.
- **Composition root:** the outermost service wiring point. It validates configuration, constructs trusted adapters, and binds them to application ports.

A port is not a wrapper around the full API of a vendor. It expresses the capability and semantics the owning use case needs.

## Technology independence: what it means and does not mean

**It means:**

- Business rules can be unit-tested without starting a web framework, database, broker, cloud SDK, or vendor sandbox.
- Application code depends on service-owned interfaces and domain types rather than provider classes.
- A provider can be replaced behind a stable port when a new adapter preserves required behavior.
- Provider selection and configuration remain outside use cases.
- Cross-service communication uses versioned protocol contracts, not shared implementation classes.

**It does not mean:**

- PostgreSQL, MongoDB, and key-value stores are interchangeable; transaction, query, consistency, index and migration semantics differ.
- One ORM or repository abstraction makes every query portable.
- TypeScript code becomes a compiled artifact that runs unchanged on another language runtime. Changing language/runtime is a deliberate service migration.
- Cloud deployment can be moved by renaming environment variables. IAM, networking, storage, identity, observability, cost, and failure semantics differ.
- Dependency injection is a secure sandbox or runtime plugin manager.
- Every service must maintain two providers for every capability.

The goal is to keep business rules insulated and make integration replacements local, explicit, testable, and operationally understood. It is not to hide important provider behavior behind a lowest-common-denominator abstraction.

## Port ownership and design

Ports belong to the application/service that owns the use case. They should be purpose-oriented, capability-focused, technology-neutral, semantically explicit, small but meaningful, and service-owned.

Prefer IdentityRepository.create over a universal CRUD repository. Avoid SQL rows, ORM entities, framework decorators, broker message classes, SDK types, and vendor exceptions in contracts. State atomicity, uniqueness, consistency, idempotency, ordering, retry expectations, failure behavior, and resource limits where relevant.

Do not move domain entities or ports into a shared package merely to make them look reusable.

## Identity: implemented examples

| Concern                       | Location                                                                  | Responsibility                                                          |
| ----------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Persistence port              | apps/services/identity/src/application/ports/identity-repository.ts       | Identity-owned create capability                                        |
| Password hashing port         | apps/services/identity/src/application/ports/password-hasher.ts           | Hash and verify capabilities using a domain PasswordHash value          |
| PostgreSQL repository adapter | apps/services/identity/src/infrastructure/postgres-identity-repository.ts | Parameterized insert and exact unique-constraint translation            |
| Argon2id password adapter     | apps/services/identity/src/infrastructure/argon2-password-hasher.ts       | PHC hashing, bounded verification validation, native operation limiting |
| Provider tokens               | apps/services/identity/src/infrastructure/tokens.ts                       | Stable service-owned composition tokens                                 |
| Composition root              | apps/services/identity/src/app.module.ts                                  | Binds adapter providers through NestJS                                  |
| Database migration            | apps/services/identity/migrations/001_create_identities.sql               | Identity-owned schema change                                            |

Identity owns the IdentityRepository and PasswordHasher ports; Infrastructure owns PostgresIdentityRepository, Argon2PasswordHasher, and their concrete libraries. Adapter-specific SQL, PHC parsing, provider parameters, and native-library errors remain outside Domain and Application.

The Argon2id adapter generates version-19 PHC hashes with explicit 19,456 KiB memory, two iterations, and one lane. It validates stored PHC values against an explicit bounded profile allowlist before invoking native verification. The process-wide limiter caps simultaneous hash/verify operations at two. Container CI must still provide evidence that the native module works in the actual Bookworm image, and production capacity requires workload benchmarking.

This demonstrates provider isolation, not universal portability. The actual Identity persistence driver is postgres.js; Prisma is not the current Identity persistence implementation. The Argon2id dependency is one provider behind the application port, not a runtime-selectable plugin.

## Port contracts and provider semantics

A port contract must specify behavior, not only method signatures:

- accepted and rejected inputs;
- data ownership and authorization expectations;
- consistency and transaction boundaries;
- idempotency and duplicate handling;
- timeout and cancellation expectations;
- retryable versus permanent failures;
- ordering and delivery guarantees;
- resource limits and back-pressure;
- observability and redaction requirements.

If two adapters cannot meet the same behavior, either the port is too broad, the adapters are not interchangeable for this use case, or the application needs an explicit capability distinction. Do not silently weaken a contract to accommodate a provider.

## Composition roots and provider selection

Each service wires its own adapters. Identity's NestJS AppModule is its composition root and uses explicit provider tokens/factories. This is ordinary dependency injection, not a general plugin framework.

1. **One supported adapter:** bind it directly. Do not add a meaningless selector with one choice.
2. **Multiple intentionally supported adapters:** add an explicit allow-listed configuration value, validate it at startup, and bind only the approved adapter.
3. **Configuration:** use typed non-secret configuration for selection; fetch credentials from the approved secret manager.
4. **Provider changes:** change deployment configuration and restart/redeploy. Live hot-swapping is not promised.
5. **Invalid configuration:** fail startup with a sanitized, actionable error.
6. **No arbitrary module loading:** never dynamically import an arbitrary path from environment input or user data.
7. **No use-case branching:** application/domain code must not contain provider-specific conditionals.

A provider-selection setting should not be added before there is a real second implementation.

NestJS custom providers and Dynamic Modules are useful for wiring trusted modules and configuration. They are not a sandbox, security boundary, or general-purpose third-party plugin loader.

## Adapter testing strategy

- **Application tests:** exercise use cases with test doubles for ports.
- **Adapter conformance tests:** when multiple adapters implement one port, run shared behavioral tests against each supported implementation.
- **Provider integration tests:** test against the actual database, broker, emulator, or provider sandbox; verify transactions, permissions, serialization, timeouts, and failure mapping.
- **End-to-end tests:** exercise critical journeys across service boundaries.
- **Operational tests:** validate startup configuration, readiness, shutdown, resource limits, and degraded modes.

A fake adapter test does not prove database integration. A real database test does not prove application independence. Keep both when they provide distinct evidence. Identity's PostgreSQL migration/repository integration runs in Node matrix and Docker Compose CI; role isolation is a separate least-privilege test. The Argon2 native implementation is tested by the Identity unit suite and must also pass both Node CI versions and the Docker Compose image.

## Provider portability

A repository port can isolate application code from a database driver, but moving databases still needs provider-specific design, schema/data migration, compatibility testing, operational planning, and workload validation. Query languages, constraints, transaction isolation, locking, indexes, consistency, migration systems, tooling, and performance vary.

The same applies to messaging, caching, object storage, payment gateways, and email providers. Abstract the capability the application needs, not every feature a vendor offers.

## Replaceable adapters versus a true plugin runtime

- **Hexagonal Architecture:** dependency rule separating application core from external technologies.
- **Replaceable adapter:** another implementation of an application-owned port, wired at build/startup time.
- **Runtime plugin system:** product capability that discovers, loads, isolates, configures, upgrades, disables, and governs independently developed extensions at runtime.

This platform should implement the first two where justified. It should **not** build a generic customer-executable plugin runtime now.

A future third-party executable extension system needs process/container isolation, authenticated narrow RPC, capability grants, network egress restrictions, tenant separation, CPU/memory/time/concurrency limits, artifact provenance, compatibility/version policy, audit trails, monitoring, revocation, and emergency disable. Never load untrusted extension code into the NestJS application process and treat it as isolated.

## Adding or replacing an adapter

1. Identify the use case and external capability.
2. Confirm the application-owned port expresses required behavior and failure semantics.
3. Record provider choice and alternatives in an ADR when significant.
4. Keep provider-specific code, types, configuration and error translation in Infrastructure.
5. Bind it in the owning service composition root.
6. Validate configuration and secret availability at startup.
7. Add application tests, provider integration tests, and conformance tests when multiple implementations exist.
8. Benchmark latency, throughput, memory, concurrency and failure behavior for the real workload.
9. Document migrations, data movement, operational differences, failure modes, rollback, and decommissioning.
10. Update the provider inventory and roadmap to distinguish implemented, supported, and possible providers.

## Trade-offs

Ports and adapters add interfaces, mappings, wiring, test suites, and operational responsibilities. An abstraction is worthwhile when it protects a meaningful capability from a likely or costly external change. Prefer a small, explicit adapter boundary over speculative generality.
