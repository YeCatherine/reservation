import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
      // Next.js App Router: the components use hooks and browser APIs, so
      // the bundle must be a client module that Server Components can
      // import. Must be the first statement of both outputs.
      output: { banner: '"use client";' },
    },
  },
  plugins: [
    (() => {
      let outDir = resolve(__dirname, 'dist/web');
      return {
        name: 'forma-copy-styles',
        configResolved(config: { root: string; build: { outDir: string } }) {
          outDir = resolve(config.root, config.build.outDir);
        },
        // styles.css sits next to the web/ folder (dist/styles.css).
        closeBundle() {
          const target = resolve(outDir, '..');
          mkdirSync(target, { recursive: true });
          copyFileSync(
            resolve(__dirname, 'src/web/styles.css'),
            resolve(target, 'styles.css')
          );
          // The same rules in a cascade layer named "forma", for apps that
          // order their CSS with @layer (e.g. Tailwind v4).
          writeFileSync(
            resolve(target, 'styles.layer.css'),
            `@layer forma {\n${readFileSync(resolve(__dirname, 'src/web/styles.css'), 'utf8')}}\n`
          );
        },
      };
    })(),
  ],
});
