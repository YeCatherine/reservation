/**
 * Forma as the web app sees it: the packaged @forma/ui, the same tarball the
 * native app installs (mobile/vendor/forma-ui-0.2.0.tgz).
 *
 * The package publishes the semantic roles of each brand at run time
 * (tokens.json). Its primitive colour ramps are published only as type
 * declarations, so the two the MUI tints use are written out here;
 * forma.test.ts compares them with the installed package and fails when a
 * new tarball changes them.
 */
import type { PaletteMode } from '@mui/material';
import tokens from '@forma/ui/tokens.json';

type RawRoles = (typeof tokens.themes.reservation)['light'];
type Prefixed<K> = K extends `color.${infer Role}` ? Role : never;
/** Colour roles of a brand and mode: canvas, surface, text, accent, ... */
export type FormaRoles = {
  [K in keyof RawRoles as Prefixed<K>]: RawRoles[K];
};

/** Forma's reservation theme for a mode: the single source of the brand's roles. */
export const formaRoles = (mode: PaletteMode): FormaRoles =>
  Object.fromEntries(
    Object.entries(tokens.themes.reservation[mode])
      .filter(([key]) => key.startsWith('color.'))
      .map(([key, value]) => [key.slice('color.'.length), value])
  ) as FormaRoles;

/** Cobalt, the reservation accent. */
export const cobalt = {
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
} as const;

/** Cool slate neutrals. */
export const neutral = {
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
} as const;
