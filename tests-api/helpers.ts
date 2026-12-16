import {
  expect,
  type APIRequestContext,
  type Browser,
  type Page,
} from '@playwright/test';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
import { API_URL } from '../playwright.api.config';

export { dayjs };

dayjs.extend(utc);
dayjs.extend(timezone);

export const ZONE = 'America/Los_Angeles';
/** Client Two's profile zone (fixtures): the page shows times there. */
export const ZONE_TWO = 'Europe/Berlin';

/** How a time given in LA local "HH:mm" on a day reads in another zone. */
export const shown = (offset: number, hhmm: string, zone: string) =>
  dayjs
    .tz(`${laDay(offset).format('YYYY-MM-DD')}T${hhmm}`, ZONE)
    .tz(zone)
    .format('h:mm A');

/** A day from today in Los Angeles (the fixture clients' zone). */
export const laDay = (offset: number) =>
  dayjs().tz(ZONE).startOf('day').add(offset, 'day');

export async function token(request: APIRequestContext, handle: string) {
  const res = await request.post(`${API_URL}/auth/demo-login`, {
    data: { handle },
  });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).token as string;
}

/** Provider A publishes a window on a day, local LA times "HH:mm". */
export async function publish(
  request: APIRequestContext,
  offset: number,
  from: string,
  to: string
) {
  const at = (hhmm: string) =>
    dayjs.tz(`${laDay(offset).format('YYYY-MM-DD')}T${hhmm}`, ZONE);
  const res = await request.post(`${API_URL}/availability`, {
    headers: { Authorization: `Bearer ${await token(request, 'provider1')}` },
    data: {
      startsAt: at(from).toISOString(),
      endsAt: at(to).toISOString(),
      timezone: ZONE,
    },
  });
  expect(res.status()).toBe(201);
}

export async function openAs(
  page: Page,
  who: 'One' | 'Two',
  dayOffset: number
) {
  await page.goto('/book');
  await page.getByRole('button', { name: `Continue as Client ${who}` }).click();
  await page.getByRole('button', { name: 'Provider A' }).click();
  await chooseDay(page, dayOffset);
}

export async function chooseDay(page: Page, offset: number) {
  const d = laDay(offset);
  await page
    .getByRole('group', { name: 'Select a date' })
    .getByRole('button', { name: `${d.format('ddd D')} ${d.format('MMMM')}` })
    .click();
}

/** The booking page's own message (not a global toast). */
export const notice = (page: Page) =>
  page.locator('#booking-notice').getByRole('alert');

export const times = (page: Page) =>
  page.getByRole('group', { name: 'Select a time' });

export async function newClient(
  browser: Browser,
  who: 'One' | 'Two',
  day: number
) {
  const context = await browser.newContext({ timezoneId: ZONE });
  const page = await context.newPage();
  await openAs(page, who, day);
  return { context, page };
}
