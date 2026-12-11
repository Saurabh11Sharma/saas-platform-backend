# ADR-0004: Hexagonal architecture and explicit adapter selection

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

The platform must evolve across frameworks, databases, brokers, cloud services, and external vendors without allowing those technologies to become dependencies of business rules. Identity demonstrates the intended separation: the application owns persistence and password-hashing ports, infrastructure implements PostgreSQL persistence, and the service composition root binds the adapter.

The project owner wants the technology stack to remain replaceable rather than hard-coupled. That requirement must be implemented as explicit ports and adapters, not as a promise that arbitrary technology choices are interchangeable or that an untrusted runtime plugin system exists.

A port can isolate application code from a provider. It does not erase provider differences in transactions, data models, consistency, deployment, security, latency, or operations. Technology independence must not become speculative abstraction.

## Decision

Adopt service-local Hexagonal Architecture (Ports and Adapters) as the dependency rule:

1. Domain and application layers remain independent of NestJS, HTTP frameworks, database clients, ORM models, broker SDKs, cloud SDKs, and vendor APIs/errors.
2. Application services own small, capability-oriented ports expressed in domain/application language.
3. Infrastructure adapters implement ports and contain provider-specific types, configuration, credentials access, error translation, and integration details.
4. Each service owns its composition root and explicitly wires supported adapters.
5. When one adapter is supported, bind it directly. Add validated, allow-listed startup selection only when at least two implementations are intentionally supported and tested.
6. Provider selection is deployment configuration, not use-case branching. Provider changes require operationally managed restart/redeployment; live hot-swapping is not promised.
7. Test application behavior independently. Add common conformance tests when multiple implementations claim the same contract, and retain provider-specific integration tests.
8. Preserve semantic requirements in port contracts: atomicity, consistency, idempotency, ordering, failure categories, timeouts, and resource limits where relevant.
9. Do not add generic plugin registries, arbitrary dynamic imports, universal CRUD/database abstractions, or speculative alternate adapters.
10. Treat untrusted third-party runtime plugins as a separate product/security capability. Never load customer-supplied executable code into the application process and treat it as isolated.

Identity's current PostgreSQL implementation is the reference example: the application-owned IdentityRepository port is implemented by the infrastructure-owned PostgresIdentityRepository, which uses postgres.js and is wired in Identity's AppModule.

## Technology policy

The platform selects technologies by capability, not by adopting one mandatory vendor stack for every service. The current repository uses Node.js/TypeScript and NestJS for its runnable processes, PostgreSQL/postgres.js for Identity persistence, and RabbitMQ, MongoDB, and Redis only as local infrastructure containers without backend application integrations. Next.js is a target Web choice; AWS is a possible deployment target, not an implemented platform dependency.

A second provider is supported only after it has:

- a real use case and an application-owned port contract;
- an adapter with validated configuration and secrets;
- application and provider integration/conformance tests;
- migration and data compatibility strategy where applicable;
- security, performance, reliability, and operational review;
- documentation and an explicit support/rollback policy.

Changing the language/runtime, database, broker, or cloud is a migration when semantics or data are involved. The architecture reduces coupling; it does not eliminate migration work.

## Consequences

- Business logic can be tested without starting NestJS or connecting infrastructure.
- Provider-specific concerns remain local, and replacement work has a defined boundary.
- Each supported adapter creates maintenance, configuration, test, security, and operational costs.
- Database migration is not automatic: query dialects, transactions, locking, isolation, constraints, migration tooling, consistency, and performance remain provider-specific.
- The service may choose different providers for different capabilities when there is an evidence-backed requirement.
- A true plugin runtime is deferred until a concrete product requirement, threat model, and isolation design justify it.

## Alternatives considered

- **Direct vendor/framework dependencies in application code:** rejected because they spread infrastructure coupling into use cases and make isolated testing/provider replacement harder.
- **A universal repository or database abstraction:** rejected because it hides provider semantics and encourages lowest-common-denominator behavior.
- **A selector with only one implementation:** rejected as configuration without meaningful choice.
- **A generic runtime plugin marketplace/loader now:** rejected because there is no current requirement and it would add a major security and operations surface.
- **One mandatory database, broker, or cloud vendor for all services:** rejected; choose providers based on each capability's needs, then standardize only where consistency demonstrably reduces cost and risk.
