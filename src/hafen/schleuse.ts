// Schleuse im Hafenkino (ADR 0033): Kammer mit zwei Stemmtoren, die sich füllt und leert. Ohne DOM, läuft auch in Node.
//
// Modell: Der Schleusenwärter schleust von selbst, sobald ein Boot in der Kammer an einer Leine ruhig liegt, und wartet auch sonst nicht lange. Die Schleusung dauert hier anderthalb Minuten,
// in Wirklichkeit eher fünf bis zehn. Im Bild bleibt das Wasser am Boot, wo es ist, und Mauern und Tore rücken nach unten oder oben.

import { initialState, type Obstacle } from '../physics/maneuver';
import type { BoatPreset } from '../model/types';
import { buildHarbor, type Harbor, type ShorePoint, type Task, type TaskId } from './harbor';
import { KAI } from './foerdeby';

type P = [number, number];
export type Haupt = 'unten' | 'oben';
export type Signal = 'rot' | 'rotgruen' | 'gruen';
export interface Kammer {
  /** Mitte (m), Richtung zum Oberwasser (rad), Länge zwischen den Toren und Breite (m) */
  x: number; y: number; psi: number; l: number; w: number;
  /** Oberwasser über Unterwasser und Wassertiefe bei Unterwasser (m) */
  hub: number; tiefe: number;
  /** Kammer breiter als die Tore (m) */
  breit?: number;
  /** Weg der auslaufenden Boote hinter dem Tor, Mittellinie des Fahrwassers (m) */
  aus?: Partial<Record<Haupt, P[]>>;
  /** Wasserstand über Unterwasser, für den die Höhen im Hafen gelten (m), sonst Unterwasser */
  bezug?: number;
  /** So viel (m) bleibt am Untertor von Booten frei, weil dort eine Klappbrücke über der Kammer liegt */
  freiUnten?: number;
}

/** Zeiten (s): Tor schwenken, Kammer füllen oder leeren; so lange muss das Boot ruhig und fest liegen (Modell) */
const TOR = 12, WASSER = 90, RUHIG = 4;
/** So lange (s) wartet der Wärter auf ein Boot, das ganz in der Kammer ist: erst mahnt er, dann schließt er, fest oder nicht (Modell) */
const MAHNT = 30, GEDULD = 45;
/**
 * Einfahrt, geschätzt: Über 2,5 kn (m/s) ist in der engen Kammer zu schnell. Wer für die letzten 20 m vor dem Tor und die Kammer zusammen länger
 * als 100 s braucht, ist zögerlich; mit 1 kn dauert es etwa eine Minute.
 */
const FLOTT = 2.5 * 0.5144, VORFELD = 20, ZOEGERT = 100;
/** So weit (m) vor dem Tor merkt der Wärter ein wartendes Boot */
const WARTET = 90;
/** Schräge der geschlossenen Torflügel zum Oberwasser hin und ihre Dicke (Stemmtor, gerundet) */
const STEMM = (18 * Math.PI) / 180, DICKE = 0.45;

