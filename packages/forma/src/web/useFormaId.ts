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

const reactUseId = (React as { useId?: () => string }).useId;

// Chosen once per module load, so the hook order never changes between renders.
export const useFormaId: () => string = reactUseId ?? useIdFallback;
