import { createContext, useContext } from 'react';
import { Platform } from 'react-native';
import { defaultMode } from '../../tokens/semantic';
import type { Brand, Mode } from '../contracts';
import {
  getNativeTheme,
  type FormaNativeTheme,
  type NativePlatform,
} from './theme';

export interface FormaNativeContextValue {
  brand: Brand;
  mode: Mode;
  platform: NativePlatform;
  theme: FormaNativeTheme;
}

export const FormaNativeContext = createContext<FormaNativeContextValue | null>(
  null
);

export const currentPlatform = (): NativePlatform =>
  Platform.OS === 'android' || Platform.OS === 'ios' ? Platform.OS : 'web';

const fallback = new Map<NativePlatform, FormaNativeContextValue>();

/**
 * The nearest provider's theme. Outside a provider: reservation in its
 * default mode on the current platform, so components never render unstyled.
 */
export function useFormaTheme(): FormaNativeContextValue {
  const value = useContext(FormaNativeContext);
  if (value) return value;
  const platform = currentPlatform();
  let fb = fallback.get(platform);
  if (!fb) {
    fb = {
      brand: 'reservation',
      mode: defaultMode.reservation,
      platform,
      theme: getNativeTheme('reservation', defaultMode.reservation, platform),
    };
    fallback.set(platform, fb);
  }
  return fb;
}
