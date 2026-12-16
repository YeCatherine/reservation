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
