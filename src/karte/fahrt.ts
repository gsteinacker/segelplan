// Fahrkern für Törn und Szenario: Wegsuche, Anlage einer Fahrt (Start, Ziel, Wetter, Strom, Gezeiten, Boot) und die
// verdeckte Fahrt des Boots – mit der wahren (nicht gerundeten) Ablenkung, Abdrift und einem Strom, der von der
// Vorhersage abweicht. Dazu Wassertiefe und Echolot, Ausguck bei Tag, Nacht und Nebel, Beschickungs-Diagnose.
// Ohne DOM: Logbuch-Einträge und Sichtprüfung kommen über die Schnittstelle `Bord` von der Seite.

import { colAbbr, fmtLat, fmtLon, rhumb, type ChartData, type ChartMeta, type DepthGrid, type Mark, type Projection } from './chart';
import { ablAt, adiff, devCurve, fmtCourse, fmtSigned, fmtTime, holdAgainst, mgkFromMwk, mwFor, norm, variationIn } from './course';
import { DRAFT, markName, peilName, type Sym } from './lessons';
import { FAIRWAY_DEPTH, Fairways, flowAxis } from './revier';
import { revier, type Einstieg } from './reviere';
import { heightAt, isSummerTime, streamAt, windSetup } from '../physics/tide';

export type V = [number, number];

/** Häfen des Reviers; angesteuert wird jeweils ein Punkt vor der Einfahrt */
const HARBOURS = revier.harbours;
/** Raster für die Wegsuche: befahrbar ab einer Mindest-Kartentiefe mit rund 120 m Abstand zum Flachen.
 *  Betonnte Fahrwasser zählen als befahrbar (FAIRWAY_DEPTH). Engere Rinnen nur dicht an Start und Ziel (sonst nur, wenn es keinen anderen Weg gibt) – bei Häfen hinter schmalen Rinnen (Faaborg, Svendborg, Rudkøbing) im Umkreis `near`,
 *  dort kosten sie das Fünffache, damit der Weg sie meidet, wo es geht. */
const NARROW_COST = 5;
const CELL = 1.0;
export class Router {
  readonly nx: number; readonly ny: number; private ok: Uint8Array; private raw: Uint8Array;
  /** fair: betonnte Fahrwasser – dort gilt mindestens FAIRWAY_DEPTH, wie beim Fahren (chartDepth); nur ohne Gezeiten */
  constructor(private P: Projection, D: DepthGrid, bbox: [number, number, number, number], readonly minDepth: number, fair?: Fairways) {
    const [s0, , , e0] = bbox;
    this.nx = Math.ceil(P.x(e0) / CELL); this.ny = Math.ceil(P.y(s0) / CELL);
    const { nx, ny } = this;
    this.raw = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) this.raw[j * nx + i] = D.at(P.lon((i + 0.5) * CELL), P.lat((j + 0.5) * CELL)) >= minDepth ? 1 : 0;
    this.ok = this.raw.slice();
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (!this.raw[j * nx + i]) continue;
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
        if (di * di + dj * dj > 4) continue;
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny || !this.raw[jj * nx + ii]) this.ok[j * nx + i] = 0;
      }
    }
    // betonnte Fahrwasser: befahrbar und sicher, auch wenn das grobe Tiefenraster sie zu flach zeigt
    if (fair && minDepth <= FAIRWAY_DEPTH) for (const poly of fair.polygons) {
      const xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]);
      for (let j = Math.max(0, Math.floor(Math.min(...ys) / CELL)); j <= Math.min(ny - 1, Math.floor(Math.max(...ys) / CELL)); j++)
        for (let i = Math.max(0, Math.floor(Math.min(...xs) / CELL)); i <= Math.min(nx - 1, Math.floor(Math.max(...xs) / CELL)); i++) {
          const c: V = [(i + 0.5) * CELL, (j + 0.5) * CELL];
          if (inPoly(poly, c)) { this.raw[j * nx + i] = 1; this.ok[j * nx + i] = 1; }
        }
    }
  }
  /** kürzester sicherer Weg (A*), vereinfacht; null, wenn es keinen gibt. ra, rz: Umkreis (mm) um Start und Ziel, in dem enge Rinnen erlaubt sind */
  path(a: V, z: V, ra = 6 * CELL, rz = 6 * CELL): V[] | null {
    const { nx, ny } = this, cell = (q: V) => Math.min(ny - 1, Math.max(0, Math.floor(q[1] / CELL))) * nx + Math.min(nx - 1, Math.max(0, Math.floor(q[0] / CELL)));
    const A = cell(a), Z = cell(z), zi = Z % nx, zj = (Z / nx) | 0, ai = A % nx, aj = (A / nx) | 0;
    const N = nx * ny, g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    // Binärheap auf typisierten Arrays (f-Wert, Zelle)
    let hf = new Float32Array(1 << 14), hk = new Int32Array(1 << 14), hn = 0;
    const push = (f: number, k: number) => {
      if (hn === hf.length) { const f2 = new Float32Array(hn * 2), k2 = new Int32Array(hn * 2); f2.set(hf); k2.set(hk); hf = f2; hk = k2; }
      let i = hn++;
      while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hf[i] = hf[p]; hk[i] = hk[p]; i = p; }
      hf[i] = f; hk[i] = k;
    };
    const pop = () => {
      const top = hk[0], lf = hf[--hn], lk = hk[hn];
      let i = 0;
      for (;;) { const l = 2 * i + 1; if (l >= hn) break; const m = l + 1 < hn && hf[l + 1] < hf[l] ? l + 1 : l; if (hf[m] >= lf) break; hf[i] = hf[m]; hk[i] = hk[m]; i = m; }
      hf[i] = lf; hk[i] = lk;
      return top;
    };
    const SQ2 = Math.SQRT2, hdist = (i: number, j: number) => { const dx = Math.abs(i - zi), dy = Math.abs(j - zj); return Math.max(dx, dy) + (SQ2 - 1) * Math.min(dx, dy); };
    g[A] = 0; push(0, A);
    while (hn) {
      const c = pop();
      if (done[c]) continue;
      done[c] = 1;
      if (c === Z) break;
      const ci = c % nx, cj = (c / nx) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ii = ci + di, jj = cj + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const k = jj * nx + ii;
        if (done[k]) continue;
        if (!this.raw[k]) continue;
        if (!this.ok[k]) {
          const ea = Math.hypot(ii - ai, jj - aj) * CELL, ez = Math.hypot(ii - zi, jj - zj) * CELL;
          if (ea >= ra && ez >= rz) continue;
        }
        const ng = g[c] + (di && dj ? SQ2 : 1) * (this.ok[k] ? 1 : NARROW_COST);
        if (ng < g[k]) { g[k] = ng; from[k] = c; push(ng + hdist(ii, jj), k); }
      }
    }
    if (from[Z] < 0) return null;
    const pts: V[] = [];
    for (let c = Z; c >= 0; c = from[c]) pts.push([(c % nx + 0.5) * CELL, (((c / nx) | 0) + 0.5) * CELL]);
    pts.reverse(); pts[0] = a; pts[pts.length - 1] = z;
    // vereinfachen: Punkte weglassen, solange die Gerade sicher bleibt – in engen Rinnen nur auf dem gefundenen Weg und dicht daneben
    const corridor = new Set<number>();
    for (let c = Z; c >= 0; c = from[c]) if (!this.ok[c]) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) corridor.add(c + dj * nx + di);
    const clear = (p: V, q: V) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (CELL / 2)); for (let i = 1; i < n; i++) { const x: V = [p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n]; const k = cell(x); if (!(this.ok[k] || this.raw[k] && corridor.has(k))) return false; } return true; };
    const out: V[] = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !clear(pts[i], pts[j])) j--; out.push(pts[j]); i = j; }
    return out;
  }
}

