/**
 * Primitive layer: raw ramps and scales with no meaning attached.
 * Semantic tokens pick from these; products never use them directly.
 */
import { ms, px } from '../src/tokens/leaf';

export const color = {
  white: '#FFFFFF',
  black: '#000000',
  /** Cool slate neutrals (reservation). */
  neutral: {
    50: '#F8FAFC',
    100: '#F1F5F9',
    200: '#E2E8F0',
    300: '#CBD5E1',
    400: '#94A3B8',
    500: '#64748B',
    600: '#475569',
    700: '#334155',
    800: '#1E293B',
    900: '#0F172A',
    950: '#020617',
  },
  cobalt: {
    50: '#EEF2FF',
    100: '#DCE3FF',
    200: '#B9C7FF',
    300: '#8DA2FF',
    400: '#5C77FF',
    500: '#244BFF',
    600: '#1A3BE0',
    700: '#152FB3',
    800: '#12278A',
    900: '#0F1F66',
  },
  lime: {
    50: '#FBFFE6',
    100: '#F4FFC2',
    200: '#EAFF8A',
    300: '#DEFF52',
    400: '#D4FF24',
    500: '#B8E600',
    600: '#8FB300',
    700: '#6B8600',
    800: '#4D6100',
    900: '#334000',
  },
  /** Warm-neutral dark greys (pokedex). */
  charcoal: {
    50: '#F5F5F4',
    100: '#E7E7E5',
    200: '#CFCFCC',
    300: '#A8A8A3',
    400: '#7A7A75',
    500: '#5A5A55',
    600: '#43433F',
    700: '#2E2E2B',
    800: '#1F1F1D',
    900: '#151514',
    950: '#0D0D0C',
  },
  burgundy: {
    50: '#FBEFF1',
    100: '#F5D7DD',
    200: '#EBAFBB',
    300: '#DB7E91',
    400: '#C24D66',
    500: '#9E2A43',
    600: '#741529',
    700: '#5E1121',
    800: '#470D19',
    900: '#300811',
  },
  /** Warm paper neutrals (bookverse). */
  ivory: {
    50: '#FFFDF8',
    100: '#FBF7EE',
    200: '#F4ECDD',
    300: '#E8DCC4',
    400: '#D3C1A0',
    500: '#B39F7C',
    600: '#8A785A',
    700: '#63563F',
    800: '#403729',
    900: '#2A241B',
    950: '#1A160F',
  },
  green: {
    50: '#ECFDF3',
    100: '#D1FADF',
    300: '#6CE9A6',
    600: '#157F3D',
    700: '#116632',
    900: '#053321',
  },
  amber: {
    50: '#FFFAEB',
    100: '#FEF0C7',
    300: '#FEC84B',
    700: '#93370D',
    800: '#7A2E0E',
    900: '#4E1D09',
  },
  red: {
    50: '#FEF3F2',
    100: '#FEE4E2',
    300: '#FDA29B',
    600: '#D92D20',
    700: '#B42318',
    900: '#55160C',
  },
  blue: {
    50: '#EFF8FF',
    100: '#D1E9FF',
    300: '#84CAFF',
    700: '#175CD3',
    900: '#102A56',
  },
} as const;

/** 4px base grid. Keys are multiples of the base unit. */
export const space = {
  0: px(0),
  1: px(4),
  2: px(8),
  3: px(12),
  4: px(16),
  6: px(24),
  8: px(32),
} as const;

export const radius = {
  none: px(0),
  sm: px(4),
  md: px(8),
  lg: px(12),
  xl: px(16),
  xxl: px(20),
  pill: px(999),
} as const;

export const fontFamily = {
  inter:
    '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  systemSans:
    'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  condensed:
    '"Barlow Condensed", "Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif',
  serif:
    '"Source Serif 4", "Source Serif Pro", Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace',
} as const;

/**
 * React Native takes one family name, not a stack. These are the names to
 * pass to `fontFamily` when the product has not bundled the web font.
 */
export const fontFamilyNative = {
  sans: 'System',
  condensed: 'System',
  serif: 'Georgia',
  mono: 'Menlo',
} as const;

export const fontSize = {
  xs: px(12),
  sm: px(14),
  md: px(16),
  lg: px(18),
  xl: px(20),
  xxl: px(24),
  xxxl: px(32),
} as const;

export const fontWeight = {
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
} as const;

export const lineHeight = {
  tight: 1.2,
  normal: 1.5,
  relaxed: 1.7,
} as const;

export const duration = {
  instant: ms(0),
  fast: ms(120),
  reservation: ms(180),
  bookverse: ms(260),
  pokedex: ms(320),
  slow: ms(400),
} as const;

export const easing = {
  standard: 'cubic-bezier(0.2, 0, 0, 1)',
  emphasized: 'cubic-bezier(0.3, 0, 0, 1.2)',
  exit: 'cubic-bezier(0.4, 0, 1, 1)',
} as const;

export const elevation = {
  0: 'none',
  1: '0 1px 2px rgba(15, 23, 42, 0.08), 0 1px 3px rgba(15, 23, 42, 0.06)',
  2: '0 4px 8px rgba(15, 23, 42, 0.10), 0 2px 4px rgba(15, 23, 42, 0.06)',
  3: '0 12px 24px rgba(15, 23, 42, 0.14), 0 4px 8px rgba(15, 23, 42, 0.08)',
} as const;

/** Minimum touch/click target per platform (px, pt, dp). */
export const target = {
  web: px(44),
  ios: px(44),
  android: px(48),
} as const;
