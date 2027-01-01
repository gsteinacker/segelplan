// Was als Nächstes anzutippen ist: Enno lässt in den Übungen die Stelle leuchten (Schalter „enno“, Plan O3 und O14).
// Nur Griffe, die man suchen muss: Leinen, Neutral, Rettungsring, Lampe, Fock. Gas und Ruder findet man, und wie viel davon, sagt der Text.
// Ohne DOM: main.ts sucht den Knopf dazu und läuft auch im Test.
import type { LineId } from './harbor';
import type { LessonApi } from './lessons';

/** tat: der große Knopf der gewählten Leine („ausbringen“, „los“, „belegen“ …) */
export type Griff = { leine: LineId; was: 'tat' | 'dicht' | 'fieren' } | 'neutral' | 'ring' | 'lampe' | 'fockback' | 'crew';
type Regel = (a: LessonApi) => Griff | null;

/** Die Springs gibt es je Seite einmal; die Crew nimmt die zur Landseite */
const ZWEITE: Partial<Record<LineId, LineId>> = { vorspring: 'vorspring2', achterspring: 'achterspring2', bucht: 'bucht2' };
const beide = (id: LineId): LineId[] => (ZWEITE[id] ? [id, ZWEITE[id]!] : [id]);
const unterwegs = (a: LessonApi, id: LineId) => a.mooring.lines[id].busy || !!a.mooring.lines[id].queued;
/** ausbringen: die erste der Leinen, die noch fehlt. „belegen“ leuchtet nur, wo es ein Schritt verlangt: Zu früh belegt, stoppt sie das Boot */
const aus = (...ids: LineId[]): Regel => (a) => { const id = ids.find((i) => !beide(i).some((x) => a.mooring.lines[x].att || unterwegs(a, x))); return id ? { leine: id, was: 'tat' } : null; };
/** nur belegen, was gerade ausläuft */
const belegen = (...ids: LineId[]): Regel => (a) => { const id = ids.find((x) => a.mooring.lines[x].running); return id ? { leine: id, was: 'tat' } : null; };
const los = (...ids: LineId[]): Regel => (a) => { const id = ids.flatMap(beide).find((x) => a.mooring.lines[x].att && !unterwegs(a, x)); return id ? { leine: id, was: 'tat' } : null; };
/** dichtholen, bis die Leine zieht (200 N wie in den Übungen) */
const dicht = (id: LineId, bis = 200): Regel => (a) => { const l = a.mooring.lines[id]; return l.att && !l.busy && l.att.tension < bis ? { leine: id, was: 'dicht' } : null; };
const fieren = (id: LineId): Regel => (a) => (a.mooring.lines[id].att ? { leine: id, was: 'fieren' } : null);
const neutral: Regel = (a) => (Math.abs(a.throttle) >= 0.04 ? 'neutral' : null);
const ring: Regel = (a) => (a.mob?.inWater && a.mob.ring === 'none' ? 'ring' : null);
const back: Regel = (a) => (a.up.head && !a.jibBack ? 'fockback' : null);
/** der Reihe nach: der erste Griff, der noch aussteht */
const folge = (...r: Regel[]): Regel => (a) => { for (const f of r) { const g = f(a); if (g) return g; } return null; };
const nichts: Regel = () => null;

const ANLEGEN_ABLANDIG = [aus('vorspring'), aus('vorspring'), nichts, folge(aus('vor-bb', 'achter-bb'), neutral)];
const SCHLEUSE_FEST = folge(aus('vor-stb', 'achter-stb'), neutral);
const ALLES_LOS = los('vor-stb', 'achter-stb', 'vor-bb', 'achter-bb');

