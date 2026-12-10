# Identity PostgreSQL persistence

Identity owns the `identity_db` database and the `identity` schema. The
runtime process connects only as the dedicated `identity_app` role. Schema
ownership and migrations remain separate from the runtime login.

## Local configuration

Copy `.env.example` to `.env` and set a private local value for
`IDENTITY_DB_PASSWORD`. Compose defaults are for local development only.
The Identity process reads `IDENTITY_DB_HOST`, `IDENTITY_DB_PORT`,
`IDENTITY_DB_NAME`, `IDENTITY_DB_USER`, `IDENTITY_DB_PASSWORD`, and
`IDENTITY_DB_SSL`; it does not receive the PostgreSQL bootstrap credentials.

Start the stack with `docker compose up --detach --build --wait`.

Apply the versioned migration using the PostgreSQL bootstrap account (or an
equivalent migration principal allowed to `SET ROLE identity_owner`):

`docker compose exec -T postgres sh -eu -c 'psql --no-psqlrc --username "$POSTGRES_USER" --dbname identity_db --set=ON_ERROR_STOP=1 --file /migrations/identity/001_create_identities.sql'`

The migration is transactional and records its version in
`identity.schema_migrations`. Re-running the same migration is safe. Runtime
application code does not execute DDL and the `identity_app` role cannot
create schema objects.

## Repository guarantees

- A single parameterized INSERT creates the aggregate and returns its database-generated UUID and timestamp.
- The database enforces canonical lowercase/trimmed email values and a unique constraint on the normalized email.
- The adapter maps only SQLSTATE `23505` from `identity.identities_email_unique` to `IdentityEmailAlreadyRegisteredError`; other database failures propagate unchanged.
- There is no read-before-write check, so concurrent duplicate registrations are serialized by PostgreSQL's unique constraint.
- Password hashes are persisted; plaintext passwords are not accepted by this repository port or written to logs.
- Identity readiness checks database connectivity. Liveness remains independent of PostgreSQL availability.

## Verification

The Node CI jobs start PostgreSQL, apply the migration, and run the compiled
repository integration test against the real database. The Compose CI job runs
the same migration and test inside the Identity container. Coverage includes
persistence, database-generated fields, hash redaction, and concurrent
duplicate-email handling. The existing PostgreSQL role-isolation smoke remains
a separate least-privilege check.

Registration is not exposed over HTTP by this change. A vetted adaptive
password hasher, compromised-password screening, request validation,
rate-limiting, and the full account lifecycle remain required before adding a
public registration endpoint.
