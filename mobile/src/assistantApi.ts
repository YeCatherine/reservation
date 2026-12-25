/**
 * The assistant's reads and writes against the API. Each takes the
 * traceparent the shared assistant (packages/core/src/assistant/traced.ts)
 * hands it, so one turn, reads and write included, is one trace.
 */
import type {
  Action,
  FreeSlot,
  Port,
  Provider,
  WriteOutcome,
} from '@reservation/core/assistant';
import { api } from './api';
import { dayjs } from './time';

/** The W3C header for a request, when the call belongs to a trace. */
const traceHeaders = (traceparent?: string) =>
  traceparent ? { traceparent } : undefined;

const newKey = () =>
  globalThis.crypto?.randomUUID?.() ??
  'm-' + Date.now() + '-' + Math.random().toString(36).slice(2);

export function assistantPort(providers: Provider[], zone: string): Port {
  return {
    providers,
    slots: async (providerId, date, traceparent) => {
      const from = dayjs.tz(date, zone);
      const { data } = await api.GET('/providers/{providerId}/slots', {
        params: {
          path: { providerId },
          query: {
            from: from.toISOString(),
            to: from.add(1, 'day').toISOString(),
          },
        },
        headers: traceHeaders(traceparent),
      });
      return (data ?? []) as FreeSlot[];
    },
    bookings: async (traceparent) =>
      ((await api.GET('/reservations', { headers: traceHeaders(traceparent) }))
        .data ?? []) as never,
  };
}

/** The confirmed write; every request carries the write span's traceparent. */
export async function writeAction(
  action: Action,
  traceparent: string
): Promise<{ outcome: WriteOutcome; text: string }> {
  const headers = traceHeaders(traceparent);
  if (action.type === 'book') {
    const held = await api.POST('/reservations', {
      body: { slotId: action.slot.id, idempotencyKey: newKey() },
      headers,
    });
    const ok =
      held.data &&
      (held.data.status === 'confirmed' ||
        (
          await api.POST('/reservations/{reservationId}/confirm', {
            params: { path: { reservationId: held.data.id } },
            headers,
          })
        ).data);
    return ok
      ? { outcome: 'done', text: 'Done: booked.' }
      : {
          outcome: 'refused',
          text: 'That time was just taken. Nothing was booked.',
        };
  }
  if (action.type === 'cancel') {
    const res = await api.POST('/reservations/{reservationId}/cancel', {
      params: { path: { reservationId: action.booking.id } },
      headers,
    });
    return res.data
      ? { outcome: 'done', text: 'Done: cancelled.' }
      : {
          outcome: 'refused',
          text: 'It could not be cancelled. Nothing changed.',
        };
  }
  const res = await api.POST('/reservations/{reservationId}/reschedule', {
    params: { path: { reservationId: action.booking.id } },
    body: { slotId: action.slot.id },
    headers,
  });
  return res.data
    ? { outcome: 'done', text: 'Done: moved.' }
    : {
        outcome: 'refused',
        text: 'That time was just taken. Your visit stays where it was.',
      };
}
