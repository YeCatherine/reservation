import AxeBuilder from '@axe-core/playwright';
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
import {
  API_URL,
  REMOTE_URL,
  REMOTE_V2_URL,
} from '../playwright.remote.config';

dayjs.extend(utc);
dayjs.extend(timezone);

const ZONE = 'America/Los_Angeles';
const laDay = (offset: number) =>
  dayjs().tz(ZONE).startOf('day').add(offset, 'day');

async function token(request: APIRequestContext, handle: string) {
  const res = await request.post(`${API_URL}/auth/demo-login`, {
    data: { handle },
  });
  return (await res.json()).token as string;
}

/** Provider A publishes LA local "HH:mm" hours on a day from today. */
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
  expect([201, 409]).toContain(res.status());
}

const boundary = (page: Page) => page.locator('[data-boundary]');
const inspector = (page: Page) =>
  page.getByRole('complementary', { name: 'Module inspector' });
const remoteRequests = (page: Page) => {
  const seen: string[] = [];
  page.on('request', (r) => {
    if (r.url().startsWith(REMOTE_URL)) seen.push(r.url());
  });
  return seen;
};

/** Books a time on the booking screen, wherever it came from. */
async function book(page: Page, offset: number, time: string) {
  await page.getByRole('button', { name: 'Continue as Client One' }).click();
  await page.getByRole('button', { name: 'Provider A' }).click();
  const d = laDay(offset);
  await page
    .getByRole('group', { name: 'Select a date' })
    .getByRole('button', { name: `${d.format('ddd D')} ${d.format('MMMM')}` })
    .click();
  await page
    .getByRole('group', { name: 'Select a time' })
    .getByRole('button', { name: time, exact: true })
    .click();
  await page
    .getByRole('button', { name: `Confirm booking at ${time}` })
    .click();
  await expect(
    page.locator('#booking-notice').getByRole('alert')
  ).toContainText(`Booked ${d.format('ddd D MMM')}, ${time} with Provider A.`);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await page.evaluate(() => localStorage.clear());
});

test('the booking screen comes from the remote and books against the API', async ({
  page,
  request,
}) => {
  await publish(request, 3, '09:00', '10:00');
  const fetched = remoteRequests(page);
  await page.goto('/book?inspect');
  await expect(boundary(page)).toHaveAttribute('data-boundary', 'remote');
  await expect(inspector(page)).toContainText(
    `Booking: remote "booking" 1.0.0, contract 1.0.0, from ${REMOTE_URL}`
  );
  expect(fetched.some((u) => u.endsWith('/remoteEntry.js'))).toBe(true);
  await book(page, 3, '9:15 AM');
  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
});

test('a remote that does not answer in time is replaced by the built-in booking', async ({
  page,
  request,
}) => {
  await publish(request, 4, '09:00', '10:00');
  await page.route(`${REMOTE_URL}/remoteEntry.js`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 8_000));
    await route.continue().catch(() => undefined);
  });
  const started = Date.now();
  await page.goto('/book?inspect');
  await expect(page.getByText('Loading booking…')).toBeVisible();
  await expect(boundary(page)).toHaveAttribute('data-boundary', 'built-in', {
    timeout: 6_000,
  });
  expect(Date.now() - started).toBeLessThan(7_000);
  await expect(page.getByRole('status')).toHaveText(
    'Showing the built-in booking: the booking module did not answer in time.'
  );
  await expect(inspector(page)).toContainText(
    'Booking: built-in copy (no answer within 3000 ms).'
  );
  // The fallback is the whole screen: its calendar and booking work.
  await book(page, 4, '9:30 AM');
});

test('a remote that fails to load is replaced by the built-in booking', async ({
  page,
}) => {
  await page.route(`${REMOTE_URL}/**`, (route) => route.abort());
  await page.goto('/book');
  await expect(boundary(page)).toHaveAttribute('data-boundary', 'built-in');
  await expect(page.getByRole('status')).toHaveText(
    'Showing the built-in booking: the booking module could not be loaded.'
  );
  await expect(
    page.getByRole('button', { name: 'Continue as Client One' })
  ).toBeVisible();
});

test('a remote built for another contract major is not used', async ({
  page,
}) => {
  // Serve the 2.0.0 build at the address the host was built with.
  await page.route(`${REMOTE_URL}/**`, (route) =>
    route.continue({
      url: route.request().url().replace(REMOTE_URL, REMOTE_V2_URL),
    })
  );
  await page.goto('/book?inspect');
  await expect(boundary(page)).toHaveAttribute('data-boundary', 'built-in');
  await expect(inspector(page)).toContainText(
    'Booking: built-in copy (it implements contract 2.0.0, the host needs 1.x).'
  );
  await expect(page.getByRole('status')).toHaveText(
    'Showing the built-in booking: the booking module is not compatible with this version of the app.'
  );
});

test('rolling back keeps the built-in booking on this device until undone', async ({
  page,
}) => {
  await page.goto('/book?inspect');
  await expect(boundary(page)).toHaveAttribute('data-boundary', 'remote');
  await inspector(page)
    .getByRole('button', { name: 'Roll back to built-in booking' })
    .click();
  await expect(boundary(page)).toHaveAttribute('data-boundary', 'built-in');
  await expect(inspector(page)).toContainText('rolled back on this device');
  // No failure message: this was a choice.
  await expect(page.getByRole('status')).toHaveCount(0);

  const fetched = remoteRequests(page);
  await page.reload();
  await expect(boundary(page)).toHaveAttribute('data-boundary', 'built-in');
  expect(fetched).toEqual([]);

  await inspector(page)
    .getByRole('button', { name: 'Use the remote again' })
    .click();
  await expect(boundary(page)).toHaveAttribute('data-boundary', 'remote');
});

test('the provider calendar does not depend on the remote', async ({
  page,
}) => {
  await page.route(`${REMOTE_URL}/**`, (route) => route.abort());
  await page.goto('/schedule');
  await page.getByRole('button', { name: 'Continue as Provider A' }).click();
  await expect(page.getByText('Signed in as Provider A')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Week' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Opening hours this week' })
  ).toBeVisible();
});
