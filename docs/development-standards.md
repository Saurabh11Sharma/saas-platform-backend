# Development Standards

This file is the concise repository-level ruleset. The [Project Engineering Wiki](wiki/README.md) contains the expanded coding, testing, security, delivery, and operations handbook.

## Architecture and dependency direction

- Follow service-local Hexagonal Architecture: Domain → Application; Infrastructure and Interface depend inward.
- Domain and Application must not import NestJS, transport frameworks, database drivers, ORM entities, broker/cloud SDKs, or vendor-specific errors.
- The check:architecture CI gate scans Domain and Application source for infrastructure-layer and provider imports; keep provider SQL, migration code and driver types at the Infrastructure edge.
- Ports are owned by the application/service that needs the capability. Keep them purpose-oriented and technology-neutral.
- Infrastructure adapters translate between application contracts and provider APIs. The service composition root selects and wires supported adapters.
- Do not add generic plugin registries, arbitrary dynamic imports, universal CRUD/database abstractions, or alternate providers without a real requirement.
- Controllers, message handlers, and scheduled jobs translate input/output; they do not own business rules.

## TypeScript and implementation quality

- Use strict TypeScript; avoid any, unsafe casts, hidden mutation, and unvalidated input.
- Keep functions focused and side effects explicit.
- Use immutable value objects for stable domain invariants where they provide value.
- Model errors by business meaning. Do not leak vendor error structures through application ports.
- Validate untrusted input at HTTP and message boundaries.
- Do not log credentials, tokens, password hashes, secrets, or sensitive personal data.
- Pin runtimes and package managers and update dependencies deliberately.

## Contracts and persistence

- Version public APIs and event contracts. Publish OpenAPI documentation when APIs are implemented.
- Each service owns migrations, database credentials, schema, and repository adapters.
- Use transactions for invariants within one service boundary.
- Use database constraints for concurrency-sensitive invariants. Do not rely on read-before-write uniqueness checks.
- Never access another service's database as an integration API.
- Document transaction, consistency, idempotency, compatibility, retry, and failure semantics.

## Testing and CI

- Unit-test domain and application behavior without framework bootstrapping.
- Integration-test real adapters against disposable dependencies.
- Run shared conformance tests for multiple adapters that claim the same port contract.
- Contract-test APIs/events and end-to-end test critical journeys as they become available.
- CI currently runs Node 22.12.0 and Node 26 typecheck/build/unit tests, formatting, high-severity dependency audit, PostgreSQL isolation/persistence checks, process smoke tests, and Docker Compose build/runtime smoke tests.
- Do not claim tests passed unless the exact command or exact-head CI run provides evidence.

## Pull requests and project changes

Every non-trivial change should include the problem statement, scope, design/ADR references, acceptance criteria, tests, migration/event compatibility notes, security/privacy impact, operational impact, and rollback approach. CI must be green before merge. Update the roadmap and relevant docs with verified status only.

See [Project management and delivery](wiki/project-management-and-delivery.md), [Testing strategy](wiki/testing-and-quality.md), and [Architecture Decision Records](architecture/decisions/README.md).

### Domain and Application dependency guard

The CI source check discovers directories named `domain` or `application` beneath the configured package and service roots and scans their JavaScript/TypeScript source files. It rejects direct imports of the listed framework, database, broker, cache, document-store and cloud SDK packages, plus relative imports that point into Infrastructure, Interface, Presentation or Transport directories. Fixture tests cover the current package/service layouts and representative allowed and forbidden imports.

This is a source-level guard, not a complete TypeScript module-graph or runtime dependency proof. It does not resolve TypeScript path aliases, inspect transitive dependencies, or evaluate dynamically constructed module specifiers. Keep aliases from Domain/Application to outward layers prohibited by review and avoid treating this check as proof of runtime isolation.
