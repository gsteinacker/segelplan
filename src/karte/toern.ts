// Törn in Wachen: eine Fahrt von Ansteuerung zu Ansteuerung mit Logbuch. Das Boot fährt verdeckt – mit der wahren
// (nicht gerundeten) Ablenkung, Abdrift und einem Strom, der von der Vorhersage abweicht. Navigiert wird wie an Bord:
// Kurs anlegen, Zeit vergehen lassen, peilen, koppeln, Orte eintragen. Die Nachbesprechung zeigt den wahren Track.

import { colAbbr, fmtLat, fmtLon, rhumb, s, type ChartData, type ChartMeta, type DepthGrid, type Mark, type Projection } from './chart';
import { spriteSvg } from './tools';
import { el } from '../ui/controls';
import { adiff, devCurve, fmtCourse, fmtKn, fmtNm, fmtTime, mwFor, norm, parseCourse, variationIn, windName } from './course';
import { DRAFT, markName, peilName, posSymbol, POS_COLOUR, type Sym } from './lessons';
import { FAIRWAY_DEPTH, Fairways, flowAxis } from './revier';
import { Panorama } from './panorama';

type V = [number, number];

/** Häfen des Reviers; angesteuert wird jeweils eine Tonne vor der Einfahrt */
const HARBOURS = [
  { name: 'Faaborg', lat: 55.092, lon: 10.241, near: 1.5 },
  { name: 'Marstal', lat: 54.857, lon: 10.522 },
  { name: 'Ærøskøbing', lat: 54.892, lon: 10.414 },
  { name: 'Søby', lat: 54.943, lon: 10.259 },
  // hinter Sund, Løb oder schmaler Rinne: Ansteuerungspunkt nah am Hafen, auch wenn ringsum nur eine schmale Rinne ist
  { name: 'Svendborg', lat: 55.059, lon: 10.613, near: 1.5 },
  { name: 'Rudkøbing', lat: 54.937, lon: 10.706, near: 1.5 },
] as { name: string; lat: number; lon: number; near?: number }[];   // near: Ansteuerungspunkt höchstens so viele sm vor dem Hafen; Rinnen bis zum Dreifachen
/** Raster für die Wegsuche: befahrbar ab einer Mindest-Kartentiefe mit rund 120 m Abstand zum Flachen.
 *  Engere Rinnen nur dicht an Start und Ziel – bei Häfen hinter schmalen Rinnen (Faaborg, Svendborg, Rudkøbing) im Umkreis `near`,
 *  dort kosten sie das Fünffache, damit der Weg sie meidet, wo es geht. */
