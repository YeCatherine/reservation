import { dayOfMonth, expect, loginAs, test } from './fixtures';

test.describe('Provider availability', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, 'provider');
  });

  test('shows the seeded working schedule', async ({ page }) => {
    const schedule = page.getByRole('list').filter({
      has: page.getByText('Wednesday, 10th of June'),
    });
    await expect(schedule.getByText('Wednesday, 10th of June')).toBeVisible();
    await expect(schedule.getByText('Thursday, 11th of June')).toBeVisible();
    await expect(schedule.getByText('Saturday, 20th of June')).toBeVisible();
  });

  test('adds availability with the default working hours', async ({ page }) => {
    await page
      .getByRole('gridcell', { name: dayOfMonth(15), exact: true })
      .click();
    await page.getByRole('button', { name: 'Set Default Time' }).click();

    await expect(page.getByLabel('Start Time')).toHaveValue('08:00 AM');
    await expect(page.getByLabel('End Time')).toHaveValue('03:00 PM');

    await page.getByRole('button', { name: 'Create' }).click();

    await expect(
      page.getByText('Availability submitted successfully')
    ).toBeVisible();
    const added = page
      .getByRole('listitem')
      .filter({ hasText: 'Thursday, 25th of June' });
    await expect(added).toContainText(
      '8:00 AM - 3:00 PM | America/Los_Angeles'
    );
    await expect(page.getByRole('button', { name: 'Update' })).toBeVisible();
  });

  test('does not offer days before today', async ({ page }) => {
    await expect(
      page.getByRole('gridcell', { name: dayOfMonth(-1), exact: true })
    ).toBeDisabled();
    await expect(
      page.getByRole('gridcell', { name: dayOfMonth(0), exact: true })
    ).toBeEnabled();

    // Tomorrow is preselected; stepping back reaches today and stops there.
    await expect(page.getByText('June 11, 2026')).toBeVisible();
    await page.getByRole('button', { name: 'Previous day' }).click();
    await expect(page.getByText('June 10, 2026')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Previous day' })
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Next day' }).click();
    await expect(page.getByText('June 11, 2026')).toBeVisible();
  });
});
