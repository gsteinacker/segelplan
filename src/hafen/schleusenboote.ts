// Boote, die in „knallvoll“ schon in der Schleusenkammer liegen (ADR 0038). Ohne DOM, läuft auch in Node.
//
// Modell, frei erfunden: Beide Wände sind belegt. Frei ist ein einziger Platz an der Wand, bei jedem Start ein anderer, oder gar keiner; dann bleibt
// nur, längsseits an eines der Boote zu gehen. Die Mitte der Kammer bleibt offen: So kommt man hinein und als Erster wieder hinaus.

import type { BoatPreset } from '../model/types';
import { punktIn } from '../model/umriss';
import type { Obstacle } from '../physics/maneuver';
import { boatPoly, nachbarKlampen, type Harbor, type ShorePoint } from './harbor';
import type { Haupt, Kammer } from './schleuse';

export interface SchleusenBelegung {
  boote: { boat: BoatPreset; x: number; y: number; psi: number; /** zeigt von der Wand zur Kammermitte */ n: [number, number] }[];
  /** freier Platz an der Wand; null: nur noch längsseits an einem Boot */
  platz: { x: number; y: number; psi: number; l: number } | null;
}
/** Abstand zu den Toren (m, Schwenkbereich und Drempel), am Ausfahrtstor mehr, damit die Vordersten vor dem Tor in die Mitte kommen; zur Wand (Fender) und zwischen den Booten; Luft neben dem eigenen Boot beim Hineinfahren (geschätzt) */
const TOR = 7, AUSFAHRT = 16, WAND = 0.35, LUECKE = 1.2, LUFT = 1.6;

/** Abstand der Wand von der Kammerachse an der Stelle a, seite 1 links, -1 rechts */
export type Wand = (a: number, seite: 1 | -1) => number;
/** Wände aus dem Hafenplan: In der Karte laufen sie nicht immer parallel (Lemstersluis) */
export function wandAus(h: Harbor): Wand {
  const k = h.schleuse!, c = Math.cos(k.psi), s = Math.sin(k.psi), breit = k.breit ?? k.w, nah = h.areas.filter((ar) => ar.kind !== 'steg');
  return (a, seite) => {
    for (let q = 1; q < breit; q += 0.1) { const x = k.x + a * c - seite * q * s, y = k.y + a * s + seite * q * c; if (nah.some((ar) => punktIn(ar.pts as [number, number][], x, y))) return q; }
    return breit / 2;
  };
}

