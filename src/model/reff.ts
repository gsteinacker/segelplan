// Reffen im Hafenkino: Stufe je Segel → Rigg. Fläche und Kräfte rechnet dann die Segelrechnung (rig.ts, aero.ts).
import type { BoatPreset } from './types';

/** 0 = volles Tuch, 1 und 2 = Reffstufe; der Besan wird nicht gerefft, sondern geborgen */
export interface Reff { head: 0 | 1 | 2; main: 0 | 1 | 2 }
export const UNGEREFFT: Reff = { head: 0, main: 0 };

/** eingerollter Anteil der Rollfock je Stufe (Annahme: „etwas“ und „halb“ eingerollt) */
const ROLLE = [0, 0.3, 0.52];
/** Stagreiter: kleinere Fock statt Rollen, Überlappung gegenüber der gefahrenen (Annahme) */
const KLEINER = [1, 0.75, 0.55];

/** Boot mit gerefftem Rigg; ohne Reff dasselbe Objekt */
export function mitReff(b: BoatPreset, r: Reff): BoatPreset {
  if (!r.head && !r.main) return b;
  const rolle = b.rig.handling === 'rollfock';
  return { ...b, rig: { ...b.rig, mainReef: r.main, furl: rolle ? ROLLE[r.head] : 0, headsailOverlap: b.rig.headsailOverlap * (rolle ? 1 : KLEINER[r.head]) } };
}
export const reffText = (g: 'head' | 'main', stufe: number, rolle: boolean) => (!stufe ? 'voll' : g === 'main' ? `${stufe}. Reff` : rolle ? (stufe === 1 ? 'etwas eingerollt' : 'halb eingerollt') : stufe === 1 ? 'kleine Fock' : 'Sturmfock');
