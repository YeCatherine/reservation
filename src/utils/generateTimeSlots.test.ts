import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReservationStatus } from '../consts';
import { Provider } from '../types';

const booked = vi.hoisted(() => ({ list: [] as unknown[] }));
vi.mock('./reservationService.tsx', () => ({
  fetchReservations: vi.fn(async () => booked.list),
}));

import { generateClientTimeSlotsForDay } from './generateTimeSlots';

const provider = (date: string, start: string, end: string): Provider =>
  ({
    id: 'provider1',
    name: 'Provider A',
    availability: [
      {
        date,
        timezone: 'America/Los_Angeles',
        start,
        end,
        slot: [{ timezone: 'America/Los_Angeles', start, end }],
      },
    ],
  }) as unknown as Provider;

const view = (
  slots: Awaited<ReturnType<typeof generateClientTimeSlotsForDay>>
) => slots.map((s) => `${s.start}-${s.end} ${s.status}`);

describe("client slots in the viewer's time zone", () => {
  beforeEach(() => {
    booked.list = [];
  });

  it('marks the booked slot where it really is for a viewer in New York', async () => {
    // Booked 08:15–08:30 Los Angeles time = 11:15–11:30 in New York.
    booked.list = [
      {
        date: '2030-06-10',
        providerId: 'provider1',
        slot: { start: '08:15', end: '08:30' },
        status: ReservationStatus.BOOKED,
      },
    ];
    const slots = await generateClientTimeSlotsForDay(
      [provider('2030-06-10', '08:00', '09:00')],
      '2030-06-10',
      [],
      'America/New_York'
    );
    expect(view(slots)).toEqual([
      '11:00-11:15 available',
      '11:15-11:30 booked',
      '11:30-11:45 available',
      '11:45-12:00 available',
    ]);
  });

  it("marks the client's own reservation by its instant, not its label", async () => {
    const slots = await generateClientTimeSlotsForDay(
      [provider('2030-06-10', '08:00', '09:00')],
      '2030-06-10',
      [
        {
          date: '2030-06-10',
          slot: {
            start: '11:30',
            end: '11:45',
            startsAt: '2030-06-10T15:30:00.000Z',
          },
          status: ReservationStatus.RESERVED,
        },
      ] as never,
      'America/New_York'
    );
    expect(view(slots)).toContain('11:30-11:45 reserved');
    expect(
      slots.filter((s) => s.status === ReservationStatus.RESERVED)
    ).toHaveLength(1);
  });

  it('skips the missing hour on a spring-forward day', async () => {
    const slots = await generateClientTimeSlotsForDay(
      [provider('2030-03-10', '01:00', '04:00')],
      '2030-03-10',
      [],
      'America/Los_Angeles'
    );
    // Three wall-clock hours, two real ones; nothing starts at 02:xx.
    expect(slots).toHaveLength(8);
    expect(slots.some((s) => String(s.start).startsWith('02:'))).toBe(false);
  });

  it('offers the repeated hour twice on a fall-back day, labelled by offset', async () => {
    const slots = await generateClientTimeSlotsForDay(
      [provider('2030-11-03', '01:00', '02:00')],
      '2030-11-03',
      [],
      'America/Los_Angeles'
    );
    // 01:00–02:00 lasts two real hours that night.
    expect(slots).toHaveLength(8);
    const first = slots.filter((s) => s.start === '01:00');
    expect(first).toHaveLength(2);
    expect(new Set(first.map((s) => s.startsAt)).size).toBe(2);
    expect(first.map((s) => s.offset)).toEqual(['UTC-07:00', 'UTC-08:00']);
  });
});
