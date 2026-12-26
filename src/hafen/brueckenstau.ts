// Boote, die vor einer Klappbrücke warten (ADR 0033): Sie warten, bis die Brücke offen ist, fahren der Reihe nach durch und machen dahinter am
// Ufer fest. Ohne DOM, läuft auch in Node. Kein eigenes Physikmodell: Sie fahren eine feste Bahn ab und halten vor dem eigenen Boot an.

import type { BoatPreset } from '../model/types';
import { KN, type Obstacle } from '../physics/maneuver';

type P = [number, number];
export interface StauPlan {
  /** Name der Klappbrücke */
  bruecke: string;
  /** Mittellinie des Kanals (m) */
  linie: P[];
  /** je Boot, das vorderste zuerst: Stützpunkte [Strecke auf der Linie, Abstand nach links der Linie] (m) vom Wartepunkt bis zum Liegeplatz */
  bahnen: P[][];
}
/** Fahrt beim Durchfahren und Anfahren (geschätzt), Abstand zum Boot davor (m) */
const FAHRT = 2.5 * KN, ANFAHRT = 0.25, ABSTAND = 18;

/** Punkt auf der Bahn eines Wartenden nach `weg` Metern */
export function bahnPunkt(linie: P[], bahn: P[], weg: number): P {
  const b = bahn, r = Math.sign(b[b.length - 1][0] - b[0][0]), s = b[0][0] + r * weg;
  let i = 0;
  while (i < b.length - 2 && (s - b[i + 1][0]) * r > 0) i++;
  const k = Math.max(0, Math.min(1, (s - b[i][0]) / (b[i + 1][0] - b[i][0]))), q = b[i][1] + (b[i + 1][1] - b[i][1]) * k * k * (3 - 2 * k);
  let rest = s;
  for (let j = 0; ; j++) {
    const [ax, ay] = linie[j], [bx, by] = linie[j + 1], L = Math.hypot(bx - ax, by - ay);
    if (rest > L && j < linie.length - 2) { rest -= L; continue; }
    const ux = (bx - ax) / L, uy = (by - ay) / L;
    return [ax + ux * rest - uy * q, ay + uy * rest + ux * q];
  }
}
/** alle 3 m ein Punkt, vom Wartepunkt bis zum Liegeplatz */
export function bahnPunkte(linie: P[], bahn: P[]): P[] {
  const r: P[] = [], lang = Math.abs(bahn[bahn.length - 1][0] - bahn[0][0]);
  for (let s = 0; s <= lang; s += 3) r.push(bahnPunkt(linie, bahn, s));
  return r;
}

