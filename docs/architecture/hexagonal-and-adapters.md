# Hexagonal Architecture, Replaceable Adapters, and Plugin Boundaries

## Purpose and status

This guide defines how services should isolate business capabilities from frameworks, databases, brokers, cloud providers, and external vendors. It describes the architecture to apply incrementally, using the current Identity implementation as its concrete example.

The repository currently demonstrates this pattern for Identity persistence. It does **not** yet have multiple interchangeable providers, a general plugin runtime, or a public extension marketplace. Those are separate capabilities and must not be implied by the presence of ports or dependency injection.

## The dependency rule

Hexagonal Architecture (also called Ports and Adapters) keeps the application core independent of the technologies that deliver requests and perform external work.

```text
                 Driving / primary adapters
             HTTP controller | CLI | message handler
                              |
                              v
                    Application use cases
                     /              \
             Domain model       Outbound ports
                                      |
                                      v
                         Driven / secondary adapters
                      PostgreSQL | broker | cloud SDK
```

The dependency direction points inward:

- **Domain:** business concepts, invariants, and domain behavior. It must not import NestJS, database clients, ORM models, broker SDKs, cloud SDKs, or vendor-specific errors.
- **Application:** use cases and orchestration. It defines the capability-oriented ports needed to perform the use case. It depends on domain types and its own contracts.
- **Driving (primary) adapters:** translate an external request into an application call. Examples include HTTP controllers, message consumers, scheduled jobs, and command-line entry points.
- **Driven (secondary) adapters:** implement ports required by the application. Examples include repositories, password hashing, event publishing, object storage, payment providers, and email delivery.
- **Composition root:** the service's outermost wiring point. It constructs concrete adapters and binds them to application ports.

A port is an application-facing contract, not a wrapper around a vendor API. Its shape should express the capability the use case needs, not expose every feature of the current implementation.

## Port ownership and design

Ports belong to the application/service that owns the use case. They should be:

- **Purpose-oriented:** prefer `IdentityRepository.create` over a universal CRUD repository.
- **Capability-focused:** define only the operations the application needs.
- **Technology-neutral:** avoid SQL rows, ORM entities, NestJS decorators, broker message classes, cloud SDK types, and vendor exceptions in the contract.
- **Semantically explicit:** define important behavior such as atomicity, uniqueness, idempotency, ordering, failure results, and consistency where the use case depends on it.
- **Small but meaningful:** do not create an empty abstraction for a hypothetical integration.

Do not move service-owned ports or domain entities into a shared infrastructure package merely to reuse them. Shared packages may contain stable cross-service contracts and technical utilities, but they must not erase bounded-context ownership.

## Identity: the implemented example

The current Identity slice shows the intended separation:

| Concern                      | Repository location                                                         | Responsibility                                                                                                     |
| ---------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Application persistence port | `apps/services/identity/src/application/ports/identity-repository.ts`       | Defines the Identity-owned `create` capability                                                                     |
| Application hashing port     | `apps/services/identity/src/application/ports/password-hasher.ts`           | Defines the current `hash` capability                                                                              |
| PostgreSQL adapter           | `apps/services/identity/src/infrastructure/postgres-identity-repository.ts` | Maps the application contract to a parameterized PostgreSQL INSERT and translates the exact email-unique violation |
| PostgreSQL client            | `apps/services/identity/src/infrastructure/postgres-client.ts`              | Creates and configures the `postgres.js` client                                                                    |
| Composition root             | `apps/services/identity/src/app.module.ts`                                  | Binds `IDENTITY_SQL` and `IDENTITY_REPOSITORY` through NestJS custom providers                                     |

The application owns `IdentityRepository`; infrastructure owns `PostgresIdentityRepository` and the concrete driver. The repository adapter keeps SQL rows and PostgreSQL error codes at the boundary. The migration is owned by Identity, and the runtime process connects with the least-privilege `identity_app` role rather than the migration owner.

The current `PasswordHasher` port exposes `hash(plainTextPassword)` only. A concrete Argon2id adapter and a verification operation are not yet part of the merged implementation. The Argon2id work must settle the application contract for verification before a login use case is built. Do not document the hashing port as a complete authentication capability until that work is merged and tested.

This example demonstrates adapter isolation, not universal database portability. The actual Identity driver is `postgres.js`; Prisma is not the current Identity persistence implementation.

## Composition roots and provider selection

Each service wires its own adapters at its composition root. In this repository, Identity's NestJS `AppModule` uses custom provider tokens and factories. This is an ordinary, explicit dependency-injection setup.

Use the simplest wiring that matches the supported implementations:

