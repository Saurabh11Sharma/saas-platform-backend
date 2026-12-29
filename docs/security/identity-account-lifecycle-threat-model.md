# Identity Account Lifecycle Threat Model

> **Status:** Design baseline with an accepted browser-first client/session direction; no authentication controls or endpoints are implemented. Last reviewed: 2026-12-29.

## Purpose and scope

This threat model establishes security boundaries and implementation gates for the Identity lifecycle: account creation, contact-channel verification, password authentication, MFA/passkeys, session management, account recovery, and the propagation of authenticated identity into tenant-scoped services.

It is deliberately written before public Identity endpoints exist. It separates the current verified foundation from the controls that must be designed, implemented, tested, and operated before a public flow is enabled. Update this model when the client types, identity provider model, trust boundaries, or lifecycle behavior changes.

In scope:

- Registration and email ownership verification.
- Password selection, storage, verification, and compromised-password screening.
- Login, online-guessing protection, MFA/passkeys, and step-up authentication.
- Session creation, renewal, expiration, revocation, and logout.
- Password reset, account recovery, and authenticator recovery.
- Authentication assertions, service-to-service trust, tenant context, and service-level authorization.
- Security events, credential redaction, privacy, and abuse monitoring.

Out of scope for this increment:

- Selecting a final OAuth/OIDC provider, token format, session store, email/SMS provider, or MFA policy.
- Defining a formal NIST Authentication Assurance Level (AAL) for the product.
- Claiming ASVS, NIST, SOC 2, ISO 27001, or other certification or conformance.
- Implementing application code, endpoints, infrastructure, or provider integrations.

## Current verified baseline

| Capability                       | Verified implementation                                                                                                                                                                                                              | Remaining boundary                                                                                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity registration foundation | Application use case accepts an email and password, normalizes the email, applies NFC password normalization, validates 15–128 Unicode code points, hashes through the PasswordHasher port, and persists through IdentityRepository. | It is not an HTTP endpoint. Contact-channel ownership verification, blocklist screening, public response policy, and request abuse controls are not implemented. |
| Password hashing                 | Infrastructure Argon2id adapter creates PHC hashes with version 19, m=19456 KiB, t=2, p=1, a 32-byte output, and a fresh 16-byte salt. Stored PHC input is validated against bounded profiles before native verification.            | The native container smoke is not a production throughput or capacity benchmark. No login flow calls verify yet.                                                 |
| Hashing resource guard           | A process-wide limiter permits two active native operations and eight queued operations; excess work receives a sanitized capacity error.                                                                                            | Endpoint-level throttling, distributed admission control, tenant fairness, deployment resource limits, and representative load tests are not implemented.        |
| Persistence                      | Identity owns identity_db. The runtime identity is DML-only; PostgreSQL enforces normalized-email uniqueness. Repository integration and role-isolation checks run in CI.                                                            | Account status, verified-email state, recovery tokens, MFA authenticators, sessions, and refresh-token records are not implemented.                              |
| Inbound boundary                 | Gateway and backend service processes expose readiness/health behavior.                                                                                                                                                              | Gateway currently has no public business routing or authentication policy. Identity has no public registration, login, recovery, or session endpoint.            |
| Tenancy and authorization        | The architecture documents future service ownership and service-level authorization principles.                                                                                                                                      | Tenant membership, active-tenant selection, authorization policy, and verified principal propagation are not implemented.                                        |

The current registration use case returns an identity ID, normalized email, and creation time; it does not return the password hash. The application owns password normalization and the PasswordHasher contract. The Argon2 package and PHC parser remain in Infrastructure. See the [Identity persistence guide](../identity-persistence.md) for the implemented details and exact CI evidence.

The current 15-code-point minimum aligns with the NIST SP 800-63B-4 minimum for a password used as a single authentication factor. The existing 128-code-point maximum exceeds NIST's recommendation that verifiers permit a maximum length of at least 64 characters. Do not describe the implementation as NIST-conformant: the product has not selected an assurance target, and important requirements such as compromised-password blocklisting, online throttling, recovery, and session controls remain unimplemented.

## Accepted initial client and session direction

