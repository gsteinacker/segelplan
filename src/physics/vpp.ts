import type { BoatPreset, SailRole, Trims, WindState } from '../model/types';
import { buildRig, SCHOT_MAX } from '../model/rig';
import { computeAero, KN, MESH_FINE, type AeroResult, type Mesh } from './aero';
import { buildHydro, resistance, rightingMoment, type HydroModel, type Resistance } from './hydro';

export interface VppResult {
  aero: AeroResult;
  hydro: HydroModel;
  res: Resistance | null;
  speed: number;   // m/s
  heel: number;    // Grad
  vmg: number;     // m/s über Grund (mit Abdrift; positiv = Höhe gutmachend, Richtung Wind)
  rightingMoment: number;
  heelMomentTotal: number;
  converged: boolean;
  trims: Trims;
}

export interface VppOptions {
  mesh?: Mesh;
  maxIter?: number;
  start?: { speed: number; heel: number };
}

export function solveVPP(boat: BoatPreset, trims: Trims, wind: WindState, opt: VppOptions = {}): VppResult {
  const r = solveVPPOnce(boat, trims, wind, opt);
  if (opt.start || wind.mode === 'windkanal' || (r.converged && !r.aero.degenerate)) return r;
  // Mehrdeutigkeit (überzogener vs. schneller Zweig): zweiter Start, das konvergierte schnellere Ergebnis zählt
  const hs = r.hydro.hullSpeed;
  const alts = [solveVPPOnce(boat, trims, wind, { ...opt, start: { speed: hs * 0.5, heel: 20 } }), solveVPPOnce(boat, trims, wind, { ...opt, start: { speed: hs * 1.0, heel: 5 } })];
  let best = r;
  for (const a of alts) {
    const good = (x: VppResult) => (x.converged ? 1 : 0) + (x.aero.degenerate ? 0 : 1);
    if (good(a) > good(best) || (good(a) === good(best) && a.speed > best.speed)) best = a;
  }
  return best;
}

