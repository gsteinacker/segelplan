import type { LineAttach, ManeuverParams, ManeuverState, Obstacle } from '../physics/maneuver';
import { KN, LINE_BREAK } from '../physics/maneuver';
import type { Harbor, LineId, ShorePoint, Task } from './harbor';

// Leinen und Crew. Die Crew geht an Deck zur Klampe und bringt die Leine an Land:
//  – übersteigen, wenn die Bordwand nah genug am Kai/Steg ist und das Boot kaum Fahrt macht,
//  – einem Crewmitglied an Land zuwerfen,
//  – mit dem Lasso über einen Dalben legen (nur auf kurze Distanz).
// Dalben-Leinen und die Leinen zu Beginn des Ablegens liegen „auf Slip“ (um den Festpunkt und
// zurück an Bord) und lassen sich von Bord loswerfen; sonst muss jemand an Land sie lösen.

const STEP_GAP = 1.0;        // m: so weit kann man vom Boot an Land steigen (und umgekehrt)
const STEP_SPEED = 0.45;     // m/s (≈ 0,9 kn): schneller ist Übersteigen zu gefährlich
const LASSO_REACH = 3.0;     // m
const HOOK_REACH = 2.0;      // m – Bootshaken an der Boje
const HOOK_SPEED = 0.35;     // m/s
const LASSO_SPEED = 0.6;     // m/s
const THROW_REACH = 9;       // m
const SHORE_HELP = 30;       // m – so weit läuft jemand an Land, um eine Leine anzunehmen
const KLAMPE_HOCH = 1.1;      // m: Klampe über Wasser (Richtwert)
const KAI_NAH = 2;            // m: näher an der Bordwand passt kein Nachbarboot dazwischen (das schmalste ist 2,2 m breit)
const MAX_LINE = 15;         // m Leinenlänge
const WALK_DECK = 1.3;       // m/s an Deck (zügig, beim Manöver)
/** Kiosk: im Laufschritt (m/s), so lange (s) zu sehen und so lange am Tresen. Der ganze Ausflug dauert höchstens rund 30 s, ein längerer Weg wird abgekürzt (Modell) */
const KIOSK_LAUF = 3, KIOSK_SICHT = 12, KIOSK_TRESEN = 5;
const WALK_LAND = 1.6;       // m/s an Land (zügig)
const RUN_LAND = 2.5;        // m/s – herbeilaufen, um eine Leine anzunehmen
export const HAUL_MAX = 1500;       // N: mehr kann die Crew (mit Winsch) nicht dichtholen
const LOSE_HOLEN = 1.2;      // m/s: Lose Hand über Hand durchholen, ohne Zug auf der Leine (Modell, Richtwert: ein guter Armzug je Sekunde)
/** Zug auf der Leine in Worten statt in kN (Wunsch des Eigners). Zu viel: So weit reicht die Winsch nicht mehr; die Stufen darunter sind Drittel davon */
export const zugWort = (n: number) => (n > HAUL_MAX ? 'zu viel Zug' : n > (2 / 3) * HAUL_MAX ? 'viel Zug' : n > HAUL_MAX / 3 ? 'Zug' : 'wenig Zug');
const DICHT_HOLEN = 0.3;     // m/s: dichtholen mit wenig Zug; bei HAUL_MAX bleibt ein Drittel davon (Winsch, Modell)
const MID_CLEAT = 0.0;      // Mittelklampe: mittschiffs, an der breitesten Stelle (Anteil der Länge vor der Mitte)
const TAKE_IN = 0.9;         // m/s: so schnell holt die Crew eine Leine aus dem Wasser
const FOUL_DIST = 0.9;       // m: so nah an der drehenden Schraube wickelt sich eine treibende Leine (Modell)
const FOUL_RATE = 2.5;       // 1/s: Wahrscheinlichkeit je Sekunde, solange sie so nah ist (Modell)
/** Kette an Bord (m): In Nord- und Ostsee hat kaum ein Fahrtenboot mehr als 30 m (Hinweis des Eigners), in Kroatien ankert man tiefer und hat mehr (Schätzung) */
export const kettenvorrat = (h: Pick<Harbor, 'nation'>) => (h.nation === 'HR' ? 50 : 30);
/** so viel Kette (m) muss beim Ankern mindestens draußen sein: das Vierfache der Tiefe, wo der Vorrat nicht reicht fast alles */
export const mindestKette = (h: Pick<Harbor, 'nation'>, tiefe: number) => Math.min(3.8 * tiefe, kettenvorrat(h) - 1);
/** Heckanker: leichter Anker mit kurzem Kettenvorlauf an einer Leine auf der Rolle am Heckkorb (Schären, ADR 0051); Länge und Haltekraft geschätzt (Modell) */
const HECKLEINE = 40, HECK_HOLD = 0.6;
/** Buganker oder Heckanker */
export const istAnker = (id: LineId) => id === 'anker' || id === 'heckanker';
const CHAIN_PULL = 60;       // N: so stark zieht auslaufende Kette am Bug (Gewicht, Reibung am Bugbeschlag – Schätzung)
const ANCHOR_HOLD = 4500;    // N: Haltekraft eines eingefahrenen Ankers bei reichlich Kette (Modell, Größenordnung 10–15-kg-Anker in Sand)

export interface LineDef {
  id: LineId; label: string; cleat: 'bug' | 'heck' | 'bugseite' | 'heckseite' | 'mitte'; side: 1 | -1 | 0; ideal: (L: number) => [number, number];
  /** Bucht: läuft um den Festpunkt zurück zu dieser Klampe (Kräftedreieck, ADR 0019) */
  back?: LineDef['cleat'];
  /** nur in Lektionen und Häfen, die sie brauchen (Anker, Muring) */
  extra?: boolean;
}

export const LINE_DEFS: LineDef[] = [
  { id: 'vor-bb', label: 'Vorleine Bb', cleat: 'bug', side: 1, ideal: () => [2.0, 2.0] },
  { id: 'vor-stb', label: 'Vorleine Stb', cleat: 'bug', side: -1, ideal: () => [2.0, 2.0] },
  // Mittelklampe: kurze Leine zum Poller etwas achteraus – wirkt wie eine Spring und hält das Boot am Steg
  { id: 'mittel-bb', label: 'Mittelleine Bb', cleat: 'mitte', side: 1, ideal: (L) => [-0.12 * L, 1.4] },
  { id: 'mittel-stb', label: 'Mittelleine Stb', cleat: 'mitte', side: -1, ideal: (L) => [-0.12 * L, 1.4] },
  { id: 'achter-bb', label: 'Achterleine Bb', cleat: 'heck', side: 1, ideal: () => [-2.5, 2.0] },
  { id: 'achter-stb', label: 'Achterleine Stb', cleat: 'heck', side: -1, ideal: () => [-2.5, 2.0] },
  // Springs gehen zur Landseite: Vorspring vom Vorschiff nach achtern, Achterspring vom Achterschiff nach vorn
  { id: 'vorspring', label: 'Vorspring', cleat: 'bugseite', side: 0, ideal: (L) => [-0.45 * L, 1.6] },
  { id: 'achterspring', label: 'Achterspring', cleat: 'heckseite', side: 0, ideal: (L) => [0.45 * L, 1.6] },
  // je eine zweite Spring für die andere Seite (immer gegenüber der ersten, siehe seiteWaehlen)
  { id: 'vorspring2', label: 'Vorspring', cleat: 'bugseite', side: 0, ideal: (L) => [-0.45 * L, 1.6] },
  { id: 'achterspring2', label: 'Achterspring', cleat: 'heckseite', side: 0, ideal: (L) => [0.45 * L, 1.6] },
  // Kräftedreieck: von der Heckklampe um einen Poller zwischen Heck und Mitte zurück zur Mittelklampe
  { id: 'bucht', label: 'Bucht Heck–Mitte', cleat: 'heck', side: 0, back: 'mitte', ideal: (L) => [0.3 * L, 1.4] },
  // dieselbe Bucht auf der anderen Seite und gespiegelt vom Bug (hält beim Eindampfen achteraus)
  { id: 'bucht2', label: 'Bucht Heck–Mitte', cleat: 'heck', side: 0, back: 'mitte', ideal: (L) => [0.3 * L, 1.4] },
  { id: 'buchtvorn', label: 'Bucht Bug–Mitte', cleat: 'bug', side: 0, back: 'mitte', ideal: (L) => [-0.3 * L, 1.4] },
  { id: 'buchtvorn2', label: 'Bucht Bug–Mitte', cleat: 'bug', side: 0, back: 'mitte', ideal: (L) => [-0.3 * L, 1.4] },
  { id: 'anker', label: 'Anker', cleat: 'bug', side: 0, ideal: () => [0, 0], extra: true },
  { id: 'heckanker', label: 'Heckanker', cleat: 'heck', side: 0, ideal: () => [0, 0], extra: true },
  { id: 'muring', label: 'Muringleine', cleat: 'bug', side: 0, ideal: () => [0, 0], extra: true },
];

/** Die beiden Springs (oder Buchten) derselben Art, je eine pro Seite */
const PARTNER: Partial<Record<LineId, LineId>> = { vorspring: 'vorspring2', vorspring2: 'vorspring', achterspring: 'achterspring2', achterspring2: 'achterspring', bucht: 'bucht2', bucht2: 'bucht', buchtvorn: 'buchtvorn2', buchtvorn2: 'buchtvorn' };

/** Leine im Wasser: treibende Kette ab der Klampe (Weltpunkte), Länge noch draußen */
export interface WetLine { pts: [number, number][]; len: number; /** sinkt (Muring): Sekunden, bis sie unten ist */ sink?: number }

export interface LineState {
  def: LineDef;
  side: 1 | -1;
  /** Spring, Bucht: vom Skipper gewählte Seite (null = Landseite) */
  fix: 1 | -1 | null;
  att: LineAttach | null;
  anchor: ShorePoint | null;
  slip: boolean;
  /** „auf Slip ausbringen“: an Land um den Festpunkt und zurück an Bord belegen, damit man sie von Bord lösen kann */
  slipWunsch: boolean;
  /** läuft aus: die Crew fiert die Leine (auf Slip), während das Boot weiterfährt – bis „belegen“ */
  running: boolean;
  broken: boolean;
  /** Festpunkt, den die Crew von sich aus ansteuert (wird im Bild gezeigt, bevor sie belegt) */
  vorhaben: ShorePoint | null;
  /** gerade in Arbeit (Crew unterwegs) */
  busy: boolean;
  /** vorgemerkt: wird erledigt, sobald jemand frei ist */
  queued: 'fest' | 'los' | null;
  /** vom Skipper vorgegeben: Festpunkt und/oder Person (Index in crew) für „ausbringen“ */
  target: ShorePoint | null;
  who: number | null;
  /** im Wasser (losgeworfen und noch nicht eingeholt, oder gerissen) */
  wet: WetLine | null;
  /** in der Schraube gewickelt */
  fouled: boolean;
}

type Phase = 'gehen' | 'aufnehmen' | 'vorholen' | 'warten' | 'lasso' | 'werfen' | 'steigen' | 'anLand' | 'belegen' | 'loesen' | 'einholen';
type Job =
  | { kind: 'fest'; line: LineId; phase: Phase; t: number; anchor: ShorePoint | null }
  | { kind: 'los'; line: LineId; phase: Phase; t: number }
  | { kind: 'einholen'; line: LineId; phase: Phase; t: number }
  | { kind: 'umlegen'; line: LineId; phase: Phase; t: number; anchor: ShorePoint }
  | { kind: 'anLand'; phase: Phase; t: number }
  | { kind: 'anBord'; phase: Phase; t: number }
  /** Hot Dogs vom Kiosk: weg = Wegpunkte, s = zurückgelegte Strecke (m); einholen heißt hier: auf dem Rückweg */
  | { kind: 'kiosk'; phase: 'gehen' | 'warten' | 'einholen'; t: number; weg: [number, number][]; s: number }
  | { kind: 'belegen'; line: LineId; phase: Phase; t: number; anchor: ShorePoint; skipper?: boolean };

export interface CrewMember {
  name: string;
  color: string;
  aboard: boolean;
  /** an Bord: Lage an Deck (bootsfest, x längs, side ±1) */
  x: number; side: 1 | -1;
  /** an Land: Weltposition */
  wx: number; wy: number;
  /** an Land unterwegs: Ziel und Wegpunkte bis dorthin */
  weg?: { zu: [number, number]; pts: [number, number][] };
  /** gerade außer Sicht (am Kiosk) */
  fort?: boolean;
  job: Job | null;
  status: string;
  /** kommt gerade nicht weiter: seit t Sekunden aus demselben Grund */
  hakt?: { art: string; text: string; t: number; noch: boolean } | null;
}

/** Was die Crew sagt, wenn etwas nicht geht; zu: die Meldung, die sie damit ersetzt */
export interface Klage { wer: string; text: string; zu?: string }
const HAKT_NACH = 4;         // s: so lange versucht sie es, bevor sie etwas sagt
const KLAGE_PAUSE = 20;      // s: so lange sagt dieselbe Person dasselbe nicht noch einmal

const CREW_NAMES: [string, string][] = [['Anna', '#ff5a36'], ['Ben', '#ffd23f'], ['Carla', '#3dff8b']];

const fmt = (v: number, d = 1) => v.toFixed(d).replace('.', ',');

/** Woran festgemacht wird: Kai oder Steg, ein Nachbarboot, Dalben längsseits, eine Box. Aufgaben geben es vor, sonst erkennt es die Crew aus der Lage */
type Woran = 'kai' | 'boot' | 'dalben' | 'box';
const AUFGABE_WORAN: Partial<Record<Task['id'], Woran>> = { laengsseits: 'kai', box: 'box', paeckchen: 'boot', traube: 'boot', quer: 'dalben' };
interface Lage { x: number; y: number; psi: number }

