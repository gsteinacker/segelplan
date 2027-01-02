// Bilder für den Startbildschirm des Hafenkinos: jeder Hafen (Kachel 640 × 420 in segelschule/bilder/haefen/, Vorschau 1600 × 1050 in …/vorschau/) und jedes Boot (segelschule/bilder/boote/) aus dem Spiel.
// Aufruf: npx tsx scripts/startbilder.ts [haefen|boote|veraltet|<hafen>…] [--proben]
// `veraltet` nimmt nur Häfen neu auf, deren Plan, Liegeplätze oder Angaben sich seit dem letzten Foto geändert haben (scripts/data/startbilder-stand.json).
// Änderungen an der Darstellung (src/view) erkennt es nicht: dann `haefen`.
// Standpunkt je Hafen: Abendlicht, Kamera hinter dem Boot, voraus Liegeplatz und Ort, automatisch gesucht; Ausnahmen von Hand in
// scripts/data/startbilder.json. `--proben` legt die Bilder nur nach .cache/startbilder/. Nach sichtbaren Änderungen an einem Hafen neu aufnehmen.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Page } from 'puppeteer-core';
import { bootsSchalter, findBoat, HARBOR_BOATS } from '../src/model/boats';
import { hoeheAt } from '../src/hafen/harbor';
import { istWasser, pointIn } from '../src/hafen/kai';
import { buildPlanHarbor } from '../src/hafen/planHarbor';
import { ladeAllePlaene, PLANS } from '../src/hafen/plans';
import { baue, chrome, probe } from './hafen-chrome';

type P3 = [x: number, y: number, h: number];
interface Blick { boot: [x: number, y: number, kurs: number]; kamera: P3; blick: P3; zoom?: number }
const ROOT = resolve(import.meta.dirname, '..'), AUS = join(ROOT, 'segelschule/bilder'), PROBEN = join(ROOT, '.cache/startbilder'), WAHL = join(ROOT, 'scripts/data/startbilder.json');
/** von Hand: fester Blick oder nur ein anderes Ziel, auf das die Suche schaut (etwa die Altstadt statt der Marina) */
const wahl: Record<string, Blick | { ziel: [x: number, y: number]; ab?: number }> = existsSync(WAHL) ? JSON.parse(readFileSync(WAHL, 'utf8')) : {};
bootsSchalter(() => true);
const args = process.argv.slice(2), proben = args.includes('--proben'), nur = args.filter((a) => !a.startsWith('--'));
const boote = HARBOR_BOATS.map((b) => b.id).filter((id) => !nur.length || nur.includes('boote') || nur.includes(id));
for (const d of [join(AUS, 'haefen'), join(AUS, 'vorschau'), join(AUS, 'boote'), PROBEN]) mkdirSync(d, { recursive: true });
await ladeAllePlaene();
/** Fingerabdruck je Hafen: alles, was der Plan ins Bild bringt */
const STAND = join(ROOT, 'scripts/data/startbilder-stand.json'), stand: Record<string, string> = existsSync(STAND) ? JSON.parse(readFileSync(STAND, 'utf8')) : {};
const abdruck = (id: string) => { const p = PLANS.find((q) => q.id === id); return p ? createHash('md5').update(JSON.stringify(buildPlanHarbor(findBoat('auguste', HARBOR_BOATS)!, p, 'voll'))).digest('hex').slice(0, 12) : 'fest'; };
const haefen = nur.includes('boote') && nur.length === 1 ? [] : ['uebung', 'schleuse', ...PLANS.map((p) => p.id)].filter((id) => !nur.length || nur.includes('haefen') || nur.includes(id) || (nur.includes('veraltet') && stand[id] !== abdruck(id)));
if (nur.includes('veraltet')) console.log(`veraltet: ${haefen.join(', ') || 'keine'}`);

/** Fahrt auf den Hafen zu: Kamera hinter dem Boot, voraus der Ort. Gesucht wird rings um den Liegeplatz (90 bis 390 m davor) der Standpunkt mit freiem Wasser
 *  voraus und der höchsten Silhouette: je 2° Blickwinkel zählt das höchste Haus, Wahrzeichen doppelt, Berge ein wenig. Gewichte sind nach Augenschein gewählt. */