function inPoly(poly: readonly V[], q: V): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > q[1]) !== (yj > q[1]) && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// ── Feuer bei Nacht ───────────────────────────────────────────────────
const COLOUR_DE: Record<string, string> = { W: 'weiß', R: 'rot', G: 'grün', Y: 'gelb', Bu: 'blau', Vi: 'violett', Or: 'orange' };
const CHAR_DE: Record<string, string> = { F: 'Festfeuer', Fl: 'Blitz', LFl: 'langer Blitz', Oc: 'unterbrochen', Iso: 'Gleichtakt', Q: 'Funkel', VQ: 'schnelles Funkel', Mo: 'Morse', Al: 'Wechsel' };
const inSector = (b: number, a: number, e: number) => (a <= e ? b >= a && b <= e : b >= a || b <= e);
/** Was man vom Feuer m aus der Peilung b (Boot → Feuer) in d sm sieht: Farbe und Kennung – oder null */
export function seenLight(m: Mark, b: number, d: number): { colour: string; text: string; range: number } | null {
  const l = m.light;
  if (!l) return null;
  const sectors = (l.sectors ?? []).filter((x) => x.start !== undefined && x.end !== undefined);
  let colour = (l.colour ?? 'white').split(';')[0], range = l.range;
  if (sectors.length) {
    const sc = sectors.find((x) => inSector(b, x.start!, x.end!));
    if (!sc) return null; // dunkler Bereich
    colour = (sc.colour ?? colour).split(';')[0];
    range = sc.range ?? range;
  }
  range ??= m.type === 'light_major' ? 15 : m.type.startsWith('buoy') ? 2 : 4;
  if (d > range) return null;
  const c = colAbbr(colour) || 'W';
  const char = l.char ?? 'F', grp = l.group ? `(${l.group})` : '';
  const text = `${COLOUR_DE[c] ?? colour}, ${CHAR_DE[char] ?? char}${grp}${l.period ? ` alle ${String(l.period).replace('.', ',')} s` : ''} – ${char}${grp}.${c}${l.period ? `.${String(l.period).replace('.', ',')}s` : ''}`;
  return { colour: c, text, range };
}

const BFT = [{ bft: 3, txt: 'schwach' }, { bft: 4, txt: 'mäßig' }, { bft: 5, txt: 'frisch' }];

/** Start- oder Zielpunkt: vor einem Hafen, ein Einstieg von See (see) oder ein frei gewählter Punkt im Wasser (eigen) */
export interface Point { p: V; name: string; harbour: string; see?: Einstieg; eigen?: boolean }
/** Meldung des Ausgucks als Standlinie: Objekt, rechtweisende Peilung vom Boot zum Objekt (gerundet), geschätzter Abstand (sm) */
export interface Sight { obj: V; rw: number; nm: number; label: string }
/** Diagnose eines angelegten Kurses gegen den eingetragenen Plan (rwK, KdW oder KüG aus der Karte) */
export interface Diag { plan: string; ok: boolean; text: string }
export type PlanKind = 'rwK' | 'KdW' | 'KueG';
export interface Entry { t: number; log: number; text: string; kind: 'start' | 'kurs' | 'peil' | 'ort' | 'tonne' | 'grund' | 'ziel' | 'info'; pos?: V; truth?: V; obj?: V; seen?: V[]; lines?: Sight[]; sym?: Sym; mgk?: number; blind?: boolean; diag?: Diag }
export type Ende = 'ziel' | 'grund' | 'rand' | 'ende';
export interface Trip {
  from: Point; to: Point; date: string; start: number; route: V[];
  wind: { from: number; bft: number; txt: string }; leeway: number; fdw: number;
  forecast: { set: number; rate: number }; current: { set: number; rate: number };
  t: number; log: number; pos: V; mgk: number | null;
  track: { t: number; p: V }[]; entries: Entry[];
  near: Map<Mark, { d: number; t: number; p: V; side: string; rw: number }>; passed: Set<Mark>;
  over: null | Ende;
  maxDev: number;
  night: boolean;
  /** Tiefgang, Wasserstand (Vorhersage und tatsächlich, m über Kartennull), Mindest-Kartentiefe der Route */
  boat: string; draft: number; levelFc: number; level: number; minDepth: number; ukcWarned: boolean;
  /** zuletzt vom Ausguck gemeldete Feuer (nachts) und alle bisher gesichteten */
  lights: { no: number; m: Mark; p: V; text: string }[]; sighted: Map<number, Mark>; lightNo: number;
  /** Nebel: Sichtweite (m); null bei klarer Sicht */
  fog: number | null;
  /** Rudergänger hält auf ein Objekt in Sicht zu (statt nach MgK); head: zuletzt anliegende wahre Kursrichtung.
   *  Mit line folgt er auf Sicht dem Tonnenstrich von line nach p: er hält den Weg über Grund auf der Linie (Szenario) */
  steer: { p: V; m: Mark | null; label: string; line?: V } | null; head: number;
  /** Echolot: Wassertiefe je Minute (die letzten 15) */
  sound: number[];
  /** Minuten nach Kompasskurs gesteuert (nur dafür gelten die Koppel-Hinweise der Nachbesprechung) */
  mgkMin: number;
  /** Gezeitenrevier: Mitternacht Bordzeit (ms UTC), Sommerzeit, Windstau (Vorhersage, tatsächlich, m) und Fehler der Stromvorhersage */
  tide: { day0: number; summer: boolean; setupFc: number; setup: number; rateErr: number; setErr: number } | null;
}
export type Sicht = 'tag' | 'nacht' | 'nebel';

