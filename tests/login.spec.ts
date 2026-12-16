import { expect, test } from './fixtures';

test.describe('Login account type', () => {
  test('can be chosen with the keyboard', async ({ page }) => {
    await page.goto('/login');
    const group = page.getByRole('group', { name: 'Account type' });
    const provider = group.getByRole('button', { name: 'Provider' });
    const client = group.getByRole('button', { name: 'Client' });

    await expect(provider).toHaveAttribute('aria-pressed', 'true');
    await expect(client).toHaveAttribute('aria-pressed', 'false');

    await provider.focus();
    await page.keyboard.press('Tab');
    await expect(client).toBeFocused();
    await page.keyboard.press('Space');

    await expect(client).toHaveAttribute('aria-pressed', 'true');
    await expect(provider).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByText('Hello client!')).toBeVisible();

    await page.getByLabel('Username').fill('client1');
    await page.getByLabel('Password').fill('client1');
    await page.getByLabel('Password').press('Enter');
    await expect(page).toHaveURL(/\/client$/);
  });
});

test.describe('Demo shortcuts', () => {
  test('the demo client shortcut opens the client page', async ({ page }) => {
    await page.goto('/login');
    await page
      .getByRole('button', { name: 'Authorize as Demo client' })
      .click();
    await expect(page).toHaveURL(/\/client$/);
    await expect(
      page.getByRole('heading', { name: 'Access Denied' })
    ).toHaveCount(0);
  });

  test('the demo provider shortcut opens the provider page', async ({
    page,
  }) => {
    await page.goto('/login');
    await page
      .getByRole('button', { name: 'Authorize as Demo Provider' })
      .click();
    await expect(page).toHaveURL(/\/provider$/);
    await expect(page.getByText('Working Schedule')).toBeVisible();
  });
});

test.describe('Login errors and demo help (mock API)', () => {
  test('a wrong password shows an inline alert, not a browser dialog', async ({
    page,
  }) => {
    const dialogs: string[] = [];
    page.on('dialog', async (dialog) => {
      dialogs.push(dialog.message());
      await dialog.dismiss();
    });
    await page.goto('/login');
    await page.getByLabel('Username').fill('client1');
    await page.getByLabel('Password').fill('wrong-password');
    await page.getByRole('button', { name: 'Login' }).click();
    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: 'Invalid username or password.' })
    ).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    expect(dialogs).toEqual([]);
  });

  test('the FAQ lists the demo accounts while the mock API runs', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'How to authorize ?' }).click();
    await expect(page.getByText('`client1`').first()).toBeVisible();
  });
});
