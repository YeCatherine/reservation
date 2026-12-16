import { defineConfig } from 'vitest/config';

// Package-local: without it Vitest would pick up the app's root config.
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    globalSetup: ['test/globalSetup.ts'],
    // One database: test files must not run in parallel.
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
