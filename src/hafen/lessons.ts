import type { Schleuse, SchleusenId } from './schleuse';
import type { SchalterId } from '../ui/schalter';
import { drehzahlText } from '../model/drehzahl';
import type { BoatPreset } from '../model/types';
import type { ManeuverParams, ManeuverState } from '../physics/maneuver';
import { initialState, KN } from '../physics/maneuver';
import type { Mooring } from './crew';
import { linesDone } from './crew';
import { ENTRANCE_Y, MED_X, QUAY_Y, STEG_X, TURN_PILE, UEBUNG_MOLE, type Harbor, type LineId, type TaskId } from './harbor';
import type { Steering } from '../view/helmView';
import type { Traffic, TrafficSetup } from './traffic';
import type { WellenAn } from '../physics/seegang';

// Lektionen für den Hafen: Jede stellt eine Lage her (Position, Wind, Leinen, Crew) und führt
// in Schritten durch ein Manöver. Jeder Schritt prüft laufend, ob er erreicht ist.

export interface LessonApi {
  sim: ManeuverState;
  boat: BoatPreset;
  p: ManeuverParams;
  harbor: Harbor;
  mooring: Mooring;
  steering: Steering;
  /** aufsummierte Kursänderung seit Beginn (rad, + = nach Backbord) */
  turned: number;
  /** Fahrt über Grund (m/s) */
  sog: number;
  /** Sekunden seit Beginn */
  t: number;
  /** wahrer Windwinkel (°), positiv = Wind von Steuerbord */
  twa: number;
  /** Schoten (null = Crew trimmt) und gesetzte Segel */
  sheets: { head: number | null; main: number | null; mizzen: number | null };
  up: { head: boolean; main: boolean; mizzen: boolean };
  /** Halsen seit Beginn: kontrolliert bzw. Patenthalse */
  gybes: { clean: number; crash: number };
  /** Gashebel (−1 … 1) */
  throttle: number;
  /** Fock wird back gehalten (Taste C bzw. „Fock back“) */
  jibBack: boolean;
  /** Mensch über Bord (nur in diesen Lektionen) */
  mob: MobApi | null;
  /** Leinen im Wasser, Leinen in der Schraube seit Beginn, Motor steht */
  wet: number;
  fouls: number;
  engineDead: boolean;
  /** Reihenfolge, in der die Leinen zum ersten Mal fest waren */
  order: LineId[];
  /** Gegenverkehr (nur in dieser Lektion) */
  traffic: Traffic | null;
  /** Schleuse (nur in dieser Lektion) */
  schleuse: Schleuse | null;
  /** Gieren, Wellen und Fahrt je Schritt bisher */
  lauf: Laufwerte[];
  /** Handlampe bei Nacht: an, und der Ort (m), auf den sie zeigt */
  lampe: { an: boolean; ort: [number, number] };
}

/** größte Drehrate (°/s), höchste Welle am Boot (m über oder unter Ruhe) und mittlere Fahrt (kn) in einem Schritt */
export interface Laufwerte { gier: number; hub: number; kn: number; n: number }
export function merkeLauf(lauf: Laufwerte[], schritt: number, s: ManeuverState, wellen: WellenAn | undefined) {
  const w = (lauf[schritt] ??= { gier: 0, hub: 0, kn: 0, n: 0 });
  w.gier = Math.max(w.gier, (Math.abs(s.r) * 180) / Math.PI);
  w.hub = Math.max(w.hub, Math.abs(wellen?.(s.x, s.y, 0).h ?? 0));
  w.kn += (s.u / KN - w.kn) / ++w.n;
}

export interface MobApi {
  /** schon im Wasser */
  inWater: boolean;
  /** Sekunden im Wasser */
  since: number;
  /** Rettungsring: nicht geworfen, bei der Person, zu kurz */
  ring: 'none' | 'ok' | 'short';
  /** Lage zum Boot: längs (m, + = vor der Mitte), Abstand zur Bordwand (m, < 0 = unter dem Rumpf), Seite (+1 = Bb) */
  bx: number; gap: number; side: 1 | -1;
  /** Abstand zur Bootsmitte und zur Schraube (m) */
  dist: number; propDist: number;
  /** Lage im Wasser (Welt, m) */
  x: number; y: number;
  /** Seite, an der sie ins Wasser fiel (+1 = Bb) */
  fell: 1 | -1;
}

export interface LessonZone { x: number; y: number; l: number; w: number; psi: number }

export interface LessonSetup {
  /** spielt in der Übungsschleuse oder am Übungssteg statt im Übungshafen */
  hafen?: Exclude<SchleusenId, 'schleuse'> | 'schleuse' | 'schwimmsteg';
  /** Windstärke (kn) mit Doppelruder, wenn sie von `wind` abweicht */
  windDoppelruder?: number;
  task: TaskId;
  /** eigene Startlage statt der Aufgabe (sonst Start der Aufgabe) */
  start?: (h: Harbor, b: BoatPreset) => ManeuverState;
  /** Gashebel zu Beginn (z. B. bei Fahrt) */
  throttle?: number;
  wind: { kn: number; fromDeg: number; gust?: number };
  crew?: number;
  zone?: (h: Harbor, b: BoatPreset) => LessonZone | null;
  /** mit gesetzten Segeln (Schoten bei der Crew) */
  sails?: boolean;
  /** Mensch über Bord: nach at Sekunden fällt Carla vom Heck, nach Seite side (+1 = Bb) */
  mob?: { at: number; side: 1 | -1 };
  /** Strom (kn, setzt nach °) */
  current?: { kn: number; toDeg: number };
  /** Wassertiefe ohne Tiefenkarte (m, Modell) */
  depth?: number;
  /** ein anderes Boot kommt entgegen */
  traffic?: TrafficSetup;
  /** Seegang vor dem Hafen: Höhe Hs (m), läuft nach (°) */
  see?: { hoehe: number; nachDeg: number };
  /** bei Nacht */
  nacht?: boolean;
  /** Leinen, die zu Beginn fest sind (an Land belegt, nicht auf Slip) */
  fixed?: { id: LineId; side: 1 | -1; slip?: boolean; /** am nächsten Poller: sehr kurz */ kurz?: boolean }[];
}

/** Entscheidungsfrage vor dem Manöver: eine Antwort ist richtig, jede hat eine Begründung */
export interface LessonAsk { q: string; options: { text: string; ok: boolean; why: string }[] }

export interface LessonStep {
  text: (a: LessonApi) => string;
  check: (a: LessonApi) => boolean;
  /** so lange muss die Bedingung erfüllt sein (s) */
  hold?: number;
  /** Frage statt Fahraufgabe: Der Schritt ist geschafft, sobald die richtige Antwort gewählt ist */
  ask?: LessonAsk;
  /** mit Beginn dieses Schritts fährt ein anderes Boot los (ersetzt das bisherige) */
  traffic?: TrafficSetup;
}

/** Schritt mit Frage (check bleibt aus: das Hafenkino schaltet weiter, wenn die Antwort stimmt) */
const ask = (q: string, options: LessonAsk['options']): LessonStep => ({ text: () => q, check: () => false, ask: { q, options } });

export const LESSON_TAGS = ['Grundlagen', 'Ablegen', 'Anlegen', 'Leinenarbeit', 'Planen', 'Besondere Lagen', 'Segeln', 'Mensch über Bord'] as const;
export type LessonTag = (typeof LESSON_TAGS)[number];

export interface HarborLesson {
  id: string;
  title: string;
  tag: LessonTag;
  /** worum es geht, ein kurzer Satz für die Auswahl */
  kurz: string;
  intro: (a: LessonApi) => string;
  setup: LessonSetup;
  steps: LessonStep[];
  /** Abbruchbedingung: gibt den Grund zurück */
  fail?: (a: LessonApi) => string | null;
  outro: string | ((a: LessonApi) => string);
  /** lebt vom Schraubenstrahl auf dem Ruder: mit Doppelruder nicht zu schaffen */
  strahl?: boolean;
  /** Messwerte für die Nachbesprechung */
  werte?: (a: LessonApi) => string;
  /** nur zu sehen, solange dieser Schalter an ist (docs/schalter.md) */
  schalter?: SchalterId;
}

/** Warum die Lektion mit diesem Boot nicht geht; null = sie geht */
export function gehtNicht(l: HarborLesson, b: BoatPreset): string | null {
  if (l.setup.sails && b.motor) return 'Nur mit einem Segelboot';
  if (l.id === 'radeffekt' && b.hull.saildrive) return 'Nicht mit Saildrive: Der Radeffekt ist kaum zu spüren';
  if (l.strahl && b.hull.doppelruder) return 'Nicht mit Doppelruder: Der Schraubenstrahl trifft die Ruder nicht';
  return null;
}
/** Wind der Lektion (kn); mit Doppelruder und kleiner Maschine manchmal weniger */
export const lektionsWind = (l: HarborLesson, b: BoatPreset) => (b.hull.doppelruder ? l.setup.windDoppelruder : undefined) ?? l.setup.wind.kn;

// ── Hilfen ─────────────────────────────────────────────────────────────
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Drehsinn: +1 rechtsgängig (achteraus Heck nach Bb) */
const hand = (a: LessonApi) => a.p.hand;
const walkSide = (a: LessonApi) => (hand(a) > 0 ? 'Backbord' : 'Steuerbord');
const otherSide = (a: LessonApi) => (hand(a) > 0 ? 'Steuerbord' : 'Backbord');
const fast = (a: LessonApi, id: LineId) => a.mooring.isFast(id);
/** Weltpunkt eines Bootspunkts */
function pt(a: LessonApi, bx: number, by = 0): [number, number] {
  const c = Math.cos(a.sim.psi), s = Math.sin(a.sim.psi);
  return [a.sim.x + bx * c - by * s, a.sim.y + bx * s + by * c];
}
/** Ruder in Richtung „side“ legen – bei Pinne und Rad unterschiedlich formuliert */
function rudderTo(a: LessonApi, side: 'Steuerbord' | 'Backbord') {
  if (a.steering === 'rad') return `Rad nach ${side}`;
  return `Pinne nach ${side === 'Steuerbord' ? 'Backbord' : 'Steuerbord'} (Ruder nach ${side})`;
}
/** Abstand des Rumpfs (nächster Umrisspunkt) zur Kaikante */
function quayGap(a: LessonApi): number {
  let g = Infinity;
  for (const [bx, by] of a.p.outline) g = Math.min(g, QUAY_Y - pt(a, bx, by)[1]);
  return g;
}
const basin = () => initialState(0, -25, Math.PI / 2);
const rad = (d: number) => (d * Math.PI) / 180;
/** Windrichtung der Bojen-Lektion (aus Nord: in Lee der Boje liegt das freie Becken für den Anlauf) */
export const BOJE_WIND = 0;
function buoyDist(a: LessonApi) {
  const bz = a.harbor.buoys.find((x) => x.free);
  if (!bz) return Infinity;
  const [bx, by] = pt(a, a.p.loa / 2);
  return Math.hypot(bz.x - bx, bz.y - by);
}
/** Name des Boots, an dem man im Päckchen festmacht (liegt dem Päckchenplatz am nächsten) */
function raftHost(a: LessonApi) {
  const z = a.harbor.tasks.paeckchen.zone;
  if (!z || !a.harbor.neighbors.length) return 'einem Nachbarn';
  const n = a.harbor.neighbors.reduce((m, x) => (Math.hypot(x.x - z.x, x.y - z.y) < Math.hypot(m.x - z.x, m.y - z.y) ? x : m));
  return `der ${n.boat.name}`;
}
/** Rumpfumriss in der Welt; Abstand des Rumpfs zur näheren Kammermauer (m) */
const rumpf = (a: LessonApi) => a.p.outline.map(([bx, by]) => pt(a, bx, by));
const mauerAbstand = (a: LessonApi) => a.schleuse!.k.w / 2 - Math.max(...rumpf(a).map(([x, y]) => Math.abs(a.schleuse!.lage(x, y)[1])));
const noLines = (a: LessonApi) => !Object.values(a.mooring.lines).some((l) => l.att);
/** Start neben der Kai-Lücke: dx längs (Bootslängen, + = Ost), off vom Liegeplatz ins Becken (m), Kurs (° nach Nord), Fahrt (kn) */
function alongside(dx: number, off: number, deg: number, kn: number) {
  return (h: Harbor, b: BoatPreset): ManeuverState => {
    const z = h.tasks.laengsseits.zone!;
    const s = initialState(z.x + dx * b.hull.loa, z.y - off, rad(deg));
    s.u = kn * KN; s.throttle = 0.12;
    return s;
  };
}
/** Abstand des Hecks (Spiegel) zur Kaikante */
function sternGap(a: LessonApi) {
  const sx = Math.min(...a.p.outline.map((o) => o[0]));
  return Math.min(...a.p.outline.filter((o) => o[0] < sx + 0.4).map(([bx, by]) => QUAY_Y - pt(a, bx, by)[1]));
}
/** Gasse im Westbecken (zwischen Westmole und den Dalben der Boxen) */
const LANE_X = -48;
/** Verholen: um so viele Meter nach vorn, Start knapp östlich des Stegs */
const VERHOL = 4;
const verholX = (b: BoatPreset) => STEG_X + 2.2 + 0.8 + b.hull.loa / 2;
/** Motorboot, das im freien Fahren Schwell macht: hin und zurück schnell. Nur von Westen her reicht der Anlauf, damit Wellen an der
 *  Lücke am Kai ankommen. Wellenhöhe 0,6 m in 20 m Abstand: kräftig, Modell (ADR 0027) */
const SCHWELL_HIN: TrafficSetup = { boat: 'motorkreuzer34', from: [57, -6], psi: Math.PI, kn: 10, dodge: 0, over: 1, run: 114, welle: { hoehe: 0.6, kaiY: QUAY_Y } };
export const SCHWELL_PENDEL: [TrafficSetup, TrafficSetup] = [SCHWELL_HIN, { ...SCHWELL_HIN, from: [-57, -6], psi: 0 }];

// ── Einfahrt bei Seegang ───────────────────────────────────────────────
/** Ansteuerung: auf der Mittellinie der Einfahrt, von hier an gerade hinein */
const ANSTEUERUNG: LessonZone = { x: 0, y: -125, l: 70, w: 10, psi: Math.PI / 2 };
/** ab hier (kn) Hinweis „zu langsam“: Um 5 kn schwankt die Fahrt in den Wellen etwa 1 kn, bei 3 kn giert das Boot deutlich
 *  stärker (scripts/einfahrt-versuch.ts, Modell) */
const EINLAUF_KN = 3.5;
/** Abweichung vom Einlaufkurs Nord (rad, + = Bug nach Backbord) */
const kursAb = (a: LessonApi) => wrap(a.sim.psi - Math.PI / 2);
/** Das Heck liegt hinter der Innenkante der Mole */
const hinterDerMole = (a: LessonApi) => a.sim.y - a.p.loa / 2 > UEBUNG_MOLE.innen;
/** Rumpf an einem Molenkopf oder an der Außenseite der Südmole */
function anDerMole(a: LessonApi): boolean {
  const { aussen, innen, einfahrt: [l, r] } = UEBUNG_MOLE;
  return a.p.outline.some(([bx, by]) => { const [x, y] = pt(a, bx, by); return y > aussen - 0.1 && y < innen + 0.1 && (x < l + 0.1 || x > r - 0.1); });
}
const komma = (n: number) => n.toFixed(1).replace('.', ',');

/** Handlampe auf einen Punkt: wie weit daneben (°, + = Ziel liegt links vom Licht) und wie weit weg (m) */
function lampeZu(a: LessonApi, x: number, y: number): { ab: number; d: number } {
  const [lx, ly] = pt(a, a.p.loa * 0.3), [ox, oy] = a.lampe.ort;
  return { ab: (wrap(Math.atan2(y - ly, x - lx) - Math.atan2(oy - ly, ox - lx)) * 180) / Math.PI, d: Math.hypot(x - lx, y - ly) };
}
const LAMPE_WEIT = 50;
const dalbenImLicht = (a: LessonApi) => { const l = lampeZu(a, TURN_PILE.x, TURN_PILE.y); return a.lampe.an && Math.abs(l.ab) < 5 && l.d < LAMPE_WEIT; };
/** Rat beim Suchen des Dalbens */
function lampenRat(a: LessonApi): string {
  if (!a.lampe.an) return 'Schalte die Handlampe ein (Knopf „Handlampe“ oder Y).';
  const l = lampeZu(a, TURN_PILE.x, TURN_PILE.y);
  if (l.d >= LAMPE_WEIT) return `Er ist noch ${Math.round(l.d)} m weg, so weit reicht die Lampe nicht. Langsam näher heran.`;
  return Math.abs(l.ab) < 5 ? 'Da ist er. Licht kurz darauf halten.' : `Weiter nach ${l.ab > 0 ? 'links' : 'rechts'} leuchten.`;
}