/** je Übung eine Regel je Schritt; Übungen, in denen man nur steuert, fehlen */
export const ZEIGEN: Record<string, Regel[]> = {
  vorspring: [los('vor-stb', 'achter-stb'), los('achterspring'), nichts, folge(neutral, los('vorspring'))],
  achterspring: [los('vor-stb', 'achter-stb'), los('vorspring'), nichts, folge(neutral, los('achterspring'))],
  'eindampfen-fehler': [los('vor-stb', 'achter-stb', 'achterspring'), nichts, nichts, folge(neutral, los('vorspring'))],
  'box-raus': [los('vor-bb', 'achter-bb'), fieren('achter-stb'), los('achter-stb')],
  ablandig: ANLEGEN_ABLANDIG,
  'box-seitenwind': [aus('achter-stb'), aus('achter-bb', 'vor-bb'), folge(belegen('achter-stb', 'achter-bb'), neutral)],
  'box-rueckwaerts': [aus('vor-bb', 'vor-stb'), folge(aus('achter-bb'), belegen('vor-bb', 'vor-stb'))],
  'box-ausleger': [nichts, aus('mittel-bb'), nichts, folge(aus('vor-bb', 'vor-stb'), neutral)],
  boje: [aus('vor-stb'), aus('vor-stb'), neutral],
  paeckchen: [aus('vor-stb', 'achter-stb'), aus('vor-stb', 'achter-stb'), folge(aus('vorspring'), neutral)],
  mittelklampe: [aus('mittel-bb'), nichts, folge(aus('vor-bb', 'achter-bb'), neutral)],
  kraeftedreieck: [aus('bucht'), nichts, folge(aus('vor-bb', 'achter-bb'), neutral)],
  'slip-ablegen': [los('vorspring', 'achterspring'), los('vor-stb', 'achter-stb'), nichts, nichts],
  verholen: [() => 'crew', nichts, dicht('vor-bb'), nichts],
  'wenden-dalben': [belegen('vor-bb'), nichts, folge(neutral, los('vor-bb'))],
  liegeplatz: [nichts, aus('achter-stb'), aus('achter-bb', 'vor-bb'), folge(belegen('achter-stb', 'achter-bb'), neutral)],
  klarmachen: [nichts, nichts, folge(aus('vor-bb', 'achter-bb'), neutral)],
  manoeverplan: [nichts, nichts, nichts, ...ANLEGEN_ABLANDIG],
  'leinen-reihenfolge': [nichts, aus('vor-bb'), folge(aus('achter-bb'), neutral)],
  schleuse: [nichts, SCHLEUSE_FEST, nichts, nichts, ALLES_LOS],
  'schleuse-auf-strom': [nichts, SCHLEUSE_FEST, nichts, nichts, ALLES_LOS],
  'schleuse-ab-strom': [nichts, SCHLEUSE_FEST, nichts, nichts, ALLES_LOS],
  'schleuse-ab-wenig': [nichts, SCHLEUSE_FEST, nichts, nichts, ALLES_LOS],
  ankern: [nichts, folge(aus('anker'), (a) => ((a.mooring.lines.anker.att?.length ?? 0) >= 15 ? belegen('anker')(a) : null)), nichts, neutral],
  'einlaufen-nacht': [nichts, nichts, nichts, (a) => (a.lampe.an ? null : 'lampe'), nichts, aus('vor-bb', 'achter-bb'), neutral],
  muring: [nichts, aus('achter-bb', 'achter-stb'), folge((a) => (a.mooring.lines.muring.att ? null : neutral(a)), aus('muring'), dicht('muring')), neutral],
  'muring-ab': [los('muring'), los('achter-bb', 'achter-stb'), nichts],
  'boje-segel': [aus('vor-stb'), aus('vor-stb'), nichts],
  'mob-motor': [ring], 'mob-williamson': [ring], 'mob-q-wende': [ring], 'mob-rya': [ring, back], 'mob-quickstop': [ring, nichts, back], 'mob-halbwind': [ring], 'mob-hamburger': [ring, nichts, back], 'mob-muenchner': [ring, back, back],
};
export const griffJetzt = (id: string, schritt: number, a: LessonApi): Griff | null => ZEIGEN[id]?.[schritt]?.(a) ?? null;
