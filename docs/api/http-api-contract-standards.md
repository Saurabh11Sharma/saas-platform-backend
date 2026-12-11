# HTTP API Contract Standards

> **Status:** Adopted documentation standard for future HTTP business APIs. The current repository exposes health/readiness endpoints only; it has no public Identity registration, authentication, or general business API. This guide defines conventions, not implemented endpoints.

## Purpose and current boundary

Use this guide when designing a new public, partner, or service-to-service HTTP contract. It establishes a shared contract vocabulary without coupling services to NestJS, TypeScript, a database, or a particular API-gateway implementation.

The inspected Gateway and Identity NestJS bootstraps use the `/api/v1` global path prefix. This is an existing convention for the health/readiness surface, not evidence that a versioned business API already exists. The current Gateway provides health aggregation only. Identity's registration use case remains an application capability and is not exposed as an HTTP route.

Do not create placeholder OpenAPI paths, request schemas, OAuth flows, endpoints, or generated clients before a real use case and its acceptance criteria are approved. The first actual API feature should add its contract and implementation/tests together.

## Contract format and ownership

- **OpenAPI Specification 3.2.1 is the adopted format** for new HTTP API descriptions. It was published on 10 September 2026 and is the current published OpenAPI version at the time of this decision.
- Use OpenAPI descriptions as the reviewed, language-neutral contract for each service's externally consumed HTTP API. A Gateway/BFF facade owns its public contract; a backend service owns the contract for its own service API. Do not combine all bounded contexts into one platform-wide schema.
- Proposed repository location for the first real contracts: `contracts/http/<service>/v1.openapi.yaml`. Do not add empty or speculative files before the first real API exists.
- The OpenAPI `openapi` field identifies the specification version (`3.2.1`). The `info.version` field identifies the API contract release and follows semantic versioning; these are different version numbers.
- Keep the description independent of implementation frameworks. NestJS decorators, controller metadata, and generated SDKs may help implementation, but they do not replace review of the service-owned contract.
- Prefer a contract-first workflow for new public or partner-facing APIs: agree the use case, request/response semantics, authorization, error behavior, compatibility plan, and examples before implementing the transport adapter.
- For an existing endpoint, document actual behavior before changing it. Do not make the OpenAPI file describe a desired future state while the live route behaves differently.
- Generate clients or server stubs only when there is a real consumer and the selected tooling supports the adopted specification. Do not downgrade the contract or add a framework-specific runtime dependency merely to satisfy a generator.

## Resource, route, and representation conventions

### Paths and methods

- Keep the current major-version path convention: `/api/v1`. Introduce a new major path version (for example `/api/v2`) only for a genuinely breaking API evolution. Do not add a version query parameter or invent a second version header.
- Use lowercase, stable resource paths and plural nouns for collections. Use path parameters to identify a resource; use query parameters for filtering, sorting, and pagination. Keep action-like paths only for operations that do not map cleanly to resource semantics.
- Use HTTP methods according to their semantics: GET for safe retrieval, POST for commands/creation where appropriate, PUT for full replacement, PATCH for partial modification, and DELETE for deletion. Do not tunnel mutations through GET.
- Define which methods are safe and idempotent. A retry must not create duplicate side effects merely because a client timed out after the server committed a request.
- Return a `Location` header when a 201 response creates a resource with a stable URI. Return 202 only when the request has been accepted for asynchronous processing and the contract defines how the client observes completion.

### JSON and common types

- Use JSON for the default request and response representation unless a real file/streaming use case requires another media type.
- Use `camelCase` JSON property names to align with existing application-facing TypeScript conventions. Do not expose domain objects or database rows directly; define transport DTOs owned by the service boundary.
- Represent timestamps as RFC 3339 date-time values in UTC. Document whether a value is a point in time, date-only value, or duration; do not use ambiguous local timestamps.
- Represent identifiers as opaque strings. Consumers must not infer authorization from UUID format or identifier secrecy.
- Distinguish omitted properties from explicit `null`; document defaults and nullability. Do not overload empty string, zero, or empty array to mean "not supplied."
- For command/request objects, prefer closed schemas (`additionalProperties: false`) unless an extension mechanism is intentionally part of the contract. This catches misspelled or mass-assignment fields. Response consumers must tolerate unknown additive fields so compatible evolution remains possible.
- Never expose password hashes, internal provider models, database rows, constraint names, stack traces, secret values, or framework-specific error objects in transport schemas or examples.

### Validation

Validate all untrusted input at the HTTP boundary even when an OpenAPI schema exists. The contract describes constraints; it does not enforce them at runtime.

