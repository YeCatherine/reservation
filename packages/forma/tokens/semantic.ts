/**
 * Semantic layer: what a value is for, per brand and colour mode.
 * Every colour pairing used here is checked by the contrast tests
 * (test/contrast.test.ts) against the thresholds in the Forma contract.
 */
import type { Px, Ms } from '../src/tokens/leaf';
import * as p from './primitive';

export const brands = ['reservation', 'pokedex', 'bookverse'] as const;
export const modes = ['light', 'dark'] as const;

export type Brand = (typeof brands)[number];
export type Mode = (typeof modes)[number];

/** Mode used when a product does not choose one explicitly. */
export const defaultMode: Record<Brand, Mode> = {
  reservation: 'light',
  pokedex: 'dark',
  bookverse: 'light',
};

export const colorRoles = [
  'canvas',
  'surface',
  'surfaceRaised',
  'subtle',
  'text',
  'textMuted',
  'textOnAccent',
  'accent',
  'accentHover',
  'accentText',
  'accentSubtle',
  'border',
  'borderStrong',
  'focusRing',
  'overlay',
  'success',
  'successSubtle',
  'warning',
  'warningSubtle',
  'danger',
  'dangerSubtle',
  'info',
  'infoSubtle',
] as const;

export type ColorRole = (typeof colorRoles)[number];
export type SemanticColors = Record<ColorRole, string>;

const { color: c } = p;

/** Status colours shared by every light theme. */
const statusLight = {
  success: c.green[700],
  successSubtle: c.green[50],
  warning: c.amber[800],
  warningSubtle: c.amber[50],
  danger: c.red[700],
  dangerSubtle: c.red[50],
  info: c.blue[700],
  infoSubtle: c.blue[50],
} as const;

/** Status colours shared by every dark theme. */
const statusDark = {
  success: c.green[300],
  successSubtle: c.green[900],
  warning: c.amber[300],
  warningSubtle: c.amber[900],
  danger: c.red[300],
  dangerSubtle: c.red[900],
  info: c.blue[300],
  infoSubtle: c.blue[900],
} as const;

