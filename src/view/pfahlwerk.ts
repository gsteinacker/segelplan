import type { Harbor } from '../hafen/harbor';

// Pfahlwerk unter den Stegen. Feste Stege stehen auf Pfahlpaaren, Schwimmstege hängen an Führungspfählen, die über das Deck ragen und mit der
// Tide stehen bleiben. Abstände und Dicken sind Faustregeln (Modell), keine Aufmaße; nur Bild, keine Hindernisse.
type P = [number, number];

const innen = (p: P[], x: number, y: number) => {
  let i = false;
  for (let a = 0, b = p.length - 1; a < p.length; b = a++) if (p[a][1] > y !== p[b][1] > y && x < ((p[b][0] - p[a][0]) * (y - p[a][1])) / (p[b][1] - p[a][1]) + p[a][0]) i = !i;
  return i;
};

/** Stege schwimmen, wo der Plan es sagt oder wo es eine Tide gibt: Ein fester Steg läge dort bei Hochwasser unter Wasser oder bei Niedrigwasser zu hoch */
export const stegeSchwimmen = (h: Harbor) => !!(h.schwimmstege || h.tide);

/** Orte der Pfähle, dazu die Höhe des Decks (m über Wasser) und ob dieser Steg schwimmt */
export function stegPfaehle(h: Harbor): { x: number; y: number; deck: number; schwimmt: boolean }[] {
  const alle = stegeSchwimmen(h);
  const kasten = (pts: P[]) => { const x = pts.map((p) => p[0]), y = pts.map((p) => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
  const flaechen = h.areas.map((a) => ({ a, pts: a.pts as P[], k: kasten(a.pts as P[]) }));
  const belegt = (x: number, y: number, nur: (art: string) => boolean) => flaechen.some((f) => nur(f.a.kind) && x > f.k[0] && x < f.k[2] && y > f.k[1] && y < f.k[3] && innen(f.pts, x, y));
  const orte: ReturnType<typeof stegPfaehle> = [], raster = new Set<string>();
  for (const { a, pts } of flaechen) {
    if (a.kind !== 'steg') continue;
    const schwimmt = alle || !!a.schwimmt, abstand = schwimmt ? 14 : 3.5, versatz = schwimmt ? -0.2 : 0.22;
    let flaeche = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; flaeche += p[0] * q[1] - q[0] * p[1]; });
    const sinn = Math.sign(flaeche);
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l < (schwimmt ? 6 : 2.5)) return; // Stirnseiten und Ecken tragen die Längskanten mit
      const n = Math.max(1, Math.round(l / abstand)), tx = (q[0] - p[0]) / l, ty = (q[1] - p[1]) / l;
      for (let j = 0; j < n; j++) {
        const s = ((j + 0.5) / n) * l, x = p[0] + tx * s - ty * sinn * versatz, y = p[1] + ty * s + tx * sinn * versatz;
        const zelle = `${Math.round(x)} ${Math.round(y)}`;
        if (raster.has(zelle) || belegt(x, y, (art) => art !== 'steg' || schwimmt)) continue; // an Land, in der Mauer oder mitten durch ein Schwimmdeck
        raster.add(zelle); orte.push({ x, y, deck: a.top, schwimmt });
      }
    });
  }
  return orte;
}

/** Pfähle unter Häusern, die über das Ufer oder einen Steg hinaus im Wasser stehen (Pfahlrost), knapp vor der Wand, damit man sie sieht. Abstand geschätzt (Modell) */
export function hausPfaehle(h: Harbor): { x: number; y: number }[] {
  const kasten = (pts: P[]) => { const x = pts.map((p) => p[0]), y = pts.map((p) => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
  const flaechen = h.areas.map((a) => ({ pts: a.pts as P[], k: kasten(a.pts as P[]) })), orte: { x: number; y: number }[] = [];
  const trocken = (x: number, y: number) => flaechen.some((f) => x > f.k[0] && x < f.k[2] && y > f.k[1] && y < f.k[3] && innen(f.pts, x, y));
  for (const b of h.buildings) {
    if (!b.pts) continue; // Übungshafen: Kästen ohne Grundriss, stehen an Land
    const pts = b.pts as P[], nass = pts.filter(([x, y]) => !trocken(x, y)).length;
    if (nass < Math.max(2, pts.length / 4)) continue;
    let flaeche = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; flaeche += p[0] * q[1] - q[0] * p[1]; });
    const sinn = Math.sign(flaeche);
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1) return;
      const n = Math.max(1, Math.round(l / 2.5)), tx = (q[0] - p[0]) / l, ty = (q[1] - p[1]) / l;
      for (let j = 0; j < n; j++) { const s = (j / n) * l, x = p[0] + tx * s + ty * sinn * 0.1, y = p[1] + ty * s - tx * sinn * 0.1; if (!trocken(x, y)) orte.push({ x, y }); }
    });
  }
  return orte;
}
