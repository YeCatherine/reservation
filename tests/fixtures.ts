import { expect, test as base, type Page } from '@playwright/test';

/**
 * Frozen "now" for every test: Wednesday 10 June 2026, 09:00 in Los Angeles.
 * Mirage seeds its availability and reservations relative to the current
 * date, so freezing the clock keeps calendar days, slot labels and the
 * 24-hour booking window deterministic, and keeps every seeded day inside
 * one calendar month.
 */
export const NOW = new Date('2026-06-10T09:00:00-07:00');

/** Day of the month, `offset` days after {@link NOW}, as shown in the calendar. */
export const dayOfMonth = (offset: number): string =>
  String(NOW.getUTCDate() + offset);

export type Role = 'provider' | 'client';

const credentials: Record<Role, { username: string; password: string }> = {
  provider: { username: 'provider1', password: 'provider1' },
  client: { username: 'client1', password: 'client1' },
};

/**
 * Logs in through the real login form. Authentication only lives in React
 * state, so tests must not reload the page afterwards (use in-app links).
 */
export async function loginAs(page: Page, role: Role): Promise<void> {
  const { username, password } = credentials[role];
  await page.goto('/login');
  await page
    .getByRole('group', { name: 'Account type' })
    .getByRole('button', { name: role === 'provider' ? 'Provider' : 'Client' })
    .click();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${role}$`));
}

/** Navigates inside the single-page app without a reload (keeps the session). */
export async function navigateInApp(page: Page, path: string): Promise<void> {
  await page.evaluate((target) => {
    window.history.pushState({}, '', target);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
  await expect(page).toHaveURL(new RegExp(`${path}$`));
}

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.clock.install({ time: NOW });
    await use(page);
  },
});

export { expect };
