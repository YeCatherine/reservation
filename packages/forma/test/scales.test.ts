import { describe, expect, it } from 'vitest';
import { compileJson, resolveAll } from '../src/tokens/compile';
import { brands, modes } from '../tokens/semantic';

const json = compileJson(resolveAll(), 'test');
const all = brands.flatMap((brand) => modes.map((mode) => ({ brand, mode })));

describe('spacing scale', () => {
  it('is the contract 4px grid', () => {
    const space = Object.fromEntries(
      Object.entries(json.themes.reservation.light)
        .filter(([path]) => path.startsWith('space.'))
        .map(([path, value]) => [path.slice('space.'.length), value])
    );
    expect(space).toEqual({ 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 6: 24, 8: 32 });
    for (const [step, value] of Object.entries(space)) {
      expect(value).toBe(Number(step) * 4);
      expect(json.units[`space.${step}`]).toBe('px');
    }
  });
});

describe('target sizes', () => {
  it.each(all)(
    'meets platform minimums for $brand/$mode',
    ({ brand, mode }) => {
      const theme = json.themes[brand][mode];
      expect(theme['target.web']).toBe(44);
      expect(theme['target.ios']).toBe(44);
      expect(theme['target.android']).toBe(48);

      const minTargets = Object.keys(theme).filter((path) =>
        path.endsWith('.minTarget')
      );
      expect(minTargets.sort()).toEqual(
        [
          'component.button.minTarget',
          'component.checkbox.minTarget',
          'component.chip.minTarget',
          'component.iconButton.minTarget',
          'component.input.minTarget',
          'component.select.minTarget',
        ].sort()
      );
      for (const path of minTargets)
        expect(theme[path], path).toBeGreaterThanOrEqual(44);

      // Default-size controls are full-size targets without any hit-area help.
      for (const path of [
        'component.button.height.md',
        'component.iconButton.size.md',
        'component.input.height',
        'component.select.height',
        'component.select.optionHeight',
        'component.tabs.height',
      ]) {
        expect(theme[path], path).toBeGreaterThanOrEqual(44);
      }
    }
  );
});

describe('brand shape and motion', () => {
  it('uses the contract card radius and motion duration per brand', () => {
    const pick = (path: string) =>
      Object.fromEntries(
        brands.map((brand) => [brand, json.themes[brand].light[path]])
      );
    expect(pick('radius.card')).toEqual({
      reservation: 12,
      pokedex: 20,
      bookverse: 16,
    });
    expect(pick('motion.duration')).toEqual({
      reservation: 180,
      pokedex: 320,
      bookverse: 260,
    });
  });

  it('uses the font direction per brand without network fonts', () => {
    const t = json.themes;
    expect(t.reservation.light['font.body']).toMatch(/^"Inter", system-ui/);
    expect(t.pokedex.dark['font.heading']).toMatch(
      /^"Barlow Condensed", "Arial Narrow"/
    );
    expect(t.bookverse.light['font.heading']).toMatch(
      /^"Source Serif 4".*Georgia/
    );
    for (const { brand, mode } of all) {
      for (const [path, value] of Object.entries(json.themes[brand][mode])) {
        if (path.startsWith('font.') && typeof value === 'string') {
          expect(value, path).not.toMatch(/url\(|https?:/);
        }
      }
    }
  });

  it('draws a 2px focus ring with a 2px offset in the focus colour', () => {
    for (const { brand, mode } of all) {
      const theme = json.themes[brand][mode];
      expect(theme['component.focus.ringWidth']).toBe(2);
      expect(theme['component.focus.ringOffset']).toBe(2);
      expect(theme['component.focus.ringColor']).toBe(theme['color.focusRing']);
    }
  });
});
