# ADR-0007: Tenant context and service-level authorization

- **Status:** Accepted as the target authorization model; not yet implemented
- **Date:** 2026-12-18
- **Owners:** Platform architecture; operational owner not yet assigned

## Context

The platform is intended to serve multiple organizations. Authentication identifies a principal, but membership and resource authorization determine which tenant-scoped actions that principal may perform. The Gateway currently provides health aggregation only. Tenant, Project, and Billing are service shells without business persistence, and no verified principal propagation or tenant authorization flow exists.

The [Identity Account Lifecycle Threat Model](../../security/identity-account-lifecycle-threat-model.md) identifies forged tenant context, object-level authorization, confused-deputy service calls, and cross-tenant access as threats. This ADR makes the enforcement boundary explicit before tenant-scoped endpoints and persistence are introduced.

## Decision drivers

- **Business outcome:** support users belonging to multiple organizations without treating a selected tenant as an authorization grant.
- **Security/privacy:** prevent forged tenant identifiers, object-level authorization bypass, cross-tenant reads/writes, and confused-deputy service calls.
- **Reliability/performance:** keep authorization decisions close to the service and data that own the resource; define membership freshness and failure behavior explicitly.
- **Portability/exit cost:** express authorization as service-owned application policy, not as a dependency on one gateway, database engine, or ORM.
- **Operational ownership/cost:** avoid introducing a central policy service or database row-level security requirement before a real persistence workload and operational owner exist.

## Decision

1. **Authentication and authorization are separate.** A verified principal assertion establishes caller identity and authenticated subject. It does not grant access to every tenant or resource.
2. **The resource-owning service is the enforcement authority.** Each service authorizes the requested action against its own resource ownership, current tenant membership, and applicable permissions. Gateway checks are useful ingress controls but are never the sole authorization boundary.
3. **Tenant selection is not proof.** A client-supplied tenant/organization ID, header, path parameter, role, user ID, or forwarded identity value is untrusted selection input. The service must match it to a verifiable principal and current membership. Arbitrary X-User-ID or X-Tenant-ID headers are not trusted assertions.
4. **Authenticate the calling service separately.** For service-to-service requests, validate the authenticated service identity and end-user principal assertion independently. Validate issuer, audience, integrity/signature or introspection result, expiry, and the narrow service scope required by the operation. Network location alone is not trust.
5. **Scope every access path.** Tenant scope and authorization apply to reads, writes, list/count/filter queries, nested resources, bulk operations, exports, background jobs, event consumers, caches, and administrative operations. Repository/query APIs should require authorized tenant scope for tenant-owned records rather than relying on callers to remember an optional filter.
6. **Use explicit privileged access.** Cross-tenant support or platform administration requires a separate, least-privileged platform identity, narrowly defined capability, auditable reason, and explicit policy. Ordinary tenant roles must not imply platform-wide access.
7. **Fail closed.** Missing, malformed, expired, wrong-audience, untrusted, or insufficient principal/service context must not fall back to an anonymous or caller-selected tenant. Membership/policy lookup failures must not be interpreted as permission. Return stable, non-sensitive errors without revealing another tenant's resource existence where that would leak information.
8. **Keep persistence controls service-owned.** Each service owns its data and authorization enforcement. Tenant identifiers and constraints must be included in the owning service's schema and uniqueness rules where appropriate. Database row-level security (RLS) may be evaluated as defense in depth for a concrete PostgreSQL-backed service, but it is not the sole authorization layer and is not mandated for all stores. Any RLS adoption requires explicit transaction/session context handling, pool-reset safety, migration/role design, bypass analysis, and real integration tests.
9. **Do not invent a central authorization service yet.** Membership ownership and cross-service membership lookup/projection semantics must be decided alongside the first real Tenant and consumer workflows. A service may use a bounded API or a versioned local projection, but must define freshness, revocation behavior, outage behavior, and audit requirements. No shared database access is permitted.

This is a target design decision. It does not establish implemented authentication, token formats, membership storage, policy evaluation, RLS, or tenant-aware APIs. Those choices require the relevant vertical slice and threat review.

## Alternatives considered

| Alternative | Advantages | Disadvantages/reason rejected |
| ----------- | ---------- | ----------------------------- |
| Gateway-only authorization | Centralized ingress policy and fewer duplicated checks | Does not protect direct service access, background jobs, consumers, or internal callers; rejected as the sole enforcement point |
| Trust client-supplied tenant headers/IDs | Simple routing and UI tenant selection | Allows forged context and confused-deputy/cross-tenant access; rejected |
| One central authorization service for all decisions | Central policy management | Adds synchronous availability/latency dependency and a new high-value trust boundary before ownership, policy, and consistency needs are known; deferred |
| Database RLS as the only control | Can provide defense in depth for supported databases | Does not cover non-database paths or replace object/function policy; session context and pooled connection safety are provider-specific; rejected as sole control |
| Service-owned authorization with optional RLS defense in depth | Enforcement remains with resource owner and works across request/background paths | Requires consistent service-level implementation, tests, and explicit membership freshness policy; accepted |

## Consequences

- Every future tenant-scoped use case must receive a verified principal context through an application-owned contract and make authorization decisions before returning or mutating resources.
- Controllers and gateways must not become the only location where tenant checks occur. Infrastructure-specific assertion verification and database mechanics remain outside the domain model.
- Tenant-aware repository methods and database constraints must make omission of tenant scope difficult. Query tests must include cross-tenant negative cases, not only happy-path tenant filters.
- Membership changes and revocation require an explicit freshness model. Cached or projected membership cannot silently grant access after revocation; consumers must document staleness bounds and failure behavior.
- Background jobs and event consumers need authenticated workload identity plus explicit tenant/resource authorization context; message metadata supplied by an untrusted producer is not sufficient by itself.
- Support access is a distinct audited privilege, not a special tenant ID or hidden bypass.
- RLS can add defense in depth for a selected database, but introduces connection-pool, transaction, migration, and operational requirements. Evaluate it per service and provider rather than claiming universal portability.

## Verification

Before a tenant-scoped capability is considered implemented, require:

- Unit tests for principal validation, membership/policy decisions, and fail-closed behavior.
- Integration tests against the actual service persistence adapter proving tenant-scoped uniqueness and query isolation.
- Negative tests for cross-tenant get/list/count/create/update/delete, nested resources, bulk operations, exports, background jobs, and event consumers as applicable.
- Tests for missing/expired/wrong-issuer/wrong-audience assertions, forged tenant/user headers, invalid calling-service identity, insufficient scope, and membership revocation/freshness.
- Tests proving privileged cross-tenant operations require the separate platform identity and produce an audit record.
- If RLS is selected, real pooled-connection tests for transaction scoping, rollback/reset, role bypass, and connection reuse across different tenants.
- Operational evidence for authorization latency/failures, membership lookup outages, cache/projection staleness, and safe incident response.

## Follow-up

- Implement membership lifecycle and active-tenant selection in the Tenant service as a coherent vertical slice.
- Decide the principal assertion format, issuer/key lifecycle, service authentication, and membership freshness when the first public authenticated workflow is designed; this ADR intentionally does not choose JWT, opaque tokens, or an identity vendor.
- Update the Identity threat model and API contracts with concrete implementation details as they are selected.
- Revisit RLS only when a service-owned relational schema and operational connection-pooling model exist.
