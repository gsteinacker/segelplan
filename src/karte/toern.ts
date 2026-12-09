// Törn in Wachen: eine Fahrt von Ansteuerung zu Ansteuerung mit Logbuch. Das Boot fährt verdeckt – mit der wahren
// (nicht gerundeten) Ablenkung, Abdrift und einem Strom, der von der Vorhersage abweicht. Navigiert wird wie an Bord:
// Kurs anlegen oder auf ein Objekt in Sicht zuhalten, Zeit vergehen lassen, peilen, koppeln, Orte eintragen.
// Bei Tag, bei Nacht (nur Feuer) oder im Nebel (kurze Sicht, Kompass und Echolot). Die Nachbesprechung zeigt den wahren Track.

import { colAbbr, fmtLat, fmtLon, rhumb, s, type ChartData, type ChartMeta, type DepthGrid, type Mark, type Projection } from './chart';
import { spriteSvg } from './tools';
import { el } from '../ui/controls';
import { ablAt, adiff, devCurve, fmtCourse, fmtKn, fmtNm, fmtSigned, fmtTime, holdAgainst, mgkFromMwk, mwFor, norm, parseCourse, variationIn, windName } from './course';
import { DRAFT, markName, peilName, posSymbol, POS_COLOUR, type Sym } from './lessons';
import { FAIRWAY_DEPTH, Fairways, flowAxis } from './revier';
import { Panorama } from './panorama';
import { revier, type Einstieg } from './reviere';
import { heightAt, isSummerTime, streamAt, windSetup } from '../physics/tide';
import { checkTss } from './vtg';

type V = [number, number];

/** Häfen des Reviers; angesteuert wird jeweils ein Punkt vor der Einfahrt */
const HARBOURS = revier.harbours;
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

