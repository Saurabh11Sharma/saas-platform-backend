# ADR-0005: HTTP API Contracts and Error Semantics

- **Status:** Accepted
- **Date:** 2026-12-11
- **Owners:** Platform engineering
- **Related:** [HTTP API Contract Standards](../../api/http-api-contract-standards.md), [API, Events, and Service Integration](../../wiki/api-events-and-integration.md), [Identity Account Lifecycle Threat Model](../../security/identity-account-lifecycle-threat-model.md)

## Context

The platform currently exposes health/readiness HTTP endpoints, but it has no public Identity registration/authentication API or general business API. The Gateway performs health aggregation only. The inspected NestJS bootstraps currently use the `/api/v1` global path prefix.

Issue #22 calls for a versioned, implementation-independent HTTP contract standard. The platform also needs consistent error semantics, compatibility rules, authorization documentation, and a way to validate future APIs without tying the application/domain layers to NestJS or a particular API-generation tool.

The OpenAPI Initiative published OpenAPI Specification 3.2.1 on 10 September 2026. The IETF published RFC 9457 (Problem Details for HTTP APIs) in July 2023; RFC 9457 obsoletes RFC 7807.

## Decision

1. **Adopt OpenAPI 3.2.1** as the description format for new public, partner, and service HTTP APIs.
2. Use a **contract-first review** for new public/partner APIs. For an existing endpoint, document actual behavior before changing it.
3. Keep contracts **service-owned**. A Gateway/BFF facade owns its public contract; a backend service owns its own service contract. Do not create a monolithic platform schema or expose internal domain/database models.
4. Store the first actual service contracts under `contracts/http/<service>/v1.openapi.yaml`. Do not add empty files or invented paths before a real endpoint exists.
5. Keep the current **`/api/v1` major route prefix** as the compatibility convention. Introduce a new major path version only for breaking changes. Keep `info.version` as a separate semantic version for the API contract.
6. Adopt **RFC 9457 Problem Details** serialized as `application/problem+json` for future API errors. Use stable problem-type URIs and documented extension codes; do not expose stack traces, SQL/provider failures, secrets, or account-enumeration details.
7. Do not specify an OAuth2/OIDC/JWT/cookie security scheme until the actual authentication and client model is selected. Each future operation must explicitly declare whether it is public or protected.
8. Require compatible OpenAPI validation, contract tests against the actual transport adapter, and relevant security/authorization negative tests in exact-head CI before an endpoint is considered implemented.
9. Do not introduce AsyncAPI/CloudEvents or generated-client tooling until a real event contract or consumer justifies them.

## Consequences

- Consumers can review language-neutral request/response/security contracts before implementation.
- Services can choose their HTTP framework independently while preserving the same public contract semantics.
- API evolution and deprecation become reviewable and testable rather than implicit controller behavior.
- OpenAPI tooling support must be checked before adoption in a specific CI workflow. A generator or linter limitation does not justify changing the service contract to match a framework's type system.
- RFC 9457 standardizes machine-readable error responses; services still own their problem types, public error disclosure policy, and safe mapping from internal errors.
- This decision does not make the current health surface a fully documented API and does not create registration, login, or recovery routes.

## Alternatives considered

- **Framework-decorator-only documentation:** Rejected as the source of truth because it couples contract meaning to a framework and can omit consumer-facing behavior.
- **OpenAPI 3.1.x:** Valid and widely supported, but 3.2.1 is the current published specification version. Use an older version only for a documented interoperability constraint approved for the specific API.
- **One central OpenAPI file for the entire platform:** Rejected because service contracts have separate ownership and release lifecycles. A Gateway facade may compose its own public contract.
- **Invent the Identity API now:** Rejected because supported client types, authentication/session model, verification, recovery, authorization, and abuse controls are not yet decided or implemented.
- **Define a custom error envelope:** Rejected because RFC 9457 provides standardized problem details and extension points.
- **Adopt AsyncAPI/CloudEvents now:** Rejected because RabbitMQ has no application publisher/consumer integration and no actual event contract exists.

## Revisit when

- A service introduces its first externally consumed business endpoint.
- Browser/mobile/partner clients or an external identity provider materially change the authentication contract.
- Tooling cannot validate OAS 3.2.1 adequately and a specific interoperability fallback is required.
- Event publishing/consumption becomes a real application capability.
