/**
 * Design decision S08: a loading Button keeps full label contrast. It shows
 * a spinner and is aria-busy/aria-disabled, but is not dimmed (axe skips
 * aria-disabled elements, so this has to be computed here).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { containers, roleOf } from '../../src/tokens/componentPairings';
import { contrastRatio, parseHex } from '../../src/tokens/contrast';
import { brands, colors, modes } from '../../tokens/semantic';

const css = readFileSync(
  join(__dirname, '../../src/web/styles.css'),
  'utf8'
).replace(/\/\*[\s\S]*?\*\//g, '');

/** Lowest opacity any rule applies to a loading (aria-busy/aria-disabled) button. */
function loadingOpacity(): number {
  let opacity = 1;
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const appliesToLoading = selector
      .split(',')
      .some(
        (s) => /\.forma-button/.test(s) && /\[aria-(busy|disabled)/.test(s)
      );
    const match = /opacity:\s*([\d.]+)/.exec(body);
    if (appliesToLoading && match)
      opacity = Math.min(opacity, Number(match[1]));
  }
  return opacity;
}

const toHex = (rgb: number[]) =>
  '#' +
  rgb
    .map((c) => Math.round(c).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
/** Colour of `top` drawn at `alpha` over `under`. */
const blend = (top: string, under: string, alpha: number) => {
  const a = parseHex(top);
  const b = parseHex(under);
  return toHex(a.map((c, i) => alpha * c + (1 - alpha) * b[i]));
};

const variants = ['primary', 'secondary', 'ghost', 'danger'] as const;

describe('loading Button label contrast (S08)', () => {
  const alpha = loadingOpacity();
  const cases = brands.flatMap((brand) =>
    modes.flatMap((mode) =>
      variants.flatMap((variant) =>
        containers.map((container) => ({ brand, mode, variant, container }))
      )
    )
  );

  it.each(cases)(
    '$brand/$mode $variant on $container stays >= 4.5:1 while loading',
    ({ brand, mode, variant, container }) => {
      const theme = colors[brand][mode] as Record<string, string>;
      const under = theme[container.slice(6)];
      const bgRole = roleOf(`button.${variant}.bg`);
      const bg = bgRole === 'transparent' ? under : theme[bgRole];
      const fg = theme[roleOf(`button.${variant}.fg`) as string];
      // Element opacity composites the whole button over its container.
      const ratio = contrastRatio(
        blend(fg, under, alpha),
        blend(bg, under, alpha)
      );
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }
  );
});