/** Ankerplatz vor dem Hafen */
const ANCHOR_ZONE: LessonZone = { x: 0, y: -135, l: 8, w: 8, psi: Math.PI / 2 };
function anchorStart(_h: Harbor, b: BoatPreset) {
  const s = initialState(ANCHOR_ZONE.x, ANCHOR_ZONE.y - 40 - b.hull.loa, Math.PI / 2);
  s.u = 2 * KN; s.throttle = 0.3;
  return s;
}

// ── Segeln: freies Wasser südlich des Übungshafens, Wind aus Nord ─────────────
const SEA_Y = -150;
/** Start mit Fahrt: Kurs so, dass der wahre Wind (aus Nord) unter twa einfällt (+ = von Stb) */
function sailing(twa: number, kn: number, x = -60, y = SEA_Y) {
  return (_h: Harbor, b: BoatPreset) => {
    const s = initialState(x, y, Math.PI / 2 + rad(twa));
    s.u = Math.min(kn, 0.75 * 2.43 * Math.sqrt(b.hull.lwl)) * KN;
    return s;
  };
}
const absTwa = (a: LessonApi) => Math.abs(a.twa);
/** zwei Ruder neben dem Schraubenstrahl */
const zweiRuder = (a: LessonApi) => !!a.boat.hull.doppelruder;
const longKeel = (a: LessonApi) => a.boat.hull.keel === 'langkiel';
const tackSide = (a: LessonApi) => (a.twa >= 0 ? 'Steuerbord' : 'Backbord');
/** Ruder so, dass der Bug zum Wind (anluven) bzw. vom Wind weg (abfallen) geht */
function rudderLuff(a: LessonApi, luff: boolean) {
  // Wind von Stb: Anluven = Bug nach Stb
  const toStb = (a.twa >= 0) === luff;
  return rudderTo(a, toStb ? 'Steuerbord' : 'Backbord');
}
/** Bugpunkt im Feld (Quadrat um die Mitte) */
function bowIn(a: LessonApi, z: LessonZone) {
  const [bx, by] = pt(a, a.p.loa / 2);
  return Math.abs(bx - z.x) < z.l / 2 && Math.abs(by - z.y) < z.w / 2;
}
/** Ziel des Aufschießers: gut drei Bootslängen in Luv der Startlinie (so weit schießt ein Boot etwa auf) */
const shootZone = (b: BoatPreset): LessonZone => {
  const l = Math.max(8, b.hull.loa);
  return { x: 10, y: SEA_Y + 3.2 * b.hull.loa, l, w: l, psi: Math.PI / 2 };
};

// ── Mensch über Bord ───────────────────────────────────────────────────
const MOB_FALL = 4;
const sideName = (side: number) => (side > 0 ? 'Backbord' : 'Steuerbord');
/** Rettungsring geworfen (oder es ist schon zu spät dafür) */
const ringStep = (extra: (a: LessonApi) => string): LessonStep => ({
  text: (a) => !a.mob?.inWater
    ? 'Du bist draußen unterwegs, Carla steht achtern. Gleich ruft jemand …'
    : `„Mensch über Bord!“ – Carla ist an ${sideName(a.mob.fell)} ins Wasser gefallen. Sofort: laut rufen und den Rettungsring werfen (🛟 in der Lektion oder Taste X). Ben hält Ausguck und zeigt ständig auf sie. ${extra(a)}`,
  check: (a) => !!a.mob && a.mob.ring !== 'none',
});
/** Seite, an der Carla liegen soll: egal, Lee oder Luv */
type PickSide = 'any' | 'lee' | 'luv';
/** Seite der Person (+1 = Bb) ist Lee bzw. Luv? Steht der Bug im Wind, zählt beides. */
function onSide(a: LessonApi, want: PickSide) {
  if (want === 'any' || !a.mob || Math.abs(a.twa) < 15) return true;
  // Wind von Stb (twa > 0) → Lee ist Bb (+1)
  const lee = a.twa > 0 ? 1 : -1;
  return want === 'lee' ? a.mob.side === lee : a.mob.side === -lee;
}
/** Carla liegt neben dem Boot, das Boot steht (bzw. treibt langsam), die Schraube steht */
function pickedUp(a: LessonApi, maxKn = 0.5, side: PickSide = 'any') {
  const m = a.mob;
  if (!m || !m.inWater || m.gap <= -0.2 || m.gap >= 2 || Math.abs(m.bx) >= a.p.loa / 2 - 0.4 || a.sog >= maxKn * KN || Math.abs(a.throttle) >= 0.05) return false;
  return onSide(a, side);
}
const pickupText = (sails: boolean, side: 'any' | 'lee' | 'luv' = 'any') => (a: LessonApi) => `${sails ? 'Aufschießen' : 'Langsam heranfahren und rechtzeitig auskuppeln'}: Carla soll neben dem Boot liegen, etwa auf Höhe ${a.p.loa > 9 ? 'der Wanten oder des Cockpits' : 'des Cockpits'}, und das Boot steht (unter 0,5 kn). ${side === 'luv' ? 'Hier an der Luvseite.' : side === 'lee' ? 'Sie muss an der Leeseite liegen.' : 'Am besten liegt sie in Lee – dann treibt das Boot zu ihr hin, nicht über sie hinweg.'}`;
function mobFail(sails: boolean) {
  return (a: LessonApi): string | null => {
    const m = a.mob;
    if (!m?.inWater) return null;
    if (m.gap < -0.1 && a.sog > 0.8 * KN) return 'Carla ist unter den Rumpf geraten – überfahren. Langsamer anlaufen und so, dass sie neben dem Boot bleibt.';
    if (m.since > 1.5 && m.propDist < 2.5 && Math.abs(a.throttle) > 0.05) return 'Die Schraube dreht, und Carla ist direkt daneben! In der Nähe einer Person im Wasser immer auskuppeln.';
    if (sails && Math.abs(a.throttle) > 0.05) return 'Diese Lektion ist unter Segeln – ohne Motor. (In echt: Motor gern, aber erst prüfen, dass keine Leine im Wasser hängt.)';
    if (a.gybes.crash > 0) return 'Patenthalse! In der Hektik passiert das schnell – vor der Halse das Groß dichtholen (lassen).';
    return null;
  };
}
/** Start mit Fahrt auf Kurs twa (wie sailing), unter Motor ohne Segel */
function motoring(kn: number) {
  return (_h: Harbor, b: BoatPreset) => {
    const s = initialState(-60, SEA_Y, 0);
    s.u = Math.min(kn, 0.8 * 2.43 * Math.sqrt(b.hull.lwl)) * KN;
    return s;
  };
}

/** Längsseits bei ablandigem Wind (auch nach dem Manöverplan) */
const ABLANDIG_STEPS: LessonStep[] = [
  {
    text: () => 'Lauf die Lücke langsam (≤ 1,5 kn) mit etwa 30° zum Kai an und schick schon jetzt jemanden zur Vorspring („ausbringen“ bei Vorspring).',
    check: (a) => quayGap(a) < 2.5 && a.sog < 0.8,
  },
  { text: () => 'Vorspring fest: Die Crew steigt vorn über, sobald die Bordwand höchstens 1 m vom Kai entfernt ist.', check: (a) => fast(a, 'vorspring') },
  {
    text: (a) => {
      const l = a.mooring.lines, side = (l.vorspring2.att ? l.vorspring2 : l.vorspring).side > 0 ? 'Steuerbord' : 'Backbord';
      return `In die Vorspring eindampfen: langsam voraus, Ruder vom Kai weg (${rudderTo(a, side)}). Das Heck kommt an den Kai.`;
    },
    check: (a) => fast(a, 'vorspring') && Math.abs(Math.sin(a.sim.psi)) < 0.14 && quayGap(a) < 0.6,
    hold: 1,
  },
  { text: () => 'Vor- und Achterleine fest, dann auskuppeln.', check: (a) => linesDone(a.mooring, a.harbor.tasks.laengsseits).ok && Math.abs(a.sim.throttle) < 0.04 },
];

/**
 * Schleusen mit kräftigem Strom (Schalter „schleuse-strom“): aufwärts kommt der Füllstrom von vorn, abwärts läuft das Wasser nach achtern
 * zum Untertor hinaus. Stärke wie in Schleuse.stromStark, ein Modell. Schritte wie in „schleuse“, damit eine Vorführung für alle reicht.
 */
function schleusenUebung(id: string, hafen: 'schleuse' | 'schleuse-ab-1' | 'schleuse-auf-3', title: string, kurz: string): HarborLesson {
  const ab = hafen !== 'schleuse-auf-3', hub = hafen === 'schleuse-ab-1' ? 1 : hafen === 'schleuse' ? 2.5 : 3, viel = hub > 2, vz = ab ? -1 : 1;
  const m = `${komma(hub)} m`, von = ab ? 'von achtern' : 'von vorn';
  return {
    id, title, tag: 'Besondere Lagen', kurz, schalter: 'schleuse-strom',
    intro: () => `Diese Schleuse bringt dich ${m} ${ab ? 'hinunter' : 'hinauf'}. ${ab ? 'Beim Leeren läuft das Wasser zum Untertor hinaus, der Strom kommt also von achtern.' : 'Beim Füllen schießt das Wasser durch die Schütze im Obertor herein, der Strom kommt von vorn.'} ${viel ? 'Bei so viel Hub ist er kräftig, nahe am Tor über 1 m/s.' : 'Bei einem Meter Hub ist er mäßig.'} Stärke und Zeiten sind ein Modell.`,
    setup: { task: 'laengsseits', hafen, crew: 2, wind: { kn: 5, fromDeg: 250, gust: 0.1 }, start: () => initialState(2, vz * -58, (vz * Math.PI) / 2), throttle: 0 },
    steps: [
      ask(`Wohin legst du dich in der Kammer, wenn es ${ab ? 'abwärts' : 'aufwärts'} geht?`, [
        ab
          ? { text: 'Nicht zu dicht ans Untertor, am Drempel ist Abstand nötig', ok: true, why: 'Richtig. Beim Leeren zieht der Strom zum Untertor. Unter dem Obertor liegt der Drempel, auf dem das Heck aufsetzen kann: Abstand halten zu beiden Toren.' }
          : { text: 'Weg vom Obertor, eher hinten in der Kammer', ok: true, why: 'Richtig. Am Obertor schießt das Wasser aus den Schützen und wirbelt. Weiter hinten ist es ruhiger.' },
        { text: 'Ganz vorn ans Tor, dann bin ich zuerst draußen', ok: false, why: ab ? 'Am Untertor zieht der Strom am stärksten, und du drückst gegen das Tor.' : 'Direkt am Obertor ist der Füllstrom am stärksten und wirft das Boot herum.' },
        { text: 'Egal, der Strom ist überall gleich', ok: false, why: 'Am Tor, an dem das Wasser ein- oder ausläuft, ist er am stärksten und wirbelt.' },
      ]),
      {
        text: (a) => `Es ist Grün. Lauf langsam in die Kammer und mach rechts mit Vor- und Achterleine Stb fest, beide auf Slip.${a.sog > 2.3 * KN && Math.abs(a.sim.y) < 45 ? ` ${komma(a.sog / KN)} kn sind zu schnell.` : ''} Maschine auf neutral.`,
        check: (a) => (fast(a, 'vor-stb') || fast(a, 'vor-bb')) && (fast(a, 'achter-stb') || fast(a, 'achter-bb')) && a.schleuse!.drin(rumpf(a)) && a.sog < 0.3 * KN,
      },
      ask(`Der Strom kommt gleich ${von}. Welche Leine hält dagegen?`, [
        { text: ab ? 'Die Vorleine' : 'Die Achterleine', ok: false, why: ab ? 'Von achtern drückt der Strom das Boot nach vorn, dagegen hält die Achterleine.' : 'Von vorn drückt der Strom das Boot nach achtern, dagegen hält die Vorleine.' },
        { text: ab ? 'Die Achterleine' : 'Die Vorleine', ok: true, why: `Richtig. ${ab ? 'Fier sie trotzdem laufend mit, sonst hängst du dich beim Sinken auf.' : 'Hol sie laufend dicht, das Boot steigt und sie wird lose.'}` },
        { text: 'Keine, die Maschine hält', ok: false, why: 'In der Kammer bleibt die Maschine auf neutral. Das Schraubenwasser träfe die anderen Boote.' },
      ]),
      {
        text: (a) => {
          const s = a.schleuse!, z = mauerAbstand(a), rest = ab ? s.stand : s.k.hub - s.stand;
          return `${a.mooring.allAboard() ? '' : 'Crew zurück an Bord. '}${ab ? 'Fier die Leinen laufend, aber nicht zu viel' : 'Hol die Leinen dicht, sobald sie lose werden'}, und bleib an der Mauer.${s.phase === 'wasser' ? ` Noch ${komma(Math.max(0, rest))} m.` : ''}${z > 1.2 ? ` Du bist ${komma(z)} m von der Mauer weg.` : ''}`;
        },
        check: (a) => a.schleuse!.phase === 'offen' && a.schleuse!.seite === (ab ? 'unten' : 'oben'),
      },
      { text: (a) => a.mooring.allAboard() ? 'Grün, das Tor ist offen. Leinen los, einholen und langsam hinausfahren.' : 'Grün, das Tor ist offen. Hol erst die Crew an Bord.', check: (a) => vz * a.sim.y - a.p.loa / 2 > a.schleuse!.k.l / 2 + 6 },
    ],
    fail: (a) => (a.schleuse!.phase === 'wasser' && a.schleuse!.drin(rumpf(a)) && mauerAbstand(a) > 3.2 ? 'Das Boot treibt frei in der Kammer. Die Leinen besser bedienen.' : null),
    outro: `${ab ? 'Abwärts kommt der Strom von achtern: Achterleine führt, fieren nicht vergessen.' : 'Aufwärts kommt der Strom von vorn: Vorleine führt, laufend dichtholen.'} Je größer der Hub, desto kräftiger der Strom, am stärksten zu Beginn und nahe dem Tor, durch das das Wasser läuft. Die Werte sind ein Modell.`,
  };
}

