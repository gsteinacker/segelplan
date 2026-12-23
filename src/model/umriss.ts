// Punkt und Umriss: Ufer großer Häfen haben Tausende Ecken und werden beim Aufbau Zehntausende Male gefragt. Darum sind die Kanten
// langer Umrisse nach Streifen (y) geordnet; gerechnet wird genau dasselbe, nur ohne die Kanten, die nicht in Frage kommen.

type P = readonly [number, number];
type Umriss = readonly P[];
const STREIFEN = 8, AB = 24;
interface Index { y0: number; x0: number; x1: number; y1: number; streifen: number[][] }
/** Umrisse ändern sich nach dem Aufbau nicht; bewegte Hindernisse haben wenige Ecken und bekommen keinen Index */
const indizes = new WeakMap<Umriss, Index>();

function indexVon(p: Umriss): Index {
  let q = indizes.get(p);
  if (q) return q;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const streifen: number[][] = Array.from({ length: Math.floor((y1 - y0) / STREIFEN) + 1 }, () => []);
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = Math.floor((Math.min(p[i][1], p[j][1]) - y0) / STREIFEN), b = Math.floor((Math.max(p[i][1], p[j][1]) - y0) / STREIFEN);
    for (let k = a; k <= b; k++) streifen[k].push(i);
  }
  q = { x0, y0, x1, y1, streifen };
  indizes.set(p, q);
  return q;
}

/** Liegt der Punkt im Umriss? */
export function punktIn(p: Umriss, x: number, y: number): boolean {
  let r = false;
  if (p.length < AB) {
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const a = p[i], b = p[j];
      if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) r = !r;
    }
    return r;
  }
  const q = indexVon(p);
  if (x < q.x0 || x > q.x1 || y < q.y0 || y > q.y1) return false;
  for (const i of q.streifen[Math.floor((y - q.y0) / STREIFEN)]) {
    const a = p[i], b = p[i ? i - 1 : p.length - 1];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) r = !r;
  }
  return r;
}

/** Liegt der Punkt im Umriss oder näher als `abstand` (m) an seinem Rand? */
export function naheAn(p: Umriss, x: number, y: number, abstand: number): boolean {
  const kante = (i: number) => {
    const a = p[i ? i - 1 : p.length - 1], b = p[i], dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) < abstand;
  };
  if (p.length < AB) {
    if (abstand > 0) for (let i = 0; i < p.length; i++) if (kante(i)) return true;
    return abstand > 0 && punktIn(p, x, y);
  }
  const q = indexVon(p);
  if (x < q.x0 - abstand || x > q.x1 + abstand || y < q.y0 - abstand || y > q.y1 + abstand) return false;
  const bis = Math.min(q.streifen.length - 1, Math.floor((y + abstand - q.y0) / STREIFEN));
  for (let k = Math.max(0, Math.floor((y - abstand - q.y0) / STREIFEN)); k <= bis; k++) for (const i of q.streifen[k]) if (kante(i)) return true;
  return abstand > 0 && punktIn(p, x, y);
}
