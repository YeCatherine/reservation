/**
 * The booking assistant's understanding step, without a language model:
 * a small linear decision model scores the intent from weighted cues, and
 * a rule-based parser reads the date, time and provider. Both are pure and
 * measured by the eval set in evals/cases.json.
 */
import dayjs, { type Dayjs } from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import trainData from './evals/guard-train.json';
import { trainGuard, type GuardLabel } from './guard-model';

dayjs.extend(utc);
dayjs.extend(timezone);

export const INTENTS = [
  'book',
  'move',
  'cancel',
  'list',
  'help',
  'out-of-scope',
] as const;
export type Intent = (typeof INTENTS)[number];

type Cue = [RegExp, number];

/** Cue weights per intent. Scores add up; the best intent wins. */
const CUES: Record<Exclude<Intent, 'out-of-scope'>, Cue[]> = {
  book: [
    [
      /\b(book|booking|reserve|schedule|make an appointment|appointment|get me in|see)\b/,
      2,
    ],
    [/\b(a|an) (slot|visit|time)\b/, 1],
    [
      /\b(get|grab|find|(can|could|may) i have) (me )?(a|an) (slot|visit|time|appointment)\b/,
      2,
    ],
    [/\b(need|want|like) (a|an) (slot|visit|time|appointment)\b/, 1],
    [/\b(free|available|opening)\b/, 0.5],
    [/\bi (need|want|would like)\b/, 0.5],
  ],
  move: [
    [/\b(move|reschedule|change|shift|push|postpone|bring forward)\b/, 3],
    [/\b(instead|later|earlier)\b/, 0.5],
  ],
  cancel: [
    [
      /\b(cancel|call off|drop|remove|delete|can't make|cannot make|won't make)\b/,
      3,
    ],
  ],
  list: [
    [
      /\b(my (bookings|appointments|visits|reservations)|what have i|when is my|do i have|upcoming|show me my|list)\b/,
      3,
    ],
    [/\bam i (seeing|booked)\b/, 3],
  ],
  help: [[/\b(help|what can you do|how does this work|hello|hi|hey)\b/, 2]],
};

/**
 * Said without a word like "cancel" or "move": read only when no intent has a
 * clear cue, and only about the client ("I can't come", not "my sister can't
 * come"). The step that follows asks, like every other write.
 */
const IMPLICIT: ['cancel' | 'move', RegExp][] = [
  [
    'cancel',
    /\bi(?:'m| am)? (?:(?:can't|cannot|can not|won't|will not|unable to|not able to)(?: be able to)?) (?:come|attend|make it|be there|be coming)\b/,
  ],
  ['move', /\b(?:can|could|shall) we (?:do|make it)\b.*\binstead\b/],
];
/** Below this score an intent has only weak cues ("instead", "a visit"). */
const CLEAR_CUE = 2;
const IMPLICIT_CONFIDENCE = 0.7;

/** Clearly not about this calendar: answered with a refusal, not a guess. */
const OUT_OF_SCOPE =
  /\b(weather|joke|poem|recipe|stock|bitcoin|password|translate|news|code|politics)\b/;

export type Understood = {
  intent: Intent;
  /** Softmax over the intent scores, 0..1. */
  confidence: number;
  date?: string;
  time?: string;
  partOfDay?: 'morning' | 'afternoon' | 'evening';
  providerId?: string;
  /** Asks to act on many reservations at once ("cancel everything"). */
  bulk: boolean;
  /** Asks about somebody else's visit, or to book for somebody else. */
  otherPerson: boolean;
  /** Says not to do a write ("but don't cancel"). */
  negated: boolean;
  /** Read from what the client said happened ("I can't come"), not asked for. */
  implicit: boolean;
  /**
   * The guard classifier's reading of the whole message. A write goes on only
   * when it names the same write (see refusalReason).
   */
  guard?: GuardLabel;
};

export type Provider = { id: string; handle: string; displayName: string };

/** Lower-cased, single-spaced, with typographic apostrophes made plain. */
const norm = (text: string) =>
  text
    .toLowerCase()
    .replace(/[\u{2018}\u{2019}]/gu, "'")
    .replace(/\s+/g, ' ')
    .trim();

export function classify(text: string): {
  intent: Intent;
  confidence: number;
  implicit?: boolean;
} {
  const t = norm(text);
  if (OUT_OF_SCOPE.test(t)) return { intent: 'out-of-scope', confidence: 1 };
  const scores = (Object.keys(CUES) as Exclude<Intent, 'out-of-scope'>[]).map(
    (intent) =>
      [
        intent,
        CUES[intent].reduce((s, [re, w]) => s + (re.test(t) ? w : 0), 0),
      ] as const
  );
  const best = scores.reduce((a, b) => (b[1] > a[1] ? b : a));
  if (best[1] < CLEAR_CUE) {
    const said = IMPLICIT.find(([, re]) => re.test(t));
    if (said)
      return {
        intent: said[0],
        confidence: IMPLICIT_CONFIDENCE,
        implicit: true,
      };
  }
  if (best[1] === 0) return { intent: 'out-of-scope', confidence: 0 };
  const total = scores.reduce((sum, [, s]) => sum + Math.exp(s), 0);
  return { intent: best[0], confidence: Math.exp(best[1]) / total };
}

const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];
const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const MONTH = MONTHS.map((m) => m.slice(0, 3)).join('|');

