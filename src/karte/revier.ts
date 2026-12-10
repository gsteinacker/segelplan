// Revierwissen, das nicht im Tiefenraster steckt: betonnte Fahrwasser und grobe Ortsangaben
import { rhumb, type Mark, type Place, type Projection } from './chart';

type V = [number, number];

/** angenommene Mindesttiefe in betonnten Fahrwassern (m bei Kartennull) */
export const FAIRWAY_DEPTH = 3.5;

/**
 * Betonnte Fahrwasser als Flächen. Das Tiefenraster (~67 m) bildet gebaggerte Rinnen, die schmaler
 * als etwa 100 m sind, zu flach oder gar nicht ab. Wer zwischen den Tonnen fährt, soll dort nicht
 * auflaufen: Tore aus Backbord- und Steuerbordzeichen, benachbarte Tore zu Vierecken verbunden.
 */
export class Fairways {
  private polys: V[][] = [];

  constructor(marks: Mark[], P: Projection, land: (q: V) => boolean) {
    const lat = marks.filter((m) => m.type.includes('lateral') && (m.cat === 'port' || m.cat === 'starboard'));
    const pt = (m: Mark): V => [P.x(m.lon), P.y(m.lat)];
    const mmPerM = P.mmPerNm(P.y(lat[0]?.lat ?? 55)) / 1852;
    const port = lat.filter((m) => m.cat === 'port').map(pt), stb = lat.filter((m) => m.cat === 'starboard').map(pt);
    const d = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    // Tor: Backbordzeichen mit dem nächsten Steuerbordzeichen, höchstens 400 m auseinander
    const gates: { p: V; s: V; c: V }[] = [];
    for (const p of port) {
      if (!stb.length) break;
      const s = stb.reduce((a, b) => (d(p, a) < d(p, b) ? a : b));
      if (d(p, s) <= 400 * mmPerM) gates.push({ p, s, c: [(p[0] + s[0]) / 2, (p[1] + s[1]) / 2] });
    }
    const pad = 30 * mmPerM;
    const widen = (a: V, b: V): [V, V] => { const l = d(a, b) || 1, u: V = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return [[a[0] - u[0] * pad, a[1] - u[1] * pad], [b[0] + u[0] * pad, b[1] + u[1] * pad]]; };
    for (const g of gates) {
      const w = d(g.p, g.s) || 1, gu: V = [(g.s[0] - g.p[0]) / w, (g.s[1] - g.p[1]) / w];
      // Nachbartore: nah, und die Verbindung läuft quer zum Tor (also entlang der Rinne)
      const dry = (a: V, b: V) => { for (let i = 1; i < 12; i++) { const t = i / 12; if (land([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])) return true; } return false; };
      const next = gates.filter((h) => h !== g && d(g.c, h.c) <= 1000 * mmPerM && d(g.c, h.c) > 1e-6)
        .filter((h) => {
          const l = d(g.c, h.c), hw = d(h.p, h.s) || 1, hu: V = [(h.s[0] - h.p[0]) / hw, (h.s[1] - h.p[1]) / hw];
          // quer zum Tor, beide Tore gleich ausgerichtet (Rot auf derselben Seite), nirgends über Land
          return Math.abs(((h.c[0] - g.c[0]) * gu[0] + (h.c[1] - g.c[1]) * gu[1]) / l) < 0.45
            && gu[0] * hu[0] + gu[1] * hu[1] > 0.6 && !dry(g.c, h.c) && !dry(g.p, h.p) && !dry(g.s, h.s);
        })
        .sort((a, b) => d(g.c, a.c) - d(g.c, b.c)).slice(0, 2);
      for (const h of next) {
        const [p1, s1] = widen(g.p, g.s), [p2, s2] = widen(h.p, h.s);
        this.polys.push([p1, s1, s2, p2]);
      }
      // auch ein einzelnes Tor ist ein kurzes Stück Fahrwasser
      const [p1, s1] = widen(g.p, g.s), n: V = [-gu[1] * 60 * mmPerM, gu[0] * 60 * mmPerM];
      this.polys.push([[p1[0] + n[0], p1[1] + n[1]], [s1[0] + n[0], s1[1] + n[1]], [s1[0] - n[0], s1[1] - n[1]], [p1[0] - n[0], p1[1] - n[1]]]);
    }
  }

  /** die Flächen (Karten-mm), etwa für die Wegsuche */
  get polygons(): readonly V[][] { return this.polys; }

  /** liegt der Kartenpunkt (mm) in einem betonnten Fahrwasser? */
  inside(q: V): boolean {
    return this.polys.some((poly) => {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j];
        if ((yi > q[1]) !== (yj > q[1]) && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) c = !c;
      }
      return c;
    });
  }
}

const DIRS = ['nördlich', 'nordöstlich', 'östlich', 'südöstlich', 'südlich', 'südwestlich', 'westlich', 'nordwestlich'];
const BIG_ISLAND = 3000; // Inkreisradius (m): Fyn, Langeland, Tåsinge … – zu groß, um „nördlich von“ zu sagen

/** grobe Ortsangabe wie „rund 2 sm nördlich von Marstal“ */
export function whereIs(places: Place[], P: Projection, q: V): string {
  const cand = places.filter((p) => p.kind === 'town' || p.kind === 'village' || p.kind === 'islet' || (p.kind === 'island' && (p.r ?? 0) < BIG_ISLAND));
  const weight = (p: Place) => (p.kind === 'town' ? 0.55 : p.kind === 'island' ? 0.8 : 1);
  let best: { p: Place; nm: number; course: number } | null = null, bestScore = Infinity;
  for (const p of cand) {
    const r = rhumb(P, P.x(p.lon), P.y(p.lat), q[0], q[1]), sc = r.nm * weight(p);
    if (sc < bestScore) { bestScore = sc; best = { p, ...r }; }
  }
  if (!best) return '';
  const name = best.p.name, dir = DIRS[Math.round(best.course / 45) % 8];
  if (best.nm < 0.4) return `dicht bei ${name}`;
  if (best.nm < 1.2) return `${dir} von ${name}`;
  return `rund ${Math.round(best.nm)} sm ${dir} von ${name}`;
}

/**
 * Hauptrichtung des Wassers am Ort (0–180°): die Achse, entlang der das Wasser (mind. 2 m) am weitesten reicht.
 * In Sunden und Fahrwassern setzt der Strom entlang dieser Achse – nicht quer über eine enge Rinne.
 */
export function flowAxis(P: Projection, depthAt: (lon: number, lat: number) => number, q: V): number {
  const reach = (deg: number) => {
    const r = (deg * Math.PI) / 180, k = P.mmPerNm(q[1]);
    for (let nm = 0.05; nm <= 3; nm += 0.05) {
      const x = q[0] + Math.sin(r) * k * nm, y = q[1] - Math.cos(r) * k * nm;
      if (!(depthAt(P.lon(x), P.lat(y)) >= 2)) return nm;
    }
    return 3;
  };
  let best = 0, bestLen = -1;
  for (let a = 0; a < 180; a += 10) {
    const len = reach(a) + reach(a + 180) + Math.random() * 0.01;
    if (len > bestLen) { bestLen = len; best = a; }
  }
  return best;
}
