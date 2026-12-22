import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import tokens from '@forma/ui/tokens.json';
import { cobalt, formaRoles, neutral } from './forma';

const require = createRequire(import.meta.url);

/** The hex values the installed @forma/ui declares for one primitive ramp. */
function declaredRamp(name: string) {
  const file = join(
    dirname(require.resolve('@forma/ui/package.json')),
    'dist/types/tokens/primitive.d.ts'
  );
  const block = new RegExp(name + ': \\{([^}]*)\\}').exec(
    readFileSync(file, 'utf8')
  );
  if (!block) throw new Error(`no ${name} ramp in ${file}`);
  return Object.fromEntries(
    [...block[1].matchAll(/readonly (\d+): "(#[0-9A-Fa-f]{6})"/g)].map((m) => [
      m[1],
      m[2],
    ])
  );
}

/**
 * The web app installs the packaged @forma/ui. The package publishes
 * semantic roles at run time (tokens.json) but its primitive ramps only as
 * type declarations, so the ramps live in forma.ts and are held to the
 * installed package here.
 */
describe('the web app reads the packaged Forma', () => {
  it('has the cobalt ramp the package declares', () => {
    expect(cobalt).toEqual(declaredRamp('cobalt'));
  });

  it('has the neutral ramp the package declares', () => {
    expect(neutral).toEqual(declaredRamp('neutral'));
  });

  for (const mode of ['light', 'dark'] as const) {
    it(`takes every reservation role from tokens.json in ${mode} mode`, () => {
      const raw = tokens.themes.reservation[mode];
      const roles = formaRoles(mode);
      const names = Object.keys(raw).filter((k) => k.startsWith('color.'));
      expect(names.length).toBeGreaterThan(20);
      for (const key of names) {
        expect(roles[key.slice('color.'.length) as keyof typeof roles]).toBe(
          raw[key as keyof typeof raw]
        );
      }
    });
  }

  it('puts the light accent on the cobalt ramp', () => {
    expect(formaRoles('light').accent).toBe(cobalt[500]);
    expect(formaRoles('light').accentHover).toBe(cobalt[600]);
  });
});
