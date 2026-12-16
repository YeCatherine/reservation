import { defineConfig, devices } from '@playwright/test';

/**
 * Runs against the static Storybook build (npm run build-storybook) so the
 * Forma stories are checked in a real browser: play functions, axe with
 * colour contrast, and visual snapshots. Baselines are local and
 * gitignored: screenshots differ per OS and font stack.
 */
const PORT = Number(process.env.STORYBOOK_PORT ?? 5103);

export default defineConfig({
  testDir: './tests-storybook',
  outputDir: './test-results/storybook',
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}{ext}',
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
  },
  // Exact match on the same machine: a 0.1% tolerance hid an 8px button
  // radius change on the full-page matrix during the mutation check.
  expect: {
    toHaveScreenshot: { maxDiffPixels: 0, animations: 'disabled' },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npx vite preview --outDir storybook-static --port ${PORT} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}/iframe.html`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
