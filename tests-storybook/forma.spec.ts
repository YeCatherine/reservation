import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test, type Page } from '@playwright/test';

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const brands = ['reservation', 'pokedex', 'bookverse'] as const;
const modes = ['light', 'dark'] as const;

/** Story URL with the Forma toolbar globals set. */
const story = (id: string, brand = 'reservation', mode = 'light') =>
  `/iframe.html?id=${id}&viewMode=story&globals=formaBrand:${brand};formaMode:${mode}`;

/**
 * Resolves once Storybook reports the story rendered (after its play
 * function) or failed. The channel is created after page scripts start, so
 * the listener is attached by polling from an init script.
 */
async function trackStoryStatus(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as {
      __STORYBOOK_ADDONS_CHANNEL__?: {
        on: (e: string, f: (x?: unknown) => void) => void;
      };
      __formaStory?: string;
    };
    const timer = setInterval(() => {
      const channel = w.__STORYBOOK_ADDONS_CHANNEL__;
      if (!channel) return;
      clearInterval(timer);
      channel.on('storyRendered', () => (w.__formaStory ??= 'rendered'));
      const fail = (error?: unknown) =>
        (w.__formaStory = `failed: ${
          (error as { message?: string } | undefined)?.message ?? String(error)
        }`);
      channel.on('playFunctionThrewException', fail);
      channel.on('storyThrewException', fail);
      channel.on('storyErrored', fail);
    }, 10);
  });
}

async function storyStatus(page: Page) {
  await page.waitForFunction(
    () => (window as { __formaStory?: string }).__formaStory,
    null,
    {
      timeout: 15_000,
    }
  );
  return page.evaluate(
    () => (window as { __formaStory?: string }).__formaStory
  );
}

/** Waits for one-shot animations (fades, sheet rise); loops never end. */
async function settle(page: Page) {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((a) => a.effect?.getTiming().iterations !== Infinity)
      .every((a) => a.playState !== 'running')
  );
}

async function axeViolations(page: Page) {
  await page.addScriptTag({ content: axeSource });
  return page.evaluate(async () => {
    const axe = (
      window as unknown as {
        axe: {
          run: (
            c: unknown,
            o: unknown
          ) => Promise<{
            violations: Array<{
              id: string;
              nodes: Array<{ target: string[] }>;
            }>;
          }>;
        };
      }
    ).axe;
    const result = await axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] },
    });
    return result.violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`
    );
  });
}

test.describe('theme switcher', () => {
  for (const brand of brands) {
    for (const mode of modes) {
      test(`toolbar globals theme the gallery: ${brand}/${mode}`, async ({
        page,
      }) => {
        await trackStoryStatus(page);
        await page.goto(story('forma-gallery--themed', brand, mode));
        expect(await storyStatus(page)).toBe('rendered');
        const root = page
          .locator(`[data-forma-brand="${brand}"][data-forma-theme="${mode}"]`)
          .first();
        await expect(root).toBeVisible();
        // The canvas colour comes from this theme's tokens, not a default.
        const expected = await root.evaluate((el) =>
          getComputedStyle(el).getPropertyValue('--forma-color-canvas').trim()
        );
        const bg = await root.evaluate(
          (el) => getComputedStyle(el).backgroundColor
        );
        const hex = (rgb: string) =>
          '#' +
          (rgb.match(/\d+/g) ?? [])
            .slice(0, 3)
            .map((n) => Number(n).toString(16).padStart(2, '0'))
            .join('')
            .toUpperCase();
        expect(hex(bg)).toBe(expected.toUpperCase());
      });
    }
  }

  test('different themes really render differently', async ({ page }) => {
    const colours = new Set<string>();
    for (const brand of brands) {
      for (const mode of modes) {
        await page.goto(story('forma-gallery--themed', brand, mode));
        const button = page.getByRole('button', { name: 'Primary' });
        colours.add(
          await button.evaluate((el) => getComputedStyle(el).backgroundColor)
        );
      }
    }
    expect(colours.size).toBe(6);
  });
});

test.describe('interaction stories (play functions)', () => {
  for (const id of [
    'forma-interactions--dialog-keyboard',
    'forma-interactions--sheet-open',
    'forma-interactions--tabs-keyboard',
    'forma-interactions--toast-regions',
  ]) {
    test(id, async ({ page }) => {
      await trackStoryStatus(page);
      await page.goto(story(id));
      expect(await storyStatus(page)).toBe('rendered');
    });
  }
});

test.describe('accessibility with colour contrast (axe, real browser)', () => {
  for (const brand of brands) {
    for (const mode of modes) {
      test(`gallery ${brand}/${mode}`, async ({ page }) => {
        await page.goto(story('forma-gallery--themed', brand, mode));
        await page.getByRole('button', { name: 'Primary' }).waitFor();
        await settle(page);
        expect(await axeViolations(page)).toEqual([]);
      });

      test(`open sheet ${brand}/${mode}`, async ({ page }) => {
        await trackStoryStatus(page);
        await page.goto(story('forma-interactions--sheet-open', brand, mode));
        expect(await storyStatus(page)).toBe('rendered');
        await settle(page);
        expect(await axeViolations(page)).toEqual([]);
      });
    }
  }
});

test.describe('visual regression', () => {
  // Baselines are machine-local and gitignored (they depend on OS and fonts),
  // so on CI or a fresh checkout there is nothing meaningful to compare to.
  // Run locally: the first run records, later runs compare.
  test.skip(!!process.env.CI, 'visual baselines are local to one machine');
  test.use({ viewport: { width: 1280, height: 900 } });

  test('matrix: every brand × mode', async ({ page }) => {
    await page.goto(story('forma-gallery--matrix'));
    await page.getByRole('region', { name: 'bookverse dark' }).waitFor();
    await settle(page);
    await expect(page).toHaveScreenshot('matrix.png', { fullPage: true });
  });

  for (const brand of brands) {
    for (const mode of modes) {
      test(`open sheet ${brand}/${mode}`, async ({ page }) => {
        await trackStoryStatus(page);
        await page.goto(story('forma-interactions--sheet-open', brand, mode));
        expect(await storyStatus(page)).toBe('rendered');
        await settle(page);
        await expect(page).toHaveScreenshot(`sheet-${brand}-${mode}.png`);
      });
    }
  }
});
