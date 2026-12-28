import { expect, test } from '@playwright/test';

/**
 * A production build whose API is not running: every page must open and say
 * what is wrong instead of crashing or failing silently.
 */
const UNREACHABLE = /booking service cannot be reached/;

test.beforeEach(async ({ page }) => {
  page.on('dialog', (dialog) => {
    throw new Error(`unexpected browser dialog: ${dialog.message()}`);
  });
});

test('every page renders without the crash screen', async ({ page }) => {
  for (const path of ['/book', '/assistant', '/schedule']) {
    await page.goto(path);
    await expect(page.getByLabel('Handle')).toBeVisible();
    await expect(page.getByText('Something went wrong')).toHaveCount(0);
  }
});

test('signing in says that the service cannot be reached', async ({ page }) => {
  await page.goto('/book');
  await page.getByLabel('Handle').fill('someone');
  await page.getByLabel('Password').fill('secret-123456');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(UNREACHABLE);
  await expect(page).toHaveURL(/\/book$/);
});

test('a demo account says the same', async ({ page }) => {
  await page.goto('/schedule');
  await page.getByRole('button', { name: 'Continue as Provider A' }).click();
  await expect(page.getByRole('alert')).toContainText(UNREACHABLE);
});

test('someone already signed in sees a persistent error', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'reservation.session.v1',
      JSON.stringify({
        token: 'x',
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        user: {
          id: '00000000-0000-4000-8000-000000000011',
          handle: 'client1',
          displayName: 'Client One',
          role: 'client',
          timezone: 'America/Los_Angeles',
        },
      })
    )
  );
  await page.goto('/book');
  const alert = page.getByRole('alert').filter({ hasText: UNREACHABLE });
  await expect(alert).toBeVisible();
  await page.waitForTimeout(2000);
  await expect(alert).toBeVisible();
});
