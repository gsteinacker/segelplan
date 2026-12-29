import { KN, type Obstacle } from '../physics/maneuver';
import { schiffsWellen, schwellWerte, ueberlagert, type SchiffsWelle, type WellenAn } from '../physics/seegang';
import type { Harbor, Schiff } from './harbor';
import { istWasser } from './kai';

// Passierende Schiffe auf dem Fahrwasser (Modell). Sie fahren eine feste Linie aus dem Hafenplan ab (Kinematik, kein eigenes Fahrmodell), jede
// Richtung auf ihrer rechten Seite (KVR Regel 9). Liegt etwas auf ihrer Bahn, geben sie das Warnsignal und stoppen davor auf. Höchstens zwei zugleich.
// Ohne DOM und three.js; das Bild steht in src/view/verkehrsschiffe.ts.

type P = [number, number];
/** Was fährt. Maße, wo keine Quelle steht, übliche Größen; Fahrt, Tiefgang und Wellenhöhe geschätzt (Modell) */
export interface SchiffsTyp {
  name: string; bau: Omit<Schiff, 'x' | 'y' | 'psiDeg'> | /** Yacht aus der Bootssammlung */ { yacht: string; l: number; b: number };
  kn: number; tiefgang: number;
  /** Welle in 20 m Abstand (m, Tal bis Kamm) bei voller Fahrt */
  welle: number;
  /** Grundton des Horns (Hz): ab 75 m Länge 130 bis 350, darunter 250 bis 700 (KVR Anlage III, gesetze-im-internet.de, gelesen 2026-12-28) */
  ton: number;
}
export const TYPEN = {
  container: { name: 'Containerschiff', bau: { art: 'frachter', form: 'frachtschiff', l: 134, b: 22, farbe: '#23405e', schlot: '#23405e', kisten: true, flagge: 'NL' }, kn: 8, tiefgang: 6.5, welle: 0.26, ton: 135 },
  frachter: { name: 'Küstenfrachter', bau: { art: 'frachter', form: 'frachtschiff', l: 88, b: 12.5, farbe: '#2f5d46', schlot: '#d9a441', flagge: 'DE' }, kn: 8, tiefgang: 4.5, welle: 0.24, ton: 160 },
  binnenschiff: { name: 'Binnenschiff', bau: { art: 'frachter', form: 'binnenschiff', l: 86, b: 9.5, farbe: '#20262c', flagge: 'NL' }, kn: 6.5, tiefgang: 2.5, welle: 0.14, ton: 180 },
  schlepper: { name: 'Schlepper', bau: { art: 'dampfer', form: 'schlepper', l: 28, b: 8.4, farbe: '#1c1f22', schlot: '#d9a441', flagge: 'DE' }, kn: 8, tiefgang: 3.5, welle: 0.36, ton: 260 },
  kutter: { name: 'Kutter', bau: { art: 'dampfer', form: 'kutter', l: 17, b: 5, farbe: '#2a5a86', flagge: 'DE' }, kn: 6.5, tiefgang: 1.7, welle: 0.2, ton: 330 },
  kutterDk: { name: 'Kutter', bau: { art: 'dampfer', form: 'kutter', l: 17, b: 5, farbe: '#6fa0bf', flagge: 'DK' }, kn: 6.5, tiefgang: 1.7, welle: 0.2, ton: 330 },
  fischt: { name: 'Kutter beim Fischen', bau: { art: 'dampfer', form: 'kutter', l: 17, b: 5, farbe: '#8c2f2a', fang: true, flagge: 'DE' }, kn: 3, tiefgang: 1.7, welle: 0.05, ton: 330 },
  // 27,90 × 6,20 m, Tiefgang 1,95 m (Datenblatt der 28-Meter-Klasse, seenotretter.de, gelesen 2026-12-28); im Revier fährt er hier langsam
  seenotretter: { name: 'Seenotrettungskreuzer', bau: { art: 'dampfer', form: 'seenotretter', l: 27.9, b: 6.2, farbe: '#f1f1ec', flagge: 'DE' }, kn: 9, tiefgang: 2, welle: 0.34, ton: 300 },
  polizei: { name: 'Wasserschutzpolizei', bau: { art: 'dampfer', form: 'polizeiboot', l: 20, b: 5, farbe: '#24457a', flagge: 'DE' }, kn: 9, tiefgang: 1.6, welle: 0.28, ton: 340 },
  // 30 × 8 m, höchstens 2 m Tiefgang: Angaben zu den neuen Hamburger Hafenfähren (electrive.net, gelesen 2026-12-28), Farben geschätzt
  hafenfaehre: { name: 'Hafenfähre', bau: { art: 'dampfer', form: 'ausflug', l: 30, b: 8, farbe: '#2f7d5b', schlot: '#c9c2a8', flagge: 'DE' }, kn: 9, tiefgang: 2, welle: 0.26, ton: 290 },
  ausflug: { name: 'Ausflugsschiff', bau: { art: 'dampfer', form: 'ausflug', l: 26, b: 6.2, farbe: '#f1f1ec', schlot: '#2f5f8a', flagge: 'HR' }, kn: 7.5, tiefgang: 1.6, welle: 0.2, ton: 300 },
  ausflugDe: { name: 'Ausflugsschiff', bau: { art: 'dampfer', form: 'ausflug', l: 26, b: 6.2, farbe: '#24457a', schlot: '#b9733f', flagge: 'DE' }, kn: 7.5, tiefgang: 1.6, welle: 0.2, ton: 300 },
  // „Alexandra“: Maße wie am Kai (src/hafen/plans/index.ts)
  dampfer: { name: 'Salondampfer', bau: { art: 'dampfer', l: 37, b: 7.2, farbe: '#1c2024', flagge: 'DE' }, kn: 7, tiefgang: 2.6, welle: 0.2, ton: 250 },
  // Pendelfähre Vegesack–Lemwerder: vorn und achtern Klappen; Maße und Farben geschätzt
  weserfaehre: { name: 'Fähre', bau: { art: 'faehre', l: 44, b: 12, farbe: '#eef0ef', flagge: 'DE' }, kn: 6, tiefgang: 1.8, welle: 0.1, ton: 270 },
  // wie die Fähren am Anleger auf Norderney (74,3 × 13,4 m) und in Svendborg (48 × 12 m), siehe src/hafen/plans/index.ts
  inselfaehre: { name: 'Fähre', bau: { art: 'faehre', l: 74.3, b: 13.4, farbe: '#eef0ef', schlot: '#eef0ef', mast: '#d08a2c', ringe: ['#1c1f22', '#c8352c', '#2a5aa0'], flagge: 'DE' }, kn: 9, tiefgang: 1.8, welle: 0.24, ton: 255 },
  sundfaehre: { name: 'Fähre', bau: { art: 'faehre', l: 48, b: 12, farbe: '#f2f2ee', schlot: '#24458c', flagge: 'DK' }, kn: 8, tiefgang: 2.4, welle: 0.24, ton: 270 },
  plattboden: { name: 'Plattbodenschiff', bau: { art: 'segler', form: 'plattboden', l: 22, b: 5.4, farbe: '#1f6b50', masten: 1, flagge: 'NL' }, kn: 5.5, tiefgang: 1.3, welle: 0.1, ton: 350 },
  segler: { name: 'Segelyacht', bau: { yacht: 'contessa32', l: 9.75, b: 2.9 }, kn: 4.5, tiefgang: 1.8, welle: 0.05, ton: 450 },
} as const satisfies Record<string, SchiffsTyp>;
export type TypId = keyof typeof TYPEN;
export const typ = (id: TypId): SchiffsTyp => TYPEN[id];

