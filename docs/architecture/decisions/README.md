# Architecture Decision Records

Significant and long-lived architecture decisions are recorded as numbered Markdown files. Each ADR includes status, context, decision, consequences, and alternatives. A proposal is not an accepted decision until its status is explicitly changed and rationale is reviewed.

## Decisions

- [ADR-0001: Microservices and bounded contexts](0001-microservices.md)
- [ADR-0002: RabbitMQ as the initial message broker](0002-rabbitmq.md)
- [ADR-0003: Service-owned persistence](0003-service-owned-persistence.md)
- [ADR-0004: Hexagonal architecture and explicit adapter selection](0004-hexagonal-architecture-and-adapter-selection.md)
- [ADR-0005: HTTP API contracts and error semantics](0005-http-api-contracts-and-error-semantics.md)
- [ADR-0006: Reliable event delivery](0006-reliable-event-delivery.md)
- [ADR-0007: Tenant context and service-level authorization](0007-tenant-context-and-service-authorization.md)
- [ADR-0008: OpenTelemetry instrumentation and telemetry export boundary](0008-opentelemetry-instrumentation.md)
- [ADR-0009: Browser-first authentication and server-side sessions](0009-browser-first-authentication-and-server-sessions.md)

## When to write an ADR

Create or update an ADR when changing service boundaries, persistence ownership, integration protocol, provider selection policy, security model, runtime topology, data retention, or other decisions with material migration or operating cost.

Use the [ADR template](../../wiki/templates/adr-template.md). Link the ADR from the relevant architecture guide, project issue, and pull request. Never silently replace a prior decision; supersede it with a new ADR and explain the migration.