/** Boote: Tiefgang und Fahrt durchs Wasser (unter Segeln und Maschine) */
export const BOATS = [
  { id: 'klein', name: 'Kleine Fahrtenyacht, 8 m', draft: 1.4, fdw: [4.5, 5, 5.5] },
  { id: 'mittel', name: 'Fahrtenyacht, 10 m', draft: DRAFT, fdw: [5, 5.5, 6] },
  { id: 'tief', name: 'Tiefgehende Yacht, 12 m', draft: 2.5, fdw: [6, 6.5, 7] },
] as const;
export type BoatId = (typeof BOATS)[number]['id'];

export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const rint = (a: number, b: number) => Math.floor(rnd(a, b + 1));
export const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
export const kn1 = (v: number) => v.toFixed(1).replace('.', ',');

/** Seekarte des Reviers, auf der gefahren wird */
export interface Umgebung {
  proj: Projection; meta: ChartMeta; data: ChartData; depth: DepthGrid;
  onLand(lon: number, lat: number): boolean;
}
/** Was die Seite für die Fahrt beisteuert: Logbuch-Einträge schreiben und prüfen, ob ein Objekt frei zu sehen ist */
export interface Bord {
  entry(kind: Entry['kind'], text: string, extra?: Partial<Entry>): void;
  /** ein schon geschriebener Eintrag wurde ergänzt (zusammengefasste Meldungen) – Zeile neu schreiben */
  amend(e: Entry): void;
  /** über der Kimm, nicht hinter Land, im Nebel nah genug (Rundumblick) */
  sees(pos: V, m: Mark): boolean;
}
/** Passierte Tonnen innerhalb so vieler Minuten nach der ersten Meldung kommen in dieselbe Meldung, höchstens so viele */
const TONNEN_MIN = 3, TONNEN_MAX = 6;
/** Ergebnis eines Zeitschritts: Ende der Fahrt, Grund des Anhaltens, Echolot-Alarm */
export interface Lauf { end: Ende | null; stop: string; alarm: boolean }

export class Fahrt {
  readonly year = new Date().getFullYear();
  private approaches: Point[] | null = null;
  private routers = new Map<number, Router>();
  private routes = new Map<string, V[] | null>();
  private fair: Fairways | null = null;

  constructor(private h: Umgebung) {}

  /** wahre Kursrichtung des Bugs (rw) */
  trueHead(T: Trip) { return T.steer ? T.head : norm((T.mgk ?? 0) + devCurve(T.mgk ?? 0) + variationIn(this.h.meta, this.year)); }
  /** Kompasskurs, den der Rudergänger bei der wahren Kursrichtung rw am Steuerkompass abliest */
  compassFor(rw: number) { const mw = norm(rw - variationIn(this.h.meta, this.year)); return Math.round(norm(mw - devCurve(norm(mw - devCurve(mw))))) % 360; }

  // ── Fahrt anlegen ──
  /** Ansteuerungspunkt je Hafen: nächster Punkt mit mindestens 5 m Wasser und 3,5 m im Umkreis von 0,2 sm */
  approachPoints(): Point[] {
    if (this.approaches) return this.approaches;
    const D = this.h.depth, P = this.h.proj;
    this.approaches = HARBOURS.flatMap((hb) => {
      const hp: V = [P.x(hb.lon), P.y(hb.lat)], mm = P.mmPerNm(hp[1]);
      const deep = (q: V) => D.at(P.lon(q[0]), P.lat(q[1]));
      // erst freies Wasser (5 m, 3,5 m im Umkreis von 0,2 sm), sonst in der Rinne (4 m, 3,5 m im Umkreis von 0,05 sm)
      // im Watt (Gezeitenrevier) zuletzt auch ein Priel, der bei Niedrigwasser fast trockenfällt – dort läuft man mit der Tide ein
      const tiers: [number, number[], number][] = [[5, [0.1, 0.2], 3.5], [4, [0.03, 0.05], 3.5], ...(revier.gezeiten ? [[1, [0.03], 0] as [number, number[], number]] : [])];
      for (const [d0, ring, rmin] of tiers) for (let r = 0.3; r <= (hb.near ?? 3); r += 0.1) for (let a = 0; a < 360; a += 10) {
        const q: V = [hp[0] + Math.sin((a * Math.PI) / 180) * r * mm, hp[1] - Math.cos((a * Math.PI) / 180) * r * mm];
        if (!(deep(q) >= d0)) continue;
        let clear = true;
        for (const rr of ring) for (let b = 0; b < 360 && clear; b += 30) if (!(deep([q[0] + Math.sin((b * Math.PI) / 180) * rr * mm, q[1] - Math.cos((b * Math.PI) / 180) * rr * mm]) >= rmin)) clear = false;
        if (clear) return [{ p: q, name: `Ansteuerungspunkt ${hb.name} (${fmtLat(P.lat(q[1]))}, ${fmtLon(P.lon(q[0]))})`, harbour: hb.name }];
      }
      return [];
    });
    // Einstiege von See: nächster Punkt mit mindestens 10 m Wasser; im Verkehrstrennungsgebiet auf der Mittellinie des Einbahnwegs
    for (const e of revier.einstiege ?? []) {
      let q: V = [P.x(e.lon), P.y(e.lat)];
      if (e.suedVtg !== undefined) {
        // Südgrenze des Verkehrstrennungsgebiets auf dieser Länge, davon den gewünschten Abstand nach Süden
        const lats: number[] = [];
        for (const t of this.h.data.tss ?? []) for (let i = 0; i < t.pts.length; i += 2) if (Math.abs(t.pts[i] - e.lon) < 0.15) lats.push(t.pts[i + 1]);
        if (lats.length) q = [P.x(e.lon), P.y(Math.min(...lats) - e.suedVtg / 60)];
      }
      const mm = P.mmPerNm(q[1]);
      search: for (let r = 0; r <= 5; r += 0.2) for (let a = 0; a < 360; a += 15) {
        const c: V = [q[0] + Math.sin((a * Math.PI) / 180) * r * mm, q[1] - Math.cos((a * Math.PI) / 180) * r * mm];
        if (D.at(P.lon(c[0]), P.lat(c[1])) >= 10 && (e.suedVtg === undefined || c[1] >= q[1])) { q = c; break search; }
      }
      this.approaches.push({ p: q, name: `${e.name} (${fmtLat(P.lat(q[1]))}, ${fmtLon(P.lon(q[0]))})`, harbour: e.name, see: e });
    }
    return this.approaches;
  }

