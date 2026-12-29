// Segel setzen, bergen und reffen dauert (hinter dem Schalter „reffen“). Eine Arbeit zur Zeit, die Crew macht sie nacheinander.
// Reine Rechnung ohne DOM; main.ts sagt je Schritt, ob das Segel gerade Druck hat, und wendet das Ergebnis an.
import { UNGEREFFT, type Reff } from '../model/reff';

export type SegelGruppe = 'head' | 'main' | 'mizzen';
export type Arbeit = 'setzen' | 'bergen' | 'reffen';

/** Dauer in Sekunden nach Segelfläche (m²) – Modell. Reffen: laut Yachting Monthly und Cruising World 60 bis 90 s für eine geübte Person auf einem
 *  gut eingerichteten Boot, 2 bis 4 Minuten für eine Crew; hier der schnelle Fall. Setzen, Bergen und Rollen sind geschätzt.
 *  Bergen geht schnell: Fall los, das Tuch fällt von selbst in die Lazy Jacks, die Fock rollt ein (Rückmeldung 2026-12-29, vorher rund dreimal so lang) */
export function dauer(was: Arbeit, g: SegelGruppe, flaeche: number, rolle: boolean): number {
  if (g === 'head') return rolle ? (was === 'setzen' ? 8 + 0.15 * flaeche : was === 'bergen' ? 4 + 0.12 * flaeche : 6 + 0.15 * flaeche) : was === 'setzen' ? 25 + 0.6 * flaeche : was === 'bergen' ? 6 + 0.2 * flaeche : 60 + 1.2 * flaeche;
  return was === 'setzen' ? 20 + 0.9 * flaeche : was === 'bergen' ? 5 + 0.15 * flaeche : 45 + 1.2 * flaeche;
}

export interface Lauf { was: Arbeit; g: SegelGruppe; ziel: number; t: number; dauer: number; klemmt: boolean }

export class Segelarbeit {
  /** eingestellte Stufen */
  reff: Reff = { ...UNGEREFFT };
  lauf: Lauf | null = null;
  neu(reff: Reff = UNGEREFFT) { this.reff = { ...reff }; this.lauf = null; }
  beginne(was: Arbeit, g: SegelGruppe, sekunden: number, ziel = 0) { this.lauf = { was, g, ziel, t: 0, dauer: sekunden, klemmt: false }; }
  /** Anteil 0..1 */
  get anteil() { return this.lauf ? Math.min(1, this.lauf.t / this.lauf.dauer) : 0; }
  /** halb oben: zweite Hälfte beim Setzen, erste beim Bergen */
  halb(g: SegelGruppe): boolean { const l = this.lauf; return !!l && l.g === g && (l.was === 'setzen' ? this.anteil >= 0.5 : l.was === 'bergen' && this.anteil >= 0.5); }
  /** was gerade wirklich steht: ein halb gesetztes oder halb geborgenes Segel zieht etwa wie doppelt gerefft (Annahme) */
  wirkt(): Reff { return { head: this.halb('head') ? 2 : this.reff.head, main: this.halb('main') ? 2 : this.reff.main }; }
  /** Ein Rechenschritt; druck: Das Segel hat Wind und lässt sich nicht bewegen. Gibt zurück, was sich geändert hat */
  schritt(dt: number, druck: boolean): 'halb' | 'fertig' | 'klemmt' | null {
    const l = this.lauf; if (!l) return null;
    if (druck) { const neu = !l.klemmt; l.klemmt = true; return neu ? 'klemmt' : null; }
    l.klemmt = false;
    const vorher = this.anteil; l.t += dt;
    if (l.t >= l.dauer) { if (l.was === 'reffen' && l.g !== 'mizzen') this.reff[l.g] = l.ziel as 0 | 1 | 2; this.lauf = null; return 'fertig'; }
    return vorher < 0.5 && this.anteil >= 0.5 && l.was !== 'reffen' ? 'halb' : null;
  }
}
