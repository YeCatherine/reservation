import type { Page, TestInfo } from '@playwright/test';
import { expect, stubApi, test } from '../tests-visual/stubApi';

const shots = process.env.MATRIX_SHOTS;

async function step(page: Page, info: TestInfo, name: string) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  );
  expect(overflow, `${name}: sideways scrolling`).toBeLessThanOrEqual(0);
  // Nothing is cut off at the edge either (a clipped parent hides overflow).
  const clipped = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return [...document.querySelectorAll('button, a[href], [role="button"]')]
      .filter((el) => {
        const box = el.getBoundingClientRect();
        return (
          box.width > 0 &&
          box.height > 0 &&
          (box.right > width + 1 || box.left < -1)
        );
      })
      .map(
        (el) =>
          el.textContent?.trim() || el.getAttribute('aria-label') || el.tagName
      );
  });
  expect(clipped, `${name}: controls cut off at the edge`).toEqual([]);
  if (shots) {
    await page.screenshot({
      path: `${shots}/${info.project.name}/${name}.png`,
      fullPage: true,
    });
  }
}

/** Switches to the dark theme from the app bar, or from its menu on narrow screens. */
async function darkTheme(page: Page) {
  const toggle = page.getByRole('button', { name: 'Dark theme' });
  const viaMenu = !(await toggle.first().isVisible());
  if (viaMenu) await page.getByRole('button', { name: 'menu' }).click();
  await toggle.locator('visible=true').first().click();
  await expect(toggle.first()).toHaveAttribute('aria-pressed', 'true');
  if (viaMenu) {
    await page.keyboard.press('Escape');
    await expect(page.locator('.MuiDrawer-root')).toBeHidden();
  }
  // Let the theme's colour fade finish before measuring or capturing.
  await page.waitForTimeout(400);
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`${theme} theme`, () => {
    test('a client books a time', async ({ page }, info) => {
      await stubApi(page, 'client');
      await page.goto('/book');
      if (theme === 'dark') await darkTheme(page);
      await page.getByRole('button', { name: 'Thu 11 June' }).click();
      // A booked time stays unavailable in every browser.
      await expect(
        page.getByRole('button', { name: '10:00 AM, taken' })
      ).toBeDisabled();
      await step(page, info, `${theme}-book`);
      await page.getByRole('button', { name: '9:15 AM', exact: true }).click();
      await page
        .getByRole('button', { name: 'Confirm booking at 9:15 AM' })
        .click();
      await expect(
        page.locator('#booking-notice').getByRole('alert')
      ).toContainText('9:15 AM with Provider A');
      await step(page, info, `${theme}-booked`);
    });

    test('a client asks the assistant', async ({ page }, info) => {
      await stubApi(page, 'client');
      await page.goto('/assistant');
      if (theme === 'dark') await darkTheme(page);
      const message = page.getByRole('textbox', { name: 'Message' });
      await message.fill("I can't come tomorrow");
      await message.press('Enter');
      await expect(
        page.getByRole('region', { name: 'Proposed change' })
      ).toContainText('Cancel your visit on Thursday 11 June, 10:00');
      await step(page, info, `${theme}-assistant`);
    });

    test('a provider sees their schedule', async ({ page }, info) => {
      await stubApi(page, 'provider');
      await page.goto('/schedule');
      if (theme === 'dark') await darkTheme(page);
      await expect(page.getByText(/Booked/).first()).toBeVisible();
      // The week grid scrolls inside its own box; the agenda must just fit.
      await page.getByRole('button', { name: 'Agenda' }).click();
      await step(page, info, `${theme}-schedule`);
    });
  });
}

test('the sign-in form and its errors', async ({ page }, info) => {
  await stubApi(page);
  await page.goto('/book');
  await step(page, info, 'sign-in');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await step(page, info, 'register');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByLabel('Handle').fill('nobody');
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await step(page, info, 'sign-in-error');
});
