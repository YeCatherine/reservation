import dayjs, { type PluginFunc } from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';

/** Wall-clock time in `zone` at `instant` and the zone's offset, from Intl parts only. */
export function zoneParts(instant: Date, zone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '00';
  const wall = `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}`;
  const whole = instant.getTime() - instant.getMilliseconds();
  const offset = Math.round((Date.parse(`${wall}Z`) - whole) / 60_000);
  return { wall, offset };
}

/** Minutes east of UTC that `zone` is at `instant`. */
export const zoneOffset = (instant: Date, zone: string) =>
  zoneParts(instant, zone).offset;

type Zoned = dayjs.Dayjs & { $x: { $timezone?: string } };

/**
 * dayjs's timezone plugin converts with `new Date(date.toLocaleString(...))`,
 * which Hermes (the React Native engine) cannot parse: every `.tz(zone)`
 * gives an invalid date there. Same conversion, with the wall clock and
 * offset read from Intl parts; parsing (`dayjs.tz(text, zone)`) already
 * works that way.
 */
export const hermesSafeTimezone: PluginFunc = (_options, Dayjs, factory) => {
  Dayjs.prototype.tz = function (
    this: Zoned,
    zone?: string,
    keepLocalTime?: boolean
  ) {
    const target = zone ?? factory.tz.guess();
    const before = this.utcOffset();
    const { wall, offset } = zoneParts(this.toDate(), target);
    let ins: Zoned;
    if (offset === 0) {
      ins = this.utcOffset(0, keepLocalTime) as Zoned;
    } else {
      // Built from the wall clock (not by adding minutes) so the machine's
      // own DST changes cannot shift it, as in the upstream plugin.
      ins = factory(wall)
        .millisecond(this.millisecond())
        .utcOffset(offset, true) as Zoned;
      if (keepLocalTime)
        ins = ins.add(before - ins.utcOffset(), 'minute') as Zoned;
    }
    ins.$x.$timezone = target;
    return ins;
  };
};

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(hermesSafeTimezone);

export { dayjs };
export const time = (iso: string, zone: string) =>
  dayjs(iso).tz(zone).format('h:mm A');
export const day = (iso: string, zone: string) =>
  dayjs(iso).tz(zone).format('ddd D MMM');

/**
 * "Berlin time": the zone's city. Engines' long zone names cannot be
 * trusted here (Hermes on iOS calls Europe/Berlin "Central", which reads
 * as US Central time).
 */
export function zoneName(zone: string) {
  const city = zone.split('/').pop()?.replace(/_/g, ' ');
  return zone.includes('/') && city ? `${city} time` : zone;
}
