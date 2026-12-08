import type { BoatPreset } from '../model/types';
import type { ManeuverParams, ManeuverState } from '../physics/maneuver';
import { initialState, KN } from '../physics/maneuver';
import type { Mooring } from './crew';
import { linesDone } from './crew';
import { ENTRANCE_Y, QUAY_Y, STEG_X, type Harbor, type LineId, type TaskId } from './harbor';
import type { Steering } from '../view/helmView';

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
  /** Fock wird back gehalten (Taste C bzw. „halten“) */
  jibBack: boolean;
  /** Mensch über Bord (nur in diesen Lektionen) */
  mob: MobApi | null;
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
}

export interface LessonStep {
  text: (a: LessonApi) => string;
  check: (a: LessonApi) => boolean;
  /** so lange muss die Bedingung erfüllt sein (s) */
  hold?: number;
}

export const LESSON_TAGS = ['Grundlagen', 'Ablegen', 'Anlegen', 'Segeln', 'Mensch über Bord'] as const;
export type LessonTag = (typeof LESSON_TAGS)[number];

export interface HarborLesson {
  id: string;
  title: string;
  tag: LessonTag;
  intro: (a: LessonApi) => string;
  setup: LessonSetup;
  steps: LessonStep[];
  /** Abbruchbedingung: gibt den Grund zurück */
  fail?: (a: LessonApi) => string | null;
  outro: string;
}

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
const noLines = (a: LessonApi) => !Object.values(a.mooring.lines).some((l) => l.att);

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

