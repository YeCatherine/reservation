import { defineConfig, devices } from '@playwright/test';

/**
 * The main journeys in Chromium, WebKit and Firefox at phone, tablet and
 * desktop widths, with the API answered in the browser
 * (tests-visual/stubApi.ts): npm run test:matrix. Set MATRIX_SHOTS=<folder> to save a
 * screenshot of each step (light and dark) for comparison with the concept.
 */
const PORT = Number(process.env.E2E_PORT ?? 5101);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const browsers = {
  chromium: devices['Desktop Chrome'],
  webkit: devices['Desktop Safari'],
  firefox: devices['Desktop Firefox'],
};
const widths = [360, 390, 768, 1440];

export default defineConfig({
  testDir: './tests-matrix',
  outputDir: './test-results-matrix',
  fullyParallel: true,
  retries: 0,
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? 'line' : 'list',
  use: {
    baseURL: BASE_URL,
    timezoneId: 'America/Los_Angeles',
    locale: 'en-US',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: Object.entries(browsers).flatMap(([name, device]) =>
    widths.map((width) => ({
      name: `${name}-${width}`,
      use: { ...device, viewport: { width, height: width < 768 ? 800 : 900 } },
    }))
  ),
  webServer: {
    command: `VITE_RESERVATION_API_URL=${BASE_URL}/stub-api npx vite --port ${PORT} --strictPort --host 127.0.0.1`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
