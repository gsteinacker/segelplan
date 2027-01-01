// Felsufer der Schären (ADR 0051): runde Granitkuppen, die flach ins Wasser laufen. Ohne DOM: Höhe für Crew, Haken und Bild.
// Form nach Augenschein (Modell): an der Kante knapp über Wasser, nach innen gewölbt bis zur Kuppe, unter Wasser steil weiter.

type P = [number, number];
export interface Fels { pts: P[]; /** Höhe der Kuppe über dem Wasser (m) */ hoch: number }

/** so weit (m) steigt der Fels von der Kante bis fast zur Kuppe */
const RAMPE = 9;

function imPoly(pts: P[], x: number, y: number) {
  let innen = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) innen = !innen;
  }
  return innen;
}
function kantenAbstand(pts: P[], x: number, y: number) {
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length], ex = bx - ax, ey = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, Math.hypot(x - ax - t * ex, y - ay - t * ey));
  }
  return d;
}

/** Höhe des Felsens (m über Wasser) an einer Stelle; unter Wasser negativ, null weit davon */
export function felsHoehe(f: Fels, x: number, y: number): number | null {
  const d = kantenAbstand(f.pts, x, y);
  if (!imPoly(f.pts, x, y)) return d > 3 ? null : 0.15 - 1.1 * d;
  const q = Math.min(1, d / RAMPE), buckel = (0.35 * Math.sin(x * 0.41 + y * 0.27) * Math.sin(x * 0.19 - y * 0.43) + 0.08 * Math.sin(x * 1.3 - y * 0.7)) * Math.min(1, d / 3);
  return 0.15 + (f.hoch - 0.15) * (1 - (1 - q) ** 2) + buckel;
}

/** runde Granitinsel: Mitte, Halbachsen, Drehung (rad); leicht unregelmäßig, damit sie nicht wie gezirkelt aussieht */
export function felsInsel(x: number, y: number, a: number, b: number, w: number, hoch: number, n = 28): Fels {
  const c = Math.cos(w), s = Math.sin(w);
  const pts = Array.from({ length: n }, (_, i): P => {
    const t = (i / n) * 2 * Math.PI, r = 1 + 0.07 * Math.sin(3 * t + 1) + 0.05 * Math.sin(5 * t + 2.3);
    const px = a * r * Math.cos(t), py = b * r * Math.sin(t);
    return [x + px * c - py * s, y + px * s + py * c];
  });
  return { pts, hoch };
}
