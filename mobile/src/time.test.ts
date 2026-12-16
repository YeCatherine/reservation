import { afterEach, describe, expect, it, vi } from 'vitest';
import { mondayOf, placeWeek } from '../../src/schedule/placement';
import { day, dayjs, time, zoneName, zoneOffset } from './time';

const instants = [
  '2026-03-08T09:59:00Z', // just before US spring-forward (01:59 PST)
  '2026-03-08T10:00:00Z', // 03:00 PDT
  '2026-10-25T00:59:00Z', // Berlin, last hour of summer time
  '2026-10-25T01:00:00Z', // Berlin, back to CET
  '2026-11-01T08:30:00Z', // LA, inside the repeated hour
  '2026-12-17T18:00:00Z',
];
const zones = [
  'America/Los_Angeles',
  'America/New_York',
  'Europe/Berlin',
  'UTC',
  'Asia/Kolkata',
];

describe('timezone conversion on Hermes', () => {
  afterEach(() => vi.restoreAllMocks());

  it('matches the platform offset in every zone, across DST changes', () => {
    for (const iso of instants) {
      for (const zone of zones) {
        const local = new Intl.DateTimeFormat('en-GB', {
          timeZone: zone,
          dateStyle: 'short',
          timeStyle: 'short',
        }).format(new Date(iso));
        const [d, t] = local.split(', ');
        const [dd, mm, yyyy] = d.split('/');
        expect(
          dayjs(iso).tz(zone).format('DD/MM/YYYY HH:mm'),
          `${iso} ${zone}`
        ).toBe(`${dd}/${mm}/${yyyy} ${t}`);
        expect(dayjs(iso).tz(zone).valueOf()).toBe(Date.parse(iso));
      }
    }
    expect(zoneOffset(new Date('2026-12-17T18:00:00Z'), 'Asia/Kolkata')).toBe(
      330
    );
  });

  it('works where locale strings cannot be parsed back, as on Hermes', () => {
    vi.spyOn(Date.prototype, 'toLocaleString').mockReturnValue(
      '12/17/2026, 10:00:00 AM GMT-8 (unparsable)'
    );
    expect(time('2026-12-17T18:00:00Z', 'America/Los_Angeles')).toBe(
      '10:00 AM'
    );
    expect(day('2026-12-17T18:00:00Z', 'Europe/Berlin')).toBe('Thu 17 Dec');
    expect(dayjs().tz('Europe/Berlin').startOf('day').toISOString()).toMatch(
      /T2[23]:00:00.000Z$/
    );
    // The shared week placement used by the agenda.
    const zone = 'America/Los_Angeles';
    const week = mondayOf(new Date('2026-12-17T18:00:00Z'), zone);
    const segs = placeWeek(
      [
        {
          id: 'a',
          startsAt: '2026-12-17T18:00:00Z',
          endsAt: '2026-12-17T19:00:00Z',
        },
      ],
      week,
      zone
    );
    expect(segs.map((s) => [s.day, s.startMin, s.endMin])).toEqual([
      [3, 600, 660],
    ]);
  });

  it('names a zone by its city, never by an ambiguous region', () => {
    expect(zoneName('Europe/Berlin')).toBe('Berlin time');
    expect(zoneName('America/Los_Angeles')).toBe('Los Angeles time');
    expect(zoneName('America/Argentina/Buenos_Aires')).toBe(
      'Buenos Aires time'
    );
    expect(zoneName('UTC')).toBe('UTC');
  });
});
