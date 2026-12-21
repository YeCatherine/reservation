import { describe, expect, it } from 'vitest';
import { hourRange, mondayOf, placeWeek, weekDates } from './placement';

const LA = 'America/Los_Angeles';
const ev = (id: string, startsAt: string, endsAt: string) => ({
  id,
  startsAt,
  endsAt,
});
const brief = (s: ReturnType<typeof placeWeek<ReturnType<typeof ev>>>) =>
  s.map((x) => [x.item.id, x.day, x.startMin, x.endMin, x.lane, x.lanes]);

describe('mondayOf and weekDates', () => {
  it('finds the Monday of the local week, not the UTC one', () => {
    // Monday 05:00 UTC is still Sunday evening in Los Angeles.
    expect(mondayOf(new Date('2026-12-21T05:00:00Z'), LA)).toBe('2026-12-14');
    expect(mondayOf(new Date('2026-12-21T09:00:00Z'), LA)).toBe('2026-12-21');
    expect(weekDates('2026-12-28')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
  });
});

describe('placeWeek', () => {
  it('places items to the minute on their local day', () => {
    const placed = placeWeek(
      [ev('a', '2026-12-16T17:30:00Z', '2026-12-16T17:45:00Z')], // Wed 9:30 LA
      '2026-12-14',
      LA
    );
    expect(brief(placed)).toEqual([['a', 2, 570, 585, 0, 1]]);
  });

  it('splits an item that crosses midnight', () => {
    const placed = placeWeek(
      [ev('n', '2026-12-17T06:00:00Z', '2026-12-17T10:00:00Z')], // Wed 22:00 to Thu 02:00
      '2026-12-14',
      LA
    );
    expect(brief(placed)).toEqual([
      ['n', 2, 1320, 1440, 0, 1],
      ['n', 3, 0, 120, 0, 1],
    ]);
    expect(placed[0].continuesAfter).toBe(true);
    expect(placed[1].continuesBefore).toBe(true);
  });

  it('keeps wall-clock times on daylight-saving days', () => {
    // Sunday 8 March 2026: Los Angeles skips 02:00-03:00.
    const placed = placeWeek(
      [
        ev('early', '2026-03-08T09:30:00Z', '2026-03-08T09:45:00Z'), // 01:30 PST
        ev('late', '2026-03-08T17:00:00Z', '2026-03-08T17:30:00Z'), // 10:00 PDT
      ],
      '2026-03-02',
      LA
    );
    expect(brief(placed)).toEqual([
      ['early', 6, 90, 105, 0, 1],
      ['late', 6, 600, 630, 0, 1],
    ]);
  });

  it('never gives a slot a negative height on the night clocks go back', () => {
    // Sunday 1 November 2026: Los Angeles repeats 01:00-02:00.
    // 01:45 PDT to 01:00 PST is a real 15 minutes.
    const placed = placeWeek(
      [ev('fallback', '2026-11-01T08:45:00Z', '2026-11-01T09:00:00Z')],
      '2026-11-01',
      LA
    );
    const [seg] = placed;
    expect(seg.startMin).toBe(105);
    expect(seg.endMin).toBeGreaterThan(seg.startMin);
    expect(seg.endMin - seg.startMin).toBe(15);
  });

  it('ignores items outside the week', () => {
    expect(
      placeWeek(
        [ev('x', '2026-12-22T17:00:00Z', '2026-12-22T18:00:00Z')],
        '2026-12-07',
        LA
      )
    ).toEqual([]);
  });

  it('lays overlapping items side by side, and others full width', () => {
    const d = (h: string) => `2026-12-16T${h}:00Z`; // UTC; LA = -8 h
    const placed = placeWeek(
      [
        ev('long', d('17:00'), d('19:00')), // 9-11
        ev('mid', d('17:30'), d('18:00')), // 9:30-10
        ev('next', d('18:00'), d('18:30')), // 10-10:30 (reuses lane 1)
        ev('alone', d('20:00'), d('20:15')), // 12:00
      ],
      '2026-12-14',
      LA
    );
    expect(brief(placed)).toEqual([
      ['long', 2, 540, 660, 0, 2],
      ['mid', 2, 570, 600, 1, 2],
      ['next', 2, 600, 630, 1, 2],
      ['alone', 2, 720, 735, 0, 1],
    ]);
  });
});

describe('hourRange', () => {
  it('is the working day unless items fall outside it', () => {
    expect(hourRange([])).toEqual([8, 18]);
    expect(
      hourRange([{ startMin: 7 * 60 + 30, endMin: 19 * 60 + 15 }])
    ).toEqual([7, 20]);
  });
});
