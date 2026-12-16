/**
 * 0.2.0 stylesheet guarantees: one token file per brand, a cascade-layer
 * variant of styles.css, and button fills that survive a reset (Tailwind
 * preflight's [type='button']) loaded after Forma — checked in Chromium,
 * because jsdom does not apply selector specificity.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { brands } from '../tokens/semantic';
import { buildOutputs } from './helpers';

const root = join(__dirname, '..');
const out = buildOutputs();
const styles = readFileSync(join(root, 'src/web/styles.css'), 'utf8');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

describe('per-brand token files', () => {
  it.each(brands)('%s: only its own selectors, same values', (brand) => {
    const css = out.cssByBrand[brand];
    for (const other of brands.filter((b) => b !== brand))
      expect(css).not.toContain(`data-forma-brand="${other}"`);
    // Every rule for this brand is byte-identical to tokens.css.
    const blocks = css
      .split('\n\n')
      .filter((b) => b.includes(`data-forma-brand="${brand}"`));
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) expect(out.css).toContain(block);
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
  });

  it('are exported', () => {
    for (const brand of brands)
      expect(pkg.exports[`./tokens.${brand}.css`]).toBe(
        `./dist/tokens.${brand}.css`
      );
    expect(pkg.exports['./styles.layer.css']).toBe('./dist/styles.layer.css');
  });
});

const preflight = `button, [type='button'], [type='reset'], [type='submit'] {
  -webkit-appearance: button; background-color: transparent; background-image: none;
}`;

describe('in Chromium', () => {
  let browser: Browser;
  beforeAll(async () => {
    browser = await chromium.launch();
  });
  afterAll(async () => {
    await browser?.close();
  });

  const fill = async (head: string) => {
    const page = await browser.newPage();
    await page.setContent(
      `<!doctype html><html data-forma-brand="reservation" data-forma-theme="light"><head>${head}</head>
       <body><button type="button" class="forma-button forma-focusable" data-variant="primary">Book</button></body></html>`
    );
    const color = await page
      .locator('button')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    await page.close();
    return color;
  };
  const accent = 'rgb(36, 75, 255)'; // reservation light primary fill #244BFF

  it('a reset loaded after styles.css does not erase the primary fill', async () => {
    expect(
      await fill(
        `<style>${out.css}</style><style>${styles}</style><style>${preflight}</style>`
      )
    ).toBe(accent);
  });

  it('styles.layer.css: Forma wins over a layered reset, utilities still win', async () => {
    const layered = `@layer forma {\n${styles}\n}`;
    const head = (extra: string) =>
      `<style>@layer base, forma, utilities;</style><style>${out.css}</style>
       <style>${layered}</style><style>@layer base { ${preflight} }</style>${extra}`;
    expect(await fill(head(''))).toBe(accent);
    expect(
      await fill(
        head(
          `<style>@layer utilities { .forma-button { background-color: rgb(1, 2, 3); } }</style>`
        )
      )
    ).toBe('rgb(1, 2, 3)');
  });
});
