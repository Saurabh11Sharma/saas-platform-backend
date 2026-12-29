# Security and Privacy Engineering

## Security objectives

Security controls must exist in code, configuration, permissions, tests and operations. A checklist or security dependency alone does not establish security or regulatory compliance.

## Identity and credentials

- Store only vetted adaptive password hashes; never plaintext passwords.
- Preserve password normalization/length policy consistently in hashing and verification.
- Use a standard PHC encoding and vetted implementation; do not write custom cryptography.
- Treat stored hash encodings as untrusted input. Validate algorithm, version, parameters, lengths and resource bounds before invoking native work.
- Bound concurrent memory-hard operations and benchmark the real container.
- Never log passwords, password hashes, tokens, recovery codes, cookies or secret material.
- Do not expose registration/login until credential handling, abuse controls, rate limits, enumeration-safe errors, and audit requirements are verified.
- Do not add a pepper without secret-management, rotation and recovery design.

The Identity adapter uses the application-owned PasswordHasher port and a concrete Argon2id Infrastructure adapter. New hashes use Argon2id v=19 with m=19456 KiB, t=2, p=1 and a 32-byte output. Verification validates stored PHC input against bounded, documented profiles before native work. A process-wide limiter allows at most two active operations and eight queued operations; further requests fail with a sanitized capacity error.

CI verifies a real hash, correct-password verification, and wrong-password rejection inside the running Identity Bookworm container. This proves native runtime integration, not production throughput or capacity. Benchmark the deployment container and tune memory, CPU, request limits and queue capacity before production use. Authentication and public registration remain unimplemented.

## Identity account lifecycle threat model

The [Identity Account Lifecycle Threat Model](../security/identity-account-lifecycle-threat-model.md) records the current verified boundary, trust zones, lifecycle threats, required controls, and release gates. [ADR-0009](../architecture/decisions/0009-browser-first-authentication-and-server-sessions.md) selects a first-party browser client through a same-origin BFF with opaque server-side sessions; native/mobile, CLI and partner clients are deferred for separate review. This is design only: no login, session, BFF, CSRF, or principal propagation implementation exists. Neither document is an implementation or compliance claim. Update both with each reviewed Identity lifecycle slice.

## Authentication, authorization and tenancy

See [ADR-0007: Tenant context and service-level authorization](../architecture/decisions/0007-tenant-context-and-service-authorization.md) for the accepted target enforcement model and required negative tests. The current repository does not yet implement authenticated principal propagation or tenant authorization.

- Authentication proves a principal; authorization decides whether that principal may perform an action on a resource.
- The resource-owning service must enforce authorization, not rely only on the API Gateway.
- Derive tenant context from verified membership/claims and reject client-supplied tenant IDs that do not match authorized context.
- Test cross-tenant reads, writes, list filters, exports, background jobs and event consumers.
- Apply least privilege to service identities and database roles.
- Use explicit service-to-service authentication and trust boundaries.

## Field Operations tenant boundary

Field Operations repository operations use tenant predicates, transaction-local tenant context,
forced RLS and composite tenant-aware foreign keys. Integration tests exercise cross-tenant
visibility, mismatched parent references, stale version rejection, assignment eligibility, concurrent
overlap prevention, adjacent schedule windows, and retained release history. These controls protect
the persistence boundary against accidental scope mistakes; they do not authenticate the caller.

The runtime database role can set the custom `app.tenant_id` setting itself. Consequently, RLS
must never be treated as an independent authorization system. Before a route or message handler
can expose Field Operations data, it must validate a cryptographically trusted principal,
resolve current tenant membership, authorize the requested customer/site/asset/work order, and
derive the tenant scope from that verified context. Client-supplied tenant, user, or role headers
remain untrusted. Assignment eligibility and schedule collision checks run inside the Field Operations
application/persistence boundary, but they do not replace caller authorization. No public Field
Operations endpoint is implemented.

## Secrets and configuration

- Never commit real secrets, private keys, tokens, production env files, or customer data.
- Use a secret manager in deployed environments, with scoped identities and rotation.
- Keep configuration separate from secrets; validate required values at startup.
- Redact secrets from errors, logs, telemetry, CI output and crash reports.
- Use different credentials per environment and service. Do not reuse bootstrap database credentials at runtime.

## Input and API security

- Validate shape and semantics at every untrusted boundary: HTTP, message, file, environment and stored provider payloads.
- Limit body size, upload size, string length, request time, concurrency, and expensive operations.
- Apply rate limiting and abuse detection to sensitive endpoints.
- Verify webhook signatures and prevent replay.
- Use safe error messages, secure headers, CORS allowlists and CSRF controls where browser cookie flows require them.
- Keep dependencies pinned and reviewed for provenance, license, maintenance, engine compatibility and advisories.

## Data privacy

Classify data by sensitivity and document the reason for collection, purpose, retention, access, and deletion. Minimize personal data in messages, logs and analytics. Protect exports and background jobs with the same authorization model as APIs. Define deletion propagation across primary records, read models, caches and backups.

## Threat modelling

For every public or cross-service capability, identify assets and trust boundaries; actors and abuse cases; spoofing, tampering, repudiation, information disclosure, denial of service, and privilege escalation risks; tenant isolation failures; secrets and credential exposure paths; mitigation owners and residual risks; negative tests and operational alerts.

Security review is part of acceptance criteria and PR review, not a final deployment-only activity.
