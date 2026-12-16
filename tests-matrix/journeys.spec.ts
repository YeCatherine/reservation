import type { Page, TestInfo } from '@playwright/test';
import { dayOfMonth, expect, loginAs, test } from '../tests/fixtures';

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
    test('a client holds, assigns and confirms a slot', async ({
      page,
    }, info) => {
      await loginAs(page, 'client');
      if (theme === 'dark') await darkTheme(page);
      await step(page, info, `${theme}-client`);

      await page
        .getByRole('gridcell', { name: dayOfMonth(2), exact: true })
        .click();
      await expect(page.getByText('Friday, June 12, 2026')).toBeVisible();
      const slot = page.getByRole('button', { name: '08:30 - 08:45' });
      await expect(slot).toBeEnabled();
      // A booked slot stays unavailable in every browser.
      await expect(
        page.getByRole('button', { name: '08:15 - 08:30' })
      ).toBeDisabled();
      await slot.click();

      const held = page
        .getByRole('listitem')
        .filter({ hasText: 'Reserved time: 08:30 - 08:45' });
      await expect(held).toContainText('Status: reserved');
      await held.getByRole('button', { name: 'provider1' }).click();
      await step(page, info, `${theme}-client-held`);
      await held.getByRole('button', { name: 'Confirm' }).click();
      const dialog = page.getByRole('dialog', {
        name: 'Confirm Your Reservation',
      });
      await dialog.getByRole('button', { name: 'Confirm' }).click();
      await expect(held).toContainText('Status: booked');
      await step(page, info, `${theme}-client-booked`);
    });

    test('a provider sees their schedule', async ({ page }, info) => {
      await loginAs(page, 'provider');
      if (theme === 'dark') await darkTheme(page);
      await expect(page.getByText('Working Schedule')).toBeVisible();
      await step(page, info, `${theme}-provider`);
    });
  });
}

test('the login page and its errors', async ({ page }, info) => {
  await page.goto('/login');
  await step(page, info, 'login');
  await page.getByLabel('Username').fill('nobody');
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await step(page, info, 'login-error');
});
