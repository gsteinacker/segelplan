import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Vier Seiten: Segelplan (index.html), Hafenkino (hafen.html), Kartentisch (karte.html) und die Tastenhilfe (hilfe.html). Gemeinsamer Code (Boote, Rumpf,
// Hydrodynamik, Szene) landet automatisch in geteilten Chunks.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        segelplan: resolve(import.meta.dirname, 'index.html'),
        hafen: resolve(import.meta.dirname, 'hafen.html'),
        hilfe: resolve(import.meta.dirname, 'hilfe.html'),
        karte: resolve(import.meta.dirname, 'karte.html'),
      },
    },
  },
});