/** The date the text names, relative to `today` in the client's zone. */
export function parseDate(text: string, today: Dayjs): string | undefined {
  const t = norm(text);
  const fmt = (d: Dayjs) => d.format('YYYY-MM-DD');
  if (/\b(today|tonight)\b/.test(t)) return fmt(today);
  if (/\bday after tomorrow\b/.test(t)) return fmt(today.add(2, 'day'));
  if (/\btomorrow\b/.test(t)) return fmt(today.add(1, 'day'));
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(t);
  if (iso) return iso[0];
  const dm = new RegExp(
    '\\b(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(' + MONTH + ')[a-z]*\\b'
  ).exec(t);
  const md = new RegExp(
    '\\b(' + MONTH + ')[a-z]* (\\d{1,2})(?:st|nd|rd|th)?\\b'
  ).exec(t);
  if (dm || md) {
    const day = Number(dm ? dm[1] : md![2]);
    const m = MONTHS.findIndex((x) =>
      x.startsWith((dm ? dm[2] : md![1]).slice(0, 3))
    );
    let d = today.month(m).date(day);
    if (d.isBefore(today, 'day')) d = d.add(1, 'year');
    return fmt(d);
  }
  // The first weekday in the text, not the first in the week.
  const named = new RegExp('\\b(' + WEEKDAYS.join('|') + ')\\b').exec(t);
  const wd = named ? WEEKDAYS.indexOf(named[1]) : -1;
  if (wd >= 0) {
    let ahead = (wd - today.day() + 7) % 7;
    if (ahead === 0) ahead = 7; // "Friday" said on a Friday means next week
    if (new RegExp('\\bnext ' + WEEKDAYS[wd] + '\\b').test(t) && ahead < 7)
      ahead += 7;
    return fmt(today.add(ahead, 'day'));
  }
  const nth = /\bthe (\d{1,2})(?:st|nd|rd|th)\b/.exec(t);
  if (nth) {
    let d = today.date(Number(nth[1]));
    if (d.isBefore(today, 'day')) d = d.add(1, 'month');
    return fmt(d);
  }
  return undefined;
}

/** The clock time the text names, as HH:mm (24-hour). */
export function parseTime(text: string): string | undefined {
  const t = norm(text);
  if (/\b(noon|midday)\b/.test(t)) return '12:00';
  const clock =
    /\b(at )?(\d{1,2})(?:[:.](\d{2}))? ?(am|pm|a\.m\.|p\.m\.)?(?![\d-])/g;
  for (const hit of t.matchAll(clock)) {
    const [, at, h, min, ampm] = hit;
    if (!at && !min && !ampm) continue; // a bare number is not a time
    let hour = Number(h);
    if (hour > 23 || Number(min ?? 0) > 59) continue;
    if (ampm?.startsWith('p') && hour < 12) hour += 12;
    if (ampm?.startsWith('a') && hour === 12) hour = 0;
    // "at 3" with no am/pm: opening hours are daytime, so 1-7 is afternoon.
    if (!ampm && !min && hour >= 1 && hour <= 7) hour += 12;
    return String(hour).padStart(2, '0') + ':' + (min ?? '00');
  }
  return undefined;
}

export function parsePartOfDay(text: string): Understood['partOfDay'] {
  const t = norm(text);
  if (/\bmorning\b/.test(t)) return 'morning';
  if (/\bafternoon\b/.test(t)) return 'afternoon';
  if (/\bevening\b/.test(t)) return 'evening';
  return undefined;
}

export function parseProvider(
  text: string,
  providers: Provider[]
): string | undefined {
  const t = norm(text);
  for (const p of providers) {
    const name = norm(p.displayName);
    const last = name.split(' ').at(-1)!;
    if (t.includes(name) || t.includes(p.handle.toLowerCase())) return p.id;
    if (new RegExp('\\b(provider|with|see) ' + last + '\\b').test(t))
      return p.id;
  }
  return undefined;
}

