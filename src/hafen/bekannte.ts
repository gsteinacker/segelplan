import type { Neighbor } from './harbor';

// Der Skipper erkennt im Vorbeifahren ein bestimmtes Boot und ruft es aus, einmal je Fahrt. Ohne DOM; die Sprechblase steht in main.ts.

/** So nah (m) muss man vorbeikommen, und so schnell (m/s) muss man fahren */
const NAH = 55, FAHRT = 0.3;

const IMMER = (n: string, typ: string) => [`Guck mal, die ${n}!`, `Ach, die ${n} ist auch da! Winkt mal!`, `Die ${n}! Eine ${typ}, die erkenne ich am Riss.`];
const VORAUS = (n: string, typ: string) => [`Da vorne liegt eine ${typ}!`, `Da vorne, die ${n}! Schönes Boot.`];

/** Ausruf oder null, wenn gerade kein bekanntes Boot in der Nähe liegt. psi in rad, 0 = Ost, gegen den Uhrzeigersinn */
export function ausruf(nachbarn: Neighbor[], ich: { x: number; y: number; psi: number; u: number }, zufall: () => number = Math.random): string | null {
  const n = nachbarn.find((q) => q.bekannt);
  if (!n?.name || Math.abs(ich.u) < FAHRT) return null;
  const dx = n.x - ich.x, dy = n.y - ich.y, d = Math.hypot(dx, dy);
  if (d > NAH) return null;
  const voraus = dx * Math.cos(ich.psi) + dy * Math.sin(ich.psi) > 0.6 * d;
  const l = [...IMMER(n.name[0], n.boat.name), ...(voraus ? VORAUS(n.name[0], n.boat.name) : [])];
  return l[Math.min(l.length - 1, Math.floor(zufall() * l.length))];
}
