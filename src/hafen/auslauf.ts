// Boote, die nach dem Schleusen mit auslaufen (ADR 0038). Ohne DOM, läuft auch in Node.
//
// Modell: Ist das Tor offen, legen die Boote der Reihe nach ab, die vordersten zuerst, und fahren eine feste Bahn: von der Wand in die Mitte, durch das Tor und
// weiter auf der Linie im Hafenplan. Vor allem, was im Weg ist, halten sie an: eigenes Boot, andere Boote, geschlossene Klappbrücke. Wer hinter dem
// eigenen Boot liegt, lässt ihm den Vortritt, solange es nicht trödelt.

import type { BoatPreset } from '../model/types';
import { KN, type Obstacle } from '../physics/maneuver';
import { punktIn } from '../model/umriss';
import { bahnPunkt } from './brueckenstau';
import { boatPoly } from './harbor';
import type { Haupt, Kammer } from './schleuse';

type P = [number, number];
/** Fahrt in der Kammer und draußen, Beschleunigung (m/s²), Pause zwischen zwei Ablegern (s), Weg von der Wand zur Mitte und Luft nach vorn (m), geschätzt */
const LANGSAM = 1.5 * KN, FAHRT = 3 * KN, ANFAHRT = 0.12, PAUSE = 5, ZUR_MITTE = 15, LUFT = 5;
/** so lange (s) haben die Hinteren Geduld mit dem eigenen Boot; so weit weg (m) ist man, wenn sie aus dem Bild genommen werden */
const GEDULD = 45, FERN = 300;

export interface Bruecke { x: number; y: number; offen: boolean }
const abstand = (p: P[], x: number, y: number) => {
  if (punktIn(p, x, y)) return 0;
  let d = Infinity;
  p.forEach(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length], dx = bx - ax, dy = by - ay, f = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(ax + f * dx - x, ay + f * dy - y)); });
  return d;
};
/** Strecke auf der Linie, die dem Punkt am nächsten liegt, und der Abstand dorthin */
export function aufLinie(linie: P[], x: number, y: number): [number, number] {
  let s = 0, best: [number, number] = [0, Infinity];
  for (let i = 0; i + 1 < linie.length; i++) {
    const [ax, ay] = linie[i], [bx, by] = linie[i + 1], L = Math.hypot(bx - ax, by - ay) || 1, t = Math.max(0, Math.min(L, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L)), d = Math.hypot(ax + ((bx - ax) * t) / L - x, ay + ((by - ay) * t) / L - y);
    if (d < best[1]) best = [s + t, d];
    s += L;
  }
  return best;
}
/** Linie von der Kammer durch das Tor `nach` und weiter */
export function auslaufLinie(k: Kammer, nach: Haupt): P[] {
  const d = nach === 'oben' ? 1 : -1, welt = (a: number): P => [k.x + a * Math.cos(k.psi), k.y + a * Math.sin(k.psi)];
  return [welt((-d * k.l) / 2), welt(d * (k.l / 2 + 4)), ...(k.aus?.[nach] ?? [])];
}

export class Auslaeufer {
  x: number; y: number; psi: number;
  weg = 0; v = 0;
  /** hat abgelegt; ist weit weg und wird nicht mehr gezeigt */
  los = false; fort = false;
  obstacle: Obstacle;
  private bahn: P[];
  private dreh: number;
  readonly s0: number;
  constructor(readonly boot: BoatPreset, private linie: P[], ort: { x: number; y: number; psi: number }) {
    const [ax, ay] = linie[0], [bx, by] = linie[1], L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L;
    this.s0 = (ort.x - ax) * ux + (ort.y - ay) * uy;
    const q = -(ort.x - ax) * uy + (ort.y - ay) * ux, lang = linie.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - linie[i][0], p[1] - linie[i][1]), 0);
    this.bahn = [[this.s0, q], [this.s0 + ZUR_MITTE, 0], [lang, 0]];
    this.x = ort.x; this.y = ort.y; this.psi = ort.psi;
    this.dreh = Math.atan2(Math.sin(ort.psi - Math.atan2(uy, ux)), Math.cos(ort.psi - Math.atan2(uy, ux)));
    this.obstacle = { pts: boatPoly(boot, ort.x, ort.y, ort.psi), closed: true, kind: 'boot' };
  }
  get ende(): number { return this.bahn[2][0] - this.s0; }
  /** Strecke auf der Linie */
  get s(): number { return this.s0 + this.weg; }
  punkt(weg: number): P { return bahnPunkt(this.linie, this.bahn, Math.min(weg, this.ende - 0.01)); }
  stelle() {
    const h = this.boot.hull.loa / 3, [ax, ay] = this.punkt(this.weg - h), [bx, by] = this.punkt(this.weg + h);
    // die Schräge der Kammerwand verliert sich auf den ersten Metern
    this.x = (ax + bx) / 2; this.y = (ay + by) / 2; this.psi = Math.atan2(by - ay, bx - ax) + this.dreh * Math.exp(-this.weg / 5);
    this.obstacle.pts = boatPoly(this.boot, this.x, this.y, this.psi);
  }
  /** freie Strecke voraus (m) bis zum ersten Rumpf auf der Bahn, höchstens weit */
  freiBis(andere: P[][], weit: number): number {
    const nah = andere.filter((p) => Math.hypot(p[0][0] - this.x, p[0][1] - this.y) < weit + 30), B = this.boot.hull.beam / 2 + 0.3, bug = this.boot.hull.loa / 2;
    for (let d = 0; d <= weit; d += 1.5) { const [x, y] = this.punkt(this.weg + bug + d); if (nah.some((p) => abstand(p, x, y) < B)) return d; }
    return weit;
  }
  fahre(dt: number, frei: number, langsam: boolean) {
    // so schnell, dass es vor dem Hindernis noch zum Stehen kommt
    const soll = frei <= 0 ? 0 : Math.min(langsam ? LANGSAM : FAHRT, Math.sqrt(2 * 0.2 * frei));
    this.v = soll > this.v ? Math.min(soll, this.v + ANFAHRT * dt) : soll;
    if (soll < 0.02) { this.v = 0; return; }
    this.weg = Math.min(this.ende, this.weg + this.v * dt);
    this.stelle();
  }
}

