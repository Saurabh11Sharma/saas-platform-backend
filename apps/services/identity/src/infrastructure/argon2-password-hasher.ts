import * as argon2 from 'argon2';
import { PasswordHasher } from '../application/ports/password-hasher';
import { PasswordHash } from '../domain/password-hash';

const ARGON2_VERSION = 0x13;
const ARGON2_MEMORY_COST_KIB = 19_456;
const ARGON2_TIME_COST = 2;
const ARGON2_PARALLELISM = 1;
const ARGON2_HASH_LENGTH_BYTES = 32;
const MAX_PHC_LENGTH = 256;
const MAX_CONCURRENT_ARGON2_OPERATIONS = 2;
const MAX_QUEUED_ARGON2_OPERATIONS = 8;
const ARGON2ID_PHC_PATTERN =
  /^\$argon2id\$v=19\$m=([1-9][0-9]*),t=([1-9][0-9]*),p=([1-9][0-9]*)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

/**
 * These are the OWASP Password Storage Cheat Sheet Argon2id profiles. New
 * hashes always use the 19 MiB / 2-pass baseline above. The other profiles
 * are bounded compatibility profiles for existing hashes during a controlled
 * migration; arbitrary parameter combinations are never accepted.
 */
const ACCEPTED_ARGON2ID_PROFILES = new Set([
  '47104:1:1',
  '19456:2:1',
  '12288:3:1',
  '9216:4:1',
  '7168:5:1',
]);

export class InvalidStoredPasswordHashError extends Error {
  constructor() {
    super('Stored password hash is invalid or unsupported');
    this.name = 'InvalidStoredPasswordHashError';
  }
}

export class PasswordHashOperationError extends Error {
  constructor(operation: 'hashing' | 'verification') {
    super(`Password ${operation} failed`);
    this.name = 'PasswordHashOperationError';
  }
}

export class PasswordHashCapacityError extends Error {
  constructor() {
    super('Password hashing capacity is temporarily exhausted');
    this.name = 'PasswordHashCapacityError';
  }
}

/**
 * A process-wide limiter bounds both active native operations and queued work.
 * Excess requests fail with a sanitized capacity error instead of building an
 * unbounded in-memory queue under sustained load.
 */
class AsyncOperationLimiter {
  private running = 0;
  private readonly waiting: Array<() => void> = [];

  constructor(
    private readonly maximum: number,
    private readonly maximumQueued: number,
  ) {}

  async run<T>(operation: () => Promise<T>): Promise<T> {
    await this.acquire();

    try {
      return await operation();
    } finally {
      this.release();
    }
  }

  private acquire(): Promise<void> {
    if (this.running < this.maximum) {
      this.running += 1;
      return Promise.resolve();
    }

    if (this.waiting.length >= this.maximumQueued) {
      return Promise.reject(new PasswordHashCapacityError());
    }

    return new Promise<void>((resolve) => {
      this.waiting.push(resolve);
    });
  }

  private release(): void {
    const next = this.waiting.shift();

    if (next !== undefined) {
      // Transfer the current slot to the next waiter without reducing running.
      next();
      return;
    }

    this.running -= 1;
  }
}

const argon2Operations = new AsyncOperationLimiter(
  MAX_CONCURRENT_ARGON2_OPERATIONS,
  MAX_QUEUED_ARGON2_OPERATIONS,
);

function invalidStoredHash(): never {
  throw new InvalidStoredPasswordHashError();
}

function decodeCanonicalPhcBase64(value: string): Buffer {
  if (value.length === 0 || value.length % 4 === 1) {
    return invalidStoredHash();
  }

  const decoded = Buffer.from(value, 'base64');
  const canonical = decoded.toString('base64').replace(/=+$/, '');

  if (decoded.length === 0 || canonical !== value) {
    return invalidStoredHash();
  }

  return decoded;
}

/**
 * Validate the complete PHC envelope and its resource profile before the
 * encoded value is handed to the native Argon2 parser.
 */
function validateStoredArgon2idHash(passwordHash: PasswordHash): void {
  const encoded = passwordHash.encoded;

  if (encoded.length === 0 || encoded.length > MAX_PHC_LENGTH) {
    return invalidStoredHash();
  }

  // Enforce the canonical m,t,p parameter order and canonical decimal values.
  const match = ARGON2ID_PHC_PATTERN.exec(encoded);

  // The explicit equality check also rejects a trailing line terminator.
  if (match === null || match[0] !== encoded) {
    return invalidStoredHash();
  }

  const [, memoryText, timeText, parallelismText, saltText, hashText] = match;
  const memoryCost = Number(memoryText);
  const timeCost = Number(timeText);
  const parallelism = Number(parallelismText);

  if (
    !Number.isSafeInteger(memoryCost) ||
    !Number.isSafeInteger(timeCost) ||
    !Number.isSafeInteger(parallelism) ||
    !ACCEPTED_ARGON2ID_PROFILES.has(`${memoryCost}:${timeCost}:${parallelism}`)
  ) {
    return invalidStoredHash();
  }

  const salt = decodeCanonicalPhcBase64(saltText);
  const hash = decodeCanonicalPhcBase64(hashText);

  if (salt.length < 16 || salt.length > 32 || hash.length < 16 || hash.length > 64) {
    return invalidStoredHash();
  }
}

/**
 * Infrastructure adapter for the application-owned PasswordHasher port.
 *
 * PHC parsing and native-library details remain outside Domain and Application.
 * Application use cases are responsible for NFC normalization before calling
 * either operation; this adapter deliberately does not rewrite passwords.
 */
export class Argon2PasswordHasher implements PasswordHasher {
  async hash(normalizedPlainTextPassword: string): Promise<PasswordHash> {
    try {
      const encoded = await argon2Operations.run(() =>
        argon2.hash(normalizedPlainTextPassword, {
          type: argon2.argon2id,
          version: ARGON2_VERSION,
          memoryCost: ARGON2_MEMORY_COST_KIB,
          timeCost: ARGON2_TIME_COST,
          parallelism: ARGON2_PARALLELISM,
          hashLength: ARGON2_HASH_LENGTH_BYTES,
        }),
      );

      return PasswordHash.fromEncoded(encoded);
    } catch (error) {
      if (error instanceof PasswordHashCapacityError) {
        throw error;
      }
      // Do not retain native errors as causes: they may contain input details.
      throw new PasswordHashOperationError('hashing');
    }
  }

  async verify(
    passwordHash: PasswordHash,
    normalizedPlainTextPassword: string,
  ): Promise<boolean> {
    validateStoredArgon2idHash(passwordHash);

    try {
      return await argon2Operations.run(() =>
        argon2.verify(passwordHash.encoded, normalizedPlainTextPassword),
      );
    } catch (error) {
      if (error instanceof PasswordHashCapacityError) {
        throw error;
      }
      // A native/runtime failure is not a normal password mismatch.
      throw new PasswordHashOperationError('verification');
    }
  }
}
