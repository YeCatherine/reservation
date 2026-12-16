import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { brands, defaultMode, modes } from '../tokens/semantic';
import { buildOutputs, declarationsFor, getPath, resolveVar } from './helpers';

const out = buildOutputs();
const { tokens } = out;
/** Independent of the emitter: px/ms values carry their unit in CSS. */
const expectedCss = (value: string | number, unit: 'px' | 'ms' | null) =>
  unit === null ? String(value) : `${value}${unit}`;

const themes = brands.flatMap((brand) =>
  modes.map((mode) => ({ brand, mode }))
);

const themedSelector = (brand: string, mode: string) =>
  `[data-forma-brand="${brand}"][data-forma-theme="${mode}"]`;
const brandOnlySelector = (brand: string) =>
  `[data-forma-brand="${brand}"]:not([data-forma-theme])`;

/** Asserts a CSS rule carries exactly the JSON theme, value for value. */
function expectCssMatchesJson(
  decls: Map<string, string>,
  brand: (typeof brands)[number],
  mode: (typeof modes)[number]
) {
  const paths = Object.keys(tokens.themes[brand][mode]);
  expect([...decls.keys()].sort()).toEqual(
    paths.map((p) => tokens.cssVars[p]).sort()
  );
  for (const path of paths) {
    const expected = expectedCss(
      tokens.themes[brand][mode][path],
      tokens.units[path]
    );
    expect(
      resolveVar(decls, tokens.cssVars[path]),
      `${brand}/${mode} ${path}`
    ).toBe(expected);
  }
}

describe('token outputs agree', () => {
  it('covers 3 brands x 2 modes with the same token set', () => {
    expect(tokens.brands).toEqual(['reservation', 'pokedex', 'bookverse']);
    expect(tokens.modes).toEqual(['light', 'dark']);
    const reference = Object.keys(tokens.themes.reservation.light);
    expect(reference.length).toBeGreaterThan(150);
    for (const { brand, mode } of themes) {
      expect(Object.keys(tokens.themes[brand][mode])).toEqual(reference);
    }
  });

  it.each(themes)('CSS equals JSON for $brand/$mode', ({ brand, mode }) => {
    expectCssMatchesJson(
      declarationsFor(out.css, themedSelector(brand, mode)),
      brand,
      mode
    );
  });

  it.each(themes)(
    'native equals JSON for $brand/$mode',
    async ({ brand, mode }) => {
      const native = await out.importNative();
      // The web platform reads the same values as CSS and JSON.
      const theme = native.getTheme(brand, mode, 'web');
      for (const [path, value] of Object.entries(tokens.themes[brand][mode])) {
        expect(getPath(theme, path), `${brand}/${mode} ${path}`).toStrictEqual(
          value
        );
      }
    }
  );

  it('native px and ms tokens are plain numbers', () => {
    const units = Object.entries(tokens.units).filter(
      ([, unit]) => unit !== null
    );
    expect(units.length).toBeGreaterThan(40);
    for (const [path] of units) {
      expect(typeof tokens.themes.pokedex.dark[path], path).toBe('number');
    }
  });

  it('native getTheme falls back to the brand default mode', async () => {
    const native = await out.importNative();
    expect(native.defaultMode).toEqual(defaultMode);
    expect(native.getTheme('pokedex')).toEqual(
      native.getTheme('pokedex', 'dark')
    );
    expect(native.getTheme('bookverse')).toEqual(
      native.getTheme('bookverse', 'light')
    );
    expect(() => native.getTheme('unknown', 'light')).toThrow(
      /Unknown Forma theme/
    );
  });

  it('native declarations type-check against the generated module', () => {
    const usage = `${out.dir}/usage.ts`;
    ts.sys.writeFile(
      usage,
      [
        "import { getTheme, tokens, type FormaNativeTheme } from './tokens';",
        "const t: FormaNativeTheme = getTheme('pokedex', 'dark', 'android');",
        'const n: number = t.space[4] + t.target.android + t.motion.duration;',
        'const m: number = t.component.button.minTarget;',
        'const raw: number = tokens.pokedex.dark.component.button.minTarget.ios;',
        '// @ts-expect-error unknown platform is rejected',
        "getTheme('pokedex', 'dark', 'tvos');",
        "const w: number = getTheme('pokedex', 'dark', 'windows').target.web;",
        'const c: string = tokens.bookverse.light.color.accent;',
        '// @ts-expect-error unknown brand is rejected',
        "getTheme('other');",
        'export { n, c, m, raw, w };',
      ].join('\n')
    );
    const program = ts.createProgram([usage], {
      strict: true,
      noEmit: true,
      // Only the generated module: no ambient @types from the workspace.
      types: [],
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      target: ts.ScriptTarget.ES2022,
    });
    const diagnostics = ts
      .getPreEmitDiagnostics(program)
      .map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
    expect(diagnostics).toEqual([]);
  });
});

