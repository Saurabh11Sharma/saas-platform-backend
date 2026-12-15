# Project Management and Delivery

## Delivery model

Work in small, demonstrable vertical slices. A slice should deliver a coherent business outcome across domain, application, adapters, contracts, tests, documentation and operations as appropriate. Avoid broad infrastructure scaffolding without a specific consuming use case.

## Work item lifecycle

1. **Discover:** write the user/business problem, current behavior, evidence, and affected stakeholders.
2. **Define:** establish bounded context, non-goals, acceptance criteria, security/privacy requirements, data ownership and measurable outcomes.
3. **Design:** inspect current code/docs, identify ports/adapters and external contracts, review alternatives, create ADR for material decisions.
4. **Plan:** split into small reviewable tasks with dependency order, test strategy, operational impact and rollback.
5. **Implement:** keep scope focused, add tests with code, update migrations and documentation together.
6. **Verify:** run local checks and provider integration tests; obtain exact-head required CI green.
7. **Review:** inspect diff, dependency graph, secrets, tenant authorization, compatibility, observability and documentation.
8. **Release:** merge through the agreed PR process; deployment remains a separate gated operation.
9. **Learn:** update roadmap/daily log, capture incidents and revise standards when evidence requires it.

## Definition of Ready

A work item is ready when the problem and user outcome are clear; scope and non-goals are explicit; owning service/bounded context is identified; acceptance criteria are observable/testable; dependencies and data/API/event changes are known; security, privacy, tenancy and abuse concerns are considered; test/CI evidence plan is defined; and operational, migration and rollback impacts are understood.

## Definition of Done

A work item is done only when implementation meets acceptance criteria; domain/application dependency rules are preserved; applicable tests pass; migration and backward compatibility are verified; configuration and secrets handling are documented; logs/metrics/traces/alerts/runbooks are updated when relevant; README/handbook/ADR/roadmap are accurate; exact PR head passes required CI; and unresolved risks/limitations are recorded.

A merged PR is not automatically a completed product milestone if acceptance criteria are only partially met.

## Branches and pull requests

- Branch from an up-to-date main for each independent change.
- Use short-lived descriptive branch names and focused commits.
- Never commit directly to main.
- Keep one logical purpose per PR and avoid combining unrelated features.
- PR descriptions state problem, scope, design, tests/evidence, migrations/contracts, security, operations and rollback.
- Keep CI required checks intact. Do not bypass or weaken them to merge.
- Rebase/update only through safe, reviewed operations; never force-push or rewrite shared branch history without a separately approved recovery plan.
- Delete a merged topic branch when no longer needed, unless intentionally retained for an active workflow.
- Link issue, ADR, docs and related PRs.

## Engineering governance

- ADRs record durable architecture decisions and alternatives.
- The roadmap records status and acceptance criteria, not aspiration-only checkboxes.
- The daily log is chronological and evidence-based.
- The wiki is a navigation and operating guide; focused architecture/CI/service docs remain technical sources of detail.
- Material documentation changes require review and CI formatting checks.

## Priority and planning

Prioritize work by user value, security risk, dependency unblock, architectural risk reduction, and operational learning. Avoid starting dependent slices in parallel. Track blockers and decisions explicitly.

For every milestone, state outcome and user journey; included/excluded capabilities; owning services; measurable acceptance criteria; delivery dependencies; tests and operational evidence; risks and rollback; and release readiness.

## Project health indicators

Track acceptance criteria met versus planned, escaped defects and recurrence, CI pass rate/time to feedback, dependency/security findings and age, migration/rollback evidence, operational readiness, unresolved critical/high risks, critical-behavior test coverage, and documentation freshness/ownership.

Do not equate commit volume or number of services with product progress.