const NARROW_COST = 5;
const CELL = 1.0;
class Router {
  readonly nx: number; readonly ny: number; private ok: Uint8Array; private raw: Uint8Array;
  constructor(private P: Projection, D: DepthGrid, bbox: [number, number, number, number], readonly minDepth: number) {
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

// ── Feuer bei Nacht ───────────────────────────────────────────────────
const COLOUR_DE: Record<string, string> = { W: 'weiß', R: 'rot', G: 'grün', Y: 'gelb', Bu: 'blau', Vi: 'violett', Or: 'orange' };
const CHAR_DE: Record<string, string> = { F: 'Festfeuer', Fl: 'Blitz', LFl: 'langer Blitz', Oc: 'unterbrochen', Iso: 'Gleichtakt', Q: 'Funkel', VQ: 'schnelles Funkel', Mo: 'Morse', Al: 'Wechsel' };
const inSector = (b: number, a: number, e: number) => (a <= e ? b >= a && b <= e : b >= a || b <= e);
/** Was man vom Feuer m aus der Peilung b (Boot → Feuer) in d sm sieht: Farbe und Kennung – oder null */
function seenLight(m: Mark, b: number, d: number): { colour: string; text: string; range: number } | null {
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

interface Point { p: V; name: string; harbour: string }
interface Entry { t: number; log: number; text: string; kind: 'start' | 'kurs' | 'peil' | 'ort' | 'tonne' | 'grund' | 'ziel' | 'info'; pos?: V; truth?: V; obj?: V; seen?: V[]; sym?: Sym; mgk?: number; blind?: boolean }
interface Trip {
  from: Point; to: Point; date: string; start: number; route: V[];
  wind: { from: number; bft: number; txt: string }; leeway: number; fdw: number;
  forecast: { set: number; rate: number }; current: { set: number; rate: number };
  t: number; log: number; pos: V; mgk: number | null;
  track: { t: number; p: V }[]; entries: Entry[];
  near: Map<Mark, { d: number; t: number; p: V; side: string }>; passed: Set<Mark>;
  over: null | 'ziel' | 'grund' | 'rand' | 'ende';
  maxDev: number;
  night: boolean;
  /** Tiefgang, Wasserstand (Vorhersage und tatsächlich, m über Kartennull), Mindest-Kartentiefe der Route */
  boat: string; draft: number; levelFc: number; level: number; minDepth: number; ukcWarned: boolean;
  /** zuletzt vom Ausguck gemeldete Feuer (nachts) und alle bisher gesichteten */
  lights: { no: number; m: Mark; p: V; text: string }[]; sighted: Map<number, Mark>; lightNo: number;
}

export interface ToernHost {
  proj: Projection; meta: ChartMeta; data: ChartData; depth: DepthGrid;
  onLand(lon: number, lat: number): boolean;
  sheet: { x0: number; y0: number; w: number; h: number };
  focus(pts: V[]): void;
  pick(cb: (p: V) => void, onCancel?: () => void): void;
  onClose(): void;
  openBook(id: string): void;
  /** Kartentisch bei Nacht (Rotlicht) */
  setNight(on: boolean): void;
}

/** Boote für den Törn: Tiefgang und Fahrt durchs Wasser (unter Segeln und Maschine) */
const BOATS = [
  { id: 'klein', name: 'Kleine Fahrtenyacht, 8 m', draft: 1.4, fdw: [4.5, 5, 5.5] },
  { id: 'mittel', name: 'Fahrtenyacht, 10 m', draft: DRAFT, fdw: [5, 5.5, 6] },
  { id: 'tief', name: 'Tiefgehende Yacht, 12 m', draft: 2.5, fdw: [6, 6.5, 7] },
] as const;
type BoatId = (typeof BOATS)[number]['id'];

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const rint = (a: number, b: number) => Math.floor(rnd(a, b + 1));
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const kn1 = (v: number) => v.toFixed(1).replace('.', ',');
const MAG = '#8a1f7a', BLUE = '#1d4f86', RED = '#c0271d', FONT = 'Inter, system-ui, sans-serif';

export class Toern {
  readonly layer: SVGSVGElement;
  readonly panel: HTMLElement;
  private trip: Trip | null = null;
  private approaches: Point[] | null = null;
  private routers = new Map<number, Router>();
  private boatNext: BoatId = 'mittel';
  private boatSel: HTMLSelectElement;
  private routes = new Map<string, V[] | null>();
  private fair: Fairways | null = null;
  /** Rundumblick vom Boot (bei Tag) */
  readonly pano: Panorama;
  /** Art des nächsten eingetragenen Orts – bestimmt das Kartensymbol */
  private ortArt = (() => {
    const sel = el('select', { class: 't-ortart', title: 'Wie hast du den Ort bestimmt? Danach richtet sich das Zeichen in der Karte.' },
      el('option', { value: 'ko' }, '| gekoppelt (KO)'), el('option', { value: 'go' }, '△ gegisst (GO)'), el('option', { value: 'ob' }, '⊙ beobachtet (Ob)'));
    return sel;
  })();
  private brief = el('div', { class: 't-brief' });
  private status = el('div', { class: 't-status' });
  private msg = el('div', { class: 'l-summary' });
  private logBody = el('tbody', {});
  private debrief = el('div', { class: 't-debrief' });
  private controls: HTMLElement;
  private mgkIn: HTMLInputElement;
  private year = new Date().getFullYear();
  private nightNext = false;
  /** Tag/Nacht, Törn-Ende, Rundumblick – damit die Kopfleiste ihre Schalter nachführt */
  onChange: (() => void) | null = null;
  /** Hilfe: per Shift-Klick gezeigtes Objekt (Karten-mm) */
  private revealed: { p: V; label: string } | null = null;
  private lightRow = el('div', { class: 't-row t-lights' });

  constructor(private h: ToernHost) {
    this.layer = spriteSvg('toern', h.sheet.x0, h.sheet.y0, h.sheet.w, h.sheet.h);
    this.pano = new Panorama({ proj: h.proj, data: h.data, depth: h.depth, onLand: h.onLand,
      variation: () => variationIn(this.h.meta, this.year), onBearing: (b) => this.panoBearing(b),
      onReveal: (b) => this.reveal([this.h.proj.x(b.at[0]), this.h.proj.y(b.at[1])], b.label),
      night: () => !!this.trip?.night, lightSeen: (m, brg, nm) => seenLight(m, brg, nm)?.colour ?? null });
    this.pano.onChange = () => this.onChange?.();
    const btn = (label: string, cls: string, f: () => void, title = '') => { const b = el('button', { type: 'button', class: cls, title }, label); b.addEventListener('click', f); return b; };
    const close = btn('×', 'm-close', () => h.onClose(), 'Törn schließen (T) – er bleibt erhalten');
    this.mgkIn = el('input', { type: 'text', inputmode: 'decimal', placeholder: '000', autocomplete: 'off', spellcheck: 'false', class: 't-mgk' });
    this.mgkIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.setCourse(); } });
    this.controls = el('div', { class: 't-controls' },
      el('div', { class: 't-row' }, el('label', {}, 'Steuerkurs MgK'), this.mgkIn, btn('Kurs anlegen', 'chip primary', () => this.setCourse(), 'Enter')),
      el('div', { class: 't-row' }, el('label', {}, 'Zeit vergehen lassen'),
        btn('+10 min', 'chip', () => this.run(10)), btn('+30 min', 'chip', () => this.run(30)), btn('+1 h', 'chip', () => this.run(60))),
      el('div', { class: 't-row' },
        btn('🎯 Peilen', 'chip', () => this.bearing(), 'Schnell peilen: ein Objekt in der Karte anklicken. Wirklichkeitsnäher: Rundumblick mit Peilkompass (P, Navischapp)'),
        btn('📍 Ort eintragen', 'chip', () => this.plot(), 'Dann deinen Ort in die Karte setzen'), this.ortArt,
        btn('👀 Ausguck', 'chip', () => this.lookout(), 'Welche Tonnen sind in der Nähe zu sehen? (Seitenpeilung und geschätzter Abstand)'),
        btn('📚 Ablenkung', 'chip', () => h.openBook('abl'), 'Ablenkungstabelle aus dem Bücherschapp')));
    this.boatSel = el('select', { class: 't-boat', title: 'Boot für den Törn: Tiefgang und Fahrt. Ein frischer Törn beginnt gleich mit dem neuen Boot, ein laufender bleibt.' },
      ...BOATS.map((b) => el('option', { value: b.id }, `⛵ ${b.name} · ${kn1(b.draft)} m`)));
    this.boatSel.value = this.boatNext;
    this.boatSel.addEventListener('change', () => this.setBoat(this.boatSel.value as BoatId));
    this.panel = el('div', { class: 'panel lesson-panel toern-panel' },
      el('div', { class: 'm-title' }, el('span', {}, 'Törn'), close),
      this.brief, this.status, this.controls, this.lightRow, this.msg,
      el('div', { class: 'l-head' }, 'Logbuch'),
      el('div', { class: 't-logwrap' }, el('table', { class: 't-log' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Zeit'), el('th', {}, 'Logge'), el('th', {}, 'Eintrag'))), this.logBody)),
      el('div', { class: 'm-row l-actions' }, btn('Törn beenden', 'chip', () => this.finish('ende')), btn('Neuer Törn', 'chip', () => this.newTrip(), 'Neuer Törn – bei Tag oder Nacht, wie oben in der Kopfleiste gewählt'), this.boatSel),
      this.debrief);
  }

  start() { if (!this.trip) this.newTrip(); else { this.draw(); this.h.setNight(this.trip.night); this.h.focus(this.focusPts()); } }
  hide() { this.layer.replaceChildren(); this.h.setNight(false); this.pano.close(); }

  /** Tag oder Nacht: der laufende Törn bzw. der nächste */
  get night() { return this.trip?.night ?? this.nightNext; }
  /** Tag/Nacht aus der Kopfleiste. Ein frischer oder beendeter Törn beginnt gleich neu; ein laufender wird nicht ungefragt verworfen. */
  setNight(v: boolean) {
    this.nightNext = v;
    const T = this.trip;
    if (T && T.night !== v) {
      const fresh = T.over || (T.mgk === null && T.entries.length <= 1);
      if (fresh) { this.newTrip(); return; }
      this.say(`Der laufende Törn ist ${T.night ? 'eine Nachtfahrt' : 'bei Tag'}. „Neuer Törn“ beginnt einen ${v ? 'bei Nacht' : 'bei Tag'}.`, 'warn');
    }
    this.onChange?.();
  }
  /** Boot wählen: ein frischer oder beendeter Törn beginnt gleich neu, ein laufender bleibt */
  private setBoat(id: BoatId) {
    this.boatNext = id;
    const T = this.trip;
    if (!T) return;
    if (T.over || (T.mgk === null && T.entries.length <= 1)) { this.newTrip(); return; }
    this.say(`Der laufende Törn bleibt mit „${T.boat}“. „Neuer Törn“ beginnt mit dem gewählten Boot.`, 'warn');
  }
  /** Rundumblick möglich? (laufender Törn, bei Tag und bei Nacht) */
  get canLook() { const T = this.trip; return !!T && !T.over; }
  /** Fernglas oder Peilkompass aus dem Navischapp: öffnet den Rundumblick, falls nötig */
  optic(kind: 'binos' | 'compass', on: boolean) {
    if (on && !this.canLook) return;
    if (on && !this.pano.isOpen) this.pano.open(this.trip!.pos, this.trueHead());
    if (kind === 'binos') this.pano.setBinos(on); else this.pano.setCompass(on);
    if (on) this.pano.focus();
  }
  /** wahre Kursrichtung des Bugs (rw) */
  private trueHead() { const T = this.trip!; return norm((T.mgk ?? 0) + devCurve(T.mgk ?? 0) + variationIn(this.h.meta, this.year)); }

  // ── Törn anlegen ──
  /** Ansteuerungspunkt je Hafen: nächster Punkt mit mindestens 5 m Wasser und 3,5 m im Umkreis von 0,2 sm */
  private approachPoints(): Point[] {
    if (this.approaches) return this.approaches;
    const D = this.h.depth, P = this.h.proj;
    this.approaches = HARBOURS.flatMap((hb) => {
      const hp: V = [P.x(hb.lon), P.y(hb.lat)], mm = P.mmPerNm(hp[1]);
      const deep = (q: V) => D.at(P.lon(q[0]), P.lat(q[1]));
      // erst freies Wasser (5 m, 3,5 m im Umkreis von 0,2 sm), sonst in der Rinne (4 m, 3,5 m im Umkreis von 0,05 sm)
      for (const [d0, ring] of [[5, [0.1, 0.2]], [4, [0.03, 0.05]]] as const) for (let r = 0.3; r <= (hb.near ?? 3); r += 0.1) for (let a = 0; a < 360; a += 10) {
        const q: V = [hp[0] + Math.sin((a * Math.PI) / 180) * r * mm, hp[1] - Math.cos((a * Math.PI) / 180) * r * mm];
        if (!(deep(q) >= d0)) continue;
        let clear = true;
        for (const rr of ring) for (let b = 0; b < 360 && clear; b += 30) if (!(deep([q[0] + Math.sin((b * Math.PI) / 180) * rr * mm, q[1] - Math.cos((b * Math.PI) / 180) * rr * mm]) >= 3.5)) clear = false;
        if (clear) return [{ p: q, name: `Ansteuerungspunkt ${hb.name} (${fmtLat(P.lat(q[1]))}, ${fmtLon(P.lon(q[0]))})`, harbour: hb.name }];
      }
      return [];
    });
    return this.approaches;
  }

  private newTrip() {
    const P = this.h.proj, ap = this.approachPoints();
    const len = (r: V[]) => r.slice(1).reduce((s, q, i) => s + rhumb(P, r[i][0], r[i][1], q[0], q[1]).nm, 0);
    const boat = BOATS.find((b) => b.id === this.boatNext)!, draft = boat.draft;
    // Wasserstand der westlichen Ostsee: Westwind drückt Wasser hinaus (niedrig), Ostwind hinein (hoch)
    let levelFc = pick([-0.6, -0.4, -0.3, -0.2, 0, 0, 0.2, 0.3, 0.5]);
    let chosen: { a: Point; b: Point; route: V[]; minDepth: number } | null = null;
    for (const lv of [levelFc, 0, 0.3]) {
      const minDepth = Math.max(3, Math.ceil((draft + 1 - lv) * 2) / 2);
      let R = this.routers.get(minDepth);
      if (!R) { R = new Router(P, this.h.depth, this.h.data.bbox, minDepth); this.routers.set(minDepth, R); }
      const pairs = ap.flatMap((a) => ap.filter((b) => b !== a).map((b) => ({ a, b }))).sort(() => Math.random() - 0.5);
      for (const { a, b } of pairs) {
        const key = `${a.harbour}>${b.harbour}@${minDepth}`;
        const near = (h: string) => { const n = HARBOURS.find((x) => x.name === h)?.near; return n ? n * 3 * P.mmPerNm(a.p[1]) : undefined; };
        if (!this.routes.has(key)) this.routes.set(key, R.path(a.p, b.p, near(a.harbour), near(b.harbour)));
        const r = this.routes.get(key);
        if (r && len(r) >= 5 && len(r) <= 21) { chosen = { a, b, route: r, minDepth }; break; }
      }
      if (chosen) { levelFc = lv; break; }
    }
    if (!chosen) throw new Error('kein fahrbarer Törn');
    const { a, b, route, minDepth } = chosen;
    const level = Math.round((levelFc + rnd(-0.12, 0.12)) * 100) / 100;
    const w = pick(BFT), wind = { from: rint(0, 15) * 22.5, bft: w.bft, txt: w.txt };
    // Strom entlang des Fahrwassers in der Mitte der Strecke (Flut oder Ebbe), nicht quer über die Rinnen
    const axis = flowAxis(P, (lon, lat) => this.h.depth.at(lon, lat), route[Math.floor(route.length / 2)]);
    const forecast = { set: norm(Math.round((axis + pick([0, 180]) + rnd(-10, 10)) / 5) * 5), rate: pick([0.5, 0.5, 1, 1, 1.5]) };
    const current = { set: norm(forecast.set + rnd(-15, 15)), rate: Math.max(0.2, forecast.rate * rnd(0.6, 1.5)) };
    const night = this.nightNext;
    const start = night ? rint(21 * 4, 23 * 4) * 15 : rint(8 * 4, 10 * 4) * 15;
    this.logBody.replaceChildren();   // neues Logbuch für den neuen Törn
    this.trip = {
      from: a, to: b, route, date: new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }), start,
      wind, leeway: w.bft + 1, fdw: pick([...boat.fdw]), forecast, current,
      t: start, log: Math.round(rnd(2, 40) * 10) / 10, pos: a.p, mgk: null,
      track: [{ t: start, p: a.p }], entries: [], near: new Map(), passed: new Set(), over: null, maxDev: 0,
      night, lights: [], sighted: new Map(), lightNo: 0,
      boat: boat.name, draft, levelFc, level, minDepth, ukcWarned: false,
    };
    this.addEntry('start', `Ausgelaufen aus ${a.harbour}, jetzt am ${a.name}. Ziel: ${b.name}.`, { pos: a.p, truth: a.p });
    this.mgkIn.value = '';
    this.pano.close();
    this.debrief.replaceChildren();
    this.lightRow.replaceChildren();
    this.h.setNight(night);
    this.revealed = null;
    this.onChange?.();
    this.renderBrief();
    this.renderStatus();
    this.say('Plane zuerst mit Bleistift und Kursdreieck – dann den ersten Kurs anlegen.', '');
    this.draw();
    this.h.focus(this.focusPts());
  }

  private renderBrief() {
    const T = this.trip!;
    const leeTxt = `bei halbem Wind etwa ${T.leeway}°, hoch am Wind etwas mehr, vor dem Wind keine`;
    this.brief.replaceChildren(el('details', { class: 'l-intro t-briefing', open: '' },
      el('summary', {}, `${T.night ? '🌙 ' : ''}${T.from.harbour} → ${T.to.harbour}`),
      el('div', { class: 'l-given-text' },
        el('p', {}, `${T.date}, ${fmtTime(T.start)} Uhr: Du bist aus ${T.from.harbour} ausgelaufen und stehst am ${T.from.name}.`),
        el('p', {}, `Ziel: ${T.to.name}.`),
        el('p', {}, `Boot: ${T.boat}, Tiefgang ${kn1(T.draft)} m, unter Segeln und Maschine ${kn1(T.fdw)} kn durchs Wasser. Abdrift ${leeTxt}. Das Echolot zeigt die Wassertiefe; unter ${kn1(T.draft + 0.5)} m gibt es Alarm.`),
        el('p', {}, `Wasserstand: ${T.levelFc === 0 ? 'etwa normal (Kartennull)' : `${T.levelFc > 0 ? '+' : '−'}${Math.round(Math.abs(T.levelFc) * 100)} cm gegenüber Kartennull ${T.levelFc < 0 ? '– der Westwind der letzten Tage hat Wasser aus der Ostsee gedrückt' : '– nach Ostwind ist mehr Wasser in der westlichen Ostsee'}`}. Die Karte zeigt Tiefen bei Kartennull.`),
        el('p', {}, `Wetterbericht: Wind ${windName(T.wind.from)} ${T.wind.bft} Bft (${T.wind.txt}).`),
        el('p', {}, `Stromvorhersage: setzt etwa ${fmtCourse(T.forecast.set)} mit ${kn1(T.forecast.rate)} kn – Angaben ohne Gewähr.`),
        el('p', {}, 'Kompass: Ablenkungstabelle im Bücherschapp. Peilungen mit dem Handpeilkompass (ohne Ablenkung).'),
        T.night ? el('p', {}, 'Nachtfahrt: Zu sehen sind nur Feuer. Der Ausguck meldet Farbe und Richtung; den Takt beobachtest du selbst im Rundumblick und stoppst die Wiederkehr – welches Feuer es ist, findest du mit Karte und Leuchtfeuerverzeichnis (L) heraus. Unbeleuchtete Tonnen sieht niemand.') : null),
      el('p', { class: 't-howto' }, 'So geht es: Route planen (Bleistift, Kursdreieck), Kurse beschicken und als MgK anlegen, Zeit vergehen lassen. Unterwegs koppeln, peilen und deinen Ort eintragen – das Boot fährt verdeckt mit dem echten Strom. Passierte Tonnen meldet der Ausguck. Am Ziel (oder bei „Törn beenden“) zeigt die Nachbesprechung, wo du wirklich warst.')));
  }

  private renderStatus() {
    const T = this.trip!;
    this.status.replaceChildren(
      el('span', {}, el('b', {}, fmtTime(T.t)), ' Uhr'),
      el('span', {}, 'Logge ', el('b', {}, `${kn1(T.log)} sm`)),
      el('span', {}, 'MgK ', el('b', {}, T.mgk === null ? '—' : fmtCourse(T.mgk))),
      el('span', { class: 't-lot' }, 'Lot ', el('b', {}, `${kn1(Math.max(0, this.waterAt(T.pos)))} m`)));
    this.controls.querySelectorAll('button, input, select').forEach((b) => { (b as HTMLButtonElement).disabled = !!T.over && !(b as HTMLElement).textContent?.includes('Ablenkung'); });
  }

  /** Kartentiefe am Ort; im betonnten Fahrwasser mindestens dessen Solltiefe (das Raster ist für schmale Rinnen zu grob) */
  private chartDepth(p: V): number {
    const P = this.h.proj, d = this.h.depth.at(P.lon(p[0]), P.lat(p[1]));
    if (!(d >= FAIRWAY_DEPTH)) {
      this.fair ??= new Fairways(this.h.data.marks, P, (q) => this.h.onLand(P.lon(q[0]), P.lat(q[1])));
      if (this.fair.inside(p)) return FAIRWAY_DEPTH;
    }
    return d > 0 ? d : 0;
  }
  /** Wassertiefe am Ort (Kartentiefe + Wasserstand) */
  private waterAt(p: V): number { return this.chartDepth(p) + this.trip!.level; }

  private say(text: string, cls: string) { this.msg.textContent = text; this.msg.className = `l-summary ${cls}`; }

  /** Hilfe: Objekt in der Karte zeigen (Ring, Name, Linie vom Boot) */
  private reveal(p: V, label: string) {
    const T = this.trip;
    if (!T) return;
    this.revealed = { p, label };
    this.draw();
    this.h.focus([T.pos, p]);
  }

  private addEntry(kind: Entry['kind'], text: string, extra: Partial<Entry> = {}) {
    const T = this.trip!;
    const e: Entry = { t: T.t, log: T.log, text, kind, ...extra };
    T.entries.push(e);
    const del = kind === 'ort' ? el('button', { type: 'button', class: 't-del', title: 'Eintrag streichen' }, '×') : null;
    const row = el('tr', { class: `t-${kind}` }, el('td', {}, fmtTime(e.t)), el('td', {}, kn1(e.log)), el('td', {}, text, del));
    del?.addEventListener('click', () => { if (T.over) return; T.entries.splice(T.entries.indexOf(e), 1); row.remove(); this.draw(); });
    // Hilfe: Shift-Klick auf eine Peilung zeigt das gepeilte Objekt
    if (kind === 'peil' && e.obj) {
      row.title = 'Shift-Klick: gepeiltes Objekt in der Karte zeigen (Hilfe)';
      row.addEventListener('click', (ev) => { if (ev.shiftKey) { ev.preventDefault(); this.reveal(e.obj!, text.replace(/^Peilung /, '').split(':')[0]); } });
    }
    this.logBody.append(row);
    const wrap = this.logBody.closest('.t-logwrap');
    if (wrap) wrap.scrollTop = wrap.scrollHeight;
  }

  // ── an Bord ──
  private setCourse() {
    const T = this.trip;
    if (!T || T.over) return;
    const v = parseCourse(this.mgkIn.value);
    if (v === null) { this.say('Kurs dreistellig in Grad, z. B. 047 – als Kompasskurs (MgK).', 'warn'); return; }
    T.mgk = Math.round(v) % 360;
    this.mgkIn.value = fmtCourse(T.mgk).replace('°', '');
    this.addEntry('kurs', `Kurs angelegt: MgK ${fmtCourse(T.mgk)}`);
    const det = this.brief.querySelector('details');
    if (det && T.entries.filter((e) => e.kind === 'kurs').length === 1) det.open = false;
    this.say(`MgK ${fmtCourse(T.mgk)} liegt an. Zeit vergehen lassen, unterwegs koppeln und peilen.`, '');
    this.renderStatus();
  }

  /** dt Minuten segeln, in 10-s-Schritten; hält bei Grundberührung, am Ziel oder am Kartenrand */
  private run(dt: number) {
    const T = this.trip;
    if (!T || T.over) return;
    this.revealed = null;
    if (T.mgk === null) { this.say('Erst einen Kurs anlegen (MgK).', 'warn'); this.mgkIn.focus(); return; }
    const P = this.h.proj, D = this.h.depth, [s0, w0, n0, e0] = this.h.data.bbox;
    const buoys = this.h.data.marks.filter((m) => m.type.startsWith('buoy') && markName(m) && (!T.night || m.light));
    const step = 1 / 6, n = Math.round(dt / step);
    for (let i = 0; i < n && !T.over; i++) {
      const head = norm(T.mgk + devCurve(T.mgk) + variationIn(this.h.meta, this.year));
      const rel = adiff(T.wind.from, head), lw = Math.abs(rel) < 160 ? T.leeway * Math.abs(Math.sin((rel * Math.PI) / 180)) * (Math.abs(rel) < 60 ? 1.3 : 1) : 0;
      const kdw = norm(head + (rel < 0 ? lw : -lw));
      const k = P.mmPerNm(T.pos[1]) * (step / 60);
      const vx = Math.sin((kdw * Math.PI) / 180) * T.fdw + Math.sin((T.current.set * Math.PI) / 180) * T.current.rate;
      const vy = -Math.cos((kdw * Math.PI) / 180) * T.fdw - Math.cos((T.current.set * Math.PI) / 180) * T.current.rate;
      T.pos = [T.pos[0] + vx * k, T.pos[1] + vy * k];
      T.t += step; T.log = Math.round((T.log + T.fdw * (step / 60)) * 1000) / 1000;
      if (i % 6 === 5 || i === n - 1) T.track.push({ t: T.t, p: T.pos });
      const lon = P.lon(T.pos[0]), lat = P.lat(T.pos[1]);
      if (lon < w0 || lon > e0 || lat < s0 || lat > n0) { T.track.push({ t: T.t, p: T.pos }); this.addEntry('info', 'Kartenrand erreicht – hier endet die Übungskarte.'); this.finish('rand'); break; }
      const water = this.waterAt(T.pos);
      if (!(water >= T.draft)) {
        T.track.push({ t: T.t, p: T.pos });
        this.addEntry('grund', `Grundberührung! Wassertiefe ${water > 0.05 ? `${kn1(Math.floor(water * 10) / 10)} m` : '– trocken'} – Tiefgang ${kn1(T.draft)} m.`, { truth: T.pos });
        this.finish('grund'); break;
      }
      // Echolot-Alarm: unter einem halben Meter unter dem Kiel hält die Wache an
      if (water - T.draft < 0.5) {
        if (!T.ukcWarned) {
          T.ukcWarned = true; T.track.push({ t: T.t, p: T.pos });
          this.addEntry('grund', `Echolot-Alarm: nur noch ${kn1(Math.max(0, water))} m Wasser, ${Math.round((water - T.draft) * 100)} cm unter dem Kiel.`, { truth: T.pos });
          this.renderStatus(); this.draw();
          this.say('Echolot-Alarm! Sofort Kurs ändern – Richtung tieferes Wasser.', 'bad');
          return;
        }
      } else if (water - T.draft > 1) T.ukcWarned = false;
      // Ausguck: Tonnen querab melden (nächster Abstand unter 0,15 sm)
      for (const m of buoys) {
        if (T.passed.has(m)) continue;
        const bp: V = [P.x(m.lon), P.y(m.lat)], r = rhumb(P, T.pos[0], T.pos[1], bp[0], bp[1]);
        const c = T.near.get(m);
        if (r.nm < 0.15) {
          if (!c || r.nm < c.d) T.near.set(m, { d: r.nm, t: T.t, p: T.pos, side: adiff(r.course, head) < 0 ? 'an Backbord' : 'an Steuerbord' });
        } else if (c) {
          T.passed.add(m); T.near.delete(m);
          const meters = Math.max(20, Math.round((c.d * 1852) / 10) * 10);
          this.addEntry('tonne', `Ausguck: ${markName(m)!.split(' auf ')[0]} ${c.side}, etwa ${meters} m (${fmtTime(c.t)})`, { truth: c.p, obj: bp });
        }
      }
      if (rhumb(P, T.pos[0], T.pos[1], T.to.p[0], T.to.p[1]).nm < 0.15) {
        this.addEntry('ziel', `Ansteuerungspunkt ${T.to.harbour} erreicht.`, { truth: T.pos });
        this.finish('ziel'); break;
      }
    }
    if (!T.over) this.say(`${fmtTime(T.t)} Uhr – ${dt} min vergangen. Wo stehst du jetzt?`, '');
    this.renderStatus();
    this.draw();
  }

  private bearing() {
    const T = this.trip;
    if (!T || T.over) return;
    if (T.night) { this.say('Nachts erst den Ausguck fragen – dann die gemeldeten Feuer (L1 …) peilen.', 'warn'); return; }
    this.say('Peilobjekt in der Karte anklicken (Leuchtturm, Kirche, Windrad, Tonne …).', '');
    this.h.pick((q) => {
      const P = this.h.proj, tol = 4; // mm in der Karte
      const cands = this.h.data.marks.map((m) => ({ m, p: [P.x(m.lon), P.y(m.lat)] as V, name: peilName(m) ?? markName(m)?.split(' auf ')[0] ?? null, buoy: m.type.startsWith('buoy') }))
        .filter((c) => c.name).map((c) => ({ ...c, d: Math.hypot(c.p[0] - q[0], c.p[1] - q[1]) })).filter((c) => c.d < tol).sort((a, b) => a.d - b.d);
      const c = cands[0];
      if (!c) { this.say('Dort ist kein peilbares Objekt – genauer auf das Symbol klicken.', 'warn'); return; }
      const r = rhumb(P, T.pos[0], T.pos[1], c.p[0], c.p[1]);
      const range = c.buoy ? 2 : c.m.type === 'light_major' ? 12 : 8;
      if (r.nm > range) { this.say(`${c.name} ist von hier nicht auszumachen – zu weit weg.`, 'warn'); return; }
      const mwP = Math.round(norm(r.course - variationIn(this.h.meta, this.year) + rnd(-1, 1))) % 360;
      this.addEntry('peil', `Peilung ${c.name}: ${fmtCourse(mwP)} (Handpeilkompass)`, { obj: c.p, truth: T.pos });
      this.say(`${c.name} peilt ${fmtCourse(mwP)} missweisend. Beschicken (+ Mw) und als Standlinie zeichnen.`, '');
      this.draw();
    }, () => this.say('', ''));
  }

  /** Peilung aus dem Rundumblick: abgelesene Richtung; welches Objekt es ist, bleibt bis zum Schluss verborgen */
  private panoBearing(b: { aim: number; at: [number, number]; mark: Mark | null; label: string }) {
    const T = this.trip;
    if (!T || T.over) return;
    const P = this.h.proj, mwP = Math.round(norm(b.aim - variationIn(this.h.meta, this.year))) % 360;   // was die Rose zeigt; der Fehler ist das eigene Zielen
    this.addEntry('peil', `Peilung ${b.label}: ${fmtCourse(mwP)} (Handpeilkompass)`, { obj: [P.x(b.at[0]), P.y(b.at[1])], truth: T.pos, blind: true });
    this.say(`${b.label} peilt ${fmtCourse(mwP)} missweisend. In der Karte herausfinden, ${b.mark ? 'welches Objekt' : 'welche Küste'} das ist, beschicken (+ Mw) und als Standlinie zeichnen.`, '');
    this.draw();
  }

  /** Ausguck: Tonnen in Sicht (bis 1 sm) mit Seitenpeilung und geschätztem Abstand; in der Karte markiert */
  private lookout() {
    const T = this.trip;
    if (!T || T.over) return;
    const P = this.h.proj;
    const head = norm((T.mgk ?? 0) + devCurve(T.mgk ?? 0) + variationIn(this.h.meta, this.year));
    if (T.night) { this.pano.open(T.pos, head); return this.nightLookout(head); }
    this.pano.open(T.pos, head);
    const seen = this.h.data.marks.filter((m) => m.type.startsWith('buoy') && markName(m))
      .map((m) => { const p: V = [P.x(m.lon), P.y(m.lat)]; return { m, p, r: rhumb(P, T.pos[0], T.pos[1], p[0], p[1]) }; })
      .filter((x) => x.r.nm <= 1).sort((a, b) => a.r.nm - b.r.nm).slice(0, 4);
    if (!seen.length) { this.addEntry('info', 'Ausguck: keine Tonne in Sicht.'); this.say('Keine Tonne in Sicht (weiter als etwa 1 sm).', ''); return; }
    const parts = seen.map((x, i) => {
      const rel = Math.round(adiff(x.r.course, head) / 10) * 10, kbl = Math.max(1, Math.round(x.r.nm * 10 * rnd(0.85, 1.15)));
      const side = rel === 0 ? 'recht voraus' : Math.abs(rel) === 180 ? 'recht achteraus' : `${Math.abs(rel)}° an ${rel < 0 ? 'Backbord' : 'Steuerbord'}`;
      return { text: `T${i + 1} ${markName(x.m)!.split(' auf ')[0]}: ${side}, etwa ${kbl} kbl`, p: x.p };
    });
    this.addEntry('info', `Ausguck${T.mgk === null ? '' : ` (Bug liegt an MgK ${fmtCourse(T.mgk)})`}: ${parts.map((x) => x.text).join(' · ')}`, { seen: parts.map((x) => x.p) });
    this.say('Unten der Rundumblick vom Boot – findest du dort, was der Ausguck meldet? Seitenpeilung vom Bug aus, Abstand geschätzt; die Tonnen sind auch in der Karte markiert.', '');
    this.draw();
  }

  /** Nachts: sichtbare Feuer mit Farbe, Kennung und Seitenpeilung – ohne Namen; peilbar über L1 … */
  private nightLookout(head: number) {
    const T = this.trip!, P = this.h.proj;
    const vis = this.h.data.marks.filter((m) => m.light).map((m) => {
      const p: V = [P.x(m.lon), P.y(m.lat)], r = rhumb(P, T.pos[0], T.pos[1], p[0], p[1]);
      return { m, p, r, seen: seenLight(m, r.course, r.nm) };
    }).filter((x) => x.seen && x.r.nm > 0.05 && this.pano.sees(T.pos, x.m))
      // auffällige Feuer zuerst: Abstand im Verhältnis zur Tragweite
      .sort((a, b) => a.r.nm / a.seen!.range - b.r.nm / b.seen!.range).slice(0, 6);
    if (!vis.length) { this.addEntry('info', 'Ausguck: kein Feuer in Sicht.'); this.say('Kein Feuer in Sicht.', ''); this.lightRow.replaceChildren(); return; }
    T.lights = vis.map((x) => {
      const known = [...T.sighted].find(([, m]) => m === x.m);
      const no = known ? known[0] : ++T.lightNo;
      T.sighted.set(no, x.m);
      return { no, m: x.m, p: x.p, text: `Feuer ${x.seen!.text.split(',')[0]}` };
    });
    const rel = (x: (typeof vis)[number]) => { const r = Math.round(adiff(x.r.course, head) / 10) * 10; return r === 0 ? 'recht voraus' : Math.abs(r) === 180 ? 'recht achteraus' : `${Math.abs(r)}° an ${r < 0 ? 'Backbord' : 'Steuerbord'}`; };
    this.addEntry('info', `Ausguck${T.mgk === null ? '' : ` (Bug liegt an MgK ${fmtCourse(T.mgk)})`}: ${vis.map((x, i) => `L${T.lights[i].no} ${T.lights[i].text}, ${rel(x)}`).join(' · ')}`);
    this.lightRow.replaceChildren(el('label', {}, 'Feuer peilen'), ...T.lights.map((l) => {
      const b = el('button', { type: 'button', class: 'chip', title: l.text }, `🔭 L${l.no}`);
      b.addEventListener('click', () => this.bearLight(l.no));
      return b;
    }));
    this.say('Im Rundumblick blinken die Feuer im Takt ihrer Kennung: Farbe merken, Wiederkehr mit der Uhr stoppen, im Leuchtfeuerverzeichnis (L) und in der Karte suchen. Peilen mit dem Peilkompass (P) – oder schnell mit „🔭 L…“.', '');
  }

  private bearLight(no: number) {
    const T = this.trip;
    if (!T || T.over) return;
    const P = this.h.proj, m = T.sighted.get(no)!, p: V = [P.x(m.lon), P.y(m.lat)], r = rhumb(P, T.pos[0], T.pos[1], p[0], p[1]);
    const seen = seenLight(m, r.course, r.nm);
    if (!seen) { this.say(`L${no} ist nicht mehr zu sehen.`, 'warn'); return; }
    const mwP = Math.round(norm(r.course - variationIn(this.h.meta, this.year) + rnd(-1, 1))) % 360;
    this.addEntry('peil', `Peilung L${no} (Feuer ${seen.text.split(',')[0]}): ${fmtCourse(mwP)} (Handpeilkompass)`, { obj: p, truth: T.pos });
    this.say(`L${no} peilt ${fmtCourse(mwP)} missweisend.`, '');
  }

  private plot() {
    const T = this.trip;
    if (!T || T.over) return;
    this.say('Deinen Ort in die Karte setzen.', '');
    this.h.pick((q) => {
      const P = this.h.proj;
      const sym = this.ortArt.value as Sym;
      this.addEntry('ort', `${sym === 'ko' ? 'KO' : sym === 'go' ? 'GO' : 'Ob'} ${fmtLat(P.lat(q[1]))} ${fmtLon(P.lon(q[0]))}`, { pos: q, truth: T.pos, sym, mgk: T.mgk ?? undefined });
      this.say('Ort eingetragen.', '');
      this.draw();
    }, () => this.say('', ''));
  }

  // ── Ende und Nachbesprechung ──
  private finish(how: 'ziel' | 'grund' | 'rand' | 'ende') {
    const T = this.trip!;
    if (T.over) return;
    T.over = how;
    this.lightRow.replaceChildren();
    this.onChange?.();
    const P = this.h.proj, nm = (a: V, b: V) => rhumb(P, a[0], a[1], b[0], b[1]).nm;
    const orte = T.entries.filter((e) => e.kind === 'ort');
    const errs = orte.map((e) => ({ e, d: nm(e.pos!, e.truth!) }));
    const mean = errs.length ? errs.reduce((a, x) => a + x.d, 0) / errs.length : 0;
    const worst = errs.reduce<{ e: Entry; d: number } | null>((a, x) => (!a || x.d > a.d ? x : a), null);
    const peil = T.entries.filter((e) => e.kind === 'peil').length;
    const dur = T.t - T.start;
    const times = [T.start, ...orte.map((e) => e.t), T.t];
    const gap = Math.max(...times.slice(1).map((t, i) => t - times[i]));
    const head = how === 'ziel' ? ['Angekommen!', 'ok'] : how === 'grund' ? ['Grundberührung – Törn beendet.', 'bad'] : how === 'rand' ? ['Kartenrand – Törn beendet.', 'warn'] : ['Törn beendet.', ''];
    this.say(head[0], head[1]);
    const tips: string[] = [];
    if (how === 'grund' && T.level < -0.15) tips.push(`Der Wasserstand lag ${Math.round(-T.level * 100)} cm unter Kartennull – überall war es so viel flacher als in der Karte. Mindest-Kartentiefe = Tiefgang + Sicherheitsabstand − Wasserstand: hier ${kn1(T.draft + 0.5 - T.level)} m.`);
    if (how === 'grund') tips.push('Vor dem Anlegen eines Kurses die ganze Kurslinie auf Flachs prüfen und Abstand halten – Strom und Abdrift versetzen dich seitlich. Gefährliche Seiten mit einer Sicherheitslinie (z. B. der 5-m-Linie) abgrenzen.');
    if (!orte.length) tips.push('Kein einziger Ort im Logbuch. Koppeln heißt: regelmäßig – mindestens stündlich und bei jeder Kursänderung – einen Ort eintragen.');
    else if (gap > 65) tips.push(`Die längste Zeit ohne eingetragenen Ort waren ${Math.round(gap)} min. Mindestens stündlich und bei jeder Kursänderung einen Ort eintragen.`);
    if (!peil) tips.push('Keine Peilung genommen. Ein Koppelort wird mit jeder Stunde ungenauer; zwei Peilungen geben einen beobachteten Ort.');
    if (worst && worst.d > 0.3) tips.push(`Am weitesten daneben warst du um ${fmtTime(worst.e.t)} Uhr: ${fmtNm(worst.d)}. Strom und Abdrift mitgekoppelt? Den Ort mit Peilungen bestätigt?`);
    if (orte.length && worst && worst.d <= 0.3) tips.push('Deine Orte lagen alle innerhalb von 0,3 sm vom wahren Ort – saubere Navigation.');
    this.debrief.replaceChildren(
      el('div', { class: 'l-head' }, 'Nachbesprechung'),
      el('div', { class: 't-stats' },
        el('div', {}, 'Fahrzeit', el('b', {}, `${Math.floor(dur / 60)} h ${String(Math.round(dur % 60)).padStart(2, '0')} min`)),
        el('div', {}, 'Logge', el('b', {}, fmtNm(T.log - T.entries[0].log))),
        el('div', {}, 'Orte', el('b', {}, String(orte.length))),
        el('div', {}, 'Peilungen', el('b', {}, String(peil))),
        el('div', {}, 'mittlere Abweichung', el('b', {}, orte.length ? fmtNm(mean) : '—')),
        el('div', {}, 'größte Abweichung', el('b', {}, worst ? fmtNm(worst.d) : '—'))),
      el('p', {}, `Der Strom setzte tatsächlich ${fmtCourse(T.current.set)} mit ${fmtKn(T.current.rate)} (Vorhersage ${fmtCourse(T.forecast.set)}, ${kn1(T.forecast.rate)} kn). Missweisung ${this.year}: ${fmtCourse(mwFor(this.h.meta, this.year)).replace(/^0+/, '')} E gerundet.`),
      el('ul', { class: 't-tips' }, ...tips.map((x) => el('li', {}, x))),
      ...(T.night && T.sighted.size ? [el('div', { class: 'l-head' }, 'Gesichtete Feuer'), el('ul', { class: 't-tips' },
        ...[...T.sighted].map(([no, m]) => el('li', {}, `L${no}: ${peilName(m) ?? markName(m)?.split(' auf ')[0] ?? 'Feuer'}${m.name && !(peilName(m) ?? '').includes(m.name) ? ` (${m.name})` : ''} – ${fmtLat(m.lat)}, ${fmtLon(m.lon)}`)))] : []),
      el('p', { class: 't-legend' }, `In der Karte: rot der wahre Track (Punkte zur vollen Stunde), orange deine Orte (Strich: gekoppelt, Dreieck: gegisst, Kreis: beobachtet) – die dünnen roten Linien verbinden sie mit dem wahren Ort zur selben Zeit. Grün gestrichelt: ein Vorschlag für eine sichere Route (überall mindestens ${kn1(T.minDepth)} m Kartentiefe, mit etwas Abstand zum Flachen).`));
    this.renderStatus();
    this.draw();
    this.h.focus([...T.track.map((x) => x.p), ...orte.map((e) => e.pos!), T.to.p]);
    const P0 = this.panel;
    requestAnimationFrame(() => P0.scrollTo({ top: P0.scrollHeight, behavior: 'smooth' }));
  }

  // ── Karte ──
  private focusPts(): V[] {
    const T = this.trip!;
    const own = T.entries.filter((e) => e.kind === 'ort').map((e) => e.pos!);
    return [T.from.p, T.to.p, ...own.slice(-3)];
  }

  private draw() {
    if (this.trip) this.pano.update(this.trip.pos, this.trueHead());
    const T = this.trip;
    this.layer.replaceChildren();
    if (!T) return;
    const label = (p: V, text: string, colour: string, dy = -3.4) => s('text', { x: p[0] + 3.2, y: p[1] + dy, 'font-size': 3.4, 'font-weight': 700, fill: colour, stroke: '#fff', 'stroke-width': 0.6, 'paint-order': 'stroke', 'font-family': FONT }, text);
    // Start und Ziel
    for (const [pt, txt] of [[T.from, `Start ${T.from.harbour}`], [T.to, `Ziel ${T.to.harbour}`]] as const) {
      this.layer.append(s('circle', { cx: pt.p[0], cy: pt.p[1], r: 3.2, fill: 'none', stroke: MAG, 'stroke-width': 0.45 }), label(pt.p, txt, MAG, -3.8));
    }
    // Hilfe: gezeigtes Objekt
    if (this.revealed) {
      const { p, label: txt } = this.revealed;
      this.layer.append(
        s('path', { d: `M${T.pos.join(' ')}L${p.join(' ')}`, stroke: '#d6249f', 'stroke-width': 0.3, 'stroke-dasharray': '1.5 1', fill: 'none' }),
        s('circle', { cx: p[0], cy: p[1], r: 3, fill: 'none', stroke: '#d6249f', 'stroke-width': 0.6 }),
        s('circle', { cx: p[0], cy: p[1], r: 5, fill: 'none', stroke: '#d6249f', 'stroke-width': 0.3, opacity: 0.6 }),
        label(p, `Hilfe: ${txt}`, '#d6249f', -5.4));
    }
    // gepeilte Objekte
    for (const e of T.entries) if (e.kind === 'peil' && e.obj && ((!T.night && !e.blind) || T.over)) this.layer.append(s('circle', { cx: e.obj[0], cy: e.obj[1], r: 1.8, fill: 'none', stroke: BLUE, 'stroke-width': 0.35, 'stroke-dasharray': '0.8 0.6' }));
    // zuletzt vom Ausguck gemeldete Tonnen
    const look = [...T.entries].reverse().find((e) => e.seen);
    look?.seen!.forEach((q, i) => this.layer.append(s('circle', { cx: q[0], cy: q[1], r: 2.2, fill: 'none', stroke: '#b26b00', 'stroke-width': 0.4 }), label(q, `T${i + 1}`, '#b26b00', -2.6)));
    // eigene Orte
    const orte = T.entries.filter((e) => e.kind === 'ort' || e.kind === 'start');
    if (orte.length > 1) this.layer.append(s('path', { d: `M${orte.map((e) => e.pos!.join(' ')).join('L')}`, stroke: POS_COLOUR, 'stroke-width': 0.3, 'stroke-dasharray': '1.2 0.9', fill: 'none' }));
    for (const e of orte.filter((x) => x.kind === 'ort')) {
      const along: V | undefined = e.mgk !== undefined ? [Math.sin((e.mgk * Math.PI) / 180), -Math.cos((e.mgk * Math.PI) / 180)] : undefined;
      this.layer.append(...posSymbol(e.pos!, e.sym ?? 'ob', POS_COLOUR, along, true), label(e.pos!, `${fmtTime(e.t)} · ${kn1(e.log)}`, POS_COLOUR, 4.4));
    }
    if (!T.over) return;
    // Nachbesprechung: sichere Route als Vorschlag, wahrer Track, Fehlervektoren
    this.layer.append(s('path', { d: `M${T.route.map((q) => q.join(' ')).join('L')}`, stroke: '#1f7a3a', 'stroke-width': 0.45, 'stroke-dasharray': '2 1.2', fill: 'none', opacity: 0.8 }));
    this.layer.append(s('path', { d: `M${T.track.map((x) => x.p.join(' ')).join('L')}`, stroke: RED, 'stroke-width': 0.55, fill: 'none', opacity: 0.85 }));
    for (const e of T.entries) {
      if (e.kind === 'ort') {
        this.layer.append(s('path', { d: `M${e.pos!.join(' ')}L${e.truth!.join(' ')}`, stroke: RED, 'stroke-width': 0.25, fill: 'none' }), s('circle', { cx: e.truth![0], cy: e.truth![1], r: 0.6, fill: RED }));
      }
      if (e.kind === 'peil' && e.obj && e.truth) this.layer.append(s('path', { d: `M${e.obj.join(' ')}L${e.truth.join(' ')}`, stroke: BLUE, 'stroke-width': 0.2, fill: 'none', opacity: 0.6 }));
    }
    const end = T.track[T.track.length - 1].p;
    if (T.over === 'grund') this.layer.append(s('circle', { cx: end[0], cy: end[1], r: 4, fill: 'none', stroke: RED, 'stroke-width': 0.6 }));
    // Stundenmarken auf dem wahren Track
    for (const x of T.track) if (Math.abs(x.t / 60 - Math.round(x.t / 60)) < 0.01 && x.t > T.start) this.layer.append(s('circle', { cx: x.p[0], cy: x.p[1], r: 0.7, fill: RED }), label(x.p, fmtTime(x.t), RED, -1.6));
  }
}
