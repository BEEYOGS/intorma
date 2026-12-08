import path from 'node:path';
import { defineConfig } from 'vite';
import { buildInfoPlugin } from './plugins/build-info.ts';

/**
 * Build API serverless memakai bundler Vite (Rolldown), bukan esbuild.
 * Dependensi runtime tetap external agar ukuran fungsi tetap kecil dan
 * `pg`/`express` tidak ikut di-bundle. Output: api/index.js (ESM).
 */
export default defineConfig({
  publicDir: false,
  plugins: [buildInfoPlugin({ mode: 'api' })],
  build: {
    ssr: true,
    outDir: 'api',
    emptyOutDir: false,
    copyPublicDir: false,
    target: 'node20',
    minify: false,
    sourcemap: false,
    rollupOptions: {
      input: path.resolve(import.meta.dirname, 'server/api-entry.ts'),
      output: {
        entryFileNames: 'index.js',
        format: 'esm',
        codeSplitting: false,
      },
    },
  },
});