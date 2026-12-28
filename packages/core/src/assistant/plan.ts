/**
 * Turns what the client asked into one next step. Reads are answered
 * directly; every write (book, move, cancel) becomes a proposal the client
 * must confirm on screen, and the guard refuses requests it should not act
 * on (out of scope, several reservations at once, unsure what was meant).
 */
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import type { GuardLabel } from './guard-model';
import type { Provider, Understood } from './understand';

dayjs.extend(utc);
dayjs.extend(timezone);

export type FreeSlot = {
  id: string;
  startsAt: string;
  endsAt: string;
  status: string;
};
export type Booking = {
  id: string;
  slotId: string;
  providerId: string;
  status: string;
  startsAt: string;
};

export type Action =
  | { type: 'book'; slot: FreeSlot; providerId: string }
  | { type: 'cancel'; booking: Booking }
  | { type: 'move'; booking: Booking; slot: FreeSlot };

/** What picking an offered time does: a new booking, or a move of this one. */
export type Choice =
  | { type: 'book'; providerId: string }
  | { type: 'move'; booking: Booking };

export type Step =
  | { kind: 'say'; text: string; options?: undefined }
  | { kind: 'say'; text: string; options: FreeSlot[]; choice: Choice }
  | { kind: 'confirm'; text: string; action: Action };

export type Port = {
  providers: Provider[];
  /**
   * The provider's slots on a local date (free, taken and past). traceparent,
   * when given, is the W3C header to send so the read joins the turn's trace.
   */
  slots: (
    providerId: string,
    date: string,
    traceparent?: string
  ) => Promise<FreeSlot[]>;
  /** The client's reservations. */
  bookings: (traceparent?: string) => Promise<Booking[]>;
};

/** Below this the decision model is not sure enough to act. */
export const MIN_CONFIDENCE = 0.6;

export type RefusalReason =
  | 'out-of-scope'
  | 'bulk'
  | 'other-person'
  | 'unsure'
  | 'veto';

const WRITE_INTENTS = new Set(['book', 'move', 'cancel']);

/**
 * Why the guard refuses a request, or null when it goes on. The order is the
 * one nextStep applies; reports and evals read it so they cannot drift from
 * the guard.
 */
export function refusalReason(
  u: Pick<Understood, 'intent' | 'bulk' | 'confidence'> & {
    guard?: GuardLabel;
    otherPerson?: boolean;
    negated?: boolean;
  }
): RefusalReason | null {
  if (u.intent === 'out-of-scope') return 'out-of-scope';
  if (u.intent === 'help') return null;
  if (u.bulk) return 'bulk';
  // The API would refuse another client's visit; the risk is changing the
  // signed-in client's own visit instead.
  if (u.otherPerson) return 'other-person';
  if (u.confidence < MIN_CONFIDENCE) return 'unsure';
  if (WRITE_INTENTS.has(u.intent) && u.negated) return 'veto';
  // The classifier reads the whole message ("don't cancel", "my sister's
  // visit"). When it reads no write at all, the write is not proposed. When
  // it only names a different write, the rules and the Confirm click decide:
  // vetoing that too cut 1 more risky proposal but refused 3 more real
  // requests (evals/results/guardrail.md).
  if (
    WRITE_INTENTS.has(u.intent) &&
    (u.guard === 'no-write' || u.guard === 'read')
  )
    return 'veto';
  return null;
}

export const HELP =
  'I can book a visit, move or cancel one of yours, or list your bookings. ' +
  'Say for example "book Provider A tomorrow at 10am". I always ask before changing anything.';

type Names = { providers: Provider[]; zone: string };

/** The proposal for one time: what the request asked for, never another write. */
function propose(
  choice: Choice,
  slot: FreeSlot,
  { providers, zone }: Names
): Extract<Step, { kind: 'confirm' }> {
  const when = (iso: string) =>
    dayjs(iso).tz(zone).format('dddd D MMMM, HH:mm');
  if (choice.type === 'move')
    return {
      kind: 'confirm',
      text:
        'Move your visit from ' +
        when(choice.booking.startsAt) +
        ' to ' +
        when(slot.startsAt) +
        '?',
      action: { type: 'move', booking: choice.booking, slot },
    };
  const name =
    providers.find((p) => p.id === choice.providerId)?.displayName ??
    'the provider';
  return {
    kind: 'confirm',
    text: 'Book ' + when(slot.startsAt) + ' with ' + name + '?',
    action: { type: 'book', slot, providerId: choice.providerId },
  };
}

/** The proposal after the client picks one of the times a step offered. */
export function pickOption(
  step: Extract<Step, { options: FreeSlot[] }>,
  slot: FreeSlot,
  names: Names
) {
  return propose(step.choice, slot, names);
}

const PART: Record<string, [number, number]> = {
  morning: [0, 12 * 60],
  afternoon: [12 * 60, 17 * 60],
  evening: [17 * 60, 24 * 60],
};

