# Roadmap and Ongoing Updates

## Current priorities

1. Resolve the shared principal/trust contract:
   - [Issue #40](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/40) owns Identity user authentication, sessions, assertion issuance and issuer-side key lifecycle.
   - [Issue #41](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/41) owns workload authentication, downstream assertion validation, tenant selection, membership freshness/revocation and fail-closed behavior.

2. Implement Identity authentication and the selected session/assertion lifecycle.
3. Implement Tenant membership and authorization based on the agreed trust contract.
4. Add authenticated Field Operations inbound routes and enforce object/resource ownership inside the Field Operations boundary.
5. Add contract tests and negative tests for missing/forged/expired identity, revoked membership and cross-tenant resource access.
6. After those gates, connect a real Web client and implement binary evidence storage with access control, malware scanning and retention rules.

## Work currently tracked

- [Issue #40 — Identity authentication/session design](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/40)
- [Issue #41 — trusted workload/principal and membership contract](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/41)
- [Issue #43 — Field Service & Asset Operations delivery](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/43)
- [Issue #44 — core platform foundations](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/44)
- [Issue #22 — documentation programme](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/22)

## Update process

Update the wiki and changelog when a meaningful milestone is merged—not on every individual commit or every CI retry.

For each completed milestone:

1. Record the date, PR number, merge commit and concise outcome.
2. Link the exact-head CI run and post-merge verification.
3. State what is implemented, what remains missing and any new security boundary.
4. Update the relevant product/service page and this roadmap page.
5. Update `CHANGELOG.md`, `docs/roadmap.md` and `docs/progress/daily-log.md` in the same documentation change.
6. Keep issue acceptance checklists and milestones synchronized with tested behavior.
7. Add formal release versions only after a deliberate release/tag is created; do not invent version numbers from internal package versions.

## Status labels

- **Implemented:** behavior exists and has suitable test/CI evidence.
- **In progress:** work is actively being implemented but has not met its release gate.
- **Planned:** intended future capability with no current implementation.
- **Blocked:** implementation is intentionally gated by a prerequisite such as a security design decision.

## Ongoing record

The detailed chronological log is maintained in [docs/progress/daily-log.md](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/progress/daily-log.md). The merged-PR milestone view is maintained in [CHANGELOG.md](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/CHANGELOG.md).
