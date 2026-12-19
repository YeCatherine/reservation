import { describe, expect, it } from 'vitest';
// The app's Hermes-safe timezone plugin first, as at runtime.
import './time';
import data from '../../src/assistant/evals/cases.json';
import { nextStep, type Port } from '../../src/assistant/plan';
import { understand } from '../../src/assistant/understand';

const NOW = new Date('2026-06-10T16:00:00Z');
const ZONE = 'America/Los_Angeles';
const providers = [
  { id: 'p1', handle: 'provider1', displayName: 'Provider A' },
  { id: 'p2', handle: 'provider2', displayName: 'Provider B' },
];

/** The web's shared assistant logic, run under the native app's dayjs setup. */
describe('assistant logic shared with the web', () => {
  it('reads every eval request the same way as on the web', () => {
    for (const c of data.cases) {
      const got = understand(c.text, { now: NOW, zone: ZONE, providers });
      expect({
        text: c.text,
        intent: got.intent,
        date: got.date ?? null,
        time: got.time ?? null,
      }).toEqual({
        text: c.text,
        intent: c.intent,
        date: c.date,
        time: c.time,
      });
    }
  });

  it('proposes, and does not act, for a free time', async () => {
    const port: Port = {
      providers,
      slots: async () => [
        {
          id: 's1',
          startsAt: '2026-06-11T17:15:00.000Z',
          endsAt: '2026-06-11T17:30:00.000Z',
          status: 'free',
        },
      ],
      bookings: async () => [],
    };
    const step = await nextStep(
      understand('book Provider A tomorrow at 10:15', {
        now: NOW,
        zone: ZONE,
        providers,
      }),
      port,
      { now: NOW, zone: ZONE }
    );
    expect(step).toMatchObject({
      kind: 'confirm',
      text: 'Book Thursday 11 June, 10:15 with Provider A?',
    });
  });
});
