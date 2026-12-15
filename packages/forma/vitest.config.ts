import { defineConfig } from 'vitest/config';

// Package-local config: without it Vitest walks up to the app's
// vitest.config.ts and looks for tests under src/ instead of test/.
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
  },
});