function solveVPPOnce(boat: BoatPreset, trims: Trims, wind: WindState, opt: VppOptions = {}): VppResult {
  const hydro = buildHydro(boat);
  const rig = buildRig(boat, trims);
  const mesh = opt.mesh ?? MESH_FINE;
  if (wind.mode === 'windkanal') {
    const aero = computeAero({ boat, rig, wind, heel: 0, speed: 0, mesh });
    return { aero, hydro, res: null, speed: 0, heel: 0, vmg: 0, rightingMoment: 0, heelMomentTotal: aero.heelMoment, converged: true, trims };
  }
  let V = opt.start?.speed ?? hydro.hullSpeed * 0.85;
  let phi = opt.start?.heel ?? 10;
  const maxIter = opt.maxIter ?? 20;
  let aero!: AeroResult;
  let res: Resistance | null = null;
  let converged = false;
  let mh = 0, rm = 0;
  const depth = 0.45 * boat.hull.draft;
  let bestResid = Infinity, bestV = V, bestPhi = phi;
  for (let it = 0; it < maxIter; it++) {
    aero = computeAero({ boat, rig, wind, heel: phi, speed: V, mesh });
    const side = Math.max(0, aero.side);
    // Geschwindigkeit: Vortrieb = Widerstand
    let Vn = 0;
    const drive = aero.drive;
    const R = (v: number) => resistance(boat, hydro, v, side, phi, aero.yawMoment).total;
    if (drive > R(0.05)) {
      let lo = 0.05, hi = hydro.hullSpeed * 3;
      if (drive > R(hi)) Vn = hi;
      else {
        for (let k = 0; k < 40; k++) {
          const mid = (lo + hi) / 2;
          if (R(mid) < drive) lo = mid; else hi = mid;
        }
        Vn = (lo + hi) / 2;
      }
    }
    // Krängung: aufrichtendes = krängendes Moment
    const ph0 = (phi * Math.PI) / 180;
    const mAero = aero.heelMoment;
    const heelAt = (p: number) => {
      const pr = (p * Math.PI) / 180;
      const scale = (Math.cos(pr) * Math.cos(pr)) / Math.max(0.05, Math.cos(ph0) * Math.cos(ph0));
      return (mAero + side * depth * Math.cos(ph0)) * scale;
    };
    let phn = 0;
    if (heelAt(0) > rightingMoment(boat, hydro, 0, wind.crew)) {
      let lo = 0, hi = 85;
      for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2;
        if (rightingMoment(boat, hydro, mid, wind.crew) < heelAt(mid)) lo = mid; else hi = mid;
      }
      phn = (lo + hi) / 2;
    } else if (heelAt(0) < 0) {
      phn = 0;
    }
    const dV = Vn - V, dP = phn - phi;
    // bestes Zwischenergebnis merken (kleinstes Residuum) – die Streifen-Ablösung macht die Kräfte leicht sprunghaft
    const resid = Math.abs(dV) / Math.max(0.5, V) + Math.abs(dP) / 10;
    if (resid < bestResid) { bestResid = resid; bestV = V; bestPhi = phi; }
    const w = it < 6 ? 1 : it < 12 ? 0.6 : 0.35; // zunehmende Dämpfung gegen Pendeln
    V = V + 0.65 * w * dV;
    phi = phi + 0.55 * w * dP;
    mh = heelAt(phi);
    rm = rightingMoment(boat, hydro, phi, wind.crew);
    if (Math.abs(dV) < 0.01 && Math.abs(dP) < 0.15 && it > 1) { converged = true; break; }
  }
  if (!converged && bestResid < Infinity) { V = bestV; phi = bestPhi; }
  aero = computeAero({ boat, rig, wind, heel: phi, speed: V, mesh });
  if (!converged) {
    // Nicht konvergiert (z. B. killendes Segel springt zwischen Zuständen): Fahrt konsistent aus dem
    // letzten Vortrieb bestimmen, damit Vortrieb = Widerstand gilt und nichts „geschenkt“ wird.
    const side = Math.max(0, aero.side);
    const R = (v: number) => resistance(boat, hydro, v, side, phi, aero.yawMoment).total;
    let Vc = 0;
    if (aero.drive > R(0.05)) {
      let lo = 0.05, hi = hydro.hullSpeed * 3;
      for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (R(mid) < aero.drive) lo = mid; else hi = mid; }
      Vc = (lo + hi) / 2;
    }
    V = Math.min(V, Vc);
  }
  res = resistance(boat, hydro, V, Math.max(0, aero.side), phi, aero.yawMoment);
  // VMG über Grund: Das Boot läuft um die Abdrift tiefer, als es durchs Wasser zeigt (wahrer Windwinkel + Abdrift)
  const vmg = V * Math.cos(((wind.twa + (res.leeway ?? 0)) * Math.PI) / 180);
  return { aero, hydro, res, speed: V, heel: phi, vmg, rightingMoment: rm, heelMomentTotal: mh, converged, trims };
}

// ---- Optimierung des Trimms ----------------------------------------------------

export const MESH_OPT: Mesh = { nc: 4, ns: 6 };

type Key = 'sheet' | 'twist' | 'camber' | 'draft';
const STEP: Record<Key, number> = { sheet: 5, twist: 5, camber: 0.025, draft: 0.06 };

function limits(role: SailRole, key: Key, passat: boolean): [number, number] {
  switch (key) {
    case 'sheet': return role === 'jib2' && passat ? [-100, 0] : [-3, role === 'jib' || role === 'jib2' || role === 'foresail' ? SCHOT_MAX.vorn : SCHOT_MAX.achtern];
    case 'twist': return [0, 32];
    case 'camber': return [0.04, 0.2];
    case 'draft': return [0.3, 0.55];
  }
}

export interface OptimizeOptions {
  keys?: Key[];
  passes?: number;
  objective?: 'speed' | 'drive';
  fine?: boolean;
}

/** Strafe für Überschreiten der Krängungsgrenze und – falls gesetzt – der Rudergrenze (m/s). */
export function limitPenalty(r: { heel: number; res: Resistance | null }, wind: WindState): number {
  const overHeel = Math.max(0, r.heel - (wind.maxHeel ?? 25));
  const overHelm = wind.maxHelm === undefined ? 0 : Math.max(0, (r.res?.helm ?? 0) - wind.maxHelm);
  // Rudergrenze schärfer: sie wird nur von Aufgaben gesetzt und soll dort verlässlich gelten
  return 0.02 * overHeel * overHeel + 0.2 * overHelm * overHelm;
}

