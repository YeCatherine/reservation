import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PASSWORD = 'local-demo-password';

test('a provider signs in with handle and password, from the keyboard', async ({
  page,
}) => {
  await page.goto('/schedule');
  await page.getByLabel('Handle').fill('provider1');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByLabel('Password').press('Enter');
  await expect(page.getByText('Signed in as Provider A')).toBeVisible();
});

test('a wrong password is said plainly, then the right one works', async ({
  page,
}) => {
  await page.goto('/book');
  await page.getByLabel('Handle').fill('client1');
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Wrong handle or password.');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Provider A' })).toBeVisible();
});

test('a new client creates an account and is signed in', async ({ page }) => {
  const handle = `new-${Date.now().toString(36)}`;
  await page.goto('/book');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await expect(
    page.getByRole('heading', { name: 'Create an account' })
  ).toBeVisible();
  await page.getByLabel('Your name').fill('Robin Example');
  await page.getByLabel('Handle').fill(handle);
  await page.getByLabel('Password').fill('short');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'password at least 12 characters'
  );
  await page.getByLabel('Password').fill('a long enough passphrase');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('button', { name: 'Provider A' })).toBeVisible();
});

test('after 5 wrong passwords the screen says when to try again', async ({
  page,
}) => {
  const handle = `locked-${Date.now().toString(36)}`;
  await page.goto('/book');
  await page.getByLabel('Handle').fill(handle);
  for (let i = 0; i < 5; i++) {
    await page.getByLabel('Password').fill(`wrong-${i}`);
    const answered = page.waitForResponse((r) =>
      r.url().endsWith('/auth/login')
    );
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    expect((await answered).status()).toBe(401);
    await expect(page.getByRole('alert')).toHaveText(
      'Wrong handle or password.'
    );
  }
  await page.getByLabel('Password').fill('wrong-again');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Too many wrong passwords. Try again in 15 minutes.'
  );
});

test('the sign-in form passes WCAG 2.2 AA checks', async ({ page }) => {
  await page.goto('/book');
  await page.getByLabel('Password').fill('x');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});
