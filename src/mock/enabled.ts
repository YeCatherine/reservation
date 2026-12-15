/**
 * Whether the in-browser Mirage API should start.
 *
 * Always on for the Vite dev server. Production builds only include it when
 * built with VITE_USE_MOCK_API=true (there is no real backend yet), so the
 * decision is explicit instead of depending on NODE_ENV overrides.
 */
export function isMockApiEnabled(env: {
  DEV?: boolean;
  VITE_USE_MOCK_API?: string;
}): boolean {
  return env.DEV === true || env.VITE_USE_MOCK_API === 'true';
}

/**
 * The decision for the running build. Written as a plain expression on
 * import.meta.env (not a call) so Vite replaces it with a literal and the
 * bundler drops the Mirage chunk entirely when it is false.
 */
export const mockApiEnabled: boolean =
  import.meta.env.DEV || import.meta.env.VITE_USE_MOCK_API === 'true';
