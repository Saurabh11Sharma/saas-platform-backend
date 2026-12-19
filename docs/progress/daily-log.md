# Daily Engineering Log

## 2026-11-13 — Morning feature increment (08:30 IST)

- **Focus:** Establish the first Identity-domain input invariant for email addresses.
- **Implemented:** Added an immutable `EmailAddress` value object that trims and lowercases addresses, validates common ASCII dot-atom local parts and DNS domain labels, enforces length limits, compares normalized values, and raises a generic domain error without echoing the supplied address.
- **Files changed:**
  - `apps/services/identity/src/domain/email-address.ts`
  - `apps/services/identity/src/domain/email-address.spec.ts`
  - `apps/services/identity/package.json`
- **Code commits:**
  - `39a0e39048f15f094937e0d41f923e8c201b85ea` — add the value object
  - `d96c91740b8ccc996795223142e5fa31dda3ce46` — add focused domain tests
  - `be904c19717a32298139cf140c7328c8467d8522` — add the Identity test script
- **Validation:** Not executed in this run. The GitHub integration used here can read and commit repository files but does not provide a shell to install dependencies or run the test/typecheck commands. Added test command: `npm run test --workspace=@saas/identity-service`.
- **Blockers / unverified:** Test and TypeScript results remain unverified. This is a domain primitive only; registration, password hashing, persistence, and an HTTP registration endpoint remain future work. The accepted syntax is intentionally a practical ASCII subset, not full RFC 5322 support.

## 2026-11-13 — Service and API increment (11:30 IST)

- **Focus:** Harden the API Gateway's platform-health aggregation boundary without moving domain logic into the gateway.
- **Implemented:** The gateway still checks each independently deployable service's versioned readiness endpoint with a 1.5-second timeout, but its public aggregate response now returns only each service's name and availability status. Internal service base URLs are no longer exposed. Non-success HTTP responses and network/timeout failures are reported as unavailable, and the aggregate status becomes degraded when any service is unavailable.
- **Files changed:**
  - `apps/gateway/src/platform-health.controller.ts`
  - `apps/gateway/src/platform-health.controller.spec.ts`
  - `apps/gateway/package.json`
- **Code commits:**
  - `4d59ab667ddf18c0d4fb83746567927a3fb81330` — remove internal URLs from the aggregate health response
  - `7dde8ce5419996b5652e56f928c16d5256606c9b` — add focused health aggregation contract tests
  - `6f28b5678fdeccc8964f1ac8bb97e33102782e66` — add the gateway test script
- **Validation:** Added Node.js test-runner coverage for all-healthy services, non-success responses, network failures, readiness paths, and response URL redaction. Not executed in this run because the GitHub integration provides repository read/write operations but no shell for dependency installation or test execution. Run with `npm run test --workspace=@saas/gateway`.
- **Blockers / unverified:** Test and TypeScript results remain unverified until the repository is run locally or in CI. No live service calls or deployments were performed.

## 2026-11-13 — CI baseline and runtime verification

- **Focus:** Establish a reproducible GitHub Actions quality gate for the implemented backend applications.
- **Implemented:** Added the root test and service-smoke scripts, a GitHub Actions workflow for Node.js 22.12.0 and Node.js 26, a committed npm lockfile, npm lockfile-keyed caching, high-severity dependency auditing, and a runtime smoke test that starts Identity, Tenant, Project, Billing, and the API Gateway. The smoke test verifies each readiness endpoint and confirms the gateway reports the four implemented services healthy without exposing internal service URLs. Added `docs/ci-cd.md` and updated README development commands and roadmap status.
- **Files / workflow paths:** `.github/workflows/ci.yml`, `package-lock.json`, `package.json`, `scripts/ci/smoke-services.mjs`, `docs/ci-cd.md`, `README.md`, plus the 26 existing files normalized by Prettier.
- **Key commits:**
  - `e11420c0d4b0812757c0602bbd6dddd1a9fb585d` — add backend service startup smoke check
  - `778f43b5790f1734aa48c0ee9155f2d5aa3b3728` — configure explicit local downstream URLs for the gateway smoke check
  - `d7e8427de984ce6192b7ee4d983fdfd8085bc246` — add root test and smoke scripts
  - `f96b22a872a9de1072e2dee0dab578946bd8511c` — add the initial Node matrix CI workflow
  - `eebe6d6a88d724a6d5a7dee17cea77092d965e97` — normalize formatting and commit the npm lockfile
  - `9b44952508add6da6966c2a45f9474fb413c7b91` — merge the final CI/documentation pull request
