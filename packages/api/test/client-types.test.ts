import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { generateClientTypes } from '../src/client/generate';

it('the committed client types match the OpenAPI document', async () => {
  const committed = readFileSync(
    new URL('../src/client/schema.ts', import.meta.url),
    'utf8'
  );
  // Run `npm -w @reservation/api run api:types` after changing the contract.
  expect(committed).toBe(await generateClientTypes());
});
