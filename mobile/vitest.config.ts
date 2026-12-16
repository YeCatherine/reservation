import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Like metro.config.js: shared files outside this folder (src/schedule,
// src/booking) get this app's dayjs, so tests run the code the bundle runs.
export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^dayjs(\/.*)?$/,
        replacement: path.join(__dirname, 'node_modules/dayjs$1'),
      },
    ],
  },
  test: { include: ['src/**/*.test.ts'] },
});
