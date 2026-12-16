/**
 * Wall-clock times in IANA zones <-> exact instants, using only Intl, so
 * every conversion follows the zone rules the browser ships (including
 * DST gaps and repeated hours, and 30- or 45-minute offsets).
 *
 * A provider publishes availability as a date plus "HH:mm" in their own
 * zone. Everything that compares or orders slots works on instants
 * (epoch milliseconds); "HH:mm" strings are only for display.
 */

const MINUTE = 60_000;

const formatters = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(zone, f);
  }
  return f;
}

/** The zone's wall-clock date and time at `instant`. */
export function wallClockAt(
  instant: number,
  zone: string
): { date: string; time: string } {
  const p = Object.fromEntries(
    partsFormatter(zone)
      .formatToParts(new Date(instant))
      .map((x) => [x.type, x.value])
  );
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${p.hour}:${p.minute}`,
  };
}

/** Offset of `zone` from UTC at `instant`, in minutes (east positive). */
export function offsetMinutes(instant: number, zone: string): number {
  const minute = Math.floor(instant / MINUTE) * MINUTE;
  const { date, time } = wallClockAt(minute, zone);
  return Math.round((Date.parse(`${date}T${time}:00Z`) - minute) / MINUTE);
}

/**
 * Every instant at which the zone's clock shows `date time`, earliest
 * first: none in a DST gap (the clock skips it), two in a repeated hour
 * (the clock shows it twice), otherwise one.
 */
export function instantsForWallTime(
  date: string,
  time: string,
  zone: string
): number[] {
  const wall = Date.parse(`${date}T${time}:00Z`);
  if (Number.isNaN(wall))
    throw new RangeError(`Not a date and time: ${date} ${time}`);
  // Offsets in force a day either side cover every transition in between.
  const offsets = new Set([
    offsetMinutes(wall - 36 * 60 * MINUTE, zone),
    offsetMinutes(wall, zone),
    offsetMinutes(wall + 36 * 60 * MINUTE, zone),
  ]);
  const found = new Set<number>();
  for (const offset of offsets) {
    const candidate = wall - offset * MINUTE;
    const back = wallClockAt(candidate, zone);
    if (back.date === date && back.time === time) found.add(candidate);
  }
  return [...found].sort((a, b) => a - b);
}

/**
 * The instant for `date time` in `zone`, resolved like Temporal's
 * "compatible" option: a repeated time means its first occurrence; a time
 * in a DST gap moves forward by the gap (02:30 on a spring-forward night
 * becomes 03:30).
 */
export function wallTimeToInstant(
  date: string,
  time: string,
  zone: string
): number {
  const found = instantsForWallTime(date, time, zone);
  if (found.length > 0) return found[0];
  const wall = Date.parse(`${date}T${time}:00Z`);
  // In a gap: use the offset from before the jump.
  const before = offsetMinutes(wall - 36 * 60 * MINUTE, zone);
  return wall - before * MINUTE;
}

/**
 * Start instants of every `stepMinutes` slot in [start, end) of a
 * provider's day in `zone`, stepping in real time: on a spring-forward
 * day the skipped hour has no slots, on a fall-back day the repeated hour
 * has its slots twice.
 */
export function slotStarts(
  date: string,
  start: string,
  end: string,
  zone: string,
  stepMinutes = 15
): number[] {
  const from = wallTimeToInstant(date, start, zone);
  // An end of 24:00 or past midnight is not expected; end <= start is empty.
  const until = wallTimeToInstant(date, end, zone);
  const starts: number[] = [];
  for (
    let t = from;
    t + stepMinutes * MINUTE <= until;
    t += stepMinutes * MINUTE
  ) {
    starts.push(t);
  }
  return starts;
}

/** "UTC-07:00"-style label for the offset at `instant` (tells repeated hours apart). */
export function offsetLabel(instant: number, zone: string): string {
  const total = offsetMinutes(instant, zone);
  const sign = total < 0 ? '-' : '+';
  const abs = Math.abs(total);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `UTC${sign}${hh}:${mm}`;
}
