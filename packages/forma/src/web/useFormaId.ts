import * as React from 'react';

let counter = 0;

/**
 * Stable unique id. Uses React.useId on React 18+, and a per-instance
 * counter on React 17 (Forma supports react >= 17).
 */
function useIdFallback(): string {
  const [id] = React.useState(() => `forma-${++counter}`);
  return id;
}

// Read useId from a plain copy of React's exports. A direct `React.useId`
// is checked at build time by webpack 5 against React 17's export list and
// fails the consumer's build ("export 'useId' was not found in 'react'").
const reactExports: { useId?: () => string } = { ...React };

// Chosen once per module load, so the hook order never changes between renders.
export const useFormaId: () => string = reactExports.useId ?? useIdFallback;
