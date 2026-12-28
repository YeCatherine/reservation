import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { laDay, publish } from './helpers';

/** What every page shares: addresses, structure, keyboard, zoom and themes. */
const PAGES = ['/book', '/assistant', '/schedule', '/no-such-page'];

/** WCAG 2.2 A and AA, plus the structure screen-reader users rely on. */
async function expectAccessible(page: Page, label: string) {
  // Even a 0.01 ms transition lasts a frame or two, with colours in between.
  await page.evaluate(async () => {
    const frame = () => new Promise(requestAnimationFrame);
    let still = 0;
    while (still < 3) {
      await frame();
      still = document.getAnimations().length ? 0 : still + 1;
    }
  });
  const wcag = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const structure = await new AxeBuilder({ page })
    .withRules([
      'landmark-one-main',
      'landmark-no-duplicate-main',
      'heading-order',
      'page-has-heading-one',
    ])
    .analyze();
  expect(
    [...wcag.violations, ...structure.violations].flatMap((v) =>
      v.nodes.map((n) => `${label}: ${v.id} ${n.target.join(' ')}`)
    )
  ).toEqual([]);
}

async function signIn(page: Page, path: string, name: string) {
  await page.goto(path);
  await page.getByRole('button', { name: `Continue as ${name}` }).click();
  await expect(
    page.getByRole('button', { name: 'Sign out' }).first()
  ).toBeVisible();
}

test.describe('addresses', () => {
  for (const [from, to] of [
    ['/', '/book'],
    ['/login', '/book'],
    ['/client', '/book'],
    ['/provider', '/schedule'],
  ])
    test(`${from} opens ${to}`, async ({ page }) => {
      await page.goto(from);
      await expect(page).toHaveURL(new RegExp(`${to}$`));
      await expect(page.getByLabel('Handle')).toBeVisible();
    });

  test('the app bar links to every page', async ({ page }) => {
    await page.goto('/book');
    for (const name of ['Assistant', 'Schedule', 'Book']) {
      await page.getByRole('link', { name, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/${name.toLowerCase()}$`));
    }
  });

  test('an unknown address says so, with a way back', async ({ page }) => {
    await page.goto('/does-not-exist');
    await expect(
      page.getByRole('heading', { name: 'Page not found' })
    ).toBeVisible();
    await page.getByRole('link', { name: 'Book a visit' }).click();
    await expect(page).toHaveURL(/\/book$/);
  });
});

test.describe('accessibility', () => {
  // Scan settled colours: with motion, a theme switch is mid-fade for 100 ms.
  test.use({ reducedMotion: 'reduce' });

  for (const theme of ['light', 'dark'] as const)
    test(`signed-out pages, ${theme} theme`, async ({ page }) => {
      for (const path of PAGES) {
        await page.goto(path);
        if (theme === 'dark') {
          const toggle = page.getByRole('button', { name: 'Dark theme' });
          await toggle.click();
          await expect(toggle).toHaveAttribute('aria-pressed', 'true');
        }
        await expectAccessible(page, `${path} ${theme}`);
      }
    });

  test('signed-in pages', async ({ page }) => {
    await signIn(page, '/book', 'Client One');
    await expectAccessible(page, 'book');
    await page.goto('/assistant');
    await expect(page.getByLabel('Message')).toBeVisible();
    await expectAccessible(page, 'assistant');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await signIn(page, '/schedule', 'Provider A');
    await expectAccessible(page, 'schedule');
  });

  test('links keep their contrast when the system prefers dark', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/no-such-page');
    await expectAccessible(page, '404, system dark');
  });

  test('honours reduced motion', async ({ page }) => {
    await page.goto('/book');
    const duration = await page
      .getByRole('button', { name: 'Sign in', exact: true })
      .evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration));
    expect(duration).toBeLessThanOrEqual(0.01);
  });
});

test.describe('keyboard', () => {
  /** Presses Tab until the element is focused, like a keyboard user would. */
  async function tabTo(page: Page, target: ReturnType<Page['locator']>) {
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab');
      if (await target.evaluate((el) => el === document.activeElement)) return;
    }
    throw new Error(`focus never reached ${target}`);
  }

  test('signs in, books and cancels without a mouse', async ({
    page,
    request,
  }) => {
    await publish(request, 4, '14:00', '14:30');
    const d = laDay(4);
    await page.goto('/book');
    await tabTo(page, page.getByLabel('Handle'));
    await page.keyboard.type('client1');
    await page.keyboard.press('Tab');
    await page.keyboard.type('local-demo-password');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Signed in as Client One')).toBeVisible();

    const day = page.getByRole('button', {
      name: `${d.format('ddd D')} ${d.format('MMMM')}`,
    });
    await tabTo(page, day);
    await page.keyboard.press('Enter');
    const time = page.getByRole('button', { name: '2:15 PM', exact: true });
    await expect(time).toBeEnabled();
    await tabTo(page, time);
    await page.keyboard.press('Enter');
    await tabTo(
      page,
      page.getByRole('button', { name: 'Confirm booking at 2:15 PM' })
    );
    await page.keyboard.press('Enter');
    const notice = page.locator('#booking-notice').getByRole('alert');
    await expect(notice).toContainText('Booked');

    // The tests share one database: give the time back.
    await tabTo(
      page,
      page
        .getByRole('list', { name: 'Your bookings' })
        .getByRole('listitem')
        .filter({ hasText: '2:15 PM' })
        .getByRole('button', { name: /^Cancel/ })
    );
    await page.keyboard.press('Enter');
    await expect(notice).toContainText('Cancelled');
  });

  test('every stop on the sign-in page shows where focus is', async ({
    page,
  }) => {
    await page.goto('/book');
    const unmarked: string[] = [];
    let stops = 0;
    for (let i = 0; i < 16; i++) {
      await page.keyboard.press('Tab');
      // Buttons animate their ring in over 100 ms.
      await page.waitForTimeout(150);
      const state = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        const style = getComputedStyle(el);
        const ring =
          style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2;
        // MUI text fields draw focus as a thicker border on their frame.
        const field = !!el.closest('.Mui-focused');
        return { ok: ring || field, name: el.textContent || el.tagName };
      });
      if (state) stops++;
      if (state && !state.ok) unmarked.push(state.name);
    }
    expect(stops).toBeGreaterThan(8);
    expect(unmarked).toEqual([]);
  });
});

for (const width of [320, 640])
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
    for (const path of PAGES) {
      await page.goto(path);
      expect(await overflow(), path).toBeLessThanOrEqual(0);
    }
    await signIn(page, '/book', 'Client One');
    expect(await overflow(), 'book').toBeLessThanOrEqual(0);
    await page.goto('/assistant');
    await expect(page.getByLabel('Message')).toBeVisible();
    expect(await overflow(), 'assistant').toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await signIn(page, '/schedule', 'Provider A');
    expect(await overflow(), 'schedule').toBeLessThanOrEqual(0);
  });