function automatisch(id: string, von?: { ziel: [number, number]; ab?: number }): Blick {
  if (id === 'schleuse') return { boot: [2.5, 0, 90], kamera: [-9, -34, 13], blick: [3, 14, 0] };
  const p = PLANS.find((q) => q.id === id);
  if (!p) return blickVon(-6, -22, 1.2);
  const h = buildPlanHarbor(findBoat('auguste', HARBOR_BOATS)!, p, 'voll'), ziel: [number, number] = von ? von.ziel : p.anker ? p.anker.platz : p.quay;
  // außerhalb des Ausschnitts gilt alles als Wasser, auch Land
  const drin = (x: number, y: number) => x > h.bounds.x0 + 40 && x < h.bounds.x1 - 40 && y > h.bounds.y0 + 40 && y < h.bounds.y1 - 40;
  const frei = (x: number, y: number, r: number) => drin(x, y) && istWasser(h, x, y) && [0, 1, 2, 3, 4, 5, 6, 7].every((i) => istWasser(h, x + r * Math.cos((i * Math.PI) / 4), y + r * Math.sin((i * Math.PI) / 4)));
  // Rumpf mit 3 m Luft ringsum und 12 m voraus: kein Steg, Stein oder Nachbarboot darin (istWasser kennt nur Land); in engen Hafenbecken weniger
  const boot = findBoat('auguste', HARBOR_BOATS)!, L = boot.hull.loa / 2, B = boot.hull.beam / 2, fest = [...h.areas.map((a) => a.pts), ...h.obstacles.map((o) => o.pts)].map((pts) => ({ pts, x: pts.map((q) => q[0]), y: pts.map((q) => q[1]) })).map((o) => ({ pts: o.pts, k: [Math.min(...o.x), Math.min(...o.y), Math.max(...o.x), Math.max(...o.y)] }));
  const platz = (x: number, y: number, kurs: number, l: number) => {
    const w = ((90 - kurs) * Math.PI) / 180, c = Math.cos(w), s = Math.sin(w), nah = fest.filter((o) => o.k[0] < x + 40 && o.k[2] > x - 40 && o.k[1] < y + 40 && o.k[3] > y - 40);
    for (let u = -L - 3 * l; u <= L + 12 * l; u += 1.5) for (let v = -B - 3 * l; v <= B + 3 * l; v += 1.5) { const px = x + u * c - v * s, py = y + u * s + v * c; if (nah.some((o) => (o.pts.length > 2 && pointIn(o.pts, px, py)) || o.pts.some(([a, b]) => Math.hypot(a - px, b - py) < 1.2))) return false; }
    return true;
  };
  const orte = [...h.buildings, ...(h.stadt ?? [])].map((b) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, r: Math.max(b.x1 - b.x0, b.y1 - b.y0) / 2, h: b.h, g: 1 }));
  for (const w of h.wahrzeichen ?? []) if ('h' in w) orte.push({ x: w.x, y: w.y, r: 8, h: w.h + ('helm' in w ? w.helm : 0), g: 2 });
  let best: Blick | undefined, max = -Infinity;
  // erst mit viel freiem Wasser; in engen Hafenbecken näher und mit weniger Abstand
  for (const eng of [1, 0.55]) if (!best) for (let d = (von?.ab ?? 90) * eng; d <= 390; d += 30) for (let a = 0; a < 360; a += 10) {
    const x = ziel[0] + d * Math.cos((a * Math.PI) / 180), y = ziel[1] + d * Math.sin((a * Math.PI) / 180);
    if (!frei(x, y, 9 * eng)) continue;
    for (const w of [0, 14, -14]) {
      const e = ((a + 180 + w) * Math.PI) / 180, c = Math.cos(e), s = Math.sin(e), k = blickVon(x, y, e), [kx, ky] = k.kamera;
      if (![0.4, 0.7, 1].every((t) => frei(x + (kx - x) * t, y + (ky - y) * t, 5 * eng)) || ![15, 30, 45, 60].every((t) => frei(x + c * t, y + s * t, 6 * eng) || t > 60 * eng)) continue;
      const linie = new Float64Array(29); let nah = 0;
      for (const o of orte) {
        const ex = o.x - kx, ey = o.y - ky, l = Math.hypot(ex, ey), v = ex * c + ey * s; if (v <= 0 || l > 1100) continue;
        const wi = (Math.atan2(ey * c - ex * s, v) * 180) / Math.PI, br = (Math.atan2(o.r, l) * 180) / Math.PI; if (Math.abs(wi) > 28 + br) continue;
        if (l < 85) nah++;
        const el = Math.sqrt(Math.min(9, (Math.atan2(o.h, l) * 180) / Math.PI)) * o.g;
        for (let b = Math.max(0, Math.round((wi - br) / 2 + 14)); b <= Math.min(28, Math.round((wi + br) / 2 + 14)); b++) linie[b] = Math.max(linie[b], el);
      }
      for (let b = 0; b < 29; b++) for (const l of [250, 500, 900]) { const z = e + ((b - 14) * Math.PI) / 90, m = h.hoehen ? hoeheAt(h.hoehen, kx + l * Math.cos(z), ky + l * Math.sin(z)) : 0; linie[b] = Math.max(linie[b], 0.6 * Math.sqrt(Math.max(0, (Math.atan2(m, l) * 180) / Math.PI))); }
      let wert = 0; linie.forEach((v, b) => { wert += v * (1.3 - Math.abs(b - 14) / 20); });
      wert *= nah ? 0.6 : 1; wert *= 1 - Math.max(0, d - 270) / 600;
      if (wert > max && platz(x, y, k.boot[2], eng === 1 ? 1 : 0.3)) { max = wert; best = k; }
    }
  }
  if (!best) { console.log(`${id}: kein freier Blick auf den Liegeplatz, nehme den Startplatz`); return blickVon(p.start.x, p.start.y, (p.start.psiDeg * Math.PI) / 180); }
  return best;
}
/** Kamera 27 m hinter dem Boot, das etwas links im Bild steht und leicht nach rechts dreht: So sieht man Heck, Seite und voraus den Ort */
function blickVon(x: number, y: number, e: number): Blick {
  const c = Math.cos(e), s = Math.sin(e);
  return { boot: [x, y, 90 - (e * 180) / Math.PI + 18], kamera: [x - c * 27 + s * 4, y - s * 27 - c * 4, 6], blick: [x + c * 60 + s * 1, y + s * 60 - c * 1, 5.5] };
}

