import { expect, test } from '@playwright/test';
import {
  dayjs,
  laDay,
  notice,
  openAs,
  publish,
  times,
  token,
  ZONE,
} from './helpers';
import { API_URL } from '../playwright.api.config';

const DAY = 3;

test('a booking is moved to another time with the keyboard only', async ({
  page,
  request,
}) => {
  await publish(request, DAY, '14:00', '15:00');
  await openAs(page, 'One', DAY);
  await times(page)
    .getByRole('button', { name: '2:00 PM', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Confirm booking at 2:00 PM' })
    .click();
  await expect(notice(page)).toContainText('Booked');

  const day = laDay(DAY).format('ddd D MMM');
  // Move, choose 2:30 and confirm, without the mouse.
  await page.getByRole('button', { name: `Move ${day}, 2:00 PM` }).focus();
  await page.keyboard.press('Enter');
  const banner = page
    .getByRole('status')
    .filter({ hasText: 'Moving your booking' });
  await expect(banner).toBeFocused();
  await expect(
    page.getByRole('group', { name: 'Provider' }).getByRole('button').first()
  ).toBeDisabled();
  await times(page)
    .getByRole('button', { name: '2:30 PM', exact: true })
    .focus();
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Move booking to 2:30 PM' }).focus();
  await page.keyboard.press('Enter');
  await expect(notice(page)).toContainText(
    `Moved to ${day}, 2:30 PM with Provider A.`
  );
  const bookings = page.getByRole('list', { name: 'Your bookings' });
  await expect(bookings).toContainText(
    `${day}, 2:30 PM – 2:45 PM · Provider A`
  );
  await expect(bookings).not.toContainText(`${day}, 2:00 PM – 2:15 PM`);
  // The old time is free again.
  await expect(
    times(page).getByRole('button', { name: '2:00 PM', exact: true })
  ).toBeEnabled();

  // Moving again, but the chosen time is taken meanwhile.
  await page.getByRole('button', { name: `Move ${day}, 2:30 PM` }).click();
  await times(page)
    .getByRole('button', { name: '2:45 PM', exact: true })
    .click();
  const two = { Authorization: `Bearer ${await token(request, 'client2')}` };
  const providers = await (
    await request.get(`${API_URL}/providers`, { headers: two })
  ).json();
  const a = providers.find((p: { handle: string }) => p.handle === 'provider1');
  const slots = await (
    await request.get(`${API_URL}/providers/${a.id}/slots`, {
      headers: two,
      params: {
        from: dayjs
          .tz(`${laDay(DAY).format('YYYY-MM-DD')}T14:00`, ZONE)
          .toISOString(),
        to: dayjs
          .tz(`${laDay(DAY).format('YYYY-MM-DD')}T15:00`, ZONE)
          .toISOString(),
      },
    })
  ).json();
  const at245 = slots.find(
    (s: { startsAt: string }) =>
      dayjs(s.startsAt).tz(ZONE).format('HH:mm') === '14:45'
  );
  expect(
    (
      await request.post(`${API_URL}/reservations`, {
        headers: two,
        data: { slotId: at245.id, idempotencyKey: `take-${Date.now()}` },
      })
    ).status()
  ).toBe(201);
  await page.getByRole('button', { name: 'Move booking to 2:45 PM' }).click();
  await expect(notice(page)).toContainText(
    '2:45 PM was just taken by someone else. Your booking was not moved. Nearby free times:'
  );
  await expect(bookings).toContainText(
    `${day}, 2:30 PM – 2:45 PM · Provider A`
  );
  // Changing one's mind keeps the booking.
  await page.getByRole('button', { name: 'Keep 2:30 PM' }).click();
  await expect(banner).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Confirm booking' })
  ).toBeVisible();
});