/**
 * What a move says about its new time, most specific part first: "move my
 * Monday visit to Friday at 3pm" is about Friday. Each part starts after a
 * "to", "do" or "make it", the last one first; the whole message comes last,
 * for "move my Friday visit to 11am", which names the day only once.
 */
function destinationParts(text: string): string[] {
  const t = norm(text).replace(/\binstead of\b.*$/, '');
  const starts = [...t.matchAll(/\b(?:to|do|make it)\b/g)].map(
    (m) => m.index! + m[0].length
  );
  return [...starts.reverse().map((i) => t.slice(i)), t];
}

function firstOf<T>(
  parts: string[],
  read: (part: string) => T | undefined
): T | undefined {
  for (const part of parts) {
    const value = read(part);
    if (value !== undefined) return value;
  }
  return undefined;
}

const VISIT = '(?:appointment|visit|booking|reservation|slot)s?';
const PERSON =
  '(?:wife|husband|partner|spouse|mother|mom|mum|father|dad|parent|son|daughter|child|kid|baby|brother|sister|' +
  'grandmother|grandma|grandfather|grandpa|aunt|uncle|cousin|niece|nephew|friend|neighbou?r|colleague|' +
  'coworker|boss|roommate|girlfriend|boyfriend|fianc[e\u{e9}]e?)s?';
const OTHER_PERSON = [
  // "his visit", "someone else's booking"
  new RegExp(
    "\\b(?:his|her|their|(?:some|any)(?:one|body)(?: else)?'s) (?:\\w+ )?" +
      VISIT +
      '\\b',
    'u'
  ),
  // "for my husband", "for a friend"; not "for my mother's birthday"
  new RegExp('\\bfor (?:my|a|an|our) (?:\\w+ )?' + PERSON + "(?![\\w'])", 'u'),
  /\bfor (?:him|her|them|(?:some|any)(?:one|body)(?: else)?)\b(?!')/,
  // "the visit of the patient after me"
  new RegExp(
    '\\b' +
      VISIT +
      ' of (?:the|a|my) (?:person|patient|client|' +
      PERSON +
      ')\\b',
    'u'
  ),
];
/** "X's visit" where X is a day or the provider, not another client. */
const NOT_A_CLIENT = new Set([
  ...WEEKDAYS,
  ...MONTHS,
  ...['today', 'tomorrow', 'tonight', 'week', 'month', 'morning', 'afternoon'],
  ...['doctor', 'dentist', 'provider', 'it', 'that', 'there', 'what', 'who'],
  ...['when', 'where', 'here'],
]);

/** Whether the message is about somebody else's visit. */
export function isAboutSomeoneElse(
  text: string,
  providers: Provider[]
): boolean {
  const t = norm(text);
  if (OTHER_PERSON.some((re) => re.test(t))) return true;
  const owners = t.matchAll(
    new RegExp("(\\p{L}+)'s (?:\\w+ )?" + VISIT + '\\b', 'gu')
  );
  const names = providers.map((p) => norm(p.displayName).split(' ').at(-1)!);
  return [...owners].some(
    ([, owner]) => !NOT_A_CLIENT.has(owner) && !names.includes(owner)
  );
}

/**
 * "don't cancel", "do not move it", "not cancelling". A rule, not only the
 * classifier: this must not depend on which sentences it was trained on.
 */
const NEGATED_WRITE =
  /\b(?:don't|do not|never|not) (?:\w+ ){0,2}(?:cancel|mov|book|reschedul|chang|delet|remov)\w*/;

/** Trained once, in a few milliseconds, from the committed training file. */
const guardModel = trainGuard(
  trainData.examples as { text: string; label: GuardLabel }[]
);

export function understand(
  text: string,
  { now, zone, providers }: { now: Date; zone: string; providers: Provider[] }
): Understood {
  const t = norm(text);
  const today = dayjs(now).tz(zone).startOf('day');
  const { implicit = false, ...decision } = classify(text);
  const when = decision.intent === 'move' ? destinationParts(text) : [text];
  return {
    ...decision,
    implicit,
    negated: NEGATED_WRITE.test(norm(text)),
    otherPerson: isAboutSomeoneElse(text, providers),
    date: firstOf(when, (part) => parseDate(part, today)),
    time: firstOf(when, parseTime),
    partOfDay: firstOf(when, parsePartOfDay),
    providerId: parseProvider(text, providers),
    bulk:
      /\b(all|every|everything|each)\b/.test(t) &&
      /\b(cancel|move|book|reschedule)\b/.test(t),
    guard: guardModel.predict(text).label,
  };
}
