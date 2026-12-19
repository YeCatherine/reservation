import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(utc);
dayjs.extend(timezone);

export type Timed = { startsAt: string; endsAt: string };

/** One item's part on one day of the week, in wall-clock minutes. */
export type Segment<T extends Timed> = {
  item: T;
  /** 0 = first day of the week. */
  day: number;
  /** Minutes after local midnight (wall clock), 0..1440. */
  startMin: number;
  endMin: number;
  /** Side-by-side position among overlapping segments that day. */
  lane: number;
  lanes: number;
  /** The item started on an earlier day / goes on to a later day. */
  continuesBefore: boolean;
  continuesAfter: boolean;
};

/** The local dates (YYYY-MM-DD) of the 7 days from weekStart. */
export function weekDates(weekStart: string): string[] {
  const first = dayjs.utc(weekStart);
  return Array.from({ length: 7 }, (_, i) =>
    first.add(i, 'day').format('YYYY-MM-DD')
  );
}

/** Monday of the week containing an instant, as seen in a time zone. */
export function mondayOf(instant: Date, zone: string): string {
  const local = dayjs(instant).tz(zone);
  const back = (local.day() + 6) % 7;
  return dayjs
    .utc(local.format('YYYY-MM-DD'))
    .subtract(back, 'day')
    .format('YYYY-MM-DD');
}

const wallMinutes = (d: dayjs.Dayjs) => d.hour() * 60 + d.minute();

/**
 * Places items on a week of local days in a zone. An item crossing
 * midnight is split per day. Positions are wall-clock minutes, so 9:30
 * sits at 9:30 also on daylight-saving days (the skipped hour holds no
 * items; times in the repeated hour share their wall-clock place).
 * Overlapping segments on a day get lanes, laid out side by side.
 */
export function placeWeek<T extends Timed>(
  items: T[],
  weekStart: string,
  zone: string
): Segment<T>[] {
  const dates = weekDates(weekStart);
  const bounds = [
    ...dates,
    dayjs.utc(dates[6]).add(1, 'day').format('YYYY-MM-DD'),
  ].map((date) => dayjs.tz(date, zone).valueOf());
  const segments: Segment<T>[] = [];
  for (const item of items) {
    const s = Date.parse(item.startsAt);
    const e = Date.parse(item.endsAt);
    for (let day = 0; day < 7; day++) {
      const from = Math.max(s, bounds[day]);
      const to = Math.min(e, bounds[day + 1]);
      if (from >= to) continue;
      const startMin = wallMinutes(dayjs(from).tz(zone));
      segments.push({
        item,
        day,
        startMin,
        // Height is the real duration, not the wall-clock end: on the night
        // clocks go back, 01:45 to 01:00 is 15 minutes, not -45.
        endMin:
          to === bounds[day + 1]
            ? 1440
            : Math.min(1440, startMin + Math.round((to - from) / 60_000)),
        lane: 0,
        lanes: 1,
        continuesBefore: s < bounds[day],
        continuesAfter: e > bounds[day + 1],
      });
    }
  }
  for (let day = 0; day < 7; day++) {
    assignLanes(segments.filter((x) => x.day === day));
  }
  return segments.sort((a, b) => a.day - b.day || a.startMin - b.startMin);
}

/** Greedy lanes within each group of transitively overlapping segments. */
function assignLanes<T extends Timed>(day: Segment<T>[]) {
  day.sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
  let group: Segment<T>[] = [];
  let laneEnds: number[] = [];
  let groupEnd = -1;
  const close = () => {
    for (const seg of group) seg.lanes = laneEnds.length;
    group = [];
    laneEnds = [];
  };
  for (const seg of day) {
    if (seg.startMin >= groupEnd) close();
    let lane = laneEnds.findIndex((end) => end <= seg.startMin);
    if (lane === -1) lane = laneEnds.push(0) - 1;
    laneEnds[lane] = seg.endMin;
    seg.lane = lane;
    group.push(seg);
    groupEnd = Math.max(groupEnd, seg.endMin);
  }
  close();
}

/** Whole hours to show: the default working day, widened to fit. */
export function hourRange(
  segments: { startMin: number; endMin: number }[],
  first = 8,
  last = 18
): [number, number] {
  let lo = first;
  let hi = last;
  for (const s of segments) {
    lo = Math.min(lo, Math.floor(s.startMin / 60));
    hi = Math.max(hi, Math.ceil(s.endMin / 60));
  }
  return [lo, hi];
}
