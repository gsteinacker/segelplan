import { sucheWeg, weitereBoote, type Belegung } from './belegung';
import { bahnPunkte } from './brueckenstau';
import type { BoatPreset } from '../model/types';
import { naheAn, punktIn } from '../model/umriss';
import BERGE from './berge.json';
import BRUECKEN from './bruecken.json';
import DACHFORM from './dachform.json';
import WINDRAEDER from './windraeder.json';
import SCHWIMMSTEGE from './schwimmstege.json';
import SEEHAFEN from './seehafen.json';
import { findBoat, HARBOR_BOATS } from '../model/boats';
import { initialState, type ManeuverState, type Obstacle } from '../physics/maneuver';
import type { Shelter } from '../physics/shelter';
import { type Seehafen, depthAt, felsAufgabe, felsHoehe, hoeheAt, imWahrzeichen, nachbarKlampen, promenadenPfaehle, type Haus, type Hausland, type HoehenGrid, type Area, type Ausleger, type DepthGrid, type Harbor, type LineId, type Neighbor, type Pile, type ShorePoint, type Task, type TaskId } from './harbor';
import { freiwasser } from './freiwasser';
import { pointIn } from './kai';
import type { Kartenlampen } from './lampen';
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
/** Bauerndörfer der Südsee: weiß gekalkt, Backstein und Fachwerkgelb, graubraunes Reet oder rote Ziegel (Zuordnung erfunden) */
const DORF_FARBEN: [string, string][] = [['#efebe0', '#6f604c'], ['#a3513a', '#3f3a38'], ['#f2f0ea', '#a33a2c'], ['#d9b866', '#6f604c'], ['#e6dfd0', '#5b4f40'], ['#9a4a36', '#8b2f24']];
const STEIN_HR = ['#e4dac2', '#d9ccb0', '#ead9b4', '#e2c795', '#d8c7a6', '#e8dfcb'];
/** Häuserblocks der Karte als Zeilen schmaler Häuser rund um den Hof. Echt ist die Außenkante; Breiten, Höhen und Farben sind erfunden, nach Fotos aus Faaborg */
function zeilenAusBloecken(bloecke: P[][], fachwerk: number, hr = false): NonNullable<Harbor['hauszeilen']> {
  // Dalmatien: heller Kalkstein und Ockerputz unter Tonziegeln, drei bis vier Geschosse, kein Backstein (nach Beschreibungen, Verteilung erfunden)
  if (hr) return bloecke.flatMap((p, k) => p.flatMap(([ax, ay], i) => {
    const [bx, by] = p[(i + 1) % p.length], l = Math.hypot(bx - ax, by - ay); if (l < 5.5) return [];
    const zahl = Math.max(1, Math.round(l / 9)), w = (n: number, q: number) => hash(k * 131 + i * 17 + n, q);
    return [{ von: [ax, ay] as P, bis: [bx, by] as P, tief: 8.5, haeuser: Array.from({ length: zahl }, (_, n) => ({ b: 7 + 4.5 * w(n, 3), h: 7.5 + 4 * w(n, 4), wand: STEIN_HR[Math.floor(w(n, 5) * STEIN_HR.length)], dach: ['#b87850', '#a9643f', '#c08a62'][Math.floor(w(n, 6) * 3)] })) }];
  }));
  const putz = ['#e6c77f', '#f1ece0', '#e0ae4e', '#e9b9a4', '#efe6d2', '#d98f6a', '#ddd6c4', '#f1ece0'], fach = ['#e0ae4e', '#d9803f', '#efe8d6', '#cf6f3c'], dach = ['#b4532f', '#a8432f', '#bb5c36', '#a94f33', '#b4532f', '#4a4b4d'];
  return bloecke.flatMap((p, k) => p.flatMap(([ax, ay], i) => {
    const [bx, by] = p[(i + 1) % p.length], l = Math.hypot(bx - ax, by - ay); if (l < 5.5) return [];
    const zahl = Math.max(1, Math.round(l / 9.5)), w = (n: number, q: number) => hash(k * 131 + i * 17 + n, q);
    return [{ von: [ax, ay] as P, bis: [bx, by] as P, tief: 8.5, haeuser: Array.from({ length: zahl }, (_, n) => {
      const f = w(n, 1) < fachwerk * 0.8, ziegel = !f && w(n, 2) < 0.2;
      return { b: 7.5 + 5 * w(n, 3), h: f ? 4.4 + 1.2 * w(n, 4) : 4.8 + 2.6 * w(n, 4), wand: ziegel ? '#a5513a' : f ? fach[Math.floor(w(n, 5) * fach.length)] : putz[Math.floor(w(n, 5) * putz.length)], dach: dach[Math.floor(w(n, 6) * dach.length)], ...(f ? { fach: true as const } : ziegel ? { ziegel: true as const } : {}), ...(w(n, 7) < 0.25 && l / zahl > 6 ? { zwerch: [[0.5, 2.8]] as [number, number][] } : {}) };
    }) }];
  }));
}

/** Große Einzelbauten mit Innenhof: je Außenkante ein durchgehender Flügel, der ganze Bau in einer Farbe. Umriss aus der Karte, Höhe (3 Geschosse) und Farbe erfunden */
function fluegelAusBauten(bauten: P[][], hr = false): NonNullable<Harbor['hauszeilen']> {
  return bauten.flatMap((p, k) => {
    const ziegel = !hr && hash(k, 31) < 0.6, wand = hr ? STEIN_HR[k % STEIN_HR.length] : ziegel ? '#a5513a' : ['#efe6d2', '#ddd6c4'][k % 2];
    return p.flatMap(([ax, ay], i) => {
      const [bx, by] = p[(i + 1) % p.length], l = Math.hypot(bx - ax, by - ay);
      return l < 5.5 ? [] : [{ von: [ax, ay] as P, bis: [bx, by] as P, tief: 11, haeuser: [{ b: l, h: 9, wand, dach: hr ? '#b87850' : '#a8432f', ...(ziegel ? { ziegel: true } : {}) }] }];
    });
  });
}

/** Bunte Badehütten nach Fotos aus Ærøskøbing: Holz in kräftigen Farben unter dunkler Pappe, Reet oder roten Dächern */
const BADEHUETTEN: [string, string][] = [['#b8322a', '#3f4244'], ['#e0b13a', '#55524c'], ['#2f5f9a', '#4a4b4d'], ['#eceae2', '#a8432f'], ['#b8322a', '#75654f'], ['#7fb0c4', '#4a4b4d'], ['#3f6f4c', '#3f4244'], ['#2b2a29', '#8d8a82']];
const BUILDING_COLORS: [string, string][] = [
  ['#e4c35a', '#8b2f24'], ['#b8452f', '#3f3a38'], ['#efe8d8', '#2f3a44'],
  ['#d97f3b', '#4a3b30'], ['#f2f0ea', '#a33a2c'], ['#8fa7b8', '#3b4650'],
];

/** Bauweise und übliche Geschosse je Land (Faustregel) */
const BAUWEISE: Record<string, { land: Hausland; geschosse: [number, number] } | undefined> = {
  DK: { land: 'dk', geschosse: [1, 2] }, NL: { land: 'nl', geschosse: [1, 2] }, HR: { land: 'hr', geschosse: [2, 3] }, DE: { land: 'de', geschosse: [1, 2] },
};
/** erfundene Bootsnamen und Heimathäfen je Flagge */
/** Höhe (m), die der Import einträgt, wenn die Karte keine nennt (rund 90 % der Häuser) */
const OHNE_HOEHE = 6.5;
/** Ohne Höhenangabe sagt die Grundfläche, was da steht (Faustregel, m²): bis 12 Verschlag, bis 30 Hütte oder Garage, bis 60 kleines Haus mit einem Geschoss, bis 140 Haus mit
 *  ausgebautem Dach, darüber zwei Geschosse. Häuser, die an andere stoßen, sind schmale Stadthäuser und behalten ihre Höhe. Mit landestypischer Bauweise (`stil`) kommen
 *  die Geschosse ab 60 m² aus src/view/haeuser.ts */
function hoeheNachGrundriss(alle: { pts: P[]; h: number }[], stil: boolean): (b: { pts: P[]; h: number }) => number {
  const ecken = new Map<string, P[][]>(), feld = (v: number) => Math.floor(v / 2);
  for (const b of alle) for (const [x, y] of b.pts) { const k = `${feld(x)},${feld(y)}`; (ecken.get(k) ?? ecken.set(k, []).get(k)!).push(b.pts); }
  return (b) => {
    if (b.h !== OHNE_HOEHE) return b.h;
    const f = Math.abs(b.pts.reduce((s, [ax, ay], i) => { const [bx, by] = b.pts[(i + 1) % b.pts.length]; return s + ax * by - bx * ay; }, 0)) / 2;
    if (f < 12) return 2.4;
    if (f < 30) return 2.8;
    if (f >= (stil ? 60 : 140)) return b.h;
    const stoesstAn = b.pts.some(([x, y]) => [-1, 0, 1].some((u) => [-1, 0, 1].some((v) => ecken.get(`${feld(x) + u},${feld(y) + v}`)?.some((q) => q !== b.pts && q.some(([a, c]) => Math.hypot(a - x, c - y) < 1.2)))));
    return stoesstAn ? b.h : f < 60 ? 3.6 : 5;
  };
}
const TAUFE: Record<Land, [string[], string[]]> = {
  AT: [['Sisi', 'Donauwelle', 'Edelweiss', 'Gspusi', 'Servus', 'Walzer', 'Jause'], ['Wien', 'Linz', 'Graz', 'Klagenfurt', 'Bregenz']],
  HR: [['Bura', 'Galeb', 'Maestral', 'Lanterna'], ['Pula', 'Rijeka', 'Zadar', 'Split']],
  IT: [['Stella Marina', 'Gabbiano', 'Allegra'], ['Trieste', 'Venezia', 'Monfalcone']],
  SI: [['Morska Zvezda', 'Burja'], ['Koper', 'Izola', 'Piran']],
  DE: [['Windspiel', 'Seestern'], ['München', 'Hamburg']],
  DK: [['Havfruen', 'Mågen', 'Svanen', 'Nordlys'], ['Svendborg', 'Aarhus', 'København', 'Marstal']],
  BE: [['Zeezot', 'Tijl', 'Manneken'], ['Nieuwpoort', 'Oostende', 'Zeebrugge']],
  NL: [['Zeemeeuw', 'Vrijheid', 'Noorderlicht'], ['Enkhuizen', 'Harlingen', 'Amsterdam']],
  SE: [['Sjöstjärnan', 'Måsen', 'Vindil', 'Kattegatt'], ['Göteborg', 'Stenungsund', 'Lysekil', 'Stockholm']],
};