export function belegeSchleuse(k: Kammer, own: BoatPreset, flotte: BoatPreset[], zufall: () => number, wand: Wand = () => (k.breit ?? k.w) / 2, nach: Haupt = 'oben'): SchleusenBelegung {
  const unten = nach === 'unten' ? AUSFAHRT : Math.max(TOR, k.freiUnten ?? 0), oben = nach === 'oben' ? AUSFAHRT : TOR, L = k.l - unten - oben, mitte0 = (unten - oben) / 2, lang = own.hull.loa + 4, c = Math.cos(k.psi), s = Math.sin(k.psi);
  const passend = flotte.filter((b) => b.hull.draft < k.tiefe - 0.3 && b.hull.beam < k.w - 1);
  let boote: SchleusenBelegung['boote'] = [];
  /** an der Wand entlang, l lang und b breit, Mitte bei a; null, wenn die Kammer dort zu eng ist, um daran vorbeizufahren */
  const an = (a: number, q: 1 | -1, l: number, b: number) => {
    const w0 = wand(a - l / 2, q), w1 = wand(a + l / 2, q), dreh = Math.atan2(q * (w1 - w0), l), innen = Math.min(w0, w1, wand(a, q)) - WAND - b;
    // jede Seite lässt die halbe Fahrgasse frei, gemessen von der Mitte zwischen den Wänden
    const mitte = Math.min(...[a - l / 2, a, a + l / 2].map((x) => (wand(x, 1) + wand(x, -1)) / 2 - wand(x, q)));
    if (innen + mitte < (own.hull.beam + LUFT) / 2) return null;
    const m = (w0 + w1) / 2 - WAND - b / 2 - Math.max(0, (w0 + w1) / 2 - wand(a, q)), psi = k.psi + dreh;
    return { x: k.x + a * c - q * m * s, y: k.y + a * s + q * m * c, psi, n: [q * Math.sin(psi), -q * Math.cos(psi)] as [number, number] };
  };
  if (!passend.length || lang > L) return { boote, platz: null };
  const seite = zufall() < 0.5 ? 1 : -1, anDerWand = zufall() < 0.7;
  let platz: SchleusenBelegung['platz'] = null;
  // liegt der freie Platz an einer zu engen Stelle, wird neu ausgelost
  for (let versuch = 0; versuch < 12 && (!versuch || (anDerWand && !platz)); versuch++) { boote = []; for (const q of [1, -1] as const) {
    // erst die Boote auslosen, dann die Lücke zwischen zwei davon oder an ein Ende setzen
    const hier = anDerWand && q === seite, reihe: BoatPreset[] = [];
    let rest = L - (hier ? lang : 0);
    for (;;) { const f = passend.filter((b) => b.hull.loa + LUECKE <= rest); if (!f.length) break; const b = f[Math.floor(zufall() * f.length)]; reihe.push(b); rest -= b.hull.loa + LUECKE; }
    const nr = hier ? Math.floor(zufall() * (reihe.length + 1)) : -1, luft = rest / (reihe.length + 1);
    let a = mitte0 - L / 2 + luft / 2;
    for (let i = 0; i <= reihe.length; i++) {
      if (i === nr) { const p = an(a + lang / 2, q, own.hull.loa, own.hull.beam); if (p) platz = { x: p.x, y: p.y, psi: p.psi, l: lang }; a += lang; }
      const b = reihe[i]; if (!b) break;
      const p = an(a + b.hull.loa / 2, q, b.hull.loa, b.hull.beam);
      if (p) boote.push({ boat: b, ...p, psi: nach === 'oben' ? p.psi : p.psi + Math.PI });
      a += b.hull.loa + LUECKE + luft;
    }
  } }
  return { boote, platz };
}

/** Die ausgelosten Boote im Hafen: Hindernisse, Klampen zum Belegen und Decks, auf die die Crew übersteigt; `weg` nimmt sie wieder heraus */
export class Kammerboote {
  readonly hindernisse: Obstacle[];
  /** je Boot seine Klampen */
  private klampen: ShorePoint[][];
  constructor(private h: Harbor, readonly belegung: SchleusenBelegung) {
    this.hindernisse = belegung.boote.map((b) => ({ pts: boatPoly(b.boat, b.x, b.y, b.psi), closed: true, kind: 'boot' }));
    this.klampen = belegung.boote.map(({ boat, x, y, psi, n }) => nachbarKlampen(boat).map(([dx, q]): ShorePoint => ({ x: x + Math.cos(psi) * dx + n[0] * q, y: y + Math.sin(psi) * dx + n[1] * q, z: boat.hull.freeboard, kind: 'klampe', dir: psi, boot: true })));
    h.points.push(...this.klampen.flat()); h.land.push(...this.hindernisse);
  }
  /** Hängt an einer Klampe dieses Boots eine der Leinen? */
  haelt(i: number, anker: (ShorePoint | null | undefined)[]): boolean { return anker.some((p) => p && this.klampen[i].includes(p)); }
  /** Das Boot legt ab: Belegen und Übersteigen geht dort nicht mehr */
  legtAb(i: number) {
    for (const p of this.klampen[i]) { const k = this.h.points.indexOf(p); if (k >= 0) this.h.points.splice(k, 1); }
    const k = this.h.land.indexOf(this.hindernisse[i]); if (k >= 0) this.h.land.splice(k, 1);
  }
  weg() { this.klampen.forEach((_, i) => this.legtAb(i)); }
}
