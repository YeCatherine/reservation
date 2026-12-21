import { defineConfig } from 'vitest/config';

// Package-local: without it Vitest would pick up the app's root config.
// The rules are tested in a fixed zone so date maths does not depend on the
// machine (the app's unit tests use the same one). Workers inherit it.
process.env.TZ = 'America/Los_Angeles';

export default defineConfig({
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
