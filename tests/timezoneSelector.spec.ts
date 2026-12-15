import { expect, loginAs, test } from './fixtures';

test.describe('TimeZoneSelector', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, 'provider');
  });

  test('lists the supported time zones and selects one', async ({ page }) => {
    const select = page.getByRole('combobox', { name: /^Time zone/ });
    await expect(select).toHaveText('PST');

    await select.click();
    for (const option of ['PST', 'CST', 'EST', 'UTC']) {
      await expect(page.getByRole('option', { name: option })).toBeVisible();
    }

    await page.getByRole('option', { name: 'EST' }).click();
    await expect(select).toHaveText('EST');
  });

  test('can be changed with the keyboard', async ({ page }) => {
    const select = page.getByRole('combobox', { name: /^Time zone/ });
    await select.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('option', { name: 'PST' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(select).toHaveText('CST');
    await expect(select).toBeFocused();
  });
});
