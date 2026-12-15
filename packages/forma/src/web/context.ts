import { createContext, useContext } from 'react';
import type { Brand, Mode } from '../contracts';

export interface FormaContextValue {
  brand: Brand;
  /** Undefined when the mode follows the operating system. */
  mode?: Mode;
}

export const FormaContext = createContext<FormaContextValue | null>(null);

/** Brand and mode of the nearest FormaProvider (null outside one). */
export function useForma(): FormaContextValue | null {
  return useContext(FormaContext);
}

/** Data attributes that scope Forma CSS variables to a brand and mode. */
export function themeAttributes(value: FormaContextValue | null) {
  if (!value) return {};
  return {
    'data-forma-brand': value.brand,
    ...(value.mode ? { 'data-forma-theme': value.mode } : {}),
  };
}
