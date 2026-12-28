// Kostet der Ausbau eines Hafens Tempo? Vergleicht Dreiecke, Bildzeit und Ladezeit mit einem früheren Stand (docs/haefen-ausbauen.md).
// Aufruf: npx tsx scripts/hafen-tempo.ts [--gegen <Commit>] <hafen> …   (ohne Angabe gegen origin/main)
// Mit --zeiten: nur der jetzige Stand, je Grafikstufe Tag, Abend und Nacht nacheinander, dazu das längste Bild beim Umschalten (E16).
// Nur auf ruhigem Rechner: Läuft nebenher ein Testlauf, taugen die Bildzeiten nichts; die Dreiecke stimmen immer.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { baue, chrome, oeffne } from './hafen-chrome';

const ROOT = join(import.meta.dirname, '..');
const args = process.argv.slice(2).filter((a) => a !== '--zeiten'), zeiten = process.argv.includes('--zeiten'), g = args.indexOf('--gegen'), gegen = g < 0 ? 'origin/main' : args.splice(g, 2)[1];
if (!args.length || !gegen) { console.error('Aufruf: npx tsx scripts/hafen-tempo.ts [--gegen <Commit> | --zeiten] <hafen> …'); process.exit(1); }
if (zeiten) { await tageszeiten(args); process.exit(0); }
const ALT = mkdtempSync(join(tmpdir(), 'segelplan-alt-'));

try {
  // Früherer Stand als Kopie außerhalb des Projekts: Arbeitsordner und Git bleiben unberührt
  execFileSync('tar', ['-x', '-C', ALT], { input: execFileSync('git', ['archive', gegen], { cwd: ROOT, maxBuffer: 2 ** 31 - 1 }) });
  symlinkSync(join(ROOT, 'node_modules'), join(ALT, 'node_modules'));
  const alt = await baue(ALT), neu = await baue(ROOT), b = await chrome(true);
  for (const hafen of args) for (const runde of [1, 2]) for (const [name, app] of [['vorher', alt], ['jetzt', neu]] as const) {
    const t = Date.now(), p = await oeffne(b, app.url, hafen), laden = Date.now() - t;
    await p.setViewport({ width: 1300, height: 800 });
    await new Promise((r) => setTimeout(r, 3000));
    const m = await p.evaluate(async () => {
      let netze = 0, dreiecke = 0;
      (window as any).__hafen.stage.scene.traverseVisible((o: any) => { if (!o.isMesh) return; netze++; const g = o.geometry; dreiecke += ((g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3) * (o.isInstancedMesh ? o.count : 1); });
      const z: number[] = [];
      for (let v = performance.now(); z.length < 250;) { await new Promise((r) => requestAnimationFrame(r)); const n = performance.now(); z.push(n - v); v = n; }
      z.sort((a, b) => a - b);
      return { netze, dreiecke, mitte: z[125], p95: z[237] };
    });
    console.log(`${hafen} ${name} (Runde ${runde}): ${Math.round(m.dreiecke / 1000)}k Dreiecke, ${m.netze} Netze, je Bild ${m.mitte.toFixed(1)} ms, langsamste 5 % ab ${m.p95.toFixed(1)} ms, geladen in ${laden} ms`);
    await p.close();
  }
  await b.close(); await alt.ende(); await neu.ende();
} finally { rmSync(ALT, { recursive: true, force: true }); }
process.exit(0);

async function tageszeiten(haefen: string[]) {
  const app = await baue(ROOT), b = await chrome(true);
  for (const hafen of haefen) for (const stufe of ['einfach', 'normal', 'hoch']) {
    const p = await oeffne(b, app.url, hafen, stufe);
    await p.setViewport({ width: 1300, height: 800 });
    await new Promise((r) => setTimeout(r, 2500));
    const m = await p.evaluate(async () => {
      const H = (window as any).__hafen, bilder = async (n: number) => { const z: number[] = []; for (let v = performance.now(); z.length < n;) { await new Promise((r) => requestAnimationFrame(r)); const j = performance.now(); z.push(j - v); v = j; } return z.sort((a, b) => a - b); };
      const out: Record<string, { mitte: number[]; p95: number[]; wechsel: number[] }> = {};
      for (let runde = 0; runde < 2; runde++) for (const zeit of ['tag', 'abend', 'nacht']) {
        H.stelleZeit(zeit);
        const w = await bilder(60), z = await bilder(250), o = (out[zeit] ??= { mitte: [], p95: [], wechsel: [] });
        o.mitte.push(z[125]); o.p95.push(z[237]); o.wechsel.push(w[59]);
      }
      return out;
    });
    const f = (l: number[]) => l.map((v) => v.toFixed(1)).join('/');
    for (const [zeit, o] of Object.entries(m)) console.log(`${hafen} ${stufe} ${zeit}: je Bild ${f(o.mitte)} ms, langsamste 5 % ab ${f(o.p95)} ms, längstes Bild beim Umschalten ${f(o.wechsel)} ms`);
    await p.close();
  }
  await b.close(); await app.ende();
}