Document field format, length/range, allowed values, normalization, cross-field rules, request-body size, and behavior for unknown fields. Reject malformed encodings and invalid Unicode before domain dependencies are invoked. Validation errors must identify safe field paths and stable codes without echoing secrets or unrestricted submitted values.

## Success and error semantics

### Success status codes

| Status         | Intended use                                                                                        |
| -------------- | --------------------------------------------------------------------------------------------------- |
| 200 OK         | A successful request returns a representation.                                                      |
| 201 Created    | A resource was created; include `Location` where a stable resource URI exists.                      |
| 202 Accepted   | Work was accepted but is not complete; define an operation/status resource and completion behavior. |
| 204 No Content | The request succeeded and intentionally has no response body.                                       |

Use the status that describes the HTTP result. Do not return 200 for every outcome or embed a second, conflicting status in the JSON body.

### Error representation: RFC 9457

Use **RFC 9457 Problem Details for HTTP APIs** for API errors, serialized as `application/problem+json`. RFC 9457 obsoletes RFC 7807. It provides a standard problem document instead of creating another platform-specific envelope.

The standard members are:

| Member     | Contract meaning                                                                                                 |
| ---------- | ---------------------------------------------------------------------------------------------------------------- |
| `type`     | Stable URI identifying the problem type. Use a documented URI; do not create a new type for each occurrence.     |
| `title`    | Short, stable human-readable summary of that problem type.                                                       |
| `status`   | HTTP status for this occurrence. When present, it must match the actual HTTP response status.                    |
| `detail`   | Safe, occurrence-specific explanation for the client. It must not contain implementation diagnostics or secrets. |
| `instance` | Opaque identifier/URI reference for this problem occurrence; do not place personal data or credentials in it.    |

Services may define documented extension members such as:

- `code`: stable machine-readable application problem code. Clients must not parse `title` or `detail` to determine behavior.
- `requestId`: opaque support/correlation identifier that can be matched to protected server telemetry.
- `errors`: a bounded array of validation issues containing a safe JSON Pointer or field path and a stable validation code. Do not include raw rejected values.

Only include fields that are useful to the consumer. Do not reveal stack traces, SQL, provider errors, internal account state, authorization policy internals, or credentials. Problem type documentation should not require clients to dereference a URI automatically.

### Common status mapping

| Status                     | Use                                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 400 Bad Request            | Malformed request syntax, invalid JSON, or invalid framing.                                                                                            |
| 401 Unauthorized           | Credentials are missing or invalid. Include the applicable `WWW-Authenticate` challenge when required by the chosen authentication scheme.             |
| 403 Forbidden              | The caller is authenticated but is not permitted to perform the operation.                                                                             |
| 404 Not Found              | Resource absent, or deliberately concealed to avoid disclosing its existence.                                                                          |
| 409 Conflict               | The requested state transition conflicts with current resource state. Do not expose an account-existence conflict where that would enable enumeration. |
| 412 Precondition Failed    | An explicit conditional request, such as `If-Match`, is not satisfied.                                                                                 |
| 415 Unsupported Media Type | The request media type is not supported.                                                                                                               |
| 422 Unprocessable Content  | The representation is syntactically valid but violates documented semantic or field constraints.                                                       |
| 429 Too Many Requests      | A rate/admission limit was exceeded. Include `Retry-After` when the retry window is known and safe to disclose.                                        |
| 500 Internal Server Error  | Unexpected server failure. Return a generic problem and keep diagnostics in protected telemetry.                                                       |
| 503 Service Unavailable    | A required dependency or bounded service capacity is temporarily unavailable. Use `Retry-After` only when a meaningful retry time is known.            |

A public endpoint must preserve security-specific generic responses. For example, registration must not reveal whether an email already exists, and login/recovery must not distinguish account absence from credential mismatch using body, status, headers, or materially different timing. The internal application may retain precise domain outcomes for safe orchestration and audit.

## Authentication, authorization, and tenant context

- Describe security schemes only after the actual identity/session design has been selected and implemented. Do not add a speculative JWT, OAuth2, OIDC, API-key, or cookie scheme to an empty contract.
- Each OpenAPI operation must declare whether it is public or requires one or more security schemes. Anonymous access must be explicit for genuinely public operations; protected operations must not accidentally inherit an empty security requirement.
- Never put bearer credentials, passwords, recovery tokens, verification links, or API keys in query strings or URLs.
- Treat client-supplied user IDs, roles, permissions, and tenant IDs as untrusted selectors, not verified identity. Derive the principal from authenticated context and resolve active tenant membership on the server.
- A Gateway check is not the only authorization boundary. The resource-owning service must enforce function-, object-, and tenant-level permissions on every request path.
- Authenticate the calling service separately from the end user. Internal network placement or a forwarded `X-User-ID` header is not proof of identity.
- Browser cookie sessions, if selected, require Secure and HttpOnly cookies, a deliberate SameSite policy, CSRF protection, and explicit CORS origins. Never combine credentialed browser requests with an unrestricted origin policy.
- Sensitive responses, particularly authentication and recovery responses, must use suitable cache controls such as `Cache-Control: no-store`.

