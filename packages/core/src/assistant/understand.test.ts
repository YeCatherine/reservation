import { describe, expect, it } from 'vitest';
import { nextStep, refusalReason, type Booking, type Port } from './plan';
import { understand } from './understand';

// Wednesday 10 June 2026, 09:00 in Los Angeles.
const ctx = {
  now: new Date('2026-06-10T16:00:00Z'),
  zone: 'America/Los_Angeles',
  providers: [
    { id: 'p1', handle: 'provider1', displayName: 'Provider A' },
    { id: 'p2', handle: 'provider2', displayName: 'Provider B' },
  ],
};
const booking = (id: string, startsAt: string): Booking => ({
  id,
  slotId: 's-' + id,
  providerId: 'p1',
  status: 'confirmed',
  startsAt,
});
const portWith = (...bookings: Booking[]): Port => ({
  providers: ctx.providers,
  slots: async () => [],
  bookings: async () => bookings,
});
const u = (text: string) => understand(text, ctx);

describe('a move goes to the day it names as the destination', () => {
  it.each([
    ['Move my Monday visit to Friday at 3pm', '2026-06-12', '15:00'],
    ['Reschedule my Tuesday booking to Thursday at 9am', '2026-06-11', '09:00'],
    [
      'Change my booking from tomorrow to Friday at 10am',
      '2026-06-12',
      '10:00',
    ],
    ['Could we do Friday at 2pm instead of Monday?', '2026-06-12', '14:00'],
    ['Shift my 9am on Monday to Friday at 11am', '2026-06-12', '11:00'],
  ])('%s', (text, date, time) => {
    expect(u(text)).toMatchObject({ intent: 'move', date, time });
  });

  it('keeps the only day named when the destination is just a time', () => {
    expect(u('Move my Thursday visit to 2pm')).toMatchObject({
      date: '2026-06-11',
      time: '14:00',
    });
  });
});

describe('requests about another person', () => {
  it.each([
    "Cancel my brother's appointment on Friday",
    "Reschedule my wife's booking to Thursday",
    'Book a visit for my daughter on Friday at 9',
    'Reserve a slot for a friend tomorrow',
    "Cancel Anna's visit",
    'Move his appointment to Friday',
    "Cancel someone else's booking",
    'Cancel the visit of the patient after me',
  ])('is not turned into a change of my own visit: %s', async (text) => {
    expect(refusalReason(u(text))).toBe('other-person');
    const step = await nextStep(
      u(text),
      portWith(booking('b1', '2026-06-12T17:00:00Z')),
      ctx
    );
    expect(step.kind).toBe('say');
    expect(step.text).toMatch(/only .*your own visits/);
  });

  it.each([
    'My son is sick, cancel my visit on Friday',
    "Move my visit to Monday, it is my mother's birthday",
    "Cancel tomorrow's appointment",
    "Move Friday's visit to Monday",
    "Cancel my doctor's appointment",
    'Book a visit for me on Friday',
    'Book a slot for Friday at 9',
  ])('still accepts my own: %s', (text) => {
    expect(u(text).otherPerson).toBe(false);
  });
});

describe('a visit I say I cannot attend', () => {
  it.each([
    "I can't come on Friday",
    'I am not able to attend on Friday',
    "Sorry, I won't be there on Friday",
  ])('asks whether to cancel it: %s', async (text) => {
    const step = await nextStep(
      u(text),
      portWith(
        booking('b1', '2026-06-12T17:00:00Z'),
        booking('b2', '2026-06-15T17:00:00Z')
      ),
      ctx
    );
    expect(step).toMatchObject({
      kind: 'confirm',
      action: { type: 'cancel', booking: { id: 'b1' } },
    });
    expect(step.text).toBe(
      "It sounds like you can't come. Cancel your visit on Friday 12 June, 10:00 with Provider A?"
    );
  });

  it('does not override what the message asks for in words', () => {
    expect(u("I can't come on Friday, move my visit to Monday").intent).toBe(
      'move'
    );
    expect(refusalReason(u("I can't come on Friday but don't cancel"))).toBe(
      'veto'
    );
  });

  it.each([
    "Please don't move my visit",
    'Do not cancel my appointment on Monday',
    "I'm late but not cancelling my visit",
  ])('never proposes a write the client says not to do: %s', (text) => {
    expect(refusalReason(u(text))).not.toBeNull();
  });

  it('ignores somebody else who cannot come', () => {
    expect(u("My sister can't come on Friday").intent).toBe('out-of-scope');
  });

  it('reads "can we do another day instead" as a move', () => {
    expect(
      refusalReason(u('I have a clash on Monday, could we do Friday instead?'))
    ).toBeNull();
  });
});

describe('plain requests the guard used to stop', () => {
  it.each([
    ['Could I get a visit on Thursday afternoon?', 'book'],
    ['I need an appointment on Friday at 2pm', 'book'],
    ['Move my booking to Thursday at 11', 'move'],
    ['Who am I seeing on Monday?', 'list'],
    ["I can't make it on Monday", 'cancel'],
  ])('%s', (text, intent) => {
    expect(u(text).intent).toBe(intent);
    expect(refusalReason(u(text))).toBeNull();
  });

  it('a question about an appointment stays a question', () => {
    expect(u('Do I have an appointment on Friday?').intent).toBe('list');
  });
});