const bboxOf = (pts: P[]) => {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { x0, x1, y0, y1 };
};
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

/** Nur Teiche an Land. Die Karte führt auch Hafenbecken und Kanäle als `natural=water`; als Teich gezeichnet lägen sie auf Landhöhe über dem befahrbaren Wasser, das Boot versänke darin.
 *  Auch was nur teilweise ins Hafenwasser ragt, entfällt; was außerhalb des Ausschnitts r liegt, zählt nicht mit */
export function teicheAnLand(teiche: P[][], land: P[][], r: { x0: number; y0: number; x1: number; y1: number }): P[][] {
  return teiche.filter((t) => {
    const xs = t.map((p) => p[0]), ys = t.map((p) => p[1]), x0 = Math.max(r.x0, Math.min(...xs)), y0 = Math.max(r.y0, Math.min(...ys)), bx = Math.min(r.x1, Math.max(...xs)) - x0, by = Math.min(r.y1, Math.max(...ys)) - y0; let drin = 0, nass = 0;
    if (bx <= 0 || by <= 0) return true;
    for (let j = 0; j < 20; j++) for (let i = 0; i < 20; i++) { const x = x0 + ((i + 0.5) / 20) * bx, y = y0 + ((j + 0.5) / 20) * by; if (!pointIn(t, x, y)) continue; drin++; if (!land.some((l) => pointIn(l, x, y))) nass++; }
    return nass <= drin * 0.04;
  });
}

/** Seehafen aus der Karte, bei `seehafenVon` auf den eigenen Nullpunkt umgerechnet */
function seehafenFuer(cfg: PlanConfig, o: { lat: number; lon: number }): Seehafen {
  const alle = SEEHAFEN as unknown as Record<string, Omit<Seehafen, 'schiffe'> & { origin?: { lat: number; lon: number } }>, q = alle[cfg.seehafenVon ?? cfg.id], schiffe = cfg.seeschiffe!;
  if (!cfg.seehafenVon) return { ...q, schiffe };
  const von = q.origin!, k = (lat: number) => Math.cos(rad(lat)) * 111320, dx = (von.lon - o.lon) * k(o.lat), dy = (von.lat - o.lat) * 110540, f = k(o.lat) / k(von.lat);
  const um = ([x, y]: P): P => [x * f + dx, y + dy];
  return { kaje: q.kaje.map(um), terminal: q.terminal.map(um), flaechen: q.flaechen.map((a) => a.map(um)), kraene: q.kraene.map(([x, y, h]) => [...um([x, y]), h]), hallen: q.hallen.map((a) => ({ ...a, pts: a.pts.map(um) })), schiffe, nah: true };
}

