// Bilder für den Startbildschirm des Hafenkinos: jeder Hafen (segelschule/bilder/haefen/) und jedes Boot (segelschule/bilder/boote/) aus dem Spiel.
// Aufruf: npx tsx scripts/startbilder.ts [haefen|boote|veraltet|<hafen>…] [--proben]
// `veraltet` nimmt nur Häfen neu auf, deren Plan, Liegeplätze oder Angaben sich seit dem letzten Foto geändert haben (scripts/data/startbilder-stand.json).
// Änderungen an der Darstellung (src/view) erkennt es nicht: dann `haefen`.
// Standpunkt je Hafen: automatisch „b“ vor dem Liegeplatz mit Blick auf die Häuser oder „a“ vom Startplatz; Auswahl und Ausnahmen in
// scripts/data/startbilder.json. `--proben` legt beide Blicke nach .cache/startbilder/, zum Aussuchen. Nach sichtbaren Änderungen an einem Hafen neu aufnehmen.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Page } from 'puppeteer-core';
import { findBoat, HARBOR_BOATS } from '../src/model/boats';
import { istWasser } from '../src/hafen/kai';
import { buildPlanHarbor } from '../src/hafen/planHarbor';
import { ladeAllePlaene, PLANS } from '../src/hafen/plans';
import { baue, chrome } from './hafen-chrome';

type P3 = [x: number, y: number, h: number];
interface Blick { boot: [x: number, y: number, kurs: number]; kamera: P3; blick: P3; zoom?: number }
const ROOT = resolve(import.meta.dirname, '..'), AUS = join(ROOT, 'segelschule/bilder'), PROBEN = join(ROOT, '.cache/startbilder'), WAHL = join(ROOT, 'scripts/data/startbilder.json');
const wahl: Record<string, 'a' | 'b' | Blick> = existsSync(WAHL) ? JSON.parse(readFileSync(WAHL, 'utf8')) : {};
const args = process.argv.slice(2), proben = args.includes('--proben'), nur = args.filter((a) => !a.startsWith('--'));
const boote = !nur.length || nur.includes('boote') ? HARBOR_BOATS.map((b) => b.id) : [];
for (const d of [join(AUS, 'haefen'), join(AUS, 'boote'), PROBEN]) mkdirSync(d, { recursive: true });
await ladeAllePlaene();
/** Fingerabdruck je Hafen: alles, was der Plan ins Bild bringt */
const STAND = join(ROOT, 'scripts/data/startbilder-stand.json'), stand: Record<string, string> = existsSync(STAND) ? JSON.parse(readFileSync(STAND, 'utf8')) : {};
const abdruck = (id: string) => { const p = PLANS.find((q) => q.id === id); return p ? createHash('md5').update(JSON.stringify(buildPlanHarbor(findBoat('auguste', HARBOR_BOATS)!, p, 'voll'))).digest('hex').slice(0, 12) : 'fest'; };
const haefen = nur.includes('boote') && nur.length === 1 ? [] : ['uebung', 'schleuse', ...PLANS.map((p) => p.id)].filter((id) => !nur.length || nur.includes('haefen') || nur.includes(id) || (nur.includes('veraltet') && stand[id] !== abdruck(id)));
if (nur.includes('veraltet')) console.log(`veraltet: ${haefen.join(', ') || 'keine'}`);

/** Boot auf dem Wasser, Kamera dahinter, Blickrichtung zu den nächsten Häusern (nahe zählen mehr) */
function automatisch(id: string, art: 'a' | 'b'): Blick {
  if (id === 'schleuse') return { boot: [2.5, 0, 90], kamera: [-9, -34, 13], blick: [3, 14, 0] };
  const p = PLANS.find((q) => q.id === id);
  if (!p) return art === 'a' ? { boot: [0, -40, 60], kamera: [-24, -66, 9], blick: [12, 5, 2] } : { boot: [10, -20, 90], kamera: [-10, -52, 12], blick: [14, 12, 0] };
  const psi = (p.start.psiDeg * Math.PI) / 180, von: [number, number] = art === 'a' ? [p.start.x, p.start.y] : p.anker ? p.anker.platz : p.quay;
  let dx = 0, dy = 0;
  for (const g of [...p.data.buildings, ...(p.data.stadt ?? [])]) {
    const ex = g.pts[0][0] - von[0], ey = g.pts[0][1] - von[1], d = Math.max(30, Math.hypot(ex, ey));
    if (d < 700) { dx += ex / d ** 2.4; dy += ey / d ** 2.4; }
  }
  let l = Math.hypot(dx, dy); if (l < 1e-6) { dx = Math.cos(psi); dy = Math.sin(psi); l = 1; }
  dx /= l; dy /= l;
  const blickVon = (bx: number, by: number, [ex, ey]: number[]): Blick => ({ boot: [bx, by, 90 - (Math.atan2(ey, ex) * 180) / Math.PI - 35], kamera: [bx - ex * 25 - ey * 11, by - ey * 25 + ex * 11, 6.5], blick: [bx + ex * 60, by + ey * 60, 7] });
  if (art === 'a') return blickVon(von[0], von[1], [dx, dy]);
  // „b“: die nächste Stelle am Liegeplatz, an der Boot, Kamera und die Sicht dazwischen frei sind; Blickrichtung notfalls bis 60° gedreht
  const h = buildPlanHarbor(findBoat('auguste', HARBOR_BOATS)!, p, 'normal');
  const frei = (x: number, y: number, r: number) => [0, 1, 2, 3, 4, 5, 6, 7].every((i) => istWasser(h, x + r * Math.cos((i * Math.PI) / 4), y + r * Math.sin((i * Math.PI) / 4))) && istWasser(h, x, y);
  for (let d = p.anker ? 0 : 20; d <= 110; d += 6) for (const w of [0, 20, -20, 40, -40, 60, -60]) {
    const c = Math.cos((w * Math.PI) / 180), s = Math.sin((w * Math.PI) / 180), e = [dx * c - dy * s, dx * s + dy * c], x = von[0] - e[0] * d, y = von[1] - e[1] * d, k = blickVon(x, y, e);
    if (frei(x, y, 7) && [0.35, 0.7, 1].every((t) => frei(x + (k.kamera[0] - x) * t, y + (k.kamera[1] - y) * t, 5))) return k;
  }
  return automatisch(id, 'a');
}

