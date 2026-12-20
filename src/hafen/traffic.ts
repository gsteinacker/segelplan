import type { BoatPreset } from '../model/types';
import type { Obstacle } from '../physics/maneuver';
import { KN } from '../physics/maneuver';
import { gespiegelt, vorbei, type SchiffsWelle } from '../physics/seegang';

// Gegenverkehr: ein anderes Boot fährt eine feste Linie und weicht dabei nach Steuerbord aus (wie es die
// Regel im engen Fahrwasser verlangt). Kein eigenes Physikmodell – es fährt einfach ab (Kinematik).

export interface TrafficSetup {
  /** Bootstyp aus der Sammlung (ist es das eigene, nimmt der Hafen ein anderes) */
  boat: string;
  from: [number, number];
  /** Kurs (rad, mathematisch: 0 = Ost) */
  psi: number;
  kn: number;
  /** so weit (m) weicht es nach Steuerbord aus, auf den ersten `over` Metern */
  dodge: number;
  over: number;
  /** nach so vielen Metern bleibt es stehen (Ende der Gasse) */
  run: number;
  /** Wellen, die es zieht: Höhe (m, Tal bis Kamm, in 20 m Abstand) und y der Kaimauer, die sie zurückwirft.
   *  Nur bei gerader Fahrt (dodge = 0) */
  welle?: { hoehe: number; kaiY?: number };
  /** zuerst auf der Stelle wenden (s), dann anfahren und am Ende sanft aufstoppen */
  wende?: number;
}

export class Traffic {
  x: number; y: number; psi: number;
  /** zurückgelegter Weg (m) */
  s = 0;
  /** Weg, den der Wellenkeil gelaufen ist: läuft weiter, wenn das Boot schon steht */
  private keil = 0;
  private t = 0;
  obstacle: Obstacle;
  constructor(public boat: BoatPreset, private cfg: TrafficSetup) {
    [this.x, this.y] = cfg.from;
    this.psi = cfg.psi + (cfg.wende ? Math.PI : 0);
    this.obstacle = this.poly();
  }

  update(dt: number) {
    const c = this.cfg;
    this.t += dt;
    if (c.wende && this.t < c.wende) {
      const k = this.t / c.wende;
      this.psi = c.psi + Math.PI * (1 - k * k * (3 - 2 * k));
      this.obstacle = this.poly();
      return;
    }
    // Wellen ziehende Boote fahren sanft an und stoppen sanft auf; ihr Wellenkeil läuft danach mit voller Fahrt weiter
    const voll = c.kn * KN, rest = c.run - this.s;
    const an = c.welle ? Math.min(1, 0.1 + (this.t - (c.wende ?? 0)) / 3) : 1;
    const v = voll * Math.min(an, c.welle ? Math.max(0.05, Math.sqrt(rest / 15)) : 1);
    this.keil += voll * an * dt;
    if (this.s >= c.run) return;
    this.s = Math.min(c.run, this.s + v * dt);
    // Ausweichen: sanfte S-Kurve nach Steuerbord, danach parallel weiter
    const k = Math.min(1, this.s / c.over), lat = c.dodge * (3 * k * k - 2 * k * k * k);
    const dLat = this.s < c.over ? (c.dodge * 6 * k * (1 - k)) / c.over : 0;
    const ux = Math.cos(c.psi), uy = Math.sin(c.psi);
    // Steuerbord = rechts der Fahrtrichtung
    this.x = c.from[0] + ux * this.s + uy * lat;
    this.y = c.from[1] + uy * this.s - ux * lat;
    this.psi = c.psi - Math.atan(dLat);
    this.obstacle = this.poly();
  }

  /** Wellen im Augenblick (Schiff, dazu ggf. sein Spiegelbild an der Mauer); leer, wenn es keine zieht */
  wellen(): SchiffsWelle[] {
    const { welle: w, from, psi, kn, run } = this.cfg;
    if (!w || !this.keil) return [];
    const s = { x: from[0] + Math.cos(psi) * this.keil, y: from[1] + Math.sin(psi) * this.keil, kurs: psi, fahrt: kn * KN, hoehe: w.hoehe, von: -this.keil, bis: run - this.keil, mauerY: w.kaiY };
    return w.kaiY === undefined ? [s] : [s, gespiegelt(s, w.kaiY)];
  }

  /** Sind die Wellen an diesem Ort durch? (auch die vom Kai zurückgeworfenen) */
  wellenVorbei(x: number, y: number): boolean {
    const w = this.wellen();
    return w.length > 0 && w.every((s) => vorbei(s, x, y));
  }

