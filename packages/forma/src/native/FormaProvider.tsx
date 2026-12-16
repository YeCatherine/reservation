import { useMemo, type ReactElement } from 'react';
import { defaultMode } from '../../tokens/semantic';
import type { FormaProviderProps } from '../contracts';
import { currentPlatform, FormaNativeContext } from './context';
import { getNativeTheme, type NativePlatform } from './theme';

export interface NativeFormaProviderProps extends FormaProviderProps {
  /** Defaults to Platform.OS; picks 44pt (iOS), 48dp (Android) targets. */
  platform?: NativePlatform;
}

/**
 * Provides the resolved theme for a brand and mode. Without `mode` the
 * brand's default mode is used.
 */
export function FormaProvider({
  brand,
  mode,
  platform,
  children,
}: NativeFormaProviderProps): ReactElement {
  const resolvedMode = mode ?? defaultMode[brand];
  const resolvedPlatform = platform ?? currentPlatform();
  const value = useMemo(
    () => ({
      brand,
      mode: resolvedMode,
      platform: resolvedPlatform,
      theme: getNativeTheme(brand, resolvedMode, resolvedPlatform),
    }),
    [brand, resolvedMode, resolvedPlatform]
  );
  return (
    <FormaNativeContext.Provider value={value}>
      {children}
    </FormaNativeContext.Provider>
  );
}
