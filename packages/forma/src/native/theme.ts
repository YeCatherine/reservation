import { defaultMode, type Brand, type Mode } from '../../tokens/semantic';
import {
  resolveNativeTheme,
  toNativePlatform,
  type PlatformOS,
} from '../tokens/compile';
import { resolveTheme } from '../tokens/theme';
import type { FormaNativeTheme, NativePlatform } from './theme.generated';

export type { FormaNativeTheme, NativePlatform, PlatformOS };
export { toNativePlatform };

const cache = new Map<string, FormaNativeTheme>();

/**
 * Resolved native theme for a brand, mode (default: the brand's default) and
 * platform. Same values as getTheme in @forma/ui/native/tokens.
 */
export function getNativeTheme(
  brand: Brand,
  mode: Mode = defaultMode[brand],
  os?: PlatformOS
): FormaNativeTheme {
  const platform = toNativePlatform(os);
  const key = `${brand}/${mode}/${platform}`;
  let theme = cache.get(key);
  if (!theme) {
    theme = resolveNativeTheme(
      resolveTheme(brand, mode),
      platform
    ) as unknown as FormaNativeTheme;
    cache.set(key, theme);
  }
  return theme;
}
