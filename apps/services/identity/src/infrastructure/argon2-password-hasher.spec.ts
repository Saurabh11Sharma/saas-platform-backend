import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PasswordHash } from '../domain/password-hash';
import {
  Argon2PasswordHasher,
  InvalidStoredPasswordHashError,
  PasswordHashCapacityError,
  PasswordHashOperationError,
} from './argon2-password-hasher';

function phcHash(
  parameters: string,
  salt = Buffer.alloc(16, 0x11).toString('base64').replace(/=+$/, ''),
  hash = Buffer.alloc(32, 0x22).toString('base64').replace(/=+$/, ''),
): string {
  return `$argon2id$v=19$${parameters}$${salt}$${hash}`;
}

describe('Argon2PasswordHasher', () => {
  it('creates a versioned Argon2id PHC hash with the configured baseline', async () => {
    const hasher = new Argon2PasswordHasher();
    const password = 'correct horse battery staple';

    const passwordHash = await hasher.hash(password);

    assert.match(
      passwordHash.encoded,
      /^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/,
    );
    assert.equal(passwordHash.toString(), '[REDACTED]');
    assert.equal(JSON.stringify(passwordHash), '{}');
  });

  it('uses unique salts and verifies matching and non-matching passwords', async () => {
    const hasher = new Argon2PasswordHasher();
    const password = 'a sufficiently long passphrase';

    const firstHash = await hasher.hash(password);
    const secondHash = await hasher.hash(password);

    assert.notEqual(firstHash.encoded, secondHash.encoded);
    assert.equal(await hasher.verify(firstHash, password), true);
    assert.equal(await hasher.verify(firstHash, 'a different passphrase'), false);
  });

  it('accepts NFC-normalized Unicode input without changing it in Infrastructure', async () => {
    const hasher = new Argon2PasswordHasher();
    const normalizedPassword = 'é'.repeat(15);

    const passwordHash = await hasher.hash(normalizedPassword);

    assert.equal(await hasher.verify(passwordHash, normalizedPassword), true);
    assert.equal(await hasher.verify(passwordHash, 'e\u0301'.repeat(15)), false);
  });

  it('rejects malformed, unsupported, and resource-excessive PHC strings before native verification', async () => {
    const hasher = new Argon2PasswordHasher();
    const validSalt = Buffer.alloc(16, 0x11).toString('base64').replace(/=+$/, '');
    const validHash = Buffer.alloc(32, 0x22).toString('base64').replace(/=+$/, '');
    const shortSalt = Buffer.alloc(8, 0x11).toString('base64').replace(/=+$/, '');
    const shortHash = Buffer.alloc(8, 0x22).toString('base64').replace(/=+$/, '');

    const invalidHashes = [
      '$argon2i$v=19$m=19456,t=2,p=1$' + validSalt + '$' + validHash,
      '$argon2id$v=16$m=19456,t=2,p=1$' + validSalt + '$' + validHash,
      '$argon2id$v=019$m=19456,t=2,p=1$' + validSalt + '$' + validHash,
      phcHash('m=019456,t=2,p=1'),
      phcHash('m=19456,t=2,p=01'),
      phcHash('m=19456,m=19456,t=2,p=1'),
      phcHash('m=19456,t=2'),
      phcHash('t=2,m=19456,p=1'),
      phcHash('m=19456,t=2,p=1,x=1'),
      phcHash('m=999999999999999999999999,t=2,p=1'),
      phcHash('m=1024,t=1,p=1'),
      phcHash('m=19456,t=2,p=1', shortSalt),
      phcHash('m=19456,t=2,p=1', validSalt, shortHash),
      phcHash('m=19456,t=2,p=1', '****', validHash),
      phcHash('m=19456,t=2,p=1') + '\n',
      '$argon2id$'.repeat(40),
    ];

    for (const encoded of invalidHashes) {
      await assert.rejects(
        hasher.verify(PasswordHash.fromEncoded(encoded), 'password'),
        InvalidStoredPasswordHashError,
      );
    }
  });

  it('bounds active and queued native operations under concurrent load', async () => {
    const hasher = new Argon2PasswordHasher();
    const results = await Promise.allSettled(
      Array.from({ length: 11 }, (_, index) => hasher.hash(`concurrency-test-${index}`)),
    );

    const capacityRejections = results.filter(
      (result) =>
        result.status === 'rejected' && result.reason instanceof PasswordHashCapacityError,
    );

    assert.equal(capacityRejections.length, 1);
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 10);
  });

  it('does not include untrusted hash contents in validation errors', async () => {
    const hasher = new Argon2PasswordHasher();
    const sensitiveSentinel = 'private-phc-value-do-not-expose';

    await assert.rejects(
      hasher.verify(PasswordHash.fromEncoded(sensitiveSentinel), 'password'),
      (error: unknown) => {
        assert.ok(error instanceof InvalidStoredPasswordHashError);
        assert.equal(error.message.includes(sensitiveSentinel), false);
        return true;
      },
    );
  });

  it('sanitizes native operational failures instead of treating them as mismatches', async () => {
    const hasher = new Argon2PasswordHasher();
    const passwordHash = PasswordHash.fromEncoded(phcHash('m=19456,t=2,p=1'));

    await assert.rejects(
      hasher.verify(passwordHash, Symbol('private-password') as unknown as string),
      (error: unknown) => {
        assert.ok(error instanceof PasswordHashOperationError);
        assert.equal(error.message, 'Password verification failed');
        assert.equal(error.message.includes('private-password'), false);
        return true;
      },
    );
  });
});
