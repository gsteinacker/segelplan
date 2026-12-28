// Bilder eines Hafens von festen Standpunkten, ohne Bedienfelder – zum Ansehen beim Ausbauen (docs/haefen-ausbauen.md).
// Aufruf: npx tsx scripts/hafen-bilder.ts <hafen> "x,y,h>x,y,h" …   (Standpunkt > Blickziel in m wie im Hafenplan: x Osten, y Norden, h Höhe)
// Mit --zeit=tag, abend oder nacht zu dieser Tageszeit, sonst in der Voreinstellung (Abend). Baut die App, Ergebnis in .cache/hafenbilder/<hafen>-<n>.png.

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { baue, chrome, oeffne } from './hafen-chrome';

const zeit = process.argv.find((a) => a.startsWith('--zeit='))?.slice(7), [hafen, ...blicke] = process.argv.slice(2).filter((a) => !a.startsWith('--zeit='));
if (!hafen || !blicke.length) { console.error('Aufruf: npx tsx scripts/hafen-bilder.ts <hafen> "x,y,h>x,y,h" …'); process.exit(1); }
const ROOT = join(import.meta.dirname, '..'), OUT = join(ROOT, '.cache/hafenbilder');
mkdirSync(OUT, { recursive: true });

const app = await baue(ROOT), b = await chrome();
try {
  const p = await oeffne(b, app.url, hafen);
  await p.setViewport({ width: 1300, height: 640 });
  await p.addStyleTag({ content: '#app > *:not(canvas):not(:has(canvas)), #startdock, #startbild, #topbar { visibility: hidden !important }' });
  if (zeit) { await p.evaluate((z) => (window as any).__hafen.stelleZeit(z), zeit); await new Promise((r) => setTimeout(r, 2500)); }
  for (const [n, blick] of blicke.entries()) {
    const [von, nach] = blick.split('>').map((q) => q.split(',').map(Number));
    if (!nach || [...von, ...nach].length !== 6 || [...von, ...nach].some(Number.isNaN)) throw new Error(`Blick unverständlich: ${blick}`);
    // Die App führt ihre Kamera in jedem Bild nach; darum wird sie erst unmittelbar vor dem Zeichnen umgesetzt
    await p.evaluate((v, z) => {
      const w = window as any, st = w.__hafen.stage, r = st.renderer;
      if (!w.__blick) { const zeichne = r.render.bind(r); r.render = (szene: unknown, c: any) => { if (c === st.camera) { const [a, t] = w.__blick; c.position.set(a[0], a[2], -a[1]); c.lookAt(t[0], t[2], -t[1]); c.updateMatrixWorld(); } zeichne(szene, c); }; }
      w.__blick = [v, z];
    }, von, nach);
    await new Promise((r) => setTimeout(r, 2500)); // Schatten und Spiegelung nachziehen lassen
    const ziel = join(OUT, `${hafen}-${zeit ? `${zeit}-` : ''}${n}.png`);
    await p.screenshot({ path: ziel as `${string}.png` });
    console.log(ziel);
  }
} finally { await b.close(); await app.ende(); }
process.exit(0);