export class Schleuse {
  /** Wasserstand der Kammer über Unterwasser (m) und wie weit die Tore offen sind (0 … 1) */
  stand = 0;
  tor: Record<Haupt, number> = { unten: 1, oben: 0 };
  phase: 'offen' | 'schliesst' | 'wasser' | 'oeffnet' = 'offen';
  /** Haupt, dessen Tor offen ist, zuletzt offen war oder gerade aufgeht */
  seite: Haupt = 'unten';
  /** Änderung des Wasserstands (m/s) */
  steigt = 0;
  private ruhe = 0;
  private innen = 0;
  /** Einfahrt läuft seit (s); -1: schon kommentiert oder schon drin gewesen, erst wieder nach dem Verlassen des Vorfelds */
  private ein = 0;
  /** gerade geschleust: Erst muss das Boot aus der Kammer, sonst ginge es gleich wieder zurück */
  private durch = false;
  private wirbel = 0;
  /** andere Boote laufen gerade aus: Das Tor bleibt offen */
  besetzt = false;
  /** eine Klappbrücke über diesem Haupt ist noch nicht ganz offen: So lange wird es nicht grün */
  gesperrt: Haupt | null = null;
  /** ort: hier liegt das Boot beim Start; das Tor auf seiner Seite ist offen */
  constructor(readonly k: Kammer, ort?: { x: number; y: number }) {
    if (ort && this.lage(ort.x, ort.y)[0] > 0) { this.seite = 'oben'; this.stand = k.hub; this.tor = { unten: 0, oben: 1 }; }
  }
  /** Wasserstand gegenüber dem, für den die Höhen im Hafen gelten (m) */
  get ueber(): number { return this.stand - (this.k.bezug ?? 0); }
  private get halb(): number { return (this.k.breit ?? this.k.w) / 2; }

  /** Weltpunkt in Kammerkoordinaten: a zum Oberwasser, q nach links */
  lage(x: number, y: number): P { const c = Math.cos(this.k.psi), s = Math.sin(this.k.psi), dx = x - this.k.x, dy = y - this.k.y; return [dx * c + dy * s, -dx * s + dy * c]; }
  welt(a: number, q: number): P { const c = Math.cos(this.k.psi), s = Math.sin(this.k.psi); return [this.k.x + a * c - q * s, this.k.y + a * s + q * c]; }
  /** Liegt der ganze Rumpf zwischen den Toren? */
  drin(umriss: P[]): boolean { return umriss.every(([x, y]) => { const [a, q] = this.lage(x, y); return Math.abs(a) < this.k.l / 2 - 0.5 && Math.abs(q) < this.halb + 1; }); }
  /** Ist der Schwenkbereich eines Tors frei? */
  private frei(h: Haupt, umriss: P[]): boolean {
    const a0 = (h === 'oben' ? 1 : -1) * (this.k.l / 2);
    const as = umriss.map(([x, y]) => this.lage(x, y)).filter(([, q]) => Math.abs(q) < this.k.w).map(([a]) => a);
    return !as.length || Math.min(...as) > a0 + this.k.w * 0.3 + 0.5 || Math.max(...as) < a0 - this.k.w * 0.55 - 0.5 || this.drin(umriss);
  }

  /** Wie fährt das Boot ein? Meldet je Einfahrt höchstens einmal etwas; Ausfahren und Warten bei Rot zählen nicht */
  einfahrt(dt: number, umriss: P[], fahrt: number): 'schnell' | 'zoegerlich' | null {
    const vz = this.seite === 'unten' ? -1 : 1, l2 = this.k.l / 2, as = umriss.map(([x, y]) => this.lage(x, y));
    // Abstand des vordersten Punkts vom offenen Tor, negativ in der Kammer
    const vorn = Math.min(...as.map(([a]) => a * vz)) - l2;
    if (vorn > VORFELD) { this.ein = 0; return null; }
    if (this.drin(umriss)) { this.ein = -1; return null; }
    if (this.ein < 0 || this.phase !== 'offen' || !as.some(([, q]) => Math.abs(q) < this.k.w / 2)) return null;
    this.ein += dt;
    const wort = vorn < 0 && fahrt > FLOTT ? 'schnell' : this.ein > ZOEGERT ? 'zoegerlich' : null;
    if (wort) this.ein = -1;
    return wort;
  }

