import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { brands, modes } from '../tokens/semantic';
import { getNativeTheme } from '../src/native/theme';
import { buildOutputs } from './helpers';

const out = buildOutputs();
const combos = brands.flatMap((brand) =>
  modes.flatMap((mode) =>
    (['web', 'ios', 'android', 'macos', 'windows', undefined] as const).map(
      (platform) => ({
        brand,
        mode,
        platform,
      })
    )
  )
);

describe('native components use the published native tokens', () => {
  it.each(combos)(
    'getNativeTheme equals dist getTheme for $brand/$mode/$platform',
    async ({ brand, mode, platform }) => {
      const native = await out.importNative();
      expect(getNativeTheme(brand, mode, platform)).toEqual(
        native.getTheme(brand, mode, platform)
      );
    }
  );

  it('maps Platform.OS values without their own targets: macos→ios, windows→web', async () => {
    const native = await out.importNative();
    for (const get of [getNativeTheme, native.getTheme]) {
      expect(get('reservation', 'light', 'macos')).toEqual(
        get('reservation', 'light', 'ios')
      );
      expect(get('reservation', 'light', 'windows')).toEqual(
        get('reservation', 'light', 'web')
      );
    }
    expect(() => native.getTheme('reservation', 'light', 'tvos')).toThrow(
      /Unknown platform tvos/
    );
  });

  it('defaults to the brand default mode like getTheme', async () => {
    const native = await out.importNative();
    expect(getNativeTheme('pokedex')).toEqual(native.getTheme('pokedex'));
  });

  it('src/native/theme.generated.ts is up to date (run npm run build:tokens)', () => {
    const committed = readFileSync(
      join(__dirname, '../src/native/theme.generated.ts'),
      'utf8'
    );
    expect(committed).toBe(out.nativeThemeTypes);
  });
});
