import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // Forma's token source: the MUI theme is built from it, so web and
      // native show one brand.
      '@forma/tokens': fileURLToPath(
        new URL('./packages/forma/tokens', import.meta.url)
      ),
    },
  },
});
