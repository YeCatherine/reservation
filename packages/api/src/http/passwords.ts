/**
 * Password hashes with scrypt (node:crypto, no native dependency).
 *
 * Stored as scrypt$N$r$p$salt$key so the cost can be raised later: a hash
 * made with older parameters still verifies, and needsRehash tells the
 * caller to store a new one after a successful sign-in.
 */
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

/** 2^15 rounds, 8-byte blocks: ~32 MiB and tens of ms per check. */
export const SCRYPT = { N: 2 ** 15, r: 8, p: 1, keyLength: 32 } as const;
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

const derive = (
  password: string,
  salt: Buffer,
  N: number,
  r: number,
  p: number,
  keyLength: number
) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password.normalize('NFKC'),
      salt,
      keyLength,
      { N, r, p, maxmem: 128 * N * r * 2 },
      (error, key) => (error ? reject(error) : resolve(key))
    )
  );

export async function hashPassword(
  password: string,
  salt = randomBytes(16)
): Promise<string> {
  const { N, r, p, keyLength } = SCRYPT;
  const key = await derive(password, salt, N, r, p, keyLength);
  return [
    'scrypt',
    N,
    r,
    p,
    salt.toString('base64url'),
    key.toString('base64url'),
  ].join('$');
}

/** True only for a well-formed hash of this password. */
export async function verifyPassword(
  password: string,
  stored: string
): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  if (![N, r, p].every(Number.isSafeInteger) || N > 2 ** 20) return false;
  const salt = Buffer.from(parts[4], 'base64url');
  const expected = Buffer.from(parts[5], 'base64url');
  // scrypt's shorter output is a prefix of its longer one, so a stored key
  // cut short would still verify: accept only the full key length.
  if (salt.length < 16 || expected.length !== SCRYPT.keyLength) return false;
  const key = await derive(password, salt, N, r, p, SCRYPT.keyLength);
  return timingSafeEqual(key, expected);
}

export function needsRehash(stored: string): boolean {
  const [, N, r, p] = stored.split('$').map(Number);
  return N !== SCRYPT.N || r !== SCRYPT.r || p !== SCRYPT.p;
}

/**
 * A hash nobody's password matches. Checking against it for an unknown
 * handle costs the same scrypt as a real check, so the response time does
 * not tell which handles have accounts.
 */
let decoy: Promise<string> | undefined;
export const decoyHash = () =>
  (decoy ??= hashPassword(randomBytes(32).toString('base64url')));
