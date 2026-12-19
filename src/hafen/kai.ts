import type { BoatPreset } from '../model/types';
import type { Harbor } from './harbor';

// Wie steht der Wind zum Kai? Für die Startleiste (Windlage wählen oder auslosen) und für den Start unter
// Segeln: Vom Kai kommt man nur weg, wenn der Wind vom Land weht. Ohne DOM, läuft auch in Node.

const rad = (d: number) => (d * Math.PI) / 180;
export type Windlage = 'ablandig' | 'auflandig' | 'laengs';
/** Was man in der Startleiste wählt; „eigen“: Richtung von Hand gestellt */
export type LageWahl = Windlage | 'zufall' | 'eigen';

export function pointIn(pts: [number, number][], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** liegt der Punkt auf freiem Wasser (nicht auf Land, Mole, Steg oder einem Nachbarboot)? */
export function istWasser(h: Harbor, x: number, y: number) {
  if (h.areas.length ? h.areas.some((a) => pointIn(a.pts, x, y))
    : h.blocks.some((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1)) return false;
  return !h.obstacles.some((o) => o.closed && o.kind === 'boot' && pointIn(o.pts, x, y));
}

/** Weht der Wind (aus fromDeg, nautisch) am Ablegeplatz vom Land? */
export function wehtVomKai(h: Harbor, boat: BoatPreset, fromDeg: number) {
  const { x, y } = h.tasks.ablegen.start;
  const wf = rad(90 - fromDeg), off = boat.hull.beam / 2 + 1.5;
  return [0, 1.5].some((d) => !istWasser(h, x + Math.cos(wf) * (off + d), y + Math.sin(wf) * (off + d)));
}

/** Richtung, aus der es am Ablegeplatz genau ablandig weht (Mitte der Richtungen mit Land in Luv);
 *  null, wenn rundum Wasser ist */
export function ablandigAus(h: Harbor, boat: BoatPreset): number | null {
  let s = 0, c = 0;
  for (let d = 0; d < 360; d += 5) if (wehtVomKai(h, boat, d)) { s += Math.sin(rad(d)); c += Math.cos(rad(d)); }
  return Math.hypot(s, c) < 1e-6 ? null : ((Math.atan2(s, c) * 180) / Math.PI + 360) % 360;
}

/** Windlage zum Kai: bis 60° um „genau ablandig“ ablandig, ab 120° auflandig, dazwischen längs */
export function windlage(ablandig: number, fromDeg: number): Windlage {
  const d = Math.abs(((fromDeg - ablandig + 540) % 360) - 180);
  return d <= 60 ? 'ablandig' : d >= 120 ? 'auflandig' : 'laengs';
}

/** Windrichtung (auf 5°) zur gewählten Lage; „zufall“ nimmt eine der drei Lagen und streut um ±20° */
export function richtungZurLage(ablandig: number, lage: Windlage | 'zufall', zufall: () => number = Math.random): number {
  const l = lage === 'zufall' ? (['ablandig', 'auflandig', 'laengs'] as const)[Math.floor(zufall() * 3)] : lage;
  const d = ablandig + (l === 'ablandig' ? 0 : l === 'auflandig' ? 180 : zufall() < 0.5 ? 90 : -90) + (lage === 'zufall' ? zufall() * 40 - 20 : 0);
  return (Math.round(d / 5) * 5 + 720) % 360;
}
