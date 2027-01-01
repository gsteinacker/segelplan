// Felsufer der Schären (ADR 0051): runde Granitkuppen, die flach ins Wasser laufen. Ohne DOM: Höhe für Crew, Haken und Bild.
// Form nach Augenschein (Modell): an der Kante knapp über Wasser, nach innen gewölbt bis zur Kuppe, unter Wasser steil weiter.

type P = [number, number];
export interface Fels {
  pts: P[]; /** Höhe der Kuppe über dem Wasser (m) */ hoch: number;
  /** Kiefern in Felsspalten: Ort und Höhe (m), nur Bild */
  kiefern?: [x: number, y: number, hoch: number][];
  /** rotes Bootshaus (Sjöbod): Ort der Mitte, Giebel zeigt in Richtung w (rad), nur Bild */
  bootshaus?: { x: number; y: number; w: number };
}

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
/** nächster Punkt der Kante und sein Abstand */
export function naechsteKante(f: Fels, x: number, y: number): { d: number; x: number; y: number } {
  let b = { d: Infinity, x, y };
  for (let i = 0; i < f.pts.length; i++) {
    const [ax, ay] = f.pts[i], [bx, by] = f.pts[(i + 1) % f.pts.length], ex = bx - ax, ey = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1))), px = ax + t * ex, py = ay + t * ey, d = Math.hypot(x - px, y - py);
    if (d < b.d) b = { d, x: px, y: py };
  }
  return b;
}
export const imFels = (f: Fels, x: number, y: number) => imPoly(f.pts, x, y);
/** so weit (m) reicht der Fels unter Wasser über die Kante hinaus */
export const SOCKEL = 1.2;
function kantenAbstand(pts: P[], x: number, y: number) {
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length], ex = bx - ax, ey = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, Math.hypot(x - ax - t * ex, y - ay - t * ey));
  }
  return d;
}

/** Wertrauschen 0 … 1 (ohne Zufall, damit Crew und Bild dieselbe Höhe sehen) */
export function rauschen(x: number, y: number) {
  const w = (i: number, j: number) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (w(i, j) * (1 - u) + w(i + 1, j) * u) * (1 - v) + (w(i, j + 1) * (1 - u) + w(i + 1, j + 1) * u) * v;
}

/** Risse im Granit: schmale Kerben entlang zweier Kluftrichtungen, leicht gewellt; 0 … 1 (1 = mitten im Riss) */
export function riss(x: number, y: number) {
  const a = Math.abs(Math.sin((x * 0.93 + y * 0.37 + 1.6 * rauschen(x * 0.15, y * 0.15)) * 0.32));
  const b = Math.abs(Math.sin((x * -0.31 + y * 0.95 + 1.3 * rauschen(x * 0.12 + 5, y * 0.12)) * 0.26)) + 0.6 * rauschen(x * 0.1, y * 0.1 + 4);
  return Math.max(0, 1 - Math.min(a, b) / 0.09);
}

/** Höhe des Felsens (m über Wasser) an einer Stelle; unter Wasser negativ, null weit davon */
export function felsHoehe(f: Fels, x: number, y: number): number | null {
  const d = kantenAbstand(f.pts, x, y);
  if (!imPoly(f.pts, x, y)) return d > SOCKEL ? null : 0.15 - 1.4 * d;
  const q = Math.min(1, d / RAMPE), innen = Math.min(1, d / 3);
  // vom Eis rund geschliffen, dazu flache Buckel und Stufen, wo Schollen abgeplatzt sind
  const buckel = (0.45 * (rauschen(x * 0.16, y * 0.16) - 0.5) + 0.18 * (rauschen(x * 0.45, y * 0.45) - 0.5) + 0.05 * (rauschen(x * 1.6, y * 1.6) - 0.5)) * innen;
  const h = 0.15 + (f.hoch - 0.15) * (1 - (1 - q) ** 2) + buckel;
  const stufe = 0.55, t = h / stufe, k = t - Math.floor(t), treppe = (Math.floor(t) + Math.min(1, k * 1.6)) * stufe;
  return h + (treppe - h) * 0.45 * innen * rauschen(x * 0.2 + 9, y * 0.2) - 0.09 * riss(x, y) * innen;
}

/** Wassertiefe (m) am Fels: Der Granit fällt unter Wasser etwa so steil ab wie er über Wasser beginnt, gut ein Meter Tiefe je Meter
 *  Abstand (Augenschein an Anlegestellen in Bohuslän, Modell); weiter weg als 12 m zählt er nicht */
export function felsTiefe(f: Fels, x: number, y: number): number {
  if (imPoly(f.pts, x, y)) return 0;
  const d = kantenAbstand(f.pts, x, y);
  return d > 12 ? Infinity : Math.max(0, 1.1 * d - 0.15);
}

/** nördlichste Kante des Felsens bei x (m): Dort legt man in der Übungsschäre an */
export function felsKante(f: Fels, x: number): number {
  let y = -Infinity;
  for (let i = 0; i < f.pts.length; i++) {
    const [ax, ay] = f.pts[i], [bx, by] = f.pts[(i + 1) % f.pts.length];
    if ((ax - x) * (bx - x) > 0 || ax === bx) continue;
    y = Math.max(y, ay + ((x - ax) / (bx - ax)) * (by - ay));
  }
  return y;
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
