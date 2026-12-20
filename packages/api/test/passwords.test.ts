import { describe, expect, it } from 'vitest';
import {
  decoyHash,
  hashPassword,
  needsRehash,
  verifyPassword,
} from '../src/http/passwords';

describe('password hashes', () => {
  it('verifies the right password and refuses others', async () => {
    const hash = await hashPassword('correct horse battery');
    expect(hash).toMatch(/^scrypt\$32768\$8\$1\$[\w-]{22}\$[\w-]{43}$/);
    expect(await verifyPassword('correct horse battery', hash)).toBe(true);
    expect(await verifyPassword('correct horse batter', hash)).toBe(false);
    expect(await verifyPassword('', hash)).toBe(false);
  });

  it('salts every hash', async () => {
    const [a, b] = await Promise.all([
      hashPassword('same'),
      hashPassword('same'),
    ]);
    expect(a).not.toBe(b);
  });

  it('treats composed and decomposed accents as the same password', async () => {
    const composed = 'caf' + String.fromCodePoint(0xe9) + '-password';
    const decomposed = 'cafe' + String.fromCodePoint(0x301) + '-password';
    expect(composed).not.toBe(decomposed);
    const hash = await hashPassword(composed);
    expect(await verifyPassword(decomposed, hash)).toBe(true);
  });

  it('refuses malformed and tampered hashes instead of throwing', async () => {
    const hash = await hashPassword('pw-pw-pw-pw-pw');
    for (const bad of [
      '',
      'plain',
      'bcrypt$1$2$3$4$5',
      hash.replace('32768', '99999999'),
      hash.slice(0, -10),
    ])
      expect(await verifyPassword('pw-pw-pw-pw-pw', bad)).toBe(false);
  });

  it('asks for a new hash when the cost settings change', async () => {
    const hash = await hashPassword('x');
    expect(needsRehash(hash)).toBe(false);
    expect(needsRehash(hash.replace('$32768$', '$16384$'))).toBe(true);
  });

  it('the decoy matches no password', async () => {
    expect(await verifyPassword('', await decoyHash())).toBe(false);
  });
});
