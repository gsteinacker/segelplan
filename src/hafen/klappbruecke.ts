// Klappbrücken im Hafenkino (ADR 0033): öffnen, wenn ein Boot davor wartet. Ohne DOM, läuft auch in Node.
//
// Modell: Der Brückenwärter öffnet von selbst, wenn ein Boot langsam in die Nähe kommt, aber nicht immer sofort, und schließt, wenn alle durch sind. In Wirklichkeit gibt es
// Betriebszeiten, Mittagspausen und oft Brückengeld. Ganz geschlossen ist die Brücke immer ein Hindernis, auch für Boote ohne Mast.

import type { Obstacle } from '../physics/maneuver';
import type { Haupt, Schleuse } from './schleuse';

type P = [number, number];
export interface BrueckenPlan {
  name: string;
  /** Mitte über dem Wasser (m), Fahrtrichtung der Boote (rad), Durchfahrtsbreite und Breite der Fahrbahn (m) */
  x: number; y: number; psi: number; weite: number; bahn: number;
  /** Durchfahrtshöhe geschlossen (m) */
  hoch: number;
  /** Breite des Wassers unter der ganzen Brücke (m), wenn nur ein Teil aufklappt */
  gesamt?: number;
  /** feste Felder [von, bis] quer zur Fahrt (m, nach links), wenn sie zu beiden Seiten verschieden breit sind; statt gesamt */
  fest?: [number, number][];
  /** ab diesem Abstand (m) bemerkt der Wärter ein Boot und so lange (s) wartet es; sonst 45 m und jedes Mal anders */
  nah?: number; warte?: number;
  /** große Brücke mit zwei Klappen und dänischen Signalen (Sønderborg): ein Rot verboten, fünf blinkend gleich offen, fünf feste freie Fahrt */
  art?: 'zweiklappig';
  /** wie `zweiklappig`, aber niedrige Balkenbrücke ohne Bogen mit nur einer Klappe (Egernsund, lex.dk) */
  balken?: true;
  /** Brücke über diesem Haupt der Schleuse: Sie geht mit dem Tor auf und bleibt unten, solange es zu ist (Stavoren) */
  haupt?: Haupt;
}

/** Klappe heben oder senken (s); so nah (m) muss ein Boot sein, so weit weg, bis sie schließt (Modell) */
const DAUER = 15, NAH = 45, WEG = 30;

export class Klappbruecke {
  /** 0 zu … 1 offen */
  auf = 0;
  private will = false;
  /** Zeit (s), seit der jemand wartet; -1: niemand */
  private seit = -1;
  /** Seite und Abstand (m), von wo das Boot kam */
  private von = 0;
  private weit = 0;
  /** warte: so lange (s) lässt der Wärter ein Boot warten, bevor er öffnet */
  constructor(readonly b: BrueckenPlan, public warte = 0) {}
  /** umriss: Rumpf in der Welt; fahrt über Grund (m/s); stau: andere Boote müssen noch durch; angestellt: das eigene Boot steht hinter ihnen */
  update(dt: number, umriss: P[], fahrt: number, stau = false, angestellt = false, schleuse: Schleuse | null = null): string | null {
    const c = Math.cos(this.b.psi), s = Math.sin(this.b.psi);
    const ab = umriss.map(([x, y]) => [(x - this.b.x) * c + (y - this.b.y) * s, -(x - this.b.x) * s + (y - this.b.y) * c]);
    const laengs = Math.min(...ab.map(([a]) => Math.abs(a))), quer = Math.min(...ab.map(([, q]) => Math.abs(q))), seite = Math.sign(ab[0][0]);
    const durch = Math.min(...ab.map(([a]) => a)) < 0 && Math.max(...ab.map(([a]) => a)) > 0 && quer < 25;
    const war = this.auf, nah = this.b.nah ?? NAH, daenisch = this.b.art === 'zweiklappig';
    const h = schleuse ? this.b.haupt : undefined;
    // über einem Schleusenhaupt: Tor zu, Brücke zu, aber nie auf ein Boot herunter; geht das Tor auf, will jemand durch
    if (h && (schleuse!.seite !== h || schleuse!.phase === 'schliesst' || schleuse!.phase === 'wasser')) { this.will = this.auf > 0 && laengs < this.b.bahn / 2 + 2 && quer < this.b.weite; this.seit = -1; }
    else if (h && schleuse!.phase === 'oeffnet') { const neu = !this.will; this.will = true; this.seit = -1; if (neu) { this.von = seite; this.weit = laengs; if (this.auf < 1) return `${this.b.name} öffnet`; } }
    else if (!this.will) {
      if (this.seit < 0 && ((laengs < nah && quer < (this.b.nah ? 90 : 25) && fahrt < (this.b.nah ? 3.2 : 1.8)) || angestellt)) {
        this.seit = 0; this.von = seite; this.weit = laengs;
        if (this.warte > 3) return `${this.b.name}: Rot. Der Brückenwärter lässt dich noch warten`;
      }
      if (this.seit >= 0 && (this.seit += dt) >= this.warte) { this.will = true; this.seit = -1; return `${this.b.name} öffnet${daenisch ? ': fünf rote Lichter blinken' : ''}`; }
    } else if (!durch && !stau && (laengs > Math.max(nah, this.weit) + WEG || (seite !== this.von && laengs > nah + 5 && this.auf === 1))) this.will = false;
    this.auf = Math.max(0, Math.min(1, this.auf + ((this.will || durch ? 1 : -1) * dt) / DAUER));
    return war < 1 && this.auf === 1 ? `${this.b.name} ist offen${daenisch ? ': fünf feste rote Lichter, freie Fahrt' : ''}${stau ? ', die Boote vor dir fahren zuerst' : ''}` : null;
  }
  /** Niederländische Zeichen (Binnenvaartpolitiereglement Art. 6.26): Rot verboten, Rot über Grün gleich erlaubt, Grün frei */
  signal(): 'rot' | 'rotgruen' | 'gruen' { return this.auf === 1 ? 'gruen' : this.will ? 'rotgruen' : 'rot'; }
  hindernisse(): Obstacle[] {
    const { x, y, psi, weite, bahn, gesamt = weite } = this.b, c = Math.cos(psi), s = Math.sin(psi);
    const feld = (q0: number, q1: number): Obstacle => ({ closed: true, kind: 'kai', pts: ([[-1, q0], [1, q0], [1, q1], [-1, q1]] as P[]).map(([a, q]) => [x + (a * bahn * c) / 2 - q * s, y + (a * bahn * s) / 2 + q * c]) });
    const fest = this.b.fest ? this.b.fest.map(([a, b]) => feld(a, b)) : gesamt > weite ? [feld(-gesamt / 2, -weite / 2), feld(weite / 2, gesamt / 2)] : [];
    return this.auf === 1 ? fest : [...fest, feld(-weite / 2, weite / 2)];
  }
}