/** Bewertung eines Ergebnisses beim Vergleich zweier Optimierungsläufe (Worker). */
export function trimScore(r: VppResult, wind: WindState): number {
  return wind.mode === 'windkanal' ? r.aero.drive : r.speed - limitPenalty(r, wind);
}

/** „Perfekter Trimm“: zwei Startpunkte (aktueller Trimm und Faustregel), der bessere gewinnt. */
export function bestTrim(boat: BoatPreset, trims: Trims, wind: WindState): Trims {
  const a = optimizeTrim(boat, trims, wind);
  const b = optimizeTrim(boat, heuristicTrims(boat, trims, wind), wind);
  return trimScore(solveVPP(boat, a, wind), wind) >= trimScore(solveVPP(boat, b, wind), wind) ? a : b;
}

/** Mustersuche nach dem schnellsten Trimm (max. Bootsgeschwindigkeit bei gegebenem wahren Windwinkel). */
export function optimizeTrim(boat: BoatPreset, trims: Trims, wind: WindState, o: OptimizeOptions = {}): Trims {
  const keys = o.keys ?? ['sheet', 'twist', 'camber', 'draft'];
  const passes = o.passes ?? 3;
  const roles = [...new Set(buildRig(boat, trims).sails.map((s) => s.role))];
  const passat = boat.rig.secondJib === 'passat';
  let best: Trims = JSON.parse(JSON.stringify(trims));
  let start = { speed: buildHydro(boat).hullSpeed * 0.85, heel: 10 };
  let mesh: Mesh = MESH_OPT;
  const hs = buildHydro(boat).hullSpeed;
  const drifting = (x: VppResult) => (x.res?.leeway ?? 0) >= 24.9 || x.speed < 0.25 * hs;
  const score = (t: Trims): number => {
    let r = solveVPP(boat, t, wind, { mesh, maxIter: 6, start });
    // Der Warmstart mit der Fahrt der vorigen Probe kann im „Treibzustand“ (Kiel überzogen, Abdrift am
    // Anschlag) gefangen halten: dann zusätzlich aus Fahrt heraus rechnen und das Schnellere nehmen.
    if (wind.mode === 'segeln' && drifting(r)) {
      const alt = solveVPP(boat, t, wind, { mesh, maxIter: 10, start: { speed: hs * 0.6, heel: 10 } });
      if (alt.speed > r.speed) r = alt;
    }
    if (r.aero.degenerate) return -1e6;
    const sep = r.aero.sails.reduce((a, s) => a + (s.sepMean + s.luffMean) * s.area, 0) / Math.max(1, r.aero.sails.reduce((a, s) => a + s.area, 0));
    if (wind.mode === 'windkanal') return r.aero.drive * (1 - 0.05 * sep) - 0.02 * Math.abs(r.aero.side);
    start = { speed: r.speed, heel: r.heel };
    // kleine Strafe für abgelöste/killende Fläche: bei gleicher Fahrt wird der saubere Trimm bevorzugt
    return r.speed * (1 - 0.03 * sep) - 0.0004 * Math.max(0, Math.abs(r.res?.helm ?? 0) - 4) ** 2 - limitPenalty(r, wind);
  };
  let bestScore = score(best);
  // Globaler Vorab-Scan: alle Schoten gemeinsam versetzen, Twist gemeinsam setzen (gegen lokale Optima)
  if (keys.includes('sheet')) {
    const base: Trims = JSON.parse(JSON.stringify(best));
    for (const dSheet of [-12, -6, 0, 6, 12, 20, 30]) {
      for (const tw of keys.includes('twist') ? [6, 14, 24] : [null]) {
        const cand: Trims = JSON.parse(JSON.stringify(base));
        for (const role of roles) {
          const [lo, hi] = limits(role, 'sheet', passat);
          const sign = role === 'jib2' && passat ? -1 : 1;
          cand[role].sheet = Math.max(lo, Math.min(hi, base[role].sheet + sign * dSheet));
          if (tw !== null) cand[role].twist = tw;
        }
        const sc = score(cand);
        if (sc > bestScore) { best = cand; bestScore = sc; }
      }
    }
  }
  const steps: Record<Key, number> = { ...STEP };
  const fine = o.fine ?? true;
  for (let pass = 0; pass < passes + (fine ? 1 : 0); pass++) {
    if (fine && pass === passes) {
      // Schlussrunde auf dem feinen Gitter (wie die Anzeige)
      mesh = MESH_FINE;
      bestScore = score(best);
    }
    for (const role of roles) {
      for (const key of keys) {
        const [lo, hi] = limits(role, key, passat);
        for (const dir of [1, -1]) {
          let improved = true;
          let guard = 0;
          while (improved && guard++ < 6) {
            improved = false;
            const cand: Trims = JSON.parse(JSON.stringify(best));
            const nv = Math.max(lo, Math.min(hi, cand[role][key] + dir * steps[key]));
            if (nv === cand[role][key]) break;
            cand[role][key] = nv;
            const sc = score(cand);
            if (sc > bestScore + 1e-4) { best = cand; bestScore = sc; improved = true; }
          }
        }
      }
    }
    for (const k of keys) steps[k] /= 2;
  }
  return best;
}

