/**
 * What to do after POST /reservations answered with a reservation. A retried
 * request (same idempotency key) returns the original reservation, whatever
 * happened to it since: it may already be confirmed, or cancelled, or its
 * hold may have run out. Only a live hold should be confirmed.
 */
export type NextStep = 'confirm' | 'already-booked' | 'gone';

export function afterClaim(status: string): NextStep {
  switch (status) {
    case 'held':
      return 'confirm';
    case 'confirmed':
      return 'already-booked';
    default:
      return 'gone';
  }
}
