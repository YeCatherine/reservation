import { chromium, expect, test, type BrowserContext } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chooseDay, laDay, notice, publish, times, ZONE } from './helpers';

/**
 * The installed app across a browser restart: one Chromium profile on
 * disk, closed and reopened offline (production build, service worker).
 */
const profiles: string[] = [];
test.afterAll(() => {
  for (const dir of profiles) rmSync(dir, { recursive: true, force: true });
});

async function launch(baseURL: string, dir: string, offline = false) {
  return chromium.launchPersistentContext(dir, {
    baseURL,
    offline,
    timezoneId: ZONE,
    locale: 'en-US',
  });
}

async function profile() {
  const dir = mkdtempSync(path.join(tmpdir(), 'reservation-device-'));
  profiles.push(dir);
  return dir;
}

/** Opens /book and waits until the service worker is active. */
async function openBook(context: BrowserContext) {
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto('/book');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  return page;
}

test('the app is installable', async ({ page }) => {
  await page.goto('/book');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const cdp = await page.context().newCDPSession(page);
  const { installabilityErrors } = await cdp.send(
    'Page.getInstallabilityErrors'
  );
  expect(installabilityErrors).toEqual([]);
  const manifest = await (
    await page.request.get('/manifest.webmanifest')
  ).json();
  expect(manifest).toMatchObject({
    name: 'Scheduling App',
    start_url: '/book',
    display: 'standalone',
  });
});

test('reopened offline, it shows the saved schedule and cannot book', async ({
  baseURL,
  request,
}) => {
  await publish(request, 6, '10:00', '10:30');
  const dir = await profile();

  // Online: sign in, open day 6 and book 10:00.
  const first = await launch(baseURL!, dir);
  const page = await openBook(first);
  await page.getByRole('button', { name: 'Continue as Client One' }).click();
  await page.getByRole('button', { name: 'Provider A' }).click();
  await chooseDay(page, 6);
  await times(page)
    .getByRole('button', { name: '10:00 AM', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Confirm booking at 10:00 AM' })
    .click();
  await expect(notice(page)).toContainText('Booked');
  await first.close();

  // Offline, after a restart.
  const second = await launch(baseURL!, dir, true);
  const offline = second.pages()[0] ?? (await second.newPage());
  await offline.goto('/book');
  await expect(offline.getByRole('status')).toContainText(
    'You are offline. Showing your schedule as saved on'
  );
  await expect(offline.getByText('Signed in as Client One')).toBeVisible();
  const day = laDay(6).format('ddd D MMM');
  const bookings = offline.getByRole('list', { name: 'Your bookings' });
  await expect(bookings).toContainText(
    `${day}, 10:00 AM – 10:15 AM · Provider A`
  );
  await expect(
    bookings.getByRole('button', { name: `Cancel ${day}, 10:00 AM` })
  ).toBeDisabled();

  await offline.getByRole('button', { name: 'Provider A' }).click();
  await chooseDay(offline, 6);
  await expect(
    times(offline).getByRole('button', { name: '10:00 AM, taken' })
  ).toBeDisabled();
  await times(offline)
    .getByRole('button', { name: '10:15 AM', exact: true })
    .click();
  // Selecting works; booking does not.
  await expect(
    offline.getByRole('button', { name: 'Confirm booking at 10:15 AM' })
  ).toBeDisabled();
  // A day never opened online was not saved.
  await chooseDay(offline, 5);
  await expect(
    offline.getByText('Times for this day are not saved on this device.')
  ).toBeVisible();

  // Back online: fresh data and booking again.
  await second.setOffline(false);
  await expect(offline.getByRole('status')).toHaveCount(0);
  await chooseDay(offline, 6);
  await times(offline)
    .getByRole('button', { name: '10:15 AM', exact: true })
    .click();
  await expect(
    offline.getByRole('button', { name: 'Confirm booking at 10:15 AM' })
  ).toBeEnabled();
  await second.close();
});

test('signing out removes the saved schedule from the device', async ({
  baseURL,
}) => {
  const dir = await profile();
  const first = await launch(baseURL!, dir);
  const page = await openBook(first);
  await page.getByRole('button', { name: 'Continue as Client Two' }).click();
  await expect(page.getByText('Signed in as Client Two')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Your bookings' })
  ).toBeVisible();
  const saved = () =>
    page.evaluate(() =>
      Object.keys(localStorage).filter((k) => k.startsWith('reservation.'))
    );
  await expect.poll(async () => (await saved()).length).toBeGreaterThan(1);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect.poll(saved).toEqual([]);
  expect(
    await page.evaluate(async () =>
      (await caches.keys()).filter((n) => n.startsWith('reservation-private'))
    )
  ).toEqual([]);
  await first.close();

  // Reopened offline: signed out, nothing from the old schedule.
  const second = await launch(baseURL!, dir, true);
  const offline = second.pages()[0] ?? (await second.newPage());
  await offline.goto('/book');
  await expect(
    offline.getByRole('button', { name: 'Continue as Client One' })
  ).toBeVisible();
  await expect(offline.getByText('Your bookings')).toHaveCount(0);
  await second.close();
});
