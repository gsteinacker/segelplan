// Segel setzen, bergen und reffen dauert (hinter dem Schalter „reffen“). Die Crew macht eine Arbeit zur Zeit; die Rollfock bedient der Skipper
// aus dem Cockpit, auch gleichzeitig (Wunsch des Eigners, 2026-12-29).
// Reine Rechnung ohne DOM; main.ts sagt je Schritt, ob das Segel gerade Druck hat, und wendet das Ergebnis an.
import { UNGEREFFT, type Reff } from '../model/reff';

export type SegelGruppe = 'head' | 'main' | 'mizzen';
export type Arbeit = 'setzen' | 'bergen' | 'reffen';

/** Dauer in Sekunden nach Segelfläche (m²) – Modell, auf flüssiges Spiel abgestimmt. Bergen geht schnell: Fall los, das Tuch fällt von selbst in die Lazy Jacks
 *  (Rückmeldung 2026-12-29). Reffen dauert wie Bergen, die Rollfock ist bei allem doppelt so schnell (Vorgabe des Eigners, 2026-12-29); echt sind für ein Reff
 *  60 bis 90 s üblich (Yachting Monthly, Cruising World) */
export function dauer(was: Arbeit, g: SegelGruppe, flaeche: number, rolle: boolean): number {
  const bergen = 5 + 0.15 * flaeche;
  return g === 'head' && rolle ? bergen / 2 : was === 'setzen' ? 20 + 0.9 * flaeche : bergen;
}

export interface Lauf { was: Arbeit; g: SegelGruppe; ziel: number; t: number; dauer: number; klemmt: boolean }
export type Ereignis = 'halb' | 'fertig' | 'klemmt';
const anteil = (l: Lauf) => Math.min(1, l.t / l.dauer);

export class Segelarbeit {
  /** eingestellte Stufen */
  reff: Reff = { ...UNGEREFFT };
  /** höchstens eine Arbeit der Crew und eine an der Rollfock */
  laeufe: Lauf[] = [];
  neu(reff: Reff = UNGEREFFT) { this.reff = { ...reff }; this.laeufe = []; }
  /** gibt zurück, was dem im Weg steht: dasselbe Segel, oder die Crew ist schon woanders (allein: braucht keine Crew) */
  imWeg(g: SegelGruppe, allein: boolean, rolle: boolean): Lauf | null { return this.laeufe.find((l) => l.g === g || (!allein && !(l.g === 'head' && rolle))) ?? null; }
  beginne(was: Arbeit, g: SegelGruppe, sekunden: number, ziel = 0): Lauf { const l = { was, g, ziel, t: 0, dauer: sekunden, klemmt: false }; this.laeufe.push(l); return l; }
  am(g: SegelGruppe): Lauf | null { return this.laeufe.find((l) => l.g === g) ?? null; }
  /** Anteil 0..1 */
  anteil(g: SegelGruppe) { const l = this.am(g); return l ? anteil(l) : 0; }
  /** halb oben: zweite Hälfte beim Setzen, zweite beim Bergen */
  halb(g: SegelGruppe): boolean { const l = this.am(g); return !!l && l.was !== 'reffen' && anteil(l) >= 0.5; }
  /** was gerade wirklich steht: ein halb gesetztes oder halb geborgenes Segel zieht etwa wie doppelt gerefft (Annahme) */
  wirkt(): Reff { return { head: this.halb('head') ? 2 : this.reff.head, main: this.halb('main') ? 2 : this.reff.main }; }
  /** Ein Rechenschritt; druck: Das Segel hat Wind und lässt sich nicht bewegen. Gibt zurück, was sich geändert hat */
  schritt(dt: number, druck: (l: Lauf) => boolean): [Lauf, Ereignis][] {
    const aus: [Lauf, Ereignis][] = [];
    for (const l of [...this.laeufe]) {
      if (druck(l)) { if (!l.klemmt) aus.push([l, 'klemmt']); l.klemmt = true; continue; }
      l.klemmt = false;
      const vorher = anteil(l); l.t += dt;
      if (l.t >= l.dauer) { if (l.was === 'reffen' && l.g !== 'mizzen') this.reff[l.g] = l.ziel as 0 | 1 | 2; this.laeufe = this.laeufe.filter((q) => q !== l); aus.push([l, 'fertig']); }
      else if (vorher < 0.5 && anteil(l) >= 0.5 && l.was !== 'reffen') aus.push([l, 'halb']);
    }
    return aus;
  }
}