export class Mooring {
  lines = {} as Record<LineId, LineState>;
  crew: CrewMember[] = [];
  private p: ManeuverParams;
  h: Harbor;
  private sim!: ManeuverState;
  private events: string[] = [];
  private klagen: Klage[] = [];
  private zeit = 0;
  private zuletztGesagt = new Map<string, number>();
  /** Reihenfolge der vorgemerkten Leinen */
  private queue: LineId[] = [];
  /** Reihenfolge, in der die Leinen seit dem Start zum ersten Mal fest waren (ohne die Startleinen) */
  order: LineId[] = [];

  constructor(p: ManeuverParams, h: Harbor, crewCount: number) {
    this.p = p;
    this.h = h;
    this.setCrew(crewCount);
    for (const d of LINE_DEFS) this.lines[d.id] = { def: d, side: d.side === 0 ? -1 : d.side, fix: null, att: null, anchor: null, slip: false, slipWunsch: false, running: false, broken: false, vorhaben: null, busy: false, queued: null, target: null, who: null, wet: null, fouled: false };
  }

  setCrew(n: number) {
    this.crew = CREW_NAMES.slice(0, n).map(([name, color], i) => ({
      name, color, aboard: true, ...this.home(i), wx: 0, wy: 0, job: null, status: 'an Bord, frei',
    }));
  }

  /** Platz im Cockpit: abwechselnd Backbord/Steuerbord, einander gegenüber */
  home(i: number): { x: number; side: 1 | -1 } {
    return { x: -0.2 * this.p.loa + Math.floor(i / 2) * 0.6, side: i % 2 ? 1 : -1 };
  }

  /** Unterwegs zum Kiosk: Nummer in der Crew und wie weit es ist */
  private kiosk: { wer: number; weg: [number, number][]; vonHier?: (x: number, y: number) => [number, number][] | null; t: number; stand: 'raus' | 'unterwegs' | 'zurueck' } | null = null;
  /** Wer ist gerade Hot Dogs holen? */
  get amKiosk(): CrewMember | null { return this.kiosk ? this.crew[this.kiosk.wer] : null; }
  /** Jemand geht zum Kiosk; gibt den Namen zurück, null wenn gerade niemand frei ist */
  zumKiosk(weg: [number, number][], vonHier?: (x: number, y: number) => [number, number][] | null): string | null {
    const wer = this.crew.findIndex((c) => !c.job);
    if (wer < 0 || this.kiosk) return null;
    const c = this.crew[wer];
    if (c.aboard) c.job = { kind: 'anLand', phase: 'gehen', t: 0 };
    this.kiosk = { wer, weg, vonHier, t: 0, stand: 'raus' };
    return c.name;
  }
  /** kommt nicht an Land oder das Boot ist weg: Dann gibt es keine Hot Dogs. true, sobald alle mit den Hot Dogs an Bord sind */
  private pruefeKiosk(dt: number) {
    const k = this.kiosk; if (!k) return;
    const c = this.crew[k.wer]; k.t += dt;
    if (k.stand === 'raus') {
      if (!c.aboard && !c.job) { k.stand = 'unterwegs'; c.job = { kind: 'kiosk', phase: 'gehen', t: 0, weg: [[c.wx, c.wy], ...(k.vonHier?.(c.wx, c.wy) ?? k.weg)], s: 0 }; }
      else if (k.t > 25) { if (c.job?.kind === 'anLand') c.job = null; this.kiosk = null; }
    } else if (k.stand === 'unterwegs' && c.job?.kind !== 'kiosk') { k.stand = 'zurueck'; c.job = { kind: 'anBord', phase: 'gehen', t: 0 }; }
    else if (k.stand === 'zurueck' && c.aboard && !c.job) { this.kiosk = null; this.hotdogs = c.name; }
  }
  /** Name dessen, der gerade mit Hot Dogs an Bord gekommen ist; holt main.ts ab */
  hotdogs: string | null = null;

  /** Anlegebier: wer frei ist, kommt (von Land) zurück ins Cockpit */
  gather = false;
  /** alle sitzen im Cockpit, niemand hat noch etwas zu tun */
  inCockpit(): boolean {
    return this.crew.every((c, i) => { const h = this.home(i); return c.aboard && !c.job && c.side === h.side && Math.abs(c.x - h.x) < 0.02; });
  }

  /** Neustart einer Aufgabe: Leinen lose (oder wie vorgegeben belegt), Crew an Bord */
  private anDalben: boolean | undefined;
  /** was die Aufgabe vorgibt, samt Liegeplatz; null: Die Crew entscheidet selbst */
  private vorgabe: Woran | null = null;
  private platz: Lage | null = null;
  reset(task: Task, sim: ManeuverState, crewCount: number) {
    this.anDalben = task.anDalben;
    this.sim = sim;
    this.vorgabe = AUFGABE_WORAN[task.id] ?? null;
    this.platz = this.vorgabe && this.vorgabe !== 'box' && task.zone ? task.zone : null;
    this.kaiLage.x = this.woranLage.x = this.endeVon.x = NaN;
    this.setCrew(crewCount);
    this.queue = []; this.klagen = []; this.zuletztGesagt.clear();
    this.gather = false; this.kiosk = null; this.hotdogs = null;
    this.dragging = false;
    for (const l of Object.values(this.lines)) { l.fix = null; l.att = null; l.anchor = null; l.slip = false; l.slipWunsch = false; l.running = false; l.broken = false; l.busy = false; l.queued = null; l.target = null; l.who = null; l.wet = null; l.fouled = false; l.side = l.def.side === 0 ? -1 : l.def.side; }
    for (const sl of task.startLines ?? []) {
      const l = this.lines[sl.id];
      l.side = sl.side;
      const a = this.pickAnchor(l, false);
      if (a) this.makeFast(l, a, true, 0.05);
    }
    this.order = [];
  }

  setSim(sim: ManeuverState) { this.sim = sim; }

  /** Leine sofort an Land belegen (Startlage einer Lektion), zählt nicht zur Reihenfolge */
  fastNow(id: LineId, side: 1 | -1, slip = false, kurz = false) {
    const l = this.lines[id];
    l.side = side;
    const a = id === 'muring' ? this.h.points.find((pt) => pt.kind === 'muring' && Math.hypot(pt.x - this.sim.x, pt.y - this.sim.y) < 3 * this.p.loa)
      : kurz ? this.naechsterPoller(l) : this.pickAnchor(l, slip ? null : false);
    if (!a) return;
    this.makeFast(l, a, slip, 0.05);
    this.order = this.order.filter((x) => x !== id);
  }

  /** Poller, der einer Klampe am nächsten steht: ergibt eine sehr kurze Leine */
  private naechsterPoller(l: LineState): ShorePoint | null {
    const [x, y] = this.toWorld(...this.cleat(l)), d = (p: ShorePoint) => Math.hypot(p.x - x, p.y - y);
    return this.h.points.filter((p) => p.kind === 'poller').reduce<ShorePoint | null>((b, p) => (!b || d(p) < d(b) ? p : b), null);
  }

  // ── Geometrie ───────────────────────────────────────────────────────
  halfBeamAt(x: number): number {
    const o = this.p.outline;
    // obere Hälfte des Umrisses (y ≥ 0) ist nach x absteigend sortiert
    for (let i = 1; i < o.length; i++) {
      const [x0, y0] = o[i - 1], [x1, y1] = o[i];
      if (y0 < 0 || y1 < 0) break;
      if (x <= x0 && x >= x1) return y0 + ((x - x0) / (x1 - x0 || 1)) * (y1 - y0);
    }
    return 0.1;
  }

  cleat(l: LineState): [number, number] {
    return this.cleatAt(l.def.cleat, l.side);
  }

  /** Klampe an Deck (bootsfest); die Mittelklampe sitzt etwas hinter der Mitte, nahe dem Lateralschwerpunkt (Faustregel) */
  cleatAt(kind: LineDef['cleat'], s: 1 | -1): [number, number] {
    // am Badeheck sitzen die Klampen vor den Stufen, nicht auf der Plattform
    const L = this.p.loa, q = this.p.boat.hull.badeheck, hk = q ? L / 2 - q.von * L : -L / 2;
    switch (kind) {
      case 'bug': return [L / 2 - 0.4, s * 0.3];
      case 'heck': return [hk + 0.45, s * this.halfBeamAt(hk + 0.45) * 0.8];
      case 'bugseite': return [L / 2 - 1.1, s * this.halfBeamAt(L / 2 - 1.1) * 0.85];
      case 'heckseite': return [hk + 0.9, s * this.halfBeamAt(hk + 0.9) * 0.85];
      case 'mitte': return [MID_CLEAT * L, s * this.halfBeamAt(MID_CLEAT * L) * 0.92];
    }
  }

  /** Länge der Leine heute zwischen Klampe(n) und Festpunkt (ohne Lose) */
  pathLength(att: LineAttach): number {
    const [wx, wy] = this.toWorld(att.bx, att.by);
    let d = Math.hypot(att.ax - wx, att.ay - wy);
    if (att.b2) { const [x2, y2] = this.toWorld(...att.b2); d += Math.hypot(att.ax - x2, att.ay - y2); }
    return d;
  }

  toWorld(bx: number, by: number): [number, number] {
    const s = this.sim, c = Math.cos(s.psi), n = Math.sin(s.psi);
    return [s.x + bx * c - by * n, s.y + bx * n + by * c];
  }

  toBoat(wx: number, wy: number): [number, number] {
    const s = this.sim, c = Math.cos(s.psi), n = Math.sin(s.psi);
    const dx = wx - s.x, dy = wy - s.y;
    return [dx * c + dy * n, -dx * n + dy * c];
  }

  /** Geschwindigkeit (Betrag, m/s) eines Bootspunkts über Grund */
  pointSpeed(bx: number, by: number): number {
    const s = this.sim;
    return Math.hypot(s.u - s.r * by, s.v + s.r * bx);
  }

  /** Liegt das Boot am Kai, ist der Nachbar vor oder hinter ihm kein Land: Die Crew steigt auf den Kai und belegt dort, nicht auf dem fremden Boot.
   *  Nur außen am Nachbarn (Päckchen, der Kai ist weiter weg) zählt dessen Deck. Je Lage einmal gerechnet */
  private kaiLage = { x: NaN, y: NaN, psi: NaN, nah: false };
  private amKai(): boolean {
    const { x, y, psi } = this.sim, k = this.kaiLage;
    if (Math.abs(x - k.x) + Math.abs(y - k.y) + Math.abs(psi - k.psi) < 0.02) return k.nah;
    const ufer = this.h.land.filter((o) => o.kind !== 'boot');
    let nah = false;
    if (ufer.length < this.h.land.length) for (const s of [1, -1]) {
      // mit der Bordwand entlang: zwei von drei Stellen einer Seite. Nur ein Ende an einer Stegecke zählt nicht (Traube in Lyø)
      const dort = [-0.35, 0, 0.35].filter((a) => { const [px, py] = this.toWorld(a * this.p.loa, s * this.halfBeamAt(a * this.p.loa)); return ufer.some((o) => polyDist(o, px, py).d < KAI_NAH); });
      nah ||= dort.length >= 2;
    }
    this.kaiLage = { x, y, psi, nah };
    return nah;
  }

  /** Woran gerade festgemacht wird: nach der Aufgabe; ohne sie erkennt die Crew ein Päckchen daran, dass der Nachbar neben dem Boot liegt und nicht davor oder dahinter */
  private woran(): Woran | null {
    if (this.vorgabe) return this.vorgabe;
    const { x, y, psi } = this.sim, k = this.woranLage;
    if (Math.abs(x - k.x) + Math.abs(y - k.y) + Math.abs(psi - k.psi) < 0.02 ? false : true) this.woranLage = { x, y, psi, art: this.erkenne() };
    return this.woranLage.art;
  }
  private woranLage: Lage & { art: Woran | null } = { x: NaN, y: NaN, psi: NaN, art: null };
  private erkenne(): Woran | null {
    if (this.anDalben) return 'dalben';
    const L = this.p.loa;
    // zwischen zwei Dalben: eine Box, auch wenn daneben gleich der Kai kommt
    const pf = this.h.points.filter((p) => p.kind === 'dalbe').map((p) => this.toBoat(p.x, p.y)).filter(([a, b]) => Math.abs(a) < 0.9 * L && Math.abs(b) < this.p.beam / 2 + 2);
    if (pf.some(([a, b]) => b > 0 && pf.some(([c, d]) => d < 0 && Math.abs(a - c) < 1.5))) return 'box';
    const neben = this.h.land.some((o) => {
      if (o.kind !== 'boot') return false;
      const q = o.pts.map(([x, y]) => this.toBoat(x, y)), a = q.reduce((m, p) => m + p[0], 0) / q.length, b = q.reduce((m, p) => m + p[1], 0) / q.length;
      return Math.abs(a) < 0.6 * L && Math.abs(b) < 0.8 * L;
    });
    if (!neben) return null;
    // am Kai mit einem Päckchen gegenüber: Es zählt, was näher ist
    const { x, y } = this.sim, ab = (boot: boolean) => Math.min(...this.h.land.filter((o) => (o.kind === 'boot') === boot).map((o) => polyDist(o, x, y).d));
    return ab(true) < ab(false) ? 'boot' : null;
  }

  /** Zählt dieser Umriss als Land, auf das die Crew steigt? Nach der Aufgabe; ohne sie zählt ein Nachbarboot nur, wenn das Boot nicht am Kai liegt */
  private betretbar(o: Obstacle, art = this.woran()): boolean {
    const boot = o.kind === 'boot';
    return art ? boot === (art === 'boot') : !boot || !this.amKai();
  }

