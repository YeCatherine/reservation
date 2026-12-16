import { expect, test } from '@playwright/test';

/**
 * Production build with VITE_USE_MOCK_API=false and no backend: the static
 * preview server answers /api/* with index.html. The app must explain the
 * problem instead of crashing, and must not advertise demo accounts.
 */
test.beforeEach(async ({ page }) => {
  page.on('dialog', (dialog) => {
    throw new Error(`unexpected browser dialog: ${dialog.message()}`);
  });
});

test('the home page renders without the crash screen or demo logins', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Frequently asked questions' })
  ).toBeVisible();
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'How to authorize ?' })
  ).toHaveCount(0);
  await expect(page.getByText('client1')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: /Authorize as Demo/ })
  ).toHaveCount(0);
});

test('an API failure is reported as a readable, persistent error', async ({
  page,
}) => {
  // The client page loads providers on arrival (the login page loads none).
  await page.goto('/client');
  const alert = page
    .getByRole('alert')
    .filter({ hasText: 'The booking server sent an unexpected response' });
  await expect(alert).toBeVisible();
  // Not the 500 ms default: still there two seconds later.
  await page.waitForTimeout(2000);
  await expect(alert).toBeVisible();
});

test('logging in explains that the server answered unexpectedly', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByLabel('Username').fill('someone');
  await page.getByLabel('Password').fill('secret-123');
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(
    page.locator('form').getByRole('alert').filter({
      hasText:
        'The booking server sent an unexpected response. Please try again later.',
    })
  ).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test('a missing server (network error) is reported as unreachable', async ({
  page,
}) => {
  await page.route('**/api/**', (route) => route.abort('connectionrefused'));
  await page.goto('/login');
  await page.getByLabel('Username').fill('someone');
  await page.getByLabel('Password').fill('secret-123');
  await page.getByRole('button', { name: 'Login' }).click();
  await expect(
    page
      .locator('form')
      .getByRole('alert')
      .filter({ hasText: "Can't reach the booking server." })
  ).toBeVisible();
});
