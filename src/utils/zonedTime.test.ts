import { describe, expect, it } from 'vitest';
import {
  instantsForWallTime,
  offsetLabel,
  offsetMinutes,
  slotStarts,
  wallClockAt,
  wallTimeToInstant,
} from './zonedTime';

const iso = (t: number) => new Date(t).toISOString();
const LA = 'America/Los_Angeles';

describe('wall time to instant', () => {
  it('converts an ordinary time with the offset in force that day', () => {
    expect(iso(wallTimeToInstant('2026-01-15', '08:00', LA))).toBe(
      '2026-01-15T16:00:00.000Z'
    );
    expect(iso(wallTimeToInstant('2026-07-15', '08:00', LA))).toBe(
      '2026-07-15T15:00:00.000Z'
    );
    expect(iso(wallTimeToInstant('2026-07-15', '08:00', 'Asia/Kolkata'))).toBe(
      '2026-07-15T02:30:00.000Z'
    );
    expect(
      iso(wallTimeToInstant('2026-07-15', '08:00', 'Pacific/Chatham'))
    ).toBe('2026-07-14T19:15:00.000Z');
  });

  it('finds no instant for a time inside a spring-forward gap, and moves it forward', () => {
    // 2026-03-08: Los Angeles clocks jump from 02:00 PST to 03:00 PDT.
    expect(instantsForWallTime('2026-03-08', '02:30', LA)).toEqual([]);
    const moved = wallTimeToInstant('2026-03-08', '02:30', LA);
    expect(wallClockAt(moved, LA)).toEqual({
      date: '2026-03-08',
      time: '03:30',
    });
    // 2026-03-29: London jumps from 01:00 GMT to 02:00 BST.
    expect(instantsForWallTime('2026-03-29', '01:30', 'Europe/London')).toEqual(
      []
    );
  });

  it('finds both instants of a repeated time on a fall-back night, first one by default', () => {
    // 2026-11-01: Los Angeles shows 01:00–01:59 twice (PDT, then PST).
    const both = instantsForWallTime('2026-11-01', '01:30', LA).map(iso);
    expect(both).toEqual([
      '2026-11-01T08:30:00.000Z',
      '2026-11-01T09:30:00.000Z',
    ]);
    expect(iso(wallTimeToInstant('2026-11-01', '01:30', LA))).toBe(both[0]);
    expect(offsetLabel(Date.parse(both[0]), LA)).toBe('UTC-07:00');
    expect(offsetLabel(Date.parse(both[1]), LA)).toBe('UTC-08:00');
  });

  it('handles half-hour DST (Lord Howe Island, +10:30 / +11:00)', () => {
    // 2026-04-05: clocks go back from 02:00 to 01:30, so 01:30–01:59 repeats.
    expect(
      instantsForWallTime('2026-04-05', '01:45', 'Australia/Lord_Howe')
    ).toHaveLength(2);
    // 2026-10-04: clocks go forward from 02:00 to 02:30.
    expect(
      instantsForWallTime('2026-10-04', '02:15', 'Australia/Lord_Howe')
    ).toEqual([]);
  });

  it('round-trips every quarter hour of a year in a zone with DST', () => {
    const start = Date.parse('2026-01-01T00:00:00Z');
    for (let t = start; t < start + 365 * 24 * 3600_000; t += 15 * 60_000) {
      const { date, time } = wallClockAt(t, LA);
      expect(instantsForWallTime(date, time, LA)).toContain(t);
    }
  });

  it('reports offsets east positive', () => {
    expect(
      offsetMinutes(Date.parse('2026-07-01T00:00:00Z'), 'Asia/Kolkata')
    ).toBe(330);
    expect(offsetMinutes(Date.parse('2026-07-01T00:00:00Z'), LA)).toBe(-420);
  });

  it('refuses something that is not a date and time', () => {
    expect(() => wallTimeToInstant('2026-13-40', '25:00', LA)).toThrow(
      RangeError
    );
  });
});

describe('slot starts across DST', () => {
  it('gives 16 quarter-hour slots for 08:00–12:00 on an ordinary day', () => {
    expect(slotStarts('2026-06-10', '08:00', '12:00', LA)).toHaveLength(16);
  });

  it('has no slots in the skipped hour on a spring-forward day', () => {
    const starts = slotStarts('2026-03-08', '00:00', '04:00', LA);
    // Four wall-clock hours, three real ones.
    expect(starts).toHaveLength(12);
    const labels = starts.map((t) => wallClockAt(t, LA).time);
    expect(labels).not.toContain('02:00');
    expect(labels).toContain('01:45');
    expect(labels).toContain('03:00');
  });

  it('has the repeated hour twice on a fall-back day, told apart by offset', () => {
    const starts = slotStarts('2026-11-01', '00:00', '04:00', LA);
    expect(starts).toHaveLength(20);
    const at0115 = starts.filter((t) => wallClockAt(t, LA).time === '01:15');
    expect(at0115.map((t) => offsetLabel(t, LA))).toEqual([
      'UTC-07:00',
      'UTC-08:00',
    ]);
  });

  it('steps in real time, so a viewer in another zone sees the same instants', () => {
    const starts = slotStarts('2026-06-10', '08:00', '09:00', LA);
    expect(starts.map((t) => wallClockAt(t, 'America/New_York').time)).toEqual([
      '11:00',
      '11:15',
      '11:30',
      '11:45',
    ]);
  });

  it('is empty when the end is not after the start', () => {
    expect(slotStarts('2026-06-10', '09:00', '09:00', LA)).toEqual([]);
  });
});