The initial supported end-user client is the first-party browser Web application, using a same-origin Backend-for-Frontend (BFF) and an opaque server-side session. Native mobile, CLI, desktop-native, partner, and third-party clients are deferred until their actual requirements justify a separately reviewed OAuth 2.1/OIDC-compatible flow. They must not reuse the browser cookie session as a bearer API.

The browser receives only a Secure, HttpOnly, SameSite=Lax, host-only session cookie. Identity stores a verifier of at least 256-bit random session material, not the raw cookie. The initial target is 30 minutes idle and 12 hours absolute expiry; these are product defaults to validate against the first workflow, not a compliance claim. Rotate sessions after authentication, reauthentication, recovery, and privilege changes; revoke server-side on logout and account-security events. Use same-origin BFF requests, CSRF tokens and Origin validation for state-changing requests, Cache-Control: no-store, and never place credentials in browser storage or URLs.

The BFF authenticates its workload separately and forwards a short-lived, audience-restricted principal assertion under the coordinated Issue #40/#41 contract. The browser session cookie is never forwarded to internal services. This decision does not choose the downstream assertion format, workload credential, signing/key infrastructure, or production deployment mechanism. Resource-owning services still validate workload and user identity independently and enforce authorization locally.

See [ADR-0009: Browser-first authentication and server-side sessions](../architecture/decisions/0009-browser-first-authentication-and-server-sessions.md). This is a design decision only: no login, session, CSRF, BFF, service-authentication, or authorization implementation is claimed.

## System context and trust boundaries

The following is a target security model, not a diagram of currently running authentication flows.

1. **Client boundary:** The initial supported end-user client is the first-party browser Web application. Browser code is untrusted and can be modified, replay requests, submit arbitrary identifiers, and hold stolen credentials. Native mobile, CLI, desktop-native, partner, and third-party clients are deferred and require a separately reviewed protocol.
2. **Public edge boundary:** The future Gateway/BFF may terminate public traffic, apply coarse ingress controls, and route requests. It must not become the sole authority for resource authorization.
3. **Identity boundary:** Identity owns account credentials, authenticator bindings, authentication decisions, recovery state, and any session/token lifecycle assigned to it. It must validate every untrusted request and keep provider-specific details inside Infrastructure.
4. **Persistence boundary:** Identity connects only to its own database using its least-privilege runtime identity. Database bootstrap/owner credentials must never be used by the service at runtime.
5. **Notification/provider boundary:** Email/SMS delivery providers are external and currently not integrated. Delivery acceptance is not proof that a user owns a channel; ownership is established only by consuming a valid, single-use verification challenge.
6. **Service boundary:** Tenant, Project, Billing, and future services must validate the identity assertion and calling-service identity required for each request. They must enforce their own resource- and tenant-level authorization.
7. **Operations boundary:** Logs, traces, metrics, support tools, CI output, and backups may expose sensitive data if credentials or tokens are included. They are separate trust zones and must receive only the minimum data required.

### Target request flow

A future public request should be authenticated at the edge and then carry a verifiable principal assertion to the resource-owning service. The receiving service must validate issuer, audience, signature or introspection result, expiry, applicable scopes/claims, and the authenticated calling service. It must then authorize the requested action against current resource ownership and tenant membership.

A client-supplied user ID, role, organization ID, tenant header, or forwarded identity header is a selector or untrusted input—not proof of identity or authorization. Internal network location alone is not authentication. Gateway checks complement, but do not replace, service-level enforcement.

## Assets and security objectives

| Asset                                                            | Security objective                                                                                             |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Account record, normalized email, account state                  | Prevent unauthorized creation, enumeration, takeover, modification, and deletion.                              |
| Plaintext password during submission                             | Process only in memory over a protected channel; never persist, log, trace, or include in an error.            |
| Password hash and PHC parameters                                 | Resist offline guessing; restrict database access; validate untrusted encodings and bound native resource use. |
| Email verification and recovery challenges                       | Preserve secrecy, integrity, purpose binding, expiry, and single-use semantics.                                |
| MFA/passkey authenticators and recovery codes                    | Prevent cloning, replay, unauthorized enrollment/removal, and recovery bypass.                                 |
| Session identifiers, access tokens, refresh tokens, signing keys | Prevent theft, replay, fixation, forgery, over-broad audience, and use after revocation/expiry.                |
| User-to-tenant membership and permissions                        | Prevent privilege escalation and cross-tenant data access.                                                     |
| Security/audit events                                            | Provide useful accountability without exposing credentials, tokens, or excessive personal data.                |
| Database and provider credentials                                | Enforce least privilege, secret rotation, and service isolation.                                               |

