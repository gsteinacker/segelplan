import type { BoatPreset, SailRole, WindState } from '../model/types';
import { buildRig, DEFAULT_TRIMS, type RigGeom } from '../model/rig';
import { computeAero, KN, MESH_COARSE, type SailResult } from './aero';
import { hydroCenterX } from './hydro';
import { heuristicTrims } from './vpp';

// Segelkräfte für das Hafenmodell: dieselbe Wirbelgitter-Rechnung wie im Segelplan, mit Autotrimm.
// Sie enthält auch den Windwiderstand von Rumpf, Masten und Drähten.
// Die Rechnung kennt nur Wind von Steuerbord; Backbordbug wird gespiegelt. Ergebnisse werden auf
// einem Raster (Windwinkel, Windstärke, Fahrt, Krängung) zwischengespeichert – so kostet ein
// Physikschritt meist nur einen Tabellenzugriff, und neu gerechnet wird nur bei neuen Zuständen.

/** Segelkräfte bootsfest (x voraus, y nach Backbord), Momente um die Bootsmitte */
export interface SailForce {
  X: number; Y: number; N: number;
  /** Krängungsmoment (N·m), positiv = krängt nach Backbord */
  heel: number;
  /** Anteil killender Segelfläche 0..1 (für Anzeige/Ton) */
  luff: number;
  /** je Segelgruppe: tatsächlicher Schotwinkel (°, + = nach Lee, − = back) und Zustand */
  head: SheetState | null;
  main: SheetState | null;
  mizzen: SheetState | null;
}

export interface SheetState {
  sheet: number;
  /** killender bzw. abgerissener Flächenanteil 0..1 */
  luff: number; sep: number;
}

/**
 * Schoten: null = Autotrimm, sonst Schotwinkel zur Mittschiffslinie (°) – so weit lässt die Schot das
 * Segel nach Lee. Mehr als bis in den Wind geht es nicht (dann killt es). back: Vorsegel auf der Luvseite.
 */
export interface SheetSet { head: number | null; main: number | null; mizzen?: number | null; back?: boolean }

const HEAD = ['jib', 'jib2', 'foresail'] as const;
const AFT = ['main', 'mizzen'] as const;
/** Schot je Achtersegel: Groß bzw. Besan */
const sheetOf = (sh: SheetSet, r: 'main' | 'mizzen') => (r === 'main' ? sh.main : sh.mizzen ?? null);

export interface SailModel {
  /**
   * twa: wahrer Windwinkel zur Bootsachse (rad), positiv = Wind von Steuerbord;
   * tws: wahrer Wind in 10 m Höhe (m/s); u: Fahrt voraus (m/s); heel: Krängung (rad, positiv = nach Backbord)
   */
  at(twa: number, tws: number, u: number, heel: number, sheets?: SheetSet): SailForce;
  /** Zahl der bisher gerechneten Zustände (Test/Diagnose) */
  readonly computed: number;
  /** Segelform und Strömung zum letzten at()-Aufruf (für die Darstellung), mirror = Wind von Backbord */
  lastVisual(): SailVisual | null;
}

export interface SailVisual { key: string; rig: RigGeom; sails: SailResult[]; mirror: boolean }

const STEP_TWA = 2, STEP_TWS = 0.5, STEP_U = 0.2, STEP_HEEL = 2, STEP_SHEET = 2;
/** Schotwinkel einer backgehaltenen Fock (nach Luv) */
const BACK_SHEET = 12;
/** so viele Grad vor dem scheinbaren Wind fängt ein Segel an auszuwehen */
const FLAG_MARGIN = 4;
/** unter LOW_U·Rumpfgeschwindigkeit lässt die Crew am Wind das achterste Segel auswehen */
const LOW_U = 0.15;
/** scheinbarer Windwinkel hoch am Wind (°): so dicht stehen die Schoten höchstens */
const CLOSE_AWA = 26;
const AUTO: SheetSet = { head: null, main: null };
const keyOf = (k: number[], sh: SheetSet) => `${k.join('|')}|${sh.head ?? 'a'}|${sh.main ?? 'a'}|${sh.mizzen ?? 'a'}|${sh.back ? 'b' : ''}`;