  /** frei gewählter Punkt (Karten-mm) als Start oder Ziel: der nächste Ort im Umkreis von 1 sm mit genug Wasser
   *  (ohne Gezeiten 3 m Kartentiefe, im Gezeitenrevier 2 m unter SKN – dort fällt sonst zu viel trocken); null, wenn keiner */
  pointNear(q: V, label: string): Point | null {
    const P = this.h.proj, mm = P.mmPerNm(q[1]), need = revier.gezeiten ? 2 : 3;
    for (let r = 0; r <= 1; r += 0.05) for (let a = 0; a < 360; a += r ? 15 : 360) {
      const c: V = [q[0] + Math.sin((a * Math.PI) / 180) * r * mm, q[1] - Math.cos((a * Math.PI) / 180) * r * mm];
      if (this.chartDepth(c) >= need && !this.h.onLand(P.lon(c[0]), P.lat(c[1]))) {
        const pos = `${fmtLat(P.lat(c[1]))}, ${fmtLon(P.lon(c[0]))}`;
        return { p: c, name: `${label} (${pos})`, harbour: label, eigen: true };
      }
    }
    return null;
  }

  /** neue Fahrt zwischen zwei zufälligen Ansteuerungspunkten mit fahrbarer Route; ohne Logbuch-Einträge.
   *  from, to: feste Häfen (Szenario) – dann gilt die Törnlänge des Reviers nicht */
  create(boatId: BoatId, weather: Sicht, opts: { from?: string; to?: string; a?: Point; b?: Point } = {}): Trip {
    const P = this.h.proj, ap = this.approachPoints();
    const len = (r: V[]) => r.slice(1).reduce((s, q, i) => s + rhumb(P, r[i][0], r[i][1], q[0], q[1]).nm, 0);
    const boat = BOATS.find((b) => b.id === boatId)!, draft = boat.draft;
    // Wasserstand der westlichen Ostsee: Westwind drückt Wasser hinaus (niedrig), Ostwind hinein (hoch)
    let levelFc = pick([-0.6, -0.4, -0.3, -0.2, 0, 0, 0.2, 0.3, 0.5]);
    let chosen: { a: Point; b: Point; route: V[]; minDepth: number } | null = null;
    // Gezeitenrevier: die Route darf bei Kartennull flacher sein – dann ist die Tide einzuplanen (siehe Startzeit)
    for (const lv of revier.gezeiten ? [0, 1.5, 2.5].sort(() => Math.random() - 0.5) : [levelFc, 0, 0.3]) {
      const minDepth = revier.gezeiten ? Math.max(1, Math.ceil((draft + 1 - lv) * 2) / 2) : Math.max(3, Math.ceil((draft + 1 - lv) * 2) / 2);
      let R = this.routers.get(minDepth);
      if (!R) { R = new Router(P, this.h.depth, this.h.data.bbox, minDepth, revier.gezeiten ? undefined : this.fairways()); this.routers.set(minDepth, R); }
      // von See nach See ist kein Törn
      // frei gewählte Punkte (Szenario): nur dieses Paar; sonst alle Paare in zufälliger Reihenfolge (Törn)
      const pairs = opts.a && opts.b ? [{ a: opts.a, b: opts.b }] : ap.flatMap((a) => ap.filter((b) => b !== a && !(a.see && b.see)).map((b) => ({ a, b }))).sort(() => Math.random() - 0.5);
      for (const { a, b } of pairs) {
        if ((opts.from && a.harbour !== opts.from) || (opts.to && b.harbour !== opts.to)) continue;
        const key = a.eigen || b.eigen ? `${a.p.join(',')}>${b.p.join(',')}@${minDepth}` : `${a.harbour}>${b.harbour}@${minDepth}`;
        const near = (h: string) => { const n = HARBOURS.find((x) => x.name === h)?.near; return n ? n * 3 * P.mmPerNm(a.p[1]) : undefined; };
        // enge Stellen sonst nur nahe Start und Ziel; gibt es so keinen Weg, dürfen sie überall liegen (bleiben aber teuer) –
        // z. B. die Rinne östlich von Marstal auf dem Weg nach Rudkøbing
        if (!this.routes.has(key)) this.routes.set(key, R.path(a.p, b.p, near(a.harbour), near(b.harbour)) ?? R.path(a.p, b.p, Infinity, Infinity));
        const r = this.routes.get(key);
        if (r && ((opts.from && opts.to) || (opts.a && opts.b) || (len(r) >= revier.toernNm[0] && len(r) <= revier.toernNm[1]))) { chosen = { a, b, route: r, minDepth }; break; }
      }
      if (chosen) { if (!revier.gezeiten) levelFc = lv; break; }
    }
    if (!chosen) throw new Error('kein fahrbarer Törn');
    const { a, b, route, minDepth } = chosen;
    const level = Math.round((levelFc + rnd(-0.12, 0.12)) * 100) / 100;
    const w = pick(BFT), wind = { from: rint(0, 15) * 22.5, bft: w.bft, txt: w.txt };
    // Strom entlang des Fahrwassers in der Mitte der Strecke (Flut oder Ebbe), nicht quer über die Rinnen
    const axis = flowAxis(P, (lon, lat) => this.h.depth.at(lon, lat), route[Math.floor(route.length / 2)]);
    const forecast = { set: norm(Math.round((axis + pick([0, 180]) + rnd(-10, 10)) / 5) * 5), rate: pick([0.5, 0.5, 1, 1, 1.5]) };
    const current = { set: norm(forecast.set + rnd(-15, 15)), rate: Math.max(0.2, forecast.rate * rnd(0.6, 1.5)) };
    const night = weather === 'nacht';
    // Nebel: Sichtweite 150–400 m (Modell; bei unter 1000 m spricht der Seewetterbericht von Nebel)
    const fog = weather === 'nebel' ? rint(3, 8) * 50 : null;
    let start = night ? rint(21 * 4, 23 * 4) * 15 : rint(8 * 4, 10 * 4) * 15;
    let tide: Trip['tide'] = null, dateTxt = new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
    if (revier.gezeiten) {
      // Gezeitenrevier: ein Tag der Segelsaison (Mai bis September), Bordzeit MESZ; Windstau nach dem Wind (Modell)
      const y = new Date().getFullYear(), day = Date.UTC(y, 4, 1) + rint(0, 152) * 86400e3;
      const summer = isSummerTime(day + 12 * 3600e3), day0 = day - (summer ? 2 : 1) * 3600e3;
      const setupFc = Math.round(windSetup(wind.from, wind.bft) * 10) / 10;
      tide = { day0, summer, setupFc, setup: setupFc + rnd(-0.1, 0.1), rateErr: rnd(0.8, 1.2), setErr: rnd(-10, 10) };
      dateTxt = new Date(day).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
      // flache Route: so ablaufen, dass die Flachs rund um Hochwasser passiert werden – frühestens 2 h vor dem HW am Ziel …
      if (minDepth < draft + 1) {
        const lon = P.lon(b.p[0]), lat = P.lat(b.p[1]), dur = (len(route) / ((boat.fdw[0] + boat.fdw[2]) / 2)) * 60;
        let best = start, bh = -1;
        for (let m = (night ? 18 : 6) * 60; m <= (night ? 23 : 13) * 60; m += 15) { const h = heightAt(lon, lat, day0 + (m + dur) * 60e3); if (h > bh) { bh = h; best = m; } }
        start = Math.max(night ? start : 6 * 60, best - rint(4, 8) * 15);
      }
    }
    const T: Trip = {
      from: a, to: b, route, date: dateTxt, start,
      wind, leeway: w.bft + 1, fdw: pick([...boat.fdw]), forecast, current,
      t: start, log: Math.round(rnd(2, 40) * 10) / 10, pos: a.p, mgk: null,
      track: [{ t: start, p: a.p }], entries: [], near: new Map(), passed: new Set(), over: null, maxDev: 0,
      night, lights: [], sighted: new Map(), lightNo: 0,
      boat: boat.name, draft, levelFc, level, minDepth, ukcWarned: false,
      fog, steer: null, head: 0, sound: [], mgkMin: 0, tide,
    };
    T.sound.push(this.waterAt(T, a.p));
    return T;
  }

