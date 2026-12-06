import { buildManeuverParams, initialState, KN, RUDDER_MAX, step, type Environment, type ManeuverParams } from './maneuver';

// Kennmanöver des Modells (Höchstfahrt, Stoppweg, Drehkreis, Radeffekt, Treibfahrt).
// Die Autopiloten der Vorführungen bemessen damit ihre Wege, die Tests prüfen die Plausibilität.

const DT = 1 / 60; // für die Probefahrt genügt ein gröberer Schritt
const CALM: Environment = { windSpeed: 0, windFrom: 0, current: [0, 0] };

export type TrialId = 'vmax' | 'stop' | 'turn' | 'walk' | 'drift';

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