describe('CSS scoping', () => {
  it.each(brands)('brand-only scope uses the default mode for %s', (brand) => {
    expectCssMatchesJson(
      declarationsFor(out.css, brandOnlySelector(brand)),
      brand,
      defaultMode[brand]
    );
  });

  it.each(brands)(
    'brand-only scope follows prefers-color-scheme for %s',
    (brand) => {
      const other = defaultMode[brand] === 'light' ? 'dark' : 'light';
      expectCssMatchesJson(
        declarationsFor(
          out.css,
          brandOnlySelector(brand),
          `prefers-color-scheme: ${other}`
        ),
        brand,
        other
      );
    }
  );

  it('pokedex defaults to dark, the others to light', () => {
    expect(defaultMode).toEqual({
      reservation: 'light',
      pokedex: 'dark',
      bookverse: 'light',
    });
  });

  it('reduced motion sets every motion duration to 0ms in every scope', () => {
    const durations = Object.keys(tokens.units).filter(
      (path) => path.startsWith('motion.') && tokens.units[path] === 'ms'
    );
    expect(durations).toEqual([
      'motion.duration',
      'motion.durationFast',
      'motion.durationSlow',
    ]);
    for (const selector of [
      '[data-forma-brand][data-forma-theme],\n  [data-forma-brand]:not([data-forma-theme])',
    ]) {
      const decls = declarationsFor(
        out.css,
        selector,
        'prefers-reduced-motion: reduce'
      );
      expect(Object.fromEntries(decls)).toEqual(
        Object.fromEntries(
          durations.map((path) => [tokens.cssVars[path], '0ms'])
        )
      );
    }
    // Emitted last so it overrides the equally specific theme rules.
    expect(
      out.css.lastIndexOf('@media (prefers-reduced-motion: reduce)')
    ).toBeGreaterThan(out.css.lastIndexOf('@media (prefers-color-scheme'));
  });

  it('component tokens reference semantic variables in CSS', () => {
    const decls = declarationsFor(
      out.css,
      themedSelector('reservation', 'light')
    );
    expect(decls.get('--forma-component-button-primary-bg')).toBe(
      'var(--forma-color-accent)'
    );
    expect(decls.get('--forma-component-button-min-target')).toBe(
      'var(--forma-target-web)'
    );
    expect(decls.get('--forma-color-accent')).toBe('#244BFF');
    expect(decls.get('--forma-space-4')).toBe('16px');
    expect(decls.get('--forma-motion-duration')).toBe('180ms');
    expect(decls.get('--forma-font-weight-semibold')).toBe('600');
    expect(decls.get('--forma-font-line-height-normal')).toBe('1.5');
  });
});

describe('native minimum targets per platform (contract: iOS 44, Android 48, web 44)', () => {
  /** Paths whose source references the web target, e.g. button.minTarget. */
  const targetPaths = Object.entries(tokens.themes.reservation.light)
    .filter(
      ([path]) => path.startsWith('component.') && path.endsWith('.minTarget')
    )
    .map(([path]) => path);

  it('finds every component minimum target', () => {
    expect(targetPaths).toEqual(
      expect.arrayContaining([
        'component.button.minTarget',
        'component.iconButton.minTarget',
        'component.input.minTarget',
        'component.select.minTarget',
        'component.checkbox.minTarget',
        'component.chip.minTarget',
      ])
    );
  });

  it.each([
    ['ios', 44],
    ['android', 48],
    ['web', 44],
  ] as const)(
    'getTheme(..., %s) gives %d for every minTarget',
    async (platform, size) => {
      const native = await out.importNative();
      for (const { brand, mode } of themes) {
        const theme = native.getTheme(brand, mode, platform);
        for (const path of targetPaths) {
          expect(getPath(theme, path), `${brand}/${mode} ${path}`).toBe(size);
        }
      }
    }
  );

  it('without a platform, uses the strictest target so nothing is undersized', async () => {
    const native = await out.importNative();
    const theme = native.getTheme('reservation', 'light');
    for (const path of targetPaths) expect(getPath(theme, path), path).toBe(48);
  });

  it('raw tokens keep all three platform values', async () => {
    const native = await out.importNative();
    for (const path of targetPaths) {
      expect(getPath(native.tokens.bookverse.dark, path), path).toEqual({
        web: 44,
        ios: 44,
        android: 48,
      });
    }
  });

  it('rejects an unknown platform', async () => {
    const native = await out.importNative();
    expect(() => native.getTheme('pokedex', 'dark', 'tvos')).toThrow(
      /Unknown platform/
    );
  });

  it('does not touch other numbers', async () => {
    const native = await out.importNative();
    const android = native.getTheme('pokedex', 'dark', 'android');
    expect(android.component.button.height.md).toBe(44);
    expect(android.target).toEqual({ web: 44, ios: 44, android: 48 });
  });
});
