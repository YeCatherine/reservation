import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compileTokens, type TokensJson } from '../src/tokens/compile';

export const VERSION = '0.0.0-test';

/** Compiles once per test file and writes the outputs to a temp directory. */
export function buildOutputs() {
  const out = compileTokens(VERSION);
  const dir = mkdtempSync(join(tmpdir(), 'forma-tokens-'));
  const nativeJs = join(dir, 'tokens.js');
  const nativeDts = join(dir, 'tokens.d.ts');
  writeFileSync(nativeJs, out.nativeJs);
  writeFileSync(nativeDts, out.nativeDts);
  return {
    ...out,
    dir,
    nativeJs,
    nativeDts,
    tokens: JSON.parse(out.json) as TokensJson,
    importNative: () => import(/* @vite-ignore */ pathToFileURL(nativeJs).href),
  };
}

export type Declarations = Map<string, string>;

/**
 * Collects custom-property declarations of every rule whose selector list is
 * exactly `selector`, optionally inside an `@media (<media>)` block.
 */
export function declarationsFor(
  css: string,
  selector: string,
  media: string | null = null
): Declarations {
  const scope = media === null ? stripMedia(css) : mediaBody(css, media);
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rule = new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`, 'g');
  const decls: Declarations = new Map();
  let found = false;
  for (const match of scope.matchAll(rule)) {
    found = true;
    for (const line of match[1].split(';')) {
      const m = /^\s*(--[\w-]+)\s*:\s*(.+?)\s*$/s.exec(line);
      if (m) decls.set(m[1], m[2]);
    }
  }
  if (!found) throw new Error(`No rule for ${selector} (media: ${media})`);
  return decls;
}

function stripMedia(css: string): string {
  return css.replace(/@media[^{]*\{(?:[^{}]*\{[^}]*\})*\s*\}/g, '');
}

function mediaBody(css: string, media: string): string {
  const start = css.indexOf(`@media (${media}) {`);
  if (start < 0) throw new Error(`No @media (${media}) block`);
  const bodies: string[] = [];
  let index = start;
  while (index >= 0) {
    const open = css.indexOf('{', index);
    let depth = 0;
    let end = open;
    for (; end < css.length; end++) {
      if (css[end] === '{') depth++;
      if (css[end] === '}' && --depth === 0) break;
    }
    bodies.push(css.slice(open + 1, end));
    index = css.indexOf(`@media (${media}) {`, end);
  }
  return bodies.join('\n');
}

/** Follows `var(--x)` references within one rule's declarations. */
export function resolveVar(
  decls: Declarations,
  name: string,
  seen: string[] = []
): string {
  const raw = decls.get(name);
  if (raw === undefined)
    throw new Error(`Undefined ${name} (via ${seen.join(' -> ')})`);
  const ref = /^var\((--[\w-]+)\)$/.exec(raw);
  return ref ? resolveVar(decls, ref[1], [...seen, name]) : raw;
}

export function getPath(obj: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>(
      (node, key) => (node as Record<string, unknown> | undefined)?.[key],
      obj
    );
}
