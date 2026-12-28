import { expect, test as base, type Page } from '@playwright/test';
import type { components } from '../packages/api/src/client/schema';

type Schemas = components['schemas'];

/**
 * The Reservation API answered inside the browser, for tests that compare
 * pixels or layouts: the same people, times and clock on every run. What the
 * API itself does is tested against the real one in tests-api.
 *
 * "Now" is Wednesday 10 June 2026, 09:00 in Los Angeles.
 */
export const NOW = new Date('2026-06-10T09:00:00-07:00');
const ZONE = 'America/Los_Angeles';

const person = (
  n: number,
  handle: string,
  displayName: string,
  role: 'provider' | 'client'
): Schemas['User'] => ({
  id: `00000000-0000-4000-8000-0000000000${n}`,
  handle,
  displayName,
  role,
  timezone: ZONE,
});
const providers = [
  person(1, 'provider1', 'Provider A', 'provider'),
  person(2, 'provider2', 'Provider B', 'provider'),
].map((p, i) => ({ ...p, id: `00000000-0000-4000-8000-00000000000${i + 1}` }));
const client = person(11, 'client1', 'Client One', 'client');

const at = (day: number, hour: number, minute = 0) =>
  new Date(Date.UTC(2026, 5, day, hour + 7, minute)).toISOString();

const window = (id: string, day: number, from: number, to: number) => ({
  id,
  providerId: providers[0].id,
  startsAt: at(day, from),
  endsAt: at(day, to),
  timezone: ZONE,
  slotCount: (to - from) * 4,
});
const windows: Schemas['Availability'][] = [
  window('w-thu', 11, 9, 12),
  window('w-fri', 12, 13, 16),
];

export type Who = 'client' | 'provider';

/** Answers the API calls of one page; bookings made in it are kept. */
export async function stubApi(page: Page, signedInAs?: Who): Promise<void> {
  const reservations: Schemas['Reservation'][] = [
    {
      id: 'r-1',
      slotId: at(11, 10),
      providerId: providers[0].id,
      clientId: client.id,
      status: 'confirmed',
      holdExpiresAt: null,
      startsAt: at(11, 10),
      endsAt: at(11, 10, 15),
    },
  ];
  const slots = (from: string, to: string): Schemas['Slot'][] =>
    windows.flatMap((w) =>
      Array.from({ length: w.slotCount }, (_, i) => {
        const startsAt = new Date(
          Date.parse(w.startsAt) + i * 15 * 60_000
        ).toISOString();
        return {
          id: startsAt,
          providerId: w.providerId,
          startsAt,
          endsAt: new Date(Date.parse(startsAt) + 15 * 60_000).toISOString(),
          status: reservations.some(
            (r) => r.slotId === startsAt && r.status !== 'cancelled'
          )
            ? ('taken' as const)
            : ('free' as const),
        };
      }).filter((s) => s.startsAt >= from && s.startsAt < to)
    );

  await page.route('**/stub-api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/stub-api/, '');
    const key = `${request.method()} ${path}`;
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, json: body });

    if (key === 'GET /providers') return json(providers);
    if (key === 'GET /availability') return json(windows);
    if (key === 'GET /reservations') return json(reservations);
    if (key === 'GET /team' || key === 'GET /team/calendars') return json([]);
    if (/^GET \/providers\/.+\/slots$/.test(key))
      return json(
        path.includes(providers[0].id)
          ? slots(url.searchParams.get('from')!, url.searchParams.get('to')!)
          : []
      );
    if (key === 'POST /reservations') {
      const { slotId } = request.postDataJSON() as { slotId: string };
      const held: Schemas['Reservation'] = {
        id: `r-${reservations.length + 1}`,
        slotId,
        providerId: providers[0].id,
        clientId: client.id,
        status: 'held',
        holdExpiresAt: at(10, 9, 30),
        startsAt: slotId,
        endsAt: new Date(Date.parse(slotId) + 15 * 60_000).toISOString(),
      };
      reservations.push(held);
      return json(held, 201);
    }
    const confirm = /^POST \/reservations\/(.+)\/confirm$/.exec(key);
    const found = reservations.find((r) => r.id === confirm?.[1]);
    if (found) {
      found.status = 'confirmed';
      found.holdExpiresAt = null;
      return json(found);
    }
    // An unplanned call fails the test here instead of hanging the page.
    return json({ message: `not stubbed: ${key}` }, 501);
  });

  if (signedInAs) {
    const user = signedInAs === 'client' ? client : providers[0];
    await page.addInitScript(
      (session) =>
        localStorage.setItem('reservation.session.v1', JSON.stringify(session)),
      { token: 'stub', expiresAt: at(10, 21), user }
    );
  }
}

/** Every page starts at {@link NOW}. */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.clock.install({ time: NOW });
    await use(page);
  },
});

export { expect };