## Threat actors and capabilities

Assume the system will face unauthenticated internet attackers, credential-stuffing operators, malicious or compromised tenant users, phishing actors, users with compromised devices or email accounts, malicious insiders, compromised third-party providers, and attackers who obtain a database backup or application logs.

Assume attackers can send concurrent requests, distribute traffic across IP addresses, manipulate client-supplied identifiers and headers, replay captured messages, exploit timing differences, and target the weakest recovery or support path. Do not assume that a request is trustworthy because it comes from an internal network or a previously authenticated client.

## Threat register

| ID     | Threat and impact                                                                                                                                   | Required design controls                                                                                                                                                                                                                                                                                                                                                                     | Verification evidence required                                                                                                                                                                                   |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| IAM-01 | Account enumeration through registration, login, recovery, status, or different HTTP codes/timing. Enables targeted attacks and privacy disclosure. | Use consistent public responses for existing/non-existing accounts and invalid credentials. Avoid distinguishable status codes, response bodies, redirects, delivery behavior, and material timing differences. Keep detailed causes in protected internal telemetry.                                                                                                                        | Black-box tests compare status, body shape, headers, and response-time distributions for existing and absent accounts across each public lifecycle endpoint.                                                     |
| IAM-02 | Brute force, password spraying, and credential stuffing.                                                                                            | Apply account-scoped and source/risk-scoped throttling with shared atomic state across replicas. Use progressive delays and risk-based challenges where appropriate. Avoid permanent lockout as the only control because attackers could lock out victims. Monitor distributed low-rate attacks and provide safe recovery.                                                                   | Multi-instance tests prove limits cannot be bypassed by changing replicas or source IPs. Test legitimate recovery after throttling and verify a single source cannot trivially deny service to a victim account. |
| IAM-03 | Weak, common, expected, or known-compromised passwords.                                                                                             | Keep the current 15-code-point minimum and permit long passphrases. Add a blocklist check for common, expected, and compromised values before account creation and password change. Do not impose arbitrary character-class rules or routine periodic changes. Explain rejection without revealing the blocklist.                                                                            | Test common and compromised examples, Unicode/NFC edge cases, 15/128 boundaries, maximum accepted input, and absence of composition/periodic-rotation rules.                                                     |
| IAM-04 | Password database theft enables offline guessing or credential reuse attacks.                                                                       | Retain vetted adaptive Argon2id with unique salts and bounded parameters. Restrict DB access, encrypt backups, protect logs, review hash upgrades, and never store plaintext. Introduce a pepper only with a documented secret-management, rotation, and recovery design.                                                                                                                    | Database-role tests, backup/log scans, real adapter tests, and controlled hash-upgrade tests. Production parameter changes require representative benchmarks.                                                    |
| IAM-05 | Memory-hard password hashing becomes a denial-of-service vector.                                                                                    | Apply cheap request limits before native hashing. Keep the existing per-process concurrency/queue guard, add distributed admission and tenant fairness at the endpoint/edge, and set container memory/CPU limits. Capacity errors must map to safe retryable service responses, not credential mismatch.                                                                                     | Load and burst tests measure memory, CPU, queue depth, rejection rate, and recovery under multiple replicas. Confirm capacity rejection does not leak secrets or get reported as an invalid password.            |
| IAM-06 | Unverified email is treated as proof of identity or a recovery destination.                                                                         | Model channel verification separately from address syntax. Use a high-entropy random, purpose-bound, single-use, expiring challenge. Store a verifier/hash rather than a raw challenge, consume it atomically, and notify the address when security-sensitive changes occur.                                                                                                                 | Test wrong purpose, expired, replayed, replaced, guessed, and concurrently consumed challenges. Verify no account becomes channel-verified merely because a delivery provider accepted a message.                |
| IAM-07 | Password reset or account recovery allows account takeover.                                                                                         | Return enumeration-safe responses. Send challenges only to a previously verified channel or an explicitly approved stronger recovery path. Use single-use expiring tokens, rate limits, and reauthentication for sensitive changes. After successful reset/recovery, revoke affected sessions and notify the user. Do not rely on security questions as an authenticator.                    | Test token entropy/validation, expiry, one-time use, replay, race conditions, account state changes, notification, and session revocation. Review support-assisted recovery as a separate privileged flow.       |
| IAM-08 | Session fixation, theft, replay, or continued use after logout/password reset.                                                                      | Select a session model based on client types and revocation needs. Use unpredictable opaque identifiers or rigorously validated tokens; rotate credentials on authentication and privilege changes; enforce server-side expiration/revocation. For browser cookies use Secure, HttpOnly, and appropriate SameSite/CSRF protections. Never place bearer credentials in URLs.                  | Test fixation, stolen/replayed credentials, rotation races, logout, all-session revocation, password reset, idle/absolute expiry, CSRF, and cache headers.                                                       |
| IAM-09 | Refresh-token replay or stale authorization claims allow continued access.                                                                          | If refresh tokens are selected, rotate on every successful use, detect reuse, revoke the affected token family, store only a verifier/hash, bind to a session/client as appropriate, and define short access-token lifetime and revocation freshness. Validate issuer, audience, signature, expiry, and token profile at each resource boundary.                                             | Test concurrent refresh, reuse of an old token, stolen-token race, revoked account, revoked session, key rotation, wrong audience/issuer, expired token, and stale membership/permission.                        |
| IAM-10 | MFA enrollment, removal, fallback, or recovery bypasses the intended factor.                                                                        | Prefer phishing-resistant WebAuthn/passkeys where supported. Bind challenges to the relying-party ID and allowed origins, verify challenge and user-verification results, and require step-up authentication to add/remove factors. Rate-limit OTP and recovery codes; enforce replay resistance and protect shared secrets. Do not label SMS or manually entered OTP as phishing-resistant. | Test origin/RP mismatch, invalid challenge, replay, user-verification flag, OTP reuse/rate limit, factor removal, lost-device recovery, and step-up requirements.                                                |
| IAM-11 | Client-controlled tenant IDs, resource IDs, or object references cause cross-tenant access or privilege escalation.                                 | Derive tenant context from authenticated principal plus current membership. Treat tenant IDs as selectors that must be authorized. Enforce object-level and function-level permissions in each resource-owning service and include tenant scope in reads/writes. Do not rely on opaque IDs or Gateway-only checks.                                                                           | Negative tests cover cross-tenant get/list/update/delete/export, nested resources, bulk operations, background jobs, events, cache keys, and administrative endpoints.                                           |
| IAM-12 | Forged or confused-deputy service identity bypasses resource authorization.                                                                         | Authenticate the calling service separately from the end user. Use audience-bound, integrity-protected identity context and narrow service scopes. Reject arbitrary X-User-ID/X-Tenant-ID headers unless a trusted component strips and replaces them and the downstream service validates the assertion.                                                                                    | Test direct service access, forged headers, wrong audience, wrong issuer, untrusted signing key, service scope escalation, and absent/expired principal context.                                                 |
| IAM-13 | Credentials or tokens leak through logs, traces, URLs, crash reports, support views, or analytics.                                                  | Redact passwords, hashes, cookies, authorization headers, access/refresh tokens, OTPs, recovery codes, and verification challenges. Correlate sessions using a keyed or salted fingerprint rather than raw identifiers. Minimize email, IP, device, and location data and set retention/access rules.                                                                                        | Automated log/trace scans use sentinel secrets and prove they never appear. Review support tooling, error causes, CI output, and data exports.                                                                   |
| IAM-14 | Email/SMS/provider compromise, delayed delivery, spoofed callback, or replay causes false lifecycle transitions.                                    | Treat providers as untrusted infrastructure adapters. Verify signed webhooks and replay windows where callbacks exist; use idempotency, delivery state, retry limits, and reconciliation. A delivery receipt must not change verification state.                                                                                                                                             | Contract and provider-integration tests cover forged signatures, replay, duplicate callbacks, out-of-order delivery, timeout, and provider outage.                                                               |
| IAM-15 | Database or service compromise crosses into other services.                                                                                         | Keep service-owned databases and least-privilege identities. Authenticate service-to-service calls, validate data at every boundary, and keep the Identity runtime principal limited to identity_db. Do not expose owner credentials or share persistence models.                                                                                                                            | Verify role grants and denied cross-database access. Test service authentication and prove a compromised service identity cannot access another service's database or privileged API.                            |

