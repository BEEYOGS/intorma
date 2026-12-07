import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  base: './',
  plugins: [vue()],
  publicDir: 'public',
  build: {
    outDir: 'ui',
    emptyOutDir: true,
    target: 'chrome136',
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    assetsDir: 'assets'
  },
  server: { port: 5273, strictPort: true }
});