const app = await baue(ROOT), warte = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function seite(p: Page, boot: string, hafen: string, [width, height] = [640, 420], zeit = 'tag') {
  await p.setViewport({ width, height });
  await p.evaluateOnNewDocument('globalThis.__name = (f) => f; localStorage.setItem("hafen.qualitaet", "hoch")');
  await p.goto(`${app.url}hafenkino/?boot=${boot}&hafen=${hafen}&zeit=${zeit}${probe(hafen, boot)}`, { waitUntil: 'load', timeout: 150_000 });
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
const foto = (p: Page, pfad: string, scale = 1) => p.screenshot({ path: pfad as `${string}.webp`, type: 'webp', quality: 72, ...(scale !== 1 && { clip: { x: 0, y: 0, width: 1600, height: 1050, scale } }) });

const auftraege: ((c: Awaited<ReturnType<typeof chrome>>) => Promise<void>)[] = [], fehler: string[] = [];
let fertig = 0;
for (const id of haefen) auftraege.push(async (c) => {
  const p = await c.newPage();
  try {
    const w = wahl[id], b = w && 'kamera' in w ? w : automatisch(id, w);
    await seite(p, 'auguste', id, [1600, 1050], 'abend');
    await p.evaluate((wind) => (window as any).__hafen.leiste.aendere({ antrieb: 'segel', windFromDeg: wind, windKn: 9 }), Math.round(b.boot[2] + 285) % 360);
    await richte(p, b);
    if (proben) await foto(p, join(PROBEN, `${id}.webp`));
    else { await foto(p, join(AUS, 'vorschau', `${id}.webp`)); await foto(p, join(AUS, 'haefen', `${id}.webp`), 0.4); stand[id] = abdruck(id); }
  } catch (e) { fehler.push(`${id}: ${String(e).slice(0, 160)}`); } finally { await p.close(); }
});
// alle Boote am selben Ort, im selben Abstand und 45° von vorn an Steuerbord (Wunsch vom 2026-12-28): So kann man Form und Größe vergleichen
for (const id of boote) auftraege.push(async (c) => {
  const p = await c.newPage();
  try { await seite(p, id, 'dyvig'); await p.evaluate(() => (window as any).__hafen.leiste.aendere({ antrieb: 'motor', windFromDeg: 300, windKn: 6 })); /* Segel geborgen, sonst verdecken sie je nach Wind das Boot */ await richte(p, { boot: [285, 520, 105], kamera: [296, 501, 4.2], blick: [284.9, 520, 1.5], zoom: 1.65 }); await foto(p, join(AUS, 'boote', `${id}.webp`)); }
  catch (e) { fehler.push(`${id}: ${String(e).slice(0, 160)}`); } finally { await p.close(); }
});
const n = auftraege.length;
// je Spur ein eigener Browser: In einem verdeckten Reiter zeichnet Chrome nicht, und die Ladeanzeige bliebe stehen
await Promise.all([0, 1, 2].slice(0, n).map(async () => { const c = await chrome(); for (let a = auftraege.shift(); a; a = auftraege.shift()) { await a(c); if (++fertig % 10 === 0 || fertig === n) console.log(`${fertig} von ${n}`); } await c.close(); }));
await app.ende();
writeFileSync(STAND, JSON.stringify(Object.fromEntries(Object.entries(stand).sort(([a], [b]) => a.localeCompare(b))), null, 1) + '\n');
if (fehler.length) { console.error(`FEHLER:\n${fehler.join('\n')}`); process.exit(1); }
process.exit(0);
