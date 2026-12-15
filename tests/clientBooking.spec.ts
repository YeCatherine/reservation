import { dayOfMonth, expect, loginAs, test } from './fixtures';

test.describe('Client booking', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, 'client');
    // Two days ahead: outside the 24-hour lead time, with seeded bookings.
    await page
      .getByRole('gridcell', { name: dayOfMonth(2), exact: true })
      .click();
    await expect(page.getByText('Friday, June 12, 2026')).toBeVisible();
  });

  test('marks booked and reserved slots as unavailable', async ({ page }) => {
    await expect(
      page.getByRole('button', { name: '08:15 - 08:30' })
    ).toBeDisabled();
    await expect(
      page.getByRole('button', { name: '10:30 - 10:45' })
    ).toBeDisabled();
    await expect(
      page.getByRole('button', { name: '08:30 - 08:45' })
    ).toBeEnabled();
  });

  test('holds a slot, picks a provider and confirms the reservation', async ({
    page,
  }) => {
    await page.getByRole('button', { name: '08:30 - 08:45' }).click();

    await expect(
      page.getByRole('button', { name: '08:30 - 08:45 ✔' })
    ).toBeVisible();
    const held = page
      .getByRole('listitem')
      .filter({ hasText: 'Reserved time: 08:30 - 08:45' });
    await expect(held).toContainText('Status: reserved');

    // Both providers are free at 08:30, so the client picks one.
    await held.getByRole('button', { name: 'provider1' }).click();
    await expect(held).toContainText('Provider: provider1');

    await held.getByRole('button', { name: 'Confirm' }).click();
    const dialog = page.getByRole('dialog', {
      name: 'Confirm Your Reservation',
    });
    await expect(dialog).toContainText('2026-06-12');
    await dialog.getByRole('button', { name: 'Confirm' }).click();

    await expect(dialog).toBeHidden();
    await expect(held).toContainText('Status: booked');
  });

  test('deletes a held slot after confirming the dialog', async ({ page }) => {
    await page.getByRole('button', { name: '09:00 - 09:15' }).click();
    const held = page
      .getByRole('listitem')
      .filter({ hasText: 'Reserved time: 09:00 - 09:15' });
    await held.getByRole('button', { name: 'Delete' }).click();
    const dialog = page.getByRole('dialog', {
      name: 'Confirm to Delete Reservation',
    });
    await dialog.getByRole('button', { name: 'Confirm' }).click();
    await expect(held).toHaveCount(0);
  });
});
