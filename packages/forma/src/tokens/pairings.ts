import type { ColorRole } from '../../tokens/semantic';

export interface Pairing {
  fg: ColorRole;
  bg: ColorRole;
  /** Minimum WCAG contrast ratio. */
  min: number;
}

const TEXT = 4.5;
const NON_TEXT = 3;

const subtleRoles: ColorRole[] = [
  'subtle',
  'accentSubtle',
  'successSubtle',
  'warningSubtle',
  'dangerSubtle',
  'infoSubtle',
];

/** Every colour pairing the Forma contract requires, per brand and mode. */
export const pairings: Pairing[] = [
  { fg: 'text', bg: 'canvas', min: TEXT },
  { fg: 'text', bg: 'surface', min: TEXT },
  { fg: 'textMuted', bg: 'canvas', min: TEXT },
  { fg: 'textMuted', bg: 'surface', min: TEXT },
  { fg: 'textOnAccent', bg: 'accent', min: TEXT },
  { fg: 'textOnAccent', bg: 'accentHover', min: TEXT },
  { fg: 'accentText', bg: 'canvas', min: TEXT },
  { fg: 'accentText', bg: 'surface', min: TEXT },
  { fg: 'success', bg: 'successSubtle', min: TEXT },
  { fg: 'warning', bg: 'warningSubtle', min: TEXT },
  { fg: 'danger', bg: 'dangerSubtle', min: TEXT },
  { fg: 'info', bg: 'infoSubtle', min: TEXT },
  ...subtleRoles.map((bg) => ({ fg: 'text' as const, bg, min: TEXT })),
  { fg: 'focusRing', bg: 'canvas', min: NON_TEXT },
  { fg: 'focusRing', bg: 'surface', min: NON_TEXT },
  { fg: 'borderStrong', bg: 'canvas', min: NON_TEXT },
  { fg: 'accent', bg: 'canvas', min: NON_TEXT },
];
