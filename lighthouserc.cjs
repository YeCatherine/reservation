/**
 * Lighthouse CI for the Reservation web app: a production build, signed
 * out (no API is running), three runs per page,
 * mobile emulation with simulated throttling. Budgets sit just above what
 * this build measured. A heavier bundle, a layout shift or an accessibility
 * regression fails `npm run perf`; score and LCP only warn because
 * simulated timings vary with machine load.
 *
 *   npm run perf
 *
 * Chrome: CHROME_PATH, or Playwright's Chromium (npx playwright install chromium).
 */
const port = process.env.LHCI_PORT || '5141';
const base = `http://127.0.0.1:${port}`;
const out = 'test-results/lh-dist';

module.exports = {
  ci: {
    collect: {
      startServerCommand: `npx vite build --outDir ${out} --emptyOutDir && npx vite preview --outDir ${out} --port ${port} --strictPort --host 127.0.0.1`,
      startServerReadyPattern: 'Local',
      startServerReadyTimeout: 180000,
      url: [`${base}/book`, `${base}/assistant`, `${base}/schedule`],
      numberOfRuns: 3,
      settings: { chromeFlags: '--headless=new --no-sandbox' },
    },
    assert: {
      assertions: {
        // Hard budgets: these do not depend on how busy the machine is.
        'categories:accessibility': ['error', { minScore: 1 }],
        'categories:best-practices': ['error', { minScore: 1 }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1 }],
        // Measured 164 KB of script and 216 KB in total (transfer) per page.
        'resource-summary:script:size': [
          'error',
          { maxNumericValue: 180 * 1024 },
        ],
        'total-byte-weight': ['error', { maxNumericValue: 235 * 1024 }],
        // Timing-based: simulated throttling still varies with machine load,
        // so these warn instead of failing. Measured 1.00 in 8 of 9 runs
        // (0.72 in one, a blocking-time spike) and 752-755 ms.
        'categories:performance': ['warn', { minScore: 0.9 }],
        'largest-contentful-paint': ['warn', { maxNumericValue: 2500 }],
      },
    },
    upload: { target: 'filesystem', outputDir: '.lighthouseci/reports' },
  },
};