  // ── Wasser ──
  /** Kartentiefe am Ort; im betonnten Fahrwasser mindestens dessen Solltiefe (das Raster ist für schmale Rinnen zu grob) */
  chartDepth(p: V): number {
    const P = this.h.proj, d = this.h.depth.at(P.lon(p[0]), P.lat(p[1]));
    if (revier.gezeiten) return Number.isFinite(d) ? d : 0;   // Tiefen unter SKN, negativ = trockenfallend
    if (!(d >= FAIRWAY_DEPTH) && this.fairways().inside(p)) return FAIRWAY_DEPTH;
    return d > 0 ? d : 0;
  }
  private fairways(): Fairways { const P = this.h.proj; return (this.fair ??= new Fairways(this.h.data.marks, P, (q) => this.h.onLand(P.lon(q[0]), P.lat(q[1])))); }
  /** Wassertiefe am Ort (Kartentiefe + Wasserstand) */
  waterAt(T: Trip, p: V): number {
    if (!T.tide) return this.chartDepth(p) + T.level;
    const P = this.h.proj;
    return this.chartDepth(p) + heightAt(P.lon(p[0]), P.lat(p[1]), this.abs(T, T.t)) + T.tide.setup;
  }
  /** Zeitpunkt (ms UTC) zur Bordzeit t (min) */
  abs(T: Trip, t: number): number { return T.tide!.day0 + t * 60e3; }
  /** Strom am Ort: im Gezeitenrevier aus dem Modell (vorhergesagt) bzw. mit Abweichung (tatsächlich) */
  currentAt(T: Trip, p: V, t: number, real: boolean): { set: number; rate: number } {
    if (!T.tide) return real ? T.current : T.forecast;
    const P = this.h.proj, c = streamAt(P.lon(p[0]), P.lat(p[1]), this.abs(T, t));
    return real ? { set: norm(c.set + T.tide.setErr), rate: c.rate * T.tide.rateErr } : { set: Math.round(c.set / 5) * 5 % 360, rate: Math.round(c.rate * 10) / 10 };
  }

  // ── Steuern ──
  /** Abdrift (BW, ganze Grad, Wind von Backbord +) beim rwK – wie im Briefing: halber Wind = Angabe, hoch am Wind etwas mehr, vor dem Wind keine (Modell) */
  bwAt(T: Trip, rwk: number): number { const rel = adiff(T.wind.from, rwk); if (Math.abs(rel) >= 160) return 0; const lw = Math.round(T.leeway * Math.abs(Math.sin((rel * Math.PI) / 180)) * (Math.abs(rel) < 60 ? 1.3 : 1)); return rel < 0 ? lw : -lw; }
  /** Abdrift zum KdW: am KdW geschätzt, dann am daraus folgenden rwK nachgesehen (wie die Diagnose) */
  bwForKdw(T: Trip, kdw: number): number { const bw = this.bwAt(T, kdw); return this.bwAt(T, norm(kdw - bw)); }

