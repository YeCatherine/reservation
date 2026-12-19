import { describe, expect, it } from 'vitest';
import { color } from '@forma/tokens/primitive';
import { colors } from '@forma/tokens/semantic';
import getLPTheme, { brand } from './getLPTheme';

/**
 * Web and native are one product: the MUI theme must show Forma's
 * reservation brand, not a palette of its own.
 */
describe('the web theme follows Forma', () => {
  for (const mode of ['light', 'dark'] as const) {
    it(`uses Forma's reservation roles in ${mode} mode`, () => {
      const palette = getLPTheme(mode).palette!;
      const roles = colors.reservation[mode];
      expect(palette.primary).toMatchObject({
        main: roles.accent,
        dark: roles.accentHover,
        contrastText: roles.textOnAccent,
      });
      expect(palette.text).toMatchObject({
        primary: roles.text,
        secondary: roles.textMuted,
      });
      expect(palette.background).toMatchObject({
        default: roles.surface,
        paper: roles.canvas,
      });
    });
  }

  it('tints with the cobalt ramp', () => {
    expect(brand['500']).toBe(color.cobalt[500]);
    expect(brand['900']).toBe(color.cobalt[900]);
  });
});