/** Fahrweg im Hafenplan (`verkehr`): Mittellinie, wie weit (m) jede Richtung rechts davon fährt und welche Schiffe kommen. `einbahn`: nur in Zeichenrichtung, eins nach
 *  dem anderen (hinein, gewendet, hinaus). `pendel`: eine Fähre zwischen den Enden, dort liegt sie `halt` s */
export interface Fahrweg { weg: P[]; spur?: number; schiffe: TypId[]; /** kommt nach dem Start als Erstes */ zuerst?: TypId; einbahn?: true; pendel?: { halt: number } }

/** Punkte in festem Abstand entlang der Bahn */
export interface Bahn { x: Float32Array; y: Float32Array; len: number; /** Abstand der Punkte (m), rund 5 */ d: number }
const RASTER = 5;
export function bahn(weg: P[], spur: number, zurueck = false, rund = true): Bahn {
  let p = zurueck ? [...weg].reverse() : weg;
  // Ecken abrunden (Chaikin), die Enden bleiben
  if (rund) for (let r = 0; r < 4; r++) p = [p[0], ...p.slice(1).flatMap(([x, y], i): P[] => { const [a, b] = p[i]; return [[a * 0.75 + x * 0.25, b * 0.75 + y * 0.25], [a * 0.25 + x * 0.75, b * 0.25 + y * 0.75]]; }), p[p.length - 1]];
  if (spur) p = p.map(([x, y], i): P => { const [ax, ay] = p[Math.max(0, i - 1)], [bx, by] = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(bx - ax, by - ay) || 1; return [x + ((by - ay) / l) * spur, y - ((bx - ax) / l) * spur]; });
  const len = p.slice(1).reduce((s, [x, y], i) => s + Math.hypot(x - p[i][0], y - p[i][1]), 0), n = Math.round(len / RASTER) + 1, D = len / (n - 1), X = new Float32Array(n), Y = new Float32Array(n);
  let i = 0, ab = 0;
  for (let k = 0; k < n; k++) {
    let d = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]);
    while (k * D > ab + d && i < p.length - 2) { ab += d; i++; d = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); }
    const q = d ? (k * D - ab) / d : 0;
    X[k] = p[i][0] + (p[i + 1][0] - p[i][0]) * q; Y[k] = p[i][1] + (p[i + 1][1] - p[i][1]) * q;
  }
  return { x: X, y: Y, len, d: D };
}
const wert = (a: Float32Array, q: number) => { const i = Math.max(0, Math.min(a.length - 2, Math.floor(q))); return a[i] + (a[i + 1] - a[i]) * (q - i); };
/** Lage eines Schiffs der Länge l, dessen Mitte bei s (m) auf der Bahn ist: Bug und Heck laufen auf der Linie, das gibt ruhige Bögen */
export function lageAuf(b: Bahn, s: number, l: number, aus = { x: 0, y: 0, psi: 0 }) {
  const h = l * 0.3, u = (s - h) / b.d, o = (s + h) / b.d, ax = wert(b.x, u), ay = wert(b.y, u), bx = wert(b.x, o), by = wert(b.y, o);
  aus.x = (ax + bx) / 2; aus.y = (ay + by) / 2; aus.psi = Math.atan2(by - ay, bx - ax);
  return aus;
}

