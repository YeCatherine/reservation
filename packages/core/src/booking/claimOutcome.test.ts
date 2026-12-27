import { describe, expect, it } from 'vitest';
import { afterClaim } from './claimOutcome';

describe('after a claim, including a replayed one', () => {
  it('confirms only a live hold', () => {
    expect(afterClaim('held')).toBe('confirm');
  });
  it('treats a replay of a confirmed booking as booked, without confirming again', () => {
    expect(afterClaim('confirmed')).toBe('already-booked');
  });
  it('does not claim a cancelled or lapsed attempt is held for the client', () => {
    expect(afterClaim('cancelled')).toBe('gone');
    expect(afterClaim('expired')).toBe('gone');
  });
});