## Lifecycle requirements

### Registration and contact verification

- Preserve the current NFC normalization and 15–128 Unicode-code-point password policy unless a reviewed decision changes it.
- Add a compromised-password blocklist before exposing registration. Do not substitute composition rules for blocklist controls.
- Verify email ownership before using that address as a trusted recovery channel or representing the account as contact-verified.
- Make registration responses resistant to account enumeration. The current repository's unique-email conflict remains an internal application outcome; the future inbound adapter must not automatically expose it as a distinguishable public response.
- Keep account creation, email delivery, and challenge consumption idempotent under retries. Prevent a provider timeout from creating duplicate accounts or marking an address verified.
- Do not accept role, tenant, status, verification, or privilege fields from a public registration payload.

### Password authentication

- Use the application-owned PasswordHasher port; keep Argon2 PHC parsing and the native package in Infrastructure.
- Perform rate-limit/admission checks before memory-hard hashing. Distinguish invalid credentials from infrastructure/capacity failures internally, while preserving enumeration-safe public behavior.
- Require a minimum of 15 characters/code points for password-only authentication. Permit long passphrases; the existing 128-code-point cap is the implementation boundary.
- Compare failure paths carefully: unknown account, wrong password, disabled account, and unverified account must not create an easy enumeration oracle.
- Rehash after successful authentication when the accepted stored profile is below the current policy, using an atomic update and without exposing the old/new hash.
- Do not require routine password rotation absent evidence of compromise or another risk-driven reason.

