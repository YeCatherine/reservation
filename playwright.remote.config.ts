import { defineConfig, devices } from '@playwright/test';

/**
 * /book with the booking remote (packages/booking-remote), against the real
 * Reservation API on a throwaway database:
 * - API :5113 (PostgreSQL :5119), as in playwright.api.config.ts;
 * - remote :5110, its own build of packages/booking-remote;
 * - a second remote :5111 built claiming contract 2.0.0 (compatibility);
 * - the host :5112, built with VITE_BOOKING_REMOTE_URL pointing at :5110
 *   and a 3 s remote timeout.
 */
const WEB_PORT = 5112;
const API_PORT = 5113;
export const API_URL = `http://127.0.0.1:${API_PORT}`;
export const REMOTE_URL = 'http://127.0.0.1:5110';
export const REMOTE_V2_URL = 'http://127.0.0.1:5111';
const OUT = 'test-results/remote-dist';
const remote = 'npm -w @reservation/booking-remote exec --';

export default defineConfig({
  testDir: './tests-remote',
  outputDir: './test-results/remote',
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? 'line' : 'list',
  timeout: 60_000,
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    timezoneId: 'America/Los_Angeles',
    locale: 'en-US',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'bash scripts/serve-api-e2e.sh',
      url: `${API_URL}/health`,
      env: {
        PORT: String(API_PORT),
        E2E_PG_PORT: '5119',
        CORS_ORIGINS: `http://127.0.0.1:${WEB_PORT}`,
      },
      reuseExistingServer: false,
      timeout: 180_000,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    },
    {
      command: `${remote} vite build --outDir dist && ${remote} vite preview --outDir dist --port 5110 --strictPort`,
      url: `${REMOTE_URL}/remoteEntry.js`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: `VITE_BOOKING_CONTRACT_OVERRIDE=2.0.0 ${remote} vite build --outDir ../../test-results/booking-remote-contract2 && ${remote} vite preview --outDir ../../test-results/booking-remote-contract2 --port 5111 --strictPort`,
      url: `${REMOTE_V2_URL}/remoteEntry.js`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: `VITE_USE_MOCK_API=false VITE_RESERVATION_API_URL=${API_URL} VITE_BOOKING_REMOTE_URL=${REMOTE_URL} VITE_BOOKING_REMOTE_TIMEOUT_MS=3000 npx vite build --outDir ${OUT} --emptyOutDir && npx vite preview --outDir ${OUT} --port ${WEB_PORT} --strictPort --host 127.0.0.1`,
      url: `http://127.0.0.1:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