1. **One supported adapter:** bind it directly in the composition root. Do not add a provider selector with only one option.
2. **Two or more intentionally supported adapters:** introduce an explicit, allow-listed configuration value, validate it during startup, and bind the chosen implementation in the composition root.
3. **Changing providers:** change deployment configuration and restart/redeploy the service. Do not promise live hot-swapping.
4. **Invalid configuration:** fail startup with a sanitized, actionable configuration error. Never dynamically import an arbitrary module path from environment input.

Provider selection is deployment policy, not business logic. Use cases must not contain provider-specific conditionals.

NestJS custom providers and Dynamic Modules are useful for wiring trusted application modules and configuration. They are not a sandbox, a security boundary, or a general-purpose third-party plugin loader.

## Testing adapters

Use complementary test layers:

- **Application tests:** exercise use cases with small test doubles for their ports. These prove business orchestration without infrastructure.
- **Adapter contract/conformance tests:** when multiple adapters implement the same port, run the same behavioral expectations against each supported implementation. A contract suite is useful only when there is a real shared contract.
- **Provider integration tests:** test each adapter against the actual database, broker, cloud emulator, or provider sandbox it uses. Verify provider-specific behavior such as transactions, uniqueness, permissions, serialization, timeouts, and failure mapping.
- **End-to-end tests:** exercise important user journeys across the actual service boundaries.

A fake adapter test does not prove a database integration works. Conversely, a real database integration test does not prove the application use case is independent of the driver. Keep both layers where they add distinct evidence.

The Identity PostgreSQL migration/repository integration is executed by `scripts/ci/smoke-postgres-identity-repository.sh` in both Node matrix jobs and the Docker Compose job. The separate role-isolation smoke checks least-privilege database access.

## Portability is not semantic interchangeability

A repository port can isolate application code from a driver. It does not make PostgreSQL, MySQL, and MongoDB interchangeable.

Differences remain in query languages, constraints, transaction boundaries, isolation, locking, indexes, migration systems, consistency models, operational tooling, and performance. Moving a service to another database requires provider-specific design, migration and data conversion, compatibility testing, operational planning, and workload validation.

Do not add alternate database adapters merely to claim portability. Add one when there is a credible use case, define the supported semantic contract, and test the provider-specific behavior explicitly. Avoid lowest-common-denominator abstractions that hide capabilities or weaken correctness.

The same principle applies to messaging, caches, object storage, payment gateways, and email providers: abstract the capability the application needs, not every feature any vendor offers.

## Replaceable adapters versus a true plugin system

These terms describe different levels of capability:

- **Hexagonal Architecture:** a dependency rule that keeps the core independent from external technologies.
- **Replaceable adapter:** another implementation of an application-owned port, wired by the service at build or startup time.
- **Runtime plugin system:** a product feature that discovers, loads, isolates, configures, upgrades, disables, and governs independently developed extensions while the host application is running.

This platform should implement the first two where justified. It should **not** build a generic runtime plugin system now.

A real third-party plugin runtime is appropriate only if the product has a concrete requirement for customer- or partner-supplied executable extensions. Untrusted extension code must not be loaded into the NestJS application process and treated as isolated. A credible design would require, at minimum:

- a separate process, container, or comparably strong sandbox boundary;
- authenticated, narrow RPC contracts and explicit capability grants;
- network egress restrictions and tenant isolation;
- CPU, memory, execution-time, and concurrency limits;
- signed or otherwise verifiable artifacts and provenance;
- API compatibility, versioning, upgrade, rollback, and revocation policies;
- audit trails, operational monitoring, and an emergency disable/kill mechanism.

That is a substantial security and operations programme, not a small extension to NestJS dependency injection. Revisit it only when a real product requirement justifies the cost and threat model.

## Adding or replacing an adapter: checklist

1. Identify the use case and the external capability it needs.
2. Define or refine the application-owned port using domain/application language.
3. Keep provider-specific code, types, configuration, and error translation in infrastructure.
4. Wire the adapter in the owning service's composition root.
5. Validate required configuration and secret availability at startup.
6. Add application tests, provider integration tests, and a shared conformance suite if multiple implementations are supported.
7. Document provider-specific migrations, data movement, operational differences, failure modes, and rollback.
8. Update the roadmap and architecture decision records to distinguish implemented, supported, and merely possible providers.

## Trade-offs

Ports and adapters improve testability and reduce accidental dependency leakage, but they introduce interfaces, mapping code, wiring, and tests that must be maintained. An abstraction is worthwhile when it protects a meaningful business capability from a likely or costly external change. It is not worthwhile merely because another provider exists in the market.

Prefer a small, explicit adapter boundary over speculative generality. Keep the business core stable, keep infrastructure replaceable where justified, and let real use cases determine which ports and adapters exist.
