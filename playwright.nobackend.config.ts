import { defineConfig, devices } from '@playwright/test';

/**
 * A production build whose Reservation API is not running
 * (nothing listens on :5199), served by `vite preview` on 127.0.0.1:5104.
 */
const PORT = Number(process.env.NOBACKEND_PORT ?? 5104);
const OUT = 'test-results/nobackend-dist';

export default defineConfig({
  testDir: './tests-nobackend',
  outputDir: './test-results/nobackend',
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? 'line' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    timezoneId: 'America/Los_Angeles',
    locale: 'en-US',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `VITE_RESERVATION_API_URL=http://127.0.0.1:5199 npx vite build --outDir ${OUT} --emptyOutDir && npx vite preview --outDir ${OUT} --port ${PORT} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
