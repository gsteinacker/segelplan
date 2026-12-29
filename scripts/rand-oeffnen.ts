// Offener Kartenrand für Binnenreviere (import-harbors.ts, `binnen` mit `offen`): Der Import stanzt das Wasser aus einem Rechteck aus Land und lässt
// am Rand 2 m stehen. Auf einem Fluss steht dort sonst ein Steinwall quer im Strom. Hier wird das Ufer aufgetrennt, wo es am Rand entlangläuft,
// und über den Rand des Ausschnitts neu zu Landflächen geschlossen.
// Aufruf für einen schon importierten Hafen: npx tsx scripts/rand-oeffnen.ts wedel
import { readFileSync, writeFileSync } from 'node:fs';

type P = [number, number];
export interface Rechteck { x0: number; y0: number; x1: number; y1: number }
const flaeche = (p: P[]) => p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + (x * v - u * y) / 2; }, 0);

export function offenerRand(land: P[][], r: Rechteck, streifen = 3): P[][] {
  const seiten = ([x, y]: P) => [y - r.y0 < streifen, r.x1 - x < streifen, r.y1 - y < streifen, x - r.x0 < streifen];
  const amRand = (a: P, b: P) => { const s = seiten(a), t = seiten(b); return s.some((v, i) => v && t[i]); };
  const aus: P[][] = [];
  for (const roh of land) {
    const p = flaeche(roh) < 0 ? [...roh].reverse() : roh, n = p.length;
    // nur Land, das an eine Ecke des Rechtecks reicht: das ganze Rechteck mit ausgestanztem Wasser oder ein Festland bis zur Küste, keine Inseln
    if (p.filter(([x, y]) => (x === r.x0 || x === r.x1) && (y === r.y0 || y === r.y1)).length < 1) { aus.push(roh); continue; }
    // Uferstücke zwischen den Randstrecken; Land liegt links
    const start = p.findIndex((q, i) => amRand(q, p[(i + 1) % n]) && !amRand(p[(i + 1) % n], p[(i + 2) % n])), ketten: P[][] = [];
    if (start < 0) { aus.push(roh); continue; }
    let k: P[] | null = null;
    for (let j = 1; j <= n; j++) {
      const a = p[(start + j) % n], b = p[(start + j + 1) % n];
      if (amRand(a, b)) { if (k) { ketten.push(k); k = null; } } else { k ??= [a]; k.push(b); }
    }
    if (k) ketten.push(k);
    // Enden auf den Rand ziehen; Weg entlang des Rands gegen den Uhrzeigersinn, ab der Ecke unten links
    const B = r.x1 - r.x0, H = r.y1 - r.y0, um = 2 * (B + H);
    const ort = (q: P): number => { const d = [q[1] - r.y0, r.x1 - q[0], r.y1 - q[1], q[0] - r.x0], i = d.indexOf(Math.min(...d)); return [q[0] - r.x0, B + q[1] - r.y0, B + H + r.x1 - q[0], 2 * B + H + r.y1 - q[1]][i]; };
    const punkt = (s: number): P => { s = ((s % um) + um) % um; return s < B ? [r.x0 + s, r.y0] : s < B + H ? [r.x1, r.y0 + s - B] : s < 2 * B + H ? [r.x1 - (s - B - H), r.y1] : [r.x0, r.y1 - (s - 2 * B - H)]; };
    const rund = ([x, y]: P): P => [Math.round(x * 10) / 10, Math.round(y * 10) / 10], ecken = [0, B, B + H, 2 * B + H];
    const enden = ketten.map((c) => ({ c, von: ort(c[0]), bis: ort(c[c.length - 1]), fertig: false }));
    for (const erste of enden) {
      if (erste.fertig) continue;
      const ring: P[] = [];
      for (let e = erste; !e.fertig;) {
        e.fertig = true;
        ring.push(rund(punkt(e.von)), ...e.c, rund(punkt(e.bis)));
        const vor = (s: number) => (((s - e.bis) % um) + um) % um, naechste = enden.reduce((a, b) => (vor(b.von) < vor(a.von) ? b : a));
        for (const s of ecken.map(vor).filter((s) => s > 0 && s < vor(naechste.von)).sort((a, b) => a - b)) ring.push(rund(punkt(e.bis + s)));
        e = naechste;
      }
      const sauber = ring.filter((q, i) => { const v = ring[(i + ring.length - 1) % ring.length]; return q[0] !== v[0] || q[1] !== v[1]; });
      if (Math.abs(flaeche(sauber)) > 4) aus.push(sauber);
    }
  }
  return aus;
}

interface Raster { x0: number; y0: number; cell: number; nx: number; ny: number; m: number[] }
/** Der Streifen galt beim Import als Ufer, darum läuft der Grund zum Rand hin auf. Dort gilt stattdessen die Tiefe `weit` Meter weiter innen */
export function randTiefe(g: Raster, land: P[][], r: Rechteck, weit = 40) {
  const drin = (x: number, y: number) => land.some((p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; });
  const alt = [...g.m], zelle = (v: number, n: number) => Math.max(0, Math.min(n - 1, v)); let zahl = 0;
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    const x = g.x0 + (i + 0.5) * g.cell, y = g.y0 + (j + 0.5) * g.cell;
    const xi = Math.max(r.x0 + weit, Math.min(r.x1 - weit, x)), yi = Math.max(r.y0 + weit, Math.min(r.y1 - weit, y));
    if ((xi === x && yi === y) || drin(x, y) || drin(xi, yi)) continue;
    const v = alt[zelle(Math.floor((yi - g.y0) / g.cell), g.ny) * g.nx + zelle(Math.floor((xi - g.x0) / g.cell), g.nx)];
    if (v > g.m[j * g.nx + i]) { g.m[j * g.nx + i] = v; zahl++; }
  }
  return zahl;
}

if (process.argv[1]?.endsWith('rand-oeffnen.ts')) for (const id of process.argv.slice(2)) {
  const datei = new URL(`../src/hafen/plans/${id}.json`, import.meta.url), d = JSON.parse(readFileSync(datei, 'utf8')), vorher = d.land.length;
  d.land = offenerRand(d.land, d.bounds);
  const m = [...Buffer.from(d.depth.dm, 'base64')], zellen = randTiefe({ ...d.depth, m }, d.land, d.bounds);
  d.depth.dm = Buffer.from(m).toString('base64');
  writeFileSync(datei, JSON.stringify(d));
  console.log(`${id}: ${vorher} → ${d.land.length} Landflächen, ${d.land.map((l: P[]) => `${Math.round(Math.abs(flaeche(l)) / 100)} a`).join(', ')}; ${zellen} Tiefenzellen am Rand`);
}
