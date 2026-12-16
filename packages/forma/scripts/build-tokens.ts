/**
 * Writes dist/tokens.css (+ one tokens.<brand>.css per brand), dist/tokens.json and dist/native/tokens.{js,d.ts}
 * from the token sources in tokens/.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileTokens } from '../src/tokens/compile';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(
  readFileSync(join(root, 'package.json'), 'utf8')
) as { version: string };

const out = compileTokens(version);
const dist = join(root, 'dist');
mkdirSync(join(dist, 'native'), { recursive: true });

const files: [string, string][] = [
  ['tokens.css', out.css],
  ...Object.entries(out.cssByBrand).map(([brand, css]): [string, string] => [
    `tokens.${brand}.css`,
    css,
  ]),
  ['tokens.json', out.json],
  ['native/tokens.js', out.nativeJs],
  ['native/tokens.d.ts', out.nativeDts],
];
for (const [name, content] of files) {
  writeFileSync(join(dist, name), content);
  console.log(
    `forma: wrote dist/${name} (${Buffer.byteLength(content)} bytes)`
  );
}

// Source file, not dist: native components import this type, and
// test/native-theme.test.ts fails when it no longer matches the tokens.
const themeTypes = join(root, 'src/native/theme.generated.ts');
mkdirSync(dirname(themeTypes), { recursive: true });
writeFileSync(themeTypes, out.nativeThemeTypes);
console.log('forma: wrote src/native/theme.generated.ts');
