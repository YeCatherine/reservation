import { describe, expect, it } from 'vitest';
import type { api } from './api';
import { bookSlot } from './bookSlot';

const body = { slotId: 's1', idempotencyKey: 'attempt-1' };

/** Answers each POST in turn: a status, and a reservation when it is 2xx. */
function answering(...answers: { status: number; reservation?: string }[]) {
  const calls: string[] = [];
  const client = {
    POST: async (path: string) => {
      const { status, reservation } = answers[calls.length];
      calls.push(path);
      return {
        response: { status },
        data: reservation ? { id: 'r1', status: reservation } : undefined,
      };
    },
  } as unknown as Pick<typeof api, 'POST'>;
  return { client, calls };
}

describe('booking a time in the native app', () => {
  it('is booked once the hold is confirmed', async () => {
    const { client, calls } = answering(
      { status: 201, reservation: 'held' },
      { status: 200, reservation: 'confirmed' }
    );
    expect((await bookSlot(client, body)).kind).toBe('booked');
    expect(calls).toHaveLength(2);
  });

  it('is not booked when the hold ran out before the confirmation', async () => {
    const { client } = answering(
      { status: 201, reservation: 'held' },
      { status: 409 }
    );
    expect(await bookSlot(client, body)).toEqual({ kind: 'gone' });
  });

  it('is not booked when the confirmation fails', async () => {
    const { client } = answering(
      { status: 201, reservation: 'held' },
      { status: 500 }
    );
    expect(await bookSlot(client, body)).toEqual({ kind: 'unconfirmed' });
  });

  it('does not confirm a replayed attempt that is already settled', async () => {
    const booked = answering({ status: 200, reservation: 'confirmed' });
    expect((await bookSlot(booked.client, body)).kind).toBe('booked');
    const lapsed = answering({ status: 200, reservation: 'expired' });
    expect(await bookSlot(lapsed.client, body)).toEqual({ kind: 'gone' });
  });

  it('says why a time could not be claimed', async () => {
    const { client } = answering({ status: 409 });
    expect(await bookSlot(client, body)).toEqual({
      kind: 'refused',
      status: 409,
    });
  });
});