export const HARBOR_LESSONS: HarborLesson[] = [
  {
    id: 'radeffekt',
    title: 'Radeffekt kennenlernen',
    tag: 'Grundlagen',
    kurz: 'Wohin der Propeller das Heck beim Rückwärtsfahren zieht',
    intro: (a) => `Ein Propeller schiebt nicht nur, er dreht auch: Achteraus zieht er das Heck seitlich weg. Bei ${a.boat.name} (${hand(a) > 0 ? 'rechtsgängig' : 'linksgängig'}) läuft das Heck nach ${walkSide(a)} aus. Kein Wind, das Boot steht im Becken.`,
    setup: { task: 'frei', wind: { kn: 0, fromDeg: 270, gust: 0 }, start: basin },
    steps: [
      {
        text: (a) => `Ruder mittschiffs, Gashebel halb zurück (↓). Beobachte das Heck: Es läuft nach ${walkSide(a)} aus, der Bug dreht nach ${otherSide(a)}.`,
        check: (a) => a.sim.throttle < -0.25 && -a.turned * hand(a) > (10 * Math.PI) / 180,
      },
      {
        text: (a) => `Jetzt ${rudderTo(a, otherSide(a) as 'Steuerbord' | 'Backbord')} und mehr Fahrt achteraus aufnehmen (Hebel weiter zurück). Ab etwa 1,5 kn Fahrt durchs Wasser greift das Ruder und das Heck geht nach ${otherSide(a)}.`,
        check: (a) => a.sim.u < -1.4 * KN && a.sim.r * hand(a) > (2 * Math.PI) / 180,
        hold: 1,
      },
      {
        text: () => 'Aufstoppen: Gashebel voraus, bis das Boot steht. Voraus ist der Radeffekt schwach – das Boot läuft fast gerade.',
        check: (a) => a.sog < 0.3 * KN && a.sim.throttle > -0.04, // ausgekuppelt nähert sich der Hebel von hinten nur an null an
        hold: 1,
      },
    ],
    outro: 'Merke: Achteraus ohne Fahrt bestimmt der Radeffekt, wohin das Heck geht – erst mit Fahrt durchs Wasser steuert das Ruder. Beim Anlegen plant man ihn ein: Wer rückwärts aufstoppt, dreht das Heck mit.',
  },
  {
    id: 'aufstoppen',
    title: 'Aufstoppen vor der Linie',
    tag: 'Grundlagen',
    kurz: 'Wie viel Platz das Boot zum Anhalten braucht',
    intro: () => 'Ein Boot hat keine Bremse: Bei gut 3 kn braucht es mit vollem Rückwärtsgang mehrere Meter. Hier läufst du auf eine Linie zu und musst rechtzeitig aufstoppen.',
    setup: {
      task: 'frei', wind: { kn: 0, fromDeg: 270, gust: 0 }, throttle: 0.55,
      start: () => { const s = initialState(0, -55, Math.PI / 2); s.u = 3.2 * KN; s.throttle = 0.55; return s; },
      zone: () => ({ x: 0, y: -13, l: 2, w: 10, psi: Math.PI / 2 }),
    },
    steps: [
      {
        text: () => 'Bring den Bug im grünen Feld zum Stehen – höchstens 2 m vor der Linie (Nordrand des Felds), ohne sie zu überfahren. Nur mit dem Gashebel.',
        check: (a) => { const by = pt(a, a.p.loa / 2)[1]; return by > -14 && by <= -12 && a.sog < 0.08; },
        hold: 1,
      },
    ],
    fail: (a) => (pt(a, a.p.loa / 2)[1] > -12 + 0.05 ? 'Über die Linie gefahren – früher und kräftiger zurück. Neu starten mit „Lektion neu“.' : null),
    outro: 'Beachte, wie der Bug beim Aufstoppen achteraus nach der Radeffekt-Seite auswandert. Faustregel: früh mit halber Kraft zurück statt spät mit voller.',
  },
  {
    id: 'teller',
    title: 'Wenden auf engem Raum',
    tag: 'Grundlagen',
    kurz: 'Mit Gasstößen fast auf der Stelle drehen',
    intro: (a) => `In der Hafengasse ist kein Platz für einen Drehkreis. Mit Gasstößen voraus und zurück dreht das Boot fast auf der Stelle – am besten nach ${otherSide(a)}, denn dahin hilft der Radeffekt achteraus.${zweiRuder(a) ? ' Mit Doppelruder dauert es länger: Der Schraubenstrahl läuft zwischen den Rudern durch, fast nur der Radeffekt dreht.' : a.boat.hull.saildrive ? ' Mit Saildrive ist der Radeffekt schwach: Hier dreht fast nur der Gasstoß voraus.' : ''}`,
    setup: {
      task: 'frei', wind: { kn: 0, fromDeg: 270, gust: 0 }, start: basin,
      zone: (_h, b) => ({ x: 0, y: -25, l: 2 * b.hull.loa, w: 2 * b.hull.loa, psi: 0 }),
    },
    steps: [
      {
        text: (a) => `Dreh das Boot um 180°, ohne dass seine Mitte das Feld um mehr als eine halbe Bootslänge verlässt. ${rudderTo(a, otherSide(a) as 'Steuerbord' | 'Backbord')} lassen. Kurze, kräftige Stöße: voll voraus, bis das Boot knapp ½ kn macht (${zweiRuder(a) ? 'die Ruder wirken erst mit dieser Fahrt' : 'der Schraubenstrahl dreht das Heck'}), dann voll zurück, bis es steht (der Radeffekt dreht weiter) – und wieder von vorn.`,
        check: (a) => Math.abs(a.turned) > (170 * Math.PI) / 180,
      },
    ],
    fail: (a) => (Math.abs(a.sim.x) > a.p.loa / 2 || Math.abs(a.sim.y + 25) > a.p.loa / 2 ? 'Zu weit aus dem Feld gelaufen – kürzere Gasstöße.' : null),
    outro: (a) => (zweiRuder(a) ? 'Mit Doppelruder dreht vor allem der Radeffekt, der Gasstoß voraus fängt nur die Fahrt ab. Schneller geht es mit etwas Fahrt und Platz: Dann drehen zwei Ruder gut.'
      : 'Der Trick: Voraus wirkt das Ruder sofort im Schraubenstrahl, achteraus der Radeffekt. Beide drehen in dieselbe Richtung, die Fahrt hebt sich auf.'),
  },
  {
    id: 'vorspring',
    strahl: true,
    title: 'Eindampfen in die Vorspring',
    tag: 'Ablegen',
    kurz: 'Bei auflandigem Wind zuerst das Heck vom Kai drücken',
    intro: () => 'Auflandiger Wind drückt das Boot an den Kai, vorn und achtern liegen Nachbarn. Einfach losfahren geht nicht. Mit der Vorspring schwenkt das Heck ab, dann geht es rückwärts heraus.',
    setup: { task: 'ablegen', wind: { kn: 12, fromDeg: 180, gust: 0.15 } },
    steps: [
      { text: () => 'Vorleine Stb und Achterleine Stb loswerfen (im Decksplan antippen, dann „los“). Die Springs halten das Boot.', check: (a) => !fast(a, 'vor-stb') && !fast(a, 'achter-stb') },
      { text: () => 'Achterspring los – nur die Vorspring bleibt.', check: (a) => !fast(a, 'achterspring') && fast(a, 'vorspring') },
      {
        text: (a) => `Langsam voraus (≈ ${drehzahlText(a.boat, 0.3)}${a.boat.hull.keel === 'langkiel' ? ', ein Langkiel braucht deutlich mehr – Gas steigern, bis das Heck kommt' : ''}), ${rudderTo(a, 'Steuerbord')} – zum Kai. Das Boot stemmt sich in die Spring, der Bug liegt am Fender, das Heck schwenkt ab. Warte, bis das Boot etwa 30° absteht.`,
        check: (a) => fast(a, 'vorspring') && wrap(Math.PI - a.sim.psi) > (25 * Math.PI) / 180,
      },
      { text: () => 'Auskuppeln, Vorspring loswerfen (auf Slip – geht von Bord), dann rückwärts aus der Lücke.', check: (a) => noLines(a) && quayGap(a) > 4 },
    ],
    outro: 'Die Spring hält den Bug, Schub und Ruder schwenken das Heck – gegen den Wind, den das Boot frei nicht überwinden könnte.',
  },
  {
    id: 'achterspring',
    title: 'Eindampfen in die Achterspring',
    tag: 'Ablegen',
    kurz: 'Zuerst den Bug vom Kai drücken, dann vorwärts raus',
    intro: (a) => (zweiRuder(a) ? 'Auflandiger Wind, vorn und achtern liegen Nachbarn. Mit Doppelruder ist das der Weg vom Kai: Für die Vorspring fehlt der Schraubenstrahl auf dem Ruder, rückwärts in die Achterspring braucht das Boot kein Ruder.'
      : 'Wie vorher, aber diesmal soll der Bug abschwenken, damit du vorwärts aus der Lücke kommst.'),
    setup: { task: 'ablegen', wind: { kn: 10, fromDeg: 180, gust: 0.15 }, windDoppelruder: 7 },
    steps: [
      { text: () => 'Vorleine Stb und Achterleine Stb loswerfen.', check: (a) => !fast(a, 'vor-stb') && !fast(a, 'achter-stb') },
      { text: () => 'Vorspring los – nur die Achterspring bleibt.', check: (a) => !fast(a, 'vorspring') && fast(a, 'achterspring') },
      {
        text: (a) => `Kräftig zurück (⅔ bis Vollgas), Ruder mittschiffs. Das Boot stemmt sich in die Achterspring, das Heck liegt am Fender, der Bug schwenkt ab.${hand(a) > 0 ? ' Der Radeffekt zieht das Heck dabei nach Bb vom Kai weg – er arbeitet hier gegen dich, gib etwas mehr Gas.' : ' Der Radeffekt zieht das Heck nach Stb an den Kai – er hilft hier.'} Warte auf etwa 30°.`,
        check: (a) => fast(a, 'achterspring') && wrap(a.sim.psi - Math.PI) > (25 * Math.PI) / 180,
      },
      { text: () => 'Auskuppeln, Achterspring loswerfen, dann voraus aus der Lücke.', check: (a) => noLines(a) && quayGap(a) > 4 },
    ],
    outro: 'Welche Spring besser passt, hängt vom Radeffekt und vom Platz ab: Zum Rückwärtsausfahren die Vorspring, zum Vorwärtsausfahren die Achterspring.',
  },
  {
    id: 'eindampfen-fehler',
    strahl: true,
    title: 'So nicht: Eindampfen mit falschem Ruder',
    tag: 'Ablegen',
    kurz: 'Was passiert, wenn das Ruder falsch herum liegt',
    intro: () => 'Wie „Eindampfen in die Vorspring“ – aber erst einmal falsch. Liegt das Ruder vom Kai weg, drückt der Schraubenstrahl das Heck an den Kai statt weg; der Bug reibt am Fender, und nichts passiert. Erst mit dem Ruder zum Kai schwenkt das Heck ab.',
    setup: { task: 'ablegen', wind: { kn: 10, fromDeg: 180, gust: 0.1 } },
    steps: [
      { text: () => 'Vor- und Achterleine Stb los, dann die Achterspring – nur die Vorspring bleibt.', check: (a) => !fast(a, 'vor-stb') && !fast(a, 'achter-stb') && !fast(a, 'achterspring') && fast(a, 'vorspring') },
      {
        text: (a) => `So nicht: langsam voraus (≈ ${drehzahlText(a.boat, 0.3)}), aber ${rudderTo(a, 'Backbord')} – vom Kai weg. Beobachte zehn Sekunden: Das Heck bleibt am Kai.`,
        check: (a) => a.sim.throttle > 0.2 && a.sim.rudder > 0.3 && wrap(Math.PI - a.sim.psi) < rad(10),
        hold: 10,
      },
      {
        text: (a) => `Jetzt richtig: ${rudderTo(a, 'Steuerbord')} – zum Kai. Der Schraubenstrahl trifft das Ruder und schiebt das Heck vom Kai weg. Warte auf etwa 30°.`,
        check: (a) => fast(a, 'vorspring') && wrap(Math.PI - a.sim.psi) > rad(25),
      },
      { text: () => 'Auskuppeln, Vorspring los, warten, bis sie an Bord ist, dann rückwärts aus der Lücke.', check: (a) => noLines(a) && a.wet === 0 && quayGap(a) > 4 },
    ],
    fail: (a) => (a.fouls > 0 ? 'Leine in der Schraube – erst einkuppeln, wenn die Spring an Bord ist.' : null),
    outro: 'Merksatz: Beim Eindampfen in die Vorspring zeigt das Ruder zum Kai. Das Ruder lenkt den Schraubenstrahl – und der schiebt das Heck in die andere Richtung.',
  },
  {
    id: 'box-raus',
    title: 'Rückwärts aus der Box bei Seitenwind',
    tag: 'Ablegen',
    kurz: 'Die Luv-Achterleine hält das Heck bis zuletzt',
    intro: () => 'Wind 12 kn quer zur Box. Werfen alle Leinen auf einmal los, treibt das Boot beim Rückwärtsfahren auf den Lee-Nachbarn. Darum bleibt die Luv-Achterleine bis zuletzt: Sie hält das Heck, während das Boot zwischen den Dalben rückwärts läuft.',
    setup: {
      task: 'box', crew: 2, wind: { kn: 12, fromDeg: 180, gust: 0.15 },
      start: (h, b) => { const z = h.tasks.box.zone!; return initialState(z.x, z.y, 0); },
      fixed: [{ id: 'vor-bb', side: 1, slip: true }, { id: 'achter-bb', side: 1, slip: true }, { id: 'achter-stb', side: -1, slip: true }],
    },
    steps: [
      { text: () => 'Vorleine los (auf Slip, die Crew holt sie ein) und die Lee-Achterleine (Bb) los.', check: (a) => !fast(a, 'vor-bb') && !fast(a, 'achter-bb') && fast(a, 'achter-stb') },
      {
        text: (a) => `Langsam zurück (≈ ${drehzahlText(a.boat, 0.3)}). Die Luv-Achterleine (Stb) hält das Heck gegen den Wind – die Crew fiert sie (gedrückt halten „+ fieren“), damit sie nicht bremst.`,
        check: (a) => pt(a, -a.p.loa / 2)[0] < a.harbor.piles[0].x + 0.5,
      },
      { text: () => 'Das Heck ist zwischen den Dalben: jetzt auch die Luv-Achterleine los. Warten, bis sie an Bord ist, dann frei vom Dalben weiter.', check: (a) => noLines(a) && a.wet === 0 && a.sim.x < a.harbor.piles[0].x - a.p.loa / 2 - 2 },
    ],
    fail: (a) => (a.fouls > 0 ? 'Leine in der Schraube! Beim Rückwärtsfahren treibt eine losgeworfene Achterleine direkt unter das Heck.' : null),
    outro: 'Die Luvleine zuletzt – beim Ab- wie beim Anlegen. Und: Achterleinen auf Slip holt die Crew zügig ein, bevor das Boot rückwärts darüberfährt.',
  },
  {
    id: 'ablandig',
    strahl: true,
    title: 'Längsseits bei ablandigem Wind',
    tag: 'Anlegen',
    kurz: 'Der Wind drückt dich weg: erst die Vorspring, dann eindampfen',
    intro: () => 'Der Wind weht vom Kai weg. Sobald das Boot steht, treibt es ab – die Crew kommt nicht mehr an Land. Lösung: steiler anlaufen, die Vorspring zuerst und das Heck mit der Maschine heranholen.',
    setup: { task: 'laengsseits', wind: { kn: 12, fromDeg: 0, gust: 0.15 } },
    steps: ABLANDIG_STEPS,
    outro: 'Mit der Vorspring hält die Maschine das Boot am Kai, so lange du willst – die Crew hat alle Zeit für die übrigen Leinen.',
  },
  {
    id: 'box-seitenwind',
    title: 'Box mit Seitenwind',
    tag: 'Anlegen',
    kurz: 'Erst die Luvleine über den Dalben, dann zum Steg',
    intro: () => 'Wind quer zur Box: Das Boot treibt beim Einfahren nach Lee. Deshalb kommt zuerst die Luv-Achterleine über den Dalben – sie hält das Heck, während du weiter zum Steg fährst.',
    setup: { task: 'box', wind: { kn: 12, fromDeg: 180, gust: 0.15 } },
    steps: [
      {
        text: () => 'Fahr langsam vorwärts in die Box und schick die Crew nach achtern. Luv ist Steuerbord (Wind aus Süd): Achterleine Stb zuerst über den Dalben.',
        check: (a) => fast(a, 'achter-stb'),
      },
      { text: () => 'Dann Achterleine Bb über den Lee-Dalben, langsam weiter bis zum Steg und Vorleine fest.', check: (a) => fast(a, 'achter-bb') && (fast(a, 'vor-bb') || fast(a, 'vor-stb')) },
      { text: () => 'Achterleinen belegen (Knopf „belegen“) und auskuppeln.', check: (a) => !a.mooring.lines['achter-stb'].running && !a.mooring.lines['achter-bb'].running && Math.abs(a.sim.throttle) < 0.04, hold: 1 },
    ],
    outro: 'Luv zuerst: Die Luvleine hält gegen den Wind, die Leeleine ist dann nur noch Formsache.',
  },
  {
    id: 'box-rueckwaerts',
    title: 'Rückwärts in die Box',
    tag: 'Anlegen',
    kurz: 'Heck zum Steg, den Radeffekt einplanen',
    intro: (a) => `Heck zum Steg: bequemer Ein- und Ausstieg, aber rückwärts steuert das Boot erst mit Fahrt. ${a.boat.hull.saildrive ? 'Mit Saildrive ist der Radeffekt kaum zu spüren: Fahr gerade vor der Box an.' : `Der Radeffekt zieht das Heck nach ${walkSide(a)} – plane die Anfahrt so, dass er hilft.`}`,
    setup: {
      task: 'box', wind: { kn: 6, fromDeg: 270, gust: 0.1 },
      // Boot liegt westlich der Dalben gestoppt, Heck zur Box, seitlich versetzt – auf der Seite,
      // von der der Radeffekt das Heck in die Box zieht (rechtsgängig: Heck nach Bb = Süden)
      start: (h, b) => {
        const z = h.tasks.box.zone!; const pileX = h.piles[0].x;
        return initialState(pileX - b.hull.loa / 2 - 9, z.y + (b.hull.propHand === 'links' ? -1 : 1) * (b.hull.saildrive ? 0.3 : 2), Math.PI);
      },
    },
    steps: [
      {
        text: (a) => `Rückwärts in die Box, mit genug Fahrt (≥ 1 kn), damit das Ruder greift. Die Crew legt im Vorbeifahren die Vorleinen über die Dalben. ${a.steering === 'pinne' ? 'Achteraus steuert die Pinne andersherum: Pinne zeigt dahin, wohin das Heck nicht gehen soll.' : 'Achteraus: Rad nach Stb → Heck nach Stb.'}`,
        check: (a) => fast(a, 'vor-bb') && fast(a, 'vor-stb'),
      },
      {
        text: () => 'Heck an den Steg, Achterleine fest, Vorleinen belegen, auskuppeln.',
        check: (a) => (fast(a, 'achter-bb') || fast(a, 'achter-stb')) && !a.mooring.lines['vor-bb'].running && !a.mooring.lines['vor-stb'].running
          && pt(a, -a.p.loa / 2)[0] > STEG_X - 1.6 && Math.abs(a.sim.throttle) < 0.04,
        hold: 1,
      },
    ],
    outro: 'Rückwärts einparken braucht Fahrt fürs Ruder und Gefühl fürs Aufstoppen: Gas voraus stoppt das Boot und dreht dabei kaum.',
  },
  {
    id: 'box-ausleger',
    title: 'Box mit schmalem Ausleger',
    tag: 'Anlegen',
    kurz: 'Eine Leine auf den Ausleger, eindampfen, dann über den Bug',
    intro: () => 'Viele Schwimmstege haben schmale Ausleger statt Dalben. Sie schwimmen auf einem kleinen Körper an der Spitze, wippen und tragen niemanden. Der Wind weht mit 9 kn vom Ausleger weg auf den Nachbarn zu. Eine einzige Leine und die Maschine halten das Boot, bis die übrigen fest sind.',
    setup: { task: 'box', hafen: 'schwimmsteg', crew: 2, wind: { kn: 9, fromDeg: 0, gust: 0.1 },
      // im Westbecken, schon auf die Gasse ausgerichtet: Es geht um den Ausleger, nicht um die Anfahrt
      start: (h, b) => initialState(-59 + b.hull.loa / 2, h.tasks.box.zone!.y, 0) },
    steps: [
      ask('Der Ausleger ist einen halben Meter breit und liegt auf einem Schwimmer. Wie kommt die erste Leine dorthin?', [
        { text: 'Vom Boot aus durch den Bügel an der Spitze', ok: true, why: 'Richtig. Mit dem Bootshaken oder von Hand durch den Bügel und zurück an Bord. So bleibt sie auf Slip, und niemand muss hinüber.' },
        { text: 'Jemand springt hinüber und belegt sie', ok: false, why: 'Der Ausleger taucht weg oder kippt. Viele enden so im Wasser, zwischen Boot und Steg.' },
        { text: 'Gar nicht, erst zum Hauptsteg', ok: false, why: 'Bis jemand vorn übergestiegen ist, hat der Wind das Boot auf den Nachbarn gedrückt.' },
      ]),
      {
        text: (a) => `Fahr langsam in die Box, der Ausleger liegt an Backbord. Schick die Crew mit der Mittelleine Bb klar. Neben dem Bügel darf das Boot höchstens 0,7 kn laufen.${a.sog > 0.7 * KN && pt(a, a.p.loa / 2)[0] > a.harbor.ausleger![0].bis[0] ? ` ${komma(a.sog / KN)} kn sind zu schnell.` : ''}`,
        check: (a) => fast(a, 'mittel-bb'),
      },
      {
        text: () => 'Hol die Mittelleine dicht und dampf mit wenig Gas voraus in sie ein. Ruder weg vom Ausleger, nach Steuerbord: Das hält das Boot parallel. Lass die Maschine laufen.',
        check: (a) => a.sim.throttle > 0.08 && a.sog < 0.2 * KN && Math.abs(Math.sin(a.sim.psi)) < 0.14 && fast(a, 'mittel-bb'), hold: 4,
      },
      { text: (a) => `Das Boot liegt ruhig.${STEG_X - pt(a, a.p.loa / 2)[0] > 1 && fast(a, 'mittel-bb') && !fast(a, 'vor-bb') ? ' Der Bug ist noch zu weit vom Steg: Fier die Mittelleine etwas, dann schiebt die Maschine dich heran.' : ''} Jetzt steigt die Crew über den Bug auf den Hauptsteg und belegt beide Vorleinen. Danach auskuppeln.`, check: (a) => fast(a, 'vor-bb') && fast(a, 'vor-stb') && Math.abs(a.sim.throttle) < 0.04, hold: 1 },
    ],
    outro: 'Eine Leine von der Mittelklampe reicht, solange die Maschine hineindrückt. Danach fehlt noch die Achterleine: Weil der Ausleger kurz ist, läuft sie von achtern nach vorn und wirkt wie eine Achterspring. Ob ein Ausleger trägt, siehst du an der Breite und am Schwimmer. Im Zweifel bleibt die Crew an Bord.',
  },
  {
    id: 'boje',
    title: 'An die Mooringboje',
    tag: 'Anlegen',
    kurz: 'Gegen den Wind anlaufen und am Bug aufnehmen',
    intro: () => 'Eine Boje nimmt man gegen den Wind auf. Dann bremst der Wind das Boot, und es lässt sich fast auf der Stelle halten. Der Bug muss an der Boje stehen. Vom Steuerstand verschwindet sie zuletzt unter dem Bug, deshalb zeigt die Crew vorn die Entfernung an.',
    setup: { task: 'boje', wind: { kn: 10, fromDeg: BOJE_WIND, gust: 0.1 } },
    steps: [
      {
        text: (a) => `Fahr in Lee der roten Boje und dreh auf Gegenwindkurs, bis der Wind genau von vorn kommt.${a.boat.hull.keel === 'langkiel' ? ' Dein Boot dreht weit: Hol im Becken aus und fahr den Bogen mit etwa 3 kn, dann greift das Ruder besser.' : ''} Schick die Crew mit dem Bootshaken nach vorn: „ausbringen“ bei Vorleine Stb.`,
        check: (a) => buoyDist(a) < 22 && Math.abs(wrap(a.sim.psi - rad(90 - BOJE_WIND))) < 0.35,
      },
      {
        text: () => 'Langsam heran. Rechtzeitig auskuppeln oder kurz zurück: Die Boje soll am Bug liegen, wenn das Boot steht. Die Crew pickt sie auf (höchstens 2 m, fast ohne Fahrt) und zieht die Vorleine durch den Ring.',
        check: (a) => fast(a, 'vor-stb') || fast(a, 'vor-bb'),
      },
      {
        text: () => 'Auskuppeln. Das Boot hängt an der Boje und dreht den Bug in den Wind.',
        check: (a) => linesDone(a.mooring, a.harbor.tasks.boje).ok && Math.abs(a.sim.throttle) < 0.04,
        hold: 1,
      },
    ],
    outro: 'Gegen den Wind ist der Wind deine Bremse. Mit Rückenwind schiebt er das Boot über die Boje hinweg, bevor die Crew sie zu fassen bekommt.',
  },
  {
    id: 'paeckchen',
    title: 'Ins Päckchen',
    tag: 'Anlegen',
    kurz: 'An ein anderes Boot anlegen und dort belegen',
    intro: (a) => `Im Päckchen liegst du längsseits an einem anderen Boot, hier an ${raftHost(a)}. Die Crew steigt aufs Nachbarboot über und belegt an dessen Klampen. Weil das Nachbarboot selbst nur an Leinen hängt, braucht es Springs, sonst schiebt sich das Päckchen längs.`,
    setup: { task: 'paeckchen', wind: { kn: 10, fromDeg: 270, gust: 0.1 } },
    steps: [
      {
        text: () => 'Lauf das Nachbarboot langsam (höchstens 1,5 kn) und fast parallel an, Bug in dieselbe Richtung wie bei ihm. Schick die Crew an Vor- und Achterleine Stb.',
        check: (a) => { const z = a.harbor.tasks.paeckchen.zone!; return Math.hypot(a.sim.x - z.x, a.sim.y - z.y) < a.p.loa * 0.8 && a.sog < 0.8; },
      },
      {
        text: () => 'Aufstoppen, wenn du neben dem Nachbarn liegst. Die Crew steigt über und belegt Vor- und Achterleine.',
        check: (a) => (fast(a, 'vor-stb') || fast(a, 'vor-bb')) && (fast(a, 'achter-stb') || fast(a, 'achter-bb')),
      },
      {
        text: () => 'Vorspring dazu, dann auskuppeln.',
        check: (a) => linesDone(a.mooring, a.harbor.tasks.paeckchen).ok && Math.abs(a.sim.throttle) < 0.04,
        hold: 1,
      },
    ],
    outro: 'Wer außen im Päckchen liegt, bringt bei mehr Wind zusätzlich eigene Leinen an Land. Sonst hält das ganze Päckchen nur an den Klampen des Nachbarn.',
  },

  // ── Leinenarbeit ─────────────────────────────────────────────────────
  {
    id: 'mittelklampe',
    strahl: true,
    title: 'Mittelleine zuerst',
    tag: 'Leinenarbeit',
    kurz: 'Eine kurze Leine hält das Boot sofort am Kai',
    intro: () => 'Ablandiger Wind, eine Person an Deck. Die kurze Leine von der Mittelklampe zu einem Poller etwas achteraus hält das Boot sofort: Sie greift nahe dem Drehpunkt an, wirkt wie eine Spring, und mit etwas Gas voraus legt sich das Boot an den Kai. Vor- und Achterleine kommen dann in Ruhe.',
    setup: { task: 'laengsseits', crew: 1, wind: { kn: 10, fromDeg: 0, gust: 0.1 }, start: alongside(-0.95, 4.5, 15, 0.8) },
    steps: [
      {
        text: () => 'Schick die Crew mit der Mittelleine Bb los („ausbringen“) und lauf langsam, leicht schräg an den Kai heran. Sie steigt mittschiffs über, sobald die Bordwand höchstens 1 m vom Kai ist.',
        check: (a) => fast(a, 'mittel-bb'),
      },
      {
        text: (a) => `Eindampfen: langsam voraus (${drehzahlText(a.boat, 0.2, 0.3)}). Die Leine hält, das Boot zieht sich an den Kai. Geht der Bug weg, ${rudderTo(a, 'Backbord')} – zum Kai; geht das Heck weg, Ruder vom Kai weg.`,
        check: (a) => fast(a, 'mittel-bb') && a.sim.throttle > 0.1 && quayGap(a) < 0.6 && Math.abs(Math.sin(a.sim.psi)) < 0.17,
        hold: 3,
      },
      {
        text: () => 'Das Boot liegt. Jetzt Vor- und Achterleine Bb – die Crew ist an Land, du wirfst ihr die Leinen zu. Dann auskuppeln.',
        check: (a) => fast(a, 'vor-bb') && fast(a, 'achter-bb') && Math.abs(a.sim.throttle) < 0.04,
        hold: 1,
      },
    ],
    outro: 'Die Mittelklampe ist die Einhand-Klampe: eine Leine, ein Poller, etwas Gas – und das Boot liegt, auch bei ablandigem Wind. Der Poller sollte etwas achteraus der Klampe liegen, sonst zieht die Leine das Boot nach vorn statt an den Kai.',
  },
  {
    id: 'kraeftedreieck',
    title: 'Kräftedreieck: Bucht Heck–Mitte',
    tag: 'Leinenarbeit',
    kurz: 'Eine Leine und wenig Gas halten das Boot parallel',
    intro: () => 'Eine Leine von der Heckklampe um einen Poller und zurück zur Mittelklampe. Gibst du wenig Gas voraus, ziehen beide Schenkel zum Kai: der achtere hält das Heck, der vordere nimmt den Schub auf. Zusammen mit dem Schub bilden sie ein Kräftedreieck, und das Boot liegt parallel am Kai – ohne dass jemand an Land bleiben muss.',
    setup: { task: 'laengsseits', crew: 1, wind: { kn: 12, fromDeg: 0, gust: 0.1 }, start: alongside(-0.95, 4.5, 15, 0.8) },
    steps: [
      {
        text: () => 'Lauf leicht schräg an den Kai und schick die Crew mit der Bucht los („ausbringen“ bei Bucht Heck–Mitte). Sie legt die Bucht um einen Poller zwischen Heck und Mittelklampe; beide Enden bleiben an Bord.',
        check: (a) => fast(a, 'bucht'),
      },
      {
        text: (a) => `Langsam voraus (${drehzahlText(a.boat, 0.2, 0.35)}). Die Bucht stemmt sich gegen den Schub und zieht das Boot an den Kai. Bug geht weg: ${rudderTo(a, 'Backbord')}; Heck geht weg: Ruder vom Kai weg. Halte das Boot ein paar Sekunden parallel am Kai.`,
        check: (a) => fast(a, 'bucht') && a.sim.throttle > 0.1 && quayGap(a) < 0.6 && Math.abs(Math.sin(a.sim.psi)) < 0.17,
        hold: 3,
      },
      {
        text: () => 'Vor- und Achterleine Bb dazu, dann auskuppeln.',
        check: (a) => fast(a, 'vor-bb') && fast(a, 'achter-bb') && Math.abs(a.sim.throttle) < 0.04,
        hold: 1,
      },
    ],
    outro: 'Liegt der Poller voraus der Mittelklampe, kann die Bucht den Schub voraus nicht halten – das Boot fährt nach vorn. Darum: Poller zwischen Heck und Mitte. Zum Ablegen löst man ein Ende an Bord und holt die Bucht ein (wie eine Leine auf Slip).',
  },
  {
    id: 'slip-ablegen',
    title: 'Ablegen: erst Leinen ein, dann Gang rein',
    tag: 'Leinenarbeit',
    kurz: 'Keine Leine in die Schraube bekommen',
    intro: () => 'Alle Leinen liegen auf Slip und lassen sich von Bord loswerfen. Eine losgeworfene Leine rauscht um den Poller und treibt im Wasser, bis sie eingeholt ist. Wer vorher einkuppelt, riskiert eine Leine in der Schraube – mitten im Hafen ohne Motor.',
    setup: { task: 'ablegen', crew: 2, wind: { kn: 8, fromDeg: 0, gust: 0.1 } },
    steps: [
      { text: () => 'Beide Springs los – die Crew holt sie ein.', check: (a) => !fast(a, 'vorspring') && !fast(a, 'achterspring') },
      { text: () => 'Vor- und Achterleine Stb los. Der ablandige Wind treibt das Boot langsam vom Kai.', check: (a) => noLines(a) },
      { text: () => 'Warte, bis keine Leine mehr im Wasser ist (im Decksplan treibt sie hellblau neben dem Boot). Erst dann einkuppeln.', check: (a) => noLines(a) && a.wet === 0 },
      { text: () => 'Jetzt langsam voraus und frei vom Kai (mehr als 4 m).', check: (a) => quayGap(a) > 4 && a.wet === 0 },
    ],
    fail: (a) => (a.fouls > 0 ? 'Leine in der Schraube! Eingekuppelt, während noch eine Leine im Wasser trieb. Neu starten mit „Lektion neu“.' : null),
    outro: 'Vor dem Einkuppeln ein Blick über die Bordwand: Sind alle Leinen an Bord? Wer allein ist, sagt laut „Leinen an Bord“, bevor er den Hebel anfasst.',
  },
  {
    id: 'verholen',
    title: 'Verholen ohne Motor',
    tag: 'Leinenarbeit',
    kurz: 'Das Boot nur mit Leinen nach vorn ziehen',
    intro: (a) => `Der Hafenmeister will dich ${VERHOL} m weiter vorn haben. Für ein paar Meter wirft man nicht den Motor an: Die Crew trägt die Vorleine an Land nach vorn, an Bord holst du sie dicht und fierst die Achterleine. Kein Wind, die ${a.boat.name} liegt mit Vor- und Achterleine Bb am Kai.`,
    setup: {
      task: 'laengsseits', crew: 2, wind: { kn: 0, fromDeg: 0, gust: 0 },
      start: (h, b) => initialState(verholX(b), QUAY_Y - b.hull.beam / 2 - 0.35, 0),
      fixed: [{ id: 'vor-bb', side: 1 }, { id: 'achter-bb', side: 1 }],
    },
    steps: [
      { text: () => 'Eine Person an Land schicken (Anna oder Ben antippen, dann „an Land“).', check: (a) => a.mooring.crew.some((c) => !c.aboard) },
      {
        text: () => `Vorleine umlegen: Vorleine wählen, dann im Bild den blauen Ring an einem Poller etwa ${VERHOL} m weiter vorn antippen. Die Person an Land trägt sie hin.`,
        check: (a) => { const l = a.mooring.lines['vor-bb']; return !!l.att && !l.busy && l.att.ax > verholX(a.boat) + a.p.loa / 2 + VERHOL - 1; /* der Poller vom Anfang zählt nicht, auch nicht bei kurzen Booten */ },
      },
      {
        text: () => `Achterleine fieren und Vorleine dichtholen (gedrückt halten), bis das Boot ${VERHOL} m weiter vorn liegt.`,
        check: (a) => a.sim.x > verholX(a.boat) + VERHOL - 0.6,
      },
      {
        text: () => 'Achterleine nachholen: umlegen an einen Poller nahe dem Heck, beide Leinen dicht.',
        check: (a) => { const l = a.mooring.lines['achter-bb']; return !!l.att && !l.busy && Math.abs(l.att.ax - (a.sim.x - a.p.loa / 2)) < 3.5 && quayGap(a) < 0.8; },
        hold: 1,
      },
    ],
    fail: (a) => (Math.abs(a.throttle) > 0.05 ? 'Ohne Motor! Verholen geht mit Leinen – der Motor bleibt aus. Neu starten mit „Lektion neu“.' : null),
    outro: 'Verholen spart den Motor und ist bei wenig Wind sicherer als jedes Manöver: Das Boot hängt immer an mindestens einer Leine.',
  },
  {
    id: 'wenden-dalben',
    title: 'Wenden am Dalben mit Leine',
    tag: 'Leinenarbeit',
    kurz: 'An einer Leine drehen, wenn der Platz nicht reicht',
    intro: (a) => `Zu eng für einen Drehkreis (die ${a.boat.name} braucht gut ${Math.round(a.p.loa * 1.2)} m)? Dann dreht man an einer Leine: Die Vorleine auf Slip um einen Dalben, wenig Gas voraus und Ruder zum Dalben – das Boot läuft im Kreis um ihn herum, der Radius ist kaum länger als die Leine.`,
    setup: {
      task: 'frei', crew: 2, wind: { kn: 4, fromDeg: 270, gust: 0.1 }, throttle: 0.2,
      start: (_h, b) => { const s = initialState(TURN_PILE.x + b.hull.beam / 2 + 0.9, TURN_PILE.y - 1.6 * b.hull.loa, Math.PI / 2); s.u = 0.4; s.throttle = 0.2; return s; },
    },
    steps: [
      {
        text: () => 'Langsam am Dalben vorbei, ihn an Backbord. Vorleine Bb wählen und den blauen Ring am Dalben antippen – die Crew legt sie im Vorbeifahren mit dem Lasso über (höchstens 3 m, langsam). Sobald sie läuft: „belegen“.',
        check: (a) => fast(a, 'vor-bb') && !a.mooring.lines['vor-bb'].running,
      },
      {
        text: (a) => `Ruder hart zum Dalben (${rudderTo(a, 'Backbord')}) und wenig Gas voraus (${drehzahlText(a.boat, 0.2, 0.35)}). Das Boot dreht um den Dalben. Weiter bis auf Gegenkurs.`,
        check: (a) => Math.abs(a.turned) > rad(160) && fast(a, 'vor-bb'),
      },
      { text: () => 'Auskuppeln, Vorleine los (auf Slip – die Crew holt sie ein). Erst wenn sie an Bord ist, voraus wegfahren.', check: (a) => noLines(a) && a.wet === 0 && a.sim.u > 0.3 },
    ],
    fail: (a) => (a.fouls > 0 ? 'Leine in der Schraube! Erst einkuppeln, wenn die Leine an Bord ist.' : null),
    outro: 'Die Leine ersetzt den Drehkreis. Kurze Leine, kleiner Kreis – aber genug Abstand, dass das Heck beim Herumschwingen nicht an den Dalben schlägt.',
  },

  // ── Planen ───────────────────────────────────────────────────────────
  {
    id: 'liegeplatz',
    title: 'Liegeplatz wählen',
    tag: 'Planen',
    kurz: 'Vier Plätze, ein Wind: Wo liegst du gut?',
    intro: () => 'Wind 14 kn aus Süd. Du willst über Nacht bleiben, abends an Land und morgen früh bei gleichem Wind wieder los. Frei sind: die Lücke am Kai (Nordseite), eine Box westlich des Stegs (Bug nach Osten), ein Platz im Päckchen und die Mooringboje.',
    setup: { task: 'box', crew: 2, wind: { kn: 14, fromDeg: 180, gust: 0.15 } },
    steps: [
      ask('Wo legst du dich hin?', [
        { text: 'Lücke am Kai', ok: false, why: 'Der Wind drückt dich die ganze Nacht gegen die Mauer (auflandig): Fender scheuern, das Boot ruckt. Und morgen kommst du nur mit Eindampfen in die Spring weg.' },
        { text: 'Box westlich des Stegs', ok: true, why: 'Richtig. Das Boot liegt zwischen Dalben und Steg ruhig, der Steg ist zu Fuß erreichbar. Seitenwind beim Einfahren: Die Luv-Achterleine (Steuerbord) kommt zuerst über den Dalben. Morgen geht es einfach rückwärts heraus.' },
        { text: 'Im Päckchen', ok: false, why: 'Möglich, aber außen hängst du mit am Nachbarn, über dessen Deck du an Land musst – und morgen früh legt er vielleicht vor dir ab.' },
        { text: 'An der Mooringboje', ok: false, why: 'Liegt ruhig im Wind, aber ohne Beiboot kommst du abends nicht an Land.' },
      ]),
      {
        text: () => 'Dann los: langsam vorwärts in die Box, die Crew legt zuerst die Achterleine Stb (Luv) über den Dalben.',
        check: (a) => fast(a, 'achter-stb'),
      },
      { text: () => 'Achterleine Bb über den Lee-Dalben, weiter zum Steg und Vorleine fest.', check: (a) => fast(a, 'achter-bb') && (fast(a, 'vor-bb') || fast(a, 'vor-stb')) },
      { text: () => 'Achterleinen belegen und auskuppeln.', check: (a) => !a.mooring.lines['achter-stb'].running && !a.mooring.lines['achter-bb'].running && Math.abs(a.sim.throttle) < 0.04, hold: 1 },
    ],
    outro: 'Fragen für jeden Liegeplatz: Woher kommt der Wind heute Nacht und morgen? Wie komme ich an Land? Wie komme ich wieder weg? Ist der Platz tief und lang genug?',
  },
  {
    id: 'klarmachen',
    title: 'Fender und Leinen klarmachen',
    tag: 'Planen',
    kurz: 'Was vor dem Einlaufen bereitliegen muss',
    intro: () => 'Vor dem Einlaufen wird klargemacht: Fender raus, Leinen an die Klampen, die Enden aufgeschossen bereit. Wind 8 kn aus Süd drückt das Boot sanft an den Kai (auflandig) – ein leichter Anleger, wenn alles bereit ist.',
    setup: { task: 'laengsseits', crew: 2, wind: { kn: 8, fromDeg: 180, gust: 0.1 }, start: alongside(-1.2, 7, 0, 1.2) },
    steps: [
      ask('Wie hoch hängen die Fender?', [
        { text: 'An der Kaikante', ok: true, why: 'Richtig. Die Fender sollen dort liegen, wo Bordwand und Kaikante sich berühren – bei einer hohen Mauer tiefer, bei einem niedrigen Steg kurz unter dem Deck.' },
        { text: 'Knapp über dem Wasser', ok: false, why: 'Dann rutscht die Bordwand oberhalb der Fender über die Kaikante.' },
        { text: 'An der Reling', ok: false, why: 'Fender an der Reling verbiegen die Relingsstützen. Sie gehören an die Fußreling oder eine Klampe, in der Höhe der Kaikante.' },
      ]),
      ask('Wie liegen die Leinen bereit?', [
        { text: 'An der Klampe belegt, außen um die Reling geführt, Ende aufgeschossen', ok: true, why: 'Richtig. So kann die Crew mit der Leine übersteigen oder sie zuwerfen, ohne dass sie sich irgendwo verfängt.' },
        { text: 'In der Backskiste, bis man am Kai ist', ok: false, why: 'Dann sucht die Crew im entscheidenden Moment – das Boot treibt derweil.' },
        { text: 'Lose an Deck, damit sie schnell zur Hand ist', ok: false, why: 'Lose Leinen an Deck sind Stolperfallen und rutschen über Bord – direkt in die Schraube.' },
      ]),
      {
        text: () => 'Jetzt anlegen: parallel neben die Lücke, aufstoppen – der Wind schiebt das Boot an den Kai. Vor- und Achterleine Bb fest, auskuppeln.',
        check: (a) => fast(a, 'vor-bb') && fast(a, 'achter-bb') && Math.abs(a.sim.throttle) < 0.04,
        hold: 1,
      },
    ],
    outro: 'Bei auflandigem Wind ist Anlegen leicht – nur zu schnell darf man nicht sein: Das Boot treibt quer an den Kai, die Fender müssen den Stoß nehmen.',
  },
  {
    id: 'manoeverplan',
    strahl: true,
    title: 'Manöverplan vor dem Anlegen',
    tag: 'Planen',
    kurz: 'Mit der Crew absprechen, was zuerst kommt',
    intro: () => 'Ablandiger Wind 12 kn, Lücke am Kai. Bevor es losgeht, sagt der Skipper der Crew, was passiert: Fender, welche Leine zuerst, wer wo steht – und was geschieht, wenn es nicht klappt.',
    setup: { task: 'laengsseits', crew: 2, wind: { kn: 12, fromDeg: 0, gust: 0.15 } },
    steps: [
      ask('Fender: auf welche Seite?', [
        { text: 'Backbord', ok: true, why: 'Richtig – der Kai liegt im Norden, du läufst mit Kurs Ost an: Backbord ist die Kaiseite. Höhe: so, dass sie an der Kaikante liegen.' },
        { text: 'Steuerbord', ok: false, why: 'Steuerbord zeigt bei Kurs Ost ins Becken. Fender gehören auf die Seite, die an Land kommt.' },
        { text: 'Beide Seiten', ok: false, why: 'Geht, kostet aber Zeit, und die Fender auf der freien Seite stören beim Ablegen. Plane die Seite.' },
      ]),
      ask('Welche Leine kommt zuerst?', [
        { text: 'Vorspring', ok: true, why: 'Richtig. Bei ablandigem Wind hält die Vorspring das Boot, und mit Gas voraus und Ruder vom Kai weg holt die Maschine das Heck heran.' },
        { text: 'Vorleine', ok: false, why: 'Mit der Vorleine allein treibt das Heck sofort ab, und Gas voraus zieht nur den Bug weiter nach vorn.' },
        { text: 'Achterleine', ok: false, why: 'Dann treibt der Bug ab – der Windangriffspunkt liegt vorn, der Bug fällt zuerst ab.' },
      ]),
      ask('Die Crew kommt nicht an Land, das Boot treibt ab. Was tust du?', [
        { text: 'Abbrechen, frei fahren, neu anlaufen', ok: true, why: 'Richtig. Ein abgebrochener Anlauf ist kein Fehler. Niemand springt, niemand hält das Boot mit Hand oder Fuß ab.' },
        { text: 'Crew springen lassen', ok: false, why: 'Gefährlich: Zwischen Bordwand und Kai wird man eingeklemmt oder fällt ins Wasser.' },
        { text: 'Mit viel Gas an den Kai drücken', ok: false, why: 'Mit Fahrt in die Mauer – das gibt Schäden, und die Crew kann bei Fahrt nicht übersteigen.' },
      ]),
      ...ABLANDIG_STEPS,
    ],
    outro: 'Ein Plan in drei Sätzen reicht: Fender Backbord, Vorspring zuerst – Anna mittschiffs, Ben am Heck; klappt es nicht, fahren wir eine Runde.',
  },
  {
    id: 'leinen-reihenfolge',
    title: 'Reihenfolge der Leinen: Strom von vorn',
    tag: 'Planen',
    kurz: 'Gegen den Strom anlegen, welche Leine zuerst?',
    intro: () => 'Am Kai setzt der Strom mit 0,8 kn nach Westen. Man legt gegen den Strom an: Bug nach Osten, dann ist der Strom die Bremse, und das Boot lässt sich fast auf der Stelle halten.',
    setup: { task: 'laengsseits', crew: 2, wind: { kn: 0, fromDeg: 0, gust: 0 }, current: { kn: 0.8, toDeg: 270 }, start: alongside(-1.35, 6, 10, 0.6) },
    steps: [
      ask('Welche Leine muss zuerst fest sein?', [
        { text: 'Vorleine', ok: true, why: 'Richtig. Der Strom drückt das Boot nach achtern (Westen); die Vorleine zum Poller voraus hält dagegen. Danach ist Zeit für den Rest.' },
        { text: 'Achterleine', ok: false, why: 'Die Achterleine hält das Boot nur gegen Vorausfahrt – den Strom von vorn hält sie nicht, das Boot treibt achteraus.' },
        { text: 'Vorspring', ok: false, why: 'Die Vorspring läuft vom Bug nach achtern und hält gegen Vorausfahrt – gegen den Strom von vorn hilft sie nicht.' },
      ]),
      {
        text: () => 'Langsam gegen den Strom an den Kai (über Grund fast stehen), Crew an die Vorleine Bb („ausbringen“).',
        check: (a) => fast(a, 'vor-bb'),
      },
      { text: () => 'Dann Achterleine Bb, auskuppeln.', check: (a) => fast(a, 'vor-bb') && fast(a, 'achter-bb') && Math.abs(a.sim.throttle) < 0.04, hold: 2 },
    ],
    fail: (a) => (a.order.length && a.order[0] !== 'vor-bb' ? 'Zuerst war nicht die Vorleine fest – gegen den Strom hält nur sie. Neu starten mit „Lektion neu“.' : null),
    outro: 'Grundregel: Zuerst die Leine, die gegen die stärkste Kraft hält – Strom oder Wind. Bei Strom von achtern wäre es die Achterleine.',
  },

  // ── Besondere Lagen ──────────────────────────────────────────────────
  {
    id: 'schleuse',
    title: 'Durch die Schleuse',
    tag: 'Besondere Lagen',
    kurz: 'Bei Grün einlaufen, Leinen bedienen, während das Wasser steigt',
    intro: () => 'Eine Schleuse hebt dich um einen Meter. Du läufst unten ein, machst an der rechten Mauer fest, und das Wasser steigt. Dabei werden die Leinen lose, und das einströmende Wasser schiebt am Boot. Ablauf und Zeiten sind ein Modell, in Wirklichkeit dauert es länger.',
    setup: { task: 'laengsseits', hafen: 'schleuse-auf', crew: 2, wind: { kn: 6, fromDeg: 250, gust: 0.1 }, start: () => initialState(2, -58, Math.PI / 2), throttle: 0 },
    steps: [
      ask('An der Schleuse brennen Rot und Grün zusammen. Was heißt das?', [
        { text: 'Noch warten, gleich wird geöffnet', ok: true, why: 'Richtig. Mach dich bereit, bleib aber noch weg. Erst Grün allein gibt die Einfahrt frei, Rot allein verbietet sie.' },
        { text: 'Einfahrt frei, aber vorsichtig', ok: false, why: 'Frei ist sie erst bei Grün allein. Vielleicht kommen dir noch Boote aus der Kammer entgegen.' },
        { text: 'Die Schleuse ist gestört', ok: false, why: 'Außer Betrieb zeigen zwei rote Lichter übereinander.' },
      ]),
      {
        text: (a) => `Es ist Grün. Lauf mit höchstens 2 kn in die Kammer und mach rechts mit Vor- und Achterleine Stb fest, beide auf Slip.${a.sog > 2.3 * KN && a.sim.y > -45 ? ` ${komma(a.sog / KN)} kn sind zu schnell.` : ''} Maschine auf neutral.`,
        check: (a) => (fast(a, 'vor-stb') || fast(a, 'vor-bb')) && (fast(a, 'achter-stb') || fast(a, 'achter-bb')) && a.schleuse!.drin(rumpf(a)) && a.sog < 0.3 * KN,
      },
      ask('Das Tor geht zu, gleich steigt das Wasser. Was machst du mit den Leinen?', [
        { text: 'In der Hand behalten und laufend dichtholen', ok: true, why: 'Richtig. Mit dem Boot steigt auch die Klampe, und die Leine wird lose. Wer sie laufend dichtholt, bleibt an der Mauer. Beim Schleusen nach unten ist es umgekehrt: Dann musst du fieren.' },
        { text: 'Fest belegen und abwarten', ok: false, why: 'Nach oben werden sie lose, und das Boot treibt in der Kammer. Nach unten ist es gefährlich: Das Boot hängt sich in die Leinen auf, eine Klampe kann ausreißen.' },
        { text: 'Loswerfen, das Boot liegt ja ruhig', ok: false, why: 'Beim Füllen strömt es in der Kammer. Ohne Leinen treibst du gegen Tor oder Nachbarn.' },
      ]),
      {
        text: (a) => {
          const s = a.schleuse!, z = mauerAbstand(a);
          return `${a.mooring.allAboard() ? '' : 'Crew zurück an Bord. '}Hol die Leinen dicht, sobald sie lose werden, und bleib an der Mauer.${s.phase === 'wasser' ? ` Noch ${komma(Math.max(0, s.k.hub - s.stand))} m.` : ''}${z > 1.2 ? ` Du bist ${komma(z)} m von der Mauer weg.` : ''}`;
        },
        check: (a) => a.schleuse!.phase === 'offen' && a.schleuse!.seite === 'oben',
      },
      { text: (a) => a.mooring.allAboard() ? 'Grün, das Obertor ist offen. Leinen los, einholen und langsam hinausfahren.' : 'Grün, das Obertor ist offen. Hol erst die Crew an Bord.', check: (a) => a.sim.y - a.p.loa / 2 > a.schleuse!.k.l / 2 + 6 },
    ],
    fail: (a) => (a.schleuse!.phase !== 'offen' && a.schleuse!.seite === 'unten' && a.schleuse!.drin(rumpf(a)) && mauerAbstand(a) > 3.2 ? 'Das Boot treibt frei in der Kammer. Die Leinen früher dichtholen.' : null),
    outro: 'Vorher gehört dazu: Fender auf beiden Seiten und lange Leinen auf Slip klarmachen. In der Kammer Maschine auf neutral und niemals eine Leine fest belegen. Hinausfahren erst bei Grün und langsam, das Schraubenwasser trifft sonst die Boote hinter dir. In den Niederlanden hängen an vielen Schleusen Wartestege mit dem Schild „Sport“ für Sportboote.',
  },
  schleusenUebung('schleuse-auf-strom', 'schleuse-auf-3', 'Schleuse aufwärts mit viel Hub', 'Drei Meter hinauf, kräftiger Strom von vorn'),
  schleusenUebung('schleuse-ab-strom', 'schleuse', 'Schleuse abwärts', 'Zweieinhalb Meter hinunter, Strom von achtern'),
  schleusenUebung('schleuse-ab-wenig', 'schleuse-ab-1', 'Schleuse abwärts mit wenig Hub', 'Ein Meter hinunter, mäßiger Strom von achtern'),
  {
    id: 'ankern',
    title: 'Ankern',
    tag: 'Besondere Lagen',
    kurz: 'Platz, Kettenlänge und Eingraben des Ankers',
    intro: () => 'Vor dem Hafen, 5 m Wasser, Sandgrund, Wind 12 kn aus Nord. Ein Anker hält durch die Kette: Je flacher sie am Grund ankommt, desto besser greift er. Faustregel: Kettenlänge 3 bis 5 Mal die Wassertiefe.',
    setup: { task: 'frei', crew: 2, wind: { kn: 12, fromDeg: 0, gust: 0.15 }, depth: 5, start: anchorStart, throttle: 0.3, zone: () => ANCHOR_ZONE },
    steps: [
      {
        text: () => 'Gegen den Wind zum Ankerplatz (grünes Feld) und dort aufstoppen, bis das Boot steht.',
        check: (a) => bowIn(a, ANCHOR_ZONE) && a.sog < 0.25 * KN,
        hold: 1,
      },
      {
        text: () => 'Anker fallen lassen („fallen“ bei Anker). Das Boot treibt zurück, die Kette läuft aus. Bei 15–25 m (3–5 × 5 m) „belegen“.',
        check: (a) => { const l = a.mooring.lines.anker; return !!l.att && !l.running && l.att.length >= 14.5; },
      },
      {
        text: (a) => `Einfahren: langsam zurück (${drehzahlText(a.boat, 0.3, 0.5)}). Hält der Anker, steht das Boot trotz Gas – die Kette steht steif.`,
        check: (a) => { const l = a.mooring.lines.anker; return !!l.att && !l.running && a.sim.throttle < -0.25 && l.att.tension > 250 && a.sog < 0.2 * KN && !a.mooring.dragging; },
        hold: 4,
      },
      { text: () => 'Auskuppeln. Das Boot liegt vor Anker und schwojt um ihn herum.', check: (a) => a.mooring.isFast('anker') && Math.abs(a.sim.throttle) < 0.04, hold: 1 },
    ],
    fail: (a) => (a.mooring.dragging && a.mooring.lines.anker.att && !a.mooring.lines.anker.running && a.mooring.lines.anker.att.length < 12 && a.sim.throttle < -0.2 ? 'Der Anker slippt – zu wenig Kette. Neu starten und mehr Kette stecken.' : null),
    outro: 'Zum Ankerauf fährt man langsam auf den Anker zu, während die Crew die Kette einholt; senkrecht über ihm bricht er aus dem Grund.',
  },
  {
    id: 'gegenverkehr',
    title: 'Gegenverkehr in der Gasse',
    tag: 'Besondere Lagen',
    kurz: 'Rechts halten und rechtzeitig ausweichen',
    intro: () => 'Im Westbecken kommt dir eine Yacht entgegen. Im engen Fahrwasser hält sich jeder so weit rechts wie möglich (KVR Regel 9) – man begegnet sich Backbord an Backbord. Rechtzeitig und deutlich ausweichen, langsam werden, damit beide Platz haben.',
    setup: {
      task: 'frei', crew: 2, wind: { kn: 6, fromDeg: 270, gust: 0.1 }, throttle: 0.35,
      start: (_h, b) => { const s = initialState(LANE_X, ENTRANCE_Y + 2 + b.hull.loa / 2, Math.PI / 2); s.u = 2.2 * KN; s.throttle = 0.35; return s; },
      traffic: { boat: 'cruiser2005', from: [LANE_X, 8], psi: -Math.PI / 2, kn: 2.6, dodge: 4, over: 25, run: 70 },
    },
    steps: [
      {
        text: (a) => `Die Yacht voraus kommt näher. Weich nach Steuerbord aus (${rudderTo(a, 'Steuerbord')}), deutlich, so dass sie es sieht, und nimm Fahrt weg (unter 2 kn). Ihr begegnet euch Backbord an Backbord.`,
        check: (a) => !!a.traffic && a.traffic.passed !== 0,
      },
      { text: () => 'Vorbei. Zurück auf die Mitte der Gasse und weiter nach Norden.', check: (a) => !!a.traffic && a.traffic.passed === 1 && a.sim.y > -10 },
    ],
    fail: (a) => {
      const t = a.traffic;
      if (!t) return null;
      if (t.minDist < (a.p.beam + t.boat.hull.beam) / 2 + 1.5) return 'Viel zu nah – fast zusammengestoßen. Früher und deutlicher nach Steuerbord ausweichen.';
      if (t.passed === -1) return 'Steuerbord an Steuerbord vorbei – im engen Fahrwasser hält man sich rechts. Neu starten.';
      return null;
    },
    outro: 'Früh, deutlich, nach Steuerbord: So sieht der andere sofort, was du vorhast. Wird es zu eng, aufstoppen – ein stehendes Boot ist berechenbar.',
  },
  {
    id: 'einfahrt-seegang',
    title: 'Einfahrt bei Seegang',
    tag: 'Besondere Lagen',
    kurz: 'Früh ausrichten und mit genug Fahrt hinein',
    intro: () => 'Draußen steht knapp ein Meter See, sie läuft schräg von achtern auf die Einfahrt zu. Jede Welle schiebt das Heck zur Seite, und wenn sie unter dem Boot durchläuft, wird das Ruder kurz weich. Die Mole hält den größten Teil der Wellen ab. Wellen und Schutz der Mole sind ein Modell.',
    setup: {
      task: 'frei', crew: 2, wind: { kn: 14, fromDeg: 200, gust: 0.1 }, see: { hoehe: 0.9, nachDeg: 20 }, throttle: 0.4,
      start: () => { const s = initialState(-28, -205, Math.PI / 2); s.u = 4 * KN; s.throttle = 0.4; return s; },
      zone: () => ANSTEUERUNG,
    },
    steps: [
      {
        text: (a) => `Früh ausrichten: Fahr in das markierte Feld und dreh auf Nord, so dass die Einfahrt genau voraus liegt.${a.sim.y > UEBUNG_MOLE.aussen ? '' : Math.abs(a.sim.x) > 4 ? ` Du bist noch ${Math.round(Math.abs(a.sim.x))} m ${a.sim.x < 0 ? 'westlich' : 'östlich'} der Mitte.` : ' Auf der Mitte. Jetzt Kurs Nord halten.'}`,
        check: (a) => (Math.abs(a.sim.x) < 4 && Math.abs(kursAb(a)) < rad(12) && a.sim.y > ANSTEUERUNG.y - ANSTEUERUNG.l / 2) || a.sim.y > UEBUNG_MOLE.aussen, hold: 1.5,
      },
      {
        text: (a) => `Mit etwa 5 kn gerade hinein. Gegen das Gieren früh und nur wenig Ruder geben, dann gleich wieder zurück.${hinterDerMole(a) ? '' : a.sim.u < EINLAUF_KN * KN ? ` Nur ${komma(a.sim.u / KN)} kn: zu langsam, das Ruder wirkt kaum. Mehr Gas.` : ' Fahrt ist gut, nicht vor der Mole bremsen.'}`,
        check: hinterDerMole,
      },
      { text: () => 'Hinter der Mole wird es ruhig. Jetzt Fahrt wegnehmen, auf unter 2 kn.', check: (a) => a.sog < 2 * KN, hold: 1.5 },
      ask('Geschafft. Beim nächsten Mal ist die See höher, und vor der Einfahrt brechen die Wellen. Was tust du?', [
        { text: 'Draußen in tiefem Wasser bleiben, abwarten oder einen anderen Hafen anlaufen', ok: true, why: 'Richtig. Eine brechende Welle kann das Boot querschlagen und auf die Mole oder auf Grund werfen. In tiefem Wasser mit Abstand zum Land ist es sicherer, auch wenn es unbequem ist.' },
        { text: 'Mit Vollgas hinein, dann ist es schnell vorbei', ok: false, why: 'Eine Yacht ist langsamer als die Brecher. Sie holen das Boot ein, es surft los, und das Ruder wirkt nicht mehr.' },
        { text: 'Ganz langsam hinein und jede Welle einzeln abwarten', ok: false, why: 'Ohne Fahrt wirkt das Ruder nicht. Die nächste Welle dreht das Boot quer, gerade in der engen Einfahrt.' },
      ]),
    ],
    fail: (a) => {
      if (anDerMole(a)) return 'Mole berührt. Früher auf die Mitte der Einfahrt gehen und mit genug Fahrt gerade hineinlaufen.';
      const vorn = a.sim.y + a.p.loa / 2;
      if (vorn > UEBUNG_MOLE.aussen && !hinterDerMole(a) && Math.abs(kursAb(a)) > rad(30)) return 'Zu schräg in der Einfahrt. Draußen früher ausrichten und das Gieren sofort mit wenig Ruder ausgleichen.';
      return null;
    },
    werte: (a) => {
      const [, vor, innen] = a.lauf;
      return vor && innen ? `Einlaufen: im Mittel ${komma(vor.kn)} kn, größte Drehrate ${komma(vor.gier)} °/s. Wellen am Boot: vor und in der Einfahrt bis ${komma(vor.hub)} m über oder unter Ruhe, dahinter ${komma(innen.hub)} m` : '';
    },
    outro: 'Früh ausrichten, genug Fahrt, kleine Ruderausschläge, erst hinter der Mole bremsen. Vorher gehört dazu: Fender und Leinen klarmachen, solange es draußen noch Platz gibt, Luken zu, alle eingepickt. Läuft Strom aus der Einfahrt gegen die See, wird sie kürzer und steiler. Das bildet die App nicht ab, ebenso wenig das Querschlagen in brechender See.',
  },
  {
    id: 'einlaufen-nacht',
    title: 'Einlaufen bei Nacht',
    tag: 'Besondere Lagen',
    kurz: 'Molenfeuer erkennen, mit der Lampe den Platz suchen',
    intro: () => 'Es ist dunkel, du willst in den Übungshafen und längsseits an den Kai. Die Molenfeuer stehen vor den Lichtern der Stadt, und im Hafen ist nicht alles beleuchtet. Feuer und Lichter sind erfunden.',
    setup: {
      task: 'laengsseits', crew: 2, nacht: true, wind: { kn: 5, fromDeg: 190, gust: 0.1 }, throttle: 0,
      start: () => initialState(0, -150, Math.PI / 2),
    },
    steps: [
      ask('Voraus liegen viele Lichter. Welche zeigen dir die Einfahrt?', [
        { text: 'Das rote und das grüne, die immer wieder kurz ausgehen', ok: true, why: 'Richtig. Am Takt, der Kennung, erkennst du ein Feuer. Beim Einlaufen liegt hier Rot an Backbord und Grün an Steuerbord. In der Seekarte steht, welche Kennung zu welchem Feuer gehört, hier Oc.R.4s und Oc(2)G.6s.' },
        { text: 'Die hellsten weißen und gelben Lichter', ok: false, why: 'Das sind Laternen und Fenster. Sie sind oft heller als die Feuer, zeigen aber nur, wo Land ist.' },
        { text: 'Jedes rote oder grüne Licht', ok: false, why: 'In der Stadt gibt es auch rote und grüne Lichter, etwa Ampeln und Reklame. Erst der Takt macht ein Licht zum Feuer.' },
      ]),
      {
        text: (a) => `Lauf zwischen Rot (Backbord) und Grün (Steuerbord) ein, mit höchstens 3 kn. So kannst du stoppen, bevor du etwas Unbeleuchtetes triffst.${a.lauf.length === 2 && a.sog > 3.3 * KN ? ` ${komma(a.sog / KN)} kn sind zu schnell, Gas weg.` : ''}`,
        check: (a) => hinterDerMole(a) && a.sog < 3.3 * KN,
      },
      ask('Gerade eben, in der Einfahrt: Wie weit war es da vom Bug noch bis zur Kaimauer?', [
        { text: 'Rund 40 m', ok: false, why: 'Es war etwa doppelt so weit. Nachts fehlt fast alles, woran man sonst Entfernungen abliest. Nur nach Gefühl kann man sich stark verschätzen.' },
        { text: 'Rund 80 m', ok: true, why: 'Richtig. Bei 3 kn sind das nur gut 50 Sekunden. Ein Licht verrät nicht, wie weit es weg ist: Ein schwaches nahes sieht aus wie ein helles fernes. Darum Karte und Plotter nutzen und langsam fahren.' },
        { text: 'Rund 200 m', ok: false, why: 'So viel Platz war nicht mehr, es war weniger als die Hälfte. Wer sich so verschätzt, ist viel früher am Kai als gedacht.' },
      ]),
      {
        text: (a) => `Im Westbecken, links von dir, steht ein einzelner Dalben ohne Licht. Such ihn mit der Handlampe.${a.lauf.length === 4 ? ' ' + lampenRat(a) : ''}`,
        check: dalbenImLicht, hold: 1.2,
      },
      ask('Ben steht auf dem Vorschiff und will gleich mit der Leine übersteigen. Wohin leuchtest du?', [
        { text: 'Auf die Kaikante und die Poller, an Ben vorbei', ok: true, why: 'Richtig. Ben sieht, wohin er tritt, und wird nicht geblendet. Nach hellem Licht brauchen die Augen bis zu einer halben Stunde, bis sie im Dunkeln wieder voll sehen.' },
        { text: 'Auf Ben, damit ich ihn gut sehe', ok: false, why: 'Dann ist Ben geblendet und sieht den Schritt an Land nicht mehr. Das gilt auch für dich, wenn jemand ins Cockpit leuchtet.' },
        { text: 'Aufs helle Deck vor mir', ok: false, why: 'Das weiße Deck wirft das Licht zurück und blendet dich selbst.' },
      ]),
      { text: () => 'Leg langsam in der Lücke zwischen den beiden Booten am Kai an, Backbordseite an die Mauer, und mach Vor- und Achterleine fest.', check: (a) => (fast(a, 'vor-bb') || fast(a, 'vor-stb')) && (fast(a, 'achter-bb') || fast(a, 'achter-stb')) },
      { text: () => 'Auskuppeln und stehen bleiben.', check: (a) => Math.abs(a.sim.throttle) < 0.04 && a.sog < 0.2 * KN, hold: 1 },
    ],
    fail: (a) => (anDerMole(a) ? 'Mole berührt. Halte dich in der Mitte zwischen Rot und Grün.' : null),
    outro: 'Erst die Feuer am Takt erkennen, dann langsam in der Mitte einlaufen, und Unbeleuchtetes mit der Lampe suchen. Vorher gehört dazu: Hafenplan ansehen, Leinen und Fender klar, Instrumente dunkel stellen. Ist ein Hafen fremd oder eng und das Wetter gut, kann man draußen auf das Tageslicht warten.',
    werte: (a) => (a.lauf[1] ? `Einlaufen: im Mittel ${komma(a.lauf[1].kn)} kn` : ''),
  },
  {
    id: 'muring',
    title: 'Muring: rückwärts an die Pier',
    tag: 'Besondere Lagen',
    kurz: 'Liegen wie im Mittelmeer, der Bug hängt an der Muring',
    intro: (a) => `Im Mittelmeer liegt man mit dem Heck zur Pier. Den Bug hält keine Boje, sondern eine Muringleine, die zu einem Gewicht am Grund führt. Eine dünne Leitleine liegt an der Pier; die Crew nimmt sie am Heck auf und holt die Muring an Deck nach vorn. Achteraus zieht der Radeffekt das Heck nach ${walkSide(a)}.`,
    setup: {
      task: 'frei', crew: 2, wind: { kn: 5, fromDeg: 90, gust: 0.1 },
      start: (_h, b) => initialState(MED_X, QUAY_Y - b.hull.loa / 2 - 16, -Math.PI / 2),
      zone: (_h, b) => ({ x: MED_X, y: QUAY_Y - b.hull.loa / 2 - 0.6, l: b.hull.loa, w: b.hull.beam + 0.8, psi: Math.PI / 2 }),
    },
    steps: [
      {
        text: (a) => `Rückwärts in das grüne Feld, das Heck bis knapp 1 m vor die Pier. Achteraus mit genug Fahrt fürs Ruder (≈ 1 kn), kurz vor der Pier mit Gas voraus aufstoppen. ${a.steering === 'pinne' ? 'Pinne zeigt dahin, wohin das Heck nicht gehen soll.' : 'Rad nach Stb → Heck nach Stb.'}`,
        check: (a) => sternGap(a) < 1.3 && a.sog < 0.3 * KN && Math.abs(wrap(a.sim.psi + Math.PI / 2)) < rad(25),
        hold: 1,
      },
      { text: () => 'Achterleinen Bb und Stb an Land: Die Crew steigt übers Heck über.', check: (a) => fast(a, 'achter-bb') && fast(a, 'achter-stb') },
      { text: () => 'Muringleine aufnehmen („aufnehmen“ bei Muringleine): Wer am Kai steht, reicht die Leitleine herüber, dann geht es mit ihr an Deck nach vorn. Schraube aus, solange sie unter dem Heck hängt. Am Bug dichtholen, bis sie Zug hat.', check: (a) => { const l = a.mooring.lines.muring; return !!l.att && l.att.tension > 200; }, hold: 1 },
      { text: () => 'Achterleinen dicht, auskuppeln. Das Heck bleibt einen Schritt vor der Pier.', check: (a) => Math.abs(a.sim.throttle) < 0.04 && sternGap(a) > 0.05 && sternGap(a) < 1.6, hold: 2 },
    ],
    outro: 'Beim Ablegen fällt die Muringleine zuerst – und sinkt langsam. Wer sofort einkuppelt, fängt sie mit der Schraube. Also: Muring los, ein paar Sekunden warten, dann voraus.',
  },
  {
    id: 'muring-ab',
    title: 'Ablegen von der Muring',
    tag: 'Besondere Lagen',
    kurz: 'Erst die Muring sinken lassen, dann losfahren',
    intro: () => 'Das Boot liegt mit dem Heck an der Pier, der Bug an der Muring. Die Achterleinen liegen auf Slip. Die Muringleine führt vom Bug schräg nach vorn zum Grund – genau dorthin, wo du gleich hinfährst.',
    setup: {
      task: 'frei', crew: 2, wind: { kn: 5, fromDeg: 90, gust: 0.1 },
      start: (_h, b) => initialState(MED_X, QUAY_Y - b.hull.loa / 2 - 0.7, -Math.PI / 2),
      fixed: [{ id: 'achter-bb', side: 1, slip: true }, { id: 'achter-stb', side: -1, slip: true }, { id: 'muring', side: 1 }],
    },
    steps: [
      { text: () => 'Muringleine los (vorn). Sie sinkt zum Grund – das dauert ein paar Sekunden.', check: (a) => !fast(a, 'muring') },
      { text: () => 'Achterleinen los (auf Slip), die Crew holt sie ein.', check: (a) => noLines(a) },
      { text: () => 'Erst wenn keine Leine mehr im Wasser ist und die Muring unten liegt: langsam voraus, 10 m von der Pier.', check: (a) => a.wet === 0 && sternGap(a) > 10 },
    ],
    fail: (a) => (a.fouls > 0 ? 'Muring- oder Achterleine in der Schraube. Erst warten, bis alles unten bzw. an Bord ist.' : null),
    outro: 'Die Muring des Nachbarn liegt ebenso im Wasser: Beim Ein- und Auslaufen nicht über fremde Muringleinen fahren – lieber gerade und langsam.',
  },

  // ── Segeln ────────────────────────────────────────────────────────────
  {
    id: 'kurse',
    title: 'Kurse zum Wind',
    tag: 'Segeln',
    kurz: 'Am Wind, halber Wind, raumschots, vor dem Wind',
    intro: () => 'Draußen vor dem Hafen, Wind aus Nord, die Segel stehen. Die Crew trimmt die Schoten, du steuerst. Wie das Boot segelt, hängt vom Winkel zum Wind ab – die Windanzeige rechts oben zeigt ihn.',
    setup: { task: 'frei', sails: true, wind: { kn: 10, fromDeg: 0, gust: 0.1 }, start: sailing(-90, 4) },
    steps: [
      {
        text: (a) => `Halber Wind: Der Wind kommt genau von der Seite (jetzt von ${tackSide(a)}). Halte den Kurs mit kleinen Ruderbewegungen – das Boot krängt leicht und läuft schnell.`,
        check: (a) => absTwa(a) > 75 && absTwa(a) < 105 && a.sog > 2.5 * KN,
        hold: 6,
      },
      {
        text: (a) => `Anluven auf am Wind: ${rudderLuff(a, true)}, bis der Wind etwa 45–55° von vorn einfällt. Gehst du höher, killen die Segel („killt“ unten rechts) und das Boot wird langsam – dann etwas abfallen.`,
        check: (a) => absTwa(a) > 40 && absTwa(a) < 58 && a.sog > 2 * KN,
        hold: 8,
      },
      {
        text: (a) => `Abfallen auf raumen Wind: ${rudderLuff(a, false)}, bis der Wind schräg von achtern kommt (130–150°). Die Crew fiert die Schoten, das Boot richtet sich auf.`,
        check: (a) => absTwa(a) > 125 && absTwa(a) < 155 && a.sog > 2 * KN,
        hold: 6,
      },
    ],
    outro: 'Am Wind krängt das Boot und läuft gegen den Wind, raumschots ist es ruhig und schnell. Genau gegen den Wind (unter ≈ 40°) kommt kein Segelboot – dorthin kreuzt man mit Wenden.',
  },
  {
    id: 'wende',
    title: 'Wende',
    tag: 'Segeln',
    kurz: 'Mit dem Bug durch den Wind',
    intro: (a) => `Gegen den Wind kommt man nur im Zickzack: Bei der Wende geht der Bug durch den Wind, die Segel wechseln die Seite. ${longKeel(a) ? `Die ${a.boat.name} ist ein Langkiel – sie braucht Schwung und Hilfe von der Fock.` : 'Mit Schwung ist das schnell erledigt.'}`,
    setup: { task: 'frei', sails: true, wind: { kn: 10, fromDeg: 0, gust: 0.1 }, start: sailing(-50, 4.5) },
    steps: [
      {
        text: (a) => `Erst Fahrt aufnehmen (über 3 kn), dann „Klar zur Wende – Ree!“: ${rudderLuff(a, true)} und zwar kräftig. Die Crew lässt die Fock back stehen, bis der Bug herum ist${longKeel(a) ? ' – tipp dazu „Fock back“ an (oder halte C) und erst dann „Fock über“, wenn der Wind gut 30° auf der neuen Seite steht' : ''}. Fertig, wenn du auf dem neuen Bug wieder am Wind segelst.`,
        check: (a) => a.twa > 35 && a.twa < 70 && a.sog > 1.5 * KN,
        hold: 3,
      },
      {
        text: (a) => `Gut. Jetzt zurück auf den alten Bug: wieder Fahrt aufnehmen, dann ${rudderLuff(a, true)}.`,
        check: (a) => a.twa < -35 && a.twa > -70 && a.sog > 1.5 * KN,
        hold: 3,
      },
    ],
    outro: 'Bleibt das Boot im Wind stehen („in irons“), hilft die backgehaltene Fock: Sie drückt den Bug auf die neue Seite. Schwung ist alles – wende nie aus zu wenig Fahrt.',
  },
  {
    id: 'halse',
    title: 'Halse',
    tag: 'Segeln',
    kurz: 'Mit dem Heck durch den Wind, das Groß vorher dicht',
    intro: () => 'Bei der Halse geht das Heck durch den Wind. Der Baum schlägt dabei über das ganze Boot. Damit das kontrolliert geschieht, holt man das Groß vorher dicht.',
    setup: { task: 'frei', sails: true, wind: { kn: 12, fromDeg: 0, gust: 0.1 }, start: sailing(-140, 5) },
    steps: [
      {
        text: () => 'Großschot übernehmen und dichtholen: Groß wählen und „dicht“ bzw. Taste G gedrückt halten, bis die Schot höchstens 30° zeigt.',
        check: (a) => a.sheets.main !== null && a.sheets.main <= 30,
      },
      {
        text: (a) => `„Klar zur Halse“: ${rudderLuff(a, false)} – vorsichtig abfallen, bis der Wind über das Heck auf die andere Seite geht. Der Baum kommt über.`,
        check: (a) => a.gybes.clean > 0,
      },
      {
        text: () => 'Groß wieder fieren (Taste B oder „auto“) und raumschots weitersegeln (130–150° zum Wind).',
        check: (a) => (a.sheets.main === null || a.sheets.main >= 55) && absTwa(a) > 120 && absTwa(a) < 158 && a.twa > 0,
        hold: 3,
      },
    ],
    fail: (a) => (a.gybes.crash > 0 ? 'Patenthalse – der Baum ist mit offener Schot übergeschlagen. Vor der Halse das Groß dichtholen. Neu starten mit „Lektion neu“.' : null),
    outro: 'Die Patenthalse ist eines der gefährlichsten Manöver an Bord: Der Baum trifft Köpfe, Rigg und Beschläge. Darum immer erst dichtholen, dann halsen, dann fieren.',
  },
  {
    id: 'aufschiesser',
    title: 'Aufschießer',
    tag: 'Segeln',
    kurz: 'Im Wind anhalten und den Auslauf abschätzen',
    intro: (a) => `Ein Segelboot bremst man, indem man in den Wind dreht: Die Segel killen, das Boot läuft aus. Wie weit, hängt vom Gewicht ab – die ${a.boat.name} schießt etwa ${a.boat.hull.keel === 'langkiel' ? 'drei bis vier' : 'zwei bis drei'} Bootslängen auf. So steuert man Bojen und Anleger unter Segeln an.`,
    setup: { task: 'frei', sails: true, wind: { kn: 10, fromDeg: 0, gust: 0.05 }, start: sailing(-90, 4), zone: (_h, b) => shootZone(b) },
    steps: [
      {
        text: (a) => `Lauf mit halbem Wind auf das grüne Feld zu, so dass es schräg voraus in Luv liegt. Im richtigen Moment ${rudderLuff(a, true)}: Bug genau in den Wind und auslaufen lassen. Der Bug soll im Feld stehen bleiben.`,
        check: (a) => bowIn(a, shootZone(a.boat)) && a.sog < 0.25 * KN,
        hold: 1,
      },
    ],
    outro: 'Zu kurz? Dann fällt man ab, nimmt Fahrt auf und versucht es neu. Zu lang? Dann schießt man vorbei – deshalb lieber etwas früher anluven und den Rest mit dem Ruder (Schlangenlinie) vernichten.',
  },
  {
    id: 'boje-segel',
    title: 'Boje unter Segeln',
    tag: 'Segeln',
    kurz: 'Mit einem Aufschießer an der Boje stehen bleiben',
    intro: () => 'Ohne Motor an die Mooringboje: mit einem Aufschießer. Der Bug muss genau dann an der Boje stehen, wenn das Boot keine Fahrt mehr macht – zu früh, und man treibt zurück, zu spät, und man fährt drüber.',
    setup: {
      task: 'boje', sails: true, wind: { kn: 10, fromDeg: BOJE_WIND, gust: 0.05 },
      // gut drei Bootslängen in Lee der Boje, aber frei von der Südmole
      start: (h, b) => sailing(-90, 3.5, -40, Math.max(ENTRANCE_Y + 10, (h.buoys.find((x) => x.free)?.y ?? -22) - 3 * b.hull.loa))(h, b),
    },
    steps: [
      {
        text: () => 'Lauf mit halbem Wind unterhalb (in Lee) der roten Boje entlang und schick die Crew mit dem Bootshaken nach vorn: „ausbringen“ bei Vorleine Stb.',
        check: (a) => buoyDist(a) < 4 * a.p.loa,
      },
      {
        text: (a) => `Aufschießen: ${rudderLuff(a, true)}, Bug in den Wind auf die Boje zu. Die Crew pickt sie auf, wenn sie am Bug liegt und das Boot fast steht. Zu viel Fahrt? Vorher die Schoten fieren (B, V), dann bremst das Boot schon im Anlauf.`,
        check: (a) => fast(a, 'vor-stb') || fast(a, 'vor-bb'),
      },
      {
        text: () => 'Fest an der Boje. Jetzt die Segel bergen: Fock (J) und Groß (H).',
        check: (a) => linesDone(a.mooring, a.harbor.tasks.boje).ok && !a.up.head && !a.up.main,
        hold: 1,
      },
    ],
    outro: 'Der Wind treibt das Boot nach dem Aufschießen zurück – wer die Boje nicht gleich erwischt, fällt ab, holt Schwung und läuft neu an. Das gehört dazu.',
  },
  // ── Mensch über Bord ─────────────────────────────────────────────────
  {
    id: 'mob-motor',
    title: 'Unter Motor',
    tag: 'Mensch über Bord',
    kurz: 'Heck weg von der Person, bei ihr auskuppeln',
    intro: () => 'Unter Motor ist das Boot schnell wieder bei der Person – aber die Schraube ist die größte Gefahr für sie. Darum: Heck von ihr weg, und in ihrer Nähe immer ausgekuppelt.',
    setup: { task: 'frei', crew: 2, wind: { kn: 12, fromDeg: 0, gust: 0.1 }, start: motoring(5), throttle: 0.6, mob: { at: MOB_FALL, side: -1 } },
    steps: [
      ringStep((a) => `Und das Ruder sofort nach ${sideName(a.mob!.fell)} – zur Seite, auf der sie ins Wasser fiel: Dann schwenkt das Heck mit der Schraube von ihr weg.`),
      {
        text: () => 'Im Kreis zurück, die Person nie aus den Augen lassen. Lauf zum Schluss gegen den Wind auf sie zu – so bremst der Wind mit, und das Boot lässt sich langsam steuern.',
        check: (a) => !!a.mob && a.mob.dist < 4 * a.p.loa && a.mob.bx > 0 && absTwa(a) < 50,
      },
      { text: pickupText(false), check: (a) => pickedUp(a), hold: 2 },
    ],
    fail: mobFail(false),
    outro: 'Carla ist wieder an Bord. In echt kommt jetzt der schwerste Teil: Eine Person im nassen Ölzeug wiegt doppelt so viel – Badeleiter, Rettungsschlinge oder eine Talje am Großbaum helfen.',
  },
  {
    id: 'mob-williamson',
    title: 'Williamson-Turn',
    tag: 'Mensch über Bord',
    kurz: 'Genau auf der eigenen Spur zurück, auch ohne Sicht',
    intro: () => 'Aus der Berufsschifffahrt: Der Williamson-Turn bringt ein Schiff unter Maschine genau auf die eigene Kiellinie zurück – auch nachts oder im Nebel, wenn niemand mehr sieht, wo die Person ist. Er dauert länger als ein enger Kreis, findet aber sicher zurück.',
    setup: { task: 'frei', crew: 2, wind: { kn: 10, fromDeg: 0, gust: 0.1 }, start: motoring(5), throttle: 0.6, mob: { at: MOB_FALL, side: -1 } },
    steps: [
      ringStep((a) => `Dann das Ruder hart nach ${sideName(a.mob!.fell)}, zur Seite der Person.`),
      {
        text: (a) => `Hart ${a.mob ? sideName(a.mob.fell) : 'Steuerbord'} halten, bis das Boot 60° vom alten Kurs abgedreht hat.`,
        check: (a) => a.turned <= -rad(60),
      },
      {
        text: () => 'Jetzt Ruder hart zur anderen Seite – das Boot dreht zurück und weiter, bis es genau auf Gegenkurs liegt (180° zum alten Kurs). Dann läuft es auf der eigenen Kiellinie zurück.',
        check: (a) => a.turned >= rad(150) && Math.abs(wrap(a.sim.psi - Math.PI)) < rad(20),
        hold: 1,
      },
      { text: pickupText(false), check: (a) => pickedUp(a), hold: 2 },
    ],
    fail: mobFail(false),
    outro: 'Der Williamson-Turn kostet Zeit und Weg, aber er funktioniert ohne Sicht. Auf einer Yacht, wo die Person meist zu sehen ist, ist der enge Kreis schneller – nachts lohnt es sich, diesen hier zu kennen.',
  },
  {
    id: 'mob-q-wende',
    title: 'Q-Wende',
    tag: 'Mensch über Bord',
    kurz: 'Abfallen, wenden, zurück: ganz ohne Halse',
    intro: () => 'Die Q-Wende (auch Kuhwende) braucht keine Halse und keinen Motor: sofort abfallen, um Raum zu gewinnen, dann wenden und mit halbem Wind zurück. Der Kurs sieht aus wie ein Q.',
    setup: { task: 'frei', sails: true, crew: 2, wind: { kn: 10, fromDeg: 0, gust: 0.1 }, start: sailing(-50, 4.5), mob: { at: MOB_FALL, side: -1 } },
    steps: [
      ringStep(() => 'Dann abfallen.'),
      {
        text: (a) => `Sofort abfallen (${rudderLuff(a, false)}) auf raumen Kurs und zwei, drei Bootslängen ablaufen – Raum für die Wende und den Rückweg. Ben lässt Carla nicht aus den Augen.`,
        check: (a) => !!a.mob && a.mob.dist > 2.5 * a.p.loa && absTwa(a) > 100,
      },
      {
        text: (a) => `Anluven und wenden (${rudderLuff(a, true)}). ${longKeel(a) ? 'Die Fock dabei back halten (C bzw. „Fock back“), damit der Langkiel herumkommt.' : 'Mit Schwung geht das von allein.'}`,
        check: (a) => a.twa > 25,
      },
      { text: (a) => `Mit halbem Wind zurück, Carla schräg voraus in Luv halten, dann ein „Beinahe-Aufschießer“: ${pickupText(true)(a)}`, check: (a) => pickedUp(a), hold: 2 },
    ],
    fail: mobFail(true),
    outro: 'Beim Abfallen entfernt man sich weit – darum braucht die Q-Wende einen Ausguck, der ständig auf die Person zeigt und dem Rudergänger die Richtung sagt.',
  },
  {
    id: 'mob-rya',
    title: 'RYA: Reach – Tack – Reach',
    tag: 'Mensch über Bord',
    kurz: 'Erst beidrehen, dann unter Segeln zurück',
    intro: () => 'So lehrt es die britische RYA (Day Skipper bis Yachtmaster): erst beidrehen, damit das Boot bei der Person bleibt und alle Luft holen, dann ohne Halse auf einem Raumschotskurs weg, wenden und auf einem Anliegerkurs (close reach) zurück – dort lässt sich das Groß füllen zum Beschleunigen und killen zum Bremsen. Aufgenommen wird in Lee, achtern des Mastes.',
    setup: { task: 'frei', sails: true, crew: 2, wind: { kn: 12, fromDeg: 0, gust: 0.1 }, start: sailing(-55, 4.5), mob: { at: MOB_FALL, side: -1 } },
    steps: [
      ringStep(() => 'Dann beidrehen.'),
      {
        text: (a) => `Beidrehen: Groß dichtholen und wenden (${rudderLuff(a, true)}), ohne die Fockschot zu lösen – „Fock back“ bzw. C kurz antippen, die Fock bleibt back. Das Boot verliert Fahrt und bleibt in Carlas Nähe.`,
        check: (a) => a.twa > 15 && a.jibBack && a.sog < 2 * KN,
        hold: 2,
      },
      {
        text: (a) => `Vorsegel wegnehmen (J – die Rollfock einrollen) und auf halben bis raumen Wind abfallen (${rudderLuff(a, false)}). Fünf, sechs Bootslängen weg – Ben zeigt dabei ständig auf Carla.`,
        check: (a) => !a.up.head && !!a.mob && a.mob.dist > 4.5 * a.p.loa && absTwa(a) > 80 && absTwa(a) < 150,
      },
      {
        text: (a) => `Wenden (${rudderLuff(a, true)}) – nur mit dem Groß hilft ein kräftiger Ruderausschlag und etwas Schwung.`,
        check: (a) => a.twa < -20,
      },
      {
        text: (a) => `Auf einem Anliegerkurs (etwa 50–70° zum Wind) zurück, Ziel knapp in Lee von Carla. Probe: Groß fieren – killt es ganz, stimmt der Kurs; steht es noch, etwas tiefer anlaufen. Mit Groß dicht/fieren (G/B) die Fahrt regeln und neben ihr stehen bleiben: Carla in Lee, achtern des Mastes. ${pickupText(true, 'lee')(a)}`,
        check: (a) => pickedUp(a, 0.5, 'lee') && !!a.mob && a.mob.bx < a.p.loa / 2 - a.boat.rig.mastFromBow + 0.5,
        hold: 2,
      },
    ],
    fail: mobFail(true),
    outro: 'Die RYA-Methode kommt ohne Halse aus und funktioniert mit kleiner Crew. Der Anliegerkurs ist der Schlüssel: Nur auf ihm kann man mit dem Groß Gas geben und bremsen. In Lee liegt die Bordwand tiefer, und das Boot gibt der Person Schutz.',
  },
  {
    id: 'mob-quickstop',
    title: 'Quick-Stop (US Sailing)',
    tag: 'Mensch über Bord',
    kurz: 'Sofort in den Wind und eng um die Person herum',
    intro: () => 'Der Quick-Stop der US Naval Academy (auch bei US Sailing und RORC) hält das Boot so nah wie möglich an der Person: sofort in den Wind, wenden mit backer Fock, im engen Bogen um sie herum, Vorsegel weg, halsen, zurück – vor allem raumschots und unter Spinnaker, wenn sonst in Sekunden Abstand entsteht.',
    setup: { task: 'frei', sails: true, crew: 2, wind: { kn: 12, fromDeg: 0, gust: 0.1 }, start: sailing(-140, 5), mob: { at: MOB_FALL, side: 1 } },
    steps: [
      ringStep(() => 'Dann sofort anluven.'),
      {
        text: (a) => `Bug in den Wind (${rudderLuff(a, true)}), bis Fock und Groß killen – das Boot bremst.`,
        check: (a) => absTwa(a) < 30,
      },
      {
        text: () => 'Weiterdrehen durch den Wind, die Fock bleibt back wie beim Beidrehen (C kurz antippen oder „Fock back“). Weiter abfallen, bis der Wind achterlicher als querab einfällt.',
        check: (a) => a.twa > 95 && a.jibBack,
      },
      {
        text: () => 'Zwei, drei Bootslängen auf diesem Kurs weg, dann das Groß mittschiffs holen (G) und die Fock bergen (J).',
        check: (a) => !a.up.head && !!a.mob && a.mob.dist > 2 * a.p.loa && a.sheets.main !== null && a.sheets.main <= 25,
      },
      {
        text: () => 'Vor dem Wind weiter, bis Carla achterlicher als querab liegt – dann halsen und weiterdrehen, bis das Boot wieder auf sie zu anliegt.',
        check: (a) => a.gybes.clean > 0,
      },
      {
        text: (a) => `Mit 45–60° zum Wind auf Carla zu und so nah wie möglich bei ihr anhalten, Carla in Lee. ${pickupText(true, 'lee')(a)}`,
        check: (a) => pickedUp(a, 0.5, 'lee'),
        hold: 2,
      },
    ],
    fail: mobFail(true),
    outro: 'Der Quick-Stop entfernt sich am wenigsten von der Person. Umstritten ist die Halse – mit weit gefiertem Baum kann sie schiefgehen, darum das Groß vorher mittschiffs. Aufgenommen wird in Lee: Dort liegt die Bordwand tiefer, und das Boot treibt zur Person hin. (US Sailing beschreibt auch die Aufnahme in Luv mit der Rettungsschlinge, die man im Kreis um die Person zieht.)',
  },
  {
    id: 'mob-halbwind',
    title: 'Halsemanöver bei halbem Wind',
    tag: 'Mensch über Bord',
    kurz: 'Kurz ablaufen, halsen und aufschießen',
    intro: () => 'Bei halbem Wind und raumschots geht es schneller über eine Halse zurück: kurz ablaufen, halsen und gegen den Wind aufschießen.',
    setup: { task: 'frei', sails: true, crew: 2, wind: { kn: 10, fromDeg: 0, gust: 0.1 }, start: sailing(-90, 5), mob: { at: MOB_FALL, side: -1 } },
    steps: [
      ringStep(() => 'Dann abfallen.'),
      {
        text: (a) => `Abfallen auf raumen Kurs (${rudderLuff(a, false)}) und zwei, drei Bootslängen ablaufen – genug Platz für die Halse und den Anlauf.`,
        check: (a) => !!a.mob && a.mob.dist > 2.5 * a.p.loa && absTwa(a) > 110,
      },
      {
        text: () => 'Halsen – das Groß kommt kontrolliert über, die Crew holt es dicht.',
        check: (a) => a.gybes.clean > 0,
      },
      { text: pickupText(true), check: (a) => pickedUp(a), hold: 2 },
    ],
    fail: mobFail(true),
    outro: 'Die Halse kostet weniger Weg als eine Wende mit Kreuzschlag. Sie braucht aber eine Crew, die das Groß sicher dichtholt – bei viel Wind ist die Q-Wende die bessere Wahl.',
  },
  {
    id: 'mob-hamburger',
    title: 'Hamburger Manöver',
    tag: 'Mensch über Bord',
    kurz: 'Mit backer Fock bremsen, keine Halse',
    intro: () => 'Ohne Halse und ohne Fockschot: mit halbem Wind weiter, wenden und mit backer Fock Fahrt abbauen, mit halbem Wind zurück und kurz vor der Person anluven. Das Groß bleibt dicht, das Boot krängt nach Lee – dort ist der Freibord niedriger, und Carla kommt leichter an Bord.',
    setup: { task: 'frei', sails: true, crew: 2, wind: { kn: 10, fromDeg: 0, gust: 0.1 }, start: sailing(-90, 4.5), mob: { at: MOB_FALL, side: -1 } },
    steps: [
      ringStep(() => 'Kurs halten.'),
      {
        text: () => 'Mit halbem Wind weitersegeln, bis drei, vier Bootslängen zwischen dir und Carla liegen.',
        check: (a) => !!a.mob && a.mob.dist > 3.5 * a.p.loa && absTwa(a) > 65 && absTwa(a) < 115,
      },
      {
        text: (a) => `Wenden (${rudderLuff(a, true)}), die Fock bleibt dabei back (C bzw. „Fock back“) – sie nimmt Fahrt aus dem Boot.`,
        check: (a) => a.twa > 25,
      },
      {
        text: (a) => `Fock wieder freigeben und mit halbem Wind zurück. Kurz vor Carla anluven, bis das Boot fast steht – sie soll an der Leeseite liegen. ${pickupText(true, 'lee')(a)}`,
        check: (a) => pickedUp(a, 0.5, 'lee'),
        hold: 2,
      },
    ],
    fail: mobFail(true),
    outro: 'Die Fockschot muss niemand bedienen – gut für kleine Crews. Bei viel Seegang aufpassen: Das Boot treibt schnell auf die Person zu.',
  },
  {
    id: 'mob-muenchner',
    title: 'Münchner Manöver',
    tag: 'Mensch über Bord',
    kurz: 'Beigedreht zur Person treiben, auch einhand',
    intro: () => 'Beigedreht zur Person treiben: wenden, die Fock back stehen lassen, das Groß weit auffieren und das Ruder nach Luv. Das Boot liegt dann fast still und treibt langsam nach Lee – auf Carla zu. Auch einhand machbar.',
    setup: { task: 'frei', sails: true, crew: 2, wind: { kn: 10, fromDeg: 0, gust: 0.1 }, start: sailing(-50, 4), mob: { at: MOB_FALL, side: -1 } },
    steps: [
      ringStep(() => 'Dann sofort wenden.'),
      {
        text: (a) => `Wenden (${rudderLuff(a, true)}) und die Fockschot nicht lösen: „Fock back“ antippen (bleibt belegt) oder C gedrückt halten. Die Fock steht back.`,
        check: (a) => a.twa > 20 && a.jibBack,
      },
      {
        text: (a) => `Beidrehen: Fock back lassen, Groß etwas fieren (B bzw. „fieren“)${a.boat.rig.mizzen ? ', den Besan dicht lassen' : ''} und das Ruder nach Luv (${rudderLuff(a, true)}). Das Boot liegt dann etwa 50–60° zum Wind, macht kaum Fahrt und treibt quer nach Lee. Fällt es weiter ab: Groß und Besan dichter${a.boat.rig.headsailOverlap > 1.1 ? ', die große Genua notfalls ein Stück einrollen' : ''}.`,
        check: (a) => a.jibBack && a.twa > 20 && a.sog < 2 * KN,
        hold: 3,
      },
      {
        text: () => 'Auf Carla zutreiben lassen. Treibst du an ihr vorbei, hilft nur ein neuer Anlauf (Halse oder Q-Wende). Fertig, wenn sie neben dem Boot liegt.',
        check: (a) => pickedUp(a, 1.6),
        hold: 2,
      },
    ],
    fail: mobFail(true),
    outro: 'Das Münchner Manöver braucht kaum Bedienung, aber schnelles Handeln: Es klappt nur, wenn das Boot nach der Wende in Luv der Person liegt. Bei Seegang treibt es manchmal zu schnell auf sie zu.',
  },
];
