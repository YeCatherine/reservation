import { describe, expect, it } from 'vitest';
import { signInError } from '../src/client';

describe('signInError', () => {
  it('names the problem for each answer', () => {
    expect(signInError('sign-in', 401, null)).toBe('Wrong handle or password.');
    expect(signInError('register', 409, null)).toMatch(/handle is taken/);
    expect(signInError('register', 400, null)).toMatch(
      /at least 12 characters/
    );
    expect(signInError('sign-in', undefined, null)).toMatch(
      /cannot be reached/
    );
  });

  it('turns Retry-After into whole minutes, rounding up', () => {
    expect(signInError('sign-in', 429, '900')).toBe(
      'Too many wrong passwords. Try again in 15 minutes.'
    );
    expect(signInError('sign-in', 429, '61')).toMatch(/in 2 minutes/);
    expect(signInError('sign-in', 429, '5')).toMatch(/in 1 minute\.$/);
    expect(signInError('sign-in', 429, null)).toMatch(/in 1 minute\.$/);
  });
});
