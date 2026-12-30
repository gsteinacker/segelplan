// Freies Wasser für „Mensch über Bord“: Zwischen Stegen und Kais ist für den Kringel zurück zur Boje kein Platz. Gesucht wird die dem Start
// nächste Stelle, an der ringsum genug Platz und Tiefe ist und die man vom Start aus erreicht. Ohne DOM und three.
import type { Obstacle } from '../physics/maneuver';

/** Halbmesser (m), Faustregel: gut acht Längen eines 12-m-Boots für den ganzen Kringel, dazu Platz zum Verschätzen */
export const REICHLICH = 100;
/** darunter gibt es die Übung nicht */
export const KNAPP = 70;
/** Raster (m) */
const Z = 8;

export interface Freiwasser { x: number; y: number; r: number }

export function freiwasser(o: { bounds: { x0: number; y0: number; x1: number; y1: number }; obstacles: Obstacle[]; piles: { x: number; y: number }[]; start: { x: number; y: number }; nass: (x: number, y: number) => boolean }): Freiwasser | null {
  const { x0, y0, x1, y1 } = o.bounds, W = Math.ceil((x1 - x0) / Z), H = Math.ceil((y1 - y0) / Z);
  const spalte = (x: number) => Math.floor((x - x0) / Z), zeile = (y: number) => Math.floor((y - y0) / Z);
  const zu = new Uint8Array(W * H), da = new Uint8Array(W * H);
  const sperre = (x: number, y: number) => { const i = spalte(x), j = zeile(y); if (i >= 0 && j >= 0 && i < W && j < H) zu[j * W + i] = 1; };
  for (const h of o.obstacles) for (let i = 0; i < h.pts.length - (h.closed ? 0 : 1); i++) {
    const [ax, ay] = h.pts[i], [bx, by] = h.pts[(i + 1) % h.pts.length], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (Z / 2)));
    for (let k = 0; k <= n; k++) sperre(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n);
  }
  for (const p of o.piles) sperre(p.x, p.y);
  // vom Start aus fluten: Teiche und Becken hinter einer Sperre zählen nicht. Der Start selbst liegt oft neben einem Steg, darum mit den Nachbarfeldern beginnen
  const offen: number[] = [], si = spalte(o.start.x), sj = zeile(o.start.y);
  const nimm = (i: number, j: number) => { const k = j * W + i; if (i < 0 || j < 0 || i >= W || j >= H || da[k] || zu[k] || !o.nass(x0 + (i + 0.5) * Z, y0 + (j + 0.5) * Z)) return; da[k] = 1; offen.push(k); };
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) nimm(si + i, sj + j);
  while (offen.length) { const k = offen.pop()!, i = k % W, j = (k - i) / W; nimm(i + 1, j); nimm(i - 1, j); nimm(i, j + 1); nimm(i, j - 1); }
  // Abstand zum nächsten Hindernis oder Rand, in zwei Durchgängen (Chamfer-Abstand)
  const d = new Float32Array(W * H), D = Math.SQRT2, wert = (i: number, j: number) => (i < 0 || j < 0 || i >= W || j >= H ? 0 : d[j * W + i]);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) d[j * W + i] = da[j * W + i] ? Math.min(wert(i - 1, j) + 1, wert(i, j - 1) + 1, wert(i - 1, j - 1) + D, wert(i + 1, j - 1) + D) : 0;
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const k = j * W + i; if (d[k]) d[k] = Math.min(d[k], wert(i + 1, j) + 1, wert(i, j + 1) + 1, wert(i + 1, j + 1) + D, wert(i - 1, j + 1) + D); }
  for (const r of [REICHLICH, KNAPP]) {
    let ort = -1, nah = Infinity;
    for (let k = 0; k < W * H; k++) if (d[k] * Z >= r + Z) { const q = (k % W - si) ** 2 + (Math.floor(k / W) - sj) ** 2; if (q < nah) { nah = q; ort = k; } }
    if (ort >= 0) return { x: x0 + ((ort % W) + 0.5) * Z, y: y0 + (Math.floor(ort / W) + 0.5) * Z, r };
  }
  return null;
}
