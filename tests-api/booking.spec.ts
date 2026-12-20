import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  dayjs,
  laDay,
  newClient,
  notice,
  openAs,
  publish,
  shown,
  times,
  token,
  ZONE,
  ZONE_TWO,
} from './helpers';
import { API_URL } from '../playwright.api.config';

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
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem('reservation.session.v1')!).token
  );
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Continue as Client One' })
  ).toBeVisible();
  // The session ended on the server: a copy of the token no longer works.
  await expect
    .poll(async () =>
      (
        await page.request.get(`${API_URL}/me`, {
          headers: { Authorization: `Bearer ${saved}` },
        })
      ).status()
    )
    .toBe(401);
  // The session and the saved schedule are gone from this device.
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((k) => k.startsWith('reservation.'))
    )
  ).toEqual([]);
});

test('signing out everywhere ends the other sessions of that person only', async ({
  page,
  request,
}) => {
  const otherDevice = await token(request, 'client1');
  const someoneElse = await token(request, 'client2');
  const me = (t: string) =>
    request.get(`${API_URL}/me`, { headers: { Authorization: `Bearer ${t}` } });
  expect((await me(otherDevice)).status()).toBe(200);
  await page.goto('/book');
  await page.getByRole('button', { name: 'Continue as Client One' }).click();
  await page.getByRole('button', { name: 'Sign out everywhere' }).click();
  await expect(
    page.getByRole('button', { name: 'Continue as Client One' })
  ).toBeVisible();
  await expect.poll(async () => (await me(otherDevice)).status()).toBe(401);
  expect((await me(someoneElse)).status()).toBe(200);
});