/** Start- oder Zielpunkt: vor einem Hafen oder ein Einstieg von See (see) */
interface Point { p: V; name: string; harbour: string; see?: Einstieg }
/** Meldung des Ausgucks als Standlinie: Objekt, rechtweisende Peilung vom Boot zum Objekt (gerundet), geschätzter Abstand (sm) */
interface Sight { obj: V; rw: number; nm: number; label: string }
/** Diagnose eines angelegten Kurses gegen den eingetragenen Plan (rwK, KdW oder KüG aus der Karte) */
interface Diag { plan: string; ok: boolean; text: string }
type PlanKind = 'rwK' | 'KdW' | 'KueG';
interface Entry { t: number; log: number; text: string; kind: 'start' | 'kurs' | 'peil' | 'ort' | 'tonne' | 'grund' | 'ziel' | 'info'; pos?: V; truth?: V; obj?: V; seen?: V[]; lines?: Sight[]; sym?: Sym; mgk?: number; blind?: boolean; diag?: Diag }
interface Trip {
  from: Point; to: Point; date: string; start: number; route: V[];
  wind: { from: number; bft: number; txt: string }; leeway: number; fdw: number;
  forecast: { set: number; rate: number }; current: { set: number; rate: number };
  t: number; log: number; pos: V; mgk: number | null;
  track: { t: number; p: V }[]; entries: Entry[];
  near: Map<Mark, { d: number; t: number; p: V; side: string; rw: number }>; passed: Set<Mark>;
  over: null | 'ziel' | 'grund' | 'rand' | 'ende';
  maxDev: number;
  night: boolean;
  /** Tiefgang, Wasserstand (Vorhersage und tatsächlich, m über Kartennull), Mindest-Kartentiefe der Route */
  boat: string; draft: number; levelFc: number; level: number; minDepth: number; ukcWarned: boolean;
  /** zuletzt vom Ausguck gemeldete Feuer (nachts) und alle bisher gesichteten */
  lights: { no: number; m: Mark; p: V; text: string }[]; sighted: Map<number, Mark>; lightNo: number;
  /** Nebel: Sichtweite (m); null bei klarer Sicht */
  fog: number | null;
  /** Rudergänger hält auf ein Objekt in Sicht zu (statt nach MgK); head: zuletzt anliegende wahre Kursrichtung */
  steer: { p: V; m: Mark; label: string } | null; head: number;
  /** Echolot: Wassertiefe je Minute (die letzten 15) */
  sound: number[];
  /** Minuten nach Kompasskurs gesteuert (nur dafür gelten die Koppel-Hinweise der Nachbesprechung) */
  mgkMin: number;
  /** Gezeitenrevier: Mitternacht Bordzeit (ms UTC), Sommerzeit, Windstau (Vorhersage, tatsächlich, m) und Fehler der Stromvorhersage */
  tide: { day0: number; summer: boolean; setupFc: number; setup: number; rateErr: number; setErr: number } | null;
}
export type Sicht = 'tag' | 'nacht' | 'nebel';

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
  private planIn: HTMLInputElement;
  private planKind: HTMLSelectElement;
  private year = new Date().getFullYear();
  private weatherNext: Sicht = 'tag';
  /** Echolot im Cockpit */
  private sounder = el('div', { class: 'pano-sounder', title: 'Echolot: Wassertiefe unter der Oberfläche, darunter der Verlauf der letzten Viertelstunde' });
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
      night: () => !!this.trip?.night, lightSeen: (m, brg, nm) => seenLight(m, brg, nm)?.colour ?? null,
      fog: () => this.trip?.fog ?? null, onSteer: (b) => this.steerTo(b) });
    this.pano.onChange = () => this.onChange?.();
    this.pano.addInstrument(this.sounder);
    const lotBtn = el('button', { type: 'button', class: 'chip', title: 'Echolot ablesen und ins Logbuch schreiben – zum Vergleich mit den Tiefen in der Karte' }, 'Lotung');
    lotBtn.addEventListener('click', () => this.sounding());
    this.pano.addTool(lotBtn);
    const btn = (label: string, cls: string, f: () => void, title = '') => { const b = el('button', { type: 'button', class: cls, title }, label); b.addEventListener('click', f); return b; };
    const close = btn('×', 'm-close', () => h.onClose(), 'Törn schließen (T) – er bleibt erhalten');
    this.mgkIn = el('input', { type: 'text', inputmode: 'decimal', placeholder: '000', autocomplete: 'off', spellcheck: 'false', class: 't-mgk' });
    this.mgkIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.setCourse(); } });
    this.planIn = el('input', { type: 'text', inputmode: 'decimal', placeholder: '000', autocomplete: 'off', spellcheck: 'false', class: 't-mgk t-plan', title: 'Optional: dein Kurs aus der Karte. Die Nachbesprechung prüft dann deine Beschickung.' });
    this.planIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.setCourse(); } });
    this.planKind = el('select', { class: 't-ortart', title: 'Welchen Kurs hast du aus der Karte genommen?' },
      el('option', { value: 'KueG' }, 'KüG'), el('option', { value: 'KdW' }, 'KdW'), el('option', { value: 'rwK' }, 'rwK'));
    this.controls = el('div', { class: 't-controls' },
      el('div', { class: 't-row' }, el('label', {}, 'Steuerkurs MgK'), this.mgkIn, btn('Kurs anlegen', 'chip primary', () => this.setCourse(), 'Enter')),
      el('div', { class: 't-row t-planrow' }, el('label', { title: 'Optional – für die Diagnose in der Nachbesprechung' }, 'aus der Karte'), this.planKind, this.planIn,
        btn('📒', 'chip', () => this.h.openBook('schema'), 'Spickzettel Beschickung (im Bücherschapp)')),
      el('div', { class: 't-row' }, el('label', {}, 'Zeit vergehen lassen'),
        btn('+1', 'chip', () => this.run(1), '1 Minute'), btn('+3', 'chip', () => this.run(3), '3 Minuten'), btn('+10', 'chip', () => this.run(10), '10 Minuten'), btn('+30 min', 'chip', () => this.run(30), '30 Minuten'),
        btn('▶ bis Meldung', 'chip', () => this.run(60, true), 'Weiterfahren, bis etwas passiert: Tonne passiert, Ziel erreicht oder außer Sicht, Echolot-Alarm – höchstens eine Stunde')),
      el('div', { class: 't-row' },
        btn('🎯 Peilen', 'chip', () => this.bearing(), 'Schnell peilen: ein Objekt in der Karte anklicken. Wirklichkeitsnäher: Rundumblick mit Peilkompass (P, im Cockpit)'),
        btn('📍 Ort eintragen', 'chip', () => this.plot(), 'Dann deinen Ort in die Karte setzen'), this.ortArt));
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

  /** Tag, Nacht oder Nebel: der laufende Törn bzw. der nächste */
  get weather(): Sicht { const T = this.trip; return T ? (T.night ? 'nacht' : T.fog ? 'nebel' : 'tag') : this.weatherNext; }
  /** Sicht aus der Kopfleiste. Ein frischer oder beendeter Törn beginnt gleich neu; ein laufender wird nicht ungefragt verworfen. */
  setWeather(v: Sicht) {
    this.weatherNext = v;
    const T = this.trip, name = { tag: 'bei Tag', nacht: 'bei Nacht', nebel: 'im Nebel' };
    if (T && this.weather !== v) {
      const fresh = T.over || (T.mgk === null && !T.steer && T.entries.length <= 1);
      if (fresh) { this.newTrip(); return; }
      this.say(`Der laufende Törn ist ${name[this.weather]}. „Neuer Törn“ beginnt einen ${name[v]}.`, 'warn');
    }
    this.onChange?.();
  }
  /** Boot wählen: ein frischer oder beendeter Törn beginnt gleich neu, ein laufender bleibt */
  private setBoat(id: BoatId) {
    this.boatNext = id;
    const T = this.trip;
    if (!T) return;
    if (T.over || (T.mgk === null && !T.steer && T.entries.length <= 1)) { this.newTrip(); return; }
    this.say(`Der laufende Törn bleibt mit „${T.boat}“. „Neuer Törn“ beginnt mit dem gewählten Boot.`, 'warn');
  }
  /** Rundumblick möglich? (laufender Törn, bei Tag und bei Nacht) */
  get canLook() { const T = this.trip; return !!T && !T.over; }
  /** Cockpit: Rundumblick öffnen, der Ausguck meldet gleich, was in Sicht ist – oder wieder unter Deck */
  cockpit(on: boolean) {
    if (!on) { this.pano.close(); return; }
    if (!this.canLook) return;
    this.lookout();
    this.pano.focus();
    this.onChange?.();
  }
  get cockpitOpen() { return this.pano.isOpen; }
  /** Fernglas oder Peilkompass aus dem Cockpit: öffnet den Rundumblick, falls nötig */
  optic(kind: 'binos' | 'compass', on: boolean) {
    if (on && !this.canLook) return;
    if (on && !this.pano.isOpen) this.pano.open(this.trip!.pos, this.trueHead());
    if (kind === 'binos') this.pano.setBinos(on); else this.pano.setCompass(on);
    if (on) this.pano.focus();
  }
  /** wahre Kursrichtung des Bugs (rw) */
  private trueHead() { const T = this.trip!; return T.steer ? T.head : norm((T.mgk ?? 0) + devCurve(T.mgk ?? 0) + variationIn(this.h.meta, this.year)); }
  /** Kompasskurs, den der Rudergänger bei der wahren Kursrichtung rw am Steuerkompass abliest */
  private compassFor(rw: number) { const mw = norm(rw - variationIn(this.h.meta, this.year)); return Math.round(norm(mw - devCurve(norm(mw - devCurve(mw))))) % 360; }

  // ── Törn anlegen ──
  /** Ansteuerungspunkt je Hafen: nächster Punkt mit mindestens 5 m Wasser und 3,5 m im Umkreis von 0,2 sm */
  private approachPoints(): Point[] {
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
      if (e.lane !== undefined) {
        const lanes = (this.h.data.tss ?? []).filter((t) => t.type === 'lane' && t.orient !== undefined && Math.abs(adiff(t.orient, e.lane!)) < 30);
        let best = Infinity;
        for (const t of lanes) for (let i = 0; i < t.pts.length; i += 2) {
          const c: V = [P.x(t.pts[i]), P.y(t.pts[i + 1])], d = Math.hypot(c[0] - q[0], c[1] - q[1]);
          if (c[0] > 3 && c[1] > 3 && c[0] < P.width - 3 && c[1] < P.height - 3 && d < best) { best = d; q = c; }
        }
      }
      const mm = P.mmPerNm(q[1]);
      search: for (let r = 0; r <= 5; r += 0.2) for (let a = 0; a < 360; a += 15) {
        const c: V = [q[0] + Math.sin((a * Math.PI) / 180) * r * mm, q[1] - Math.cos((a * Math.PI) / 180) * r * mm];
        if (D.at(P.lon(c[0]), P.lat(c[1])) >= 10) { q = c; break search; }
      }
      this.approaches.push({ p: q, name: `${e.name} (${fmtLat(P.lat(q[1]))}, ${fmtLon(P.lon(q[0]))})`, harbour: e.name, see: e });
    }
    return this.approaches;
  }

  private newTrip() {
    const P = this.h.proj, ap = this.approachPoints();
    const len = (r: V[]) => r.slice(1).reduce((s, q, i) => s + rhumb(P, r[i][0], r[i][1], q[0], q[1]).nm, 0);
    const boat = BOATS.find((b) => b.id === this.boatNext)!, draft = boat.draft;
    // Wasserstand der westlichen Ostsee: Westwind drückt Wasser hinaus (niedrig), Ostwind hinein (hoch)
    let levelFc = pick([-0.6, -0.4, -0.3, -0.2, 0, 0, 0.2, 0.3, 0.5]);
    let chosen: { a: Point; b: Point; route: V[]; minDepth: number } | null = null;
    // Gezeitenrevier: die Route darf bei Kartennull flacher sein – dann ist die Tide einzuplanen (siehe Startzeit)
    for (const lv of revier.gezeiten ? [0, 1.5, 2.5].sort(() => Math.random() - 0.5) : [levelFc, 0, 0.3]) {
      const minDepth = revier.gezeiten ? Math.max(1, Math.ceil((draft + 1 - lv) * 2) / 2) : Math.max(3, Math.ceil((draft + 1 - lv) * 2) / 2);
      let R = this.routers.get(minDepth);
      if (!R) { R = new Router(P, this.h.depth, this.h.data.bbox, minDepth); this.routers.set(minDepth, R); }
      // von See nach See ist kein Törn
      const pairs = ap.flatMap((a) => ap.filter((b) => b !== a && !(a.see && b.see)).map((b) => ({ a, b }))).sort(() => Math.random() - 0.5);
      for (const { a, b } of pairs) {
        const key = `${a.harbour}>${b.harbour}@${minDepth}`;
        const near = (h: string) => { const n = HARBOURS.find((x) => x.name === h)?.near; return n ? n * 3 * P.mmPerNm(a.p[1]) : undefined; };
        if (!this.routes.has(key)) this.routes.set(key, R.path(a.p, b.p, near(a.harbour), near(b.harbour)));
        const r = this.routes.get(key);
        if (r && len(r) >= revier.toernNm[0] && len(r) <= revier.toernNm[1]) { chosen = { a, b, route: r, minDepth }; break; }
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
    const night = this.weatherNext === 'nacht';
    // Nebel: Sichtweite 150–400 m (Modell; bei unter 1000 m spricht der Seewetterbericht von Nebel)
    const fog = this.weatherNext === 'nebel' ? rint(3, 8) * 50 : null;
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
    this.logBody.replaceChildren();   // neues Logbuch für den neuen Törn
    this.trip = {
      from: a, to: b, route, date: dateTxt, start,
      wind, leeway: w.bft + 1, fdw: pick([...boat.fdw]), forecast, current,
      t: start, log: Math.round(rnd(2, 40) * 10) / 10, pos: a.p, mgk: null,
      track: [{ t: start, p: a.p }], entries: [], near: new Map(), passed: new Set(), over: null, maxDev: 0,
      night, lights: [], sighted: new Map(), lightNo: 0,
      boat: boat.name, draft, levelFc, level, minDepth, ukcWarned: false,
      fog, steer: null, head: 0, sound: [], mgkMin: 0, tide,
    };
    this.trip.sound.push(this.waterAt(a.p));
    this.addEntry('start', a.see ? `Von See: ${a.name}. Ziel: ${b.name}.` : `Ausgelaufen aus ${a.harbour}, jetzt am ${a.name}. Ziel: ${b.name}.`, { pos: a.p, truth: a.p });
    this.mgkIn.value = '';
    this.pano.close();
    this.debrief.replaceChildren();
    this.lightRow.replaceChildren();
    this.h.setNight(night);
    this.revealed = null;
    this.onChange?.();
    this.renderBrief();
    this.renderStatus();
    this.renderSounder();
    this.say(fog ? 'Plane zuerst mit Bleistift und Kursdreieck – im Nebel steuerst du nach Kompass und Echolot.' : 'Plane zuerst mit Bleistift und Kursdreieck – dann den ersten Kurs anlegen oder im Cockpit auf eine Tonne zuhalten.', '');
    this.draw();
    this.h.focus(this.focusPts());
  }

  private renderBrief() {
    const T = this.trip!;
    const leeTxt = `bei halbem Wind etwa ${T.leeway}°, hoch am Wind etwas mehr, vor dem Wind keine`;
    this.brief.replaceChildren(el('details', { class: 'l-intro t-briefing', open: '' },
      el('summary', {}, `${T.night ? '🌙 ' : T.fog ? '🌫️ ' : ''}${T.from.harbour} → ${T.to.harbour}`),
      el('div', { class: 'l-given-text' },
        el('p', {}, T.from.see ? `${T.date}, ${fmtTime(T.start)} Uhr${this.zone()}: ${T.from.see.von} Position: ${T.from.name}.` : `${T.date}, ${fmtTime(T.start)} Uhr${this.zone()}: Du bist aus ${T.from.harbour} ausgelaufen und stehst am ${T.from.name}.`),
        el('p', {}, T.to.see ? `Ziel: ${T.to.name}. ${T.to.see.nach}` : `Ziel: ${T.to.name}.`),
        el('p', {}, `Boot: ${T.boat}, Tiefgang ${kn1(T.draft)} m, unter Segeln und Maschine ${kn1(T.fdw)} kn durchs Wasser. Abdrift ${leeTxt}. Das Echolot im Cockpit zeigt die Wassertiefe; unter ${kn1(T.draft + 0.5)} m gibt es Alarm.`),
        T.tide ? el('p', {}, `Gezeiten: Hoch- und Niedrigwasser findest du im Gezeitenkalender (Helgoland, Zeiten in MEZ) und mit den Gezeitenunterschieden; den Strom im Stromatlas – alles im Bücherschapp. Die Karte zeigt Tiefen unter Seekartennull, grüne Flächen fallen trocken. Wasserstandsvorhersage: ${Math.abs(T.tide.setupFc) < 0.05 ? 'Wasserstand wie vorausberechnet' : `etwa ${Math.round(Math.abs(T.tide.setupFc) * 100)} cm ${T.tide.setupFc > 0 ? 'höher' : 'niedriger'} als vorausberechnet (${T.tide.setupFc > 0 ? 'Wind von See staut Wasser in die Deutsche Bucht' : 'ablandiger Wind drückt Wasser hinaus'})`}.`) : el('p', {}, `Wasserstand: ${T.levelFc === 0 ? 'etwa normal (Kartennull)' : `${T.levelFc > 0 ? '+' : '−'}${Math.round(Math.abs(T.levelFc) * 100)} cm gegenüber Kartennull ${T.levelFc < 0 ? '– der Westwind der letzten Tage hat Wasser aus der Ostsee gedrückt' : '– nach Ostwind ist mehr Wasser in der westlichen Ostsee'}`}. Die Karte zeigt Tiefen bei Kartennull.`),
        el('p', {}, `Wetterbericht: Wind ${windName(T.wind.from)} ${T.wind.bft} Bft (${T.wind.txt}).`),
        T.tide ? null : el('p', {}, `Stromvorhersage: setzt etwa ${fmtCourse(T.forecast.set)} mit ${kn1(T.forecast.rate)} kn – Angaben ohne Gewähr.`),
        el('p', {}, 'Kompass: Ablenkungstabelle im Bücherschapp. Peilungen mit dem Handpeilkompass (ohne Ablenkung).'),
        T.fog ? el('p', {}, `Nebel: Sicht etwa ${T.fog} m. Was weiter weg ist, sieht niemand – Tonnen tauchen erst kurz vorher auf. Nach Kompass steuern, koppeln und mit dem Echolot die Tiefenlinien der Karte prüfen.`) : null,
        T.night ? el('p', {}, 'Nachtfahrt: Zu sehen sind nur Feuer. Der Ausguck meldet Farbe und Richtung; den Takt beobachtest du selbst im Rundumblick und stoppst die Wiederkehr – welches Feuer es ist, findest du mit Karte und Leuchtfeuerverzeichnis (L) heraus. Unbeleuchtete Tonnen sieht niemand.') : null),
      el('p', { class: 't-howto' }, 'So geht es: Route planen (Bleistift, Kursdreieck). Dann entweder einen Kurs beschicken (Spickzettel im Bücherschapp) und als MgK anlegen – trägst du den Kurs aus der Karte mit ein, prüft die Nachbesprechung deine Beschickung – oder im Cockpit (C) mit dem Peilkompass eine Tonne, ein Feuer oder eine Landmarke anvisieren und „Darauf zuhalten“: der Rudergänger korrigiert laufend, nur der Strom versetzt dich noch. Zeit vergehen lassen, im engen Fahrwasser in kleinen Schritten oder „bis Meldung“. Nach Kompass gesteuert heißt: koppeln, peilen, Orte eintragen. Im Cockpit meldet der Ausguck, was in Sicht ist – seine Meldung steht als Standlinie (Peilung und geschätzter Abstand) in der Karte, zwei Objekte geben eine Kreuzpeilung –, und das Echolot zeigt die Tiefe. Am Ziel (oder bei „Törn beenden“) zeigt die Nachbesprechung, wo du wirklich warst.')));
  }

  private renderStatus() {
    const T = this.trip!;
    this.status.replaceChildren(
      el('span', {}, el('b', {}, fmtTime(T.t)), ' Uhr'),
      el('span', {}, 'Logge ', el('b', {}, `${kn1(T.log)} sm`)),
      T.steer ? el('span', {}, 'Kurs ', el('b', {}, `auf ${T.steer.label}`), ` (liegt an ${fmtCourse(this.compassFor(T.head))})`)
        : el('span', {}, 'MgK ', el('b', {}, T.mgk === null ? '—' : fmtCourse(T.mgk))));
    this.controls.querySelectorAll('button, input, select').forEach((b) => { (b as HTMLButtonElement).disabled = !!T.over && !(b as HTMLElement).textContent?.includes('Ablenkung'); });
  }

  /** Kartentiefe am Ort; im betonnten Fahrwasser mindestens dessen Solltiefe (das Raster ist für schmale Rinnen zu grob) */
  private chartDepth(p: V): number {
    const P = this.h.proj, d = this.h.depth.at(P.lon(p[0]), P.lat(p[1]));
    if (revier.gezeiten) return Number.isFinite(d) ? d : 0;   // Tiefen unter SKN, negativ = trockenfallend
    if (!(d >= FAIRWAY_DEPTH)) {
      this.fair ??= new Fairways(this.h.data.marks, P, (q) => this.h.onLand(P.lon(q[0]), P.lat(q[1])));
      if (this.fair.inside(p)) return FAIRWAY_DEPTH;
    }
    return d > 0 ? d : 0;
  }
  /** Wassertiefe am Ort (Kartentiefe + Wasserstand) */
  private waterAt(p: V): number {
    const T = this.trip!;
    if (!T.tide) return this.chartDepth(p) + T.level;
    const P = this.h.proj;
    return this.chartDepth(p) + heightAt(P.lon(p[0]), P.lat(p[1]), this.abs(T.t)) + T.tide.setup;
  }
  /** Zeitpunkt (ms UTC) zur Bordzeit t (min) */
  private abs(t: number): number { return this.trip!.tide!.day0 + t * 60e3; }
  /** Zeitzone der Bordzeit im Gezeitenrevier */
  private zone(): string { const T = this.trip!; return T.tide ? (T.tide.summer ? ' MESZ' : ' MEZ') : ''; }
  /** Strom am Ort: im Gezeitenrevier aus dem Modell (vorhergesagt) bzw. mit Abweichung (tatsächlich) */
  private currentAt(p: V, t: number, real: boolean): { set: number; rate: number } {
    const T = this.trip!;
    if (!T.tide) return real ? T.current : T.forecast;
    const P = this.h.proj, c = streamAt(P.lon(p[0]), P.lat(p[1]), this.abs(t));
    return real ? { set: norm(c.set + T.tide.setErr), rate: c.rate * T.tide.rateErr } : { set: Math.round(c.set / 5) * 5 % 360, rate: Math.round(c.rate * 10) / 10 };
  }

  /** Echolot: aktuelle Tiefe groß, darunter der Verlauf; rot unter der Alarmschwelle */
  private renderSounder() {
    const T = this.trip;
    if (!T) return;
    const d = Math.max(0, T.sound[T.sound.length - 1] ?? this.waterAt(T.pos)), alarm = T.draft + 0.5;
    const hs = T.sound.slice(-15), max = Math.max(alarm + 2, ...hs) * 1.1, W = 120, H = 34;
    const x = (i: number) => (hs.length < 2 ? W : (i / (hs.length - 1)) * W), y = (v: number) => (Math.max(0, v) / max) * H;
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'snd-graph');
    // Grund von oben (Oberfläche) nach unten: je tiefer, desto weiter unten
    const ground = `M0 ${H}` + hs.map((v, i) => `L${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('') + `L${W} ${H}Z`;
    svg.innerHTML = `<path d="${ground}" fill="#7a5a32"/><line x1="0" x2="${W}" y1="${y(alarm)}" y2="${y(alarm)}" stroke="#ff5a4a" stroke-dasharray="3 2" stroke-width="0.8"/>`;
    this.sounder.classList.toggle('alarm', d < alarm);
    this.sounder.replaceChildren(el('div', { class: 'snd-label' }, 'Echolot'), el('div', { class: 'snd-val' }, kn1(d), el('small', {}, ' m')), svg);
  }
  private sounding() {
    const T = this.trip;
    if (!T || T.over) return;
    this.addEntry('info', T.tide ? `Lotung: ${kn1(Math.max(0, T.sound[T.sound.length - 1] ?? this.waterAt(T.pos)))} m Wassertiefe` : `Lotung: ${kn1(Math.max(0, T.sound[T.sound.length - 1] ?? this.waterAt(T.pos)))} m Wassertiefe (Wasserstand ${T.levelFc >= 0 ? '+' : '−'}${Math.round(Math.abs(T.levelFc) * 100)} cm vorhergesagt)`, { truth: T.pos });
    this.say('Lotung im Logbuch. Wassertiefe minus Wasserstand ergibt die Kartentiefe – passt sie zu deinem Ort?', '');
  }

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
    const pv = this.planIn.value.trim() ? parseCourse(this.planIn.value) : null;
    if (this.planIn.value.trim() && pv === null) { this.say('Kurs aus der Karte dreistellig in Grad, z. B. 052 – oder das Feld leer lassen.', 'warn'); return; }
    T.mgk = Math.round(v) % 360;
    T.steer = null;
    this.mgkIn.value = fmtCourse(T.mgk).replace('°', '');
    const kind = this.planKind.value as PlanKind;
    const diag = pv === null ? undefined : this.diagnose(T.mgk, Math.round(pv) % 360, kind);
    this.planIn.value = '';
    this.addEntry('kurs', `Kurs angelegt: MgK ${fmtCourse(T.mgk)}${diag ? ` (${diag.plan})` : ''}`, { diag });
    const det = this.brief.querySelector('details');
    if (det && T.entries.filter((e) => e.kind === 'kurs').length === 1) det.open = false;
    this.say(`MgK ${fmtCourse(T.mgk)} liegt an. Zeit vergehen lassen, unterwegs koppeln und peilen.`, '');
    this.renderStatus();
  }

  /** Beschickung prüfen: aus dem Plan den richtigen MgK rechnen (mit Vorhersage, nicht mit dem wahren Strom) und die typischen
   *  Einzelfehler durchspielen – Vorzeichen verdreht oder Beschickung vergessen. Der nächstliegende erklärt den angelegten MgK. */
  private diagnose(mgk: number, plan: number, kind: PlanKind): Diag {
    const T = this.trip!, mw = mwFor(this.h.meta, this.year);
    const name = { rwK: 'rwK', KdW: 'KdW', KueG: 'KüG' }[kind], planTxt = `${name} ${fmtCourse(plan)} aus der Karte`;
    // Abdrift wie im Briefing: halber Wind = Angabe, hoch am Wind etwas mehr, vor dem Wind keine (Modell des Törns)
    const bwAt = (rwk: number) => { const rel = adiff(T.wind.from, rwk); if (Math.abs(rel) >= 160) return 0; const lw = Math.round(T.leeway * Math.abs(Math.sin((rel * Math.PI) / 180)) * (Math.abs(rel) < 60 ? 1.3 : 1)); return rel < 0 ? lw : -lw; };
    type Err = 'ok' | 'bs0' | 'bw0' | 'bw-' | 'mw0' | 'mw-' | 'abl0' | 'abl-';
    const chain = (e: Err) => {
      let kdw = plan;
      if (kind === 'KueG' && e !== 'bs0') kdw = holdAgainst(plan, T.fdw, this.currentAt(T.pos, T.t, false))?.kdw ?? plan;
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
    if (best.e !== 'ok' && best.d <= tol - 2) return { plan: planTxt, ok: false, text: `MgK ${fmtCourse(mgk)} aus ${planTxt}: ${why[best.e]}. ${ref}` };
    return { plan: planTxt, ok: false, text: `MgK ${fmtCourse(mgk)} aus ${planTxt}: passt nicht – ${Math.round(Math.abs(adiff(mgk, right)))}° daneben, kein einzelner typischer Fehler erkennbar. ${ref} Schema Schritt für Schritt prüfen.` };
  }

  /** aus dem Rundumblick: Rudergänger hält auf das Objekt zu */
  private steerTo(b: { at: [number, number]; mark: Mark; label: string }) {
    const T = this.trip;
    if (!T || T.over) return;
    const P = this.h.proj, p: V = [P.x(b.at[0]), P.y(b.at[1])];
    T.steer = { p, m: b.mark, label: b.label };
    T.head = rhumb(P, T.pos[0], T.pos[1], p[0], p[1]).course;
    this.addEntry('kurs', `Halten auf ${b.label} zu (liegt an ${fmtCourse(this.compassFor(T.head))})`, { obj: p, blind: true });
    const det = this.brief.querySelector('details');
    if (det && det.open) det.open = false;
    this.say(`Der Rudergänger hält auf ${b.label} zu. Zeit vergehen lassen – angehalten wird, wenn es erreicht ist oder außer Sicht gerät.`, '');
    this.renderStatus();
    this.draw();
  }
  /** Zuhalten beenden: der zuletzt anliegende Kompasskurs bleibt stehen */
  private dropSteer(why: string) {
    const T = this.trip!;
    T.mgk = this.compassFor(T.head);
    this.mgkIn.value = fmtCourse(T.mgk).replace('°', '');
    this.addEntry('kurs', `${T.steer!.label} ${why} – weiter mit MgK ${fmtCourse(T.mgk)}`);
    const lbl = T.steer!.label;
    T.steer = null;
    return `${lbl[0].toUpperCase()}${lbl.slice(1)} ${why}: weiter mit MgK ${fmtCourse(T.mgk)}. Neuen Kurs anlegen oder auf das nächste Objekt zuhalten.`;
  }

  /** dt Minuten segeln, in 10-s-Schritten; hält bei Grundberührung, am Ziel, am Kartenrand, wenn das Zielobjekt erreicht
   *  oder außer Sicht ist – mit untilEvent auch, sobald der Ausguck etwas meldet */
  private run(dt: number, untilEvent = false) {
    const T = this.trip;
    if (!T || T.over) return;
    this.revealed = null;
    if (T.mgk === null && !T.steer) { this.say('Erst einen Kurs anlegen (MgK) – oder im Cockpit mit dem Peilkompass auf ein Objekt zuhalten.', 'warn'); this.mgkIn.focus(); return; }
    const P = this.h.proj, D = this.h.depth, [s0, w0, n0, e0] = this.h.data.bbox;
    const buoys = this.h.data.marks.filter((m) => m.type.startsWith('buoy') && markName(m) && (!T.night || m.light));
    const step = 1 / 6, n = Math.round(dt / step), t0 = T.t;
    let stop = '', curNow: { set: number; rate: number } | null = null;
    for (let i = 0; i < n && !T.over && !stop; i++) {
      // Zuhalten: der Bug zeigt immer auf das Objekt – Abdrift und Strom versetzen trotzdem, der Weg wird ein Bogen
      if (T.steer) T.head = rhumb(P, T.pos[0], T.pos[1], T.steer.p[0], T.steer.p[1]).course;
      else T.mgkMin += step;
      const head = T.steer ? T.head : norm(T.mgk! + devCurve(T.mgk!) + variationIn(this.h.meta, this.year));
      if (!T.steer) T.head = head;
      const rel = adiff(T.wind.from, head), lw = Math.abs(rel) < 160 ? T.leeway * Math.abs(Math.sin((rel * Math.PI) / 180)) * (Math.abs(rel) < 60 ? 1.3 : 1) : 0;
      const kdw = norm(head + (rel < 0 ? lw : -lw));
      const k = P.mmPerNm(T.pos[1]) * (step / 60);
      const cur = i % 6 === 0 || !curNow ? (curNow = this.currentAt(T.pos, T.t, true)) : curNow;
      const vx = Math.sin((kdw * Math.PI) / 180) * T.fdw + Math.sin((cur.set * Math.PI) / 180) * cur.rate;
      const vy = -Math.cos((kdw * Math.PI) / 180) * T.fdw - Math.cos((cur.set * Math.PI) / 180) * cur.rate;
      T.pos = [T.pos[0] + vx * k, T.pos[1] + vy * k];
      T.t += step; T.log = Math.round((T.log + T.fdw * (step / 60)) * 1000) / 1000;
      if (i % 6 === 5 || i === n - 1) T.track.push({ t: T.t, p: T.pos });
      const lon = P.lon(T.pos[0]), lat = P.lat(T.pos[1]);
      if (lon < w0 || lon > e0 || lat < s0 || lat > n0) { T.track.push({ t: T.t, p: T.pos }); this.addEntry('info', 'Kartenrand erreicht – hier endet die Übungskarte.'); this.finish('rand'); break; }
      const water = this.waterAt(T.pos);
      if (i % 6 === 5) { T.sound.push(water); if (T.sound.length > 60) T.sound.shift(); }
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
          T.sound.push(water);
          if (T.steer) this.dropSteer('nicht weiter angesteuert (Echolot-Alarm)');
          this.renderStatus(); this.renderSounder(); this.draw();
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
          if (!c || r.nm < c.d) T.near.set(m, { d: r.nm, t: T.t, p: T.pos, side: adiff(r.course, head) < 0 ? 'an Backbord' : 'an Steuerbord', rw: norm(head + (adiff(r.course, head) < 0 ? -90 : 90)) });
        } else if (c) {
          T.passed.add(m); T.near.delete(m);
          const meters = Math.max(20, Math.round((c.d * 1852) / 10) * 10);
          this.addEntry('tonne', `Ausguck: ${markName(m)!.split(' auf ')[0]} ${c.side}, etwa ${meters} m (${fmtTime(c.t)})`, { truth: c.p, obj: bp, lines: [{ obj: bp, rw: Math.round(c.rw / 5) * 5 % 360, nm: meters / 1852, label: 'querab' }] });
          if (untilEvent) stop = 'Der Ausguck meldet eine passierte Tonne.';
        }
      }
      if (T.steer) {
        // am Objekt (gut 50 m) angekommen; jede Minute prüfen, ob es noch zu sehen ist
        const r = rhumb(P, T.pos[0], T.pos[1], T.steer.p[0], T.steer.p[1]);
        if (r.nm < 0.03) stop = this.dropSteer('erreicht');
        else if (i % 6 === 5 && !this.inSight(T.steer.m, r.course, r.nm)) stop = this.dropSteer('außer Sicht');
      }
      if (rhumb(P, T.pos[0], T.pos[1], T.to.p[0], T.to.p[1]).nm < 0.15) {
        this.addEntry('ziel', T.to.see ? `${T.to.name.split(' (')[0]} erreicht.` : `Ansteuerungspunkt ${T.to.harbour} erreicht.`, { truth: T.pos });
        this.finish('ziel'); break;
      }
    }
    if (T.sound.length && T.t - t0 < 1) T.sound.push(this.waterAt(T.pos));
    if (!T.over) this.say(stop ? `${fmtTime(T.t)} Uhr – ${stop}` : `${fmtTime(T.t)} Uhr – ${Math.round(T.t - t0)} min vergangen. Wo stehst du jetzt?`, '');
    this.renderStatus();
    this.renderSounder();
    this.draw();
  }

  private bugTxt() { const T = this.trip!; return T.steer ? ` (Bug liegt an ${fmtCourse(this.compassFor(T.head))})` : T.mgk === null ? '' : ` (Bug liegt an MgK ${fmtCourse(T.mgk)})`; }

  /** ist das Objekt vom Boot aus zu sehen (Nebel, Kimm, Land davor; nachts nur ein Feuer im eigenen Sektor)? */
  private inSight(m: Mark, brg: number, nm: number) {
    const T = this.trip!;
    if (T.night && !seenLight(m, brg, nm)) return false;
    return this.pano.sees(T.pos, m);
  }

  private bearing() {
    const T = this.trip;
    if (!T || T.over) return;
    if (T.night) { this.say('Nachts erst ins Cockpit (C), der Ausguck meldet die Feuer – dann die gemeldeten Feuer (L1 …) peilen.', 'warn'); return; }
    this.say('Peilobjekt in der Karte anklicken (Leuchtturm, Kirche, Windrad, Tonne …).', '');
    this.h.pick((q) => {
      const P = this.h.proj, tol = 4; // mm in der Karte
      const cands = this.h.data.marks.map((m) => ({ m, p: [P.x(m.lon), P.y(m.lat)] as V, name: peilName(m) ?? markName(m)?.split(' auf ')[0] ?? null, buoy: m.type.startsWith('buoy') }))
        .filter((c) => c.name).map((c) => ({ ...c, d: Math.hypot(c.p[0] - q[0], c.p[1] - q[1]) })).filter((c) => c.d < tol).sort((a, b) => a.d - b.d);
      const c = cands[0];
      if (!c) { this.say('Dort ist kein peilbares Objekt – genauer auf das Symbol klicken.', 'warn'); return; }
      const r = rhumb(P, T.pos[0], T.pos[1], c.p[0], c.p[1]);
      const range = Math.min(T.fog ? T.fog / 1852 : 99, c.buoy ? 2 : c.m.type === 'light_major' ? 12 : 8);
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
    const head = this.trueHead();
    if (T.night) { this.pano.open(T.pos, head); return this.nightLookout(head); }
    this.pano.open(T.pos, head);
    const vis = T.fog ? T.fog / 1852 : 1;
    const seen = this.h.data.marks.filter((m) => m.type.startsWith('buoy') && markName(m))
      .map((m) => { const p: V = [P.x(m.lon), P.y(m.lat)]; return { m, p, r: rhumb(P, T.pos[0], T.pos[1], p[0], p[1]) }; })
      .filter((x) => x.r.nm <= vis && (!T.fog || this.pano.sees(T.pos, x.m))).sort((a, b) => a.r.nm - b.r.nm).slice(0, 4);
    if (!seen.length) { this.addEntry('info', T.fog ? 'Ausguck: nichts in Sicht – nur Nebel.' : 'Ausguck: keine Tonne in Sicht.'); this.say(T.fog ? `Nichts in Sicht – die Sicht reicht nur etwa ${T.fog} m.` : 'Keine Tonne in Sicht (weiter als etwa 1 sm).', ''); return; }
    const parts = seen.map((x, i) => {
      const rel = Math.round(adiff(x.r.course, head) / 10) * 10, kbl = Math.max(1, Math.round(x.r.nm * 10 * rnd(0.85, 1.15)));
      const side = rel === 0 ? 'recht voraus' : Math.abs(rel) === 180 ? 'recht achteraus' : `${Math.abs(rel)}° an ${rel < 0 ? 'Backbord' : 'Steuerbord'}`;
      return { text: `T${i + 1} ${markName(x.m)!.split(' auf ')[0]}: ${side}, etwa ${kbl} kbl`, p: x.p, line: { obj: x.p, rw: norm(head + rel), nm: kbl / 10, label: `T${i + 1}` } };
    });
    this.addEntry('info', `Ausguck${this.bugTxt()}: ${parts.map((x) => x.text).join(' · ')}`, { seen: parts.map((x) => x.p), lines: parts.map((x) => x.line) });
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
    this.addEntry('info', `Ausguck${this.bugTxt()}: ${vis.map((x, i) => `L${T.lights[i].no} ${T.lights[i].text}, ${rel(x)}`).join(' · ')}`);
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
    if (how === 'grund' && T.tide) {
      const P0 = this.h.proj, end = T.track[T.track.length - 1].p, kt = this.chartDepth(end), hh = heightAt(P0.lon(end[0]), P0.lat(end[1]), this.abs(T.t));
      tips.push(`Dort ${kt < 0 ? `fällt der Grund ${kn1(-kt)} m trocken` : `ist die Kartentiefe ${kn1(kt)} m`}, die Höhe der Gezeit war ${kn1(hh)} m${Math.abs(T.tide.setup) >= 0.05 ? `, dazu ${T.tide.setup > 0 ? '+' : '−'}${Math.round(Math.abs(T.tide.setup) * 100)} cm Windstau` : ''}. Benötigte Höhe der Gezeit = Tiefgang + Sicherheit − Kartentiefe: hier ${kn1(T.draft + 0.5 - kt)} m. Mit Gezeitenkalender, Gezeitenunterschieden und Zwölferregel ausrechnen, wann genug Wasser ist – oder außen herum.`);
    }
    if (how === 'grund' && !T.tide && T.level < -0.15) tips.push(`Der Wasserstand lag ${Math.round(-T.level * 100)} cm unter Kartennull – überall war es so viel flacher als in der Karte. Mindest-Kartentiefe = Tiefgang + Sicherheitsabstand − Wasserstand: hier ${kn1(T.draft + 0.5 - T.level)} m.`);
    if (how === 'grund') tips.push('Vor dem Anlegen eines Kurses die ganze Kurslinie auf Flachs prüfen und Abstand halten – Strom und Abdrift versetzen dich seitlich. Gefährliche Seiten mit einer Sicherheitslinie (z. B. der 5-m-Linie) abgrenzen.');
    // Koppel-Hinweise nur, wenn ein guter Teil der Fahrt nach Kompass gesteuert war; nach Sicht genügt gelegentlich ein Ort
    const koppel = T.mgkMin >= 30;
    if (koppel && !orte.length) tips.push('Kein einziger Ort im Logbuch. Koppeln heißt: regelmäßig – mindestens stündlich und bei jeder Kursänderung – einen Ort eintragen.');
    else if (koppel && gap > 65) tips.push(`Die längste Zeit ohne eingetragenen Ort waren ${Math.round(gap)} min. Nach Kompass gesteuert: mindestens stündlich und bei jeder Kursänderung einen Ort eintragen.`);
    else if (!koppel && !orte.length && dur > 30) tips.push('Kein Ort im Logbuch. Auch beim Fahren nach Sicht gelegentlich den Ort eintragen (z. B. „Tonne querab“) – falls Nebel aufzieht, ist das der Startpunkt fürs Koppeln.');
    if (koppel && !peil) tips.push('Keine Peilung genommen. Ein Koppelort wird mit jeder Stunde ungenauer; zwei Peilungen geben einen beobachteten Ort.');
    if (T.fog && koppel) tips.push('Im Nebel hilft das Echolot: eine Lotung mit der Karte vergleichen (Wasserstand abziehen) oder einer Tiefenlinie folgen.');
    if (worst && worst.d > 0.3) tips.push(`Am weitesten daneben warst du um ${fmtTime(worst.e.t)} Uhr: ${fmtNm(worst.d)}. Strom und Abdrift mitgekoppelt? Den Ort mit Peilungen bestätigt?`);
    if (this.h.data.tss?.length) tips.push(...checkTss(this.h.data.tss, P, T.track.map((x) => x.p)));
    const diags = T.entries.filter((e) => e.diag).map((e) => e.diag!);
    if (!diags.length && T.mgkMin >= 30) tips.push('Tipp: beim Kurs anlegen den Kurs aus der Karte (KüG, KdW oder rwK) mit eintragen – dann prüft die Nachbesprechung deine Beschickung.');
    if (orte.length && worst && worst.d <= 0.3) tips.push('Deine Orte lagen alle innerhalb von 0,3 sm vom wahren Ort – saubere Navigation.');
    this.debrief.replaceChildren(
      el('div', { class: 'l-head' }, 'Nachbesprechung'),
      el('div', { class: 't-stats' },
        el('div', {}, 'Fahrzeit', el('b', {}, `${Math.floor(dur / 60)} h ${String(Math.round(dur % 60)).padStart(2, '0')} min`)),
        el('div', {}, 'Logge', el('b', {}, fmtNm(T.log - T.entries[0].log))),
        el('div', {}, 'Orte', el('b', {}, String(orte.length))),
        el('div', {}, 'Peilungen', el('b', {}, String(peil))),
        el('div', {}, 'nach Kompass', el('b', {}, `${Math.round(T.mgkMin)} min`)),
        el('div', {}, 'mittlere Abweichung', el('b', {}, orte.length ? fmtNm(mean) : '—')),
        el('div', {}, 'größte Abweichung', el('b', {}, worst ? fmtNm(worst.d) : '—'))),
      el('p', {}, T.tide ? `Der Strom wechselte mit der Tide; das Modell im Stromatlas lag um bis zu ${Math.round(Math.abs(T.tide.rateErr - 1) * 100)} % in der Stärke und ${Math.round(Math.abs(T.tide.setErr))}° in der Richtung daneben. Missweisung ${this.year}: ${fmtCourse(mwFor(this.h.meta, this.year)).replace(/^0+/, '')} E gerundet.` : `Der Strom setzte tatsächlich ${fmtCourse(T.current.set)} mit ${fmtKn(T.current.rate)} (Vorhersage ${fmtCourse(T.forecast.set)}, ${kn1(T.forecast.rate)} kn). Missweisung ${this.year}: ${fmtCourse(mwFor(this.h.meta, this.year)).replace(/^0+/, '')} E gerundet.`),
      el('ul', { class: 't-tips' }, ...tips.map((x) => el('li', {}, x))),
      ...(diags.length ? [el('div', { class: 'l-head' }, 'Beschickung'), el('ul', { class: 't-tips' },
        ...diags.map((d) => el('li', { class: d.ok ? 't-ok' : 't-bad' }, `${d.ok ? '✓' : '✗'} ${d.text}`)))] : []),
      ...(T.night && T.sighted.size ? [el('div', { class: 'l-head' }, 'Gesichtete Feuer'), el('ul', { class: 't-tips' },
        ...[...T.sighted].map(([no, m]) => el('li', {}, `L${no}: ${peilName(m) ?? markName(m)?.split(' auf ')[0] ?? 'Feuer'}${m.name && !(peilName(m) ?? '').includes(m.name) ? ` (${m.name})` : ''} – ${fmtLat(m.lat)}, ${fmtLon(m.lon)}`)))] : []),
      el('p', { class: 't-legend' }, `In der Karte: rot der wahre Track (Punkte zur vollen Stunde), orange deine Orte (Strich: gekoppelt, Dreieck: gegisst, Kreis: beobachtet) – die dünnen roten Linien verbinden sie mit dem wahren Ort zur selben Zeit. Grün gestrichelt: ein Vorschlag für eine sichere Route (überall mindestens ${kn1(T.minDepth)} m Kartentiefe, mit etwas Abstand zum Flachen).`));
    this.renderStatus();
    this.draw();
    this.h.focus([...T.track.map((x) => x.p), ...orte.map((e) => e.pos!), T.to.p]);
    const P0 = this.panel;
    requestAnimationFrame(() => P0.scrollTo({ top: P0.scrollHeight, behavior: 'smooth' }));
  }

  /** Standlinie vom Objekt zurück zum Boot (Gegenpeilung), Abstandsbogen am geschätzten Abstand */
  private sightLine(l: Sight): SVGElement[] {
    const mm = this.h.proj.mmPerNm(l.obj[1]), back = ((l.rw + 180) * Math.PI) / 180;
    const at = (nm: number, a = back): V => [l.obj[0] + Math.sin(a) * nm * mm, l.obj[1] - Math.cos(a) * nm * mm];
    const len = Math.max(l.nm * 1.6, l.nm + 0.15), end = at(len), r = l.nm * mm, da = (10 * Math.PI) / 180;
    const a0 = at(l.nm, back - da), a1 = at(l.nm, back + da), mid = at(len * 0.55);
    const col = '#b26b00';
    return [
      s('path', { d: `M${l.obj.join(' ')}L${end.join(' ')}`, stroke: col, 'stroke-width': 0.35, 'stroke-dasharray': '1.6 0.8', fill: 'none' }),
      s('path', { d: `M${a0.join(' ')}A${r} ${r} 0 0 1 ${a1.join(' ')}`, stroke: col, 'stroke-width': 0.45, fill: 'none' }),
      s('text', { x: mid[0] + 1.2, y: mid[1] - 1, 'font-size': 2.6, fill: col, stroke: '#fff', 'stroke-width': 0.5, 'paint-order': 'stroke', 'font-family': FONT },
        `${l.label} ${fmtCourse(l.rw)} rw · ${kn1(l.nm * 10)} kbl`),
    ];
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
    for (const [pt, txt] of [[T.from, `Start ${T.from.see ? T.from.name.split(' (')[0] : T.from.harbour}`], [T.to, `Ziel ${T.to.see ? T.to.name.split(' (')[0] : T.to.harbour}`]] as const) {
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
    // Meldungen des Ausgucks als Standlinien: Peilung (Seitenpeilung + anliegender Kurs) und geschätzter Abstand –
    // die letzte Meldung; mit zwei Objekten ergibt das eine Kreuzpeilung. Gezeichnet werden die gemeldeten, gerundeten Werte.
    const last = [...T.entries].reverse().find((e) => e.lines);
    if (last && !T.over) for (const l of last.lines!) this.layer.append(...this.sightLine(l));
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