## Retry safety, pagination, and resource limits

- Introduce an `Idempotency-Key` only for operations where a retried request could duplicate a meaningful side effect. Define key scope, expiry/retention, payload comparison, concurrent request behavior, and replayed response semantics. Reusing a key with a different request must fail safely.
- Do not treat an idempotency key as authorization or as a substitute for database uniqueness constraints.
- Use opaque cursor pagination for collections that may grow or change during traversal. Define deterministic ordering, page-size bounds, cursor expiry/invalidity behavior, and how filters interact with cursors.
- Bound page size, request body size, string lengths, upload sizes, processing time, concurrent expensive operations, and response size. Publish rate limits only when they are configured and measured.
- Use conditional updates (ETag/If-Match) where concurrent modification could silently overwrite important state.
- Document caching behavior explicitly. Do not cache credentials, session material, one-time challenges, private account data, or authorization-sensitive responses in shared caches.

## Compatibility and lifecycle

Treat a change as breaking when it removes or renames an operation/property, changes a type or meaning, makes an optional request field required, changes authorization requirements, alters error semantics in a way clients depend on, or removes an enum value. Adding an enum value may also break exhaustive client code; document it and assess consumers before rollout.

Prefer additive evolution:

1. Add optional response fields or new operations.
2. Deploy servers that accept both old and new compatible forms.
3. Update consumers.
4. Observe adoption and errors before deprecating old behavior.
5. Remove an old contract only after a documented deprecation window and migration plan.

Keep `info.version` meaningful and separate from the `/api/v1` major path. Keep old major versions available only while there is an explicit support owner, security patch plan, and deprecation date. A route must not be silently repurposed.

## Contract testing and review gates

For each first implementation or material change:

- Review the OpenAPI description with the owning service and its consumers before implementation.
- Validate the description against OpenAPI 3.2.1 using a compatible validator. Schema validation alone does not prove runtime conformance.
- Lint for duplicate operation IDs, undocumented status codes, missing security declarations, missing error responses, incomplete schemas, insecure examples, and unbounded inputs.
- Add request/response contract tests against the actual transport adapter. Test the documented success and error behavior rather than a separate handwritten approximation.
- Add negative authorization and tenant-isolation tests, including direct service access, forged identity headers, object-level access, and list/export/background paths.
- Test idempotency and concurrent retries where a contract promises retry safety.
- Test error redaction, enumeration resistance, request-size limits, timeouts, rate limiting, and safe behavior when required dependencies are unavailable.
- Keep examples synthetic and non-sensitive. Never include real account details, token strings, keys, passwords, or provider payloads.

The contract should be part of exact-head CI before an endpoint is considered implemented. Generated documentation/client artifacts must be reproducible from the reviewed source contract; generated files must not become a second manually edited source of truth.

## Explicit non-goals until a real use case exists

- No public Identity register/login/recovery endpoints or placeholder OpenAPI operations.
- No selected JWT/session format, OAuth/OIDC provider, cookie strategy, or authentication security scheme.
- No generic CRUD API or platform-wide schema that leaks internal domain entities.
- No speculative GraphQL/gRPC facade, API gateway routing framework, SDK generation matrix, or API-management product.
- No AsyncAPI document or CloudEvents envelope until an actual application event contract and producer/consumer exist. RabbitMQ currently has no application publisher/consumer integration.
- No claim that current health endpoints have full OpenAPI contract conformance until they are documented and tested as such.

## References

- [OpenAPI Specification 3.2.1](https://spec.openapis.org/oas/v3.2.1.html) — published 10 September 2026. OAS provides a language-neutral HTTP interface description. Its version field identifies the specification version; the OpenAPI `info.version` field identifies the API itself.
- [OpenAPI Specification version index](https://spec.openapis.org/oas/) — official list of published versions and schema iterations.
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457.html) — IETF Standards Track error format, published July 2023; obsoletes RFC 7807.
- [RFC 9110: HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html) — method semantics, status codes, conditional requests, and representation behavior.
- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) — enumeration-safe authentication and abuse defenses.
- [OWASP API Security Top 10](https://owasp.org/www-project-api-security/) — object-level authorization, broken authentication, and resource-consumption risks.
- [Identity Account Lifecycle Threat Model](../security/identity-account-lifecycle-threat-model.md) — product-specific Identity threats and release gates.
