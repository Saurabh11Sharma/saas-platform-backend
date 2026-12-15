# Technology and Portability Policy

## Governing rule

**Choose a capability contract first. Select a provider only at the infrastructure boundary.**

Domain rules should describe the product, not the database, cloud vendor, web framework, broker, payment gateway, email service, or cache client. Application use cases express the work to perform and own the outbound ports they need. Infrastructure adapters implement those ports. A service-local composition root wires the allowed implementations.

This achieves meaningful technology independence without pretending that every provider has identical behavior.

**There is no platform-wide mandatory vendor stack for future services.** Provider choices are made per capability and service, based on actual requirements. The inventory below records what the repository currently runs or has selected for its initial local environment; it is not a mandate for new services and does not imply that a listed container is integrated with application code.

Hexagonal Architecture isolates infrastructure choices; it does not make every layer freely swappable. The current application code is written in TypeScript for Node.js and uses NestJS at its process boundaries. Replacing the language/runtime or HTTP framework requires a service-level implementation/migration. Replacing a database, broker, or cloud provider requires a compatible adapter plus any necessary data/protocol migration and operational verification. A configuration toggle is appropriate only between implementations that have actually been built and tested.

## Four levels of technology relationship

| Level                     | Meaning                                                    | Example                                      |
| ------------------------- | ---------------------------------------------------------- | -------------------------------------------- |
| Domain invariant          | Business meaning that should survive infrastructure change | A user's normalized email identity           |
| Application port          | Capability and semantics required by a use case            | IdentityRepository.create                    |
| Infrastructure adapter    | Concrete provider integration                              | PostgresIdentityRepository using postgres.js |
| Composition/configuration | Explicit wiring and approved provider choice               | Identity AppModule provider factory          |

A technology must not leak upward. Domain and application modules should not import database clients, ORM entities, NestJS decorators, SDK types, transport request objects, provider exceptions, or environment variables.

## Observed repository implementation inventory (not a target-stack mandate)

| Capability                           | Current selected implementation | Actual evidence/status                                       | Replacement rule                                                                                                                |
| ------------------------------------ | ------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Language/runtime                     | TypeScript on Node.js           | Repository workspaces and CI use it                          | Changing language/runtime is a service migration; ports help preserve business semantics but do not make compiled code portable |
| HTTP service framework               | NestJS                          | Gateway and four service processes compile/run on it         | Keep controllers, decorators, DI modules and framework errors in outer layers                                                   |
| Relational persistence               | PostgreSQL and postgres.js      | Identity adapter and real PostgreSQL integration tests exist | A new SQL provider needs its own adapter, schema/data migration, semantics review, conformance tests and operations plan        |
| Web UI                               | Next.js/React                   | Target choice only; no runnable Web workspace                | UI framework remains a presentation choice; domain rules must not be placed in UI                                               |
| Messaging                            | RabbitMQ                        | Container exists; application integration does not           | Add broker port only for a real workflow; preserve delivery/ordering/retry semantics                                            |
| Cache                                | Redis                           | Container exists; application integration does not           | Cache remains derived/ephemeral; correctness must not rely on cache as the source of truth                                      |
| Document store                       | MongoDB                         | Container exists; application integration does not           | Use only for a workload whose document/query model justifies it                                                                 |
| Cloud                                | AWS                             | Candidate target only                                        | Cloud adapters, IAM, network, data migration, observability and IaC require separate verified work                              |
| Email, SMS, payments, object storage | No provider selected            | No application adapter exists                                | Define a purpose-specific port when the first use case is accepted                                                              |

The presence of a container, package, documentation link, or environment variable does not mean a provider is supported by application code. New services are not required to adopt these current choices; select their implementation from the capability's consistency, query, latency, throughput, security, cost, team, and operational requirements.

## How to add a replaceable provider

1. Define the business/use-case requirement and capability the application needs.
2. Design an application-owned port using domain language.
3. Write down semantics: atomicity, consistency, idempotency, ordering, retries, error categories, limits, timeouts, and security.
4. Implement one adapter behind the port. Keep SDK and provider-specific details in Infrastructure.
5. Bind it in the owning service composition root.
6. Validate non-secret configuration at startup. Fetch credentials from the approved secret manager at runtime.
7. Test the application using test doubles; test the adapter against the real provider; add shared conformance tests when another provider exists.
8. Benchmark latency, throughput, memory, connection/concurrency limits, and failure behavior.
9. Document deployment, migration, monitoring, support, rollback, and decommissioning.
10. Update the provider inventory and ADR.

## How to support multiple providers

Only add provider selection when at least two implementations are intentionally supported. Use an allow-listed configuration value and validate it at startup. The composition root maps the allowed identifier to a known adapter. Fail closed for unknown values. Never import arbitrary module paths from environment variables or user input.

A provider change generally means restart/redeployment. Do not design live hot-swapping unless an explicit product requirement justifies its complexity.

If multiple provider configurations are needed, use typed configuration with no secret values embedded in source. Provider credentials belong in an appropriate secret store. Avoid scattered provider branches in business logic.

## What not to build

- No generic plugin registry around every port.
- No universal repository that hides all database capabilities.
- No universal message abstraction before a real event use case exists.
- No duplicate provider implementation for portfolio decoration.
- No generic dynamic module loader.
- No customer-executable plugins inside a trusted service process.
- No claim of drop-in migration between databases, brokers, clouds, or programming languages.

A true third-party plugin runtime is a separate product and threat model. It needs process isolation, authenticated narrow RPC, capability grants, tenant isolation, network egress restrictions, resource limits, artifact provenance, compatibility policy, revocation, audit, and emergency disable.

## Decision test

Before adopting a technology, answer:

- Which capability and requirement does it satisfy?
- What simpler alternative was considered?
- Does it become an application dependency or remain an adapter detail?
- What data/protocol/semantic coupling does it introduce?
- How will it be tested and observed?
- What are migration and exit costs?
- Who maintains it and what is the operational burden?

Record material decisions in an [ADR](../architecture/decisions/README.md). The [Hexagonal Architecture guide](../architecture/hexagonal-and-adapters.md) defines the dependency rules in detail.
