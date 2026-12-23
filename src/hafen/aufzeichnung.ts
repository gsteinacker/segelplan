import { KN, type ManeuverState } from '../physics/maneuver';

// Aufzeichnung der eigenen Fahrt für den Rückblick und die Bewertung: zweimal je Sekunde Lage, Fahrt, Maschine und Ruder, dazu Marken für
// Berührungen, Leinen und Grund. Ohne DOM, läuft auch in Node.

const TAKT = 0.5;
/** höchstens 20 Minuten; danach fällt der Anfang weg */
const HOECHSTENS = 2400;

export interface Probe {
  t: number; x: number; y: number; psi: number;
  /** Fahrt über Grund (kn), voraus positiv */
  fahrt: number;
  /** Gashebel nach Verzögerung −1 … 1 */
  gas: number;
  /** Ruderlage (°), + = Bug nach Backbord */
  ruder: number;
}
export type MarkenArt = 'stoss' | 'grund' | 'leine' | 'schraube' | 'ziel';
export interface Marke { t: number; art: MarkenArt; text: string; /** ein Fehler, kein gewöhnliches Ereignis */ schlimm: boolean; x: number; y: number }

export class Aufzeichnung {
  readonly proben: Probe[] = [];
  readonly marken: Marke[] = [];

  neu() { this.proben.length = this.marken.length = 0; }

  nimm(t: number, s: ManeuverState) {
    const l = this.proben.at(-1);
    if (l && t - l.t < TAKT) return;
    this.proben.push({ t, x: s.x, y: s.y, psi: s.psi, fahrt: ((s.u < 0 ? -1 : 1) * Math.hypot(s.u, s.v)) / KN, gas: s.throttle, ruder: (s.rudder * 180) / Math.PI });
    if (this.proben.length > HOECHSTENS) {
      this.proben.shift();
      while (this.marken.length && this.marken[0].t < this.proben[0].t) this.marken.shift();
    }
  }

  merke(t: number, art: MarkenArt, text: string, s: { x: number; y: number }, schlimm = false) { this.marken.push({ t, art, text, schlimm, x: s.x, y: s.y }); }

  get von() { return this.proben[0]?.t ?? 0; }
  get bis() { return this.proben.at(-1)?.t ?? 0; }

  /** Lage zu einem Zeitpunkt, zwischen zwei Proben gemittelt */
  bei(t: number): Probe | null {
    const p = this.proben;
    if (!p.length) return null;
    let a = 0, b = p.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (p[m].t <= t) a = m; else b = m; }
    const q = p[a], r = p[b], k = r.t > q.t ? Math.max(0, Math.min(1, (t - q.t) / (r.t - q.t))) : 0, m = (u: number, v: number) => u + (v - u) * k;
    return { t, x: m(q.x, r.x), y: m(q.y, r.y), psi: q.psi + Math.atan2(Math.sin(r.psi - q.psi), Math.cos(r.psi - q.psi)) * k, fahrt: m(q.fahrt, r.fahrt), gas: m(q.gas, r.gas), ruder: m(q.ruder, r.ruder) };
  }
}