- **Validation:** Permanent CI pull-request run [#6](https://github.com/Saurabh11Sharma/saas-platform-backend/actions/runs/43409726848) passed on both Node versions. Main push run [#7](https://github.com/Saurabh11Sharma/saas-platform-backend/actions/runs/43409847338) also passed on both matrix jobs. Each job successfully installed with `npm ci`, type-checked, compiled, ran 7 tests (2 Gateway and 5 Identity), passed Prettier, and passed `npm audit --audit-level=high` with 0 vulnerabilities. Both jobs started all five applications and passed readiness checks; the gateway aggregate reported Identity, Tenant, Project, and Billing healthy. The main push run's two jobs and every step completed successfully.
- **Coverage boundaries:** The runnable workspaces currently include the Gateway and four backend services. The planned Web, Notification, and Audit workspaces are not yet runnable package implementations. The smoke check does not replace database/message-broker integration tests, browser e2e tests, or Testcontainers coverage.
- **CD / blockers:** No deployment workflow was created because verified per-service container packaging and a deployment target are not yet present. Branch-protection settings could not be inspected or changed through the connected GitHub integration (the read endpoint returned HTTP 403); required status checks may still need to be configured by a repository administrator. Do not describe deployment or branch-protection enforcement as enabled.
- **Next priority:** Add verified Docker packaging and local compose orchestration for the currently runnable services, then design a separately protected deployment workflow only after an actual target, environment configuration, health/rollback behavior, and least-privilege credentials are defined.
- **Review note:** The original README content was restored after an intermediate formatting issue. Do not claim unverified work or CI status.

## 2026-12-19 — Evening security-policy and quality review

- **Review scope:** Rechecked current main, Issue #22, open PRs, branches, the shared PR diff, reviews, review threads, contributor guidance, wiki navigation, roadmap, and the latest daily-log handoff. Main is `878f8ad5a24c0c7a2a1e901d5fe2923ff9aef60b`. PR #36 is the sole open shared PR, based on that main SHA; it remains draft and was not merged.
- **Shared PR:** PR #36 adds `SECURITY.md`, links the disclosure route from `CONTRIBUTING.md` and wiki navigation, and records the midday handoff. The policy appropriately directs reporters to GitHub private vulnerability reporting only if enabled, prohibits public disclosure of technical details, limits testing to authorized environments, and does not promise a staffed response team or response-time SLA.
- **Exact-head CI diagnosis:** PR workflow [#237](https://github.com/Saurabh11Sharma/saas-platform-backend/actions/runs/50455168316) ran on initial PR head `0ae22cc072ccb4b117047864402f3edcca3d0327`. Both Node jobs completed locked dependency installation, workspace type-check, compilation, configured tests, Identity PostgreSQL role-isolation, and Identity repository integration successfully, then failed at `npm run format:check` because Prettier flagged `CONTRIBUTING.md` and `docs/wiki/README.md`. The Docker Compose build/runtime job passed. No test, type-check, database integration, or container failure was reported.
- **Evening corrections:** Added the missing final newline to `CONTRIBUTING.md` in commit `b1b39785626709ea69c0b6a6c2276470d54f4a7f`. Simplified the security row in the wiki navigation table and moved the `SECURITY.md` link into related documentation in commit `e2264c2bf4a93a1feb333fc97c7bcfb241a3335c`. The current PR head is `e2264c2bf4a93a1feb333fc97c7bcfb241a3335c`.
- **Validation:** Changes were made through the GitHub integration. No local formatter, Markdown/link checker, tests, build, database, or container commands were executed; no tests were authored. At final inspection, no workflow run was discoverable for the corrected exact head and its combined commit status contained no checks. Run #237 validates only the earlier head and must not be treated as validation of the corrections. The corrected head therefore has missing/unverifiable exact-head CI evidence.
- **Slot attribution:** The midday vulnerability-reporting work is recorded above and is present in PR #36; repository evidence does not independently establish the exact slot execution timing. No separate morning handoff or morning-attributable commit was found in the current day's log; morning execution is unverifiable. Evening work is evidenced by the two formatting-correction commits and this entry.
- **Architecture and security:** Documentation only. No repository security setting was changed, and GitHub private vulnerability reporting availability was not verified. The policy does not establish a confirmed secure contact route, staffed triage, on-call coverage, or an SLA. No application behavior, dependency, credential, production environment, or deployment configuration changed.
- **Handoff:** Keep PR #36 open. Verify why the corrected head has no discoverable workflow run, then obtain all three required checks on the exact current SHA. Do not merge while the PR remains draft or checks are missing. Issue #22 remains open; do not claim the documentation programme or production readiness complete.
