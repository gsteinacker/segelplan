import type { BoatPreset, ManoeuvreTrim } from '../model/types';
import { buildManeuverParams, initialState, KN, RUDDER_MAX, step, type Environment, type ManeuverParams } from './maneuver';

// Probefahrt: Standardmanöver, die sich auf dem Wasser nachmessen lassen (GPS, Kompass, Uhr).
// Aus gemessenen Werten werden die Abgleichfaktoren des Modells (ManoeuvreTrim) bestimmt.

export const TRIM_MIN = 0.2, TRIM_MAX = 5;
const DT = 1 / 60; // für die Probefahrt genügt ein gröberer Schritt
const CALM: Environment = { windSpeed: 0, windFrom: 0, current: [0, 0] };

export type TrialId = 'vmax' | 'stop' | 'turn' | 'walk' | 'drift';

export interface TrialDef {
  id: TrialId;
  label: string;
  unit: string;
  /** wie man es an Bord misst */
  how: string;
  /** welcher Faktor diese Messung vor allem bestimmt */
  factor: keyof ManoeuvreTrim;
  /** Richtung: wächst der Messwert mit dem Faktor? */
  increasing: boolean;
}

export const TRIALS: TrialDef[] = [
  { id: 'vmax', label: 'Höchstfahrt voraus', unit: 'kn', factor: 'power', increasing: true,
    how: 'Glattes Wasser, wenig Wind: Vollgas voraus, Fahrt über Grund (GPS) auf Hin- und Rückweg ablesen und mitteln.' },
  { id: 'stop', label: 'Stoppweg aus 4 kn', unit: 'm', factor: 'astern', increasing: false,
    how: 'Mit 4 kn geradeaus, dann Gashebel voll zurück. Weg bis zum Stillstand: aus dem GPS-Track oder in Bootslängen schätzen.' },
  { id: 'turn', label: 'Drehkreis bei 3 kn', unit: 'm', factor: 'rudder', increasing: false,
    how: 'Mit 3 kn Ruder hart Backbord, Gas so lassen. Durchmesser des Kreises aus dem GPS-Track (Plotter) nach der ersten vollen Runde.' },
  { id: 'walk', label: 'Radeffekt: 10 s halb zurück', unit: '°', factor: 'walk', increasing: true,
    how: 'Aus dem Stand, Ruder mittschiffs, Hebel halb zurück. Kursänderung nach 10 s am Kompass (Betrag, Richtung notieren).' },
  { id: 'drift', label: 'Treibfahrt bei 15 kn Wind', unit: 'kn', factor: 'windage', increasing: true,
    how: 'Maschine aus, Boot frei treiben lassen (es legt sich meist quer). Fahrt über Grund am GPS; bei anderem Wind wird auf 15 kn umgerechnet.' },
];

/** Gashebel, bei dem das Boot geradeaus die Fahrt v (m/s) läuft */
function throttleFor(p: ManeuverParams, v: number): number {
  let lo = 0, hi = 1;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    const s = initialState(); s.u = v; s.throttle = mid;
    for (let t = 0; t < 40; t += DT) step(p, s, { throttle: mid, rudder: 0 }, CALM, [], DT);
    if (s.u < v) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

export function runTrial(p: ManeuverParams, id: TrialId): number {
  switch (id) {
    case 'vmax': {
      const s = initialState(); s.u = p.hm.hullSpeed * 0.8; s.throttle = 1;
      for (let t = 0; t < 90; t += DT) step(p, s, { throttle: 1, rudder: 0 }, CALM, [], DT);
      return s.u / KN;
    }
    case 'stop': {
      const v = Math.min(4 * KN, runTrial(p, 'vmax') * KN * 0.9);
      const th = throttleFor(p, v);
      const s = initialState(); s.u = v; s.throttle = th;
      let t = 0;
      for (; t < 60 && s.u > 0.02; t += DT) step(p, s, { throttle: -1, rudder: 0 }, CALM, [], DT);
      return Math.hypot(s.x, s.y);
    }
    case 'turn': {
      const v = 3 * KN;
      const th = throttleFor(p, v);
      const s = initialState(); s.u = v; s.throttle = th;
      let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
      for (let t = 0; t < 240; t += DT) {
        step(p, s, { throttle: th, rudder: RUDDER_MAX }, CALM, [], DT);
        // erst nach der ersten vollen Runde messen (eingeschwungen)
        if (s.psi > 2 * Math.PI) {
          minx = Math.min(minx, s.x); maxx = Math.max(maxx, s.x); miny = Math.min(miny, s.y); maxy = Math.max(maxy, s.y);
        }
        if (s.psi > 4 * Math.PI) break;
      }
      return isFinite(minx) ? ((maxx - minx) + (maxy - miny)) / 2 : NaN;
    }
    case 'walk': {
      const s = initialState();
      for (let t = 0; t < 10; t += DT) step(p, s, { throttle: -0.5, rudder: 0 }, CALM, [], DT);
      return Math.abs((s.psi * 180) / Math.PI);
    }
    case 'drift': {
      const s = initialState();
      const env: Environment = { windSpeed: 15 * KN, windFrom: -Math.PI / 2, current: [0, 0] };
      let sum = 0, n = 0;
      for (let t = 0; t < 120; t += DT) {
        step(p, s, { throttle: 0, rudder: 0 }, env, [], DT);
        if (t > 60) { sum += Math.hypot(s.u, s.v); n++; }
      }
      return sum / n / KN;
    }
  }
}

export function withTrim(b: BoatPreset, trim: ManoeuvreTrim): BoatPreset {
  return { ...b, hull: { ...b.hull, manoeuvre: { ...b.hull.manoeuvre, ...trim } } };
}

/**
 * Abgleich: für jede Messung den zugehörigen Faktor so bestimmen, dass die Simulation den
 * Messwert trifft (Bisektion im logarithmischen Bereich 0,2…5). Zwei Durchgänge, weil sich
 * die Faktoren etwas gegenseitig beeinflussen (z. B. Leistung → Stoppweg).
 */
export function calibrate(b: BoatPreset, measured: Partial<Record<TrialId, number>>): ManoeuvreTrim {
  const trim: ManoeuvreTrim = { ...(b.hull.manoeuvre ?? {}) };
  for (let pass = 0; pass < 2; pass++) {
    for (const def of TRIALS) {
      const target = measured[def.id];
      if (target == null || !isFinite(target) || target <= 0) continue;
      let lo = Math.log(TRIM_MIN), hi = Math.log(TRIM_MAX);
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        const p = buildManeuverParams(withTrim(b, { ...trim, [def.factor]: Math.exp(mid) }));
        const v = runTrial(p, def.id);
        const tooHigh = v > target;
        // wächst der Messwert mit dem Faktor, muss der Faktor bei zu hohem Wert kleiner werden
        if (tooHigh === def.increasing) hi = mid; else lo = mid;
      }
      trim[def.factor] = Math.round(Math.exp((lo + hi) / 2) * 100) / 100;
    }
  }
  return trim;
}
