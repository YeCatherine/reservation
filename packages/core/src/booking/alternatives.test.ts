import { describe, expect, it } from 'vitest';
import { suggestAlternatives, upcoming } from './alternatives';

const at = (hhmm: string, status = 'free') => ({
  id: hhmm,
  startsAt: `2026-12-17T${hhmm}:00.000Z`,
  status,
});

describe('suggestAlternatives', () => {
  const slots = [
    at('09:00'),
    at('09:15', 'taken'),
    at('09:30'),
    at('09:45', 'taken'),
    at('10:00'),
    at('10:15'),
    at('10:30', 'past'),
    at('11:00'),
  ];

  it('offers the nearest free slots, in time order', () => {
    expect(
      suggestAlternatives(slots, at('09:45').startsAt).map((s) => s.id)
    ).toEqual(['09:30', '10:00', '10:15']);
  });

  it('prefers the earlier slot when two are equally near', () => {
    expect(
      suggestAlternatives(slots, at('09:45').startsAt, 1).map((s) => s.id)
    ).toEqual(['09:30']);
  });

  it('never offers the wanted slot, a taken one or a past one', () => {
    const ids = suggestAlternatives(slots, at('10:00').startsAt, 10).map(
      (s) => s.id
    );
    expect(ids).toEqual(['09:00', '09:30', '10:15', '11:00']);
  });

  it('is empty when nothing is free', () => {
    expect(
      suggestAlternatives([at('09:00', 'taken')], at('09:00').startsAt)
    ).toEqual([]);
  });
});

describe('upcoming', () => {
  it('keeps held and confirmed bookings that have not ended, soonest first', () => {
    const now = new Date('2026-12-17T10:00:00Z');
    const r = (id: string, status: string, start: string) => ({
      id,
      status,
      startsAt: `2026-12-17T${start}:00Z`,
      endsAt: `2026-12-17T${start.slice(0, 3)}59:00Z`,
    });
    expect(
      upcoming(
        [
          r('a', 'confirmed', '12:00'),
          r('b', 'held', '11:00'),
          r('c', 'cancelled', '13:00'),
          r('d', 'confirmed', '08:00'),
          r('e', 'expired', '14:00'),
        ],
        now
      ).map((x) => x.id)
    ).toEqual(['b', 'a']);
  });
});