  /** Vor einem Hindernis sanft aufstoppen; die schon gemachten Wellen laufen weiter */
  stoppe() { this.cfg = { ...this.cfg, run: Math.min(this.cfg.run, this.s + 12) }; }

  get moving() { return this.s < this.cfg.run; }

  /** kleinster Abstand der Bootsmitten bisher (m) und auf welcher Seite es querab vorbeiging (+1 = Bb) */
  minDist = Infinity;
  passed: 1 | -1 | 0 = 0;
  private ahead = true;
  /** Lage zum eigenen Boot verfolgen (je Schritt aufrufen) */
  observe(x: number, y: number, psi: number) {
    const dx = this.x - x, dy = this.y - y;
    this.minDist = Math.min(this.minDist, Math.hypot(dx, dy));
    const bx = dx * Math.cos(psi) + dy * Math.sin(psi), by = -dx * Math.sin(psi) + dy * Math.cos(psi);
    if (this.ahead && bx < 0 && !this.passed) this.passed = by > 0 ? 1 : -1;
    this.ahead = bx >= 0;
  }

  /** Umriss (Achteck) für die Kollision – neu je Schritt, weil die Physik die Hüllbox je Hindernis merkt */
  private poly(): Obstacle {
    const L = this.boat.hull.loa / 2, B = this.boat.hull.beam / 2;
    const local: [number, number][] = [[L, 0], [L * 0.55, B * 0.85], [0, B], [-L * 0.8, B * 0.92], [-L, B * 0.7], [-L, -B * 0.7], [-L * 0.8, -B * 0.92], [0, -B], [L * 0.55, -B * 0.85]];
    const c = Math.cos(this.psi), s = Math.sin(this.psi);
    return { pts: local.map(([a, b]) => [this.x + a * c - b * s, this.y + a * s + b * c]), closed: true, kind: 'boot' };
  }
}

/** Motorboot, das im freien Fahren durch den Hafen pendelt, hin und zurück mit Schwell. Es fährt erst los, wenn
 *  das eigene Boot aus dem Weg ist, und stoppt davor auf – ein Modell des Schwells, kein Verkehrsteilnehmer mit Regeln. */
export class Pendler {
  cfg: TrafficSetup;
  faehrt = false;
  private aufHinweg = true;
  private warte = 10;
  private ziel: number;
  constructor(private hin: TrafficSetup, private zurueck: TrafficSetup) { this.cfg = hin; this.ziel = hin.run; }

  /** je Schritt aufrufen, vor Traffic.update. Liefert die nächste Fahrt, wenn das Boot neu aufgesetzt werden muss.
   *  ich: eigenes Boot, vy = Geschwindigkeit nach Norden (m/s) */
  update(dt: number, t: Traffic, ich: { x: number; y: number; vy: number; loa: number }): TrafficSetup | null {
    const bahn = this.cfg.from[1], ab = Math.abs(ich.y - bahn), hinzu = Math.max(0, ich.vy * Math.sign(bahn - ich.y));
    const platz = 7 + ich.loa / 2, dauer = this.cfg.run / (this.cfg.kn * KN) + (this.cfg.wende ?? 0);
    if (!this.faehrt) {
      this.warte -= dt;
      if (this.warte <= 0 && ab > platz + hinzu * dauer) this.faehrt = true;
      return null;
    }
    if (t.moving) {
      const voraus = (ich.x - t.x) * Math.cos(this.cfg.psi);
      if (ab < platz && voraus > 0 && voraus < 24 + ich.loa) t.stoppe();
      return null;
    }
    // steht: erst weiter, wenn die Wellen am eigenen Boot durch sind
    if (this.cfg.welle && !t.wellenVorbei(ich.x, ich.y)) return null;
    this.faehrt = false;
    const rest = this.ziel - t.s;
    if (rest > 15) {
      // unterwegs aufgestoppt: von hier aus zu Ende fahren
      this.cfg = { ...this.cfg, from: [t.x, t.y], run: rest, wende: undefined };
      this.warte = 3;
    } else {
      // am Ende des Hinwegs nur kurz warten: Dort liegt es nahe an der Gasse zu den Boxen
      this.aufHinweg = !this.aufHinweg;
      this.cfg = { ...(this.aufHinweg ? this.hin : this.zurueck), wende: 6 };
      this.warte = this.aufHinweg ? 30 : 5;
    }
    this.ziel = this.cfg.run;
    return this.cfg;
  }
}
