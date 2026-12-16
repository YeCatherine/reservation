import { resolve } from 'node:path';
import { defineConfig } from 'vite';

/**
 * Builds the React Native components (@forma/ui/native) as ESM for Metro
 * and CJS for consumers' Jest. Token values are bundled from the sources;
 * dist/native/tokens.js (from build:tokens) sits in the same folder, so the
 * folder is not emptied.
 */
export default defineConfig({
  // jsxDev off: otherwise a build run with NODE_ENV=test or development
  // imports react/jsx-dev-runtime, which production React does not ship.
  esbuild: { jsx: 'automatic', jsxDev: false },
  build: {
    outDir: 'dist/native',
    emptyOutDir: false,
    // Hermes-safe syntax: no ??=, class fields or top-level await.
    target: 'es2019',
    sourcemap: true,
    minify: false,
    lib: {
      entry: resolve(__dirname, 'src/native/index.ts'),
      formats: ['es', 'cjs'],
      fileName: (format) => (format === 'es' ? 'index.js' : 'index.cjs'),
    },
    rollupOptions: {
      external: ['react', 'react-native', /^react\//],
    },
  },
});