  /** umriss: Rumpf in der Welt; fahrt über Grund (m/s); fest: mindestens eine Leine belegt; mit einer kann man sich eindampfen */
  update(dt: number, umriss: P[], fahrt: number, fest: boolean): string | null {
    const k = this.k, andere: Haupt = this.seite === 'unten' ? 'oben' : 'unten';
    this.steigt = 0;
    if (this.phase === 'offen') {
      const drin = this.drin(umriss), as = umriss.map(([x, y]) => this.lage(x, y));
      // wartet draußen am geschlossenen Tor: leer umschleusen
      const vorn = (andere === 'oben' ? 1 : -1), wartet = as.every(([a, q]) => a * vorn > k.l / 2 && a * vorn < k.l / 2 + WARTET && Math.abs(q) < 40);
      if (!drin) this.durch = false;
      const vorher = this.innen;
      this.innen = drin && !this.durch ? this.innen + dt : 0;
      this.ruhe = (drin && !this.durch && fest && fahrt < 0.3) || wartet ? this.ruhe + dt : 0;
      if (vorher < MAHNT && this.innen >= MAHNT && !this.ruhe) return 'Schleusenwärter: „Leinen fest! Ich mache zu.“';
      if ((this.ruhe > RUHIG || this.innen > GEDULD) && !this.besetzt && this.frei(this.seite, umriss)) { this.phase = 'schliesst'; this.ruhe = this.innen = 0; return drin ? 'Das Tor schließt' : 'Die Schleuse kommt dir entgegen'; }
    } else if (this.phase === 'schliesst') {
      if (this.frei(this.seite, umriss)) this.tor[this.seite] = Math.max(0, this.tor[this.seite] - dt / TOR);
      if (this.tor[this.seite] === 0) { this.phase = 'wasser'; return andere === 'oben' ? 'Die Kammer füllt sich' : 'Die Kammer leert sich'; }
    } else if (this.phase === 'wasser') {
      // Zufluss durch die Schütze wächst mit der Wurzel des Unterschieds (Torricelli): erst schnell, dann langsam
      const ziel = andere === 'oben' ? k.hub : 0, rest = Math.abs(ziel - this.stand), v = Math.min(rest / dt, (2 / WASSER) * Math.sqrt(rest * k.hub) + 0.0008);
      this.steigt = Math.sign(ziel - this.stand) * v;
      this.stand += this.steigt * dt;
      this.wirbel += dt;
      if (Math.abs(ziel - this.stand) < 1e-4) { this.stand = ziel; this.phase = 'oeffnet'; this.seite = andere; return 'Wasserstand ausgeglichen, das Tor geht auf'; }
    } else {
      this.tor[this.seite] = Math.min(1, this.tor[this.seite] + dt / TOR);
      if (this.tor[this.seite] === 1 && this.gesperrt !== this.seite) { this.phase = 'offen'; this.durch = true; return 'Grün: Ausfahrt frei'; }
    }
    return null;
  }

  /**
   * Strom in der Kammer (m/s): Beim Füllen kommt das Wasser am Obertor herein, beim Leeren geht es am Untertor hinaus, beides Mal fließt es zum
   * Unterwasser hin. Die Stärke folgt aus der Menge (Anstieg mal Fläche durch Querschnitt), der Wirbel darüber ist geschätzt.
   */
  strom = (x: number, y: number): P => {
    const k = this.k, [a, q] = this.lage(x, y);
    if (!this.steigt || Math.abs(a) > k.l / 2 || Math.abs(q) > this.halb + 1) return [0, 0];
    const weg = this.steigt > 0 ? a + k.l / 2 : k.l / 2 - a, u = (Math.abs(this.steigt) * weg) / (k.tiefe + this.stand);
    const quer = 0.5 * u * Math.sin(this.wirbel * 0.7 + a * 0.35), c = Math.cos(k.psi), s = Math.sin(k.psi);
    return [-u * c - quer * s, -u * s + quer * c];
  };

