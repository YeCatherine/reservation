import { afterClaim } from '@reservation/core/booking';
import type { api, Reservation } from './api';

export type BookResult =
  | { kind: 'booked'; reservation: Reservation }
  /** The time was not claimed: taken, started or gone. */
  | { kind: 'refused'; status: number }
  /** This attempt's hold was cancelled or ran out. */
  | { kind: 'gone' }
  /** Held for the client, but the confirmation failed: try again. */
  | { kind: 'unconfirmed' };

/** Claims a time and confirms it. A retry with the same key books once. */
export async function bookSlot(
  client: Pick<typeof api, 'POST'>,
  body: { slotId: string; idempotencyKey: string },
  headers?: { traceparent: string }
): Promise<BookResult> {
  const held = await client.POST('/reservations', { body, headers });
  if (!held.data) return { kind: 'refused', status: held.response.status };
  // A retry returns the original reservation, which may be booked or gone.
  const next = afterClaim(held.data.status);
  if (next === 'gone') return { kind: 'gone' };
  if (next === 'already-booked')
    return { kind: 'booked', reservation: held.data };
  const confirmed = await client.POST('/reservations/{reservationId}/confirm', {
    params: { path: { reservationId: held.data.id } },
    headers,
  });
  if (confirmed.data) return { kind: 'booked', reservation: confirmed.data };
  return { kind: confirmed.response.status === 409 ? 'gone' : 'unconfirmed' };
}
