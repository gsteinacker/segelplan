import type { BoatPreset, WindState } from '../model/types';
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
}

export interface SailModel {
  /**
   * twa: wahrer Windwinkel zur Bootsachse (rad), positiv = Wind von Steuerbord;
   * tws: wahrer Wind in 10 m Höhe (m/s); u: Fahrt voraus (m/s); heel: Krängung (rad, positiv = nach Backbord)
   */
  at(twa: number, tws: number, u: number, heel: number): SailForce;
  /** Zahl der bisher gerechneten Zustände (Test/Diagnose) */
  readonly computed: number;
  /** Segelform und Strömung zum letzten at()-Aufruf (für die Darstellung), mirror = Wind von Backbord */
  lastVisual(): SailVisual | null;
}

export interface SailVisual { key: string; rig: RigGeom; sails: SailResult[]; mirror: boolean }

const STEP_TWA = 2, STEP_TWS = 0.5, STEP_U = 0.2, STEP_HEEL = 2;

export function buildSailModel(boat: BoatPreset): SailModel {
  const cache = new Map<string, Omit<SailForce, 'luff'> & { luff: number }>();
  let computed = 0;
  // Darstellung: nur die zuletzt gerechneten Zustände (Segelform ist groß, die Kräfte-Tabelle nicht)
  const visuals = new Map<string, { rig: RigGeom; sails: SailResult[] }>();
  let last: { k: number[]; mirror: boolean } | null = null;
  // Tiefe des hydrodynamischen Druckpunkts unter Wasser: Hebel der Kielkraft im Krängungsmoment (wie im Segelplan)
  const depth = 0.45 * boat.hull.draft;
  const xClr = hydroCenterX(boat);

  function raw(twaDeg: number, twsKn: number, u: number, heelDeg: number) {
    const wind: WindState = { mode: 'segeln', tws: twsKn, twa: twaDeg, aws: 0, awa: 0, crew: 0 };
    // Autotrimm nach dem tatsächlichen scheinbaren Wind (halbe Masthöhe), nicht nach einer geschätzten Fahrt:
    // aus dem Stand stehen die Schoten sonst viel zu dicht – das Boot drückt nur seitwärts und schießt in den Wind.
    const tw = (twsKn * KN) * Math.pow(0.6, 0.11), ta = (twaDeg * Math.PI) / 180;
    const awa = (Math.atan2(tw * Math.sin(ta), tw * Math.cos(ta) + u) * 180) / Math.PI;
    const trims = heuristicTrims(boat, DEFAULT_TRIMS, { ...wind, mode: 'windkanal', awa });
    // Im Wind (Wende, Aufschießer): Vorsegel loswerfen, es killt; das dichte Groß hilft beim Anluven.
    // Ein dichtgeholtes Vorsegel würde den Bug sonst wieder vom Wind wegdrücken. Losgeworfen richtet sich
    // das Segel nach dem Wind aus (Schot ≈ scheinbarer Windwinkel) – es killt, statt quer zu stehen.
    const fly = Math.max(0, Math.min(1, (28 - awa) / 8));
    if (fly > 0) for (const r of ['jib', 'jib2', 'foresail'] as const) trims[r].sheet += fly * (Math.max(0, awa) + 2 - trims[r].sheet);
    const rig = buildRig(boat, trims);
    const a = computeAero({ boat, rig, wind, heel: heelDeg, speed: u, mesh: MESH_COARSE });
    computed++;
    const ph = (heelDeg * Math.PI) / 180;
    let luff = 0, area = 0;
    for (const s of a.sails) for (const st of s.strips) { luff += st.luff * st.area; area += st.area; }
    visuals.set(`${twaDeg}|${twsKn}|${u}|${heelDeg}`, { rig, sails: a.sails });
    if (visuals.size > 48) visuals.delete(visuals.keys().next().value!);
    return {
      X: a.drive,
      Y: a.side, // Seitenkraft nach Lee = Backbord bei Wind von Steuerbord
      // Giermoment der Segelrechnung gilt um den Lateralschwerpunkt (positiv = leegierig, Bug nach Bb);
      // um die Bootsmitte kommt die Seitenkraft mal dessen Lage dazu. Der bei Krängung in Lee
      // angreifende Vortrieb (luvgierig) steckt schon darin.
      N: a.yawMoment + a.side * xClr,
      heel: a.heelMoment + a.side * depth * Math.cos(ph),
      luff: area > 0 ? luff / area : 0,
    };
  }

  return {
    get computed() { return computed; },
    lastVisual() {
      if (!last) return null;
      const key = last.k.join('|');
      let v = visuals.get(key);
      if (!v) { raw(last.k[0], last.k[1], last.k[2], last.k[3]); v = visuals.get(key)!; }
      return { key, rig: v.rig, sails: v.sails, mirror: last.mirror };
    },
    at(twa, tws, u, heel) {
      // auf Wind von Steuerbord abbilden
      const port = twa < 0;
      const sgn = port ? -1 : 1;
      const twaDeg = Math.min(180, Math.abs((twa * 180) / Math.PI));
      const heelLee = Math.max(0, sgn * heel) * (180 / Math.PI); // Krängung nach Luv: wie aufrecht
      const q = (v: number, s: number) => Math.round(v / s) * s;
      const k = [q(twaDeg, STEP_TWA), q(tws / KN, STEP_TWS), q(Math.max(0, u), STEP_U), q(heelLee, STEP_HEEL)];
      if (k[1] < 0.25) { last = null; return { X: 0, Y: 0, N: 0, heel: 0, luff: 0 }; }
      last = { k, mirror: port };
      const key = k.join('|');
      let r = cache.get(key);
      if (!r) {
        if (cache.size > 20000) cache.clear();
        r = raw(k[0], k[1], k[2], k[3]);
        cache.set(key, r);
      }
      return { X: r.X, Y: sgn * r.Y, N: sgn * r.N, heel: sgn * r.heel, luff: r.luff };
    },
  };
}
