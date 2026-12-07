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
}

export interface LessonStep {
  text: (a: LessonApi) => string;
  check: (a: LessonApi) => boolean;
  /** so lange muss die Bedingung erfüllt sein (s) */
  hold?: number;
}

export const LESSON_TAGS = ['Grundlagen', 'Ablegen', 'Anlegen', 'Segeln'] as const;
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
];
