// Kostet der Ausbau eines Hafens Tempo? Vergleicht Dreiecke, Bildzeit und Ladezeit mit einem früheren Stand (docs/haefen-ausbauen.md).
// Aufruf: npx tsx scripts/hafen-tempo.ts [--gegen <Commit>] <hafen> …   (ohne Angabe gegen origin/main)
// Nur auf ruhigem Rechner: Läuft nebenher ein Testlauf, taugen die Bildzeiten nichts; die Dreiecke stimmen immer.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { baue, chrome, oeffne } from './hafen-chrome';

const args = process.argv.slice(2), g = args.indexOf('--gegen'), gegen = g < 0 ? 'origin/main' : args.splice(g, 2)[1];
if (!args.length || !gegen) { console.error('Aufruf: npx tsx scripts/hafen-tempo.ts [--gegen <Commit>] <hafen> …'); process.exit(1); }
const ROOT = join(import.meta.dirname, '..'), ALT = mkdtempSync(join(tmpdir(), 'segelplan-alt-'));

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
