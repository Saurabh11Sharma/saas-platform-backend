# Environments, Configuration, and Deployment

## Environment model

| Environment         | Purpose                                            | Data/secrets                                 | Expected controls                                                     |
| ------------------- | -------------------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------- |
| Local/Codespaces    | Development, unit and disposable integration tests | Synthetic data and local-only credentials    | Reproducible toolchain, Docker Compose, clean teardown                |
| CI                  | Repeatable verification of each commit/PR          | Disposable databases and test credentials    | Read-only permissions, no production secrets, pinned toolchain        |
| Staging (future)    | Production-like release rehearsal                  | Synthetic or protected test data             | Restricted access, telemetry, migrations, rollback drills             |
| Production (future) | Real tenant workloads                              | Classified customer data and managed secrets | Approval, least privilege, backups, SLOs, incident response, rollback |

Only local/Codespaces and CI are implemented. Staging and production are not configured.

## Configuration principles

- Build artifacts are immutable across environments.
- Configuration is provided at runtime, not baked into images.
- Parse and validate required configuration at startup.
- Keep secret values out of logs, exception messages and telemetry.
- Use service-specific identities and least-privilege permissions.
- Separate migration/administrative credentials from runtime credentials.
- Use explicit defaults only for isolated local development; fail closed in deployed environments.
- Record configuration names, meaning, defaults, and sensitivity in service documentation.

## Local and Codespaces

The repository provides a Node 22 Bookworm Codespaces definition, npm 11.6.2 setup, and Docker-in-Docker. See [Codespaces setup](../development/codespaces.md) and [Runbooks](runbooks.md).

The standalone process smoke check starts Identity and therefore needs Identity's PostgreSQL configuration. Start the Compose PostgreSQL service and pass IDENTITY_DB_HOST, IDENTITY_DB_PORT, IDENTITY_DB_NAME, IDENTITY_DB_USER, IDENTITY_DB_PASSWORD, and IDENTITY_DB_SSL. The full Compose smoke test starts all containers and supplies service-to-service database configuration inside the container network.

## CI

The current workflow runs Node 22.12.0 and Node 26; pins npm 11.6.2 and installs from package-lock; runs typecheck, build, tests, format and high-severity audit; verifies PostgreSQL role isolation and Identity repository persistence; runs service readiness and Gateway aggregate smoke; and builds/runs the Docker Compose stack.

Pull-request CI remains read-only and requires no production deployment credentials.

## Container and release principles

- Build one image per deployable service from a reproducible, pinned base/runtime policy.
- Run as a non-root user with minimal production dependencies.
- Expose only required ports and use health checks.
- Set CPU, memory, concurrency and connection-pool budgets.
- Use immutable image digests and record build provenance.
- Deploy services independently only when backward-compatible APIs/events and migrations permit.
- Use progressive rollout where supported; monitor health and key SLIs.
- Maintain a tested rollback or forward-fix strategy.
- Keep infrastructure-as-code and deployment credentials separate from application source.

## Deployment status and gates

No container registry publishing, infrastructure-as-code target, staging environment, production environment, or CD workflow is configured. AWS is a possible target, not a deployment already selected and implemented.

Do not enable production delivery until a target and budget are approved, network/identity/secrets are configured, backup/restore is tested, migration strategy is reviewed, telemetry/alerts and runbooks exist, access approvals are defined, and rollback has been rehearsed.
