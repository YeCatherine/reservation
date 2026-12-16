/**
 * Writes src/client/schema.ts (TypeScript types for every path) from the
 * OpenAPI document. Run after changing src/http/openapi.ts:
 *   npm -w @reservation/api run api:types
 * test/client-types.test.ts fails while the file is out of date.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generateClientTypes } from '../src/client/generate';

const target = fileURLToPath(
  new URL('../src/client/schema.ts', import.meta.url)
);
writeFileSync(target, await generateClientTypes());
console.log(`wrote ${target}`);
