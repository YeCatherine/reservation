import { defineConfig } from 'vitest/config';

// Package-local: without it Vitest would pick up the app's root config.
export default defineConfig({
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
