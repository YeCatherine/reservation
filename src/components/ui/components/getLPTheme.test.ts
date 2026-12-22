import { describe, expect, it } from 'vitest';
import tokens from '@forma/ui/tokens.json';
import getLPTheme, { brand } from './getLPTheme';
import { cobalt } from './forma';

/**
 * Web and native are one product: the MUI theme must show Forma's
 * reservation brand, not a palette of its own. The roles are read straight from the
 * packaged @forma/ui (tokens.json), the same build the native app installs.
 */
describe('the web theme follows Forma', () => {
  for (const mode of ['light', 'dark'] as const) {
    it(`uses Forma's reservation roles in ${mode} mode`, () => {
      const palette = getLPTheme(mode).palette!;
      const theme = tokens.themes.reservation[mode];
      const roles = {
        accent: theme['color.accent'],
        accentHover: theme['color.accentHover'],
        textOnAccent: theme['color.textOnAccent'],
        text: theme['color.text'],
        textMuted: theme['color.textMuted'],
        surface: theme['color.surface'],
        canvas: theme['color.canvas'],
      };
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
    expect(brand['500']).toBe(cobalt[500]);
    expect(brand['900']).toBe(cobalt[900]);
  });
});
