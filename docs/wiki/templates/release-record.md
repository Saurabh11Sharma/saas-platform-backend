# Release Record

Use one copy of this record for each proposed environment release. This is a review artifact, not a deployment tool or an authorization to release. The repository currently has CI only: it does not publish images, configure staging/production, or deploy services. Do not populate this record with real credentials or customer data.

A release owner must link immutable source and artifact evidence. Each applicable gate must be marked **pass**, **blocked**, or **not applicable** with a rationale. A missing result is **blocked**. Do not use an overall percentage to hide a critical blocker.

## 1. Release identity and scope

- **Release/change ID:**
- **Environment:** Local / CI / Staging / Production
- **Proposed release window (UTC):**
- **Release owner:**
- **Service owner(s):**
- **Approver(s):**
- **Source repository and exact commit SHA:**
- **Build workflow/run URL:**
- **Artifact name, immutable digest, and provenance:** (if an artifact pipeline exists)
- **Services and versions included:**
- **User journeys and intended outcome:**
- **Explicitly excluded services/capabilities:**
- **Related issues, PRs, ADRs, and change records:**

For a multi-service change, list each service independently. A shared version label does not make their deployment or rollback a single atomic operation.

## 2. Change and compatibility assessment

For each changed service, record:

- API and event contract changes, compatibility window, consumers affected, and deprecation plan.
- Database migration identifiers, expand/contract sequence, lock/latency risks, expected duration, and compatibility with both old and new application versions.
- Configuration and secret-name changes (never values), required permissions, and rotation implications.
- Data transformations, retention/deletion effects, and external side effects.
- Dependency and infrastructure changes, resource/capacity assumptions, and cost owner.
- Feature flags or staged exposure controls, including who can change them.

**Compatibility result and evidence:**

**Known limitations and residual risks:**

## 3. Required release gates

Record one result and evidence link for every applicable gate. A gate owner is accountable for the evidence, not merely for checking a box.

| Gate                                                     | Result (pass / blocked / N/A) | Evidence and rationale | Owner |
| -------------------------------------------------------- | ----------------------------- | ---------------------- | ----- |
| Scope, service ownership, dependency map                 |                               |                        |       |
| Security, privacy, threat review, tenant isolation       |                               |                        |       |
| Input validation, authorization and abuse controls       |                               |                        |       |
| Dependency/container findings and artifact provenance    |                               |                        |       |
| Configuration validation and least-privilege access      |                               |                        |       |
| Unit, integration, contract and end-to-end tests         |                               |                        |       |
| Exact-head CI required checks                            |                               |                        |       |
| Runtime health, capacity and dependency failure behavior |                               |                        |       |
| Logs, metrics, traces, dashboards and alert ownership    |                               |                        |       |
| Data protection, backup evidence and restore validation  |                               |                        |       |
| Migration compatibility and recovery plan                |                               |                        |       |
| Support coverage, incident escalation and runbooks       |                               |                        |       |
| Cost, operational ownership and support window           |                               |                        |       |
| Rollout, rollback/forward-fix rehearsal and verification |                               |                        |       |

For this repository's current baseline, do not mark production observability, tenant authorization, managed backups/PITR, restore drills, release deployment, or production rollback as passed without new implementation and evidence. Local Compose persistence is not a backup. A healthy CI run is not a release approval.

## 4. Rollout plan

- **Deployment mechanism and target:** (must already be approved and configured)
- **Deployment order and service dependencies:**
- **Traffic/exposure progression and hold points:**
- **Pre-deployment checks:**
- **Migration execution owner and separate migration credentials:**
- **Health and user-journey signals to watch:**
- **Observation window and decision checkpoints:**
- **Abort conditions and decision owner:**

If no approved deployment target, access model, budget, and deployment mechanism exist, stop here. Do not improvise a production release from CI or local Compose.

## 5. Rollback or forward-fix plan

Rollback is not automatically safe after a schema migration or external side effect. State the chosen response per service and data change.

- **Trigger and decision authority:**
- **Application/image rollback target (immutable digest):**
- **Migration compatibility:** Can the previous application safely run against the current schema?
- **Data recovery:** Restore, forward-fix, or compensating operation; include the approved recovery point and evidence.
- **External side effects:** Reconciliation/compensation owner and duplicate-effect prevention.
- **Service dependency order and expected downtime:**
- **Known irreversible actions and customer/data impact:**
- **Rollback rehearsal evidence and result:**
- **Post-rollback verification and abort conditions:**

Never reverse a migration or restore a database merely to make a deployment appear rolled back. Use the service owner's reviewed recovery procedure; database recovery does not restore broker state or reverse external-provider effects.

## 6. Approval decision

- **Service owner decision:** Approved / Rejected / Deferred
- **Platform/release owner decision:** Approved / Rejected / Deferred
- **Security/privacy decision (when applicable):**
- **Decision timestamps (UTC) and evidence:**
- **Conditions, exceptions, and expiry:**

Approval must come from the accountable people under the target environment's actual governance. A completed template, PR approval, or green CI status is not itself deployment authorization. Any exception must identify its risk owner, scope, expiry, and compensating controls; legal, security, tenant-isolation, and data-recovery blockers cannot be waived by this template.

## 7. Execution and post-release record

- **Actual start/end times (UTC):**
- **Executor(s) and change reference:**
- **Observed versions and artifact digests:**
- **Migration results:**
- **Health and critical user-journey verification:**
- **Errors, latency, saturation, queue/data signals (where implemented):**
- **Rollback/forward-fix decision and result, if invoked:**
- **Incident reference, if created:**
- **Residual risk and monitoring owner:**
- **Release outcome:** Successful / Rolled back / Forward-fixed / Aborted
- **Follow-up actions:** Description, accountable owner, due date, verification evidence.

## 8. Evidence retention and closure

Store this record and linked evidence in the environment's approved access-controlled change system. Retain only the minimum necessary data; redact credentials, tokens, personal information, and customer content. Link sanitized logs, CI runs, reviews, migration output, dashboards, approvals, and recovery evidence rather than copying sensitive data into this repository.

The release owner closes the record only after the outcome is verified, follow-up work has owners, and incident/security/data-retention obligations are assigned.