export function buildSailModel(boat: BoatPreset): SailModel {
  const cache = new Map<string, SailForce>();
  let computed = 0;
  // Darstellung: nur die zuletzt gerechneten Zustände (Segelform ist groß, die Kräfte-Tabelle nicht)
  const visuals = new Map<string, { rig: RigGeom; sails: SailResult[] }>();
  let last: { k: number[]; mirror: boolean; sh: SheetSet } | null = null;
  // Tiefe des hydrodynamischen Druckpunkts unter Wasser: Hebel der Kielkraft im Krängungsmoment (wie im Segelplan)
  const depth = 0.45 * boat.hull.draft;
  const xClr = hydroCenterX(boat);
  const hullSpeed = 0.4 * Math.sqrt(9.81 * boat.hull.lwl);
  const rigRoles = buildRig(boat, DEFAULT_TRIMS).sails.map((g) => g.role);
  const hasHead = HEAD.some((r) => rigRoles.includes(r));
  const aftmost: SailRole | null = rigRoles.includes('mizzen') ? 'mizzen' : boat.rig.rigType === 'schoner' && rigRoles.includes('main') ? 'main' : null;

  function raw(twaDeg: number, twsKn: number, u: number, heelDeg: number, sh: SheetSet) {
    const wind: WindState = { mode: 'segeln', tws: twsKn, twa: twaDeg, aws: 0, awa: 0, crew: 0 };
    // Autotrimm nach dem tatsächlichen scheinbaren Wind (halbe Masthöhe), nicht nach einer geschätzten Fahrt:
    // aus dem Stand stehen die Schoten sonst viel zu dicht – das Boot drückt nur seitwärts und schießt in den Wind.
    const tw = (twsKn * KN) * Math.pow(0.6, 0.11), ta = (twaDeg * Math.PI) / 180;
    const awa = (Math.atan2(tw * Math.sin(ta), tw * Math.cos(ta) + u) * 180) / Math.PI;
    // Dichter als am Wind holt keine Crew: Luvt das Boot (Wende, Aufschießer) über den Am-Wind-Kurs hinaus an,
    // bleiben die Schoten stehen und die Segel fangen an zu killen – statt den Bug weiter vom Wind wegzuziehen
    const trims = heuristicTrims(boat, DEFAULT_TRIMS, { ...wind, mode: 'windkanal', awa: Math.max(awa, CLOSE_AWA) });
    // Im Wind (Wende, Aufschießer): Vorsegel loswerfen, es killt; das dichte Groß hilft beim Anluven.
    // Ein dichtgeholtes Vorsegel würde den Bug sonst wieder vom Wind wegdrücken. Losgeworfen richtet sich
    // das Segel nach dem Wind aus (Schot ≈ scheinbarer Windwinkel) – es killt, statt quer zu stehen.
    // Ein Segel, das weiter offen ist, als der Wind es trägt, steht nicht: Es weht aus wie eine Fahne,
    // flach und ohne Auftrieb (die Wölbung entsteht erst durch den Druck). Die Rechnung gäbe einem
    // gewölbten Profil bei null Anstellwinkel noch vollen Auftrieb – also flach stellen, dann killt es.
    const free = Math.max(0, awa) - FLAG_MARGIN;
    const flog = new Set<SailRole>();
    const set = (r: SailRole, sheet: number) => {
      if (sheet >= free) { trims[r].sheet = Math.max(0, awa); trims[r].camber = 0.03; flog.add(r); }
      else trims[r].sheet = sheet;
    };
    if (sh.head !== null && !sh.back) for (const r of HEAD) set(r, sh.head);
    if (sh.back) for (const r of HEAD) trims[r].sheet = -BACK_SHEET;
    // Wenig Fahrt am Wind (nach der Wende, beim Anfahren): Das Ruder greift noch nicht, das achterste Segel
    // drückt das Heck nach Lee und den Bug in den Wind. Die Crew lässt es auswehen, bis das Boot läuft –
    // den Besan der Ketsch, das Großsegel des Schoners. (Bei der Slup trägt das Groß den Vortrieb.)
    if (aftmost && sheetOf(sh, aftmost === 'mizzen' ? 'mizzen' : 'main') === null && awa < 75 && u < LOW_U * hullSpeed) set(aftmost, 180);
    // Ohne ziehendes Vorsegel fehlt dem Groß der Düseneffekt: Die Crew fiert es auf ≈ 17° Anstellwinkel
    const noHead = sh.back || !hasHead || HEAD.some((r) => flog.has(r));
    for (const r of AFT) {
      const man = sheetOf(sh, r);
      if (man !== null) set(r, man);
      else if (noHead && !flog.has(r)) trims[r].sheet = Math.max(trims[r].sheet, awa - 17);
    }
    const rig = buildRig(boat, trims);
    for (const g of rig.sails) if (flog.has(g.role)) g.flog = true;
    const a = computeAero({ boat, rig, wind, heel: heelDeg, speed: u, mesh: MESH_COARSE });
    computed++;
    const ph = (heelDeg * Math.PI) / 180;
    const visKey = keyOf([twaDeg, twsKn, u, heelDeg], sh);
    let luff = 0, area = 0;
    for (const s of a.sails) for (const st of s.strips) { luff += st.luff * st.area; area += st.area; }
    // Backgehaltene Fock: Die Rechnung lässt ein von Luv angeströmtes Segel killen (ohne Kraft). Back an den
    // Wanten liegt es aber prall wie eine Platte quer zum Wind und drückt den Bug vom Wind weg.
    let bX = 0, bY = 0, bN = 0, bHeel = 0;
    if (sh.back) {
      const aws = Math.hypot(tw * Math.cos(ta) + u, tw * Math.sin(ta));
      const q = 0.5 * 1.225 * aws * aws;
      const alpha = ((Math.max(0, awa) + BACK_SHEET) * Math.PI) / 180; // Wind zur Sehne der Fock
      const cb = Math.cos((BACK_SHEET * Math.PI) / 180), sb = Math.sin((BACK_SHEET * Math.PI) / 180);
      for (const x of a.sails) {
        if (!(HEAD as readonly string[]).includes(x.geom.role)) continue;
        const F = q * x.area * 1.15 * Math.sin(Math.min(Math.PI / 2, alpha));
        let cx = 0, cy = 0; const n = x.grid.length / 3;
        for (let i = 0; i < n; i++) { cx += x.grid[i * 3]; cy += x.grid[i * 3 + 1]; }
        cx /= n; cy /= n;
        bX -= F * sb; bY += F * cb; bN += F * cb * cx; bHeel += F * cb * (cy + depth);
        for (const st of x.strips) { st.luff = 0; st.telltale = 'gut'; } // Darstellung: steht prall
      }
    }
    const group = (roles: readonly string[]): SheetState | null => {
      const ss = a.sails.filter((x) => roles.includes(x.geom.role));
      if (!ss.length) return null;
      let l = 0, sp = 0, ar = 0;
      for (const x of ss) for (const st of x.strips) { l += st.luff * st.area; sp += st.sep * st.area; ar += st.area; }
      return { sheet: trims[ss[0].geom.role].sheet, luff: l / ar, sep: sp / ar };
    };
    visuals.set(visKey, { rig, sails: a.sails });
    if (visuals.size > 48) visuals.delete(visuals.keys().next().value!);
    return {
      X: a.drive + bX,
      Y: a.side + bY, // Seitenkraft nach Lee = Backbord bei Wind von Steuerbord
      // Giermoment der Segelrechnung gilt um den Lateralschwerpunkt (positiv = leegierig, Bug nach Bb);
      // um die Bootsmitte kommt die Seitenkraft mal dessen Lage dazu. Der bei Krängung in Lee
      // angreifende Vortrieb (luvgierig) steckt schon darin.
      N: a.yawMoment + a.side * xClr + bN,
      heel: a.heelMoment + a.side * depth * Math.cos(ph) + bHeel,
      luff: area > 0 ? luff / area : 0,
      head: group(HEAD), main: group(['main']), mizzen: group(['mizzen']),
    };
  }

  return {
    get computed() { return computed; },
    lastVisual() {
      if (!last) return null;
      const key = keyOf(last.k, last.sh);
      let v = visuals.get(key);
      if (!v) { raw(last.k[0], last.k[1], last.k[2], last.k[3], last.sh); v = visuals.get(key)!; }
      return { key, rig: v.rig, sails: v.sails, mirror: last.mirror };
    },
    at(twa, tws, u, heel, sheets = AUTO) {
      // auf Wind von Steuerbord abbilden
      const port = twa < 0;
      const sgn = port ? -1 : 1;
      const twaDeg = Math.min(180, Math.abs((twa * 180) / Math.PI));
      const heelLee = Math.max(0, sgn * heel) * (180 / Math.PI); // Krängung nach Luv: wie aufrecht
      const q = (v: number, s: number) => Math.round(v / s) * s;
      const k = [q(twaDeg, STEP_TWA), q(tws / KN, STEP_TWS), q(Math.max(0, u), STEP_U), q(heelLee, STEP_HEEL)];
      if (k[1] < 0.25) { last = null; return { X: 0, Y: 0, N: 0, heel: 0, luff: 0, head: null, main: null, mizzen: null }; }
      const qs = (v: number | null | undefined) => (v === null || v === undefined ? null : q(v, STEP_SHEET));
      const sh: SheetSet = { head: qs(sheets.head), main: qs(sheets.main), mizzen: qs(sheets.mizzen), back: !!sheets.back };
      last = { k, mirror: port, sh };
      const key = keyOf(k, sh);
      let r = cache.get(key);
      if (!r) {
        if (cache.size > 20000) cache.clear();
        r = raw(k[0], k[1], k[2], k[3], sh);
        cache.set(key, r);
      }
      return { X: r.X, Y: sgn * r.Y, N: sgn * r.N, heel: sgn * r.heel, luff: r.luff, head: r.head, main: r.main, mizzen: r.mizzen };
    },
  };
}
