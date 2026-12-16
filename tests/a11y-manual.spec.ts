import type { Page } from '@playwright/test';
import { expect, loginAs, test } from './fixtures';

/** Presses Tab until the focused element matches, like a keyboard user would. */
async function tabTo(page: Page, matches: (el: Element) => boolean, max = 60) {
  const visited: string[] = [];
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(`(${matches.toString()})(document.activeElement)`))
      return;
    visited.push(
      await page.evaluate(() => {
        const el = document.activeElement;
        return (
          el?.getAttribute('aria-label') ||
          el?.textContent?.trim().slice(0, 24) ||
          el?.tagName ||
          ''
        );
      })
    );
  }
  throw new Error(
    `focus never reached the target; it visited: ${visited.join(' → ')}`
  );
}
const named = (text: string) =>
  new Function(
    'el',
    `return !!el && (el.getAttribute('aria-label') === ${JSON.stringify(text)} || el.textContent?.trim() === ${JSON.stringify(text)})`
  ) as (el: Element) => boolean;
const labelled = (text: string) =>
  new Function(
    'el',
    `return !!el && !!el.labels && [...el.labels].some((l) => l.textContent?.replace('*', '').trim() === ${JSON.stringify(text)})`
  ) as (el: Element) => boolean;

test('signs in and books a slot with the keyboard only', async ({ page }) => {
  await page.goto('/login');
  await tabTo(page, named('Client'));
  await page.keyboard.press('Enter');
  await tabTo(page, labelled('Username'));
  await page.keyboard.type('client1');
  await page.keyboard.press('Tab');
  await page.keyboard.type('client1');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/client$/);

  // The calendar is a grid: Tab enters it once, arrows move between days,
  // Enter picks one.
  await tabTo(page, (el) => el?.getAttribute('role') === 'gridcell');
  for (let i = 0; i < 7; i++) {
    if (
      (await page.evaluate(() => document.activeElement?.textContent)) === '12'
    )
      break;
    await page.keyboard.press('ArrowRight');
  }
  await page.keyboard.press('Enter');
  await expect(page.getByText('Friday, June 12, 2026')).toBeVisible();
  // The day's slots load after the heading changes.
  await expect(
    page.getByRole('button', { name: '08:30 - 08:45' })
  ).toBeEnabled();

  await tabTo(page, named('08:30 - 08:45'));
  await page.keyboard.press('Enter');
  await expect(page.getByText('Reserved time: 08:30 - 08:45')).toBeVisible();
});

test('every keyboard stop on the login page shows where focus is', async ({
  page,
}) => {
  await page.goto('/login');
  const unmarked: string[] = [];
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Tab');
    // Buttons animate their ring in over 100 ms (none with reduced motion).
    await page.waitForTimeout(150);
    const state = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const style = getComputedStyle(el);
      const ring =
        style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2;
      // MUI text fields draw focus as a thicker, coloured border on their frame.
      const field = !!el.closest('.Mui-focused');
      return {
        ok: ring || field,
        name:
          el.getAttribute('aria-label') ||
          el.textContent?.trim().slice(0, 30) ||
          el.tagName,
      };
    });
    if (state && !state.ok) unmarked.push(state.name);
  }
  expect(unmarked).toEqual([]);
});

for (const width of [320, 640]) {
  test(`no sideways scrolling at ${width}px (${width === 640 ? '200% zoom of 1280' : 'WCAG reflow'})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    const overflow = () =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth
      );
    await page.goto('/login');
    expect(await overflow(), 'login').toBeLessThanOrEqual(0);
    await loginAs(page, 'client');
    expect(await overflow(), 'client').toBeLessThanOrEqual(0);
    await page.goto('/login');
    await loginAs(page, 'provider');
    expect(await overflow(), 'provider').toBeLessThanOrEqual(0);
  });
}

test('honours reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login');
  const duration = await page
    .getByRole('button', { name: 'Login', exact: true })
    .evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration));
  expect(duration).toBeLessThanOrEqual(0.01);
});
