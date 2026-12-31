import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { seo } from './scripts/seo';

// Seiten in eigenen Verzeichnissen (ADR 0012): Startseite der Segelschule (segelschule/), Segelplan (segelplan/),
// Hafenkino (hafenkino/), Kartentisch (kartentisch/) und die Hilfe (segelschule/hilfe/ und je App hilfe/). Dazu Weiterleitungen
// von den alten Adressen unter segelplan/. Gemeinsamer Code (Boote, Rumpf, Hydrodynamik, Szene) landet automatisch
// in geteilten Chunks. Gebaut wird direkt in die Wurzel der Auguste-Webseite; die Skripte und Bilder liegen deshalb
// unter segelschule/assets/ und nicht unter assets/ (das gehört der Webseite).
const page = (p: string) => resolve(import.meta.dirname, p);
/** ausgelieferter Commit – `npm run ausliefern` wartet, bis die Webseite ihn nennt (ADR 0022) */
const commit = (() => { try { return execSync('git rev-parse HEAD', { encoding: 'utf8', cwd: import.meta.dirname }).trim(); } catch { return 'unbekannt'; } })();
export default defineConfig({
  plugins: [seo(), {
    // Die Schalterdatei liegt im Repository der Auguste-Webseite (ADR 0042); lokal und im Test gelten die Voreinstellungen
    name: 'schalter',
    configureServer(s) { s.middlewares.use('/segelschule/schalter.json', (_, r) => { r.setHeader('Content-Type', 'application/json'); r.end('{}'); }); },
    configurePreviewServer(s) { s.middlewares.use('/segelschule/schalter.json', (_, r) => { r.setHeader('Content-Type', 'application/json'); r.end('{}'); }); },
  }, {
    name: 'version',
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'segelschule/version.json', source: JSON.stringify({ commit, gebaut: new Date().toISOString() }) }); },
  }],
  // Arbeitskopien von Assistenten liegen im Projektordner: Ihre Änderungen dürfen die Seiten hier nicht neu laden
  server: { open: '/segelschule/', watch: { ignored: ['**/.claude/**'] } },
  build: {
    assetsDir: 'segelschule/assets',
    rollupOptions: {
      input: {
        segelschule: page('segelschule/index.html'),
        segelplan: page('segelplan/index.html'),
        hafen: page('hafenkino/index.html'),
        haefen: page('hafenkino/haefen/index.html'),
        karte: page('kartentisch/index.html'),
        hilfe: page('segelschule/hilfe/index.html'),
        // intern, nicht verlinkt: Schalter dieses Geräts umlegen (nicht in der Sitemap)
        schalter: page('segelschule/schalter/index.html'),
        hilfeSegelplan: page('segelplan/hilfe/index.html'),
        hilfeHafen: page('hafenkino/hilfe/index.html'),
        hilfeKarte: page('kartentisch/hilfe/index.html'),
        altHafen: page('segelplan/hafen.html'),
        altKarte: page('segelplan/karte.html'),
        altHilfe: page('segelplan/hilfe.html'),
      },
    },
  },
});
