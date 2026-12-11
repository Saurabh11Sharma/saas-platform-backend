import { PasswordHash } from '../../domain/password-hash';

/**
 * Outbound password-hashing port.
 *
 * Application use cases supply NFC-normalized passwords for both operations.
 * Implementations must process the complete input without trimming or
 * truncation, use a vetted adaptive algorithm, and encode a unique salt plus
 * algorithm/version parameters with each hash. Plaintext passwords and
 * encoded hashes must never be logged.
 */
export interface PasswordHasher {
  hash(normalizedPlainTextPassword: string): Promise<PasswordHash>;
  verify(passwordHash: PasswordHash, normalizedPlainTextPassword: string): Promise<boolean>;
}