export const HARBOR_LESSONS: HarborLesson[] = [
  {
    id: 'radeffekt',
    title: 'Radeffekt kennenlernen',
    tag: 'Grundlagen',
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
        check: (a) => a.sog < 0.1 && a.sim.throttle >= 0,
        hold: 1,
      },
    ],
    outro: 'Merke: Achteraus ohne Fahrt bestimmt der Radeffekt, wohin das Heck geht – erst mit Fahrt durchs Wasser steuert das Ruder. Beim Anlegen plant man ihn ein: Wer rückwärts aufstoppt, dreht das Heck mit.',
  },
  {
    id: 'aufstoppen',
    title: 'Aufstoppen vor der Linie',
    tag: 'Grundlagen',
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
    intro: (a) => `In der Hafengasse ist kein Platz für einen Drehkreis. Mit Gasstößen voraus und zurück dreht das Boot fast auf der Stelle – am besten nach ${otherSide(a)}, denn dahin hilft der Radeffekt achteraus.`,
    setup: {
      task: 'frei', wind: { kn: 0, fromDeg: 270, gust: 0 }, start: basin,
      zone: (_h, b) => ({ x: 0, y: -25, l: 2 * b.hull.loa, w: 2 * b.hull.loa, psi: 0 }),
    },
    steps: [
      {
        text: (a) => `Dreh das Boot um 180°, ohne dass seine Mitte das Feld um mehr als eine halbe Bootslänge verlässt. ${rudderTo(a, otherSide(a) as 'Steuerbord' | 'Backbord')} lassen. Kurze, kräftige Stöße: voll voraus, bis das Boot knapp ½ kn macht (der Schraubenstrahl dreht das Heck), dann voll zurück, bis es steht (der Radeffekt dreht weiter) – und wieder von vorn.`,
        check: (a) => Math.abs(a.turned) > (170 * Math.PI) / 180,
      },
    ],
    fail: (a) => (Math.abs(a.sim.x) > a.p.loa / 2 || Math.abs(a.sim.y + 25) > a.p.loa / 2 ? 'Zu weit aus dem Feld gelaufen – kürzere Gasstöße.' : null),
    outro: 'Der Trick: Voraus wirkt das Ruder sofort im Schraubenstrahl, achteraus der Radeffekt. Beide drehen in dieselbe Richtung, die Fahrt hebt sich auf.',
  },
  {
    id: 'vorspring',
    title: 'Eindampfen in die Vorspring',
    tag: 'Ablegen',
    intro: () => 'Auflandiger Wind drückt das Boot an den Kai, vorn und achtern liegen Nachbarn. Einfach losfahren geht nicht. Mit der Vorspring schwenkt das Heck ab, dann geht es rückwärts heraus.',
    setup: { task: 'ablegen', wind: { kn: 12, fromDeg: 180, gust: 0.15 } },
    steps: [
      { text: () => 'Vorleine Stb und Achterleine Stb loswerfen (rechts „los“). Die Springs halten das Boot.', check: (a) => !fast(a, 'vor-stb') && !fast(a, 'achter-stb') },
      { text: () => 'Achterspring los – nur die Vorspring bleibt.', check: (a) => !fast(a, 'achterspring') && fast(a, 'vorspring') },
      {
        text: (a) => `Langsam voraus (≈ 30 %${a.boat.hull.keel === 'langkiel' ? ', ein Langkiel braucht deutlich mehr – Gas steigern, bis das Heck kommt' : ''}), ${rudderTo(a, 'Steuerbord')} – zum Kai. Das Boot stemmt sich in die Spring, der Bug liegt am Fender, das Heck schwenkt ab. Warte, bis das Boot etwa 30° absteht.`,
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
    intro: () => 'Wie vorher, aber diesmal soll der Bug abschwenken, damit du vorwärts aus der Lücke kommst.',
    setup: { task: 'ablegen', wind: { kn: 10, fromDeg: 180, gust: 0.15 } },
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
    id: 'ablandig',
    title: 'Längsseits bei ablandigem Wind',
    tag: 'Anlegen',
    intro: () => 'Der Wind weht vom Kai weg. Sobald das Boot steht, treibt es ab – die Crew kommt nicht mehr an Land. Lösung: steiler anlaufen, die Vorspring zuerst und das Heck mit der Maschine heranholen.',
    setup: { task: 'laengsseits', wind: { kn: 12, fromDeg: 0, gust: 0.15 } },
    steps: [
      {
        text: () => 'Lauf die Lücke langsam (≤ 1,5 kn) mit etwa 30° zum Kai an und schick schon jetzt jemanden zur Vorspring („fest“ bei Vorspring).',
        check: (a) => quayGap(a) < 2.5 && a.sog < 0.8,
      },
      { text: () => 'Vorspring fest: Die Crew steigt vorn über, sobald die Bordwand höchstens 1 m vom Kai entfernt ist.', check: (a) => fast(a, 'vorspring') },
      {
        text: (a) => {
          const side = a.mooring.lines.vorspring.side > 0 ? 'Steuerbord' : 'Backbord';
          return `In die Vorspring eindampfen: langsam voraus, Ruder vom Kai weg (${rudderTo(a, side)}). Das Heck kommt an den Kai.`;
        },
        check: (a) => fast(a, 'vorspring') && Math.abs(Math.sin(a.sim.psi)) < 0.14 && quayGap(a) < 0.6,
        hold: 1,
      },
      { text: () => 'Vor- und Achterleine fest, dann auskuppeln.', check: (a) => linesDone(a.mooring, a.harbor.tasks.laengsseits).ok && Math.abs(a.sim.throttle) < 0.04 },
    ],
    outro: 'Mit der Vorspring hält die Maschine das Boot am Kai, so lange du willst – die Crew hat alle Zeit für die übrigen Leinen.',
  },
  {
    id: 'box-seitenwind',
    title: 'Box mit Seitenwind',
    tag: 'Anlegen',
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
    intro: (a) => `Heck zum Steg: bequemer Ein- und Ausstieg, aber rückwärts steuert das Boot erst mit Fahrt. Der Radeffekt zieht das Heck nach ${walkSide(a)} – plane die Anfahrt so, dass er hilft.`,
    setup: {
      task: 'box', wind: { kn: 6, fromDeg: 270, gust: 0.1 },
      // Boot liegt westlich der Dalben gestoppt, Heck zur Box, seitlich versetzt – auf der Seite,
      // von der der Radeffekt das Heck in die Box zieht (rechtsgängig: Heck nach Bb = Süden)
      start: (h, b) => {
        const z = h.tasks.box.zone!; const pileX = h.piles[0].x;
        return initialState(pileX - b.hull.loa / 2 - 5, z.y + (b.hull.propHand === 'links' ? -2 : 2), Math.PI);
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
    id: 'boje',
    title: 'An die Mooringboje',
    tag: 'Anlegen',
    intro: () => 'Eine Boje nimmt man gegen den Wind auf. Dann bremst der Wind das Boot, und es lässt sich fast auf der Stelle halten. Der Bug muss an der Boje stehen. Vom Steuerstand verschwindet sie zuletzt unter dem Bug, deshalb zeigt die Crew vorn die Entfernung an.',
    setup: { task: 'boje', wind: { kn: 10, fromDeg: BOJE_WIND, gust: 0.1 } },
    steps: [
      {
        text: () => 'Fahr in Lee der roten Boje und dreh auf Gegenwindkurs, bis der Wind genau von vorn kommt. Schick die Crew mit dem Bootshaken nach vorn: „fest“ bei Vorleine Stb.',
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

  // ── Segeln ────────────────────────────────────────────────────────────
  {
    id: 'kurse',
    title: 'Kurse zum Wind',
    tag: 'Segeln',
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
    intro: (a) => `Gegen den Wind kommt man nur im Zickzack: Bei der Wende geht der Bug durch den Wind, die Segel wechseln die Seite. ${longKeel(a) ? `Die ${a.boat.name} ist ein Langkiel – sie braucht Schwung und Hilfe von der Fock.` : 'Mit Schwung ist das schnell erledigt.'}`,
    setup: { task: 'frei', sails: true, wind: { kn: 10, fromDeg: 0, gust: 0.1 }, start: sailing(-50, 4.5) },
    steps: [
      {
        text: (a) => `Erst Fahrt aufnehmen (über 3 kn), dann „Klar zur Wende – Ree!“: ${rudderLuff(a, true)} und zwar kräftig. Die Crew lässt die Fock back stehen, bis der Bug herum ist${longKeel(a) ? ' – halte dazu „halten“ bzw. Taste C gedrückt, bis der Wind gut 30° auf der neuen Seite steht' : ''}. Fertig, wenn du auf dem neuen Bug wieder am Wind segelst.`,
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
    intro: () => 'Bei der Halse geht das Heck durch den Wind. Der Baum schlägt dabei über das ganze Boot. Damit das kontrolliert geschieht, holt man das Groß vorher dicht.',
    setup: { task: 'frei', sails: true, wind: { kn: 12, fromDeg: 0, gust: 0.1 }, start: sailing(-140, 5) },
    steps: [
      {
        text: () => 'Großschot übernehmen und dichtholen: „dicht“ in der Zeile Groß bzw. Taste G gedrückt halten, bis die Schot höchstens 30° zeigt.',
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
    intro: () => 'Ohne Motor an die Mooringboje: mit einem Aufschießer. Der Bug muss genau dann an der Boje stehen, wenn das Boot keine Fahrt mehr macht – zu früh, und man treibt zurück, zu spät, und man fährt drüber.',
    setup: {
      task: 'boje', sails: true, wind: { kn: 10, fromDeg: BOJE_WIND, gust: 0.05 },
      // gut drei Bootslängen in Lee der Boje, aber frei von der Südmole
      start: (h, b) => sailing(-90, 3.5, -40, Math.max(ENTRANCE_Y + 10, (h.buoys.find((x) => x.free)?.y ?? -22) - 3 * b.hull.loa))(h, b),
    },
    steps: [
      {
        text: () => 'Lauf mit halbem Wind unterhalb (in Lee) der roten Boje entlang und schick die Crew mit dem Bootshaken nach vorn: „fest“ bei Vorleine Stb.',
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
    intro: () => 'Die Q-Wende (auch Kuhwende) braucht keine Halse und keinen Motor: sofort abfallen, um Raum zu gewinnen, dann wenden und mit halbem Wind zurück. Der Kurs sieht aus wie ein Q.',
    setup: { task: 'frei', sails: true, crew: 2, wind: { kn: 10, fromDeg: 0, gust: 0.1 }, start: sailing(-50, 4.5), mob: { at: MOB_FALL, side: -1 } },
    steps: [
      ringStep(() => 'Dann abfallen.'),
      {
        text: (a) => `Sofort abfallen (${rudderLuff(a, false)}) auf raumen Kurs und zwei, drei Bootslängen ablaufen – Raum für die Wende und den Rückweg. Ben lässt Carla nicht aus den Augen.`,
        check: (a) => !!a.mob && a.mob.dist > 2.5 * a.p.loa && absTwa(a) > 100,
      },
      {
        text: (a) => `Anluven und wenden (${rudderLuff(a, true)}). ${longKeel(a) ? 'Die Fock dabei back halten (C), damit der Langkiel herumkommt.' : 'Mit Schwung geht das von allein.'}`,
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
    intro: () => 'So lehrt es die britische RYA (Day Skipper bis Yachtmaster): erst beidrehen, damit das Boot bei der Person bleibt und alle Luft holen, dann ohne Halse auf einem Raumschotskurs weg, wenden und auf einem Anliegerkurs (close reach) zurück – dort lässt sich das Groß füllen zum Beschleunigen und killen zum Bremsen. Aufgenommen wird in Lee, achtern des Mastes.',
    setup: { task: 'frei', sails: true, crew: 2, wind: { kn: 12, fromDeg: 0, gust: 0.1 }, start: sailing(-55, 4.5), mob: { at: MOB_FALL, side: -1 } },
    steps: [
      ringStep(() => 'Dann beidrehen.'),
      {
        text: (a) => `Beidrehen: Groß dichtholen und wenden (${rudderLuff(a, true)}), ohne die Fockschot zu lösen – „halten“ bzw. C kurz antippen, die Fock bleibt back. Das Boot verliert Fahrt und bleibt in Carlas Nähe.`,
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
    intro: () => 'Der Quick-Stop der US Naval Academy (auch bei US Sailing und RORC) hält das Boot so nah wie möglich an der Person: sofort in den Wind, wenden mit backer Fock, im engen Bogen um sie herum, Vorsegel weg, halsen, zurück – vor allem raumschots und unter Spinnaker, wenn sonst in Sekunden Abstand entsteht.',
    setup: { task: 'frei', sails: true, crew: 2, wind: { kn: 12, fromDeg: 0, gust: 0.1 }, start: sailing(-140, 5), mob: { at: MOB_FALL, side: 1 } },
    steps: [
      ringStep(() => 'Dann sofort anluven.'),
      {
        text: (a) => `Bug in den Wind (${rudderLuff(a, true)}), bis Fock und Groß killen – das Boot bremst.`,
        check: (a) => absTwa(a) < 30,
      },
      {
        text: () => 'Weiterdrehen durch den Wind, die Fock bleibt back wie beim Beidrehen (C kurz antippen oder „halten“). Weiter abfallen, bis der Wind achterlicher als querab einfällt.',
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
        text: (a) => `Mit 45–60° zum Wind auf Carla zu und so nah wie möglich bei ihr anhalten. Beim Quick-Stop wird sie an der Luvseite an Bord geholt – mit der Rettungsschlinge (Lifesling), die man an ihrer Leine im Kreis um sie herumzieht. ${pickupText(true, 'luv')(a)}`,
        check: (a) => pickedUp(a, 0.5, 'luv'),
        hold: 2,
      },
    ],
    fail: mobFail(true),
    outro: 'Der Quick-Stop entfernt sich am wenigsten von der Person. Umstritten ist die Halse – mit weit gefiertem Baum kann sie schiefgehen, darum das Groß vorher mittschiffs. Andere Quellen nehmen die Person auch hier in Lee auf; mit der Rettungsschlinge ist Luv üblich.',
  },
  {
    id: 'mob-halbwind',
    title: 'Halsemanöver bei halbem Wind',
    tag: 'Mensch über Bord',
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
    intro: () => 'Ohne Halse und ohne Fockschot: mit halbem Wind weiter, wenden und mit backer Fock Fahrt abbauen, mit halbem Wind zurück und kurz vor der Person anluven. Das Groß bleibt dicht, das Boot krängt nach Lee – dort ist der Freibord niedriger, und Carla kommt leichter an Bord.',
    setup: { task: 'frei', sails: true, crew: 2, wind: { kn: 10, fromDeg: 0, gust: 0.1 }, start: sailing(-90, 4.5), mob: { at: MOB_FALL, side: -1 } },
    steps: [
      ringStep(() => 'Kurs halten.'),
      {
        text: () => 'Mit halbem Wind weitersegeln, bis drei, vier Bootslängen zwischen dir und Carla liegen.',
        check: (a) => !!a.mob && a.mob.dist > 3.5 * a.p.loa && absTwa(a) > 65 && absTwa(a) < 115,
      },
      {
        text: (a) => `Wenden (${rudderLuff(a, true)}), die Fock bleibt dabei back (C bzw. „halten“) – sie nimmt Fahrt aus dem Boot.`,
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
    intro: () => 'Beigedreht zur Person treiben: wenden, die Fock back stehen lassen, das Groß weit auffieren und das Ruder nach Luv. Das Boot liegt dann fast still und treibt langsam nach Lee – auf Carla zu. Auch einhand machbar.',
    setup: { task: 'frei', sails: true, crew: 2, wind: { kn: 10, fromDeg: 0, gust: 0.1 }, start: sailing(-50, 4), mob: { at: MOB_FALL, side: -1 } },
    steps: [
      ringStep(() => 'Dann sofort wenden.'),
      {
        text: (a) => `Wenden (${rudderLuff(a, true)}) und die Fockschot nicht lösen: „halten“ antippen (bleibt belegt) oder C gedrückt halten. Die Fock steht back.`,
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
