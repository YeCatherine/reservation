import { defineConfig } from 'vitest/config';

// Package-local config: without it Vitest walks up to the app's
// vitest.config.ts and looks for tests under src/ instead of test/.
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: {
    include: ['test/**/*.test.{ts,tsx}'],
    // React Native components run under Jest (jest.native.config.cjs).
    exclude: ['test/native/**', '**/node_modules/**'],
    environment: 'node',
    // Component tests need a DOM; token tests stay on plain Node.
    environmentMatchGlobs: [['test/web/**', 'jsdom']],
    setupFiles: ['test/web/setup.ts'],
  },
});