### MFA and passkeys

- Decide the required assurance by user journey and data sensitivity before selecting factors. Do not claim an AAL unless the complete authenticator, proofing, lifecycle, and session controls are assessed against the selected NIST profile.
- Prefer WebAuthn/passkeys for phishing-resistant authentication. Validate the challenge, origin, relying-party ID, signature, credential binding, and user-verification result.
- Treat manually entered OTP as replay-sensitive and not phishing-resistant. Protect TOTP secrets at rest, apply rate limiting, and prevent code reuse within the accepted time window.
- Require recent reauthentication or an existing strong factor before enrolling, replacing, or removing authenticators. Provide recovery codes or a separately reviewed recovery process and make their use single-use.
- Do not let recovery become a weaker bypass around MFA.

### Sessions and tokens

ADR-0009 selects an opaque, server-side session for the initial first-party browser client. It does not select an Identity-issued downstream principal assertion or a service-to-service credential. Those are coordinated with Issue #41 and must not be conflated with the browser cookie.

The browser uses a same-origin BFF and receives only a Secure, HttpOnly, SameSite=Lax, host-only cookie. The server stores a verifier of at least 256-bit random session material. Initial target expiry is 30 minutes idle and 12 hours absolute, subject to validation against the first product workflow. Rotate on authentication, reauthentication, recovery, and privilege changes; revoke on logout and security events. Use CSRF tokens and Origin validation for state-changing requests, no-store responses, and no browser-readable token storage. Do not introduce JWTs solely because the system is composed of microservices.

Native/mobile, CLI, and third-party client flows remain deferred. If refresh tokens are later selected for those clients, they must be rotated on use, reuse must be detected, and the affected token family must be revoked.

Regardless of format:

- Credentials must be unpredictable, scoped to the intended client/resource, protected in transit, and rejected after expiry or revocation.
- Rotate session credentials after authentication and privilege changes. Reauthentication is required for high-risk account changes and recovery.
- Define idle and absolute timeouts from the application's risk and usability needs. Do not rely on the browser closing to invalidate a session.
- Provide explicit logout and a way to revoke other active sessions. Password reset, account disablement, and authenticator recovery must have a documented revocation effect.
- Browser cookie sessions require Secure and HttpOnly attributes, an appropriate SameSite policy, CSRF protection, and secure origin/CORS configuration.
- Return Cache-Control: no-store for responses containing session identifiers or sensitive session data. Never put bearer tokens in query strings or logs.

If refresh tokens are selected, they must be rotated on use, reuse must be detected, and the affected token family must be revoked. Define concurrent refresh behavior and revocation propagation before implementation.