  /** Beschickung prüfen: aus dem Plan den richtigen MgK rechnen (mit Vorhersage, nicht mit dem wahren Strom) und die typischen
   *  Einzelfehler durchspielen – Vorzeichen verdreht oder Beschickung vergessen. Der nächstliegende erklärt den angelegten MgK. */
  diagnose(T: Trip, mgk: number, plan: number, kind: PlanKind, at: { p: V; t: number } = { p: T.pos, t: T.t }): Diag {
    const mw = mwFor(this.h.meta, this.year);
    const name = { rwK: 'rwK', KdW: 'KdW', KueG: 'KüG' }[kind], planTxt = `${name} ${fmtCourse(plan)} aus der Karte`;
    // Abdrift wie im Briefing: halber Wind = Angabe, hoch am Wind etwas mehr, vor dem Wind keine (Modell des Törns)
    const bwAt = (rwk: number) => this.bwAt(T, rwk);
    type Err = 'ok' | 'bs0' | 'bw0' | 'bw-' | 'mw0' | 'mw-' | 'abl0' | 'abl-';
    const chain = (e: Err) => {
      let kdw = plan;
      if (kind === 'KueG' && e !== 'bs0') kdw = holdAgainst(plan, T.fdw, this.currentAt(T, at.p, at.t, false))?.kdw ?? plan;
      let rwk = kdw;
      if (kind !== 'rwK') { let bw = bwAt(kdw); bw = bwAt(norm(kdw - bw)); rwk = e === 'bw0' ? kdw : norm(e === 'bw-' ? kdw + bw : kdw - bw); }
      const mwk = e === 'mw0' ? rwk : norm(e === 'mw-' ? rwk + mw : rwk - mw);
      if (e === 'abl0') return mwk;
      if (e === 'abl-') return norm(mwk + ablAt(mwk));
      return mgkFromMwk(mwk).mgk;
    };
    const errs: Err[] = ['ok', 'abl-', 'abl0', 'mw-', 'mw0', ...(kind !== 'rwK' ? ['bw-', 'bw0'] as Err[] : []), ...(kind === 'KueG' ? ['bs0'] as Err[] : [])];
    const right = chain('ok'), cands = errs.map((e) => ({ e, v: chain(e), d: Math.abs(adiff(mgk, chain(e))) }))
      .filter((c) => c.e === 'ok' || Math.abs(adiff(c.v, right)) >= 2);   // fällt ein Fehler nicht ins Gewicht, zählt er nicht
    // Toleranz: Rundung, Abdrift nur ungefähr bekannt, Stromdreieck gezeichnet
    const tol = kind === 'rwK' ? 3 : 5, okD = cands[0].d;
    const best = okD <= tol ? cands[0] : cands.reduce((a, c) => (c.d < a.d ? c : a));
    const ref = `Richtig wäre etwa MgK ${fmtCourse(right)}.`;
    if (best.e === 'ok' && best.d <= tol) return { plan: planTxt, ok: true, text: `MgK ${fmtCourse(mgk)} aus ${planTxt}: richtig beschickt.` };
    const why: Record<Err, string> = {
      ok: '', bs0: 'Strom nicht vorgehalten – der KüG ist kein KdW; erst im Stromdreieck den KdW zeichnen',
      bw0: 'Abdrift vergessen', 'bw-': `Abdrift mit falschem Vorzeichen – Wind von ${adiff(T.wind.from, plan) < 0 ? 'Backbord' : 'Steuerbord'}, von der Karte zum Kompass wird BW subtrahiert`,
      mw0: `Missweisung vergessen (${fmtSigned(mw)})`, 'mw-': `Missweisung mit falschem Vorzeichen – von der Karte zum Kompass wird Mw (${fmtSigned(mw)}) subtrahiert`,
      abl0: 'Ablenkung vergessen (Ablenkungstabelle)', 'abl-': 'Ablenkung mit falschem Vorzeichen – von der Karte zum Kompass wird Abl subtrahiert',
    };
    // Sind etwa Missweisung und Ablenkung gleich groß, führen mehrere Fehler fast zum selben Kurs (1,5°: die Tabelle der Ablenkung springt um ganze Grad): dann alle nennen, statt einen zu behaupten
    const auch = cands.filter((c) => c.e !== 'ok' && c !== best && c.d <= best.d + 1.5).sort((x, y) => x.d - y.d);
    if (best.e !== 'ok' && best.d <= tol - 2) return { plan: planTxt, ok: false, text: `MgK ${fmtCourse(mgk)} aus ${planTxt}: ${why[best.e]}.${auch.length ? ` Ebenso möglich: ${auch.map((c) => why[c.e]).join('; ')}.` : ''} ${ref}` };
    return { plan: planTxt, ok: false, text: `MgK ${fmtCourse(mgk)} aus ${planTxt}: passt nicht – ${Math.round(Math.abs(adiff(mgk, right)))}° daneben, kein einzelner typischer Fehler erkennbar. ${ref} Schema Schritt für Schritt prüfen.` };
  }

  /** Auf Sicht dem Tonnenstrich folgen: Kurs über Grund auf einen Punkt 0,1 sm voraus auf der Linie a→b, gegen den wahren
   *  Strom vorgehalten und mit der Abdrift beschickt – der Rudergänger sieht die Tonnen und korrigiert laufend (Modell) */
  private holdLine(T: Trip, a: V, b: V, cur: { set: number; rate: number }): number {
    const P = this.h.proj, mm = P.mmPerNm(T.pos[1]);
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    const u = ((T.pos[0] - a[0]) * dx + (T.pos[1] - a[1]) * dy) / L + 0.1 * mm;
    const aim: V = u >= L ? b : [a[0] + (dx * Math.max(0, u)) / L, a[1] + (dy * Math.max(0, u)) / L];
    const kueg = rhumb(P, T.pos[0], T.pos[1], aim[0], aim[1]).course;
    const kdw = holdAgainst(kueg, T.fdw, cur)?.kdw ?? kueg;
    let head = kdw;
    for (let k = 0; k < 3; k++) { const rel = adiff(T.wind.from, head), lw = Math.abs(rel) < 160 ? T.leeway * Math.abs(Math.sin((rel * Math.PI) / 180)) * (Math.abs(rel) < 60 ? 1.3 : 1) : 0; head = norm(kdw - (rel < 0 ? lw : -lw)); }
    return head;
  }

  /** Zuhalten beenden: der zuletzt anliegende Kompasskurs bleibt stehen; liefert die Meldung für die Wache */
  release(T: Trip, why: string, io: Bord): string {
    T.mgk = this.compassFor(T.head);
    io.entry('kurs', `${T.steer!.label} ${why} – weiter mit MgK ${fmtCourse(T.mgk)}`);
    const lbl = T.steer!.label;
    T.steer = null;
    return `${lbl[0].toUpperCase()}${lbl.slice(1)} ${why}: weiter mit MgK ${fmtCourse(T.mgk)}. Neuen Kurs anlegen oder auf das nächste Objekt zuhalten.`;
  }

