// Windabdeckung im Hafen: Hinter einem Hindernis der Höhe H ist der Wind geschwächt –
// direkt dahinter auf etwa 40 %, nach ≈ 12·H wieder voll (Faustregel für Windschutz durch
// Gebäude und Mauern). Abgedeckt wird nur, was niedriger als das Hindernis ist: Eine Kaimauer
// schützt den Rumpf, kaum das Rigg; eine Halle schützt beides.

/** Rechteck (achsparallel) mit Höhe; optional ein beliebiger Umriss (z. B. schräge Mole), dann zählt der Umriss */
export interface Shelter { x0: number; y0: number; x1: number; y1: number; h: number; pts?: [number, number][] }

const LEE_RANGE = 12;   // Abdeckung reicht 12·H weit
const LEE_MIN = 0.4;    // direkt hinter dem Hindernis 40 % Windgeschwindigkeit

/** Abstand (≥ 0) vom Punkt gegen den Wind bis zum Rechteck, oder Infinity */
function rayToRect(px: number, py: number, ux: number, uy: number, r: Shelter): number {
  let t0 = 0, t1 = Infinity;
  for (const [p, u, lo, hi] of [[px, ux, r.x0, r.x1], [py, uy, r.y0, r.y1]] as const) {
    if (Math.abs(u) < 1e-9) { if (p < lo || p > hi) return Infinity; continue; }
    let a = (lo - p) / u, b = (hi - p) / u;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return Infinity;
  }
  return t0;
}

/** Abstand (≥ 0) vom Punkt gegen den Wind bis zum Polygon, oder Infinity */
function rayToPoly(px: number, py: number, ux: number, uy: number, pts: [number, number][]): number {
  let best = Infinity, inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[j], [bx, by] = pts[i];
    if ((ay > py) !== (by > py) && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
    const ex = bx - ax, ey = by - ay;
    const den = ux * ey - uy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((ax - px) * ey - (ay - py) * ex) / den;
    const u = ((ax - px) * uy - (ay - py) * ux) / den;
    if (t >= 0 && u >= 0 && u <= 1) best = Math.min(best, t);
  }
  return inside ? 0 : best;
}

/**
 * Faktor für die Windgeschwindigkeit am Ort (x, y). windFrom: Richtung, aus der der Wind kommt
 * (rad, mathematisch). boatH: Höhe, bis zu der die Windfläche des Boots im Mittel reicht.
 */
export function shelterFactor(shelters: Shelter[], x: number, y: number, windFrom: number, boatH: number): number {
  const ux = Math.cos(windFrom), uy = Math.sin(windFrom);
  let f = 1;
  for (const s of shelters) {
    const range = LEE_RANGE * s.h;
    // schnelle Vorprüfung am umschließenden Rechteck
    let t = rayToRect(x, y, ux, uy, s);
    if (t > range) continue;
    if (s.pts) { t = rayToPoly(x, y, ux, uy, s.pts); if (t > range) continue; }
    const local = LEE_MIN + (1 - LEE_MIN) * (t / range);
    const cover = Math.min(1, s.h / boatH); // welcher Anteil der Windfläche im Schatten liegt
    f = Math.min(f, 1 - (1 - local) * cover);
  }
  return f;
}
