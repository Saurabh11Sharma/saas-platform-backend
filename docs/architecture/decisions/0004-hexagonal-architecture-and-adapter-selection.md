# ADR-0004: Hexagonal architecture and explicit adapter selection

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

The platform is intended to evolve across frameworks, databases, brokers, cloud services, and external vendors without allowing those technologies to become dependencies of business rules. Identity now provides a concrete example: its application owns persistence and password-hashing ports, while infrastructure implements PostgreSQL persistence and the service composition root binds the adapter.

Technology independence must not become speculative abstraction. A port does not make providers semantically interchangeable, and dependency injection is not the same capability as a third-party runtime plugin system.

## Decision

Adopt service-local Hexagonal Architecture (Ports and Adapters) as the dependency rule:

1. Domain and application layers remain independent of NestJS and infrastructure/vendor SDKs.
2. Application services own small, capability-oriented ports expressed in application/domain language.
3. Infrastructure adapters implement those ports and contain provider-specific types, errors, configuration, and translation.
4. Each service owns its composition root and explicitly wires its concrete adapters.
5. When one adapter is supported, wire it directly. Add validated, allow-listed startup selection only when multiple implementations are intentionally supported. Provider changes require restart/redeployment; runtime hot-swapping is not promised.
6. Test application behavior independently, add shared adapter conformance tests when multiple implementations exist, and retain provider-specific integration tests.
7. Do not add generic plugin registries, arbitrary dynamic imports, universal CRUD/database abstractions, or speculative alternate adapters.
8. Treat untrusted third-party runtime plugins as a separate product and security capability. Do not load customer-supplied executable code into the NestJS process.

Identity's current PostgreSQL implementation is the reference example: the application-owned `IdentityRepository` port is implemented by the infrastructure-owned `PostgresIdentityRepository`, using `postgres.js`, and wired in Identity's `AppModule`.

## Consequences

- Business logic can be tested without booting NestJS or connecting to infrastructure.
- Provider-specific concerns remain localized, and replacement work has a defined boundary.
- Every additional adapter still requires maintenance, configuration, contract/conformance testing, provider integration testing, and operational documentation.
- Database migration is not automatic: SQL dialects, transactions, locking, isolation, constraints, migration tooling, consistency, and performance remain provider-specific.
- A true plugin runtime is deferred until a concrete product requirement, threat model, and isolation design justify it.

## Alternatives considered

- **Direct vendor/framework dependencies in application code:** rejected because they spread infrastructure coupling into use cases and make provider changes and isolated testing harder.
- **A universal repository or database abstraction:** rejected because it hides provider semantics and encourages lowest-common-denominator behavior.
- **A generic runtime plugin marketplace/loader now:** rejected because there is no current product requirement and it would add a substantial security and operations surface.
- **Provider selectors with only one implementation:** rejected as configuration without meaningful choice.