### Account recovery

- Provide the same public response whether an account exists or not.
- Use a verified recovery channel or an independently reviewed stronger process. A support operator must not be able to reset an account using only caller-supplied identity details.
- Generate high-entropy random, purpose-bound, single-use, expiring challenges. Store a verifier/hash, not the raw token. Consume challenges atomically and prevent replay.
- Protect reset initiation and completion with rate limits and abuse monitoring.
- On successful reset, revoke the sessions and refresh credentials required by the selected session model, notify the account's verified channels, and record a security event.
- Do not use knowledge-based security questions as an authenticator.

### Tenant authorization and service identity

The platform decision and its implementation gates are recorded in [ADR-0007: Tenant context and service-level authorization](../architecture/decisions/0007-tenant-context-and-service-authorization.md). The ADR does not select a token format or claim that principal propagation, membership storage, or tenant enforcement is implemented.

- Authentication establishes the principal; it does not grant access to every tenant or resource.
- Tenant context must be derived from server-verified identity and current membership. A tenant ID supplied by a client is only a requested context and must be checked against membership.
- The resource-owning service enforces object-level, function-level, and tenant-level authorization on every access path, including list, export, background job, and event consumer paths.
- Authenticate service callers independently. Validate user assertions and service credentials at the receiving service; internal network placement is not a substitute.
- Cross-tenant administrative operations require a separate, explicit, least-privileged platform identity and auditable reason.

### Security events and privacy

At minimum, the future design should define event categories for registration attempts and completion, contact verification, login success/failure, throttling, recovery start/completion, password change/reset, MFA enrollment/removal/recovery, session creation/refresh/revocation, and sensitive authorization denials.

Record only what is needed for detection and investigation: event type/result, timestamp, correlation ID, actor/account reference when known, calling service, and carefully selected request context. Do not record passwords, hashes, raw tokens, OTPs, reset links, full request bodies, or secret-bearing headers. Define access, retention, deletion, and privacy purpose for IP/device/location signals before collecting them.

The Audit service is not implemented. Security events must not be described as durable or append-only until an actual storage/permission design and integration tests prove those properties.

## Decisions required before public implementation

The following are intentionally open. Resolve them with product/security input and record durable decisions in ADRs where appropriate.

| Decision                        | Why it matters                                                                                                     | Required outcome                                                                                                          |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Supported client types          | Browser-only, mobile, CLI, and partner clients have different storage, CSRF, CORS, and token requirements.         | **Decided in ADR-0009:** first-party browser Web client via same-origin BFF for the initial release; other clients deferred pending separate protocol review. |
| Identity provider/federation    | A first-party credential store and external OIDC provider create different responsibility and recovery boundaries. | Decide what Identity owns and what is delegated; document issuer/audience/key ownership.                                  |
| Contact verification            | Email-only, email-plus-phone, invitation, and enterprise federation have different proof and onboarding needs.     | Define which channel must be verified and when an account may access protected workflows.                                 |
| Session/token model             | Opaque sessions and self-contained access tokens differ in revocation, scaling, and data exposure.                 | **Partially decided in ADR-0009:** opaque server-side session for browser; downstream principal assertion and workload credentials remain coordinated with Issue #41. |
| MFA/passkey policy              | User populations and risk differ by workload.                                                                      | Define optional/required factors by risk, supported recovery, phishing-resistance expectations, and step-up triggers.     |
| Assurance target                | NIST AALs imply a complete set of authenticator and lifecycle requirements.                                        | Select a target only if justified; do not use AAL labels as marketing shorthand.                                          |
| Delivery and recovery provider  | Email/SMS reliability and security affect verification and account recovery.                                       | Choose adapters, secret/webhook handling, retry/reconciliation, abuse limits, and operational owner.                      |
| Session duration and revocation | High-risk administration and ordinary browsing need different risk/usability tradeoffs.                            | Define idle/absolute timeouts, reauthentication events, global logout, and revocation freshness.                          |
| Support/admin recovery          | Support can become a high-privilege bypass.                                                                        | Define identity proofing, approvals, separation of duties, audit, and customer notification.                              |
| Security telemetry retention    | Authentication signals can be sensitive personal data.                                                             | Define purpose, access, fields, retention, deletion, and incident access.                                                 |

## Implementation sequence and release gates