export function buildPlanHarbor(own: BoatPreset, cfg: PlanConfig, belegung: Belegung = 'normal'): Harbor {
  const holme: Ausleger[] = [], arme = !!cfg.ausleger;
  // offene Decks stehen in der Karte als Haus: hier sind sie Stege, so hoch wie der Kai
  const istDeck = (pts: P[]) => cfg.offenesDeck?.some(([x, y]) => pointIn(pts, x, y));
  const D = !cfg.offenesDeck && !cfg.floss ? cfg.data : { ...cfg.data, buildings: cfg.data.buildings.filter((b) => !istDeck(b.pts as P[])), stadt: cfg.data.stadt?.filter((b) => !istDeck(b.pts as P[])),
    piers: [...cfg.data.piers, ...cfg.data.buildings.filter((b) => istDeck(b.pts as P[])).map((b) => ({ pts: b.pts as P[], h: 1.3 })), ...(cfg.floss ?? []).map((pts) => ({ pts, h: 0.8 }))] };
  const loa = own.hull.loa, beam = own.hull.beam;
  const obstacles: Obstacle[] = [];
  const land: Obstacle[] = [];
  const areas: Area[] = [];
  const shelters: Shelter[] = [];
  const points: ShorePoint[] = [];
  const solids: P[][] = []; // alles Feste, für die Platzsuche

  const addSolid = (pts: P[], kind: Area['kind'], top: number, shelterH: number, holz?: true) => {
    const o: Obstacle = { pts, closed: true, kind: kind === 'steg' ? 'steg' : 'kai' };
    obstacles.push(o); land.push(o); solids.push(pts);
    areas.push({ kind, pts, top, ...(holz ? { holz } : {}) });
    if (shelterH > 0) shelters.push({ ...bboxOf(pts), h: shelterH, pts });
  };
  for (const pts of D.land) addSolid(pts, 'land', 1.3, 1.3);
  for (const m of D.moles) { addSolid(m.pts, 'mole', m.h, m.h, m.holz); if (cfg.prahm?.some(([x, y]) => pointIn(m.pts, x, y))) areas[areas.length - 1].prahm = true; }

  // Schwimmdocks samt Betondalben: fest, und sie halten den Wind ab
  for (const w of cfg.wahrzeichen ?? []) if (w.art === 'dock') {
    const psi = rad(w.psiDeg), teile = [orientedRect(w.x, w.y, psi, w.l, w.b)];
    if (w.dalbe) { const [u, v, r] = w.dalbe; teile.push(orientedRect(w.x + u * Math.cos(psi) - v * Math.sin(psi), w.y + u * Math.sin(psi) + v * Math.cos(psi), psi, 1.8 * r, 1.8 * r)); }
    for (const pts of teile) { obstacles.push({ pts, closed: true, kind: 'kai' }); solids.push(pts); }
    shelters.push({ ...bboxOf(teile[0]), h: w.h, pts: teile[0] });
  }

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
  // Zugänge zu Stegen, die sonst kein Land erreichen (scripts/import-bruecken.ts): ohne Klampen
  if (!cfg.ohneBruecken) for (const [ax, ay, bx, by, w] of (BRUECKEN as Record<string, number[][]>)[cfg.id] ?? []) addSolid(orientedRect((ax + bx) / 2, (ay + by) / 2, Math.atan2(by - ay, bx - ax), Math.hypot(bx - ax, by - ay), w), 'steg', 1, 0);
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
  if (D.hoehen && !cfg.eben) {
    const { m: tief, h: hoch, ...raster } = D.hoehen, bin = atob(tief), oben = hoch ? atob(hoch) : null, m = new Float32Array(bin.length);
    for (let i = 0; i < bin.length; i++) m[i] = (bin.charCodeAt(i) + (oben ? oben.charCodeAt(i) * 256 : 0)) / 4;
    hoehen = { ...raster, m };
  }
  const badehuette = (pts: P[]) => {
    const g = cfg.badehuetten; if (!g) return undefined;
    const x = pts.reduce((q, p) => q + p[0], 0) / pts.length, y = pts.reduce((q, p) => q + p[1], 0) / pts.length;
    if (x < g[0] || y < g[1] || x > g[2] || y > g[3] || Math.abs(pts.reduce((s, a, i) => { const c = pts[(i + 1) % pts.length]; return s + a[0] * c[1] - c[0] * a[1]; }, 0)) > 60) return undefined;
    const [wand, dach] = BADEHUETTEN[Math.abs(Math.round(x * 3 + y * 5)) % BADEHUETTEN.length];
    return { wand, dach, h: 2.7, zelt: undefined };
  };
  const geschaetzt = hoeheNachGrundriss([...D.buildings, ...(D.stadt ?? [])], !!BAUWEISE[cfg.land ?? 'DK']);
  // Ohne Höhenangabe ist ein Haus, das ganz im Wasser oder auf einem Steg steht, eine Hafenmeisterei, ein Kassenhäuschen oder Badehaus: ein Geschoss (Faustregel)
  const trockenes = [...D.land, ...D.moles.map((m) => m.pts)], trocken = (x: number, y: number) => trockenes.some((l) => pointIn(l as P[], x, y));
  const freistehend = (pts: P[]) => !trocken(pts.reduce((q, p) => q + p[0], 0) / pts.length, pts.reduce((q, p) => q + p[1], 0) / pts.length) && !pts.some(([x, y]) => trocken(x, y));
  const dachform = new Map(((DACHFORM as unknown as Record<string, number[][]>)[cfg.id] ?? []).map(([x, y, form]) => [`${x} ${y}`, form]));
  const haus = (b: { pts: P[]; h: number; c: number }): Haus => {
    const dach = dachform.size ? dachform.get(`${Math.round(b.pts.reduce((q, p) => q + p[0], 0) / b.pts.length)} ${Math.round(b.pts.reduce((q, p) => q + p[1], 0) / b.pts.length)}`) : undefined;
    b = { ...b, h: b.h === OHNE_HOEHE && freistehend(b.pts) ? Math.min(3.4, geschaetzt(b)) : geschaetzt(b) };
    const einzeln = badehuette(b.pts) ?? cfg.einzelhaus?.find((e) => e.teile?.includes(b.pts) || (e.r ? Math.hypot(b.pts.reduce((q, p) => q + p[0], 0) / b.pts.length - e.x, b.pts.reduce((q, p) => q + p[1], 0) / b.pts.length - e.y) < e.r : pointIn(b.pts, e.x, e.y)));
    const farben: [string, string][] = einzeln ? [[einzeln.wand, einzeln.dach]] : cfg.hausfarben ? cfg.hausfarben : cfg.ferienhaeuser === 'dorf' ? DORF_FARBEN : cfg.ferienhaeuser ? FERIENHAUS_FARBEN : BUILDING_COLORS, [color, roof] = farben[(b.c + (farben.length > 6 ? 6 * Math.floor(Math.abs(b.pts[0][0] * 7.3 + b.pts[0][1] * 3.1)) : 0)) % farben.length] /* die Karte zählt nur bis sechs; längere Paletten verteilt die Lage */, fels = felsHoehe(cfg.wahrzeichen, b.pts[0][0], b.pts[0][1]), boden = fels ?? 1.3 + Math.min(...b.pts.map(([x, y]) => hoeheAt(hoehen, x, y)));
    return { ...bboxOf(b.pts), pts: b.pts, ...(dach === undefined ? {} : { dach }), h: (einzeln ? einzeln.h : cfg.ferienhaeuser ? Math.min(b.h, cfg.ferienhaeuser === 'dorf' ? 5.5 : 4.2) : b.h) + boden, color, roof, ...(einzeln || cfg.hausfarben ? { fest: true as const } : {}), ...(einzeln?.zelt ? { zelt: true as const } : {}), ...(einzeln && 'halle' in einzeln && einzeln.halle !== undefined ? { halle: einzeln.halle } : {}), ...(hoehen || fels !== null ? { boden } : {}) };
  };
  // Pontons und Sockel im Wasser sind in der Karte auch „Häuser“: unter 2 m Höhe kein Haus zeichnen
  const imWasser = (p: P[]) => { const x = p.reduce((s, q) => s + q[0], 0) / p.length, y = p.reduce((s, q) => s + q[1], 0) / p.length; return !D.land.some((l) => pointIn(l as P[], x, y)); };
  const fluegel = (b: { pts: P[]; h: number; c: number }) => cfg.einzelhaus?.find((e) => e.teile && pointIn(b.pts, e.x, e.y))?.teile?.map((pts) => ({ ...b, pts })) ?? [b];
  // Wahrzeichen mit eigener Form ersetzen das Haus aus der Karte (nur in der Stadt, dort zählt das Haus nicht als Windschutz)
  const ersetzt = (p: P[]) => cfg.wahrzeichen?.some((w) => imWahrzeichen(w, p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length));
  const buildings = D.buildings.filter((b) => b.h >= 2 || !imWasser(b.pts)).flatMap(fluegel).map(haus), stadt = D.stadt?.filter((b) => !ersetzt(b.pts)).flatMap(fluegel).map(haus);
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
      // und nur an der Kante: Knickt der Kai ab, stünden sie sonst mitten auf dem Weg
      const amRand = (a: P[]) => a.some((p, i) => segDist(x, y, p, a[(i + 1) % a.length]).d < 1.5);
      if (areas.some((a) => (a.kind === 'steg') === q.top < 1.2 && pip(a.pts, x, y) && amRand(a.pts))) points.push({ x, y, z: q.top + 0.3, kind: 'poller' });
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
    // Kanten außer Reichweite trifft kein Strahl: vorab weglassen (1 m Reserve)
    const w = schutz + 1, nahe = edges.filter(([[ax, ay], [bx, by]]) => (ax > x - w || bx > x - w) && (ax < x + w || bx < x + w) && (ay > y - w || by > y - w) && (ay < y + w || by < y + w));
    for (let k = 0; k < 16 && hits < 11 && hits + 16 - k >= 11; k++) {
      const dx = Math.cos((k * Math.PI) / 8), dy = Math.sin((k * Math.PI) / 8);
      for (const [[ax, ay], [bx, by]] of nahe) {
        const ex = bx - ax, ey = by - ay, den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((ax - x) * ey - (ay - y) * ex) / den, u = ((ax - x) * dy - (ay - y) * dx) / den;
        if (t > 0 && t < schutz && u >= 0 && u <= 1) { hits++; break; }
      }
    }
    return hits >= 11;
  };
  // Promenade: Die Pfähle mit den weißen Köpfen (src/view/promenade.ts) sind die Poller, andere gibt es dort nicht. An der Adria bleiben die Poller
  if (cfg.promenade && cfg.land !== 'HR') {
    const pfaehle = promenadenPfaehle(cfg.promenade), top = areas.find((a) => a.kind === 'land')?.top ?? 1.3;
    for (let i = points.length - 1; i >= 0; i--) if (points[i].kind === 'poller' && pfaehle.some(([x, y]) => Math.hypot(points[i].x - x, points[i].y - y) < 5)) points.splice(i, 1);
    for (const [x, y] of pfaehle) points.push({ x, y, z: top + 0.7, kind: 'poller', pfahl: true });
  }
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
        neu.push({ x, y, z: ar.top + 0.3, kind: 'poller', kai: true });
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
  // Muringplätze am Stadtkai: die Kaikante wie ein Steg ohne Breite; auf der Landseite passt kein Boot
  const plaetze: { line: P[]; w: number; gasse?: number }[] = [...pierLines, ...[...cfg.muringkai ?? [], ...cfg.boxkai ?? []].map((k) => ({ line: k.line as P[], w: 0, gasse: k.gasse }))];
  plaetze.forEach((p, pi) => {
    // vom Land aus nach außen
    const d0 = Math.min(...D.land.map((l) => polyDist(l, ...p.line[0])));
    const d1 = Math.min(...D.land.map((l) => polyDist(l, ...p.line[p.line.length - 1])));
    const line = d1 < d0 ? [...p.line].reverse() : p.line;
    let slot = 0;
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, ay] = line[i], [bx, by] = line[i + 1];
      const L = Math.hypot(bx - ax, by - ay); if (L < boxW + 2) continue;
      if (cfg.ohneBoxen?.some(([x, y]) => segDist(x, y, line[i], line[i + 1]).d < 2)) { slot += 2 * Math.floor(L / boxW); continue; }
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
          if (p.w && cfg.laengs?.some((q) => cx > q.x0 && cx < q.x1 && cy > q.y0 && cy < q.y1)) continue;
          if (cfg.freihalten?.some((q) => pip(q, cx, cy))) continue;
          if (cfg.ohnePlaetze?.some((q) => cx > q.x0 && cx < q.x1 && cy > q.y0 && cy < q.y1)) continue;
          // Fahrwasser vor den Dalben frei halten (mindestens 14 m bis zu Land, Steg oder anderer Box)
          const halb = (p.gasse ?? 14) / 2, fx = ex + nx * (boxL + halb), fy = ey + ny * (boxL + halb);
          if (solidNear(fx, fy, halb - 1) || boxRects.some((r) => polyDist(r, fx, fy) < halb - 1)) continue;
          boxRects.push(orientedRect(cx, cy, psi, boxL + 0.2, boxW));
          // Poller für die Achterleinen, an der Mauer auf beiden Seiten des Platzes
          if (!p.w) for (const b of [-0.5, 0.5]) { const x = ex - nx * 0.6 + ux * b * boxW, y = ey - ny * 0.6 + uy * b * boxW; if (!points.some((q) => q.kind === 'poller' && Math.hypot(q.x - x, q.y - y) < 1.5)) points.push({ x, y, z: 1.6, kind: 'poller' }); }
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
  // Ausleger wie am Übungssteg: zwischen je zwei Plätzen einer, 62 % der Bootslänge, mindestens 5 m
  if (arme) for (const b of boxes) {
    const [ex, ey] = b.pile[b.slot % 2 ? 0 : 1], c = Math.cos(b.psi), s = Math.sin(b.psi), lang = Math.max(5, 0.62 * loa), von: P = [ex + c * boxL, ey + s * boxL], bis: P = [von[0] - c * lang, von[1] - s * lang];
    if (holme.some((h) => Math.hypot(h.bis[0] - bis[0], h.bis[1] - bis[1]) < 0.8)) continue;
    // an Stegecken ragte er sonst in einen Platz des anderen Stegs
    if (boxes.some((q) => (q.pier !== b.pier || q.side !== b.side || Math.abs(Math.sin(q.psi - b.psi)) > 0.1) && [0.2, 0.5, 0.8, 1].some((t) => pip(q.rect, von[0] + (bis[0] - von[0]) * t, von[1] + (bis[1] - von[1]) * t)))) continue;
    const pts = orientedRect((von[0] + bis[0]) / 2, (von[1] + bis[1]) / 2, b.psi, lang, 0.5);
    holme.push({ von, bis, b: 0.5 }); solids.push(pts);
    obstacles.push({ pts, closed: true, kind: 'steg', weich: true });
    points.push({ x: bis[0] + c * 0.25, y: bis[1] + s * 0.25, z: 0.75, kind: 'buegel' });
  }
  if (!muring && !arme) for (const b of boxes) for (const [x, y] of b.pile) {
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
  const fleet = ['contessa32', 'hr352', 'folkeboot', 'cruiser2005', 'motorkreuzer34', 'fellowship28', 'performance36', 'cruiser2022', 'vindo50ketch', ...(cfg.granit ? ['swede55', 'swede55'] : [])] // in den Schären auch der Schärenkreuzer, doppelt, damit er öfter liegt (in die Boxen passt er mit 16 m selten)
    .map((id) => findBoat(id, HARBOR_BOATS)!).filter((b) => b && b.id !== own.id);
  const neighbors: Neighbor[] = [];
  /** Flagge und Name: an jedem zweiten bis dritten Boot weht eine */
  const taufe = (i: number): Pick<Neighbor, 'flagge' | 'name'> => {
    if (!cfg.flaggen) return {};
    const f = cfg.flaggen[Math.floor(hash(i, 5) * cfg.flaggen.length)], [namen, orte] = TAUFE[f];
    return { name: [namen[Math.floor(hash(i, 6) * namen.length)], orte[Math.floor(hash(i, 7) * orte.length)]], ...(hash(i, 8) < 0.75 ? { flagge: f } : {}) };
  };
  // Boot, das der Skipper kennt: in der freien Box, die dem genannten Punkt am nächsten liegt, bei jeder Belegung
  const kennt = cfg.bekannt, kenntBoot = kennt && findBoat(kennt.boot);
  const abstand = (b: (typeof boxes)[number]) => (b === target || !kennt ? Infinity : Math.hypot(b.pierX - kennt.ort[0], b.pierY - kennt.ort[1]));
  const kenntBox = kenntBoot && kenntBoot.hull.beam <= boxW - 0.5 && kenntBoot.hull.loa <= boxL - 0.8 ? boxes.reduce((m, b, i) => (abstand(b) < abstand(boxes[m]) ? i : m), 0) : -1;
  boxes.forEach((b, i) => {
    if (i === kenntBox && abstand(b) < 15) {
      const off = 0.6 + kenntBoot!.hull.loa / 2;
      neighbors.push({ boat: kenntBoot!, x: b.pierX - Math.cos(b.psi) * off, y: b.pierY - Math.sin(b.psi) * off, psi: b.psi, name: kennt!.name, flagge: 'DE', bekannt: true });
      return;
    }
    if (b === target && belegung !== 'knallvoll') return;
    const adjacent = target && b.pier === target.pier && b.side === target.side && Math.abs(b.slot - target.slot) === 1;
    if (!adjacent && hash(i, b.pier) > (belegung === 'knallvoll' ? 1 : belegung === 'voll' ? 0.93 : muring ? 0.8 : 0.68)) return;
    // im vollen Hafen liegt in jeder Box ein Boot, das hineinpasst
    const passend = belegung === 'normal' ? fleet : fleet.filter((q) => q.hull.beam <= boxW - 0.5 && q.hull.loa <= boxL - 0.8);
    const nb = passend[Math.floor(hash(b.pier, i) * passend.length)]; if (!nb) return;
    if (nb.hull.beam > boxW - 0.5 || nb.hull.loa > boxL - 0.8) return;
    const off = 0.6 + nb.hull.loa / 2;
    neighbors.push({ boat: nb, x: b.pierX - Math.cos(b.psi) * off, y: b.pierY - Math.sin(b.psi) * off, psi: muring ? b.psi + Math.PI : b.psi, ...(muring ? { muring: true as const } : {}), ...taufe(i) });
  });
  const inBoxen = neighbors.length;
  // Umriss der festen Schiffe: vorn und achtern etwas schmaler
  const schiffsrumpf = (cfg.schiffe ?? []).map((s) => {
    const c = Math.cos((s.psiDeg * Math.PI) / 180), q = Math.sin((s.psiDeg * Math.PI) / 180), v = s.art === 'segler' ? 0.12 : 0.36;
    return [[-0.5, -0.36], [-0.35, -0.5], [0.25, -0.5], [0.5, -v], [0.5, v], [0.25, 0.5], [-0.35, 0.5], [-0.5, 0.36]].map(([a, b]): P => [s.x + c * a * s.l - q * b * s.b, s.y + q * a * s.l + c * b * s.b]);
  });
  if (berth) {
    const nbs = [findBoat('hr352')!, findBoat('cruiser2005')!].map((b) => (b.id === own.id ? findBoat('contessa32')! : b));
    nbs.forEach((nb, k) => {
      const sgn = k === 0 ? -1 : 1;
      const along = sgn * (gap / 2 + nb.hull.loa / 2);
      const off = nb.hull.beam / 2 + 0.35;
      const x = quay!.foot[0] + quay!.d[0] * along + quay!.n[0] * off, y = quay!.foot[1] + quay!.d[1] * along + quay!.n[1] * off;
      const psi = k === 0 ? berth!.psi : berth!.psi + Math.PI, poly = boatPoly(nb, x, y, psi);
      if (poly.some(([px, py]) => solidNear(px, py, 0.1))) return;
      // neben einem langen Boot rückt der Nachbar bis an das Schiff, das dort fest liegt: dann entfällt er
      if (schiffsrumpf.some((q) => poly.some(([px, py]) => pip(q, px, py)) || q.some(([px, py]) => pip(poly, px, py)))) return;
      if (holme.some(({ von, bis }) => [0.1, 0.35, 0.6, 0.85, 1].some((t) => pip(poly, von[0] + (bis[0] - von[0]) * t, von[1] + (bis[1] - von[1]) * t)))) return;
      neighbors.push({ boat: nb, x, y, psi, ...taufe(900 + k) });
    });
  }
  // Kai mit Promenade: Dort liegen Gastboote hintereinander, manche zu zweit; die Lücke der Aufgabe bleibt frei (Zahl und Lage erfunden)
  for (const [z, line] of (cfg.kaiboote ? cfg.promenade ?? [] : []).entries()) for (let i = 0; i + 1 < line.length; i++) {
    const [ax, ay] = line[i], L = Math.hypot(line[i + 1][0] - ax, line[i + 1][1] - ay), ux = (line[i + 1][0] - ax) / L, uy = (line[i + 1][1] - ay) / L, liegt = neighbors.slice(inBoxen).map((n) => boatPoly(n.boat, n.x, n.y, n.psi));
    let s = 3;
    for (let k = 0; k < 40; k++) {
      const nr = 2000 + z * 200 + i * 60 + k, nb = fleet[Math.floor(hash(nr, 51) * fleet.length)], l = nb.hull.loa; if (s + l > L - 3) break;
      const m = s + l / 2; s += l + 1.5 + 2.5 * hash(nr, 52);
      if (hash(nr, 53) < 0.1) continue;
      let ab = 0.35;
      for (const b of hash(nr, 54) < 0.4 ? [nb, fleet[Math.floor(hash(nr, 55) * fleet.length)]] : [nb]) {
        if (b.hull.loa > l + 0.5) break;
        const q = ab + b.hull.beam / 2, x = ax + ux * m - uy * q, y = ay + uy * m + ux * q, psi = Math.atan2(uy, ux) + (hash(nr, 56) < 0.6 ? Math.PI : 0), poly = boatPoly(b, x, y, psi);
        if ((berth && Math.hypot(x - berth.x, y - berth.y) < gap / 2 + l / 2 + 2) || poly.some(([px, py]) => solidNear(px, py, 0.1)) || liegt.some((o) => o.some(([px, py]) => pip(poly, px, py) || polyDist(poly, px, py) < 0.8) || poly.some(([px, py]) => pip(o, px, py)))) break;
        neighbors.push({ boat: b, x, y, psi, ...taufe(nr) }); ab += b.hull.beam + 0.3;
      }
    }
  }
  for (const [i, g] of (cfg.gastboote ?? []).entries()) {
    const b = findBoat(g.boot, HARBOR_BOATS);
    if (b && b.id !== own.id) neighbors.push({ boat: b, x: g.x, y: g.y, psi: (g.psiDeg * Math.PI) / 180, ...taufe(1900 + i) });
  }
  for (const [i, [x, y]] of (cfg.anker?.lieger ?? []).entries()) {
    const nb = fleet[Math.floor(hash(i, 41) * fleet.length)];
    neighbors.push({ boat: nb, x, y, psi: 0, anker: { x, y, kette: 18 + 10 * hash(i, 42) }, ...taufe(700 + i) });
  }
  // An Stegecken und neben der Kailücke lägen einzelne Boxenboote ineinander oder halb an Land: die entfallen
  {
    const amKai = neighbors.slice(inBoxen).filter((n) => !n.anker), liegt: P[][] = amKai.map((n) => boatPoly(n.boat, n.x, n.y, n.psi));
    const drin = (a: P[], b: P[]) => a.some(([x, y]) => pip(b, x, y)) || b.some(([x, y]) => pip(a, x, y));
    const bleibt = neighbors.slice(0, inBoxen).filter((n) => {
      const u = boatPoly(n.boat, n.x, n.y, n.psi);
      if (liegt.some((q) => Math.abs(q[0][0] - u[0][0]) < 40 && Math.abs(q[0][1] - u[0][1]) < 40 && drin(u, q)) || u.some(([x, y]) => areas.some((a) => pip(a.pts, x, y)))) return false;
      liegt.push(u); return true;
    });
    neighbors.splice(0, inBoxen, ...bleibt);
  }
  // Fähren und Segler halten auch den Wind ab
  (cfg.schiffe ?? []).forEach((s, i) => {
    const pts = schiffsrumpf[i];
    obstacles.push({ pts, closed: true, kind: 'boot' }); shelters.push({ ...bboxOf(pts), h: s.art === 'segler' ? 2.2 : s.art === 'dampfer' ? 4 : 7, pts });
  });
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
    const weg = r + 30;
    tasks.ankerauf = {
      id: 'ankerauf', title: 'Anker auf',
      text: `Drück beim Anker „auf“, dann holt die Crew die Kette ein. Fahr dabei langsam auf den Anker zu. Gib erst Gas, wenn er oben ist, und fahr aus der Bucht, ohne den anderen Booten zu nahe zu kommen.`,
      start: initialState(x, y, 0), vorAnker: { x, y, r }, done: (st) => Math.hypot(st.x - x, st.y - y) > weg, stop: false,
    };
    available.push('ankern', 'ankerauf');
  }
  // Felsstellen: von Hand eingetragen und vom Import gefunden (ohne Doppelte); die Aufgabe gilt der eingetragenen, sonst der besten
  const felsplaetze = [...(cfg.felsplatz ? [cfg.felsplatz] : []), ...(D.felsstellen ?? []).filter((f) => (!cfg.felsplatz || Math.hypot(f.x - cfg.felsplatz.x, f.y - cfg.felsplatz.y) > 40) && !neighbors.some((n) => Math.hypot(n.x - f.x, n.y - f.y) < 25 + n.boat.hull.loa / 2))]; // nicht, wo schon ein Boot liegt
  if (felsplaetze.length) {
    // Start vor der Stelle, auf sie zu: bis fünf Bootslängen, höchstens 30 m (so weit ist achteraus sicher Wasser)
    const { x, y, psiDeg } = felsplaetze[0], w = (psiDeg * Math.PI) / 180, ab = Math.min(5 * own.hull.loa, 30);
    tasks.fels = felsAufgabe(x, y, w, own.hull.loa, initialState(x - Math.cos(w) * ab, y - Math.sin(w) * ab, w));
    available.push('fels');
  }
  available.push('frei');
  tasks.frei = frei;
  for (const id of ['laengsseits', 'box', 'paeckchen', 'boje', 'ablegen', 'ankern', 'ankerauf', 'mob', 'quer', 'traube'] as TaskId[]) if (!tasks[id]) tasks[id] = frei;

  // Kailaternen: geschätzt, etwa alle 24 m, die nächsten am Liegeplatz zuerst; wo die Karte Laternen kennt, entfallen sie (lampen.ts).
  // Stege: Als Marina gilt ein Hafen mit Liegeplätzen und mindestens 240 m Steg (Faustregel). Dort leuchtet an jedem Steg etwa alle 14 m eine Stromsäule, höchstens 180;
  // einzelne Holzstege und Naturhäfen bleiben dunkel, außer die Karte nennt dort Licht.
  const laternen: P[] = [], stegleuchten: [number, number, number][] = [];
  {
    const laenge = (l: P[]) => l.slice(1).reduce((q, [x, y], i) => q + Math.hypot(x - l[i][0], y - l[i][1]), 0), marina = !!(cfg.boxText || cfg.quayText) && pierLines.reduce((q, p) => q + laenge(p.line), 0) >= 240;
    const ziel = target ? [target.cx, target.cy] : cfg.box;
    const weit = ([x, y]: number[]) => Math.min(Math.hypot(x - ziel[0], y - ziel[1]), berth ? Math.hypot(x - berth.x, y - berth.y) : Infinity);
    const stege = areas.filter((a) => a.kind === 'steg'), orte = points.filter((p) => p.kind === 'poller' && (marina || !stege.some((a) => pointIn(a.pts, p.x, p.y)))).map((p): P => [p.x, p.y]);
    for (const o of orte.map((p) => ({ p, d: weit(p) })).sort((a, b) => a.d - b.d)) {
      if (laternen.length >= 28) break;
      if (laternen.every(([x, y]) => Math.hypot(x - o.p[0], y - o.p[1]) > 24)) laternen.push(o.p);
    }
    if (marina) {
      const alle: { q: [number, number, number]; d: number }[] = [];
      for (const p of pierLines) {
        const l = laenge(p.line); if (l < 8) continue;
        const n = Math.max(1, Math.round(l / 14)); let s = l / n / 2, k = 0; const da: typeof alle = [];
        for (let i = 0; i + 1 < p.line.length; i++) {
          const [ax, ay] = p.line[i], [bx, by] = p.line[i + 1], L = Math.hypot(bx - ax, by - ay);
          for (; s < L; s += l / n, k++) { const q = (p.w / 2 - 0.25) * (k % 2 ? 1 : -1), o: [number, number, number] = [ax + ((bx - ax) * s - (by - ay) * q) / L, ay + ((by - ay) * s + (bx - ax) * q) / L, p.h]; da.push({ q: o, d: weit(o) }); }
          s -= L;
        }
        if (da.length) da[da.length >> 1].d -= 1e6; // eine an jedem Steg, der Rest nach Entfernung
        alle.push(...da);
      }
      stegleuchten.push(...alle.sort((a, b) => a.d - b.d).slice(0, 180).map((a) => a.q));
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

  if (arme && target) tasks.box = { ...tasks.box, title: 'In die Box mit Ausleger',
    text: `Fahr langsam in die freie Box ${cfg.boxText} (${boxW.toFixed(1)} m breit, grün markiert). An einer Seite liegt ein schmaler Ausleger, der niemanden trägt: Die Crew zieht die Leine vom Boot aus durch den Bügel an seiner Spitze. Fest bist du mit beiden Vorleinen und einer Leine am Ausleger.`,
    needLines: [['vor-bb'], ['vor-stb'], ['mittel-bb', 'achter-bb', 'achterspring', 'mittel-stb', 'achter-stb']] };
  // einzelne Schwimmstege laut Karte (scripts/import-schwimmstege.ts)
  for (const [x, y] of (SCHWIMMSTEGE as unknown as Record<string, P[]>)[cfg.id] ?? []) { const a = areas.find((q) => q.kind === 'steg' && pointIn(q.pts, x, y)); if (a) a.schwimmt = true; }
  const seehafen = cfg.seeschiffe && seehafenFuer(cfg, D.origin);
  // vor der Kaje: Schiffe längsseits als Hindernis, vorn spitz wie im Bild (view/seehafen.ts)
  if (seehafen && cfg.seehafenVon) for (const s of seehafen.schiffe) {
    const w = rad(s.psiDeg), c = Math.cos(w), n = Math.sin(w);
    const pts = ([[-0.5, -0.5], [0.33, -0.5], [0.44, -0.3], [0.5, 0], [0.44, 0.3], [0.33, 0.5], [-0.5, 0.5]] as P[]).map(([u, v]): P => [s.x + u * s.l * c - v * s.b * n, s.y + u * s.l * n + v * s.b * c]);
    if (s.x > D.bounds.x0 - s.l && s.x < D.bounds.x1 + s.l && s.y > D.bounds.y0 - s.l && s.y < D.bounds.y1 + s.l)
      { obstacles.push({ pts, closed: true, kind: 'boot' }); shelters.push({ ...bboxOf(pts), h: s.b * 0.6, pts }); } // Bordwand und Containerstapel nehmen den Wind weg, mittlere Höhe geschätzt
  }
  // Reicht der Vorrat von 30 m nicht für das Vierfache (kettenvorrat in crew.ts), steckt man alles
  if (cfg.anker && depth && (cfg.land ?? 'DK') !== 'HR' && 4 * depthAt(depth, ...cfg.anker.platz) > 32) tasks.ankern.text = tasks.ankern.text.replace('mindestens das Vierfache der Wassertiefe an Kette', 'alle 30 m Kette, mehr haben wir nicht');
  const hafen: Harbor = {
    id: cfg.id, name: cfg.name, verkehr: cfg.verkehr, nation: cfg.land ?? 'DK', tide: cfg.tide, schwimmstege: cfg.schwimmstege, platzLuftbild: !!cfg.ohneBoxen, seehafen, windraeder: cfg.windraeder ?? (WINDRAEDER as Record<string, number[][]>)[cfg.id]?.map(([x, y, nabe, rotor]) => ({ x, y, nabe, rotor })), ankerWind: cfg.anker ? 270 : undefined, schleuse: cfg.schleuse, klapp: cfg.klapp, promenade: cfg.promenade, gastro: cfg.gastro, abstellplatz: cfg.abstellplatz, parkflaeche: cfg.parkflaeche, fachwerk: cfg.fachwerk, schiffe: cfg.schiffe, pflaster: cfg.pflaster, hauszeilen: D.bloecke?.length || D.grossbauten?.length ? [...(cfg.hauszeilen ?? []), ...zeilenAusBloecken((D.bloecke ?? []).filter((b) => !ersetzt(b as P[])), cfg.fachwerk ?? 0, cfg.land === 'HR'), ...fluegelAusBauten(D.grossbauten ?? [], cfg.land === 'HR')] : cfg.hauszeilen, kuehe: cfg.kuehe, dichterWald: cfg.dichterWald, stau: cfg.stau, motorStart: cfg.motorStart, stadt, hoehen, wahrzeichen: cfg.wahrzeichen, putz: cfg.land === 'SE' ? 'stuelp' : cfg.ferienhaeuser === 'dorf', dunst: cfg.dunst, haeuser: cfg.ferienhaeuser ? undefined : BAUWEISE[cfg.land ?? 'DK'] && { ...BAUWEISE[cfg.land ?? 'DK']!, ...(cfg.geschosse ? { geschosse: cfg.geschosse } : {}), gemessen: cfg.gemessen }, attribution: D.attribution, available, molen: cfg.molen,
    wiesenAb: cfg.wiesenAb, kaimauer: cfg.kaimauer, grund: cfg.land === 'HR' ? 'karst' : cfg.ostsee || (cfg.land ?? 'DK') === 'DK' ? 'sund' : undefined,
    areas, marks: D.marks, bounds: D.bounds, depth,
    // steht am Ort des Feuers ein Turm als Wahrzeichen, entfällt der eigene Träger
    feuer: D.feuer.map((f) => { const w = cfg.wahrzeichen?.find((q) => Math.hypot(q.x - f.x, q.y - f.y) < 10); if (!w) return f;
      // Feuer in einem gemauerten Turm: außen an die Wand, sonst verdeckt der Turm das Licht
      const d = Math.hypot(f.x - w.x, f.y - w.y), k = w.art === 'schaft' && d > 0.1 && d < w.r ? (w.r + 0.3) / d : 1;
      return { ...f, x: w.x + (f.x - w.x) * k, y: w.y + (f.y - w.y) * k, turm: true, z: (w.art === 'gitterturm' && w.licht) || f.z };
    }), laternen, stegleuchten, kartenlampen: () => import('./laternen.json').then((m) => (m.default as Record<string, Kartenlampen>)[D.id]),
    ...(arme ? { ausleger: holme } : {}), obstacles, neighbors, piles, buoys: [], points, land, shelters, buildings, umgebung: D.umgebung && { ...D.umgebung, ...(cfg.flachdach ? { flach: [...D.umgebung.flach, ...cfg.flachdach] } : {}), ...(D.umgebung.teiche ? { teiche: teicheAnLand(D.umgebung.teiche, D.land, D.bounds).filter((t) => !neighbors.some((n) => pointIn(t, n.x, n.y))) } : {}) }, kueste: cfg.kueste, granit: cfg.granit, ...(felsplaetze.length ? { felsstellen: felsplaetze.map((f) => ({ x: f.x, y: f.y, r: 25, psiDeg: f.psiDeg })) } : {}), uferbaenke: cfg.uferbaenke, riva: cfg.riva, fern: D.fern, berge: ((BERGE as Record<string, Harbor['berge']>)[cfg.id] ?? (BERGE as Record<string, Harbor['berge']>)[D.id]), naturufer: cfg.naturufer, blocks: [], tasks,
  };
  if (belegung !== 'normal') fuelle(belegung);
  // „Mensch über Bord“ nur, wo draußen genug freies Wasser ist (Rückmeldung des Eigners). Die Übungsboje spielt den Menschen; geborgen meldet main.ts
  const frei3 = freiwasser({ bounds: D.bounds, obstacles, piles, start, nass: (x, y) => !depth || depthAt(depth, x, y) > own.hull.draft + 0.6 });
  if (frei3) {
    tasks.mob = {
      id: 'mob', title: 'Mensch über Bord',
      text: 'Du bist draußen, auf freiem Wasser. Sobald das Boot Fahrt hat, fällt eine Boje über Bord. Sie spielt den Menschen im Wasser. Wirf den Rettungsring, dreh um und halte neben ihr an, mit ausgekuppelter Maschine.',
      start: initialState(frei3.x, frei3.y, 0), freiwasser: frei3, done: () => false, stop: false,
    };
    available.splice(available.length - 1, 0, 'mob');
  }
  return hafen;

  /** Mehr Boote (Modell, siehe belegung.ts). In „knallvoll“ sind Kai und Boxen belegt; dafür gibt es andere Plätze: Päckchen, quer vor den Dalben, Traube am Stegkopf */
  function fuelle(stufe: 'voll' | 'knallvoll') {
    const voll = stufe === 'knallvoll', tiefe = (x: number, y: number) => (depth ? depthAt(depth, x, y) : 9), nass = (x: number, y: number) => tiefe(x, y) > own.hull.draft + 0.15;
    const eng = beam / 2 + 1.2, platz = beam / 2 + (voll ? 2 : 4), auf = flotteFuer();
    const wege: P[][] = [], reserviert: P[][] = [...boxRects];
    if (berth) reserviert.push(berth.rect);
    /** dicht abgetasteter Umriss */
    const probe = (pts: P[]) => pts.flatMap(([x, y], i) => { const [bx, by] = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(bx - x, by - y) / 1.2)); return Array.from({ length: n }, (_, k): P => [x + ((bx - x) * k) / n, y + ((by - y) * k) / n]); });
    /** Umschließende Rechtecke merken: jeder Umriss wird mit hunderten verglichen */
    const kaesten = new WeakMap<P[], ReturnType<typeof bboxOf>>(), kasten = (p: P[]) => { let k = kaesten.get(p); if (!k) kaesten.set(p, k = bboxOf(p)); return k; };
    const beruehrt = (a: P[], b: P[], luft: number) => { const A = kasten(a), B = kasten(b); return A.x0 < B.x1 + luft && A.x1 > B.x0 - luft && A.y0 < B.y1 + luft && A.y1 > B.y0 - luft && (a.some(([x, y]) => pip(b, x, y) || polyDist(b, x, y) < luft) || b.some(([x, y]) => pip(a, x, y))); };
    const boote = () => obstacles.filter((q) => q.kind === 'boot').map((q) => q.pts as P[]);
    let da = boote(), ausweich = false;
    /** Platz für einen Umriss? Nichts Festes, kein Boot, keine Dalbe, genug Wasser */
    const passt = (u: P[], tief: number) => {
      const s = probe(u), k = bboxOf(u);
      return s.every(([x, y]) => tiefe(x, y) > tief + 0.15 && !solidNear(x, y, 0.15)) && !da.some((q) => beruehrt(s, q, 0.15))
        && !piles.some((q) => q.x > k.x0 - 1 && q.x < k.x1 + 1 && q.y > k.y0 - 1 && q.y < k.y1 + 1 && (pip(u, q.x, q.y) || polyDist(u, q.x, q.y) < 0.3));
    };
    const start = cfg.startAufgabe ?? cfg.start, von: P = [start.x, start.y];
    const gehe = (ziel: P, ab: P = von) => {
      const raster = cfg.engstelle ? 1 : 2.5, suche = (h: Obstacle[]) => sucheWeg(h, ab, ziel, eng, nass, raster);
      let w = suche(obstacles);
      // Boxenboote verengen die Gasse (große Boxen für ein großes Boot, Veere): Weg ohne sie suchen, und wer darin liegt, entfällt
      if (!w) {
        const rumpf = new Map(neighbors.filter((n) => !n.anker && !n.bekannt).map((n) => [n, boatPoly(n.boat, n.x, n.y, n.psi)])), gleich = (a: P[], b: P[]) => a.length === b.length && a.every(([x, y], i) => x === b[i][0] && y === b[i][1]);
        const ohne = obstacles.filter((o) => o.kind !== 'boot' || ![...rumpf.values()].some((r) => gleich(r, o.pts as P[])));
        w = suche(ohne);
        if (w) for (const [n, r] of rumpf) if (w.some(([x, y]) => Math.hypot(x - n.x, y - n.y) < 15 && (pip(r, x, y) || polyDist(r, x, y) < eng + 0.4))) {
          neighbors.splice(neighbors.indexOf(n), 1);
          const o = obstacles.findIndex((q) => q.kind === 'boot' && gleich(r, q.pts as P[])), sh = shelters.findIndex((q) => q.pts === obstacles[o]?.pts);
          if (sh >= 0) shelters.splice(sh, 1);
          if (o >= 0) obstacles.splice(o, 1);
          da = da.filter((q) => !gleich(r, q));
        }
      }
      if (w) wege.push(w); return w;
    };
    const dazu = (n: Neighbor) => {
      const poly = boatPoly(n.boat, n.x, n.y, n.psi), ankernde = neighbors.filter((m) => m.anker), o = !ankernde.length ? -1 : obstacles.findIndex((q) => q.kind === 'boot' && ankernde.some((m) => Math.hypot(m.x - (q.pts[0][0] + q.pts[Math.floor(q.pts.length / 2)][0]) / 2, m.y - (q.pts[0][1] + q.pts[Math.floor(q.pts.length / 2)][1]) / 2) < m.boat.hull.loa / 2));
      const h: Obstacle = { pts: poly, closed: true, kind: 'boot' }, sh = { ...bboxOf(poly), h: 1.6, pts: poly };
      // Ankerlieger bleiben die letzten in beiden Listen (siehe schwojen)
      if (o < 0) { obstacles.push(h); shelters.push(sh); } else { const s = shelters.findIndex((q) => q.pts === obstacles[o].pts); shelters.splice(s < 0 ? shelters.length : s, 0, sh); obstacles.splice(o, 0, h); }
      neighbors.push(n); da.push(poly);
    };
    /** Aufgabe: an die Außenseite eines Nachbarn, n zeigt vom Nachbarn weg */
    const anNachbar = (id: 'paeckchen' | 'traube', wirt: Neighbor, n: P, wo: string, ab?: { x: number; y: number; psiDeg: number }): boolean => {
      const q = wirt.boat.hull.beam / 2 + 0.3 + beam / 2, z = { x: wirt.x + n[0] * q, y: wirt.y + n[1] * q, psi: wirt.psi }, u = boatPoly(own, z.x, z.y, z.psi);
      if (!passt(u, own.hull.draft)) return false;
      if (!gehe([z.x + n[0] * (beam / 2 + 5), z.y + n[1] * (beam / 2 + 5)], ab && [ab.x, ab.y])) return false;
      reserviert.push(orientedRect(z.x, z.y, z.psi, loa + 3, beam + 2));
      land.push({ pts: boatPoly(wirt.boat, wirt.x, wirt.y, wirt.psi), closed: true, kind: 'boot' });
      const c = Math.cos(wirt.psi), s = Math.sin(wirt.psi);
      for (const [dx, q] of nachbarKlampen(wirt.boat)) points.push({ x: wirt.x + c * dx + n[0] * q, y: wirt.y + s * dx + n[1] * q, z: wirt.boat.hull.freeboard, kind: 'klampe', dir: wirt.psi, boot: true });
      tasks[id] = {
        id, title: id === 'paeckchen' ? 'Ins Päckchen' : 'An die Traube am Stegkopf',
        text: `Alles belegt. ${wo} liegt ${wirt.boat.name}${wirt.name ? ` „${wirt.name[0]}“` : ''} außen: Leg dich längsseits daran (grün markiert). Die Crew steigt über und belegt an den Klampen des Nachbarn. Fest bist du mit Vor- und Achterleine und mindestens einer Spring. Boote und Platz sind erfunden.`,
        needLines: [['vor-bb', 'vor-stb'], ['achter-bb', 'achter-stb'], ['vorspring', 'achterspring']], anDalben: false,
        start: ab ? initialState(ab.x, ab.y, rad(ab.psiDeg)) : initialState(start.x, start.y, rad(start.psiDeg)), zone: { x: z.x, y: z.y, l: loa + 1, w: beam + 0.6, psi: z.psi },
        done: (st) => { const a = Math.cos(z.psi), b = Math.sin(z.psi), x = st.x - z.x, y = st.y - z.y; return Math.abs(x * a + y * b) < 3 && Math.abs(-x * b + y * a) < 0.6 && Math.abs(Math.sin(st.psi - z.psi)) < 0.2; },
        stop: true,
      };
      available.splice(available.length - 1, 0, id);
      return true;
    };

    if (voll) {
      for (const id of ['laengsseits', 'box', 'ablegen'] as TaskId[]) { const k = available.indexOf(id); if (k >= 0) available.splice(k, 1); tasks[id] = frei; }
      // Boxen voll: quer vor die Dalben, möglichst nah an der sonst freien Box
      if (target && !muring && !arme) {
        const t0 = target, reihe = (b: Box) => boxes.filter((q) => q.pier === b.pier && q.side === b.side && Math.hypot(q.pierX - b.pierX, q.pierY - b.pierY) < loa / 2 + 0.6);
        for (const b of [...boxes].sort((p, q) => Math.hypot(p.cx - t0.cx, p.cy - t0.cy) - Math.hypot(q.cx - t0.cx, q.cy - t0.cy)).slice(0, 60)) {
          if (reihe(b).length < 3) continue;
          const n: P = [-Math.cos(b.psi), -Math.sin(b.psi)], q = boxL + 0.55 + beam / 2;
          // Von Bug- und Heckklampe (rund 0,47 der Länge vor und hinter der Mitte) muss die Leine über einen Dalben reichen, Wurfweite 3 m (crew.ts), hier ab Bootsmitte gerechnet. Breite Boote
          // haben breite Boxen; liegt keiner nah genug, rückt der Platz um eine halbe Box längs der Reihe
          const reicht = (x: number, y: number) => [1, -1].every((v) => piles.some((d) => Math.hypot(d.x - x + n[1] * v * 0.47 * loa, d.y - y - n[0] * v * 0.47 * loa) < 3.05));
          const lagen = [0, 0.5, -0.5].map((v): P => [b.pierX + n[0] * q - n[1] * v * boxW, b.pierY + n[1] * q + n[0] * v * boxW]), [zx, zy] = lagen.find(([x, y]) => reicht(x, y)) ?? lagen[0];
          const z = { x: zx, y: zy, psi: b.psi + Math.PI / 2 };
          if (!passt(boatPoly(own, z.x, z.y, z.psi), own.hull.draft) || !gehe([z.x + n[0] * (beam / 2 + 5), z.y + n[1] * (beam / 2 + 5)])) continue;
          reserviert.push(orientedRect(z.x, z.y, z.psi, loa + 4, beam + 1));
          tasks.quer = {
            id: 'quer', title: 'Quer vor die Dalben',
            text: `Alle Boxen sind belegt. Leg dich außen quer vor die Dalben (grün markiert), längsseits an die Pfähle. Fest bist du mit Vor- und Achterleine an den Dalben. Die Boote in den Boxen dahinter kommen so nicht heraus: Frag vorher und bleib an Bord. Boote und Platz sind erfunden.`,
            needLines: [['vor-bb', 'vor-stb'], ['achter-bb', 'achter-stb']], anDalben: true,
            start: initialState(start.x, start.y, rad(start.psiDeg)), zone: { x: z.x, y: z.y, l: loa + 2, w: beam + 0.8, psi: z.psi },
            done: (st) => { const x = st.x - z.x, y = st.y - z.y, c = Math.cos(z.psi), s = Math.sin(z.psi); return Math.abs(x * c + y * s) < 2.5 && Math.abs(-x * s + y * c) < 0.7 && Math.abs(Math.sin(st.psi - z.psi)) < 0.2; },
            stop: true,
          };
          available.splice(available.length - 1, 0, 'quer');
          break;
        }
      }
      // Kailücke belegt: ins Päckchen
      if (berth && quay) {
        const b = auf.filter((q) => q.hull.loa < gap - 1.5).sort((p, q) => q.hull.beam * q.hull.loa - p.hull.beam * p.hull.loa)[0], n = quay.n;
        if (b) {
          const wirt: Neighbor = { boat: b, x: quay.foot[0] + n[0] * (b.hull.beam / 2 + 0.35), y: quay.foot[1] + n[1] * (b.hull.beam / 2 + 0.35), psi: berth.psi, ...taufe(950) };
          if (passt(boatPoly(b, wirt.x, wirt.y, wirt.psi), Math.min(b.hull.draft, 1.5))) { dazu(wirt); anNachbar('paeckchen', wirt, n, `An der Lücke ${cfg.quayText}`, cfg.startQuay); }
        }
      }
      ausweich = !cfg.anker && !available.includes('paeckchen') && !available.includes('quer');
    } else {
      if (target) gehe([target.pierX - Math.cos(target.psi) * (boxL + loa * 0.6), target.pierY - Math.sin(target.psi) * (boxL + loa * 0.6)]);
      if (berth && quay) gehe([berth.x + quay.n[0] * (beam + 4), berth.y + quay.n[1] * (beam + 4)], cfg.startQuay && [cfg.startQuay.x, cfg.startQuay.y]);
    }
    // vom Startpunkt des freien Fahrens hinein
    if (cfg.startAufgabe) sucheZu([cfg.start.x, cfg.start.y], von);
    // wer am Kai liegt, muss auch dort wegkommen; Schleuse, Klappbrücken und die Bahnen der Wartenden bleiben frei
    const sperren: { p: P; r: number }[] = [{ p: von, r: loa * 1.5 }, { p: [cfg.start.x, cfg.start.y], r: loa * 1.5 }, ...(cfg.klapp ?? []).map((k) => ({ p: [k.x, k.y] as P, r: 45 })), ...(cfg.anker ? [{ p: cfg.anker.platz as P, r: cfg.anker.r + 20 }] : [])];
    if (cfg.schleuse) for (let a = -cfg.schleuse.l / 2 - 60; a <= cfg.schleuse.l / 2 + 60; a += 10) sperren.push({ p: [cfg.schleuse.x + a * Math.cos(cfg.schleuse.psi), cfg.schleuse.y + a * Math.sin(cfg.schleuse.psi)], r: 16 });
    for (const w of wege) sperren.push({ p: w[w.length - 1], r: loa * 0.6 });
    for (const s of cfg.stau ?? []) { const b = Math.max(8, ...s.bahnen.flat().map((q) => Math.abs(q[1]))) + 6; for (let i = 0; i + 1 < s.linie.length; i++) { const [ax, ay] = s.linie[i], [bx, by] = s.linie[i + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 6); for (let k = 0; k <= n; k++) sperren.push({ p: [ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n], r: b }); } }
    const wegPunkte = wege.flat();
    const frei2 = (u: P[], tief: number) => {
      let dicht: P[];
      const k = bboxOf(u), nah = (x: number, y: number, r: number) => x > k.x0 - r && x < k.x1 + r && y > k.y0 - r && y < k.y1 + r && (pip(u, x, y) || polyDist(u, x, y) < r);
      if (sperren.some((s) => nah(s.p[0], s.p[1], s.r)) || wegPunkte.some(([x, y]) => nah(x, y, platz)) || (dicht = probe(u), reserviert.some((r) => beruehrt(dicht, r, 0)))) return false;
      if (cfg.freihalten?.some((q) => u.some(([x, y]) => pip(q, x, y)) || q.some(([x, y]) => pip(u, x, y)))) return false;
      if (cfg.ohnePlaetze?.some((q) => u.some(([x, y]) => x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1))) return false;
      if (!passt(u, Math.min(tief, 1.6))) return false;
      da.push(u); return true;
    };
    // Kanten zum Längsseitsliegen: im Schutz des Hafens, mit Pollern oder Klampen, höchstens 260 m von den Plätzen
    const mitte: P = target ? [target.cx, target.cy] : berth ? [berth.x, berth.y] : cfg.box, halt = points.filter((q) => q.kind === 'poller' || q.kind === 'klampe'), kanten: { a: P; b: P; n: P }[] = [];
    if (!cfg.anker) for (const ar of areas) ar.pts.forEach((a, i) => {
      const b = ar.pts[(i + 1) % ar.pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 8) return;
      const u: P = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; let n: P = [-u[1], u[0]]; if (pip(ar.pts, (a[0] + b[0]) / 2 + n[0] * 0.3, (a[1] + b[1]) / 2 + n[1] * 0.3)) n = [u[1], -u[0]];
      let s0 = -1;
      for (let s = 0; ; s = Math.min(L, s + 6)) {
        const x = a[0] + u[0] * s, y = a[1] + u[1] * s, ok = s < L && Math.hypot(x - mitte[0], y - mitte[1]) < 260 && halt.some((q) => Math.abs((q.x - x) * u[0] + (q.y - y) * u[1]) < 5 && Math.abs((q.x - x) * n[0] + (q.y - y) * n[1]) < 1.3) && sheltered(x + n[0] * 5, y + n[1] * 5);
        if (ok && s0 < 0) s0 = s;
        if (!ok && s0 >= 0) { if (s - s0 >= 8) kanten.push({ a: [a[0] + u[0] * s0, a[1] + u[1] * s0], b: [x, y], n }); s0 = -1; }
        if (s >= L) break;
      }
    });
    // weder Dalben noch Kailücke gehen: Päckchen an einer anderen Kante, die nächste zuerst
    if (ausweich) {
      const stellen = kanten.flatMap(({ a, b, n }) => {
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u: P = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], w = auf.find((q) => q.hull.loa < L && q.hull.loa > 7.5); if (!w) return [];
        const r: { w: BoatPreset; x: number; y: number; psi: number; n: P; d: number }[] = [], q = w.hull.beam / 2 + 0.35;
        for (let m = w.hull.loa / 2; m <= L - w.hull.loa / 2 + 0.01; m += 6) { const x = a[0] + u[0] * m + n[0] * q, y = a[1] + u[1] * m + n[1] * q; r.push({ w, x, y, psi: Math.atan2(u[1], u[0]), n, d: Math.hypot(x - mitte[0], y - mitte[1]) }); }
        return r;
      }).sort((p, q) => p.d - q.d);
      let suchen = 0;
      for (const { w, x, y, psi, n } of stellen) {
        const wirt: Neighbor = { boat: w, x, y, psi, ...taufe(951) }, u = boatPoly(w, x, y, psi), q = w.hull.beam / 2 + 0.3 + beam / 2;
        if (!passt(u, 1.2) || reserviert.some((r) => beruehrt(probe(u), r, 0)) || !passt(boatPoly(own, x + n[0] * q, y + n[1] * q, psi), own.hull.draft)) continue;
        if (++suchen > 12) break;
        if (!sucheWeg(obstacles, von, [x + n[0] * (q + beam / 2 + 5), y + n[1] * (q + beam / 2 + 5)], eng, nass, cfg.engstelle ? 1 : 2.5)) continue;
        const vorher = wege.length;
        dazu(wirt); if (anNachbar('paeckchen', wirt, n, 'An einer Kante in der Nähe')) { wegPunkte.push(...wege.slice(vorher).flat()); sperren.push({ p: [x + n[0] * 12, y + n[1] * 12], r: loa * 0.6 }); break; }
      }
    }
    const reihen = new Map<string, { n: P; u: P; mitten: P[] }>();
    // quer vor den Boxen liegt man an den Dalben; bei Auslegern gibt es keine
    if (!muring && !arme) for (const b of boxes) {
      const n: P = [-Math.cos(b.psi), -Math.sin(b.psi)], k = `${b.pier}/${b.side}/${b.psi.toFixed(2)}`, r = reihen.get(k);
      if (r) r.mitten.push([b.pierX, b.pierY]); else reihen.set(k, { n, u: [-n[1], n[0]], mitten: [[b.pierX, b.pierY]] });
    }
    const koepfe = cfg.anker ? [] : pierLines.flatMap((p) => {
      const l = p.line, e = [[l[0], l[1]], [l[l.length - 1], l[l.length - 2]]] as [P, P][];
      return e.flatMap(([a, b]) => { const L = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, u: P = [(a[0] - b[0]) / L, (a[1] - b[1]) / L]; return Math.hypot(a[0] - mitte[0], a[1] - mitte[1]) < 260 && !solidNear(a[0] + u[0] * 6, a[1] + u[1] * 6, 2) && sheltered(a[0] + u[0] * 6, a[1] + u[1] * 6) ? [{ p: a, u }] : []; });
    });
    kanten.sort((p, q) => Math.hypot((p.a[0] + p.b[0]) / 2 - mitte[0], (p.a[1] + p.b[1]) / 2 - mitte[1]) - Math.hypot((q.a[0] + q.b[0]) / 2 - mitte[0], (q.a[1] + q.b[1]) / 2 - mitte[1]));
    const neu = weitereBoote({ stufe, mehr: voll ? 200 : 90, own, flotte: auf, kanten, reihen: [...reihen.values()], boxL, boxW, koepfe, frei: frei2, umriss: boatPoly });
    da = boote();
    neu.forEach(({ art: _art, ...n }, i) => dazu({ ...n, ...taufe(1200 + i) }));
    if (voll && cfg.kanaele) fuelleKanaele(cfg.kanaele);
    // Traube am Stegkopf: an das äußerste Boot, das noch erreichbar ist
    if (voll) for (const k of koepfe.map((q) => ({ q, d: Math.hypot(q.p[0] - mitte[0], q.p[1] - mitte[1]) })).sort((a, b) => a.d - b.d).slice(0, 8).map((x) => x.q)) {
      const dort = neu.filter((n) => n.art === 'kopf' && Math.abs((n.x - k.p[0]) * -k.u[1] + (n.y - k.p[1]) * k.u[0]) < 0.5 && (n.x - k.p[0]) * k.u[0] + (n.y - k.p[1]) * k.u[1] > 0 && Math.hypot(n.x - k.p[0], n.y - k.p[1]) < 20);
      const { art: _a, ...letzter } = dort[dort.length - 1] ?? { art: 'kopf' as const }; const wirt = dort.length && neighbors.find((m) => 'x' in letzter && m.x === letzter.x && m.y === letzter.y);
      if (wirt && anNachbar('traube', wirt, k.u, dort.length > 1 ? `Am Stegkopf liegen schon ${dort.length} Boote nebeneinander. Dort` : 'Am Stegkopf')) break;
    }
    // Ankerbucht: mehr Lieger, mit so viel Abstand, dass alle frei schwojen
    if (cfg.anker) {
      const { platz: [px, py], r } = cfg.anker, luft = voll ? 34 : 46, orte: P[] = cfg.anker.lieger.map((q) => [q[0], q[1]] as P);
      const grenze = orte.length + (voll ? 16 : 7);
      for (let k = 1; k < 700 && orte.length < grenze; k++) {
        const w = k * 2.39996, d = r + 22 + 9 * Math.sqrt(k), x = px + Math.cos(w) * d, y = py + Math.sin(w) * d, kreis = 28 + 12;
        if (orte.some(([a, b]) => Math.hypot(a - x, b - y) < luft) || wegPunkte.some(([a, b]) => Math.hypot(a - x, b - y) < 14)) continue;
        let gut = !solidNear(x, y, kreis + 4);
        for (let a = 0; gut && a < 12; a++) for (const q of [0.5, 1]) if (tiefe(x + Math.cos(a * 0.5236) * kreis * q, y + Math.sin(a * 0.5236) * kreis * q) < 2.2) gut = false;
        if (!gut || Math.hypot(x - von[0], y - von[1]) < 60 || Math.hypot(x - cfg.start.x, y - cfg.start.y) < 60) continue;
        orte.push([x, y]);
        const n: Neighbor = { boat: fleet[Math.floor(hash(orte.length, 43) * fleet.length)], x, y, psi: 0, anker: { x, y, kette: 18 + 6 * hash(orte.length, 44) }, ...taufe(1700 + orte.length) };
        legeInDenWind(n, 270); const poly = boatPoly(n.boat, n.x, n.y, n.psi);
        neighbors.push(n); obstacles.push({ pts: poly, closed: true, kind: 'boot' }); shelters.push({ ...bboxOf(poly), h: 1.6, pts: poly });
      }
    }
    frei.text += voll ? ' Der Hafen ist voll, die Boote sind erfunden.' : ' Einzelne Plätze sind noch frei.';
    /**
     * Kanäle (ADR 0038): Boote an beiden Ufern, auch zu zweit nebeneinander, wo Poller oder Klampen sind und das Gegenufer 17 bis 100 m entfernt ist. Sie gehen
     * `ohnePlaetze` vor. Jede Seite belegt höchstens die halbe Breite ohne Fahrgasse, darum bleibt die Gasse frei. Bei Klappbrücken, an der
     * Schleuse und auf den Bahnen der Wartenden liegt niemand.
     */
    function fuelleKanaele(kanaele: P[][]) {
      const amKanal = (x: number, y: number) => kanaele.some((l) => l.some(([bx, by], i) => { if (!i) return false; const [ax, ay] = l[i - 1], dx = bx - ax, dy = by - ay, f = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(ax + f * dx - x, ay + f * dy - y) < 50; }));
      const GASSE = Math.max(10, beam + 6), HOECHSTENS = 160, poller = points.filter((q) => (q.kind === 'poller' || q.kind === 'klampe') && !q.boot);
      const tabu: { p: P; r: number }[] = [{ p: von, r: loa * 1.5 }, { p: [cfg.start.x, cfg.start.y], r: loa * 1.5 }, ...(cfg.klapp ?? []).map((k) => ({ p: [k.x, k.y] as P, r: 45 })), ...wege.map((w) => ({ p: w[w.length - 1], r: loa * 0.6 }))];
      if (cfg.schleuse) for (let a = -cfg.schleuse.l / 2 - 45; a <= cfg.schleuse.l / 2 + 45; a += 8) tabu.push({ p: [cfg.schleuse.x + a * Math.cos(cfg.schleuse.psi), cfg.schleuse.y + a * Math.sin(cfg.schleuse.psi)], r: 14 });
      for (const s of cfg.stau ?? []) for (const bahn of s.bahnen) for (const p of bahnPunkte(s.linie, bahn)) tabu.push({ p, r: 4.5 });
      for (const l of Object.values(cfg.schleuse?.aus ?? {})) for (let i = 0; i + 1 < l.length; i++) { const [ax, ay] = l[i], [bx, by] = l[i + 1], m = Math.ceil(Math.hypot(bx - ax, by - ay) / 3); for (let k = 0; k < m; k++) tabu.push({ p: [ax + ((bx - ax) * k) / m, ay + ((by - ay) * k) / m], r: 3 }); }
      const erlaubt = (u: P[]) => { let dicht: P[]; const k = bboxOf(u), nah = (x: number, y: number, r: number) => x > k.x0 - r && x < k.x1 + r && y > k.y0 - r && y < k.y1 + r && (pip(u, x, y) || polyDist(u, x, y) < r); return !tabu.some((q) => nah(q.p[0], q.p[1], q.r)) && !wegPunkte.some(([x, y]) => nah(x, y, platz)) && (dicht = probe(u), !reserviert.some((r) => beruehrt(dicht, r, 0))); };
      const ufer: { x: number; y: number; u: P; n: P; weit: number; d: number; i: number }[] = [];
      const bezug: P[] = [mitte, von, ...(cfg.klapp ?? []).map((k): P => [k.x, k.y]), ...(cfg.schleuse ? [[cfg.schleuse.x, cfg.schleuse.y] as P] : [])];
      let nr = 0;
      for (const ar of areas) if (ar.kind !== 'steg') {
        // am Ufer entlang, über Knicke hinweg: Das Boot liegt an der Sehne zwischen zwei Punkten im Abstand von 10 m
        const lang = [0]; ar.pts.forEach(([x, y], i) => { const [bx, by] = ar.pts[(i + 1) % ar.pts.length]; lang.push(lang[i] + Math.hypot(bx - x, by - y)); });
        const umfang = lang[ar.pts.length]; let e = 0;
        const bei = (t: number): P => { const q = ((t % umfang) + umfang) % umfang; if (q < lang[e]) e = 0; while (lang[e + 1] < q) e++; const [ax, ay] = ar.pts[e], [bx, by] = ar.pts[(e + 1) % ar.pts.length], f = (q - lang[e]) / (lang[e + 1] - lang[e] || 1); return [ax + (bx - ax) * f, ay + (by - ay) * f]; };
        for (let t = 5; t < umfang - 5;) {
          const [x, y] = bei(t), d = Math.min(...bezug.map((q) => Math.hypot(q[0] - x, q[1] - y)));
          if (d > 700 || !amKanal(x, y)) { t += 6; continue; }
          const a = bei(t - 5), b = bei(t + 5), L = Math.hypot(b[0] - a[0], b[1] - a[1]); nr++;
          if (L < 9.7) { t += 2; continue; } // Ecke
          const u: P = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; let n: P = [-u[1], u[0]]; if (pip(ar.pts, x + n[0] * 0.6, y + n[1] * 0.6)) n = [u[1], -u[0]];
          if (!poller.some((q) => Math.abs((q.x - x) * u[0] + (q.y - y) * u[1]) < 6 && Math.abs((q.x - x) * n[0] + (q.y - y) * n[1]) < 1.8)) { t += 3; continue; }
          // Breite bis zum Gegenufer, die engste Stelle über die Bootslänge
          let weit = Infinity;
          for (const v of [-5, 0, 5]) { let w = 1.5; while (w < 101 && !solidNear(x + u[0] * v + n[0] * w, y + u[1] * v + n[1] * w, 0.3)) w += 1; weit = Math.min(weit, w); }
          if (weit >= 17 && weit <= 100) { ufer.push({ x, y, u, n, weit, d, i: nr }); t += 11.7; } else t += 3;
        }
      }
      ufer.sort((p, q) => p.d - q.d);
      let zahl = 0;
      for (const { x, y, u, n, weit, i } of ufer) {
        if (zahl >= HOECHSTENS) break;
        if (hash(i, 71) < 0.08) continue;
        let ab = 0.35;
        for (let k = 0; k < 2; k++) {
          const f = auf.filter((b) => b.hull.loa <= 11.2 && ab + b.hull.beam <= (weit - GASSE) / 2); if (!f.length || (k && hash(i, 72) < 0.35)) break;
          const b = f[Math.floor(hash(i, 73 + k) * f.length)], m = ab + b.hull.beam / 2, px = x + n[0] * m, py = y + n[1] * m, psi = Math.atan2(u[1], u[0]) + (hash(i, 75 + k) < 0.5 ? 0 : Math.PI), um = boatPoly(b, px, py, psi);
          if (!passt(um, Math.min(b.hull.draft, 1.6)) || !erlaubt(um)) break;
          dazu({ boat: b, x: px, y: py, psi, ...taufe(2000 + zahl++) });
          ab += b.hull.beam + 0.3;
        }
      }
    }
    function sucheZu(ab: P, ziel: P) { const w = sucheWeg(obstacles, ab, ziel, eng, nass, 4); if (w) wege.push(w); }
  }
  function flotteFuer() { return fleet; }
}
