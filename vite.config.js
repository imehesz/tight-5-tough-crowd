import { defineConfig } from 'vite';

export default defineConfig({
  base: './',                 // relative paths so it can be served from a subfolder
  server: { host: true, port: 5180 },
  build: { outDir: 'dist', assetsDir: 'assets', chunkSizeWarningLimit: 1500 },
});
