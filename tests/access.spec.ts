import { expect, loginAs, test } from './fixtures';

test.describe('Access control', () => {
  test('redirects the root URL to the login page', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole('button', { name: 'Login', exact: true })
    ).toBeVisible();
  });

  test('denies the provider page without a session', async ({ page }) => {
    await page.goto('/provider');
    await expect(
      page.getByRole('heading', { name: 'Access Denied' })
    ).toBeVisible();
  });

  test('denies the provider page to a client', async ({ page }) => {
    await loginAs(page, 'client');
    await page.getByRole('link', { name: 'Demo Provider' }).click();
    await expect(page).toHaveURL(/\/provider$/);
    await expect(
      page.getByRole('heading', { name: 'Access Denied' })
    ).toBeVisible();
  });
});

test.describe('Unknown routes', () => {
  test('shows a not-found page with a way back', async ({ page }) => {
    await page.goto('/does-not-exist');
    await expect(
      page.getByRole('heading', { name: 'Page not found' })
    ).toBeVisible();
    await page.getByRole('link', { name: 'Go to login' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});