  /**
   * Lage, in der das Boot gleich liegen wird. Im Anlauf ist es noch schräg und ein Stück zu weit hinten: Wer den Festpunkt danach
   * aussucht, belegt die Vorleine mittschiffs. Mit Aufgabe ist es der markierte Platz, sonst längsseits an der nächsten Kante
   * (bzw. Dalbenreihe), um den Auslauf weiter voraus. Auslauf v²/(2·0,02 m/s²), höchstens 5 m (Faustregel, Modell).
   */
  private endlage(): Lage {
    const { x, y, psi, u } = this.sim, k = this.endeVon;
    if (!(k.art === this.vorgabe && Math.abs(x - k.x) + Math.abs(y - k.y) + Math.abs(psi - k.psi) + Math.abs(u - k.u) < 0.02)) this.endeVon = { x, y, psi, u, art: this.vorgabe, ende: this.schaetzeEndlage() };
    return this.endeVon.ende;
  }
  private endeVon: Lage & { u: number; art: Woran | null; ende: Lage } = { x: NaN, y: NaN, psi: NaN, u: 0, art: null, ende: { x: 0, y: 0, psi: 0 } };
  private schaetzeEndlage(): Lage {
    const s = this.sim, L = this.p.loa, z = this.platz;
    if (z && Math.hypot(z.x - s.x, z.y - s.y) < 1.5 * L) return { x: z.x, y: z.y, psi: Math.cos(z.psi - s.psi) < 0 ? z.psi + Math.PI : z.psi };
    const art = this.woran();
    if (art === 'box') return s;
    let n = { d: 0.9 * L, x: 0, y: 0, w: 0 };
    if (art === 'dalben') {
      const nah = this.h.points.filter((p) => p.kind === 'dalbe').map((p) => ({ p, d: Math.hypot(p.x - s.x, p.y - s.y) })).filter((q) => q.d < 2 * L).sort((a, b) => a.d - b.d);
      const p = nah[0]?.p, // Reihe: ein naher Pfahl, der ungefähr in Fahrtrichtung steht (nicht quer hinüber oder schräg zum übernächsten)
        q = p && nah.slice(1).map((k) => ({ p: k.p, d: Math.hypot(k.p.x - p.x, k.p.y - p.y), w: Math.abs(Math.sin(Math.atan2(k.p.y - p.y, k.p.x - p.x) - s.psi)) })).filter((k) => k.d > 1 && k.d < 8).sort((a, b) => a.d + 3 * a.w - b.d - 3 * b.w)[0]?.p;
      if (!p || !q) return s;
      n = { d: 0, x: p.x, y: p.y, w: Math.atan2(q.y - p.y, q.x - p.x) };
    } else {
      for (const o of this.h.land) {
        if (!this.betretbar(o, art)) continue;
        o.pts.forEach(([ax, ay], i) => {
          const [bx, by] = o.pts[(i + 1) % o.pts.length], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((s.x - ax) * dx + (s.y - ay) * dy) / l2)), x = ax + t * dx, y = ay + t * dy, d = Math.hypot(s.x - x, s.y - y);
          if (d < n.d) n = { d, x, y, w: Math.atan2(dy, dx) };
        });
      }
      if (n.d >= 0.9 * L) return s;
    }
    const w = Math.cos(n.w - s.psi) < 0 ? n.w + Math.PI : n.w, schraeg = Math.abs(Math.sin(s.psi - w));
    // steiler als 45°: keine Anfahrt längsseits. Liegt das Boot schon, gilt seine Lage
    if (schraeg > 0.7 || (schraeg < 0.1 && Math.abs(s.u) < 0.05)) return s;
    const c = Math.cos(w), q = Math.sin(w), quer = -(s.x - n.x) * q + (s.y - n.y) * c, lauf = Math.sign(s.u) * Math.min(5, (s.u * s.u) / 0.04), ab = Math.sign(quer) * (this.p.beam / 2 + 0.3);
    return { x: s.x + c * lauf - q * (ab - quer), y: s.y + q * lauf + c * (ab - quer), psi: w };
  }

  /**
   * Wohin die Person, die gerade an der Reihe ist, gehen soll: Tippt der Skipper einen Festpunkt an, zählt allein der, auch wenn sonst
   * etwas anderes gemeint wäre (Leine zum Steg, während das Boot im Päckchen liegt). Wer schon drüben steht, bleibt auf demselben Grund.
   */
  private ufer: 'land' | 'boot' | null = null;
  private uferFuer(c: CrewMember): 'land' | 'boot' | null {
    const ziel = c.job && 'line' in c.job ? this.lines[c.job.line].target : null;
    if (c.aboard) return ziel && !isFromBoat(ziel) ? (ziel.boot ? 'boot' : 'land') : null;
    let nah = Infinity, art: 'land' | 'boot' | null = null;
    for (const o of this.h.land) { const { d } = polyDist(o, c.wx, c.wy); if (d < nah) { nah = d; art = o.kind === 'boot' ? 'boot' : 'land'; } }
    return art;
  }

  /** Abstand eines Weltpunkts zum nächsten Land (0 = auf Land) und der nächste Landpunkt */
  nearestLand(px: number, py: number): { d: number; x: number; y: number } {
    let best = { d: Infinity, x: px, y: py };
    const art = this.woran();
    for (const o of this.h.land) {
      if (this.ufer ? (o.kind === 'boot') !== (this.ufer === 'boot') : !this.betretbar(o, art)) continue;
      const r = polyDist(o, px, py);
      if (r.d < best.d) best = r;
    }
    return best;
  }

  /** Seite (±1) und Längsposition an Deck, die dem Land am nächsten liegt */
  landSide(only?: 1 | -1): { side: 1 | -1; x: number; gap: number } {
    const L = this.p.loa;
    let best = { side: -1 as 1 | -1, x: 0, gap: Infinity };
    for (const side of only ? [only] : ([1, -1] as const)) {
      for (let x = -0.4 * L; x <= 0.45 * L; x += 0.5) {
        const [wx, wy] = this.toWorld(x, side * this.halfBeamAt(x));
        const g = this.nearestLand(wx, wy).d;
        if (g < best.gap) best = { side, x, gap: g };
      }
    }
    return best;
  }

  /** Geht diese Leine automatisch über einen Dalben? Die Crew schaut entlang der Bootsachse: Das Ende, das auf
   *  nahes Land zeigt, kommt an den Steg, die Leinen vom anderen Ende gehen über die Dalben (vorwärts in die
   *  Box: Achterleinen; rückwärts: Vorleinen). Zeigt keines der Enden klar aufs Land (z. B. beim Vorbeifahren
   *  parallel zum Steg), wird nicht geworfen. Gilt in jeder Box, unabhängig von der gewählten Aufgabe. */
  pileEnd(l: LineState): boolean {
    const [cx] = this.cleat(l);
    const L = this.p.loa;
    const fwd = this.landAhead(L / 2, 1), aft = this.landAhead(-L / 2, -1);
    const near = Math.min(fwd, aft), far = Math.max(fwd, aft);
    if (near > 2.5 * L || far - near < 0.5 * L) return false;
    // Steg voraus → Heckleinen auf die Dalben; Steg achteraus → Bugleinen
    return fwd < aft ? cx < 0 : cx > 0;
  }

  /** Abstand zum Land entlang der Bootsachse, vom Bootspunkt x aus nach vorn (dir 1) oder achtern (−1) */
  private landAhead(x: number, dir: 1 | -1, range = 60): number {
    const [x0, y0] = this.toWorld(x, 0), [x1, y1] = this.toWorld(x + dir * range, 0);
    let best = Infinity;
    for (const o of this.h.land) {
      const n = o.pts.length;
      for (let i = 0; i < n; i++) {
        const [ax, ay] = o.pts[i], [bx, by] = o.pts[(i + 1) % n];
        const t = segCross(x0, y0, x1, y1, ax, ay, bx, by);
        if (t !== null) best = Math.min(best, t * range);
      }
    }
    return best;
  }

  /** die Spring oder Bucht derselben Art auf der anderen Seite */
  partner(l: LineState): LineState | null { const id = PARTNER[l.def.id]; return id ? this.lines[id] : null; }
  /** ist die Leine nicht mehr einfach an Bord? */
  inGebrauch(l: LineState) { return !!(l.att || l.busy || l.queued || l.wet); }

  /** Springs und Bucht gehen zur Landseite – außer die andere Spring liegt schon dort oder der Skipper wählt die Seite */
  private seiteWaehlen(l: LineState) {
    if (l.def.side !== 0) return;
    const p = this.partner(l);
    l.side = p && this.inGebrauch(p) ? (-p.side as 1 | -1) : l.fix ?? this.landSide().side;
  }

  /** passender Festpunkt für eine Leine (nächster zum Ideal, in Reichweite, auf der richtigen Seite) */
  pickAnchor(l: LineState, pilesOnly: boolean | null, ausser?: Set<ShorePoint>): ShorePoint | null {
    this.seiteWaehlen(l);
    // Leinen zum anderen Boot oder an die Pfähle nur, wenn dort festgemacht wird; Bojen gehen immer
    // Springs halten das Boot dort, wo es gerade ist (Eindampfen); Vor-, Mittel- und Achterleine gelten der Endlage
    const art = this.woran(), lage = l.def.side ? this.endlage() : this.sim, c = Math.cos(lage.psi), n = Math.sin(lage.psi);
    const welt = (x: number, y: number): [number, number] => [lage.x + x * c - y * n, lage.y + x * n + y * c];
    const [cx, cy] = this.cleat(l);
    const [ix, iy] = l.def.ideal(this.p.loa);
    // längsseits an Pfählen: lieber einen etwas vor dem Bug bzw. hinter dem Heck als einen zu weit innen
    const [gx, gy] = art === 'dalben' && l.def.side ? welt(cx + Math.sign(cx), cy) : welt(cx + ix, cy + iy * l.side);
    const [wx, wy] = welt(cx, cy);
    let best: ShorePoint | null = null, bd = Infinity;
    for (const pt of pilesOnly === true ? this.h.points : [...this.h.points, ...this.felsHaken(l, welt, cx, cy, iy)]) {
      // „vom Boot aus“: Dalben (Lasso) und Bojen (Bootshaken); sonst Festpunkte an Land
      const fromBoat = isFromBoat(pt);
      // Bügel am Ausleger: für Leinen von der Seite und vom Ende, das vom Steg weg zeigt; am anderen Ende steigt man auf den Steg
      if (pt.kind === 'buegel' && (l.def.cleat === 'bug' || l.def.cleat === 'heck') && !this.pileEnd(l)) continue;
      if (ausser?.has(pt) || (pilesOnly === true && !fromBoat)) continue;
      if (pilesOnly === false && fromBoat) continue;
      if (pt.kind === 'muring' || pt.kind === 'anker' || (pt.boot ? (art ? art !== 'boot' : this.amKai()) : !amHaken(pt) && (art === 'boot' || (art === 'dalben' && !fromBoat) || (art === 'kai' && fromBoat)))) continue;
      if (Math.hypot(pt.x - wx, pt.y - wy) > MAX_LINE) continue;
      const by = -(pt.x - lage.x) * n + (pt.y - lage.y) * c;
      if (by * l.side < -0.8) continue; // nicht quer übers Boot
      if (this.crossesLand(wx, wy, pt.x, pt.y)) continue; // nicht quer über Steg oder Kai
      // Dalben (Lasso): der nächste an der Klampe; sonst der Punkt nahe der idealen Leinenrichtung
      const d = pilesOnly === true && art !== 'dalben' ? Math.hypot(pt.x - wx, pt.y - wy) : Math.hypot(pt.x - gx, pt.y - gy);
      if (d < bd) { bd = d; best = pt; }
    }
    return best;
  }

  /** Schärenhaken, je Stelle einmal angelegt: Das Boot liegt mit dem Bug am Fels, die Vorleinen gehen schräg nach vorn und außen
   *  (Faustregel 30–45°), der Haken sitzt einen guten Meter hinter der Kante in einem Spalt (Modell, ADR 0051) */
  private haken = new Map<string, ShorePoint>();
  private felsHaken(l: LineState, welt: (x: number, y: number) => [number, number], cx: number, cy: number, iy: number): ShorePoint[] {
    // Felsufer ganz (Übungsschäre) oder nur an eingetragenen Stellen eines echten Hafens
    const stelle = (x: number, y: number) => this.h.felsstellen?.some((f) => Math.hypot(x - f.x, y - f.y) < f.r) ?? false;
    const fels = this.h.land.filter((o) => o.fels || (o.kind !== 'boot' && this.h.felsstellen && o.pts.some(([x, y]) => stelle(x, y))));
    if (!fels.length || l.def.cleat !== 'bug') return [];
    const [gx, gy] = welt(cx + 3.5, cy + Math.max(2.5, iy) * l.side);
    let best: { o: (typeof fels)[number]; d: number; x: number; y: number } | null = null;
    for (const o of fels) { const r = polyDist(o, gx, gy); if (!best || r.d < best.d) best = { o, ...r }; }
    if (!best || best.d > MAX_LINE) return [];
    let x = gx, y = gy;
    if (best.d > 0) {
      // außerhalb: vom nächsten Kantenpunkt 1,2 m weiter hinein
      const ux = (best.x - gx) / best.d, uy = (best.y - gy) / best.d;
      x = best.x + ux * 1.2; y = best.y + uy * 1.2;
      if (polyDist(best.o, x, y).d > 0) return [];
    }
    if (!best.o.fels && !stelle(x, y)) return [];
    const key = `${Math.round(x * 2)},${Math.round(y * 2)}`;
    let h = this.haken.get(key);
    if (!h) { h = { x: Math.round(x * 2) / 2, y: Math.round(y * 2) / 2, z: 0.5, kind: 'haken' }; this.haken.set(key, h); }
    return [h];
  }
  /** gesetzte Schärenhaken (fürs Bild) */
  hakenImFels(): ShorePoint[] { return Object.values(this.lines).flatMap((l) => (l.anchor?.kind === 'haken' ? [l.anchor] : [])); }

  /** führt die Leine über Land? Erlaubt ist nur das letzte Stück zu einem Festpunkt nahe der Kante. Über Fels darf sie liegen */
  private crossesLand(x0: number, y0: number, x1: number, y1: number): boolean {
    if (this.h.felsstellen?.some((f) => Math.hypot(x1 - f.x, y1 - f.y) < f.r)) return false;
    for (const o of this.h.land) {
      if (o.fels) continue;
      const n = o.pts.length;
      for (let i = 0; i < n; i++) {
        const [ax, ay] = o.pts[i], [bx, by] = o.pts[(i + 1) % n];
        const t = segCross(x0, y0, x1, y1, ax, ay, bx, by);
        if (t === null) continue;
        // wie tief hinter der überquerten Kante liegt der Festpunkt? (Poller 0,6 m – ok; Klampe auf der anderen Stegseite – nicht)
        const el = Math.hypot(bx - ax, by - ay) || 1;
        if (Math.abs((bx - ax) * (y1 - ay) - (by - ay) * (x1 - ax)) / el > 1.0) return true;
      }
    }
    return false;
  }

  /** auslaufende Leine belegen (Länge bleibt, ab jetzt hält sie) */
  belay(id: LineId) {
    const l = this.lines[id];
    l.running = false;
    // die Kette steht: ab jetzt hält sie mit der gesteckten Länge
    if (l.att) { delete l.att.pull; if (istAnker(id)) l.att.length = Math.max(this.tiefe(l) + 0.5, this.pathLength(l.att)); }
  }

  private makeFast(l: LineState, a: ShorePoint, slip: boolean, slack = 0.3) {
    l.running = false;
    l.wet = null;
    const [cx, cy] = this.cleat(l);
    l.anchor = a;
    // Bucht: zurück zur zweiten Klampe; Slip: um den Festpunkt zurück zur selben Klampe
    const back = l.def.back ? this.cleatAt(l.def.back, l.side) : slip ? [cx, cy] as [number, number] : undefined;
    l.slip = slip || !!back;
    l.att = { bx: cx, by: cy, ax: a.x, ay: a.y, b2: back, length: 0, tension: 0 };
    l.att.length = this.pathLength(l.att) + slack;
    const id = l.def.id.replace('2', '') as LineId; // für die Reihenfolge zählt die Art, nicht die Seite
    if (!this.order.includes(id)) this.order.push(id);
  }

  /** an Land belegt – oder auf Slip um den Festpunkt zurück an Bord, wenn so ausgebracht */
  private belegtAnLand(l: LineState, a: ShorePoint) {
    const slip = l.slipWunsch;
    this.makeFast(l, a, slip, slip ? 0.6 : 0.3);
    l.busy = false; l.slipWunsch = false;
    this.events.push(slip ? `${l.def.label} auf Slip ✓ – von Bord zu lösen` : `${l.def.label} belegt ✓`);
  }

  /** Höchstlänge einer Leine (Slip und Bucht: beide Schenkel) */
  private maxLen(l: LineState) { return l.def.id === 'heckanker' ? HECKLEINE : l.def.id === 'anker' ? kettenvorrat(this.h) : (l.att?.b2 ? 2 : 1) * MAX_LINE + 3; }

  // ── Befehle ─────────────────────────────────────────────────────────
  /** Leine festmachen oder loswerfen. Gibt eine Meldung zurück, wenn es nicht geht. */
  command(id: LineId, what: 'fest' | 'los', opts?: { anchor?: ShorePoint | null; who?: number | null; side?: 1 | -1; slip?: boolean }): string | null {
    const l = this.lines[id];
    if (l.busy || l.queued) return `${l.def.label}: Crew ist schon dabei`;
    if (l.fouled) return `${l.def.label} hängt in der Schraube – erst klarieren`;
    if (istAnker(id) && what === 'fest') return this.dropAnchor(id);
    if (what === 'fest' && l.wet) return `${l.def.label} liegt im Wasser – erst einholen`;
    if (what === 'fest') {
      l.target = opts?.anchor ?? null;
      l.who = opts?.who ?? null;
      l.slipWunsch = !!opts?.slip && !this.fromAboard(l) && !l.def.back;
      if (!l.att && this.partner(l)) { l.fix = opts?.side ?? null; this.seiteWaehlen(l); }
      if (l.target) {
        const [cwx, cwy] = this.toWorld(...this.cleat(l));
        if (Math.hypot(l.target.x - cwx, l.target.y - cwy) > 120) return `${l.def.label}: Der Festpunkt ist zu weit weg`;
      }
    }
    if (what === 'fest' && l.att) return null;
    if (what === 'los' && !l.att) return null;
    // los, aber an Land belegt und niemand an Land: das kann auch später niemand erledigen
    if (what === 'los' && !l.slip && !this.fromAboard(l) && !this.crew.some((m) => !m.aboard)) {
      return `${l.def.label} ist an Land belegt (nicht auf Slip) – erst muss jemand an Land gehen (Person antippen, dann „an Land“), um sie loszuwerfen`;
    }
    if (this.assign(l, what)) return null;
    // niemand frei: vormerken, wird erledigt, sobald jemand frei ist
    l.queued = what;
    this.queue.push(id);
    return null;
  }

  /** Auftrag an ein freies Crewmitglied geben; false, wenn gerade niemand passt */
  private assign(l: LineState, what: 'fest' | 'los'): boolean {
    const id = l.def.id;
    if (what === 'fest') {
      // vorgegebene Person: nur sie (wenn sie an Bord und frei ist), sonst warten
      const chosen = l.who != null ? this.crew[l.who] : null;
      const c = chosen ? (chosen.aboard && !chosen.job ? chosen : null) : this.freeCrew(true, this.cleat(l)[0]);
      if (chosen && !c) return false;
      if (c) {
        l.broken = false;
        c.job = { kind: 'fest', line: id, phase: 'gehen', t: 0, anchor: l.target };
        l.busy = true;
        return true;
      }
      // Die Muringleine wird an Bord nach vorn geholt: Stehen alle an Land, kommt jemand dafür zurück
      if (id === 'muring') {
        const land = this.crew.some((m) => m.aboard || m.job?.kind === 'anBord') ? null : this.crew.find((m) => !m.job);
        if (land) land.job = { kind: 'anBord', phase: 'gehen', t: 0 };
        return false;
      }
      // niemand mehr an Bord frei, aber jemand an Land: der Skipper wirft die Leine zu
      if (!this.crew.some((m) => m.aboard && !m.job)) {
        const [cwx, cwy] = this.toWorld(...this.cleat(l));
        const shore = this.crew.find((m) => !m.aboard && !m.job && Math.hypot(m.wx - cwx, m.wy - cwy) <= SHORE_HELP);
        const a = shore && (l.target && !isFromBoat(l.target) ? l.target : !l.target ? this.pickAnchor(l, false) : null);
        if (shore && a && Math.hypot(a.x - cwx, a.y - cwy) <= THROW_REACH) {
          l.broken = false;
          shore.job = { kind: 'belegen', line: id, phase: 'anLand', t: 0, anchor: a, skipper: true };
          l.busy = true;
          return true;
        }
      }
      return false;
    }
    const c = l.slip || this.fromAboard(l) ? this.freeCrew(true, this.cleat(l)[0]) : this.freeCrew(false, 0, l.anchor);
    if (!c) return false;
    c.job = { kind: 'los', line: id, phase: 'gehen', t: 0 };
    l.busy = true;
    return true;
  }

  /** Leinen, die man von Bord löst: Anker, Muring (fällt auf den Grund) */
  private fromAboard(l: LineState) { return istAnker(l.def.id) || l.def.id === 'muring'; }

  /** Auftrag abbrechen (vorgemerkt oder noch nicht an Land/über dem Dalben) */
  cancel(id: LineId): boolean {
    const l = this.lines[id];
    if (l.queued) { l.queued = null; this.queue = this.queue.filter((q) => q !== id); return true; }
    if (!l.busy) return false;
    const c = this.crew.find((m) => m.job && 'line' in m.job && m.job.line === id);
    if (!c?.job || !this.cancelable(id)) return false;
    c.job = null; l.busy = false;
    this.events.push(`${l.def.label}: abgebrochen`);
    return true;
  }

  /** lässt sich der laufende Auftrag noch abbrechen? (solange die Leine noch an Bord ist) */
  cancelable(id: LineId): boolean {
    const l = this.lines[id];
    if (l.queued) return true;
    const c = this.crew.find((m) => m.job && 'line' in m.job && m.job.line === id);
    return !!c?.job && c.job.kind === 'fest' && (c.job.phase === 'gehen' || c.job.phase === 'warten');
  }

  /**
   * Verholen: Jemand an Land nimmt die belegte Leine vom Festpunkt und trägt sie zu einem anderen
   * (Lose behält sie in der Hand). Das Boot zieht man dann mit „dichtholen“ heran.
   */
  shift(id: LineId, to: ShorePoint): string | null {
    const l = this.lines[id];
    if (!l.att || !l.anchor) return `${l.def.label} ist nicht fest`;
    if (l.slip) return `${l.def.label} liegt auf Slip – erst los, dann neu belegen`;
    if (isFromBoat(to) || to.kind === 'muring' || to.kind === 'anker') return 'Umlegen geht nur an Land (Poller, Klampe)';
    if (l.busy || l.queued) return `${l.def.label}: Crew ist schon dabei`;
    const c = this.freeCrew(false, 0, l.anchor);
    if (!c) return 'Niemand an Land – erst jemanden an Land schicken';
    c.job = { kind: 'umlegen', line: id, phase: 'gehen', t: 0, anchor: to };
    l.busy = true;
    return null;
  }

  crewCommand(i: number): string | null {
    const c = this.crew[i];
    if (!c || c.job) return c ? `${c.name} ist beschäftigt` : null;
    c.job = { kind: c.aboard ? 'anLand' : 'anBord', phase: 'gehen', t: 0 };
    return null;
  }

  /** Leine dichtholen (dir < 0) oder fieren (dir > 0) */
  haul(id: LineId, dir: number, dt: number, wer = this.sprecher(id)) {
    const l = this.lines[id];
    if (!l.att) return;
    if (dir < 0 && l.running) this.belay(id); // dichtholen heißt: die Crew hält die Leine
    if (dir < 0 && l.att.tension > HAUL_MAX) { this.sage(wer, `zug-${id}`, `Ich kriege die ${l.def.label} nicht dichter, da ist zu viel Zug drauf!`, 8); return; }
    // Anker: die Kette läuft nicht kürzer als bis senkrecht unter den Bug
    const min = istAnker(l.def.id) ? this.tiefe(l) + 0.5 : 0.3;
    const anker = istAnker(l.def.id), kette = l.def.id === 'anker';
    if (dir < 0 && l.att.length <= min) this.sage(wer, `kurz-${id}`, anker ? `Kürzer geht es nicht, die ${kette ? 'Kette' : 'Leine'} steht schon senkrecht.` : `Kürzer geht die ${l.def.label} nicht.`, 8);
    if (dir > 0 && l.att.length >= this.maxLen(l)) this.sage(wer, `lang-${id}`, anker ? `Mehr ${kette ? 'Kette' : 'Ankerleine'} haben wir nicht.` : `Mehr Leine habe ich nicht, die ${l.def.label} ist zu Ende.`, 8);
    if (dir < 0) {
      // Lose kommt schnell herein; sobald die Leine steif wird, geht es langsam und mit wachsendem Zug immer schwerer
      const lose = istAnker(l.def.id) || l.att.tension > 0 ? 0 : Math.max(0, l.att.length - this.pathLength(l.att));
      l.att.length = Math.max(min, l.att.length - (lose > 0.02 ? Math.min(lose, LOSE_HOLEN * dt) : DICHT_HOLEN * (1 - (2 / 3) * Math.min(1, l.att.tension / HAUL_MAX)) * dt));
    } else l.att.length = Math.max(min, Math.min(this.maxLen(l), l.att.length + 0.5 * dir * dt));
  }

  private freeCrew(aboard: boolean, x: number, near?: ShorePoint | null): CrewMember | null {
    let best: CrewMember | null = null, bd = Infinity;
    for (const c of this.crew) {
      if (c.job || c.aboard !== aboard) continue;
      const d = aboard ? Math.abs(c.x - x) : near ? Math.hypot(c.wx - near.x, c.wy - near.y) : 0;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  attachments(): LineAttach[] {
    const out: LineAttach[] = [];
    for (const l of Object.values(this.lines)) if (l.att) out.push(l.att);
    return out;
  }

  /** fest? Bei Springs zählt jede der beiden Seiten */
  isFast(id: LineId) { return !!this.lines[id].att || !!this.partner(this.lines[id])?.att; }
  anyFast() { return Object.values(this.lines).some((l) => l.att); }
  allAboard() { return this.crew.every((c) => c.aboard); }

  /** Wer spricht für diese Leine: wer daran arbeitet, sonst wer an Bord frei ist, sonst irgendwer */
  sprecher(id?: LineId): string {
    const c = this.crew;
    return (c.find((m) => m.job && 'line' in m.job && m.job.line === id) ?? c.find((m) => m.aboard && !m.job) ?? c[0])?.name ?? 'Crew';
  }
  /** sagen, dass etwas nicht geht; dasselbe erst nach einer Pause wieder */
  private sage(wer: string, art: string, text: string, pause = KLAGE_PAUSE, zu?: string) {
    if (!zu && this.zeit - (this.zuletztGesagt.get(art) ?? -1e9) < pause) return;
    this.zuletztGesagt.set(art, this.zeit);
    if (this.klagen.length < 6) this.klagen.push({ wer, text, zu });
  }
  /** Auftrag gescheitert: wie bisher eine Meldung (Aufzeichnung, Zuschauer), gesagt wird sie von der Crew */
  private scheitert(c: CrewMember, meldung: string, text: string) { this.events.push(meldung); this.sage(c.name, meldung, text, 0, meldung); }
  /** in jedem Schritt rufen, solange es hakt; gesagt wird es nach HAKT_NACH. Fehlt nur Abstand, zählt es erst, wenn das Boot steht: Im Anlauf ist Warten normal */
  private hakt(c: CrewMember, art: 'abstand' | 'fahrt' | 'reicht' | 'zug' | 'frage', text: string) {
    if (art === 'abstand' && this.pointSpeed(0, 0) > 0.15) return;
    c.hakt = { art, text, t: c.hakt?.art === art ? c.hakt.t : 0, noch: true };
  }
  private pruefeHakt(c: CrewMember, dt: number) {
    const h = c.hakt;
    if (!h) return;
    if (!h.noch) { c.hakt = null; return; }
    h.noch = false;
    if ((h.t += dt) >= HAKT_NACH) this.sage(c.name, `${c.name}-${h.art}`, h.text);
  }
  /** Klagen der Crew seit dem letzten Abruf */
  drainKlagen(): Klage[] { const k = this.klagen; this.klagen = []; return k; }

  /** Meldungen seit dem letzten Abruf */
  drain(): string[] { const e = this.events; this.events = []; return e; }

  // ── Ablauf ──────────────────────────────────────────────────────────
  /** Wassertiefe am Bug (m) – für Anker und Kettenlänge; ohne Tiefenkarte eine feste Annahme (Modell) */
  depth = 4;
  /** Drift der Oberfläche (m/s, Welt): Strom und ein wenig Wind – treibende Leinen wandern damit */
  drift: [number, number] = [0, 0];
  /** Wasserstand über dem, für den die Höhen der Poller gelten (m): nur in einer Schleuse */
  wasser: number | null = null;
  /** Zug nach oben an den Klampen (N) und sein Moment um die Längsachse (Nm, > 0 hebt Backbord): Sinkt das Wasser, hängt das Boot in den Leinen */
  hang(): { kraft: number; moment: number } {
    let kraft = 0, moment = 0;
    for (const l of Object.values(this.lines)) {
      const a = l.att;
      if (!a || a.hoehe === undefined || a.hoehe <= (a.hoehe0 ?? 0) || !a.tension) continue;
      const [cx, cy] = this.cleat(l), fz = (a.tension * a.hoehe) / Math.hypot(a.ax - cx, a.ay - cy, a.hoehe);
      if (fz > 0) { kraft += fz; moment += fz * a.by; }
    }
    return { kraft, moment };
  }
  /** Vor- und Achterleine überkreuz? Springs dürfen sich kreuzen */
  ueberKreuz(): boolean {
    const f = Object.values(this.lines).filter((l) => l.att && l.anchor && /^(vor|achter)-/.test(l.def.id)).map((l) => [...this.cleat(l), l.att!.ax, l.att!.ay] as const);
    return f.some((a, i) => f.slice(i + 1).some((b) => segCross(a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3]) !== null));
  }

  /** Anker slippt gerade (Haltekraft überschritten) */
  dragging = false;

  private uhr = 0;
  /** Wohin will die Crew? Zweimal je Sekunde, damit der Skipper es sieht, bevor sie übersteigt */
  private zeigeVorhaben(dt: number) {
    this.uhr += dt;
    if (this.uhr < 0.5) return;
    this.uhr = 0;
    for (const l of Object.values(this.lines)) {
      const j = this.crew.map((c) => c.job).find((q) => q && 'line' in q && q.line === l.def.id);
      l.vorhaben = null;
      if (l.target || l.def.extra || !j || (j.kind !== 'fest' && j.kind !== 'belegen')) continue;
      const pfahl = j.anchor ? null : this.pickAnchor(l, true);
      l.vorhaben = j.anchor ?? (pfahl && (amHaken(pfahl) || this.woran() === 'dalben' || (this.anDalben ?? this.pileEnd(l))) ? pfahl : this.landSide(l.side).gap < 15 ? this.pickAnchor(l, false) : null);
    }
  }

  /** seit so vielen Sekunden wartet eine Leine, und niemand kann sie bringen */
  private ratlos = 0;
  update(dt: number) {
    this.zeit += dt;
    this.zeigeVorhaben(dt);
    // Leinen reißen bei Überlast; auslaufende Leinen geben nach
    this.dragging = false;
    for (const l of Object.values(this.lines)) {
      if (l.att && l.running) {
        // Ankerkette läuft mit etwas Zug aus (ihr Gewicht zieht den Bug zum Anker), eine Leine ohne
        // Kommt das Boot dem Festpunkt näher, holt die Crew die Lose einer Leine gleich mit durch
        const soll = this.pathLength(l.att) + 0.3;
        l.att.length = Math.max(soll, istAnker(l.def.id) ? l.att.length : l.att.length - LOSE_HOLEN * dt);
        if (istAnker(l.def.id)) l.att.pull = l.def.id === 'anker' ? CHAIN_PULL : CHAIN_PULL / 2;
        if (l.att.length > this.maxLen(l)) {
          const meldung = `${l.def.label}: Leine ausgerauscht`;
          this.events.push(meldung); this.sage(this.sprecher(l.def.id), meldung, `Die ${l.def.label} ist ausgerauscht, sie war zu kurz!`, 0, meldung);
          this.toWater(l, MAX_LINE);
          continue;
        }
      }
      if (l.att && l.att.tension > LINE_BREAK) {
        this.events.push(`${l.def.label} gerissen! Zu viel Zug`);
        const len = Math.min(MAX_LINE, this.pathLength(l.att) / 2);
        this.toWater(l, len);
        l.broken = true;
      }
      if (istAnker(l.def.id) && l.att && !l.running) this.anchorHold(l, dt);
      if (l.wet) this.floatLine(l, dt);
    }
    if (this.wasser !== null) for (const l of Object.values(this.lines)) if (l.att && l.anchor?.kind === 'poller') {
      l.att.hoehe = l.anchor.z - this.wasser - KLAMPE_HOCH;
      l.att.hoehe0 ??= l.att.hoehe;
    }
    for (const c of this.crew) this.updateCrew(c, dt);
    this.pruefeKiosk(dt);
    // Anlegebier: freie Crew kommt an Bord und geht ins Cockpit (nur wenn keine Leine mehr wartet)
    if (this.gather && !this.queue.length) this.crew.forEach((c, i) => {
      if (c.job) return;
      if (!c.aboard) { c.job = { kind: 'anBord', phase: 'gehen', t: 0 }; return; }
      const h = this.home(i);
      if (c.side !== h.side || Math.abs(c.x - h.x) > 0.02) { this.walkDeck(c, h.x, h.side, dt); c.status = 'kommt ins Cockpit'; }
      else c.status = 'im Cockpit 🍺';
    });
    // vorgemerkte Leinen an die nächste freie Person geben
    for (const id of [...this.queue]) {
      const l = this.lines[id];
      if (!l.queued) { this.queue = this.queue.filter((q) => q !== id); continue; }
      if ((l.queued === 'fest' && l.att) || (l.queued === 'los' && !l.att)) { l.queued = null; continue; }
      if (this.assign(l, l.queued)) { l.queued = null; this.queue = this.queue.filter((q) => q !== id); }
    }
    // Alle haben frei, und trotzdem kann niemand die Leine bringen: Die Crew steht an Land
    const offen = this.crew.some((c) => c.job) ? undefined : this.queue.find((id) => this.lines[id].queued === 'fest');
    this.ratlos = offen ? this.ratlos + dt : 0;
    if (offen && this.ratlos > HAKT_NACH) {
      const l = this.lines[offen], c = l.who != null ? this.crew[l.who] : this.crew[0];
      if (c && !c.aboard) this.sage(c.name, 'ratlos', l.who != null ? `Ich stehe an Land und kann die ${l.def.label} nicht bringen. Hol mich an Bord oder nimm jemand anderen.` : `Wir sind alle an Land, die ${l.def.label} liegt noch an Bord. Hol jemanden zurück.`);
    }
    // Leinen im Wasser: wer an Bord frei ist, holt sie ein (eine in der Schraube muss erst klariert werden)
    for (const l of Object.values(this.lines)) {
      if (!l.wet || l.wet.sink !== undefined || l.fouled || l.busy) continue;
      const c = this.freeCrew(true, this.cleat(l)[0]);
      if (!c) continue;
      c.job = { kind: 'einholen', line: l.def.id, phase: 'gehen', t: 0 };
      l.busy = true;
    }
  }

  /** Leine geht über Bord: treibt ab der Klampe in Richtung des bisherigen Festpunkts */
  private toWater(l: LineState, len: number) {
    const [cx, cy] = this.toWorld(...this.cleat(l));
    const tx = l.att?.ax ?? cx, ty = l.att?.ay ?? cy;
    const d = Math.hypot(tx - cx, ty - cy) || 1;
    const n = 14, seg = len / n;
    // zum Festpunkt hin ausgelegt; was länger ist als der Weg dorthin, liegt in Schlaufen davor
    const pts: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const s = Math.min(i * seg, d * 0.95);
      pts.push([cx + ((tx - cx) / d) * s + (i * seg > d ? Math.sin(i) * 0.5 : 0), cy + ((ty - cy) / d) * s + (i * seg > d ? Math.cos(i) * 0.5 : 0)]);
    }
    l.att = null; l.anchor = null; l.running = false; l.slip = false;
    l.wet = { pts, len };
  }

  /** treibende Leine: Kette mit fester Gliedlänge, das erste Glied hängt an der Klampe */
  private floatLine(l: LineState, dt: number) {
    const w = l.wet!, n = w.pts.length - 1, seg = Math.max(0.02, w.len / n);
    if (w.sink !== undefined && !l.fouled && (w.sink -= dt) <= 0) { l.wet = null; return; }
    w.pts[0] = this.toWorld(...this.cleat(l));
    for (let i = 1; i <= n; i++) {
      const p = w.pts[i], q = w.pts[i - 1];
      p[0] += this.drift[0] * dt; p[1] += this.drift[1] * dt;
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1;
      if (d > seg) { p[0] = q[0] + ((p[0] - q[0]) * seg) / d; p[1] = q[1] + ((p[1] - q[1]) * seg) / d; }
    }
  }

  /** Leinen im Wasser (Anzahl) */
  wetCount() { return Object.values(this.lines).filter((l) => l.wet).length; }
  /** Leine in der Schraube? */
  fouledLine(): LineState | null { return Object.values(this.lines).find((l) => l.fouled) ?? null; }

  /**
   * Schraube dreht: Liegt eine treibende Leine dicht an ihr, kann sie sich wickeln (Modell: Abstand und
   * Wahrscheinlichkeit je Sekunde geschätzt). Gibt die gewickelte Leine zurück.
   */
  checkFoul(turning: boolean, dt: number, rnd = Math.random): LineState | null {
    if (!turning) return null;
    const [px, py] = this.toWorld(this.p.propX, 0);
    for (const l of Object.values(this.lines)) {
      if (!l.wet || l.fouled) continue;
      if (!l.wet.pts.some(([x, y]) => Math.hypot(x - px, y - py) < FOUL_DIST)) continue;
      if (rnd() < FOUL_RATE * dt) {
        l.fouled = true;
        // die Leine wickelt sich auf: sie hängt jetzt straff zwischen Klampe und Schraube
        l.wet.pts = l.wet.pts.map((_, i, a) => { const f = i / (a.length - 1); const [cx, cy] = a[0]; return [cx + (px - cx) * f, cy + (py - cy) * f]; });
        const c = this.crew.find((m) => m.job?.kind === 'einholen' && m.job.line === l.def.id);
        if (c) { c.job = null; l.busy = false; }
        this.events.push(`${l.def.label} in der Schraube! Der Motor ist stehen geblieben`);
        return l;
      }
    }
    return null;
  }

  /** Schraube klariert (Taucher, Leine gekappt): die Leine ist weg, der Motor läuft wieder */
  clearFoul() {
    for (const l of Object.values(this.lines)) if (l.fouled) { l.fouled = false; l.wet = null; l.busy = false; }
  }

  /**
   * Anker: hält bis zu einer Kraft, die mit dem Verhältnis Kettenlänge zu Wassertiefe wächst
   * (Faustregel: unter 3 : 1 hält er schlecht, ab 5 : 1 gut – Modell). Darüber slippt er Richtung Boot.
   */
  private anchorHold(l: LineState, dt: number) {
    const att = l.att!;
    const scope = att.length / Math.max(1, this.tiefe(l));
    const hold = ANCHOR_HOLD * (l.def.id === 'heckanker' ? HECK_HOLD : 1) * Math.max(0.05, Math.min(1, (scope - 1.5) / 3.5));
    if (att.tension <= hold) return;
    this.dragging = true;
    const [bx, by] = this.toWorld(att.bx, att.by);
    const d = Math.hypot(bx - att.ax, by - att.ay) || 1, v = 0.6 * Math.min(1, (att.tension - hold) / hold + 0.3);
    att.ax += ((bx - att.ax) / d) * v * dt; att.ay += ((by - att.ay) / d) * v * dt;
    if (l.anchor) { l.anchor.x = att.ax; l.anchor.y = att.ay; }
  }

  /** Beginn einer Aufgabe vor Anker: eingefahren an (x, y), so viel Kette ist draußen (m) */
  liegtVorAnker(x: number, y: number, tiefe: number, kette: number) {
    this.depth = tiefe;
    const l = this.lines.anker;
    this.makeFast(l, { x, y, z: -tiefe, kind: 'anker' }, false, 0); l.att!.length = kette; this.order = [];
  }

  /** Wassertiefe an einem Ort (m); ohne Angabe gilt depth. Für den Heckanker, der weit vom Bug fällt */
  tiefeAn: ((x: number, y: number) => number) | null = null;
  /** Tiefe, in der ein Anker liegt: der Buganker wie bisher unter dem Bug, der Heckanker dort, wo er gefallen ist */
  private tiefe(l: LineState) { return l.def.id === 'heckanker' && l.anchor ? -l.anchor.z : this.depth; }

  /** Beginn am Heckanker (Vom Fels ablegen): liegt bei (x, y), die Leine ist gerade steif */
  liegtAmHeckanker(x: number, y: number, tiefe: number) {
    const l = this.lines.heckanker;
    this.makeFast(l, { x, y, z: -tiefe, kind: 'anker' }, false, 0); l.att!.length = Math.hypot(this.pathLength(l.att!), tiefe) + 0.3;
    const id = this.order.indexOf('heckanker'); if (id >= 0) this.order.splice(id, 1);
  }

  /** Anker fallen lassen: Der Buganker liegt unter dem Bug, die Kette läuft aus, bis „belegen“. Den Heckanker wirft man bei
   *  langsamer Fahrt voraus vom Heck, seine Leine läuft aus, während das Boot auf den Fels zu fährt (ADR 0051) */
  dropAnchor(id: 'anker' | 'heckanker' = 'anker'): string | null {
    const l = this.lines[id], heck = id === 'heckanker';
    if (l.att || l.busy) return `Der ${l.def.label} ist schon unten`;
    const [cx, cy] = this.cleat(l);
    if (this.pointSpeed(cx, cy) > (heck ? 1.5 : 1.0)) return heck ? 'Zu viel Fahrt – langsamer, dann den Heckanker werfen' : 'Zu viel Fahrt – erst aufstoppen, dann den Anker fallen lassen';
    const [wx, wy] = this.toWorld(cx, cy), tiefe = heck && this.tiefeAn ? this.tiefeAn(wx, wy) : this.depth;
    const pt: ShorePoint = { x: wx, y: wy, z: -tiefe, kind: 'anker' };
    this.makeFast(l, pt, false, tiefe + 0.5);
    l.running = true;
    this.events.push(heck ? `Heckanker fällt (${fmt(tiefe)} m Wassertiefe) – Leine läuft aus bis „belegen“` : `Anker fällt (${fmt(this.depth)} m Wassertiefe) – Kette läuft aus bis „belegen“`);
    return null;
  }

  private walkDeck(c: CrewMember, x: number, side: 1 | -1, dt: number): boolean {
    c.side = side;
    const d = x - c.x;
    const stepLen = WALK_DECK * dt;
    if (Math.abs(d) <= stepLen) { c.x = x; return true; }
    c.x += Math.sign(d) * stepLen;
    return false;
  }

  /** Weg an Land: geradeaus, wenn kein Wasser dazwischen liegt, sonst an der Kante entlang (Raster 0,7 m). null = nicht zu Fuß zu erreichen */
  private landweg(vx: number, vy: number, x: number, y: number): [number, number][] | null {
    const fest = (px: number, py: number) => this.nearestLand(px, py).d < 0.35;
    const gerade = (ax: number, ay: number, bx: number, by: number) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.5); for (let i = 1; i < n; i++) if (!fest(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n)) return false; return true; };
    if (gerade(vx, vy, x, y)) return [[x, y]];
    const G = 0.7, R = 30, N = 2 * R + 1, von = new Int32Array(N * N).fill(-1), start = R * N + R, reihe = [start];
    von[start] = start;
    for (let q = 0; q < reihe.length; q++) {
      const k = reihe[q], i = k % N, j = Math.floor(k / N), px = vx + (i - R) * G, py = vy + (j - R) * G;
      if (Math.hypot(px - x, py - y) < G * 1.5) {
        const weg: [number, number][] = [[x, y]];
        for (let m = k; m !== start; m = von[m]) weg.unshift([vx + ((m % N) - R) * G, vy + (Math.floor(m / N) - R) * G]);
        // gerade Stücke zusammenfassen
        const kurz: [number, number][] = [];
        for (let a: [number, number] = [vx, vy], n = 0; n < weg.length;) { let e = n; for (let m = weg.length - 1; m > n; m--) if (gerade(...a, ...weg[m])) { e = m; break; } kurz.push(a = weg[e]); n = e + 1; }
        return kurz;
      }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const a = i + di, b = j + dj, m = b * N + a;
        if (a >= 0 && b >= 0 && a < N && b < N && von[m] < 0 && fest(vx + (a - R) * G, vy + (b - R) * G)) { von[m] = k; reihe.push(m); }
      }
    }
    return null;
  }
  /** Festpunkt, den jemand an Land zu Fuß erreicht; sonst der beste überhaupt */
  private zuFuss(l: LineState, c: CrewMember): ShorePoint | null {
    const aus = new Set<ShorePoint>(), erster = this.pickAnchor(l, false);
    for (let a = erster, i = 0; a && i < 6; i++) {
      if (this.landweg(c.wx, c.wy, a.x, a.y)) return a;
      aus.add(a); a = this.pickAnchor(l, false, aus);
    }
    return erster;
  }

  private walkLand(c: CrewMember, x: number, y: number, dt: number, speed = WALK_LAND): boolean {
    // neues Ziel: Weg suchen, danach Punkt für Punkt
    if (!c.weg || c.weg.zu[0] !== x || c.weg.zu[1] !== y) c.weg = { zu: [x, y], pts: this.landweg(c.wx, c.wy, x, y) ?? [[x, y]] };
    if (c.weg.pts.length > 1) { if (this.geheAnLand(c, ...c.weg.pts[0], dt, speed)) c.weg.pts.shift(); return false; }
    const da = this.geheAnLand(c, x, y, dt, speed);
    if (da) c.weg = undefined;
    return da;
  }
  private geheAnLand(c: CrewMember, x: number, y: number, dt: number, speed: number): boolean {
    const dx = x - c.wx, dy = y - c.wy;
    const d = Math.hypot(dx, dy);
    const stepLen = speed * dt;
    if (d <= stepLen) { c.wx = x; c.wy = y; return true; }
    c.wx += (dx / d) * stepLen; c.wy += (dy / d) * stepLen;
    return false;
  }

  /** Stelle an der Bordwand einer Seite, die einem Dalben am nächsten ist; null, wenn er auf der anderen Seite steht */
  private bordwandNah(p: ShorePoint, side: 1 | -1): { x: number; d: number } | null {
    const [bx, by] = this.toBoat(p.x, p.y), ende = this.p.loa / 2 - 0.45;
    const x = Math.max(-ende, Math.min(ende, bx)), quer = by * side - this.halfBeamAt(x);
    return by * side < 0 ? null : { x, d: Math.hypot(bx - x, Math.max(0, quer)) };
  }

  /** kann die Crew an Deckposition x/side jetzt an Land steigen? */
  private stepCheck(x: number, side: 1 | -1): { ok: boolean; why: string; art?: 'abstand' | 'fahrt'; sagt?: string; land: { x: number; y: number } } {
    // über die Bordwand – oder vorn/achtern über Bug bzw. Heck (Box, Heck zum Steg)
    const cand: [number, number][] = [[x, side * this.halfBeamAt(x)]];
    const xs = this.p.outline.map((o) => o[0]);
    if (x > this.p.loa / 2 - 1.5) cand.push([Math.max(...xs), 0]);
    if (x < -this.p.loa / 2 + 1.5) cand.push([Math.min(...xs), 0]);
    let n = { d: Infinity, x: 0, y: 0 }, bx = x, by = 0;
    for (const [cx, cy] of cand) {
      const m = this.nearestLand(...this.toWorld(cx, cy));
      if (m.d < n.d) { n = m; bx = cx; by = cy; }
    }
    const v = this.pointSpeed(bx, by);
    if (n.d > STEP_GAP) return { ok: false, why: `wartet: ${fmt(n.d)} m bis zum Land`, art: 'abstand', sagt: `Ich komme nicht an Land, es fehlen noch ${fmt(n.d)} m.`, land: n };
    if (v > STEP_SPEED) return { ok: false, why: `wartet: zu viel Fahrt (${fmt(v / KN)} kn)`, art: 'fahrt', sagt: `Bei ${fmt(v / KN)} kn steige ich nicht über. Stopp erst auf!`, land: n };
    return { ok: true, why: '', land: n };
  }

  private goAshore(c: CrewMember, land: { x: number; y: number }) {
    // ein halber Meter landeinwärts vom nächsten Landpunkt
    const [bx, by] = this.toWorld(c.x, c.side * this.halfBeamAt(c.x));
    const dx = land.x - bx, dy = land.y - by, d = Math.hypot(dx, dy) || 1;
    // liegt die Bordwand schon an der Kante, zeigt der Weg zum Landpunkt zurück aufs Wasser: dann die andere Richtung
    const zu = [0.5, -0.5].find((w) => this.nearestLand(land.x + (dx / d) * w, land.y + (dy / d) * w).d === 0) ?? 0.5;
    c.wx = land.x + (dx / d) * zu; c.wy = land.y + (dy / d) * zu;
    c.aboard = false; c.weg = undefined;
  }

  /**
   * Muring (Mittelmeer-Liegeplatz): Die Leitleine hängt an der Pier. Steht jemand von der Crew an Land, reicht er sie herüber,
   * sonst wird sie mit dem Bootshaken aufgenommen. Dann geht es mit ihr an Deck nach vorn: Die Leine kommt dabei vom Grund hoch
   * und hängt unter dem Heck im Wasser, bis sie an der Schraube vorbei ist. Am Bug belegt hält sie das Boot gegen die Pier.
   * Zeiten und Reichweiten geschätzt (Modell).
   */
  /** jemand von der Crew an Land, nah genug zum Übergeben (4 m) */
  private anLandBei(x: number, y: number) { return this.crew.find((m) => !m.aboard && Math.hypot(m.wx - x, m.wy - y) < 4); }
  private muringJob(c: CrewMember, l: LineState, j: Extract<Job, { kind: 'fest' }>, dt: number) {
    const L = this.p.loa, sternX = -L / 2 + 0.5;
    const sinker = this.h.points.find((pt) => pt.kind === 'muring' && Math.hypot(pt.x - this.sim.x, pt.y - this.sim.y) < 3 * L);
    if (!sinker) { c.job = null; l.busy = false; this.scheitert(c, 'Hier liegt keine Muring', 'Ich finde hier keine Muring.'); return; }
    if (j.phase === 'gehen') {
      c.status = 'geht nach achtern zur Leitleine';
      if (!this.walkDeck(c, sternX, c.side, dt)) return;
      const [sx, sy] = this.toWorld(-L / 2, 0);
      const gap = this.nearestLand(sx, sy).d;
      const helfer = this.anLandBei(sx, sy);
      if (gap > (helfer ? 2.5 : 1.6)) { c.status = `wartet am Heck: Pier ${fmt(gap)} m weg – erst mit dem Heck heran`; this.hakt(c, 'abstand', `Ich komme nicht an die Leitleine, bis zur Pier sind es noch ${fmt(gap)} m.`); return; }
      j.phase = 'aufnehmen'; j.t = 0;
      return;
    }
    if (j.phase === 'aufnehmen') {
      const [sx, sy] = this.toWorld(-L / 2, 0), helfer = this.anLandBei(sx, sy);
      if (this.nearestLand(sx, sy).d > 3) { j.phase = 'gehen'; return; }
      c.status = helfer ? `übernimmt die Leitleine von ${helfer.name} am Kai` : 'nimmt die Leitleine mit dem Bootshaken auf';
      if ((j.t += dt) < (helfer ? 2 : 4)) return;
      j.phase = 'vorholen'; j.t = 0;
      this.events.push('Leitleine an Bord – nicht einkuppeln, bis sie vorn ist');
    }
    if (j.phase === 'vorholen') {
      if (l.fouled) { l.busy = false; c.job = null; return; }
      c.status = 'holt die Muringleine an Deck nach vorn – Schraube aus!';
      const da = this.walkDeck(c, this.cleat(l)[0], c.side, dt * 0.45), n = 14, a = this.toWorld(c.x, c.side * this.p.beam * 0.5), u = this.toWorld(c.x, c.side * this.p.beam * 0.25);
      l.wet = { pts: Array.from({ length: n + 1 }, (_, i): [number, number] => i ? [u[0] + ((sinker.x - u[0]) * (i - 1)) / (n - 1), u[1] + ((sinker.y - u[1]) * (i - 1)) / (n - 1)] : a), len: Math.hypot(sinker.x - a[0], sinker.y - a[1]), sink: 10 };
      if (!da) return;
      j.phase = 'belegen'; j.t = 0;
    }
    c.status = 'belegt die Muringleine am Bug';
    if ((j.t += dt) < 1.5) return;
    l.wet = null;
    this.makeFast(l, sinker, false, 2.5);
    l.busy = false; c.job = null;
    this.events.push('Muringleine am Bug ✓ – jetzt dichtholen');
  }

  private updateCrew(c: CrewMember, dt: number) {
    this.ufer = this.uferFuer(c);
    this.bewegeCrew(c, dt);
    this.pruefeHakt(c, dt);
    this.ufer = null;
  }
  private bewegeCrew(c: CrewMember, dt: number) {
    const j = c.job;
    if (!j) { c.status = c.aboard ? 'an Bord, frei' : 'an Land, frei'; return; }
    if (j.kind === 'kiosk') {
      c.status = j.phase === 'einholen' ? 'kommt mit dem Essen zurück' : 'holt etwas zu essen';
      j.t += dt;
      const lang = j.weg.slice(1).reduce((s, [x, y], i) => s + Math.hypot(x - j.weg[i][0], y - j.weg[i][1]), 0), weit = Math.min(Math.max(1, lang - 2), KIOSK_LAUF * KIOSK_SICHT);
      if (j.phase === 'warten') { c.fort = true; if (j.t < KIOSK_TRESEN) return; j.phase = 'einholen'; c.fort = false; }
      j.s += (j.phase === 'gehen' ? 1 : -1) * KIOSK_LAUF * dt;
      if (j.phase === 'gehen' && j.s >= weit) { j.s = weit; j.phase = 'warten'; j.t = 0; }
      let rest = Math.max(0, j.s), i = 0;
      for (; i < j.weg.length - 2; i++) { const l = Math.hypot(j.weg[i + 1][0] - j.weg[i][0], j.weg[i + 1][1] - j.weg[i][1]); if (rest <= l) break; rest -= l; }
      const [a, b] = [j.weg[i], j.weg[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      c.wx = a[0] + ((b[0] - a[0]) * rest) / l; c.wy = a[1] + ((b[1] - a[1]) * rest) / l;
      if (j.phase === 'einholen' && j.s <= 0) { c.job = null; c.weg = undefined; }
      return;
    }
    const L = this.p.loa;
    if (j.kind === 'fest') {
      const l = this.lines[j.line];
      const [cx] = this.cleat(l);
      if (l.def.id === 'muring') { this.muringJob(c, l, j, dt); return; }
      if (j.phase === 'gehen') {
        this.seiteWaehlen(l);
        c.status = `geht zur Klampe (${l.def.label})`;
        if (this.walkDeck(c, cx, l.side, dt)) j.phase = 'warten';
        return;
      }
      const [cwx, cwy] = this.toWorld(...this.cleat(l));
      if (j.phase === 'warten') {
        // 1) Dalben in Lasso-Reichweite?
        //    bzw. Boje in Reichweite des Bootshakens?
        // vorgegeben: Dalben/Boje → Lasso bzw. Haken; Klampe/Poller → an Land bringen
        const fixed = l.target;
        // Boje (Bootshaken) immer; Dalben nur vom Ende des Boots, das vom Steg weg zeigt
        const cand = fixed ? (isFromBoat(fixed) ? fixed : null) : this.pickAnchor(l, true);
        const pile = cand && !fixed && cand.kind === 'dalbe' && !(this.woran() === 'dalben' || (this.anDalben ?? this.pileEnd(l))) ? null : cand;
        const buoy = !!pile && amHaken(pile), wo = pile?.kind === 'buegel' ? 'Ausleger' : 'Boje';
        const reach = buoy ? HOOK_REACH : LASSO_REACH;
        // auf den Dalben warten, solange er näher ist als das Land (z. B. beim Einlaufen in die Box)
        const landGap = fixed ? Infinity : this.nearestLand(cwx, cwy).d;
        const dPile = pile ? Math.hypot(pile.x - cwx, pile.y - cwy) : Infinity;
        if (pile && (fixed || dPile <= (buoy ? 15 : Math.max(LASSO_REACH * 2.2, landGap)))) {
          const d = dPile;
          const v = this.pointSpeed(...this.cleat(l));
          const what = buoy ? `mit dem Bootshaken: ${wo}` : 'mit dem Lasso: Dalben';
          // Der Dalben steht nicht an der Klampe, aber weiter vorn oder achtern nah an der Bordwand: mit der Leine dorthin
          // gehen und sie da überlegen. Sie läuft außen an der Bordwand zurück zu ihrer Klampe.
          // längsseits an die Pfähle, ohne markierten Platz: nicht im Vorbeigleiten über den ersten werfen
          if (!buoy && !fixed && !this.platz && this.woran() === 'dalben' && (v > 0.5 || Math.abs(Math.sin(this.endlage().psi - this.sim.psi)) > 0.35)) {
            c.status = `${l.def.label}: bereit für die Dalben – ${v > 0.5 ? `zu viel Fahrt (${fmt(v / KN)} kn)` : 'erst parallel zu den Pfählen'}`;
            this.hakt(c, v > 0.5 ? 'fahrt' : 'abstand', v > 0.5 ? `Bei ${fmt(v / KN)} kn kriege ich keine Leine über den Dalben. Langsamer!` : 'So schräg komme ich an die Dalben nicht heran. Leg das Boot erst parallel.');
            if (Math.abs(c.x - cx) > 0.05) this.walkDeck(c, cx, l.side, dt);
            return;
          }
          const zuSchnell = (kn: number) => this.hakt(c, 'fahrt', `Bei ${fmt(kn / KN)} kn erwische ich ${pile.kind === 'boje' ? 'die Boje' : pile.kind === 'buegel' ? 'den Ausleger' : 'den Dalben'} nicht. Langsamer!`);
          const an = d > reach && pile.kind !== 'boje' ? this.bordwandNah(pile, l.side) : null;
          if (an && an.d <= reach) {
            const da = this.walkDeck(c, an.x, l.side, dt) || Math.abs(c.x - an.x) < 0.5;
            const fahrt = this.pointSpeed(an.x, l.side * this.halfBeamAt(an.x));
            if (!da) c.status = `${l.def.label}: geht mit der Leine zum ${pile.kind === 'buegel' ? 'Ausleger' : 'Dalben'} (${an.x < cx ? 'nach achtern' : 'nach vorn'})`;
            else if (fahrt > (buoy ? HOOK_SPEED : LASSO_SPEED)) { c.status = `wartet ${what.split(':')[0]}: zu viel Fahrt (${fmt(fahrt / KN)} kn)`; zuSchnell(fahrt); }
            else { j.anchor = pile; j.phase = 'lasso'; j.t = 0; }
            return;
          }
          if (d > reach && Math.abs(c.x - cx) > 0.05) this.walkDeck(c, cx, l.side, dt); // Dalben außer Reichweite: zurück zur Klampe
          if (d > reach) { c.status = `wartet ${what} ${fmt(d)} m entfernt (wirft ab ${fmt(reach, 0)} m)`; if (d < 8) this.hakt(c, 'abstand', `Bis ${pile.kind === 'boje' ? 'zur Boje' : pile.kind === 'buegel' ? 'zum Ausleger' : 'zum Dalben'} sind es ${fmt(d)} m, ich reiche nur ${fmt(reach, 0)} m weit.`); return; }
          if (v > (buoy ? HOOK_SPEED : LASSO_SPEED)) { c.status = `wartet ${what.split(':')[0]}: zu viel Fahrt (${fmt(v / KN)} kn)`; zuSchnell(v); return; }
          j.anchor = pile; j.phase = 'lasso'; j.t = 0;
          return;
        }
        // 2) jemand an Land, der die Leine annehmen kann?
        //    Sie geht auf dem Kai/Steg zum Festpunkt, dann wird geworfen.
        const shore = this.crew.find((m) => !m.aboard && !m.job && Math.hypot(m.wx - cwx, m.wy - cwy) <= SHORE_HELP);
        if (shore) {
          const a = fixed ?? this.pickAnchor(l, false);
          if (a && Math.hypot(a.x - cwx, a.y - cwy) <= THROW_REACH) {
            j.anchor = a; j.phase = 'werfen'; j.t = 0;
            shore.job = { kind: 'belegen', line: l.def.id, phase: 'anLand', t: 0, anchor: a };
            return;
          }
        }
        // 3) selbst übersteigen – mit der Leine in der Hand dort, wo die Bordwand dem Land am nächsten ist
        //    (am Bug und Heck ist der Rumpf schmal; man steigt meist mittschiffs über)
        const best = this.landSide(l.side);
        const other = this.landSide((-l.side) as 1 | -1);
        // falsche Seite: an der anderen Bordwand könnte man jetzt übersteigen, an dieser nicht
        if (!fixed && (l.def.side !== 0 || l.fix) && best.gap > STEP_GAP + 0.8 && other.gap < STEP_GAP + 0.3 && !pile && this.woran() !== 'dalben' && this.woran() !== 'box' && !this.stepCheck(cx, l.side).ok) {
          // Im Vorbeifahren an einem Kai auf der anderen Seite bleibt es beim Auftrag: erst melden, wenn das Boot dort liegt
          if (this.pointSpeed(0, 0) > 0.1) j.t = 0;
          j.t += dt;
          if (j.t < 3) { c.status = `${l.def.label}: bereit`; return; }
          const otherLine = LINE_DEFS.find((d) => d.cleat === l.def.cleat && d.side === -l.side);
          const land = `Das Land liegt an ${l.side > 0 ? 'Steuerbord' : 'Backbord'}`, nimm = `die ${otherLine?.label ?? (l.fix ? `${l.def.label} dort` : 'andere Leine')}`;
          this.scheitert(c, `${l.def.label}: ${land} – nimm ${nimm}`, `${land}. Nimm ${nimm}!`);
          c.job = null; l.busy = false;
          return;
        }
        // noch frei im Becken: an der Klampe bereit bleiben, nicht hin und her laufen
        if (best.gap > 2.5 && !this.stepCheck(cx, l.side).ok) {
          if (Math.abs(c.x - cx) > 0.05) { this.walkDeck(c, cx, l.side, dt); }
          if (best.gap < 6) this.hakt(c, 'abstand', `Ich komme mit der ${l.def.label} nicht an Land, es fehlen noch ${fmt(best.gap)} m.`);
          const near = this.h.points.find((pt) => pt.kind === 'boje' && Math.hypot(pt.x - cwx, pt.y - cwy) < 15);
          // Pfähle neben dem Boot, aber keine Aufgabe dazu: Die Crew weiß nicht, ob sie dort festmachen soll
          const pfahl = !fixed && !pile && !this.woran() && this.pickAnchor(l, true);
          c.status = pfahl && pfahl.kind === 'dalbe' && Math.hypot(pfahl.x - cwx, pfahl.y - cwy) < 6 && this.pointSpeed(0, 0) < 0.3 ? `${l.def.label}: An die Dalben? Dann den blauen Ring dort antippen` : near ? `wartet mit dem Bootshaken: Boje ${fmt(Math.hypot(near.x - cwx, near.y - cwy))} m entfernt`
            : `${l.def.label}: bereit – ${pile ? `Dalben ${fmt(dPile, 0)} m, ` : ''}${fixed ? `${fixed.kind === 'poller' ? 'Poller' : 'Klampe'} ${fmt(Math.hypot(fixed.x - cwx, fixed.y - cwy), 0)} m, ` : ''}Land ${fmt(best.gap, 0)} m`;
          if (c.status.includes('An die Dalben?')) this.hakt(c, 'frage', `Soll die ${l.def.label} an die Dalben? Dann tipp dort den blauen Ring an.`);
          return;
        }
        const stepX = this.stepCheck(cx, l.side).ok ? cx : best.x;
        if (Math.abs(c.x - stepX) > 0.05) {
          this.walkDeck(c, stepX, l.side, dt);
          c.status = `${l.def.label}: geht mit der Leine zur Landseite`;
          return;
        }
        const chk = this.stepCheck(c.x, l.side);
        // weit weg vom Land, aber eine freie Boje nah am Bug: dafür steht die Crew mit dem Bootshaken bereit
        const boje = !chk.ok ? this.h.points.find((pt) => pt.kind === 'boje' && Math.hypot(pt.x - cwx, pt.y - cwy) < 15) : undefined;
        if (boje) { c.status = `wartet mit dem Bootshaken: Boje ${fmt(Math.hypot(boje.x - cwx, boje.y - cwy))} m entfernt`; return; }
        c.status = `${l.def.label}: ${chk.why || 'steigt über'}`;
        if (chk.art) this.hakt(c, chk.art, chk.sagt!);
        if (chk.ok) { j.phase = 'steigen'; j.t = 0; }
        return;
      }
      j.t += dt;
      if (j.phase === 'lasso' && j.anchor?.kind === 'buegel') {
        // vom Boot aus: Leine mit dem Bootshaken durch den Bügel an der Spitze des Auslegers, zurück an Bord (auf Slip)
        c.status = `zieht die ${l.def.label} durch den Bügel am Ausleger`;
        const nah = this.bordwandNah(j.anchor, l.side);
        if (!nah || nah.d > HOOK_REACH + 0.6) { j.phase = 'warten'; this.scheitert(c, `${c.name}: Ausleger verloren – zu weit weg`, 'Der Ausleger ist mir entwischt, wir sind zu weit weg!'); return; }
        if (j.t > 3) {
          this.makeFast(l, j.anchor, true, 0.3);
          l.busy = false; c.job = null;
          this.events.push(`${l.def.label} am Ausleger ✓`);
        }
        return;
      }
      if (j.phase === 'lasso' && j.anchor?.kind === 'boje') {
        c.status = `pickt die Boje auf, ${l.def.label} durch den Ring`;
        // währenddessen darf das Boot nicht wegtreiben
        if (Math.hypot(j.anchor.x - cwx, j.anchor.y - cwy) > HOOK_REACH + 0.6) {
          j.phase = 'warten'; this.scheitert(c, `${c.name}: Boje verloren – zu weit weg`, 'Die Boje ist mir entwischt, wir sind zu weit weg!'); return;
        }
        if (j.t > 4) {
          this.makeFast(l, j.anchor, true, 1.5); // Leine auf Slip durch den Ring, etwa 1,5 m Lose
          l.busy = false; c.job = null;
          this.events.push(`${l.def.label} an der Boje ✓`);
        }
        return;
      }
      if (j.phase === 'lasso') {
        c.status = `legt die ${l.def.label} über den Dalben`;
        if (j.t > 3) {
          this.makeFast(l, j.anchor!, true, 0.5);
          l.running = true; // läuft aus, bis „belegen“
          l.busy = false; c.job = null;
          this.events.push(`${l.def.label} über den Dalben ✓ – läuft aus bis „belegen“`);
        }
        return;
      }
      if (j.phase === 'werfen') {
        const helper = this.crew.find((m) => m.job?.kind === 'belegen' && m.job.line === l.def.id);
        if (helper?.job?.phase === 'anLand') { c.status = `wartet, bis ${helper.name} am Festpunkt ist`; j.t = 0; return; }
        c.status = `wirft die ${l.def.label} an Land`;
        if (j.t > 2) {
          c.job = null; // Rest übernimmt die Crew an Land
          const shore = this.crew.find((m) => m.job?.kind === 'belegen' && m.job.line === l.def.id);
          if (shore && shore.job) shore.job.phase = 'gehen';
        }
        return;
      }
      if (j.phase === 'steigen') {
        c.status = 'steigt über';
        if (j.t > 1.2) {
          // während des Übersteigens kann das Boot weggetrieben sein
          const chk = this.stepCheck(c.x, l.side);
          if (!chk.ok && chk.why.includes('bis zum Land')) { j.phase = 'warten'; this.scheitert(c, `${c.name}: zu weit zum Übersteigen`, 'Zu weit, da springe ich nicht!'); return; }
          this.goAshore(c, chk.land);
          j.phase = 'anLand'; j.t = 0;
          j.anchor = l.target ?? this.zuFuss(l, c);
          if (!j.anchor) { c.job = null; l.busy = false; this.scheitert(c, `${l.def.label}: kein Festpunkt in Reichweite`, `Hier ist nichts, woran ich die ${l.def.label} festmachen kann.`); }
        }
        return;
      }
      if (j.phase === 'anLand') {
        const a = j.anchor!;
        c.status = `geht zum ${a.kind === 'poller' ? 'Poller' : a.boot ? 'Nachbarboot' : 'Steg'} (${l.def.label})`;
        // Das Boot läuft noch: zweimal je Sekunde nachsehen, ob ein anderer Festpunkt deutlich besser passt
        if (!l.target && Math.floor(j.t * 2) !== Math.floor((j.t - dt) * 2)) { const b = this.pickAnchor(l, false); if (b && b !== a && this.landweg(c.wx, c.wy, b.x, b.y)) j.anchor = b; }
        if (this.walkLand(c, a.x, a.y, dt)) { j.phase = 'belegen'; j.t = 0; }
        return;
      }
      if (j.phase === 'belegen') {
        c.status = `belegt die ${l.def.label}`;
        const [bx, by] = this.toWorld(...this.cleat(l));
        if (Math.hypot(j.anchor!.x - bx, j.anchor!.y - by) > MAX_LINE) { c.status = `${l.def.label} reicht nicht bis hier (${fmt(MAX_LINE, 0)} m) – wartet`; j.t = 0; this.hakt(c, 'reicht', `Die ${l.def.label} reicht nicht bis hierher. Komm näher heran!`); return; }
        if (j.t > 2.5) { this.belegtAnLand(l, j.anchor!); c.job = null; }
        return;
      }
      return;
    }
    if (j.kind === 'belegen') {
      const l = this.lines[j.line];
      if (j.phase === 'anLand') {
        c.status = `kommt, um die ${l.def.label} anzunehmen`;
        if (this.walkLand(c, j.anchor.x, j.anchor.y, dt, RUN_LAND)) j.phase = 'warten';
        return;
      }
      if (j.phase === 'warten') {
        c.status = j.skipper ? `fängt die ${l.def.label}, die der Skipper zuwirft` : `nimmt die ${l.def.label} an`;
        if (j.skipper && (j.t += dt) > 2.5) { j.phase = 'gehen'; this.events.push(`Skipper wirft die ${l.def.label} an Land`); }
        return;
      }
      if (j.phase === 'gehen') {
        c.status = `bringt die ${l.def.label} zum ${j.anchor.kind === 'poller' ? 'Poller' : 'Steg'}`;
        if (this.walkLand(c, j.anchor.x, j.anchor.y, dt)) { j.phase = 'belegen'; j.t = 0; }
        return;
      }
      j.t += dt;
      c.status = `belegt die ${l.def.label}`;
      if (j.t > 2.5) { this.belegtAnLand(l, j.anchor); c.job = null; }
      return;
    }
    if (j.kind === 'los') {
      const l = this.lines[j.line];
      if (!l.att) { l.busy = false; c.job = null; return; }
      if (j.phase === 'gehen') {
        if (c.aboard) {
          c.status = `geht zur ${l.def.label}`;
          if (this.walkDeck(c, l.att.bx, l.side, dt)) { j.phase = 'loesen'; j.t = 0; }
        } else {
          c.status = `geht zum Festpunkt (${l.def.label})`;
          if (this.walkLand(c, l.att.ax, l.att.ay, dt)) { j.phase = 'loesen'; j.t = 0; }
        }
        return;
      }
      j.t += dt;
      c.status = c.aboard ? `holt die ${l.def.label} ein` : `wirft die ${l.def.label} los`;
      // Anker auf: Kette einholen, bis der Anker ausbricht (geht nur, wenn das Boot nicht zu stark zieht)
      if (l.def.id === 'anker') {
        c.status = l.att.tension > HAUL_MAX ? 'Anker auf: Kette steht steif – langsam voraus zum Anker' : `Anker auf: holt die Kette ein (${fmt(l.att.length, 0)} m)`;
        if (l.att.tension <= HAUL_MAX) l.att.length -= 0.35 * dt; else this.hakt(c, 'zug', 'Ich kriege die Kette nicht herein, sie steht steif. Fahr langsam auf den Anker zu!');
        if (l.att.length <= this.depth + 0.6) { l.att = null; l.anchor = null; l.running = false; l.busy = false; c.job = null; this.dragging = false; this.events.push('Anker ist aus dem Grund ✓'); }
        return;
      }
      if (j.t > 2) {
        if (l.def.id === 'muring') {
          // Muringleine los: Sie sinkt langsam zum Grundgewicht – bis dahin Vorsicht mit der Schraube
          this.toWater(l, Math.min(MAX_LINE, this.pathLength(l.att)));
          l.wet!.sink = 10;
          l.busy = false; c.job = null;
          this.events.push('Muringleine los – sie sinkt, ein paar Sekunden noch nicht einkuppeln');
        } else if (c.aboard) {
          // auf Slip: die Leine rauscht um den Festpunkt und wird eingeholt – solange treibt ihr Ende im Wasser
          const len = l.att.b2 ? this.pathLength(l.att) / 2 : 1;
          this.toWater(l, len);
          c.job = { kind: 'einholen', line: l.def.id, phase: 'einholen', t: 0 };
          this.events.push(`${l.def.label} los – wird eingeholt`);
        } else {
          // an Land losgeworfen: Die Leine fällt ins Wasser, bis jemand an Bord sie einholt
          const len = Math.min(MAX_LINE, this.pathLength(l.att) + 1);
          this.toWater(l, len);
          l.busy = false; c.job = null;
          this.events.push(`${l.def.label} los – liegt im Wasser, bis sie jemand an Bord einholt`);
        }
      }
      return;
    }
    if (j.kind === 'umlegen') {
      const l = this.lines[j.line];
      if (!l.att) { l.busy = false; c.job = null; return; }
      if (j.phase === 'gehen') {
        c.status = `geht zum Festpunkt der ${l.def.label}`;
        if (this.walkLand(c, l.att.ax, l.att.ay, dt)) { j.phase = 'loesen'; j.t = 0; }
        return;
      }
      if (j.phase === 'loesen') {
        c.status = `nimmt die ${l.def.label} vom ${l.anchor?.kind === 'klampe' ? 'Klampe' : 'Poller'}`;
        if ((j.t += dt) > 1.5) { j.phase = 'anLand'; l.anchor = { x: c.wx, y: c.wy, z: 1.2, kind: 'poller' }; }
        return;
      }
      if (j.phase === 'anLand') {
        // die Leine in der Hand: Festpunkt wandert mit, Lose wird nicht weniger
        c.status = `trägt die ${l.def.label} zum neuen Festpunkt`;
        const done = this.walkLand(c, j.anchor.x, j.anchor.y, dt);
        l.att.ax = c.wx; l.att.ay = c.wy;
        if (l.anchor) { l.anchor.x = c.wx; l.anchor.y = c.wy; }
        l.att.length = Math.max(l.att.length, this.pathLength(l.att) + 0.2);
        if (l.att.length > this.maxLen(l)) { c.status = `${l.def.label} reicht nicht weiter`; this.hakt(c, 'reicht', `Weiter reicht die ${l.def.label} nicht. Komm näher heran oder nimm einen Festpunkt dichter am Boot.`); return; }
        if (done) { j.phase = 'belegen'; j.t = 0; }
        return;
      }
      c.status = `belegt die ${l.def.label} neu`;
      if ((j.t += dt) > 2) {
        const len = l.att.length;
        this.makeFast(l, j.anchor, false, 0);
        l.att!.length = Math.max(len, this.pathLength(l.att!) + 0.2);
        l.busy = false; c.job = null;
        this.events.push(`${l.def.label} umgelegt ✓ – jetzt dichtholen`);
      }
      return;
    }
    if (j.kind === 'einholen') {
      const l = this.lines[j.line];
      if (!l.wet || l.fouled) { l.busy = false; c.job = null; return; }
      if (!c.aboard) { l.busy = false; c.job = null; return; }
      if (j.phase === 'gehen') {
        c.status = `geht zur ${l.def.label} im Wasser`;
        if (this.walkDeck(c, this.cleat(l)[0], l.side, dt)) j.phase = 'einholen';
        return;
      }
      l.wet.len -= TAKE_IN * dt;
      c.status = `holt die ${l.def.label} ein – noch ${fmt(Math.max(0, l.wet.len))} m im Wasser`;
      if (l.wet.len <= 0.3) { l.wet = null; l.busy = false; c.job = null; this.events.push(`${l.def.label} an Bord ✓`); }
      return;
    }
    if (j.kind === 'anLand') {
      if (j.phase === 'gehen') {
        const ls = this.landSide();
        c.status = 'geht zur Landseite';
        if (this.walkDeck(c, ls.x, ls.side, dt)) j.phase = 'warten';
        return;
      }
      const chk = this.stepCheck(c.x, c.side);
      if (j.phase === 'warten') {
        c.status = chk.why || 'steigt über';
        if (chk.art) this.hakt(c, chk.art, chk.sagt!);
        if (chk.ok) { j.phase = 'steigen'; j.t = 0; }
        else if (chk.why.includes('bis zum Land')) {
          // vielleicht ist eine andere Stelle an Deck näher
          const ls = this.landSide();
          if (Math.abs(ls.x - c.x) > 0.5 || ls.side !== c.side) j.phase = 'gehen';
        }
        return;
      }
      j.t += dt;
      c.status = 'steigt über';
      if (j.t > 1.2) {
        if (!chk.ok && chk.why.includes('bis zum Land')) { j.phase = 'warten'; return; }
        this.goAshore(c, chk.land); c.job = null; this.events.push(`${c.name} ist an Land`);
      }
      return;
    }
    if (j.kind === 'anBord') {
      // Stelle der Bordwand, an der man übersteigen kann: dicht am Land (meist mittschiffs), davon die nächste
      let best = { x: 0, side: -1 as 1 | -1, d: Infinity, wx: 0, wy: 0 }, bestScore = Infinity;
      for (const side of [1, -1] as const) for (let x = -0.4 * L; x <= 0.45 * L; x += 0.5) {
        const [wx, wy] = this.toWorld(x, side * this.halfBeamAt(x));
        const gap = this.nearestLand(wx, wy).d;
        const score = Math.max(0, gap - 0.5) * 20 + Math.hypot(wx - c.wx, wy - c.wy) * 0.1;
        if (score < bestScore) { bestScore = score; best = { x, side, d: Math.hypot(wx - c.wx, wy - c.wy), wx, wy }; }
      }
      // liegt das Boot mit dem Heck zum Steg (Muring), steigt man über den Spiegel, mit dem Bug am Fels über den Bugkorb
      if (this.nearestLand(best.wx, best.wy).d > STEP_GAP) {
        for (const e of [-1, 1]) {
          const [wx, wy] = this.toWorld((e * L) / 2, 0);
          if (this.nearestLand(wx, wy).d <= STEP_GAP) { best = { x: e * 0.45 * L, side: best.side, d: Math.hypot(wx - c.wx, wy - c.wy), wx, wy }; break; }
        }
      }
      if (j.phase === 'gehen' || j.phase === 'warten') {
        const n = this.nearestLand(best.wx, best.wy);
        const reached = this.walkLand(c, n.x, n.y, dt);
        const v = this.pointSpeed(best.x, best.side * this.halfBeamAt(best.x));
        if (!reached) { c.status = 'geht zum Boot'; return; }
        if (n.d > STEP_GAP) {
          // zu weit zum Übersteigen: an einer an Land belegten Leine in der Nähe das Boot heranholen
          const pull = Object.values(this.lines)
            .filter((l) => l.att && l.anchor && !isFromBoat(l.anchor) && Math.hypot(l.att.ax - c.wx, l.att.ay - c.wy) < 10)
            .sort((a, b2) => Math.hypot(a.att!.ax - c.wx, a.att!.ay - c.wy) - Math.hypot(b2.att!.ax - c.wx, b2.att!.ay - c.wy))[0];
          if (pull) { this.haul(pull.def.id, -1, dt, c.name); c.status = `holt das Boot an der ${pull.def.label} heran (${fmt(n.d)} m)`; return; }
          c.status = `wartet an Land: Boot ${fmt(n.d)} m weg`; this.hakt(c, 'abstand', `Ich komme nicht an Bord, das Boot ist ${fmt(n.d)} m weg.`); return;
        }
        if (v > STEP_SPEED) { c.status = `wartet an Land: Boot zu schnell (${fmt(v / KN)} kn)`; this.hakt(c, 'fahrt', `Bei ${fmt(v / KN)} kn komme ich nicht an Bord. Halt an!`); return; }
        j.phase = 'steigen'; j.t = 0;
        return;
      }
      j.t += dt;
      c.status = 'steigt an Bord';
      if (j.t > 1.2) {
        if (this.nearestLand(best.wx, best.wy).d > STEP_GAP + 0.3) { j.phase = 'warten'; return; }
        c.aboard = true; c.x = best.x; c.side = best.side; c.job = null;
        this.events.push(`${c.name} ist an Bord`);
      }
    }
  }
}

/** Dalben und Bojen erreicht man vom Boot aus (Lasso, Bootshaken) */
function isFromBoat(pt: ShorePoint) { return pt.kind === 'dalbe' || amHaken(pt); }
/** wird mit dem Bootshaken aufgenommen: Mooringboje oder Bügel am Ausleger */
function amHaken(pt: ShorePoint) { return pt.kind === 'boje' || pt.kind === 'buegel'; }

/** Abstand eines Punkts zu einem geschlossenen Polygon (0 innen) und nächster Randpunkt */
function polyDist(o: Obstacle, px: number, py: number): { d: number; x: number; y: number } {
  const pts = o.pts, n = pts.length;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  let best = { d: Infinity, x: px, y: py };
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n];
    const ex = bx - ax, ey = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey || 1)));
    const cx = ax + t * ex, cy = ay + t * ey;
    const d = Math.hypot(px - cx, py - cy);
    if (d < best.d) best = { d, x: cx, y: cy };
  }
  if (inside) best.d = 0;
  return best;
}

/** Aufgabe erfüllt, was die Leinen angeht? */
export function linesDone(m: Mooring, task: Task): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  for (const group of task.needLines ?? []) {
    if (!group.some((id) => m.isFast(id))) missing.push(group.map((id) => m.lines[id].def.label).join(' oder '));
  }
  return { ok: missing.length === 0, missing };
}

function segCross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): number | null {
  // Schnittparameter t auf AB, falls AB die Strecke CD schneidet
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den;
  const u = ((cx - ax) * ry - (cy - ay) * rx) / den;
  return t > 0 && t < 1 && u >= 0 && u <= 1 ? t : null;
}