/** Beschleunigen, ruhig und hart aufstoppen (m/s²): viel kräftiger als bei echten Schiffen, sonst bräuchte ein Frachter hunderte Meter (Modell) */
const AN = 0.12, BREMS = 0.25, NOT = 1.5;
/** Abstand (m), den der Bug hält, Luft neben der Bordwand, und so weit vor dem Bug kommt das Warnsignal */
const HALT = 14, LUFT = 4, WARN = 130;
/** auf dieser Strecke (m) tauchen Schiffe am Ende ihres Wegs auf und unter */
const RAND = 130;

export interface Ich { x: number; y: number; psi: number; loa: number; beam: number; /** Fahrt über Grund (m/s) */ vx?: number; vy?: number }
/** So weit (s) voraus schaut der Schiffsführer, wenn jemand auf seinen Weg zuhält, und so nah (m) darf es höchstens werden */
const VORAUS = 45, KNAPP = 8;

/** Ein fahrendes Schiff; wird für das nächste wiederverwendet */
export class Fahrt {
  aktiv = false; typ: TypId = 'frachter'; t: SchiffsTyp = TYPEN.frachter;
  x = 0; y = 0;
  /** Kurs; das Bild einer Pendelfähre dreht am Anleger nicht mit (`achteraus`) */
  psi = 0; achteraus = false;
  s = 0; v = 0;
  /** 0 = unsichtbar (weit weg), 1 = da */
  da = 0;
  /** steht oder bremst, weil jemand davor liegt */
  gestoppt = false;
  /** fahren beide so weiter, wird es eng */
  droht = false;
  /** zählt hoch, wenn ein neues Schiff eingesetzt wird */
  nr = 0;
  bahn!: Bahn;
  welle: SchiffsWelle = { x: 0, y: 0, kurs: 0, fahrt: 1, hoehe: 0 };
  werte = schwellWerte(this.welle);
  /** Pause bis zur nächsten Fahrt (s) */
  warte = 0;
  /** nächstes Hindernis: Weg der Schiffsmitte, bis zu dem sie höchstens darf */
  frei = Infinity;
  hornPause = 0; hornZahl = 0;
  schutz = 0; schutzZiel = 0;