  /** Torflügel als Vierecke: Drehpunkt an der Wand, geschlossen schräg zum Oberwasser, offen in der Nische */
  fluegel(h: Haupt): P[][] {
    const k = this.k, a0 = (h === 'oben' ? 1 : -1) * (k.l / 2), L = k.w / 2 / Math.cos(STEMM), auf = this.tor[h];
    return [1, -1].map((s) => {
      // Winkel von „quer zur Kammer“ (0) zur Wand nach Oberwasser (90°)
      const w = STEMM + (Math.PI / 2 - STEMM) * auf, da = Math.sin(w), dq = -s * Math.cos(w), q0 = s * (k.w / 2 + DICKE * auf);
      return ([[0, 0], [L, 0], [L, 1], [0, 1]] as P[]).map(([l, d]) => this.welt(a0 + da * l - Math.abs(dq) * d * DICKE, q0 + dq * l + s * da * d * DICKE));
    });
  }
  /** Tore als Hindernisse; ganz offen stehen sie in der Nische */
  hindernisse(): Obstacle[] {
    return (['unten', 'oben'] as const).filter((h) => this.tor[h] < 1).flatMap((h) => this.fluegel(h).map((pts) => ({ pts, closed: true, kind: 'kai' as const })));
  }
  /** Lichter an einem Haupt (Binnenvaartpolitiereglement Art. 6.28a). Außen für die Einfahrt: Rot halt, Rot über Grün gleich geht es los, Grün frei;
   *  innen für die Ausfahrt nur Rot oder Grün */
  signal(h: Haupt, innen: boolean): Signal {
    if (this.phase === 'offen') return this.seite !== h ? 'rot' : this.gesperrt !== h ? 'gruen' : innen ? 'rot' : 'rotgruen';
    if (innen) return 'rot';
    return this.phase === 'oeffnet' && this.seite === h ? 'rotgruen' : this.phase === 'wasser' && this.seite !== h ? 'rotgruen' : 'rot';
  }
}

// ── Übungsschleuse (erfunden) ──────────────────────────────────────────
export const UEBUNGSKAMMER: Kammer = { x: 0, y: 0, psi: Math.PI / 2, l: 40, w: 9, hub: 1, tiefe: 3.5 };
/** Mauer über Oberwasser (m) */
const MAUER_UEBER = 0.8;
/** abwärts mit mehr Hub: Bei einem Meter hängt man sich kaum auf */
export const KAMMER_AB: Kammer = { ...UEBUNGSKAMMER, hub: 2.5 };

