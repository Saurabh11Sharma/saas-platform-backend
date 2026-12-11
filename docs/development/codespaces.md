# GitHub Codespaces

This repository includes a development-container definition for a reproducible cloud development environment. It provides the Node.js 22 Bookworm toolchain, pins npm to the repository's declared version, installs the committed dependency graph, and enables Docker Engine and Docker Compose for the integration and container checks.

## Create the environment

1. Open the repository on GitHub: [SaaS Platform Backend](https://github.com/Saurabh11Sharma/saas-platform-backend).
2. To create a Codespace for a branch, select **Code**, open the **Codespaces** tab, and choose **Create codespace on BRANCH-NAME**.
3. To create a Codespace for an unmerged pull request, open the pull request, select **Code** on the right-hand side, open the **Codespaces** tab, and click the plus button. GitHub creates the Codespace from the pull request's head branch. See [GitHub's guide to using Codespaces for pull requests](https://docs.github.com/en/codespaces/developing-in-a-codespace/using-github-codespaces-for-pull-requests).
4. Wait for the development-container setup to finish. The post-create script installs npm 11.6.2 and runs `npm ci`; the post-start script waits for Docker Engine and confirms Docker Compose is available.

The Docker-in-Docker v4 feature owns the persistent `/var/lib/docker` and `/var/lib/containerd` volume mounts required by this environment. Do not add manual mounts for either path; the feature configures its own Codespaces-compatible storage.

The repository integration itself cannot create a Codespace through the GitHub API connection. A repository owner or collaborator must initiate the Codespace from GitHub's interface. Codespaces availability, included compute, storage, and billing depend on the GitHub account and organization policy.

## Verify the environment

Run these commands in the Codespace terminal:

```bash
node --version
npm --version
docker info
docker compose version
```

The npm version must be `11.6.2`. The Node image follows the maintained Node 22 Bookworm line; the repository's CI remains authoritative for the exact Node 22.12.0 minimum and Node 26 compatibility.

## Run the repository checks

Install dependencies and run the host-level checks:

```bash
npm ci --no-audit --no-fund
npm run typecheck
npm run build
npm test
npm run format:check
npm audit --audit-level=high
```

Identity connects to its service-owned PostgreSQL database during startup. Start PostgreSQL before running the standalone service readiness smoke test, and pass the same local connection settings used by Compose:

```bash
docker compose up --detach --wait --wait-timeout 120 postgres

IDENTITY_DB_HOST=127.0.0.1 \
IDENTITY_DB_PORT=5432 \
IDENTITY_DB_NAME=identity_db \
IDENTITY_DB_USER=identity_app \
IDENTITY_DB_PASSWORD=change_me_for_local_development \
IDENTITY_DB_SSL=false \
npm run smoke:services

docker compose down
```

The standalone smoke test starts Identity, Tenant, Project, Billing, and the API Gateway as host processes. The database container is required by Identity; the other service processes are started independently. The `docker compose down` command stops the temporary database container but retains its named volume.

Then validate the full container stack and database boundaries:

```bash
docker compose config --quiet
docker compose up --detach --build --wait --wait-timeout 240
bash scripts/ci/smoke-postgres-identity-isolation.sh
bash scripts/ci/smoke-postgres-identity-repository.sh
npm run smoke:compose
docker compose down
```

The Compose build is important for native dependencies: it validates the service image built from the repository's Bookworm-based Node container, rather than relying only on packages installed in the Codespace host container. Use `docker compose down --volumes` only when intentionally discarding local database data.

## Identity password-hashing work

Issue [#21](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/21) requires a real npm-generated lockfile update, dependency audit, native Argon2id runtime checks, and the complete CI matrix. Continue the implementation on its feature branch. Do not merge directly to `main`, weaken the Argon2id work parameters, hand-edit `package-lock.json`, or treat a successful host-only install as proof that the service container works.

The CI workflow still runs on GitHub-hosted runners and remains the final authority for Node 22.12.0, Node 26, and Docker Compose checks.
