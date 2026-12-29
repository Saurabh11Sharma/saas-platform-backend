# Security and Tenant Isolation

## Current trust boundary

The repository does not yet expose public tenant-scoped business APIs. Do not treat persisted tenant data as safe for public access simply because database policies and tests exist.

### Identity

- Identity has a registration domain/application foundation.
- Identity owns a PostgreSQL database and least-privileged runtime role.
- Argon2id hashing and verification live behind an application-owned port.
- There is no public login/session/refresh-token endpoint.

### Tenant and Field Operations

- Tenant is still a health-only service shell.
- Tenant membership and authorization persistence are not implemented.
- Field Operations has no running process or authenticated inbound API.
- No user/session principal is propagated into Field Operations today.

## Non-negotiable rules

- Never trust client-supplied `X-User-ID`, `X-Tenant-ID`, role headers or request-body tenant identity as proof.
- Derive principal context from verified credentials/assertions.
- Derive tenant scope from current authenticated membership, then authorize the requested resource/action.
- The resource-owning service enforces object-, function- and tenant-level authorization.
- Authenticate calling workloads independently from end-user identity.
- Fail closed when identity, membership or authorization context is missing, malformed, stale or unavailable.
- Do not expose cross-tenant support access as an ordinary tenant role or magic tenant ID.
- Keep secrets, plaintext passwords, hashes, access tokens and refresh tokens out of logs.

## RLS clarification

Field Operations uses forced row-level security and transaction-local `app.tenant_id`, but the runtime role can set that custom GUC. RLS and the GUC are defense in depth. They do not prove who the caller is or whether that user belongs to a tenant.

## Required release gates

- [Issue #40](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/40): Identity user authentication, session lifecycle, assertion format and issuer-side key lifecycle.
- [Issue #41](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/41): service/workload authentication, downstream assertion validation, tenant selection, membership source/freshness/revocation and fail-closed semantics.
- [Issue #43](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/43): complete Field Operations product workflow and authenticated release boundary.
- [ADR-0007](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0007-tenant-context-and-service-authorization.md): service-level authorization model.

No public tenant data until identity, membership, resource ownership and negative cross-tenant tests pass.
