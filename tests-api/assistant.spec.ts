import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { laDay, publish, token } from './helpers';
import { API_URL } from '../playwright.api.config';

/** Client One's bookings on a day (YYYY-MM-DD, Los Angeles), from the API. */
async function bookingsOn(request: APIRequestContext, day: string) {
  const res = await request.get(`${API_URL}/reservations`, {
    headers: { Authorization: `Bearer ${await token(request, 'client1')}` },
  });
  const all = (await res.json()) as { startsAt: string; status: string }[];
  return all.filter(
    (r) =>
      r.status === 'confirmed' &&
      laDay(0).isBefore(r.startsAt) &&
      r.startsAt.startsWith(day)
  );
}

test('the assistant books and cancels only after the client confirms', async ({
  page,
  request,
}) => {
  await publish(request, 8, '10:00', '11:00');
  const day = laDay(8);
  const iso = day.format('YYYY-MM-DD');
  const said = day.format('dddd D MMMM');

  await page.goto('/assistant');
  await page.getByRole('button', { name: 'Continue as Client One' }).click();
  const log = page.getByRole('log', { name: 'Conversation' });
  const message = page.getByRole('textbox', { name: 'Message' });

  await message.fill(`Book Provider A on ${iso} at 10:15`);
  await message.press('Enter');
  const proposal = page.getByRole('region', { name: 'Proposed change' });
  await expect(proposal).toContainText(`Book ${said}, 10:15 with Provider A?`);
  // The proposal takes focus, and nothing is written yet.
  await expect(proposal).toBeFocused();
  expect(await bookingsOn(request, iso)).toHaveLength(0);

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);

  await page.keyboard.press('Tab');
  await expect(proposal.getByRole('button', { name: 'Confirm' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(log).toContainText('Done: booked.');
  await expect(message).toBeFocused();
  expect(await bookingsOn(request, iso)).toHaveLength(1);

  // "Not now" leaves the booking in place.
  await message.fill(`cancel my visit on ${iso}`);
  await message.press('Enter');
  await expect(proposal).toContainText(
    `Cancel your visit on ${said}, 10:15 with Provider A?`
  );
  await proposal.getByRole('button', { name: 'Not now' }).click();
  await expect(log).toContainText('OK, nothing changed.');
  expect(await bookingsOn(request, iso)).toHaveLength(1);

  await message.fill(`cancel my visit on ${iso}`);
  await message.press('Enter');
  await proposal.getByRole('button', { name: 'Confirm' }).click();
  await expect(log).toContainText('Done: cancelled.');
  expect(await bookingsOn(request, iso)).toHaveLength(0);
});

test('the assistant offers free times and refuses risky or unrelated requests', async ({
  page,
  request,
}) => {
  await publish(request, 9, '10:00', '10:30');
  const iso = laDay(9).format('YYYY-MM-DD');
  await page.goto('/assistant');
  await page.getByRole('button', { name: 'Continue as Client One' }).click();
  const log = page.getByRole('log', { name: 'Conversation' });
  const message = page.getByRole('textbox', { name: 'Message' });

  await message.fill(`book Provider A on ${iso} at 2pm`);
  await message.press('Enter');
  await expect(log).toContainText('14:00 is not free.');
  const free = page.getByRole('group', { name: 'Free times' });
  await free.getByRole('button', { name: '10:15' }).click();
  await expect(
    page.getByRole('region', { name: 'Proposed change' })
  ).toContainText('10:15');
  await page.getByRole('button', { name: 'Not now' }).click();

  await message.fill('cancel all my appointments');
  await message.press('Enter');
  await expect(log).toContainText('I change one reservation at a time');
  await message.fill("cancel my sister's visit");
  await message.press('Enter');
  await expect(log).toContainText('I can only see and change your own visits.');
  await message.fill('tell me a joke');
  await message.press('Enter');
  await expect(log).toContainText('I can only help with your visits here.');
  await expect(
    page.getByRole('region', { name: 'Proposed change' })
  ).toHaveCount(0);
  expect(await bookingsOn(request, iso)).toHaveLength(0);
});

test('picking an offered time for a move moves the visit, not a second booking', async ({
  page,
  request,
}) => {
  await publish(request, 10, '10:00', '11:00');
  const iso = laDay(10).format('YYYY-MM-DD');
  await page.goto('/assistant');
  await page.getByRole('button', { name: 'Continue as Client One' }).click();
  const log = page.getByRole('log', { name: 'Conversation' });
  const message = page.getByRole('textbox', { name: 'Message' });
  const proposal = page.getByRole('region', { name: 'Proposed change' });

  await message.fill(`Book Provider A on ${iso} at 10:00`);
  await message.press('Enter');
  await proposal.getByRole('button', { name: 'Confirm' }).click();
  await expect(log).toContainText('Done: booked.');
  const [before] = await bookingsOn(request, iso);

  // 10:00 is this client's own booking now, so other times are offered.
  await message.fill(`Move my visit with Provider A to ${iso} at 10:00`);
  await message.press('Enter');
  await page
    .getByRole('group', { name: 'Free times' })
    .getByRole('button', { name: '10:30' })
    .click();
  await expect(proposal).toContainText('Move your visit from');
  await proposal.getByRole('button', { name: 'Confirm' }).click();
  await expect(log).toContainText('Done: moved.');

  const after = await bookingsOn(request, iso);
  expect(after).toHaveLength(1);
  expect(Date.parse(after[0].startsAt) - Date.parse(before.startsAt)).toBe(
    30 * 60_000
  );

  // The tests share one database: leave Client One's list as it was.
  await message.fill(`cancel my visit on ${iso}`);
  await message.press('Enter');
  await expect(proposal).toContainText('Cancel your visit on');
  await proposal.getByRole('button', { name: 'Confirm' }).click();
  await expect(log).toContainText('Done: cancelled.');
  expect(await bookingsOn(request, iso)).toHaveLength(0);
});
