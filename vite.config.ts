import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import { roadmapPlugin } from './tools/vite-roadmap.ts';
import { budgetPlugin } from './tools/vite-budget.ts';
import { snapshotPlugin } from './tools/vite-snapshot.ts';

export default defineConfig({
  plugins: [roadmapPlugin(), budgetPlugin(), snapshotPlugin()],
  server: { port: 5173, strictPort: true },
  build: {
    chunkSizeWarningLimit: 1000,
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        roadmap: resolve(import.meta.dirname, 'roadmap.html'),
        gallery: resolve(import.meta.dirname, 'gallery.html'),
      },
      // Three.js core in its own chunk (otherwise it is named after whichever module pulled it in, e.g. "glb");
      // examples/jsm (GLTFLoader…) stays lazy
      output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]build[\\/]/ }] } },
    },
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