export class Wartender {
  x = 0; y = 0; psi = 0;
  /** zurückgelegter Weg auf der Bahn und Fahrt */
  weg = 0; v = 0;
  obstacle!: Obstacle;
  readonly lang: number;
  constructor(readonly boot: BoatPreset, private linie: P[], private bahn: P[]) {
    this.lang = Math.abs(bahn[bahn.length - 1][0] - bahn[0][0]);
    this.stelle();
  }
  get da(): boolean { return this.weg >= this.lang; }
  /** Strecke auf der Linie des Kanals */
  get s(): number { return this.bahn[0][0] + Math.sign(this.bahn[this.bahn.length - 1][0] - this.bahn[0][0]) * this.weg; }
  punkt(weg: number): P { return bahnPunkt(this.linie, this.bahn, weg); }
  /** Kurs als Sehne über das halbe Boot: So dreht es an den Knicken der Linie weich */
  private stelle() {
    const h = this.boot.hull.loa / 3, [ax, ay] = this.punkt(this.weg - h), [bx, by] = this.punkt(this.weg + h);
    this.x = (ax + bx) / 2; this.y = (ay + by) / 2; this.psi = Math.atan2(by - ay, bx - ax);
    const L = this.boot.hull.loa / 2, B = this.boot.hull.beam / 2, c = Math.cos(this.psi), s = Math.sin(this.psi);
    const um: P[] = [[L, 0], [L * 0.55, B * 0.85], [0, B], [-L * 0.8, B * 0.92], [-L, B * 0.7], [-L, -B * 0.7], [-L * 0.8, -B * 0.92], [0, -B], [L * 0.55, -B * 0.85]];
    this.obstacle = { pts: um.map(([a, b]) => [this.x + a * c - b * s, this.y + a * s + b * c]), closed: true, kind: 'boot' };
  }
  fahre(dt: number, darf: boolean, ich: { x: number; y: number; loa: number }) {
    if (this.da) { this.v = 0; return; }
    // eigenes Boot im Weg: anhalten
    const dx = ich.x - this.x, dy = ich.y - this.y, vor = dx * Math.cos(this.psi) + dy * Math.sin(this.psi), quer = Math.abs(-dx * Math.sin(this.psi) + dy * Math.cos(this.psi));
    const frei = !(vor > 0 && vor < this.boot.hull.loa / 2 + ich.loa / 2 + 8 && quer < 5);
    const soll = darf && frei ? Math.min(FAHRT, 0.15 + Math.sqrt(2 * 0.12 * (this.lang - this.weg))) : 0;
    this.v = soll > this.v ? Math.min(soll, this.v + ANFAHRT * dt) : Math.max(soll, this.v - 2 * ANFAHRT * dt);
    if (!this.v) return;
    this.weg = Math.min(this.lang, this.weg + this.v * dt);
    this.stelle();
  }
}

export class Brueckenstau {
  readonly boote: Wartender[];
  /** Strecke der Brücke auf der Linie */
  private bei: number;
  /** boote: so viele warten, wie Boote übergeben werden, höchstens so viele wie Bahnen */
  constructor(readonly plan: StauPlan, bruecke: { x: number; y: number }, boote: BoatPreset[]) {
    this.boote = boote.slice(0, plan.bahnen.length).map((b, i) => new Wartender(b, plan.linie, plan.bahnen[i]));
    let s = 0, best = Infinity; this.bei = 0;
    for (let i = 0; i + 1 < plan.linie.length; i++) {
      const [ax, ay] = plan.linie[i], [bx, by] = plan.linie[i + 1], L = Math.hypot(bx - ax, by - ay), t = Math.max(0, Math.min(L, ((bruecke.x - ax) * (bx - ax) + (bruecke.y - ay) * (by - ay)) / L));
      const d = Math.hypot(ax + ((bx - ax) * t) / L - bruecke.x, ay + ((by - ay) * t) / L - bruecke.y);
      if (d < best) { best = d; this.bei = s + t; }
      s += L;
    }
  }
  private durch(b: Wartender): boolean { return Math.sign(b.s - this.bei) !== Math.sign(this.plan.bahnen[0][0][0] - this.bei) && Math.abs(b.s - this.bei) > b.boot.hull.loa / 2 + 6; }
  /** Muss die Brücke noch offen bleiben? */
  get wartet(): boolean { return this.boote.some((b) => !this.durch(b)); }
  /** Hat sich das eigene Boot hinten angestellt? Dann gilt es als wartend, auch wenn die Brücke noch weit ist */
  angestellt(x: number, y: number, fahrt: number): boolean { const l = this.boote[this.boote.length - 1]; return !!l && !l.weg && fahrt < 1.8 && Math.hypot(x - l.x, y - l.y) < 35; }
  update(dt: number, offen: boolean, ich: { x: number; y: number; loa: number }) {
    this.boote.forEach((b, i) => {
      const vorne = this.boote[i - 1], platz = !vorne || vorne.da || Math.abs(vorne.s - b.s) > ABSTAND;
      // geht die Brücke nicht auf, bleibt es stehen; wer schon darunter ist, fährt weiter
      b.fahre(dt, platz && (offen || this.durch(b)), ich);
    });
  }
}
