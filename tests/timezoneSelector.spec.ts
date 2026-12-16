import { dayOfMonth, expect, loginAs, test } from './fixtures';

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

  test('shows client slots in the selected time zone', async ({ page }) => {
    await page.getByRole('link', { name: 'Demo Client' }).click();
    await expect(page).toHaveURL(/\/client$/);
    await page
      .getByRole('gridcell', { name: dayOfMonth(2), exact: true })
      .click();

    // Provider A works 08:00-15:00 Pacific on that day.
    const slots = page.getByRole('button', { name: /^\d\d:\d\d - \d\d:\d\d/ });
    await expect(slots.first()).toHaveText('08:00 - 08:15');
    await expect(slots.last()).toHaveText('14:45 - 15:00');

    const select = page.getByRole('combobox', { name: /^Time zone/ });
    await select.click();
    await page.getByRole('option', { name: 'EST' }).click();

    // Same working hours, shown three hours later in New York.
    await expect(slots.first()).toHaveText('11:00 - 11:15');
    await expect(slots.last()).toHaveText('17:45 - 18:00');
  });

  test('keeps booked and reserved slots on their real times in another zone', async ({
    page,
  }) => {
    await page.getByRole('link', { name: 'Demo Client' }).click();
    await page
      .getByRole('gridcell', { name: dayOfMonth(2), exact: true })
      .click();
    const slot = (label: string) =>
      page.getByRole('button', { name: new RegExp(`^${label}`) });

    // That day 08:15 Pacific is booked and 10:30 Pacific is reserved.
    await expect(slot('08:15 - 08:30')).toBeDisabled();
    await expect(slot('10:30 - 10:45')).toBeDisabled();
    await expect(slot('08:00 - 08:15')).toBeEnabled();

    const select = page.getByRole('combobox', { name: /^Time zone/ });
    await select.click();
    await page.getByRole('option', { name: 'EST' }).click();

    // The same instants are 11:15 and 13:30 in New York; 08:15 is not a slot.
    await expect(slot('11:00 - 11:15')).toBeEnabled();
    await expect(slot('11:15 - 11:30')).toBeDisabled();
    await expect(slot('13:30 - 13:45')).toBeDisabled();
    await expect(slot('11:30 - 11:45')).toBeEnabled();
  });
});
