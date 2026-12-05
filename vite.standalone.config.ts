import path from 'node:path';
import { defineConfig } from 'vite';
import { buildInfoPlugin } from './plugins/build-info.ts';

/**
 * Bundle server mandiri untuk self-host. Output ESM di dist-server/server.js
 * agar systemd tidak lagi memakai artefak esbuild lama.
 */
export default defineConfig({
  publicDir: false,
  plugins: [buildInfoPlugin({ mode: 'standalone' })],
  build: {
    ssr: true,
    outDir: 'dist-server',
    emptyOutDir: true,
    copyPublicDir: false,
    target: 'node20',
    minify: false,
    sourcemap: false,
    rollupOptions: {
      input: path.resolve(import.meta.dirname, 'server/standalone.ts'),
      output: {
        entryFileNames: 'server.js',
        format: 'esm',
        codeSplitting: false,
      },
    },
  },
});
