import type { BoatPreset } from '../model/types';
import { buildManeuverParams, initialState, KN, RUDDER_MAX, step, type Environment } from '../physics/maneuver';

// Wie sich ein Boot im Hafen verhält, für die Bootswahl: drei kurze Fahrten im Manövriermodell statt geschätzter Noten. Ohne DOM, läuft auch in Node.
// Die Noten vergleichen nur die Boote im Hafenkino untereinander, sie sagen nichts über das echte Schiff („Modell“).

export interface Messung {
  /** Durchmesser (m) für 180° mit hart gelegtem Ruder bei kleiner Fahrt, samt Bootslänge */
  drehen: number;
  /** Strecke achteraus (m), bis das Ruder gegen den Radeffekt steuert */
  rueckwaerts: number;
  /** so weit treibt der Bug in 15 s bei 15 kn Seitenwind aus dem Stand (m) */
  seitenwind: number;
}
const DT = 0.05, STILL: Environment = { windSpeed: 0, windFrom: 0, current: [0, 0] };

export function miss(b: BoatPreset): Messung {
  const p = buildManeuverParams(b), l = b.hull.loa;
  let s = initialState();
  s.u = 2.5 * KN;
  let quer = 0;
  for (let t = 0; t < 120 && Math.abs(s.psi) < Math.PI; t += DT) { step(p, s, { throttle: 0.3, rudder: RUDDER_MAX }, STILL, [], DT); quer = Math.max(quer, Math.abs(s.y)); }
  // Radeffekt erst ohne Ruder messen, dann dagegen steuern
  s = initialState();
  for (let t = 0; t < 4; t += DT) step(p, s, { throttle: -0.5, rudder: 0 }, STILL, [], DT);
  const zug = Math.sign(s.r) || 1;
  let weg = 60;
  for (const lage of [1, -1]) {
    const q = initialState();
    for (let t = 0; t < 60; t += DT) {
      step(p, q, { throttle: -0.5, rudder: lage * RUDDER_MAX }, STILL, [], DT);
      if (t > 1 && q.r * zug < (-1.5 * Math.PI) / 180) { weg = Math.min(weg, Math.hypot(q.x, q.y)); break; }
    }
  }
  s = initialState();
  const wind: Environment = { windSpeed: 15 * KN, windFrom: Math.PI / 2, current: [0, 0] };
  for (let t = 0; t < 15; t += DT) step(p, s, { throttle: 0, rudder: 0 }, wind, [], DT);
  return { drehen: quer + l, rueckwaerts: weg, seitenwind: Math.abs(s.y + (Math.sin(s.psi) * l) / 2) };
}

export interface Note { name: string; /** 1 bis 5 Balken */ wert: number; wort: string }
/** Grenzen so gelegt, dass sich die 14 Boote verteilen (gemessen 2026-12-28); kleiner ist jeweils besser */
const stufe = (v: number, g: [number, number, number, number]) => 5 - g.filter((x) => v > x).length;
export function noten(b: BoatPreset): Note[] {
  const m = miss(b), n = (name: string, wert: number, worte: string[]): Note => ({ name, wert, wort: worte[wert - 1] });
  return [
    n('Dreht auf engem Raum', stufe(m.drehen, [26, 30, 36, 52]), ['braucht viel Platz', 'weiter Bogen', 'ordentlich', 'gut', 'sehr gut']),
    n('Steuert rückwärts', stufe(m.rueckwaerts, [5.5, 7.5, 13, 28]), ['kaum', 'erst mit viel Anlauf', 'mit Anlauf', 'gut', 'sofort']),
    n('Ruhig bei Seitenwind', stufe(m.seitenwind, [2.7, 3.5, 4.5, 6]), ['Bug fällt schnell ab', 'unruhig', 'mittel', 'ruhig', 'sehr ruhig']),
  ];
}
