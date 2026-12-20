import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { dayjs, laDay, token, ZONE } from './helpers';
import { API_URL } from '../playwright.api.config';

/** A day far enough ahead to be free of the other specs' opening hours. */
const DAY = 10;
const date = (offset: number) => laDay(offset).format('YYYY-MM-DD');

async function signInProvider(page: Page) {
  await page.goto('/schedule');
  await page.getByRole('button', { name: 'Continue as Provider A' }).click();
  await expect(page.getByText('Signed in as Provider A')).toBeVisible();
}

async function publishHours(
  page: Page,
  offset: number,
  from: string,
  to: string
) {
  await page.getByLabel('Date').fill(date(offset));
  await page.getByLabel('From').fill(from);
  await page.getByLabel('To').fill(to);
  // Submitted from the keyboard.
  await page.getByLabel('To').press('Enter');
}

/** Clicks "Next week" until the week holding the day is shown. */
async function showWeekOf(page: Page, offset: number) {
  const monday = (d: dayjs.Dayjs) => d.subtract((d.day() + 6) % 7, 'day');
  const weeks = monday(laDay(offset)).diff(monday(laDay(0)), 'week');
  await page.getByRole('button', { name: 'This week' }).click();
  for (let i = 0; i < weeks; i++) {
    await page.getByRole('button', { name: 'Next week' }).click();
  }
}

const notice = (page: Page) =>
  page.locator('#schedule-notice').getByRole('alert');

/** Where an hour line is, measured from the hour label in the gutter. */
async function hourLineY(page: Page, hour: number) {
  const box = await page.locator(`[data-hour="${hour}"]`).boundingBox();
  return box!.y + box!.height / 2;
}

test('opening hours and bookings sit at their exact times in the week', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInProvider(page);
  await expect(page.getByText('Times in Pacific time').first()).toBeVisible();
  await publishHours(page, DAY, '13:00', '14:00');
  await expect(notice(page)).toContainText(
    `Published ${laDay(DAY).format('ddd D MMM')}, 1:00 PM – 2:00 PM (4 times).`
  );

  // A client books 1:15 PM through the API.
  const client = await token(request, 'client1');
  const auth = { Authorization: `Bearer ${client}` };
  const providers = await (
    await request.get(`${API_URL}/providers`, { headers: auth })
  ).json();
  const providerA = providers.find(
    (p: { handle: string }) => p.handle === 'provider1'
  );
  const from = dayjs.tz(`${date(DAY)}T13:00`, ZONE).toISOString();
  const to = dayjs.tz(`${date(DAY)}T14:00`, ZONE).toISOString();
  const slots = await (
    await request.get(`${API_URL}/providers/${providerA.id}/slots`, {
      headers: auth,
      params: { from, to },
    })
  ).json();
  const at115 = slots.find(
    (s: { startsAt: string }) =>
      dayjs(s.startsAt).tz(ZONE).format('HH:mm') === '13:15'
  );
  const held = await request.post(`${API_URL}/reservations`, {
    headers: auth,
    data: { slotId: at115.id, idempotencyKey: `schedule-${Date.now()}` },
  });
  expect(held.status()).toBe(201);
  const confirmed = await request.post(
    `${API_URL}/reservations/${(await held.json()).id}/confirm`,
    { headers: auth }
  );
  expect(confirmed.status()).toBe(200);

  await page.reload();
  await showWeekOf(page, DAY);
  const column = page.locator(`ul[data-day="${date(DAY)}"]`);
  const open = column.locator('[data-kind="window"]', {
    hasText: 'Open 1:00 PM – 2:00 PM',
  });
  const booked = column.locator('[data-kind="booking"]', {
    hasText: '1:15 PM Booked',
  });
  const line13 = await hourLineY(page, 13);
  const line14 = await hourLineY(page, 14);
  const openBox = (await open.boundingBox())!;
  const bookedBox = (await booked.boundingBox())!;
  // An hour is 64 px: the window spans 1-2 PM; the visit 1:15-1:30.
  expect(Math.abs(openBox.y - line13)).toBeLessThanOrEqual(1);
  expect(Math.abs(openBox.y + openBox.height - line14)).toBeLessThanOrEqual(1);
  expect(Math.abs(bookedBox.y - (line13 + 16))).toBeLessThanOrEqual(1);
  expect(Math.abs(bookedBox.height - 16)).toBeLessThanOrEqual(1);

  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  // A window with a booking in it cannot be withdrawn.
  const label = `${laDay(DAY).format('ddd D MMM')}, 1:00 PM – 2:00 PM`;
  await page.getByRole('button', { name: `Withdraw ${label}` }).click();
  await expect(notice(page)).toContainText(
    `Not withdrawn: someone has booked a time in ${label}.`
  );
});

test('on a phone the week is an agenda; hours can be withdrawn', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInProvider(page);
  await publishHours(page, DAY + 1, '09:00', '09:30');
  await expect(notice(page)).toContainText('Published');
  const agenda = page.getByRole('region', { name: 'Agenda' });
  const dayList = agenda.getByRole('list', {
    name: laDay(DAY + 1).format('ddd D MMM'),
  });
  await expect(dayList).toContainText(
    '9:00 AM – 9:30 AM · Open for booking (2 times)'
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390);

  // The same hours again overlap.
  await publishHours(page, DAY + 1, '09:00', '09:30');
  await expect(notice(page)).toContainText(
    'Not published: it overlaps opening hours you already have.'
  );
  // The end before the start is caught before sending.
  await publishHours(page, DAY + 1, '11:00', '10:00');
  await expect(notice(page)).toContainText('The end must be after the start.');

  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  const label = `${laDay(DAY + 1).format('ddd D MMM')}, 9:00 AM – 9:30 AM`;
  await page.getByRole('button', { name: `Withdraw ${label}` }).click();
  await expect(notice(page)).toContainText(`Withdrawn ${label}.`);
  await expect(dayList).toHaveCount(0);
});

test('a client signed in is told the schedule is for providers', async ({
  page,
}) => {
  await page.goto('/book');
  await page.getByRole('button', { name: 'Continue as Client Two' }).click();
  await expect(page.getByText('Signed in as Client Two')).toBeVisible();
  await page.goto('/schedule');
  await expect(
    page.getByText(
      'This page is for providers. You are signed in as Client Two.'
    )
  ).toBeVisible();
});

test('the schedule and booking screens pass axe in the dark theme', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // No colour transitions mid-measurement.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signInProvider(page);
  await page.getByRole('button', { name: 'Dark theme' }).click();
  await publishHours(page, DAY + 2, '10:00', '11:00');
  await expect(notice(page)).toContainText('Published');
  for (const view of ['Week', 'Agenda']) {
    await page.getByRole('button', { name: view, exact: true }).click();
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      axe.violations.map(
        (v) => `${view}: ${v.id} ${v.nodes.map((n) => n.target).join(' ')}`
      )
    ).toEqual([]);
  }
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.goto('/book');
  // The theme choice does not survive a reload: choose dark again.
  await page.getByRole('button', { name: 'Dark theme' }).click();
  await page.getByRole('button', { name: 'Continue as Client One' }).click();
  await expect(page.getByText('Signed in as Client One')).toBeVisible();
  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    axe.violations.map(
      (v) => `book: ${v.id} ${v.nodes.map((n) => n.target).join(' ')}`
    )
  ).toEqual([]);
});
