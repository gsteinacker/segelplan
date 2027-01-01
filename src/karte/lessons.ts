// Lektionen zur Kursbeschickung: Erklärung, Beispiel, Übungsaufgaben mit Prüfung je Feld (mit Diagnose typischer
// Fehler und Folgefehlern) und – wo es passt – einer Probefahrt, die den eingegebenen Steuerkurs wirklich fährt.

import { DepthGrid, fmtLat, fmtLon, lightLabel, rhumb, s, type ChartData, type ChartMeta, type Mark, type Projection } from './chart';
import { spriteSvg } from './tools';
import { flowAxis, whereIs } from './revier';
import { karte, revier } from './reviere';
import { anschlussBeispielText, bezugsName, BEZUGSORTE, kurvenFaktor, tidesOfDay, tidesOfDayAt } from './gezeitenbuch';
import { BEZUG, STROM, gezeitengebiet, heightDiffs, hoeheAmOrt, type TideStation, HUB_NEAP, HUB_SPRING, NEAP, STATIONS, streamField } from '../physics/tide';
import { el } from '../ui/controls';
import { geoSicht } from './lights';
import { beschreibe, markeBei, waehlbar } from './marken';
import type { RadarLage } from './radar';
import { radarZeichen } from './radarbild';
import { aspekt, aspektName, fahrzeug, FAHRZEUGE, koerperText, lichterText, type Fahrzeug } from './kvr/fahrzeuge';
import { spiele } from './kvr/schall';
import { FLAGGEN, flaggenBild } from './kvr/flaggen';
import {
  ablAt, ablSet, adiff, bwFor, DEVIATION, fmtCourse, fmtEW, fmtNm, fmtSigned, fmtTime, mgkFromMwk, mwFor, norm,
  parseCourse, parseNm, parseSigned, parseTime, variationIn, windName, windSide,
  fmtKn, holdAgainst, overGround, parseKn, type Current,
} from './course';
import { zaehle } from '../ui/zaehler';
import { stromSkizze, stromSkizzeVor } from './szenario/skizze';
import { rautenTabelle, stundeText } from './stromrauten';
import { SCHEINE, scheineVon, scheinInfo, type Schein } from './scheine';

type V = [number, number];
type Key = 'MgK' | 'Abl' | 'mwK' | 'Mw' | 'rwK' | 'BW' | 'KdW' | 'BS' | 'KueG' | 'FueG' | 'dist' | 'eta'
  | 'MgP' | 'mwP' | 'rwP' | 'rwP1' | 'rwP2' | 'rwP3' | 'pos' | 'Abl1' | 'Abl2' | 'Abl3' | 'Abl4'
  | 'wt' | 'uk' | 'mk' | 'sl' | 'dw' | 'StR' | 'StG'
  | 'HWZ' | 'HWH' | 'NWZ' | 'NWH' | 'GH' | 'BH' | 'TZ'
  | 'VR' | 'VB' | 'FH' | 'NT' | 'KA' | 'SW' | 'ART' | 'SEITE' | 'KEN' | 'GPS' | 'LS'
  | 'TB' | 'KT' | 'LINIE' | 'AG' | 'TS' | 'SD' | 'TA' | 'KL' | 'LH'
  | 'CPA' | 'TCPA' | 'GK' | 'GF'
  | 'LM' | 'LP' | 'AM' | 'AP' | 'GM' | 'GS' | 'GP' | 'TUN' | 'NZ' | 'KE' | 'AB' | 'BIS' | 'VS' | 'VSR' | 'NWT'
  | 'TYP' | 'ASP' | 'PF' | 'REG' | 'KG';
type Kind = 'course' | 'signed' | 'nm' | 'kn' | 'time' | 'pos' | 'm' | 'clock' | 'choice' | 'mark';
const ROWS: Record<Key, { short: string; long: string; kind: Kind; ph: string }> = {
  MgK: { short: 'MgK', long: 'Magnetkompasskurs (Steuerkurs)', kind: 'course', ph: '000' },
  Abl: { short: 'Abl', long: 'Ablenkung', kind: 'signed', ph: '±0' },
  mwK: { short: 'mwK', long: 'missweisender Kurs', kind: 'course', ph: '000' },
  Mw: { short: 'Mw', long: 'Missweisung', kind: 'signed', ph: '±0' },
  rwK: { short: 'rwK', long: 'rechtweisender Kurs', kind: 'course', ph: '000' },
  BW: { short: 'BW', long: 'Beschickung für Wind (Abdrift)', kind: 'signed', ph: '±0' },
  KdW: { short: 'KdW', long: 'Kurs durchs Wasser', kind: 'course', ph: '000' },
  BS: { short: 'BS', long: 'Beschickung für Strom', kind: 'signed', ph: '±0' },
  KueG: { short: 'KüG', long: 'Kurs über Grund', kind: 'course', ph: '000' },
  FueG: { short: 'FüG', long: 'Fahrt über Grund', kind: 'kn', ph: '0,0' },
  dist: { short: 'Dist', long: 'Distanz', kind: 'nm', ph: '0,0' },
  eta: { short: 'Ankunft', long: 'voraussichtliche Ankunftszeit', kind: 'time', ph: 'hh:mm' },
  MgP: { short: 'MgP', long: 'Magnetkompasspeilung', kind: 'course', ph: '000' },
  mwP: { short: 'mwP', long: 'missweisende Peilung', kind: 'course', ph: '000' },
  rwP: { short: 'rwP', long: 'rechtweisende Peilung', kind: 'course', ph: '000' },
  rwP1: { short: 'rwP 1', long: 'rechtweisende Peilung zu P1', kind: 'course', ph: '000' },
  rwP2: { short: 'rwP 2', long: 'rechtweisende Peilung zu P2', kind: 'course', ph: '000' },
  rwP3: { short: 'rwP 3', long: 'rechtweisende Peilung zu P3', kind: 'course', ph: '000' },
  pos: { short: 'Ort', long: 'beobachteter Ort', kind: 'pos', ph: '📍 in die Karte' },
  Abl1: { short: 'Abl 1', long: 'Ablenkung beim 1. Lauf', kind: 'signed', ph: '±0' },
  Abl2: { short: 'Abl 2', long: 'Ablenkung beim 2. Lauf', kind: 'signed', ph: '±0' },
  Abl3: { short: 'Abl 3', long: 'Ablenkung beim 3. Lauf', kind: 'signed', ph: '±0' },
  Abl4: { short: 'Abl 4', long: 'Ablenkung beim 4. Lauf', kind: 'signed', ph: '±0' },
  wt: { short: 'Tiefe', long: 'Wassertiefe dort jetzt', kind: 'm', ph: '0,0' },
  uk: { short: 'u. Kiel', long: 'Wasser unter dem Kiel', kind: 'm', ph: '0,0' },
  mk: { short: 'min. KT', long: 'Mindest-Kartentiefe auf dem Weg', kind: 'm', ph: '0,0' },
  sl: { short: 'Linie', long: 'Tiefenlinie als Sicherheitslinie', kind: 'm', ph: '0' },
  dw: { short: 'Logge', long: 'Strecke durchs Wasser (Logge)', kind: 'nm', ph: '0,0' },
  StR: { short: 'StR', long: 'Stromrichtung (wohin er setzt)', kind: 'course', ph: '000' },
  StG: { short: 'StG', long: 'Stromgeschwindigkeit', kind: 'kn', ph: '0,0' },
  HWZ: { short: 'HWZ', long: 'Hochwasserzeit (Bordzeit)', kind: 'clock', ph: 'hh:mm' },
  HWH: { short: 'HWH', long: 'Hochwasserhöhe über SKN', kind: 'm', ph: '0,0' },
  NWZ: { short: 'NWZ', long: 'Niedrigwasserzeit (Bordzeit)', kind: 'clock', ph: 'hh:mm' },
  NWH: { short: 'NWH', long: 'Niedrigwasserhöhe über SKN', kind: 'm', ph: '0,0' },
  GH: { short: 'H', long: 'Höhe der Gezeit über SKN', kind: 'm', ph: '0,0' },
  BH: { short: 'H min', long: 'benötigte Höhe der Gezeit', kind: 'm', ph: '0,0' },
  TZ: { short: 'ab', long: 'frühestens ab (Bordzeit)', kind: 'clock', ph: 'hh:mm' },
  VR: { short: 'Vers.', long: 'Besteckversetzung: Richtung', kind: 'course', ph: '000' },
  VB: { short: 'Betrag', long: 'Besteckversetzung: Betrag', kind: 'nm', ph: '0,0' },
  FH: { short: 'Höhe', long: 'Feuerhöhe', kind: 'm', ph: '0' },
  NT: { short: 'Trw.', long: 'Nenntragweite', kind: 'nm', ph: '0' },
  KA: { short: 'geogr.', long: 'geografische Sichtweite (Kimmabstand)', kind: 'nm', ph: '0,0' },
  SW: { short: 'Sicht', long: 'ab welchem Abstand das Feuer zu sehen ist', kind: 'nm', ph: '0,0' },
  ART: { short: 'Art', long: 'Art des Zeichens', kind: 'choice', ph: '' },
  SEITE: { short: 'passieren', long: 'wie du es passierst', kind: 'choice', ph: '' },
  KEN: { short: 'Kennung', long: 'Kennung', kind: 'choice', ph: '' },
  GPS: { short: 'GPS', long: 'Passt die GPS-Position?', kind: 'choice', ph: '' },
  LS: { short: 'Sektor', long: 'Wo bist du – und wohin?', kind: 'choice', ph: '' },
  TB: { short: 'bis', long: 'spätestens bis (Bordzeit)', kind: 'clock', ph: 'hh:mm' },
  KT: { short: 'KT', long: 'Kartentiefe der Lotung', kind: 'm', ph: '0,0' },
  LINIE: { short: 'Linie', long: 'Tiefenlinie, an der du stehst', kind: 'choice', ph: '' },
  AG: { short: 'Alter', long: 'Alter der Gezeit', kind: 'choice', ph: '' },
  TS: { short: 'Stieg', long: 'Tidenstieg (NW → HW)', kind: 'm', ph: '0,0' },
  SD: { short: 'Dauer', long: 'Steigdauer (NW → HW)', kind: 'time', ph: 'h:mm' },
  TA: { short: 'auf', long: 'Boot sitzt auf (Bordzeit)', kind: 'clock', ph: 'hh:mm' },
  KL: { short: 'Kette', long: 'Kettenlänge mindestens', kind: 'm', ph: '0' },
  LH: { short: 'Luft', long: 'Luft zwischen Mast und Brücke', kind: 'm', ph: '0,0' },
  CPA: { short: 'CPA', long: 'nächster Passierabstand (CPA)', kind: 'nm', ph: '0,0' },
  TCPA: { short: 'TCPA', long: 'Zeitpunkt des CPA (Bordzeit)', kind: 'clock', ph: 'hh:mm' },
  GK: { short: 'KüG Ziel', long: 'Kurs des anderen Fahrzeugs', kind: 'course', ph: '000' },
  GF: { short: 'FüG Ziel', long: 'Fahrt des anderen Fahrzeugs', kind: 'kn', ph: '0,0' },
  LM: { short: 'Leitmarke', long: 'Leitmarke', kind: 'mark', ph: '🎯 in der Karte' },
  LP: { short: 'rwP', long: 'Peilung zur Leitmarke', kind: 'course', ph: '000' },
  AM: { short: 'Abbiegen', long: 'Abbiegemarke', kind: 'mark', ph: '🎯 in der Karte' },
  AP: { short: 'rwP', long: 'Peilung zur Abbiegemarke am Wegpunkt', kind: 'course', ph: '000' },
  GM: { short: 'Marke', long: 'Marke für die Gefahrenpeilung', kind: 'mark', ph: '🎯 in der Karte' },
  GS: { short: 'Seite', long: 'Gefahrenpeilung', kind: 'choice', ph: '' },
  GP: { short: 'rwP', long: 'Grenzpeilung', kind: 'course', ph: '000' },
  TYP: { short: 'Fahrzeug', long: 'Was ist das für ein Fahrzeug?', kind: 'choice', ph: '' },
  ASP: { short: 'Seite', long: 'Welche Seite siehst du?', kind: 'choice', ph: '' },
  PF: { short: 'Wer', long: 'Wer weicht aus?', kind: 'choice', ph: '' },
  REG: { short: 'Regel', long: 'Nach welcher Regel?', kind: 'choice', ph: '' },
  KG: { short: 'Gefahr', long: 'Besteht Kollisionsgefahr?', kind: 'choice', ph: '' },
  TUN: { short: 'Was tun', long: 'Was tust du?', kind: 'choice', ph: '' },
  NZ: { short: 'Signal', long: 'Welches Signal?', kind: 'choice', ph: '' },
  KE: { short: 'kentert', long: 'Strom wird günstig ab (Bordzeit)', kind: 'clock', ph: 'hh:mm' },
  AB: { short: 'Abfahrt', long: 'Abfahrt (Bordzeit)', kind: 'clock', ph: 'hh:mm' },
  BIS: { short: 'bis', long: 'spätestens bis (Bordzeit)', kind: 'clock', ph: 'hh:mm' },
  VS: { short: 'Versatz', long: 'Stromversatz über die ganze Strecke', kind: 'nm', ph: '0,0' },
  VSR: { short: 'nach', long: 'Richtung des Stromversatzes', kind: 'course', ph: '000' },
  NWT: { short: 'Tiefe NW', long: 'Wassertiefe beim folgenden NW', kind: 'm', ph: '0,0' },
};
const RUNS: Key[] = ['Abl1', 'Abl2', 'Abl3', 'Abl4'];
/** Ortssymbole der Kartenarbeit: beobachteter Ort (Kreis mit Punkt), Koppelort (Strich quer zur Kurslinie), gegisster Ort (Dreieck) */
export type Sym = 'ob' | 'ko' | 'go';
export const POS_COLOUR = '#e8590c';
/** Ortssymbol; along: Richtung der Kurslinie (für den Koppelstrich) */
export function posSymbol(p: V, sym: Sym, colour: string, along?: V, halo = false): SVGElement[] {
  const [x, y] = p;
  const mk = (stroke: string, w: number): SVGElement[] => {
    if (sym === 'ko') {
      const l = Math.hypot(along?.[0] ?? 0, along?.[1] ?? 1) || 1, n: V = along ? [-along[1] / l, along[0] / l] : [1, 0], h = 2.4;
      return [s('path', { d: `M${x - n[0] * h} ${y - n[1] * h}L${x + n[0] * h} ${y + n[1] * h}`, stroke, 'stroke-width': w + 0.15, fill: 'none', 'stroke-linecap': 'round' })];
    }
    if (sym === 'go') {
      const r = 2.2, pts = [0, 120, 240].map((a) => [x + Math.sin((a * Math.PI) / 180) * r, y - Math.cos((a * Math.PI) / 180) * r].join(' '));
      return [s('path', { d: `M${pts.join('L')}Z`, stroke, 'stroke-width': w, fill: 'none', 'stroke-linejoin': 'round' })];
    }
    return [s('circle', { cx: x, cy: y, r: 1.8, fill: 'none', stroke, 'stroke-width': w })];
  };
  return [...(halo ? mk('#fff', 1.1) : []), ...mk(colour, 0.5), ...(halo ? [s('circle', { cx: x, cy: y, r: 0.65, fill: '#fff' })] : []), s('circle', { cx: x, cy: y, r: 0.4, fill: colour })];
}
/** Tiefenlinien der Karte */
const CONTOURS = [2, 5, 10, 20];
const fmtM = (v: number) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1).replace('.', ',')} m`;
function parseM(s: string): number | null {
  const m = s.trim().replace('−', '-').match(/^([+-]?\d+(?:[.,]\d+)?)\s*m?$/);
  return m ? parseFloat(m[1].replace(',', '.')) : null;
}
/** gegebener Wert in der Schreibweise seines Felds (für den Notizzettel) */
function fmtWert(k: Key, v: number): string {
  switch (ROWS[k].kind) {
    case 'course': return fmtCourse(v);
    case 'signed': return fmtSigned(v);
    case 'kn': return `${kn(r1(v))} kn`;
    case 'nm': return fmtNm(v);
    case 'time': return fmtTime(v);
    case 'm': return fmtM(v);
    default: return String(v);
  }
}
const PEIL: Key[] = ['rwP1', 'rwP2', 'rwP3'];
const SCHEMA: Key[] = ['MgK', 'Abl', 'mwK', 'Mw', 'rwK', 'BW', 'KdW', 'BS', 'KueG', 'FueG', 'dist', 'eta'];

interface Task {
  a?: V; b?: V;
  text: string[];
  given: Partial<Record<Key, number>>;
  truth: Partial<Record<Key, number>>;
  wind?: { from: number; leeway: number };
  current?: Current;
  fdw?: number; dep?: number;
  /** verstrichene Zeit (min) zwischen zwei Orten */
  dt?: number;
  /** Kartenkurs (nicht gerundet) für die Probefahrt */
  course?: number; nm?: number;
  /** Peilobjekte (P1 …) mit der abgelesenen Peilung (Handpeilkompass: schon mwP, sonst MgP) */
  objs?: { p: V; name: string; read: number; hand: boolean }[];
  /** gesuchter Ort (Kartenmillimeter) */
  fix?: V;
  /** Flachwasser: Kartentiefe, Wasserstand, Tiefgang, Sicherheitsabstand (m) */
  shallow?: { kt: number; lv: number; draft: number; sec: number };
  /** welche Art Ort gesucht ist (für das Symbol) */
  sym?: Sym;
  /** Läufe durch die Deckpeilung: anliegender Kurs und abgelesene Kompasspeilung */
  runs?: { mgk: number; mgp: number }[];
  /** typische Fehlorte mit Erklärung */
  alt?: { p: V; msg: string }[];
  /** Zeichnung der Lösung */
  /** Lösungszeichnung; heads: Pfeilspitzen (1 Kurs durchs Wasser, 2 Kurs über Grund, 3 Strom); sym: Ortssymbol */
  sol?: { lines: { a: V; b: V; colour: string; label?: string; dash?: boolean; arrow?: boolean; heads?: number }[]; marks?: { p: V; label: string; sym?: Sym; along?: V; off?: V }[] };
  /** eigene Prüfung und Erklärung je Feld (Gezeitenaufgaben) */
  custom?: Partial<Record<Key, { check: (v: number) => Res; explain: string }>>;
  /** Auswahlfelder: Antworten (Index ist der Wert) */
  choices?: Partial<Record<Key, string[]>>;
  /** hervorgehobenes Zeichen in der Karte (Kartenmillimeter) */
  mark?: V;
  /** Untiefe, die frei bleiben soll (Kartenmillimeter) */
  gefahr?: V;
  /** Radarbild zur Aufgabe: Lage des Schiffs, Ziele, Bereich */
  radar?: RadarLage;
  /** Toleranz für den Ort (sm), wenn er abgelesen statt konstruiert wird */
  posTol?: number;
  /** Rundumblick zur Aufgabe (KVR): Lage, Tag/Nacht/Nebel, andere Fahrzeuge */
  pano?: PanoLage;
  /** Schallsignal zur Aufgabe (Folge wie in kvr/fahrzeuge.ts) */
  schall?: string;
  /** Bild zur Aufgabe (z. B. eine Flagge) */
  bild?: () => Element;
  /** Rundumblick zu späteren Zeitpunkten (z. B. Peilen über die Zeit): Knopfbeschriftung und Lage */
  panoFolge?: { label: string; lage: PanoLage }[];
}
interface Lesson {
  id: string; title: string;
  intro: string[]; rule?: string; example?: string;
  /** Abschnitt im Bücherschapp zum Nachlesen */
  buch?: { id: string; anker: string };
  rows: Key[];
  /** von der Karte zum Kompass (down) oder umgekehrt (up) */
  dir: 'down' | 'up';
  /** Werte, die aus der Karte abgenommen werden */
  fromChart?: Key[];
  /** zeichnerisch ermittelte Werte mit Toleranz (Grad) */
  tol?: Partial<Record<Key, number>>;
  /** Reihenfolge der gesuchten Werte, falls abweichend */
  order?: Key[];
  probe?: boolean; dev?: boolean;
  /** Peilung mit dem Steuerkompass: Ablenkung beim anliegenden MgK */
  peil?: boolean;
  /** Hinweis bei falscher Distanz und Erklärung von Distanz und Ort in der Lösung */
  distHint?: string; distExplain?: string; posHint?: string; posExplain?: string;
  make(c: Ctx): Task;
  /** nur im Gezeitenrevier (tide) bzw. nur ohne Gezeiten (ostsee) */
  only?: 'tide' | 'ostsee';
  /** nur, wenn die Karte das hergibt (z. B. ein Verkehrstrennungsgebiet) */
  needs?: (d: ChartData) => boolean;
}
interface Ctx {
  meta: ChartMeta; year: number; date: string; route(): Route; fix(n: number): Fix;
  /** Strecke A→B mit einem Strom entlang des Fahrwassers, der den Kurs von der Seite trifft */
  currentRoute(fdw: number): { r: Route; cur: Current };
  /** Strom am Ort: entlang der Wasserachse, Richtung zufällig (Flut oder Ebbe) */
  flowAt(p: V, rate: number): Current;
  /** grobe Ortsangabe, z. B. „rund 2 sm nördlich von Marstal“ */
  where(p: V): string;
  /** Vektor (Richtung, sm) in Kartenmillimetern bei einem Punkt */
  vec(deg: number, nm: number, at: V): V;
  /** zwei Peilungen von einer gesegelten Strecke aus (Versegelungspeilung) */
  running(): Running;
  /** Breite eines Punkts */
  lat(p: V): number;
  /** zufälliger Punkt im Wasser mit mindestens d m Kartentiefe */
  water(d: number): { lon: number; lat: number; p: V };
  /** Kartenposition (mm) zu Länge und Breite */
  at(lon: number, lat: number): V;
  /** Kartendaten des Reviers */
  data: ChartData;
  /** Kartentiefe (m) an einem Kartenpunkt */
  depthAt(p: V): number;
  /** Länge und Breite eines Kartenpunkts */
  ll(p: V): { lon: number; lat: number };
  /** liegt der Punkt an Land (gezeichnete Küste)? */
  onLand(p: V): boolean;
  /** Richtfeuerpaar mit freiem Wasser in der Linie */
  deck(): { front: { p: V; name: string }; rear: { p: V; name: string }; brg: number; sea: V };
}
interface Running { s0: V; s1: V; course: number; nm: number; o1: { p: V; name: string; brg: number }; o2: { p: V; name: string; brg: number }; same: boolean }
const add = (p: V, v: V): V => [p[0] + v[0], p[1] + v[1]];
const r1 = (v: number) => Math.round(v * 10) / 10;
const logNm = (v: number) => v.toFixed(1).replace('.', ',');
interface Fix { ship: V; objs: { p: V; name: string; brg: number }[] }
interface Route { a: V; b: V; aName: string; bName: string; course: number; nm: number }

/** Tiefgang des Übungsboots (m) */
export const DRAFT = 1.9;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const rint = (a: number, b: number) => Math.floor(rnd(a, b + 1));
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

const shuffle = <T,>(xs: T[]) => xs.map((x) => ({ x, r: Math.random() })).sort((a, b) => a.r - b.r).map((y) => y.x);
/** Strom entlang der Wasserachse am Ort (axis 0–180°, Richtung je nach Tide beliebig), gegen den man noch gut
 *  vorhalten kann und der den Kurs spürbar von der Seite trifft; null, wenn es auf diesem Kurs keinen gibt */
function someCurrent(kueg: number, fdw: number, axis: number): Current | null {
  for (const dir of shuffle([axis, axis + 180])) for (const dev of shuffle([-15, -10, -5, 0, 5, 10, 15])) for (const rate of shuffle([0.5, 1, 1, 1.5, 1.5, 2])) {
    const c = { set: norm(Math.round((dir + dev) / 5) * 5), rate };
    const h = holdAgainst(kueg, fdw, c), rel = Math.abs(adiff(c.set, kueg));
    if (h && h.fueg > 2 && rel > 25 && rel < 155) return c;
  }
  return null;
}
const kn = (v: number) => String(v).replace('.', ',');

// ── Standlinien ────────────────────────────────────────────────────────
const dirV = (deg: number): V => [Math.sin((deg * Math.PI) / 180), -Math.cos((deg * Math.PI) / 180)];
/** Schnitt zweier Standlinien: das Boot peilt Objekt o in Richtung b, steht also auf o − t·d(b) */
function crossAt(o1: V, b1: number, o2: V, b2: number): V | null {
  const d1 = dirV(b1), d2 = dirV(b2), det = d2[0] * d1[1] - d1[0] * d2[1];
  if (Math.abs(det) < 1e-6) return null;
  const rx = o1[0] - o2[0], ry = o1[1] - o2[1], t1 = (d2[0] * ry - rx * d2[1]) / det;
  return [o1[0] - t1 * d1[0], o1[1] - t1 * d1[1]];
}
/** Ort aus zwei Peilungen (Schnittpunkt) oder drei (Mitte des Fehlerdreiecks) */
function fixFrom(objs: V[], brgs: number[]): V | null {
  const xs: V[] = [];
  for (let i = 0; i < objs.length; i++) for (let j = i + 1; j < objs.length; j++) { const x = crossAt(objs[i], brgs[i], objs[j], brgs[j]); if (!x) return null; xs.push(x); }
  return [xs.reduce((a, x) => a + x[0], 0) / xs.length, xs.reduce((a, x) => a + x[1], 0) / xs.length];
}
function inTriangle(p: V, [a, b, c]: V[]): boolean {
  const s = (u: V, v: V, w: V) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
  const d1 = s(a, b, p), d2 = s(b, c, p), d3 = s(c, a, p);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}
/** Steuerkurs mit deutlicher Ablenkung, die sich von der bei den Peilrichtungen unterscheidet */
function peilCourse(mgps: (abl: number) => number[]): { MgK: number; abl: number } {
  for (let i = 0; ; i++) {
    const MgK = rint(0, 71) * 5, abl = ablAt(MgK);
    if (abl === 0 && i < 100) continue;
    if (i < 200 && mgps(abl).some((p) => ablSet(p).includes(abl))) continue;
    return { MgK, abl };
  }
}
const someTime = () => fmtTime(rint(8 * 12, 17 * 12) * 5);

/** Wind seitlich zum Kurs (40–130° von vorn, von Bb oder Stb), als Strich der 16-teiligen Rose */
function sideWind(course: number): number {
  for (;;) {
    const w = Math.round(norm(course + pick([-1, 1]) * rnd(40, 130)) / 22.5) * 22.5;
    const rel = Math.abs(adiff(w, course));
    if (rel >= 40 && rel <= 135) return norm(w);
  }
}

const ALL_LESSONS: Lesson[] = [
  {
    id: 'kurs', title: 'Kurs und Distanz aus der Karte',
    intro: [
      'Ein Kurs, den du in der Seekarte abnimmst, ist rechtweisend: er bezieht sich auf geographisch Nord, also auf die Meridiane (die senkrechten Gitterlinien). Darum heißt er rechtweisender Kurs (rwK).',
      'So geht es: Mit dem Bleistift an der Dreieckskante eine Linie von A nach B ziehen. Das Kursdreieck mit der langen Kante auf die Linie legen und so verschieben, dass ein Meridian durch den Mittelpunkt der Skala läuft. Wo der Meridian die Gradskala schneidet, steht der Kurs. Kurs nach Osten (Ziel rechts): schwarze Zahl, nach Westen: rote Zahl.',
      'Die Distanz greifst du mit dem Zirkel ab und misst sie an der Breitenskala am Kartenrand – auf der Höhe der Strecke: eine Bogenminute der Breite ist eine Seemeile. Die Längenskala oben und unten ist dafür nicht brauchbar.',
    ],
    rule: 'Kurs dreistellig angeben (047°), Distanz auf 0,1 sm.',
    rows: ['rwK', 'dist'], dir: 'down', fromChart: ['rwK', 'dist'],
    make(c) {
      const r = c.route();
      return {
        a: r.a, b: r.b, course: r.course, nm: r.nm,
        text: [`Von A (${r.aName}) nach B (${r.bName}).`, 'Bestimme den rechtweisenden Kurs und die Distanz.'],
        given: {}, truth: { rwK: Math.round(r.course) % 360, dist: r.nm },
      };
    },
  },
  {
    id: 'mw', title: 'Missweisung',
    intro: [
      'Der Magnetkompass zeigt nicht nach geographisch Nord, sondern nach magnetisch Nord. Den Winkel dazwischen nennt man Missweisung (Mw). Sie hängt vom Ort ab und ändert sich langsam von Jahr zu Jahr.',
      'In der Kompassrose der Karte steht die Missweisung mit dem Jahr, für das sie gilt, und der jährlichen Änderung. Für heute rechnest du sie hoch und rundest auf ganze Grad. Der innere Ring der Rose ist um die Missweisung gedreht – er zeigt missweisende Richtungen.',
      'Vorzeichen: östliche Missweisung (E) ist +, westliche (W) ist −.',
    ],
    rule: 'Von der Karte zum Kompass wird abgezogen:  mwK = rwK − Mw',
    example: 'Beispiel: In der Rose steht „3°24′E 2019 (8′E jährlich)“. Bis 2026 sind es 7 Jahre × 8′ = 56′, also 3°24′ + 56′ = 4°20′ E ≈ +4°. Bei rwK 100° ist der mwK = 100° − 4° = 096°.',
    rows: ['mwK', 'Mw', 'rwK'], dir: 'down',
    make(c) {
      const rwK = rint(0, 359), Mw = mwFor(c.meta, c.year);
      return {
        text: [`Rechtweisender Kurs ${fmtCourse(rwK)}, heute ist der ${c.date}.`, 'Welcher missweisende Kurs ergibt sich?'],
        given: { rwK }, truth: { Mw, mwK: norm(rwK - Mw) },
      };
    },
  },
  {
    id: 'abl', title: 'Ablenkung',
    intro: [
      'Auch an Bord wird der Kompass abgelenkt – durch Motor, Kiel, Elektrik, Lautsprecher. Diese Ablenkung (Abl, auch Deviation) ist auf jedem Kurs anders. Sie wird für jedes Boot ermittelt und in einer Ablenkungstabelle festgehalten. Vorzeichen wie bei der Missweisung: E +, W −.',
      'Die Tabelle ist nach dem Magnetkompasskurs (MgK) geordnet – genau den willst du aber erst ausrechnen. Darum: Ablenkung zunächst beim mwK nachsehen, damit den MgK ausrechnen und beim MgK nachprüfen. Steht dort ein anderer Wert, nimm diesen. Nimm jeweils den Eintrag zum nächstgelegenen Kurs.',
    ],
    rule: 'Von der Karte zum Kompass wird abgezogen:  MgK = mwK − Abl',
    example: 'Beispiel: mwK 092°. In der Tabelle steht bei 090°: +4° (E). MgK = 092° − 4° = 088°; bei 090° (dem nächsten Eintrag zu 088°) steht ebenfalls +4° – passt.',
    rows: ['MgK', 'Abl', 'mwK'], dir: 'down', dev: true,
    make() {
      const mwK = rint(0, 359), { mgk, abl } = mgkFromMwk(mwK);
      return {
        text: [`Missweisender Kurs ${fmtCourse(mwK)}.`, 'Welcher Kurs ist am Kompass des Übungsboots zu steuern?'],
        given: { mwK }, truth: { Abl: abl, MgK: mgk },
      };
    },
  },
  {
    id: 'kompass', title: 'Von der Karte zum Steuerkurs',
    intro: [
      'Jetzt alles der Reihe nach: Kurs aus der Karte, Missweisung aus der Kompassrose, Ablenkung aus der Tabelle – bis zum Kurs, den der Rudergänger am Kompass steuert.',
      'Im Rechenschema stehen die Kurse untereinander, die Beschickungen dazwischen. Von unten (Karte) nach oben (Kompass) wird abgezogen, von oben nach unten addiert.',
      'Zum Schluss kannst du eine Probefahrt machen: das Boot steuert deinen MgK, und du siehst, wo es ankommt.',
    ],
    rule: 'Karte → Kompass:  mwK = rwK − Mw,  MgK = mwK − Abl',
    rows: ['MgK', 'Abl', 'mwK', 'Mw', 'rwK'], dir: 'down', fromChart: ['rwK'], probe: true, dev: true,
    make(c) {
      const r = c.route(), rwK = Math.round(r.course) % 360, Mw = mwFor(c.meta, c.year), mwK = norm(rwK - Mw), { mgk, abl } = mgkFromMwk(mwK);
      return {
        a: r.a, b: r.b, course: r.course, nm: r.nm,
        text: [`Von A (${r.aName}) nach B (${r.bName}), heute ist der ${c.date}. Kein Wind, kein Strom.`, 'Welchen Kurs steuerst du nach dem Kompass?'],
        given: {}, truth: { rwK, Mw, mwK, Abl: abl, MgK: mgk },
      };
    },
  },
  {
    id: 'karte', title: 'Vom Kompass zur Karte',
    intro: [
      'Oft geht es andersherum: Du hast einen Kurs am Kompass gesteuert (oder eine Richtung am Kompass abgelesen) und willst ihn in die Karte zeichnen. Dann wird von oben nach unten addiert.',
      'Die Ablenkung liest du hier direkt beim MgK ab – der ist ja bekannt.',
    ],
    rule: 'Kompass → Karte:  mwK = MgK + Abl,  rwK = mwK + Mw',
    example: 'Beispiel: MgK 200°, nächster Eintrag in der Tabelle 195°: 2° W, also −2°. mwK = 200° − 2° = 198°; mit Mw +4° wird rwK = 202°.',
    rows: ['MgK', 'Abl', 'mwK', 'Mw', 'rwK'], dir: 'up', dev: true,
    make(c) {
      const MgK = rint(0, 359), Abl = ablAt(MgK), Mw = mwFor(c.meta, c.year), mwK = norm(MgK + Abl);
      return {
        text: [`Ihr habt nach Kompass ${fmtCourse(MgK)} gesteuert, heute ist der ${c.date}.`, 'Welchen rechtweisenden Kurs zeichnest du in die Karte?'],
        given: { MgK }, truth: { Abl, mwK, Mw, rwK: norm(mwK + Mw) },
      };
    },
  },
  {
    id: 'wind', title: 'Wind und Abdrift',
    intro: [
      'Wind von der Seite schiebt das Boot ein wenig seitlich weg: es fährt nicht genau dorthin, wohin der Bug zeigt. Der Winkel zwischen der Vorausrichtung (rwK) und dem Weg durchs Wasser (Kurs durchs Wasser, KdW) ist die Abdrift; im Schema heißt sie Beschickung für Wind (BW). Wie groß sie ist, hängt von Boot, Windstärke und Kurs zum Wind ab – meist weiß man es aus Erfahrung.',
      'Vorzeichen: Wind von Backbord schiebt das Boot nach Steuerbord, der KdW wird größer – BW ist +. Wind von Steuerbord: BW ist −.',
      'Ohne Strom ist der KdW die Linie in der Karte. Um sie zu fahren, hältst du gegen den Wind vor: der rwK liegt um die Abdrift weiter zum Wind hin.',
    ],
    rule: 'Karte → Kompass:  rwK = KdW − BW',
    example: 'Beispiel: KdW 090°, Wind aus N, Abdrift 5°. Bei Kurs Ost kommt Nordwind von Backbord, also BW = +5°, und rwK = 090° − 5° = 085° – der Bug zeigt etwas mehr nach Norden, in den Wind.',
    rows: ['rwK', 'BW', 'KdW'], dir: 'down',
    make() {
      const KdW = rint(0, 359), from = sideWind(KdW), leeway = rint(3, 8), BW = bwFor(from, KdW, leeway);
      return {
        wind: { from, leeway },
        text: [`Kurs durchs Wasser ${fmtCourse(KdW)}. Wind aus ${windName(from)}, Abdrift erfahrungsgemäß ${leeway}°.`, 'Welchen rechtweisenden Kurs musst du anliegen?'],
        given: { KdW }, truth: { BW, rwK: norm(KdW - BW) },
      };
    },
  },
  {
    id: 'alles', title: 'Alles zusammen: von A nach B',
    intro: [
      'Die ganze Kette mit Wind: Kurs und Distanz aus der Karte, Abdrift beschicken, Missweisung und Ablenkung – bis zum Steuerkurs, dazu die Ankunftszeit aus Distanz und Fahrt.',
      'Danach zeigt die Probefahrt, wohin dein Steuerkurs das Boot wirklich bringt.',
    ],
    rule: 'rwK = KdW − BW,  mwK = rwK − Mw,  MgK = mwK − Abl;  Fahrzeit = Distanz ÷ Fahrt',
    rows: ['MgK', 'Abl', 'mwK', 'Mw', 'rwK', 'BW', 'KdW', 'dist', 'eta'], dir: 'down', fromChart: ['KdW', 'dist'], probe: true, dev: true,
    make(c) {
      const r = c.route(), KdW = Math.round(r.course) % 360, from = sideWind(KdW), leeway = rint(3, 7), BW = bwFor(from, KdW, leeway);
      const rwK = norm(KdW - BW), Mw = mwFor(c.meta, c.year), mwK = norm(rwK - Mw), { mgk, abl } = mgkFromMwk(mwK);
      const fdw = pick([4, 4.5, 5, 5.5, 6, 6.5]), dep = rint(8 * 12, 15 * 12) * 5;
      return {
        a: r.a, b: r.b, course: r.course, nm: r.nm, wind: { from, leeway }, fdw, dep,
        text: [
          `Von A (${r.aName}) nach B (${r.bName}), heute ist der ${c.date}.`,
          `Abfahrt ${fmtTime(dep)} Uhr, Fahrt durchs Wasser ${String(fdw).replace('.', ',')} kn. Wind aus ${windName(from)}, Abdrift erfahrungsgemäß ${leeway}°. Kein Strom.`,
          'Welchen Kurs steuerst du nach dem Kompass, und wann bist du in B?',
        ],
        given: {}, truth: { KdW, dist: r.nm, BW, rwK, Mw, mwK, Abl: abl, MgK: mgk, eta: dep + (r.nm / fdw) * 60 },
      };
    },
  },
  {
    id: 'strom', title: 'Strom: Kurs und Fahrt über Grund',
    intro: [
      'Strom versetzt das Boot über Grund. Anders als der Wind schiebt er nicht das Boot durchs Wasser, sondern das ganze Wasser samt Boot. Darum unterscheidet man Kurs und Fahrt durchs Wasser (KdW, FdW) von Kurs und Fahrt über Grund (KüG, FüG).',
      'Achtung, Richtungsangabe: Strom wird mit der Richtung angegeben, wohin er setzt – „Strom 090°“ setzt nach Osten. Wind dagegen mit der Richtung, woher er kommt.',
      'Konstruktion (Stromdreieck für eine Stunde): Von A den KdW zeichnen, Länge = FdW in sm. An dessen Ende den Strom antragen: Richtung, wohin er setzt, Länge = Stromgeschwindigkeit in sm. Die Linie von A zu diesem Endpunkt ist der KüG, ihre Länge die FüG. Längen greifst du mit dem Zirkel an der Breitenskala ab.',
      'BS ist der Winkel vom KdW zum KüG: versetzt der Strom nach Steuerbord (KüG größer), ist BS +, nach Backbord −.',
    ],
    rule: 'KdW + BS = KüG;  im Stromdreieck gilt 1 kn ≙ 1 sm in einer Stunde',
    example: 'Beispiel: KdW 000°, FdW 5 kn, Strom setzt 090° mit 2 kn → KüG ≈ 022°, FüG ≈ 5,4 kn, BS = +22°.',
    rows: ['KdW', 'BS', 'KueG', 'FueG'], dir: 'up', order: ['KueG', 'FueG', 'BS'], tol: { KueG: 2 }, probe: true,
    make(c) {
      // KdW so gewählt, dass der Weg über Grund im tiefen Wasser bleibt (entlang einer geprüften Strecke)
      const fdw = pick([4, 4.5, 5, 5.5, 6]), { r, cur } = c.currentRoute(fdw);
      const KdW = Math.round(holdAgainst(r.course, fdw, cur)!.kdw) % 360;
      const g = overGround(KdW, fdw, cur), KueG = Math.round(g.kueg) % 360;
      return {
        a: r.a, fdw, current: cur, nm: r.nm,
        text: [`Du läufst von A (${r.aName}) mit KdW ${fmtCourse(KdW)} und FdW ${kn(fdw)} kn. Der Strom setzt ${fmtCourse(cur.set)} mit ${kn(cur.rate)} kn. Kein Wind.`,
          'Welchen Kurs und welche Fahrt über Grund machst du?'],
        given: { KdW }, truth: { KueG, FueG: g.fueg, BS: adiff(KueG, KdW) },
      };
    },
  },
  {
    id: 'vorhalten', title: 'Gegen den Strom vorhalten',
    intro: [
      'Meist ist es umgekehrt: Du willst von A nach B – der KüG ist die Linie in der Karte – und suchst den Kurs durchs Wasser, mit dem dich der Strom auf der Linie hält.',
      'Konstruktion: Kurslinie A–B zeichnen. Von A den Strom für eine Stunde antragen (Richtung, wohin er setzt, Länge = Stromgeschwindigkeit in sm). Den Zirkel auf die FdW (in sm) öffnen, in das Ende des Stromvektors einstechen und die Kurslinie schneiden. Die Richtung vom Stromende zum Schnittpunkt ist der KdW, die Strecke von A bis zum Schnittpunkt die FüG.',
      'Das Boot hält dabei gegen den Strom vor: BS = KüG − KdW. Die Fahrzeit rechnest du mit der Fahrt über Grund.',
    ],
    rule: 'KdW = KüG − BS;  Fahrzeit = Distanz ÷ FüG',
    example: 'Beispiel: A→B 000°, FdW 5 kn, Strom setzt 090° mit 2 kn → KdW ≈ 336°, BS = +24°, FüG ≈ 4,6 kn.',
    rows: ['KdW', 'BS', 'KueG', 'FueG', 'dist', 'eta'], dir: 'down', fromChart: ['KueG', 'dist'], tol: { KdW: 2 },
    order: ['KueG', 'dist', 'KdW', 'BS', 'FueG', 'eta'], probe: true,
    make(c) {
      const fdw = pick([4, 4.5, 5, 5.5, 6]), { r, cur } = c.currentRoute(fdw), KueG = Math.round(r.course) % 360;
      const h = holdAgainst(KueG, fdw, cur)!, KdW = Math.round(h.kdw) % 360;
      const dep = rint(8 * 12, 15 * 12) * 5;
      return {
        a: r.a, b: r.b, course: r.course, nm: r.nm, fdw, dep, current: cur,
        text: [`Von A (${r.aName}) nach B (${r.bName}). Abfahrt ${fmtTime(dep)} Uhr, FdW ${kn(fdw)} kn. Der Strom setzt ${fmtCourse(cur.set)} mit ${kn(cur.rate)} kn. Kein Wind.`,
          'Welchen Kurs durchs Wasser musst du steuern, und wann bist du in B?'],
        given: {}, truth: { KueG, dist: r.nm, KdW, BS: adiff(KueG, KdW), FueG: h.fueg, eta: dep + (r.nm / h.fueg) * 60 },
      };
    },
  },
  {
    id: 'stromweg', title: 'Fahrzeit und Logge mit Strom',
    intro: [
      'Mit Strom sind zwei Strecken zu unterscheiden: die Strecke über Grund – die Distanz A–B aus der Karte – und die Strecke durchs Wasser, die die Logge misst.',
      'Die Fahrzeit hängt allein an der Fahrt über Grund: Fahrzeit = Distanz ÷ FüG. Die FüG nimmst du aus dem Stromdreieck (Länge der KüG-Seite für eine Stunde).',
      'Die Logge läuft in dieser Zeit mit der Fahrt durchs Wasser: Strecke durchs Wasser = FdW × Fahrzeit. Mitlaufender Strom: die Logge zeigt weniger, als die Karte misst. Gegenstrom: sie zeigt mehr.',
      'Wichtig fürs Koppeln: Wer die Loggestrecke unbesehen auf der Kurslinie abträgt, landet bei Gegenstrom hinter dem Ziel, bei mitlaufendem Strom davor.',
    ],
    rule: 'Fahrzeit = Distanz ÷ FüG;  Strecke durchs Wasser = FdW × Fahrzeit',
    example: 'Beispiel: Distanz 6,0 sm, FdW 5 kn, FüG 4,0 kn (Gegenstrom) → Fahrzeit 1 h 30 min, die Logge zeigt 5 × 1,5 = 7,5 sm.',
    rows: ['dist', 'FueG', 'eta', 'dw'], dir: 'down', fromChart: ['KueG', 'dist'],
    order: ['dist', 'FueG', 'eta', 'dw'],
    distHint: 'Distanz A–B mit dem Zirkel an der Breitenskala abgreifen (1′ = 1 sm)',
    make(c) {
      const fdw = pick([4, 4.5, 5, 5.5, 6]), { r, cur } = c.currentRoute(fdw), KueG = Math.round(r.course) % 360;
      const h = holdAgainst(KueG, fdw, cur)!, KdW = Math.round(h.kdw) % 360, hrs = r.nm / h.fueg;
      const dep = rint(8 * 12, 15 * 12) * 5;
      return {
        a: r.a, b: r.b, course: r.course, nm: r.nm, fdw, dep, current: cur,
        text: [`Von A (${r.aName}) nach B (${r.bName}). Abfahrt ${fmtTime(dep)} Uhr, FdW ${kn(fdw)} kn. Der Strom setzt ${fmtCourse(cur.set)} mit ${kn(cur.rate)} kn. Kein Wind.`,
          `Gegen den Strom vorgehalten steuerst du KdW ${fmtCourse(KdW)}.`,
          'Wann bist du in B, und wie viele Seemeilen hat die Logge bis dahin gezählt?'],
        given: { KdW }, truth: { KueG, dist: r.nm, KdW, FueG: h.fueg, eta: dep + hrs * 60, dw: fdw * hrs },
      };
    },
  },
  {
    id: 'stromalles', title: 'Alles zusammen: Wind und Strom',
    intro: [
      'Die ganze Kette: Kurslinie und Distanz aus der Karte, mit dem Stromdreieck den KdW, dann Abdrift, Missweisung und Ablenkung bis zum Steuerkurs. Die Ankunftszeit ergibt sich aus der Fahrt über Grund.',
      'Reihenfolge beachten: erst der Strom (er bestimmt, welchen KdW du brauchst), dann der Wind (er bestimmt, wohin der Bug zeigen muss, damit das Boot diesen KdW durchs Wasser läuft).',
    ],
    rule: 'KdW = KüG − BS,  rwK = KdW − BW,  mwK = rwK − Mw,  MgK = mwK − Abl',
    rows: ['MgK', 'Abl', 'mwK', 'Mw', 'rwK', 'BW', 'KdW', 'BS', 'KueG', 'FueG', 'dist', 'eta'], dir: 'down', fromChart: ['KueG', 'dist'], tol: { KdW: 2 },
    probe: true, dev: true,
    make(c) {
      const fdw = pick([4.5, 5, 5.5, 6]), { r, cur } = c.currentRoute(fdw), KueG = Math.round(r.course) % 360;
      const h = holdAgainst(KueG, fdw, cur)!, KdW = Math.round(h.kdw) % 360;
      const from = sideWind(KdW), leeway = rint(3, 7), BW = bwFor(from, KdW, leeway);
      const rwK = norm(KdW - BW), Mw = mwFor(c.meta, c.year), mwK = norm(rwK - Mw), { mgk, abl } = mgkFromMwk(mwK);
      const dep = rint(8 * 12, 15 * 12) * 5;
      return {
        a: r.a, b: r.b, course: r.course, nm: r.nm, fdw, dep, current: cur, wind: { from, leeway },
        text: [`Von A (${r.aName}) nach B (${r.bName}), heute ist der ${c.date}.`,
          `Abfahrt ${fmtTime(dep)} Uhr, FdW ${kn(fdw)} kn. Der Strom setzt ${fmtCourse(cur.set)} mit ${kn(cur.rate)} kn. Wind aus ${windName(from)}, Abdrift erfahrungsgemäß ${leeway}°.`,
          'Welchen Kurs steuerst du nach dem Kompass, und wann bist du in B?'],
        given: {}, truth: { KueG, dist: r.nm, KdW, BS: adiff(KueG, KdW), FueG: h.fueg, BW, rwK, Mw, mwK, Abl: abl, MgK: mgk, eta: dep + (r.nm / h.fueg) * 60 },
      };
    },
  },
  {
    id: 'peilung', title: 'Peilung beschicken',
    intro: [
      'Eine Peilung ist die Richtung vom Boot zu einem Objekt, das du in der Karte wiederfindest – Leuchtturm, Kirchturm, Windrad. Rechtweisend in die Karte eingezeichnet ergibt sie eine Standlinie: Irgendwo auf dieser Linie bist du.',
      'Gepeilt wird mit dem Kompass, also wird die Peilung beschickt wie ein Kurs vom Kompass zur Karte: MgP + Abl = mwP, mwP + Mw = rwP.',
      'Der Haken: Peilst du mit dem Peilaufsatz am Steuerkompass, gilt die Ablenkung für den anliegenden Kurs – nicht für die Peilrichtung. Die Ablenkung kommt vom Eisen an Bord, und das liegt je nach Kurs des Boots anders zum Kompass, egal wohin du peilst.',
      'Einzeichnen: Kursdreieck auf die rwP einstellen und die Kante durch das Objekt legen. Das Boot steht auf der Seite, von der aus gepeilt wurde – also in Gegenrichtung (rwP ± 180°) vom Objekt aus.',
    ],
    rule: 'mwP = MgP + Abl (Abl beim anliegenden MgK!),  rwP = mwP + Mw',
    example: 'Beispiel: MgK 090° (Abl +3°), MgP 200° → mwP 203°; Mw +4° → rwP 207°.',
    rows: ['MgP', 'Abl', 'mwP', 'Mw', 'rwP'], dir: 'up', order: ['Abl', 'mwP', 'Mw', 'rwP'], peil: true, dev: true,
    make(c) {
      const f = c.fix(1), o = f.objs[0], rwP = Math.round(o.brg) % 360, Mw = mwFor(c.meta, c.year);
      const { MgK, abl } = peilCourse((a) => [norm(rwP - Mw - a)]);
      const MgP = norm(rwP - Mw - abl);
      return {
        objs: [{ p: o.p, name: o.name, read: MgP, hand: false }], fix: f.ship,
        text: [`Du segelst ${c.where(f.ship)} und steuerst MgK ${fmtCourse(MgK)}. Mit dem Peilaufsatz des Steuerkompasses peilst du P1 – ${o.name} – in ${fmtCourse(MgP)}.`,
          'Welche rechtweisende Peilung zeichnest du als Standlinie in die Karte?'],
        given: { MgK, MgP }, truth: { Abl: abl, mwP: norm(MgP + abl), Mw, rwP },
      };
    },
  },
  {
    id: 'kreuz', title: 'Kreuzpeilung',
    intro: [
      'Zwei Standlinien schneiden sich im Schiffsort. Dafür peilst du zwei Objekte kurz nacheinander. Am besten liegen sie etwa 90° auseinander: Je spitzer oder stumpfer die Linien sich schneiden, desto weiter verschiebt schon ein kleiner Peilfehler den Ort.',
      'Der Handpeilkompass wird an Deck weit weg vom Eisen benutzt und hat keine Ablenkung – die abgelesene Peilung ist schon die mwP. Es bleibt die Missweisung: rwP = mwP + Mw.',
      'Vorgehen: beide Peilungen beschicken, mit dem Kursdreieck je eine Linie durch das Objekt ziehen, den Schnittpunkt als Ort markieren (in der Karte: Kreis mit Punkt und Uhrzeit). Hier setzt du den Ort mit „📍“ in die Karte.',
    ],
    rule: 'rwP = mwP + Mw;  Ort = Schnittpunkt der Standlinien',
    rows: ['Mw', 'rwP1', 'rwP2', 'pos'], dir: 'up', order: ['Mw', 'rwP1', 'rwP2', 'pos'],
    make(c) {
      const f = c.fix(2), Mw = mwFor(c.meta, c.year);
      const rw = f.objs.map((o) => Math.round(o.brg) % 360), read = rw.map((r) => norm(r - Mw));
      return {
        objs: f.objs.map((o, i) => ({ p: o.p, name: o.name, read: read[i], hand: true })),
        fix: fixFrom(f.objs.map((o) => o.p), rw)!,
        text: [`Du segelst ${c.where(f.ship)}. Um ${someTime()} Uhr peilst du mit dem Handpeilkompass:`,
          ...f.objs.map((o, i) => `P${i + 1} – ${o.name}: ${fmtCourse(read[i])}`), 'Wo stehst du?'],
        given: {}, truth: { Mw, rwP1: rw[0], rwP2: rw[1] },
      };
    },
  },
  {
    id: 'dreier', title: 'Dreierpeilung und Fehlerdreieck',
    intro: [
      'Mit drei Peilungen merkst du, ob etwas nicht stimmt. Die drei Standlinien schneiden sich fast nie in einem Punkt, sondern bilden ein kleines Fehlerdreieck – Ablesegenauigkeit, Seegang, Fahrt zwischen den Peilungen.',
      'Ist das Dreieck klein, nimmt man seine Mitte als Ort – vorsichtiger die Ecke, die der nächsten Gefahr am nächsten liegt. Ist es groß, stimmt etwas Grundsätzliches nicht: falsches Objekt, Beschickung vergessen, Vorzeichen verdreht.',
      'Diesmal peilst du mit dem Peilaufsatz des Steuerkompasses: die Ablenkung beim anliegenden MgK aus der Tabelle – für alle drei Peilungen dieselbe.',
    ],
    rule: 'rwP = MgP + Abl (beim MgK) + Mw;  Ort = Mitte des Fehlerdreiecks',
    rows: ['Abl', 'Mw', 'rwP1', 'rwP2', 'rwP3', 'pos'], dir: 'up', order: ['Abl', 'Mw', 'rwP1', 'rwP2', 'rwP3', 'pos'], peil: true, dev: true,
    make(c) {
      const f = c.fix(3), Mw = mwFor(c.meta, c.year);
      let noise: number[];
      do noise = f.objs.map(() => rint(-2, 2)); while (noise.filter((n) => n).length < 2);
      const rw = f.objs.map((o, i) => norm(Math.round(o.brg) + noise[i]));
      const { MgK, abl } = peilCourse((a) => rw.map((r) => norm(r - Mw - a)));
      const read = rw.map((r) => norm(r - Mw - abl));
      return {
        objs: f.objs.map((o, i) => ({ p: o.p, name: o.name, read: read[i], hand: false })),
        fix: fixFrom(f.objs.map((o) => o.p), rw)!,
        text: [`Du segelst ${c.where(f.ship)} und steuerst MgK ${fmtCourse(MgK)}. Um ${someTime()} Uhr peilst du mit dem Peilaufsatz des Steuerkompasses:`,
          ...f.objs.map((o, i) => `P${i + 1} – ${o.name}: ${fmtCourse(read[i])}`), 'Wo stehst du?'],
        given: { MgK }, truth: { Abl: abl, Mw, rwP1: rw[0], rwP2: rw[1], rwP3: rw[2] },
      };
    },
  },
  {
    id: 'koppeln', title: 'Koppelort aus Logge und Kurs',
    intro: [
      'Zwischen zwei beobachteten Orten koppelst du: Vom letzten sicheren Ort trägst du den gesteuerten Kurs ab und darauf die gelaufene Strecke. Das Ergebnis ist der Koppelort (KO) – so genau wie Kurs und Logge.',
      'Die Strecke liefert die Logge: neuer Stand minus alter Stand. Fehlt die Logge, rechnest du Fahrt × Zeit.',
      'Zum Abtragen den Zirkel an der Breitenskala auf die Strecke öffnen (1′ Breite = 1 sm), dann vom Ort auf der Kurslinie abschlagen. Niemals an der Längenskala oben oder unten abgreifen: Längenminuten sind hier oben im Norden nur gut halb so lang wie eine Seemeile.',
      'In der Karte zeichnet man den Koppelort als kurzen Strich quer zur Kurslinie und schreibt Uhrzeit und Loggestand daneben. Ein beobachteter Ort (aus Peilungen) bekommt einen Kreis mit Punkt.',
    ],
    rule: 'Strecke = Logge neu − Logge alt;  KO = letzter Ort + Kurs × Strecke',
    rows: ['dist', 'pos'], dir: 'down', order: ['dist', 'pos'],
    distHint: 'Strecke = Logge neu − Logge alt', distExplain: 'Logge neu − Logge alt',
    posHint: 'Kurslinie vom Ort A zeichnen, Strecke mit dem Zirkel an der Breitenskala abgreifen und auf der Linie abtragen',
    posExplain: 'Kurslinie von A, Strecke darauf abgetragen',
    make(c) {
      const r = c.route(), k = Math.round(r.course) % 360;
      let fdw = 5, dt = 30;
      for (let i = 0; i < 50; i++) { fdw = pick([4, 4.5, 5, 5.5, 6, 6.5]); dt = rint(3, 10) * 5; if (fdw * dt / 60 <= r.nm && fdw * dt / 60 >= 1.2) break; }
      const log0 = r1(rnd(3, 45)), d = r1(Math.min(r.nm, fdw * dt / 60) + rnd(-0.1, 0.1)), t0 = rint(8 * 12, 16 * 12) * 5;
      const fix = add(r.a, c.vec(k, d, r.a)), cosl = Math.cos((c.lat(r.a) * Math.PI) / 180);
      return {
        a: r.a, fix, text: [`Um ${fmtTime(t0)} Uhr warst du genau bei A (${r.aName}). Seitdem steuerst du rwK ${fmtCourse(k)} – kein Wind, kein Strom, also ist das auch dein Kurs über Grund.`,
          `Logge um ${fmtTime(t0)} Uhr: ${logNm(log0)} sm, um ${fmtTime(t0 + dt)} Uhr: ${logNm(log0 + d)} sm.`, `Wo stehst du um ${fmtTime(t0 + dt)} Uhr?`],
        given: {}, truth: { dist: d },
        alt: [
          { p: add(r.a, c.vec(k + 180, d, r.a)), msg: 'Richtung umgekehrt – der Kurs zeigt vom Ort A weg, in Fahrtrichtung abtragen.' },
          { p: add(r.a, c.vec(k, d * cosl, r.a)), msg: 'Die Strecke wurde an der Längenskala (oben oder unten) abgegriffen. Seemeilen immer an der Breitenskala am Seitenrand abgreifen.' },
        ],
        sym: 'ko',
        sol: { lines: [{ a: r.a, b: fix, colour: '#8a1f7a', label: `${fmtCourse(k)} · ${fmtNm(d)}`, arrow: true }], marks: [{ p: fix, label: `KO ${fmtTime(t0 + dt)}`, sym: 'ko', along: [fix[0] - r.a[0], fix[1] - r.a[1]] }] },
      };
    },
  },
  {
    id: 'gegisst', title: 'Gegisster Ort mit Strom',
    intro: [
      'Die Logge misst die Fahrt durchs Wasser. Setzt Strom, bewegt sich das Wasser selbst – das Boot wandert mit. Der Koppelort aus Kurs und Logge liegt dann im Wasser richtig, aber über Grund falsch.',
      'Darum trägt man am Koppelort noch den Strom ab: Richtung, wohin er setzt, Länge = Stromgeschwindigkeit × verstrichene Zeit. Der Endpunkt heißt gegisster Ort (GO, auch Gissort).',
      'Achtung bei der Zeit: Der Strom wirkt nur so lange, wie du gefahren bist. 2 kn in 30 Minuten sind 1 sm, nicht 2.',
      'Zeichen in der Karte: Kurs durchs Wasser mit einer Pfeilspitze, Strom mit drei, Kurs über Grund mit zwei. Den gegissten Ort markiert man meist mit einem kleinen Dreieck – so ist er nicht mit einem beobachteten Ort (Kreis) zu verwechseln.',
    ],
    rule: 'Strecke = Logge neu − Logge alt;  GO = KO + Strom × Zeit',
    example: 'Beispiel: KdW 090°, Logge 2,5 sm in 30 min, Strom setzt 180° mit 2 kn → vom KO aus 1,0 sm nach Süden.',
    rows: ['dist', 'pos'], dir: 'down', order: ['dist', 'pos'],
    distHint: 'Strecke durchs Wasser = Logge neu − Logge alt', distExplain: 'Logge neu − Logge alt (Strecke durchs Wasser)',
    posHint: 'Erst den Koppelort (KdW, Strecke aus der Logge), dann dort den Strom für die verstrichene Zeit antragen',
    posExplain: 'Koppelort, daran der Strom für die verstrichene Zeit',
    make(c) {
      const r = c.route(), k = Math.round(r.course) % 360, fdw = pick([4, 4.5, 5, 5.5, 6]);
      const dt = pick([20, 30, 40, 45, 50]), d = r1(Math.min(r.nm * 0.9, fdw * dt / 60));
      const cur = c.flowAt(add(r.a, c.vec(k, d / 2, r.a)), pick([0.5, 1, 1.5, 2, 2.5])), cd = cur.rate * dt / 60;
      const log0 = r1(rnd(3, 45)), t0 = rint(8 * 12, 16 * 12) * 5;
      const ko = add(r.a, c.vec(k, d, r.a)), go = add(ko, c.vec(cur.set, cd, ko));
      return {
        a: r.a, fix: go, current: cur, sym: 'go',
        text: [`Um ${fmtTime(t0)} Uhr warst du genau bei A (${r.aName}). Seitdem steuerst du KdW ${fmtCourse(k)}. Der Strom setzt ${fmtCourse(cur.set)} mit ${kn(cur.rate)} kn.`,
          `Logge um ${fmtTime(t0)} Uhr: ${logNm(log0)} sm, um ${fmtTime(t0 + dt)} Uhr: ${logNm(log0 + d)} sm.`, `Wo stehst du um ${fmtTime(t0 + dt)} Uhr?`],
        given: {}, truth: { dist: d },
        alt: [
          { p: ko, msg: 'Das ist der Koppelort – der Strom fehlt noch: am Koppelort den Strom für die verstrichene Zeit antragen.' },
          { p: add(ko, c.vec(cur.set + 180, cd, ko)), msg: 'Strom in die falsche Richtung: Die Angabe sagt, wohin er setzt – also in diese Richtung antragen.' },
          ...(dt !== 60 ? [{ p: add(ko, c.vec(cur.set, cur.rate, ko)), msg: `Strom für eine ganze Stunde angetragen – er wirkt nur ${dt} min: ${kn(cur.rate)} kn × ${dt}/60 h = ${fmtNm(cd)}.` }] : []),
        ],
        sol: { lines: [
          { a: r.a, b: ko, colour: '#1f7a3a', label: `KdW ${fmtCourse(k)} · ${fmtNm(d)}`, arrow: true },
          { a: ko, b: go, colour: '#1d4f86', label: `Strom ${fmtNm(cd)}`, arrow: true, heads: 3 },
          { a: r.a, b: go, colour: '#8a1f7a', dash: true, arrow: true, heads: 2, label: 'über Grund' }],
        marks: [{ p: ko, label: 'KO', sym: 'ko', along: [ko[0] - r.a[0], ko[1] - r.a[1]], off: [ko[0] - go[0], ko[1] - go[1]] }, { p: go, label: `GO ${fmtTime(t0 + dt)}`, sym: 'go', off: [go[0] - ko[0], go[1] - ko[1]] }] },
      };
    },
  },
  {
    id: 'stromermitteln', title: 'Strom ermitteln',
    intro: [
      'Die umgekehrte Frage: Wie stark ist der Strom hier eigentlich? Strom ändert sich mit Wind und Wasserstand, Angaben aus Handbüchern sind nur grob. Verlässlich ist, was du selbst misst.',
      'Dafür brauchst du zwei beobachtete Orte und dazwischen Kurs und Logge. Vom ersten Ort koppelst du mit KdW und Strecke durchs Wasser – so stündest du ohne Strom. Der beobachtete Ort zur selben Zeit liegt woanders: Der Unterschied ist der Strom.',
      'Konstruktion: Koppelort zeichnen, dann vom Koppelort zum beobachteten Ort. Diese Richtung ist die Stromrichtung (wohin er setzt), die Länge die Versetzung in sm. Stromgeschwindigkeit = Versetzung ÷ verstrichene Zeit.',
      'Das ist das Stromdreieck rückwärts: KdW und Logge sind die eine Seite, die Linie vom ersten zum beobachteten Ort die Seite über Grund, und die dritte Seite ist der Strom.',
    ],
    rule: 'Strom = vom Koppelort zum beobachteten Ort;  Stromgeschwindigkeit = Versetzung ÷ Zeit',
    example: 'Beispiel: KO und beobachteter Ort liegen 0,8 sm auseinander, der Ort liegt südöstlich, zwischen beiden Orten vergingen 40 min → Strom setzt 135° mit 0,8 ÷ 40/60 = 1,2 kn.',
    rows: ['dist', 'StR', 'StG'], dir: 'down', order: ['dist', 'StR', 'StG'], tol: { StR: 6 },
    distHint: 'Strecke durchs Wasser = Logge neu − Logge alt', distExplain: 'Logge neu − Logge alt (Strecke durchs Wasser)',
    make(c) {
      const r = c.route(), k = Math.round(r.course) % 360, fdw = pick([4, 4.5, 5, 5.5, 6]);
      const dt = pick([30, 40, 45, 60, 60, 90]), d = r1(Math.min(r.nm * 0.9, fdw * dt / 60));
      const cur = c.flowAt(add(r.a, c.vec(k, d / 2, r.a)), pick([1, 1.5, 2, 2.5])), cd = cur.rate * dt / 60;
      const log0 = r1(rnd(3, 45)), t0 = rint(8 * 12, 16 * 12) * 5;
      const ko = add(r.a, c.vec(k, d, r.a)), ob = add(ko, c.vec(cur.set, cd, ko));
      return {
        a: r.a, b: ob, fix: ob, dt,
        text: [`Um ${fmtTime(t0)} Uhr warst du genau bei A (${r.aName}). Seitdem steuerst du KdW ${fmtCourse(k)}, kein Wind. Logge ${logNm(log0)} sm.`,
          `Um ${fmtTime(t0 + dt)} Uhr ergibt eine Kreuzpeilung den Ort B, ${c.where(ob)} (in der Karte markiert). Logge ${logNm(log0 + d)} sm.`,
          'Wohin setzt der Strom, und wie schnell?'],
        given: {}, truth: { dist: d, StR: cur.set, StG: cur.rate },
        sol: { lines: [
          { a: r.a, b: ko, colour: '#1f7a3a', label: `KdW ${fmtCourse(k)} · ${fmtNm(d)}`, arrow: true },
          { a: ko, b: ob, colour: '#1d4f86', label: `Strom ${fmtNm(cd)}`, arrow: true, heads: 3 },
          { a: r.a, b: ob, colour: '#8a1f7a', dash: true, arrow: true, heads: 2, label: 'über Grund' }],
        marks: [{ p: ko, label: `KO ${fmtTime(t0 + dt)}`, sym: 'ko', along: [ko[0] - r.a[0], ko[1] - r.a[1]], off: [ko[0] - ob[0], ko[1] - ob[1]] }, { p: ob, label: `Ort ${fmtTime(t0 + dt)}`, sym: 'ob', off: [ob[0] - ko[0], ob[1] - ko[1]] }] },
      };
    },
  },
  {
    id: 'versegelung', title: 'Versegelungspeilung',
    intro: [
      'Ist nur ein Objekt zu sehen, hilft die Versegelungspeilung: Du peilst es einmal, segelst ein Stück und peilst es (oder ein anderes) noch einmal.',
      'Die erste Standlinie stimmte nur zur Zeit der ersten Peilung. Seitdem bist du Kurs und Strecke gesegelt – also verschiebst du die erste Standlinie parallel um genau diesen Vektor: einen beliebigen Punkt der Linie nehmen, Kurs und Strecke von dort abtragen, durch den Endpunkt die Parallele ziehen.',
      'Wo die versetzte erste Standlinie die zweite schneidet, stehst du zur Zeit der zweiten Peilung. Die Peilungen hier sind schon beschickt (rechtweisend).',
      'Der Ort ist nur so gut wie Kurs und Strecke dazwischen – er ist ein Mittelding aus beobachtetem und gekoppeltem Ort.',
    ],
    rule: 'Standlinie 1 um Kurs und Strecke versetzen;  Ort = Schnitt mit Standlinie 2',
    rows: ['dist', 'pos'], dir: 'down', order: ['dist', 'pos'],
    distHint: 'Strecke zwischen den Peilungen = Logge neu − Logge alt', distExplain: 'Logge neu − Logge alt',
    posHint: 'Erste Standlinie zeichnen, um Kurs und Strecke parallel versetzen, mit der zweiten Standlinie schneiden',
    posExplain: 'Schnitt der versetzten ersten Standlinie mit der zweiten',
    make(c) {
      const R = c.running(), log0 = r1(rnd(3, 45)), t0 = rint(8 * 12, 16 * 12) * 5, dt = Math.max(10, Math.round(R.nm / 5 * 60 / 5) * 5);
      const b1 = Math.round(R.o1.brg) % 360, b2 = Math.round(R.o2.brg) % 360, v = c.vec(R.course, R.nm, R.s0);
      const fix = crossAt(add(R.o1.p, v), b1, R.o2.p, b2)!, raw = crossAt(R.o1.p, b1, R.o2.p, b2), back = crossAt(add(R.o1.p, [-v[0], -v[1]]), b1, R.o2.p, b2);
      const objs = R.same ? [{ p: R.o1.p, name: R.o1.name, read: b1, hand: true }] : [{ p: R.o1.p, name: R.o1.name, read: b1, hand: true }, { p: R.o2.p, name: R.o2.name, read: b2, hand: true }];
      const d1 = dirV(b1), far = (o: V, b: number, through: V) => { const d = dirV(b), t = (through[0] - o[0]) * -d[0] + (through[1] - o[1]) * -d[1]; const ext = Math.hypot(v[0], v[1]) * 0.5 + 6; return [add(o, [d[0] * 6, d[1] * 6]), add(o, [-d[0] * (t + ext), -d[1] * (t + ext)])] as [V, V]; };
      const l1 = far(R.o1.p, b1, R.s0), l2 = far(R.o2.p, b2, fix);
      const s0on = R.s0;
      void d1;
      return {
        objs, fix, text: [
          `Du segelst ${c.where(R.s0)} mit rwK ${fmtCourse(R.course)}, kein Wind, kein Strom. Um ${fmtTime(t0)} Uhr peilst du P1 – ${R.o1.name} – rechtweisend in ${fmtCourse(b1)}. Logge ${logNm(log0)} sm.`,
          `Um ${fmtTime(t0 + dt)} Uhr peilst du ${R.same ? 'dasselbe Objekt' : `P2 – ${R.o2.name} –`} in ${fmtCourse(b2)}. Logge ${logNm(log0 + R.nm)} sm.`,
          `Wo stehst du um ${fmtTime(t0 + dt)} Uhr?`],
        given: {}, truth: { dist: R.nm },
        alt: [
          ...(raw ? [{ p: raw, msg: 'Das ist der Schnitt der beiden unversetzten Standlinien. Die erste Standlinie muss um Kurs und Strecke zwischen den Peilungen versetzt werden.' }] : []),
          ...(back ? [{ p: back, msg: 'Die erste Standlinie wurde gegen die Fahrtrichtung versetzt – in Fahrtrichtung (Kurs) verschieben.' }] : []),
        ],
        sol: { lines: [
          { a: l1[0], b: l1[1], colour: '#1d4f86', dash: true, label: `1 · ${fmtTime(t0)} · ${fmtCourse(b1)}` },
          { a: add(l1[0], v), b: add(l1[1], v), colour: '#1d4f86', label: '1 versetzt' },
          { a: s0on, b: add(s0on, v), colour: '#1f7a3a', arrow: true, label: `${fmtCourse(R.course)} · ${fmtNm(R.nm)}` },
          { a: l2[0], b: l2[1], colour: '#1d4f86', label: `2 · ${fmtTime(t0 + dt)} · ${fmtCourse(b2)}` }],
        marks: [{ p: fix, label: fmtTime(t0 + dt), sym: 'ob' }] },
      };
    },
  },
  {
    id: 'deckpeilung', title: 'Ablenkung bestimmen mit Deckpeilung',
    // nur mit Richtfeuerpaar in der Karte (im Ostfriesischen Watt keins)
    needs: (d) => leadingPairs(d).length > 0,
    intro: [
      'Die Ablenkung ist bei jedem Kompass anders und ändert sich, wenn an Bord etwas Eisernes umgeräumt wird. Darum bestimmt man sie selbst – am einfachsten mit einer Deckpeilung: zwei Objekte aus der Karte, die von See aus genau hintereinander stehen, etwa ein Richtfeuerpaar (Unterfeuer vorn, Oberfeuer dahinter).',
      'Die rechtweisende Richtung dieser Linie nimmst du aus der Karte: Kursdreieck durch beide Objekte legen und die Richtung ablesen, in der du sie von See aus siehst. Mit der Missweisung wird daraus die mwP.',
      'Dann läuft das Boot auf verschiedenen Kursen durch die Linie. In dem Moment, in dem die beiden Feuer genau übereinander stehen, liest du am Steuerkompass die Peilung ab (MgP).',
      'Ablenkung = mwP − MgP. Zeigt der Kompass weniger als die missweisende Peilung, ist die Ablenkung östlich (+), zeigt er mehr, westlich (−). Sie gilt für den Kurs, der beim Ablesen anlag.',
      'Aus vielen solchen Läufen – meist alle 15° oder 30° – entsteht die Ablenkungstabelle, wie die im Bücherschapp.',
    ],
    rule: 'mwP = rwP − Mw;  Abl = mwP − MgP (für den anliegenden MgK)',
    example: 'Beispiel: Deckpeilung rwP 222°, Mw +4° → mwP 218°. Auf MgK 090° liest du MgP 215° → Abl = 218° − 215° = +3° (E).',
    rows: ['rwP', 'Mw', 'mwP', 'Abl1', 'Abl2', 'Abl3', 'Abl4'], dir: 'down', order: ['rwP', 'Mw', 'mwP', 'Abl1', 'Abl2', 'Abl3', 'Abl4'],
    fromChart: ['rwP'],
    make(c) {
      const d = c.deck(), rwP = Math.round(d.brg) % 360, Mw = mwFor(c.meta, c.year), mwP = norm(rwP - Mw);
      const base = rint(0, 5) * 15;
      const mgks = [0, 1, 2, 3].map((i) => norm(base + i * 90 + pick([-15, 0, 0, 15])));
      const runs = mgks.map((mgk) => ({ mgk, mgp: norm(mwP - ablAt(mgk)) }));
      const truth: Partial<Record<Key, number>> = { rwP, Mw, mwP };
      runs.forEach((r, i) => { truth[RUNS[i]] = ablAt(r.mgk); });
      const far = add(d.front.p, c.vec(norm(d.brg + 180), 1.6, d.front.p));
      return {
        objs: [{ p: d.front.p, name: d.front.name, read: 0, hand: true }, { p: d.rear.p, name: d.rear.name, read: 0, hand: true }],
        runs, fix: d.sea,
        text: [`Deckpeilung: P1 ${d.front.name} (Unterfeuer) und P2 ${d.rear.name} (Oberfeuer). Heute ist der ${c.date}.`,
          'Du läufst viermal durch die Linie und liest am Steuerkompass ab, wenn beide Feuer übereinander stehen:',
          ...runs.map((r, i) => `${i + 1}. Lauf: MgK ${fmtCourse(r.mgk)} – MgP ${fmtCourse(r.mgp)}`),
          'Wie groß ist die Ablenkung auf diesen vier Kursen?'],
        given: {}, truth,
        sol: { lines: [{ a: d.rear.p, b: far, colour: '#1d4f86', label: `rwP ${fmtCourse(rwP)}` }] },
      };
    },
  },
  {
    id: 'flach', title: 'Flachwasser: Reicht das Wasser?', only: 'ostsee',
    intro: [
      'Die Tiefen in der Karte gelten bei Kartennull. In der Ostsee ist das der mittlere Wasserstand – Gezeiten gibt es hier kaum. Den Wasserstand macht der Wind: Anhaltender West- bis Südwestwind drückt Wasser aus der westlichen Ostsee hinaus (Niedrigwasser, nicht selten −50 cm und mehr), Ostwind staut es hinein (Hochwasser). Die Wasserstandsvorhersage nennt die Abweichung von Kartennull.',
      'Tatsächliche Wassertiefe = Kartentiefe + Wasserstand. Bei −0,4 m ist überall 40 cm weniger Wasser, als die Karte zeigt.',
      'Wasser unter dem Kiel = Wassertiefe − Tiefgang. Ein Sicherheitsabstand gehört immer dazu: Seegang lässt das Boot einsetzen, in flachem Wasser saugt es sich bei Fahrt tiefer (Squat), und Lotungen sind alt – Sände wandern. In geschützten Revieren 0,3 m, bei Welle deutlich mehr.',
      'Für die Planung rechnet man rückwärts: Mindest-Kartentiefe = Tiefgang + Sicherheitsabstand − Wasserstand. Als Sicherheitslinie nimmt man die nächste Tiefenlinie der Karte, die mindestens so tief ist, und bleibt auf ihrer tiefen Seite. Diese Karte hat Tiefenlinien bei 2, 5, 10 und 20 m.',
      'Die Sicherheitslinie ist die einfache Regel für die ganze Strecke. Willst du doch einmal näher heran – über eine Barre, durch einen Sund –, prüfst du dort jede Lotung einzeln gegen die Mindest-Kartentiefe.',
    ],
    rule: 'Wassertiefe = Kartentiefe + Wasserstand;  unter Kiel = Wassertiefe − Tiefgang;  Mindest-KT = Tiefgang + Sicherheit − Wasserstand',
    example: 'Beispiel: Kartentiefe 2,6 m, Wasserstand −0,5 m → 2,1 m Wasser; Tiefgang 1,9 m → 0,2 m unter dem Kiel – zu knapp bei 0,3 m Sicherheit. Mindest-KT = 1,9 + 0,3 − (−0,5) = 2,7 m → Sicherheitslinie 5 m.',
    rows: ['wt', 'uk', 'mk', 'sl'], dir: 'down', order: ['wt', 'uk', 'mk', 'sl'],
    make(c) {
      void c;
      const draft = pick([1.9, 1.9, 2.5]), sec = pick([0.3, 0.3, 0.5]), lv = pick([-0.7, -0.5, -0.4, -0.3, -0.2, 0.2, 0.3, 0.4]);
      const kt = r1(rnd(draft + 0.1, draft + 1.4)), wt = r1(kt + lv), uk = r1(wt - draft), mk = r1(draft + sec - lv);
      const sl = CONTOURS.find((x) => x >= mk - 1e-9)!;
      const where = pick(['über die Barre vor der Hafeneinfahrt', 'durch ein flaches Sund zwischen zwei Inseln', 'über den Rücken einer Sandbank, um eine Ecke abzukürzen']);
      return {
        text: [`Du willst ${where}. Die kleinste Lotung auf deinem Weg zeigt ${fmtM(kt)}.`,
          `Wasserstandsvorhersage: ${lv > 0 ? '+' : '−'}${Math.round(Math.abs(lv) * 100)} cm gegenüber Kartennull (${lv < 0 ? 'nach tagelangem Westwind' : 'nach Ostwind'}). Dein Boot hat ${fmtM(draft)} Tiefgang; du willst mindestens ${fmtM(sec)} Wasser unter dem Kiel behalten.`,
          'Wie viel Wasser ist dort, was bleibt unter dem Kiel – und welche Kartentiefe brauchst du mindestens?'],
        given: {}, truth: { wt, uk, mk, sl }, shallow: { kt, lv, draft, sec },
      };
    },
  },
];

// ── Zeichen, Feuer und Ortsbestimmung (Stoff von SBF und SKS) ───────────
const ART = ['Lateralzeichen Backbord', 'Lateralzeichen Steuerbord', 'Kardinalzeichen Nord', 'Kardinalzeichen Ost', 'Kardinalzeichen Süd', 'Kardinalzeichen West', 'Einzelgefahrenzeichen', 'Zeichen für sicheres Wasser', 'Sonderzeichen'];
const SEITE = ['einlaufend an Backbord lassen', 'einlaufend an Steuerbord lassen', 'nördlich davon passieren', 'östlich davon passieren', 'südlich davon passieren', 'westlich davon passieren', 'mit Abstand umfahren – die Gefahr liegt beim Zeichen', 'frei passieren – rundum befahrbares Wasser, oft Ansteuerung oder Mitte des Fahrwassers', 'kein Fahrwasserzeichen – Bedeutung in Karte oder Seehandbuch nachsehen'];
/** Art (Index in ART) eines Zeichens nach IALA A; null: nicht eindeutig */
function artOf(m: Mark): number | null {
  if (m.type.endsWith('_lateral')) return m.cat === 'port' ? 0 : m.cat === 'starboard' ? 1 : null;
  if (m.type.endsWith('_cardinal')) return ({ north: 2, east: 3, south: 4, west: 5 } as Record<string, number>)[m.cat ?? ''] ?? null;
  if (m.type.endsWith('_isolated_danger')) return 6;
  if (m.type.endsWith('_safe_water')) return 7;
  if (m.type.endsWith('_special_purpose') && m.cat !== 'leading') return 8;
  return null;
}
const ART_TEXT = [
  'rot, Toppzeichen Zylinder; Feuer rot – einlaufend (von See kommend) an Backbord lassen',
  'grün, Toppzeichen Kegel Spitze oben; Feuer grün – einlaufend an Steuerbord lassen',
  'schwarz über gelb, zwei Kegel Spitzen oben – das befahrbare Wasser liegt nördlich',
  'schwarz-gelb-schwarz, Kegel Grund an Grund – das befahrbare Wasser liegt östlich',
  'gelb über schwarz, zwei Kegel Spitzen unten – das befahrbare Wasser liegt südlich',
  'gelb-schwarz-gelb, Kegel Spitze an Spitze – das befahrbare Wasser liegt westlich',
  'schwarz-rot-schwarz, zwei Bälle; Feuer Fl(2) weiß – kleine Gefahr mit befahrbarem Wasser rundum',
  'rot-weiß senkrecht gestreift, Ball; Feuer Iso, Oc, LFl 10s oder Mo(A) weiß – Ansteuerung oder Fahrwassermitte',
  'gelb, Toppzeichen liegendes Kreuz; Feuer gelb – Sperrgebiet, Kabel, Messtonne u. Ä.',
];
/** Sektor eines Feuers, in dem eine Peilung (von See zum Feuer) liegt */
function sectorAt(m: Mark, brg: number) {
  return (m.light?.sectors ?? []).find((x) => {
    if (x.start === undefined || x.end === undefined) return false;
    const a = norm(x.start), b = norm(x.end), v = norm(brg);
    return a <= b ? v >= a && v < b : v >= a || v < b;
  });
}
/** Leitfeuer: Feuer mit schmalem weißem Sektor zwischen einem roten und einem grünen */
function leitfeuer(d: ChartData): { m: Mark; w: { start: number; end: number } }[] {
  const out: { m: Mark; w: { start: number; end: number } }[] = [];
  for (const m of d.marks) for (const x of m.light?.sectors ?? []) {
    if (x.colour !== 'white' || x.start === undefined || x.end === undefined) continue;
    const w = norm(x.end - x.start);
    if (w <= 0 || w > 8) continue;
    const lo = sectorAt(m, x.start - 0.5), hi = sectorAt(m, x.end + 0.5);
    if (lo && hi && lo.colour !== 'white' && hi.colour !== 'white' && lo.colour !== hi.colour) out.push({ m, w: { start: x.start, end: x.end } });
  }
  return out;
}
/** Richtfeuerpaare (Unter- und Oberfeuer), deren Linie seewärts über tiefes Wasser führt */
let pairCache: { d: ChartData; pairs: { f: Mark; r: Mark; brg: number }[] } | null = null;
function leadingPairs(d: ChartData): { f: Mark; r: Mark; brg: number }[] {
  if (pairCache?.d === d) return pairCache.pairs;
  const D = new DepthGrid(d.depth), ms = d.marks.filter((m) => m.light && m.name);
  const nmTo = (a: Mark, b: Mark) => { const dy = (b.lat - a.lat) * 60, dx = (b.lon - a.lon) * 60 * Math.cos((a.lat * Math.PI) / 180); return { nm: Math.hypot(dx, dy), brg: norm((Math.atan2(dx, dy) * 180) / Math.PI) }; };
  const at = (m: Mark, brg: number, nm: number) => { const la = m.lat + (Math.cos((brg * Math.PI) / 180) * nm) / 60; return { lat: la, lon: m.lon + (Math.sin((brg * Math.PI) / 180) * nm) / 60 / Math.cos((la * Math.PI) / 180) }; };
  const pairs = ms.filter((m) => /forfyr/i.test(m.name!) || m.light!.category === 'front')
    .flatMap((f) => ms.filter((r) => r !== f && (/bagfyr/i.test(r.name!) || r.light!.category === 'rear')).map((r) => ({ f, r, ...nmTo(f, r) })))
    .filter((x) => x.nm > 0.05 && x.nm < 0.5)
    .filter((x) => [0.6, 1, 1.4].every((nm) => { const q = at(x.f, norm(x.brg + 180), nm); return D.at(q.lon, q.lat) >= 3; }))
    .map(({ f, r, brg }) => ({ f, r, brg }));
  pairCache = { d, pairs };
  return pairs;
}
const lanes = (d: ChartData) => (d.tss ?? []).filter((t) => t.type === 'lane' && t.orient !== undefined);

const ZEICHEN_ORT: Lesson[] = [
  {
    id: 'besteck', title: 'Besteckversetzung',
    intro: [
      'Koppelort und beobachteter Ort liegen fast nie aufeinander. Der Unterschied heißt Besteckversetzung: Richtung und Betrag vom Koppelort zum beobachteten Ort.',
      'Sie zeigt, wie gut Kurs und Logge waren – und ob Wind oder Strom stärker wirkten als gedacht. Wer sie notiert, kann den nächsten Koppelort besser einschätzen.',
      'Abnehmen: Kursdreieck an die Linie vom Koppelort zum beobachteten Ort legen – Richtung immer vom Koppelort aus. Den Abstand mit dem Zirkel an der Breitenskala messen.',
    ],
    rule: 'Besteckversetzung = Richtung und Abstand vom Koppelort zum beobachteten Ort',
    example: 'Beispiel: Der beobachtete Ort liegt 0,8 sm in 135° vom Koppelort → Besteckversetzung 135°, 0,8 sm.',
    rows: ['VR', 'VB'], dir: 'down', order: ['VR', 'VB'],
    make(c) {
      const r = c.route(), k = Math.round(r.course) % 360, d = r1(Math.min(r.nm * 0.8, rnd(2, 5)));
      const ko = add(r.a, c.vec(k, d, r.a));
      for (;;) {
        const vr = rint(0, 71) * 5, vb = r1(rnd(0.4, 1.5)), ob = add(ko, c.vec(vr, vb, ko));
        if (c.depthAt(ob) < 2) continue;
        const t = someTime();
        return {
          a: ko, b: ob,
          text: [`Um ${t} Uhr hast du den Koppelort A gezeichnet, ${c.where(ko)}. Eine Kreuzpeilung zur selben Zeit ergibt den beobachteten Ort B.`, 'Wie groß ist die Besteckversetzung – Richtung und Betrag?'],
          given: {}, truth: { VR: vr, VB: vb },
          custom: {
            VR: { check: (v) => { const x = Math.abs(adiff(v, vr)); return x <= 3 ? { state: 'ok' } : Math.abs(x - 180) <= 4 ? { state: 'wrong', msg: 'Gegenrichtung – die Versetzung zeigt vom Koppelort (A) zum beobachteten Ort (B).' } : { state: 'wrong', msg: `${Math.round(x)}° daneben – Kursdreieck an die Linie A–B, Richtung von A nach B ablesen.` }; }, explain: `Richtung von A (Koppelort) nach B (beobachteter Ort): ${fmtCourse(vr)}` },
            VB: { check: (v) => near1(v, vb, 0.1) ? { state: 'ok' } : { state: 'wrong', msg: 'Abstand A–B mit dem Zirkel an der Breitenskala abgreifen (1′ = 1 sm).' }, explain: `Abstand A–B: ${fmtNm(vb)}` },
          },
          sol: { lines: [{ a: ko, b: ob, colour: '#1d4f86', arrow: true, label: `${fmtCourse(vr)} · ${fmtNm(vb)}` }], marks: [{ p: ko, label: 'KO', sym: 'ko' }, { p: ob, label: 'Ort', sym: 'ob' }] },
        };
      }
    },
  },
  {
    id: 'gps', title: 'GPS-Position prüfen',
    intro: [
      'Das GPS ist meist genau – aber nicht immer: falsches Kartendatum, Störung, Abschattung oder ein Tippfehler beim Übertragen. Darum trägt man die GPS-Position in die Karte ein und prüft sie mit einer zweiten, unabhängigen Angabe.',
      'Einfach und immer zur Hand ist das Echolot: Die gelotete Wassertiefe muss zur Kartentiefe am eingetragenen Ort passen (plus Wasserstand bzw. Höhe der Gezeit). Passt sie gar nicht, stimmt der Ort nicht – dann mit Peilungen nachprüfen.',
      'Eintragen: Breite an der Seitenskala, Länge an der oberen oder unteren Skala abgreifen; mit dem Kursdreieck parallel zu Breitenkreis und Meridian ziehen, wo sie sich treffen, ist der Ort.',
    ],
    rule: 'GPS-Ort eintragen;  Echolot ≈ Kartentiefe + Wasserstand?',
    rows: ['pos', 'GPS'], dir: 'down', order: ['pos', 'GPS'],
    posHint: 'Breite an der Seitenskala, Länge an der oberen oder unteren Skala abgreifen',
    posExplain: 'Breite und Länge aus der GPS-Anzeige an den Randskalen eingetragen',
    make(c) {
      for (;;) {
        const w = c.water(4), kt = c.depthAt(w.p);
        const tide = revier.gezeiten ? r1(rnd(0.5, 3)) : 0;
        const falsch = Math.random() < 0.5;
        const echo = falsch ? r1(kt + tide + pick([-1, 1]) * rnd(Math.max(4, kt * 0.5), Math.max(6, kt))) : r1(kt + tide + rnd(-0.4, 0.4));
        if (echo < 1.5) continue;
        const ll = c.ll(w.p);
        return {
          fix: w.p, sym: 'ob',
          text: [`Das GPS zeigt ${fmtLat(ll.lat)}, ${fmtLon(ll.lon)}. Das Echolot zeigt ${fmtM(echo)} Wassertiefe${tide ? `, die Höhe der Gezeit beträgt gerade ${fmtM(tide)}` : ''}.`, 'Trag den GPS-Ort in die Karte ein. Passt er zum Echolot?'],
          given: {}, truth: { GPS: falsch ? 1 : 0 },
          choices: { GPS: ['passt – Tiefe stimmt mit der Karte überein', 'passt nicht – Ort mit Peilungen prüfen'] },
          custom: {
            GPS: { check: (v) => v === (falsch ? 1 : 0) ? { state: 'ok' } : { state: 'wrong', msg: `Kartentiefe am Ort nachsehen (Lotungen ringsum): etwa ${fmtM(r1(kt))}${tide ? ` + ${fmtM(tide)} Gezeit` : ''} = ${fmtM(r1(kt + tide))} – das Echolot zeigt ${fmtM(echo)}.` },
              explain: `Kartentiefe am Ort etwa ${fmtM(r1(kt))}${tide ? ` + ${fmtM(tide)} Gezeit` : ''} = ${fmtM(r1(kt + tide))}; Echolot ${fmtM(echo)} → ${falsch ? 'passt nicht' : 'passt'}` },
          },
        };
      }
    },
  },
  {
    id: 'peil-abstand', title: 'Peilung und Abstand',
    intro: [
      'Ein Objekt reicht für einen Ort, wenn du außer der Peilung auch den Abstand kennst – vom Radar, aus einem Höhenwinkel oder weil ein Feuer gerade über die Kimm kommt.',
      'Die Peilung wird beschickt wie immer (Handpeilkompass: rwP = mwP + Mw) und durch das Objekt gezeichnet. Auf dieser Standlinie trägst du vom Objekt aus den Abstand ab – zum Boot hin, also in Gegenrichtung der Peilung.',
    ],
    rule: 'rwP = mwP + Mw;  Ort = vom Objekt aus Abstand in Richtung rwP ± 180°',
    rows: ['mwP', 'Mw', 'rwP', 'pos'], dir: 'up', order: ['Mw', 'rwP', 'pos'],
    posHint: 'Standlinie durch das Objekt zeichnen und den Abstand vom Objekt aus zum Boot hin abtragen',
    posExplain: 'auf der Standlinie den Abstand vom Objekt zum Boot hin abgetragen',
    make(c) {
      const f = c.fix(1), o = f.objs[0], rwP = Math.round(o.brg) % 360, Mw = mwFor(c.meta, c.year), mwP = norm(rwP - Mw);
      const d = r1(Math.hypot(...c.vec(0, 1, o.p)) ? Math.hypot(f.ship[0] - o.p[0], f.ship[1] - o.p[1]) / Math.hypot(...c.vec(0, 1, o.p)) : 1);
      const fix = add(o.p, c.vec(norm(rwP + 180), d, o.p));
      return {
        objs: [{ p: o.p, name: o.name, read: mwP, hand: true }], fix, sym: 'ob',
        text: [`Du segelst ${c.where(f.ship)}. Mit dem Handpeilkompass peilst du P1 – ${o.name} – in ${fmtCourse(mwP)}. Das Radar zeigt es in ${fmtNm(d)} Abstand.`, 'Wo stehst du?'],
        given: { mwP }, truth: { Mw, rwP },
        alt: [{ p: add(o.p, c.vec(rwP, d, o.p)), msg: 'Abstand in Peilrichtung abgetragen – das Boot liegt auf der anderen Seite: vom Objekt aus in Richtung rwP ± 180°.' }],
      };
    },
  },
  {
    id: 'zeichen', title: 'Schifffahrtszeichen bestimmen',
    intro: [
      'In der Prüfung und an Bord: Was ist das für ein Zeichen, und wie passiere ich es? Die Antwort steht in der Karte (Form, Farbe, Toppzeichen, Kennung) und in Karte 1 (INT 1) – für Leuchtfeuer zusätzlich im Leuchtfeuerverzeichnis (Feuerhöhe, Tragweite).',
      'Lateralzeichen (Region A): rot an Backbord, grün an Steuerbord – von See kommend, in Richtung der Betonnung. Kardinalzeichen nennen die Himmelsrichtung, in der das befahrbare Wasser liegt: Die Spitzen der Toppzeichen zeigen auf Schwarz.',
      'Einzelgefahrenzeichen (schwarz-rot, zwei Bälle) stehen auf einer kleinen Gefahr – Abstand halten. Rot-weiße Zeichen für sicheres Wasser stehen in der Ansteuerung oder Fahrwassermitte. Gelbe Sonderzeichen sind keine Fahrwasserzeichen.',
    ],
    rule: 'Form, Farbe, Toppzeichen, Kennung aus der Karte; Bedeutung aus Karte 1',
    rows: ['ART', 'SEITE'], dir: 'down', order: ['ART', 'SEITE'],
    make(c) {
      const ms = c.data.marks.filter((m) => artOf(m) !== null);
      const want = pick([0, 1, 2, 3, 4, 5, 6, 7, 8]);
      const pool = ms.filter((m) => artOf(m) === want);
      const m = pick(pool.length ? pool : ms), art = artOf(m)!, seite = art;
      const p = c.at(m.lon, m.lat);
      return {
        a: p,
        text: [`Das Zeichen bei A (${fmtLat(m.lat)}, ${fmtLon(m.lon)})${m.name ? ` – „${m.name}“` : ''}: Was ist es, und wie passierst du es? Hineinzoomen, ein Klick aufs Zeichen schlägt Karte 1 auf.`],
        given: {}, truth: { ART: art, SEITE: seite },
        choices: { ART, SEITE },
        custom: {
          ART: { check: (v) => v === art ? { state: 'ok' } : { state: 'wrong', msg: 'Form, Farbe und Toppzeichen in der Karte ansehen und in Karte 1 nachschlagen.' }, explain: `${ART[art]}: ${ART_TEXT[art]}` },
          SEITE: { check: (v) => v === seite ? { state: 'ok' } : { state: 'wrong', msg: art >= 2 && art <= 5 ? 'Kardinalzeichen: das befahrbare Wasser liegt in der Himmelsrichtung, die das Zeichen nennt.' : 'Die Bedeutung folgt aus der Art des Zeichens.' }, explain: SEITE[seite] },
        },
      };
    },
  },
  {
    id: 'feuer', title: 'Leuchtfeuer beschreiben',
    intro: [
      'Ein Leuchtfeuer beschreibt man mit Kennung (Art, Gruppe, Farbe, Wiederkehr), Feuerhöhe und Nenntragweite. Kennung und Farbe stehen an der Karte, die genauen Werte im Leuchtfeuerverzeichnis.',
      'Feuerhöhe: Höhe des Feuers über dem Wasserstand des Kartenbezugs (in der Regel mittleres Hochwasser bzw. Mittelwasser) in Metern. Nenntragweite: wie weit das Feuer bei klarer Sicht (10 sm meteorologische Sicht) zu sehen ist, in sm.',
      'Im Verzeichnis findest du das Feuer über die Lage (Breite, Länge) oder den Namen; ein Klick auf das Feuer in der Karte schlägt es auf.',
    ],
    rule: 'Kennung aus der Karte;  Feuerhöhe und Nenntragweite aus dem Leuchtfeuerverzeichnis',
    rows: ['KEN', 'FH', 'NT'], dir: 'down', order: ['KEN', 'FH', 'NT'],
    make(c) {
      const ls = c.data.marks.filter((m) => m.light?.height && m.light.range && !m.type.startsWith('buoy') && !(m.light.sectors ?? []).some((x) => x.range && x.range !== m.light!.range));
      const m = pick(ls), l = m.light!, ken = lightLabel(l, false), fh = Math.round(l.height!), nt = l.range!;
      const others = shuffle([...new Set(ls.map((x) => lightLabel(x.light!, false)).filter((k) => k !== ken))]).slice(0, 3);
      const opts = shuffle([ken, ...others]), truthK = opts.indexOf(ken);
      return {
        a: c.at(m.lon, m.lat),
        text: [`Das Feuer bei A (${fmtLat(m.lat)}, ${fmtLon(m.lon)})${m.name ? ` – ${m.name}` : ''}.`, 'Welche Kennung hat es, wie hoch steht es und wie weit trägt es? Leuchtfeuerverzeichnis im Bücherschapp.'],
        given: {}, truth: { KEN: truthK, FH: fh, NT: nt },
        choices: { KEN: opts },
        custom: {
          KEN: { check: (v) => v === truthK ? { state: 'ok' } : { state: 'wrong', msg: 'Die Kennung steht an der Karte neben dem Feuer und im Verzeichnis.' }, explain: `${ken} – ${lightLabel(l)}` },
          FH: { check: (v) => near1(v, fh, 0.5) ? { state: 'ok' } : near1(v, nt, 0.5) ? { state: 'wrong', msg: 'Das ist die Tragweite (sm) – gefragt ist die Höhe in m.' } : { state: 'wrong', msg: 'Spalte „Höhe m“ im Leuchtfeuerverzeichnis.' }, explain: `${fh} m (Leuchtfeuerverzeichnis)` },
          NT: { check: (v) => near1(v, nt, 0.2) ? { state: 'ok' } : near1(v, fh, 0.5) ? { state: 'wrong', msg: 'Das ist die Feuerhöhe (m) – gefragt ist die Tragweite in sm.' } : { state: 'wrong', msg: 'Spalte „Trw. sm“ im Leuchtfeuerverzeichnis.' }, explain: `${kn(nt)} sm (Leuchtfeuerverzeichnis)` },
        },
      };
    },
  },
  {
    id: 'kimm', title: 'Kimmabstand: Wann taucht das Feuer auf?',
    intro: [
      'Die Erde ist rund: Ein Feuer taucht erst über der Kimm auf, wenn du nah genug bist. Wie nah, hängt von der Feuerhöhe und deiner Augeshöhe ab – die geografische Sichtweite. Das Leuchtfeuerverzeichnis hat dafür eine Tabelle.',
      'Ob du es dann auch siehst, entscheidet die Lichtstärke: Mehr als die Tragweite geht nicht. Zu sehen ist das Feuer also ab dem kleineren der beiden Werte.',
      'Taucht ein Feuer genau an der Kimm auf („in der Kimm“), kennst du damit deinen Abstand – zusammen mit einer Peilung ein Ort.',
    ],
    rule: 'geografische Sichtweite ≈ 2,075 · (√Feuerhöhe + √Augeshöhe);  sichtbar ab min(geografisch, Tragweite)',
    example: 'Beispiel: Feuerhöhe 40 m, Augeshöhe 2,5 m → 13,1 + 3,3 = 16,4 sm; Tragweite 12 sm → zu sehen ab 12 sm.',
    rows: ['FH', 'KA', 'SW'], dir: 'down', order: ['FH', 'KA', 'SW'],
    make(c) {
      const ls = c.data.marks.filter((m) => m.light?.height && m.light.range && m.light.height >= 8 && !m.type.startsWith('buoy') && !(m.light.sectors ?? []).some((x) => x.range && x.range !== m.light!.range));
      const m = pick(ls), l = m.light!, fh = Math.round(l.height!), A = pick([2, 2.5, 3]), ka = geoSicht(fh, A), sw = Math.min(ka, l.range!);
      return {
        a: c.at(m.lon, m.lat),
        text: [`Nachts hältst du Ausschau nach dem Feuer bei A${m.name ? ` (${m.name})` : ''}. Deine Augeshöhe ist ${kn(A)} m.`, 'Wie hoch steht das Feuer, ab welchem Abstand kommt es über die Kimm – und ab welchem Abstand siehst du es wirklich?'],
        given: {}, truth: { FH: fh, KA: ka, SW: sw },
        custom: {
          FH: { check: (v) => near1(v, fh, 0.5) ? { state: 'ok' } : { state: 'wrong', msg: 'Spalte „Höhe m“ im Leuchtfeuerverzeichnis.' }, explain: `${fh} m (Leuchtfeuerverzeichnis)` },
          KA: { check: (v) => near1(v, ka, 0.4) ? { state: 'ok' } : near1(v, r1(2.075 * Math.sqrt(fh)), 0.3) ? { state: 'wrong', msg: 'Nur der Kimmabstand des Feuers – deine Augeshöhe kommt dazu.' } : { state: 'wrong', msg: 'Tabelle „Geografische Sichtweite“ im Leuchtfeuerverzeichnis: Zeile Feuerhöhe, Spalte Augeshöhe (dazwischen schätzen).' }, explain: `2,075 · (√${fh} + √${kn(A)}) = ${kn(ka)} sm` },
          SW: { check: (v) => near1(v, sw, 0.4) ? { state: 'ok' } : { state: 'wrong', msg: `Der kleinere Wert zählt: geografisch ${kn(ka)} sm, Tragweite ${kn(l.range!)} sm.` }, explain: `kleinerer Wert von ${kn(ka)} sm (Kimm) und ${kn(l.range!)} sm (Tragweite) = ${kn(sw)} sm` },
        },
      };
    },
  },
  {
    id: 'leitsektor', title: 'Im Leitsektor fahren',
    intro: [
      'Ein Leitfeuer hat einen schmalen weißen Sektor genau über dem Fahrwasser, daneben rot und grün. Solange du weiß siehst, bist du auf dem Leitstrahl. Die Sektorgrenzen stehen im Leuchtfeuerverzeichnis – von See aus gepeilt, rechtweisend.',
      'Siehst du eine Farbe, bist du seitlich davon. Welche Seite, verrät die Peilung: Ist sie kleiner als der weiße Sektor, stehst du – zum Feuer hin gesehen – rechts der Leitlinie, ist sie größer, links.',
      'Zurück auf die Linie: zum Feuer hin von rechts nach Backbord, von links nach Steuerbord. Auf der Linie steuerst du die Mitte des weißen Sektors an (ohne Strom und Wind).',
    ],
    rule: 'Peilung < weißer Sektor: rechts der Linie;  > weißer Sektor: links;  Kurs auf der Linie = Mitte des Sektors',
    rows: ['LS', 'rwK'], dir: 'down', order: ['LS', 'rwK'],
    needs: (d) => leitfeuer(d).length > 0,
    make(c) {
      for (;;) {
        const { m, w } = pick(leitfeuer(c.data)), lp = c.at(m.lon, m.lat), wid = norm(w.end - w.start), mid = norm(w.start + wid / 2);
        const lage = pick([0, 1, 2]), b = lage === 0 ? norm(mid + rnd(-wid / 3, wid / 3)) : lage === 1 ? norm(w.start - rnd(1, 3)) : norm(w.end + rnd(1, 3));
        const sec = sectorAt(m, b), range = Math.min(4, (m.light?.range ?? 5) * 0.6);
        const boat = add(lp, c.vec(norm(b + 180), rnd(1.2, range), lp));
        if (!sec || c.depthAt(boat) < 2.5) continue;
        const truth = lage, rwK = Math.round(mid) % 360, peil = Math.round(b) % 360, col = { white: 'weiß', red: 'rot', green: 'grün' }[sec.colour ?? ''] ?? sec.colour;
        return {
          a: lp, fix: boat,
          text: [`Du läufst auf das Leitfeuer bei A zu${m.name ? ` (${m.name})` : ''}. Es zeigt dir ${col}; du peilst es rechtweisend in ${fmtCourse(peil)}.`, 'Wo stehst du zur Leitlinie, und welchen rechtweisenden Kurs steuerst du auf der Linie (ohne Wind und Strom)?'],
          given: {}, truth: { LS: truth, rwK },
          choices: { LS: ['im weißen Sektor – auf der Leitlinie', 'rechts der Leitlinie – nach Backbord zurück', 'links der Leitlinie – nach Steuerbord zurück'] },
          custom: {
            LS: { check: (v) => v === truth ? { state: 'ok' } : { state: 'wrong', msg: `Weißer Sektor ${fmtCourse(Math.round(w.start * 10) / 10)}–${fmtCourse(Math.round(w.end * 10) / 10)} (Leuchtfeuerverzeichnis); deine Peilung ${fmtCourse(peil)} ist ${lage === 0 ? 'darin' : lage === 1 ? 'kleiner' : 'größer'}.` }, explain: `Peilung ${fmtCourse(peil)}, weißer Sektor ${fmtCourse(Math.round(w.start))}–${fmtCourse(Math.round(w.end))} → ${['auf der Linie', 'rechts davon', 'links davon'][lage]}` },
            rwK: { check: (v) => Math.abs(adiff(v, mid)) <= Math.max(1, wid / 2) ? { state: 'ok' } : Math.abs(adiff(v, mid + 180)) <= 3 ? { state: 'wrong', msg: 'Das ist die Richtung vom Feuer weg – zum Feuer hin steuern.' } : { state: 'wrong', msg: 'Auf der Linie zum Feuer hin: Mitte des weißen Sektors.' }, explain: `Mitte des weißen Sektors: ${fmtCourse(rwK)}` },
          },
        };
      }
    },
  },
  {
    id: 'vtg-queren', title: 'Verkehrstrennungsgebiet queren',
    intro: [
      'Ein Verkehrstrennungsgebiet (VTG) hat Einbahnwege für die Großschifffahrt, getrennt durch eine Trennzone. Sportboote nutzen die Küstenverkehrszone oder queren – und dann nach Regel 10 KVR: auf einem Kurs möglichst rechtwinklig zur allgemeinen Verkehrsrichtung.',
      'Rechtwinklig heißt: der Steuerkurs (Kiellinie) steht senkrecht zum Einbahnweg – so ist man am schnellsten hinüber und für die Großschifffahrt eindeutig als Querer zu erkennen. Versetzt der Strom, wird nicht vorgehalten.',
      'Die Verkehrsrichtung zeigen die Pfeile im Einbahnweg; ihre Richtung nimmst du mit dem Kursdreieck ab und addierst bzw. subtrahierst 90°.',
    ],
    rule: 'Querungskurs = Verkehrsrichtung ± 90° (Steuerkurs rechtwinklig, Regel 10 KVR)',
    rows: ['rwK'], dir: 'down', order: ['rwK'],
    needs: (d) => lanes(d).length > 0,
    make(c) {
      for (;;) {
        const L = pick(lanes(c.data)), n = L.pts.length / 2;
        let lon = 0, lat = 0; for (let i = 0; i < n; i++) { lon += L.pts[2 * i]; lat += L.pts[2 * i + 1]; }
        const ctr = c.at(lon / n, lat / n), side = pick([90, -90]), off = norm(L.orient! + side);
        const boat = add(ctr, c.vec(off, rnd(2.5, 4), ctr));
        if (c.depthAt(boat) < 5) continue;
        const rwK = norm(off + 180);
        return {
          a: boat, b: ctr,
          text: [`Du stehst bei A, ${c.where(boat)}, und willst über das Verkehrstrennungsgebiet zur anderen Seite (Richtung B).`, 'Welchen rechtweisenden Kurs steuerst du zum Queren?'],
          given: {}, truth: { rwK },
          custom: {
            rwK: { check: (v) => { const x = Math.abs(adiff(v, rwK)); const along = Math.min(Math.abs(adiff(v, L.orient!)), Math.abs(adiff(v, L.orient! + 180))); return x <= 3 ? { state: 'ok' } : along <= 15 ? { state: 'wrong', msg: 'Das ist die Verkehrsrichtung – gequert wird rechtwinklig dazu.' } : Math.abs(x - 180) <= 3 ? { state: 'wrong', msg: 'Rechtwinklig, aber in die falsche Richtung – hinüber zur anderen Seite.' } : { state: 'wrong', msg: `Verkehrsrichtung ${fmtCourse(L.orient!)} (Pfeil im Einbahnweg) ± 90°, zur anderen Seite hin.` }; },
              explain: `Verkehrsrichtung im Einbahnweg ${fmtCourse(L.orient!)} → rechtwinklig hinüber ${fmtCourse(rwK)}` },
          },
        };
      }
    },
  },
];
ALL_LESSONS.push(...ZEICHEN_ORT);

// ── Gezeiten (nur im Gezeitenrevier) ───────────────────────────────────
/** Zwölferregel: kumulierte Zwölftel des Tidenhubs nach 0 … 6 „Stunden“ der Steig- bzw. Falldauer */
const TWELFTHS = [0, 1, 3, 6, 9, 11, 12];
/** Höhe nach der Zwölferregel zwischen Scheitel (t0, h0) und dem nächsten (t1, h1), Zeiten in Minuten */
function twelfths(t0: number, h0: number, t1: number, h1: number, t: number): number {
  const x = Math.max(0, Math.min(6, ((t - t0) / (t1 - t0)) * 6)), i = Math.min(5, Math.floor(x));
  return h0 + ((h1 - h0) * (TWELFTHS[i] + (TWELFTHS[i + 1] - TWELFTHS[i]) * (x - i))) / 12;
}
/** Umkehrung: wann erreicht die steigende Gezeit (NW t0,h0 → HW t1,h1) die Höhe h? */
function twelfthsTime(t0: number, h0: number, t1: number, h1: number, h: number): number {
  const c = Math.max(0, Math.min(12, ((h - h0) / (h1 - h0)) * 12));
  let i = 0; while (i < 5 && TWELFTHS[i + 1] < c) i++;
  const x = i + (c - TWELFTHS[i]) / (TWELFTHS[i + 1] - TWELFTHS[i]);
  return t0 + ((t1 - t0) * x) / 6;
}
/** ein Tag der Segelsaison (Mai bis September): Jahr, Monat, Tag und Text */
function seasonDay(): { y: number; m: number; d: number; txt: string } {
  const y = new Date().getFullYear(), t = Date.UTC(y, 4, 1) + rint(0, 152) * 86400e3, dt = new Date(t);
  return { y, m: dt.getUTCMonth(), d: dt.getUTCDate(), txt: dt.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) };
}
/** Minuten (MEZ) seit Mitternacht des Tages → Bordzeit MESZ */
const mesz = (y: number, m: number, d: number, t: number) => Math.round((t - (Date.UTC(y, m, d) - 3600e3)) / 60e3) + 60;
const near1 = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
const fmtHM = (min: number) => `${Math.floor(Math.abs(min) / 60)}:${String(Math.round(Math.abs(min) % 60)).padStart(2, '0')}`;
const anschluss = () => pick(STATIONS.filter((x) => !x.hidden && !x.fern && x.id !== BEZUG.id));

const GEZEITEN: Lesson[] = [
  {
    id: 'gz-zeit', title: 'Hoch- und Niedrigwasser am Anschlussort', only: 'tide',
    intro: [
      `Die Gezeitentafeln geben Hoch- und Niedrigwasser nur für wenige Bezugsorte im Voraus – in ${gezeitengebiet().im} z. B. ${BEZUG.name}. Für alle anderen Orte, die Anschlussorte, stehen Gezeitenunterschiede in einer Tabelle: um wie viel das HW bzw. NW dort früher oder später eintritt und um wie viel es höher oder niedriger ist.`,
      `So geht es: Im Gezeitenkalender ${BEZUG.name} den Tag aufschlagen und das gesuchte HW bzw. NW heraussuchen. In der Tabelle der Gezeitenunterschiede den Ort suchen. Zeitunterschied zur Zeit addieren, Höhenunterschied zur Höhe.`,
      'Achtung Uhrzeit: Die Gezeitentafeln rechnen in MEZ. Im Sommer gilt an Bord die Sommerzeit (MESZ) – dann eine Stunde addieren.',
      'Höhen gelten über Seekartennull (SKN), dem Bezug der Kartentiefen.',
      ...(gezeitengebiet().skaliert ? ['Bei großem Tidenhub (Admiralty-Art, wie hier) gibt die Tabelle den Höhenunterschied für Spring- und Nippzeit an: Wo die HW-Höhe des Tages zwischen MHWN und MHWS liegt, im selben Verhältnis zwischen den beiden Unterschieden einschalten (für NW entsprechend zwischen MLWN und MLWS).'] : []),
    ],
    rule: `Zeit = Zeit ${BEZUG.name} + Zeitunterschied (+1 h MESZ);  Höhe = Höhe ${BEZUG.name} + Höhenunterschied`,
    example: anschlussBeispielText(),
    rows: ['HWZ', 'HWH', 'NWZ', 'NWH'], dir: 'down', order: ['HWZ', 'HWH', 'NWZ', 'NWH'],
    make() {
      const st = anschluss();
      for (;;) {
        const day = seasonDay(), ex = tidesOfDay(day.y, day.m, day.d);
        // HW am Anschlussort zwischen 8 und 14 Uhr Bordzeit, mit einem NW danach am selben Tag
        const i = ex.findIndex((e, j) => { const z = mesz(day.y, day.m, day.d, e.t) + st.dHW; return e.hw && z >= 8 * 60 && z <= 14 * 60 && ex[j + 1] && !ex[j + 1].hw; });
        if (i < 0) continue;
        const hw = ex[i], nw = ex[i + 1];
        const hz = mesz(day.y, day.m, day.d, hw.t), nz = mesz(day.y, day.m, day.d, nw.t);
        const tHW = hz + st.dHW, tNW = nz + st.dNW, hHW = r1(hoeheAmOrt(st, r1(hw.h))), hNW = r1(hoeheAmOrt(st, r1(nw.h))), dHWH = r1(hHW - r1(hw.h)), dNWH = r1(hNW - r1(nw.h));
        const clock = (truth: number, base: number, diff: number) => (v: number): Res => {
          const d = Math.abs(adiff(v / 4, truth / 4)) * 4;
          if (d <= 3) return { state: 'ok' };
          if (Math.abs(d - 60) <= 3) return { state: 'wrong', msg: 'Eine Stunde daneben – Sommerzeit! Die Gezeitentafeln rechnen in MEZ, an Bord gilt MESZ = MEZ + 1 h.' };
          if (Math.abs(adiff(v / 4, base / 4)) * 4 <= 3) return { state: 'wrong', msg: `Das ist die Zeit von ${BEZUG.name} – der Zeitunterschied des Anschlussorts fehlt.` };
          if (Math.abs(adiff(v / 4, (base - diff) / 4)) * 4 <= 3) return { state: 'wrong', msg: 'Zeitunterschied mit falschem Vorzeichen.' };
          return { state: 'wrong', msg: 'Im Gezeitenkalender das HW bzw. NW des Tages suchen (MEZ), Zeitunterschied addieren, dann +1 h für MESZ.' };
        };
        const htol = gezeitengebiet().skaliert ? 0.15 : 0.05; // eingeschaltete Unterschiede runden anders
        const height = (truth: number, base: number) => (v: number): Res => near1(v, truth, htol) ? { state: 'ok' }
          : near1(v, base, 0.05) ? { state: 'wrong', msg: `Das ist die Höhe von ${BEZUG.name} – der Höhenunterschied fehlt.` }
          : { state: 'wrong', msg: `Höhe = Höhe ${BEZUG.name} + Höhenunterschied aus der Tabelle.` };
        const sg = (x: number) => `${x < 0 ? '−' : '+'}${fmtM(Math.abs(x)).replace(' m', '')}`;
        return {
          text: [`${day.txt}. Du liegst in ${st.name}.`, 'Wann ist dort zwischen 8 und 14 Uhr das Hochwasser, wie hoch – und wann und wie hoch das folgende Niedrigwasser? Zeiten in Bordzeit (MESZ).', 'Gezeitenkalender und Gezeitenunterschiede liegen im Bücherschapp.'],
          given: {}, truth: { HWZ: tHW, HWH: hHW, NWZ: tNW, NWH: hNW },
          custom: {
            HWZ: { check: clock(tHW, hz, st.dHW), explain: `HW ${BEZUG.name} ${fmtTime(hz - 60)} MEZ, Zeitunterschied ${st.dHW < 0 ? '−' : '+'}${fmtHM(st.dHW)} → ${fmtTime(tHW - 60)} MEZ = ${fmtTime(tHW)} MESZ` },
            HWH: { check: height(hHW, r1(hw.h)), explain: `${fmtM(r1(hw.h))} ${sg(dHWH)} m = ${fmtM(hHW)}` },
            NWZ: { check: clock(tNW, nz, st.dNW), explain: `NW ${BEZUG.name} ${fmtTime(nz - 60)} MEZ, Zeitunterschied ${st.dNW < 0 ? '−' : '+'}${fmtHM(st.dNW)} → ${fmtTime(tNW - 60)} MEZ = ${fmtTime(tNW)} MESZ` },
            NWH: { check: height(hNW, r1(nw.h)), explain: `${fmtM(r1(nw.h))} ${sg(dNWH)} m = ${fmtM(hNW)}` },
          },
        };
      }
    },
  },
  {
    id: 'gz-hoehe', title: 'Wassertiefe zu einer Uhrzeit (Zwölferregel)', only: 'tide',
    intro: [
      'Zwischen Niedrig- und Hochwasser steigt das Wasser nicht gleichmäßig: am Anfang und am Ende langsam, in der Mitte schnell. Die Zwölferregel ist die Faustregel dafür.',
      'Die Steig- bzw. Falldauer (NW → HW bzw. HW → NW) in sechs gleiche Abschnitte teilen („Gezeitenstunden“). In diesen sechs Abschnitten ändert sich die Höhe um 1, 2, 3, 3, 2 und 1 Zwölftel des Tidenhubs. Liegt die Uhrzeit mitten in einem Abschnitt, anteilig rechnen.',
      'Wassertiefe = Kartentiefe + Höhe der Gezeit. An einer trockenfallenden Stelle (unterstrichene Zahl, grüne Fläche) wird die trockenfallende Höhe abgezogen.',
      'Die Zwölferregel ist eine Näherung – Steig- und Falldauer sind nicht überall gleich, und bei großem Tidenhub machen kleine Zeitfehler viel aus. Immer eine Sicherheit einplanen.',
    ],
    rule: 'Tidenhub = HWH − NWH;  Höhe = NWH + Zwölftel × Tidenhub (steigend);  Wassertiefe = Kartentiefe + Höhe',
    example: 'Beispiel: NW 08:00 0,6 m, HW 14:00 3,0 m → Hub 2,4 m, 1 Zwölftel = 0,2 m. Um 11:00 (3. Stunde vorbei): 1 + 2 + 3 = 6 Zwölftel → 0,6 + 1,2 = 1,8 m.',
    rows: ['GH', 'wt', 'uk'], dir: 'down', order: ['GH', 'wt', 'uk'],
    make() {
      const st = anschluss();
      for (;;) {
        const day = seasonDay(), ex = tidesOfDay(day.y, day.m, day.d);
        const rising = Math.random() < 0.5, i = ex.findIndex((e, j) => e.hw !== rising && ex[j + 1]);
        if (i < 0) continue;
        const a = ex[i], b = ex[i + 1];
        const t0 = mesz(day.y, day.m, day.d, a.t) + (a.hw ? st.dHW : st.dNW), t1 = mesz(day.y, day.m, day.d, b.t) + (b.hw ? st.dHW : st.dNW);
        const h0 = r1(hoeheAmOrt(st, r1(a.h))), h1 = r1(hoeheAmOrt(st, r1(b.h)));
        const t = t0 + Math.round(((t1 - t0) * rint(4, 20)) / 24 / 5) * 5;
        const gh = r1(twelfths(t0, h0, t1, h1, t)), lin = r1(h0 + ((h1 - h0) * (t - t0)) / (t1 - t0));
        const draft = pick([1.4, 1.9, 2.5]), dry = Math.random() < 0.4, kt = dry ? -r1(rnd(0.3, 1.2)) : r1(rnd(0.4, 2.5));
        const wt = r1(kt + gh), uk = r1(wt - draft);
        const where = dry ? `eine Stelle im Watt, die laut Karte ${fmtM(-kt)} trockenfällt (unterstrichene Zahl)` : `eine Barre mit ${fmtM(kt)} Kartentiefe`;
        return {
          text: [`${day.txt}, in der Nähe von ${st.name}: ${a.hw ? 'HW' : 'NW'} ${fmtTime(t0)} MESZ mit ${fmtM(h0)}, ${b.hw ? 'HW' : 'NW'} ${fmtTime(t1)} MESZ mit ${fmtM(h1)} (schon auf den Ort umgerechnet).`,
            `Um ${fmtTime(t)} MESZ willst du über ${where}. Dein Boot hat ${fmtM(draft)} Tiefgang.`,
            'Wie hoch steht die Gezeit dann (Zwölferregel), wie viel Wasser ist dort und wie viel bleibt unter dem Kiel?'],
          given: {}, truth: { GH: gh, wt, uk },
          custom: {
            GH: { check: (v) => near1(v, gh, 0.1) ? { state: 'ok' } : near1(v, lin, 0.05) && Math.abs(lin - gh) > 0.1 ? { state: 'wrong', msg: 'Gleichmäßig (linear) gerechnet – das Wasser steigt und fällt nach der Zwölferregel: 1, 2, 3, 3, 2, 1 Zwölftel.' } : { state: 'wrong', msg: `Dauer ${fmtHM(t1 - t0)} in sechs Abschnitte zu ${fmtHM((t1 - t0) / 6)} teilen, Tidenhub ${fmtM(Math.abs(h1 - h0))} in Zwölftel.` },
              explain: `Dauer ${fmtHM(t1 - t0)}, ein Abschnitt ${fmtHM((t1 - t0) / 6)}; Hub ${fmtM(Math.abs(h1 - h0))}, ein Zwölftel ${fmtM(Math.abs(h1 - h0) / 12)}. Bis ${fmtTime(t)} sind ${kn(r1(((t - t0) / (t1 - t0)) * 6))} Abschnitte vergangen → ${fmtM(h0)} ${h1 > h0 ? '+' : '−'} ${fmtM(Math.abs(gh - h0))} = ${fmtM(gh)}` },
            wt: { check: (v) => near1(v, wt, 0.1) ? { state: 'ok' } : near1(v, gh - kt, 0.1) && kt !== 0 ? { state: 'wrong', msg: dry ? 'Trockenfallende Höhe addiert – sie liegt über Kartennull und wird abgezogen.' : 'Kartentiefe abgezogen statt addiert.' } : { state: 'wrong', msg: 'Wassertiefe = Kartentiefe + Höhe der Gezeit (trockenfallende Höhe abziehen).' },
              explain: dry ? `${fmtM(gh)} − ${fmtM(-kt)} = ${fmtM(wt)}` : `${fmtM(kt)} + ${fmtM(gh)} = ${fmtM(wt)}` },
            uk: { check: (v) => near1(v, uk, 0.1) ? { state: 'ok' } : { state: 'wrong', msg: 'Wasser unter dem Kiel = Wassertiefe − Tiefgang.' },
              explain: `${fmtM(wt)} − ${fmtM(draft)} = ${fmtM(uk)}${uk < 0.5 ? ' – zu wenig! Warten oder außen herum.' : ' – das reicht.'}` },
          },
        };
      }
    },
  },
  {
    id: 'gz-barre', title: 'Wann reicht das Wasser?', only: 'tide',
    intro: [
      'Die typische Frage im Wattenmeer: Ab wann komme ich über die flachste Stelle? Erst die benötigte Höhe der Gezeit ausrechnen, dann mit der Zwölferregel die Uhrzeit suchen, zu der das steigende Wasser sie erreicht.',
      'Benötigte Höhe = Tiefgang + Sicherheit − Kartentiefe. Fällt die Stelle trocken, wird die trockenfallende Höhe addiert.',
      'Rückwärts mit der Zwölferregel: wie viele Zwölftel des Hubs braucht es über NW? 1 Zwölftel ist nach dem 1. Abschnitt erreicht, 3 nach dem 2., 6 nach dem 3., 9 nach dem 4., 11 nach dem 5.',
    ],
    rule: 'H min = Tiefgang + Sicherheit − Kartentiefe;  Zwölftel = (H min − NWH) ÷ Hub × 12',
    example: 'Beispiel: Tiefgang 1,9 m, Sicherheit 0,5 m, trockenfallend 0,4 m → H min = 2,8 m. NW 07:00 0,4 m, HW 13:00 3,4 m: Hub 3,0 m, gebraucht 2,4 m = 9,6 Zwölftel → nach gut 4 Abschnitten: etwa 11:10.',
    rows: ['BH', 'TZ'], dir: 'down', order: ['BH', 'TZ'],
    make() {
      const st = anschluss();
      for (;;) {
        const day = seasonDay(), ex = tidesOfDay(day.y, day.m, day.d);
        const i = ex.findIndex((e, j) => !e.hw && ex[j + 1]?.hw && mesz(day.y, day.m, day.d, e.t) > 4 * 60);
        if (i < 0) continue;
        const a = ex[i], b = ex[i + 1];
        const t0 = mesz(day.y, day.m, day.d, a.t) + st.dNW, t1 = mesz(day.y, day.m, day.d, b.t) + st.dHW;
        const h0 = r1(hoeheAmOrt(st, r1(a.h))), h1 = r1(hoeheAmOrt(st, r1(b.h)));
        const draft = pick([1.4, 1.9, 2.5]), sec = pick([0.3, 0.5]);
        const kt = r1(rnd(h0 + sec + 0.4 - draft - 1.2 * (h1 - h0) * 0.85, draft + sec - h0 - 0.3));
        const bh = r1(draft + sec - kt);
        if (bh <= h0 + 0.1 || bh >= h1 - 0.1) continue;
        const tz = twelfthsTime(t0, h0, t1, h1, bh);
        const where = kt < 0 ? `fällt laut Karte ${fmtM(-kt)} trocken` : `hat ${fmtM(kt)} Kartentiefe`;
        return {
          text: [`${day.txt}. Bei ${st.name} willst du mit dem steigenden Wasser über einen Wattrücken. Die flachste Stelle ${where}.`,
            `NW ${fmtTime(t0)} MESZ mit ${fmtM(h0)}, HW ${fmtTime(t1)} MESZ mit ${fmtM(h1)} (schon auf den Ort umgerechnet). Tiefgang ${fmtM(draft)}, du willst ${fmtM(sec)} Wasser unter dem Kiel.`,
            'Welche Höhe der Gezeit brauchst du – und ab wann ist sie erreicht (Zwölferregel)?'],
          given: {}, truth: { BH: bh, TZ: Math.round(tz) },
          custom: {
            BH: { check: (v) => near1(v, bh, 0.05) ? { state: 'ok' } : near1(v, draft + sec + kt, 0.05) ? { state: 'wrong', msg: kt < 0 ? 'Die trockenfallende Höhe muss das Wasser erst überdecken – sie wird addiert.' : 'Die Kartentiefe ist schon Wasser – sie wird abgezogen.' } : near1(v, draft - kt, 0.05) ? { state: 'wrong', msg: 'Die Sicherheit fehlt.' } : { state: 'wrong', msg: 'H min = Tiefgang + Sicherheit − Kartentiefe (trockenfallende Höhe addieren).' },
              explain: kt < 0 ? `${fmtM(draft)} + ${fmtM(sec)} + ${fmtM(-kt)} = ${fmtM(bh)}` : `${fmtM(draft)} + ${fmtM(sec)} − ${fmtM(kt)} = ${fmtM(bh)}` },
            TZ: { check: (v) => { const d = Math.abs(adiff(v / 4, tz / 4)) * 4; return d <= 12 ? { state: 'ok' } : v < tz ? { state: 'wrong', msg: `${Math.round(d)} min zu früh – dann reicht das Wasser noch nicht.` } : { state: 'wrong', msg: `${Math.round(d)} min später als nötig – mit der Zwölferregel nachrechnen.` }; },
              explain: `Hub ${fmtM(h1 - h0)}, gebraucht ${fmtM(bh - h0)} über NW = ${kn(r1(((bh - h0) / (h1 - h0)) * 12))} Zwölftel; ein Abschnitt dauert ${fmtHM((t1 - t0) / 6)} → etwa ${fmtTime(tz)} MESZ (±10 min)` },
          },
        };
      }
    },
  },
  {
    id: 'gz-strom', title: 'Gezeitenstrom aus dem Stromatlas', only: 'tide',
    intro: [
      `Der Gezeitenstrom wechselt mit der Tide Richtung und Stärke. Der Stromatlas zeigt ihn für jede Stunde vor und nach Hochwasser ${STROM.name}.`,
      `So geht es: Im Gezeitenkalender das HW ${STROM.name} suchen, das der gefragten Zeit am nächsten liegt (MEZ, im Sommer +1 h). Den Zeitunterschied auf volle Stunden runden und die Seite im Stromatlas aufschlagen. Am Ort die Pfeilrichtung abnehmen.`,
      `Die Stärke steht für Nipp- und Springzeit da. Wo der Tag dazwischen liegt, zeigt der Tidenhub in ${BEZUG.name}: um ${fmtM(r1(HUB_SPRING))} Springzeit, um ${fmtM(r1(HUB_NEAP))} Nippzeit. Dazwischen anteilig schätzen.`,
    ],
    rule: `Stunde = Zeit − HW ${STROM.name} (gerundet);  Stärke zwischen Nipp und Spring nach dem Tidenhub`,
    rows: ['StR', 'StG'], dir: 'down', order: ['StR', 'StG'],
    make(c) {
      for (;;) {
        const { lon, lat, p: a } = c.water(4);
        const day = seasonDay(), ex = tidesOfDayStrom(day.y, day.m, day.d), hws = ex.filter((e) => e.hw);
        if (!hws.length) continue;
        const hw = pick(hws), hz = mesz(day.y, day.m, day.d, hw.t);
        const hour = rint(-5, 5), t = hz + hour * 60 + rint(-20, 20);
        if (t < 6 * 60 || t > 21 * 60) continue;
        const hub = hubAm(hw.t);
        if (!hub) continue;
        const f = Math.max(0, Math.min(1, (hub - HUB_NEAP) / (HUB_SPRING - HUB_NEAP)));
        const sp = streamField(lon, lat, hour, 1), rate = r1(sp.rate * (NEAP + f * (1 - NEAP)));
        if (sp.rate < 0.4) continue;
        const set = Math.round(sp.set);
        return {
          a,
          text: [`${day.txt}, ${fmtTime(t)} MESZ. Du stehst bei A (${fmtLat(lat)}, ${fmtLon(lon)}).`, 'Wohin setzt der Strom dort, und wie stark ist er? Gezeitenkalender und Stromatlas im Bücherschapp.'],
          given: {}, truth: { StR: set, StG: rate },
          custom: {
            StR: { check: (v) => { const d = Math.abs(adiff(v, set)); return d <= 20 ? { state: 'ok' } : d >= 160 ? { state: 'wrong', msg: `Gegenrichtung – Flut statt Ebbe oder umgekehrt? HW ${STROM.name} und Stunde prüfen; der Pfeil zeigt, wohin der Strom setzt.` } : { state: 'wrong', msg: `${d}° daneben – Stunde vor/nach HW ${STROM.name} richtig bestimmt (MEZ → MESZ)?` }; },
              explain: `HW ${STROM.name} ${fmtTime(hz - 60)} MEZ = ${fmtTime(hz)} MESZ; ${fmtTime(t)} ist ${hour === 0 ? 'HW' : `${Math.abs(hour)} h ${hour < 0 ? 'vor' : 'nach'} HW`} → Seite „${hour === 0 ? `HW ${STROM.name}` : `${Math.abs(hour)} h ${hour < 0 ? 'vor' : 'nach'} HW ${STROM.name}`}“, Pfeil ≈ ${fmtCourse(set)}` },
            StG: { check: (v) => near1(v, rate, 0.4) ? { state: 'ok' } : { state: 'wrong', msg: `Tidenhub des Tages in ${BEZUG.name} ≈ ${fmtM(r1(hub))}: ${f > 0.66 ? 'nahe Springzeit' : f < 0.33 ? 'nahe Nippzeit' : 'zwischen Nipp und Spring'} – entsprechend zwischen den beiden Zahlen am Pfeil schätzen.` },
              explain: `Hub ≈ ${fmtM(r1(hub))} (Nipp ${fmtM(r1(HUB_NEAP))} … Spring ${fmtM(r1(HUB_SPRING))}) → zwischen ${kn(r1(sp.rate * NEAP))} und ${kn(r1(sp.rate))} kn: ≈ ${kn(rate)} kn` },
          },
        };
      }
    },
  },
  {
    id: 'gz-raute', title: 'Gezeitenstrom aus der Stromraute', only: 'tide',
    intro: [
      'In der Seekarte stehen an einigen Stellen magentafarbene Rauten mit Buchstaben – Gezeitenstromangaben (engl. Tidal Diamonds). Die Tabelle dazu nennt für jede Stunde vor und nach Hochwasser am Bezugsort, wohin der Strom setzt und wie stark er ist, getrennt für Spring- und Nippzeit.',
      `So geht es: Im Gezeitenkalender das HW ${STROM.name} suchen, das der gefragten Zeit am nächsten liegt (Tafel in MEZ, im Sommer +1 h). Den Abstand auf volle Stunden runden und in der Gezeitenstromtabelle bei der Raute die Zeile ablesen.`,
      `Spring- oder Nippzeit? Das Alter der Gezeit zeigt der Tidenhub in ${BEZUG.name}: um ${fmtM(r1(HUB_SPRING))} Springzeit, um ${fmtM(r1(HUB_NEAP))} Nippzeit, dazwischen Mittzeit – dann zwischen den beiden Spalten schätzen.`,
      'So steht es auch in der SKS-Kartenaufgabe; die RYA übt dasselbe mit Tidal Diamonds.',
    ],
    rule: `Stunde = Zeit − HW ${STROM.name} (gerundet);  Zeile der Raute;  Spalte nach dem Alter der Gezeit`,
    example: `Beispiel: HW ${STROM.name} 10:40 MEZ = 11:40 MESZ, gefragt 14:20 MESZ → 2 h 40 min nach HW, gerundet 3 h nach. Tidenhub 2,9 m → Springzeit: Spalte „Spring“.`,
    rows: ['StR', 'StG'], dir: 'down', order: ['StR', 'StG'],
    make(c) {
      const rauten = c.meta.rauten ?? [];
      for (;;) {
        const r = pick(rauten), day = seasonDay(), ex = tidesOfDayStrom(day.y, day.m, day.d), hws = ex.filter((e) => e.hw);
        if (!hws.length) continue;
        const hw = pick(hws), hz = mesz(day.y, day.m, day.d, hw.t);
        const hour = rint(-6, 6), t = hz + hour * 60 + rint(-25, 25);
        if (t < 6 * 60 || t > 21 * 60) continue;
        const hub = hubAm(hw.t);
        if (!hub) continue;
        const f = (hub - HUB_NEAP) / (HUB_SPRING - HUB_NEAP);
        const alter = f > 0.66 ? 'spring' : f < 0.33 ? 'nipp' : 'mitt';
        const z = rautenTabelle(r)[hour + 6];
        if (z.spring < 0.3) continue;
        const rate = alter === 'spring' ? z.spring : alter === 'nipp' ? z.nipp : r1((z.spring + z.nipp) / 2);
        const alterTxt = alter === 'spring' ? 'Springzeit – Spalte „Spring“' : alter === 'nipp' ? 'Nippzeit – Spalte „Nipp“' : 'Mittzeit – zwischen den Spalten';
        return {
          a: c.at(r.lon, r.lat),
          text: [`${day.txt}, ${fmtTime(t)} MESZ. Du stehst bei der Stromraute ${r.id} (${fmtLat(r.lat)}, ${fmtLon(r.lon)}).`, 'Wohin setzt der Strom dort, und wie stark ist er? Gezeitenkalender und Gezeitenstromtabelle im Bücherschapp – ein Klick auf die Raute in der Karte schlägt die Tabelle auf.'],
          given: {}, truth: { StR: z.set, StG: rate },
          custom: {
            StR: { check: (v) => { const d = Math.abs(adiff(v, z.set)); return d <= 10 ? { state: 'ok' } : d >= 150 ? { state: 'wrong', msg: `Etwa die Gegenrichtung – vor und nach HW verwechselt? HW ${STROM.name} in MEZ, Bordzeit MESZ.` } : { state: 'wrong', msg: `Andere Zeile? Abstand zu HW ${STROM.name} auf volle Stunden runden (MEZ → MESZ beachten).` }; },
              explain: `HW ${STROM.name} ${fmtTime(hz - 60)} MEZ = ${fmtTime(hz)} MESZ; ${fmtTime(t)} ist gerundet ${hour === 0 ? 'HW' : `${Math.abs(hour)} h ${hour < 0 ? 'vor' : 'nach'} HW`} → Raute ${r.id}, Zeile „${stundeText(hour)}“: ${String(z.set).padStart(3, '0')}°` },
            StG: { check: (v) => {
              if (alter === 'mitt' ? v >= z.nipp - 0.1 && v <= z.spring + 0.1 : near1(v, rate, 0.15)) return { state: 'ok' };
              if (alter !== 'mitt' && near1(v, alter === 'spring' ? z.nipp : z.spring, 0.1)) return { state: 'wrong', msg: `Andere Spalte – Tidenhub in ${BEZUG.name} ≈ ${fmtM(r1(hub))}: ${alterTxt}.` };
              return { state: 'wrong', msg: `Zeile „${stundeText(hour)}“ bei Raute ${r.id}; Tidenhub ≈ ${fmtM(r1(hub))}: ${alterTxt}.` };
            },
              explain: `Tidenhub ${BEZUG.name} ≈ ${fmtM(r1(hub))} → ${alterTxt}: Spring ${kn(z.spring)} kn, Nipp ${kn(z.nipp)} kn → ${kn(rate)} kn` },
          },
        };
      }
    },
  },
];
ALL_LESSONS.push(...GEZEITEN);

/** HW und NW des Strombezugsorts eines MEZ-Tages (Kanalinseln: Dover, sonst der Bezugsort) */
const tidesOfDayStrom = (y: number, m: number, d: number) => (STROM.id === BEZUG.id ? tidesOfDay(y, m, d) : tidesOfDayAt(STROM.id, y, m, d));
/** Tidenhub am Bezugsort um die Zeit t (ms UTC): HW minus nächstes NW – für Spring oder Nipp */
function hubAm(t: number): number {
  const d = new Date(t + 3600e3), ex = [-1, 0, 1].flatMap((k) => tidesOfDay(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + k));
  const hws = ex.filter((e) => e.hw), nws = ex.filter((e) => !e.hw);
  if (!hws.length || !nws.length) return 0;
  const hw = hws.reduce((a, e) => (Math.abs(e.t - t) < Math.abs(a.t - t) ? e : a)), nw = nws.reduce((a, e) => (Math.abs(e.t - hw.t) < Math.abs(a.t - hw.t) ? e : a));
  return hw.h - nw.h;
}
/** NW → HW → NW am Anschlussort (Bordzeit MESZ in Minuten, Höhen über SKN auf 0,1 m) – für Höhen- und Zeitaufgaben */
function tideAt(st: TideStation, from: 'nw' | 'hw', minStart = 4 * 60) {
  for (;;) {
    const day = seasonDay(), ex = tidesOfDay(day.y, day.m, day.d);
    const i = ex.findIndex((e, j) => e.hw === (from === 'hw') && ex[j + 1] && ex[j + 2] && mesz(day.y, day.m, day.d, e.t) > minStart);
    if (i < 0) continue;
    const pt = (e: { t: number; h: number; hw: boolean }) => ({ t: mesz(day.y, day.m, day.d, e.t) + (e.hw ? st.dHW : st.dNW), h: r1(hoeheAmOrt(st, r1(e.h))), hw: e.hw });
    return { day, a: pt(ex[i]), b: pt(ex[i + 1]), c: pt(ex[i + 2]) };
  }
}
const ortTxt = (name: string, ...ps: { t: number; h: number; hw: boolean }[]) => `${name}: ${ps.map((p) => `${p.hw ? 'HW' : 'NW'} ${fmtTime(p.t)} MESZ ${fmtM(p.h)}`).join(', ')} (schon auf den Ort umgerechnet).`;
const fmtMezMin = (t: number) => { const m = Math.floor((t + 3600e3) / 60e3) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const clockOk = (v: number, truth: number, tol: number) => Math.abs(adiff(v / 4, truth / 4)) * 4 <= tol;

const GEZEITEN2: Lesson[] = [
  {
    id: 'gz-bezugsort', title: 'Hoch- und Niedrigwasser am Bezugsort', only: 'tide',
    intro: [
      `Für die wichtigsten Häfen gibt es eigene Vorausberechnungen – die Bezugsorte. Hier sind das ${BEZUGSORTE().map((x) => bezugsName(x)).join(', ')}; ihre HW- und NW-Zeiten und -Höhen liest man direkt aus dem Gezeitenkalender.`,
      'Im Gezeitenkalender oben rechts den Bezugsort wählen, den Tag suchen, HW und NW ablesen. Zeiten in MEZ – im Sommer eine Stunde addieren.',
    ],
    rule: 'HW/NW direkt aus dem Kalender des Bezugsorts;  MESZ = MEZ + 1 h',
    rows: ['HWZ', 'HWH', 'NWZ', 'NWH'], dir: 'down', order: ['HWZ', 'HWH', 'NWZ', 'NWH'],
    make() {
      for (;;) {
        const id = pick(BEZUGSORTE().filter((x) => x !== BEZUG.id)), day = seasonDay(), ex = tidesOfDayAt(id, day.y, day.m, day.d);
        const i = ex.findIndex((e, j) => { const z = mesz(day.y, day.m, day.d, e.t); return e.hw && z >= 8 * 60 && z <= 15 * 60 && ex[j + 1] && !ex[j + 1].hw; });
        if (i < 0) continue;
        const hw = ex[i], nw = ex[i + 1], tH = mesz(day.y, day.m, day.d, hw.t), tN = mesz(day.y, day.m, day.d, nw.t), hH = r1(hw.h), hN = r1(nw.h);
        const clock = (truth: number) => (v: number): Res => clockOk(v, truth, 3) ? { state: 'ok' } : clockOk(v, truth - 60, 3) ? { state: 'wrong', msg: 'Eine Stunde daneben – der Kalender rechnet in MEZ, an Bord gilt MESZ = MEZ + 1 h.' } : { state: 'wrong', msg: `Gezeitenkalender, Bezugsort ${bezugsName(id)} wählen, den Tag suchen.` };
        const height = (truth: number) => (v: number): Res => near1(v, truth, 0.05) ? { state: 'ok' } : { state: 'wrong', msg: `Höhe direkt aus dem Kalender von ${bezugsName(id)} – kein Unterschied dazurechnen.` };
        return {
          text: [`${day.txt}. Du liegst in ${bezugsName(id)}.`, 'Wann ist dort zwischen 8 und 15 Uhr Hochwasser, wie hoch – und wann und wie hoch ist das folgende Niedrigwasser? Zeiten in Bordzeit (MESZ).'],
          given: {}, truth: { HWZ: tH, HWH: hH, NWZ: tN, NWH: hN },
          custom: {
            HWZ: { check: clock(tH), explain: `Kalender ${bezugsName(id)}: HW ${fmtTime(tH - 60)} MEZ = ${fmtTime(tH)} MESZ` },
            HWH: { check: height(hH), explain: `${fmtM(hH)} über SKN` },
            NWZ: { check: clock(tN), explain: `NW ${fmtTime(tN - 60)} MEZ = ${fmtTime(tN)} MESZ` },
            NWH: { check: height(hN), explain: `${fmtM(hN)} über SKN` },
          },
        };
      }
    },
  },
  {
    id: 'gz-springnipp', title: 'Alter der Gezeit, Steigdauer und Tidenstieg', only: 'tide',
    intro: [
      'Der Tidenhub schwankt mit dem Mond: Rund zwei Tage nach Voll- und Neumond ist Springzeit (großer Hub, starker Strom), rund zwei Tage nach den Vierteln Nippzeit (kleiner Hub, schwacher Strom), dazwischen Mittzeit. Den Abstand zur Springzeit nennt man das Alter der Gezeit.',
      'Für die Planung braucht man außerdem Steigdauer (NW → HW) und Tidenstieg (HW-Höhe − NW-Höhe) – im SKS-Formblatt Gezeiten stehen sie neben Falldauer und Tidenfall.',
      `In ${BEZUG.name} gilt im Modell: Tidenhub um ${fmtM(r1(HUB_SPRING))} Springzeit, um ${fmtM(r1(HUB_NEAP))} Nippzeit. Die Mondphasen stehen im Gezeitenkalender.`,
    ],
    rule: 'Steigdauer = HW-Zeit − NW-Zeit;  Tidenstieg = HW-Höhe − NW-Höhe;  Alter nach Mondphase bzw. Tidenhub',
    rows: ['TS', 'SD', 'AG'], dir: 'down', order: ['TS', 'SD', 'AG'],
    make() {
      for (;;) {
        const day = seasonDay(), ex = tidesOfDay(day.y, day.m, day.d);
        const i = ex.findIndex((e, j) => !e.hw && ex[j + 1]?.hw);
        if (i < 0) continue;
        const nw = ex[i], hw = ex[i + 1], minute = (t: number) => Math.floor((t + 3600e3) / 60e3);
        const ts = r1(r1(hw.h) - r1(nw.h)), sd = minute(hw.t) - minute(nw.t);
        const f = (ts - HUB_NEAP) / (HUB_SPRING - HUB_NEAP), ag = f > 0.66 ? 0 : f < 0.33 ? 2 : 1;
        const okAg = (v: number) => v === ag || (Math.abs(f - 0.66) < 0.1 && (v === 0 || v === 1)) || (Math.abs(f - 0.33) < 0.1 && (v === 1 || v === 2));
        return {
          text: [`${day.txt}, Gezeitenkalender ${BEZUG.name}.`, 'Vom ersten Niedrigwasser des Tages bis zum folgenden Hochwasser: Wie groß ist der Tidenstieg, wie lange die Steigdauer – und welches Alter hat die Gezeit?'],
          given: {}, truth: { TS: ts, SD: sd, AG: ag },
          choices: { AG: ['Springzeit', 'Mittzeit', 'Nippzeit'] },
          custom: {
            TS: { check: (v) => near1(v, ts, 0.05) ? { state: 'ok' } : { state: 'wrong', msg: 'HW-Höhe − NW-Höhe aus dem Kalender.' }, explain: `${fmtM(r1(hw.h))} − ${fmtM(r1(nw.h))} = ${fmtM(ts)}` },
            SD: { check: (v) => Math.abs(v - sd) <= 3 ? { state: 'ok' } : { state: 'wrong', msg: 'HW-Zeit − NW-Zeit (Stunden und Minuten).' }, explain: `${fmtMezMin(hw.t)} − ${fmtMezMin(nw.t)} MEZ = ${fmtHM(sd)} h` },
            AG: { check: (v) => okAg(v) ? { state: 'ok' } : { state: 'wrong', msg: `Tidenhub ${fmtM(ts)}: Springzeit um ${fmtM(r1(HUB_SPRING))}, Nippzeit um ${fmtM(r1(HUB_NEAP))} – oder Mondphase im Kalender ansehen (Springzeit rund 2 Tage nach Voll- und Neumond).` }, explain: `Tidenhub ${fmtM(ts)} → ${['Springzeit', 'Mittzeit', 'Nippzeit'][ag]}` },
          },
        };
      }
    },
  },
  {
    id: 'gz-kurve', title: 'Höhe der Gezeit mit der Tidenkurve', only: 'tide',
    intro: [
      'Genauer als die Zwölferregel ist die Tidenkurve des Bezugsorts (Admiralty-Verfahren, engl. tidal curve) – so rechnen SSS und RYA. Sie zeigt für jede Stunde vor und nach HW, welcher Anteil des Tidenhubs über NW erreicht ist (Faktor 0 bis 1).',
      'So geht es: HW und die NW davor bzw. danach aus dem Kalender. Tidenhub = HW-Höhe − NW-Höhe. Abstand der Uhrzeit zum HW ablesen, in der Tidenkurve den Faktor (zwischen Spring- und Nippkurve nach dem Tidenhub schätzen). Höhe = NW-Höhe + Faktor × Tidenhub.',
      'Vor HW gilt das NW davor, nach HW das NW danach. Zeiten im Kalender in MEZ – an Bord im Sommer MESZ.',
    ],
    rule: 'Höhe = NW-Höhe + Faktor (aus der Tidenkurve) × Tidenhub',
    example: 'Beispiel: HW 3,2 m, NW 0,6 m → Hub 2,6 m. 2 h vor HW zeigt die Kurve 0,7 → 0,6 + 0,7 × 2,6 = 2,4 m.',
    rows: ['GH'], dir: 'down', order: ['GH'],
    make() {
      for (;;) {
        const day = seasonDay(), ex = tidesOfDay(day.y, day.m, day.d), j = rint(0, ex.length - 1), hw = ex[j];
        if (!hw?.hw) continue;
        const h = Math.round(rnd(-5.5, 5.5) * 12) / 12, lw = h < 0 ? ex[j - 1] : ex[j + 1];
        if (!lw || lw.hw) continue;
        const t = mesz(day.y, day.m, day.d, hw.t) + Math.round(h * 60);
        if (t < 6 * 60 || t > 21 * 60) continue;
        const H = r1(hw.h), N = r1(lw.h), hub = r1(H - N), F = kurvenFaktor(h, hub), gh = r1(N + F * hub);
        const lin = r1(N + hub * (1 - Math.abs(h) / 6.2));
        return {
          text: [`${day.txt}. Wie hoch steht die Gezeit in ${BEZUG.name} um ${fmtTime(t)} MESZ?`, 'Gezeitenkalender und Tidenkurve im Bücherschapp.'],
          given: {}, truth: { GH: gh },
          custom: {
            GH: { check: (v) => near1(v, gh, 0.2) ? { state: 'ok' } : near1(v, lin, 0.1) && Math.abs(lin - gh) > 0.2 ? { state: 'wrong', msg: 'Gleichmäßig gerechnet – die Tidenkurve ist nicht gerade.' } : { state: 'wrong', msg: `Stunden zu HW: ${h < 0 ? 'vor' : 'nach'} HW – ${h < 0 ? 'das NW davor' : 'das NW danach'} nehmen; Faktor aus der Kurve × Tidenhub + NW-Höhe.` },
              explain: `HW ${fmtTime(mesz(day.y, day.m, day.d, hw.t))} MESZ ${fmtM(H)}, NW ${h < 0 ? 'davor' : 'danach'} ${fmtM(N)} → Hub ${fmtM(hub)}; ${fmtTime(t)} ist ${fmtHM(Math.abs(h * 60))} h ${h < 0 ? 'vor' : 'nach'} HW → Faktor ≈ ${F.toFixed(2).replace('.', ',')} → ${fmtM(N)} + ${F.toFixed(2).replace('.', ',')} × ${fmtM(hub)} = ${fmtM(gh)} (±0,2 m)` },
          },
        };
      }
    },
  },
  {
    id: 'gz-fenster', title: 'Zeitfenster über die Barre', only: 'tide',
    intro: [
      'Über eine flache Stelle kommst du nur, solange genug Wasser steht – ab einer Uhrzeit mit steigendem Wasser bis zu einer Uhrzeit mit fallendem. Dazwischen liegt das Zeitfenster (engl. tidal window).',
      'Erst die benötigte Höhe der Gezeit: Tiefgang + Sicherheit − Kartentiefe (bei trockenfallender Stelle + trockenfallende Höhe). Dann mit der Zwölferregel vorwärts (steigend, NW → HW) und rückwärts (fallend, HW → NW) die Zeiten suchen.',
      'Wer durch will, plant die Durchfahrt in die Mitte des Fensters – und weiß, wann er spätestens zurück sein muss.',
    ],
    rule: 'H min = Tiefgang + Sicherheit − Kartentiefe;  ab: steigend, bis: fallend (Zwölferregel)',
    rows: ['BH', 'TZ', 'TB'], dir: 'down', order: ['BH', 'TZ', 'TB'],
    make() {
      for (;;) {
        const st = anschluss(), { day, a, b, c } = tideAt(st, 'nw'), draft = pick([1.4, 1.9, 2.5]), sec = pick([0.3, 0.5]);
        const kt = r1(rnd(-1, 1.5)), bh = r1(draft + sec - kt);
        if (bh <= Math.max(a.h, c.h) + 0.2 || bh >= b.h - 0.3) continue;
        const tz = Math.round(twelfthsTime(a.t, a.h, b.t, b.h, bh)), tb = Math.round(twelfthsTime(b.t, b.h, c.t, c.h, bh));
        const where = kt < 0 ? `fällt laut Karte ${fmtM(-kt)} trocken` : `hat ${fmtM(kt)} Kartentiefe`;
        return {
          text: [`${day.txt}. Die flachste Stelle der Barre vor ${st.name} ${where}. Tiefgang ${fmtM(draft)}, du willst ${fmtM(sec)} Wasser unter dem Kiel.`, ortTxt(st.name, a, b, c), 'Welche Höhe der Gezeit brauchst du – und von wann bis wann kommst du darüber (Zwölferregel)?'],
          given: {}, truth: { BH: bh, TZ: tz, TB: tb },
          custom: {
            BH: { check: (v) => near1(v, bh, 0.05) ? { state: 'ok' } : { state: 'wrong', msg: kt < 0 ? 'Tiefgang + Sicherheit + trockenfallende Höhe.' : 'Tiefgang + Sicherheit − Kartentiefe.' }, explain: kt < 0 ? `${fmtM(draft)} + ${fmtM(sec)} + ${fmtM(-kt)} = ${fmtM(bh)}` : `${fmtM(draft)} + ${fmtM(sec)} − ${fmtM(kt)} = ${fmtM(bh)}` },
            TZ: { check: (v) => clockOk(v, tz, 12) ? { state: 'ok' } : { state: 'wrong', msg: 'Steigendes Wasser: NW → HW, Zwölftel bis zur benötigten Höhe zählen.' }, explain: `steigend ${fmtTime(a.t)}–${fmtTime(b.t)}: ${kn(r1(((bh - a.h) / (b.h - a.h)) * 12))} Zwölftel → etwa ${fmtTime(tz)} (±10 min)` },
            TB: { check: (v) => clockOk(v, tb, 12) ? { state: 'ok' } : { state: 'wrong', msg: 'Fallendes Wasser: HW → NW, wann ist die Höhe wieder unterschritten?' }, explain: `fallend ${fmtTime(b.t)}–${fmtTime(c.t)}: ${kn(r1(((b.h - bh) / (b.h - c.h)) * 12))} Zwölftel gefallen → etwa ${fmtTime(tb)} (±10 min)` },
          },
        };
      }
    },
  },
  {
    id: 'gz-lot', title: 'Lotung beschicken', only: 'tide',
    intro: [
      'Das Echolot zeigt die Wassertiefe jetzt. Um sie mit der Karte zu vergleichen, rechnest du sie auf Kartennull zurück: Kartentiefe = gelotete Tiefe − Höhe der Gezeit. Das heißt Lotung beschicken.',
      'Mit der beschickten Lotung prüfst du deinen Ort: Liegt der gegisste Ort an einer Stelle mit dieser Kartentiefe, passt er; sonst suchst du die Tiefenlinie, auf der du wirklich stehst.',
      'Die Höhe der Gezeit nimmst du aus HW und NW des Orts mit der Zwölferregel. Das Echolot misst ab dem Geber – hier ist es auf die Wasseroberfläche eingestellt.',
    ],
    rule: 'Kartentiefe = Lotung − Höhe der Gezeit',
    rows: ['GH', 'KT'], dir: 'down', order: ['GH', 'KT'],
    make() {
      for (;;) {
        const st = anschluss(), rising = Math.random() < 0.5, { day, a, b } = tideAt(st, rising ? 'nw' : 'hw');
        const t = a.t + Math.round(((b.t - a.t) * rint(4, 20)) / 24 / 5) * 5, gh = r1(twelfths(a.t, a.h, b.t, b.h, t));
        const kt = r1(rnd(2, 12)), echo = r1(kt + gh);
        if (gh < 0.3) continue;
        return {
          text: [`${day.txt}, ${fmtTime(t)} MESZ, in der Nähe von ${st.name}. Das Echolot zeigt ${fmtM(echo)}.`, ortTxt(st.name, a, b), 'Wie hoch steht die Gezeit (Zwölferregel), und welche Kartentiefe entspricht der Lotung?'],
          given: {}, truth: { GH: gh, KT: kt },
          custom: {
            GH: { check: (v) => near1(v, gh, 0.1) ? { state: 'ok' } : { state: 'wrong', msg: 'Zwölferregel zwischen den beiden Scheiteln.' }, explain: `Zwölferregel ${fmtTime(a.t)} → ${fmtTime(b.t)}, um ${fmtTime(t)}: ${fmtM(gh)}` },
            KT: { check: (v) => near1(v, kt, 0.15) ? { state: 'ok' } : near1(v, r1(echo + gh), 0.1) ? { state: 'wrong', msg: 'Höhe der Gezeit addiert – sie steckt schon in der Lotung und wird abgezogen.' } : { state: 'wrong', msg: 'Kartentiefe = Lotung − Höhe der Gezeit.' }, explain: `${fmtM(echo)} − ${fmtM(gh)} = ${fmtM(kt)}` },
          },
        };
      }
    },
  },
  {
    id: 'gz-stau', title: 'Windstau', only: 'tide',
    intro: [
      `Die Gezeitentafeln rechnen ohne Wetter. Anhaltender auflandiger Wind (${gezeitengebiet().auflandig} in ${gezeitengebiet().im}) drückt Wasser an die Küste – Windstau, das Wasser steht höher. Ablandiger Wind (${gezeitengebiet().ablandig}) senkt es, manchmal unter Kartennull.`,
      `Die Abweichung meldet die Wasserstandsvorhersage (${gezeitengebiet().amt}), z. B. „HW 0,5 m höher als vorausberechnet“. Sie wird zur Höhe der Gezeit addiert bzw. abgezogen – vor allem ablandiger Wind ist für Barren und Watt gefährlich.`,
    ],
    rule: 'Höhe mit Wind = vorausberechnete Höhe + Abweichung;  Wassertiefe = Kartentiefe + Höhe',
    rows: ['HWH', 'wt'], dir: 'down', order: ['HWH', 'wt'],
    make() {
      for (;;) {
        const st = anschluss(), { day, a, b } = tideAt(st, 'nw'), stau = pick([0.4, 0.6, 0.8, -0.4, -0.6, -0.8]);
        const kt = r1(rnd(-0.5, 1.5)), hwh = r1(b.h + stau), wt = r1(kt + hwh);
        if (wt < 0.5) continue;
        const wind = stau > 0 ? 'nach zwei Tagen Nordwest 7' : 'nach zwei Tagen Ost 6';
        return {
          text: [`${day.txt}. ${ortTxt(st.name, a, b)}`, `Wasserstandsvorhersage ${wind}: HW ${Math.abs(stau).toFixed(1).replace('.', ',')} m ${stau > 0 ? 'höher' : 'niedriger'} als vorausberechnet.`, `Wie hoch steht das HW wirklich, und wie viel Wasser ist dann über einer Barre, die ${kt < 0 ? `${fmtM(-kt)} trockenfällt` : `${fmtM(kt)} Kartentiefe hat`}?`],
          given: {}, truth: { HWH: hwh, wt },
          custom: {
            HWH: { check: (v) => near1(v, hwh, 0.05) ? { state: 'ok' } : near1(v, b.h, 0.05) ? { state: 'wrong', msg: 'Das ist die vorausberechnete Höhe – die Abweichung fehlt.' } : near1(v, r1(b.h - stau), 0.05) ? { state: 'wrong', msg: `Vorzeichen verdreht: ${stau > 0 ? 'höher' : 'niedriger'} heißt ${stau > 0 ? '+' : '−'}.` } : { state: 'wrong', msg: 'Vorausberechnete HW-Höhe + Abweichung.' }, explain: `${fmtM(b.h)} ${stau > 0 ? '+' : '−'} ${fmtM(Math.abs(stau))} = ${fmtM(hwh)}` },
            wt: { check: (v) => near1(v, wt, 0.1) ? { state: 'ok' } : { state: 'wrong', msg: kt < 0 ? 'Höhe − trockenfallende Höhe.' : 'Kartentiefe + Höhe.' }, explain: kt < 0 ? `${fmtM(hwh)} − ${fmtM(-kt)} = ${fmtM(wt)}` : `${fmtM(kt)} + ${fmtM(hwh)} = ${fmtM(wt)}` },
          },
        };
      }
    },
  },
  {
    id: 'gz-anker', title: 'Trockenfallen und Ankern', only: 'tide',
    intro: [
      'Im Watt kann man trockenfallen: Bei Hochwasser ankern, mit dem fallenden Wasser setzt das Boot auf, beim nächsten Hochwasser schwimmt es wieder auf. Wann es aufsitzt, ergibt die Zwölferregel rückwärts: wenn die Höhe der Gezeit auf Tiefgang − Kartentiefe gefallen ist.',
      'Die Ankerkette muss für das höchste Wasser reichen: mindestens dreimal die Wassertiefe bei Hochwasser (bei Leine oder Wind mehr, fünfmal).',
    ],
    rule: 'Aufsitzen bei Höhe = Tiefgang − Kartentiefe (fallend);  Kette ≥ 3 × Wassertiefe bei HW',
    rows: ['TA', 'KL'], dir: 'down', order: ['TA', 'KL'],
    make() {
      for (;;) {
        const st = anschluss(), { day, a, b } = tideAt(st, 'hw'), draft = pick([1.2, 1.4, 1.9]), kt = r1(rnd(-0.4, 0.8));
        const hs = r1(draft - kt);
        if (hs <= b.h + 0.2 || hs >= a.h - 0.2) continue;
        const ta = Math.round(twelfthsTime(a.t, a.h, b.t, b.h, hs)), wHW = r1(kt + a.h), kl = Math.ceil(3 * wHW);
        return {
          text: [`${day.txt}. Du ankerst bei Hochwasser vor ${st.name} an einer Stelle, die ${kt < 0 ? `${fmtM(-kt)} trockenfällt` : `${fmtM(kt)} Kartentiefe hat`}. Tiefgang ${fmtM(draft)}.`, ortTxt(st.name, a, b), 'Wann sitzt das Boot auf, und wie viel Kette steckst du mindestens?'],
          given: {}, truth: { TA: ta, KL: kl },
          custom: {
            TA: { check: (v) => clockOk(v, ta, 12) ? { state: 'ok' } : { state: 'wrong', msg: 'Fallendes Wasser: Zwölftel ab HW zählen, bis die Höhe Tiefgang − Kartentiefe erreicht ist.' }, explain: `aufsitzen bei ${fmtM(draft)} − (${fmtM(kt)}) = ${fmtM(hs)} Höhe; fallend ${fmtTime(a.t)} → ${fmtTime(b.t)} → etwa ${fmtTime(ta)} (±10 min)` },
            KL: { check: (v) => v >= kl - 1 && v <= Math.ceil(5 * wHW) + 1 ? { state: 'ok' } : v < kl ? { state: 'wrong', msg: `Zu kurz – Wassertiefe bei HW ${fmtM(wHW)}, mindestens das Dreifache.` } : { state: 'wrong', msg: 'Mehr als das Fünffache – das schwoit weit herum.' }, explain: `Wassertiefe bei HW ${fmtM(kt)} + ${fmtM(a.h)} = ${fmtM(wHW)}; × 3 = ${kl} m (bei Wind bis 5 ×)` },
          },
        };
      }
    },
  },
  {
    id: 'gz-durchfahrt', title: 'Durchfahrtshöhe unter einer Brücke', only: 'tide',
    intro: [
      'Die Durchfahrtshöhe einer Brücke oder Freileitung steht in der Karte – bezogen auf ein hohes Wasser, in Deutschland meist mittleres Hochwasser (MHW), bei der RYA das höchste Springhochwasser (HAT bzw. MHWS). Steht das Wasser niedriger, ist mehr Platz.',
      'Platz über dem Mast = Durchfahrtshöhe + (Höhe des Bezugs − Höhe der Gezeit jetzt) − Masthöhe über Wasser. Antenne und Windex gehören zur Masthöhe, und ein Sicherheitsabstand auch.',
    ],
    rule: 'Luft = Durchfahrtshöhe + (MHW − Höhe der Gezeit) − Masthöhe',
    rows: ['GH', 'LH'], dir: 'down', order: ['GH', 'LH'],
    make() {
      for (;;) {
        const st = anschluss(), rising = Math.random() < 0.5, { day, a, b } = tideAt(st, rising ? 'nw' : 'hw');
        const t = a.t + Math.round(((b.t - a.t) * rint(4, 20)) / 24 / 5) * 5, gh = r1(twelfths(a.t, a.h, b.t, b.h, t));
        const mhw = r1(Math.max(a.h, b.h) - rnd(0, 0.3)), dh = pick([12, 14, 15, 16, 18]), mast = r1(rnd(dh - 1.5, dh + 1.5));
        const lh = r1(dh + mhw - gh - mast);
        return {
          text: [`${day.txt}, ${fmtTime(t)} MESZ, vor ${st.name}. Eine Brücke hat ${dh} m Durchfahrtshöhe über MHW; MHW liegt dort ${fmtM(mhw)} über SKN. Dein Mast ragt ${fmtM(mast)} über die Wasserlinie.`, ortTxt(st.name, a, b), 'Wie hoch steht die Gezeit (Zwölferregel), und wie viel Luft bleibt über dem Mast?'],
          given: {}, truth: { GH: gh, LH: lh },
          custom: {
            GH: { check: (v) => near1(v, gh, 0.1) ? { state: 'ok' } : { state: 'wrong', msg: 'Zwölferregel zwischen den beiden Scheiteln.' }, explain: `Zwölferregel ${fmtTime(a.t)} → ${fmtTime(b.t)}, um ${fmtTime(t)}: ${fmtM(gh)}` },
            LH: { check: (v) => near1(v, lh, 0.15) ? { state: 'ok' } : near1(v, r1(dh - mast), 0.1) ? { state: 'wrong', msg: 'Ohne Gezeit gerechnet – das Wasser steht nicht auf MHW.' } : near1(v, r1(dh - (mhw - gh) - mast), 0.1) ? { state: 'wrong', msg: 'Vorzeichen: steht das Wasser unter MHW, ist mehr Platz.' } : { state: 'wrong', msg: 'Durchfahrtshöhe + (MHW − Höhe der Gezeit) − Masthöhe.' }, explain: `${dh} + (${fmtM(mhw)} − ${fmtM(gh)}) − ${fmtM(mast)} = ${fmtM(lh)}${lh < 1 ? ' – zu knapp, warten!' : ''}` },
          },
        };
      }
    },
  },
];
ALL_LESSONS.push(...GEZEITEN2);

// ── Strom über mehrere Stunden, Radar ──────────────────────────────────
/** kein Land zwischen a und b (Radarschatten) */
const sichtfrei = (c: Ctx, a: V, b: V) => { const n = 30; for (let k = 1; k < n; k++) { const q: V = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]; if (c.onLand(q) || c.depthAt(q) <= 0) return false; } return true; };
/** Vektor (Ost, Nord) in sm */
type NV = [number, number];
const nv = (deg: number, nm: number): NV => [Math.sin((deg * Math.PI) / 180) * nm, Math.cos((deg * Math.PI) / 180) * nm];
const nvDir = (v: NV) => norm((Math.atan2(v[0], v[1]) * 180) / Math.PI);
const nvLen = (v: NV) => Math.hypot(v[0], v[1]);
/** Gezeitenstrom je Stunde an einem Ort ab einer Stunde zu HW Helgoland, auf ganze Grad und 0,1 kn gerundet */
function stundenStrom(c: Ctx, p: V, h0: number, n: number, fac: number): Current[] {
  const { lon, lat } = c.ll(p);
  return Array.from({ length: n }, (_, i) => { const sp = streamField(lon, lat, h0 + i + 0.5, 1); return { set: Math.round(sp.set) % 360, rate: r1(sp.rate * fac) }; });
}
const stromText = (cs: Current[], h0: number) => cs.map((x, i) => `${i + 1}. Stunde (${stundeText(h0 + i)} bis ${stundeText(h0 + i + 1)} HW ${STROM.name}): ${fmtCourse(x.set)} mit ${kn(x.rate)} kn`);

const STROM2: Lesson[] = [
  {
    id: 'strom-stunden', title: 'Kurs gegen den Strom über mehrere Stunden', only: 'tide',
    intro: [
      'Dauert die Strecke mehrere Stunden, ändert der Gezeitenstrom unterwegs Richtung und Stärke. Statt für jede Stunde neu vorzuhalten, rechnet man einen Kurs für die ganze Strecke: Die Ströme aller Stunden werden hintereinander angetragen.',
      'Konstruktion (engl. course to steer over several hours): Von A die Stromvektoren der ersten, zweiten, dritten Stunde aneinanderhängen. Vom Endpunkt zum Ziel B zeichnen – das ist der Weg durchs Wasser. Seine Richtung ist der KdW, seine Länge geteilt durch die Stunden die nötige Fahrt.',
      'Ergebnis: Das Boot läuft nicht auf der Kurslinie, sondern versetzt mal hierhin, mal dorthin – und kommt nach der geplanten Zeit in B an. Fahrt über Grund im Mittel = Distanz A–B ÷ Zeit.',
    ],
    rule: 'Weg durchs Wasser = (B − A) − Summe der Ströme;  KdW = seine Richtung;  FüG = Distanz ÷ Zeit',
    rows: ['KdW', 'FueG'], dir: 'down', order: ['KdW', 'FueG'],
    make(c) {
      for (;;) {
        const r = c.route(), n = pick([2, 3]), h0 = rint(-6, 6 - n), fac = rnd(0.7, 1);
        const cs = stundenStrom(c, r.a, h0, n, fac), C = cs.reduce<NV>((acc, x) => { const v = nv(x.set, x.rate); return [acc[0] + v[0], acc[1] + v[1]]; }, [0, 0]);
        const AB = nv(r.course, r.nm), W: NV = [AB[0] - C[0], AB[1] - C[1]], fdw = nvLen(W) / n;
        if (fdw < 3.5 || fdw > 7 || nvLen(C) < 0.8) continue;
        const kdw = Math.round(nvDir(W)) % 360, fueg = r1(r.nm / n);
        const lines: NonNullable<Task['sol']>['lines'] = [];
        let p = r.a;
        for (const x of cs) { const q = add(p, c.vec(x.set, x.rate, p)); lines.push({ a: p, b: q, colour: '#1d4f86', arrow: true, heads: 3 }); p = q; }
        lines.push({ a: p, b: r.b, colour: '#1f7a3a', arrow: true, label: `KdW ${fmtCourse(kdw)}` }, { a: r.a, b: r.b, colour: '#8a1f7a', dash: true });
        return {
          a: r.a, b: r.b,
          text: [`Von A (${r.aName}) nach B (${r.bName}) willst du in ${n} Stunden. Dein Boot macht dafür ${kn(r1(fdw))} kn durchs Wasser, kein Wind. Strom laut Gezeitenstromtabelle:`, ...stromText(cs, h0), 'Welchen Kurs durchs Wasser steuerst du die ganze Zeit, und wie schnell bist du im Mittel über Grund?'],
          given: {}, truth: { KdW: kdw, FueG: fueg },
          custom: {
            KdW: { check: (v) => { const x = Math.abs(adiff(v, kdw)); return x <= 3 ? { state: 'ok' } : Math.abs(adiff(v, nvDir([AB[0] + C[0], AB[1] + C[1]]))) <= 4 ? { state: 'wrong', msg: 'Ströme in die falsche Richtung verrechnet: Sie werden von A aus angetragen, der Weg durchs Wasser führt vom Ende der Ströme nach B.' } : Math.abs(adiff(v, r.course)) <= 2 ? { state: 'wrong', msg: 'Das ist der Kurs über Grund – gegen den Strom muss vorgehalten werden.' } : { state: 'wrong', msg: `${Math.round(x)}° daneben – Stromvektoren aller ${n} Stunden von A aus aneinanderhängen, vom Endpunkt nach B.` }; },
              explain: `Ströme von A aus aneinander (zusammen ${fmtCourse(Math.round(nvDir(C)))} ${fmtNm(r1(nvLen(C)))}); vom Endpunkt nach B: ${fmtCourse(kdw)}, ${fmtNm(r1(nvLen(W)))} in ${n} h = ${kn(r1(fdw))} kn` },
            FueG: { check: (v) => near1(v, fueg, 0.2) ? { state: 'ok' } : { state: 'wrong', msg: 'Distanz A–B ÷ Zeit.' }, explain: `${fmtNm(r.nm)} ÷ ${n} h = ${kn(fueg)} kn` },
          },
          sol: { lines, marks: [] },
        };
      }
    },
  },
  {
    id: 'gegisst-gezeiten', title: 'Gegisster Ort mit Gezeitenstrom', only: 'tide',
    intro: [
      'Wie beim gegissten Ort mit Strom – nur ändert sich der Gezeitenstrom jede Stunde. Am Koppelort trägst du deshalb den Strom jeder Stunde einzeln an, hintereinander.',
      `Woher der Strom kommt: Stromatlas oder Gezeitenstromtabelle, Stunde für Stunde zu HW ${STROM.name}. Dauert die letzte Spanne keine volle Stunde, nur den Anteil antragen.`,
    ],
    rule: 'GO = KO + Strom 1. Stunde + Strom 2. Stunde + …',
    rows: ['dist', 'pos'], dir: 'down', order: ['dist', 'pos'],
    distHint: 'Strecke durchs Wasser = Logge neu − Logge alt', distExplain: 'Logge neu − Logge alt (Strecke durchs Wasser)',
    posHint: 'Koppelort aus KdW und Logge, dann die Ströme der einzelnen Stunden nacheinander antragen',
    posExplain: 'Koppelort, daran die Ströme Stunde für Stunde',
    make(c) {
      for (;;) {
        const r = c.route(), k = Math.round(r.course) % 360, n = pick([2, 3]), fdw = pick([4, 4.5, 5, 5.5]), d = r1(fdw * n);
        const h0 = rint(-6, 6 - n), cs = stundenStrom(c, r.a, h0, n, rnd(0.7, 1));
        const ko = add(r.a, c.vec(k, d, r.a));
        let go = ko; const lines: NonNullable<Task['sol']>['lines'] = [{ a: r.a, b: ko, colour: '#1f7a3a', arrow: true, label: `KdW ${fmtCourse(k)} · ${fmtNm(d)}` }];
        for (const x of cs) { const q = add(go, c.vec(x.set, x.rate, go)); lines.push({ a: go, b: q, colour: '#1d4f86', arrow: true, heads: 3 }); go = q; }
        if (c.depthAt(go) < 1 || c.depthAt(ko) < 1) continue;
        const log0 = r1(rnd(3, 45)), t0 = rint(8, 14) * 60;
        const first = add(ko, c.vec(cs[0].set, cs[0].rate, ko));
        return {
          a: r.a, fix: go, sym: 'go',
          text: [`Um ${fmtTime(t0)} Uhr warst du genau bei A (${r.aName}) und steuerst seitdem KdW ${fmtCourse(k)}. Strom laut Gezeitenstromtabelle:`, ...stromText(cs, h0), `Logge um ${fmtTime(t0)} Uhr: ${logNm(log0)} sm, um ${fmtTime(t0 + n * 60)} Uhr: ${logNm(log0 + d)} sm.`, `Wo stehst du um ${fmtTime(t0 + n * 60)} Uhr?`],
          given: {}, truth: { dist: d },
          alt: [{ p: ko, msg: 'Das ist der Koppelort – die Ströme fehlen noch.' }, { p: first, msg: 'Nur der Strom der ersten Stunde – die weiteren Stunden ebenfalls antragen.' }],
          sol: { lines: [...lines, { a: r.a, b: go, colour: '#8a1f7a', dash: true, arrow: true, heads: 2, label: 'über Grund' }], marks: [{ p: ko, label: 'KO', sym: 'ko', along: [ko[0] - r.a[0], ko[1] - r.a[1]] }, { p: go, label: `GO ${fmtTime(t0 + n * 60)}`, sym: 'go' }] },
        };
      }
    },
  },
  {
    id: 'versegelung-strom', title: 'Versegelungspeilung mit Strom',
    intro: [
      'Bei der Versegelungspeilung wird die erste Standlinie um den Weg zwischen den Peilungen versetzt. Setzt Strom, ist das der Weg über Grund: Kurs und Strecke durchs Wasser plus Strom × Zeit (engl. running fix with tide).',
      'Konstruktion: von einem Punkt der ersten Standlinie KdW und Logge-Strecke abtragen, daran den Strom für die verstrichene Zeit – durch den Endpunkt die Parallele zur ersten Standlinie. Ihr Schnitt mit der zweiten Standlinie ist der Ort.',
    ],
    rule: 'Standlinie 1 um (KdW × Logge + Strom × Zeit) versetzen;  Ort = Schnitt mit Standlinie 2',
    rows: ['dist', 'pos'], dir: 'down', order: ['dist', 'pos'],
    distHint: 'Strecke durchs Wasser = Logge neu − Logge alt', distExplain: 'Logge neu − Logge alt',
    posHint: 'Standlinie 1 um Weg durchs Wasser und Strom versetzen, mit Standlinie 2 schneiden',
    posExplain: 'Schnitt der um den Weg über Grund versetzten ersten Standlinie mit der zweiten',
    make(c) {
      for (let i = 0; ; i++) {
        const R = c.running(), fdw = pick([4, 5, 6]), dt = Math.max(15, Math.round(((R.nm / fdw) * 60) / 5) * 5);
        const cur = c.flowAt(R.s0, pick([1, 1.5, 2])), cd = (cur.rate * dt) / 60;
        const water = c.vec(R.course, R.nm, R.s0), drift = c.vec(cur.set, cd, R.s0), s1 = add(add(R.s0, water), drift);
        if (c.depthAt(s1) < 2) continue;
        const b1 = Math.round(R.o1.brg) % 360, b2 = Math.round(rhumbDeg(c, s1, R.o2.p)) % 360;
        const fix = crossAt(add(add(R.o1.p, water), drift), b1, R.o2.p, b2);
        const noCur = crossAt(add(R.o1.p, water), b1, R.o2.p, b2);
        if (!fix || (noCur && Math.hypot(fix[0] - noCur[0], fix[1] - noCur[1]) < Math.hypot(...c.vec(0, 0.25, fix)))) { if (i < 50) continue; }
        if (!fix) continue;
        const log0 = r1(rnd(3, 45)), t0 = rint(8 * 12, 16 * 12) * 5;
        return {
          objs: R.same ? [{ p: R.o1.p, name: R.o1.name, read: b1, hand: true }] : [{ p: R.o1.p, name: R.o1.name, read: b1, hand: true }, { p: R.o2.p, name: R.o2.name, read: b2, hand: true }],
          fix, current: cur,
          text: [`Du steuerst KdW ${fmtCourse(R.course)}, kein Wind. Der Strom setzt ${fmtCourse(cur.set)} mit ${kn(cur.rate)} kn. Um ${fmtTime(t0)} Uhr peilst du P1 – ${R.o1.name} – rechtweisend in ${fmtCourse(b1)}. Logge ${logNm(log0)} sm.`,
            `Um ${fmtTime(t0 + dt)} Uhr peilst du ${R.same ? 'dasselbe Objekt' : `P2 – ${R.o2.name} –`} in ${fmtCourse(b2)}. Logge ${logNm(log0 + R.nm)} sm.`, `Wo stehst du um ${fmtTime(t0 + dt)} Uhr?`],
          given: {}, truth: { dist: R.nm },
          alt: noCur ? [{ p: noCur, msg: 'Ohne Strom versetzt – der Strom hat das Boot in der Zeit zusätzlich versetzt; ihn an den Weg durchs Wasser anhängen.' }] : [],
        };
      }
    },
  },
  {
    id: 'radar-peilung', title: 'Radar: Seitenpeilung und Abstand',
    intro: [
      'Im Radarbild „Head-up“ zeigt der Bug nach oben; die Peilung auf dem Schirm ist eine Seitenpeilung – Winkel vom Bug aus im Uhrzeigersinn. Für die Karte brauchst du die rechtweisende Peilung: rwP = rwK + Seitenpeilung (über 360° hinaus: 360° abziehen).',
      'Ablesen: elektronische Peillinie (EBL) auf das Echo legen, Messring (VRM) an seinen Rand – oder die Entfernungsringe schätzen. Mit Peilung und Abstand eines Objekts – Tonne mit Radarreflektor, Bake, Feuerträger – hast du deinen Ort.',
      'Bei „North-up“ ist die Peilung schon auf Nord bezogen – im SKS kommt Head-up vor.',
    ],
    rule: 'rwP = rwK + Seitenpeilung;  Ort = vom Objekt aus Abstand in Richtung rwP ± 180°',
    rows: ['rwP', 'pos'], dir: 'down', order: ['rwP', 'pos'],
    posHint: 'Standlinie durch das Objekt zeichnen und den Radarabstand vom Objekt zum Boot hin abtragen',
    posExplain: 'auf der Standlinie den Radarabstand vom Objekt zum Boot hin abgetragen',
    make(c) {
      for (;;) {
        const w = c.water(5), ship = w.p, rwK = rint(0, 71) * 5;
        const cand = c.data.marks.filter(radarZeichen).map((m) => ({ m, p: markP(c, m) })).filter((x) => { const d = nmAB(c, ship, x.p); return d > 0.8 && d < 2.6 && sichtfrei(c, ship, x.p); });
        if (!cand.length) continue;
        const o = pick(cand), rwP = Math.round(rhumbDeg(c, ship, o.p)) % 360, sp = norm(rwP - rwK), d = r1(nmAB(c, ship, o.p));
        return {
          a: o.p, fix: ship, sym: 'ob', posTol: 0.15,
          radar: { pos: ship, head: rwK, titel: 'Radar – Head-up', range: 3 },
          alt: [{ p: add(o.p, c.vec(rwP, d, o.p)), msg: 'Abstand in Peilrichtung abgetragen – das Boot liegt auf der anderen Seite des Objekts.' }],
          text: [`Du steuerst rwK ${fmtCourse(rwK)}. Das Echo von A – ${beschreibe(o.m)} – siehst du auf dem Radar.`, 'Miss Seitenpeilung und Abstand am Radar: Welche rechtweisende Peilung ist das, und wo stehst du?'],
          given: {}, truth: { rwP },
          custom: { rwP: { check: (v) => Math.abs(adiff(v, rwP)) <= 3 ? { state: 'ok' } : Math.abs(adiff(v, sp)) <= 3 ? { state: 'wrong', msg: 'Das ist die Seitenpeilung – der Kurs kommt dazu.' } : Math.abs(adiff(v, norm(rwK - sp))) <= 3 ? { state: 'wrong', msg: 'Seitenpeilung abgezogen – sie wird zum Kurs addiert.' } : { state: 'wrong', msg: 'EBL auf das Echo, Seitenpeilung ablesen; rwP = rwK + Seitenpeilung.' }, explain: `Seitenpeilung etwa ${fmtCourse(sp)}, Abstand etwa ${fmtNm(d)}; ${fmtCourse(rwK)} + ${fmtCourse(sp)} = ${fmtCourse(rwP)}` } },
        };
      }
    },
  },
  {
    id: 'radar-ort', title: 'Radar: Ort aus zwei Abständen',
    intro: [
      'Abstände misst das Radar genauer als Peilungen. Zwei Abstände zu zwei Objekten ergeben einen Ort: Um jedes Objekt einen Kreis mit dem gemessenen Abstand schlagen (Zirkel an der Breitenskala) – wo sich die Kreise schneiden, stehst du.',
      'Zwei Kreise schneiden sich meist zweimal; der richtige Schnittpunkt ist der, von dem aus die Objekte so liegen wie auf dem Schirm (die Peilung grob dazu nehmen).',
    ],
    rule: 'Ort = Schnitt zweier Abstandskreise (Radius = VRM)',
    rows: ['pos'], dir: 'down', order: ['pos'],
    posHint: 'Um beide Objekte mit dem Zirkel den gemessenen Abstand schlagen, den passenden Schnittpunkt nehmen',
    posExplain: 'Schnitt der beiden Abstandskreise',
    make(c) {
      for (;;) {
        const w = c.water(5), ship = w.p, head = rint(0, 71) * 5;
        const cand = c.data.marks.filter(radarZeichen).map((m) => ({ m, p: markP(c, m) })).filter((x) => { const d = nmAB(c, ship, x.p); return d > 0.6 && d < 2.8 && sichtfrei(c, ship, x.p); });
        let pair: typeof cand = [];
        for (const a of cand) for (const b of cand) { if (a === b || pair.length) continue; const x = Math.abs(adiff(rhumbDeg(c, ship, a.p), rhumbDeg(c, ship, b.p))); if (x > 50 && x < 130) pair = [a, b]; }
        if (pair.length < 2) continue;
        return {
          a: pair[0].p, b: pair[1].p, fix: ship, sym: 'ob', posTol: 0.15, alt: [],
          radar: { pos: ship, head, titel: 'Radar – Head-up', range: 3 },
          text: [`Auf dem Radar siehst du A – ${beschreibe(pair[0].m)} – und B – ${beschreibe(pair[1].m)}.`, 'Miss beide Abstände mit dem Messring (VRM). Wo stehst du?'],
          sol: { lines: pair.map((x, k) => ({ a: x.p, b: ship, colour: '#1d4f86', dash: true, label: `${k ? 'B' : 'A'} ${fmtNm(r1(nmAB(c, ship, x.p)))}` })), marks: [{ p: ship, label: 'Ort', sym: 'ob' as Sym }] },
          given: {}, truth: {},
        };
      }
    },
  },
  {
    id: 'radarplot', title: 'Radarplot: Kollisionsgefahr',
    intro: [
      'Ein Radarziel zweimal im Abstand von einigen Minuten peilen und messen. Die beiden Lagen vom eigenen Schiff aus in die Karte oder auf eine Plotspinne zeichnen: Die Linie durch beide Punkte ist die relative Bewegung des Ziels.',
      'Der nächste Passierabstand (CPA) ist der kleinste Abstand dieser Linie vom eigenen Schiff, die Zeit bis dahin (TCPA) folgt aus der Geschwindigkeit entlang der Linie. Bleibt die Peilung stehen und nimmt der Abstand ab, ist der CPA null – Kollisionsgefahr (Regel 7 KVR).',
      'Den wahren Kurs und die Fahrt des Ziels erhältst du, indem du an die relative Bewegung den eigenen Weg anhängst: Ziel wahr = relativ + eigenes Schiff (Vektoren für dieselbe Zeit).',
    ],
    rule: 'relativ = Lage 2 − Lage 1;  CPA = kleinster Abstand der Relativlinie;  Ziel wahr = relativ + eigener Weg',
    rows: ['CPA', 'TCPA', 'GK', 'GF'], dir: 'down', order: ['CPA', 'TCPA', 'GK', 'GF'],
    make(c) {
      for (;;) {
        const ko = rint(0, 71) * 5, vo = pick([5, 5.5, 6, 6.5]), kt = rint(0, 71) * 5, vt = pick([8, 10, 12, 14, 16]);
        const Vo = nv(ko, vo), Vt = nv(kt, vt), Vr: NV = [Vt[0] - Vo[0], Vt[1] - Vo[1]];
        if (nvLen(Vr) < 4) continue;
        const cpa0 = pick([0, 0.2, 0.4, 0.6, 1, 1.5]) * pick([-1, 1]), tc = rint(15, 30) / 60, dt = pick([6, 6, 12]) / 60;
        const u: NV = [Vr[0] / nvLen(Vr), Vr[1] / nvLen(Vr)], perp: NV = [-u[1] * cpa0, u[0] * cpa0];
        const P2: NV = [perp[0] - Vr[0] * tc, perp[1] - Vr[1] * tc], P1: NV = [P2[0] - Vr[0] * dt, P2[1] - Vr[1] * dt];
        if (nvLen(P1) > 9 || nvLen(P1) < 2) continue;
        // gerundete Beobachtungen – daraus die Wahrheit, wie sie auch der Prüfling rechnet
        const b1 = Math.round(nvDir(P1)) % 360, d1 = r1(nvLen(P1)), b2 = Math.round(nvDir(P2)) % 360, d2 = r1(nvLen(P2));
        const Q1 = nv(b1, d1), Q2 = nv(b2, d2), R: NV = [(Q2[0] - Q1[0]) / dt, (Q2[1] - Q1[1]) / dt];
        const along = -(Q2[0] * R[0] + Q2[1] * R[1]) / (nvLen(R) ** 2);
        if (along <= 0) continue;
        const cp: NV = [Q2[0] + R[0] * along, Q2[1] + R[1] * along], cpa = r1(nvLen(cp)), T: NV = [R[0] + Vo[0], R[1] + Vo[1]];
        const t0 = rint(8 * 12, 18 * 12) * 5, t2 = t0 + Math.round(dt * 60), tcpa = Math.round(t2 + along * 60), gk = Math.round(nvDir(T)) % 360, gf = r1(nvLen(T));
        return {
          radar: { pos: c.water(5).p, head: ko, titel: 'Radar – Ziel mit Nachleuchten', range: nvLen(P1) > 5.5 ? 12 : 6, ziele: [{ brg: b1, nm: d1, alt: true }, { brg: b2, nm: d2 }] },
          text: [`Du steuerst rwK ${fmtCourse(ko)} mit ${kn(vo)} kn. Ein Radarziel (blasses Echo: erste Messung):`, `${fmtTime(t0)} Uhr – rwP ${fmtCourse(b1)}, Abstand ${fmtNm(d1)}`, `${fmtTime(t2)} Uhr – rwP ${fmtCourse(b2)}, Abstand ${fmtNm(d2)}`, 'Wie nah kommt es dir (CPA), wann, und welchen Kurs und welche Fahrt hat es?'],
          given: {}, truth: { CPA: cpa, TCPA: tcpa, GK: gk, GF: gf },
          custom: {
            CPA: { check: (v) => near1(v, cpa, 0.2) ? { state: 'ok' } : { state: 'wrong', msg: 'Beide Lagen vom eigenen Ort aus zeichnen, Linie durchziehen, kleinsten Abstand zum eigenen Ort messen.' }, explain: `kleinster Abstand der Relativlinie: ${fmtNm(cpa)}${cpa < 0.5 ? ' – zu nah: Kollisionsgefahr, ausweichen!' : ''}` },
            TCPA: { check: (v) => clockOk(v, tcpa, 4) ? { state: 'ok' } : { state: 'wrong', msg: 'Relative Strecke in der Plotzeit → Geschwindigkeit; Strecke bis zum CPA ÷ diese Geschwindigkeit.' }, explain: `relative Fahrt ${kn(r1(nvLen(R)))} kn, bis zum CPA ${fmtNm(r1(along * nvLen(R)))} → ${fmtTime(tcpa)} Uhr` },
            GK: { check: (v) => Math.abs(adiff(v, gk)) <= 6 ? { state: 'ok' } : Math.abs(adiff(v, Math.round(nvDir(R)))) <= 6 ? { state: 'wrong', msg: 'Das ist die relative Bewegung – der eigene Weg kommt dazu.' } : { state: 'wrong', msg: 'Ziel wahr = relative Bewegung + eigener Weg (für dieselbe Zeit).' }, explain: `relativ ${fmtCourse(Math.round(nvDir(R)))} ${kn(r1(nvLen(R)))} kn + eigen ${fmtCourse(ko)} ${kn(vo)} kn → ${fmtCourse(gk)}` },
            GF: { check: (v) => near1(v, gf, 1) ? { state: 'ok' } : { state: 'wrong', msg: 'Länge des wahren Zielvektors für eine Stunde.' }, explain: `${kn(gf)} kn (±1 kn)` },
          },
        };
      }
    },
  },
];
ALL_LESSONS.push(...STROM2);

// ── Ansteuerung nach Sicht (engl. Pilotage) ─────────────────────────────
const nmAB = (c: Ctx, a: V, b: V) => Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.hypot(...c.vec(0, 1, a));
/** Wasser auf der ganzen Linie a–b mindestens d m tief */
const freiLinie = (c: Ctx, a: V, b: V, d: number) => { const n = Math.max(2, Math.ceil(nmAB(c, a, b) / 0.05)); for (let k = 0; k <= n; k++) { const q: V = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]; if (!(c.depthAt(q) >= d)) return false; } return true; };
const markP = (c: Ctx, m: Mark): V => c.at(m.lon, m.lat);
const marken = (c: Ctx) => c.data.marks.filter(waehlbar);
const AS_INTRO = 'In engen Fahrwassern und Hafeneinfahrten reicht ein Kompasskurs oft nicht – Strom und Abdrift versetzen schneller, als man koppeln kann. Dann navigiert man nach Marken, die man sieht: Ansteuerung nach Sicht (engl. Pilotage, so heißt es bei der RYA). Den Plan macht man vorher in der Karte; der Spickzettel „Ansteuerung nach Sicht“ im Bücherschapp zeigt die Skizzen.';

const ANSTEUERUNG: Lesson[] = [
  {
    id: 'as-leitlinie', title: 'Leitmarke für eine Strecke',
    intro: [AS_INTRO,
      'Eine Leitmarke liegt genau in Verlängerung der Strecke: Hält der Rudergänger den Bug auf sie, bleibt das Boot auf der Linie – auch wenn Strom versetzt, denn dann wandert die Marke sofort zur Seite aus. Noch besser sind zwei Marken hintereinander (Deckpeilung).',
      'So geht es: Kursdreieck an die Strecke legen und über den Wegpunkt hinaus verlängern. Welche gut sichtbare Marke liegt auf dieser Linie, möglichst weit hinter dem Ziel der Strecke? Ihre Peilung vom Wegpunkt ist die Leitpeilung.',
    ],
    rule: 'Leitmarke: in Verlängerung der Strecke (±3°), hinter dem Wegpunkt;  Leitpeilung = Kurs der Strecke',
    rows: ['LM', 'LP'], dir: 'down', order: ['LM', 'LP'],
    make(c) {
      for (let i = 0; ; i++) {
        const M = pick(marken(c)), mp = markP(c, M), w = c.water(3), dist = nmAB(c, w.p, mp);
        if (dist < 1 || dist > 4) continue;
        const t = rnd(0.4, 0.7), b: V = [w.p[0] + (mp[0] - w.p[0]) * t, w.p[1] + (mp[1] - w.p[1]) * t];
        if (!freiLinie(c, w.p, b, 2.5)) continue;
        const kurs = rhumbDeg(c, w.p, b), ok = (k: number) => { const m = c.data.marks[k]; if (!m || !waehlbar(m)) return false; const p = markP(c, m); return Math.abs(adiff(rhumbDeg(c, w.p, p), kurs)) <= 3 && nmAB(c, w.p, p) > nmAB(c, w.p, b) - 0.05; };
        const lp = Math.round(kurs) % 360;
        return {
          a: w.p, b,
          text: [`Die Strecke führt von A nach B (${c.where(b)}).`, 'Welche Marke kann der Rudergänger als Leitmarke nehmen – und in welcher Peilung steht sie vom Wegpunkt A aus?'],
          given: {}, truth: { LM: c.data.marks.indexOf(M), LP: lp },
          custom: {
            LM: { check: (k) => ok(k) ? { state: 'ok' } : { state: 'wrong', msg: 'Diese Marke liegt nicht in Verlängerung der Strecke A–B (mehr als 3° daneben) oder schon vor B. Kursdreieck an die Strecke legen und über B hinaus verlängern.' }, explain: `zum Beispiel ${beschreibe(M)}` },
            LP: { check: (v) => Math.abs(adiff(v, kurs)) <= 3 ? { state: 'ok' } : Math.abs(adiff(v, kurs + 180)) <= 3 ? { state: 'wrong', msg: 'Gegenrichtung – die Peilung geht vom Boot zur Marke, also in Fahrtrichtung.' } : { state: 'wrong', msg: 'Die Leitpeilung ist die Richtung der Strecke – mit dem Kursdreieck abnehmen.' }, explain: `Richtung A → B: ${fmtCourse(lp)}` },
          },
          sol: { lines: [{ a: w.p, b: mp, colour: '#1f7a3a', dash: true, label: `Leitlinie ${fmtCourse(lp)}` }], marks: [] },
        };
      }
    },
  },
  {
    id: 'as-abbiegen', title: 'Abbiegemarke am Wegpunkt',
    intro: [AS_INTRO,
      'Wann ist der Wegpunkt erreicht? Am sichersten, wenn eine Marke etwa querab in einer vorher bestimmten Peilung steht – dann wird abgebogen. Querab, weil sich ihre Peilung dort am schnellsten ändert: ein paar Meter Fahrt, ein paar Grad.',
      'So geht es: Eine Marke suchen, die vom Wegpunkt aus etwa rechtwinklig zur Strecke liegt (nicht weiter als 2–3 sm). Ihre Peilung vom Wegpunkt mit dem Kursdreieck abnehmen – das ist die Abbiegepeilung.',
    ],
    rule: 'Abbiegemarke: möglichst querab (Schnitt mit der Strecke ≥ 45°);  Abbiegepeilung = Peilung vom Wegpunkt zur Marke',
    rows: ['AM', 'AP'], dir: 'down', order: ['AM', 'AP'],
    make(c) {
      for (;;) {
        const r = c.route(), kurs = rhumbDeg(c, r.a, r.b);
        const gut = marken(c).filter((m) => { const p = markP(c, m), d = nmAB(c, r.b, p), x = Math.abs(adiff(rhumbDeg(c, r.b, p), kurs)); return d >= 0.2 && d <= 3 && Math.min(x, 180 - x) >= 45; });
        if (!gut.length) continue;
        let gewaehlt: Mark | null = null;
        const ex = gut.sort((a, b) => nmAB(c, r.b, markP(c, a)) - nmAB(c, r.b, markP(c, b)))[0];
        return {
          a: r.a, b: r.b,
          text: [`Die Strecke führt von A nach B (${c.where(r.b)}); an B soll abgebogen werden.`, 'Welche Marke nimmst du als Abbiegemarke, und in welcher Peilung steht sie, wenn du an B bist?'],
          given: {}, truth: { AM: c.data.marks.indexOf(ex), AP: Math.round(rhumbDeg(c, r.b, markP(c, ex))) % 360 },
          custom: {
            AM: { check: (k) => {
              const m = c.data.marks[k]; gewaehlt = m && waehlbar(m) ? m : null;
              if (!gewaehlt) return { state: 'wrong', msg: 'Das ist keine Marke.' };
              const p = markP(c, gewaehlt), x = Math.abs(adiff(rhumbDeg(c, r.b, p), kurs)), d = nmAB(c, r.b, p);
              return d > 4 ? { state: 'wrong', msg: 'Zu weit weg – auf mehr als 3–4 sm ist die Peilung ungenau und die Marke schlecht zu sehen.' } : Math.min(x, 180 - x) < 30 ? { state: 'wrong', msg: 'Sie liegt fast in Richtung der Strecke – ihre Peilung ändert sich beim Vorbeifahren kaum. Eine Marke querab nehmen.' } : { state: 'ok' };
            }, explain: `zum Beispiel ${beschreibe(ex)} – querab von B` },
            AP: { check: (v) => {
              if (!gewaehlt) return { state: 'wrong', msg: 'Erst die Abbiegemarke wählen.' };
              const want = rhumbDeg(c, r.b, markP(c, gewaehlt));
              return Math.abs(adiff(v, want)) <= 2 ? { state: 'ok' } : Math.abs(adiff(v, want + 180)) <= 3 ? { state: 'wrong', msg: 'Gegenrichtung – vom Wegpunkt B zur Marke peilen.' } : { state: 'wrong', msg: 'Kursdreieck von B zur Marke legen und die Richtung ablesen.' };
            }, explain: 'Peilung von B zur gewählten Marke' },
          },
        };
      }
    },
  },
  {
    id: 'as-gefahr', title: 'Gefahrenpeilung',
    intro: [AS_INTRO,
      'Eine Gefahrenpeilung (engl. clearing line) hält dich von einem Flach frei, ohne dass du den Ort bestimmen musst: Du peilst immer wieder eine Marke. Solange die Peilung nicht über eine Grenze steigt (oder unter sie fällt), bist du auf der sicheren Seite.',
      'So geht es: Eine Marke wählen und mit dem Kursdreieck eine Linie von ihr knapp am Flach vorbeiziehen – mit etwas Abstand. Die Richtung dieser Linie (zur Marke hin) ist die Grenzpeilung. Dann überlegen: Auf der sicheren Seite – ist die Peilung dort kleiner („nicht mehr als“) oder größer („nicht weniger als“)?',
    ],
    rule: 'Grenzpeilung = Linie von der Marke knapp am Flach vorbei;  Seite: wie peilt die Marke vom sicheren Wasser aus?',
    rows: ['GM', 'GS', 'GP'], dir: 'down', order: ['GM', 'GS', 'GP'],
    make(c) {
      for (let i = 0; ; i++) {
        // ein Flach: im Watt trockenfallend, in der Ostsee unter 1,2 m – aber kein Land
        const w = c.water(-2), g = w.p, gd = c.depthAt(g);
        if (gd > (revier.gezeiten ? -0.3 : 1.2) || gd < (revier.gezeiten ? -2 : 0.2) || c.onLand(g)) continue;
        // sicheres Wasser 0,3–0,6 sm daneben
        const dir = rint(0, 11) * 30, a = add(g, c.vec(dir, rnd(0.3, 0.6), g));
        if (!(c.depthAt(a) >= 4)) continue;
        const cands = marken(c).filter((m) => { const p = markP(c, m), d = nmAB(c, a, p); return d > 0.5 && d < 5 && Math.abs(adiff(rhumbDeg(c, a, p), rhumbDeg(c, g, p))) >= 6; });
        if (!cands.length) continue;
        const ex = cands[0], ep = markP(c, ex), exSide = adiff(rhumbDeg(c, a, ep), rhumbDeg(c, g, ep)) < 0 ? 0 : 1;
        let M: Mark | null = null, side = -1;
        const lim = () => { const p = markP(c, M!); return { sa: rhumbDeg(c, a, p), sg: rhumbDeg(c, g, p) }; };
        return {
          a, gefahr: g,
          text: [`Du fährst durch sicheres Wasser bei A. Das Flach (rot) soll frei bleiben.`, 'Welche Marke nimmst du für eine Gefahrenpeilung, auf welcher Seite liegt das sichere Wasser – und wie lautet die Grenzpeilung?'],
          given: {}, truth: { GM: c.data.marks.indexOf(ex), GS: exSide, GP: Math.round(norm(rhumbDeg(c, a, ep) + adiff(rhumbDeg(c, g, ep), rhumbDeg(c, a, ep)) / 2)) % 360 },
          choices: { GS: ['nicht mehr als … (sicher bei kleinerer Peilung)', 'nicht weniger als … (sicher bei größerer Peilung)'] },
          custom: {
            GM: { check: (k) => {
              const m = c.data.marks[k]; M = m && waehlbar(m) ? m : null;
              if (!M) return { state: 'wrong', msg: 'Das ist keine Marke.' };
              const { sa, sg } = lim();
              return Math.abs(adiff(sa, sg)) < 4 ? { state: 'wrong', msg: 'Von A und vom Flach aus peilt diese Marke fast gleich – sie trennt das Flach nicht vom sicheren Wasser. Eine Marke seitlich davon wählen.' } : nmAB(c, a, markP(c, M)) > 6 ? { state: 'wrong', msg: 'Zu weit weg für eine genaue Peilung.' } : { state: 'ok' };
            }, explain: `zum Beispiel ${beschreibe(ex)}` },
            GS: { check: (v) => { if (!M) return { state: 'wrong', msg: 'Erst die Marke wählen.' }; const { sa, sg } = lim(); side = adiff(sa, sg) < 0 ? 0 : 1; return v === side ? { state: 'ok' } : { state: 'wrong', msg: `Von A aus peilt die Marke ${fmtCourse(Math.round(sa) % 360)}, vom Flach aus ${fmtCourse(Math.round(sg) % 360)} – auf welcher Seite ist es sicher?` }; },
              explain: 'vom sicheren Wasser (A) aus peilt die Marke kleiner bzw. größer als vom Flach aus' },
            GP: { check: (v) => {
              if (!M || side < 0) return { state: 'wrong', msg: 'Erst Marke und Seite.' };
              const { sa, sg } = lim(), da = adiff(v, sa), dg = adiff(v, sg);
              // die Grenze muss A frei lassen und das Flach ausschließen
              const okLine = side === 0 ? da >= -0.5 && dg < 0 : da <= 0.5 && dg > 0;
              return okLine ? { state: 'ok' } : { state: 'wrong', msg: `Die Grenzpeilung liegt zwischen der Peilung von A (${fmtCourse(Math.round(sa) % 360)}) und der vom Flach (${fmtCourse(Math.round(sg) % 360)}) – Linie von der Marke knapp am Flach vorbei.` };
            }, explain: 'zwischen der Peilung von A und der vom Flach aus, mit etwas Abstand zum Flach' },
          },
        };
      }
    },
  },
];
ALL_LESSONS.push(...ANSTEUERUNG);

// ── Ankunft planen bei großem Tidenhub (Kanalinseln) ─────────────────
const imKanal = () => revier.tidegebiet === 'kanalinseln';
const gpos = (c: Ctx, name: string) => { const h = revier.harbours.find((x) => x.name.startsWith(name))!; return { ...h, p: c.at(h.lon, h.lat) }; };
const rautePos = (id: string) => revier.meta.rauten!.find((x) => x.id === id)!;
/** Abstand zweier Orte in sm (Loxodrome genügt hier) */
const smZwischen = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.hypot((b.lon - a.lon) * Math.cos(((a.lat + b.lat) / 2) * Math.PI / 180), b.lat - a.lat) * 60;
/** ein HW des Strombezugsorts (Kanalinseln: Dover) am Saisontag zwischen from und to (Bordzeit-Minuten) */
function hwBezug(from: number, to: number) {
  for (;;) {
    const day = seasonDay(), ex = tidesOfDayStrom(day.y, day.m, day.d), hw = ex.find((e) => e.hw && mesz(day.y, day.m, day.d, e.t) >= from && mesz(day.y, day.m, day.d, e.t) <= to);
    if (!hw) continue;
    const i = ex.indexOf(hw);
    return { day, ex, i, hw, hz: mesz(day.y, day.m, day.d, hw.t) };
  }
}
const KANAL_BUCH = 'Gezeitenkalender, Gezeitenstromtabelle und Stromatlas im Bücherschapp – alles Modell, nicht zur Navigation.';

const KANAL: Lesson[] = [
  {
    id: 'kn-tor', title: 'Gezeitentor: Alderney Race', only: 'tide', needs: imKanal,
    intro: [
      'In der Alderney Race zwischen Alderney und dem Cap de la Hague setzt der Strom zur Springzeit mit 7 kn und mehr; gegen Wind wird die See dort gefährlich steil. Eine Segelyacht kommt nur mit dem Strom durch – die Race ist ein Gezeitentor (engl. tidal gate).',
      'Planung rückwärts: Erst bestimmen, wann der Strom in der Race in die gewünschte Richtung kentert (Gezeitenkalender: HW Dover – darauf beziehen sich wie in den britischen Stromatlanten alle Stromangaben dieser Karte; Gezeitenstromtabelle: Raute A, Stunde für Stunde). Dann die Abfahrt so legen, dass man zu Beginn des günstigen Stroms dort ist – man hat dann die ganze Tide vor sich.',
      'Kentert der Strom zwischen zwei Tabellenzeilen, liegt das Kentern etwa in der Mitte dazwischen.',
    ],
    rule: 'Kentern = HW Dover + Stunde aus der Tabelle (±½ h);  Abfahrt = Kentern − Distanz ÷ Fahrt über Grund',
    buch: { id: 'stromtabelle', anker: 'raute-A' },
    rows: ['KE', 'AB'], dir: 'down', order: ['KE', 'AB'],
    make(c) {
      const A = rautePos('A'), tab = rautenTabelle(A), sw = (x: number) => Math.abs(adiff(x, 225)) < 70;
      const nachSued = Math.random() < 0.6, gut = (x: number) => (nachSued ? sw(x) : !sw(x));
      // erste Tabellenzeile mit günstigem Strom nach einer ungünstigen
      const k = Math.max(1, tab.findIndex((z, i) => i > 0 && gut(z.set) && !gut(tab[i - 1].set)));
      const start = nachSued ? gpos(c, 'Cherbourg') : gpos(c, 'St Peter Port');
      for (;;) {
        const { day, hw, hz } = hwBezug(8 * 60, 20 * 60), ke = hz + (tab[k].h - 0.5) * 60;
        const dist = r1(smZwischen(start, A)), fueg = pick([5, 5.5, 6]), ab = ke - (dist / fueg) * 60;
        if (ab < 5 * 60 || ab > 21 * 60) continue;
        return {
          a: start.p, b: c.at(A.lon, A.lat),
          text: [`${day.txt}. Du liegst in ${start.name} und willst ${nachSued ? 'südwärts durch die Alderney Race nach Guernsey' : 'nordwärts durch die Alderney Race nach Cherbourg'}.`,
            `Bis zur Race (Raute A) sind es ${fmtNm(dist)}; die Fahrt über Grund bis dorthin rechnest du mit ${kn(fueg)} kn. Du willst in der Race sein, sobald der Strom ${nachSued ? 'nach Südwest' : 'nach Nordost'} kentert.`,
            'Wann kentert der Strom dort für dich, und wann musst du ablegen? Bordzeit MESZ. ' + KANAL_BUCH],
          given: {}, truth: { KE: Math.round(ke), AB: Math.round(ab) },
          custom: {
            KE: { check: (v) => clockOk(v, ke, 40) ? { state: 'ok' } : clockOk(v, ke + 60, 30) || clockOk(v, ke - 60, 30) ? { state: 'wrong', msg: 'Eine Stunde daneben – MEZ aus dem Kalender in MESZ umgerechnet? Kentern zwischen zwei Zeilen = Mitte.' } : { state: 'wrong', msg: `In Raute A die erste Zeile suchen, in der der Strom ${nachSued ? 'nach SW' : 'nach NE'} setzt, und zu HW ${STROM.name} addieren.` },
              explain: `HW ${STROM.name} ${fmtTime(hz - 60)} MEZ = ${fmtTime(hz)} MESZ. Raute A: ${stundeText(tab[k - 1].h)} HW ${String(tab[k - 1].set).padStart(3, '0')}°, ${stundeText(tab[k].h)} HW ${String(tab[k].set).padStart(3, '0')}° → kentert etwa ${fmtTime(ke)} MESZ` },
            AB: { check: (v) => clockOk(v, ab, 45) ? { state: 'ok' } : { state: 'wrong', msg: `Fahrzeit ${fmtNm(dist)} ÷ ${kn(fueg)} kn von der Kenterzeit abziehen.` },
              explain: `${fmtNm(dist)} ÷ ${kn(fueg)} kn = ${fmtHM((dist / fueg) * 60)} h → ablegen etwa ${fmtTime(ab)} MESZ. Wer zu spät kommt, steht im Gegenstrom: lieber warten bis zur nächsten Tide.` },
          },
        };
      }
    },
  },
  {
    id: 'kn-race', title: 'Durch die Race – jetzt oder später?', only: 'tide', needs: imKanal,
    intro: [
      'Im Gezeitentor zählt nicht nur die Richtung: Bei 7 kn Strom macht ein Boot mit 6 kn Fahrt gegen den Strom keine Fahrt über Grund, mit dem Strom die doppelte. Und steht der Wind gegen den Strom, baut sich in der Race schon bei 4–5 Bft eine kurze, steile, brechende See auf (Overfalls) – gefährlich für kleine Yachten.',
      'Darum: Ankunftszeit an der Race ausrechnen, dort den Strom aus der Gezeitenstromtabelle (Raute A, Stunde zu HW Dover, Spring oder Nipp nach dem Tidenhub in St Helier) ablesen, die Fahrt über Grund bestimmen – und dann mit dem Wind entscheiden.',
      'Faustregel (Modell, nach Revierführern): Bei Wind gegen Strom ab 4–5 Bft die Race meiden oder um das Kentern herum passieren, solange der Strom noch schwach ist.',
    ],
    buch: { id: 'stromtabelle', anker: 'raute-A' },
    rows: ['StG', 'FueG', 'TUN'], dir: 'down', order: ['StG', 'FueG', 'TUN'],
    make(c) {
      const A = rautePos('A'), tab = rautenTabelle(A), TUN = ['Fahren wie geplant – der Strom schiebt, die See bleibt ruhig', 'Nicht jetzt: Gegenstrom – später fahren bzw. die nächste günstige Tide abwarten', 'Nicht jetzt: Wind gegen Strom – steile See; um das Kentern herum oder bei anderem Wind passieren'];
      for (;;) {
        const nachSued = Math.random() < 0.5, kurs = nachSued ? 225 : 45, start = nachSued ? gpos(c, 'Cherbourg') : gpos(c, 'St Peter Port');
        const { day, hw, hz } = hwBezug(7 * 60, 17 * 60);
        const dist = r1(smZwischen(start, A)), fueg0 = pick([5, 5.5, 6]), fdw = pick([5, 6]);
        const ab = hz + rint(-9, 6) * 30, eta = ab + (dist / fueg0) * 60, x = (eta - hz) / 60, hour = Math.round(x);
        if (Math.abs(x - hour) > 0.35 || hour < -6 || hour > 6 || ab < 5 * 60 || eta > 22 * 60) continue;
        const z = tab[hour + 6], hub = hubAm(hw.t), f = Math.max(0, Math.min(1, (hub - HUB_NEAP) / (HUB_SPRING - HUB_NEAP)));
        const alter = f > 0.66 ? 'spring' : f < 0.33 ? 'nipp' : 'mitt', rate = alter === 'spring' ? z.spring : alter === 'nipp' ? z.nipp : r1((z.spring + z.nipp) / 2);
        const mit = r1(rate * Math.cos(((z.set - kurs) * Math.PI) / 180)), fueg = r1(Math.max(0, fdw + mit)); // gegen stärkeren Strom: keine Fahrt, man treibt zurück
        const windVon = pick([z.set, norm(z.set + 180), norm(z.set + 90)]), bft = pick([3, 4, 5, 6]);
        const gegenWind = Math.abs(adiff(windVon, z.set)) < 45 && bft >= 4 && rate >= 2.5;
        const tun = mit < -1 ? 1 : gegenWind ? 2 : mit > 0 ? 0 : 1;
        const windName = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'][Math.round(norm(windVon) / 45) % 8];
        const alterTxt = alter === 'spring' ? 'Springzeit' : alter === 'nipp' ? 'Nippzeit' : 'Mittzeit (zwischen den Spalten)';
        return {
          a: start.p, b: c.at(A.lon, A.lat),
          text: [`${day.txt}. Du legst um ${fmtTime(ab)} MESZ in ${start.name} ab, um ${nachSued ? 'südwärts' : 'nordwärts'} durch die Alderney Race zu fahren (Kurs etwa ${fmtCourse(kurs)}). Bis zur Race (Raute A) sind es ${fmtNm(dist)} bei ${kn(fueg0)} kn über Grund.`,
            `In der Race machst du ${fdw} kn durchs Wasser. Wetterbericht: Wind aus ${windName}, ${bft} Bft.`,
            `Wie stark ist der Strom bei Raute A, wenn du ankommst? Welche Fahrt über Grund machst du dort (Strom längs zum Kurs: + mit, − gegen) – und fährst du so? ${KANAL_BUCH}`],
          given: {}, truth: { StG: rate, FueG: fueg, TUN: tun }, choices: { TUN },
          custom: {
            StG: { check: (v) => near1(v, rate, 0.6) ? { state: 'ok' } : { state: 'wrong', msg: `Ankunft = Abfahrt + ${fmtNm(dist)} ÷ ${kn(fueg0)} kn; Stunde zu HW ${STROM.name} runden; Spalte nach dem Tidenhub in ${BEZUG.name}.` },
              explain: `Ankunft etwa ${fmtTime(eta)} MESZ; HW ${STROM.name} ${fmtTime(hz)} MESZ → ${stundeText(hour)} HW. Raute A: ${String(z.set).padStart(3, '0')}°, Spring ${kn(z.spring)} / Nipp ${kn(z.nipp)} kn; Tidenhub ${BEZUG.name} ${fmtM(r1(hub))} → ${alterTxt}: ${kn(rate)} kn` },
            FueG: { check: (v) => near1(v, fueg, 0.8) ? { state: 'ok' } : near1(v, fdw - mit, 0.8) && Math.abs(mit) > 0.5 ? { state: 'wrong', msg: 'Vorzeichen: Setzt der Strom in deine Richtung (mit) oder dagegen?' } : { state: 'wrong', msg: 'Fahrt durchs Wasser ± Strom längs zum Kurs.' },
              explain: `Strom ${String(z.set).padStart(3, '0')}° zu Kurs ${fmtCourse(kurs)}: ${mit >= 0 ? 'mit' : 'gegen'} etwa ${kn(Math.abs(mit))} kn → ${fdw} ${mit >= 0 ? '+' : '−'} ${kn(Math.abs(mit))} = ${kn(r1(fdw + mit))} kn${fdw + mit < 0 ? ' – also keine Fahrt über Grund (0), das Boot treibt zurück' : ''}` },
            TUN: { check: (v) => v === tun ? { state: 'ok' } : { state: 'wrong', msg: 'Erst Gegenstrom prüfen, dann: Kommt der Wind aus der Richtung, in die der Strom setzt (Wind gegen Strom)?' },
              explain: `${TUN[tun]}${gegenWind ? ` – Wind aus ${windName} gegen den nach ${fmtCourse(z.set)} setzenden Strom von ${kn(rate)} kn` : ''}` },
          },
        };
      }
    },
  },
  {
    id: 'kn-schwelle', title: 'Ankunft über eine Schwelle (Sill)', only: 'tide', needs: imKanal,
    intro: [
      'Viele Marinas auf den Kanalinseln halten das Wasser mit einer Schwelle (engl. sill) im Hafenbecken; über die Schwelle kommt man nur, wenn die Gezeit hoch genug steht. Die Höhe der Schwelle über SKN steht in Karte und Hafenhandbuch, am Tor zeigt ein Pegel die Wassertiefe darüber.',
      'Benötigte Höhe der Gezeit = Höhe der Schwelle über SKN + Tiefgang + Sicherheit. Das Zeitfenster: ab wann das steigende Wasser sie erreicht und bis wann das fallende sie noch hält – mit der Zwölferregel in beide Richtungen.',
      'Bei 8–10 m Tidenhub steigt das Wasser in der Tidenmitte um mehr als 2 m pro Stunde: Kleine Rechenfehler kosten wenig Zeit – aber wer das Fenster verpasst, wartet eine halbe Tide.',
    ],
    rule: 'H min = Schwelle + Tiefgang + Sicherheit;  ab: steigend nach der Zwölferregel;  bis: fallend nach der Zwölferregel',
    rows: ['BH', 'TZ', 'BIS'], dir: 'down', order: ['BH', 'TZ', 'BIS'],
    make(c) {
      // Schwellenhöhen als gerundete Richtwerte (Modell) – vor Ort Hafenhandbuch und Pegel am Tor
      const hafen = pick([{ n: 'St Peter Port', st: 'stpeterport', m: 'Victoria Marina', sill: 4.2 }, { n: 'St Helier', st: 'sthelier', m: 'St Helier Marina', sill: 3.6 }, { n: 'Gorey', st: 'gorey', m: 'Hafen (trockenfallend)', sill: 5.0 }]);
      const st = STATIONS.find((x) => x.id === hafen.st)!;
      for (;;) {
        const T = tideAt(st, 'nw', 3 * 60), draft = pick([1.6, 1.9, 2.2]), sec = pick([0.5, 0.8, 1.0]), bh = r1(hafen.sill + draft + sec);
        if (bh <= T.a.h + 0.3 || bh >= T.b.h - 0.3 || bh <= T.c.h + 0.3) continue;
        const ab = twelfthsTime(T.a.t, T.a.h, T.b.t, T.b.h, bh), bis = twelfthsTime(T.c.t, T.c.h, T.b.t, T.b.h, bh);
        if (bis > 23 * 60) continue;
        const h = gpos(c, hafen.n);
        return {
          a: h.p,
          text: [`${T.day.txt}. Du willst in ${hafen.n} in die ${hafen.m}. Die Schwelle liegt ${fmtM(hafen.sill)} über SKN (Richtwert, Modell). Dein Boot hat ${fmtM(draft)} Tiefgang, du willst ${fmtM(sec)} Wasser unter dem Kiel.`,
            ortTxt(hafen.n, T.a, T.b, T.c),
            'Welche Höhe der Gezeit brauchst du, ab wann und bis wann kommst du über die Schwelle (Zwölferregel)?'],
          given: {}, truth: { BH: bh, TZ: Math.round(ab), BIS: Math.round(bis) },
          custom: {
            BH: { check: (v) => near1(v, bh, 0.05) ? { state: 'ok' } : { state: 'wrong', msg: 'Schwelle + Tiefgang + Sicherheit – die Schwelle liegt über SKN, ihre Höhe wird addiert.' }, explain: `${fmtM(hafen.sill)} + ${fmtM(draft)} + ${fmtM(sec)} = ${fmtM(bh)}` },
            TZ: { check: (v) => clockOk(v, ab, 15) ? { state: 'ok' } : { state: 'wrong', msg: `Steigend: (H min − NWH) ÷ Hub × 12 Zwölftel, Abschnitte zu ${fmtHM((T.b.t - T.a.t) / 6)}.` },
              explain: `Hub ${fmtM(r1(T.b.h - T.a.h))}, gebraucht ${fmtM(r1(bh - T.a.h))} = ${kn(r1(((bh - T.a.h) / (T.b.h - T.a.h)) * 12))} Zwölftel über NW → etwa ${fmtTime(ab)} MESZ` },
            BIS: { check: (v) => clockOk(v, bis, 15) ? { state: 'ok' } : { state: 'wrong', msg: 'Fallend vom HW zum folgenden NW: Wann ist das Wasser wieder auf H min gefallen?' },
              explain: `Fallend: Hub ${fmtM(r1(T.b.h - T.c.h))}, über dem folgenden NW gebraucht ${fmtM(r1(bh - T.c.h))} = ${kn(r1(((bh - T.c.h) / (T.b.h - T.c.h)) * 12))} Zwölftel → bis etwa ${fmtTime(bis)} MESZ. Fenster ${fmtHM(bis - ab)} h.` },
          },
        };
      }
    },
  },
  {
    id: 'kn-passage', title: 'Stromverlauf über die Überfahrt', only: 'tide', needs: imKanal,
    intro: [
      'Zwischen den Inseln dreht der Strom während einer Überfahrt von wenigen Stunden oft ganz herum. Statt jede Stunde neu vorzuhalten, die Ströme aller Stunden aufsummieren und einmal für die ganze Strecke vorhalten – dann setzt der Strom das Boot erst hin und dann wieder zurück.',
      'Die Werte für jede Stunde aus der Gezeitenstromtabelle (Raute nahe der Strecke); die Stunde zu HW Dover aus dem Gezeitenkalender. Spring oder Nipp nach dem Tidenhub in St Helier schätzen.',
      'Gute Planung legt die Abfahrt so, dass sich die Ströme weitgehend aufheben – oder dass sie in der Summe mitlaufen.',
    ],
    rule: 'Versatz = Summe der Stromvektoren;  Weg durchs Wasser = (B − A) − Versatz;  KdW = dessen Richtung',
    buch: { id: 'stromtabelle', anker: 'raute-C' },
    rows: ['VS', 'VSR', 'KdW'], dir: 'down', order: ['VS', 'VSR', 'KdW'],
    make(c) {
      const wege = [['St Peter Port', 'St Helier', 'D'], ['St Helier', 'St Peter Port', 'D'], ['Braye', 'St Peter Port', 'C'], ['St Peter Port', 'Braye', 'C'], ['Carteret', 'St Helier', 'E']] as const;
      for (;;) {
        const [von, nach, rid] = pick([...wege]), A = gpos(c, von), B = gpos(c, nach), R = rautePos(rid), tab = rautenTabelle(R);
        const { day, hw, hz } = hwBezug(7 * 60, 17 * 60);
        const hub = hubAm(hw.t), f = Math.max(0, Math.min(1, (hub - HUB_NEAP) / (HUB_SPRING - HUB_NEAP)));
        const dist = smZwischen(A, B), n = Math.max(3, Math.min(5, Math.round(dist / 6))), h0 = rint(-6, 6 - n);
        const cs = Array.from({ length: n }, (_, k) => { const z = tab[h0 + k + 6]; return { set: z.set, rate: r1(z.nipp + (z.spring - z.nipp) * f) }; });
        const C = cs.reduce<NV>((acc, x) => { const v = nv(x.set, x.rate); return [acc[0] + v[0], acc[1] + v[1]]; }, [0, 0]);
        const kueg = rhumbDeg(c, A.p, B.p), AB = nv(kueg, dist), W: NV = [AB[0] - C[0], AB[1] - C[1]], fdw = nvLen(W) / n;
        if (fdw < 4 || fdw > 7.5) continue;
        const vs = r1(nvLen(C)), vsr = Math.round(nvDir(C)) % 360, kdw = Math.round(nvDir(W)) % 360, t0 = hz + (h0 - 0.5) * 60;
        if (t0 < 5 * 60) continue;
        return {
          a: A.p, b: B.p,
          text: [`${day.txt}. Von ${A.name} nach ${B.name}, ${fmtNm(r1(dist))}. Ablegen ${fmtTime(t0)} MESZ, geplant sind ${n} Stunden; maßgeblich ist der Strom bei Raute ${rid}.`,
            'Wie groß ist der Stromversatz über die ganze Überfahrt, wohin setzt er – und welchen Kurs durchs Wasser steuerst du die ganze Zeit? ' + KANAL_BUCH],
          given: {}, truth: { VS: vs, VSR: vsr, KdW: kdw },
          custom: {
            VS: { check: (v) => near1(v, vs, Math.max(0.5, vs * 0.2)) ? { state: 'ok' } : { state: 'wrong', msg: 'Stromvektoren Stunde für Stunde aneinanderhängen (nicht die Zahlen addieren – die Richtungen ändern sich!).' },
              explain: `HW ${STROM.name} ${fmtTime(hz)} MESZ, Tidenhub ${BEZUG.name} ${fmtM(r1(hub))} (${f > 0.66 ? 'Spring' : f < 0.33 ? 'Nipp' : 'Mittzeit'}). Raute ${rid}: ${cs.map((x, k) => `${stundeText(h0 + k)} ${String(x.set).padStart(3, '0')}° ${kn(x.rate)} kn`).join('; ')} → zusammen ${fmtNm(vs)}` },
            VSR: { check: (v) => vs < 0.5 || Math.abs(adiff(v, vsr)) <= 15 ? { state: 'ok' } : { state: 'wrong', msg: 'Richtung vom Anfang des ersten zum Ende des letzten Stromvektors.' }, explain: vs < 0.5 ? 'die Ströme heben sich fast auf' : fmtCourse(vsr) },
            KdW: { check: (v) => Math.abs(adiff(v, kdw)) <= 5 ? { state: 'ok' } : Math.abs(adiff(v, kueg)) <= 2 ? { state: 'wrong', msg: 'Das ist der Kurs über Grund – um den Gesamtversatz vorhalten.' } : { state: 'wrong', msg: 'Vom Ende der Stromvektoren nach B zeichnen.' },
              explain: `KüG ${fmtCourse(Math.round(kueg))}; Weg durchs Wasser vom Ende der Ströme nach B: ${fmtCourse(kdw)}, ${kn(r1(fdw))} kn nötig` },
          },
        };
      }
    },
  },
  {
    id: 'kn-anker', title: 'Ankern bei großem Tidenhub', only: 'tide', needs: imKanal,
    intro: [
      'Wer bei Hochwasser in 8 m Wasser ankert, kann bei Niedrigwasser auf Grund sitzen: Auf den Kanalinseln fällt das Wasser zur Springzeit um 9 m und mehr.',
      'Mit dem Echolot die Wassertiefe messen, die Höhe der Gezeit zu dieser Zeit bestimmen (Zwölferregel). Was die Gezeit bis zum nächsten Niedrigwasser noch fällt, geht von der gemessenen Tiefe ab: Tiefe bei NW = gemessene Tiefe − (Höhe jetzt − NW-Höhe).',
      'Kette nach der größten Wassertiefe bei HW stecken, nicht nach der beim Ankern (Faustregel, Modell: 3- bis 5-mal die Wassertiefe).',
    ],
    rule: 'Tiefe bei NW = gelotete Tiefe − (Höhe jetzt − NWH)',
    rows: ['GH', 'NWT', 'uk'], dir: 'down', order: ['GH', 'NWT', 'uk'],
    make() {
      const st = pick(STATIONS.filter((x) => !x.hidden && ['sthelier', 'gorey', 'sark', 'stpeterport', 'chausey'].includes(x.id)));
      for (;;) {
        const T = tideAt(st, 'hw', 6 * 60), t = T.a.t + Math.round(((T.b.t - T.a.t) * rint(1, 4)) / 6 / 5) * 5;
        const gh = r1(twelfths(T.a.t, T.a.h, T.b.t, T.b.h, t)), lot = r1(rnd(4.5, 9)), nwt = r1(lot - (gh - T.b.h)), draft = pick([1.6, 1.9, 2.2]), uk = r1(nwt - draft);
        if (nwt < -1) continue;
        return {
          text: [`${T.day.txt}. Du ankerst um ${fmtTime(t)} MESZ vor ${st.name.split(' (')[0]}, das Echolot zeigt ${fmtM(lot)} Wassertiefe. ${ortTxt(st.name, T.a, T.b)}`,
            `Dein Boot hat ${fmtM(draft)} Tiefgang. Wie hoch steht die Gezeit jetzt (Zwölferregel), wie viel Wasser ist hier beim folgenden NW – und wie viel bleibt dann unter dem Kiel?`],
          given: {}, truth: { GH: gh, NWT: nwt, uk },
          custom: {
            GH: { check: (v) => near1(v, gh, 0.15) ? { state: 'ok' } : { state: 'wrong', msg: 'Fallend vom HW aus: HWH − Zwölftel × Hub.' }, explain: `Hub ${fmtM(r1(T.a.h - T.b.h))}, Abschnitt ${fmtHM((T.b.t - T.a.t) / 6)} → ${fmtM(gh)}` },
            NWT: { check: (v) => near1(v, nwt, 0.2) ? { state: 'ok' } : near1(v, lot - T.b.h, 0.2) ? { state: 'wrong', msg: 'Nicht die NW-Höhe abziehen, sondern was die Gezeit von jetzt bis NW noch fällt.' } : { state: 'wrong', msg: 'Gelotete Tiefe − (Höhe jetzt − NW-Höhe).' }, explain: `${fmtM(lot)} − (${fmtM(gh)} − ${fmtM(T.b.h)}) = ${fmtM(nwt)}` },
            uk: { check: (v) => near1(v, uk, 0.2) ? { state: 'ok' } : { state: 'wrong', msg: 'Tiefe bei NW − Tiefgang.' }, explain: `${fmtM(nwt)} − ${fmtM(draft)} = ${fmtM(uk)}${uk < 0.5 ? ' – zu wenig: weiter hinaus verholen!' : ' – das reicht.'}` },
          },
        };
      }
    },
  },
];
ALL_LESSONS.push(...KANAL);

// ── KVR: Erkennen und Entscheiden (Stufe 2) ─────────────────────────────
const ASP_TEXT = ['von vorn – es kommt auf uns zu', 'seine Steuerbordseite (grün)', 'seine Backbordseite (rot)', 'von achtern – es läuft von uns weg'];
const ASP_IDX = { vorn: 0, stb: 1, bb: 2, achtern: 3 } as const;
/** eigene Lage für den Rundumblick und ein Fahrzeug in Peilung (relativ zum Bug bis ±50°), Abstand d sm, Aspekt asp */
function kvrLage(c: Ctx, typ: Fahrzeug, d: number, asp: number, night: boolean, fog: number | null, rel = rint(-50, 50)): PanoLage {
  const pos = c.water(6).p, head = rint(0, 71) * 5, brg = norm(head + rel), kurs = norm(brg + 180 - asp);
  return { pos, head, blick: brg, night, fog, fahrzeuge: [{ typ, brg, d: d * 1852, kurs }] };
}
/** Aspekt, der eindeutig zu einer Seite gehört */
const klarerAspekt = () => pick([rnd(-2, 2), rnd(35, 100), -rnd(35, 100), pick([1, -1]) * rnd(140, 180)]);
/** Auswahl: richtige Antwort und Ablenker, gemischt; Index der richtigen */
function auswahl(richtig: string, andere: string[], n = 6): { opts: string[]; i: number } {
  const opts = shuffle([richtig, ...shuffle([...new Set(andere.filter((x) => x !== richtig))]).slice(0, n - 1)]);
  return { opts, i: opts.indexOf(richtig) };
}
const KVR_INTRO = 'Die Kollisionsverhütungsregeln (KVR) regeln, wie Fahrzeuge einander zeigen, was sie sind und tun – nachts mit Lichtern, am Tag mit Signalkörpern, bei Nebel mit Schallsignalen –, und wer wem ausweicht. Nachschlagen: Buch „KVR“ im Bücherschapp.';

const KVR: Lesson[] = [
  {
    id: 'kvr-licht', title: 'Lichter bei Nacht: Was ist das?',
    intro: [KVR_INTRO,
      'Nachts erkennt man Fahrzeuge an ihren Lichtern. Mit dem Fernglas (G) genau hinsehen: Farben, Anzahl und Anordnung übereinander zählen. Was welches Lichterbild bedeutet, steht im Buch „KVR“.',
    ],
    buch: { id: 'kvr', anker: 'kvr-lichter' },
    rule: 'Rundumlichter: was es ist;  Seitenlichter und Hecklicht: welche Seite wir sehen',
    rows: ['TYP', 'ASP'], dir: 'down', order: ['TYP', 'ASP'],
    make(c) {
      const typ = pick(FAHRZEUGE), asp = klarerAspekt(), lage = kvrLage(c, typ, r1(Math.min(2.6, typ.laenge / 120 + rnd(0.6, 1))), asp, true, null, rint(-25, 25));
      const nurRund = typ.lichter.every((l) => l.s === 'rund'), seite = ASP_IDX[aspektName(aspekt(lage.fahrzeuge[0].kurs, lage.fahrzeuge[0].brg + 180))];
      const t = auswahl(typ.name, FAHRZEUGE.map((f) => f.name));
      return {
        pano: { ...lage, fov: 12, binos: true },
        text: ['Nachts im Rundumblick: Voraus sind Lichter eines anderen Fahrzeugs zu sehen.', 'Was ist das für ein Fahrzeug, und welche Seite von ihm siehst du?'],
        given: {}, truth: { TYP: t.i, ASP: seite }, choices: { TYP: t.opts, ASP: ASP_TEXT },
        custom: {
          TYP: { check: (v) => v === t.i || lichterText(FAHRZEUGE.find((f) => f.name === t.opts[v])!) === lichterText(typ) ? { state: 'ok' } : { state: 'wrong', msg: `Die Rundumlichter und Topplichter genau ansehen (Fernglas!). ${typ.regel}.` }, explain: `${typ.name}: ${lichterText(typ)} (${typ.regel})` },
          ASP: { check: (v) => nurRund || v === seite ? { state: 'ok' } : { state: 'wrong', msg: 'Grün ist Steuerbord, rot Backbord; beide zugleich: von vorn; nur weiß tief: Hecklicht.' }, explain: nurRund ? 'nur Rundumlichter – die Seite ist nicht zu erkennen (jede Antwort zählt)' : ASP_TEXT[seite] },
        },
      };
    },
  },
  {
    id: 'kvr-tag', title: 'Signalkörper am Tag: Was ist das?',
    intro: [KVR_INTRO,
      'Am Tag zeigen Fahrzeuge mit schwarzen Signalkörpern am Mast, was sie tun. Die Körper sind klein – das Fernglas (G) hilft. Welche Form was bedeutet, steht im Buch „KVR“.',
    ],
    buch: { id: 'kvr', anker: 'kvr-tabelle' },
    rule: 'Signalkörper von oben nach unten lesen',
    rows: ['TYP'], dir: 'down', order: ['TYP'],
    make(c) {
      const typ = pick(FAHRZEUGE.filter((f) => f.koerper.length)), lage = kvrLage(c, typ, r1(Math.min(2, typ.laenge / 150 + rnd(0.3, 0.6))), rnd(50, 130) * pick([1, -1]), false, null, rint(-25, 25));
      const t = auswahl(typ.name, FAHRZEUGE.filter((f) => f.koerper.length).map((f) => f.name));
      return {
        pano: { ...lage, fov: 8, binos: true },
        text: ['Im Rundumblick siehst du ein Fahrzeug mit Signalkörpern am Mast (durchs Fernglas; G legt es weg).', 'Was ist das für ein Fahrzeug?'],
        given: {}, truth: { TYP: t.i }, choices: { TYP: t.opts },
        custom: { TYP: { check: (v) => koerperText(FAHRZEUGE.find((f) => f.name === t.opts[v])!) === koerperText(typ) ? { state: 'ok' } : { state: 'wrong', msg: 'Signalkörper von oben nach unten lesen und im Buch „KVR“ nachschlagen.' }, explain: `${koerperText(typ)}: ${typ.name} (${typ.regel})` } },
      };
    },
  },
  {
    id: 'kvr-schall', title: 'Schallsignale im Nebel',
    intro: [KVR_INTRO,
      'Bei verminderter Sicht geben Fahrzeuge Schallsignale (Regel 35). Lange und kurze Töne zählen, auf Glocke achten; was welche Folge bedeutet, steht im Buch „KVR“.',
      'Woher ein Signal kommt, kann man im Nebel kaum sagen – darum Fahrt so verringern, dass man rechtzeitig stoppen kann (Regel 19).',
    ],
    buch: { id: 'kvr', anker: 'kvr-tabelle' },
    rule: '– langer Ton (4–6 s), · kurzer Ton (etwa 1 s)',
    rows: ['TYP'], dir: 'down', order: ['TYP'],
    make(c) {
      const pool = ['motor', 'motor-stopp', 'segler', 'fischer', 'anker', 'fest', 'lotse'].map(fahrzeug), typ = pick(pool);
      const lage = kvrLage(c, typ, 0.6, rnd(-120, 120), false, 150);
      const t = auswahl(typ.name, pool.map((f) => f.name), 7);
      return {
        pano: lage, schall: typ.schall.folge,
        text: ['Dichter Nebel, Sicht etwa 150 m. Irgendwo voraus hörst du ein Schallsignal.', 'Spiel es ab: Was für ein Fahrzeug ist das?'],
        given: {}, truth: { TYP: t.i }, choices: { TYP: t.opts },
        custom: { TYP: { check: (v) => FAHRZEUGE.find((f) => f.name === t.opts[v])!.schall.folge === typ.schall.folge ? { state: 'ok' } : { state: 'wrong', msg: 'Lange und kurze Töne zählen; Glocke heißt Anker oder auf Grund.' }, explain: `${typ.schall.text} – ${typ.name}` } },
      };
    },
  },
  {
    id: 'kvr-wer', title: 'Wer weicht aus?',
    intro: [KVR_INTRO,
      'Erst im Rundumblick klären, was das andere Fahrzeug ist (Fernglas!), dann wie beide zueinander fahren. Die Ausweichregeln stehen im Buch „KVR“.',
    ],
    buch: { id: 'kvr', anker: 'kvr-r18' },
    rows: ['PF', 'REG'], dir: 'down', order: ['PF', 'REG'],
    make(c) {
      const PF = ['Wir weichen aus', 'Das andere Fahrzeug weicht aus – wir halten Kurs und Geschwindigkeit', 'Beide weichen nach Steuerbord aus'];
      const REG = ['Regel 12 – Segler untereinander', 'Regel 13 – Überholen', 'Regel 14 – Entgegenkommen', 'Regel 15 – Kreuzende Kurse', 'Regel 18 – Rangfolge der Fahrzeuge'];
      for (;;) {
        const wir = pick(['segel', 'motor'] as const), andere = pick(['motor', 'segler', 'fischer', 'nuc', 'ram']), typ = fahrzeug(andere);
        const lage = pick(['kreuzen', 'entgegen', 'ueberholen'] as const);
        const head = rint(0, 71) * 5;
        let rel = 0, kurs = 0;
        if (lage === 'kreuzen') { rel = pick([1, -1]) * rint(30, 80); kurs = norm(head + (rel > 0 ? -1 : 1) * rint(70, 110)); }
        else if (lage === 'entgegen') { rel = rint(-4, 4); kurs = norm(head + 180 + rint(-4, 4)); }
        else { rel = rint(-10, 10); kurs = norm(head + rint(-10, 10)); }
        const brg = norm(head + rel), wind = norm(head + pick([1, -1]) * rint(50, 120));
        if (andere === 'segler' && Math.abs(adiff(wind, kurs)) < 50) continue; // so kann er nicht segeln
        // Bug der Segler: Wind von Backbord (Bb-Bug) oder Steuerbord
        const bug = (k: number) => (adiff(wind, k) < 0 ? 'bb' : 'stb');
        let pf = 0, reg = 0;
        if (lage === 'ueberholen') { pf = 0; reg = 1; }
        else if (['fischer', 'nuc', 'ram'].includes(andere)) { pf = 0; reg = 4; }
        else if (wir === 'segel' && andere === 'motor') { pf = 1; reg = 4; }
        else if (wir === 'motor' && andere === 'segler') { pf = 0; reg = 4; }
        else if (wir === 'segel' && andere === 'segler') {
          if (lage === 'entgegen' && Math.abs(adiff(wind, head)) < 60) continue;
          const a = bug(head), b = bug(kurs);
          if (a !== b) pf = a === 'bb' ? 0 : 1;
          else { const luvWir = Math.abs(adiff(brg, wind)) > 90; pf = luvWir ? 0 : 1; } // liegt der andere in Lee (vom Wind weg), sind wir luvwärts
          reg = 0;
        } else { // beide Maschine
          if (lage === 'entgegen') { pf = 2; reg = 2; } else { pf = rel > 0 ? 0 : 1; reg = 3; }
        }
        const pano: PanoLage = { pos: c.water(6).p, head, blick: brg, night: false, fog: null, fov: 10, binos: true, fahrzeuge: [{ typ, brg, d: (lage === 'ueberholen' ? 0.4 : 1) * 1852, kurs }] };
        const wo = rel > 5 ? `an Steuerbord voraus (${Math.abs(rel)}°)` : rel < -5 ? `an Backbord voraus (${Math.abs(rel)}°)` : 'recht voraus';
        const wirTxt = wir === 'segel' ? `Wir segeln mit rwK ${fmtCourse(head)}, Wind aus ${fmtCourse(Math.round(wind / 10) * 10 % 360)} (${bug(head) === 'bb' ? 'Wind von Backbord' : 'Wind von Steuerbord'}).` : `Wir laufen unter Motor mit rwK ${fmtCourse(head)}${wind ? '' : ''}.`;
        const sein = lage === 'ueberholen' ? `Es fährt fast denselben Kurs (${fmtCourse(kurs)}) und ist deutlich langsamer – wir holen auf.` : `Sein Kurs ist etwa ${fmtCourse(Math.round(kurs / 5) * 5 % 360)}.`;
        return {
          pano,
          text: [wirTxt, `${wo} siehst du ein Fahrzeug – was es ist, zeigt der Rundumblick${typ.id === 'segler' ? `; sein Großbaum steht nach ${bug(kurs) === 'bb' ? 'Steuerbord' : 'Backbord'} aus` : ''}. ${sein}`, 'Wer muss ausweichen, und nach welcher Regel?'],
          given: {}, truth: { PF: pf, REG: reg }, choices: { PF, REG },
          custom: {
            PF: { check: (v) => v === pf ? { state: 'ok' } : { state: 'wrong', msg: 'Erst die Lage bestimmen (überholen, entgegen, kreuzen), dann die Fahrzeugarten vergleichen.' }, explain: PF[pf] },
            REG: { check: (v) => v === reg ? { state: 'ok' } : { state: 'wrong', msg: 'Überholen geht vor allem anderen; verschiedene Arten regelt die Rangfolge, Segler untereinander Regel 12.' }, explain: REG[reg] },
          },
        };
      }
    },
  },
  {
    id: 'kvr-peilung', title: 'Kollisionsgefahr: Steht die Peilung?',
    intro: [KVR_INTRO,
      'Ob Kollisionsgefahr besteht, zeigt der Peilkompass: ein Fahrzeug mehrmals im Abstand von ein paar Minuten peilen und die Peilungen vergleichen. Wann Gefahr anzunehmen ist, steht in Regel 7 im Buch „KVR“.',
    ],
    buch: { id: 'kvr', anker: 'kvr-r7' },
    rule: 'Peilung steht (Änderung unter etwa 2–3°) und Abstand nimmt ab → Kollisionsgefahr',
    rows: ['KG'], dir: 'down', order: ['KG'],
    make(c) {
      for (;;) {
        const head = rint(0, 71) * 5, vo = pick([5, 6]), typ = fahrzeug(pick(['motor', 'motor-gross', 'segler-motor'])), vt = typ.laenge > 50 ? pick([12, 14, 16]) : pick([7, 8, 10]);
        const gefahr = Math.random() < 0.5, kt = norm(head + pick([1, -1]) * rint(60, 120));
        const Vo = nv(head, vo), Vt = nv(kt, vt), Vr: NV = [Vt[0] - Vo[0], Vt[1] - Vo[1]], u: NV = [Vr[0] / nvLen(Vr), Vr[1] / nvLen(Vr)];
        const cpa = gefahr ? rnd(0, 0.1) : rnd(0.8, 1.5), tc = rnd(18, 30) / 60, P0: NV = [-u[1] * cpa - Vr[0] * tc, u[0] * cpa - Vr[1] * tc];
        const obs = [0, 3, 6].map((m) => { const q: NV = [P0[0] + (Vr[0] * m) / 60, P0[1] + (Vr[1] * m) / 60]; return { b: Math.round(nvDir(q)) % 360, d: r1(nvLen(q)) }; });
        const aend = Math.abs(adiff(obs[2].b, obs[0].b));
        if (obs[0].d > 6 || obs[2].d < 1 || (gefahr && aend > 2) || (!gefahr && aend < 6)) continue;
        const t0 = rint(9 * 12, 17 * 12) * 5, pos = c.water(6).p;
        const lage = (o: { b: number; d: number }): PanoLage => ({ pos, head, blick: o.b, night: false, fog: null, fahrzeuge: [{ typ, brg: o.b, d: o.d * 1852, kurs: kt }] });
        return {
          pano: lage(obs[0]),
          panoFolge: obs.map((o, k) => ({ label: `${fmtTime(t0 + k * 3)} Uhr`, lage: lage(o) })),
          text: [`Wir steuern rwK ${fmtCourse(head)} mit ${vo} kn. Voraus ist ein anderes Fahrzeug, Abstand etwa ${fmtNm(obs[0].d)}.`, 'Peile es im Rundumblick mit dem Peilkompass (P, „Peilung nehmen“) – jetzt, nach 3 und nach 6 Minuten (Knöpfe unten). Besteht Kollisionsgefahr?'],
          given: {}, truth: { KG: gefahr ? 0 : 1 }, choices: { KG: ['Ja – die Peilung steht, der Abstand nimmt ab: früh und deutlich handeln', 'Nein – die Peilung wandert deutlich'] },
          custom: { KG: { check: (v) => v === (gefahr ? 0 : 1) ? { state: 'ok' } : { state: 'wrong', msg: `Peilung in 6 min um ${aend}° geändert – ${aend <= 2 ? 'das ist praktisch stehend' : 'sie wandert'}.` }, explain: `Peilungen rechtweisend ${obs.map((o) => fmtCourse(o.b)).join(', ')} (der Peilkompass zeigt missweisend – für die Änderung gleich) – Änderung in 6 min: ${aend}°, Abstand ${fmtNm(obs[0].d)} → ${fmtNm(obs[2].d)} – ${gefahr ? 'Kollisionsgefahr (Regel 7)' : 'das Fahrzeug passiert'}` } },
        };
      }
    },
  },
  {
    id: 'kvr-segler', title: 'Segler untereinander',
    intro: [KVR_INTRO,
      'Zwei Segelfahrzeuge: Wer ausweicht, hängt von der Windseite beider Boote ab und davon, wer in Luv liegt. Die Windseite erkennt man am Großbaum – der Wind kommt von der anderen Seite. Die Fälle stehen mit Skizzen im Buch „KVR“ bei Regel 12.',
    ],
    buch: { id: 'kvr', anker: 'kvr-r12' },
    rows: ['PF', 'REG'], dir: 'down', order: ['PF', 'REG'],
    make(c) {
      const PF = ['Wir weichen aus', 'Das andere Fahrzeug weicht aus – wir halten Kurs und Geschwindigkeit'];
      const REG = ['Regel 12 a i – Wind von verschiedenen Seiten', 'Regel 12 a ii – Wind von derselben Seite', 'Regel 12 a iii – Windseite des anderen nicht sicher erkennbar', 'Regel 13 – Überholen', 'Regel 18 – Rangfolge'];
      const seite = (wind: number, k: number) => (adiff(wind, k) < 0 ? 'bb' : 'stb');
      for (;;) {
        const wind = rint(0, 35) * 10, fall = pick([0, 0, 1, 1, 2] as const), wir = fall === 2 ? 'bb' : pick(['bb', 'stb'] as const);
        const head = norm(wind + (wir === 'bb' ? 1 : -1) * rint(45, 140));
        let kurs: number, brg: number;
        if (fall === 2) { kurs = norm(wind + 180 + rint(-4, 4)); brg = norm(wind + rint(-50, 50)); } // er läuft platt vor dem Wind, in unserem Luv
        else {
          const er = fall === 0 ? (wir === 'bb' ? 'stb' : 'bb') : wir;
          kurs = norm(wind + (er === 'bb' ? 1 : -1) * rint(45, 140));
          brg = norm(head + pick([1, -1]) * rint(20, 80));
        }
        const rel = adiff(brg, head);
        if (Math.abs(rel) > 85 || Math.abs(adiff(kurs, head)) < 30) continue; // voraus, kein Überholen
        if (Math.abs(adiff(kurs, brg + 180)) > 75) continue; // er kommt uns näher
        const erInLuv = Math.abs(adiff(brg, wind)) < 90;
        const pf = fall === 0 ? (wir === 'bb' ? 0 : 1) : fall === 1 ? (erInLuv ? 1 : 0) : 0;
        if (fall === 1 && Math.abs(Math.abs(adiff(brg, wind)) - 90) < 20) continue; // Luv/Lee eindeutig
        const wo = `${rel > 0 ? 'an Steuerbord' : 'an Backbord'} voraus (${Math.round(Math.abs(rel))}°)`;
        const baum = fall === 2 ? 'Es läuft genau vor dem Wind; von hier ist nicht zu erkennen, auf welcher Seite sein Großbaum steht.' : `Sein Großbaum steht nach ${seite(wind, kurs) === 'bb' ? 'Steuerbord' : 'Backbord'} aus.`;
        return {
          pano: { pos: c.water(6).p, head, blick: brg, night: false, fog: null, fov: 20, fahrzeuge: [{ typ: fahrzeug('segler'), brg, d: 0.8 * 1852, kurs }] },
          text: [`Wir segeln mit rwK ${fmtCourse(head)}, der Wind kommt aus ${fmtCourse(wind)}; unser Großbaum steht nach ${wir === 'bb' ? 'Steuerbord' : 'Backbord'} aus.`, `${wo} ein anderes Segelfahrzeug, die Peilung steht. ${baum}`, 'Wer muss ausweichen, und nach welcher Regel?'],
          given: {}, truth: { PF: pf, REG: fall }, choices: { PF, REG },
          custom: {
            PF: { check: (v) => v === pf ? { state: 'ok' } : { state: 'wrong', msg: 'Erst die eigene Windseite bestimmen (Wind kommt gegenüber dem Großbaum), dann die des anderen; bei gleicher Seite: Wer liegt in Luv?' }, explain: `${PF[pf]} – wir haben Wind von ${wir === 'bb' ? 'Backbord' : 'Steuerbord'}${fall === 0 ? ', er von der anderen Seite' : fall === 1 ? `, er von derselben; ${erInLuv ? 'er liegt in Luv' : 'wir liegen in Luv'}` : ', er liegt in Luv und seine Windseite ist unklar'}` },
            REG: { check: (v) => v === fall ? { state: 'ok' } : { state: 'wrong', msg: 'Beide segeln – also Regel 12; welcher Buchstabe passt?' }, explain: REG[fall] },
          },
        };
      }
    },
  },
  {
    id: 'kvr-flagge', title: 'Flaggensignale',
    intro: [KVR_INTRO, 'Einflaggensignale des Internationalen Signalbuchs: Ein Fahrzeug zeigt mit einer Flagge eine kurze Nachricht. Die Flaggen und ihre Bedeutung stehen im Buch „KVR“.'],
    buch: { id: 'kvr', anker: 'kvr-flaggen' },
    rows: ['NZ'], dir: 'down', order: ['NZ'],
    make() {
      const f = pick(FLAGGEN), t = auswahl(f.bedeutung, FLAGGEN.map((x) => x.bedeutung), 5);
      return {
        bild: () => flaggenBild(f.id, 150),
        text: ['Ein Fahrzeug in deiner Nähe zeigt diese Flagge. Was bedeutet sie?'],
        given: {}, truth: { NZ: t.i }, choices: { NZ: t.opts },
        custom: { NZ: { check: (v) => v === t.i ? { state: 'ok' } : { state: 'wrong', msg: 'Im Buch „KVR“ unter Flaggensignale nachsehen.' }, explain: `Flagge ${f.id}: ${f.bedeutung}` } },
      };
    },
  },
  {
    id: 'kvr-not', title: 'Notzeichen erkennen',
    intro: [KVR_INTRO, 'Die Notzeichen stehen abschließend in Anlage IV der KVR – nur sie bedeuten „Not, Hilfe nötig“. Im Buch „KVR“ sind sie gezeichnet.'],
    buch: { id: 'kvr', anker: 'kvr-not' },
    rows: ['NZ'], dir: 'down', order: ['NZ'],
    make() {
      const NOT = ['Rote Handfackel', 'Orangefarbener Rauch', 'Seitlich ausgestreckte Arme langsam und wiederholt heben und senken', 'Anhaltender Ton eines Nebelhorns', 'Rote Sterne aus Raketen oder Leuchtkugeln, einzeln in kurzen Abständen', 'Morsesignal SOS mit dem Scheinwerfer', 'Flaggen N über C', 'Viereckige Flagge mit einem Ball darüber oder darunter', 'Knallsignale etwa jede Minute', '„Mayday“ über UKW-Sprechfunk', 'Flammen an Bord, z. B. eine brennende Öltonne'];
      const KEIN = ['Grüner Stern aus einer Leuchtkugel', 'Weiße Leuchtkugel', 'Gelbes Blitzlicht', 'Ein langer Ton alle zwei Minuten', 'Fünf kurze Töne', 'Ein schwarzer Ball im Vorschiff', 'Zwei rote Rundumlichter übereinander', 'Flagge A (Taucher)', 'Rot über weiß als Rundumlichter', 'Arme über dem Kopf kreuzen', 'Blaues Funkellicht'];
      const kein = Math.random() < 0.35, t = kein ? auswahl(pick(KEIN), shuffle(NOT), 5) : auswahl(pick(NOT), shuffle(KEIN), 5);
      return {
        text: [kein ? 'Welches dieser Signale ist KEIN Notzeichen?' : 'Welches dieser Signale ist ein Notzeichen?'],
        given: {}, truth: { NZ: t.i }, choices: { NZ: t.opts },
        custom: { NZ: { check: (v) => v === t.i ? { state: 'ok' } : { state: 'wrong', msg: 'Nur was in Anlage IV steht, ist ein Notzeichen – im Buch nachsehen.' }, explain: `${t.opts[t.i]} – ${kein ? 'kein Notzeichen' : 'Notzeichen nach Anlage IV'}` } },
      };
    },
  },
];
ALL_LESSONS.push(...KVR);

// ── Seemannschaft ──────────────────────────────────────────────────────
interface Wissensfrage { text: string[]; richtig: string; falsch: string[]; erkl: string }
/** Wissensaufgabe mit mehreren Fragen; jede Aufgabe zieht eine davon */
function wissen(id: string, title: string, intro: string[], fragen: (() => Wissensfrage)[], buch?: { id: string; anker: string }): Lesson {
  return {
    id, title, intro, buch, rows: ['TUN'], dir: 'down', order: ['TUN'],
    make() {
      const f = pick(fragen)(), t = auswahl(f.richtig, f.falsch, 5);
      return {
        text: f.text, given: {}, truth: { TUN: t.i }, choices: { TUN: t.opts },
        custom: { TUN: { check: (v) => v === t.i ? { state: 'ok' } : { state: 'wrong', msg: 'Noch einmal überlegen: Was ist sicher, auch wenn sich die Lage ändert?' }, explain: `${f.richtig} – ${f.erkl}` } },
      };
    },
  };
}
const SEEMANNSCHAFT: Lesson[] = [
  {
    id: 'sm-fahrwasser', title: 'Fahrwasser queren mit Großschifffahrt',
    intro: ['Gute Seemannschaft heißt: nicht auf ein Recht pochen, sondern so fahren, dass niemand in Gefahr kommt (Regel 2). Große Schiffe können im Fahrwasser weder ausweichen noch rasch stoppen.', 'Die Regeln für enge Fahrwasser stehen im Buch „KVR“ bei Regel 9; in deutschen Seeschifffahrtsstraßen gilt zusätzlich die SeeSchStrO.'],
    buch: { id: 'kvr', anker: 'kvr-r9' },
    rows: ['TUN', 'REG'], dir: 'down', order: ['TUN', 'REG'],
    make(c) {
      const head = rint(0, 71) * 5, rel = pick([1, -1]) * rint(50, 80), brg = norm(head + rel), kurs = norm(head - Math.sign(rel) * 90 + rint(-5, 5));
      const TUN = ['Abwarten (Fahrt wegnehmen oder abdrehen), den Frachter passieren lassen und hinter seinem Heck zügig und möglichst rechtwinklig queren', 'Kurs halten – als Segelfahrzeug haben wir Vorrang vor dem Maschinenfahrzeug', 'Schnell noch vor seinem Bug queren, solange der Abstand reicht', 'Ins Fahrwasser hinein und parallel zu ihm weitersegeln, bis er vorbei ist', 'Fünf kurze Töne geben und Kurs halten'];
      const REG = ['Regel 9 – enges Fahrwasser (geht der Rangfolge vor)', 'Regel 12 – Segler untereinander', 'Regel 15 – Kreuzende Kurse', 'Regel 18 – Rangfolge der Fahrzeuge'];
      const t = auswahl(TUN[0], TUN.slice(1), 5);
      return {
        pano: { pos: c.water(6).p, head, blick: brg, night: false, fog: null, fov: 30, fahrzeuge: [{ typ: fahrzeug('motor-gross'), brg, d: 1.4 * 1852, kurs }] },
        text: [`Wir segeln mit rwK ${fmtCourse(head)} und wollen ein enges Fahrwasser queren. ${rel > 0 ? 'An Steuerbord' : 'An Backbord'} kommt im Fahrwasser ein großes Schiff auf, Abstand etwa 1,4 sm, die Peilung steht.`, 'Was tust du, und welche Regel ist maßgeblich?'],
        given: {}, truth: { TUN: t.i, REG: 0 }, choices: { TUN: t.opts, REG },
        custom: {
          TUN: { check: (v) => v === t.i ? { state: 'ok' } : { state: 'wrong', msg: 'Kann der andere überhaupt ausweichen? Im Fahrwasser darf ein Segler die Durchfahrt nicht behindern.' }, explain: `${TUN[0]}. Regel 9 b/d: Segler und Fahrzeuge unter 20 m dürfen die Durchfahrt nicht behindern; SeeSchStrO § 25 (2) und (6): Wer das Fahrwasser quert, gewährt den ihm folgenden Fahrzeugen Vorfahrt und zeigt rechtzeitig durch sein Fahrverhalten, dass er wartet; Regel 2: gute Seemannschaft.` },
          REG: { check: (v) => v === 0 ? { state: 'ok' } : { state: 'wrong', msg: 'Die Rangfolge der Regel 18 gilt „sofern in den Regeln 9, 10 und 13 nicht etwas anderes bestimmt ist“.' }, explain: REG[0] },
        },
      };
    },
  },
  wissen('sm-anker', 'Ankern', ['Ein guter Ankerplatz schützt vor Wind und Seegang – auch vor dem, der in der Nacht kommt –, hat haltenden Grund und genug Wasser bei Niedrigwasser. Faustregeln (Modell, verbreitete Lehrbuchwerte): Kette etwa 3- bis 5-mal die Wassertiefe, Leine mindestens 5- bis 8-mal.'], [
    () => ({ text: ['Für die Nacht ist Wind aus West angesagt, später drehend auf Nordwest. Welcher Ankerplatz ist am besten?'], richtig: 'In einer Bucht, die nach Westen und Nordwesten durch Land geschützt ist, auf Sand in 5 m Tiefe, frei vom Fahrwasser', falsch: ['Vor der Ostküste einer Insel, die nach Osten offen ist', 'Direkt im Fahrwasser, weil dort die Tiefe sicher reicht', 'Auf steinigem Grund dicht unter der Westküste (Legerwall)', 'Zwischen anderen Ankerliegern, ohne Platz zum Schwojen', 'Im Seegrasfeld, weil das Wasser dort ruhig ist'], erkl: 'Schutz vor dem erwarteten Wind und seiner Drehung, haltender Grund (Sand, Schlick), Schwojkreis frei, nicht im Fahrwasser.' }),
    () => { const d = rint(3, 8); return { text: [`Wassertiefe am Ankerplatz ${d} m (bei Hochwasser), der Anker hängt an Kette. Wie viel Kette steckst du mindestens?`], richtig: `etwa ${3 * d}–${5 * d} m (3- bis 5-mal die Wassertiefe)`, falsch: [`${d} m – genau die Wassertiefe`, `${Math.round(1.5 * d)} m – anderthalbmal die Tiefe`, `${12 * d} m – je mehr, desto besser, ohne Rücksicht auf den Schwojkreis`, '10 m, unabhängig von der Tiefe'], erkl: 'Die Kette soll waagerecht am Anker ziehen; bei Wind und Welle eher mehr. Faustregel (Modell).' }; },
    () => ({ text: ['Der Anker ist gefallen und die Kette gesteckt. Wie prüfst du, ob er hält?'], richtig: 'Rückwärts einfahren und an zwei Deckpeilungen querab prüfen, dass das Boot nicht wandert', falsch: ['Gar nicht – der Anker gräbt sich mit der Zeit selbst ein', 'Mit der Hand an der Kette fühlen, ob sie straff ist', 'Den Kartenplotter-Track nach einer Stunde ansehen', 'Die Maschine ausmachen und sofort Landgang machen'], erkl: 'Erst einfahren, dann mit Deckpeilungen (oder dem Ankeralarm) überwachen.' }),
  ]),
  wissen('sm-nebel', 'Nebel zieht auf', ['Bei Nebel zählt: gesehen und gehört werden, selbst gut hören, langsam fahren, wissen wo man ist. Die Regeln dazu: Regel 19 und Regel 35 im Buch „KVR“.'], [
    () => ({ text: ['Die Sicht sinkt rasch unter eine halbe Seemeile. Was tust du als Erstes?'], richtig: 'Ort bestimmen und eintragen, Fahrt verringern, Ausguck verstärken, Schallsignal geben und Rettungswesten anlegen', falsch: ['Fahrt erhöhen, um schneller aus dem Nebel zu kommen', 'Ins Fahrwasser fahren, weil man dort an den Tonnen entlang findet', 'Die Positionslichter ausschalten, weil sie am Tag nichts bringen', 'Den Motor abstellen, um Diesel zu sparen'], erkl: 'Regel 19: sichere Geschwindigkeit, Ausguck; Regel 35: Schallsignale; Ort kennen, falls Sicht ganz weg ist.' }),
    () => ({ text: ['Nebel, wir segeln. Welches Schallsignal geben wir, und wie oft?'], richtig: 'lang – kurz – kurz, mindestens alle 2 Minuten', falsch: ['ein langer Ton alle 2 Minuten', 'zwei lange Töne alle 2 Minuten', 'fünf kurze Töne jede Minute', 'Glocke läuten jede Minute'], erkl: 'Regel 35 c: Segelfahrzeuge geben lang–kurz–kurz.' }),
    () => ({ text: ['Nebel. Vorlicher als querab hörst du ein Nebelsignal, siehst aber nichts. Was tust du?'], richtig: 'Fahrt auf das zum Steuern nötige Mindestmaß verringern, notfalls stoppen, und vorsichtig manövrieren, bis die Gefahr vorüber ist', falsch: ['Kurs und Fahrt halten – ohne Sicht gibt es keine Ausweichpflicht', 'Sofort hart nach Backbord drehen', 'Mit voller Fahrt in Richtung des Signals, um es zu sehen', 'Eigene Schallsignale einstellen, um besser zu hören'], erkl: 'Regel 19 e.' }),
    () => ({ text: ['Nebel, kein Radar an Bord. Wo bist du sicherer?'], richtig: 'Außerhalb des Fahrwassers in flacherem Wasser, wo Großschifffahrt nicht fahren kann – ggf. ankern', falsch: ['Mitten im Fahrwasser, dort ist das Wasser am tiefsten', 'Im Verkehrstrennungsgebiet auf dem Einbahnweg', 'Dicht hinter einem großen Schiff herfahren', 'Quer zum Fahrwasser hin und her kreuzen'], erkl: 'Gute Seemannschaft: Wege der Großschifffahrt meiden.' }),
  ], { id: 'kvr', anker: 'kvr-r19' }),
  wissen('sm-windstrom', 'Wind gegen Strom', ['Läuft der Strom gegen den Wind, werden die Wellen kürzer und steiler, in Flussmündungen und über Barren oft gefährlich. Läuft er mit dem Wind, wird die See glatter (Modell: allgemeine Seemannschaftsregel, z. B. in Lehrbüchern zum SKS).'], [
    () => ({ text: ['Frischer Nordwestwind steht auf eine nach Nordwesten offene Flussmündung. Wann ist die Ausfahrt über die Barre am ruppigsten?'], richtig: 'Bei ablaufendem Wasser – der Ebbstrom läuft gegen den Wind', falsch: ['Bei auflaufendem Wasser – der Flutstrom läuft mit dem Wind', 'Zu jeder Tidezeit gleich', 'Nur bei Stillwasser', 'Nur nachts'], erkl: 'Wind gegen Strom macht kurze, steile See.' }),
    () => ({ text: ['Du willst mit Wind aus West bei 5 Bft durch einen Sund, in dem der Strom bis 3 kn läuft. Wann fährst du?'], richtig: 'Wenn der Strom nach Osten setzt, also mit dem Wind – oder um Stillwasser', falsch: ['Wenn der Strom nach Westen setzt, gegen den Wind – das bremst das Boot schön', 'Egal, der Strom ändert die Welle nicht', 'Bei Springzeit mit dem stärksten Strom gegen den Wind'], erkl: 'Strom mit dem Wind: flachere See; Stillwasser als Kompromiss.' }),
    () => ({ text: ['Vor Anker, Wind gegen Strom. Wie liegt das Boot?'], richtig: 'Oft unruhig, quer zu Wind und Welle; Kette kann über den Anker laufen – nach dem Kentern prüfen, ob er noch hält', falsch: ['Immer mit dem Bug genau im Wind', 'Völlig ruhig, weil sich Wind und Strom aufheben', 'Immer mit dem Heck zum Anker'], erkl: 'Das Boot richtet sich nach der stärkeren Kraft und schwojt beim Kentern.' }),
  ]),
  wissen('ssso-fahrwasser', 'Im Fahrwasser (SeeSchStrO)', ['Auf den deutschen Seeschifffahrtsstraßen gilt neben den KVR die Seeschifffahrtsstraßen-Ordnung. Im Fahrwasser geht sie den Ausweichregeln teilweise vor (§ 25). Die wichtigsten Regeln stehen im Buch „KVR“.'], [
    () => ({ text: ['Du segelst quer über ein Fahrwasser der Elbe. Ein Motorschiff folgt dem Fahrwasser und nähert sich. Wer hat Vorfahrt?'], richtig: 'Das Motorschiff – wer dem Fahrwasser folgt, hat Vorfahrt vor dem, der es quert', falsch: ['Wir – Maschine weicht Segel (Regel 18)', 'Wer von Steuerbord kommt (Regel 15)', 'Keiner, beide weichen nach Steuerbord aus'], erkl: 'SeeSchStrO § 25 (2) – abweichend von den Regeln 15 und 18 KVR.' }),
    () => ({ text: ['Zwei Segelyachten kreuzen sich im Fahrwasser, keine folgt deutlich dem Fahrwasser. Was gilt untereinander?'], richtig: 'Die KVR (Regel 12) – soweit sie vorfahrtberechtigte Fahrzeuge nicht gefährden oder behindern', falsch: ['Wer näher an der Fahrwassermitte ist, hat Vorfahrt', 'Wer von Backbord kommt, hat Vorfahrt', 'Die größere Yacht hat Vorfahrt'], erkl: 'SeeSchStrO § 25 (3).' }),
    () => ({ text: ['Vor dir liegt im Tidefahrwasser eine Engstelle, die nicht für zwei reicht. Von der anderen Seite kommt ein Fahrzeug, du fährst gegen den Strom. Wer hat Vorfahrt?'], richtig: 'Das andere Fahrzeug – Vorfahrt hat, wer mit dem Strom fährt; du wartest außerhalb der Engstelle', falsch: ['Du – wer gegen den Strom fährt, kann schlechter stoppen', 'Wer zuerst da ist', 'Das größere Fahrzeug'], erkl: 'SeeSchStrO § 25 (5).' }),
    () => ({ text: ['Du willst im Fahrwasser ein langsameres Fahrzeug überholen. Auf welcher Seite?'], richtig: 'Grundsätzlich links (an seiner Backbordseite)', falsch: ['Grundsätzlich rechts', 'Auf der Seite mit mehr Wasser', 'Überholen ist im Fahrwasser verboten'], erkl: 'SeeSchStrO § 23 (1); rechts nur, wenn die Umstände es erfordern.' }),
    () => ({ text: ['Darfst du für eine Mittagspause im Fahrwasser ankern?'], richtig: 'Nein – Ankern im Fahrwasser ist verboten (außer auf Reeden)', falsch: ['Ja, mit Ankerball', 'Ja, wenn das Fahrwasser breiter als 200 m ist', 'Ja, tagsüber bei guter Sicht'], erkl: 'SeeSchStrO § 32 (1).' }),
    () => ({ text: ['Du fährst neben dem Fahrwasser her. Was verlangt die SeeSchStrO?'], richtig: 'So fahren, dass klar erkennbar ist, dass du das Fahrwasser nicht benutzt', falsch: ['Auf der linken Seite des Fahrwassers bleiben', 'Mindestens 500 m Abstand zur Tonnenreihe', 'Mit Motor fahren'], erkl: 'SeeSchStrO § 22 (2).' }),
    () => ({ text: ['Außerhalb des Fahrwassers näherst du dich einem Strand mit Badebetrieb. Was gilt innerhalb von 500 m vom Ufer?'], richtig: 'Höchstens 8 km/h (4,3 sm/h) durchs Wasser', falsch: ['Höchstens 15 km/h', 'Keine Beschränkung außerhalb des Fahrwassers', 'Nur unter Segel erlaubt'], erkl: 'SeeSchStrO § 26 (4).' }),
  ], { id: 'kvr', anker: 'kvr-ssso' }),
];
ALL_LESSONS.push(...SEEMANNSCHAFT);
function rhumbDeg(c: Ctx, a: V, b: V): number {
  const A = c.ll(a), B = c.ll(b);
  const dy = Math.log(Math.tan(Math.PI / 4 + (B.lat * Math.PI) / 360) / Math.tan(Math.PI / 4 + (A.lat * Math.PI) / 360)), dx = ((B.lon - A.lon) * Math.PI) / 180;
  return norm((Math.atan2(dx, dy) * 180) / Math.PI);
}
const LESSONS = ALL_LESSONS.filter((l) => (!l.only || (l.only === 'tide') === !!revier.gezeiten) && (!l.needs || (() => { try { return l.needs!(karte()); } catch { return true; } })()));

/** Themen für die Auswahlliste */
const GROUPS: [string, string[]][] = [
  ['Kursbeschickung', ['kurs', 'mw', 'abl', 'kompass', 'karte', 'wind', 'alles']],
  ['Strom', ['strom', 'vorhalten', 'stromweg', 'stromalles']],
  ['Peilungen und Standort', ['peilung', 'kreuz', 'dreier']],
  ['Koppeln', ['koppeln', 'gegisst', 'stromermitteln', 'versegelung', 'versegelung-strom', 'gegisst-gezeiten', 'strom-stunden']],
  ['Radar', ['radar-peilung', 'radar-ort', 'radarplot']],
  ['Ansteuerung nach Sicht', ['as-leitlinie', 'as-abbiegen', 'as-gefahr']],
  ['Ankunft planen (großer Tidenhub)', ['kn-tor', 'kn-race', 'kn-schwelle', 'kn-passage', 'kn-anker']],
  ['KVR – Kollisionsverhütung', ['kvr-licht', 'kvr-tag', 'kvr-schall', 'kvr-wer', 'kvr-segler', 'kvr-peilung', 'kvr-not', 'kvr-flagge']],
  ['Seemannschaft', ['sm-fahrwasser', 'ssso-fahrwasser', 'sm-anker', 'sm-nebel', 'sm-windstrom']],
  ['Kompass und Flachwasser', ['deckpeilung', 'flach']],
  ['Zeichen, Feuer und Ort', ['zeichen', 'feuer', 'kimm', 'leitsektor', 'besteck', 'gps', 'peil-abstand', 'vtg-queren']],
  ['Gezeiten', ['gz-bezugsort', 'gz-zeit', 'gz-springnipp', 'gz-hoehe', 'gz-kurve', 'gz-barre', 'gz-fenster', 'gz-lot', 'gz-stau', 'gz-anker', 'gz-durchfahrt', 'gz-strom', 'gz-raute']],
];

// ── Prüfen ─────────────────────────────────────────────────────────────
type State = 'ok' | 'follow' | 'wrong' | 'empty';
interface Res { state: State; msg?: string }

function check(L: Lesson, T: Task, raw: Partial<Record<Key, string>>, meta: ChartMeta, year: number, nmDist: (a: V, b: V) => number): Partial<Record<Key, Res>> {
  const out: Partial<Record<Key, Res>> = {};
  const val: Partial<Record<Key, number>> = {};
  const B = (k: Key) => T.given[k] ?? val[k] ?? T.truth[k]!;      // Grundlage: eigene Werte, sonst die richtigen
  // richtige Grundlage; ein als richtig gewerteter Wert (z. B. zulässige zweite Ablenkung) gilt mit
  const R = (k: Key) => T.given[k] ?? (out[k]?.state === 'ok' && val[k] !== undefined ? val[k]! : T.truth[k]!);
  const order = workOrder(L);
  const chart = new Set([...(L.fromChart ?? []), ...(Object.keys(L.tol ?? {}) as Key[])]);

  /** abgeleiteter Kurs: richtig zur eigenen Grundlage? sonst typische Verwechslung erkennen */
  const derived = (k: Key, v: number, f: (b: (k: Key) => number) => number, alt: (b: (k: Key) => number) => number, altMsg: string): Res => {
    if (adiff(v, f(B)) === 0) return adiff(f(B), f(R)) === 0 ? { state: 'ok' } : { state: 'follow', msg: `folgerichtig gerechnet – der Fehler liegt weiter vorn (richtig wäre ${fmtCourse(f(R))})` };
    if (adiff(v, alt(B)) === 0) return { state: 'wrong', msg: altMsg };
    return { state: 'wrong', msg: `nachrechnen – mit deinen Werten ergibt sich ${fmtCourse(f(B))}` };
  };
  const signedIn = (k: Key): number | Res => {
    const p = parseSigned(raw[k] ?? '');
    if (!p) return { state: 'wrong', msg: 'nicht lesbar – z. B. „+4“, „−3“ oder „4 E“, „3 W“' };
    if (p.noSign) return { state: 'wrong', msg: 'mit Vorzeichen angeben: + (Ost, E) oder − (West, W)' };
    if (!Number.isInteger(p.v)) return { state: 'wrong', msg: 'auf ganze Grad runden' };
    return p.v;
  };

  for (const k of order) {
    if (!L.rows.includes(k) || T.given[k] !== undefined) continue;
    const text = (raw[k] ?? '').trim();
    if (!text) { out[k] = { state: 'empty' }; continue; }
    const kind = ROWS[k].kind;
    let res: Res;
    const cu = T.custom?.[k];
    if (cu) {
      const v = kind === 'clock' || kind === 'time' ? parseTime(text) : kind === 'm' ? parseM(text) : kind === 'kn' ? parseKn(text) : kind === 'course' ? parseCourse(text)
        : kind === 'nm' ? parseNm(text) : kind === 'signed' ? parseSigned(text)?.v ?? null : kind === 'choice' || kind === 'mark' ? (/^\d+$/.test(text) ? Number(text) : null) : null;
      out[k] = v === null ? { state: 'wrong', msg: kind === 'clock' ? 'Uhrzeit als hh:mm' : kind === 'time' ? 'Dauer als h:mm' : kind === 'm' ? 'in Metern, z. B. 2,4' : kind === 'kn' ? 'Fahrt in kn, z. B. 1,5' : kind === 'nm' ? 'in sm, z. B. 2,5' : kind === 'signed' ? 'mit Vorzeichen, z. B. +3' : kind === 'choice' ? 'bitte auswählen' : kind === 'mark' ? 'Marke in der Karte anklicken' : 'Richtung dreistellig, z. B. 095' } : cu.check(v);
      continue;
    }
    if (kind === 'course') {
      const v = parseCourse(text);
      if (v === null) { out[k] = { state: 'wrong', msg: 'Kurs dreistellig in Grad angeben, z. B. 047' }; continue; }
      val[k] = Math.round(v) % 360;
      const v0 = val[k]!;
      if (k === 'StR') {
        const d = Math.abs(adiff(v0, T.truth.StR!));
        res = d <= L.tol!.StR! ? { state: 'ok' }
          : d >= 180 - L.tol!.StR! ? { state: 'wrong', msg: 'Richtung umgekehrt: Der Strom zeigt vom Koppelort zum beobachteten Ort – dorthin hat er dich versetzt.' }
          : { state: 'wrong', msg: `${d}° daneben – erst den Koppelort aus KdW und Logge zeichnen, dann die Richtung vom Koppelort zum Ort B abnehmen` };
      } else if (chart.has(k)) {
        const d = Math.abs(adiff(v0, T.truth[k]!)), tol = L.tol?.[k] ?? 1;
        res = d <= tol ? { state: 'ok' }
          : Math.abs(d - 180) <= 2 && L.id === 'deckpeilung' ? { state: 'wrong', msg: 'Gegenrichtung: gesucht ist die Richtung, in der du die Feuer von See aus siehst – vom Unterfeuer zum Oberfeuer.' }
          : Math.abs(d - 180) <= 2 ? { state: 'wrong', msg: '180° daneben: Richtung beachten! Kurs nach Osten (Ziel rechts der Linie zum Meridian) – schwarze Zahl, nach Westen – rote Zahl.' }
          : { state: 'wrong', msg: L.tol?.[k] ? `${d}° daneben – Stromdreieck nachzeichnen: Strom zeigt, wohin er setzt; Längen für eine Stunde in sm` : `${d}° daneben – Kante genau an die Linie, Mittelpunkt der Skala auf einen Meridian` };
      } else if (k === 'rwK' && L.dir === 'down') {
        res = derived(k, v0, (b) => b('KdW') - b('BW'), (b) => b('KdW') + b('BW'), 'BW andersherum verrechnet: vom KdW zum rwK wird abgezogen – rwK = KdW − BW. Der Bug zeigt in den Wind.');
      } else if (k === 'rwK') {
        res = derived(k, v0, (b) => b('mwK') + b('Mw'), (b) => b('mwK') - b('Mw'), 'Mw abgezogen statt addiert: vom Kompass zur Karte – rwK = mwK + Mw.');
      } else if (k === 'mwK' && L.dir === 'down') {
        res = derived(k, v0, (b) => b('rwK') - b('Mw'), (b) => b('rwK') + b('Mw'), 'Mw addiert statt abgezogen: von der Karte zum Kompass – mwK = rwK − Mw.');
      } else if (k === 'mwK') {
        res = derived(k, v0, (b) => b('MgK') + b('Abl'), (b) => b('MgK') - b('Abl'), 'Abl abgezogen statt addiert: vom Kompass zur Karte – mwK = MgK + Abl.');
      } else if (k === 'MgK') {
        res = derived(k, v0, (b) => b('mwK') - b('Abl'), (b) => b('mwK') + b('Abl'), 'Abl addiert statt abgezogen: von der Karte zum Kompass – MgK = mwK − Abl.');
      } else if (k === 'mwP' && L.id === 'deckpeilung') {
        res = derived(k, v0, (b) => b('rwP') - b('Mw'), (b) => b('rwP') + b('Mw'), 'Mw addiert statt abgezogen: von der Karte zum Kompass – mwP = rwP − Mw.');
      } else if (k === 'mwP') {
        res = derived(k, v0, (b) => b('MgP') + b('Abl'), (b) => b('MgP') - b('Abl'), 'Abl abgezogen statt addiert: vom Kompass zur Karte – mwP = MgP + Abl.');
      } else if (k === 'rwP') {
        res = derived(k, v0, (b) => b('mwP') + b('Mw'), (b) => b('mwP') - b('Mw'), 'Mw abgezogen statt addiert: vom Kompass zur Karte – rwP = mwP + Mw.');
      } else if (PEIL.includes(k)) {
        const o = T.objs![PEIL.indexOf(k)];
        const corr = (b: (k: Key) => number) => (o.hand ? 0 : b('Abl')) + b('Mw');
        res = adiff(v0, o.read) === 0 && adiff(o.read + corr(R), o.read) !== 0 ? { state: 'wrong', msg: 'Das ist die abgelesene Peilung – sie muss noch beschickt werden.' }
          : derived(k, v0, (b) => o.read + corr(b), (b) => o.read - corr(b), `Beschickung abgezogen statt addiert: vom Kompass zur Karte – rwP = ${o.hand ? 'mwP + Mw' : 'MgP + Abl + Mw'}.`);
      } else res = { state: 'wrong' };
    } else if (kind === 'signed') {
      const p = signedIn(k);
      if (typeof p !== 'number') { out[k] = p; continue; }
      val[k] = p;
      if (k === 'Mw') {
        const t = T.truth.Mw!, base = Math.round(meta.variation);
        res = p === t ? { state: 'ok' }
          : p === -t ? { state: 'wrong', msg: `Vorzeichen: die Missweisung ist östlich (E) – also ${fmtSigned(t)}` }
          : p === base ? { state: 'wrong', msg: `Das ist die Missweisung von ${meta.variationYear}. Auf ${year} hochrechnen: ${year - meta.variationYear} Jahre × jährliche Änderung.` }
          : { state: 'wrong', msg: 'Missweisung und jährliche Änderung stehen in der Kompassrose der Karte' };
      } else if (k === 'Abl' && L.peil) {
        const ok = new Set(ablSet(T.given.MgK!)), atBrg = new Set(T.objs!.flatMap((o) => ablSet(o.read)));
        res = ok.has(p) ? { state: 'ok' }
          : ok.has(-p) ? { state: 'wrong', msg: 'Vorzeichen: E ist +, W ist −' }
          : atBrg.has(p) ? { state: 'wrong', msg: `Das ist die Ablenkung für die Peilrichtung. Beim Steuerkompass gilt die Ablenkung des anliegenden Kurses – nachsehen bei MgK ${fmtCourse(Math.round(T.given.MgK! / 15) * 15)}.` }
          : { state: 'wrong', msg: `in der Ablenkungstabelle beim anliegenden MgK nachsehen (${fmtCourse(Math.round(T.given.MgK! / 15) * 15)})` };
      } else if (k === 'Abl') {
        const at = L.dir === 'up' ? [B('MgK')] : [B('mwK'), mgkFromMwk(B('mwK')).mgk, ...(val.MgK !== undefined ? [val.MgK] : [])];
        const ok = new Set(at.flatMap((c) => ablSet(c)));
        const okR = new Set((L.dir === 'up' ? [R('MgK')] : [R('mwK'), mgkFromMwk(R('mwK')).mgk]).flatMap((c) => ablSet(c)));
        const near = (c: number) => fmtCourse(Math.round(norm(c) / 15) * 15);
        res = ok.has(p) ? (okR.has(p) ? { state: 'ok' } : { state: 'follow', msg: 'folgerichtig nachgesehen – der Fehler liegt weiter vorn' })
          : ok.has(-p) ? { state: 'wrong', msg: 'Vorzeichen: E ist +, W ist −' }
          : { state: 'wrong', msg: `in der Ablenkungstabelle beim nächsten Eintrag nachsehen (${near(L.dir === 'up' ? B('MgK') : B('mwK'))})` };
      } else if (RUNS.includes(k)) {
        const r = T.runs![RUNS.indexOf(k)], f = (b: (k: Key) => number) => adiff(b('mwP'), r.mgp);
        res = p === f(B) ? (f(B) === f(R) ? { state: 'ok' } : { state: 'follow', msg: `folgerichtig – mit der richtigen mwP ${fmtSigned(f(R))}` })
          : p === -f(B) ? { state: 'wrong', msg: 'Vorzeichen: Abl = mwP − MgP. Zeigt der Kompass weniger als die mwP, ist die Ablenkung östlich (+).' }
          : p === adiff(B('rwP'), r.mgp) ? { state: 'wrong', msg: 'Mit der rwP gerechnet – erst die Missweisung herausrechnen: Abl = mwP − MgP.' }
          : { state: 'wrong', msg: `Abl = mwP − MgP = ${fmtCourse(B('mwP'))} − ${fmtCourse(r.mgp)}` };
      } else if (k === 'BS') {
        const f = (b: (k: Key) => number) => adiff(b('KueG'), b('KdW'));
        res = p === f(B) ? (f(B) === f(R) ? { state: 'ok' } : { state: 'follow', msg: `folgerichtig – mit den richtigen Kursen ${fmtSigned(f(R))}` })
          : p === -f(B) ? { state: 'wrong', msg: 'Vorzeichen: BS = KüG − KdW. Liegt der KüG rechts vom KdW (Strom versetzt nach Steuerbord), ist BS +.' }
          : { state: 'wrong', msg: `BS ist der Winkel vom KdW zum KüG – mit deinen Kursen ${fmtSigned(f(B))}` };
      } else if (k === 'BW') {
        const t = T.truth.BW!, side = windSide(T.wind!.from, T.given.KdW ?? T.truth.KdW!);
        res = p === t ? { state: 'ok' }
          : p === -t ? { state: 'wrong', msg: `Vorzeichen: der Wind kommt von ${side} und schiebt das Boot nach ${side === 'Backbord' ? 'Steuerbord' : 'Backbord'} – BW ist ${t > 0 ? '+' : '−'}.` }
          : { state: 'wrong', msg: `Die Abdrift ist ${T.wind!.leeway}° – es fehlt nur noch das Vorzeichen (Wind von Backbord: +, von Steuerbord: −)` };
      } else res = { state: 'wrong' };
    } else if (kind === 'nm') {
      const v = parseNm(text);
      if (v === null) { out[k] = { state: 'wrong', msg: 'Distanz in sm, z. B. 3,4' }; continue; }
      val[k] = v;
      if (k === 'dw') {
        // Spielraum wächst mit der Strecke: FüG wird auf 0,1 kn gerundet eingegeben
        // Bei langsamer Fahrt gegen den Strom macht das Runden von Distanz und FüG (je 0,05) allein schon mehr als 0,3 sm aus
        const rund = Math.max(0.3, 1.1 * R('dw') * (0.05 / R('FueG') + 0.05 / R('dist')));
        const f = (b: (k: Key) => number) => (b('dist') / b('FueG')) * T.fdw!, near = (x: number) => Math.abs(v - x) <= Math.max(0.15, x * 0.03);
        // Auch genau gerechnet zählt: Wer mit ungerundeter FüG rechnet, liegt bei kurzer Strecke neben dem Ergebnis aus den eingetragenen Werten
        res = near(f(B)) || near(f(R)) || near(T.truth.dw!) ? (Math.abs(f(B) - f(R)) <= rund ? { state: 'ok' } : { state: 'follow', msg: `folgerichtig – der Fehler liegt weiter vorn (richtig wäre ${fmtNm(f(R))})` })
          : near(B('dist')) ? { state: 'wrong', msg: 'Das ist die Strecke über Grund. Die Logge misst durchs Wasser: FdW × Fahrzeit.' }
          : { state: 'wrong', msg: `Strecke durchs Wasser = FdW × Fahrzeit; mit deinen Werten ${fmtNm(f(B))}` };
        out[k] = res; continue;
      }
      const d = v - T.truth.dist!;
      res = Math.abs(d) <= 0.15 ? { state: 'ok' } : { state: 'wrong', msg: `${Math.abs(d).toFixed(1).replace('.', ',')} sm ${d > 0 ? 'zu viel' : 'zu wenig'} – ${L.distHint ?? 'an der Breitenskala auf Höhe der Strecke abgreifen (1′ = 1 sm)'}` };
    } else if (kind === 'kn') {
      const v = parseKn(text);
      if (v === null) { out[k] = { state: 'wrong', msg: 'Fahrt in kn, z. B. 4,6' }; continue; }
      val[k] = v;
      if (k === 'StG') {
        const t = T.truth.StG!, h = T.dt! / 60, d = v - t;
        res = Math.abs(d) <= 0.3 ? { state: 'ok' }
          : T.dt !== 60 && Math.abs(v - t * h) <= 0.15 ? { state: 'wrong', msg: `Das ist die Versetzung in sm – sie entstand in ${T.dt} min. Geschwindigkeit = Versetzung ÷ ${kn(r1(h))} h.` }
          : { state: 'wrong', msg: `${Math.abs(d).toFixed(1).replace('.', ',')} kn ${d > 0 ? 'zu viel' : 'zu wenig'} – Abstand Koppelort–Ort an der Breitenskala abgreifen und durch die Zeit teilen` };
        out[k] = res; continue;
      }
      const d = v - T.truth[k]!;
      res = Math.abs(d) <= 0.2 ? { state: 'ok' } : { state: 'wrong', msg: `${Math.abs(d).toFixed(1).replace('.', ',')} kn ${d > 0 ? 'zu viel' : 'zu wenig'} – FüG ist die Länge der KüG-Seite im Stromdreieck (eine Stunde)` };
    } else if (kind === 'm') {
      const v = parseM(text);
      if (v === null) { out[k] = { state: 'wrong', msg: 'in Metern, z. B. 2,4' }; continue; }
      val[k] = v;
      const { kt, lv, draft, sec } = T.shallow!, near = (a: number, b: number) => Math.abs(a - b) < 0.051;
      if (k === 'wt') res = near(v, T.truth.wt!) ? { state: 'ok' }
        : near(v, kt - lv) ? { state: 'wrong', msg: `Wasserstand falsch herum: ${lv < 0 ? 'Niedrigwasser – es ist weniger Wasser als in der Karte' : 'Hochwasser – es ist mehr Wasser als in der Karte'}.` }
        : near(v, kt) ? { state: 'wrong', msg: 'Das ist die Kartentiefe – der Wasserstand fehlt noch.' }
        : { state: 'wrong', msg: 'Wassertiefe = Kartentiefe + Wasserstand' };
      else if (k === 'uk') {
        const f = (b: (k: Key) => number) => r1(b('wt') - draft);
        res = near(v, f(B)) ? (near(f(B), f(R)) ? { state: 'ok' } : { state: 'follow', msg: `folgerichtig – richtig wäre ${fmtM(f(R))}` })
          : near(v, -f(B)) ? { state: 'wrong', msg: 'Vorzeichen: Wassertiefe − Tiefgang. Negativ hieße: das Boot sitzt fest.' }
          : { state: 'wrong', msg: 'Wasser unter dem Kiel = Wassertiefe − Tiefgang' };
      } else if (k === 'mk') res = near(v, T.truth.mk!) ? { state: 'ok' }
        : near(v, draft + sec + lv) ? { state: 'wrong', msg: `Wasserstand falsch herum: ${lv < 0 ? 'bei Niedrigwasser brauchst du mehr Kartentiefe, nicht weniger' : 'bei Hochwasser reicht weniger Kartentiefe'} – Mindest-KT = Tiefgang + Sicherheit − Wasserstand.` }
        : near(v, draft + sec) ? { state: 'wrong', msg: 'Der Wasserstand fehlt: Mindest-KT = Tiefgang + Sicherheit − Wasserstand.' }
        : near(v, draft - lv) ? { state: 'wrong', msg: 'Der Sicherheitsabstand fehlt.' }
        : { state: 'wrong', msg: 'Mindest-KT = Tiefgang + Sicherheit − Wasserstand' };
      else {
        const need = B('mk'), f = CONTOURS.find((x) => x >= need - 1e-9) ?? 20;
        res = v === f ? (f === T.truth.sl ? { state: 'ok' } : { state: 'follow', msg: 'folgerichtig zu deiner Mindest-Kartentiefe' })
          : !CONTOURS.includes(v) ? { state: 'wrong', msg: 'Diese Karte hat Tiefenlinien bei 2, 5, 10 und 20 m.' }
          : v < need ? { state: 'wrong', msg: `Zu flach: an der ${v}-m-Linie hast du weniger als die nötigen ${fmtM(need)}.` }
          : { state: 'wrong', msg: `Sicher, aber unnötig weit draußen – schon die ${f}-m-Linie reicht.` };
      }
    } else if (kind === 'pos' && (T.alt || !T.objs)) {
      const u = text.split(',').map(Number) as V, tol = T.posTol ?? 0.08, d = nmDist(u, T.fix!);
      const wrong = (T.alt ?? []).filter((a) => nmDist(u, a.p) <= tol && nmDist(u, a.p) < d).sort((a, b) => nmDist(u, a.p) - nmDist(u, b.p))[0];
      res = wrong ? { state: 'wrong', msg: wrong.msg } : d <= tol ? { state: 'ok' }
        : { state: 'wrong', msg: `${d.toFixed(2).replace('.', ',')} sm daneben – ${L.posHint ?? 'nachzeichnen'}` };
    } else if (kind === 'pos') {
      const u = text.split(',').map(Number) as V, objs = T.objs!, n = objs.length;
      const tol = n === 3 ? 0.2 : 0.08;
      const near = (x: V | null) => !!x && nmDist(u, x) <= tol;
      const rawFix = fixFrom(objs.map((o) => o.p), objs.map((o) => o.read));
      const triOf = (brgs: number[]) => (n === 3 ? [crossAt(objs[0].p, brgs[0], objs[1].p, brgs[1]), crossAt(objs[1].p, brgs[1], objs[2].p, brgs[2]), crossAt(objs[2].p, brgs[2], objs[0].p, brgs[0])] : []);
      const hit = (brgs: number[]) => near(fixFrom(objs.map((o) => o.p), brgs)) || (n === 3 && triOf(brgs).every((x) => x) && inTriangle(u, triOf(brgs) as V[]));
      const R0 = PEIL.slice(0, n).map((q) => R(q)), B0 = PEIL.slice(0, n).map((q) => B(q));
      const d = nmDist(u, T.fix!);
      const closerToRaw = !!rawFix && nmDist(u, rawFix) < nmDist(u, T.fix!);
      res = hit(R0) && !closerToRaw ? { state: 'ok' }
        : hit(B0) ? { state: 'follow', msg: 'passt zu deinen Peilungen – der Fehler liegt bei den Peilungen' }
        : hit(objs.map((o) => o.read)) ? { state: 'wrong', msg: 'Das ist der Schnitt der unbeschickten Kompasspeilungen – erst die rwP berechnen, dann zeichnen.' }
        : { state: 'wrong', msg: `${d.toFixed(2).replace('.', ',')} sm daneben – Kursdreieck auf die rwP, Kante genau durch das Objekt, ${n === 3 ? 'Mitte des Fehlerdreiecks' : 'Schnittpunkt'} setzen` };
    } else {
      const v = parseTime(text);
      if (v === null) { out[k] = { state: 'wrong', msg: 'Uhrzeit als hh:mm' }; continue; }
      const speed = (b: (k: Key) => number) => (L.rows.includes('FueG') ? b('FueG') : T.fdw!);
      const f = (b: (k: Key) => number) => T.dep! + (b('dist') / speed(b)) * 60;
      const d = Math.abs(adiff(v / 4, f(B) / 4)) * 4; // Minuten, über Mitternacht hinweg
      // Spielraum 3 min bzw. 3 % der Fahrzeit; mehr, wenn das Runden von Distanz und FüG auf 0,1 bei kurzer Strecke oder
      // langsamer Fahrt mehr ausmacht (je 0,05 daneben, dazu eine halbe Minute für die ganze Uhrzeit)
      const fahrzeit = f(B) - T.dep!, rund = 0.05 / B('dist') + (L.rows.includes('FueG') ? 0.05 / speed(B) : 0);
      const tol = Math.max(3, 0.03 * fahrzeit, fahrzeit * rund * 1.05 + 0.5);
      res = d <= tol ? (Math.abs(f(B) - f(R)) <= tol ? { state: 'ok' } : { state: 'follow', msg: `folgerichtig – mit der richtigen Distanz ${fmtTime(f(R))}` })
        : { state: 'wrong', msg: `Fahrzeit = Distanz ÷ ${L.rows.includes('FueG') ? 'Fahrt über Grund' : 'Fahrt'}; mit deinen Werten ${Math.round((B('dist') / speed(B)) * 60)} min, Ankunft ${fmtTime(f(B))}` };
    }
    out[k] = res;
  }
  return out;
}

/** Grad und Minuten mit E/W, z. B. 3°24′ E */
const dm = (v: number) => { const a = Math.abs(v), d = Math.floor(a), m = Math.round((a - d) * 60); return `${d}°${String(m).padStart(2, '0')}′ ${v >= 0 ? 'E' : 'W'}`; };

/** Reihenfolge, in der man die Werte ermittelt */
function workOrder(L: Lesson): Key[] {
  if (L.order) return L.order;
  return L.dir === 'down' ? ['KueG', 'dist', 'KdW', 'BS', 'FueG', 'BW', 'rwK', 'Mw', 'mwK', 'Abl', 'MgK', 'eta'] : ['MgK', 'Abl', 'mwK', 'Mw', 'rwK'];
}

function fmtValue(k: Key, v: number): string {
  const kind = ROWS[k].kind;
  return kind === 'm' ? (k === 'sl' ? `${v}-m-Linie` : fmtM(v)) : kind === 'course' ? fmtCourse(v) : kind === 'signed' ? `${fmtSigned(v)}${v && (k === 'Mw' || k === 'Abl') ? ` (${fmtEW(v).split(' ')[1]})` : ''}` : kind === 'nm' ? fmtNm(v) : kind === 'kn' ? fmtKn(v) : k === 'SD' ? `${fmtHM(v)} h` : `${fmtTime(v)} Uhr`;
}

// ── Seezeichen als Start und Ziel ──────────────────────────────────────
const CARD: Record<string, string> = { north: 'Nord', east: 'Ost', south: 'Süd', west: 'West' };
export function markName(m: Mark): string | null {
  const kind = m.type === 'buoy_lateral' ? (m.cat === 'port' ? 'rote Backbordtonne' : m.cat === 'starboard' ? 'grüne Steuerbordtonne' : null)
    : m.type === 'buoy_cardinal' ? (CARD[m.cat ?? ''] ? `${CARD[m.cat!]}-Kardinaltonne` : null)
    : m.type === 'buoy_safe_water' ? 'Ansteuerungstonne'
    : m.type === 'buoy_isolated_danger' ? 'Einzelgefahrentonne'
    : m.type === 'buoy_special_purpose' ? 'gelbe Sondertonne' : null;
  if (!kind) return null;
  return `${kind}${m.name ? ` „${m.name}“` : ''} auf ${fmtLat(m.lat)}, ${fmtLon(m.lon)}`;
}

/** Peilobjekt: feste, gut erkennbare Landmarken und Feuer */
export function peilName(m: Mark): string | null {
  const nm = m.name ? ` ${m.name}` : '';
  if (m.type === 'light_major') return `Leuchtturm${nm}`;
  if (m.type === 'landmark') {
    if (/kirke|kirche/i.test(m.name ?? '') || m.cat === 'church') return `Kirche${m.name ? ` (${m.name})` : ''}`;
    if (m.cat === 'tower') return m.light ? `Leuchtturm${nm}` : `Turm${nm}`;
    if (m.cat === 'windmotor') return 'Windrad';
    if (m.cat === 'chimney') return 'Schornstein';
    return m.name ?? null;
  }
  if (m.type === 'light_minor' && m.name && m.light?.category !== 'floodlight') return `Leuchtfeuer ${m.name}`;
  return null;
}

// ── Oberfläche ─────────────────────────────────────────────────────────
export interface LessonHost {
  proj: Projection; meta: ChartMeta; data: ChartData; depth: DepthGrid;
  sheet: { x0: number; y0: number; w: number; h: number };
  /** gezeichnete Küste (optional; sonst zählt nur die Tiefe) */
  onLand?(lon: number, lat: number): boolean;
  focus(pts: V[]): void;
  /** nächsten Klick in die Karte als Punkt melden */
  pick(cb: (p: V) => void, onCancel?: () => void): void;
  onClose(): void;
  openBook(id: string, anker?: string): void;
  /** Radar zur Aufgabe zeigen bzw. (null) wegräumen */
  radar?(l: RadarLage | null): void;
  /** Rundumblick zur Aufgabe zeigen bzw. (null) schließen */
  rundumblick?(l: PanoLage | null): void;
}
/** Rundumblick einer Aufgabe: Bootsort, Kurs, Blickrichtung, Tag/Nacht/Nebel, Fahrzeuge (Peilung rw, Abstand m, Kurs) */
export interface PanoLage { pos: V; head: number; blick: number; night: boolean; fog: number | null; fov?: number; binos?: boolean; fahrzeuge: { typ: Fahrzeug; brg: number; d: number; kurs: number }[] }

export class Lessons {
  readonly layer: SVGSVGElement;
  readonly panel: HTMLElement;
  private L = LESSONS[0];
  private T: Task | null = null;
  private inputs = new Map<Key, HTMLInputElement>();
  private notes = new Map<Key, HTMLElement>();
  private body: HTMLElement;
  private intro = el('details', { class: 'l-intro' });
  private solution = el('div', { class: 'l-solution' });
  private progress: Record<string, number>;
  /** diese Aufgabe ist schon als gelöst gezählt */
  private counted = false;
  private recent: V[] = [];
  private pairs: { a: Mark; b: Mark }[] | null = null;
  private ctx: Ctx;
  /** Titel der gewählten Aufgabe (Feedback) */
  get titel(): string { return this.L.title; }
  /** Auswahl als Modell (versteckt); sichtbar ist eine eigene Liste, die immer nach unten aufklappt –
   *  die native Liste von macOS legt den gewählten Eintrag über das Feld und ragt dann oben aus dem Bild */
  private lessonSel: HTMLSelectElement;
  /** Auswahlansicht: Liste aller Aufgaben; Aufgabenansicht: nur die offene Aufgabe (wie bei den Szenarien) */
  private pickList = el('div', { class: 'l-picklist', role: 'listbox', 'aria-label': 'Aufgabe wählen' });
  private wahl: HTMLElement;
  private aufgabe: HTMLElement;
  private aufgTitel = el('div', { class: 'l-aufg-title' });
  /** Filter nach Schein (null: alle), gemerkt im Browser */
  private schein: Schein | null = (SCHEINE.find((x) => x.id === localStorage.getItem('karte.schein'))?.id) ?? null;
  private scheinRow = el('div', { class: 'l-scheine', role: 'group', 'aria-label': 'Aufgaben nach Schein filtern' });
  private summary: HTMLElement;
  private probeBtn: HTMLButtonElement;
  private devBtn: HTMLButtonElement;
  private buchBtn: HTMLButtonElement;
  private probing = 0;
  private userPos: V | null = null;
  private peilObjs: { p: V; name: string; rank: number }[] | null = null;

  constructor(private h: LessonHost) {
    this.layer = spriteSvg('task', h.sheet.x0, h.sheet.y0, h.sheet.w, h.sheet.h);
    this.progress = JSON.parse(localStorage.getItem('karte.lektionen') ?? '{}');
    const now = new Date();
    this.ctx = {
      meta: h.meta, year: now.getFullYear(),
      date: now.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }),
      route: () => this.route(),
      fix: (n) => this.fixSetup(n),
      vec: (deg, nm, at) => this.mmVec(deg, nm, at),
      running: () => this.runningSetup(),
      lat: (p) => h.proj.lat(p[1]),
      water: (d) => {
        const [S, W, N, E] = h.data.bbox;
        for (;;) { const lon = rnd(W, E), lat = rnd(S, N); if (h.depth.at(lon, lat) >= d) return { lon, lat, p: [h.proj.x(lon), h.proj.y(lat)] }; }
      },
      deck: () => this.deckSetup(),
      at: (lon, lat) => [h.proj.x(lon), h.proj.y(lat)],
      data: h.data,
      depthAt: (p) => h.depth.at(h.proj.lon(p[0]), h.proj.lat(p[1])),
      ll: (p) => ({ lon: h.proj.lon(p[0]), lat: h.proj.lat(p[1]) }),
      onLand: (p) => h.onLand?.(h.proj.lon(p[0]), h.proj.lat(p[1])) ?? false,
      where: (p) => whereIs(h.data.places, h.proj, p),
      currentRoute: (fdw) => {
        for (let i = 0; ; i++) {
          const r = this.route(), cur = someCurrent(Math.round(r.course) % 360, fdw, this.axis([(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2]));
          if (cur) return { r, cur };
          if (i > 400) throw new Error('keine Strecke mit passendem Strom');
        }
      },
      flowAt: (p, rate) => ({ set: norm(Math.round((this.axis(p) + pick([0, 180]) + rint(-2, 2) * 5) / 5) * 5), rate }),
    };
    this.lessonSel = el('select', { class: 'l-select', title: 'Lektion wählen', hidden: '' });
    this.lessonSel.addEventListener('change', () => this.open(LESSONS.find((l) => l.id === this.lessonSel.value)!));
    this.pickList.addEventListener('keydown', (e) => {
      const items = [...this.pickList.querySelectorAll<HTMLButtonElement>('.l-pickitem')], i = items.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); items[Math.max(0, Math.min(items.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus(); }
    });
    const close = el('button', { type: 'button', class: 'm-close', title: 'Aufgaben schließen (U)' }, '×');
    close.addEventListener('click', () => h.onClose());
    this.body = el('div', { class: 'l-body' });
    this.summary = el('div', { class: 'l-summary' });
    const btn = (label: string, cls: string, f: () => void, title = '') => { const b = el('button', { type: 'button', class: cls, title }, label); b.addEventListener('click', f); return b; };
    this.probeBtn = btn('⛵ Probefahrt', 'chip', () => void this.probe(), 'Das Boot steuert deinen MgK – wo kommt es an?');
    this.devBtn = btn('📚 Ablenkungstabelle', 'chip', () => h.openBook('abl'), 'aus dem Bücherschapp holen');
    this.buchBtn = btn('📖 Im Buch nachlesen', 'chip', () => this.L.buch && h.openBook(this.L.buch.id, this.L.buch.anker), 'passenden Abschnitt im Bücherschapp aufschlagen');
    this.wahl = el('div', { class: 'l-wahl' },
      el('p', { class: 'l-wahl-hint' }, 'Wähle eine Aufgabe. Jede kannst du beliebig oft mit neuen Werten üben.'),
      this.pickList,
      el('div', { class: 'l-filter' }, el('span', { class: 'l-filter-lbl' }, 'Nur Prüfungsstoff für:'), this.scheinRow));
    this.aufgabe = el('div', { class: 'l-aufgabe', hidden: '' },
      el('div', { class: 'l-aufg-head' }, btn('↩ Zur Auswahl', 'chip l-zurueck', () => this.auswahl(), 'Eine andere Aufgabe wählen'), this.aufgTitel),
      this.body, this.summary,
      el('div', { class: 'm-row l-actions' },
        btn('Prüfen', 'chip primary', () => this.check(), 'Enter'),
        btn('Lösung', 'chip', () => this.solve()),
        btn('⌫ Felder leeren', 'chip', () => this.retry(), 'Dieselbe Aufgabe noch einmal, Felder leer')),
      el('div', { class: 'm-row l-actions l-weiter' },
        btn('↻ Nochmal (neue Werte)', 'chip l-nochmal', () => this.next(), 'Dieselbe Aufgabe mit neuen Werten'),
        btn('Nächste Aufgabe ▶', 'chip l-naechste', () => this.naechste(), 'Die nächste Aufgabe aus der Liste')),
      el('div', { class: 'm-row l-actions l-hilfen' }, this.probeBtn, this.devBtn, this.buchBtn),
      this.solution, this.intro);
    this.panel = el('div', { class: 'panel lesson-panel' },
      el('div', { class: 'm-title' }, el('span', {}, 'Aufgaben'), close),
      this.lessonSel, this.wahl, this.aufgabe);
    this.panel.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) { e.preventDefault(); this.check(); } });
    this.fillSelect();
  }

  /** beim Öffnen: die laufende Aufgabe weiterzeigen, sonst die Auswahl */
  start() {
    if (this.T && this.aufgabe.hidden === false) { this.drawTask(); return; }
    this.auswahl();
  }
  /** Auswahlansicht zeigen */
  auswahl() {
    this.hide();
    this.fillSelect();
    this.wahl.hidden = false; this.aufgabe.hidden = true;
    const cur = this.pickList.querySelector<HTMLButtonElement>('.l-pickitem.current') ?? this.pickList.querySelector<HTMLButtonElement>('.l-pickitem');
    cur?.scrollIntoView({ block: 'nearest' });
    cur?.focus({ preventScroll: true });
  }
  /** Aufgabe mit dieser id starten (auch für die Demo: karte.lessons.starte('kurs')) */
  starte(id: string) {
    const L = LESSONS.find((l) => l.id === id);
    if (L) this.open(L);
  }
  /** die nächste Aufgabe der Liste (im Filter), am Ende wieder von vorn */
  private naechste() {
    const pool = LESSONS.filter((l) => this.passt(l) || l === this.L);
    this.open(pool[(pool.indexOf(this.L) + 1) % pool.length] ?? LESSONS[0]);
  }
  private passt(l: Lesson) { return !this.schein || scheineVon(l.id).includes(this.schein); }
  private setSchein(s: Schein | null) {
    this.schein = s;
    try { if (s) localStorage.setItem('karte.schein', s); else localStorage.removeItem('karte.schein'); } catch { /* privater Modus */ }
    zaehle('schein', s ?? 'alle');
    this.fillSelect();
  }
  private fillScheine() {
    const chip = (id: Schein | null, kurz: string, name: string) => {
      const b = el('button', { type: 'button', class: `l-schein${this.schein === id ? ' on' : ''}`, title: id ? `nur Aufgaben für den ${name}` : 'alle Aufgaben', 'aria-pressed': String(this.schein === id) }, kurz);
      b.addEventListener('click', () => this.setSchein(id));
      return b;
    };
    this.scheinRow.replaceChildren(chip(null, 'Alle', ''), ...SCHEINE.filter((x) => LESSONS.some((l) => scheineVon(l.id).includes(x.id))).map((x) => chip(x.id, x.kurz, x.name)));
  }
  hide() { this.layer.replaceChildren(); this.h.radar?.(null); this.h.rundumblick?.(null); this.sketch.hidden = true; }

  /** Schmierzettel: Stromdreieck Schritt für Schritt (links neben der Karte) */
  readonly sketch = el('div', { class: 'panel sz-sketch', hidden: '' });

  /** Notizzettel: die Angaben der Aufgabe, die man beim Rechnen weiter unten wieder braucht – bleibt beim Scrollen oben */
  private notizzettel(): HTMLElement[] {
    const T = this.T!, items: string[] = [];
    if (T.dep !== undefined) items.push(`Abfahrt ${fmtTime(T.dep)}`);
    if (T.fdw !== undefined) items.push(`FdW ${kn(T.fdw)} kn`);
    for (const [k, v] of Object.entries(T.given) as [Key, number][]) items.push(`${ROWS[k].short} ${fmtWert(k, v)}`);
    if (T.wind) items.push(`Wind aus ${windName(T.wind.from)}, Abdrift ${T.wind.leeway}°`);
    if (T.current) items.push(`Strom setzt ${fmtCourse(T.current.set)}, ${kn(T.current.rate)} kn`);
    if (T.dt !== undefined) items.push(`Zeit ${T.dt} min`);
    if (items.length < 2) return [];
    const out: HTMLElement[] = [el('div', { class: 'l-notiz', title: 'Notiert aus der Aufgabe' }, el('span', { class: 'l-notiz-lbl' }, '📝'), ...items.map((x) => el('span', {}, x)))];
    if (T.current && T.fdw) {
      const b = el('button', { type: 'button', class: 'chip l-spick' }, '📐 Stromdreieck');
      b.title = 'Spickzettel: das Stromdreieck zu dieser Aufgabe Schritt für Schritt auf dem Schmierzettel';
      b.addEventListener('click', () => this.stromdreieck());
      out.push(el('div', { class: 'm-row' }, b));
    }
    return out;
  }

  /** Stromdreieck zur Aufgabe: vorwärts (KdW bekannt → KüG, FüG) oder zum Vorhalten (KüG bekannt → KdW, FüG) */
  private stromdreieck() {
    const T = this.T!, cur = T.current!, fdw = T.fdw!;
    const kueg = T.given.KueG ?? T.truth.KueG ?? (T.course !== undefined ? Math.round(T.course) % 360 : undefined);
    const vor = T.given.KdW !== undefined || kueg === undefined;
    const sk = vor ? stromSkizzeVor(T.given.KdW ?? T.truth.KdW ?? 0, fdw, cur) : stromSkizze(kueg!, fdw, cur);
    const text = el('p', { class: 'sz-steptext' });
    const btn = (l: string, c: string, f: () => void) => { const b = el('button', { type: 'button', class: c }, l); b.addEventListener('click', f); return b; };
    let at = 0;
    const show = () => {
      sk!.steps.forEach((st, n) => st.show.forEach((e) => { e.style.display = n <= at ? '' : 'none'; }));
      text.textContent = sk!.steps[at].text;
      prev.disabled = at === 0; next.disabled = at === sk!.steps.length - 1;
    };
    const prev = btn('◀ Schritt', 'chip', () => { at--; show(); }), next = btn('Schritt ▶', 'chip primary', () => { at++; show(); });
    this.sketch.replaceChildren(
      el('div', { class: 'm-title' }, el('span', {}, `📐 Stromdreieck${vor ? '' : ' – vorhalten'}`), btn('×', 'm-close', () => { this.sketch.hidden = true; })),
      el('p', { class: 't-howto' }, vor ? 'Gegeben ist der Kurs durchs Wasser; gesucht, wohin das Boot über Grund läuft.' : 'Gegeben ist der Kurs über Grund, den du machen willst; gesucht, welchen Kurs durchs Wasser du dafür steuerst.'),
      ...(sk ? [el('div', { class: 'sz-paperwrap' }, sk.svg), text, el('div', { class: 'm-row l-actions' }, prev, next, btn('Alles', 'chip', () => { at = sk.steps.length - 1; show(); }))]
        : [el('p', {}, `Der Strom (${kn(cur.rate)} kn) ist zu stark für ${kn(fdw)} kn Fahrt auf diesem Kurs.`)]),
      el('p', { class: 't-howto' }, 'Die Skizze verrät das Ergebnis – erst selbst zeichnen (in der Karte mit Kursdreieck und Zirkel), dann vergleichen.'));
    this.sketch.hidden = false;
    if (sk) show();
  }

  private fillSelect() {
    this.fillScheine();
    const groups = new Map<string, HTMLOptGroupElement>();
    LESSONS.forEach((l, i) => {
      const g = GROUPS.find(([, ids]) => ids.includes(l.id))?.[0] ?? 'Weitere';
      if (!groups.has(g)) groups.set(g, el('optgroup', { label: g }));
      const n = this.progress[l.id] ?? 0;
      const o = el('option', { value: l.id }, `${i + 1} · ${l.title}${n ? `  ✓${n > 1 ? ` ${n}` : ''}` : ''}`);
      if (l === this.L) o.selected = true;
      groups.get(g)!.append(o);
    });
    this.lessonSel.replaceChildren(...groups.values());
    // sichtbare Liste aus denselben Einträgen; im Filter nur passende Aufgaben, Gruppen ohne Eintrag fallen weg
    this.pickList.replaceChildren(...[...groups.entries()].flatMap(([g, og]) => {
      const opts = [...og.children].filter((o) => { const l = LESSONS.find((x) => x.id === (o as HTMLOptionElement).value)!; return this.passt(l); });
      return opts.length ? [el('div', { class: 'l-pickgroup' }, g), ...opts.map((o) => {
        const opt = o as HTMLOptionElement, b = el('button', { type: 'button', class: `l-pickitem${opt.selected ? ' current' : ''}`, role: 'option', 'aria-selected': String(opt.selected), 'data-id': opt.value }, el('span', {}, opt.textContent ?? ''), el('span', { class: 'l-info', title: scheinInfo(opt.value), 'aria-label': scheinInfo(opt.value), 'data-scheine': scheineVon(opt.value).map((x) => SCHEINE.find((y) => y.id === x)!.kurz).join(',') }, 'i'));
        b.addEventListener('click', () => { this.lessonSel.value = opt.value; this.lessonSel.dispatchEvent(new Event('change')); });
        return b;
      })] : [];
    }));
  }

  private open(L: Lesson) {
    this.L = L;
    this.fillSelect();
    this.aufgTitel.textContent = `${LESSONS.indexOf(L) + 1} · ${L.title}`;
    this.wahl.hidden = true; this.aufgabe.hidden = false;
    this.panel.scrollTop = 0;
    this.intro.replaceChildren(...[el('summary', {}, `Grundlagen: ${L.title}`),
      ...L.intro.map((p) => el('p', {}, p)),
      L.rule ? el('p', { class: 'l-rule' }, L.rule) : null,
      L.example ? el('p', { class: 'l-example' }, L.example) : null].filter((x): x is HTMLElement => !!x));
    this.intro.open = false;
    this.body.replaceChildren(el('div', { class: 'l-task' }));
    this.devBtn.hidden = !L.dev;
    this.buchBtn.hidden = !L.buch;
    this.next();
  }

  private next() {
    const P = this.h.proj, wet = (q?: V) => !q || this.h.depth.at(P.lon(q[0]), P.lat(q[1])) >= 2.5;
    // jede neue Aufgabe in einer anderen Ecke des Reviers als die letzten drei
    const anchor = (T: Task): V | undefined => T.a ?? T.fix ?? T.objs?.[0]?.p;
    const fresh = (q?: V) => !q || this.recent.every((r) => rhumb(P, r[0], r[1], q[0], q[1]).nm > 2.5);
    for (let i = 0; i < 40; i++) { this.T = this.L.make(this.ctx); if (wet(this.T.fix) && (i >= 25 || fresh(anchor(this.T)))) break; }
    const a = anchor(this.T!);
    if (a) this.recent = [a, ...this.recent].slice(0, 3);
    this.counted = false;
    zaehle('aufgabe-start', this.L.id);
    this.renderTask();
  }
  /** dieselbe Aufgabe noch einmal, Felder leer */
  private retry() { if (this.T) this.renderTask(); }


  private renderTask() {
    if (!this.T) return;
    this.probing++;
    const task = this.body.querySelector('.l-task')!;
    this.inputs.clear(); this.notes.clear(); this.userPos = null; this.userMarks.clear();
    // gesucht: nur die gesuchten Werte, in der Reihenfolge, in der man sie ermittelt – kein Schema, keine Rechenrichtung
    const asked = workOrder(this.L).filter((k) => this.L.rows.includes(k) && this.T!.given[k] === undefined);
    const table = el('div', { class: 'l-schema' }, el('div', { class: 'l-head' }, 'Gesucht'));
    for (const k of asked) {
      const R = ROWS[k];
      const opts = this.T.choices?.[k];
      const i = (R.kind === 'choice' && opts
        ? el('select', { class: 'l-choice' }, el('option', { value: '' }, '– wählen –'), ...opts.map((o, n) => el('option', { value: String(n) }, o)))
        : el('input', { type: 'text', inputmode: R.kind === 'signed' ? 'text' : 'decimal', placeholder: R.ph, autocomplete: 'off', spellcheck: 'false' })) as HTMLInputElement;
      if (R.kind === 'pos') {
        i.readOnly = true; i.classList.add('l-pos'); i.title = 'Klicken, dann den Ort in der Karte setzen';
        i.addEventListener('click', () => this.pickPos(i));
      }
      if (R.kind === 'mark') {
        i.readOnly = true; i.classList.add('l-pos', 'l-mark'); i.title = 'Klicken, dann das Zeichen in der Karte anklicken';
        i.addEventListener('click', () => this.pickMark(k, i));
      }
      this.inputs.set(k, i);
      const note = el('div', { class: 'l-note' });
      this.notes.set(k, note);
      table.append(el('div', { class: `l-row${R.kind === 'pos' ? ' l-row-pos' : ''}` },
        el('span', { class: 'l-long' }, k === 'pos' && this.T.sym ? (this.T.sym === 'ko' ? 'Koppelort' : this.T.sym === 'go' ? 'Gegisster Ort' : 'Beobachteter Ort') : `${R.long[0].toUpperCase()}${R.long.slice(1)}`),
        el('b', { class: 'l-key' }, R.short),
        i), note);
    }
    this.sketch.hidden = true;
    task.replaceChildren(el('div', { class: 'l-given-text' }, ...this.T.text.map((p) => el('p', {}, p))), ...this.notizzettel(), table);
    this.h.radar?.(this.T.radar ?? null);
    this.h.rundumblick?.(this.T.pano ?? null);
    if (this.T.bild) task.querySelector('.l-given-text')!.append(el('div', { class: 'l-bild' }, this.T.bild()));
    if (this.T.panoFolge) {
      const knoepfe = this.T.panoFolge.map((f) => { const b = el('button', { type: 'button', class: 'chip' }, f.label); b.addEventListener('click', () => { for (const x of knoepfe) x.classList.toggle('primary', x === b); this.h.rundumblick?.(f.lage); }); return b; });
      knoepfe[0]?.classList.add('primary');
      task.querySelector('.l-given-text')!.append(el('div', { class: 'm-row' }, ...knoepfe));
    }
    if (this.T.schall) {
      const folge = this.T.schall, b = el('button', { type: 'button', class: 'chip' }, '🔊 Signal abspielen');
      b.addEventListener('click', () => spiele(folge));
      task.querySelector('.l-given-text')!.append(el('div', { class: 'm-row' }, b, el('small', {}, ' – ein kurzer Ton dauert etwa 1 s, ein langer 4 bis 6 s (Regel 32); Glocke: helle Schläge')));
    }
    this.solution.replaceChildren();
    this.intro.open = false;
    this.summary.textContent = '';
    this.summary.className = 'l-summary';
    this.probeBtn.hidden = !this.L.probe;
    this.drawTask();
    if (this.T.objs) this.h.focus([...this.T.objs.map((o) => o.p), this.T.fix!]);
    else if (this.T.a) this.h.focus(this.T.b ? [this.T.a, this.T.b]
      : [this.T.a, ...[0, 90, 180, 270].map((d) => { const v = this.mmVec(d, (this.T!.fdw ?? 5) + 1, this.T!.a!); return [this.T!.a![0] + v[0], this.T!.a![1] + v[1]] as V; })]);
    const first = this.inputs.values().next().value;
    if (first && !first.readOnly) first.focus({ preventScroll: true });
  }

  /** Marke (Seezeichen, Landmarke) in der Karte anklicken; ihr Index in den Kartendaten ist der Wert */
  private userMarks = new Map<Key, Mark>();
  private pickMark(k: Key, i: HTMLInputElement) {
    i.value = ''; i.placeholder = 'Zeichen in der Karte anklicken …'; i.dataset.state = 'picking';
    const go = () => this.h.pick((q) => {
      const m = markeBei(this.h.proj, this.h.data.marks, q, 4);
      if (!m) { i.placeholder = 'Dort ist kein Zeichen – genauer klicken'; go(); return; }
      i.dataset.mark = String(this.h.data.marks.indexOf(m)); i.dataset.state = ''; i.placeholder = ROWS[k].ph;
      i.value = beschreibe(m, false); i.title = beschreibe(m);
      this.userMarks.set(k, m);
      this.drawTask();
    }, () => { i.dataset.state = ''; i.placeholder = ROWS[k].ph; });
    go();
  }

  /** Ort in der Karte setzen */
  private pickPos(i: HTMLInputElement) {
    i.value = ''; i.placeholder = 'Klick in die Karte …'; i.dataset.state = 'picking';
    this.h.pick((p) => {
      const P = this.h.proj;
      this.userPos = p;
      i.dataset.mm = `${p[0]},${p[1]}`; i.dataset.state = '';
      i.placeholder = ROWS.pos.ph;
      i.value = `${fmtLat(P.lat(p[1]))}  ${fmtLon(P.lon(p[0]))}`;
      this.drawTask();
    }, () => { i.dataset.state = ''; i.placeholder = ROWS.pos.ph; });
  }

  private check() {
    if (!this.T) return;
    const raw: Partial<Record<Key, string>> = {};
    for (const [k, i] of this.inputs) raw[k] = k === 'pos' ? (i.dataset.mm ?? '') : ROWS[k].kind === 'mark' ? (i.dataset.mark ?? '') : i.value;
    const P = this.h.proj;
    const res = check(this.L, this.T, raw, this.h.meta, this.ctx.year, (a, b) => rhumb(P, a[0], a[1], b[0], b[1]).nm);
    let all = true, any = false;
    for (const [k, i] of this.inputs) {
      const r = res[k] ?? { state: 'empty' as State };
      i.dataset.state = r.state;
      const n = this.notes.get(k)!;
      n.textContent = r.msg ?? '';
      n.dataset.state = r.state;
      if (r.state !== 'ok') all = false;
      if (r.state !== 'empty') any = true;
    }
    if (all) {
      if (!this.counted) {
        this.counted = true;
        zaehle('aufgabe-geschafft', this.L.id);
        this.progress[this.L.id] = (this.progress[this.L.id] ?? 0) + 1;
        localStorage.setItem('karte.lektionen', JSON.stringify(this.progress));
        this.fillSelect();
      }
      this.summary.textContent = this.L.probe ? 'Alles richtig! Jetzt die Probefahrt – oder eine neue Aufgabe.' : 'Alles richtig!';
      this.summary.className = 'l-summary ok';
    } else if (any) {
      this.summary.textContent = 'Noch nicht ganz – die markierten Felder ansehen.';
      this.summary.className = 'l-summary';
    }
  }

  /** Lösung auf Anforderung: Rechenschema mit allen Werten, Rechenweg Schritt für Schritt, Merkregel */
  private solve() {
    const T = this.T;
    if (!T) return;
    const L = this.L;
    const schema = el('div', { class: 'l-sol-schema' });
    const keys = T.objs ? (L.rows.includes('MgP') ? (['MgP', 'Abl', 'mwP', 'Mw', 'rwP'] as Key[]) : [])
      : SCHEMA.filter((k) => L.rows.includes(k) && !['dist', 'eta', 'FueG'].includes(k));
    if (T.current && T.a && !T.sol) this.drawTriangle();
    if (T.sol) this.drawSol();
    else if (T.objs) this.drawFix();
    keys.forEach((k, i) => {
      const v = T.given[k] ?? T.truth[k]!;
      schema.append(el('div', { class: `l-sol-row${T.given[k] !== undefined ? ' given' : ''}` },
        el('span', { class: 'l-op' }, i > 0 && ['Abl', 'Mw', 'BW', 'BS'].includes(k) ? '+' : i > 0 ? '=' : ''),
        el('b', {}, ROWS[k].short), el('span', { class: 'l-sol-v' }, fmtValue(k, v)),
        el('span', { class: 'l-sol-tag' }, T.given[k] !== undefined ? 'gegeben' : '')));
    });
    const dir = keys.length > 1 ? el('p', { class: 'l-sol-dir' }, L.dir === 'down'
      ? '↑ Von der Karte (unten) zum Kompass (oben) wird gerechnet: die Beschickungen werden abgezogen.'
      : '↓ Vom Kompass (oben) zur Karte (unten) wird gerechnet: die Beschickungen werden addiert.') : null;
    const steps = el('ol', { class: 'l-steps' }, ...workOrder(L).filter((k) => L.rows.includes(k) && T.given[k] === undefined)
      .map((k) => el('li', {}, el('b', {}, k === 'pos' ? `Ort ${fmtLat(this.h.proj.lat(T.fix![1]))}, ${fmtLon(this.h.proj.lon(T.fix![0]))}` : ROWS[k].kind === 'choice' ? `${ROWS[k].short}: ${T.choices?.[k]?.[T.truth[k]!] ?? ''}` : `${ROWS[k].short} = ${fmtValue(k, T.truth[k]!)}`), ` – ${this.explain(k)}`)));
    const more = el('button', { type: 'button', class: 'linkish' }, 'Grundlagen dazu lesen');
    more.addEventListener('click', () => { this.intro.open = true; this.scrollPanelTo(this.intro); });
    this.solution.replaceChildren(...[el('div', { class: 'l-head' }, 'Lösung'),
      keys.length > 1 ? schema : null, dir, steps,
      L.rule ? el('p', { class: 'l-rule' }, L.rule) : null, more].filter((x) => x !== null) as HTMLElement[]);
    this.scrollPanelTo(this.solution);
  }
  /** nur im Aufgabenfeld rollen – scrollIntoView würde auch die Karte verschieben */
  private scrollPanelTo(target: HTMLElement) {
    const P = this.panel, top = target.getBoundingClientRect().top - P.getBoundingClientRect().top + P.scrollTop - 8;
    P.scrollTo({ top, behavior: 'smooth' });
  }

  private explain(k: Key): string {
    const T = this.T!, t = T.truth, g = (x: Key) => T.given[x] ?? t[x]!;
    const m = this.h.meta;
    const cu = T.custom?.[k];
    if (cu) return cu.explain;
    switch (k) {
      case 'rwK': return this.L.fromChart?.includes('rwK') ? 'aus der Karte abgenommen' : this.L.dir === 'up' ? `${fmtCourse(g('mwK'))} ${fmtSigned(g('Mw'))} = ${fmtCourse(t.rwK!)}` : `${fmtCourse(g('KdW'))} − (${fmtSigned(g('BW'))}) = ${fmtCourse(t.rwK!)}`;
      case 'KdW': return T.current ? 'Stromdreieck: Strom von A für eine Stunde antragen, Zirkel mit FdW ins Stromende, Kurslinie schneiden – die Richtung vom Stromende zum Schnittpunkt' : 'aus der Karte abgenommen (ohne Strom = Kurslinie)';
      case 'KueG': return this.L.fromChart?.includes('KueG') ? 'Kurslinie A–B aus der Karte' : 'Stromdreieck: KdW mit FdW, daran der Strom – die Richtung von A zum Endpunkt';
      case 'BS': return `${fmtCourse(g('KueG'))} − ${fmtCourse(g('KdW'))} = ${fmtSigned(t.BS!)}`;
      case 'FueG': return 'Länge der KüG-Seite im Stromdreieck (eine Stunde) in sm';
      case 'dist': return this.L.distExplain ? `${this.L.distExplain} = ${fmtNm(t.dist!)}` : 'mit dem Zirkel an der Breitenskala abgegriffen';
      case 'Mw': { const y = this.ctx.year - m.variationYear, v = variationIn(m, this.ctx.year); return `${m.variationYear}: ${dm(m.variation)}, + ${y} × ${Math.round(m.annualChange * 60)}′ = ${dm(v)} → ${fmtSigned(t.Mw!)}`; }
      case 'mwK': return this.L.dir === 'up' ? `${fmtCourse(g('MgK'))} ${fmtSigned(g('Abl'))} = ${fmtCourse(t.mwK!)}` : `${fmtCourse(g('rwK'))} − (${fmtSigned(g('Mw'))}) = ${fmtCourse(t.mwK!)}`;
      case 'Abl': if (this.L.peil) return `Tabelle beim anliegenden MgK ${fmtCourse(g('MgK'))} → Eintrag ${fmtCourse(Math.round(norm(g('MgK')) / 15) * 15)} – nicht bei der Peilrichtung`;
        return `Tabelle bei ${fmtCourse(Math.round(norm(this.L.dir === 'up' ? g('MgK') : t.MgK!) / 15) * 15)}`;
      case 'MgK': return `${fmtCourse(g('mwK'))} − (${fmtSigned(g('Abl'))}) = ${fmtCourse(t.MgK!)}`;
      case 'BW': return `Wind von ${windSide(T.wind!.from, g('KdW'))} → ${fmtSigned(t.BW!)}`;
      case 'Abl1': case 'Abl2': case 'Abl3': case 'Abl4': {
        const r = T.runs![RUNS.indexOf(k)];
        return `MgK ${fmtCourse(r.mgk)}: ${fmtCourse(t.mwP!)} − ${fmtCourse(r.mgp)} = ${fmtSigned(t[k]!)} – wie in der Tabelle bei ${fmtCourse(Math.round(norm(r.mgk) / 15) * 15)}`;
      }
      case 'mwP': if (this.L.id === 'deckpeilung') return `${fmtCourse(t.rwP!)} − (${fmtSigned(t.Mw!)}) = ${fmtCourse(t.mwP!)}`;
        return `${fmtCourse(g('MgP'))} ${fmtSigned(g('Abl'))} = ${fmtCourse(t.mwP!)}`;
      case 'rwP': if (this.L.id === 'deckpeilung') return 'Kursdreieck durch Ober- und Unterfeuer, Richtung von See aus zum Feuerpaar';
        return `${fmtCourse(g('mwP'))} ${fmtSigned(g('Mw'))} = ${fmtCourse(t.rwP!)} – Standlinie: Kante des Kursdreiecks durch P1`;
      case 'rwP1': case 'rwP2': case 'rwP3': {
        const o = T.objs![PEIL.indexOf(k)];
        return `${fmtCourse(o.read)}${o.hand ? '' : ` ${fmtSigned(t.Abl!)}`} ${fmtSigned(t.Mw!)} = ${fmtCourse(t[k]!)}`;
      }
      case 'pos': if (this.L.posExplain) return this.L.posExplain;
        return T.objs!.length === 3 ? 'Mitte des Fehlerdreiecks aus den drei Standlinien' : 'Schnittpunkt der beiden Standlinien';
      case 'MgP': return 'gegeben';
      case 'wt': { const x = T.shallow!; return `${fmtM(x.kt)} + (${fmtM(x.lv)}) = ${fmtM(t.wt!)}`; }
      case 'uk': { const x = T.shallow!; return `${fmtM(t.wt!)} − ${fmtM(x.draft)} = ${fmtM(t.uk!)}${t.uk! < x.sec ? ` – weniger als ${fmtM(x.sec)} Sicherheit: so nicht! Auf mehr Wasser warten oder außen herum.` : ' – das reicht'}`; }
      case 'mk': { const x = T.shallow!; return `${fmtM(x.draft)} + ${fmtM(x.sec)} − (${fmtM(x.lv)}) = ${fmtM(t.mk!)}`; }
      case 'sl': return `die nächste Tiefenlinie ab ${fmtM(t.mk!)} – auf ihrer tiefen Seite bleiben. Die Passage selbst ${T.shallow!.kt >= t.mk! ? 'geht trotzdem, weil du ihre Lotungen einzeln geprüft hast' : 'ist zu flach'} (${fmtM(T.shallow!.kt)} ${T.shallow!.kt >= t.mk! ? '≥' : '<'} ${fmtM(t.mk!)})`;
      case 'eta': { const v = t.FueG ?? T.fdw!; return `${fmtNm(t.dist!)} ÷ ${fmtKn(v)} = ${Math.round((t.dist! / v) * 60)} min`; }
      case 'dw': return `${fmtKn(T.fdw!)} × ${Math.round((t.dist! / t.FueG!) * 60)} min = ${fmtNm(t.dw!)} – ${t.dw! > t.dist! ? 'mehr als über Grund: Gegenstrom' : 'weniger als über Grund: mitlaufender Strom'}`;
      case 'StR': return 'Koppelort aus KdW und Logge, dann die Richtung vom Koppelort zum beobachteten Ort';
      case 'StG': return `Versetzung ${fmtNm(t.StG! * T.dt! / 60)} in ${T.dt} min → ${fmtKn(t.StG!)}`;
      default: return '';
    }
  }

  // ── Karte: Start, Ziel, Probefahrt ──
  private drawTask(extra: SVGElement[] = []) {
    this.layer.replaceChildren();
    const T = this.T;
    if (!T) return;
    const mag = '#8a1f7a', font = 'Inter, system-ui, sans-serif';
    T.objs?.forEach((o, i) => this.layer.append(
      s('circle', { cx: o.p[0], cy: o.p[1], r: 2.4, fill: 'none', stroke: mag, 'stroke-width': 0.4 }),
      s('text', { x: o.p[0] + 3, y: o.p[1] - 2.6, 'font-size': 4.2, 'font-weight': 700, fill: mag, 'font-family': font, class: 'l-objlabel' }, `P${i + 1}`)));
    if (this.userPos) {
      const u = this.userPos, sym = T.sym ?? 'ob', along: V | undefined = T.a ? [u[0] - T.a[0], u[1] - T.a[1]] : undefined;
      this.layer.append(...posSymbol(u, sym, POS_COLOUR, along, true));
      // mit eingeblendeter Lösung reicht die Farbe – die Beschriftung läge sonst oft auf der der Lösung
      if (!this.solution.childElementCount) this.layer.append(s('text', { x: u[0] - 3, y: u[1] - 2.4, 'text-anchor': 'end', 'font-size': 3, 'font-weight': 700, fill: POS_COLOUR, stroke: '#fff', 'stroke-width': 0.6, 'paint-order': 'stroke', 'font-family': 'Inter, system-ui, sans-serif' }, `dein ${sym === 'ko' ? 'KO' : sym === 'go' ? 'GO' : 'Ort'}`));
    }
    for (const [k, m] of this.userMarks) {
      const p: V = [this.h.proj.x(m.lon), this.h.proj.y(m.lat)], tag = k === 'LM' ? 'L' : k === 'AM' ? 'Ab' : 'G';
      this.layer.append(s('circle', { cx: p[0], cy: p[1], r: 2.6, fill: 'none', stroke: POS_COLOUR, 'stroke-width': 0.5 }),
        s('text', { x: p[0] + 3, y: p[1] + 4.5, 'font-size': 3.6, 'font-weight': 700, fill: POS_COLOUR, stroke: '#fff', 'stroke-width': 0.6, 'paint-order': 'stroke', 'font-family': font }, tag));
    }
    if (T.gefahr) this.layer.append(s('circle', { cx: T.gefahr[0], cy: T.gefahr[1], r: 2.4, fill: 'rgba(192,39,29,0.15)', stroke: '#c0271d', 'stroke-width': 0.5 }),
      s('text', { x: T.gefahr[0] + 3, y: T.gefahr[1] - 2.6, 'font-size': 4, 'font-weight': 700, fill: '#c0271d', 'font-family': font }, '⚠ Flach'));
    if (!T.a) { this.layer.append(...extra); return; }
    for (const [p, label] of ([[T.a, 'A'], [T.b, 'B']] as const).filter(([q]) => q)) {
      if (!p) continue;
      this.layer.append(
        s('circle', { cx: p[0], cy: p[1], r: 3.2, fill: 'none', stroke: '#8a1f7a', 'stroke-width': 0.45 }),
        s('text', { x: p[0] + 4, y: p[1] - 3.2, 'font-size': 5, 'font-weight': 700, fill: '#8a1f7a', 'font-family': 'Inter, system-ui, sans-serif' }, label));
    }
    this.layer.append(...extra);
  }

  /** Vektor in Seemeilen (Richtung, Länge) → Kartenmillimeter */
  private mmVec(deg: number, nm: number, at: V): V {
    const r = (deg * Math.PI) / 180, k = this.h.proj.mmPerNm(at[1]) * nm;
    return [Math.sin(r) * k, -Math.cos(r) * k];
  }
  /** Vektor als Linie mit Pfeilspitzen in der Mitte: 1 = Kurs durchs Wasser, 2 = über Grund, 3 = Strom */
  private arrow(a: V, b: V, colour: string, label: string, dash = false, heads = 1): SVGElement[] {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u: V = [(b[0] - a[0]) / d, (b[1] - a[1]) / d], n: V = [-u[1], u[0]];
    const h = 2;
    const f = heads === 2 ? 0.3 : 0.5, side = heads === 2 ? -3.5 : 3;
    // kurze Vektoren: Beschriftung hinter die Spitze, sonst überdeckt sie die Ortssymbole
    const mid: V = d < 12 ? [b[0] + u[0] * 6 + n[0] * 2, b[1] + u[1] * 6 + n[1] * 2] : [a[0] + (b[0] - a[0]) * f + n[0] * side, a[1] + (b[1] - a[1]) * f + n[1] * side];
    // Pfeilspitzen ans Ende des Vektors, mehrere dicht dahinter
    const tips = Array.from({ length: heads }, (_, i) => { const t = Math.max(0, d - i * 1.3); return [a[0] + u[0] * t, a[1] + u[1] * t] as V; });
    return [
      s('path', { d: `M${a.join(' ')}L${b.join(' ')}`, stroke: colour, 'stroke-width': 0.45, fill: 'none', ...(dash ? { 'stroke-dasharray': '1.4 1' } : {}) }),
      ...tips.map((q) => s('path', { d: `M${q[0] - u[0] * h + n[0] * h * 0.45} ${q[1] - u[1] * h + n[1] * h * 0.45}L${q.join(' ')}L${q[0] - u[0] * h - n[0] * h * 0.45} ${q[1] - u[1] * h - n[1] * h * 0.45}`, stroke: colour, 'stroke-width': 0.45, fill: 'none' })),
      s('text', { x: mid[0], y: mid[1], 'font-size': 3, 'font-weight': 700, fill: colour, 'text-anchor': 'middle', 'font-family': 'Inter, system-ui, sans-serif' }, label),
    ];
  }
  /** Stromdreieck der Lösung in die Karte zeichnen (eine Stunde) */
  private drawTriangle() {
    const T = this.T!, c = T.current!, A = T.a!, t = T.truth, fdw = T.fdw!;
    const KdW = T.given.KdW ?? t.KdW!, KueG = T.given.KueG ?? t.KueG!;
    const cur = this.mmVec(c.set, c.rate, A), wat = this.mmVec(KdW, fdw, A), grd = this.mmVec(KueG, t.FueG!, A);
    const add = (p: V, v: V): V => [p[0] + v[0], p[1] + v[1]];
    const blue = '#1d4f86', green = '#1f7a3a', mag = '#8a1f7a';
    const els = this.L.fromChart?.includes('KueG')
      // vorhalten: Strom von A, KdW vom Stromende zum Schnittpunkt, KüG von A
      ? [...this.arrow(A, add(A, cur), blue, 'Strom', false, 3), ...this.arrow(add(A, cur), add(A, grd), green, 'KdW'), ...this.arrow(A, add(A, grd), mag, 'KüG', false, 2)]
      // vorwärts: KdW von A, daran der Strom, KüG von A
      : [...this.arrow(A, add(A, wat), green, 'KdW'), ...this.arrow(add(A, wat), add(A, grd), blue, 'Strom', false, 3), ...this.arrow(A, add(A, grd), mag, 'KüG', false, 2)];
    this.drawTask(els);
    this.h.focus([A, add(A, grd), add(A, wat), add(A, cur)]);
  }

  /** Probefahrt: das Boot steuert den eingegebenen Kurs (MgK, sonst KdW) – mit Ablenkung, Missweisung, Abdrift und Strom */
  private async probe() {
    const T = this.T;
    if (!T?.a) return;
    const run = ++this.probing;
    const P = this.h.proj;
    const num = (k: Key) => { const v = parseCourse(this.inputs.get(k)?.value ?? ''); return v === null ? undefined : Math.round(v) % 360; };
    let head: number, track: number, what: string;
    if (this.L.rows.includes('MgK')) {
      const MgK = num('MgK') ?? T.truth.MgK!;
      head = norm(MgK + ablAt(MgK) + mwFor(this.h.meta, this.ctx.year));
      track = norm(head + (T.wind ? bwFor(T.wind.from, head, T.wind.leeway) : 0));
      what = `Kompass ${fmtCourse(MgK)} → Bug zeigt rechtweisend ${fmtCourse(head)}${track !== head ? `, durchs Wasser ${fmtCourse(track)}` : ''}`;
    } else {
      track = head = T.given.KdW ?? num('KdW') ?? T.truth.KdW!;
      what = `KdW ${fmtCourse(track)}`;
    }
    const fdw = T.fdw ?? 5;
    const g = T.current ? overGround(track, fdw, T.current) : { kueg: track, fueg: fdw };
    // Fahrzeit: bis zum geplanten Ziel (Distanz ÷ geplante Fahrt über Grund), ohne Ziel eine Stunde
    const hours = T.b ? T.nm! / (T.truth.FueG ?? fdw) : Math.min(1, (T.nm ?? Infinity) / g.fueg);
    let L = g.fueg * hours * P.mmPerNm(T.a[1]);
    const r = (g.kueg * Math.PI) / 180;
    let aground = false;
    for (let i = 1; i <= 200; i++) {
      const d = (L * i) / 200, x = T.a[0] + Math.sin(r) * d, y = T.a[1] - Math.cos(r) * d;
      if (!(this.h.depth.at(P.lon(x), P.lat(y)) >= DRAFT)) { L = d; aground = true; break; }
    }
    const end: V = [T.a[0] + Math.sin(r) * L, T.a[1] - Math.cos(r) * L];
    this.summary.className = 'l-summary';
    this.summary.textContent = `Probefahrt: ${what}${T.current ? `, über Grund ${fmtCourse(g.kueg)} mit ${fmtKn(g.fueg)}` : ''} …`;
    const hr = (head * Math.PI) / 180;
    const boat = (q: V) => {
      const f: V = [Math.sin(hr), -Math.cos(hr)], sd: V = [-f[1], f[0]], z = 4.2;
      const pts = [[q[0] + f[0] * z, q[1] + f[1] * z], [q[0] - f[0] * z * 0.7 + sd[0] * z * 0.45, q[1] - f[1] * z * 0.7 + sd[1] * z * 0.45], [q[0] - f[0] * z * 0.7 - sd[0] * z * 0.45, q[1] - f[1] * z * 0.7 - sd[1] * z * 0.45]];
      return s('path', { d: `M${pts.map((x) => x.join(' ')).join('L')}Z`, fill: '#8a1f7a', stroke: '#fff', 'stroke-width': 0.3 });
    };
    const plan = T.b ? s('path', { d: `M${T.a.join(' ')}L${T.b.join(' ')}`, stroke: '#8a1f7a', 'stroke-width': 0.3, 'stroke-dasharray': '1.2 1', fill: 'none', opacity: 0.6 }) : null;
    const extra = (q: V) => [...(plan ? [plan] : []), s('path', { d: `M${T.a!.join(' ')}L${q.join(' ')}`, stroke: '#8a1f7a', 'stroke-width': 0.55, fill: 'none' }), boat(q)];
    if (!T.b) this.h.focus([T.a, end]);
    const ms = 4500, t0 = performance.now();
    await new Promise<void>((res) => {
      const tick = (now: number) => {
        if (run !== this.probing) return res();
        const t = Math.min(1, (now - t0) / ms);
        this.drawTask(extra([T.a![0] + (end[0] - T.a![0]) * t, T.a![1] + (end[1] - T.a![1]) * t]));
        if (t < 1) requestAnimationFrame(tick); else res();
      };
      requestAnimationFrame(tick);
    });
    if (run !== this.probing) return;
    const mmNm = P.mmPerNm(T.a[1]);
    if (aground) {
      this.summary.className = 'l-summary bad';
      this.summary.textContent = `Grundberührung nach ${(L / mmNm).toFixed(1).replace('.', ',')} sm – hier ist es flacher als der Tiefgang des Übungsboots (${String(DRAFT).replace('.', ',')} m).`;
      this.drawTask([...extra(end), s('circle', { cx: end[0], cy: end[1], r: 5, fill: 'none', stroke: '#c0271d', 'stroke-width': 0.6 })]);
      return;
    }
    this.drawTask(extra(end));
    if (!T.b) {
      this.summary.className = 'l-summary ok';
      this.summary.textContent = `Nach ${Math.round(hours * 60)} min: ${fmtNm(L / mmNm)} über Grund in Richtung ${fmtCourse(g.kueg)} – also KüG ${fmtCourse(g.kueg)}, FüG ${fmtKn(g.fueg)}. Vergleiche mit deiner Konstruktion.`;
      return;
    }
    const off = rhumb(P, T.b[0], T.b[1], end[0], end[1]);
    const where = off.nm < 0.05 ? 'genau im Ziel' : `${off.nm.toFixed(2).replace('.', ',')} sm (${(off.nm * 10).toFixed(1).replace('.', ',')} kbl) ${windName(off.course).split(' ')[0]} vom Ziel`;
    this.summary.className = `l-summary ${off.nm < 0.1 ? 'ok' : 'warn'}`;
    this.summary.textContent = `Nach ${Math.round(hours * 60)} min: ${where}.` + (off.nm >= 0.1 ? ' Jedes Grad Kursfehler versetzt um etwa 1/60 der Distanz.' : '');
  }

  /** Wasserachse am Ort */
  private axis(p: V): number { return flowAxis(this.h.proj, (lon, lat) => this.h.depth.at(lon, lat), p); }

  /** Richtfeuerpaar (Unter- und Oberfeuer), dessen Linie seewärts über tiefes Wasser führt */
  private deckSetup() {
    const P = this.h.proj, x = pick(leadingPairs(this.h.data));
    const fp: V = [P.x(x.f.lon), P.y(x.f.lat)], rp: V = [P.x(x.r.lon), P.y(x.r.lat)];
    const brg = rhumb(P, fp[0], fp[1], rp[0], rp[1]).course;
    return { front: { p: fp, name: x.f.name! }, rear: { p: rp, name: x.r.name! }, brg, sea: add(fp, this.mmVec(norm(brg + 180), 1, fp)) };
  }

  /** Lösungszeichnung aus Linien und Orten */
  private drawSol() {
    const T = this.T!, sol = T.sol!, els: SVGElement[] = [];
    for (const l of sol.lines) {
      if (l.arrow) els.push(...this.arrow(l.a, l.b, l.colour, l.label ?? '', l.dash, l.heads));
      else {
        els.push(s('path', { d: `M${l.a.join(' ')}L${l.b.join(' ')}`, stroke: l.colour, 'stroke-width': 0.4, fill: 'none', ...(l.dash ? { 'stroke-dasharray': '1.4 1' } : {}) }));
        if (l.label) {
          const m: V = [l.a[0] + (l.b[0] - l.a[0]) * 0.3, l.a[1] + (l.b[1] - l.a[1]) * 0.3], L = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) || 1, n: V = [-(l.b[1] - l.a[1]) / L, (l.b[0] - l.a[0]) / L];
          els.push(s('text', { x: m[0] + n[0] * 3, y: m[1] + n[1] * 3, 'font-size': 3, 'font-weight': 700, fill: l.colour, 'text-anchor': 'middle', 'font-family': 'Inter, system-ui, sans-serif' }, l.label));
        }
      }
    }
    for (const m of sol.marks ?? []) els.push(
      ...posSymbol(m.p, m.sym ?? 'ob', '#8a1f7a', m.along),
      ...(() => {
        const o = m.off ? (() => { const l = Math.hypot(m.off[0], m.off[1]) || 1; return [m.off[0] / l, m.off[1] / l] as V; })() : null;
        const x = o ? m.p[0] + o[0] * 5 : m.p[0] + 3, y = o ? m.p[1] + o[1] * 5 + 1.1 : m.p[1] + 4.5;
        return [s('text', { x, y, 'text-anchor': o ? (o[0] < -0.3 ? 'end' : o[0] > 0.3 ? 'start' : 'middle') : 'start', 'font-size': 3.2, 'font-weight': 700, fill: '#8a1f7a', stroke: '#fff', 'stroke-width': 0.6, 'paint-order': 'stroke', 'font-family': 'Inter, system-ui, sans-serif' }, m.label)];
      })());
    this.drawTask(els);
    this.h.focus([...sol.lines.flatMap((l) => [l.a, l.b]), ...(sol.marks ?? []).map((m) => m.p)]);
  }

  /** gesegelte Strecke im Tiefen mit zwei Peilungen (Anfang, Ende), deren Standlinien sich gut schneiden */
  private runningSetup(): Running {
    this.fixSetup(1);
    const P = this.h.proj;
    const cut = (a: number, b: number) => { const x = Math.abs(adiff(a, b)); return x > 90 ? 180 - x : x; };
    for (let tries = 0; tries < 5000; tries++) {
      const r = this.route();
      const nm = r1(Math.min(r.nm, rnd(1.5, 3.5)));
      const s0 = r.a, s1 = add(s0, this.mmVec(Math.round(r.course), nm, s0));
      const at = (p: V) => this.peilObjs!.map((o) => ({ ...o, brg: rhumb(P, p[0], p[1], o.p[0], o.p[1]).course, nm: rhumb(P, p[0], p[1], o.p[0], o.p[1]).nm }));
      const a0 = at(s0), a1 = at(s1);
      const cand = a0.map((o, i) => ({ o0: o, o1: a1[i] })).filter(({ o0, o1 }) => o0.nm >= 0.8 && o0.nm <= 5 && o1.nm >= 0.8 && o1.nm <= 5).sort(() => Math.random() - 0.5);
      if (!cand.length) continue;
      const course = Math.round(r.course) % 360;
      // dasselbe Objekt, wenn die Peilung genug wandert; sonst zwei Objekte
      const same = cand.find(({ o0, o1 }) => cut(o0.brg, o1.brg) >= 35);
      if (same && Math.random() < 0.6) return { s0, s1, course, nm, o1: same.o0, o2: same.o1, same: true };
      for (const x of cand) for (const y of cand) {
        if (x === y || cut(x.o0.brg, y.o1.brg) < 45 || Math.hypot(x.o0.p[0] - y.o0.p[0], x.o0.p[1] - y.o0.p[1]) < P.mmPerNm(s0[1]) * 0.4) continue;
        return { s0, s1, course, nm, o1: x.o0, o2: y.o1, same: false };
      }
    }
    throw new Error('keine Versegelungspeilung gefunden');
  }

  /** Standlinien und Ort der Lösung */
  private drawFix() {
    const T = this.T!, objs = T.objs!, fix = T.fix!, P = this.h.proj;
    const ext = P.mmPerNm(fix[1]) * 0.6, els: SVGElement[] = [];
    const brgs = objs.length === 1 ? [T.truth.rwP!] : PEIL.slice(0, objs.length).map((k) => T.truth[k]!);
    objs.forEach((o, i) => {
      const d = dirV(brgs[i]), t = (fix[0] - o.p[0]) * -d[0] + (fix[1] - o.p[1]) * -d[1];
      const end: V = [o.p[0] - d[0] * (t + ext), o.p[1] - d[1] * (t + ext)];
      els.push(s('path', { d: `M${o.p.join(' ')}L${end.join(' ')}`, stroke: '#1d4f86', 'stroke-width': 0.4, fill: 'none' }),
        s('text', { x: o.p[0] - d[0] * t * 0.5 + d[1] * 2.5, y: o.p[1] - d[1] * t * 0.5 - d[0] * 2.5, 'font-size': 3, 'font-weight': 700, fill: '#1d4f86', 'text-anchor': 'middle', 'font-family': 'Inter, system-ui, sans-serif' }, `rwP ${fmtCourse(brgs[i])}`));
    });
    if (objs.length > 1) els.push(...posSymbol(fix, 'ob', '#8a1f7a'));
    this.drawTask(els);
    this.h.focus([...objs.map((o) => o.p), fix]);
  }

  /** Schiffsort im Wasser mit n Peilobjekten in 0,7–5 sm, deren Standlinien sich gut schneiden */
  private fixSetup(n: number): Fix {
    const P = this.h.proj, D = this.h.depth;
    this.peilObjs ??= this.h.data.marks.filter((m) => peilName(m) && (m.type !== 'light_minor' || !(D.at(m.lon, m.lat) > 0.5)))
      .map((m) => ({ p: [P.x(m.lon), P.y(m.lat)] as V, name: peilName(m)!, rank: m.type === 'light_minor' ? 1 : 2 }));
    const [s0, w, n0, e] = this.h.data.bbox;
    const cut = (a: number, b: number) => { const x = Math.abs(adiff(a, b)); return x > 90 ? 180 - x : x; };
    for (let tries = 0; ; tries++) {
      const lon = rnd(w, e), lat = rnd(s0, n0);
      if (!(D.at(lon, lat) >= 3)) continue;
      const ship: V = [P.x(lon), P.y(lat)];
      const near = this.peilObjs.map((o) => ({ ...o, brg: rhumb(P, ship[0], ship[1], o.p[0], o.p[1]).course, nm: rhumb(P, ship[0], ship[1], o.p[0], o.p[1]).nm }))
        .filter((o) => o.nm >= 0.7 && o.nm <= (tries > 4000 ? 7 : 5)).map((o) => ({ o, r: o.rank + Math.random() * 0.8 })).sort((a, b) => b.r - a.r).map((x) => x.o);
      const apart = (a: { p: V }, b: { p: V }) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) > P.mmPerNm(ship[1]) * 0.4;
      // in zeichenarmen Revieren (Watt) nach vielen Versuchen auch spitzere Schnitte zulassen
      const minCut = (n === 2 ? 50 : 35) - (tries > 4000 ? 10 : 0);
      const pickSet = (k: number, from: typeof near, chosen: typeof near): typeof near | null => {
        if (chosen.length === k) return chosen;
        for (const o of from) {
          if (chosen.includes(o) || !chosen.every((c) => apart(c, o) && cut(c.brg, o.brg) >= minCut)) continue;
          const r = pickSet(k, from, [...chosen, o]); if (r) return r;
        }
        return null;
      };
      const set = pickSet(n, near.slice(0, 12), []);
      if (set) return { ship, objs: set.map((o) => ({ p: o.p, name: o.name, brg: o.brg })) };
      if (tries > 20000) throw new Error('kein Ort für Peilungen gefunden');
    }
  }

  // ── Startpunkte ──
  private route(): Route {
    const P = this.h.proj, D = this.h.depth;
    this.pairs ??= streckenPaare(P, D, this.h.data.marks);
    const { a, b } = pick(this.pairs);
    const A: V = [P.x(a.lon), P.y(a.lat)], Bp: V = [P.x(b.lon), P.y(b.lat)];
    const r = rhumb(P, A[0], A[1], Bp[0], Bp[1]);
    const w = (q: V) => whereIs(this.h.data.places, P, q);
    return { a: A, b: Bp, aName: `${markName(a)!}, ${w(A)}`, bName: `${markName(b)!}, ${w(Bp)}`, course: r.course, nm: r.nm };
  }

}

/** Mindest-Kartentiefe auf einer Übungsstrecke (Modell): Tiefgang + rund 1 m unter dem Kiel – Faustregel für offene
 *  Strecken mit Seegang (Squat, alte Lotungen), wie in der Aufgabe „Flachwasser“ erklärt */
const STRECKE_TIEFE = Math.ceil(DRAFT + 1);
/** so nah (sm) an der Strecke zählt eine Lateraltonne als „am Weg“ (Modell) */
const TONNE_AM_WEG = 0.3;

/** Liegt der Tonnenstrich quer zur Strecke? Im Fahrwasser liegen alle roten Tonnen auf der einen, alle grünen auf der
 *  anderen Seite. Liegen rote und grüne auf derselben Seite oder eine Farbe auf beiden, verlässt die gerade Linie das
 *  Fahrwasser oder schneidet es – in der Praxis führe man den Tonnen nach (Modell). Endpunkte bleiben außen vor. */
export function quertTonnenstrich(P: Projection, a: Mark, b: Mark, marks: Mark[]): boolean {
  const A: V = [P.x(a.lon), P.y(a.lat)], B: V = [P.x(b.lon), P.y(b.lat)];
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]), k = rhumb(P, A[0], A[1], B[0], B[1]).nm / L;
  const seiten = { port: new Set<number>(), starboard: new Set<number>() };
  for (const m of marks) {
    if (m === a || m === b || !/lateral/.test(m.type) || (m.cat !== 'port' && m.cat !== 'starboard')) continue;
    const p: V = [P.x(m.lon), P.y(m.lat)];
    const t = ((p[0] - A[0]) * (B[0] - A[0]) + (p[1] - A[1]) * (B[1] - A[1])) / (L * L);
    if (t * L * k < TONNE_AM_WEG || (1 - t) * L * k < TONNE_AM_WEG) continue;
    const x = (p[0] - A[0]) * (B[1] - A[1]) - (p[1] - A[1]) * (B[0] - A[0]);
    if (Math.abs(x) / L * k < TONNE_AM_WEG) seiten[m.cat].add(Math.sign(x));
  }
  return seiten.port.size > 1 || seiten.starboard.size > 1 || [...seiten.port].some((x) => seiten.starboard.has(x));
}

/** Übungsstrecken A → B zwischen benannten Tonnen: 1,5–6 sm, durchweg tief genug und ohne einen Tonnenstrich zu
 *  queren. Strecken mit einer Ansteuerungs-, Kardinal- oder Einzelgefahrentonne zählen doppelt – solche Tonnen nimmt
 *  man in der Praxis als Wegpunkt; zwischen zwei Fahrwassertonnen fährt man meist den Tonnen nach. */
export function streckenPaare(P: Projection, D: { at(lon: number, lat: number): number }, marks: Mark[]): { a: Mark; b: Mark }[] {
  const ms = marks.filter((m) => markName(m) && D.at(m.lon, m.lat) >= 2);
  const pairs: { a: Mark; b: Mark }[] = [];
  for (const a of ms) for (const b of ms) {
    if (a === b) continue;
    const r = rhumb(P, P.x(a.lon), P.y(a.lat), P.x(b.lon), P.y(b.lat));
    if (r.nm < 1.5 || r.nm > 6) continue;
    let clear = true;
    for (let i = 1; i < 40 && clear; i++) {
      const t = i / 40, d = D.at(a.lon + (b.lon - a.lon) * t, a.lat + (b.lat - a.lat) * t);
      if (!(d >= STRECKE_TIEFE)) clear = false;
    }
    if (!clear || quertTonnenstrich(P, a, b, marks)) continue;
    pairs.push({ a, b });
    if (a.type !== 'buoy_lateral' || b.type !== 'buoy_lateral') pairs.push({ a, b });
  }
  return pairs;
}

/** Ablenkungstabelle des Übungsboots als Blatt für den Bücherschapp */
export function deviationBook(): HTMLElement {
  const half = DEVIATION.length / 2;
  const fmt = (a: number) => (a === 0 ? '0°' : `${Math.abs(a)}° ${a > 0 ? 'E' : 'W'}`);
  const rows = Array.from({ length: half }, (_, i) => el('tr', {},
    ...[DEVIATION[i], DEVIATION[i + half]].flatMap((d) => [el('td', {}, fmtCourse(d.mgk)), el('td', { class: 'dv' }, fmt(d.abl))])));
  return el('div', { class: 'dev-book' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, 'Ablenkungstabelle'),
      el('div', { class: 'book-sub' }, 'Übungsboot · Steuerkompass · aufgestellt im März 2026 nach Kompensierung')),
    el('table', { class: 'dev-table' },
      el('thead', {}, el('tr', {}, el('th', {}, 'MgK'), el('th', {}, 'Abl'), el('th', {}, 'MgK'), el('th', {}, 'Abl'))),
      el('tbody', {}, ...rows)),
    ablenkungsKurve(),
    el('p', { class: 'dev-foot' }, 'E = östlich (+), W = westlich (−). Die Ablenkung gilt für den anliegenden Magnetkompasskurs (MgK); zwischen den Einträgen den nächstgelegenen Wert nehmen. Gilt nur, solange an Bord nichts Magnetisches umgestellt wird (Lautsprecher, Werkzeug, Konserven nahe dem Kompass).'));
}

/** Ablenkungskurve: Ablenkung (y) über MgK (x), durch die Werte der Tabelle */
function ablenkungsKurve(): SVGSVGElement {
  const W = 360, H = 170, l = 30, r = 8, t = 10, b = 26, max = Math.max(4, ...DEVIATION.map((d) => Math.abs(d.abl))) + 1;
  const X = (mgk: number) => l + (mgk / 360) * (W - l - r), Y = (a: number) => t + ((max - a) / (2 * max)) * (H - t - b);
  const v = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'dev-kurve' });
  for (let a = -max + 1; a < max; a++) v.append(s('path', { d: `M${l} ${Y(a)}H${W - r}`, stroke: a === 0 ? '#1b1b1b' : '#d9d2bd', 'stroke-width': a === 0 ? 0.8 : 0.5 }), s('text', { x: l - 4, y: Y(a) + 3, 'font-size': 8, 'text-anchor': 'end' }, a === 0 ? '0°' : `${Math.abs(a)}° ${a > 0 ? 'E' : 'W'}`));
  for (let m = 0; m <= 360; m += 45) v.append(s('path', { d: `M${X(m)} ${t}V${H - b}`, stroke: '#d9d2bd', 'stroke-width': 0.5 }), s('text', { x: X(m), y: H - b + 11, 'font-size': 8, 'text-anchor': 'middle' }, `${String(m).padStart(3, '0')}°`));
  const pts = [...DEVIATION, { mgk: 360, abl: DEVIATION[0].abl }];
  v.append(s('path', { d: `M${pts.map((d) => `${X(d.mgk).toFixed(1)} ${Y(d.abl).toFixed(1)}`).join('L')}`, fill: 'none', stroke: '#7a2e1f', 'stroke-width': 1.4 }));
  for (const d of pts) v.append(s('circle', { cx: X(d.mgk), cy: Y(d.abl), r: 1.8, fill: '#7a2e1f' }));
  v.append(s('text', { x: W - r, y: H - 4, 'font-size': 8, 'text-anchor': 'end' }, 'MgK →'), s('text', { x: l, y: t - 2, 'font-size': 8 }, 'Abl'));
  return v;
}

/** Spickzettel fürs Beschicken: Kurs und Peilung als gleich gebaute Tabellen, dazu die Merkregeln – wie die Karte am Kartentisch */
export function schemaBook(): HTMLElement {
  const step = (k: string, long: string, cls = '') => el('tr', { class: cls }, el('td', { class: 'sb-k' }, k), el('td', {}, long));
  const corr = (k: string, long: string) => step(`± ${k}`, long, 'sb-corr');
  const head = () => el('thead', {}, el('tr', {}, el('th', {}, ''), el('th', {}, '↓ Kompass → Karte: addieren · ↑ Karte → Kompass: subtrahieren')));
  const ex = (title: string, rows: [string, string][]) => el('table', { class: 'dev-table sb-ex' }, el('caption', {}, title),
    el('tbody', {}, ...rows.map(([a, b], i) => el('tr', {}, el('td', {}, a), el('td', {}, i === rows.length - 1 ? el('b', {}, b) : b)))));
  return el('div', { class: 'dev-book schema-book' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, 'Beschickung – Spickzettel'),
      el('div', { class: 'book-sub' }, 'Kurse und Peilungen umwandeln · Kompass ⇄ Karte')),
    el('h4', { class: 'sb-h' }, 'Kurs'),
    el('table', { class: 'dev-table sb-table' }, head(),
      el('tbody', {},
        step('MgK', 'Magnetkompasskurs – liegt am Steuerkompass an'),
        corr('Abl', 'Ablenkung – Ablenkungstabelle, beim MgK'),
        step('mwK', 'missweisender Kurs'),
        corr('Mw', 'Missweisung – Kompassrose der Karte, aufs Jahr umgerechnet'),
        step('rwK', 'rechtweisender Kurs – wohin der Bug zeigt'),
        corr('BW', 'Beschickung für Wind (Abdrift): Wind von Bb +, von Stb −'),
        step('KdW', 'Kurs durchs Wasser'),
        corr('BS', 'Beschickung für Strom – aus dem Stromdreieck'),
        step('KüG', 'Kurs über Grund – die Linie in der Karte'))),
    ex('Beispiel Karte → Kompass (ohne Wind und Strom)', [['rwK', '052°'], ['− Mw (+4° E)', '− 4°'], ['mwK', '048°'], ['− Abl (+3° E bei 045°)', '− 3°'], ['MgK', '045°']]),
    el('h4', { class: 'sb-h' }, 'Peilung'),
    el('table', { class: 'dev-table sb-table' }, head(),
      el('tbody', {},
        step('MgP', 'Magnetkompasspeilung – mit dem Peilaufsatz am Steuerkompass'),
        corr('Abl', 'Ablenkung – beim anliegenden MgK, nicht bei der Peilrichtung!'),
        step('mwP', 'missweisende Peilung – mit dem Handpeilkompass hier beginnen (keine Ablenkung)'),
        corr('Mw', 'Missweisung – wie beim Kurs'),
        step('rwP', 'rechtweisende Peilung – mit dem Kursdreieck durch das Objekt zeichnen'))),
    ex('Beispiel Kompass → Karte', [['MgP (MgK 090°)', '200°'], ['+ Abl (+3° E bei 090°)', '+ 3°'], ['mwP', '203°'], ['+ Mw (+4° E)', '+ 4°'], ['rwP', '207°']]),
    el('ul', { class: 'sb-rules' },
      el('li', {}, el('b', {}, 'Vorzeichen: '), 'östlich (E) = +, westlich (W) = −. Das gilt für Ablenkung und Missweisung.'),
      el('li', {}, el('b', {}, 'Ablenkung von der Karte aus: '), 'erst beim mwK nachsehen, MgK ausrechnen, dann beim MgK noch einmal prüfen – die Tabelle gilt für den MgK.'),
      el('li', {}, el('b', {}, 'Strom: '), 'nicht einfach addieren, sondern im Stromdreieck vorhalten: aus KüG, Fahrt durchs Wasser und Strom den KdW zeichnen.'),
      el('li', {}, el('b', {}, 'Peilungen '), 'kennen weder Wind noch Strom – die Tabelle endet bei rwP. Das Boot steht in Gegenrichtung (rwP ± 180°) vom Objekt aus.'),
      el('li', {}, el('b', {}, 'Probe: '), 'einmal rückwärts rechnen – muss wieder den Ausgangswert ergeben.')),
    el('p', { class: 'dev-foot' }, 'Merksatz: „Vom Kompass zur Karte plus“ – mit Vorzeichen.'));
}