  lage() { lageAuf(this.bahn, this.s, this.t.bau.l, this); }
}

/** Liegt das eigene Boot in der Rauchfahne? Sie zieht vom Schornstein weg mit dem Wind abzüglich der Fahrt des Dampfers und wird dabei breiter. Der Dampfer muss dafür
 *  in Luv sein. wx, wy: wohin der Wind weht (m/s, Ost und Nord). Breite und Reichweite der Fahne geschätzt (Modell) */
export function imRuss(f: { x: number; y: number; psi: number; v: number }, ich: Ich, wx: number, wy: number): boolean {
  const w = Math.hypot(wx, wy), rx = ich.x - f.x, ry = ich.y - f.y, d = Math.hypot(rx, ry);
  if (w < 1 || d > 160 || rx * wx + ry * wy < 0.35 * d * w) return false;
  const ax = wx - f.v * Math.cos(f.psi), ay = wy - f.v * Math.sin(f.psi), a = Math.hypot(ax, ay);
  return a > 0.3 && rx * ax + ry * ay > 0 && Math.abs(rx * ay - ry * ax) / a < ich.loa / 2 + 3 + 0.1 * d;
}

/** Umriss für Physik und Selbsttest */
export function umriss(f: { x: number; y: number; psi: number }, l: number, b: number): P[] {
  const c = Math.cos(f.psi), n = Math.sin(f.psi), L = l / 2, B = b / 2;
  return ([[L, 0], [L * 0.72, B * 0.8], [L * 0.4, B], [-L, B], [-L, -B], [L * 0.4, -B], [L * 0.72, -B * 0.8]] as P[]).map(([a, q]) => [f.x + a * c - q * n, f.y + a * n + q * c]);
}

export class Verkehr {
  /** höchstens zwei zugleich: eine je Richtung oder die Fähre und ein Schiff */
  readonly fahrten = [new Fahrt(), new Fahrt()];
  /** Schiffe nah am eigenen Boot, für die Physik */
  readonly nah: Obstacle[] = [];
  /** Wellen am Ort, für die Physik; bleibt dasselbe, solange die Kurse stehen */
  feld: WellenAn;
  private bahnen: [Bahn, Bahn]; private weg: Fahrweg;
  private faehre: { bahnen: [Bahn, Bahn]; halt: number; hin: 0 | 1; dauer: number; quert: [number, number] } | null = null;
  private wuerfel: number; private takt = 0; private richtung: 0 | 1 = 0; private zuletzt: TypId | null = null;
  private schwellListe;

