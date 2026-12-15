import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the Vite dev server, where the Mirage mock API
 * is active. Override the port or point at an already running server with
 * E2E_PORT / E2E_BASE_URL.
 */
const PORT = Number(process.env.E2E_PORT ?? 5101);
const BASE_URL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? 'line' : 'list',
  use: {
    baseURL: BASE_URL,
    // Mirage seeds and availability are expressed in Pacific time.
    timezoneId: 'America/Los_Angeles',
    locale: 'en-US',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npx vite --port ${PORT} --strictPort --host 127.0.0.1`,
        url: BASE_URL,
        // Never attach to whatever already listens on the port (another
        // checkout, a stale build); use E2E_BASE_URL to target one on purpose.
        reuseExistingServer: false,
        timeout: 60_000,
      },
});
