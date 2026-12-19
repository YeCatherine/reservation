import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';

/**
 * The booking remote: built and served on its own, loaded by the host at
 * runtime from <origin>/remoteEntry.js. React and React DOM are shared
 * with the host (one copy on the page); the rest is bundled here.
 * BOOKING_REMOTE_OUT picks the output folder (tests build a second remote
 * claiming another contract version into another folder).
 */
export default defineConfig({
  plugins: [
    react(),
    federation({
      name: 'booking',
      filename: 'remoteEntry.js',
      exposes: { './entry': './src/entry.tsx' },
      shared: {
        react: { singleton: true, requiredVersion: '^18.2.0' },
        'react-dom': { singleton: true, requiredVersion: '^18.2.0' },
      },
      dts: false,
    }),
  ],
  resolve: {
    // The host screens it bundles take their theme from Forma's token source.
    alias: {
      '@forma/tokens': fileURLToPath(
        new URL('../forma/tokens', import.meta.url)
      ),
    },
  },
  build: {
    target: 'es2022',
    outDir: process.env.BOOKING_REMOTE_OUT ?? 'dist',
    emptyOutDir: true,
  },
  preview: { host: '127.0.0.1', port: 5110, cors: true },
});