/** Wählbar ist sie nur abwärts, Start im Oberwasser; aufwärts mit einem Meter Hub fährt die Lektion (Hafen „schleuse-auf“) */
export function uebungsschleuse(own: BoatPreset, ab = true, foerdeby = false): Harbor {
  const kammer = ab ? KAMMER_AB : UEBUNGSKAMMER, MAUER = kammer.hub + MAUER_UEBER;
  const { l, w } = kammer, B = w / 2, E = l / 2 + 6, beam = own.hull.beam, loa = own.hull.loa;
  const blocks: Harbor['blocks'] = [
    { kind: 'kai', hoch: MAUER, x0: -70, y0: -E, x1: -B, y1: E }, { kind: 'kai', hoch: MAUER, x0: B, y0: -E, x1: 70, y1: E },
    // Ufer der Vorhäfen
    { kind: 'kai', hoch: MAUER, x0: -70, y0: -130, x1: -32, y1: -E }, { kind: 'kai', hoch: MAUER, x0: 32, y0: -130, x1: 70, y1: -E },
    { kind: 'kai', hoch: MAUER, x0: -70, y0: E, x1: -32, y1: 130 }, { kind: 'kai', hoch: MAUER, x0: 32, y0: E, x1: 70, y1: 130 },
    // Wartestege rechts der Einfahrt, von beiden Seiten gesehen
    { kind: 'steg', x0: 12, y0: -E - 42, x1: 14, y1: -E }, { kind: 'steg', x0: -14, y0: E, x1: -12, y1: E + 42 },
  ];
  const rect = (b: { x0: number; y0: number; x1: number; y1: number }): P[] => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
  const obstacles: Obstacle[] = blocks.map((b) => ({ pts: rect(b), closed: true, kind: b.kind }));
  const buildings: Harbor['buildings'] = [
    { x0: 12, y0: -4, x1: 19, y1: 4, h: 5, color: '#c98a5a', roof: '#5b3f38' }, // Wärter
    { x0: -34, y0: -14, x1: -20, y1: -4, h: 6, color: '#a4553f', roof: '#4a4f57' }, { x0: -38, y0: 4, x1: -24, y1: 13, h: 5, color: '#e3dccb', roof: '#a33a2c' },
    { x0: 32, y0: 2, x1: 48, y1: 12, h: 6, color: '#b5674a', roof: '#3f4a55' },
  ];
  const points: ShorePoint[] = [];
  for (let y = -l / 2 + 3; y <= l / 2 - 3; y += 3.4) for (const s of [-1, 1]) points.push({ x: s * (B + 0.5), y, z: MAUER + 0.3, kind: 'poller' });
  for (let y = 1; y <= 41; y += 2.5) {
    points.push({ x: 12.15, y: -E - y, z: 0.62, kind: 'klampe', dir: Math.PI / 2 }, { x: 13.85, y: -E - y, z: 0.62, kind: 'klampe', dir: Math.PI / 2 });
    points.push({ x: -12.15, y: E + y, z: 0.62, kind: 'klampe', dir: Math.PI / 2 }, { x: -13.85, y: E + y, z: 0.62, kind: 'klampe', dir: Math.PI / 2 });
  }
  const vz = ab ? -1 : 1, start = initialState(0, vz * (-E - 55), (vz * Math.PI) / 2), xl = B - beam / 2 - 0.35;
  const frei: Task = {
    id: 'frei', title: 'Freies Fahren', text: 'Übungsschleuse, erfunden. Lauf bei Grün ein und mach fest. Der Wärter wartet nicht lange, dann schließt er das Tor. ' + (ab ? 'Hier geht es 2,5 m abwärts: Fier die Leinen laufend, sonst hängst du dich auf.' : 'Kommst du von der anderen Seite, warte vor dem Tor.'),
    start, done: () => false, stop: false,
  };
  const tasks = Object.fromEntries((['laengsseits', 'box', 'paeckchen', 'boje', 'ablegen', 'ankern', 'ankerauf', 'mob', 'quer', 'traube', 'frei'] as TaskId[]).map((id) => [id, { ...frei, id }])) as Record<TaskId, Task>;
  tasks.laengsseits = {
    id: 'laengsseits', title: 'In die Schleuse',
    text: 'Lauf bei Grün langsam in die Kammer ein und leg an einer der Mauern an. Mach Vor- und Achterleine fest, am besten auf Slip: Beim Schleusen ändert sich der Wasserstand, und du musst sie dichtholen oder fieren können.',
    needLines: [['vor-bb', 'vor-stb'], ['achter-bb', 'achter-stb']],
    start, zone: { x: vz * xl, y: 0, l: loa + 6, w: beam + 0.8, psi: (vz * Math.PI) / 2 },
    done: (s) => Math.abs(s.y) < (l - loa) / 2 && Math.abs(Math.cos(s.psi)) < 0.2 && B - Math.abs(s.x) - beam / 2 < 1, stop: true,
  };
  const h: Harbor = {
    id: ab ? 'schleuse' : 'schleuse-auf', name: 'Übungsschleuse', available: ['laengsseits', 'frei'], areas: [], marks: [], bounds: { x0: -70, y0: -130, x1: 70, y1: 130 },
    obstacles, neighbors: [], piles: [], buoys: [], points, land: obstacles.slice(), shelters: [...blocks.filter((b) => b.kind === 'kai').map((b) => ({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, h: MAUER })), ...buildings],
    buildings, blocks, tasks, schleuse: kammer,
  };
  return foerdeby ? amOrt(h, own, ab) : h;
}

