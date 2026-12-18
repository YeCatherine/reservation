import { dayOfMonth, expect, loginAs, test } from '../tests/fixtures';

/**
 * Screens a user sees, compared pixel for pixel with the committed
 * baselines (npm run test:visual; npm run test:visual:update after an
 * intended change, then review the new images in the diff).
 */
test.describe('pages', () => {
  test('landing', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading').first()).toBeVisible();
    await expect(page).toHaveScreenshot('landing.png', { fullPage: true });
  });

  test('login', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByLabel('Username')).toBeVisible();
    await expect(page).toHaveScreenshot('login.png', { fullPage: true });
  });

  test('provider availability', async ({ page }) => {
    await loginAs(page, 'provider');
    await expect(page.getByRole('grid').first()).toBeVisible();
    await expect(page).toHaveScreenshot('provider.png', { fullPage: true });
  });

  test('client booking day', async ({ page }) => {
    await loginAs(page, 'client');
    await page
      .getByRole('gridcell', { name: dayOfMonth(2), exact: true })
      .click();
    await expect(page.getByText('Friday, June 12, 2026')).toBeVisible();
    await expect(page).toHaveScreenshot('client-day.png', { fullPage: true });
  });

  test('landing in dark mode', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await expect(page.getByRole('heading').first()).toBeVisible();
    await expect(page).toHaveScreenshot('landing-dark.png', { fullPage: true });
  });
});
