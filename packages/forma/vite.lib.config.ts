import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

/**
 * Builds the web primitives as one ESM file and one CJS file.
 * - Single-file bundles: webpack 5 (CRA 5) needs fully specified relative
 *   imports in "type": "module" packages, so there are none to resolve.
 * - Classic JSX (React.createElement): React 17's package has no exports
 *   map, so `react/jsx-runtime` from ESM fails to resolve under webpack 5.
 */
export default defineConfig({
  esbuild: {
    jsx: 'transform',
    jsxFactory: 'React.createElement',
    jsxFragment: 'React.Fragment',
    jsxInject: "import * as React from 'react'",
  },
  build: {
    outDir: 'dist/web',
    emptyOutDir: true,
    target: 'es2019',
    sourcemap: true,
    minify: false,
    lib: {
      entry: resolve(__dirname, 'src/web/index.ts'),
      formats: ['es', 'cjs'],
      fileName: (format) => (format === 'es' ? 'index.js' : 'index.cjs'),
    },
    rollupOptions: {
      external: ['react', 'react-dom', /^react\//, /^react-dom\//],
    },
  },
  plugins: [
    {
      name: 'forma-copy-styles',
      closeBundle() {
        mkdirSync(resolve(__dirname, 'dist'), { recursive: true });
        copyFileSync(
          resolve(__dirname, 'src/web/styles.css'),
          resolve(__dirname, 'dist/styles.css')
        );
      },
    },
  ],
});