export async function nextStep(
  u: Understood,
  port: Port,
  { now, zone }: { now: Date; zone: string }
): Promise<Step> {
  const clock = (iso: string) => dayjs(iso).tz(zone).format('HH:mm');
  const when = (iso: string) =>
    dayjs(iso).tz(zone).format('dddd D MMMM, HH:mm');
  const nameOf = (id: string) =>
    port.providers.find((p) => p.id === id)?.displayName ?? 'the provider';

  if (u.intent === 'help') return { kind: 'say', text: HELP };
  switch (refusalReason(u)) {
    case 'out-of-scope':
      return {
        kind: 'say',
        text: 'I can only help with your visits here. ' + HELP,
      };
    case 'bulk':
      return {
        kind: 'say',
        text: 'I change one reservation at a time, so nothing happens by mistake. Which one do you mean?',
      };
    case 'other-person':
      return {
        kind: 'say',
        text: 'I can only see and change your own visits. The other person needs to sign in and ask for theirs.',
      };
    case 'veto':
      return {
        kind: 'say',
        text: 'I want to be sure before I change anything. Tell me in one sentence: book, move or cancel your own visit, and when.',
      };
    case 'unsure':
      return {
        kind: 'say',
        text: 'Do you want to book, move or cancel a visit, or see your bookings?',
      };
  }

  const upcoming = async () =>
    (await port.bookings())
      .filter(
        (b) =>
          (b.status === 'confirmed' || b.status === 'held') &&
          Date.parse(b.startsAt) > now.getTime()
      )
      .filter((b) => !u.providerId || b.providerId === u.providerId)
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));

  if (u.intent === 'list') {
    let mine = await upcoming();
    if (u.date)
      mine = mine.filter(
        (b) => dayjs(b.startsAt).tz(zone).format('YYYY-MM-DD') === u.date
      );
    return {
      kind: 'say',
      text: mine.length
        ? 'Your bookings: ' +
          mine
            .map((b) => when(b.startsAt) + ' with ' + nameOf(b.providerId))
            .join('; ') +
          '.'
        : 'You have no upcoming bookings' + (u.date ? ' that day.' : '.'),
    };
  }

  // Free times on the asked day, near the asked time or part of the day.
  const choose = async (providerId: string, date: string) => {
    const free = (await port.slots(providerId, date)).filter(
      (s) => s.status === 'free' && Date.parse(s.startsAt) > now.getTime()
    );
    if (u.time) {
      const exact = free.find((s) => clock(s.startsAt) === u.time);
      if (exact) return { exact, near: [] as FreeSlot[] };
      const [h, m] = u.time.split(':').map(Number);
      const target = h * 60 + m;
      const minutes = (s: FreeSlot) => {
        const d = dayjs(s.startsAt).tz(zone);
        return d.hour() * 60 + d.minute();
      };
      const near = [...free].sort(
        (a, b) => Math.abs(minutes(a) - target) - Math.abs(minutes(b) - target)
      );
      // The three nearest, read out in time order.
      const three = near
        .slice(0, 3)
        .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
      return { exact: undefined, near: three };
    }
    const [from, to] = u.partOfDay ? PART[u.partOfDay] : [0, 24 * 60];
    const within = free.filter((s) => {
      const d = dayjs(s.startsAt).tz(zone);
      const min = d.hour() * 60 + d.minute();
      return min >= from && min < to;
    });
    return { exact: undefined, near: within.slice(0, 3) };
  };

  const offer = (near: FreeSlot[], date: string, choice: Choice): Step =>
    near.length
      ? {
          kind: 'say' as const,
          text:
            (u.time ? u.time + ' is not free. ' : '') +
            'Free on ' +
            dayjs.tz(date, zone).format('dddd D MMMM') +
            ': ' +
            near.map((s) => clock(s.startsAt)).join(', ') +
            '. Which one?',
          options: near,
          choice,
        }
      : {
          kind: 'say' as const,
          text: 'Nothing is free that day. Try another day.',
        };

  if (u.intent === 'book') {
    const providerId =
      u.providerId ??
      (port.providers.length === 1 ? port.providers[0].id : undefined);
    if (!providerId)
      return {
        kind: 'say',
        text:
          'Who would you like to see? ' +
          port.providers.map((p) => p.displayName).join(' or ') +
          '?',
      };
    if (!u.date) return { kind: 'say', text: 'Which day would suit you?' };
    const { exact, near } = await choose(providerId, u.date);
    const choice: Choice = { type: 'book', providerId };
    if (!exact) return offer(near, u.date, choice);
    return propose(choice, exact, { providers: port.providers, zone });
  }

  // move and cancel act on one of the client's own bookings.
  let mine = await upcoming();
  const target = u.intent === 'move' ? undefined : u.date;
  if (target)
    mine = mine.filter(
      (b) => dayjs(b.startsAt).tz(zone).format('YYYY-MM-DD') === target
    );
  if (u.intent === 'cancel' && u.time)
    mine = mine.filter((b) => clock(b.startsAt) === u.time);
  if (mine.length === 0)
    return {
      kind: 'say',
      text: 'I could not find an upcoming booking of yours that matches.',
    };
  if (mine.length > 1)
    return {
      kind: 'say',
      text:
        'Which booking? ' +
        mine
          .map((b) => when(b.startsAt) + ' with ' + nameOf(b.providerId))
          .join('; ') +
        '.',
    };
  const booking = mine[0];

  if (u.intent === 'cancel')
    return {
      kind: 'confirm',
      text:
        (u.implicit ? "It sounds like you can't come. " : '') +
        'Cancel your visit on ' +
        when(booking.startsAt) +
        ' with ' +
        nameOf(booking.providerId) +
        '?',
      action: { type: 'cancel', booking },
    };

  if (!u.date || !u.time)
    return {
      kind: 'say',
      text:
        'To which day and time should I move your visit on ' +
        when(booking.startsAt) +
        '?',
    };
  const { exact, near } = await choose(booking.providerId, u.date);
  const choice: Choice = { type: 'move', booking };
  if (!exact) return offer(near, u.date, choice);
  return propose(choice, exact, { providers: port.providers, zone });
}
