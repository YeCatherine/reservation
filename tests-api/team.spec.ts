import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { dayjs, laDay, publish } from './helpers';

/** A day far enough ahead to be free of the other specs' opening hours. */
const DAY = 16;

async function signIn(page: Page, who: 'A' | 'B') {
  await page.goto('/schedule');
  await page
    .getByRole('button', { name: `Continue as Provider ${who}` })
    .click();
  await expect(page.getByText(`Signed in as Provider ${who}`)).toBeVisible();
}

const signOut = (page: Page) =>
  page.getByRole('button', { name: 'Sign out', exact: true }).click();

/** Clicks "Next week" until the week holding the day is shown. */
async function showWeekOf(page: Page, offset: number) {
  const monday = (d: dayjs.Dayjs) => d.subtract((d.day() + 6) % 7, 'day');
  const weeks = monday(laDay(offset)).diff(monday(laDay(0)), 'week');
  await page.getByRole('button', { name: 'This week' }).click();
  for (let i = 0; i < weeks; i++) {
    await page.getByRole('button', { name: 'Next week' }).click();
  }
}

const teamNotice = (page: Page) =>
  page.locator('#team-notice').getByRole('alert');
const weekHours = (page: Page) =>
  page.getByRole('list', { name: 'Opening hours this week' });

/** Gives Provider B access to Provider A's calendar, from the keyboard. */
async function grant(page: Page, access: 'view' | 'manage') {
  await page.getByLabel('Provider handle').fill('provider2');
  await page.getByLabel('Access').selectOption(access);
  await page.getByLabel('Provider handle').press('Enter');
}

test('a provider shares their calendar to view, then to manage, then takes it back', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await publish(request, DAY, '10:00', '11:00');

  // Provider A lets Provider B view the calendar.
  await signIn(page, 'A');
  await expect(page.getByText('No one is on your team yet.')).toBeVisible();
  await grant(page, 'view');
  await expect(teamNotice(page)).toHaveText(
    'Provider B can now view your calendar.'
  );
  await expect(
    page.getByRole('list', { name: 'Your team' }).getByRole('listitem')
  ).toHaveText([/Provider Bprovider2 · Can view/]);
  const axe = await new AxeBuilder({ page })
    .include('section[aria-labelledby="team-heading"]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(axe.violations).toEqual([]);
  await signOut(page);

  // Provider B sees it, in Provider A's zone, and cannot change it.
  await signIn(page, 'B');
  await page
    .getByLabel('Calendar')
    .selectOption({ label: 'Provider A (can view)' });
  await expect(page.locator('#shared-calendar')).toHaveText(
    "You are working on Provider A's calendar. You can view it but not change it."
  );
  await expect(page.getByText('Times in Pacific time').first()).toBeVisible();
  await showWeekOf(page, DAY);
  await expect(weekHours(page)).toContainText('10:00 AM – 11:00 AM');
  await expect(page.getByRole('button', { name: /^Withdraw/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Publish' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Your team' })).toHaveCount(0);
  // Back on B's own calendar (New York), A's hours are not there.
  await page.getByLabel('Calendar').selectOption({ label: 'Your calendar' });
  await expect(page.getByText('Times in Eastern time').first()).toBeVisible();
  await expect(page.locator('#shared-calendar')).toHaveCount(0);
  await signOut(page);

  // Provider A upgrades B to manage.
  await signIn(page, 'A');
  await grant(page, 'manage');
  await expect(teamNotice(page)).toHaveText(
    'Provider B can now manage your calendar.'
  );
  await signOut(page);

  // Provider B adds opening hours to A's calendar, from the keyboard.
  await signIn(page, 'B');
  await page
    .getByLabel('Calendar')
    .selectOption({ label: 'Provider A (can manage)' });
  await page.getByLabel('Date').fill(laDay(DAY).format('YYYY-MM-DD'));
  await page.getByLabel('From').fill('13:00');
  await page.getByLabel('To').fill('14:00');
  await page.getByLabel('To').press('Enter');
  await expect(
    page.locator('#schedule-notice').getByRole('alert')
  ).toContainText(
    `Published ${laDay(DAY).format('ddd D MMM')}, 1:00 PM – 2:00 PM (4 times).`
  );
  await signOut(page);

  // Provider A sees them, then removes B; B's access ends.
  await signIn(page, 'A');
  await showWeekOf(page, DAY);
  await expect(weekHours(page)).toContainText('1:00 PM – 2:00 PM');
  await page.getByRole('button', { name: 'Remove Provider B' }).click();
  await expect(teamNotice(page)).toHaveText(
    'Provider B no longer has access to your calendar.'
  );
  await signOut(page);
  await signIn(page, 'B');
  await expect(page.getByRole('heading', { name: 'Your team' })).toBeVisible();
  await expect(page.getByLabel('Calendar')).toHaveCount(0);
});
