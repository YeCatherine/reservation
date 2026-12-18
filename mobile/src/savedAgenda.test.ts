import { describe, expect, it } from 'vitest';
import { parseSavedAgenda, savedAgendaKey } from './savedAgenda';

const booking = {
  id: 'r1',
  slotId: 's1',
  clientId: 'c1',
  providerId: 'p1',
  startsAt: '2026-12-21T18:00:00Z',
  endsAt: '2026-12-21T18:15:00Z',
  status: 'confirmed',
};

describe('saved agenda', () => {
  it('is kept per account', () => {
    expect(savedAgendaKey('u1')).not.toBe(savedAgendaKey('u2'));
  });

  it('reads back what was saved', () => {
    const saved = {
      savedAt: '2026-12-18T10:00:00Z',
      bookings: [booking],
      windows: [],
    };
    expect(parseSavedAgenda(JSON.stringify(saved))).toEqual(saved);
  });

  it('treats a missing list of opening hours as empty', () => {
    const raw = JSON.stringify({
      savedAt: '2026-12-18T10:00:00Z',
      bookings: [booking],
    });
    expect(parseSavedAgenda(raw)?.windows).toEqual([]);
  });

  it.each([
    ['nothing', null],
    ['not JSON', '{oops'],
    ['no time', JSON.stringify({ bookings: [] })],
    ['a bad time', JSON.stringify({ savedAt: 'yesterday', bookings: [] })],
    ['no bookings', JSON.stringify({ savedAt: '2026-12-18T10:00:00Z' })],
  ])('ignores %s', (_, raw) => {
    expect(parseSavedAgenda(raw)).toBeNull();
  });
});
