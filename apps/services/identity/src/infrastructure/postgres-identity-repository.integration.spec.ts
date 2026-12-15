import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, it } from 'node:test';
import postgres = require('postgres');
import { NewIdentity } from '../application/ports/identity-repository';
import { EmailAddress } from '../domain/email-address';
import { IdentityEmailAlreadyRegisteredError } from '../domain/identity';
import { PasswordHash } from '../domain/password-hash';
import { createIdentityPostgresClient } from './postgres-client';
import { PostgresIdentityRepository } from './postgres-identity-repository';

const sql: postgres.Sql = createIdentityPostgresClient();
const repository = new PostgresIdentityRepository(sql);

after(async () => {
  await sql.end({ timeout: 5 });
});

it('persists an Identity and maps concurrent normalized-email conflicts', async () => {
  const email = EmailAddress.create(`identity-${randomUUID()}@example.test`);
  const concurrentEmail = EmailAddress.create(`race-${randomUUID()}@example.test`);
  const passwordHash = PasswordHash.fromEncoded('$test$integration-only-hash');
  const input: NewIdentity = { email, passwordHash };
  const concurrentInput: NewIdentity = { email: concurrentEmail, passwordHash };

  try {
    const persisted = await repository.create(input);
    assert.match(persisted.id, /^[0-9a-f-]{36}$/i);
    assert.equal(persisted.email.value, email.value);
    assert.match(persisted.createdAt, /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(JSON.stringify(persisted).includes(passwordHash.encoded), false);

    const outcomes = await Promise.allSettled([
      repository.create(concurrentInput),
      repository.create(concurrentInput),
    ]);
    assert.equal(outcomes.filter((outcome) => outcome.status === 'fulfilled').length, 1);
    assert.equal(outcomes.filter((outcome) => outcome.status === 'rejected').length, 1);

    const rejection = outcomes.find((outcome) => outcome.status === 'rejected');
    assert.ok(rejection && rejection.status === 'rejected');
    assert.ok(rejection.reason instanceof IdentityEmailAlreadyRegisteredError);
  } finally {
    await sql`DELETE FROM identity.identities WHERE email = ${email.value}`;
    await sql`DELETE FROM identity.identities WHERE email = ${concurrentEmail.value}`;
  }
});
