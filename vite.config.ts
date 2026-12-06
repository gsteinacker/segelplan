import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Zwei Seiten: Segelplan (index.html) und Hafen (hafen.html). Gemeinsamer Code (Boote, Rumpf,
// Hydrodynamik, Szene) landet automatisch in geteilten Chunks.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        segelplan: resolve(import.meta.dirname, 'index.html'),
        hafen: resolve(import.meta.dirname, 'hafen.html'),
      },
    },
  },
});