  constructor(wege: Fahrweg[], private hafen: Harbor, ich: Ich, saat = 1) {
    this.wuerfel = Math.floor(saat) >>> 0 || 1;
    this.weg = wege.find((w) => !w.pendel)!;
    const spur = this.weg.spur ?? 0; this.bahnen = [bahn(this.weg.weg, spur), bahn(this.weg.weg, spur, true)];
    const p = wege.find((w) => w.pendel);
    if (p) {
      const bahnen: [Bahn, Bahn] = [bahn(p.weg, 0), bahn(p.weg, 0, true)], t = typ(p.schiffe[0]);
      this.faehre = { bahnen, halt: p.pendel!.halt, hin: 0, dauer: bahnen[0].len / (t.kn * KN) + 25, quert: [this.kreuzung(this.bahnen[0], bahnen[0]), this.kreuzung(this.bahnen[1], bahnen[0])] };
      this.setze(this.fahrten[0], p.schiffe[0], bahnen[0], 0); this.fahrten[0].v = 0; this.fahrten[0].da = 1; this.fahrten[0].warte = 12;
    }
    // das erste ist schon unterwegs und bald zu sehen, aber mit Abstand zum eigenen Boot
    const f = this.fahrten[this.faehre ? 1 : 0], b = this.bahnen[this.richtung = this.weg.einbahn || this.zufall() < 0.5 ? 0 : 1];
    let nah = 0, d = Infinity; for (let i = 0; i < b.x.length; i++) { const q = Math.hypot(b.x[i] - ich.x, b.y[i] - ich.y); if (q < d) { d = q; nah = i * b.d; } }
    this.setze(f, (this.zuletzt = this.weg.zuerst ?? this.waehle()), b, Math.max(0, nah - 330 - f.t.bau.l / 2));
    if (!this.platz(f, ich, 180)) { f.s = 0; f.lage(); }
    if (!this.faehre) this.fahrten[1].warte = this.weg.einbahn ? Infinity : 45 + 50 * this.zufall();
    this.schwellListe = this.fahrten.map((q) => q.werte);
    this.feld = this.neuesFeld();
  }
  private zufall() { this.wuerfel = (Math.imul(this.wuerfel, 1664525) + 1013904223) >>> 0; return this.wuerfel / 4294967296; }
  private waehle(): TypId {
    const l = this.weg.schiffe; let t = l[Math.floor(this.zufall() * l.length)];
    if (t === this.zuletzt) t = l[(l.indexOf(t) + 1) % l.length];
    return (this.zuletzt = t);
  }
  /** Stelle der Schiffsbahn, die der Fähre am nächsten kommt */
  private kreuzung(a: Bahn, b: Bahn) {
    let s = 0, d = Infinity;
    for (let i = 0; i < a.x.length; i++) for (let j = 0; j < b.x.length; j++) { const q = (a.x[i] - b.x[j]) ** 2 + (a.y[i] - b.y[j]) ** 2; if (q < d) { d = q; s = i * a.d; } }
    return s;
  }
  private setze(f: Fahrt, id: TypId, b: Bahn, s: number) {
    f.aktiv = true; f.typ = id; f.t = typ(id); f.bahn = b; f.s = s; f.v = f.t.kn * KN; f.nr++; f.frei = Infinity; f.gestoppt = f.droht = false; f.hornPause = 0; f.hornZahl = 0; f.schutz = f.schutzZiel = 0; f.achteraus = false;
    f.da = 0; f.lage();
    f.welle.fahrt = f.v; f.welle.hoehe = 0;
    const w = schwellWerte(f.welle); f.werte.mass[0] = w.mass[0]; f.werte.mass[1] = w.mass[1]; f.werte.mass[2] = 0;
  }
  private platz(f: Fahrt, ich: Ich, luft: number) { return Math.hypot(f.x - ich.x, f.y - ich.y) > f.t.bau.l / 2 + ich.loa / 2 + luft; }
  private neuesFeld() { return ueberlagert(this.fahrten.map((f) => schiffsWellen(f.welle, 0))); }

