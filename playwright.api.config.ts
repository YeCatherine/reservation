import { defineConfig, devices } from '@playwright/test';

/**
 * The web app against the real Reservation API: a production build without
 * the mock API (served on 127.0.0.1:5102) and the API on :5103 backed by a
 * throwaway PostgreSQL on :5109 (scripts/serve-api-e2e.sh). Tests share
 * that database, so they run one at a time.
 */
const WEB_PORT = Number(process.env.API_E2E_WEB_PORT ?? 5102);
const API_PORT = Number(process.env.API_E2E_API_PORT ?? 5103);
export const API_URL = `http://127.0.0.1:${API_PORT}`;
const OUT = 'test-results/api-dist';

export default defineConfig({
  testDir: './tests-api',
  outputDir: './test-results/api',
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? 'line' : 'list',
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
        CORS_ORIGINS: `http://127.0.0.1:${WEB_PORT}`,
      },
      reuseExistingServer: false,
      timeout: 120_000,
      // SIGTERM (not Playwright's default SIGKILL) so the script stops the
      // API and deletes the database.
      gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    },
    {
      command: `VITE_USE_MOCK_API=false VITE_RESERVATION_API_URL=${API_URL} npx vite build --outDir ${OUT} --emptyOutDir && npx vite preview --outDir ${OUT} --port ${WEB_PORT} --strictPort --host 127.0.0.1`,
      url: `http://127.0.0.1:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