  /** ist das Objekt vom Boot aus zu sehen (Nebel, Kimm, Land davor; nachts nur ein Feuer im eigenen Sektor)? */
  inSight(T: Trip, m: Mark, brg: number, nm: number, io: Bord) {
    if (T.night && !seenLight(m, brg, nm)) return false;
    return io.sees(T.pos, m);
  }

  /** dt Minuten segeln, in 10-s-Schritten; hält bei Grundberührung, am Ziel, am Kartenrand, wenn das Zielobjekt erreicht
   *  oder außer Sicht ist, bei Echolot-Alarm – mit untilEvent auch, sobald der Ausguck etwas meldet.
   *  Das Ende der Fahrt (end) setzt T.over nicht; das macht die Seite mit ihrer Nachbesprechung. */
  run(T: Trip, dt: number, untilEvent: boolean, io: Bord): Lauf {
    const P = this.h.proj, [s0, w0, n0, e0] = this.h.data.bbox;
    const buoys = this.h.data.marks.filter((m) => m.type.startsWith('buoy') && markName(m) && (!T.night || m.light));
    const step = 1 / 6, n = Math.round(dt / step), t0 = T.t;
    let stop = '', end: Ende | null = null, curNow: { set: number; rate: number } | null = null;
    for (let i = 0; i < n && !stop; i++) {
      const cur = i % 6 === 0 || !curNow ? (curNow = this.currentAt(T, T.pos, T.t, true)) : curNow;
      // Zuhalten: der Bug zeigt immer auf das Objekt – Abdrift und Strom versetzen trotzdem, der Weg wird ein Bogen
      if (T.steer?.line) T.head = this.holdLine(T, T.steer.line, T.steer.p, cur);
      else if (T.steer) T.head = rhumb(P, T.pos[0], T.pos[1], T.steer.p[0], T.steer.p[1]).course;
      else T.mgkMin += step;
      const head = T.steer ? T.head : norm(T.mgk! + devCurve(T.mgk!) + variationIn(this.h.meta, this.year));
      if (!T.steer) T.head = head;
      const rel = adiff(T.wind.from, head), lw = Math.abs(rel) < 160 ? T.leeway * Math.abs(Math.sin((rel * Math.PI) / 180)) * (Math.abs(rel) < 60 ? 1.3 : 1) : 0;
      const kdw = norm(head + (rel < 0 ? lw : -lw));
      const k = P.mmPerNm(T.pos[1]) * (step / 60);
      const vx = Math.sin((kdw * Math.PI) / 180) * T.fdw + Math.sin((cur.set * Math.PI) / 180) * cur.rate;
      const vy = -Math.cos((kdw * Math.PI) / 180) * T.fdw - Math.cos((cur.set * Math.PI) / 180) * cur.rate;
      T.pos = [T.pos[0] + vx * k, T.pos[1] + vy * k];
      // Logge ungerundet zählen: auf 0,001 sm je Schritt gerundet verlor sie systematisch knapp 2 % (Anzeige rundet selbst)
      T.t += step; T.log += T.fdw * (step / 60);
      if (i % 6 === 5 || i === n - 1) T.track.push({ t: T.t, p: T.pos });
      const lon = P.lon(T.pos[0]), lat = P.lat(T.pos[1]);
      if (lon < w0 || lon > e0 || lat < s0 || lat > n0) { T.track.push({ t: T.t, p: T.pos }); io.entry('info', 'Kartenrand erreicht – hier endet die Übungskarte.'); end = 'rand'; break; }
      const water = this.waterAt(T, T.pos);
      if (i % 6 === 5) { T.sound.push(water); if (T.sound.length > 60) T.sound.shift(); }
      if (!(water >= T.draft)) {
        T.track.push({ t: T.t, p: T.pos });
        io.entry('grund', `Grundberührung! Wassertiefe ${water > 0.05 ? `${kn1(Math.floor(water * 10) / 10)} m` : '– trocken'} – Tiefgang ${kn1(T.draft)} m.`, { truth: T.pos });
        end = 'grund'; break;
      }
      // Echolot-Alarm: unter einem halben Meter unter dem Kiel hält die Wache an
      if (water - T.draft < 0.5) {
        if (!T.ukcWarned) {
          T.ukcWarned = true; T.track.push({ t: T.t, p: T.pos });
          io.entry('grund', `Echolot-Alarm: nur noch ${kn1(Math.max(0, water))} m Wasser, ${Math.round((water - T.draft) * 100)} cm unter dem Kiel.`, { truth: T.pos });
          T.sound.push(water);
          if (T.steer) this.release(T, 'nicht weiter angesteuert (Echolot-Alarm)', io);
          return { end: null, stop: '', alarm: true };
        }
      } else if (water - T.draft > 1) T.ukcWarned = false;
      // Ausguck: Tonnen querab melden (nächster Abstand unter 0,15 sm)
      for (const m of buoys) {
        if (T.passed.has(m)) continue;
        const bp: V = [P.x(m.lon), P.y(m.lat)], r = rhumb(P, T.pos[0], T.pos[1], bp[0], bp[1]);
        const c = T.near.get(m);
        if (r.nm < 0.15) {
          if (!c || r.nm < c.d) T.near.set(m, { d: r.nm, t: T.t, p: T.pos, side: adiff(r.course, head) < 0 ? 'an Backbord' : 'an Steuerbord', rw: norm(head + (adiff(r.course, head) < 0 ? -90 : 90)) });
        } else if (c) {
          T.passed.add(m); T.near.delete(m);
          const meters = Math.max(20, Math.round((c.d * 1852) / 10) * 10);
          const what = `${markName(m)!.split(' auf ')[0]} ${c.side}, etwa ${meters} m (${fmtTime(c.t)})`, line: Sight = { obj: bp, rw: Math.round(c.rw / 5) * 5 % 360, nm: meters / 1852, label: 'querab' };
          // kurz nacheinander passierte Tonnen (im dicht betonnten Fahrwasser) in einer Meldung zusammenfassen
          const last = T.entries[T.entries.length - 1];
          if (last?.kind === 'tonne' && T.t - last.t <= TONNEN_MIN && (last.lines?.length ?? 1) < TONNEN_MAX) {
            last.text += ` · ${what}`; last.lines = [...(last.lines ?? []), line];
            io.amend(last);
          } else io.entry('tonne', `Ausguck: ${what}`, { truth: c.p, obj: bp, lines: [line] });
          if (untilEvent) stop = 'Der Ausguck meldet eine passierte Tonne.';
        }
      }
      if (T.steer) {
        // am Objekt (gut 50 m) angekommen; jede Minute prüfen, ob es noch zu sehen ist
        const r = rhumb(P, T.pos[0], T.pos[1], T.steer.p[0], T.steer.p[1]);
        // auf Sicht im Tonnenstrich: am Ende der Linie still übergeben – die Seite schreibt den Eintrag und gibt den nächsten Kurs
        if (T.steer.line) { if (r.nm < 0.05) { stop = `${T.steer.label} erreicht`; T.mgk = this.compassFor(T.head); T.steer = null; } }
        else if (r.nm < 0.03) stop = this.release(T, 'erreicht', io);
        else if (i % 6 === 5 && !this.inSight(T, T.steer.m!, r.course, r.nm, io)) stop = this.release(T, 'außer Sicht', io);
      }
      if (rhumb(P, T.pos[0], T.pos[1], T.to.p[0], T.to.p[1]).nm < 0.15) {
        io.entry('ziel', T.to.see ? `${T.to.name.split(' (')[0]} erreicht.` : T.to.eigen ? 'Zielpunkt erreicht.' : `Ansteuerungspunkt ${T.to.harbour} erreicht.`, { truth: T.pos });
        end = 'ziel'; break;
      }
    }
    if (T.sound.length && T.t - t0 < 1) T.sound.push(this.waterAt(T, T.pos));
    return { end, stop, alarm: false };
  }