export const colors: Record<Brand, Record<Mode, SemanticColors>> = {
  reservation: {
    light: {
      canvas: c.neutral[50],
      surface: c.white,
      surfaceRaised: c.white,
      subtle: c.neutral[100],
      text: c.neutral[900],
      textMuted: c.neutral[600],
      textOnAccent: c.white,
      accent: c.cobalt[500],
      accentHover: c.cobalt[600],
      accentText: c.cobalt[600],
      accentSubtle: c.cobalt[50],
      border: c.neutral[200],
      borderStrong: c.neutral[500],
      focusRing: c.cobalt[500],
      overlay: 'rgba(15, 23, 42, 0.5)',
      ...statusLight,
    },
    dark: {
      canvas: c.neutral[950],
      surface: c.neutral[900],
      surfaceRaised: c.neutral[800],
      subtle: c.neutral[800],
      text: c.neutral[50],
      textMuted: c.neutral[400],
      // Light cobalt fills need dark text to reach 4.5:1.
      textOnAccent: c.neutral[950],
      accent: c.cobalt[400],
      accentHover: c.cobalt[300],
      accentText: c.cobalt[300],
      accentSubtle: c.cobalt[900],
      border: c.neutral[800],
      borderStrong: c.neutral[500],
      focusRing: c.cobalt[300],
      overlay: 'rgba(2, 6, 23, 0.7)',
      ...statusDark,
    },
  },
  pokedex: {
    light: {
      canvas: c.charcoal[50],
      surface: c.white,
      surfaceRaised: c.white,
      subtle: c.charcoal[100],
      text: c.charcoal[950],
      textMuted: c.charcoal[600],
      textOnAccent: c.white,
      // Signature lime #D4FF24 is ~1.2:1 on a light canvas, below the 3:1
      // non-text minimum; light mode uses the deep lime of the same hue.
      accent: c.lime[800],
      accentHover: c.lime[900],
      accentText: c.lime[800],
      accentSubtle: c.lime[100],
      border: c.charcoal[200],
      borderStrong: c.charcoal[500],
      focusRing: c.lime[800],
      overlay: 'rgba(13, 13, 12, 0.5)',
      ...statusLight,
    },
    dark: {
      canvas: c.charcoal[950],
      surface: c.charcoal[900],
      surfaceRaised: c.charcoal[800],
      subtle: c.charcoal[800],
      text: c.charcoal[50],
      textMuted: c.charcoal[300],
      // Text on lime is charcoal, per the art direction.
      textOnAccent: c.charcoal[950],
      accent: c.lime[400],
      accentHover: c.lime[300],
      accentText: c.lime[400],
      accentSubtle: c.lime[900],
      border: c.charcoal[700],
      borderStrong: c.charcoal[400],
      focusRing: c.lime[400],
      overlay: 'rgba(0, 0, 0, 0.7)',
      ...statusDark,
    },
  },
  bookverse: {
    light: {
      canvas: c.ivory[100],
      surface: c.ivory[50],
      surfaceRaised: c.white,
      subtle: c.ivory[200],
      text: c.ivory[950],
      textMuted: c.ivory[700],
      textOnAccent: c.ivory[50],
      accent: c.burgundy[600],
      accentHover: c.burgundy[700],
      accentText: c.burgundy[600],
      accentSubtle: c.burgundy[50],
      border: c.ivory[300],
      borderStrong: c.ivory[600],
      focusRing: c.burgundy[600],
      overlay: 'rgba(26, 22, 15, 0.5)',
      ...statusLight,
    },
    dark: {
      canvas: c.ivory[950],
      surface: c.ivory[900],
      surfaceRaised: c.ivory[800],
      subtle: c.ivory[800],
      text: c.ivory[100],
      textMuted: c.ivory[400],
      textOnAccent: c.ivory[950],
      accent: c.burgundy[300],
      accentHover: c.burgundy[200],
      // Text and boundaries also sit on surfaceRaised/subtle (ivory-800):
      // burgundy-300 is 4.12:1 and ivory-600 2.74:1 there (QA-2).
      accentText: c.burgundy[200],
      accentSubtle: c.burgundy[900],
      border: c.ivory[800],
      borderStrong: c.ivory[500],
      focusRing: c.burgundy[300],
      overlay: 'rgba(10, 8, 5, 0.7)',
      ...statusDark,
    },
  },
};

export interface BrandStyle {
  font: {
    body: string;
    heading: string;
    mono: string;
    native: { body: string; heading: string; mono: string };
  };
  radius: { control: Px; card: Px; pill: Px };
  motion: { duration: Ms };
}

/** Brand art direction that does not depend on the colour mode. */
export const brandStyle: Record<Brand, BrandStyle> = {
  reservation: {
    font: {
      body: p.fontFamily.inter,
      heading: p.fontFamily.inter,
      mono: p.fontFamily.mono,
      native: {
        body: p.fontFamilyNative.sans,
        heading: p.fontFamilyNative.sans,
        mono: p.fontFamilyNative.mono,
      },
    },
    radius: { control: p.radius.md, card: p.radius.lg, pill: p.radius.pill },
    motion: { duration: p.duration.reservation },
  },
  pokedex: {
    font: {
      body: p.fontFamily.systemSans,
      heading: p.fontFamily.condensed,
      mono: p.fontFamily.mono,
      native: {
        body: p.fontFamilyNative.sans,
        heading: p.fontFamilyNative.condensed,
        mono: p.fontFamilyNative.mono,
      },
    },
    radius: { control: p.radius.lg, card: p.radius.xxl, pill: p.radius.pill },
    motion: { duration: p.duration.pokedex },
  },
  bookverse: {
    font: {
      body: p.fontFamily.serif,
      heading: p.fontFamily.serif,
      mono: p.fontFamily.mono,
      native: {
        body: p.fontFamilyNative.serif,
        heading: p.fontFamilyNative.serif,
        mono: p.fontFamilyNative.mono,
      },
    },
    radius: { control: p.radius.md, card: p.radius.xl, pill: p.radius.pill },
    motion: { duration: p.duration.bookverse },
  },
};
