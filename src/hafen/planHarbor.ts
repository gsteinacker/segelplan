import type { BoatPreset } from '../model/types';
import { naheAn, punktIn } from '../model/umriss';
import { findBoat, HARBOR_BOATS } from '../model/boats';
import { initialState, type ManeuverState, type Obstacle } from '../physics/maneuver';
import type { Shelter } from '../physics/shelter';
import { hoeheAt, type Haus, type Hausland, type HoehenGrid, type Area, type DepthGrid, type Harbor, type LineId, type Neighbor, type Pile, type ShorePoint, type Task, type TaskId } from './harbor';
import { pointIn } from './kai';
import type { PlanConfig } from './plans';
import type { Land } from '../view/flagge';

// Echter Hafen aus einem Plan (OpenStreetMap-Umrisse): Land, Molen und Stege als Hindernisse und
// begehbares Land, Gebäude als Windschutz. Liegeplätze werden erzeugt: Boxen mit Dalben an den
// Stegen (soweit Platz ist), am Kai eine Lücke zwischen zwei Booten mit Pollern.
// Klampen stehen an den Linien-Stegen, Poller an den flächigen.

type P = [number, number];
const rad = (d: number) => (d * Math.PI) / 180;

const pip = punktIn;
/** Abstand Punkt–Strecke und Fußpunkt-Parameter */
function segDist(px: number, py: number, [ax, ay]: P, [bx, by]: P): { d: number; t: number } {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2));
  return { d: Math.hypot(px - ax - t * dx, py - ay - t * dy), t };
}
function polyDist(pts: P[], x: number, y: number): number {
  if (pip(pts, x, y)) return 0;
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) d = Math.min(d, segDist(x, y, pts[i], pts[(i + 1) % pts.length]).d);
  return d;
}
/** Rechteck um (cx, cy) mit Länge l in Richtung psi und Breite w */
function orientedRect(cx: number, cy: number, psi: number, l: number, w: number): P[] {
  const c = Math.cos(psi), s = Math.sin(psi);
  return ([[l / 2, w / 2], [-l / 2, w / 2], [-l / 2, -w / 2], [l / 2, -w / 2]] as P[]).map(([a, b]) => [cx + a * c - b * s, cy + a * s + b * c]);
}
function boatPoly(b: BoatPreset, x: number, y: number, psi: number): P[] {
  const L = b.hull.loa / 2, B = b.hull.beam / 2;
  const local: P[] = [[L, 0], [L * 0.55, B * 0.85], [0, B], [-L * 0.8, B * 0.92], [-L, B * 0.7], [-L, -B * 0.7], [-L * 0.8, -B * 0.92], [0, -B], [L * 0.55, -B * 0.85]];
  const c = Math.cos(psi), s = Math.sin(psi);
  return local.map(([a, bb]) => [x + a * c - bb * s, y + a * s + bb * c]);
}
/** einfacher Pseudozufall je Platz (stabil, damit der Hafen immer gleich aussieht) */
function hash(i: number, j: number): number {
  const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Dänische Ferienhäuser: schwarz, braun, dunkelrot oder hell gestrichenes Holz unter dunklen Dächern */
const FERIENHAUS_FARBEN: [string, string][] = [['#2f2d2b', '#3b3a38'], ['#5b4634', '#4a4742'], ['#6a3a32', '#3b3a38'], ['#d9d5c9', '#55524c'], ['#4a4f48', '#3f403d'], ['#7a6248', '#4a4742']];
const BUILDING_COLORS: [string, string][] = [
  ['#e4c35a', '#8b2f24'], ['#b8452f', '#3f3a38'], ['#efe8d8', '#2f3a44'],
  ['#d97f3b', '#4a3b30'], ['#f2f0ea', '#a33a2c'], ['#8fa7b8', '#3b4650'],
];

/** Bauweise und übliche Geschosse je Land (Faustregel) */
const BAUWEISE: Record<string, { land: Hausland; geschosse: [number, number] } | undefined> = {
  DK: { land: 'dk', geschosse: [1, 2] }, NL: { land: 'nl', geschosse: [1, 2] }, HR: { land: 'hr', geschosse: [2, 3] },
};
/** erfundene Bootsnamen und Heimathäfen je Flagge */
const TAUFE: Record<Land, [string[], string[]]> = {
  AT: [['Sisi', 'Donauwelle', 'Edelweiss', 'Gspusi', 'Servus', 'Walzer', 'Jause'], ['Wien', 'Linz', 'Graz', 'Klagenfurt', 'Bregenz']],
  HR: [['Bura', 'Galeb', 'Maestral', 'Lanterna'], ['Pula', 'Rijeka', 'Zadar', 'Split']],
  IT: [['Stella Marina', 'Gabbiano', 'Allegra'], ['Trieste', 'Venezia', 'Monfalcone']],
  SI: [['Morska Zvezda', 'Burja'], ['Koper', 'Izola', 'Piran']],
  DE: [['Windspiel', 'Seestern'], ['München', 'Hamburg']],
  DK: [['Havfruen', 'Mågen', 'Svanen', 'Nordlys'], ['Svendborg', 'Aarhus', 'København', 'Marstal']],
  NL: [['Zeemeeuw', 'Vrijheid', 'Noorderlicht'], ['Enkhuizen', 'Harlingen', 'Amsterdam']],
};

const bboxOf = (pts: P[]) => ({
  x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])),
  y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])),
});
/** Ankerlieger liegen mit dem Bug zum Wind, eine Kettenlänge vom Anker; jeder ein paar Grad anders (Modell, ohne Strom) */
function legeInDenWind(n: Neighbor, windFromDeg: number) {
  const a = n.anker!, w = rad(90 - windFromDeg + 9 * Math.sin(a.x * 0.31 + a.y * 0.17)), d = a.kette + n.boat.hull.loa / 2;
  n.psi = w; n.x = a.x - Math.cos(w) * d; n.y = a.y - Math.sin(w) * d;
}
/** Ankerlieger zum neuen Wind drehen; true, wenn sich etwas geändert hat. Ändert den Hafen selbst, Hindernis und Windschutz gehen mit */
export function schwojen(h: Harbor, windFromDeg: number): boolean {
  if (h.ankerWind === undefined || h.ankerWind === windFromDeg) return false;
  h.ankerWind = windFromDeg;
  const lieger = h.neighbors.filter((n) => n.anker), boote = h.obstacles.filter((o) => o.kind === 'boot').slice(-lieger.length), erster = h.obstacles.indexOf(boote[0]);
  const s0 = h.shelters.findIndex((s) => s.pts === boote[0]?.pts);
  lieger.forEach((n, i) => {
    legeInDenWind(n, windFromDeg);
    const pts = boatPoly(n.boat, n.x, n.y, n.psi);
    h.obstacles[erster + i] = { pts, closed: true, kind: 'boot' };
    h.shelters[s0 + i] = { ...bboxOf(pts), h: 1.6, pts };
  });
  return true;
}

