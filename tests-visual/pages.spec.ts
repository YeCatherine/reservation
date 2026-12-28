import { expect, stubApi, test } from './stubApi';

/**
 * Screens a user sees, compared pixel for pixel with the committed
 * baselines (npm run test:visual; npm run test:visual:update after an
 * intended change, then review the new images in the diff).
 */
test.describe('pages', () => {
  test('sign-in', async ({ page }) => {
    await stubApi(page);
    await page.goto('/');
    await expect(page.getByLabel('Handle')).toBeVisible();
    await expect(page).toHaveScreenshot('sign-in.png', { fullPage: true });
  });

  test('sign-in in dark mode', async ({ page, isMobile }) => {
    await stubApi(page);
    await page.goto('/');
    const toggle = page.getByRole('button', { name: 'Dark theme' });
    if (!(await toggle.first().isVisible()))
      await page.getByRole('button', { name: 'menu' }).click();
    await toggle.locator('visible=true').first().click();
    if (!isMobile) await page.keyboard.press('Escape');
    await expect(page.locator('.MuiDrawer-root')).toBeHidden();
    await expect(page).toHaveScreenshot('sign-in-dark.png', { fullPage: true });
  });

  test('booking day with a time chosen', async ({ page }) => {
    await stubApi(page, 'client');
    await page.goto('/book');
    await page.getByRole('button', { name: 'Thu 11 June' }).click();
    await page.getByRole('button', { name: '9:15 AM', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Confirm booking at 9:15 AM' })
    ).toBeEnabled();
    await expect(page).toHaveScreenshot('book-day.png', { fullPage: true });
  });

  test('provider week', async ({ page }) => {
    await stubApi(page, 'provider');
    await page.goto('/schedule');
    await expect(page.getByText(/Booked/).first()).toBeVisible();
    await expect(page).toHaveScreenshot('schedule.png', { fullPage: true });
  });

  test('assistant proposal', async ({ page }) => {
    await stubApi(page, 'client');
    await page.goto('/assistant');
    const message = page.getByRole('textbox', { name: 'Message' });
    await message.fill("I can't come tomorrow");
    await message.press('Enter');
    await expect(
      page.getByRole('region', { name: 'Proposed change' })
    ).toContainText('Cancel your visit on Thursday 11 June, 10:00');
    await expect(page).toHaveScreenshot('assistant.png', { fullPage: true });
  });
});
