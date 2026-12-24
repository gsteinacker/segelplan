// Wegsuche für die Tests: Gibt es von einem Punkt einen befahrbaren Weg zu einem Platz? Suche auf einem 2-m-Raster mit genug Wasser
// unter dem Kiel und genug Abstand zu allen Hindernissen. Bewusst unabhängig von der Suche in src/hafen/belegung.ts.
import { depthAt, type Harbor } from '../src/hafen/harbor';
import { punktIn } from '../src/model/umriss';

export interface Wegsuche { frei: (p: { x: number; y: number }) => boolean; weg: (von: { x: number; y: number }, nach: { x: number; y: number }, nah?: number) => boolean }

/** A: halbe Bootsbreite und etwas Luft (m); soll: nötige Wassertiefe (m) */
export function wegsuche(hh: Harbor, soll: number, A = 2.2, G = 2): Wegsuche {
  const B = hh.bounds, nx = Math.ceil((B.x1 - B.x0) / G), ny = Math.ceil((B.y1 - B.y0) / G), zu = new Uint8Array(nx * ny);
  const tiefe = (x: number, y: number) => (hh.depth ? depthAt(hh.depth, x, y) : 9);
  const feld = (x: number, y: number) => Math.floor((y - B.y0) / G) * nx + Math.floor((x - B.x0) / G);
  for (const o of hh.obstacles) for (let q = 0; q < o.pts.length; q++) {
    const [ax, ay] = o.pts[q], [bx, by] = o.pts[(q + 1) % o.pts.length], dx = bx - ax, dy = by - ay;
    const von = (a: number, c: number, r: number) => Math.max(0, Math.floor((Math.min(a, c) - A - r) / G)), bis = (a: number, c: number, r: number, n: number) => Math.min(n - 1, Math.floor((Math.max(a, c) + A - r) / G));
    for (let j = von(ay, by, B.y0); j <= bis(ay, by, B.y0, ny); j++) for (let i = von(ax, bx, B.x0); i <= bis(ax, bx, B.x0, nx); i++) {
      const x = B.x0 + (i + 0.5) * G, y = B.y0 + (j + 0.5) * G, f = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(ax + f * dx - x, ay + f * dy - y) < A) zu[j * nx + i] = 1;
    }
  }
  // Wasser wie istWasser() in kai.ts, aber erst grob am Rahmen: sonst dauert es bei hunderten Booten und Umrissen Minuten
  const fest = [...hh.areas.map((a) => a.pts), ...hh.obstacles.filter((o) => o.closed && o.kind === 'boot').map((o) => o.pts)].map((pts) => {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return { pts: pts as [number, number][], x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  });
  const wasser = (x: number, y: number) => !fest.some((f) => x >= f.x0 && x <= f.x1 && y >= f.y0 && y <= f.y1 && punktIn(f.pts, x, y));
  // nass: je Feld einmal rechnen, alle Suchen teilen es sich
  const nass = new Int8Array(nx * ny).fill(-1), frei = (m: number, x: number, y: number) => { if (nass[m] < 0) nass[m] = !zu[m] && tiefe(x, y) >= soll && wasser(x, y) ? 1 : 0; return nass[m] === 1; };
  return {
    frei: (p) => tiefe(p.x, p.y) >= soll && !zu[feld(p.x, p.y)],
    weg: (s, ziel, nah = 14) => {
      const an = feld(s.x, s.y), gesehen = new Uint8Array(nx * ny), offen = [an];
      gesehen[an] = 1;
      // zuletzt abgelegt ist zuerst dran: das Feld, das dem Ziel am nächsten liegt
      const weit = ([u, v]: number[]) => Math.hypot(B.x0 + (u + 0.5) * G - ziel.x, B.y0 + (v + 0.5) * G - ziel.y);
      while (offen.length) {
        const c = offen.pop()!, i = c % nx, j = Math.floor(c / nx);
        if (weit([i, j]) < nah) return true;
        for (const [u, v] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].sort((p, q) => weit(q) - weit(p))) {
          const m = v * nx + u, x = B.x0 + (u + 0.5) * G, y = B.y0 + (v + 0.5) * G;
          if (u < 0 || v < 0 || u >= nx || v >= ny || gesehen[m] || !frei(m, x, y)) continue;
          gesehen[m] = 1; offen.push(m);
        }
      }
      return false;
    },
  };
}