/** Faustregel-Start: Segel je nach scheinbarem Wind auffieren. */
export function heuristicTrims(boat: BoatPreset, trims: Trims, wind: WindState): Trims {
  const t: Trims = JSON.parse(JSON.stringify(trims));
  // Fahrt grob schätzen – am Wind und bei wenig Wind deutlich unter Rumpfgeschwindigkeit –,
  // daraus den scheinbaren Windwinkel. (Mit pauschal 80 % Rumpfgeschwindigkeit wurde der scheinbare
  // Wind am Wind zu spitz geschätzt, die Schoten zu dicht: Segel überzogen, Boot im Treibzustand.)
  const hs = 0.4 * Math.sqrt(9.81 * boat.hull.lwl);
  const tw = wind.tws * KN;
  const twaC = Math.max(30, Math.min(180, wind.twa));
  const course = twaC < 90 ? 0.45 + 0.55 * Math.sin(((twaC - 30) / 60) * (Math.PI / 2)) : 1 - 0.25 * ((twaC - 90) / 90);
  const v = hs * Math.min(1, course) * Math.min(1, Math.pow(wind.tws / 14, 0.6));
  const a = (wind.twa * Math.PI) / 180;
  const awa = wind.mode === 'windkanal' ? wind.awa : (Math.atan2(tw * Math.sin(a), tw * Math.cos(a) + v) * 180) / Math.PI;
  // Schotwinkel relativ zum scheinbaren Wind (aus optimierten Trimms mehrerer Boote abgeleitet):
  // Vorsegel am Wind ≈ 8° darunter, raumschots bis ≈ 20°; Groß/Besan ≈ 20°, raumschots ≈ 30°.
  // Das Schonersegel steht hinter dem Klüver im abgelenkten Strom und wird wie ein Vorsegel gefahren.
  const k = Math.max(0, Math.min(1, (awa - 35) / 50));
  const offHead = 8 + 12 * k;
  // Ab ≈ 10 kn Wind am Wind das Groß/den Besan entlasten (Traveller nach Lee), sonst krängt und treibt das Boot
  const depower = Math.max(0, Math.min(8, (wind.tws - 10) * 2)) * (1 - k);
  const offAft = 20 + 10 * k - depower;
  const twist = Math.max(6, Math.min(24, 6 + 0.35 * (awa - 30)));
  for (const r of Object.keys(t) as SailRole[]) {
    const head = r === 'jib' || r === 'jib2';
    const off = head ? offHead : r === 'foresail' ? offHead + 3 : offAft;
    t[r].sheet = Math.max(head ? 10 : 2, Math.min(head ? SCHOT_MAX.vorn : SCHOT_MAX.achtern, awa - off));
    t[r].twist = twist;
  }
  if (boat.rig.secondJib === 'passat') t.jib2.sheet = -Math.max(10, Math.min(95, awa - 20));
  return t;
}

export interface PolarPoint { tws: number; twa: number; speed: number; heel: number; leeway: number }

export function polarPoint(boat: BoatPreset, trims: Trims, tws: number, twa: number, crew: number): PolarPoint {
  const wind: WindState = { mode: 'segeln', tws, twa, aws: 0, awa: 0, crew };
  let t = heuristicTrims(boat, trims, wind);
  t = optimizeTrim(boat, t, wind, { keys: ['sheet', 'twist'], passes: 2, fine: false });
  const r = solveVPP(boat, t, wind, { mesh: MESH_OPT, maxIter: 10 });
  return { tws, twa, speed: r.speed / KN, heel: r.heel, leeway: r.res?.leeway ?? 0 };
}
