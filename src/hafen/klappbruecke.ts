// Klappbrücken im Hafenkino (ADR 0033): öffnen, wenn ein Boot davor wartet. Ohne DOM, läuft auch in Node.
//
// Modell: Der Brückenwärter öffnet von selbst, sobald ein Boot langsam in die Nähe kommt, und schließt, wenn es durch ist. In Wirklichkeit gibt es
// Betriebszeiten, Mittagspausen und oft Brückengeld. Ganz geschlossen ist die Brücke immer ein Hindernis, auch für Boote ohne Mast.

import type { Obstacle } from '../physics/maneuver';

type P = [number, number];
export interface BrueckenPlan {
  name: string;
  /** Mitte über dem Wasser (m), Fahrtrichtung der Boote (rad), Durchfahrtsbreite und Breite der Fahrbahn (m) */
  x: number; y: number; psi: number; weite: number; bahn: number;
  /** Durchfahrtshöhe geschlossen (m) */
  hoch: number;
  /** Breite des Wassers unter der ganzen Brücke (m), wenn nur ein Teil aufklappt */
  gesamt?: number;
}

/** Klappe heben oder senken (s); so nah (m) muss ein Boot sein, so weit weg, bis sie schließt (Modell) */
const DAUER = 15, NAH = 45, WEG = 30;

export class Klappbruecke {
  /** 0 zu … 1 offen */
  auf = 0;
  private will = false;
  constructor(readonly b: BrueckenPlan) {}
  /** umriss: Rumpf in der Welt; fahrt über Grund (m/s) */
  update(dt: number, umriss: P[], fahrt: number): string | null {
    const c = Math.cos(this.b.psi), s = Math.sin(this.b.psi);
    const ab = umriss.map(([x, y]) => [(x - this.b.x) * c + (y - this.b.y) * s, -(x - this.b.x) * s + (y - this.b.y) * c]);
    const laengs = Math.min(...ab.map(([a]) => Math.abs(a))), quer = Math.min(...ab.map(([, q]) => Math.abs(q)));
    const durch = Math.min(...ab.map(([a]) => a)) < 0 && Math.max(...ab.map(([a]) => a)) > 0;
    const war = this.auf;
    if (!this.will && laengs < NAH && quer < 25 && fahrt < 1.8) { this.will = true; return `${this.b.name} öffnet`; }
    if (this.will && !durch && (laengs > WEG + NAH || (laengs > NAH + 5 && this.auf === 1))) this.will = false;
    this.auf = Math.max(0, Math.min(1, this.auf + ((this.will || durch ? 1 : -1) * dt) / DAUER));
    return war < 1 && this.auf === 1 ? `${this.b.name} ist offen` : null;
  }
  signal(): 'rot' | 'rotgruen' | 'gruen' { return this.auf === 1 ? 'gruen' : this.will ? 'rotgruen' : 'rot'; }
  hindernisse(): Obstacle[] {
    const { x, y, psi, weite, bahn, gesamt = weite } = this.b, c = Math.cos(psi), s = Math.sin(psi);
    const feld = (q0: number, q1: number): Obstacle => ({ closed: true, kind: 'kai', pts: ([[-1, q0], [1, q0], [1, q1], [-1, q1]] as P[]).map(([a, q]) => [x + (a * bahn * c) / 2 - q * s, y + (a * bahn * s) / 2 + q * c]) });
    const fest = gesamt > weite ? [feld(-gesamt / 2, -weite / 2), feld(weite / 2, gesamt / 2)] : [];
    return this.auf === 1 ? fest : [...fest, feld(-weite / 2, weite / 2)];
  }
}
