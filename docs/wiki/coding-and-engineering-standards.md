# Coding and Engineering Standards

## Before coding

Every change needs a clear problem, owner, acceptance criteria, and bounded scope. Read the relevant service boundary and ADR. Identify which layer owns the behavior and which tests prove it. If a design decision has cross-service or long-term consequences, record an ADR before or with implementation.

## Layer rules

| Layer                 | Allowed responsibility                                                  | Must not contain                                                          |
| --------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Domain                | Entities, value objects, invariants, domain behavior, domain errors     | Frameworks, transport types, DB drivers, SDKs, environment access         |
| Application           | Use cases, commands/results, orchestration, outbound ports              | Provider SDKs, ORM entities, controller decorators, infrastructure config |
| Interface/Driving     | HTTP controllers, event handlers, validation/translation                | Business invariants, SQL, vendor orchestration                            |
| Infrastructure/Driven | Repositories, provider adapters, external clients, persistence mappings | Domain policy and use-case orchestration                                  |
| Composition root      | Parse config, instantiate adapters, bind ports                          | Business decisions or unvalidated dynamic loading                         |

## TypeScript

- Keep strict compiler options enabled.
- Prefer explicit types on public contracts and exported functions.
- Avoid any; use unknown at untrusted boundaries and narrow it.
- Avoid unsafe casts and non-null assertions unless the invariant is proven and documented.
- Do not rely on prototype mutation or hidden global state.
- Prefer immutable value objects and explicit state transitions for domain invariants.
- Make asynchronous boundaries explicit; handle cancellation/timeouts where supported.
- Do not silently ignore promise failures.

## Naming and code organization

- Name modules by business capability and use-case language.
- Use action-oriented use-case names such as RegisterIdentity and CreateProject.
- Name ports by capability such as IdentityRepository, PasswordHasher and PaymentCollector.
- Name adapters by provider/role such as PostgresIdentityRepository and SmtpEmailSender.
- Keep adapter source in the owning service's infrastructure directory.
- Keep provider-specific mapping close to the adapter.
- Avoid generic folders/packages that obscure ownership.
- Do not share domain entities across services; share versioned wire contracts only where required.

## Errors and input validation

- Validate HTTP, event, file, and environment input at the boundary.
- Treat persisted external payloads as untrusted when parsing them.
- Use neutral application error types and translate to protocol response in driving adapters.
- Map only known provider error codes/constraints to known domain/application outcomes.
- Keep malformed input distinct from operational dependency failures.
- Do not expose stack traces, SQL, provider messages, credentials, or PII in public responses.
- Do not convert timeouts/outages into success or ordinary business rejection.

## Dependency and configuration hygiene

- Add the smallest runtime dependency that solves the approved requirement.
- Pin dependencies deliberately; generate lockfile changes using the committed package manager.
- Review package provenance, license, maintenance, engine support, native build requirements, transitive dependencies, and advisories.
- Domain/Application must not import packages that belong to Infrastructure.
- Validate required configuration once at startup and fail with sanitized actionable errors.
- Keep environment variables at the composition/configuration edge.
- Store secrets in secret managers; never commit .env or real credentials.

## Logging and telemetry

- Use structured logs with stable event names and correlation identifiers.
- Never log plaintext passwords, password hashes, tokens, cookies, API keys, private keys, payment data, or unneeded personal data.
- Avoid high-cardinality labels and sensitive values in metrics.
- Propagate trace context across HTTP and messages when telemetry is implemented.
- Record operational failures without exposing internal implementation details to callers.

## Pull request review checklist

- Does the change preserve inward dependency direction?
- Are ports owned by the correct service/application?
- Is the adapter specific rather than a speculative universal abstraction?
- Are failure semantics, idempotency, and transaction boundaries explicit?
- Is tenant authorization enforced by the owner?
- Are untrusted inputs validated?
- Are secrets and sensitive values protected?
- Are unit and provider integration tests appropriate?
- Are APIs/events/migrations backward compatible?
- Are docs, ADRs, roadmap, and runbooks accurate?
- Is CI green on the exact PR head?