  /** je Rechenschritt; `horn`: Ein Schiff gibt das Warnsignal */
  update(dt: number, ich: Ich, horn?: (f: Fahrt) => void) {
    const pruefen = (this.takt += dt) > 0.2; if (pruefen) this.takt = 0;
    this.nah.length = 0;
    let gedreht = false;
    for (let i = 0; i < 2; i++) {
      const f = this.fahrten[i], pendelt = i === 0 && !!this.faehre;
      if (!f.aktiv) {
        if ((f.warte -= dt) > 0) continue;
        // jede Richtung hat ihre eigene Bahn: nie zwei hintereinander in derselben
        const r: 0 | 1 = this.weg.einbahn ? 0 : this.faehre ? (this.zufall() < 0.5 ? 0 : 1) : ((1 - this.richtungVon(this.fahrten[1 - i])) as 0 | 1);
        this.richtung = r; this.setze(f, this.waehle(), this.bahnen[r], 0);
        if (!this.platz(f, ich, 80)) { f.aktiv = false; f.warte = 15; continue; }
      }
      if (pruefen) { f.frei = this.voraus(f, ich); f.schutzZiel = this.offen(f, ich); f.droht = this.kreuzt(f, ich); }
      f.hornPause -= dt;
      if (pendelt && f.warte > 0) { f.warte -= dt; f.v = 0; if (f.warte <= 0 && !this.freieFahrt(ich)) f.warte = 4; }
      else this.fahre(f, dt, pendelt);
      if ((f.gestoppt || f.droht) && f.hornPause <= 0) { f.hornPause = 20 * 2 ** Math.min(4, f.hornZahl++); horn?.(f); }
      f.lage();
      f.schutz += (f.schutzZiel - f.schutz) * Math.min(1, dt / 2);
      f.da = pendelt ? 1 : Math.max(0, Math.min(1, Math.min(f.s, f.bahn.len - f.s) / RAND));
      const w = f.welle, c = Math.cos(f.psi), n = Math.sin(f.psi), k = f.v / w.fahrt;
      w.x = f.x + c * f.t.bau.l * 0.35; w.y = f.y + n * f.t.bau.l * 0.35; w.hoehe = f.t.welle * k * k * f.da * f.schutz;
      if (Math.abs(f.psi - w.kurs) > 0.002) { w.kurs = f.psi; gedreht = true; }
      const l = f.werte.lage; l[0] = w.x; l[1] = w.y; l[2] = Math.cos(w.kurs); l[3] = Math.sin(w.kurs); f.werte.mass[2] = 0.5 * w.hoehe;
      if (Math.hypot(f.x - ich.x, f.y - ich.y) < f.t.bau.l / 2 + ich.loa + 50) this.nah.push({ pts: umriss(f, f.t.bau.l, f.t.bau.b), closed: true, kind: 'boot' });
      if (!pendelt && f.s >= f.bahn.len) { f.aktiv = false; f.da = 0; f.v = 0; w.hoehe = 0; f.werte.mass[2] = 0; f.warte = 30 + 70 * this.zufall(); }
    }
    if (gedreht) this.feld = this.neuesFeld();
  }
  private richtungVon(f: Fahrt): 0 | 1 { return f.bahn ? (f.bahn === this.bahnen[0] ? 0 : 1) : (1 - this.richtung) as 0 | 1; }

  private fahre(f: Fahrt, dt: number, pendelt: boolean) {
    const voll = f.t.kn * KN, ende = pendelt ? f.bahn.len : Infinity, halt = Math.min(f.frei - HALT, ende), platz = Math.max(0, halt - f.s);
    const soll = Math.min(voll, Math.sqrt(2 * BREMS * platz));
    if (f.v > soll) f.v = Math.max(soll, f.v - (platz < (f.v * f.v) / (2 * BREMS) - 0.5 ? NOT : BREMS * 1.2) * dt); else f.v = Math.min(soll, f.v + AN * dt);
    // nie in den anderen hinein: 2 m vor ihm steht das Schiff, was auch war
    const s = f.s + f.v * dt, hart = Math.max(f.s, f.frei - 2);
    if (s > hart) { f.s = hart; f.v = 0; } else f.s = s;
    f.gestoppt = f.frei - f.s < WARN;
    if (pendelt && ende - f.s < 0.3) { const p = this.faehre!; p.hin = (1 - p.hin) as 0 | 1; f.bahn = p.bahnen[p.hin]; f.s = 0; f.v = 0; f.achteraus = !f.achteraus; f.warte = p.halt; }
  }