1. **Decide the remaining trust model:** downstream principal assertion, workload authentication, contact verification, assurance target (if any), and tenant context. Browser-first client scope and opaque server-side browser sessions are decided in ADR-0009.
2. **Complete registration prerequisites:** compromised-password screening, enumeration-safe response design, abuse/rate controls, contact verification, and an account-state model. Add tests before a public endpoint.
3. **Implement authentication as a complete slice:** credential verification, generic failure behavior, distributed throttling, account state handling, security events, and capacity limits.
4. **Choose and implement sessions/tokens:** storage, cookie or bearer behavior, rotation, revocation, timeouts, CSRF/CORS, signing-key lifecycle where applicable, and multi-service validation.
5. **Implement recovery:** challenge generation/storage/consumption, notifications, revocation, replay protection, support procedures, and rate limits.
6. **Add MFA/passkeys and step-up:** enrollment, authentication, removal, recovery, phishing-resistance tests, and user notifications.
7. **Enforce tenant and service authorization:** authenticated principal propagation, separate service identity, membership lookup, object/function authorization, and cross-tenant negative tests.
8. **Prove operability:** production-like capacity benchmarks, dashboards/alerts, runbooks, incident actions, retention/deletion, dependency failure tests, and a rollback/recovery plan.

No public registration or login route should be enabled until the relevant end-to-end release gates pass. A documentation checklist, interface, container, or green unit test alone does not meet this requirement.

## Security acceptance checklist

- [ ] Threats, trust boundaries, assets, and owners are reviewed for the exact feature being built.
- [ ] Request and response contracts do not expose internal account state, provider errors, credential hashes, or secrets.
- [ ] Enumeration behavior is tested across body, status, headers, redirects, and timing.
- [ ] Password blocklist, Unicode normalization, long passphrases, and hash resource limits are implemented and tested.
- [ ] Rate limits work across multiple service instances and do not create trivial account-lockout denial of service.
- [ ] Verification/recovery challenges are high-entropy, purpose-bound, single-use, expiring, and replay-tested.
- [ ] MFA/passkey binding, reauthentication, and recovery cannot be bypassed by weaker fallback.
- [ ] Session rotation, revocation, logout, timeout, CSRF, cookie, and token audience/issuer checks are tested for the selected model.
- [ ] The owning service enforces object/function/tenant authorization; cross-tenant denial tests cover every access path.
- [ ] Service-to-service identity is authenticated independently from end-user identity.
- [ ] Logs, traces, telemetry, support tools, and CI output contain no credentials or raw security tokens.
- [ ] Data retention, deletion, backup protection, incident response, and capacity limits have named owners.
- [ ] Exact-head CI, integration, contract, and security tests pass; operational evidence is linked in the PR.

## References

Use these as current design and verification references. They are guidance for requirements and test design, not a declaration that this project conforms to them.

- [OWASP Application Security Verification Standard (ASVS) 5.0.0](https://asvs.owasp.org/) — stable release published 30 May 2025. Use the relevant authentication, session, access-control, data-protection, and architecture requirements when preparing feature test plans.
- [NIST SP 800-63B-4](https://csrc.nist.gov/pubs/sp/800/63/B/4/final) — final publication, July 2025; supersedes SP 800-63B. See the [authenticator requirements](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/), [password guidance](https://pages.nist.gov/800-63-4/sp800-63b/passwords/), and [session guidance](https://pages.nist.gov/800-63-4/sp800-63b/session/).
- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) — enumeration-safe responses and automated attack defenses.
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) — adaptive password hashing and hash upgrades.
- [OWASP Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) — recovery challenge design.
- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) — session identifiers, expiration, logout, and reauthentication.
- [OWASP Multifactor Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html) — authenticator selection and passkeys.
- [OWASP Credential Stuffing Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html) — graduated abuse mitigation.
- [OWASP API Security Top 10 2023](https://owasp.org/www-project-api-security/) — broken authentication, object-level authorization, and unrestricted resource consumption.
- [OWASP Microservices Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Microservices_Security_Cheat_Sheet.html) — service-level authorization and identity propagation.
- [OWASP Multi-Tenant Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html) — tenant context, data isolation, and noisy-neighbor risks.
- [OWASP Threat Modeling Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html) — iterative threat-model practice.
