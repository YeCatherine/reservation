import AxeBuilder from '@axe-core/playwright';
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type Page,
} from '@playwright/test';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
import { API_URL } from '../playwright.api.config';

dayjs.extend(utc);
dayjs.extend(timezone);

const ZONE = 'America/Los_Angeles';
/** Client Two's profile zone (fixtures): the page shows times there. */
const ZONE_TWO = 'Europe/Berlin';

/** How a time given in LA local "HH:mm" on a day reads in another zone. */
const shown = (offset: number, hhmm: string, zone: string) =>
  dayjs
    .tz(`${laDay(offset).format('YYYY-MM-DD')}T${hhmm}`, ZONE)
    .tz(zone)
    .format('h:mm A');

/** A day from today in Los Angeles (the fixture clients' zone). */
const laDay = (offset: number) =>
  dayjs().tz(ZONE).startOf('day').add(offset, 'day');

async function token(request: APIRequestContext, handle: string) {
  const res = await request.post(`${API_URL}/auth/demo-login`, {
    data: { handle },
  });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).token as string;
}

/** Provider A publishes a window on a day, local LA times "HH:mm". */
async function publish(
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

async function openAs(page: Page, who: 'One' | 'Two', dayOffset: number) {
  await page.goto('/book');
  await page.getByRole('button', { name: `Continue as Client ${who}` }).click();
  await page.getByRole('button', { name: 'Provider A' }).click();
  await chooseDay(page, dayOffset);
}

async function chooseDay(page: Page, offset: number) {
  const d = laDay(offset);
  await page
    .getByRole('group', { name: 'Select a date' })
    .getByRole('button', { name: `${d.format('ddd D')} ${d.format('MMMM')}` })
    .click();
}

/** The booking page's own message (not a global toast). */
const notice = (page: Page) =>
  page.locator('#booking-notice').getByRole('alert');

const times = (page: Page) =>
  page.getByRole('group', { name: 'Select a time' });

async function newClient(browser: Browser, who: 'One' | 'Two', day: number) {
  const context = await browser.newContext({ timezoneId: ZONE });
  const page = await context.newPage();
  await openAs(page, who, day);
  return { context, page };
}

test('a client books a time, sees it, and cancels it', async ({
  page,
  request,
}) => {
  await publish(request, 1, '09:00', '10:00');
  await openAs(page, 'One', 1);
  await expect(page.getByText('Times in Pacific time')).toBeVisible();
  await times(page)
    .getByRole('button', { name: '9:30 AM', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Confirm booking at 9:30 AM' })
    .click();
  await expect(notice(page)).toContainText(
    `Booked ${laDay(1).format('ddd D MMM')}, 9:30 AM with Provider A.`
  );
  const bookings = page.getByRole('list', { name: 'Your bookings' });
  await expect(bookings).toContainText('9:30 AM – 9:45 AM · Provider A');
  await expect(bookings).toContainText('Confirmed');
  await expect(
    times(page).getByRole('button', { name: '9:30 AM, taken' })
  ).toBeDisabled();

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);

  await bookings.getByRole('button', { name: /^Cancel/ }).click();
  await expect(notice(page)).toContainText('Cancelled');
  await expect(page.getByText('No upcoming bookings.')).toBeVisible();
  await expect(
    times(page).getByRole('button', { name: '9:30 AM', exact: true })
  ).toBeEnabled();
});

test('a time taken meanwhile is refused, with nearby free times offered', async ({
  browser,
  request,
}) => {
  await publish(request, 2, '09:00', '10:00');
  const one = await newClient(browser, 'One', 2);
  const two = await newClient(browser, 'Two', 2);
  // Client One's list still shows 9:15 free when Client Two books it.
  await expect(
    times(one.page).getByRole('button', { name: '9:15 AM', exact: true })
  ).toBeEnabled();
  // Client Two books the same instant, shown in Berlin time.
  const twoAt = shown(2, '09:15', ZONE_TWO);
  await times(two.page)
    .getByRole('button', { name: twoAt, exact: true })
    .click();
  await two.page
    .getByRole('button', { name: `Confirm booking at ${twoAt}` })
    .click();
  await expect(notice(two.page)).toContainText('Booked');

  await times(one.page)
    .getByRole('button', { name: '9:15 AM', exact: true })
    .click();
  await one.page
    .getByRole('button', { name: 'Confirm booking at 9:15 AM' })
    .click();
  const warning = notice(one.page);
  await expect(warning).toContainText(
    '9:15 AM was just taken by someone else. Nearby free times:'
  );
  const day = laDay(2).format('ddd D MMM');
  await expect(warning.getByRole('button')).toHaveText([
    `${day}, 9:00 AM`,
    `${day}, 9:30 AM`,
    `${day}, 9:45 AM`,
  ]);
  // The refreshed list now shows 9:15 as taken.
  await expect(
    times(one.page).getByRole('button', { name: '9:15 AM, taken' })
  ).toBeDisabled();
  await warning.getByRole('button', { name: `${day}, 9:30 AM` }).click();
  await one.page
    .getByRole('button', { name: 'Confirm booking at 9:30 AM' })
    .click();
  await expect(notice(one.page)).toContainText(`Booked ${day}, 9:30 AM`);
  await one.context.close();
  await two.context.close();
});

test('when the day is full, the nearest free time on another day is offered', async ({
  browser,
  request,
}) => {
  await publish(request, 3, '11:00', '11:15');
  await publish(request, 4, '11:00', '11:30');
  const one = await newClient(browser, 'One', 3);
  const two = await newClient(browser, 'Two', 3);
  const twoAt = shown(3, '11:00', ZONE_TWO);
  await times(two.page)
    .getByRole('button', { name: twoAt, exact: true })
    .click();
  await two.page
    .getByRole('button', { name: `Confirm booking at ${twoAt}` })
    .click();
  await expect(notice(two.page)).toContainText('Booked');

  await times(one.page)
    .getByRole('button', { name: '11:00 AM', exact: true })
    .click();
  await one.page
    .getByRole('button', { name: 'Confirm booking at 11:00 AM' })
    .click();
  const next = `${laDay(4).format('ddd D MMM')}, 11:00 AM`;
  const warning = notice(one.page);
  await expect(warning).toContainText('11:00 AM was just taken');
  await warning.getByRole('button', { name: next }).click();
  // The date moves to that day and the time is selected.
  await expect(
    one.page.getByRole('button', { name: 'Confirm booking at 11:00 AM' })
  ).toBeEnabled();
  await expect(
    one.page
      .getByRole('group', { name: 'Select a date' })
      .getByRole('button', { pressed: true })
  ).toContainText(laDay(4).format('D'));
  await one.page
    .getByRole('button', { name: 'Confirm booking at 11:00 AM' })
    .click();
  await expect(notice(one.page)).toContainText(`Booked ${next}`);
  await one.context.close();
  await two.context.close();
});

test('a retry after a lost answer books once, not twice', async ({
  page,
  request,
}) => {
  await publish(request, 5, '13:00', '13:30');
  await openAs(page, 'One', 5);
  // The first hold reaches the server, but its answer is lost.
  let dropped = false;
  await page.route(`${API_URL}/reservations`, async (route) => {
    if (route.request().method() === 'POST' && !dropped) {
      dropped = true;
      await route.fetch();
      await route.abort('connectionreset');
      return;
    }
    await route.continue();
  });
  await times(page)
    .getByRole('button', { name: '1:00 PM', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Confirm booking at 1:00 PM' })
    .click();
  await expect(notice(page)).toContainText('retrying will not book twice');
  await page
    .getByRole('button', { name: 'Confirm booking at 1:00 PM' })
    .click();
  await expect(notice(page)).toContainText('Booked');

  const res = await request.get(`${API_URL}/reservations`, {
    headers: { Authorization: `Bearer ${await token(request, 'client1')}` },
  });
  const mine = (await res.json()) as { startsAt: string; status: string }[];
  const at1pm = mine.filter(
    (r) =>
      dayjs(r.startsAt).tz(ZONE).format('YYYY-MM-DD HH:mm') ===
      `${laDay(5).format('YYYY-MM-DD')} 13:00`
  );
  expect(at1pm.map((r) => r.status)).toEqual(['confirmed']);
});

test('signing out forgets the session', async ({ page }) => {
  await page.goto('/book');
  await page.getByRole('button', { name: 'Continue as Client One' }).click();
  await expect(page.getByText('Signed in as Client One')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Signed in as Client One')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(
    page.getByRole('button', { name: 'Continue as Client One' })
  ).toBeVisible();
  expect(
    await page.evaluate(() => sessionStorage.getItem('reservation.session.v1'))
  ).toBeNull();
});