  /** Bis wohin darf die Schiffsmitte, ehe der Bug an das eigene Boot oder das andere Schiff stößt? Neben dem breiten Teil des Rumpfs zählt nicht mehr als davor */
  private voraus(f: Fahrt, ich: Ich): number {
    const L = f.t.bau.l, B = f.t.bau.b / 2, von = f.s + L * 0.18, bis = f.s + L / 2 + WARN + 20;
    const g = this.fahrten[0], faehre = this.faehre && f !== g && g.aktiv ? g : null;
    const ic = Math.cos(ich.psi), is = Math.sin(ich.psi), ir = (B + ich.beam / 2 + LUFT) ** 2;
    const gc = faehre ? Math.cos(g.psi) : 0, gs = faehre ? Math.sin(g.psi) : 0, gr = (B + g.t.bau.b / 2 + LUFT) ** 2;
    for (let s = von; s < bis; s += RASTER / 2) {
      const x = wert(f.bahn.x, s / f.bahn.d), y = wert(f.bahn.y, s / f.bahn.d);
      for (let k = -2; k <= 2; k++) { const q = (k * ich.loa) / 4; if ((ich.x + q * ic - x) ** 2 + (ich.y + q * is - y) ** 2 < ir) return s - L / 2; }
      if (faehre) for (let k = -4; k <= 4; k++) { const q = (k * g.t.bau.l) / 8; if ((g.x + q * gc - x) ** 2 + (g.y + q * gs - y) ** 2 < gr) return s - L / 2; }
    }
    return Infinity;
  }
  /** Kurs halten beide, kommt das eigene Boot dem Schiff vor den Bug? Gefragt wird nur, wer vor der Schiffsmitte liegt; wer liegt oder treibt, für den gilt `voraus` */
  private kreuzt(f: Fahrt, ich: Ich): boolean {
    const vx = ich.vx ?? 0, vy = ich.vy ?? 0, L = f.t.bau.l / 2, B = f.t.bau.b / 2;
    if (Math.hypot(vx, vy) < 0.4 || f.v < 0.5 || f.da < 0.5) return false;
    for (let t = 0; t <= VORAUS; t += 1.5) {
      const s = f.s + f.v * t; if (s + L > f.bahn.len) return false;
      const x = wert(f.bahn.x, s / f.bahn.d), y = wert(f.bahn.y, s / f.bahn.d), dx = wert(f.bahn.x, s / f.bahn.d + 1) - x, dy = wert(f.bahn.y, s / f.bahn.d + 1) - y, l = Math.hypot(dx, dy) || 1;
      const ex = ich.x + vx * t - x, ey = ich.y + vy * t - y, laengs = (ex * dx + ey * dy) / l, quer = Math.abs(ey * dx - ex * dy) / l;
      if (laengs > 0 && laengs < L + ich.loa / 2 + 12 && quer < B + ich.beam / 2 + KNAPP) return true;
    }
    return false;
  }
  /** Fähre am Anleger: erst los, wenn das andere Schiff durch ist oder noch weit weg, und das eigene Boot nicht davor liegt */
  private freieFahrt(ich: Ich): boolean {
    const p = this.faehre!, f = this.fahrten[0], g = this.fahrten[1];
    if (this.voraus(f, ich) < Infinity) return false;
    if (!g.aktiv) return g.warte > 0;
    const rest = p.quert[this.richtungVon(g)] - g.s;
    return rest < -(g.t.bau.l / 2 + 40) || rest / (g.t.kn * KN) > p.dauer;
  }
  /** Kommt die Welle am eigenen Boot an, oder liegen Mole, Kai oder Land dazwischen? (Faustregel: Sichtlinie, keine Beugung) */
  private offen(f: Fahrt, ich: Ich): number {
    // Die Randwelle, die jetzt hier ankommt, entstand querab weiter hinten: Mitte der Strecke von dort bis zum eigenen Boot, sonst reicht die Sichtlinie
    const c = Math.cos(f.psi), n = Math.sin(f.psi), quer = -(ich.x - f.x) * n + (ich.y - f.y) * c, laengs = (ich.x - f.x) * c + (ich.y - f.y) * n - Math.abs(quer) * Math.SQRT2;
    const x = f.x + laengs * c, y = f.y + laengs * n, d = Math.hypot(x - ich.x, y - ich.y);
    if (d > 700) return 0;
    const m = Math.min(40, Math.ceil(d / 8)); let zu = 0;
    for (let i = 1; i < m; i++) if (!istWasser(this.hafen, ich.x + ((x - ich.x) * i) / m, ich.y + ((y - ich.y) * i) / m) && ++zu > 1) return 0;
    return zu ? 0.4 : 1;
  }
  /** Werte für den Wasser-Shader, immer dieselbe Liste */
  schwell() { return this.schwellListe; }
}
