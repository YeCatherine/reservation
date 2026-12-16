#!/usr/bin/env node
/**
 * Packs @forma/ui (prepack runs the full build) into <outDir> and writes a
 * `<tarball>.sha256` file in `shasum -a 256` format next to it.
 * Usage: npm -w @forma/ui run pack:release -- <outDir>
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? 'release');
mkdirSync(outDir, { recursive: true });
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const output = execFileSync(
  npm,
  ['pack', '--json', '--pack-destination', outDir],
  {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  }
);
// prepack build logs come first; the JSON array starts on a line of its own.
const { filename } = JSON.parse(output.slice(output.search(/^\[\s*$/m)))[0];
const tarball = join(outDir, filename);
const hash = createHash('sha256').update(readFileSync(tarball)).digest('hex');
writeFileSync(`${tarball}.sha256`, `${hash}  ${filename}\n`);
console.log(`${hash}  ${tarball}`);
