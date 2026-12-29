# ADR-0009: Browser-first authentication and server-side sessions

- **Status:** Accepted initial client/session direction; implementation not started
- **Date:** 2026-12-29
- **Owners:** Identity and Platform architecture; validate product defaults before public release

## Context

Identity currently has a registration foundation, PostgreSQL persistence, and an Argon2id adapter, but no public login endpoint, session lifecycle, or authenticated business API. Supporting browser, mobile, CLI, and partner clients simultaneously would multiply credential storage, redirect, origin, device, and revocation requirements before a first-party journey exists.

## Decision

### Initial supported client

The first supported end-user client is the first-party browser Web application, accessed through a same-origin Backend-for-Frontend (BFF).

- Browser code is untrusted and receives no Identity access token, refresh token, signing key, or service credential.
- The browser must not store session credentials in localStorage, sessionStorage, IndexedDB, URLs, or JavaScript-readable cookies.
- Native mobile, CLI, desktop-native, partner, and third-party clients are deferred. They require a separately reviewed OAuth 2.1/OIDC-compatible flow and client-specific threat model; they must not reuse the browser cookie as a bearer API.
- This is a sequencing decision, not a permanent exclusion.

### Browser session

Use an opaque, server-side session for the initial browser journey.

- Generate at least 256 bits of cryptographically secure random session material.
- Persist only a one-way verifier/hash in Identity-owned storage; never store or log the raw cookie value.
- Cookie attributes: Secure, HttpOnly, SameSite=Lax, Path=/, and no Domain attribute. Production requires HTTPS.
- Rotate the session identifier after authentication, reauthentication, recovery, and privilege changes; invalidate the old identifier atomically.
- Enforce server-side idle and absolute expiry. Initial target: 30-minute idle timeout and 12-hour absolute lifetime for ordinary browser sessions. Validate these defaults against the first real workflow before public release.
- Logout revokes the current session. Password reset, account compromise, disablement, and authenticator recovery revoke all affected sessions.
- No browser refresh token is issued. Do not introduce a shared session database or allow other services to query Identity tables.

### Browser request protections

- Use same-origin BFF requests; avoid permissive credentialed CORS.
- Protect every state-changing cookie-authenticated request with a synchronizer CSRF token or an equivalently reviewed mechanism, plus strict Origin/Referer validation where applicable.
- SameSite is defense in depth, not the only CSRF control.
- Return Cache-Control: no-store for authentication/session responses.
- Never put session identifiers in URLs, redirects, analytics, logs, traces, or error messages.
- Define CSP and browser security headers at the Web/BFF boundary.
- The BFF may authenticate the browser session and forward a verifiable principal assertion, but resource-owning services remain responsible for membership, object, function, and tenant authorization.

### Account baseline

- A verified email address is required before access to protected product workflows or use as a trusted recovery channel. Delivery acceptance is not verification.
- Preserve the existing password policy and Argon2id adapter; add compromised-password screening and distributed abuse controls before exposing registration/login.
- Use enumeration-resistant public responses for registration, login, and recovery.
- Prefer WebAuthn/passkeys as the phishing-resistant authenticator path. Do not claim an assurance level or mandate a factor for all users until product risk and recovery requirements are reviewed.
- Require recent reauthentication for sensitive account operations. Support-assisted recovery must not bypass proofing, separation of duties, audit, and user notification.

### Separation from service identity

This ADR does not choose the Identity-issued downstream principal assertion format, signing algorithm, key service, workload credential, or service-to-service authentication mechanism. Those decisions are coordinated with Issue #41 and must be resolved against the actual deployment/runtime model.

The browser session cookie is never forwarded to internal services. The BFF authenticates its own workload independently and passes a short-lived, audience-restricted, verifiable end-user principal context under the contract jointly selected by Issues #40 and #41. Resource services validate both identities and enforce authorization locally.

No service trusts client-supplied identity headers, tenant IDs, role claims, or trace context as proof.

## Alternatives considered

- **All client types from day one:** rejected for the first release because it expands credential, redirect, storage, device, and revocation surfaces before the first-party journey exists.
- **JWT bearer tokens stored by browser JavaScript:** rejected for the browser flow because XSS can exfiltrate persistent bearer credentials and immediate revocation is harder.
- **Opaque server-side browser session behind a BFF:** accepted because credentials stay out of JavaScript and server-side revocation is immediate.
- **Direct browser-to-microservice access:** rejected for the initial architecture because it expands CORS/token exposure and encourages inconsistent trust enforcement. The BFF is an ingress boundary, not the authorization authority.
- **Choose an identity vendor now:** deferred because no federation, enterprise SSO, or external provider requirement has been established.

## Consequences

- The first authentication vertical slice is browser-first and same-origin.
- Identity owns account state and opaque session persistence; the browser receives only an opaque cookie.
- A BFF/public edge is required, but authorization remains service-owned.
- Cookie sessions require CSRF, Origin, cookie, cache, and browser security-header tests.
- Server-side sessions simplify revocation but require durable storage, expiry cleanup, and explicit availability behavior.
- Additional client types need their own protocol and threat review.
- This decision does not authorize public endpoints. Contact verification, compromised-password screening, enumeration protection, distributed throttling, recovery, audit, service trust, and end-to-end tests remain release gates.

## Revisit conditions

Revisit before adding native/mobile, CLI, partner, third-party clients, enterprise federation/SSO, cross-domain Web deployments, multi-region session storage, or a materially different assurance requirement. Revisit timeout values after the first real workflow and security review.

## Verification required before public release

- Session secret has at least 256 bits of entropy; only a verifier is persisted.
- Cookie flags, HTTPS, same-origin policy, CSRF token validation, and Origin checks are integration-tested.
- Session rotation, fixation prevention, idle/absolute expiry, logout, revoke-all, password reset, account disablement, and concurrent requests are tested.
- No session secret appears in logs, traces, URLs, browser storage, analytics, or errors.
- Enumeration and distributed abuse controls pass black-box and multi-instance tests.
- Downstream services validate workload identity and end-user assertion independently and reject forged headers.
- Resource-owning services pass cross-tenant and object/function authorization negative tests.
- Exact-head CI and operational recovery evidence pass before public routes are enabled.