const app = await baue(ROOT), warte = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function seite(p: Page, boot: string, hafen: string) {
  await p.setViewport({ width: 640, height: 420 });
  await p.evaluateOnNewDocument('globalThis.__name = (f) => f; localStorage.setItem("hafen.qualitaet", "hoch")');
  await p.goto(`${app.url}hafenkino/?boot=${boot}&hafen=${hafen}&zeit=tag`, { waitUntil: 'load', timeout: 150_000 });
  await p.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'), { timeout: 150_000 });
  await p.addStyleTag({ content: '#app > *:not(#viewport), .hplan, #viewport > *:not(canvas) { visibility: hidden !important }' });
}
/** Boot setzen und die Kamera festhalten: Die App führt ihre in jedem Bild nach, darum erst unmittelbar vor dem Zeichnen */
async function richte(p: Page, b: Blick) {
  await p.evaluate((b) => {
    const H = (window as any).__hafen, st = H.stage, r = st.renderer, w = window as any, [x, y, kurs] = b.boot;
    st.onRawFrame.splice(0); st.setFocus(null);
    st.scene.traverse((o: any) => { if (o.type === 'GridHelper') o.visible = false; });
    Object.assign(H.sim, { x, y, psi: ((90 - kurs) * Math.PI) / 180, u: 0, v: 0, r: 0 });
    if (!w.__blick) { const zeichne = r.render.bind(r); r.render = (s: unknown, c: any) => { if (c === st.camera) { const { kamera: a, blick: t, zoom } = w.__blick; c.position.set(a[0], a[2], -a[1]); c.lookAt(t[0], t[2], -t[1]); c.zoom = zoom ?? 1; c.updateProjectionMatrix(); c.updateMatrixWorld(); } zeichne(s, c); }; }
    // Land oder ein Nachbarboot vor der Linse: höher hinauf
    if (!b.fest && !H.isWater(b.kamera[0], b.kamera[1])) b.kamera[2] = 15;
    w.__blick = b;
  }, { ...b, fest: false } as any);
  await warte(2200);
}
const foto = (p: Page, pfad: string) => p.screenshot({ path: pfad as `${string}.webp`, type: 'webp', quality: 72 });

const auftraege: ((c: Awaited<ReturnType<typeof chrome>>) => Promise<void>)[] = [], fehler: string[] = [];
let fertig = 0;
for (const id of haefen) auftraege.push(async (c) => {
  const p = await c.newPage();
  try {
    await seite(p, 'auguste', id);
    if (proben) for (const art of ['a', 'b'] as const) { await richte(p, automatisch(id, art)); await foto(p, join(PROBEN, `${id}-${art}.webp`)); }
    else { const w = wahl[id] ?? 'b'; await richte(p, typeof w === 'string' ? automatisch(id, w) : w); await foto(p, join(AUS, 'haefen', `${id}.webp`)); stand[id] = abdruck(id); }
  } catch (e) { fehler.push(`${id}: ${String(e).slice(0, 160)}`); } finally { await p.close(); }
});
// alle Boote am selben Ort, im selben Abstand und 45° von vorn an Steuerbord (Wunsch vom 2026-12-28): So kann man Form und Größe vergleichen
for (const id of boote) auftraege.push(async (c) => {
  const p = await c.newPage();
  try { await seite(p, id, 'dyvig'); await p.evaluate(() => (window as any).__hafen.leiste.aendere({ antrieb: 'motor', windFromDeg: 300, windKn: 6 })); /* Segel geborgen, sonst verdecken sie je nach Wind das Boot */ await richte(p, { boot: [285, 520, 105], kamera: [296, 501, 4.2], blick: [285.2, 520, 2.6], zoom: 1.9 }); await foto(p, join(AUS, 'boote', `${id}.webp`)); }
  catch (e) { fehler.push(`${id}: ${String(e).slice(0, 160)}`); } finally { await p.close(); }
});
const n = auftraege.length;
// je Spur ein eigener Browser: In einem verdeckten Reiter zeichnet Chrome nicht, und die Ladeanzeige bliebe stehen
await Promise.all([0, 1, 2].slice(0, n).map(async () => { const c = await chrome(); for (let a = auftraege.shift(); a; a = auftraege.shift()) { await a(c); if (++fertig % 10 === 0 || fertig === n) console.log(`${fertig} von ${n}`); } await c.close(); }));
await app.ende();
writeFileSync(STAND, JSON.stringify(Object.fromEntries(Object.entries(stand).sort(([a], [b]) => a.localeCompare(b))), null, 1) + '\n');
if (fehler.length) { console.error(`FEHLER:\n${fehler.join('\n')}`); process.exit(1); }
process.exit(0);
