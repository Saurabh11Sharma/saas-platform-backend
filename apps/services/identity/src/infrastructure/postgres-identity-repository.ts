import postgres = require('postgres');
import { Identity, IdentityEmailAlreadyRegisteredError } from '../domain/identity';
import { IdentityRepository, NewIdentity } from '../application/ports/identity-repository';

interface PersistedIdentityRow {
  readonly id: string;
  readonly email: string;
  readonly created_at: Date;
}

function isIdentityEmailUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const databaseError = error as Record<string, unknown>;
  return (
    databaseError.code === '23505' &&
    databaseError.schema_name === 'identity' &&
    databaseError.table_name === 'identities' &&
    databaseError.constraint_name === 'identities_email_unique'
  );
}

/** PostgreSQL adapter for the Identity-owned persistence port. */
export class PostgresIdentityRepository implements IdentityRepository {
  constructor(private readonly sql: postgres.Sql) {}

  async create(input: NewIdentity): Promise<Identity> {
    try {
      const rows = await this.sql<PersistedIdentityRow[]>`
        INSERT INTO identity.identities (email, password_hash)
        VALUES (${input.email.value}, ${input.passwordHash.encoded})
        RETURNING id::text AS id, email, created_at
      `;
      const row = rows[0];

      if (
        row === undefined ||
        typeof row.id !== 'string' ||
        row.email !== input.email.value ||
        !(row.created_at instanceof Date)
      ) {
        throw new Error('Identity persistence returned an invalid row');
      }

      return Identity.reconstitute({
        id: row.id,
        email: input.email,
        passwordHash: input.passwordHash,
        createdAt: row.created_at,
      });
    } catch (error) {
      if (isIdentityEmailUniqueViolation(error)) {
        throw new IdentityEmailAlreadyRegisteredError();
      }
      throw error;
    }
  }
}