  /** Schnell peilen: Objekt nahe dem Klick (Karten-mm) mit dem Handpeilkompass; Meldung für die Wache, Peilung im Logbuch */
  peilKarte(T: Trip, q: V, io: Bord): { ok: boolean; msg: string } {
    const P = this.h.proj, tol = 4; // mm in der Karte
    const cands = this.h.data.marks.map((m) => ({ m, p: [P.x(m.lon), P.y(m.lat)] as V, name: peilName(m) ?? markName(m)?.split(' auf ')[0] ?? null, buoy: m.type.startsWith('buoy') }))
      .filter((c) => c.name).map((c) => ({ ...c, d: Math.hypot(c.p[0] - q[0], c.p[1] - q[1]) })).filter((c) => c.d < tol).sort((a, b) => a.d - b.d);
    const c = cands[0];
    if (!c) return { ok: false, msg: 'Dort ist kein peilbares Objekt – genauer auf das Symbol klicken.' };
    const r = rhumb(P, T.pos[0], T.pos[1], c.p[0], c.p[1]);
    const range = Math.min(T.fog ? T.fog / 1852 : 99, c.buoy ? 2 : c.m.type === 'light_major' ? 12 : 8);
    if (r.nm > range) return { ok: false, msg: `${c.name} ist von hier nicht auszumachen – zu weit weg.` };
    const mwP = Math.round(norm(r.course - variationIn(this.h.meta, this.year) + rnd(-1, 1))) % 360;
    io.entry('peil', `Peilung ${c.name}: ${fmtCourse(mwP)} (Handpeilkompass)`, { obj: c.p, truth: T.pos });
    return { ok: true, msg: `${c.name} peilt ${fmtCourse(mwP)} missweisend. Beschicken (+ Mw) und als Standlinie zeichnen.` };
  }

  // ── Ausguck ──
  /** Tonnen in Sicht (bis 1 sm, im Nebel bis zur Sichtweite) mit Seitenpeilung und geschätztem Abstand; leer, wenn nichts in Sicht ist */
  lookoutDay(T: Trip, head: number, io: Bord): { text: string; p: V; line: Sight }[] {
    const P = this.h.proj;
    const vis = T.fog ? T.fog / 1852 : 1;
    const seen = this.h.data.marks.filter((m) => m.type.startsWith('buoy') && markName(m))
      .map((m) => { const p: V = [P.x(m.lon), P.y(m.lat)]; return { m, p, r: rhumb(P, T.pos[0], T.pos[1], p[0], p[1]) }; })
      .filter((x) => x.r.nm <= vis && (!T.fog || io.sees(T.pos, x.m))).sort((a, b) => a.r.nm - b.r.nm).slice(0, 4);
    return seen.map((x, i) => {
      const rel = Math.round(adiff(x.r.course, head) / 10) * 10, kbl = Math.max(1, Math.round(x.r.nm * 10 * rnd(0.85, 1.15)));
      return { text: `T${i + 1} ${markName(x.m)!.split(' auf ')[0]}: ${sideOf(rel)}, etwa ${kbl} kbl`, p: x.p, line: { obj: x.p, rw: norm(head + rel), nm: kbl / 10, label: `T${i + 1}` } };
    });
  }
  /** Nachts: sichtbare Feuer mit Farbe, Kennung und Seitenpeilung – ohne Namen; nummeriert (L1 …) in T.lights. Liefert die Meldung oder null */
  lookoutNight(T: Trip, head: number, io: Bord): string | null {
    const P = this.h.proj;
    const vis = this.h.data.marks.filter((m) => m.light).map((m) => {
      const p: V = [P.x(m.lon), P.y(m.lat)], r = rhumb(P, T.pos[0], T.pos[1], p[0], p[1]);
      return { m, p, r, seen: seenLight(m, r.course, r.nm) };
    }).filter((x) => x.seen && x.r.nm > 0.05 && io.sees(T.pos, x.m))
      // auffällige Feuer zuerst: Abstand im Verhältnis zur Tragweite
      .sort((a, b) => a.r.nm / a.seen!.range - b.r.nm / b.seen!.range).slice(0, 6);
    if (!vis.length) return null;
    T.lights = vis.map((x) => {
      const known = [...T.sighted].find(([, m]) => m === x.m);
      const no = known ? known[0] : ++T.lightNo;
      T.sighted.set(no, x.m);
      return { no, m: x.m, p: x.p, text: `Feuer ${x.seen!.text.split(',')[0]}` };
    });
    return vis.map((x, i) => `L${T.lights[i].no} ${T.lights[i].text}, ${sideOf(Math.round(adiff(x.r.course, head) / 10) * 10)}`).join(' · ');
  }
}

/** Seitenpeilung in Worten (auf 10° gerundet) */
function sideOf(rel: number) { return rel === 0 ? 'recht voraus' : Math.abs(rel) === 180 ? 'recht achteraus' : `${Math.abs(rel)}° an ${rel < 0 ? 'Backbord' : 'Steuerbord'}`; }
