import { defineConfig, devices } from '@playwright/test';

/**
 * Visual regression for the app's pages with a frozen clock and the API
 * answered in the browser (tests-visual/stubApi.ts). Baselines are committed per platform under
 * tests-visual/__screenshots__/<platform>/: they are rendered by this
 * machine's Chromium and fonts, so another OS (or CI image) keeps its own
 * set, made with --update-snapshots there.
 */
const PORT = Number(process.env.VISUAL_PORT ?? 5115);

export default defineConfig({
  testDir: './tests-visual',
  outputDir: './test-results/visual',
  snapshotPathTemplate:
    '{testDir}/__screenshots__/{platform}/{projectName}/{testFilePath}/{arg}{ext}',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? 'line' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    timezoneId: 'America/Los_Angeles',
    locale: 'en-US',
    trace: 'retain-on-failure',
  },
  expect: {
    // Same machine, same fonts: any changed pixel is a change.
    toHaveScreenshot: {
      maxDiffPixels: 0,
      animations: 'disabled',
      caret: 'hide',
    },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
      },
    },
  ],
  webServer: {
    command: `VITE_RESERVATION_API_URL=http://127.0.0.1:${PORT}/stub-api npx vite --port ${PORT} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