export function buildPlanHarbor(own: BoatPreset, cfg: PlanConfig): Harbor {
  const D = cfg.data;
  const loa = own.hull.loa, beam = own.hull.beam;
  const obstacles: Obstacle[] = [];
  const land: Obstacle[] = [];
  const areas: Area[] = [];
  const shelters: Shelter[] = [];
  const points: ShorePoint[] = [];
  const solids: P[][] = []; // alles Feste, für die Platzsuche

  const addSolid = (pts: P[], kind: Area['kind'], top: number, shelterH: number) => {
    const o: Obstacle = { pts, closed: true, kind: kind === 'steg' ? 'steg' : 'kai' };
    obstacles.push(o); land.push(o); solids.push(pts);
    areas.push({ kind, pts, top });
    if (shelterH > 0) shelters.push({ ...bboxOf(pts), h: shelterH, pts });
  };
  for (const pts of D.land) addSolid(pts, 'land', 1.3, 1.3);
  for (const m of D.moles) addSolid(m.pts, 'mole', m.h, m.h);

  // Stege: Linien mit Breite → Rechtecke je Abschnitt; Klampen an beiden Kanten
  interface PierLine { line: P[]; w: number; h: number }
  const pierLines: PierLine[] = [];
  for (const p of D.piers) {
    if ('pts' in p) { addSolid(p.pts, 'steg', p.h, 0); continue; }
    pierLines.push(p);
    for (let i = 0; i + 1 < p.line.length; i++) {
      const [ax, ay] = p.line[i], [bx, by] = p.line[i + 1];
      const L = Math.hypot(bx - ax, by - ay); if (L < 0.3) continue;
      const psi = Math.atan2(by - ay, bx - ax);
      addSolid(orientedRect((ax + bx) / 2, (ay + by) / 2, psi, L + (i + 2 < p.line.length ? p.w : 0), p.w), 'steg', p.h, 0);
      const ux = (bx - ax) / L, uy = (by - ay) / L, nx = -uy, ny = ux;
      for (let s = 1; s < L - 0.5; s += 2.5) for (const side of [1, -1]) {
        points.push({ x: ax + ux * s + nx * side * (p.w / 2 - 0.15), y: ay + uy * s + ny * side * (p.w / 2 - 0.15), z: p.h + 0.12, kind: 'klampe', dir: psi });
      }
    }
  }
  // Seezeichen: Tonnen sind Hindernisse (kleine Kreise)
  for (const m of D.marks) {
    const r = m.kind.startsWith('bake') ? 0.25 : 0.6;
    obstacles.push({ pts: orientedRect(m.x, m.y, 0, 2 * r, 2 * r), closed: true, kind: 'boje' });
  }
  // Feuerträger im Wasser: auch dagegen fährt man
  for (const f of D.feuer) {
    if (f.tonne || !pip([[D.bounds.x0, D.bounds.y0], [D.bounds.x1, D.bounds.y0], [D.bounds.x1, D.bounds.y1], [D.bounds.x0, D.bounds.y1]], f.x, f.y)) continue;
    if (D.marks.some((m) => Math.hypot(m.x - f.x, m.y - f.y) < 1) || areas.some((a) => polyDist(a.pts, f.x, f.y) < 3)) continue;
    obstacles.push({ pts: orientedRect(f.x, f.y, 0, 2, 2), closed: true, kind: 'boje' });
  }
  // Gebäude (stehen auf dem Kai: Windschutz bis Oberkante über Wasser)
  let hoehen: HoehenGrid | undefined;
  if (D.hoehen) {
    const bin = atob(D.hoehen.m), m = new Float32Array(bin.length);
    for (let i = 0; i < bin.length; i++) m[i] = bin.charCodeAt(i) / 4;
    hoehen = { ...D.hoehen, m };
  }
  const haus = (b: { pts: P[]; h: number; c: number }): Haus => {
    const farben = cfg.ferienhaeuser ? FERIENHAUS_FARBEN : BUILDING_COLORS, [color, roof] = farben[b.c % farben.length], boden = 1.3 + Math.min(...b.pts.map(([x, y]) => hoeheAt(hoehen, x, y)));
    return { ...bboxOf(b.pts), pts: b.pts, h: (cfg.ferienhaeuser ? Math.min(b.h, 4.2) : b.h) + boden, color, roof, ...(hoehen ? { boden } : {}) };
  };
  // Pontons und Sockel im Wasser sind in der Karte auch „Häuser“: unter 2 m Höhe kein Haus zeichnen
  const imWasser = (p: P[]) => { const x = p.reduce((s, q) => s + q[0], 0) / p.length, y = p.reduce((s, q) => s + q[1], 0) / p.length; return !D.land.some((l) => pointIn(l as P[], x, y)); };
  const buildings = D.buildings.filter((b) => b.h >= 2 || !imWasser(b.pts)).map(haus), stadt = D.stadt?.map(haus);
  shelters.push(...buildings);

  const solidBoxes = () => solids.map((pts) => ({ pts, ...bboxOf(pts) }));
  let sb = solidBoxes();
  const solidNear = (x: number, y: number, margin: number) => {
    if (sb.length !== solids.length) sb = solidBoxes();
    return sb.some((q) => x > q.x0 - margin && x < q.x1 + margin && y > q.y0 - margin && y < q.y1 + margin && naheAn(q.pts, x, y, margin));
  };
  const piles: Pile[] = [];
  for (const [x, y] of D.piles) {
    piles.push({ x, y });
    obstacles.push({ pts: orientedRect(x, y, 0, 0.4, 0.4), closed: true, kind: 'dalbe' });
    points.push({ x, y, z: 1.2, kind: 'dalbe' });
  }

  // ── Kai-Lücke: nächste Kante zum vorgegebenen Punkt ───────────────────
  let quay: { a: P; b: P; foot: P; d: P; n: P; top: number } | null = null;
  {
    let best = Infinity;
    if (cfg.quayText) for (const ar of areas) {
      const pts = ar.pts;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const { d, t } = segDist(cfg.quay[0], cfg.quay[1], a, b);
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (d >= best || L < 6) continue;
        const dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L;
        const foot: P = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
        // Normale zur Wasserseite
        let n: P = [-dy, dx];
        if (pip(pts, foot[0] + n[0] * 0.5, foot[1] + n[1] * 0.5)) n = [dy, -dx];
        best = d; quay = { a, b, foot, d: [dx, dy], n, top: ar.top };
      }
    }
  }
  const gap = 1.6 * loa;
  let berth: { x: number; y: number; psi: number; rect: P[] } | null = null;
  if (quay) {
    const q = quay;
    const off = beam / 2 + 0.35;
    berth = { x: q.foot[0] + q.n[0] * off, y: q.foot[1] + q.n[1] * off, psi: Math.atan2(q.d[1], q.d[0]), rect: [] };
    berth.rect = orientedRect(berth.x, berth.y, berth.psi, gap + 12, beam + 4);
    // Poller hinter der Kante
    for (let s = -30; s <= 30; s += 4) {
      const x = q.foot[0] + q.d[0] * s - q.n[0] * 0.6, y = q.foot[1] + q.d[1] * s - q.n[1] * 0.6;
      // am Steg (niedriger als Land und Mole) nur auf dem Steg selbst, nicht dahinter an Land
      if (areas.some((a) => (a.kind === 'steg') === q.top < 1.2 && pip(a.pts, x, y))) points.push({ x, y, z: q.top + 0.3, kind: 'poller' });
    }
  }
  // Flächige Stege (in OSM als Umriss statt als Linie, z. B. ganz Birkholm): Poller an allen Kanten zum Wasser.
  // Abstand 4 m und 0,6 m hinter der Kante wie am Kai (Faustregel, nicht aus den Daten)
  for (const p of D.piers) {
    if (!('pts' in p)) continue;
    p.pts.forEach((a, i) => {
      const b = p.pts[(i + 1) % p.pts.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2.5) return;
      const dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L;
      const inward = pip(p.pts, (a[0] + b[0]) / 2 - dy * 0.05, (a[1] + b[1]) / 2 + dx * 0.05) ? 1 : -1;
      const nx = -dy * inward, ny = dx * inward; // in den Steg hinein
      const n = Math.max(1, Math.round(L / 4));
      for (let k = 0; k < n; k++) {
        const s = ((k + 0.5) * L) / n, ex = a[0] + dx * s, ey = a[1] + dy * s;
        const x = ex + nx * 0.6, y = ey + ny * 0.6;
        if (!pip(p.pts, x, y) || areas.some((q) => q.kind !== 'steg' && pip(q.pts, x, y))) continue;
        if (areas.some((q) => pip(q.pts, ex - nx * 0.5, ey - ny * 0.5))) continue; // grenzt an Land oder einen anderen Steg
        if (points.some((q) => q.kind !== 'dalbe' && Math.hypot(q.x - x, q.y - y) < 2)) continue;
        points.push({ x, y, z: p.h + 0.3, kind: 'poller' });
      }
    });
  }
  const inBerth = (x: number, y: number) => !!berth && pip(berth.rect, x, y);

  // ── Boxen an den Stegen ──────────────────────────────────────────────
  // Muringplätze liegen enger als Boxen mit Dalben, Fender an Fender (Faustregel)
  const muring = cfg.liegen === 'muring', schutz = cfg.schutz ?? 150;
  const boxW = Math.max(3.9, beam + (muring ? 0.8 : 1.1)), boxL = Math.max(11, loa + 1.5);
  interface Box { cx: number; cy: number; psi: number; pierX: number; pierY: number; pile: [P, P]; slot: number; pier: number; side: number; rect: P[] }
  const boxes: Box[] = [];
  const boxRects: P[][] = [];
  // Liegt eine Stelle im geschützten Hafen? Strahlen in 16 Richtungen: mindestens 11 treffen
  // innerhalb von 150 m (je Hafen anders: cfg.schutz) auf Land, Mole oder Steg (sonst offene See – dort keine Boxen)
  const edges: [P, P][] = [];
  for (const ar of areas) for (let i = 0; i < ar.pts.length; i++) edges.push([ar.pts[i], ar.pts[(i + 1) % ar.pts.length]]);
  const sheltered = (x: number, y: number) => {
    let hits = 0;
    for (let k = 0; k < 16; k++) {
      const dx = Math.cos((k * Math.PI) / 8), dy = Math.sin((k * Math.PI) / 8);
      for (const [[ax, ay], [bx, by]] of edges) {
        const ex = bx - ax, ey = by - ay, den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((ax - x) * ey - (ay - y) * ex) / den, u = ((ax - x) * dy - (ay - y) * dx) / den;
        if (t > 0 && t < schutz && u >= 0 && u <= 1) { hits++; break; }
      }
    }
    return hits >= 11;
  };
  // Stadtkai: Poller an allen Ufermauern, die im Schutz des Hafens liegen und an denen Häuser stehen. OpenStreetMap kennt die wenigsten Poller;
  // Abstand 6 m, 0,6 m hinter der Kante, höchstens 45 m (oder wie angegeben) vom nächsten Haus (Faustregeln, Modell)
  if (cfg.stadtkai) {
    const weit = cfg.stadtkai === true ? 45 : cfg.stadtkai;
    const haeuser = D.buildings.map((h) => h.pts), schon = points.filter((p) => p.kind === 'poller'), neu: ShorePoint[] = [];
    const drin = haeuser.map((h) => { const b = bboxOf(h); return { h, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, r: Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 }; });
    for (const ar of areas) if (ar.kind === 'land') for (let i = 0; i < ar.pts.length; i++) {
      const [ax, ay] = ar.pts[i], [bx, by] = ar.pts[(i + 1) % ar.pts.length], L = Math.hypot(bx - ax, by - ay);
      if (L < 7) continue;
      const ux = (bx - ax) / L, uy = (by - ay) / L, s = pip(ar.pts, (ax + bx) / 2 + uy * 0.3, (ay + by) / 2 - ux * 0.3) ? 1 : -1, nx = uy * s, ny = -ux * s; // n zeigt an Land
      const n = Math.max(1, Math.round((L - 3) / 6));
      for (let k = 0; k < n; k++) {
        const w = (L * (k + 0.5)) / n, x = ax + ux * w + nx * 0.6, y = ay + uy * w + ny * 0.6;
        const nah = drin.filter((h) => Math.hypot(h.x - x, h.y - y) < h.r + weit);
        if (!nah.some((h) => polyDist(h.h, x, y) < weit) || nah.some((h) => pip(h.h, x, y) || polyDist(h.h, x, y) < 0.8)) continue;
        if (schon.some((p) => Math.hypot(p.x - x, p.y - y) < 5) || areas.some((q) => q !== ar && (pip(q.pts, x, y) || pip(q.pts, x - nx * 2, y - ny * 2)))) continue;
        if (!pip(ar.pts, x, y) || pip(ar.pts, x - nx * 4, y - ny * 4) || !sheltered(x - nx * 5, y - ny * 5)) continue;
        neu.push({ x, y, z: ar.top + 0.3, kind: 'poller' });
      }
    }
    points.push(...neu);
  }
  /** trifft ein Prüfpunkt eine schon vorhandene Box? Erst grob am Abstand der Mitten, dann genau */
  const boxNah = (probe: P[]) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of probe) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const weit = Math.hypot(boxL, boxW) + 1;
    return boxRects.some((r) => r[0][0] > x0 - weit && r[0][0] < x1 + weit && r[0][1] > y0 - weit && r[0][1] < y1 + weit && probe.some(([x, y]) => pip(r, x, y)));
  };
  pierLines.forEach((p, pi) => {
    // vom Land aus nach außen
    const d0 = Math.min(...D.land.map((l) => polyDist(l, ...p.line[0])));
    const d1 = Math.min(...D.land.map((l) => polyDist(l, ...p.line[p.line.length - 1])));
    const line = d1 < d0 ? [...p.line].reverse() : p.line;
    let slot = 0;
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, ay] = line[i], [bx, by] = line[i + 1];
      const L = Math.hypot(bx - ax, by - ay); if (L < boxW + 2) continue;
      const ux = (bx - ax) / L, uy = (by - ay) / L;
      for (const side of [1, -1]) {
        const nx = -uy * side, ny = ux * side;
        if (!sheltered((ax + bx) / 2 + nx * (p.w / 2 + boxL + 3), (ay + by) / 2 + ny * (p.w / 2 + boxL + 3))) { slot += Math.floor(L / boxW); continue; }
        for (let s = 3; s + boxW < L - 1; s += boxW, slot++) {
          const ex = ax + ux * (s + boxW / 2) + nx * p.w / 2, ey = ay + uy * (s + boxW / 2) + ny * p.w / 2;
          const cx = ex + nx * boxL / 2, cy = ey + ny * boxL / 2;
          const psi = Math.atan2(-ny, -nx); // Bug zum Steg
          const rect = orientedRect(cx, cy, psi, boxL - 0.4, boxW - 0.3);
          const pile: [P, P] = [
            [ex + nx * boxL + ux * boxW / 2, ey + ny * boxL + uy * boxW / 2],
            [ex + nx * boxL - ux * boxW / 2, ey + ny * boxL - uy * boxW / 2],
          ];
          // Prüffläche ohne den Streifen direkt am eigenen Steg
          // dicht abgetastet, damit auch schmale Molen nicht zwischen zwei Prüfpunkte fallen
          const probe: P[] = muring ? [] : [...pile];
          for (let a = 1.0; a <= boxL; a += 1.5) for (const b of [-0.45, 0, 0.45]) {
            probe.push([ex + nx * a + ux * b * boxW, ey + ny * a + uy * b * boxW]);
          }
          if (probe.some(([x, y]) => solidNear(x, y, 0.25) || inBerth(x, y))) continue;
          if (!muring && pile.some(([x, y]) => solidNear(x, y, 1.0))) continue;
          if (boxNah(probe)) continue;
          if (cfg.ohnePlaetze?.some((q) => cx > q.x0 && cx < q.x1 && cy > q.y0 && cy < q.y1)) continue;
          // Fahrwasser vor den Dalben frei halten (mindestens 14 m bis zu Land, Steg oder anderer Box)
          const fx = ex + nx * (boxL + 7), fy = ey + ny * (boxL + 7);
          if (solidNear(fx, fy, 6) || boxRects.some((r) => polyDist(r, fx, fy) < 6)) continue;
          boxRects.push(orientedRect(cx, cy, psi, boxL + 0.2, boxW));
          boxes.push({ cx, cy, psi, pierX: ex, pierY: ey, pile, slot, pier: pi, side, rect });
        }
      }
    }
  });
  // Ziel-Box: die nächste zur Vorgabe
  let target: Box | null = null;
  {
    let bd = Infinity;
    if (cfg.boxText) for (const b of boxes) { const d = Math.hypot(b.cx - cfg.box[0], b.cy - cfg.box[1]); if (d < bd) { bd = d; target = b; } }
  }
  // Dalben (doppelte zusammenfassen)
  if (!muring) for (const b of boxes) for (const [x, y] of b.pile) {
    if (piles.some((q) => Math.hypot(q.x - x, q.y - y) < 0.8)) continue;
    piles.push({ x, y });
    obstacles.push({ pts: orientedRect(x, y, 0, 0.4, 0.4), closed: true, kind: 'dalbe' });
    points.push({ x, y, z: 1.2, kind: 'dalbe' });
  }

  // Schleusenkammer: Poller auf beiden Mauern, alle 4 m
  if (cfg.schleuse) {
    const k = cfg.schleuse, c = Math.cos(k.psi), s = Math.sin(k.psi);
    for (let a = -k.l / 2 + 5; a <= k.l / 2 - 5; a += 4) for (const v of [-1, 1]) for (let q = 2; q < 14; q += 0.25) {
      const x = k.x + a * c - v * q * s, y = k.y + a * s + v * q * c;
      if (land.some((o) => punktIn(o.pts, x, y))) { points.push({ x: x - v * 0.5 * s, y: y + v * 0.5 * c, z: 1.6, kind: 'poller' }); break; }
    }
  }

  // ── Nachbarboote ────────────────────────────────────────────────────
  const fleet = ['contessa32', 'hr352', 'folkeboot', 'cruiser2005', 'motorkreuzer34', 'fellowship28', 'performance36', 'cruiser2022', 'vindo50ketch']
    .map((id) => findBoat(id, HARBOR_BOATS)!).filter((b) => b && b.id !== own.id);
  const neighbors: Neighbor[] = [];
  /** Flagge und Name: an jedem zweiten bis dritten Boot weht eine */
  const taufe = (i: number): Pick<Neighbor, 'flagge' | 'name'> => {
    if (!cfg.flaggen) return {};
    const f = cfg.flaggen[Math.floor(hash(i, 5) * cfg.flaggen.length)], [namen, orte] = TAUFE[f];
    return { name: [namen[Math.floor(hash(i, 6) * namen.length)], orte[Math.floor(hash(i, 7) * orte.length)]], ...(hash(i, 8) < 0.75 ? { flagge: f } : {}) };
  };
  boxes.forEach((b, i) => {
    if (b === target) return;
    const adjacent = target && b.pier === target.pier && b.side === target.side && Math.abs(b.slot - target.slot) === 1;
    if (!adjacent && hash(i, b.pier) > (muring ? 0.8 : 0.68)) return;
    const nb = fleet[Math.floor(hash(b.pier, i) * fleet.length)];
    if (nb.hull.beam > boxW - 0.5 || nb.hull.loa > boxL - 0.8) return;
    const off = 0.6 + nb.hull.loa / 2;
    neighbors.push({ boat: nb, x: b.pierX - Math.cos(b.psi) * off, y: b.pierY - Math.sin(b.psi) * off, psi: muring ? b.psi + Math.PI : b.psi, ...taufe(i) });
  });
  if (berth) {
    const nbs = [findBoat('hr352')!, findBoat('cruiser2005')!].map((b) => (b.id === own.id ? findBoat('contessa32')! : b));
    nbs.forEach((nb, k) => {
      const sgn = k === 0 ? -1 : 1;
      const along = sgn * (gap / 2 + nb.hull.loa / 2);
      const off = nb.hull.beam / 2 + 0.35;
      const x = quay!.foot[0] + quay!.d[0] * along + quay!.n[0] * off, y = quay!.foot[1] + quay!.d[1] * along + quay!.n[1] * off;
      const poly = boatPoly(nb, x, y, berth!.psi);
      if (poly.some(([px, py]) => solidNear(px, py, 0.1))) return;
      neighbors.push({ boat: nb, x, y, psi: k === 0 ? berth!.psi : berth!.psi + Math.PI, ...taufe(900 + k) });
    });
  }
  for (const [i, [x, y]] of (cfg.anker?.lieger ?? []).entries()) {
    const nb = fleet[Math.floor(hash(i, 41) * fleet.length)];
    neighbors.push({ boat: nb, x, y, psi: 0, anker: { x, y, kette: 18 + 10 * hash(i, 42) }, ...taufe(700 + i) });
  }
  for (const n of neighbors) {
    if (n.anker) legeInDenWind(n, 270);
    const poly = boatPoly(n.boat, n.x, n.y, n.psi);
    obstacles.push({ pts: poly, closed: true, kind: 'boot' });
    shelters.push({ ...bboxOf(poly), h: 1.6, pts: poly });
  }

  // ── Aufgaben ───────────────────────────────────────────────────────
  const start = initialState(cfg.start.x, cfg.start.y, rad(cfg.start.psiDeg));
  const vorn = cfg.startAufgabe ? initialState(cfg.startAufgabe.x, cfg.startAufgabe.y, rad(cfg.startAufgabe.psiDeg)) : start;
  const tasks = {} as Record<TaskId, Task>;
  const available: TaskId[] = [];
  const frei: Task = {
    id: 'frei', title: 'Freies Fahren',
    text: `Freies Fahren in ${cfg.name}. Die Umrisse von Kai, Molen und Stegen stammen aus OpenStreetMap, ${muring ? 'Muringplätze' : 'Boxen'} und Nachbarboote sind erzeugt.${cfg.hinweis ? ' ' + cfg.hinweis : ''}`,
    start, done: () => false, stop: false,
  };
  if (berth) {
    const b = berth;
    const c = Math.cos(b.psi), s = Math.sin(b.psi);
    const local = (st: ManeuverState) => [(st.x - b.x) * c + (st.y - b.y) * s, -(st.x - b.x) * s + (st.y - b.y) * c];
    tasks.laengsseits = {
      id: 'laengsseits', title: 'Längsseits an den Kai',
      text: `Leg ${cfg.quayText} längsseits an, in der Lücke zwischen zwei Booten (${gap.toFixed(1)} m). Die Crew steigt über, wenn die Bordwand nah genug am Kai ist. Fest bist du mit Vor- und Achterleine.`,
      needLines: [['vor-bb', 'vor-stb'], ['achter-bb', 'achter-stb']],
      start: cfg.startQuay ? initialState(cfg.startQuay.x, cfg.startQuay.y, rad(cfg.startQuay.psiDeg)) : vorn, zone: { x: b.x, y: b.y, l: gap, w: beam + 0.8, psi: b.psi },
      done: (st) => { const [u, v] = local(st); return Math.abs(u) < (gap - loa) / 2 + 0.3 && Math.abs(v) < 0.5 && Math.abs(Math.sin(st.psi - b.psi)) < 0.2; },
      stop: true,
    };
    // Ablegen: an derselben Stelle, Kai an der Seite, die zur Kante zeigt
    const portX = -s, portY = c; // Backbordrichtung bei Kurs psi
    const quaySide: 1 | -1 = portX * quay!.n[0] + portY * quay!.n[1] < 0 ? 1 : -1;
    const lines: LineId[] = [quaySide > 0 ? 'vor-bb' : 'vor-stb', quaySide > 0 ? 'achter-bb' : 'achter-stb', 'vorspring', 'achterspring'];
    tasks.ablegen = {
      id: 'ablegen', title: 'Ablegen vom Kai',
      text: `Du liegst ${cfg.quayText} längsseits zwischen zwei Booten, mit Vor- und Achterleine und beiden Springs auf Slip. Leg ab, ohne die Nachbarn zu berühren, und fahr mindestens 50 m vom Liegeplatz weg – mit der ganzen Crew an Bord.`,
      start: initialState(b.x, b.y, b.psi),
      startLines: lines.map((id) => ({ id, side: quaySide })),
      done: (st) => Math.hypot(st.x - b.x, st.y - b.y) > 50,
      stop: false,
    };
    available.push('laengsseits');
  }
  if (target) {
    const t = target;
    const c = Math.cos(t.psi), s = Math.sin(t.psi);
    // Grundgewicht der Muring 1,7 Bootslängen vor dem Steg wie im Übungshafen
    if (muring) points.push({ x: t.pierX - c * 1.7 * loa, y: t.pierY - s * 1.7 * loa, z: -2, kind: 'muring' });
    tasks.box = muring ? {
      id: 'box', title: 'Rückwärts an die Muring',
      text: `Fahr rückwärts an den freien Platz ${cfg.boxText} (${boxW.toFixed(1)} m breit, grün markiert). Dalben gibt es hier nicht: Erst die Achterleinen an den Steg, dann nimmt die Crew die Muringleine auf und holt sie am Bug dicht.`,
      needLines: [['achter-bb'], ['achter-stb'], ['muring']],
      start: vorn, zone: { x: t.cx, y: t.cy, l: loa + 0.8, w: boxW - 0.4, psi: t.psi },
      done: (st) => {
        const along = (st.x - t.pierX) * c + (st.y - t.pierY) * s, lat = -(st.x - t.cx) * s + (st.y - t.cy) * c, end = along + loa / 2;
        return Math.cos(st.psi - t.psi) < -0.985 && Math.abs(lat) < 0.7 && end > -1.8 && end < 0.1;
      },
      stop: true,
    } : {
      id: 'box', title: 'In die Box',
      text: `Fahr in die freie Box ${cfg.boxText} (${boxW.toFixed(1)} m breit, grün markiert), vorwärts oder rückwärts. Beim Durchfahren legt die Crew die Leinen über die Dalben, am Steg steigt sie mit der anderen Leine über.`,
      needLines: [['achter-bb'], ['achter-stb'], ['vor-bb', 'vor-stb']],
      start: vorn, zone: { x: t.cx, y: t.cy, l: loa + 0.8, w: boxW - 0.4, psi: t.psi },
      done: (st) => {
        const along = (st.x - t.pierX) * c + (st.y - t.pierY) * s;     // ≤ 0: Abstand der Mitte zum Steg
        const lat = -(st.x - t.cx) * s + (st.y - t.cy) * c;
        const k = Math.cos(st.psi - t.psi);
        if (Math.abs(k) < 0.985) return false;
        const end = along + loa / 2; // Bug bzw. Heck zum Steg
        return Math.abs(lat) < 0.6 && end > -1.4 && end < 0.1;
      },
      stop: true,
    };
    available.push('box');
  }
  if (berth) available.push('ablegen');
  if (cfg.anker) {
    const { platz: [x, y], r } = cfg.anker;
    tasks.ankern = {
      id: 'ankern', title: 'Ankern in der Bucht',
      text: `Anker ${cfg.anker.text} (grün markiert) zwischen den anderen Ankerliegern. Lauf gegen den Wind an, berg die Segel, stopp auf, lass den Anker fallen und steck mindestens das Vierfache der Wassertiefe an Kette. Dann belegen und langsam zurück einfahren. Halt Abstand: Dreht der Wind, schwojen alle um ihren Anker.`,
      needLines: [['anker']],
      start: vorn, zone: { x, y, l: 2 * r, w: 2 * r, psi: 0 },
      done: (st) => Math.hypot(st.x - x, st.y - y) < r + 15, stop: true,
    };
    available.push('ankern');
  }
  available.push('frei');
  tasks.frei = frei;
  for (const id of ['laengsseits', 'box', 'paeckchen', 'boje', 'ablegen', 'ankern'] as TaskId[]) if (!tasks[id]) tasks[id] = frei;

  // Laternen auf Stegen und am Kai: erfunden, etwa alle 24 m, die nächsten am Liegeplatz zuerst
  const laternen: P[] = [];
  {
    const orte: P[] = [];
    for (const p of pierLines) for (let i = 0; i + 1 < p.line.length; i++) {
      const [ax, ay] = p.line[i], [bx, by] = p.line[i + 1], L = Math.hypot(bx - ax, by - ay), q = p.w / 2 - 0.3;
      for (let s = 1; s < L; s += 4) orte.push([ax + ((bx - ax) * s - (by - ay) * q) / L, ay + ((by - ay) * s + (bx - ax) * q) / L]);
    }
    for (const p of points) if (p.kind === 'poller') orte.push([p.x, p.y]);
    const ziel = target ? [target.cx, target.cy] : cfg.box;
    const weit = ([x, y]: P) => Math.min(Math.hypot(x - ziel[0], y - ziel[1]), berth ? Math.hypot(x - berth.x, y - berth.y) : Infinity);
    for (const o of orte.map((p) => ({ p, d: weit(p) })).sort((a, b) => a.d - b.d)) {
      if (laternen.length >= 28) break;
      if (laternen.every(([x, y]) => Math.hypot(x - o.p[0], y - o.p[1]) > 24)) laternen.push(o.p);
    }
  }

  // Tiefenraster entpacken (dm → m)
  let depth: DepthGrid | undefined;
  if (D.depth) {
    const bin = atob(D.depth.dm);
    const m = new Float32Array(bin.length);
    for (let i = 0; i < bin.length; i++) m[i] = bin.charCodeAt(i) / 10;
    const { dm: _dm, ...rest } = D.depth;
    depth = { ...rest, m };
    // Landzellen mit der Tiefe der Wasser-Nachbarn füllen: das Land ist ohnehin Hindernis, und so
    // zieht die Interpolation an der Kaimauer die Tiefe nicht auf null (sonst säße jedes Boot am Kai auf)
    const { nx, ny } = depth;
    for (let pass = 0; pass < 3; pass++) {
      const src = m.slice();
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        if (src[k] > 0) continue;
        let sum = 0, c = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const ii = i + di, jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
          const v = src[jj * nx + ii];
          if (v > 0) { sum += v; c++; }
        }
        if (c) m[k] = sum / c;
      }
    }
    // Fahrwasser einprägen (mit 10 m Böschung)
    for (const f of cfg.fairways ?? []) {
      for (let j = 0; j < depth.ny; j++) for (let i = 0; i < depth.nx; i++) {
        const k = j * depth.nx + i;
        if (m[k] <= 0) continue;
        const x = depth.x0 + (i + 0.5) * depth.cell, y = depth.y0 + (j + 0.5) * depth.cell;
        let d = Infinity;
        for (let q = 0; q + 1 < f.line.length; q++) {
          const [ax, ay] = f.line[q], [bx, by] = f.line[q + 1];
          const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
          d = Math.min(d, Math.hypot(ax + t * dx - x, ay + t * dy - y));
        }
        const w = d <= f.w / 2 ? 1 : d >= f.w / 2 + 10 ? 0 : 1 - (d - f.w / 2) / 10;
        if (w > 0) m[k] = Math.max(m[k], f.depth * w + m[k] * (1 - w));
      }
    }
  }

  // Untiefen, die das Raster nicht kennt: flach in der Mitte, zum Rand hin auslaufend
  if (depth) for (const u of cfg.untiefen ?? []) for (let j = 0; j < depth.ny; j++) for (let i = 0; i < depth.nx; i++) {
    const k = j * depth.nx + i, d = Math.hypot(depth.x0 + (i + 0.5) * depth.cell - u.x, depth.y0 + (j + 0.5) * depth.cell - u.y) / u.r;
    if (d < 1 && depth.m[k] > 0) depth.m[k] = Math.min(depth.m[k], u.depth + (depth.m[k] - u.depth) * d * d);
  }

  return {
    id: cfg.id, name: cfg.name, tide: cfg.tide, ankerWind: cfg.anker ? 270 : undefined, schleuse: cfg.schleuse, klapp: cfg.klapp, stau: cfg.stau, motorStart: cfg.motorStart, stadt, hoehen, wahrzeichen: cfg.wahrzeichen, dunst: cfg.dunst, haeuser: cfg.ferienhaeuser ? undefined : BAUWEISE[cfg.land ?? 'DK'] && { ...BAUWEISE[cfg.land ?? 'DK']!, ...(cfg.geschosse ? { geschosse: cfg.geschosse } : {}), gemessen: cfg.gemessen }, attribution: D.attribution, available, molen: cfg.molen,
    areas, marks: D.marks, bounds: D.bounds, depth,
    // steht am Ort des Feuers ein Turm als Wahrzeichen, entfällt der eigene Träger
    feuer: D.feuer.map((f) => (cfg.wahrzeichen?.some((w) => Math.hypot(w.x - f.x, w.y - f.y) < 10) ? { ...f, turm: true } : f)), laternen,
    obstacles, neighbors, piles, buoys: [], points, land, shelters, buildings, umgebung: D.umgebung, blocks: [], tasks,
  };
}