export class Auslauf {
  readonly boote: Auslaeufer[];
  readonly linie: P[];
  private seit = 0;
  private warten = 0;
  constructor(readonly k: Kammer, readonly nach: Haupt, lagen: { boat: BoatPreset; x: number; y: number; psi: number }[]) {
    this.linie = auslaufLinie(k, nach);
    this.boote = lagen.map((l) => new Auslaeufer(l.boat, this.linie, l));
  }
  /** liegt oder fährt noch ein Boot in der Kammer oder im Tor, nachdem das erste abgelegt hat? Dann bleibt das Tor offen */
  get imTor(): boolean { return this.boote.some((b) => b.los) && this.boote.some((b) => !b.fort && b.s < this.k.l + 12); }
  /** Boote, die vor oder unter dieser Brücke sind */
  vor(x: number, y: number): boolean { const [s, d] = aufLinie(this.linie, x, y); return d < 12 && this.boote.some((b) => b.los && !b.fort && b.s < s + b.boot.hull.loa / 2 + 8 && b.s > s - 60); }
  /**
   * offen: das Ausfahrtstor steht ganz offen; ich: Rumpf des eigenen Boots; angebunden: Nummern der Boote, an denen es mit einer Leine hängt;
   * andere: weitere Rümpfe, die im Weg sein können
   */
  update(dt: number, offen: boolean, ich: { x: number; y: number; pts: P[] }, angebunden: Set<number>, bruecken: Bruecke[], andere: P[][] = []) {
    this.seit += dt;
    const [meins, quer] = aufLinie(this.linie, ich.x, ich.y), drin = meins < this.k.l && quer < this.k.w;
    // Vortritt für das eigene Boot: Solange es in der Kammer liegt, legt niemand hinter ihm ab, bis die Geduld zu Ende ist
    const dran = this.boote.filter((b) => !b.los).every((b) => b.s0 < meins);
    this.warten = offen && drin && dran ? this.warten + dt : 0;
    this.boote.forEach((b, i) => {
      if (b.fort) return;
      const rest = [ich.pts, ...andere, ...this.boote.filter((c) => c !== b && !c.fort).map((c) => c.obstacle.pts as P[])];
      if (!b.los) {
        const vorn = this.boote.every((c) => c === b || c.los || c.s0 <= b.s0);
        if (!offen || !vorn || this.seit < PAUSE || angebunden.has(i) || (drin && b.s0 < meins && this.warten < GEDULD) || b.freiBis(rest, 14) < 14) return;
        b.los = true; this.seit = 0;
      }
      let frei = b.freiBis(rest, 26) - LUFT;
      // geschlossene Klappbrücke: davor halten; wer schon darunter ist, fährt weiter
      for (const q of bruecken) if (!q.offen) { const [s, d] = aufLinie(this.linie, q.x, q.y), rein = s - 14 - (b.s + b.boot.hull.loa / 2); if (d < 12 && rein > -3) frei = Math.min(frei, rein); }
      b.fahre(dt, Math.min(frei, b.ende - b.weg), b.s < this.k.l);
      if (b.s > this.k.l + 40 && (Math.hypot(b.x - ich.x, b.y - ich.y) > FERN || b.weg >= b.ende - 1)) b.fort = true;
    });
  }
}
