import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { dayOfMonth, expect, loginAs, test } from './fixtures';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoViolations(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(WCAG)
    .analyze();
  const summary = violations.flatMap((v) =>
    v.nodes.slice(0, 6).map((n) => {
      const data = n.any[0]?.data as
        | { fgColor?: string; bgColor?: string; contrastRatio?: number }
        | undefined;
      const colors = data?.contrastRatio
        ? ` ${data.fgColor} on ${data.bgColor} = ${data.contrastRatio}`
        : '';
      return `${label}: ${v.id} ${n.target.join(' ')}${colors}`;
    })
  );
  expect(summary).toEqual([]);
}

test.describe('axe, WCAG 2.2 A and AA', () => {
  // Scan settled colours: with motion, a theme switch or hover is mid-fade
  // for 100 ms and axe would measure the in-between colours.
  test.use({ reducedMotion: 'reduce' });

  test('login, including the error state', async ({ page }) => {
    await page.goto('/login');
    await expectNoViolations(page, 'login');
    await page.getByLabel('Username').fill('nobody');
    await page.getByLabel('Password').fill('wrong');
    await page.getByRole('button', { name: 'Login', exact: true }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expectNoViolations(page, 'login error');
  });

  test('client page with a held slot', async ({ page }) => {
    await loginAs(page, 'client');
    await expectNoViolations(page, 'client');
    await page
      .getByRole('gridcell', { name: dayOfMonth(2), exact: true })
      .click();
    await page.getByRole('button', { name: '08:30 - 08:45' }).click();
    await expect(page.getByText('Reserved time: 08:30 - 08:45')).toBeVisible();
    await expectNoViolations(page, 'client held');
  });

  test('provider page', async ({ page }) => {
    await loginAs(page, 'provider');
    await expectNoViolations(page, 'provider');
  });

  test('dark theme: login, client and provider', async ({ page }) => {
    await page.goto('/login');
    const toggle = page.getByRole('button', { name: 'Dark theme' }).first();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expectNoViolations(page, 'login dark');
    await page
      .getByRole('group', { name: 'Account type' })
      .getByRole('button', { name: 'Client' })
      .click();
    await page.getByLabel('Username').fill('client1');
    await page.getByLabel('Password').fill('client1');
    await page.getByRole('button', { name: 'Login', exact: true }).click();
    await expect(page).toHaveURL(/\/client$/);
    await page
      .getByRole('gridcell', { name: dayOfMonth(2), exact: true })
      .click();
    await page.getByRole('button', { name: '08:30 - 08:45' }).click();
    await expect(page.getByText('Reserved time: 08:30 - 08:45')).toBeVisible();
    await expectNoViolations(page, 'client dark');
  });

  test('dark theme: provider', async ({ page }) => {
    await loginAs(page, 'provider');
    const toggle = page.getByRole('button', { name: 'Dark theme' }).first();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Working Schedule')).toBeVisible();
    await expectNoViolations(page, 'provider dark');
  });

  test('not found page', async ({ page }) => {
    await page.goto('/no-such-page');
    await expectNoViolations(page, '404');
  });
});
