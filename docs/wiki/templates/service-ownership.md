# Service Ownership and Operational Handoff Record

Use one record per service when its owner and operational responsibilities are established. This template is a planning and handoff artifact; it does not assign an owner, create an on-call rota, grant access, or establish production support.

## Service identity

- Service name:
- Bounded context:
- Repository path / deployable artifact:
- Current implementation status (implemented, partial, shell, planned):
- Record owner and last-reviewed date:
- Accountable service-owner role:
- Backup / escalation role:

Do not put personal contact details, credentials, customer data, or private escalation channels in this public record. Link to an access-controlled system only after one exists and has been approved.

## Responsibility boundary

- Business capabilities owned:
- Explicit non-responsibilities:
- Source-of-truth data owned:
- Database/schema and migration ownership:
- APIs and versioned contracts owned:
- Events published / consumed (if implemented):
- External providers and integrations (if implemented):

A service owns its data and schema. Other services must use versioned contracts or explicitly maintained local projections; they must not query this service's database.

## Dependencies and failure behavior

For each required dependency, record its purpose, owning service/provider, timeout and failure behavior, readiness impact, and recovery owner.

- Required runtime dependencies:
- Optional dependencies:
- Upstream callers:
- Downstream consumers:
- Failure modes and bounded retry/idempotency behavior:
- Degraded-mode behavior:
- Data consistency and reconciliation responsibilities:

Do not list a container as an application integration unless the service actually uses it.

## Security and data stewardship

- Data classification and retention:
- Authentication and authorization enforcement points:
- Tenant isolation and cross-tenant denial evidence:
- Secrets/configuration ownership and rotation procedure:
- Sensitive-data logging/redaction rules:
- Vulnerability and incident escalation responsibility:
- Data export, deletion, and recovery responsibilities:

Never place secret values or real customer data in this record.

## Operational evidence

For each applicable item, link a dated, reviewable source of evidence or mark it blocked/not applicable with rationale.

- [ ] Build and immutable artifact provenance
- [ ] Unit, adapter integration, contract, and critical journey tests
- [ ] Migration compatibility and recovery evidence
- [ ] Liveness/readiness and dependency-failure evidence
- [ ] Logs, metrics, traces, dashboards, and alert ownership
- [ ] Capacity, concurrency, resource, and cost limits
- [ ] Backup, retention, restore validation, and approved RPO/RTO
- [ ] Incident, escalation, rollback, and forward-fix runbooks
- [ ] Privacy, security, and tenant-isolation review
- [ ] Release approval and support coverage

For every unchecked item, record the blocker, accountable role, and next review point. Do not convert missing evidence into a pass.

## Change and release handoff

- Current deployed version/environment (only if a real deployment exists):
- Source commit and artifact digest:
- Configuration/migration changes:
- API/event compatibility:
- Rollout and observation plan:
- Abort criteria:
- Rollback or forward-fix decision and data limitations:
- Approval evidence:
- Post-change verification:
- Outstanding risks and follow-up work:

## Operational support model

- Support hours and service expectations:
- Incident severity and escalation policy:
- On-call coverage (state not established if absent):
- Access approval and audit process:
- Recovery decision authority:
- Review cadence and record owner:

A named production owner, support window, escalation path, and recovery authority must be agreed before production operations are claimed.

## Handoff checklist

- [ ] Incoming owner has reviewed service boundaries and current implementation status.
- [ ] Runbooks and dashboards are reachable through approved access.
- [ ] Required access is provisioned through the organization's access process (never recorded here).
- [ ] Known incidents, risks, migrations, and recovery limitations are explained.
- [ ] Open work has an owner, acceptance criteria, and evidence links.
- [ ] The incoming owner acknowledges the handoff in the approved internal system.

## Review history

Record date, reviewer role, scope changed, evidence refreshed, and unresolved blockers. Keep historical decisions traceable rather than silently overwriting them.
