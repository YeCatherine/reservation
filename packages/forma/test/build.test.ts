/**
 * Builds the web bundle and declarations into a temp folder and checks what
 * consumers receive: Next.js App Router needs "use client" as the first
 * statement, React 17/19 type users need declarations without
 * react/jsx-runtime, and nothing but react/react-dom may be imported.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const out = mkdtempSync(join(tmpdir(), 'forma-build-'));

beforeAll(async () => {
  await build({
    configFile: join(root, 'vite.lib.config.ts'),
    root,
    logLevel: 'silent',
    build: { outDir: join(out, 'web'), emptyOutDir: true },
  });
  await build({
    configFile: join(root, 'vite.native.config.ts'),
    root,
    logLevel: 'silent',
    build: { outDir: join(out, 'native'), emptyOutDir: true },
  });
  execFileSync(
    process.execPath,
    [
      require.resolve('typescript/bin/tsc'),
      '-p',
      join(root, 'tsconfig.build.json'),
      '--outDir',
      join(out, 'types'),
    ],
    { cwd: root }
  );
}, 120_000);

const bundles = ['index.js', 'index.cjs'];
const read = (...parts: string[]) => readFileSync(join(out, ...parts), 'utf8');

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]
  );
}

describe('web bundle', () => {
  it.each(bundles)('%s starts with the "use client" directive', (file) => {
    const first = read('web', file)
      .split('\n')
      .find((line) => line.trim() !== '');
    expect(first).toBe('"use client";');
  });

  it.each(bundles)('%s imports only react and react-dom', (file) => {
    const source = read('web', file);
    const specifiers = [
      ...source.matchAll(/(?:from\s+|require\()\s*["']([^"']+)["']/g),
    ].map((m) => m[1]);
    expect(new Set(specifiers)).toEqual(new Set(['react', 'react-dom']));
  });

  it('copies styles.css next to the bundle folder', () => {
    expect(read('styles.css')).toBe(
      readFileSync(join(root, 'src/web/styles.css'), 'utf8')
    );
  });

  it('writes styles.layer.css: the same rules inside @layer forma', () => {
    const source = readFileSync(join(root, 'src/web/styles.css'), 'utf8');
    expect(read('styles.layer.css')).toBe(`@layer forma {\n${source}}\n`);
  });
});

describe('type declarations', () => {
  it('never reference react/jsx-runtime (absent from @types/react 17)', () => {
    const files = walk(join(out, 'types')).filter((f) => f.endsWith('.d.ts'));
    expect(files.length).toBeGreaterThan(10);
    const offenders = files.filter((f) =>
      readFileSync(f, 'utf8').includes('jsx-runtime')
    );
    expect(offenders).toEqual([]);
  });
});

describe('native bundle (@forma/ui/native)', () => {
  const nativeBundles = ['index.js', 'index.cjs'];

  it.each(nativeBundles)(
    '%s imports only react, react/jsx-runtime and react-native',
    (file) => {
      const source = read('native', file);
      const specifiers = [
        ...source.matchAll(/(?:\bfrom\s+|require\()\s*["']([^"'$]+)["']/g),
      ].map((m) => m[1]);
      expect(new Set(specifiers)).toEqual(
        new Set(['react', 'react/jsx-runtime', 'react-native'])
      );
    }
  );

  it.each(nativeBundles)('%s uses no DOM globals', (file) => {
    expect(read('native', file)).not.toMatch(/\b(document|window|navigator)\./);
  });

  it('package.json maps ./native to the bundles and declarations', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    expect(pkg.exports['./native']).toEqual({
      types: './dist/types/src/native/index.d.ts',
      'react-native': './dist/native/index.js',
      import: './dist/native/index.js',
      require: './dist/native/index.cjs',
    });
    expect(pkg.peerDependenciesMeta['react-native'].optional).toBe(true);
  });

  it('declarations exist for the native entry', () => {
    const index = read('types', 'src', 'native', 'index.d.ts');
    for (const name of [
      'FormaProvider',
      'Button',
      'Dialog',
      'ToastProvider',
      'useToast',
    ]) {
      expect(index).toContain(name);
    }
  });
});
