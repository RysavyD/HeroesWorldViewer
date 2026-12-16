import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import { roadmapPlugin } from './tools/vite-roadmap.ts';

export default defineConfig({
  plugins: [roadmapPlugin()],
  server: { port: 5173, strictPort: true },
  build: {
    chunkSizeWarningLimit: 1000,
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        roadmap: resolve(import.meta.dirname, 'roadmap.html'),
        gallery: resolve(import.meta.dirname, 'gallery.html'),
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
