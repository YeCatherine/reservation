import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

// Unit tests run in a fixed zone so date maths does not depend on the
// machine. Workers inherit this environment variable.
process.env.TZ = 'America/Los_Angeles';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      // Playwright specs in tests/ and the Forma workspace have their own runners.
      include: ['src/**/*.test.{ts,tsx}'],
      environment: 'node',
    },
  })
);