/** Ursprung von Fördeby in Koordinaten der Schleuse: Die Kammer liegt am Strand östlich des Übungshafens, das Oberwasser ist ein Kanal den Hang hinauf */
const ORT = { dx: -115, dy: -64 };
/** Die Übungsschleuse in Fördeby (Schalter schleuse-foerdeby). Kammer, Stege, Start und Aufgaben bleiben, wo sie sind; der Ort rückt daneben.
 *  Die Höhen gelten fürs Unterwasser wie im Übungshafen; Kanal und See liegen um den Hub höher (ADR 0049). */
function amOrt(h: Harbor, own: BoatPreset, ab: boolean): Harbor {
  const k = h.schleuse!, B = k.w / 2, E = k.l / 2 + 6, H = KAI + k.hub, C = 18, N = 120, S = -E - 40, { dx, dy } = ORT;
  const kai = (x0: number, y0: number, x1: number, y1: number) => ({ kind: 'kai' as const, hoch: H, x0, y0, x1, y1 });
  // Kammer, Kanal, Leitwerke unten, die Wartestege wie bisher
  const eigene: Harbor['blocks'] = [kai(-C - 8, -E, -B, E), kai(B, -E, C + 8, E), kai(-C - 8, E, -C, N), kai(C, E, C + 8, N), kai(-C - 8, S, -C, -E), kai(C, S, C + 8, -E), ...h.blocks.filter((b) => b.kind === 'steg')];
  const rect = (b: { x0: number; y0: number; x1: number; y1: number }): P[] => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
  const mv = <T extends { x: number; y: number }>(q: T): T => ({ ...q, x: q.x + dx, y: q.y + dy });
  const mvB = <T extends { x0: number; y0: number; x1: number; y1: number }>(b: T): T => ({ ...b, x0: b.x0 + dx, y0: b.y0 + dy, x1: b.x1 + dx, y1: b.y1 + dy });
  const mvO = (o: Obstacle): Obstacle => ({ ...o, pts: o.pts.map(([x, y]) => [x + dx, y + dy] as P) });
  // der Übungshafen ohne Boote und Bojen: Kai, Molen, Steg und Dalben
  const u = buildHarbor(own), blocks = [...eigene, ...u.blocks.map(mvB)], waerter = h.buildings[0], buildings = [waerter, ...u.buildings.map(mvB)];
  // Oben mündet der Kanal in einen See (nur Bild); gefahren wird bis kurz dahinter
  const grenze: Obstacle = { pts: rect({ x0: -C - 60, y0: N + 40, x1: C + 60, y1: N + 42 }), closed: true, kind: 'kai' };
  const obstacles = [grenze, ...eigene.map((b): Obstacle => ({ pts: rect(b), closed: true, kind: b.kind })), ...u.obstacles.filter((o) => o.kind !== 'boot' && o.kind !== 'boje').map(mvO)];
  return {
    ...h, name: 'Fördeby – Schleuse', bounds: { x0: -190, y0: -264, x1: C + 60, y1: N + 42 }, blocks, buildings, obstacles, land: obstacles.slice(),
    piles: u.piles.map(mv), points: [...h.points, ...u.points.filter((p) => !p.boot && p.kind !== 'boje' && p.kind !== 'muring').map(mv)],
    shelters: [...blocks.filter((b) => b.kind === 'kai').map((b) => ({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, h: b.hoch ?? 1.3 })), ...buildings],
    feuer: u.feuer?.map(mv), laternen: u.laternen?.map(([x, y]): [number, number] => [x + dx, y + dy]), schleuse: k, ort: 'foerdeby',
    ortLage: { dx, dy, krone: H, rinne: [[-B - dx, -E - dy, B - dx, E - dy], [-C - dx, E - dy, C - dx, N + 15 - dy], [-C - dx, S - 30 - dy, C - dx, -E - dy]], see: [170, 380, 170, 200] },
  };
}
