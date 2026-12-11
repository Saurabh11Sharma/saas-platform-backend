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

The Identity adapter implementation now uses the application-owned PasswordHasher port and a concrete Argon2id Infrastructure adapter. It has separate hash and verify operations, bounded PHC validation, and a process-level concurrency limit. This does not complete authentication or public registration, and deployment-container benchmark evidence is still required before production capacity is claimed.

## Authentication, authorization and tenancy

- Authentication proves a principal; authorization decides whether that principal may perform an action on a resource.
- The resource-owning service must enforce authorization, not rely only on the API Gateway.
- Derive tenant context from verified membership/claims and reject client-supplied tenant IDs that do not match authorized context.
- Test cross-tenant reads, writes, list filters, exports, background jobs and event consumers.
- Apply least privilege to service identities and database roles.
- Use explicit service-to-service authentication and trust boundaries.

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
