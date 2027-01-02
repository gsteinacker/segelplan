
// Hafenpläne aus der dänischen Südsee und der Adria (Umrisse aus OpenStreetMap, siehe scripts/import-harbors.ts).
// Je Hafen von Hand festgelegt: Startpunkt, ungefähre Lage der Ziel-Box und der Kai-Lücke.
// Koordinaten in m, x Osten, y Norden, Ursprung in der Mitte des Ausschnitts.

import type { TidePlan } from '../tide';
import type { Kammer } from '../schleuse';
import type { Fahrweg } from '../verkehr';
import type { BrueckenPlan } from '../klappbruecke';
import type { StauPlan } from '../brueckenstau';
import type { Land } from '../../view/flagge';
import { an, type SchalterId } from '../../ui/schalter';
import type { Feuer, Haeuser3d, Umgebung, Wahrzeichen } from '../harbor';

type P = [number, number];
export interface PlanData {
  id: string; name: string; attribution: string;
  /** Schären: gefundene Felsstellen zum Festmachen mit dem Bug (scripts/felsstellen.ts), die beste zuerst */
  felsstellen?: { x: number; y: number; psiDeg: number; wert: number }[];
  origin: { lat: number; lon: number };
  bounds: { x0: number; y0: number; x1: number; y1: number };
  land: P[][];
  /** `holz`: laut Karte Pfahlwand aus Holz, sonst geschüttete Steine (oder was `molen` vorgibt) */
  moles: { pts: P[]; h: number; holz?: true }[];
  piers: ({ line: P[]; w: number; h: number } | { pts: P[]; h: number })[];
  buildings: { pts: P[]; h: number; c: number }[];
  /** Häuser weiter weg vom Wasser und Geländehöhen (m · 4, base64), nur fürs Bild */
  stadt?: { pts: P[]; h: number; c: number }[];
  hoehen?: { x0: number; y0: number; cell: number; nx: number; ny: number; /** Viertelmeter, niederes Byte */ m: string; /** höheres Byte, nur in den Bergen */ h?: string };
  /** Ufer ringsum aus Copernicus GLO-30 und WorldCover (`fein` im Import) */
  fern?: import('../../view/fernufer').Fernufer;
  /** Häuserblocks mit Innenhof: Außenkante gegen den Uhrzeigersinn, nur fürs Bild */
  bloecke?: P[][];
  /** Krankenhäuser, Schulen, Rathäuser und andere große Bauten mit Innenhof */
  grossbauten?: P[][];
  marks: { x: number; y: number; kind: string }[];
  piles: P[];
  /** Leuchtfeuer aus OpenStreetMap; leer: keines verzeichnet */
  feuer: Feuer[];
  /** Bäume und Grünflächen aus OpenStreetMap, nur fürs Bild (Import mit --nur-umgebung) */
  umgebung?: Umgebung;
  /** Tiefen in dm (base64, Uint8), siehe scripts/import-harbors.ts */
  depth?: { x0: number; y0: number; cell: number; nx: number; ny: number; harbourDepth: number; source: string; dm: string };
}
export interface PlanConfig {
  id: string;
  name: string;
  /** nur mit diesem Schalter in Listen, Suche und Adresse (neues Revier, ADR 0042) */
  schalter?: SchalterId;
  /** Schären: Granit statt Gras, Felsplatten am Ufer */
  granit?: true;
  /** Gastboote an festen Plätzen (längsseits), etwa ein Boot, das zum Revier gehört; fehlt das Boot (Schalter aus), bleibt der Platz leer */
  gastboote?: { boot: string; x: number; y: number; psiDeg: number }[];
  /** Stelle zum Festmachen mit dem Bug am Fels: Punkt an der Felskante und Kurs auf den Fels zu (Grad, mathematisch); gibt die Aufgabe „fels“ */
  felsplatz?: { x: number; y: number; psiDeg: number };
  /** Umrisse, Stege, Tiefen: erst nach `ladePlan` da, vorher wirft der Zugriff einen Fehler (ADR 0030) */
  readonly data: PlanData;
  laden: () => Promise<{ default: unknown }>;
  /** Startpunkt für freies Fahren und die Anlege-Aufgaben (psi: Kurs mathematisch, ° gegen den Uhrzeigersinn von Ost) */
  start: { x: number; y: number; psiDeg: number };
  /** ungefähre Lage der Ziel-Box (die nächste erzeugte Box wird es) */
  box: P;
  /** Punkt an der Kaikante (oder Steg), an dem die Lücke zum Längsseitsgehen liegt */
  quay: P;
  /** gebaggerte Fahrwasser, die das 50-m-Tiefenraster nicht auflöst: Mittellinie, Breite (m), Tiefe (m) */
  fairways?: { line: P[]; w: number; depth: number; /** füllt nur eine Lücke im Raster, liegt nicht auf dem Weg vom Start zum Liegeplatz */ luecke?: boolean }[];
  /** Fahrweg passierender Schiffe (src/hafen/verkehr.ts); von Hand gelegt, scripts/test-hafen.ts prüft Land, Tonnen und Tiefe */
  verkehr?: Fahrweg[];
  /** Beschreibung für die Aufgabentexte; leer: keine Box bzw. kein Liegeplatz längsseits */
  boxText: string;
  quayText: string;
  /** Ferienhausgebiet statt Ort: niedrige Holzhäuser in gedeckten Farben (Fyns Hoved, nach Fotos; Zuordnung der Farben erfunden) */
  /** oder Bauerndorf: niedrige weiße und rote Häuser, teils mit Reetdach (Farben und Verteilung erfunden) */
  ferienhaeuser?: true | 'dorf';
  /** einzelne Häuser nach Beschreibung: Punkt im Umriss, Farben von Wand und Dach, geschätzte Höhe (m) */
  einzelhaus?: { x: number; y: number; /** Halle: flaches Dach, keine Fenster; false: keine Halle, auch wenn die Faustregel nach dem Grundriss eine sähe */ halle?: boolean; /** gilt für alle Häuser in diesem Umkreis (m); der erste passende Eintrag zählt */ r?: number; wand: string; dach: string; h: number; /** Zelt- oder Walmdach auch auf rechteckigem Grundriss */ zelt?: true; /** Umriss in Gebäudeflügel zerlegt, damit jeder ein Satteldach bekommt */ teile?: [number, number][][] }[];
  /** Farben von Wand und Dach für alle Häuser ohne eigenen Eintrag, nach Fotos (welches Haus welche trägt, ist erfunden); die Höhe kommt aus der Karte */
  hausfarben?: [string, string][];
  /** Rechteck (Süd-West, Nord-Ost), in dem alle Häuschen unter 30 m² bunte Badehütten sind (Farben erfunden) */
  badehuetten?: [x0: number, y0: number, x1: number, y1: number];
  /** Mittelmeerküste: Kalkfelsen am unbebauten Ufer, „pinien“: Wald bis ans Wasser (nach Fotos und Beschreibungen; Verteilung erfunden) */
  kueste?: 'fels' | 'pinien';
  /** Flache Kalkbänke am Ufer: Istriens Westküste fällt sanft ab, die Kreidekalke liegen fast waagerecht (Furlani u. a., Acta Carsologica 2011; EGU2017-15409; gelesen am 2026-12-27). Form geschätzt */
  uferbaenke?: true;
  /** deutsche Ostseeküste: Wasser, Seegras und Felder wie in Dänemark */
  ostsee?: true;
  /** siehe Harbor.wiesenAb */
  wiesenAb?: number;
  /** siehe Harbor.kaimauer */
  kaimauer?: [number, number, number, number][];
  /** Das unbebaute Ufer läuft flach aus: Ostsee mit Sand, Schilf und Findlingen, IJsselmeer ohne Findlinge, an der Tide Sand und Schlick (Verteilung erfunden) */
  naturufer?: true;
  /** Gelände aus dem Höhenraster weglassen: Felsen und Land sind eigens gebaut (Helgoland) */
  eben?: true;
  /** Zugangsbrücken aus bruecken.json weglassen; nur für das Skript, das sie sucht */
  ohneBruecken?: true;
  /** Durchfahrt unter 9 m: Die Wegsuche für die Belegung rechnet hier auf feinerem Raster */
  engstelle?: true;
  /** Molen an der Einfahrt als Holzbollwerk (Pfahlwand mit Bohlendeck) statt Steinschüttung, nach Fotos */
  molen?: 'holz';
  /** Molen, die ein alter Lastkahn sind: je ein Punkt darin */
  prahm?: P[];
  /** Häuser der Karte, die nur ein offenes Deck sind (je ein Punkt darin): Steg auf Höhe des Kais statt Haus */
  offenesDeck?: P[];
  /** weitere Flöße und Anleger, die in der Karte fehlen (Umrisse) */
  floss?: P[][];
  /** Stege schwimmen, obwohl der Plan keine Tide hat (nur Bild); mit `tide` gilt das ohnehin */
  schwimmstege?: true;
  /** Land (Kürzel in der Auswahl), ohne Angabe Dänemark */
  land?: string;
  /** näherer Start für die Anlege-Aufgaben, wo der Weg vom Startpunkt weit ist */
  startAufgabe?: { x: number; y: number; psiDeg: number };
  /** eigener Start für den Längsseits-Platz, wenn er in einem anderen Hafenteil liegt als die Boxen */
  startQuay?: { x: number; y: number; psiDeg: number };
  /** Muring statt Dalben: Heck zum Steg, der Bug hängt an einer Grundleine */
  liegen?: 'muring';
  /** Schwimmstege mit Auslegern (ADR 0045), sonst Dalben */
  ausleger?: true;
  /** Stadtkai mit Muringplätzen: Linie an der Wasserkante; dort liegen die Boote mit dem Heck zur Mauer. `gasse`: freier Raum davor (m), sonst 14 */
  muringkai?: { line: [number, number][]; gasse?: number }[];
  /** Kaikante (Linie an der Wasserkante) mit Boxen und Dalben davor, wie an einem Steg */
  boxkai?: { line: [number, number][]; gasse?: number }[];
  /** Stege in diesen Rechtecken ohne Boxen: Dort liegt man längsseits */
  laengs?: { x0: number; y0: number; x1: number; y1: number }[];
  /** so weit (m) reicht die Suche nach Land ringsum, wenn Liegeplätze nur im Geschützten entstehen (sonst 150) */
  schutz?: number;
  /** Bereiche (Rechtecke), in denen keine Liegeplätze entstehen: Werft, Fischerei, Leitwände der Einfahrt */
  ohnePlaetze?: { x0: number; y0: number; x1: number; y1: number }[];
  /** wie `ohnePlaetze`, aber als Vieleck: Einfahrt, Durchgänge und Stege, an denen niemand liegt */
  freihalten?: [number, number][][];
  /** Stegstücke ohne Boxen, je ein Punkt darauf: Dort liegt man höchstens längsseits */
  ohneBoxen?: [number, number][];
  /** Mittellinien der Kanäle, deren Ufer bei „knallvoll“ belegt sind (ADR 0038) */
  kanaele?: P[][];
  /** Untiefen, die das Tiefenraster nicht kennt: Mitte, Radius (m), Tiefe in der Mitte (m) */
  untiefen?: { x: number; y: number; r: number; depth: number }[];
  /** alter Stadthafen: Poller an allen bebauten Kais, nicht nur an der Lücke der Aufgabe; Zahl: so weit (m) dürfen die Häuser weg sein, sonst 45 */
  stadtkai?: boolean | number;
  /** Prototyp hinter dem Schalter „liegeplaetze“: Liegeplatz in einem Hafen, der mit anderen Einträgen dieselbe Szene teilt (hafen: Kennung des Haupteintrags) */
  liegeplatz?: { hafen: string; name: string };
  /** Ankerbucht: Ankerplätze anderer Boote (Ort des Ankers) und der freie Platz für die eigene Aufgabe mit Radius (m); erzeugt, nicht nach Vorbild */
  anker?: { lieger: P[]; platz: P; r: number; text: string };
  /** kein Liegeplatz für Sportboote: nur freies Fahren, keine Aufgabe */
  nurFrei?: true;
  /** Hinweis im Text zum freien Fahren */
  hinweis?: string;
  /** Geschosse der Häuser ohne Angabe in der Karte, von … bis (geschätzt, nur Bild); sonst nach Land */
  geschosse?: [number, number];
  /** gemessene Häuser aus 3DBAG, werden erst beim Öffnen des Hafens geladen (ADR 0029) */
  gemessen?: () => Promise<Haeuser3d>;
  /** Flaggen der Nachbarboote; mehrfach genannte kommen öfter vor */
  flaggen?: Land[];
  wahrzeichen?: Wahrzeichen[];
  dunst?: number;
  /** Schleuse und Klappbrücken (ADR 0033) */
  schleuse?: Kammer;
  klapp?: BrueckenPlan[];
  promenade?: P[][];
  gastro?: import('../../view/gastro').Gastro[];
  /** ein bestimmtes Boot in der Box, die `ort` am nächsten liegt; der Skipper erkennt es im Vorbeifahren */
  bekannt?: { boot: string; name: [string, string]; ort: [number, number] };
  abstellplatz?: import('../../view/parkplatz').Abstellplatz[];
  parkflaeche?: [number, number][][];
  /** Anteil der kleinen Häuser mit Fachwerk und dazu Schornsteine; nur in durchgesehenen Orten */
  fachwerk?: number;
  schiffe?: import('../harbor').Schiff[];
  /** Windräder in Sicht, bis rund 5 km (Standorte aus OpenStreetMap) */
  windraeder?: import('../harbor').Windrad[];
  /** Schiffe an den Kajen des Seehafens am Horizont; Kräne und Hallen dazu stehen in seehafen.json */
  seeschiffe?: import('../harbor').Seehafen['schiffe'];
  /** Kräne und Hallen gehören in seehafen.json zu diesem Hafen; sie werden auf den eigenen Nullpunkt umgerechnet, die Schiffe sind Hindernisse */
  seehafenVon?: string;
  /** gepflasterte Viertel, siehe Harbor */
  pflaster?: [number, number][][];
  /** Umriss einer breiten, gepflasterten Uferpromenade (Riva) */
  riva?: [number, number][];
  hauszeilen?: import('../harbor').Harbor['hauszeilen'];
  kuehe?: import('../harbor').Harbor['kuehe'];
  /** Hier steht eingetragener Wald hoch und dicht (siehe `Harbor.dichterWald`) */
  dichterWald?: [number, number, number, number][];
  /** moderne Häuser mit Flachdach, das die Karte nicht nennt: ein Punkt im Umriss */
  flachdach?: P[];
  /** Gastboote längs der Promenade */
  kaiboote?: true;
  /** Boote, die vor den Klappbrücken warten können */
  stau?: StauPlan[];
  /** Start unter Maschine mit geborgenen Segeln: Beginnt im Kanal oder in einer engen Rinne, dort segelt man nicht */
  motorStart?: boolean;
  /** Tide (geschätzt, ADR 0032) */
  tide?: TidePlan;
}

const KRANE_PULA: Wahrzeichen[] = ([[-60, -60, 100, 42], [150, -40, 80, 45], [160, -170, 60, 42], [-150, -230, 120, 38], [420, -720, 160, 45], [380, -830, 140, 48], [300, -890, 150, 45], [240, -900, 120, 42]] as const)
  .map(([x, y, psiDeg, h]) => ({ art: 'kran', x, y, psiDeg, h }));

/** Lemmer: von der Schleuse durch den Binnenhaven und die Zijlroede nach Westen */
const ZIJLROEDE: P[] = [[357, 20], [375, 84], [379, 95.5], [388, 112], [406, 150], [401, 205], [389.4, 235], [385, 249.5], [376.3, 275], [371, 292], [365, 311], [355, 326], [336, 343], [308, 357], [253, 379], [149, 389], [60, 392], [-60, 435], [-200, 495], [-333, 554], [-500, 600], [-660, 645]];

const haeuser = (m: { default: unknown }) => m.default as Haeuser3d;

const MEDEMBLIK = 'Das IJsselmeer hat keine Tide. Bei viel Wind staut es sich aber, dann stimmt der Wasserstand nicht; das ist hier nicht nachgebildet. Die Brücke zum Westerhaven bleibt geschlossen.';

/** Dänische Südsee: Gastboote vor allem aus Dänemark und Deutschland (Verteilung geschätzt, nur Bild) */
/** Hafen und Altstadt sind auf den Fotos asphaltiert oder gepflastert; Grenze grob geschätzt */
const FAABORG_PFLASTER: [number, number][][] = [[[55, -235], [130, -235], [195, -340], [700, -340], [770, -100], [770, 110], [620, 240], [300, 240], [225, 70], [55, 40]]];
/** Fähren an ihren Anlegern (Fährlinien in OpenStreetMap): Faaborg III nach Lyø und Avernakø, 40 × 11 m (vesselfinder.com), und die Fähre nach Søby (Maße geschätzt).
 *  Holzsegler am Kai des Yderhavn nach Fotos vom Hafen; welche dort liegen und wo, ist erfunden */
const FAABORG_SCHIFFE: NonNullable<PlanConfig['schiffe']> = [
  { art: 'faehre', x: 427.5, y: -259.5, psiDeg: 41, l: 40, b: 11, farbe: '#24458c' }, { art: 'faehre', x: 434, y: -287, psiDeg: 35.5, l: 48, b: 12, farbe: '#20242a', schlot: '#e8c21c' },
  { art: 'segler', x: 358.0, y: -194.2, psiDeg: 219.7, l: 25, b: 6, farbe: '#a3231f', masten: 2 }, { art: 'segler', x: 331.6, y: -215.7, psiDeg: 219.7, l: 30, b: 6.6, farbe: '#1e2226', masten: 3 }, { art: 'segler', x: 307.5, y: -236.7, psiDeg: 39.7, l: 19, b: 5.2, farbe: '#2c5a86', masten: 1 },
];

/** Faaborg nach Fotos (visitdenmark.com, commons.wikimedia.org, gesehen 2026-12-27): dunkle Holzschuppen auf der Hafenzunge, Det Hvide Pakhus, Slagteriet mit
 *  Holzverschalung, gelbe Häuserzeile am alten Becken. Lage aus OpenStreetMap, Zuordnung und Höhen geschätzt */
const FAABORG_HAUS: NonNullable<PlanConfig['einzelhaus']> = [
  { x: 401, y: -140, wand: '#f1eee6', dach: '#a8432f', h: 8.5 }, { x: 240, y: 21, wand: '#e6c77f', dach: '#b4532f', h: 8 }, { x: 82, y: 92, r: 12, wand: '#7a3f2c', dach: '#55585a', h: 8.5 },
  { x: 297, y: -132, wand: '#6e2a22', dach: '#3f4244', h: 4.2 }, { x: 335, y: -139, wand: '#8d2f26', dach: '#3f4244', h: 3.8 },
  ...([[363, -143], [384, -159], [380, -120], [387, -115], [467, -155], [499, -159], [414, -190], [340, -256], [348, -230]] as const).map(([x, y]) => ({ x, y, r: 6, wand: '#2c2724', dach: '#4a4b4d', h: 6 })),
];

/** Plattbodenschiffe der Charterflotte („bruine vloot“) im Buitenhaven vor dem Drommedaris. Größen nach Klippern mit Heimathafen Enkhuizen: 36,60 × 6,05 m (Verkaufsanzeige),
 *  25,42 × 5,03 m („Nooit Volmaeckt“, hollandsail.nl; gelesen 2026-12-28). Welche Schiffe wo liegen, Farben und Zahl sind erfunden */
const ENKHUIZEN_SCHIFFE: NonNullable<PlanConfig['schiffe']> = [
  { art: 'segler', form: 'plattboden', x: -640.2, y: -323.3, psiDeg: 158.2, l: 36.6, b: 6, farbe: '#1d2b45', masten: 2, mast: '#7a3b28', flagge: 'NL' },
  { art: 'segler', form: 'plattboden', x: -637.9, y: -317.4, psiDeg: 338.2, l: 26, b: 5.2, farbe: '#5a2622', masten: 1, mast: '#d9cdb0', flagge: 'NL' },
  { art: 'segler', form: 'plattboden', x: -607.9, y: -336.8, psiDeg: 338.2, l: 25.4, b: 5, farbe: '#23262a', masten: 2, mast: '#d9cdb0', flagge: 'NL' },
  { art: 'segler', form: 'plattboden', x: -578.4, y: -348.3, psiDeg: 158.2, l: 30, b: 5.6, farbe: '#2d4a38', masten: 2, mast: '#8d4a35', flagge: 'NL' },
  { art: 'segler', form: 'plattboden', x: -576.1, y: -342.6, psiDeg: 338.2, l: 26, b: 5.2, farbe: '#1f5a6e', masten: 1, mast: '#2c2f33', flagge: 'NL' },
  { art: 'segler', form: 'plattboden', x: -549.7, y: -360, psiDeg: 338.2, l: 24, b: 5.2, farbe: '#5a2622', masten: 1, mast: '#2c2f33', flagge: 'NL' },
  { art: 'segler', form: 'plattboden', x: -521.8, y: -371, psiDeg: 158.2, l: 28, b: 5.6, farbe: '#e6e2d4', masten: 2, mast: '#7a3b28', flagge: 'NL' },
  { art: 'segler', form: 'plattboden', x: -481, y: -321.6, psiDeg: 170.5, l: 30, b: 5.8, farbe: '#e6e2d4', masten: 2, mast: '#7a3b28', flagge: 'NL' },
  { art: 'segler', form: 'plattboden', x: -444.5, y: -327.5, psiDeg: 170.5, l: 26, b: 5.4, farbe: '#1f5a6e', masten: 1, mast: '#d9cdb0', flagge: 'NL' },
];

/** Hoorn: Plattbodenschiffe der Charterflotte am Steg vor der Visserseiland-Seite und im Binnenhaven an der Oude Doelenkade; Lage, Zahl, Farben erfunden, Größen wie in Enkhuizen */
/** Bonifaciuskerk: Lage aus OpenStreetMap, Gesamthöhe rund 63 m nach Verzeichnissen, Aufteilung geschätzt.
 *  Kasteel Radboud nach Fotos (commons.wikimedia.org „Kasteel Radboud1 Medemblik“, gesehen 2026-12-31): runder Eckturm aus Backstein mit Zinnen und spitzem Schieferhelm,
 *  viereckiger Turm oben aus hellerem Stein mit Schieferpyramide. Lage und Durchmesser aus dem Umriss in OpenStreetMap, Höhen geschätzt; das Haus dazwischen bleibt aus 3DBAG */
const MEDEMBLIK_BAUTEN: Wahrzeichen[] = [
  { art: 'kirchturm', x: -649.5, y: 116, psiDeg: 8, b: 8, h: 42, helm: 21, dach: '#4b5058', wand: '#8a5a45', laterne: true },
  { art: 'wehrturm', x: -2, y: 24.3, psiDeg: 0, b: 9.4, h: 12, ecken: 12, helm: { h: 9, dach: '#5d646b', wand: '#9a5a45' } },
  { art: 'kirchturm', x: -12.4, y: 40.9, psiDeg: 29, b: 4.5, h: 14, helm: 7, dach: '#5d646b', wand: '#a89a80' },
];

/** Zierikzee nach Fotos (commons.wikimedia.org „The modern harbour of Zierikzee with lots of sailingships“, „Zicht op de Zuidhavenpoort vanuit de Oude Haven“,
 *  gesehen 2026-12-31): In der Nieuwe Haven liegen Zweimaster der Braunen Flotte am Schwimmsteg, dahinter blaue Kutter (ZZ); in der Oude Haven, dem Museumshafen,
 *  kleine Plattbodenschiffe vor der Zuidhavenpoort. Plätze an den Stegen aus OpenStreetMap, Zahl, Maße und Farben geschätzt */
const ZIERIKZEE_SCHIFFE: NonNullable<PlanConfig['schiffe']> = [
  { art: 'segler', form: 'plattboden', x: 676, y: 578, psiDeg: 2.4, l: 28, b: 5.8, farbe: '#23262a', masten: 2, mast: '#8d4a35', flagge: 'NL' },
  { art: 'segler', form: 'plattboden', x: 706, y: 579.3, psiDeg: 182.4, l: 26, b: 5.6, farbe: '#e6e2d4', masten: 2, mast: '#7a3b28', flagge: 'NL' },
  { art: 'segler', form: 'plattboden', x: 735, y: 580.6, psiDeg: 2.4, l: 25, b: 5.4, farbe: '#1d2b45', masten: 2, mast: '#d9cdb0', flagge: 'NL' },
  { art: 'dampfer', form: 'kutter', x: 784, y: 583, psiDeg: 185.5, l: 24, b: 6.5, farbe: '#1f4f9a', flagge: 'NL' },
  { art: 'segler', form: 'plattboden', x: 852.3, y: 594.6, psiDeg: 23.8, l: 15, b: 4.2, farbe: '#5a3a26', masten: 1, mast: '#7a3b28', flagge: 'NL' },
];

const HOORN_SCHIFFE: NonNullable<PlanConfig['schiffe']> = [
  { art: 'segler', form: 'plattboden', x: 86.2, y: -272, psiDeg: 268, l: 28, b: 5.6, farbe: '#1d2b45', masten: 2, mast: '#7a3b28', flagge: 'NL' },
  { art: 'segler', form: 'plattboden', x: 92.2, y: -271, psiDeg: 268, l: 24, b: 5.2, farbe: '#5a2622', masten: 1, mast: '#d9cdb0', flagge: 'NL' },
  { art: 'segler', form: 'plattboden', x: 112.7, y: 190.7, psiDeg: 232, l: 25, b: 5.2, farbe: '#2d4a38', masten: 1, mast: '#7a3b28', flagge: 'NL' },
  { art: 'segler', form: 'plattboden', x: 131.4, y: 214.8, psiDeg: 232, l: 24, b: 5, farbe: '#23262a', masten: 2, mast: '#8d4a35', flagge: 'NL' },
  { art: 'segler', form: 'plattboden', x: 150.3, y: 241.2, psiDeg: 226.6, l: 27, b: 5.4, farbe: '#e6e2d4', masten: 2, mast: '#d9cdb0', flagge: 'NL' },
];

/** Autofähre von Doeksen im Fährbett am Willem Barentszkade: Katamaran „Willem Barentsz“ (2020), 70,65 × 17 m (bairdmaritime.com, gelesen 2026-12-28). Anleger aus OpenStreetMap, Farben geschätzt */
const TERSCHELLING_SCHIFFE: NonNullable<PlanConfig['schiffe']> = [
  { art: 'faehre', form: 'katamaran', x: -102.6, y: -151.3, psiDeg: 235.7, l: 70.6, b: 17, farbe: '#20407c', schlot: '#c8352c' },
];

/** „Frisia III“ (2015) der Reederei Norden-Frisia, 74,35 × 13,40 m (Wikipedia, Liste der Fähren der Ostfriesischen Inseln), an Brücke 1 (OpenStreetMap). Weiß, Mast ocker,
 *  Schornsteine mit schwarzen, roten und blauen Ringen nach Fotos (Wikimedia Commons, gesehen 2026-12-28) */
const NORDERNEY_SCHIFFE: NonNullable<PlanConfig['schiffe']> = [
  { art: 'faehre', x: -74, y: -411.9, psiDeg: 171.3, l: 74.3, b: 13.4, farbe: '#eef0ef', schlot: '#eef0ef', mast: '#d08a2c', ringe: ['#1c1f22', '#c8352c', '#2a5aa0'] },
];

/** Personenkatamaran nach Split wie „Judita“ (Jadrolinija), 41,57 × 11 m (Wikipedia, gelesen 2026-12-28), am Anleger vorn an der Riva (OpenStreetMap); Farben geschätzt */
/** Orte um Dubrovnik nach Fotos vom Wasser (Quellen je Hafen): grauer Bruchstein und weißer bis cremefarbener Putz unter orangen Ziegeln. Anteile abgeschätzt, Zuordnung erfunden */
const STEIN_DUBROVNIK: [string, string][] = [['#cbc2ae', '#c8643a'], ['#eeeae1', '#d0703f'], ['#bcb29e', '#b85f3c'], ['#ddd5c3', '#c8643a'], ['#f2efe8', '#b85f3c'], ['#d2c8b2', '#d0703f'], ['#c3b9a5', '#a9583c'], ['#e6dfcf', '#c8643a']];
const HVAR_SCHIFFE: NonNullable<PlanConfig['schiffe']> = [
  { art: 'faehre', form: 'katamaran', x: 117.4, y: -42, psiDeg: 88.5, l: 41.6, b: 11, farbe: '#eef1f2', schlot: '#24458c' },
];

/** Personenkatamaran nach Rijeka und Novalja (Jadrolinija) am Anleger vor der Spitze der Altstadt (OpenStreetMap); Maße wie „Judita“ und „Novalja“, 41,6 × 11 m (Wikipedia, gelesen 2026-12-28), Farben geschätzt */
const RAB_SCHIFFE: NonNullable<PlanConfig['schiffe']> = [
  { art: 'faehre', form: 'katamaran', x: 93.5, y: -76, psiDeg: 109.8, l: 41.6, b: 11, farbe: '#eef1f2', schlot: '#24458c' },
];

/** Fähre nach Svendborg am Anleger (OpenStreetMap): „Ærøskøbing“ (1999), rund 50 × 13 m (maritimeoptima.com, gelesen 2026-12-28); Farben geschätzt */
const AEROESKOEBING_SCHIFFE: NonNullable<PlanConfig['schiffe']> = [
  { art: 'faehre', x: 27.8, y: -55.4, psiDeg: 36, l: 49.9, b: 13, farbe: '#f2f2ee', schlot: '#24458c' },
];

/** Marstal: „Bonavista“, Schoner von Ludvig Johansen, Marstal 1914 (natmus.dk), schwarz mit heller Reling und Plattgatt (Wikimedia Commons, gesehen 2026-12-28), am Stadtkai
 *  (Lage aus dem früheren Stand übernommen, im Kartenauszug von OpenStreetMap nicht belegt). Länge und Breite sind nirgends veröffentlicht gefunden: geschätzt nach rund 92 BRT (Erinnerungsschrift bei marmus.dk); drei Masten angenommen.
 *  Dazu die Fähre nach Rudkøbing in ihrem Bett (Maße und Farbe geschätzt) */
const MARSTAL_SCHIFFE: NonNullable<PlanConfig['schiffe']> = [
  { art: 'segler', x: -427.1, y: 478.7, psiDeg: 96.2, l: 27, b: 6.8, farbe: '#1e2226', masten: 3 },
  { art: 'faehre', x: -499.8, y: 897.4, psiDeg: 38.7, l: 40, b: 10, farbe: '#f2f2ee' },
];
/** Marstal: Det Røde Pakhus und Motorfabrikken, Lage aus OpenStreetMap, Farbe nach Namen bzw. Gesamteindruck, Höhen geschätzt */
const MARSTAL_HAUS: NonNullable<PlanConfig['einzelhaus']> = [{ x: -511, y: 772, r: 12, wand: '#9c3b2e', dach: '#4a4b4d', h: 9 }, { x: -505, y: 529, r: 10, wand: '#a8523c', dach: '#8f4a3a', h: 8 },
  // Große Halle der Werft an der Einfahrt (Ebbes Bådebyggeri): beige Wellblechwände, dunkelgrünes Dach, Tor zum Wasser, nach Foto vom Boot
  // (commons.wikimedia.org, Marstal_Hafen_052.JPG, gesehen 2026-12-31); Umriss aus OpenStreetMap, Höhe geschätzt
  { x: -575, y: 986, r: 6, halle: true, wand: '#c8b27c', dach: '#4f5b50', h: 12 }];

/** Svendborg: alte Frachtsegler an der Sejlskibsbro und an der Werftinsel, Ærø-Fähre (knapp 50 m, ing.dk), Inselfähre und Ausflugsschiff „Helge“ an ihren
 *  Anlegern. Anleger aus OpenStreetMap; welche Segler dort liegen, wechselt: Zahl, Maße und Farben erfunden */
const SVENDBORG_SCHIFFE: NonNullable<PlanConfig['schiffe']> = [
  { art: 'segler', x: 207, y: 441.8, psiDeg: 103.7, l: 26, b: 6.2, farbe: '#1e2226', masten: 2 }, { art: 'segler', x: 215.5, y: 406.8, psiDeg: 103.7, l: 24, b: 6, farbe: '#7a2620', masten: 2 },
  { art: 'segler', x: 194, y: 439, psiDeg: 103.7, l: 20, b: 5.4, farbe: '#e9e4d6', masten: 1 }, { art: 'segler', x: 202.1, y: 403.9, psiDeg: 283.7, l: 23, b: 5.8, farbe: '#274a3a', masten: 2 },
  { art: 'segler', x: 278.1, y: 725.1, psiDeg: 57.6, l: 20, b: 5.4, farbe: '#2c5a86', masten: 1 }, { art: 'segler', x: 310.3, y: 599, psiDeg: 104.4, l: 34, b: 7.4, farbe: '#e9e4d6', masten: 3 },
  { art: 'faehre', x: 235.6, y: 491.7, psiDeg: 130, l: 48, b: 12, farbe: '#f2f2ee' }, { art: 'faehre', x: 225.8, y: 657.2, psiDeg: 105.9, l: 30, b: 8, farbe: '#24458c' },
  // Ring-Andersen: alte Segelschiffe an der Werft; am Nordkai liegt meist etwas zur Reparatur (Art und Farben erfunden)
  { art: 'segler', x: 376.5, y: 822.4, psiDeg: 60, l: 26, b: 6.2, farbe: '#20262c', masten: 2 }, { art: 'segler', x: 313.8, y: 789.4, psiDeg: 143, l: 24, b: 5.8, farbe: '#efe9dc', masten: 1 },
  { art: 'dampfer', x: 212.8, y: 732.5, psiDeg: 137, l: 22, b: 5, farbe: '#f2f2ee' },
];
/** Svendborg: An der Sejlskibsbro und neben dem Segler an der Werft liegen die alten Schiffe, dort keine Yachten */
const SVENDBORG_KAI: NonNullable<PlanConfig['ohnePlaetze']> = [{ x0: 176, y0: 365, x1: 232, y1: 470 }, { x0: 262, y0: 705, x1: 294, y1: 745 }];
/** Svendborg: Det Gule Pakhus (Kornspeicher), Lage aus OpenStreetMap, Farbe nach dem Namen, Höhe geschätzt */
/** Langballigau, Ostseite: Häuser und Tische nach dem Luftbild des Landes von 2024 und Fotos von 2003 und 2017 (Herkunft in docs/data.md); Höhen geschätzt, Aufschriften erfunden bis auf den Odinfischer (Lage nach OpenStreetMap) */
const LANGBALLIGAU_HAUS: NonNullable<PlanConfig['einzelhaus']> = [
  // Gasthaus am Hafen: langes Haus mit Ostflügel; der Glasvorbau davor steht bei den Tischen
  { x: 93, y: -21, wand: '#a8674c', dach: '#7a4636', h: 4, teile: [[[86.5, -7.3], [95.2, -5.2], [100, -32], [91.3, -33.8]], [[97.6, -16.6], [108.8, -14.2], [111, -24.2], [98.9, -26.9]]] },
  { x: 86, y: -21, wand: '#a8674c', dach: '#7a4636', h: 3, teile: [] },
  // Budenzeile: niedrige Anbauten aus mehreren Jahrzehnten
  { x: 89, y: 26, wand: '#a06a50', dach: '#4b4d4f', h: 3.5, teile: [[[80.9, 43.7], [91.3, 45.8], [93.5, 33], [82.2, 30.6]], [[82.2, 30.6], [92.3, 32.7], [95.4, 15], [85, 12.7]], [[92.3, 40.2], [105.3, 42.5], [109, 21], [95.8, 18.6]], [[84.6, 12.7], [93.5, 14.5], [95.5, 1.6], [86.6, 0]], [[93.5, 14.5], [101.5, 16.2], [104.8, 3.3], [95.5, 1.6]]] },
  // Kiosk an der Ecke: Backstein mit braunem Walmdach
  { x: 52, y: -60, wand: '#a5684a', dach: '#6b4033', h: 5.6, zelt: true },
  { x: 82, y: -59, wand: '#b98468', dach: '#a5543c', h: 3.4 },
  { x: 125, y: -15, wand: '#f1e6d0', dach: '#6d7072', h: 3.2 }, { x: 118, y: -28, wand: '#b5382e', dach: '#f0ece2', h: 2.6 }, { x: 85, y: 53, wand: '#8f7352', dach: '#9aa0a2', h: 2.4 },
];
const LANGBALLIGAU_GASTRO: NonNullable<PlanConfig['gastro']> = [
  // an der Kaje: im Süden doppelreihig, davor eine Reihe, im Norden kleine Gruppen vor den Buden
  { art: 'tische', x: 77.2, y: -32, n: 4, a: [0, 2.6], m: 2, b: [2.3, 0], platte: '#a4502f', baenke: true, gaeste: 0.55 },
  { art: 'tische', x: 78.6, y: -20, n: 7, a: [0, 2.4], platte: '#a4502f', baenke: true, gaeste: 0.4 },
  { art: 'tische', x: 80, y: 28, n: 9, a: [0.52, -3], platte: '#c9b08a', schirme: 2, schirm: '#efe6cf', gaeste: 0.6 },
  { art: 'tische', x: 86.3, y: -25.6, n: 4, a: [0.75, -2.55], m: 2, b: [2.3, 0.5], platte: '#8f3f2e', schirme: 3, schirm: '#8f2f2a', gaeste: 0.6 },
  { art: 'glas', pts: [[82.8, -8], [86.4, -7.4], [89.2, -23], [84, -24]], h: 3 },
  { art: 'windschutz', line: [[84, -24.2], [88.7, -36.6], [91.6, -36]] },
  { art: 'front', p: [82.3, 29.6], q: [83.3, 23.6], text: 'Fischbrötchen', farbe: '#2c5b86' },
  { art: 'front', p: [83.6, 22.2], q: [84.6, 16.2], text: 'Odinfischer', farbe: '#a8392f' },
  { art: 'front', p: [84.9, 11.6], q: [86.3, 2], text: 'Hafenladen', farbe: '#3f7a5a' },
  { art: 'schlange', x: 81.3, y: 25.5, n: 4, a: [-0.75, -0.1] },
  { art: 'lichterkette', line: [[80.9, -4], [80.9, -13], [80.9, -22], [81.2, -33]] }, { art: 'lichterkette', line: [[78.4, 29], [79.8, 20], [81.4, 11], [82.9, 2]] },
  // Eiscafé mit Garten, Hotdog-Bude am Weg
  { art: 'tische', x: 112.5, y: -13.5, n: 3, a: [2.6, 0.6], m: 3, b: [0.6, -2.9], platte: '#f0ede4', schirme: 2, schirm: '#e9b9a5', gaeste: 0.45 },
  { art: 'tische', x: 114.5, y: -32, n: 4, a: [2.4, 0.6], platte: '#f3f1ea', gaeste: 0.4 },
  { art: 'strandkoerbe', dreh: 100, orte: [[98, 57], [106, 57], [111, 59], [114, 58.6], [117, 57.4], [120, 56], [132.5, 53], [126, 48]] },
];
// Reihen und Richtungen nach dem Luftbild DOP20, © GeoBasis-DE/LVermGeo SH/CC BY 4.0, gelesen 2026-12-29: gezählt und auf rund 1 m abgelesen, welche Plätze frei sind, ist gewürfelt
const FLENSBURG_PARK: NonNullable<PlanConfig['abstellplatz']> = [
  // großer Platz am Hafermarkt hinter dem Ostufer, schräg in Doppelreihen
  { art: 'autos', x: 132.8, y: -428.5, n: 27, a: [0.49, -3.06], dreh: -30, frei: 0.15 }, { art: 'autos', x: 137.5, y: -428, n: 27, a: [0.49, -3.06], dreh: -30, frei: 0.12 },
  { art: 'autos', x: 145.6, y: -429, n: 26, a: [0.56, -3.1], dreh: 30, frei: 0.1 }, { art: 'autos', x: 152, y: -433.4, n: 24, a: [0.54, -3.1], dreh: -20, frei: 0.12 },
  { art: 'autos', x: 127.5, y: -450, n: 14, a: [0.5, -3.1], dreh: -50, frei: 0.15 }, { art: 'autos', x: 145.5, y: -363.5, n: 5, a: [0.3, -4.6], dreh: -35, frei: 0.1 },
  { art: 'autos', x: 133.7, y: -222, n: 14, a: [0, -3.3], dreh: 0, frei: 0.2 }, { art: 'autos', x: 138, y: 21, n: 5, a: [-0.6, -3.4], dreh: 0 },
];
/** Wunsch des Eigners (2026-12-29): am Steg C am Ostufer. Welcher Steg C heißt, steht weder in OpenStreetMap noch in den gefundenen Hafenplänen; angenommen ist der dritte von der Hafenspitze aus */
const LILLE_SVEA: PlanConfig['bekannt'] = { boot: 'fellowship28', name: ['Lille Svea', 'Flensburg'], ort: [58, -252] };
const FLENSBURG_FLAECHE: PlanConfig['parkflaeche'] = [[[124, -425], [163, -425], [174, -520], [136, -520]], [[130, -218], [139, -218], [139, -270], [130, -270]], [[140, -358], [151, -358], [151, -386], [142, -386]]];
const FLENSBURG_FLOSS: PlanConfig['floss'] = [[[-149.5, 252], [-122, 265], [-118, 254], [-145, 242.5]], [[-154.5, 206], [-151, 206], [-148.5, 243], [-152, 243]], [[-150, 241], [-143.5, 241], [-143.5, 244], [-150, 244]]];
const GELTING_FLAECHE: PlanConfig['parkflaeche'] = [[[-265, -293], [-125, -336], [-138, -382], [-272, -342]]];
const QUELLENTAL_FLAECHE: PlanConfig['parkflaeche'] = [[[-139, -50], [-121, -38], [-100, -90], [-115, -97]], [[-85, -115], [-78, -110], [-50, -142], [-60, -150]], [[155, -78], [163, -78], [183, -105], [188, -150], [169, -152], [173, -215], [160, -215], [152, -110]]];
const FLENSBURG_GASTRO: NonNullable<PlanConfig['gastro']> = [
  // Terrasse auf dem Wasser: Tische ringsum, in der Mitte vier rote Zeltdächer
  ...([[65.7, -422.5], [71, -423.6], [64.6, -427.7], [69.9, -428.8]] as const).map(([x, y]) => ({ art: 'zeltdach' as const, x: x + 0.3, y: y + 2.4, b: 5.2, dreh: -11, farbe: '#d6574c' })),
  { art: 'tische', x: 63.4, y: -415.2, n: 6, a: [2.3, -0.45], platte: '#f3f1ea', gaeste: 0.5 }, { art: 'tische', x: 60.6, y: -427.6, n: 6, a: [2.35, -0.47], platte: '#f3f1ea', gaeste: 0.45 },
  { art: 'tische', x: 61.9, y: -417.8, n: 4, a: [-0.45, -2.4], platte: '#f3f1ea', gaeste: 0.55 }, { art: 'tische', x: 75.3, y: -419, n: 4, a: [-0.5, -2.6], platte: '#f3f1ea', gaeste: 0.5 },
  // Tische vor dem Kiosk am Ostufer und vor dem roten Zelt südlich davon
  { art: 'tische', x: 98.6, y: -365, n: 3, a: [-0.3, -2.4], m: 2, b: [2.5, 0], platte: '#c99a5e', baenke: true, gaeste: 0.6 }, { art: 'tische', x: 97.7, y: -374.5, n: 5, a: [-0.25, -2.4], m: 2, b: [2.6, 0], platte: '#a9743f', baenke: true, schirme: 3, schirm: '#efe6cf', gaeste: 0.5 },
  { art: 'tische', x: 86.6, y: -428, n: 5, a: [0, -2.7], platte: '#f0ede4', gaeste: 0.5 }, { art: 'lichterkette', line: [[96.4, -363], [96, -374], [95.4, -385]] },
];
const GELTING_PARK: NonNullable<PlanConfig['abstellplatz']> = [
  { art: 'autos', x: -261, y: -300, n: 8, a: [-0.5, -2.5], dreh: -10, frei: 0.1 }, { art: 'autos', x: -250, y: -304, n: 2, a: [-1.5, -7], dreh: 80 },
  { art: 'autos', x: -148, y: -335, n: 6, a: [-0.7, -2.9], dreh: -20 }, { art: 'autos', x: -141.2, y: -334, n: 5, a: [-0.9, -3], dreh: -20, frei: 0.1 }, { art: 'autos', x: -132.8, y: -347.5, n: 7, a: [-0.95, -2.8], dreh: -17 },
  { art: 'boote', x: -244.6, y: -303, n: 5, a: [4.3, -1.25], dreh: 70 }, { art: 'boote', x: -218.5, y: -310.6, n: 3, a: [5.2, -2.1], dreh: 70 }, { art: 'boote', x: -199, y: -318.7, n: 2, a: [5.2, -1.5], dreh: 70 }, { art: 'boote', x: -185.4, y: -324.6, n: 2, a: [5, -1.2], dreh: 70 },
  { art: 'boote', x: -240.6, y: -345.6, n: 3, a: [4, -1.6], dreh: -110 }, { art: 'boote', x: -209.8, y: -356.5, n: 11, a: [4.62, -1.7], dreh: -110, frei: 0.08 },
  { art: 'bootskran', x: -72.5, y: -317, dreh: -77 },
];
const BOCKHOLMWIK_PARK: NonNullable<PlanConfig['abstellplatz']> = [
  // am Waldrand und an der Straße, Boote hinter der Halle
  { art: 'autos', x: -53, y: -179.5, n: 9, a: [3.4, 0.9], dreh: 75, frei: 0.15 }, { art: 'autos', x: 6.5, y: -165, n: 4, a: [3.6, 1.7], dreh: 65, frei: 0.2 }, { art: 'autos', x: -163, y: -174, n: 2, a: [16, 0.2], dreh: 88 },
  { art: 'boote', x: -83, y: -271.5, n: 3, a: [7, -6.4], dreh: 112 }, { art: 'boote', x: -59, y: -278, n: 1, a: [0, 0], dreh: 115 },
];
const BOCKHOLMWIK_FLAECHE: PlanConfig['parkflaeche'] = [[[-200, -171], [-140, -171], [-116, -168], [-60, -166], [-20, -159], [28, -148], [28, -153], [5, -168], [-20, -177], [-52, -184], [-58, -171.5], [-118, -178], [-200, -181]], [[-95, -238], [-64, -238], [-52, -272], [-60, -290], [-74, -290], [-92, -255]]];
const QUELLENTAL_PARK: NonNullable<PlanConfig['abstellplatz']> = [
  // am Waldrand im Westen und an der Bootshalle im Osten
  { art: 'autos', x: -123, y: -44, n: 2, a: [2.6, -3.4], dreh: -30 }, { art: 'autos', x: -112, y: -62, n: 2, a: [6.5, -13], dreh: -30 }, { art: 'autos', x: -139, y: -61, n: 2, a: [11, -6], dreh: 0 },
  { art: 'autos', x: -80, y: -115, n: 6, a: [4.7, -5.5], dreh: 35, frei: 0.1 }, { art: 'autos', x: 172.3, y: -181, n: 5, a: [0.4, -2.9], dreh: 0 },
];
const QUELLENTAL_GASTRO: NonNullable<PlanConfig['gastro']> = [
  // Terrasse um das Lokal, zum Wasser hin
  { art: 'tische', x: 123.5, y: -138, n: 8, a: [1.1, -2.4], platte: '#8a8f92', gaeste: 0.45 }, { art: 'tische', x: 126.5, y: -135, n: 7, a: [2.7, 1.1], platte: '#8a8f92', gaeste: 0.55 },
];
const SVENDBORG_HAUS: NonNullable<PlanConfig['einzelhaus']> = [
  { x: 153, y: 491, r: 12, wand: '#e2b64c', dach: '#a8432f', h: 13 },
  // Hafenfront vom Sund aus nach Fotos (Wikimedia Commons, Svendborg_Hafen_vom_Wasser_02–04, 2015; Drohnenbild auf svendborghavn.dk, gesehen 2026-12-31): gelbe Speicher
  // mit roten Dächern hinter den alten Seglern, links davon die rote Halle des Bootshändlers. Welcher Umriss aus OpenStreetMap welches Haus ist, geschätzt; Höhen geschätzt
  { x: 170, y: 535, r: 30, wand: '#e6c766', dach: '#a8432f', h: 11 }, { x: 129, y: 394, r: 8, wand: '#e3c46a', dach: '#a8432f', h: 8 }, { x: 101, y: 430, r: 8, wand: '#e3c46a', dach: '#a8432f', h: 8 },
  { x: 145, y: 354, r: 10, halle: true, wand: '#9a3b2e', dach: '#5a5c5e', h: 7 },
  // Frederiksø: roter Backstein der alten Werft und die hellblaue Halle nach Fotos von 2010 (Wikimedia Commons, gesehen 2026-12-28), übrige Farben angenommen, Höhen geschätzt
  { x: 375, y: 590, wand: '#8f4030', dach: '#5a5c5e', h: 11 }, { x: 370, y: 624, r: 16, wand: '#8f4030', dach: '#5a5c5e', h: 9 }, { x: 375, y: 550, wand: '#8f4030', dach: '#6b4033', h: 8 },
  { x: 449, y: 660, halle: true, wand: '#79b4cc', dach: '#c3c8ca', h: 9 },
  // Nordkai: Lagerhäuser und Futtermittelwerk nach Fotos (Wikimedia Commons, 2024), Höhen geschätzt; die Silos stehen bei den Bauten
  { x: 588, y: 900, halle: true, wand: '#8f5040', dach: '#6a6c6e', h: 11 }, { x: 493, y: 935, halle: true, wand: '#cfc8b6', dach: '#7a7d7e', h: 9 }, { x: 497, y: 965, halle: true, wand: '#8f5040', dach: '#6a6c6e', h: 9 }, { x: 413, y: 925, r: 30, wand: '#8f5040', dach: '#5a5c5e', h: 6 },
  { x: 375, y: 768, wand: '#7c3b2c', dach: '#4a4c4e', h: 7 }, { x: 400, y: 712, wand: '#8f4030', dach: '#4a4c4e', h: 6 }, { x: 375, y: 692, wand: '#efe9dc', dach: '#8a4634', h: 6 },
];
/** Svendborg: Werftinsel, Fährkai und die Kais am Nordre Havn sind asphaltiert oder gepflastert (Luftbild im Hafenplan „Sommer 2021“); Grenze grob geschätzt */
const SVENDBORG_PFLASTER: NonNullable<PlanConfig['pflaster']> = [
  [[255, 700], [262, 676], [302, 664], [340, 513], [350, 480], [420, 560], [441, 588], [491, 648], [535, 653], [601, 597], [645, 663], [640, 676], [395, 841], [360, 778], [349, 754], [307, 762]],
  [[191, 926], [220, 1037], [383, 960], [380, 950], [408, 885], [420, 885], [431, 932], [631, 824], [655, 862], [440, 1000], [230, 1088], [180, 1040], [120, 930], [135, 760], [140, 600], [148, 456], [200, 460], [190, 521], [266, 500], [212, 689], [239, 688], [191, 748], [174, 928]],
];
/** Svendborg: Kirchen (Lage aus OpenStreetMap, Höhen angenommen) und die drei Schwimmdocks auf Frederiksø. Lage nach dem Hafenplan „Sommer 2021“ von Svendborg Havn, Längen und Breiten der beiden
 *  großen nach dem Lageplan der Werft Petersen & Sørensen (Trafikstyrelsen, beide gelesen 2026-12-28), Farben nach Fotos von 2010; das kleine gehört zur Holzschiffwerft Ring-Andersen. Höhen und Kräne geschätzt */
const SVENDBORG_BAUTEN: Wahrzeichen[] = [
  { art: 'kirchturm', x: -136.5, y: 620.5, psiDeg: -10, b: 10, h: 24, helm: 12, dach: '#6f9c86', wand: '#9a4a38', laterne: true }, { art: 'kirchturm', x: -118, y: 808.5, psiDeg: -4, b: 9, h: 24, helm: 16, dach: '#6f9c86', wand: '#9a4a38' },
  // Lange Halle am Nordkai der Insel (Gnisten & Thurøbund): unten weiß und schwarz, oben Backstein, Lichtkuppeln; dahinter die blaue Halle mit dem Schild. Umrisse aus OpenStreetMap,
  // Aussehen nach einem Foto von 2024 und einem Panorama (Wikimedia Commons, gesehen 2026-12-28), Höhen und Teilung geschätzt
  { art: 'werft', x: 525.5, y: 700, psiDeg: -34, teile: [
    { r: [-86.3, -12, 34, 10.7], h: 7.2, wand: '#8d4a38', dach: '#4b4e50', kuppeln: 22, schau: 'v+', felder: [[0,8,0,3.4,'#e4e0d6'],[8,16,0,3.4,'#1f2224'],[16,24,0,3.4,'#e4e0d6'],[24,32,0,3.4,'#1f2224'],[32,40,0,3.4,'#e4e0d6'],[40,48,0,3.4,'#1f2224'],[48,56,0,3.4,'#e4e0d6'],[56,64,0,3.4,'#1f2224'],[64,72,0,3.4,'#e4e0d6'],[72,80,0,3.4,'#1f2224'],[80,88,0,3.4,'#e4e0d6'],[88,96,0,3.4,'#1f2224'],[96,104,0,3.4,'#e4e0d6'],[104,112,0,3.4,'#1f2224'],[112,120,0,3.4,'#e4e0d6']], fenster: [[4, 8, 15, 4.4], [4, 8, 15, 1]] },
    { r: [34, -12.2, 87.4, 10.7], h: 8.2, wand: '#7da4b4', dach: '#5b6265', schau: 'v+', tor: [30, 38, 5.5], fenster: [[4, 7, 3, 1.2]], felder: [[0, 53.4, 7.4, 8.2, '#dfe4e6']] },
    { r: [-56.9, -42, -10, -19.6], h: 12.6, wand: '#6590a4', dach: '#6d767a', giebel: 1, schau: 'v+', schrift: [{ text: 'Gnisten & Thurøbund', mitte: 11, z: 10, breit: 16, hoch: 3.4, farbe: '#e8e6dc', grund: '#16242f' }] },
    { r: [-10, -35.5, -3.6, -19.6], h: 7, wand: '#6590a4', dach: '#6d767a' },
  ] },
  // Silos am Nordkai: weißes dlg-Silo, Backsteinturm des Futtermittelwerks mit grauem Anbau, Betonsilo im Osten. Lage nach Hafenplan und Blickrichtung im Panorama auf etwa 10 m, Höhen geschätzt
  { art: 'werft', x: 583, y: 900, psiDeg: -32, teile: [
    { r: [-10, -9, 12, 9], h: 34, wand: '#93584a', dach: '#5a5c5e', schau: 'v-', streifen: { n: 5, breit: 0.7, unten: 4, oben: 31 } }, { r: [-27, -7, -10, 9], h: 25, wand: '#a9b0b0', dach: '#7d8486' }, { r: [2, -4, 8, 4], h: 38, wand: '#a9b0b0', dach: '#7d8486' },
    { r: [-92, -30, -80, -12], h: 29, wand: '#ddd8c8', dach: '#9a9a92' }, { r: [-80, -30, -68, -14], h: 38, wand: '#e4dfcf', dach: '#9a9a92', schau: 'v-', fenster: [[9.5, 4, 1, 30], [9.5, 4, 1, 24], [9.5, 4, 1, 18], [9.5, 4, 1, 12]], schrift: [{ text: 'dlg', mitte: 5, z: 34, breit: 6, hoch: 3.4, farbe: '#1f7a55' }] },
    { r: [36, 64, 52, 82], h: 31, wand: '#a89c8a', dach: '#857d70' }, { r: [52, 64, 59, 80], h: 38, wand: '#b0a492', dach: '#857d70', schau: 'v-', streifen: { n: 1, breit: 0.8, unten: 6, oben: 35 } },
  ] },
  { art: 'dock', x: 530, y: 541, psiDeg: 51.7, l: 137, b: 28, h: 10, farbe: '#4f82b8', boden: '#9a5a3c', kraene: [[22, -1, '#e3c21f'], [-8, 1, '#5f686d']], dalbe: [-79.4, 15, 6] },
  { art: 'dock', x: 518.7, y: 581, psiDeg: 51.7, l: 108, b: 23, h: 7.5, farbe: '#8b6a57', boden: '#7d4b36', kraene: [[10, 1, '#b5412f']] },
  { art: 'dock', x: 333.4, y: 800.5, psiDeg: -34, l: 48, b: 14.5, h: 3.6, farbe: '#93603f', boden: '#8a5638' },
];
/** Svendborg Stadthafen: Boxen mit Dalben nur vor dem Kai der Altstadt, in der Nordwestecke und an den beiden Querstegen; der lange Steg ist beidseitig zum Längsseitsliegen.
 *  Nach dem Hafenplan „Sommer 2021“ und den einzeln erfassten Dalben in OpenStreetMap; Breite und Tiefe der Boxen erzeugt */
const SVENDBORG_BOXKAI: NonNullable<PlanConfig['boxkai']> = [
  { line: [[176, 912], [180.4, 845]] }, { line: [[201.6, 965], [219, 1031]] }, { line: [[210, 961.4], [255, 940]] }, { line: [[192.5, 925.4], [227, 908.9]] }, { line: [[236, 904.6], [253.2, 896.4]] },
];
const SVENDBORG_LAENGS: NonNullable<PlanConfig['laengs']> = [{ x0: 205, y0: 790, x1: 262, y1: 915 }, { x0: 255, y0: 900, x1: 312, y1: 1005 }];

const DK_FLOTTE: Land[] = ['DK', 'DK', 'DK', 'DE', 'DE'];
const SE_FLOTTE: Land[] = ['SE', 'SE', 'SE', 'SE', 'DK', 'DE'];
export const OSTSEE = 'Tide gibt es hier praktisch nicht. Starker Wind hebt oder senkt das Wasser aber deutlich; das ist nicht nachgebildet.';

/** Stavoren: von der Johan Frisosluis nach Südwesten durch den Vorhafen aufs IJsselmeer und nach Osten in den Johan Frisokanaal (Fahrlinien aus OpenStreetMap, im Kanal die Mitte zwischen den Ufern) */
/** Hooksiel: von der Einfahrt bis vor das Außenhaupt und hinter der Schleuse ins Hooksmeer (Mittellinie des Hooksieler Tiefs aus OpenStreetMap) */
/** Vlissingen: vom Untertor durch den Buitenhaven bis zur Westerschelde und vom Obertor durch den Kanal bis zum Yachthafen Schelde, nach dem Umriss in OpenStreetMap */
const SLUIS_BUITENHAVEN: P[] = [[-55, -118.5], [0, -139], [24, -150], [75, -168], [180, -205], [330, -265], [430, -335], [475, -420], [478, -520]];
const SLUIS_KANAL: P[] = [[-190, -66], [-230, -58], [-330, -45], [-430, -22], [-560, 10], [-645, 85], [-712, 150], [-752, 240], [-771, 330], [-778, 400], [-768, 436], [-735, 442], [-690, 428]];
/** Naviduct Enkhuizen: Westkammer nach Süden ins Markermeer und nach Norden durchs Krabbersgat, nach der Fahrlinie in OpenStreetMap */
const NAVIDUCT_SUED: P[] = [[22, -200], [17, -250], [12, -311], [-2, -349], [-25, -385], [-67, -430], [-257, -582], [-340, -650]];
const NAVIDUCT_NORD: P[] = [[56, -8], [70, 34], [97, 180], [100, 224], [70, 320], [-60, 370], [-300, 365], [-560, 375], [-605, 410], [-606, 455], [-585, 505], [-535, 545]];
const HOOKSIEL_VORHAFEN: P[] = [[105, 46], [40, 14], [-30, -32], [-100, -75], [-145, -102]];
const HOOKSIEL_TIEF: P[] = [[-272, -180], [-288, -192], [-321, -224], [-400, -298], [-474, -367], [-530, -410], [-640, -482]];
const STAVOREN_VORHAFEN: P[] = [[253, -107], [243, -110], [197, -136], [111, -212], [100, -227], [89.6, -250], [52.8, -404], [20, -470], [-160, -620]];
const STAVOREN_KANAL: P[] = [[352, -76.6], [380, -67], [420, -57], [500, -33], [559, -12], [640, 12], [700, 31], [850, 76], [930, 100]];
const LEMMER_SCHIFFE: NonNullable<PlanConfig['schiffe']> = [
  { art: 'segler', form: 'plattboden', x: 80.4, y: -321.5, psiDeg: 71.6, l: 30, b: 6.2, farbe: '#1d2b45', masten: 2, mast: '#5a3a2a', flagge: 'NL' },
  { art: 'segler', form: 'plattboden', x: 101.7, y: -257.5, psiDeg: 71.6, l: 24, b: 5.4, farbe: '#3a2a35', masten: 2, mast: '#d9cdb0', flagge: 'NL' },
];
/** Lemmer: gemeinsam für den Hafen am IJsselmeer und den Ort hinter der Schleuse */
const LEMMER = {
  naturufer: true as const,
  // „Reus van Lemmer“: Nachbau von 1993, sechseckiger Gitterturm, 19 m, goldfarben mit schwarzer Laterne (Leuchtturmverzeichnis von R. Rowlett). Kirchtürme: Lage aus OpenStreetMap, Höhe geschätzt
  wahrzeichen: [{ art: 'gitterturm', x: 184.9, y: -352.7, psiDeg: 0, b: 7, h: 19, farben: ['#c79a2e'], laterne: '#23211f' }, { art: 'kirchturm', x: 590.3, y: 155.6, psiDeg: -11, b: 6.2, h: 25, helm: 14, dach: '#4b5058', wand: '#8a5a45' }, { art: 'kirchturm', x: 405.4, y: 330.7, psiDeg: 0, b: 4.7, h: 15, helm: 9, dach: '#4b5058', wand: '#8a5a45', laterne: true }] as Wahrzeichen[],
  stadtkai: true, land: 'NL', laden: () => import('./lemmer.json'), gemessen: () => import('../haeuser/lemmer.json').then(haeuser), schutz: 200, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'NL', 'DE'],
  kanaele: [ZIJLROEDE],
  // an der Lemstersluis, in der Zijlroede und an den Zufahrten bleiben die Ufer frei
  ohnePlaetze: [{ x0: 225, y0: -420, x1: 480, y1: 330 }, { x0: -900, y0: 330, x1: 480, y1: 720 }],
  // Tiefen sind Richtwerte (geschätzt); das grobe Tiefenraster kennt Zufahrt, Schleuse und Kanal nicht
  fairways: [
    { line: [[-330, -605], [-110, -591], [120, -645], [255, -645], [290, -570], [253, -453]], w: 70, depth: 3 },
    { line: [[253, -453], [235, -370], [239, -326], [245, -307], [334, -52], [357, 20]], w: 34, depth: 3 },
    { line: ZIJLROEDE, w: 40, depth: 2.6 },
    { line: [[120, -645], [178, -625], [172, -540], [171, -480], [166, -400]], w: 24, depth: 3 },
  ],
  // Lemstersluis: Lage, Torabstand und Breiten aus OpenStreetMap. Das IJsselmeer steht im Sommer rund 0,3 m höher als die Kanäle (gerundet)
  schleuse: { x: 365.9, y: 52.2, psi: (254.4 * Math.PI) / 180, l: 66.3, w: 7.9, breit: 14.6, hub: 0.3, tiefe: 2.6, bezug: 0.3,
    aus: { unten: ZIJLROEDE.slice(3), oben: [[348, -8], [334, -52], [245, -307], [239, -326], [235, -370], [253, -453], [290, -570], [255, -645], [120, -645], [-110, -591], [-330, -605]] } },
  // Durchfahrtshöhen und -breiten aus OpenStreetMap
  klapp: [
    { name: 'Oude Sluisbrug', x: 389.4, y: 235, psi: (106 * Math.PI) / 180, weite: 7.9, bahn: 5, hoch: 1.8 },
    { name: 'Flevobrug', x: 148.5, y: 388.3, psi: Math.PI, weite: 8, bahn: 8, hoch: 0.8, gesamt: 27 },
    { name: 'Zijlroedebrug', x: -333.4, y: 554.9, psi: (158.5 * Math.PI) / 180, weite: 8, bahn: 11, hoch: 1.45, gesamt: 38 },
  ],
} satisfies Partial<PlanConfig>;

/** Middelfart. Brücken: Achsen und Pfeiler aus OpenStreetMap; Durchfahrt 33 und 44 m, Pylone rund 120 m (allgemein bekannte Maße, nicht nachgeschlagen).
 *  St. Nicolai: Lage aus der Karte, Turmhöhe und Helm geschätzt. Kulturhaus: vorpatiniertes Zink, runde Seite zum Hafen (VisitDenmark, e-architect; gelesen am 2026-12-28), Höhe geschätzt.
 *  Henner Friisers Hus an der Brogade: rot getünchtes Fachwerk (VisitDenmark). */
/** Flensburger Förde: beide Ufer, gemischte Gäste (Verteilung geschätzt, nur Bild) */
const FOERDE: Land[] = ['DE', 'DE', 'DE', 'DK'];
/** Windräder ohne Maße in der Karte: Nabe 75 m, Rotor 80 m (geschätzt, übliche Größe der Anlagen um das Jahr 2005) */
const wind = (orte: [number, number][]) => orte.map(([x, y]) => ({ x, y, nabe: 75, rotor: 80 }));
const FLENSBURG_WIND = wind([[1206, -2266], [1309, -2285]]);
const GELTING_WIND = wind([[611, -2132], [-2960, -302], [-3445, 522], [-3278, -1213], [-3460, 685], [-3473, 834], [-2794, -2583]]);
/** Altstadt und Hänge: Backstein und heller Putz unter roten und dunklen Dächern; nach dem Gesamteindruck gewählt, welches Haus welche Farbe trägt, ist erfunden */
const FLENSBURG_FARBEN: [string, string][] = [['#efeae0', '#a5432f'], ['#a5553f', '#9c4032'], ['#e8dcc0', '#a5432f'], ['#efeae0', '#5a5553'], ['#8f4a38', '#8a3b2d'], ['#e3cf9c', '#a04a35'], ['#d8d5cc', '#a5432f'], ['#b0674c', '#4e4b4a']];
/** Dörfer an der Förde: roter und gelber Ziegel aus der Gegend, dazwischen Weiß (Verteilung erfunden) */
const ZIEGEL_FARBEN: [string, string][] = [['#a5553f', '#9c4032'], ['#efeae0', '#a5432f'], ['#c9a76a', '#9c4032'], ['#93503c', '#4e4b4a'], ['#efeae0', '#4e4b4a'], ['#b0674c', '#a5432f']];
/** St. Nikolai fast 90 m (ostsee.de, gelesen 2026-12-29); St. Marien und St. Jürgen geschätzt, dazu keine Angabe gefunden */
const FLENSBURG_BAUTEN: Wahrzeichen[] = [
  { art: 'kirchturm', x: -276, y: -290, psiDeg: 0, b: 8, h: 34, helm: 28, dach: '#5f7d6e', wand: '#8f4a38' }, { art: 'kirchturm', x: -50, y: -1031, psiDeg: 0, b: 11, h: 58, helm: 31, dach: '#5f7d6e', wand: '#8f4a38' },
  { art: 'kirchturm', x: 335, y: -157, psiDeg: 0, b: 8, h: 36, helm: 26, dach: '#4d5a58', wand: '#93503c' },
  // Wasserturm Mürwik („Blumenvase“, Beton): Lage, Höhe 37,5 m und Umriss aus OpenStreetMap, Trompetenform nach Beschreibung (wanderlog.com), Rundungen und Farbe geschätzt
  { art: 'schaft', x: 677, y: 402, psiDeg: 0, r: 3.2, h: 37.5, farbe: '#c9c6bd', trichter: 9 },
  // Nordertor (1595/96): Lage und Grundriss aus OpenStreetMap, Höhe und Gliederung geschätzt. Hafenkran am Bohlwerk: Lage aus OpenStreetMap, Maße geschätzt
  { art: 'torhaus', x: -374.3, y: 336.1, psiDeg: 34.4, l: 14.5, b: 7.8, h: 15, wand: '#93503c', dach: '#a5432f' }, { art: 'tretkran', x: -146.3, y: 193, psiDeg: 0, b: 3.4, h: 8 },
  // Kompagnietor (1602) an der Schiffbrücke, Durchfahrt nach Osten zum Hafen
  { art: 'kompagnietor', x: -156.7, y: -253.7, psiDeg: 90, l: 22.8, b: 9.6, h: 14 },
];
/** Alexandra und Gesine an ihrem Platz laut OpenStreetMap. Am Bohlwerk des Museumshafens liegen die Segler mit dem Heck zum Steg und dem Bug zu den Dalben
 *  (Luftbild auf Wikimedia Commons, „Museumshafen-Flensburg-Draufsicht“, gesehen 2026-12-28): Reihenfolge, Art und Farben danach, Maße geschätzt; ein Haikutter wie
 *  die Dagmar Aaen misst 18 m über Deck und 4,80 m Breite (dewiki.de). Wer gerade dort liegt, wechselt. */
const FLENSBURG_SCHIFFE: NonNullable<PlanConfig['schiffe']> = [
  { art: 'dampfer', x: -94, y: -217, psiDeg: 31, l: 37, b: 7.2, farbe: '#1c2024', faehrt: true }, { art: 'segler', x: -99, y: -243, psiDeg: 31, l: 20, b: 5, farbe: '#24452f', masten: 2, flagge: 'DE' },
  { art: 'segler', x: -113.4, y: 98, psiDeg: 11.1, l: 13, b: 4.4, farbe: '#b9733f', masten: 1, flagge: 'DE' }, { art: 'segler', x: -116.3, y: 113, psiDeg: 11.1, l: 13, b: 3.9, farbe: '#2a2420', masten: 1, flagge: 'DE' },
  { art: 'segler', x: -118.7, y: 120, psiDeg: 11.1, l: 11, b: 3.6, farbe: '#8a5a34', masten: 1, flagge: 'DE' }, { art: 'segler', form: 'plattboden', x: -118.6, y: 131, psiDeg: 11.1, l: 16, b: 4.4, farbe: '#1f6b50', masten: 1, flagge: 'DE' },
  { art: 'segler', x: -122.2, y: 157.5, psiDeg: 11.1, l: 18, b: 4.8, farbe: '#a3231f', masten: 2, flagge: 'DE' }, { art: 'segler', x: -125.7, y: 171.5, psiDeg: 11.1, l: 17, b: 4.8, farbe: '#5d8fb5', masten: 2, flagge: 'DE' },
  { art: 'segler', x: -127.2, y: 188, psiDeg: 11.1, l: 22, b: 5.4, farbe: '#20242a', masten: 2, flagge: 'DE' },
  // am Kopf des Bohlwerks und am Floß: Lage und Länge nach dem Luftbild DOP20, Art und Farben erfunden
  { art: 'segler', x: -141.8, y: 206, psiDeg: -76, l: 21, b: 5.2, farbe: '#5a3d28', masten: 2, flagge: 'DE' }, { art: 'segler', x: -135.4, y: 205.5, psiDeg: 104, l: 16, b: 4.6, farbe: '#e8e4d8', masten: 1, flagge: 'DE' },
  { art: 'segler', x: -144.8, y: 230, psiDeg: 85, l: 17, b: 4.8, farbe: '#4d7fa8', masten: 1, flagge: 'DE' }, { art: 'segler', x: -114.4, y: 246, psiDeg: -95, l: 23, b: 5.4, farbe: '#3f5a74', masten: 2, flagge: 'DE' },
];

const ELBE: Land[] = ['DE', 'DE', 'DE', 'DE', 'DE', 'NL', 'DK'];
/** Altstädte an Elbe und Weser: Backstein und heller Putz (welches Haus welche Farbe trägt, ist erfunden) */
const ELBE_FARBEN: [string, string][] = [['#9a5540', '#9c5038'], ['#efeae0', '#a65a3c'], ['#a5553f', '#4e4b4a'], ['#e8dcc0', '#9c5038'], ['#8f4a38', '#8c4a36'], ['#d8d5cc', '#a65a3c']];
/** Hamburger Innenstadt, Neustadt und St. Pauli nach Fotos (Wikimedia Commons: City-Sporthafen mit LV13, Landungsbrücken 2025, Hafenstraße 2015; gesehen 2026-12-31):
 *  Backstein und heller Putz unter dunklen Dächern, dazwischen Sandstein; welches Haus welche Farbe trägt, ist erfunden */
const HAMBURG_FARBEN: [string, string][] = [['#8f4a38', '#4e4b4a'], ['#9c5540', '#5a5d60'], ['#e9e4d8', '#4e5254'], ['#c9b48e', '#5a5d60'], ['#a3543f', '#4e4b4a'], ['#ded6c4', '#6d6f70']];
/** Stade am Hansehafen nach Fotos (Wikimedia Commons: „Häuser am Hansehafen Stade“, „Fachwerkhäuser am Hansehafen, Schiff Willi“; gesehen 2026-12-31): rot-oranger Klinker,
 *  fast überall rote Tonpfannen, wenige helle Putzhäuser; welches Haus welche Farbe trägt, ist erfunden */
const STADE_FARBEN: [string, string][] = [['#b8603f', '#a8452e'], ['#a9573c', '#9c5038'], ['#c46a46', '#a65a3c'], ['#ecdfc4', '#a8452e'], ['#9a5540', '#8c4a36'], ['#b65f45', '#5a5553']];
/** Glückstadt am Binnenhafen nach Fotos (holstein-tourismus.de „Glückstädter Hafen“, Wikimedia Commons „Glückstadt Hafen“ 2018; gesehen 2026-12-31): weißer und
 *  heller gelber Putz unter roten Pfannen, dazwischen Backstein; welches Haus welche Farbe trägt, ist erfunden */
const GLUECKSTADT_FARBEN: [string, string][] = [['#efece4', '#a8452e'], ['#ebdcae', '#a8452e'], ['#a5553f', '#9c5038'], ['#e6e1d6', '#9c5038'], ['#9a5540', '#8c4a36'], ['#f1ede4', '#5a5553']];
/** Lagen und die Höhe der Elbphilharmonie aus OpenStreetMap; Turmhöhen (Michel 132 m, St. Petri 132 m, St. Katharinen 117 m) gerundet, geprüft an OpenStreetMap und Wikipedia (2026-12-29), Bauformen vereinfacht */
const HAMBURG_BAUTEN: Wahrzeichen[] = [
  { art: 'elbphilharmonie', x: 345, y: -350, psiDeg: 0, h1: 37, h: 110, pts: [[281, -326], [388, -318], [389, -325], [392, -362], [395, -400], [282, -347]] },
  { art: 'kirchturm', x: -32, y: 433, psiDeg: 0, b: 15, h: 84, helm: 48, dach: '#5b8c7a', wand: '#8f4a38', laterne: true },
  { art: 'kirchturm', x: 1150, y: 647, psiDeg: 0, b: 12, h: 66, helm: 66, dach: '#5b8c7a', wand: '#8f4a38' },
  { art: 'kirchturm', x: 995, y: 167, psiDeg: 0, b: 11, h: 62, helm: 55, dach: '#5b8c7a', wand: '#8f4a38', laterne: true },
  // Turm der Ruine St. Nikolai (147 m), St. Jacobi (125 m) und Rathausturm (112 m): Lage, Höhe, Helmhöhe und Farben aus OpenStreetMap, Bauformen vereinfacht
  { art: 'kirchturm', x: 772, y: 332, psiDeg: 0, b: 11, h: 87, helm: 60, dach: '#4a4844', wand: '#95887e' },
  { art: 'kirchturm', x: 1414, y: 648, psiDeg: 0, b: 10.5, h: 74, helm: 51, dach: '#9b877e', wand: '#a8674c' },
  { art: 'kirchturm', x: 900, y: 666, psiDeg: 0, b: 14, h: 68, helm: 44, dach: '#87d1ac', wand: '#cac1a2', laterne: true },
  // Speicherstadt: Blöcke D, L, E, G und M/N. Grundriss, Gesamthöhe und meist Dachhöhe aus OpenStreetMap, fehlende Dachhöhen geschätzt (src/view/speicherstadt.ts)
  { art: 'speicher', x: 622, y: -87, psiDeg: 6.5, haeuser: [[527.8, 547.1, -170.7, -142.4, -142.3, 20, 28], [547.1, 572.3, -170.7, -142.3, -142.4, 20, 28], [572.3, 598.1, -170.7, -140.6, -140.6, 20, 28, true], [598.1, 614.4, -170.9, -138.7, -138.9, 20, 28], [614.4, 651, -170.9, -145.9, -145.9, 20, 27.5], [651, 688.8, -170.9, -145.9, -146, 20, 27.5]] },
  { art: 'speicher', x: 635, y: -138, psiDeg: 6.5, haeuser: [[527.1, 556.8, -223.6, -195.2, -195.3, 17, 25], [556.8, 586.2, -223.7, -195.3, -195.3, 17, 25], [586.2, 615.1, -223.7, -195.3, -195.6, 17, 25], [615.1, 644.4, -223.6, -195.6, -195.7, 17, 25], [644.4, 673.5, -223.7, -195.7, -196.1, 17, 25], [673.5, 702.5, -223.8, -196.1, -195.8, 17, 25]] },
  { art: 'speicher', x: 830, y: -62, psiDeg: 6.5, haeuser: [[717.1, 734.1, -170.8, -140.5, -139, 20, 28], [734.1, 757, -170.8, -139, -139.2, 17.5, 24], [757, 780.3, -170.9, -139.2, -142.9, 17.5, 24], [780.3, 810.3, -170.9, -142.9, -147.6, 17, 24, true], [810.3, 841, -171, -147.6, -152.8, 15, 22], [841, 871.7, -171.1, -152.8, -155.1, 14, 21], [871.7, 885.1, -171.1, -155.1, -155, 13, 20], [885.1, 917.7, -170.9, -155, -154.7, 13, 21]] },
  { art: 'speicher', x: 969, y: -53, psiDeg: 6.5, haeuser: [[923.8, 951, -171.2, -154.3, -153.7, 13, 21], [951, 976.6, -170.9, -153.7, -152.8, 13, 21], [976.6, 990.2, -170, -152.8, -152.4, 13, 19]] },
  { art: 'speicher', x: 874, y: -112, psiDeg: 6.5, haeuser: [[793.1, 817.8, -223.8, -195.8, -195.7, 14.5, 18, true], [817.8, 846.8, -223.8, -195.7, -196.1, 18, 24], [846.8, 866.8, -223.8, -196.1, -196.2, 18, 24], [866.8, 882.4, -223.8, -196.2, -196.1, 18, 24], [882.4, 897, -223.9, -196.1, -196.3, 18, 24], [897, 919, -224, -196.3, -196.3, 18, 24]] },
  // Blöcke P bis X im Osten: Reihen aus den Grundrissen gerechnet, Dachhöhe meist geschätzt (die Karte nennt 1 bis 2 m); Block H und S/T bleiben gewöhnliche Häuser
  { art: 'speicher', x: 1136, y: 75, psiDeg: 30.3, haeuser: [[951.5, 985.3, -524.2, -497.7, -497.7, 21, 28, true], [985.3, 1019.8, -524.6, -498, -498, 21, 28, true], [1019.8, 1054.4, -524.7, -498.3, -498.3, 21, 28, true], [1054.4, 1080.7, -524.7, -498.6, -498.6, 21, 28, true]] },
  { art: 'speicher', x: 1135, y: 12, psiDeg: 26.9, haeuser: [[985.9, 1000.3, -517.3, -489.5, -489.5, 18, 24], [1000.3, 1011.6, -517.4, -489.6, -489.6, 18, 24], [1011.6, 1022.9, -517.6, -489.7, -489.7, 18, 24], [1022.9, 1035.6, -517.8, -489.8, -489.8, 21, 27], [1035.6, 1047.3, -518, -490, -490, 21, 27]] },
  { art: 'speicher', x: 1293, y: 83, psiDeg: 19.7, haeuser: [[1171.5, 1195.5, -374.9, -344.7, -344.7, 20, 25, true], [1195.5, 1212.8, -372.5, -345.4, -345.4, 20, 25, true], [1212.8, 1229.6, -370.5, -345.8, -345.8, 20, 25, true], [1229.6, 1246.6, -369.2, -346.5, -346.5, 20, 25, true], [1246.6, 1267.3, -367.3, -346.7, -346.7, 20, 25, true], [1267.3, 1280.9, -364.7, -347.5, -347.5, 20, 25, true], [1280.9, 1291.7, -362.9, -348.4, -348.4, 20, 25, true], [1291.7, 1313.3, -361.3, -349.2, -349.2, 11, 16, true]] },
  { art: 'speicher', x: 1339, y: 45, psiDeg: 26.5, haeuser: [[1162.5, 1179.9, -568, -544.7, -544.7, 21, 26, true], [1179.9, 1196.5, -567.9, -544.9, -544.9, 21, 26, true], [1196.5, 1212.9, -568.4, -545, -545, 21, 26, true], [1212.9, 1229.5, -568.5, -545.2, -545.2, 21, 26, true], [1229.5, 1245.9, -568.5, -545, -545, 21, 26, true], [1245.9, 1259.4, -568.6, -545, -545, 21, 26, true]] },
  { art: 'speicher', x: 1445, y: 98, psiDeg: 26.4, haeuser: [[1270.8, 1287.5, -566, -542, -542, 21, 26, true], [1287.5, 1304.1, -566, -542, -542, 21, 26, true], [1304.1, 1321.2, -566.1, -542.1, -542.1, 21, 26, true], [1321.2, 1337.8, -566.1, -542.1, -542.1, 21, 26, true], [1337.8, 1354.6, -566.3, -542.2, -542.2, 21, 26, true], [1354.6, 1371.5, -566.3, -542.3, -542.3, 21, 26, true], [1371.5, 1388.3, -566.4, -542.3, -542.3, 21, 26, true], [1388.3, 1404.7, -566.4, -542.4, -542.4, 21, 26, true]] },
  { art: 'wasserschloss', x: 1403.5, y: 117.5, psiDeg: 26.6 },
  // Kesselhaus: zwei stählerne Schornsteine, 40 m (OpenStreetMap)
  ...[[753.3, -127.7], [785.3, -124.5]].map(([x, y]) => ({ art: 'schaft' as const, x, y, psiDeg: 0 as const, r: 0.95, h: 40, farbe: '#9aa0a2' })),
  // Columbus-Haus des Hanseatic Trade Center: gläserner Rundturm 74–79 m, Antenne bis 100 m (Gebäudeteile in OpenStreetMap; hamburgausflug.de nennt 105 m), Farbe nach Foto.
  // Offen: das Backsteinhochhaus daneben (68 m, 23 Geschosse) – kein Baustein für ein Hochhaus aus Backstein mit Flachdach
  { art: 'schaft', x: 355, y: -174, psiDeg: 0, r: 7.6, h: 79, farbe: '#a7b3b8', kopf: { r: 4.2, h: 2.5, farbe: '#c9c7ba' } },
  { art: 'schaft', x: 355, y: -174, psiDeg: 0, r: 0.5, h: 100, farbe: '#b9bdbf' },
];
/** Block H, Parkhaus und Nachbarn der Speicherstadt mit verwinkeltem Grundriss: roter Backstein; Lage und Höhen aus OpenStreetMap, Farben nach dem Gesamteindruck. Die Zeilen selbst baut `speicher` in HAMBURG_BAUTEN */
const SPEICHERSTADT: NonNullable<PlanConfig['einzelhaus']> = [
  ...[[998, -15, 24], [1015, 0, 24], [1024, -11, 24], [1034, 11, 24], [1047, -4, 24], [1011, -96, 24], [1080, -76, 24], [487, -155, 20], [1044, -38, 9]].map(([x, y, h], i) => ({ x, y, r: 6, wand: i % 2 ? '#8f4433' : '#9c4a36', dach: i < 7 ? '#6f9484' : '#5d6260', h })),
  { x: 772, y: -130, r: 6, wand: '#8f4433', dach: '#4e5254', h: 8 }, // Kesselhaus, die beiden Schornsteine stehen in HAMBURG_BAUTEN
  // Hanseatic Trade Center und Kehrwiederspitze, vom Sporthafen aus die Wand im Osten: Backstein, 7–8 Geschosse, 22–25 m; der helle Riegel davor 28–30 m.
  // Höhen und Material aus den Gebäudeteilen in OpenStreetMap (der Import kennt nur den Umriss), Farben nach dem Foto „City Sporthafen Hamburg mit LV13“ (Wikimedia Commons, gesehen 2026-12-31)
  { x: 366, y: -113, wand: '#8f4433', dach: '#4e5254', h: 24, halle: false }, { x: 365, y: -173, wand: '#94705a', dach: '#4e5254', h: 22, halle: false },
  { x: 328, y: -233, wand: '#d8cdb8', dach: '#6d6f70', h: 29, halle: false },
];
/** Lage aus OpenStreetMap. Feuerschiff LV 13 (Trinity House, Philip & Son, Dartmouth 1952) im Sporthafen: Bug nach Westen; Maße des Schwesterschiffs LV 15, 41,85 × 7,62 m
 *  (nationalhistoricships.org.uk, gelesen 2026-12-28), Turm, Masten und Farben nach Fotos geschätzt */
const HAMBURG_SCHIFFE: NonNullable<PlanConfig['schiffe']> = [
  { art: 'rahsegler', x: -400, y: 9.8, psiDeg: 155.9, l: 87, b: 11.6, farbe: '#2f5d46', masten: 2 }, { art: 'frachter', x: -182.8, y: -144.4, psiDeg: 152.1, l: 157, b: 21.4, farbe: '#f1f1ec' },
  { art: 'dampfer', form: 'feuerschiff', x: -17.7, y: -112.4, psiDeg: 181, l: 41.9, b: 7.6, farbe: '#b3262a' },
];
/** Lage aus OpenStreetMap. Maße: Eisbrecher Wal (1938) 49,96 × 12,34 m (bremerhaven.de), Bergungsschlepper Seefalke (1924) 58,50 × 9,00 m (dsm.museum), beide gelesen 2026-12-28;
 *  Walfänger Rau IX (1939), Schleppdampfer Welle, Feuerschiff Elbe 3 (1909) und Binnenschlepper Helmut nach ihrem Umriss in OpenStreetMap. Farben von Seefalke, Rau IX,
 *  Elbe 3 und Helmut nach Fotos (Wikimedia Commons), von Wal und Welle geschätzt; welches Ende der Bug ist, bei Wal und Welle angenommen */
const BREMERHAVEN_SCHIFFE: NonNullable<PlanConfig['schiffe']> = [
  { art: 'rahsegler', x: -188.4, y: 290.7, psiDeg: 120, l: 73, b: 10.5, farbe: '#f1f1ec', masten: 3 }, { art: 'dampfer', x: -194, y: 113.6, psiDeg: 118.4, l: 37, b: 7.3, farbe: '#1c2024' },
  { art: 'dampfer', form: 'schlepper', x: -325.2, y: 536.9, psiDeg: 300.9, l: 49, b: 12, farbe: '#20242a', schlot: '#d9a441', flagge: 'DE' },
  { art: 'dampfer', form: 'schlepper', x: -215.8, y: 156, psiDeg: 118, l: 44.7, b: 7.7, farbe: '#1c1f22', marke: '#c8352c', mast: '#e9e6dc', harpune: true, flagge: 'DE' },
  { art: 'dampfer', form: 'schlepper', x: -155.1, y: 237.2, psiDeg: 120.5, l: 36, b: 5.8, farbe: '#1c2024', aufbau: '#8a5a34', flagge: 'DE' },
  { art: 'dampfer', form: 'schlepper', x: 219.3, y: -383.7, psiDeg: 314.2, l: 57, b: 9, farbe: '#1c1f22', aufbau: '#c9502f', marke: '#f0eee6', flagge: 'DE' },
  { art: 'dampfer', form: 'feuerschiff', x: 271.8, y: -427.4, psiDeg: 122.1, l: 37, b: 7.1, farbe: '#c22a30', masten: 3, flagge: 'DE' },
  // U-Boot „Wilhelm Bauer“ (Typ XXI): Lage und Grundriss über Wasser aus OpenStreetMap, 76,7 m lang; Form vereinfacht
  { art: 'dampfer', form: 'uboot', x: 184.1, y: -284, psiDeg: 121, l: 76.7, b: 6, farbe: '#7d868a', flagge: 'DE' },
  // Oder-Haffkahn „Emma“ (1928/29, 41,5 m; bremerhaven.de, gelesen 2026-12-29): Lage aus OpenStreetMap, Bug nach dem Foto auf dsm.museum
  { art: 'dampfer', form: 'haffkahn', x: 168, y: -362.3, psiDeg: 134, l: 41.5, b: 5.4, farbe: '#33383c', flagge: 'DE' },
  { art: 'dampfer', form: 'schlepper', x: 118.2, y: -292.7, psiDeg: 43.9, l: 17.9, b: 4.2, farbe: '#1c1f22', flagge: 'DE' },
];
/** Große Schiffe an Stromkaje, Columbuskaje und im Kaiserhafen: erfundene Belegung mit üblichen Maßen (Containerschiffe bis 400 × 61 m), Lage an den Kajen aus OpenStreetMap */
const BREMERHAVEN_SEESCHIFFE: NonNullable<PlanConfig['seeschiffe']> = [
  { art: 'container', x: -2225, y: 3070, psiDeg: 119.4, l: 300, b: 43, farbe: '#1f3550' },
  { art: 'container', x: -2449, y: 3460, psiDeg: 119.4, l: 366, b: 51, farbe: '#20242a' },
  { art: 'container', x: -2784, y: 4064, psiDeg: 119.4, l: 335, b: 43, farbe: '#5b1f24' },
  { art: 'container', x: -3194, y: 4774, psiDeg: 119.4, l: 400, b: 59, farbe: '#25507a' },
  { art: 'container', x: -3996, y: 6017, psiDeg: 129.7, l: 399, b: 61, farbe: '#1e2328' },
  { art: 'kreuzfahrt', x: -1504, y: 1742, psiDeg: 119.5, l: 300, b: 38, farbe: '#eef0ef' },
  { art: 'autos', x: -1541, y: 3672, psiDeg: 85.2, l: 200, b: 32, farbe: '#2b4a6b' },
];
/** dieselben Containerschiffe im Ausschnitt „Stromkaje“: der Ursprung liegt 3271 m westlich und 3869 m nördlich */
const STROMKAJE_SCHIFFE = BREMERHAVEN_SEESCHIFFE.map((s) => ({ ...s, x: s.x + 3271, y: s.y - 3869 }));
/** Simon-Loschen-Leuchtturm (37 m) und Radarturm (114 m): Lage und Höhe aus OpenStreetMap, Form vereinfacht */
const BREMERHAVEN_BAUTEN: Wahrzeichen[] = [
  { art: 'kirchturm', x: -323.5, y: 257, psiDeg: 66, b: 7, h: 27, helm: 10, dach: '#5f7d6e', wand: '#a4603f', laterne: true },
  // Bürgermeister-Smidt-Gedächtniskirche: Turm 86 m (waymarking.com, eine andere Liste nennt 80 m); Lage aus OpenStreetMap, Teilung in Schaft und Helm geschätzt
  { art: 'kirchturm', x: 270, y: 29, psiDeg: 30, b: 9, h: 46, helm: 40, dach: '#5f7d6e', wand: '#8f4a38' },
  { art: 'kirche', x: 291, y: 40.8, psiDeg: 30, h: 17, schiffe: [[-20, -10.5, 31, 10.5]], wand: '#8f4a38', dach: '#4a4d50' },
  { art: 'schaft', x: 349, y: -616, psiDeg: 0, r: 3.4, h: 114, farbe: '#c9c8c2', kopf: { r: 7, h: 12, farbe: '#aeb4b6' } },
  // Atlantic Hotel Sail City: Dach 86 m, mit Mast 147 m; Columbus-Center: drei Hochhäuser mit 88, 78 und 58 m. Höhen aus Wikipedia, Grundrisse der Teile aus OpenStreetMap;
  // welcher Turm welche Höhe hat, folgt aus den Geschossen der Karte, die Höhe der Stufen ist daraus umgerechnet; Sockel (zwei Parkdecks, zwei Ladengeschosse) und Dachaufbauten geschätzt
  { art: 'segelturm', x: -85, y: -132, psiDeg: 0 },
  { art: 'klimahaus', x: -36, y: -88, psiDeg: 0, h: 30, pts: [[-79.4, -53.9], [-80, -61.2], [-79.4, -69.1], [-76.6, -81.7], [-71.3, -94.4], [-63.5, -110.6], [-50.9, -130.7], [-46.9, -134.5], [-41.5, -138.3], [-33.7, -140.8], [-24.5, -141.2], [-17.5, -139], [-9.8, -135.2], [0.7, -126.8], [5.2, -121.3], [8.6, -114.3], [8.2, -102.5], [5.4, -92.4], [0.2, -81.1], [-11.1, -64.5], [-18.8, -54.8], [-27.3, -45.4], [-33.7, -39.2], [-42, -34.9], [-50.5, -34.5], [-58.1, -35.9], [-66.3, -39.5], [-72.9, -43.9], [-76.9, -48]] },
  { art: 'columbus', x: 170, y: -130, psiDeg: 0, h: 13, pts: [[272.7, -331.6], [316.5, -306.2], [312.1, -299.4], [276, -236.4], [264.9, -217.9], [265.8, -217.3], [175.3, -58.3], [152.6, -71.1], [101.9, 17.9], [62, -4.4], [110, -88.8], [123.8, -81], [164.3, -152.2], [150, -159.9], [250.5, -334], [252.8, -332.7], [262.9, -332.3]], aufbau: [[203, -178, 82, 78], [252, -252, 92, 86], [266, -270, 85, 73], [101, -13, 61.5, 50], [112, -45, 58, 54]], tuerme: [
    [78.0, [[184.7, -149], [188.1, -155], [189.1, -154.4], [191.3, -158.2], [192.6, -157.5], [197.5, -166.2], [195.7, -167.2], [206.7, -186.9], [208.7, -185.8], [210, -188.2], [212.5, -186.8], [214.5, -190.4], [213, -191.3], [216.3, -197.2], [214.3, -198.3], [218.9, -206.4], [204.2, -214.2], [171.4, -155.9], [174.5, -154.6]]],
    [50.8, [[123.9, -47.2], [126.4, -45.9], [131.4, -54.3], [130, -55.1], [132.5, -59.3], [130.6, -60.4], [131.4, -61.7], [127.1, -64.1], [126.9, -62.6], [128.3, -61.3], [124.8, -55.3], [127.8, -53.7]]],
    [47.1, [[88.5, -6.5], [85.2, -0.5], [89, 1.8], [89.6, 4.8], [91.5, 5.9], [94.1, 5], [95.4, 5.6], [98, 1.4], [98.9, 2], [105.5, -10.2], [102.9, -11.7], [100.7, -7.7], [96.8, -0.6], [95.3, -1.5], [95.9, -2.2]]],
    [54.4, [[96.3, -24.5], [101, -21.8], [99.6, -19.4], [101.3, -18.5], [104.1, -23.4], [105.3, -22.5], [108.2, -22.8], [107, -25.6], [112.3, -35.4], [118, -37.4], [122.1, -44.1], [123.9, -47.2], [127.8, -53.7], [124.8, -55.3], [128.3, -61.3], [126.9, -62.6], [127.1, -64.1], [125.2, -63.4], [121.3, -65.5], [117.5, -58.6], [110.3, -45.6], [108.9, -46.2], [101.6, -33.5], [98.1, -27.6]]],
    [50.8, [[88.5, -6.5], [95.9, -2.2], [95.3, -1.5], [96.8, -0.6], [100.7, -7.7], [96.2, -10.2], [100.2, -17.2], [104.6, -14.8], [107.2, -13.4], [122.3, -40.3], [124, -39.3], [125.7, -42.2], [122.1, -44.1], [118, -37.4], [112.3, -35.4], [107, -25.6], [108.2, -22.8], [105.3, -22.5], [104.1, -23.4], [101.3, -18.5], [99.6, -19.4], [101, -21.8], [96.3, -24.5], [90.2, -13.9], [92.1, -12.8]]],
    [58.0, [[100.2, -17.2], [96.2, -10.2], [100.7, -7.7], [102.9, -11.7], [104.6, -14.8]]],
    [50.8, [[122.1, -44.1], [123.9, -47.2], [126.4, -45.9], [129, -44.4], [127.3, -41.5], [125.7, -42.2]]],
    [50.8, [[102.9, -11.7], [104.6, -14.8], [107.2, -13.4], [110.2, -11.7], [108.5, -8.6], [105.5, -10.2]]],
    [47.1, [[88.5, -6.5], [92.1, -12.8], [90.2, -13.9], [96.3, -24.5], [98.1, -27.6], [97.8, -27.8], [92.2, -22.3], [88.1, -15.3], [87.1, -7.3]]],
    [50.8, [[117.5, -58.6], [115.4, -59.9], [109.9, -54.5], [105.2, -48.5], [102.3, -41.6], [101.1, -33.8], [101.6, -33.5], [108.9, -46.2], [110.3, -45.6]]],
    [73.7, [[282.7, -290], [279, -292.2], [271.2, -296.8], [267.1, -289.9], [255.8, -270.6], [261.1, -267.5], [267.5, -263.8], [271.2, -270.1], [264.8, -273.8], [269.1, -281.1], [275.3, -277.5], [278.8, -283.3]]],
    [73.7, [[275.3, -277.5], [279.1, -275.3], [282.5, -281.2], [278.8, -283.3]]],
    [65.5, [[267.1, -289.9], [262.3, -284.6], [258, -278.2], [254.5, -271.4], [251.9, -264], [255.8, -270.6]]],
    [81.9, [[260, -247], [258.3, -248], [255.9, -244], [251.5, -246.5], [250, -243.9], [255.2, -240.9], [256.1, -240.3]]],
    [86.0, [[253.4, -254.4], [261.1, -267.5], [267.5, -263.8], [259.8, -250.7], [258.3, -248], [255.9, -244], [251.5, -246.5], [249.5, -247.7]]],
    [86.0, [[249.5, -247.7], [247.9, -248.6], [244.2, -250.7], [248.1, -257.4], [250.2, -260.9], [251.9, -264], [255.8, -270.6], [261.1, -267.5], [253.4, -254.4]]],
    [81.9, [[269.1, -281.1], [264.8, -273.8], [271.2, -270.1], [272, -269.6], [274.5, -273.8], [278.2, -271.6], [280, -274.7], [279.1, -275.3], [275.3, -277.5]]],
    [81.9, [[242.8, -235.1], [247.7, -243.6], [245.7, -244.8], [247.9, -248.6], [249.5, -247.7], [251.5, -246.5], [250, -243.9], [255.2, -240.9], [249.5, -231.2], [248.6, -231.7]]],
    [88.0, [[260, -247], [261.6, -249.7], [259.8, -250.7], [253.4, -254.4], [249.5, -247.7], [251.5, -246.5], [250, -243.9], [255.2, -240.9], [256.1, -240.3]]],
    [77.8, [[242.8, -235.1], [237, -238.4], [239.3, -245.5], [243.2, -251.7], [248.1, -257.4], [244.2, -250.7], [247.9, -248.6], [245.7, -244.8], [247.7, -243.6]]]
  ] },
];

const MIDDELFART_BAUTEN: Wahrzeichen[] = [
  // Sankt Nicolai: Backsteinturm mit Treppengiebeln und Satteldach nach Foto vom Kai (marina.middelfart.dk, gesehen 2026-12-31); Höhen weiter geschätzt
  { art: 'kirchturm', x: -46.5, y: -200, psiDeg: -21, b: 7.5, h: 22, helm: 7, dach: '#a1452f', wand: '#a4553f', giebel: true },
  { art: 'fachwerkbruecke', x: -1183, y: 1026, psiDeg: 0, von: [-1498, 531], bis: [-864, 1519], h: 33, pfeiler: [280, 438, 657, 822], turm: 0, b: 16 },
  { art: 'haengebruecke', x: 1340, y: 1105, psiDeg: 0, von: [536, 1392], bis: [2149, 822], h: 44, pfeiler: [524, 1124], turm: 120, b: 30 },
];
/** dieselben Brücken vom Hafen Kongebro aus (Ursprung 1198 m weiter westlich, 445 m weiter nördlich) */
const KONGEBRO_BAUTEN: Wahrzeichen[] = MIDDELFART_BAUTEN.flatMap((w) => ('von' in w && 'bis' in w ? [{ ...w, x: w.x + 1198, y: w.y - 445, von: [w.von[0] + 1198, w.von[1] - 445], bis: [w.bis[0] + 1198, w.bis[1] - 445] } as Wahrzeichen] : []));
const MIDDELFART_BLOECKE: P[] = [[354, -270], [316, -281], [282, -268], [247, -259], [266, -313]];
const MIDDELFART_HAUS: PlanConfig['einzelhaus'] = [{ x: 505, y: -310, r: 25, wand: '#7b858a', dach: '#6c757a', h: 13 },
  // Jollehuse auf der Mole des Gammel Havn: schwarz geteerte Holzschuppen, nach Fotos (marinaguide.dk/middelfart-gammel-havn, gesehen 2026-12-31); Höhe geschätzt
  ...([[-148, -67], [-175, -54], [-134, -74], [-218, -86]] as const).map(([x, y]) => ({ x, y, r: 4, wand: '#26282a', dach: '#2c2d2f', h: 2.8 })),
  // Nyhavn: weiße Wohnblöcke mit Flachdach an der Promenade westlich der KulturØen, nach Fotos (nyhavn2middelfart.dk, nyhavn1.dk, gesehen 2026-12-31); Höhe geschätzt
  ...MIDDELFART_BLOECKE.map(([x, y]) => ({ x, y, r: 5, wand: '#f1f1ee', dach: '#cfd0cc', h: 13 }))];
const SVENDBORG_TIEF: PlanConfig['fairways'] = [
  { line: [[-325, -120], [-325, -420]], w: 50, depth: 3, luecke: true }, { line: [[-440, -295], [-340, -295]], w: 60, depth: 3, luecke: true },
];

/** Fahrwege passierender Schiffe: Linie nach der Tiefenkarte in den Strom gelegt, außerhalb des Plans nach dem fernen Ufer verlängert; `spur` ist der Abstand jeder
 *  Richtung von der Mitte. Welche Schiffe fahren, ist nach dem Revier ausgesucht, nicht nach einem Fahrplan (Modell). scripts/test-hafen.ts prüft Land, Boote, Tonnen und Tiefe */
const VERKEHR: Record<string, Fahrweg[]> = {
  hamburg: [{ weg: [[-1325, -62], [-938, -46], [-614, -83], [-278, -290], [-240, -330], [-150, -396], [-40, -440], [118, -480], [598, -680], [838, -770], [1030, -800], [1469, -814]], spur: 42, schiffe: ['container', 'hafenfaehre', 'schlepper', 'frachter', 'polizei', 'binnenschiff'] }],
  wedel: [{ weg: [[-1900, -300], [-480, -305], [-324, -380], [-85, -537], [17, -570], [1104, -558], [1440, -572], [1560, -620], [1900, -880]], spur: 60, schiffe: ['container', 'frachter', 'schlepper', 'polizei'] }],
  glueckstadt: [{ weg: [[-632, 1233], [-853, 993], [-886, 825], [-856, 705], [-790, 585], [-449, 237], [-328, 94], [-298, 37], [-285, -54], [-315, -279], [-250, -879], [-37, -1335]], spur: 35, schiffe: ['frachter', 'schlepper', 'binnenschiff', 'kutter'] }],
  cuxhaven: [{ weg: [[-900, 1500], [-236, 1021], [200, 690], [420, 390], [560, 20], [800, -400], [954, -700], [1294, -1171]], spur: 55, schiffe: ['container', 'kutter', 'frachter', 'seenotretter', 'schlepper'] }],
  stromkaje: [{ weg: [[1080, -1280], [560, -355], [230, 230], [-330, 1225]], spur: 60, schiffe: ['container', 'schlepper', 'frachter', 'seenotretter', 'container', 'kutter'], zuerst: 'container' }],
  bremerhaven: [{ weg: [[-1470, 1500], [-1440, 915], [-1354, 723], [-841, 207], [-745, 43], [-690, -165], [-600, -480], [-480, -717], [-462, -1377]], spur: 45, schiffe: ['container', 'schlepper', 'seenotretter', 'frachter', 'kutter'] }],
  // Die Fähre legt auf der Vegesacker Seite in der Bucht neben ihrem Ponton an (OpenStreetMap), gegenüber am Ufer von Lemwerder (Stelle geschätzt)
  harriersand: [{ weg: [[-680, -1400], [-620, -603], [-430, 0], [-190, 600], [10, 1134], [70, 1400]], spur: 35, schiffe: ['frachter', 'binnenschiff', 'schlepper', 'polizei'] }],
  vegesack: [{ weg: [[-1579, 237], [-823, 162], [-571, 109], [-391, 48], [-259, -15], [45, -230], [136, -320], [204, -415], [358, -751], [421, -1015], [440, -1400]], spur: 28, schiffe: ['frachter', 'schlepper', 'binnenschiff', 'polizei'] },
    { weg: [[168, -142], [48, -385]], schiffe: ['weserfaehre'], pendel: { halt: 45 } }],
  // hinein auf der Westseite, vor der Hafenspitze gewendet und auf der Ostseite wieder hinaus
  flensburg: [{ weg: [[60, 1500], [-90, 1000], [-125, 700], [-90, 430], [-62, 250], [-50, 60], [-48, -40], [-10, -85], [28, -40], [22, 60], [0, 250], [15, 430], [-30, 700], [0, 1000], [150, 1500]], einbahn: true, zuerst: 'dampfer', schiffe: ['dampfer', 'segler', 'dampfer', 'ausflugDe'] }],
  'svendborg-stadt': [{ weg: [[1613, 652], [1353, 577], [1185, 481], [1053, 477], [914, 540], [765, 553], [690, 535], [558, 430], [393, 330], [378, 259], [375, 80], [205, -197], [18, -420], [-63, -497], [-219, -586], [-420, -647], [-588, -742], [-735, -800], [-999, -810]], spur: 20, schiffe: ['sundfaehre', 'kutterDk', 'segler'] }],
  norderney: [{ weg: [[-1670, -906], [-306, -887], [-222, -852], [-150, -797], [85, -569], [219, -384], [289, -325], [343, -304], [594, -257], [960, -255]], spur: 24, schiffe: ['inselfaehre', 'kutter', 'seenotretter', 'fischt'] }],
  korcula: [{ weg: [[-1662, 600], [-202, 599], [-82, 558], [134, 400], [300, 380], [1473, 380]], spur: 40, schiffe: ['ausflug', 'segler'] }],
  split: [{ weg: [[-1674, -795], [37, -795], [337, -870], [1569, -897]], spur: 40, schiffe: ['ausflug', 'segler'] }],
  enkhuizen: [{ weg: [[1416, 683], [1144, 610], [1000, 510], [820, 406], [545, 234], [430, 124], [196, -45], [-200, -380], [-262, -474], [-300, -560], [-437, -640], [-546, -810], [-575, -1150]], spur: 28, schiffe: ['plattboden', 'binnenschiff', 'segler'] }],
  vlissingen: [{ weg: [[-1474, -505], [-843, -560], [-531, -600], [-159, -719], [1305, -721], [1500, -664]], spur: 45, schiffe: ['container', 'binnenschiff', 'frachter', 'plattboden'] }],
  // Übrige Häfen (2026-12-29): Linie durch das tiefste freie Wasser vor der Einfahrt gesucht, von Rand zu Rand mit Abstand zu Land, Stegen, Tonnen und Startplatz
  faaborg: [{ weg: [[709, -1257], [207, -769], [-318, -259], [-738, -64], [-1146, 125]], spur: 30, schiffe: ['sundfaehre', 'kutterDk', 'segler'] }],
  'faaborg-stadt': [{ weg: [[1068, -1092], [447, -769], [-333, -364], [-738, -214], [-1207, -41]], spur: 30, schiffe: ['sundfaehre', 'kutterDk', 'segler'] }],
  aeroeskoebing: [{ weg: [[1290, -770], [818, -253], [338, 272], [338, 707], [263, 827], [157, 996]], spur: 22, schiffe: ['sundfaehre', 'kutterDk', 'segler'] }],
  middelfart: [{ weg: [[1317, -65], [807, 139], [-393, 619], [-1043, 879]], spur: 30, schiffe: ['frachter', 'kutterDk', 'segler'] }],
  'middelfart-nyhavn': [{ weg: [[807, -86], [-813, 379], [-1006, 434]], spur: 16, schiffe: ['frachter', 'kutterDk', 'segler'] }],
  'middelfart-marina': [{ weg: [[425, -989], [31, -681], [-719, -96], [-995, 119]], spur: 30, schiffe: ['frachter', 'kutterDk', 'segler'] }],
  soenderborg: [{ weg: [[537, -894], [-84, -570], [-1179, 0], [-1489, 161]], spur: 30, schiffe: ['kutterDk', 'segler'] }],
  egernsund: [{ weg: [[379, -1237], [-262, -957], [-952, -657], [-1319, -498]], spur: 30, schiffe: ['kutterDk', 'segler'] }],
  troense: [{ weg: [[1149, -528], [826, -292], [436, -7], [31, -7], [-59, -127], [-164, 293], [-239, 833], [-254, 848]], spur: 22, schiffe: ['kutterDk', 'segler'] }],
  bagenkop: [{ weg: [[-1240, -264], [-685, 163], [-100, 613], [58, 735]], spur: 30, schiffe: ['kutterDk', 'segler'] }],
  kerteminde: [{ weg: [[1048, -774], [820, -112], [490, 848], [425, 1037]], spur: 30, schiffe: ['kutterDk', 'segler'] }],
  stubbekoebing: [{ weg: [[-1275, 57], [-827, 278], [328, 848], [956, 1158]], spur: 29, schiffe: ['kutterDk', 'segler'] }],
  langballigau: [{ weg: [[1408, -95], [794, 241], [-166, 766], [-780, 1102]], spur: 30, schiffe: ['segler', 'ausflugDe', 'kutter'] }],
  hoernum: [{ weg: [[269, -1205], [323, -1013], [698, 307], [863, 412], [1454, 788]], spur: 30, schiffe: ['kutter', 'ausflugDe', 'seenotretter'] }],
  borkum: [{ weg: [[-25, -1301], [300, -681], [615, -81], [615, 39], [855, 384], [1255, 959]], spur: 22, schiffe: ['kutter', 'fischt'] }],
  helgoland: [{ weg: [[-189, -920], [458, -653], [713, -548], [1360, -282]], spur: 30, schiffe: ['frachter', 'kutter', 'seenotretter'] }],
  oudeschild: [{ weg: [[-359, -1156], [71, -604], [386, -199], [491, -169], [1164, 24]], spur: 22, schiffe: ['plattboden', 'segler'] }],
  terschelling: [{ weg: [[-912, -1219], [-319, -847], [206, -517], [866, -232], [1508, 46]], spur: 30, schiffe: ['plattboden', 'segler'] }],
  medemblik: [{ weg: [[-535, 501], [-85, 501], [50, 501], [750, 501]], spur: 30, schiffe: ['plattboden', 'segler'] }],
  stavoren: [{ weg: [[535, -1680], [76, -1151], [-1004, 94], [-1462, 623]], spur: 30, schiffe: ['plattboden', 'binnenschiff', 'segler'] }],
  hoorn: [{ weg: [[791, -1181], [176, -847], [-874, -277], [-1138, -134]], spur: 30, schiffe: ['plattboden', 'segler'] }],
  hindeloopen: [{ weg: [[-1366, -693], [-898, -172], [17, 848], [484, 1369]], spur: 22, schiffe: ['plattboden', 'segler'] }],
  rovinj: [{ weg: [[-1167, -563], [-749, -1], [-269, 644], [-14, 734], [599, 950]], spur: 30, schiffe: ['ausflug', 'segler'] }],
  hvar: [{ weg: [[118, -1351], [55, -653], [25, -323], [-320, -128], [-815, 22], [-1485, 225]], spur: 30, schiffe: ['ausflug', 'segler'] }],
  komiza: [{ weg: [[282, -1349], [-56, -736], [-611, 269], [-776, 164], [-1367, -212]], spur: 30, schiffe: ['ausflug', 'segler'] }],
  bol: [{ weg: [[-1187, -880], [-535, -626], [890, -71], [1170, 38]], spur: 16, schiffe: ['ausflug', 'segler'] }],
  dubrovnik: [{ weg: [[-1004, -653], [-304, -653], [-214, -653], [486, -653]], spur: 30, schiffe: ['ausflug', 'segler'] }],
  gruz: [{ weg: [[-1229, 438], [-945, 533], [0, 848], [48, 864]], spur: 22, schiffe: ['ausflug', 'segler'] }],
  cavtat: [{ weg: [[-1140, -257], [-864, 386], [-729, 701], [-453, 1345]], spur: 30, schiffe: ['ausflug', 'segler'] }],
  rab: [{ weg: [[-204, -1509], [-334, -822], [-484, -27], [-1069, 573], [-1558, 1075]], spur: 30, schiffe: ['ausflug', 'segler'] }],
  krk: [{ weg: [[-525, -1055], [66, -681], [801, -216], [970, -109]], spur: 30, schiffe: ['ausflug', 'segler'] }],
  velilosinj: [{ weg: [[-1176, 684], [-476, 684], [-161, 684], [539, 684]], spur: 30, schiffe: ['ausflug', 'segler'] }],
  lopud: [{ weg: [[-1216, 285], [-863, 639], [-818, 684], [-323, 1179]], spur: 30, schiffe: ['ausflug', 'segler'] }],
};

const EINTRAEGE: Omit<PlanConfig, 'data'>[] = [
  {
    id: 'aeroeskoebing', schiffe: AEROESKOEBING_SCHIFFE, stadtkai: true, name: 'Ærøskøbing', laden: () => import('./aeroeskoebing.json'), naturufer: true, dunst: 0.0005, flaggen: DK_FLOTTE,
    // Badehäuschen auf der Landzunge am Vesterstrand: jedes einzeln in OpenStreetMap, Aussehen nach Fotos (visitdenmark.com, bolius.dk, gesehen 2026-12-27)
    badehuetten: [-700, 540, -430, 870],
    // Kirche: Lage aus OpenStreetMap, Turm mit Laternenspitze nach Beschreibung; Höhe und Farbe angenommen
    wahrzeichen: [{ art: 'kirchturm', x: -44.5, y: -474, psiDeg: 3, b: 7, h: 17, helm: 11, dach: '#3f444a', wand: '#e9e1cd', laterne: true }],
    // Start am Abzweig vom Møllegab: geradeaus nach Südwest durch die betonnte Rinne zur Marina (rote Tonnen an Backbord, die
    // grüne an Steuerbord, dann zwischen den Molenfeuern hindurch), nach Süden auf der Richtlinie 196° in den alten Hafen.
    // Tiefe der Rinne ist ein Richtwert (geschätzt); die Lage folgt den Tonnen aus OpenStreetMap
    start: { x: 140, y: 333, psiDeg: 199 },
    startAufgabe: { x: -62, y: 271, psiDeg: 207 },
    startQuay: { x: 78, y: 0, psiDeg: 268 },
    fairways: [{ line: [[190, 350], [109, 322], [59, 313], [5, 294], [-38, 284], [-129, 236]], w: 28, depth: 3.5 }],
    box: [-160, 134], boxText: 'in der Marina nördlich der Stadt, an einem der mittleren Stege',
    quay: [55, -196], quayText: 'im alten Hafen an der Südkaje',
    hinweis: `Zur Marina geht es durch die betonnte Rinne nach Westen, in den alten Hafen geradeaus nach Süden. ${OSTSEE}`,
  },
  {
    id: 'marstal', stadtkai: true, schiffe: MARSTAL_SCHIFFE, einzelhaus: MARSTAL_HAUS, name: 'Marstal', laden: () => import('./marstal.json'), naturufer: true, dunst: 0.0005, flaggen: DK_FLOTTE,
    // Kirche: Lage aus OpenStreetMap; Höhe und Farben des Turms angenommen
    wahrzeichen: [{ art: 'kirchturm', x: -838, y: 729, psiDeg: 13, b: 7, h: 17, helm: 10, dach: '#3f444a', wand: '#ece7da' }],
    // Einfahrt im Norden an der Werft, zwischen dem Kopf der langen Mole (≈ −430/880) und der Landzunge (≈ −470/880). Start im betonnten
    // Fahrwasser östlich davor, Kurs West auf die Einfahrt zu
    start: { x: -330, y: 900, psiDeg: 175 },
    // im Fahrwasser hinter der Mole, kurz vor den Stegen
    startAufgabe: { x: -355, y: 320, psiDeg: 280 },
    // betonntes Fahrwasser von Südosten zur Einfahrt, dann zwischen Stadtkai und den roten Baken (Backbord beim Einlaufen, an der Mole) nach Süden
    // ins Becken. Beides steht in Danmarks Dybdemodel (flachste Stelle auf der Mitte 2,8 m)
    // Søndre Løb: gebaggerte, betonnte Rinne (kyst.dk, Genehmigung 2025-6085); Danmarks Dybdemodel zeigt zwischen den Tonnen nur 1 bis 2 m. Tiefe geschätzt
    fairways: [{ line: [[300, 430], [362, 326], [549, 104], [620, 20]], w: 30, depth: 2.5, luecke: true }],
    box: [-374.5, 151.5], boxText: 'an einem der langen Stege vor dem Kai',
    quay: [-414.5, 68.5], quayText: 'am Kai zwischen zwei Stegen',
    hinweis: `Hinter der Einfahrt führt das Fahrwasser zwischen Stadtkai und roten Baken nach Süden, neben den Baken wird es flach. Der Strom quer vor der Einfahrt fehlt, die Fähre fährt nicht. ${OSTSEE}`,
  },
  {
    id: 'faaborg', stadtkai: true, name: 'Faaborg (Westbecken)', liegeplatz: { hafen: 'faaborg', name: 'Westbecken' }, laden: () => import('./faaborg.json'), naturufer: true, fachwerk: 0.4, einzelhaus: FAABORG_HAUS, schiffe: FAABORG_SCHIFFE, pflaster: FAABORG_PFLASTER, dunst: 0.0005, flaggen: DK_FLOTTE,
    // von Süden durch die gebaggerte Rinne zwischen den Molenköpfen
    start: { x: -12, y: -262, psiDeg: 105 },
    box: [55, -118], boxText: 'im mittleren Becken',
    quay: [20, -186], quayText: 'am langen Steg an der Südmole des mittleren Beckens',
    // Klokketårn: Lage und Grundriss aus OpenStreetMap, Höhe geschätzt, Bauform vereinfacht
    wahrzeichen: [{ art: 'glockenturm', x: 565.2, y: -69.8, psiDeg: -1, b: 9, h: 30 }],
    hinweis: `Von Süden geht es zwischen den Molenköpfen ins mittlere Becken. ${OSTSEE}`,
  },
  {
    id: 'faaborg-stadt', stadtkai: true, name: 'Faaborg (Stadthafen)', liegeplatz: { hafen: 'faaborg', name: 'Stadthafen' }, laden: () => import('./faaborg.json'), naturufer: true, fachwerk: 0.4, einzelhaus: FAABORG_HAUS, schiffe: FAABORG_SCHIFFE, pflaster: FAABORG_PFLASTER, dunst: 0.0005, flaggen: DK_FLOTTE,
    // von Südwesten zwischen Westmole und Wellenbrecher in den Yderhavn, dann nach Norden ins alte Becken unterhalb der Altstadt
    start: { x: 120, y: -345, psiDeg: 42 },
    startAufgabe: { x: 250, y: -200, psiDeg: 100 },
    box: [255, -70], boxText: 'im alten Hafenbecken an einem der Stege vor der Altstadt',
    quay: [318, -32], quayText: 'am Kai vor der Altstadt',
    // Klokketårn: Lage und Grundriss aus OpenStreetMap, Höhe geschätzt, Bauform vereinfacht
    wahrzeichen: [{ art: 'glockenturm', x: 565.2, y: -69.8, psiDeg: -1, b: 9, h: 30 }],
    hinweis: `Hinter dem Becken liegt die Altstadt mit dem gelben Klokketårn. Die Fähren nach Lyø, Avernakø und Søby liegen fest am Anleger, die Tiefen sind geschätzt. ${OSTSEE}`,
  },
  {
    id: 'middelfart', stadtkai: true, name: 'Middelfart (Gammel Havn)', liegeplatz: { hafen: 'middelfart', name: 'Gammel Havn' }, laden: () => import('./middelfart.json'), naturufer: true, fachwerk: 0.3, dunst: 0.0005, flaggen: DK_FLOTTE,
    wahrzeichen: MIDDELFART_BAUTEN, einzelhaus: MIDDELFART_HAUS, flachdach: [[507, -313], ...MIDDELFART_BLOECKE],
    // aus dem Snævringen von Nordosten zwischen dem grünen Feuer und der langen Mole hinein
    start: { x: -90, y: 130, psiDeg: 222 },
    fairways: [{ line: [[-90, 130], [-190, 30], [-222, -15], [-221, -46], [-200, -62], [-135, -96]], w: 16, depth: 4 }],
    box: [0, 0], boxText: '',
    quay: [-150, -108], quayText: 'am Südkai vor den alten Häusern',
    // Boote mit Rang im Kulturhafen: Lage erfunden, Maße geschätzt
    schiffe: [{ art: 'segler', x: -178, y: -65, psiDeg: 153, l: 17, b: 4.6, farbe: '#20242a', masten: 2 }, { art: 'segler', x: -156, y: -76, psiDeg: 153, l: 14, b: 4.2, farbe: '#e9e5da', masten: 1 }],
    hinweis: `Der alte Hafen von 1837 ist heute ein Kulturhafen für Holzboote. Im Snævringen läuft oft kräftiger Strom quer zur Einfahrt; stell ihn dir unter „Böen, Strom“ ein. Tiefe im Becken: Richtwert. ${OSTSEE}`,
  },
  {
    id: 'middelfart-nyhavn', stadtkai: true, name: 'Middelfart (Nyhavn)', liegeplatz: { hafen: 'middelfart', name: 'Nyhavn' }, laden: () => import('./middelfart.json'), naturufer: true, fachwerk: 0.3, dunst: 0.0005, flaggen: DK_FLOTTE,
    wahrzeichen: MIDDELFART_BAUTEN, einzelhaus: MIDDELFART_HAUS, flachdach: [[507, -313], ...MIDDELFART_BLOECKE],
    start: { x: 420, y: -70, psiDeg: -35 },
    fairways: [{ line: [[420, -70], [520, -150], [546, -195], [549, -220], [558, -262]], w: 14, depth: 4 }],
    box: [590, -262], boxText: 'an einem der beiden Stege im Osten',
    quay: [512, -266], quayText: 'am Steg rund um das Kulturhaus',
    hinweis: `Mitten im Becken steht das Kulturhaus auf einer runden Insel. Vor der Einfahrt läuft oft kräftiger Strom; stell ihn dir unter „Böen, Strom“ ein. Tiefe im Becken: Richtwert. ${OSTSEE}`,
  },
  {
    id: 'kongebro', name: 'Kongebro', laden: () => import('./kongebro.json'), naturufer: true, dunst: 0.0005, flaggen: DK_FLOTTE, wahrzeichen: KONGEBRO_BAUTEN,
    start: { x: 190, y: 170, psiDeg: 215 }, startAufgabe: { x: 70, y: 105, psiDeg: 220 },
    // Einfahrt nach Norden, elf Meter zwischen den Molenköpfen (OpenStreetMap); 2,0 bis 2,4 m je nach Quelle (visitdenmark.com, seame.com, gelesen 2026-12-29)
    fairways: [{ line: [[190, 170], [70, 105], [12, 58], [5.5, 38], [4.5, 22], [12, 4], [42, -18], [66, -36]], w: 9, depth: 2.4 }],
    box: [45, -5], boxText: 'an der Mole im kleinen Hafen', quay: [25, -20], quayText: 'am Landsteg im kleinen Hafen',
    hinweis: `Kleiner Hafen am Waldrand gleich neben der alten Lillebæltbrücke. Die Einfahrt ist schmal und flach. Im Snævringen läuft oft kräftiger Strom; stell ihn dir unter „Böen, Strom“ ein. ${OSTSEE}`,
  },
  {
    id: 'middelfart-marina', name: 'Middelfart Marina', laden: () => import('./middelfart-marina.json'), naturufer: true, dunst: 0.0005, flaggen: DK_FLOTTE,
    // vom Fænøsund aus Nordwest hinter die lange Mole mit dem grünen Feuer; nördlich davon ist es flach
    start: { x: -330, y: 60, psiDeg: -8 },
    fairways: [{ line: [[-330, 60], [-150, 22], [-60, 45], [60, 40], [130, -10], [190, -60]], w: 24, depth: 3 }],
    box: [130, -60], boxText: 'an einem der Stege an der langen Mole',
    quay: [140, 78], quayText: 'am Kopf des nördlichen Stegs',
    hinweis: `Große Marina am Fænøsund mit rund 500 Plätzen. Nördlich der Einfahrt wird es schnell flach. ${OSTSEE}`,
  },
  // ── Flensburger Förde ──
  // Kirchtürme Flensburg: Lage aus OpenStreetMap; St. Nikolai fast 90 m (ostsee.de), davon rund 60 m Schaft geschätzt, die übrigen Höhen geschätzt
  {
    id: 'flensburg', stadtkai: true, name: 'Flensburg (Hafenspitze)', liegeplatz: { hafen: 'flensburg', name: 'Hafenspitze' }, land: 'DE', ostsee: true, laden: () => import('./flensburg.json'), gastro: FLENSBURG_GASTRO, abstellplatz: FLENSBURG_PARK, parkflaeche: FLENSBURG_FLAECHE, bekannt: LILLE_SVEA, hausfarben: FLENSBURG_FARBEN, dunst: 0.0005, flaggen: FOERDE, wahrzeichen: FLENSBURG_BAUTEN, schiffe: FLENSBURG_SCHIFFE, windraeder: FLENSBURG_WIND,
    // Terrasse auf dem Wasser: offenes Deck mit vier Zeltdächern; Arbeitsfloß und Fingersteg am Museumshafen (Luftbild DOP20)
    offenesDeck: [[68, -422]], floss: FLENSBURG_FLOSS,
    einzelhaus: [{ x: 98, y: -418, r: 16, wand: '#c9b08a', dach: '#b5623a', h: 5 }],
    start: { x: -25, y: 330, psiDeg: -90 }, startAufgabe: { x: -20, y: 40, psiDeg: -90 },
    box: [85, -140], boxText: 'an den Stegen am Ostufer',
    quay: [-121, -60], quayText: 'an der Schiffbrücke vor der Altstadt',
    hinweis: `Links die Altstadt mit Kompagnietor und St. Marien, rechts die Stege vor dem Hang von St. Jürgen. Hier ist der Salondampfer Alexandra von 1908 zu Hause. Welche Segler am Bohlwerk liegen, ist erfunden. ${OSTSEE}`,
  },
  {
    id: 'flensburg-museum', stadtkai: true, name: 'Flensburg (Museumshafen)', liegeplatz: { hafen: 'flensburg', name: 'Museumshafen' }, land: 'DE', ostsee: true, laden: () => import('./flensburg.json'), gastro: FLENSBURG_GASTRO, abstellplatz: FLENSBURG_PARK, parkflaeche: FLENSBURG_FLAECHE, bekannt: LILLE_SVEA, hausfarben: FLENSBURG_FARBEN, dunst: 0.0005, flaggen: FOERDE, wahrzeichen: FLENSBURG_BAUTEN, schiffe: FLENSBURG_SCHIFFE, windraeder: FLENSBURG_WIND,
    // Terrasse auf dem Wasser: offenes Deck mit vier Zeltdächern; Arbeitsfloß und Fingersteg am Museumshafen (Luftbild DOP20)
    offenesDeck: [[68, -422]], floss: FLENSBURG_FLOSS,
    einzelhaus: [{ x: 98, y: -418, r: 16, wand: '#c9b08a', dach: '#b5623a', h: 5 }],
    start: { x: -25, y: 330, psiDeg: -90 },
    box: [0, 0], boxText: '',
    quay: [-115, 71], quayText: 'am Bohlwerk hinter den alten Seglern',
    hinweis: `Am Bohlwerk liegen Gaffelsegler und Arbeitsboote aus der Zeit vor dem Motor; welche es sind, ist hier erfunden. ${OSTSEE}`,
  },
  {
    id: 'quellental', name: 'Glücksburg (Quellental)', land: 'DE', ostsee: true, laden: () => import('./quellental.json'), gastro: QUELLENTAL_GASTRO, abstellplatz: QUELLENTAL_PARK, parkflaeche: QUELLENTAL_FLAECHE, hausfarben: ZIEGEL_FARBEN, naturufer: true, dunst: 0.0005, flaggen: FOERDE, windraeder: wind([[2814, -384], [670, -3164]]),
    start: { x: 110, y: 380, psiDeg: -80 },
    fairways: [{ line: [[110, 380], [165, 190], [170, 114], [135, 84], [60, 90], [10, 68], [-50, 32]], w: 18, depth: 2.6 }],
    box: [95, 45], boxText: 'an der Zollhausbrücke',
    quay: [-50, 60], quayText: 'am Steg innen an der Mole',
    hinweis: `Großer Yachthafen unter Buchen, gleich neben dem Strand von Glücksburg. Tiefe im Hafen: Richtwert. ${OSTSEE}`,
  },
  {
    id: 'bockholmwik', name: 'Bockholmwik', ausleger: true, abstellplatz: BOCKHOLMWIK_PARK, parkflaeche: BOCKHOLMWIK_FLAECHE, land: 'DE', ostsee: true, laden: () => import('./bockholmwik.json'), hausfarben: ZIEGEL_FARBEN, naturufer: true, dunst: 0.0005, flaggen: FOERDE, windraeder: [{ x: 13, y: -924, nabe: 12.4, rotor: 5.3 }, ...wind([[-3148, 445]])],
    start: { x: -330, y: 215, psiDeg: -50 },
    fairways: [{ line: [[-330, 215], [-215, 70], [-150, 28], [-106, 32], [-98, 70], [-50, 80], [-10, 92]], w: 14, depth: 2.6 }],
    box: [-72, 62], boxText: 'an den Schwimmstegen',
    quay: [-121, 76], quayText: 'außen am westlichen Schwimmsteg',
    // Nach dem Luftbild DOP20 (© GeoBasis-DE/LVermGeo SH/CC BY 4.0, gelesen 2026-12-29) und dem Hinweis eines Ortskundigen: Boxen nur innen am Nordsteg und
    // beiderseits der beiden Mittelstege, außen liegt man längsseits. Frei bleiben Einfahrt und Durchgang am grünen Feuer, der Steg zum Land und innen der Oststeg
    ohneBoxen: [[-115, 75], [-85, 42], [-79, 23], [-66, -30], [-55, -80], [-45, -110], [5, 100], [16, 58], [22, 34]],
    freihalten: [
      [[-114, 80], [-79, 86], [-78, 54], [-71, 43], [-66, 30], [-80, 30], [-86, 44], [-104, 44], [-112, 52]],
      [[-97, 9], [-76.5, 9], [-73, -2], [-35, -2], [-20, -100], [-70, -125], [-97, -60]],
      [[-16, 106], [2, 112], [8, 90], [-8, 86]], [[3, 64], [15, 64], [19, 47], [6, 47]],
    ],
    hinweis: `Die Schwimmstege liegen wie eine Insel vor dem Ufer, eine lange Brücke führt an Land. Östlich davon liegt eine Sandbank, komm darum von Westen. Tiefe im Hafen: mindestens 2,50 m laut Hafenangabe. ${OSTSEE}`,
  },
  {
    id: 'langballigau', name: 'Langballigau', land: 'DE', ostsee: true, laden: () => import('./langballigau.json'), hausfarben: ZIEGEL_FARBEN, naturufer: true, dunst: 0.0005, flaggen: FOERDE, windraeder: [{ x: -2392, y: 99, nabe: 12.4, rotor: 5.3 }],
    einzelhaus: LANGBALLIGAU_HAUS, gastro: LANGBALLIGAU_GASTRO, flachdach: [[101, 30], [99, 9], [125, -15]],
    // Kaje mit Vorplatz und Parkplatz hinter den Buden
    pflaster: [[[70.5, 92], [78, 92], [80, 50], [110, 21], [150, 24], [152, -12], [136, -24], [100, -36], [84, -46], [70, -52], [58, -70], [44, -70], [38, -50.5], [71.5, -42.8], [74.4, -38.7], [74.6, -21.8], [71, 62.5]]],
    start: { x: 25, y: 330, psiDeg: -85 },
    fairways: [{ line: [[25, 330], [45, 180], [56, 90], [52, 40], [32, 0], [31, -18], [29, -36]], w: 14, depth: 2.6 }],
    box: [0, -40], boxText: 'an einem der beiden Stege in der Mitte',
    quay: [67, 25], quayText: 'an der Ostkaje vor den Buden',
    hinweis: `Kleiner Fischer- und Yachthafen in der Mündung der Langballigau. Die Seebrücke vor der Einfahrt gehört den Ausflugsschiffen. Tiefe im Hafen: Richtwert. ${OSTSEE}`,
  },
  {
    // Gelting-Mole und Wackerballig in einer Szene mit gemeinsamem Start in der Bucht (vorher zwei Einträge, Wunsch des Eigners); alter Link ?hafen=wackerballig führt hierher
    id: 'gelting', name: 'Gelting-Mole und Wackerballig', land: 'DE', ostsee: true, laden: () => import('./gelting.json'), abstellplatz: GELTING_PARK, parkflaeche: GELTING_FLAECHE, hausfarben: ZIEGEL_FARBEN, naturufer: true, dunst: 0.0005, flaggen: FOERDE, windraeder: GELTING_WIND,
    // Wackerballig: Haus auf dem Ponton mit rotem Dach, auf der Westseite eine Terrasse; vor der Einfahrt liegt ein alter Lastkahn als Wellenbrecher (Luftbild DOP20)
    offenesDeck: [[588, 173]], prahm: [[531, 319]],
    gastro: [{ art: 'tische', x: 585, y: 168.5, n: 4, a: [3.2, 0.2], m: 3, b: [0, 2.9], platte: '#8a8f92', gaeste: 0.4 }],
    start: { x: 265, y: 175, psiDeg: 180 },
    fairways: [
      { line: [[265, 175], [130, 150], [45, -10], [-5, -80], [-48, -103], [-85, -135], [-180, -135]], w: 20, depth: 3 },
      { line: [[265, 175], [400, 200], [478, 262], [515, 292], [545, 305], [582, 312], [587, 260]], w: 14, depth: 2.8 },
    ],
    box: [-75, -195], boxText: 'an einem der langen Stege der Gelting-Mole',
    quay: [-200, -121], quayText: 'am Steg innen an der Mole',
    hinweis: `Zwei Häfen in der Geltinger Bucht: Im Westen die Gelting-Mole, wo früher die Fähre nach Faaborg ablegte, im Osten der Inselhafen Wackerballig, zu dem eine rund 250 m lange Brücke vom Strand führt. Ringsum ist die Bucht flach. Tiefe an der Mole 2,50 bis 3,50 m laut Hafenangabe, in Wackerballig Richtwert. ${OSTSEE}`,
  },
  {
    id: 'schleimuende', name: 'Schleimünde', land: 'DE', ostsee: true, laden: () => import('./schleimuende.json'), hausfarben: ZIEGEL_FARBEN, naturufer: true, dunst: 0.0005, flaggen: FOERDE,
    // Leuchtturm (1871) auf der Nordmole: 14,3 m, weiß mit grünem Band und grüner Laterne (de.wikipedia.org, gelesen 2026-12-29), Breite nach dem Foto dort
    wahrzeichen: [{ art: 'leuchtturm', x: 306.8, y: -35.2, psiDeg: 0, b: 4.4, h: 14.3, rund: ['#f1f1ec', '#1f8a48', '#f1f1ec'], laterne: '#1f8a48' }],
    // Olpenitz im Süden ist ein eigener Hafen
    ohnePlaetze: [{ x0: -1200, y0: -1200, x1: 400, y1: -400 }],
    // von See kommend vor den Molen
    start: { x: 520, y: -140, psiDeg: 172 }, startAufgabe: { x: 130, y: 20, psiDeg: 145 },
    // Fahrwasser zwischen den Molen und Einfahrt von Süden zwischen den beiden Steinschüttungen, Tiefen geschätzt
    fairways: [{ line: [[520, -140], [380, -115], [290, -88], [190, -20], [90, 50], [-80, 125], [-250, 202], [-500, 290], [-803, 380]], w: 60, depth: 5 },
      { line: [[90, 50], [62, 95], [60, 140], [66, 170], [84, 192]], w: 14, depth: 2.8 }],
    box: [92, 185], boxText: 'an den Stegen im kleinen Hafen', quay: [100, 155], quayText: 'am langen Holzsteg',
    hinweis: `Hinter der Mole mit dem grün-weißen Leuchtturm liegt der kleine Hafen der Lotseninsel. Er ist nur vom Wasser aus zu erreichen. Die Strömung in der Mündung fehlt hier. ${OSTSEE}`,
  },
  {
    id: 'maasholm', name: 'Maasholm', land: 'DE', ostsee: true, laden: () => import('./maasholm.json'), hausfarben: ZIEGEL_FARBEN, naturufer: true, dunst: 0.0005, flaggen: FOERDE,
    // Seenotretter der 20-Meter-Klasse am Steg vor dem Rettungsschuppen (Station laut OpenStreetMap, genaue Lage am Steg geschätzt)
    schiffe: [{ art: 'dampfer', form: 'seenotretter', x: -80.6, y: -262, psiDeg: -86, l: 19.9, b: 5, farbe: '#f1f1ec', flagge: 'DE' }],
    // Platz des Seenotretters
    ohnePlaetze: [{ x0: -91, y0: -280, x1: -68, y1: -228 }],
    start: { x: -20, y: -660, psiDeg: 105 }, startAufgabe: { x: -58, y: -500, psiDeg: 100 },
    // Einfahrt zwischen den beiden Molenfeuern, links in den Fischereihafen, rechts durch die Lücke im Außensteg; Tiefen geschätzt
    fairways: [{ line: [[-20, -660], [-50, -540], [-61, -468], [-40, -446], [5, -452], [25, -440], [30, -424], [52, -422], [81, -424], [86, -345]], w: 14, depth: 2.8 },
      { line: [[-61, -468], [-62, -400], [-62, -337], [-66, -300], [-62, -258], [-45, -246]], w: 11, depth: 2.8 }],
    box: [83, -340], boxText: 'an den Stegen im Yachthafen', quay: [-40, -236], quayText: 'am Kai im Fischereihafen',
    hinweis: `Fischerdorf auf einer Halbinsel in der Schlei. Zwischen den Molenfeuern geht es links in den Fischereihafen, rechts zu den Yachtstegen. ${OSTSEE}`,
  },
  {
    id: 'ochseninseln', name: 'Ochseninseln', laden: () => import('./ochseninseln.json'), naturufer: true, dunst: 0.0005,
    // Annies Kiosk: ein Geschoss, gelbe Holzwände, rot (Fotos); auf Store Okseø stehen seit 2020 nur noch kleine Schutzhütten aus Holz
    einzelhaus: [{ x: -433, y: 238, wand: '#e9c33c', dach: '#a8322a', h: 3.4 }, { x: 340, y: 60, r: 120, wand: '#6f5a41', dach: '#4b4238', h: 2.6 }],
    // Beide Inseln sind bis an den Strand dicht mit hohen Laubbäumen bewachsen (Fotos auf commons.wikimedia.org, gesehen 2026-12-28)
    dichterWald: [[-130, -160, 120, 100], [240, -150, 600, 75]], flaggen: FOERDE, windraeder: wind([[-1, 4068], [190, 4130], [382, 4194]]),
    start: { x: -520, y: -620, psiDeg: 62 },
    fairways: [],
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    anker: { lieger: [[-330, 20], [-235, -60], [-330, -150], [-170, -170]], platz: [-215, 95], r: 32, text: 'zwischen dem Strand und der kleinen Insel' },
    hinweis: `Store und Lille Okseø liegen vor dem dänischen Ufer, am Strand steht Annies Kiosk. Ob du genau hier ankern darfst, zeigt dir die Seekarte; die Ankerlieger sind erfunden. ${OSTSEE}`,
  },
  {
    id: 'egernsund', name: 'Egernsund', laden: () => import('./egernsund.json'), naturufer: true, dunst: 0.0005, flaggen: FOERDE, motorStart: true,
    start: { x: -330, y: -640, psiDeg: 95 }, startAufgabe: { x: -215, y: -185, psiDeg: 66 },
    fairways: [{ line: [[-330, -640], [-325, -400], [-262, -240], [-181, -97], [-135, 0], [-95, 70], [-60, 110]], w: 24, depth: 6 }],
    // Egernsundbroen: Lage aus OpenStreetMap, Durchfahrt 25 m breit und geschlossen 4,8 m hoch (dort nach Den danske Havnelods)
    klapp: [{ name: 'Die Egernsunder Brücke', x: -181, y: -97, psi: (66.3 * Math.PI) / 180, weite: 25, bahn: 11, hoch: 4.8, fest: [[-125, -12.5], [12.5, 125]], nah: 130, warte: 3, art: 'zweiklappig', balken: true }],
    // Bahnen erfunden: vor der Brücke warten, durchfahren, dahinter am Steg vor dem Ort fest
    stau: [{ bruecke: 'Die Egernsunder Brücke', linie: [[-262, -240], [-181, -97], [-135, -10], [-90, 35], [-20, 62], [20, 85]], bahnen: [[[132, -4], [150, 0], [330, 0], [390, -23.5]], [[114, -6], [140, 0], [315, 0], [375, -24.5]]] }],
    hausfarben: ZIEGEL_FARBEN,
    box: [-205, 90], boxText: 'an den Stegen von Marina Toft',
    quay: [15, 52], quayText: 'am Kai von Egernsund',
    hinweis: `Hinter der Klappbrücke öffnet sich das Nybøl Nor mit seinen alten Ziegeleien. Die Brücke öffnet hier kurz nach deiner Ankunft, in Wirklichkeit zu festen Zeiten oder auf Anmeldung. ${OSTSEE}`,
  },
  {
    id: 'graasten', name: 'Gråsten', laden: () => import('./graasten.json'), naturufer: true, dunst: 0.0005, flaggen: FOERDE, hausfarben: ZIEGEL_FARBEN,
    start: { x: 400, y: -880, psiDeg: 118 }, startAufgabe: { x: 130, y: -340, psiDeg: 116 },
    // Betonntes Fahrwasser aus dem Nybøl Nor zum Stadthafen (5 m laut visitdenmark.com, gelesen 2026-12-29), Abzweig zur Marina Fiskenæs (dort 1,2 bis 2,5 m)
    fairways: [{ line: [[400, -880], [255, -620], [130, -340], [57, -188], [34, -108], [48, -55], [85, -22], [170, -14]], w: 22, depth: 4.5 },
      { line: [[130, -340], [250, -290], [350, -245], [398, -225], [394, -175]], w: 16, depth: 2.5 }],
    box: [394, -180], boxText: 'an den Stegen der Marina Fiskenæs',
    quay: [100, 0], quayText: 'am Kai im Stadthafen',
    hinweis: `Hinter der Egernsunder Brücke, ganz am Ende des Nybøl Nor. Folge den Tonnen zum Kai der Stadt oder bieg vorher nach Osten zur Marina ab. ${OSTSEE}`,
  },
  {
    id: 'marinaminde', name: 'Marina Minde', laden: () => import('./marinaminde.json'), naturufer: true, dunst: 0.0005, flaggen: FOERDE, windraeder: wind([[3011, -2888]]),
    start: { x: -260, y: 430, psiDeg: -40 },
    fairways: [{ line: [[-260, 430], [-90, 325], [-27, 268], [-30, 214], [0, 155], [48, 80]], w: 16, depth: 3 }],
    box: [120, 75], boxText: 'an einem der langen Stege',
    quay: [-6, 217], quayText: 'am Kopf des nördlichen Stegs',
    hinweis: `Große Marina am Hang, gegenüber liegt Glücksburg. Komm von Nordwesten um das grüne Feuer auf der Mole. Tiefe im Hafen: Richtwert. ${OSTSEE}`,
  },
  {
    id: 'hoeruphav', name: 'Høruphav', laden: () => import('./hoeruphav.json'), naturufer: true, dunst: 0.0005, flaggen: DK_FLOTTE, windraeder: wind([[-1222, -2941], [-1175, -3036], [3877, 358], [4014, 156]]),
    start: { x: 260, y: -200, psiDeg: 145 },
    fairways: [{ line: [[260, -200], [110, -95], [46, -38], [37, -8], [24, 2], [-5, -8], [-50, -38]], w: 14, depth: 3 }],
    box: [-15, -5], boxText: 'am äußeren Steg',
    quay: [62, 57], quayText: 'am Steg an der Ostmole',
    hinweis: `Yachthafen tief in der Hørup Bucht auf Als. Südwestlich der Mole wird es schnell flach. Tiefe im Hafen: Richtwert. ${OSTSEE}`,
  },
  {
    id: 'soenderborg', stadtkai: true, name: 'Sønderborg', laden: () => import('./soenderborg.json'), naturufer: true, dunst: 0.0005, flaggen: DK_FLOTTE,
    // Schloss (Umriss aus OpenStreetMap, Relation 2415351), Marienkirche (roter Backstein, Turm von 1883) und Bymøllen: Höhen angenommen
    wahrzeichen: [{ art: 'schloss', x: -710, y: 932, psiDeg: 0, h: 15, turm: { x: -34.5, y: 32, r: 5.5, h: 17 }, fluegel: [[[-32.6, 19], [29.7, 19], [26.6, 31.7], [-34, 31.8]], [[-25, -19.2], [38.7, -19.2], [41.6, -31.3], [-21, -32]], [[-33.6, 24], [-21, 24], [-13, -18.5], [-25.5, -20.5]], [[20.5, 20], [29.7, 20], [38.7, -21], [29.5, -21]]] }, { art: 'kirchturm', x: -531, y: 1428.5, psiDeg: 16, b: 7, h: 26, helm: 18, dach: '#4b5058', wand: '#9a4a38' }, { art: 'muehle', x: -466.8, y: 874.8, psiDeg: 230, b: 9.5, h: 19, farbe: '#8a5a45' }],
    // Hafenbüro (zweigeschossig) und Café MARINA mit den Hallen dahinter: blau gestrichenes Holz, graue Dächer, nach Fotos (soenderborg-lystbaadehavn.dk/galleri,
    // gesehen 2026-12-31). Welcher Umriss aus OpenStreetMap welches Haus ist, nach dem Luftbild dort geschätzt, Höhen geschätzt
    einzelhaus: [{ x: -45, y: 65, wand: '#4d7394', dach: '#4a4d50', h: 6.5 }, { x: 4, y: 96, wand: '#2f5f88', dach: '#5a5d60', h: 4.5 }],
    // Lystbådehavn nördlich der Stadt: von West durch die Südeinfahrt hinter die Mole
    start: { x: -320, y: -75, psiDeg: 5 },
    box: [-110, -35], boxText: 'an einem der langen Stege vom Ufer aus',
    quay: [-55, 30], quayText: 'an der Uferkante zwischen zwei Stegen',
    hinweis: `Das ist der Yachthafen, nicht der Stadtkai am Alssund. ${OSTSEE}`,
  },
  {
    id: 'soenderborg-stadt', stadtkai: true, name: 'Sønderborg (Stadthafen)', laden: () => import('./soenderborg-stadt.json'), naturufer: true, dunst: 0.0005, flaggen: DK_FLOTTE, molen: 'holz', motorStart: true, kaiboote: true,
    // P-huset, Alssund-kollegiet, Kongebrohuset und Wohnblock daneben
    flachdach: [[-33, 695], [-35, 648], [-186, 762], [0, 575]],
    // Stadtkai von Nord nach Süd: Backsteinzeile, Grau, Ocker, Weiß, Mintgrün; hinter der Gasse das kleine weiße Haus, Rosa und so weiter bis zum gelben Eckhaus
    hauszeilen: [
      { von: [56.3, 180.6], bis: [50.7, 130.4], haeuser: [{ b: 12.6, h: 12.2, ziegel: true, wand: '#b4553a', dach: '#a8452e', zwerch: [[0.25, 4.4], [0.75, 4.4]], balkon: [0.25, 0.75] }, { b: 12.6, h: 12.2, ziegel: true, wand: '#b4553a', dach: '#a8452e', zwerch: [[0.25, 4.4], [0.75, 4.4]], balkon: [0.25, 0.75] }, { b: 12.6, h: 12.2, ziegel: true, wand: '#b4553a', dach: '#a8452e', zwerch: [[0.25, 4.4], [0.75, 4.4]], balkon: [0.25, 0.75] }, { b: 12.6, h: 12.2, ziegel: true, wand: '#b4553a', dach: '#a8452e', zwerch: [[0.25, 4.4], [0.75, 4.4]], balkon: [0.25, 0.75] }] },
      { von: [49.1, 122.4], bis: [42, 64.2], haeuser: [
        { b: 12.9, h: 9.2, wand: '#b3aea5', dach: '#a5432f', zwerch: [[0.17, 3.8], [0.83, 3.8]], balkon: [0.17, 0.83] }, { b: 13.4, h: 9.6, wand: '#dca043', dach: '#a5432f', zwerch: [[0.5, 4]], balkon: [0.5], markise: '#a83232' },
        { b: 14.1, h: 9.2, wand: '#eeebe2', dach: '#a5432f', zwerch: [[0.12, 3], [0.82, 3.6]], markise: '#5c6b62' }, { b: 18.2, h: 12.2, wand: '#b7cdb2', dach: '#3f3d3e', zwerch: [[0.14, 4], [0.5, 4.6], [0.86, 4]], balkon: [0.5], markise: '#3f5a4c' }] },
      { von: [41.6, 63], bis: [34.4, -4.6], haeuser: [
        { b: 6.2, h: 4.4, wand: '#f0ebdc', dach: '#a5432f', giebel: true }, { b: 10.2, h: 12.4, wand: '#dfb2ac', dach: '#a5432f', zwerch: [[0.72, 4]], balkon: [0.72], markise: '#8f3a3a' }, { b: 8, h: 6.4, wand: '#b88a45', dach: '#3f3d3e', giebel: true },
        { b: 5.4, h: 9.2, wand: '#d98653', dach: '#3f3d3e', giebel: true }, { b: 8, h: 9.2, wand: '#e2bd66', dach: '#a5432f', zwerch: [[0.5, 3.6]] }, { b: 5, h: 6.4, wand: '#efece4', dach: '#a5432f' },
        { b: 13, h: 9.4, wand: '#e8ba5c', dach: '#a5432f' }, { b: 12, h: 9.2, wand: '#bab5aa', dach: '#a5432f', zwerch: [[0.2, 3.6], [0.72, 3.6]], balkon: [0.2, 0.72] }] },
      { von: [34.6, -5.2], bis: [19, -46.2], haeuser: [
        { b: 20, h: 9.2, wand: '#bab5aa', dach: '#a5432f', zwerch: [[0.14, 3.6], [0.5, 3.6], [0.86, 3.6]], balkon: [0.14, 0.5, 0.86] }, { b: 7, h: 9.2, wand: '#a9b9c2', dach: '#a5432f', zwerch: [[0.5, 3.4]] }, { b: 16.4, h: 9.6, wand: '#efd6a6', dach: '#3f3d3e' }] },
    ],
    // Schloss, Marienkirche und Bymøllen wie beim Yachthafen
    wahrzeichen: [{ art: 'stufenturm', x: -110.5, y: 617, psiDeg: 117.7, h: 10, band: [55, 59], stufen: [[9, -7.5, 31, 8.5, 70], [31, -7.5, 36, 8.5, 38], [36, -7.5, 41, 8.5, 28], [41, -7.5, 50, 8.5, 21], [50, -4, 66, 8.5, 14]], pts: [[56.3, 24.1], [53.1, 16.2], [45.9, 8.7], [10.0, 8.7], [1.9, 6.9], [-0.5, -0.1], [2.1, -33.9], [2.2, -42.9], [11.7, -44.1], [16.3, -29.8], [33.7, -31.0], [39.8, -45.9], [47.3, -42.6], [51.4, -32.3], [82.2, -31.6], [94.1, -22.2], [105.8, -17.1], [109.1, 4.5], [109.2, 12.9], [78.2, 17.7]] }, { art: 'schloss', x: -70.3, y: -173.4, psiDeg: 0, h: 15, turm: { x: -34.5, y: 32, r: 5.5, h: 17 }, fluegel: [[[-32.6, 19], [29.7, 19], [26.6, 31.7], [-34, 31.8]], [[-25, -19.2], [38.7, -19.2], [41.6, -31.3], [-21, -32]], [[-33.6, 24], [-21, 24], [-13, -18.5], [-25.5, -20.5]], [[20.5, 20], [29.7, 20], [38.7, -21], [29.5, -21]]] }, { art: 'kirchturm', x: 108.7, y: 323.1, psiDeg: -19, b: 7.5, h: 24, helm: 25, dach: '#5b4338', wand: '#9a4a38' }, { art: 'kirche', x: 130, y: 316, psiDeg: -19, h: 9, schiffe: [[-17, -7, 23, 7]], wand: '#9a4a38', dach: '#a94f33' }, { art: 'muehle', x: 172.9, y: -230.6, psiDeg: 230, b: 9.5, h: 19, farbe: '#8a5a45' }],
    // von Norden durch den Alssund, an der Marina Verdens Ende vorbei
    start: { x: -400, y: 815, psiDeg: -42 },
    // südlich der Brücke, vor dem Stadtkai
    startAufgabe: { x: -80, y: 190, psiDeg: -95 },
    fairways: [{ line: [[-400, 815], [-250, 640], [-190, 450], [-134, 330], [-121, 220], [-70, 110], [-60, -60], [-190, -190]], w: 50, depth: 6 }],
    // Kong Christian den X's Bro: Klappe 30 m, geschlossen 4,5 m hoch (Kommune), Lage aus OpenStreetMap. Öffnet anders als in Wirklichkeit immer kurz nach Ankunft
    klapp: [{ name: 'Die Klappbrücke', x: -127.5, y: 277, psi: (-83.3 * Math.PI) / 180, weite: 30, bahn: 12.6, hoch: 4.5, fest: [[-46, -15], [15, 145]], nah: 130, warte: 3, art: 'zweiklappig' }],
    // Bahnen erfunden: von Norden vor der Brücke warten, durchfahren, dahinter am Westufer fest
    stau: [{ bruecke: 'Die Klappbrücke', linie: [[-190, 450], [-134, 330], [-121, 220], [-150, 110], [-205, 20], [-235, -30], [-238, -90]], bahnen: [[[115, -8], [150, 0], [470, 0], [560, -20]], [[95, -10], [140, 0], [455, 0], [545, -20]]] }],
    promenade: [[[-9.5, -60], [17.8, 11.5], [28.3, 117.3], [24.3, 238.2]]],
    box: [0, 0], boxText: '', quay: [23.5, 80], quayText: 'am Stadtkai vor der Häuserzeile',
    hinweis: `Fahr langsam auf die Brücke zu, dann öffnet sie nach wenigen Sekunden. In Wirklichkeit öffnet sie tagsüber nur etwa stündlich. Die Signale sind dänisch: ein Rot heißt warten, fünf rote blinkend gleich geht es los, fünf feste rote freie Fahrt für Sportboote. Der Strom im Sund fehlt. ${OSTSEE}`,
  },
  {
    id: 'bagenkop', name: 'Bagenkop', land: 'DK', laden: () => import('./bagenkop.json'), naturufer: true,
    // Nach Fotos: Ferienhäuser mit roten Giebeln über weißem Erdgeschoss am Yachtbecken, Kunsthalle mit Ausguck, schwarzes „Havneblik“ mit vier Giebeln,
    // weiße Kirche mit Treppengiebeln, weißer Turm am Fischereihafen (seine Lage ist nach einem Foto geschätzt)
    wahrzeichen: [
      { art: 'giebelreihe', x: 47.9, y: 53.7, psiDeg: -38.3, l: 75.3, t: 14.8, n: 11, h: 6.4, wand: '#9d2a22', terrasse: 3.2 },
      { art: 'giebelreihe', x: 12.4, y: 51, psiDeg: 12.9, l: 28.6, t: 16.3, n: 4, h: 6.4, wand: '#9d2a22', terrasse: 3.2 },
      { art: 'giebelreihe', x: 14, y: 83, psiDeg: 13.6, l: 54.9, t: 14.2, n: 8, h: 6.4, wand: '#9d2a22', terrasse: 3.2 },
      { art: 'giebelreihe', x: -19.3, y: 41.7, psiDeg: 13.8, l: 27.3, t: 7.2, n: 5, h: 3.2, steil: 0.95, wand: '#b03226', turm: { x: 2.6, b: 3.6, h: 9.5 } },
      { art: 'giebelreihe', x: 79.3, y: -97.7, psiDeg: -36.8, l: 28.4, t: 12.4, n: 4, h: 3, steil: 0.42, wand: '#26302c', dach: '#8d9090' },
      { art: 'eisturm', x: -95, y: -155, psiDeg: 19, b: 5, h: 14 },
      { art: 'treppenkirche', x: 387.8, y: -149.9, psiDeg: -4, l: 15.5, b: 12, h: 7.5, helm: 7, chor: { l: 7.3, b: 9.5 } },
    ],
    einzelhaus: [
      { x: 130, y: -20, wand: '#9d2a22', dach: '#34373b', h: 4 }, { x: 160, y: -118, r: 14, wand: '#2b62ad', dach: '#8d9296', h: 6 }, { x: 185, y: -97, r: 8, wand: '#d8dad8', dach: '#8d9296', h: 5.5 },
      { x: -105, y: -165, r: 12, wand: '#2b2a29', dach: '#3a3b3d', h: 6 }, { x: 5, y: -178, r: 6, wand: '#9a4a38', dach: '#4a4b4d', h: 6 },
      // große Schuppen und Lager: Backstein, dunkle Dächer (Zuordnung nach Übersichtsfoto)
      { x: 53, y: -162, r: 8, wand: '#96503d', dach: '#47484a', h: 6 }, { x: 123, y: -162, r: 8, wand: '#e8e2d4', dach: '#a5492f', h: 6 }, { x: -62, y: -203, r: 9, wand: '#96503d', dach: '#4a4b4d', h: 5.5 }, { x: -52, y: -187, r: 6, wand: '#96503d', dach: '#4a4b4d', h: 5.5 },
      // Hütten der Fischer und am Grillplatz: rotes Holz, dunkle Pappe
      { x: 95, y: -50, r: 22, wand: '#9d2a22', dach: '#34373b', h: 3 }, { x: 45, y: -100, r: 9, wand: '#9d2a22', dach: '#34373b', h: 3 }, { x: 73, y: -78, r: 5, wand: '#9d2a22', dach: '#34373b', h: 3.6 },
      { x: 38, y: -138, r: 19, wand: '#9d2a22', dach: '#3b3d40', h: 4.2 }, { x: -55, y: -166, r: 30, wand: '#9d2a22', dach: '#3b3d40', h: 4.4 }, { x: -22, y: -192, r: 24, wand: '#96382b', dach: '#45474a', h: 4 },
      { x: -106, y: -90, r: 9, wand: '#9d2a22', dach: '#34373b', h: 3.2 }, { x: 87, y: 55, r: 8, wand: '#9d2a22', dach: '#34373b', h: 2.8 }, { x: 127, y: 25, r: 8, wand: '#9d2a22', dach: '#34373b', h: 2.8 },
    ], dunst: 0.0005, flaggen: DK_FLOTTE,
    // von Nordwest zwischen Westmole und Nordmole in den Vorhafen, dann ins Yachtbecken im Osten
    start: { x: -190, y: 190, psiDeg: -60 },
    startAufgabe: { x: -150, y: 30, psiDeg: -50 },
    // Einfahrt zwischen den Molen: Das 50-m-Raster verwischt die Westmole und erfindet dort Untiefen von 0,3 bis 2 m. Tiefe geschätzt
    fairways: [{ line: [[-190, 190], [-165, 105], [-163, 60], [-150, 30]], w: 100, depth: 3.5 }],
    box: [45, -15], boxText: 'im Yachtbecken an einem der Stege',
    quay: [15, -110], quayText: 'an der Südkaje des Yachtbeckens',
    hinweis: `Zwischen den Molen hindurch in den Vorhafen, das Yachtbecken liegt im Osten. Die Tiefe der Einfahrt ist geschätzt. ${OSTSEE}`,
  },
  {
    id: 'birkholm', name: 'Birkholm', laden: () => import('./birkholm.json'), naturufer: true, dunst: 0.0005, flaggen: DK_FLOTTE, molen: 'holz',
    // Nach Fotos (visitdenmark.com, gesehen 2026-12-26): weiße Häuser mit roten Ziegeln oder grauem Eternit, schwarze Scheunen mit rotem Dach. Dachformen aus OpenStreetMap
    hausfarben: [['#f1eee6', '#a8432f'], ['#f1eee6', '#8d8a82'], ['#efece2', '#a8432f'], ['#2b2826', '#9c4032'], ['#f3f1ea', '#77736b'], ['#8d4a38', '#a04a35']], geschosse: [1, 1],
    einzelhaus: [
      { x: 33, y: 54.5, wand: '#2a2826', dach: '#4a4c4e', h: 3.6, zelt: true }, { x: 45, y: 41, wand: '#2a2826', dach: '#4a4c4e', h: 4, zelt: true }, // Sanitärhaus und offener Schuppen am Hafen
      { x: 12, y: 80, wand: '#f3f1ea', dach: '#a8432f', h: 3.4 }, { x: -2, y: 94, r: 6, wand: '#7a6248', dach: '#5d4b3a', h: 2.6 }, // „Den gyldene reje“, die beiden Schlafhütten
    ],
    // winziger Inselhafen: vom Mørkedyb schmale Rinne zwischen den Pricken (Lage aus OpenStreetMap) hindurch, gut 18° rechtweisend. Rinne und Hafen 2,0 m bei
    // Mittelwasser, Rinne etwa 10 m breit, zeitweise versandet: birkholmbeboerforening.dk/havnen, gelesen 2026-12-25. Danmarks Dybdemodel kennt sie nicht.
    // w = 14: Im 10-m-Raster bleiben davon gut 10 m mit voller Tiefe. Start unter Maschine: Unter Segeln begänne die Fahrt weit draußen neben der Rinne
    start: { x: -27.2, y: -107.5, psiDeg: 71.6 }, motorStart: true,
    fairways: [{ line: [[-42, -152], [-21.5, -90.2], [-8.8, -52.1], [3, -33], [0, 10]], w: 14, depth: 2 }],
    box: [-2, 5], boxText: 'im kleinen Hafenbecken',
    quay: [-8, 20], quayText: 'an der Westmole im Hafenbecken',
    hinweis: `Bleib genau zwischen den Pricken: Die Rinne ist nur etwa 10 m breit und 2 m tief, daneben wird es sofort flach. In Wirklichkeit versandet sie zeitweise. ${OSTSEE}`,
  },
  {
    id: 'svendborg', stadtkai: true, pflaster: SVENDBORG_PFLASTER, schiffe: SVENDBORG_SCHIFFE, ohnePlaetze: SVENDBORG_KAI, einzelhaus: SVENDBORG_HAUS, name: 'Svendborg (Bogenmole)', liegeplatz: { hafen: 'svendborg', name: 'Bogenmole' }, laden: () => import('./svendborg.json'), naturufer: true, dunst: 0.0005, flaggen: DK_FLOTTE,
    wahrzeichen: SVENDBORG_BAUTEN, boxkai: SVENDBORG_BOXKAI, laengs: SVENDBORG_LAENGS,
    // aus dem Svendborgsund (tiefe Rinne im Osten) durch die Lücke zwischen Bogenmole und Wellenbrecher
    start: { x: 190, y: -110, psiDeg: 183 },
    // Falschfelder des 50-m-Rasters, nach Ortskenntnis keine Untiefen: Dort gilt die Tiefe ringsum
    fairways: SVENDBORG_TIEF,
    box: [-8, -70], boxText: 'im runden Becken hinter der Bogenmole',
    quay: [-45, -55], quayText: 'an der Innenseite der Bogenmole',
    hinweis: `Im Svendborgsund läuft oft kräftiger Strom, der hier fehlt. ${OSTSEE}`,
  },
  {
    id: 'svendborg-stadt', stadtkai: true, pflaster: SVENDBORG_PFLASTER, schiffe: SVENDBORG_SCHIFFE, ohnePlaetze: SVENDBORG_KAI, einzelhaus: SVENDBORG_HAUS, name: 'Svendborg (Stadthafen)', liegeplatz: { hafen: 'svendborg', name: 'Stadthafen' }, laden: () => import('./svendborg.json'), naturufer: true, dunst: 0.0005, flaggen: DK_FLOTTE,
    wahrzeichen: SVENDBORG_BAUTEN, boxkai: SVENDBORG_BOXKAI, laengs: SVENDBORG_LAENGS,
    // aus dem Svendborgsund östlich um Frederiksø mit den Werften herum in den Nordre Havn vor der Altstadt
    start: { x: 760, y: 610, psiDeg: 122 },
    fairways: SVENDBORG_TIEF,
    startAufgabe: { x: 400, y: 868, psiDeg: 185 },
    box: [188, 880], boxText: 'in der Boxenreihe am Kai vor der Altstadt',
    quay: [186, 790], quayText: 'am Kai vor der Altstadt',
    hinweis: `Der Hafen liegt hinter der Werftinsel Frederiksø. Beim freien Fahren kommen im Sund Fähren und Kutter vorbei; der oft kräftige Strom fehlt. Die Tiefen im Hafen sind geschätzt. ${OSTSEE}`,
  },
  {
    // Bohuslän (Q3b, Schalter fels): Gästehafen an der Nordseite der Insel zwischen Felsen, Häuser aus Holz in Weiß, Gelb und Falunrot;
    // Höhen aus Lantmäteriet (Laserscan), Tiefen aus EMODnet und Richtwerten, weil Sjöfartsverket seine Daten nicht freigibt
    id: 'karingon', name: 'Käringön', land: 'SE', schalter: 'fels', laden: () => import('./karingon.json'), naturufer: true, granit: true, ferienhaeuser: 'dorf', geschosse: [1, 2], dunst: 0.0005, flaggen: SE_FLOTTE,
    // Häuser: meist weiße Holzhäuser, dazwischen gelbe, hellgraue und falunrote; Dächer rote Ziegel oder dunkel (nach den Fotos der Gästehafenseiten, gesehen 2027-01-01; Anteile geschätzt)
    hausfarben: [['#f2f0ea', '#8e3a2c'], ['#f2f0ea', '#3d3f42'], ['#efe9d8', '#9a4030'], ['#e9d38f', '#8e3a2c'], ['#8a2f24', '#3d3f42'], ['#dfe4e6', '#3d3f42'], ['#e6e1d2', '#9a4030'], ['#f4f1e6', '#5a5650']],
    // Käringöns kyrka (1796): weiße Holzkirche 22 × 9 m mit rot gestrichenem Blechdach, 20 m hoher Westturm mit achteckiger Laterne und kupfergrüner Spitze
    // (Bebyggelseregistret, Riksantikvarieämbetet; sv.wikipedia.org, gelesen 2027-01-01); Lage und Grundriss aus OpenStreetMap, Höhe des Schiffs geschätzt
    wahrzeichen: [{ art: 'kirchturm', x: -115.2, y: 198.2, psiDeg: 15, b: 4.5, h: 13, helm: 7, dach: '#6f9c86', wand: '#f2f0ea', laterne: true }],
    einzelhaus: [{ x: -104, y: 200.5, r: 6, wand: '#f2f0ea', dach: '#9b3a2c', h: 10, teile: [[[-93.9, 198.5], [-111.2, 193.9], [-113.7, 203.1], [-96.4, 207.7]]] }],
    start: { x: -60, y: 640, psiDeg: -90 },
    box: [-60, 440], boxText: 'an den Stegen im Gästehafen',
    quay: [10, 470], quayText: 'am Steg vor den Bootshäusern',
    // die Swede 55 längsseits an der Nordseite des südlichen Stegs: In die Boxen passt sie mit 16 m nicht
    gastboote: [{ boot: 'swede55', x: 3, y: 424.7, psiDeg: 180 }],
    // Felsstellen aus dem Import (scripts/felsstellen.ts); die früher von Hand gesetzte östlich des Gästehafens war im Bild ein Kai mit Mauer
    hinweis: 'Die Tiefen sind Richtwerte (im Gästehafen rund 4 m): Die schwedische Seevermessung gibt ihre Daten nicht frei. Zwischen den Schären liegen Steine knapp unter Wasser.',
  },
  {
    id: 'gullholmen', name: 'Gullholmen', land: 'SE', schalter: 'fels', laden: () => import('./gullholmen.json'), naturufer: true, granit: true, ferienhaeuser: 'dorf', geschosse: [1, 2], dunst: 0.0005, flaggen: SE_FLOTTE,
    // wie Käringön: weiße Holzhäuser, dazwischen gelbe und falunrote; Anteile geschätzt
    hausfarben: [['#f2f0ea', '#8e3a2c'], ['#f2f0ea', '#3d3f42'], ['#efe9d8', '#9a4030'], ['#e9d38f', '#8e3a2c'], ['#8a2f24', '#3d3f42'], ['#dfe4e6', '#3d3f42'], ['#e6e1d2', '#9a4030'], ['#f4f1e6', '#5a5650']],
    // Gullholmens kyrka (1799, Turm 1904): weiße Holzkirche mit roten Ziegeln, Westturm mit kupfergrüner, schlanker Spitze (Bebyggelseregistret, gelesen 2027-01-02);
    // Lage und Grundriss aus OpenStreetMap, Höhen geschätzt
    wahrzeichen: [{ art: 'kirchturm', x: -177.3, y: 37.4, psiDeg: 19.5, b: 4.5, h: 12, helm: 12, dach: '#6f9c86', wand: '#f2f0ea', laterne: true }],
    einzelhaus: [{ x: -163, y: 41.5, r: 6, wand: '#f2f0ea', dach: '#a8442f', h: 10, teile: [[[-175.5, 42.7], [-155.1, 49.9], [-151.8, 40.5], [-172.1, 33.3]]] }],
    start: { x: 0, y: -650, psiDeg: 90 },
    box: [-50, -240], boxText: 'an den Stegen im Gästehafen',
    quay: [-50, 0], quayText: 'am Kai im Sund',
    hinweis: 'Die Tiefen sind Richtwerte (im Gästehafen 1,5 bis 3,5 m): Die schwedische Seevermessung gibt ihre Daten nicht frei.',
  },
  {
    id: 'roparen', name: 'Roparen (Naturhafen)', land: 'SE', schalter: 'fels', laden: () => import('./roparen.json'), naturufer: true, granit: true, dunst: 0.0005, flaggen: SE_FLOTTE,
    // von Süden zwischen Roparen (West) und Slipestenen (Ost) in die Bucht vor Härmanö; Lage aus OpenStreetMap, Lieger und Ankerplatz geschätzt
    start: { x: -20, y: -380, psiDeg: 90 },
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    // EMODnet zeigt in der Bucht nur 2 bis 4 m (Raster gröber als die Bucht); Seglerberichte nennen Ankern auf Gras und Felsufer mit Bolzen, Tiefe darum als Richtwert 5 m
    fairways: [{ line: [[-20, -380], [-20, 0]], w: 170, depth: 5 }],
    anker: { lieger: [[-65, -75], [0, -45]], platz: [-15, -175], r: 28, text: 'zwischen Roparen und Slipestenen' },
    // Westseite von Slipestenen: hier sind Bolzen im Fels (svenskhamnguide.se), davor gut 4 m nach EMODnet (Richtwert)
    felsplatz: { x: 53, y: -80, psiDeg: 0 },
    hinweis: 'Naturhafen ohne Steg: mit dem Bug an den Fels und Heckanker. Die Tiefen sind Richtwerte, vor Slipestenen reicht ein Flach weit hinaus.',
  },
  {
    id: 'lyoe', name: 'Lyø', laden: () => import('./lyoe.json'), naturufer: true, ferienhaeuser: 'dorf', geschosse: [1, 1], dunst: 0.0005, flaggen: DK_FLOTTE,
    // Lyø Kirke: Lage und Grundriss aus OpenStreetMap, weiß mit Treppengiebeln und rotem Dach nach Fotos (visitdenmark.com, gesehen 2026-12-26); Höhen geschätzt
    wahrzeichen: [{ art: 'treppenkirche', x: -449.1, y: -995.8, psiDeg: -5.4, l: 17, b: 9, h: 5, helm: 0, chor: { l: 6.8, b: 7, h: 8.5 } }],
    // von Nordost aus tiefem Wasser in die schmale Einfahrt an der Ostmole
    start: { x: 60, y: 150, psiDeg: -100 },
    box: [-25, -30], boxText: 'am Mittelsteg im Hafenbecken',
    quay: [10, -40], quayText: 'am Steg an der Ostmole',
    hinweis: `Die Einfahrt an der Ostmole ist schmal, ihre Tiefe geschätzt. ${OSTSEE}`,
  },
  {
    id: 'pula', stadtkai: true, name: 'Pula', land: 'HR', laden: () => import('./pula.json'), geschosse: [2, 4], liegen: 'muring', schutz: 700, dunst: 0.0005,
    // Nach einem Luftbild der Riva bei Tag (aci-marinas.com/marina/aci-pula, gesehen 2026-12-31): lange Bauten in Creme, Sand und Ocker, dazwischen Hellgrau und Weiß;
    // Dächer orangerote Ziegel. Anteile abgeschätzt, nicht je Haus
    hausfarben: [['#e8dcc0', '#c0603c'], ['#dcc38f', '#b5583a'], ['#d9c9a6', '#c0603c'], ['#cfcabd', '#a8604a'], ['#efe9dc', '#c0603c'], ['#e3cfa4', '#a8604a'], ['#d6b98a', '#b5583a'], ['#e8dcc0', '#a8604a']],
    promenade: [[[416, -382.8], [713.4, -243.6], [687.3, -188.3]]], // Riva, Kante aus dem Hafenplan
    // vor dem engen Durchlass zwischen Sv. Katarina (rote Feuer) und Sv. Andrija (grüne), Kurs auf die Mitte
    start: { x: -1046, y: -183, psiDeg: 28 },
    // Weg durch das Tor, nördlich um die Werftinsel und an der Nordbake vorbei zur Marina. EMODnet löst das Tor (rund 60 m zwischen
    // den Feuern) nicht auf und zeigt innen nur 6–8 m. Tiefen darum nach Echolot-Spuren einer Yacht (OpenSeaMap, PDDL, abgelesen am
    // 2026-12-22): vor dem Tor 12–19 m, im Tor 8–12 m, innen 17–18 m, ab der Werftinsel auf 7 m abnehmend. Breiten und das
    // letzte Stück zur Marina geschätzt
    fairways: [
      { line: [[-1250, -292], [-1046, -183]], w: 80, depth: 14 },
      { line: [[-1046, -183], [-916, -112], [-848, -75], [-780, -38]], w: 40, depth: 8.5 },
      { line: [[-780, -38], [-600, 60], [-429, 137], [-146, 179], [14, 190]], w: 110, depth: 16.5 },
      { line: [[14, 190], [108, 203]], w: 100, depth: 14.5 },
      { line: [[108, 203], [250, 205]], w: 80, depth: 11 },
      { line: [[250, 205], [392, 173]], w: 70, depth: 8 },
      { line: [[392, 173], [492, 141], [545, 40], [600, -120]], w: 60, depth: 7 },
      // Lücken im Raster vor der Riva und der Werftinsel (Tiefe 0 zwischen 7 und 9 m), mit Nachbarwerten gefüllt
      { line: [[220, -360], [350, -375], [300, -405]], w: 90, depth: 6, luecke: true }, { line: [[150, -345], [190, -400]], w: 90, depth: 6, luecke: true },
      { line: [[380, -480], [375, -660]], w: 150, depth: 6, luecke: true }, { line: [[205, 150], [235, 50]], w: 90, depth: 5, luecke: true },
    ],
    // nordwestlich der Untiefe: Der gerade Weg zur Marina führt genau darüber
    startAufgabe: { x: 215, y: 240, psiDeg: -22 },
    box: [610, -190], boxText: 'an einem der Stege der Marina vor der Altstadt',
    quay: [500, -340], quayText: 'an der Riva westlich der Marina',
    // Vier Kardinalzeichen ohne Feuer umstellen einen Felsen vor der Marina. Lage aus OpenStreetMap, Ausdehnung und Tiefe geschätzt
    untiefen: [{ x: 355, y: -35, r: 60, depth: 0.5 }],
    hinweis: 'Vor der Marina liegt eine Untiefe zwischen vier Kardinalzeichen. Sie sind nicht befeuert: Nachts brauchst du die Handlampe oder viel Abstand.',
    flaggen: ['AT', 'AT', 'AT', 'HR', 'HR', 'IT', 'SI', 'DE'],
    wahrzeichen: [
      // Achsen 132 × 105 m, Mauer 32 m hoch (Wikipedia „Pula Arena“)
      { art: 'arena', x: 1100, y: -171, psiDeg: 110, l: 132, b: 105, h: 30 },
      // acht Krane der Werft Uljanik, nachts bunt beleuchtet („Lighting Giants“); Lage und Höhe geschätzt
      ...KRANE_PULA,
      // Venezianisches Kastell auf dem Hügel mit Aussichtsturm, Augustustempel, Dom mit frei stehendem Turm, Franziskaner- und Antoniuskirche:
      // Lage und Grundriss aus OpenStreetMap (Kirchen auf Rechtecke vereinfacht), Höhen und Farben geschätzt. Der Turm der Antoniuskirche fehlt
      { art: 'festung', x: 736.6, y: -493.7, psiDeg: 89.1, h: 5, pts: [[-55, -48], [-53, -51], [-49, -52], [-30, -50], [-1, -58], [48, -52], [52, -51], [53, -43], [58, -7], [53, 22], [49, 35], [53, 51], [51, 56], [48, 58], [43, 57], [-3, 46], [-52, 57], [-57, 53], [-58, 48], [-49, 7], [-49, -8]] },
      { art: 'wehrturm', x: 710.3, y: -482.6, psiDeg: 0, b: 7.6, h: 14, ecken: 8 },
      { art: 'tempel', x: 441, y: -504.7, psiDeg: -64.5, l: 19.7, b: 9.3, h: 14 },
      { art: 'turm', x: 609.1, y: -352.4, psiDeg: 22.5, b: 6, h: 26 },
      { art: 'kirche', x: 643.7, y: -349.6, psiDeg: 19.8, h: 12, schiffe: [[-27, -5, 10, 19], [10, -20, 27, 20]], wand: '#e2d3b4', dach: '#b0704a', sued: true },
      { art: 'kirche', x: 596.2, y: -541.9, psiDeg: 32.4, h: 13, schiffe: [[-22, -9, 19, 7]], wand: '#d3c3a2', dach: '#b0704a', sued: true },
      { art: 'kirche', x: 1125.9, y: -302.3, psiDeg: -47.5, h: 13, schiffe: [[-18, -8, 14, 8]], wand: '#d3c3a2', dach: '#b0704a', sued: true },
    ],
  },
  {
    id: 'rovinj', stadtkai: true, name: 'Rovinj', land: 'HR', kueste: 'fels', uferbaenke: true, laden: () => import('./rovinj.json'), geschosse: [3, 4], liegen: 'muring', schutz: 400, dunst: 0.0005,
    // Nach einem Foto der Altstadt vom Wasser (commons.wikimedia.org, „Rovinj Old Town“, gesehen 2026-12-28): meist verwitterter grauer Putz und Stein, dazwischen Gelb, Orange und einzelne rote Häuser. Anteile abgeschätzt, nicht je Haus
    hausfarben: [['#bdb6a8', '#a9674a'], ['#cfc6b4', '#b0704f'], ['#aaa294', '#9c6048'], ['#e6d08a', '#b0704f'], ['#d8cdb8', '#a9674a'], ['#d99a62', '#a65f42'], ['#b9ab98', '#9c6048'], ['#c9bfae', '#b0704f'], ['#d9a98a', '#a9674a'], ['#dcc56a', '#a65f42'], ['#c4b6a2', '#a9674a'], ['#e9dfc6', '#b0704f'], ['#b5aea0', '#a9674a'], ['#d3c7ae', '#9c6048'], ['#e0b183', '#b0704f'], ['#c2bbac', '#a65f42'], ['#e2d3a4', '#a9674a'], ['#b0675e', '#a65f42']],
    promenade: [[[27.7, 201.5], [0.3, 208.6], [-10.6, 216.8], [-22.3, 219.5], [-60.3, 233], [-62, 236.2], [-84.9, 244.2], [-90.9, 242.3], [-115.5, 253.3], [-120.5, 263.8], [-133.6, 270], [-136.3, 275.5], [-144.2, 280.2], [-163.3, 290.9], [-187, 296]]], // Riva, Kante aus dem Hafenplan
    // von Westen zwischen der Altstadt und der Insel Sv. Katarina, Kurs auf den Kopf der Zollmole
    start: { x: -330, y: 80, psiDeg: -8 },
    // Weg nach Osten um das Kardinalzeichen, dann nach Süden zur Einfahrt der Marina. Für Rovinj gibt es keine freien Echolot-Spuren:
    // Tiefen sind Richtwerte, Linien und Breiten geschätzt
    fairways: [
      { line: [[-330, 80], [60, 0], [205, -25]], w: 60, depth: 8 },
      { line: [[205, -25], [215, -130], [122, -270], [112, -345], [125, -372]], w: 30, depth: 6 },
      // EMODnet hat vor der Altstadt und südwestlich von Sv. Katarina Lücken (Tiefe 0), ringsum stehen 5 bis 15 m: mit vorsichtigen Nachbarwerten gefüllt
      { line: [[-225, 320], [-225, 100]], w: 150, depth: 8, luecke: true }, { line: [[-510, -425], [-290, -425]], w: 140, depth: 8, luecke: true },
      { line: [[60, -335], [100, -350]], w: 60, depth: 4, luecke: true },
    ],
    startAufgabe: { x: 200, y: -165, psiDeg: -122 },
    box: [110, -425], boxText: 'an einem der Stege der ACI-Marina',
    quay: [95, -455], quayText: 'innen am langen Außensteg der Marina',
    // Das Zeichen heißt in OpenStreetMap „Untiefe Sv. Katarina“, tiefes Wasser liegt östlich davon. Ausdehnung und Tiefe geschätzt
    untiefen: [{ x: 122, y: -84, r: 32, depth: 0.8 }],
    hinweis: 'Östlich der Insel Sv. Katarina liegt eine Untiefe. Das Ost-Kardinalzeichen lässt du an Steuerbord, wenn du von der Altstadt zur Marina fährst.',
    flaggen: ['AT', 'AT', 'HR', 'HR', 'IT', 'IT', 'SI', 'DE'],
    // Glockenturm von Sv. Eufemija: Lage, Grundriss und Höhe aus OpenStreetMap, Bauform vereinfacht
    // Kirchenschiff (Mittelschiff knapp 18 m hoch, Angabe des Fremdenverkehrsamts), Uhrturm am Hafen und Franziskanerkirche: Grundrisse aus OpenStreetMap,
    // vereinfacht; Farben und übrige Höhen geschätzt
    wahrzeichen: [{ art: 'turm', x: -112.7, y: 425.4, psiDeg: -8.6, b: 7.2, h: 61 }, { art: 'kirche', x: -118.9, y: 406.9, psiDeg: -8.6, h: 9, schiffe: [[-28, -16, 24, 16]], wand: '#e6dcc6', dach: '#b0704a', sued: true }, { art: 'kirche', x: -118.9, y: 406.9, psiDeg: -8.6, h: 14.5, schiffe: [[-28.4, -6, 27, 6]], wand: '#e6dcc6', dach: '#b0704a', sued: true },
      { art: 'kirchturm', x: 174.8, y: 276.6, psiDeg: -53.9, b: 4.2, h: 13, helm: 2.5, dach: '#b0704a', wand: '#b4583f' }, { art: 'kirche', x: 379.2, y: 457.2, psiDeg: 22.8, h: 11, schiffe: [[-40, -23, -17, -10], [-17, -28, 5, 28]], wand: '#e2d3b4', dach: '#b0704a', sued: true }],
  },
  {
    id: 'split', stadtkai: true, name: 'Split', land: 'HR', kueste: 'fels', laden: () => import('./split.json'), geschosse: [2, 4], liegen: 'muring', schutz: 500, dunst: 0.0005, wiesenAb: 400,
    // Nach Tageslichtfotos der Riva vom Wasser und der Altstadt vom Glockenturm (commons.wikimedia.org, Suche „Split riva“; aci-marinas.com/marina/aci-split, gesehen 2026-12-31):
    // an der Riva Weiß und Creme, in der Altstadt grauer und gelblicher Kalkstein, einzelne Häuser in Ocker; Dächer rote und alte braune Ziegel. Anteile abgeschätzt, nicht je Haus
    hausfarben: [['#f1ede4', '#b85a3a'], ['#ebe2cc', '#a9563a'], ['#c9c0ad', '#9c5a42'], ['#d9ccad', '#b85a3a'], ['#bdb4a2', '#8f5844'], ['#e3cf9c', '#a9563a'], ['#f1ede4', '#9c5a42'], ['#d3c9b4', '#b85a3a']],
    promenade: [[[272.3, 409.4], [269, 413.1], [193, 439], [172.1, 442.4], [155, 440.5], [-1.8, 406.8]]], // Riva, Kante aus dem Hafenplan
    // von Süden zwischen den Molenköpfen (rot an der Marina, grün am Fährhafen) auf den Palast zu
    start: { x: -20, y: -560, psiDeg: 90 },
    // ACI Marina: Einfahrt von Nordnordost zwischen dem roten Feuer am Kopf der Schwimmmole und dem Ufer (CruisersWiki, gelesen am 2026-12-27).
    // Tiefen sind Richtwerte: Die Quellen nennen für die Marina 3 bis 9,5 m; Linien und Breiten geschätzt
    fairways: [
      { line: [[-20, -560], [-20, -200], [-130, -20], [-280, 22], [-335, 0]], w: 60, depth: 7 },
      { line: [[-335, 0], [-330, -35], [-285, -100], [-232, -170]], w: 26, depth: 4 },
      { line: [[-20, -200], [40, 150], [140, 380]], w: 70, depth: 6 },
      { line: [[140, 380], [170, 425]], w: 40, depth: 4 },
    ],
    startAufgabe: { x: -200, y: 40, psiDeg: 170 },
    box: [-310, -125], boxText: 'an einem der Stege der ACI Marina',
    quay: [175, 425], quayText: 'an der Riva vor dem Diokletianpalast',
    hinweis: 'Zwischen den Molenköpfen kommen dir in Wirklichkeit Fähren entgegen; hier fahren beim freien Fahren Ausflugsschiffe draußen vorbei. In die ACI Marina geht es von Norden um das rote Feuer am Kopf der Schwimmmole herum. Ob an der Riva Platz für Yachten ist, entscheidet dort der Hafenmeister.',
    flaggen: ['HR', 'HR', 'HR', 'AT', 'AT', 'DE', 'DE', 'IT', 'SI'],
    // Fähren an ihren Piers: große nach der „Tin Ujević“ (98,3 × 17 m, Wikipedia, gelesen am 2026-12-27); Belegung und Farben erfunden
    schiffe: [{ art: 'faehre', x: 382, y: 47, psiDeg: 1.5, l: 90, b: 16, farbe: '#eef1f2', schlot: '#24458c' }, { art: 'faehre', x: 334, y: -104, psiDeg: 1.1, l: 98, b: 17, farbe: '#eef1f2', schlot: '#24458c' }, { art: 'faehre', x: 400, y: 264.5, psiDeg: 2, l: 42, b: 11, farbe: '#24458c' }],
    // Glockenturm von Sv. Duje: Höhe 57 m (Wikipedia, gelesen am 2026-12-27), Lage aus OpenStreetMap; Kathedrale als Achteck, venezianischer Turm und Tempel vereinfacht, Höhen geschätzt
    wahrzeichen: [
      { art: 'turm', x: 462, y: 440, psiDeg: -21, b: 9, h: 57 },
      // Leuchtturm-Denkmal „Pomorac“ auf dem Katalinića brig: rechteckiger Betonturm, 34 m (tportal.hr); Lage aus OpenStreetMap, Breite und Gliederung geschätzt
      { art: 'leuchtturm', x: 701, y: -344, psiDeg: 0, b: 5.5, h: 34 },
      { art: 'achteck', x: 485, y: 451, psiDeg: 1.5, r: 13, h: 15, wand: '#ddd2b8', dach: '#b0704a' },
      { art: 'stumpf', x: 310.5, y: 460, psiDeg: -21, b: 9, h: 18 },
      // Palastfront hinter der Ladenzeile: Lage aus dem Stadtplan, Höhe geschätzt
      { art: 'palastfront', x: 423, y: 391, psiDeg: -23.5, l: 160, h: 16 },
      { art: 'tempel', x: 410, y: 480, psiDeg: -21, l: 13, b: 8, h: 11 },
    ],
  },
  {
    id: 'trogir', stadtkai: true, name: 'Trogir', land: 'HR', kueste: 'fels', laden: () => import('./trogir.json'), geschosse: [2, 4], liegen: 'muring', schutz: 500, dunst: 0.0005, wiesenAb: 150,
    promenade: [[[358.5, 160.4], [242.3, 113], [170.8, 104], [49.8, 74.5]]], // Riva, Kante aus dem Hafenplan
    // Riva breit und hell gepflastert, davor Ausflugsschiffe längsseits; Häuser weiß bis cremefarben mit roten Ziegeln (nach zwei Luftbildern). Rand des Pflasters, Zahl, Größe und Lage der Schiffe geschätzt
    riva: [[-42, 48], [1, 60], [50, 72], [171, 102], [242, 111], [300, 134], [292, 152], [236, 143], [165, 134], [42, 106], [14, 84], [-14, 71], [-36, 78]],
    schiffe: [{ art: 'faehre', x: 199, y: 101.5, psiDeg: 7.2, l: 32, b: 7.5, farbe: '#f3f3f0', schlot: '#e9e9e4' }, { art: 'faehre', x: 119.5, y: 85.8, psiDeg: 13.9, l: 26, b: 6.5, farbe: '#f3f3f0', schlot: '#e9e9e4' }, { art: 'segler', x: 78, y: 75.6, psiDeg: 13.9, l: 24, b: 6.3, farbe: '#3b3a3c', masten: 2 }],
    // Dazu nach Tageslichtfotos der Riva vom Kanal (commons.wikimedia.org, „City of Trogir and the Tower of the Kamerlengo Castle“; skipperguide.de/wiki/Trogir, gesehen 2026-12-31):
    // zwischen den hellen Fassaden auch unverputzter graubeiger Kalkstein. Anteile abgeschätzt
    hausfarben: [['#efe9dc', '#b25a3c'], ['#e9dfc8', '#a9502f'], ['#f2eee4', '#b8623f'], ['#ddd0b4', '#a5553a'], ['#e6d9bd', '#b0593a'], ['#d9cdb6', '#9f4c33'], ['#cbc1ab', '#b25a3c'], ['#bfb5a0', '#a9502f']],
    kaimauer: [[-140, 30, 420, 410]], // Altstadtinsel ringsum gemauert (angenommen, außer der Riva nicht belegt)
    // von Westen an Rt Čubrijan vorbei: rote Tonnen an Backbord, grüne Baken an Steuerbord. Tiefen sind Richtwerte, Linien und Breiten geschätzt
    start: { x: -830, y: -60, psiDeg: 0 },
    fairways: [
      { line: [[-830, -60], [-460, -50], [-230, -42], [-60, 0], [140, 42]], w: 45, depth: 4.5 },
      { line: [[-60, 0], [-40, -40]], w: 30, depth: 4 },
      { line: [[140, 42], [190, 70]], w: 30, depth: 4 },
    ],
    startAufgabe: { x: -300, y: -42, psiDeg: 5 },
    box: [90, -60], boxText: 'an einem der Stege der ACI Marina auf Čiovo', quay: [150, 98], quayText: 'an der Riva vor der Altstadt',
    hinweis: 'Die Brücke nach Čiovo ist fest und niedrig, mit Mast geht es nur von Westen hinein und wieder hinaus. Strom setzt durch den Kanal, das ist nicht nachgebildet.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'DE', 'IT', 'SI'],
    // Lage der Türme und Kirchen aus OpenStreetMap. Kamerlengo: Umrisse ebenfalls von dort, Höhen nach dem Foto eines Nutzers aus der Turmbreite geschätzt (Quellen nennen für den Hauptturm 20,5 und 30 m). Glockenturm der Kathedrale: Höhe geschätzt
    wahrzeichen: [
      { art: 'burg', x: -11, y: 87, psiDeg: 0, h: 10, pts: [[9.6, -8.6], [-6, -17.1], [-6, -24.1], [-10.3, -28.1], [-16.7, -28], [-20.8, -23.9], [-21, -17.8], [-16.2, -13], [-21.1, 12.4], [-22.2, 16.9], [-15.9, 18.4], [-15.5, 16.9], [4.1, 22.4], [6.7, 25.5], [10.2, 26.4], [11.8, 23.4], [11.2, 19.9], [18.2, 5.3], [19.5, 6], [23.2, -1.1], [18.6, -3.5]],
        hof: [[8.1, -5.7], [17.2, -0.6], [15, 3.6], [7.9, 18.4], [6.8, 19.5], [4.9, 19.7], [-14.8, 14], [-18.4, 13.1], [-13.3, -13.1], [-10.2, -13.1], [-8.2, -15], [-3.1, -12], [-3.7, -10.9], [-1.1, -9.5], [-0.5, -10.5]], turm: { h: 24, pts: [[-13.3, -13.1], [-10.2, -13.1], [-6, -17.1], [-6, -24.1], [-10.3, -28.1], [-16.7, -28], [-20.8, -23.9], [-21, -17.8], [-16.2, -13]] } },
      { art: 'wehrturm', x: -71, y: 204.5, psiDeg: 0, b: 15, h: 13, ecken: 24 },
      { art: 'kirche', x: 317, y: 284, psiDeg: -5, h: 14, schiffe: [[-19, -11, 20, 11]], wand: '#ddd2b8', dach: '#b0704a', sued: true }, { art: 'turm', x: 301, y: 280, psiDeg: -5, b: 6.5, h: 45, dach: '#a5452f' },
      { art: 'turm', x: 42.5, y: 155, psiDeg: 10, b: 4.5, h: 28, dach: '#a5553a' }, { art: 'turm', x: 303, y: 245, psiDeg: 0, b: 4, h: 17 },
      // Viereckiger Wehrturm mit Zeltdach an der Riva neben der Kleinen Loggia (Fotos auf Wikimedia Commons, „Trogir Riva 01 bis 03 (js)“); welcher Umriss der Karte dazugehört und die Höhe sind geschätzt
      { art: 'wehrturm', x: 265, y: 151.5, psiDeg: 45, b: 12, h: 21, ecken: 4, helm: { h: 3, dach: '#8a4a35', wand: '#b3a88f' } },
    ],
  },
  {
    id: 'hvar', schiffe: HVAR_SCHIFFE, stadtkai: true, name: 'Hvar', land: 'HR', kueste: 'fels', laden: () => import('./hvar.json'), geschosse: [2, 3], liegen: 'muring', schutz: 400, dunst: 0.0005,
    // Nach Fotos der Hafenfront vom Boot und von der Festung (commons.wikimedia.org, „Into the Port of Hvar Town“, „Hvar-harbour-panorama-1“, gesehen 2026-12-31):
    // heller Kalkstein und cremefarbener Putz, dazwischen graue Bruchsteinhäuser, Dächer orangerot bis verwittert braun. Anteile abgeschätzt, nicht je Haus
    hausfarben: [['#e9e2d0', '#b8603e'], ['#dcd3bf', '#a9583c'], ['#cdc4b0', '#9c5a44'], ['#efe9db', '#c06a42'], ['#bfb6a3', '#a9583c'], ['#e4d8bc', '#b8603e'], ['#d6ccb6', '#c06a42'], ['#f1ece0', '#a9583c'], ['#c7bda9', '#b8603e'], ['#e2d9c3', '#9c5a44']],
    promenade: [[[81.1, 257.8], [17.3, 236.1], [3.1, 220.9], [-7.8, 194], [-54.3, 108.7]], [[125.4, -40.7], [140.2, 215.6]]], // Riva, Kante aus dem Hafenplan
    // von Westen zwischen der Stadt und der Insel Galešnik; Tiefen nach EMODnet, vor der Riva Richtwert
    start: { x: -330, y: -200, psiDeg: 25 },
    fairways: [{ line: [[-330, -200], [-60, -120], [50, -40], [65, 60], [60, 190]], w: 60, depth: 9 }, { line: [[65, 60], [115, 80]], w: 40, depth: 4.5 }, { line: [[120, 60], [124, 130], [128, 200]], w: 18, depth: 3.5 }],
    // Muringplätze am Stadtkai: Lage und Zahl angenommen
    muringkai: [{ line: [[139.3, 200], [135, 125]], gasse: 12 }],
    startAufgabe: { x: 40, y: -60, psiDeg: 85 },
    box: [129, 190], boxText: 'hinten an der Riva, mit dem Heck zur Mauer', quay: [135, 90], quayText: 'an der Riva auf der Ostseite',
    hinweis: 'Bei Jugo und Schwell aus West wird es hier ungemütlich, viele verholen dann nach Palmižana. Der Schwell ist nicht nachgebildet. Ankern ist in der Bucht nicht erlaubt (Stand 2010).',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'NL'],
    // Festung Fortica (Španjola) am Hang, Kathedrale Sv. Stjepan mit Glockenturm, Arsenal: Lage und Grundriss aus OpenStreetMap, Höhen geschätzt
    wahrzeichen: [
      { art: 'festung', x: 219, y: 500, psiDeg: 0, h: 12, pts: [[-20, -10], [19, -9], [20, 11], [-14, 9]] },
      { art: 'kirche', x: 311, y: 212, psiDeg: 5, h: 11, schiffe: [[-13, -9, 14, 9]], wand: '#ddd2b8', dach: '#b0704a', sued: true }, { art: 'turm', x: 300, y: 224, psiDeg: 5, b: 5, h: 26 },
      { art: 'turm', x: 174, y: 273, psiDeg: 5, b: 5, h: 15 }, // Uhrturm Leroj neben der Loggia: Lage aus OpenStreetMap, Höhe geschätzt (keine Angabe gefunden)
      { art: 'kirche', x: 289, y: -222, psiDeg: 80, h: 7, schiffe: [[-18, -11, 18, 11]], wand: '#ddd2b8', dach: '#b0704a', sued: true }, { art: 'turm', x: 283, y: -208, psiDeg: 80, b: 4, h: 22 },
    ],
  },
  {
    id: 'vis', stadtkai: true, name: 'Vis', land: 'HR', kueste: 'fels', laden: () => import('./vis.json'), geschosse: [2, 3], liegen: 'muring', schutz: 500, dunst: 0.0005,
    // Nach Fotos der Riva und der Stadt vom Wasser (commons.wikimedia.org, „Vis Harbour, Croatia“; skipperguide.de „Vis“, gesehen 2026-12-31): graue und cremefarbene
    // Steinhäuser, einzelne weiß verputzt, dazu das rote Hrvatski Dom an der Riva; Ziegel orangerot. Anteile abgeschätzt, welches Haus rot ist, erfunden
    hausfarben: [['#d8cfbb', '#b8603e'], ['#c9c0ad', '#a9583c'], ['#e6dfcf', '#c06a42'], ['#bdb3a0', '#9c5a44'], ['#efebe2', '#b8603e'], ['#d1c6ae', '#a9583c'], ['#c4bba8', '#c06a42'], ['#e0d6bf', '#9c5a44'], ['#b8574a', '#a9583c'], ['#dcd4c2', '#b8603e']],
    // von Nordosten in die Bucht Sv. Juraj, an der Halbinsel Prirovo vorbei zur Riva (Luka) oder nach Kut. An der Riva 3 bis 4 m (cruiserswiki.org, gelesen 2026-12-27);
    // für Kut nennen Quellen 1,5 bis 4,5 m, hier Richtwert. Linien und Breiten geschätzt
    start: { x: 620, y: 330, psiDeg: -135 },
    fairways: [
      { line: [[620, 330], [280, 0], [170, -190], [40, -260], [-120, -285]], w: 60, depth: 8 },
      { line: [[40, -260], [-10, -365]], w: 40, depth: 3.5 },
      { line: [[170, -190], [180, -400]], w: 40, depth: 3 }, { line: [[-135, -331], [-75, -362]], w: 14, depth: 3.5 }, { line: [[-100, -330], [-155, -312], [-190, -296], [-228, -264]], w: 18, depth: 3.5 },
    ],
    // Muringplätze am Stadtkai: Lage und Zahl angenommen
    muringkai: [{ line: [[-160.3, -323.7], [-194.3, -305.8], [-235.6, -271.7]], gasse: 12 }],
    startAufgabe: { x: 170, y: -185, psiDeg: 210 },
    box: [-215, -278], boxText: 'an der Riva im Westen der Stadtbucht', quay: [-105, -346], quayText: 'an der Riva im Süden der Stadtbucht',
    hinweis: 'Im Hochsommer ist die Riva oft schon mittags voll. Ruhiger liegt man in Kut im Osten der Bucht.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'NL'],
    // Kloster und Kirche Sv. Jere auf Prirovo, Gospa od Spilica am Weg nach Kut, Turm Perasti, Kirche Sv. Duh: Lage und Grundriss aus OpenStreetMap, Höhen geschätzt
    wahrzeichen: [
      { art: 'kirche', x: 44, y: -86, psiDeg: -16, h: 9, schiffe: [[-11, -5, 13, 5]], wand: '#ddd2b8', dach: '#b0704a', sued: true }, { art: 'turm', x: 35, y: -78, psiDeg: -16, b: 4, h: 20 },
      { art: 'kirche', x: 253, y: -478, psiDeg: -29, h: 9, schiffe: [[-17, -8, 17, 8]], wand: '#ddd2b8', dach: '#b0704a', sued: true },
      { art: 'wehrturm', x: -285.5, y: -268.5, psiDeg: 45, b: 8.8, h: 11, ecken: 4 },
      { art: 'kirche', x: -418, y: -277, psiDeg: -2, h: 9, schiffe: [[-13, -5, 13, 5]], wand: '#ddd2b8', dach: '#b0704a', sued: true },
    ],
  },
  {
    id: 'komiza', stadtkai: true, name: 'Komiža', land: 'HR', kueste: 'fels', laden: () => import('./komiza.json'), geschosse: [2, 4], liegen: 'muring', schutz: 350, dunst: 0.0005,
    // Nach Fotos der Hafenfront vom Wasser (commons.wikimedia.org, „Hafen Komiza auf der Insel Vis in Kroatien“; secret-adriatic.com „Vis sailing guide“, gesehen 2026-12-31):
    // grauer Bruchstein und cremefarbener Putz, einzelne gelbe und blassrosa Fassaden, Ziegel orange. Anteile abgeschätzt, nicht je Haus
    hausfarben: [['#cdc4b0', '#c8643a'], ['#bdb39f', '#b85f3c'], ['#e6dfcf', '#d0703f'], ['#e3cf86', '#c8643a'], ['#d6ccb6', '#b85f3c'], ['#f0ebe0', '#d0703f'], ['#dcc0b2', '#c8643a'], ['#c4baa5', '#a9583c']],
    // aus der offenen Westbucht nördlich um den Molenkopf (grünes Feuer E3442) in den Hafen. Quellen nennen im Hafen 2 bis 8 m, hier Richtwert; Linien und Breiten geschätzt
    start: { x: -480, y: -120, psiDeg: 25 },
    fairways: [{ line: [[-480, -120], [-240, 40], [-120, 115], [-20, 125], [110, 100]], w: 40, depth: 4.5 }, { line: [[-20, 125], [0, 60]], w: 40, depth: 3.5 }, { line: [[0, 45], [-30, 55], [-66, 68]], w: 18, depth: 3.5 }],
    // Muringplätze am Stadtkai: Lage und Zahl angenommen
    muringkai: [{ line: [[-72, 58.7], [-32, 44.2]], gasse: 12 }],
    startAufgabe: { x: -200, y: 65, psiDeg: 30 },
    box: [-60, 62], boxText: 'hinten an der Mole, mit dem Heck zur Mauer', quay: [0, 38], quayText: 'an der Innenseite der Mole',
    hinweis: 'Bei West und Südwest steht der Schwell in den Hafen, dann besser nach Vis verholen. Der Schwell ist nicht nachgebildet.',
    flaggen: ['HR', 'HR', 'AT', 'IT', 'DE', 'SI', 'AT'],
    // Kaštel an der Wurzel der Mole: Lage, Grundriss und 15 m Höhe aus OpenStreetMap. Kirchen: Lage und Grundriss von dort, Höhen geschätzt; Sv. Nikola (Muster) liegt oben am Hang
    wahrzeichen: [
      { art: 'wehrturm', x: 137, y: -3, psiDeg: 58, b: 19, h: 15, ecken: 4 }, { art: 'turm', x: 131, y: -9, psiDeg: 13, b: 3.5, h: 21 },
      { art: 'kirche', x: -175.5, y: 461.8, psiDeg: -1, h: 6, schiffe: [[-16, -6.5, 16, 6.5]], wand: '#e2d8c0', dach: '#b0704a', sued: true },
      { art: 'kirche', x: 722, y: -313, psiDeg: 16, h: 11, schiffe: [[-13, -5, 13, 5]], wand: '#ddd2b8', dach: '#b0704a', sued: true }, { art: 'turm', x: 742, y: -335, psiDeg: 25, b: 6, h: 19 },
    ],
  },
  {
    id: 'milna', stadtkai: true, name: 'Milna', land: 'HR', kueste: 'fels', laden: () => import('./milna.json'), geschosse: [2, 3], liegen: 'muring', schutz: 500, dunst: 0.0005,
    // Nach Tageslichtfotos (aci-marinas.com/marina/aci-milna, Drohnenbild und Blick über die Stege, gesehen 2026-12-31): meist unverputzter grauer und gelblicher
    // Brač-Kalkstein, dazwischen Creme, Blassgelb und Lachs; Dächer orangerote und braune Ziegel. Anteile abgeschätzt, nicht je Haus
    hausfarben: [['#cfc5ae', '#c0603c'], ['#bdb29c', '#a8604a'], ['#ddd0b0', '#c0603c'], ['#ece3cc', '#b5583a'], ['#e6d08e', '#c0603c'], ['#dfb59a', '#a8604a'], ['#c8bca4', '#b5583a'], ['#d6cbb3', '#9c5a42']],
    // von Westen an Rt Bijaka (rotes Feuer E3344) vorbei in die Bucht, der Kirchturm am Ende führt hinein. ACI Marina 2,3 bis 8 m je nach Quelle, hier Richtwert; Linien und Breiten geschätzt
    start: { x: -620, y: 40, psiDeg: 0 },
    fairways: [
      { line: [[-620, 40], [-150, 10], [20, -10], [160, -45], [250, -75]], w: 50, depth: 7 },
      { line: [[250, -75], [272, -145], [315, -215], [350, -225]], w: 26, depth: 4 },
    ],
    startAufgabe: { x: 60, y: -20, psiDeg: -15 },
    box: [246, -189], boxText: 'an einem der Stege der ACI Marina', quay: [299, -132], quayText: 'am Stadtkai vor der Kirche',
    hinweis: 'Gegen alle Winde außer West geschützt. Marina Vlaška liegt vorn in der Nordbucht.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'NL'],
    // Kirche Gospa od Blagovijesti mit Glockenturm, Kirche Sv. Nikola an der Nordbucht: Lage und Grundriss aus OpenStreetMap, Höhen geschätzt
    wahrzeichen: [
      { art: 'kirche', x: 351.6, y: -148.2, psiDeg: 30, h: 11, schiffe: [[-9, -6.5, 9, 6.5]], wand: '#e6dcc6', dach: '#b0704a', sued: true }, { art: 'turm', x: 346, y: -160, psiDeg: 30, b: 4.5, h: 28 },
      { art: 'kirche', x: -295.3, y: 86.7, psiDeg: 80, h: 5, schiffe: [[-4.2, -3.5, 4.2, 3.5]], wand: '#ddd2b8', dach: '#b0704a', sued: true },
    ],
  },
  {
    id: 'korcula', stadtkai: true, name: 'Korčula', land: 'HR', kueste: 'fels', laden: () => import('./korcula.json'), geschosse: [3, 4], liegen: 'muring', schutz: 400, dunst: 0.0005,
    kaimauer: [[-205, -100, 20, 150]], // Altstadt ringsum gemauert (angenommen)
    // Nach Fotos der Altstadt vom Wasser (commons.wikimedia.org, „Korcula-from-sea-001“, „X02.28 Korčula, MFS Dubrovnik am Westanleger“; skipperguide.de „Korčula“, gesehen 2026-12-31):
    // fast nur grauer bis beigefarbener Kalkstein, wenige verputzte Häuser in Creme, Ziegel verblichen braunrot. Anteile abgeschätzt, nicht je Haus
    hausfarben: [['#cfc6b2', '#a8664a'], ['#bfb5a0', '#9a5f47'], ['#d9d0bc', '#b0704f'], ['#b3a993', '#a8664a'], ['#e3dccb', '#9a5f47'], ['#c6bca6', '#b56d48'], ['#d4c9b0', '#a8664a'], ['#aaa08b', '#b0704f'], ['#e8e2d3', '#b56d48'], ['#c2b8a4', '#9a5f47']],
    // von Nordosten aus dem Pelješki-Kanal, an der Altstadt vorbei nach Süden, um den Kopf des Wellenbrechers in die ACI Marina. Tiefen dort 2 bis 7 m je nach Quelle, hier Richtwert; Linien und Breiten geschätzt
    start: { x: 330, y: 130, psiDeg: -115 },
    fairways: [
      { line: [[330, 130], [190, -170], [150, -400], [95, -455]], w: 50, depth: 8 },
      { line: [[95, -455], [38, -418], [20, -378], [-16, -326]], w: 22, depth: 3.5 },
      { line: [[330, 130], [100, 330], [-160, 300], [-255, 190], [-240, 60]], w: 45, depth: 7 },
      { line: [[-225, 60], [-209, 32], [-207, 0]], w: 14, depth: 3.5 },
      { line: [[190, -170], [0, -178], [-50, -188], [-78, -193], [-98, -195]], w: 18, depth: 3 }, { line: [[-98, -195], [-84, -166]], w: 14, depth: 3 }, { line: [[-98, -195], [-103, -222]], w: 14, depth: 3 },
    ],
    // kleiner Hafen hinter der Einfahrt zwischen Altstadt und Marina: Muringplätze, Belegung und Tiefe angenommen
    muringkai: [{ line: [[-119, -208], [-85, -149]], gasse: 11 }],
    startAufgabe: { x: 180, y: -210, psiDeg: -100 },
    box: [-86, -164], boxText: 'ganz hinten im alten Hafen, mit dem Heck zur Mauer', quay: [-203, 30], quayText: 'am Westkai unter der Altstadt',
    hinweis: 'Der Westkai liegt offen zum Kanal, Maestral und Fährverkehr machen dort unruhig. Im Osten liegen Inseln und Klippen, sie sind hier nur teilweise abgebildet.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'NL'],
    // Kathedrale Sv. Marko und die Türme der Stadtmauer: Lage und Grundriss aus OpenStreetMap, alle Höhen geschätzt
    wahrzeichen: [
      { art: 'kirche', x: -70, y: 16, psiDeg: -8, h: 12, schiffe: [[-10, -11, 10, 12]], wand: '#ddd2b8', dach: '#b0704a', sued: true }, { art: 'turm', x: -80, y: 11, psiDeg: -8, b: 5.5, h: 30 },
      { art: 'wehrturm', x: -184, y: -49, psiDeg: 0, b: 17, h: 13, ecken: 24 }, { art: 'wehrturm', x: -171.5, y: -42.5, psiDeg: 0, b: 5.5, h: 17, ecken: 16 },
      { art: 'wehrturm', x: -110.5, y: 109, psiDeg: 0, b: 12, h: 9, ecken: 20 }, { art: 'wehrturm', x: -48.5, y: 124.5, psiDeg: 0, b: 8, h: 8, ecken: 16 },
      { art: 'wehrturm', x: -17, y: -86.5, psiDeg: 0, b: 15, h: 11, ecken: 24 }, { art: 'wehrturm', x: -111, y: -71, psiDeg: 65, b: 10, h: 15, ecken: 4 },
      { art: 'wehrturm', x: -153.4, y: 21.7, psiDeg: 25, b: 9, h: 11, ecken: 4 },
    ],
  },
  {
    id: 'starigrad', stadtkai: true, name: 'Stari Grad', land: 'HR', kueste: 'fels', laden: () => import('./starigrad.json'), geschosse: [2, 3], liegen: 'muring', schutz: 600, dunst: 0.0005,
    // Nach Fotos der Hafenfront und der Stadt von oben (commons.wikimedia.org, „Stari Grad na Hvaru“; secret-adriatic.com „Hvar sailing guide“, gesehen 2026-12-31):
    // meist grauer und beiger Kalkstein und heller Putz, einzelne ocker- und ein rot gestrichenes Haus; Ziegel kräftig orange. Anteile abgeschätzt, nicht je Haus
    hausfarben: [['#ddd5c3', '#c8643a'], ['#cec5b1', '#b85f3c'], ['#ece6d8', '#d0703f'], ['#c2b9a5', '#b0704f'], ['#e2cc8f', '#c8643a'], ['#d8cfbb', '#d0703f'], ['#f0ebe0', '#b85f3c'], ['#b9534a', '#c8643a'], ['#d3c8ae', '#b85f3c'], ['#e6dcc4', '#d0703f']],
    // von Westen durch die lange Bucht. Am Stadtkai 4 bis 5 m (cruiserswiki.org, gelesen 2026-12-27), innen Richtwert; Linien und Breiten geschätzt
    start: { x: -700, y: 60, psiDeg: -10 },
    fairways: [{ line: [[-700, 60], [-350, -40], [60, -90], [330, -105]], w: 60, depth: 8 }, { line: [[330, -105], [460, -112], [560, -118], [605, -108], [680, -82], [740, -92]], w: 34, depth: 4 }, { line: [[600, -125], [650, -103], [705, -96]], w: 16, depth: 3.5 }],
    // Muringplätze am Stadtkai: Lage und Zahl angenommen
    muringkai: [{ line: [[627.7, -122.6], [648.8, -112.7], [669.5, -106.2], [688.4, -105.2], [705.1, -107.2]], gasse: 12 }],
    startAufgabe: { x: 230, y: -98, psiDeg: -4 },
    box: [698, -98], boxText: 'ganz hinten am Stadtkai', quay: [600, -139], quayText: 'am Stadtkai auf der Südseite',
    hinweis: 'Gegen fast alle Winde geschützt, nur bei starkem West läuft Schwell in die Bucht. Der Schwell ist nicht nachgebildet.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'NL'],
    // Kirchen, Dominikanerkloster und Glockentürme: Lage und Grundriss aus OpenStreetMap, Höhen geschätzt
    wahrzeichen: [
      { art: 'kirche', x: 778, y: -248, psiDeg: 5, h: 11, schiffe: [[-15, -9, 15, 9]], wand: '#ddd2b8', dach: '#b0704a', sued: true }, { art: 'turm', x: 757.2, y: -258.3, psiDeg: 0, b: 4.3, h: 26 },
      { art: 'kirche', x: 631.3, y: -380.8, psiDeg: -3, h: 10, schiffe: [[-13, -7, 13, 7]], wand: '#ddd2b8', dach: '#b0704a', sued: true }, { art: 'turm', x: 647, y: -376, psiDeg: 0, b: 4.5, h: 22 },
    ],
  },
  {
    id: 'vrboska', stadtkai: true, name: 'Vrboska', land: 'HR', kueste: 'fels', laden: () => import('./vrboska.json'), geschosse: [2, 3], liegen: 'muring', schutz: 500, dunst: 0.0005,
    // Nach Luftbildern (secret-adriatic.com „Hvar sailing guide“, aci-marinas.com „ACI Vrboska“, gesehen 2026-12-31): Bruchstein grau bis beige, weiß und cremefarben verputzte
    // Häuser, einzelne blassrosa; Ziegel rot bis orange. Anteile abgeschätzt, nicht je Haus
    hausfarben: [['#d6cdb9', '#b85a3a'], ['#ece7dc', '#c8643a'], ['#c5bba6', '#a9583c'], ['#f2efe7', '#b85a3a'], ['#e0d4bb', '#c8643a'], ['#dcc3b6', '#a9583c'], ['#cdc3ae', '#c8643a'], ['#e9e3d4', '#b85a3a']],
    // von Südosten um Rt Križ in den schmalen Meeresarm. Einfahrt 6 m, Marina 3 bis 6 m, Stadtkai 3 bis 4 m (cruiserswiki.org, gelesen 2026-12-27); Linien und Breiten geschätzt
    start: { x: 640, y: -560, psiDeg: 135 },
    fairways: [
      { line: [[640, -560], [440, -340], [290, -200], [60, -125], [-130, -100]], w: 40, depth: 6 },
      { line: [[-130, -100], [-215, -65], [-248, -15], [-272, 25], [-305, 52]], w: 30, depth: 3.5 },
    ],
    startAufgabe: { x: 120, y: -145, psiDeg: 165 },
    box: [-125, -204], boxText: 'an den Stegen der ACI Marina', quay: [-264, 51], quayText: 'am Stadtkai auf der Ostseite',
    hinweis: 'Bei starkem Südost steht Schwell zum Stadtkai, die Marina liegt ruhiger. Weiter innen wird es flach.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'NL'],
    // Wehrkirche Sv. Marija: Umriss aus OpenStreetMap, Höhe geschätzt; Pfarrkirche Sv. Lovrinac ebenso
    wahrzeichen: [
      { art: 'festung', x: -410, y: -18, psiDeg: 0, h: 13, pts: [[-16.7, 16.4], [-21.8, 5.1], [-6.8, -1.6], [-6.7, -3.5], [-5.6, -4.8], [-3.1, -5.9], [-1.1, -5.7], [0.5, -3.9], [2.5, -4.1], [7.2, -3.4], [8.6, -2.4], [9.6, -1.0], [10.1, 0.7], [9.8, 2.8], [8.4, 5.2]] },
      { art: 'kirche', x: -564, y: 44, psiDeg: 28, h: 9, schiffe: [[-11, -6, 11, 6]], wand: '#ddd2b8', dach: '#b0704a', sued: true },
    ],
  },
  {
    id: 'bol', stadtkai: true, name: 'Bol', land: 'HR', kueste: 'fels', laden: () => import('./bol.json'), geschosse: [2, 3], liegen: 'muring', schutz: 250, dunst: 0.0005,
    // Nach Tageslichtfotos vom Stadtkai (commons.wikimedia.org, Category:Bol, Brač, gesehen 2026-12-31): fast alle Häuser am Hafen aus unverputztem hellgrauem Brač-Kalkstein,
    // dahinter einzelne weiße Neubauten; Dächer kräftig orangerote Ziegel. Anteile abgeschätzt, nicht je Haus
    hausfarben: [['#d3cdbf', '#c8623a'], ['#c6bfaf', '#c8623a'], ['#ddd6c6', '#bf5a36'], ['#bab3a3', '#c8623a'], ['#f1efe8', '#c8623a'], ['#cfc6b2', '#b5583a'], ['#d8d2c4', '#bf5a36']],
    // von Süden zwischen den beiden Feuern in das kleine Becken. Innen meist um 2 m, an der Mole 4 bis 5 m (cruiserswiki.org, gelesen 2026-12-27), hier Richtwert; Linien und Breiten geschätzt
    start: { x: 20, y: -260, psiDeg: 85 },
    fairways: [{ line: [[20, -260], [48, 40], [58, 100], [72, 130]], w: 22, depth: 3.5 }, { line: [[72, 130], [62, 160], [40, 158], [26, 150]], w: 16, depth: 3 }],
    // Muringplätze am Stadtkai: Lage und Zahl angenommen
    muringkai: [{ line: [[14.1, 155.6], [67.7, 180.8]], gasse: 12 }],
    startAufgabe: { x: 40, y: -60, psiDeg: 85 },
    box: [60, 168], boxText: 'am inneren Nordkai', quay: [90, 128], quayText: 'an der Innenseite der Mole',
    hinweis: 'Sehr kleines Becken, in der Saison am Nachmittag meist voll. Fähren und Ausflugsboote haben an der Mole Vorrang.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'NL'],
    // Kirche Gospa od Karmela und Dominikanerkloster auf der Landspitze im Osten: Lage und Grundriss aus OpenStreetMap, Höhen geschätzt
    wahrzeichen: [
      { art: 'kirche', x: 44, y: 215, psiDeg: 18, h: 9, schiffe: [[-11, -5.5, 11, 5.5]], wand: '#ddd2b8', dach: '#b0704a', sued: true }, { art: 'turm', x: 55, y: 220, psiDeg: 18, b: 4, h: 20 },
      { art: 'kirche', x: 831, y: 90.5, psiDeg: 0, h: 8, schiffe: [[-9, -6.5, 9, 6.5]], wand: '#ddd2b8', dach: '#b0704a', sued: true }, { art: 'turm', x: 843, y: 84, psiDeg: 0, b: 3.6, h: 18 },
    ],
  },
  {
    id: 'maslinica', stadtkai: true, name: 'Maslinica', land: 'HR', kueste: 'fels', laden: () => import('./maslinica.json'), geschosse: [2, 2], liegen: 'muring', schutz: 350, dunst: 0.0005,
    // von Westen zwischen den Inselchen hindurch in die kleine Bucht. Tiefen nach EMODnet, innen Richtwert; Linien und Breiten geschätzt
    start: { x: -480, y: 20, psiDeg: 5 },
    fairways: [{ line: [[-480, 20], [-200, 48], [-85, 46], [30, 36], [70, 42]], w: 28, depth: 4 }, { line: [[30, 55], [62, 62], [98, 58]], w: 18, depth: 3.5 }, { line: [[60, 25], [85, 22]], w: 18, depth: 3.5 }],
    // Muringplätze am Stadtkai: Lage und Zahl angenommen
    muringkai: [{ line: [[18.8, 76.4], [62.1, 74], [100.6, 68.8]], gasse: 12 }],
    startAufgabe: { x: -210, y: 47, psiDeg: 0 },
    box: [92, 62], boxText: 'am Nordkai hinten in der Bucht', quay: [78, 13], quayText: 'an der Südseite der Bucht',
    hinweis: 'Vor dem Ort liegt eine Kette kleiner Inseln, dazwischen ist es stellenweise flach. Die Ankerbucht Šešula liegt gleich südlich.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'NL'],
  },
  {
    id: 'sesula', name: 'Uvala Šešula (Ankerbucht)', land: 'HR', kueste: 'pinien', laden: () => import('./sesula.json'), dunst: 0.0005,
    // von Südwesten in die verzweigte Bucht südlich von Maslinica; Tiefen nach EMODnet, Ankerplatz und Lieger geschätzt
    start: { x: -190, y: -190, psiDeg: 18 },
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    anker: { lieger: [[95, -45], [195, 75], [235, 15], [145, -105], [55, -105]], platz: [145, 15], r: 30, text: 'im mittleren Arm' },
    hinweis: 'Schmale Bucht mit Restaurants, die eigene Bojen auslegen; die fehlen hier. Bei starkem Jugo kommt Schwell herein, der ist nicht nachgebildet.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'NL'],
  },
  {
    id: 'palmizana', schwimmstege: true /* floating=yes in OpenStreetMap */, name: 'Palmižana', land: 'HR', kueste: 'pinien', laden: () => import('./palmizana.json'), geschosse: [1, 2], liegen: 'muring', schutz: 400, dunst: 0.0005,
    // von Norden zwischen Hrid Baba und der Halbinsel hinein; 3 bis 10 m je nach Quelle (kroati.de, cruiserswiki.org, gelesen 2026-12-29), hier Richtwert
    start: { x: 300, y: 600, psiDeg: -92 }, startAufgabe: { x: 260, y: 260, psiDeg: -110 },
    fairways: [{ line: [[300, 600], [290, 350], [220, 140], [110, 55]], w: 50, depth: 9 }, { line: [[110, 55], [20, 60], [-60, 55], [-105, 48]], w: 14, depth: 5 }, { line: [[110, 55], [70, 26], [0, 22], [-95, 6]], w: 14, depth: 5 }],
    ohnePlaetze: [{ x0: -500, y0: -760, x1: 0, y1: -200 }], // Vinogradišće auf der Südseite ist ein eigener Ort
    box: [-40, 48], boxText: 'an einem der Schwimmstege, mit dem Heck zum Steg', quay: [70, 105], quayText: 'am Kai an der Nordseite',
    hinweis: 'Gut geschützte Marina auf der Insel Sveti Klement, offen von April bis Oktober. Halte dich in der Einfahrt frei von der Klippe Baba mit ihrer schwarz-roten Bake.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'NL'],
  },
  {
    id: 'vinogradisce', schwimmstege: true /* floating=yes in OpenStreetMap */, name: 'Uvala Vinogradišće (Ankerbucht)', land: 'HR', kueste: 'pinien', laden: () => import('./vinogradisce.json'), dunst: 0.0005,
    // von Süden zwischen den Huken hinein, auf der Südseite von Sv. Klement; Tiefen nach EMODnet, Ankerplatz und Lieger geschätzt
    start: { x: -150, y: -330, psiDeg: 80 },
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    anker: { lieger: [[-90, 65], [-90, 165], [30, 165], [-50, 225], [-60, -5]], platz: [-30, 115], r: 32, text: 'vor den Stegen der Restaurants' },
    hinweis: 'Nach Süden offen. In der Saison liegen hier viele Bojen, die fehlen. Über den Rücken der Insel geht es zu Fuß zur Marina Palmižana.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'NL'],
  },
  {
    id: 'stoncica', name: 'Uvala Stončica (Ankerbucht)', land: 'HR', kueste: 'pinien', laden: () => import('./stoncica.json'), geschosse: [1, 2], dunst: 0.0005,
    // Nach Fotos der Bucht (commons.wikimedia.org, „Stoncica beach bay on Vis island, Croatia“, „Stončica Bay from sea“, gesehen 2026-12-31): wenige Häuser aus grauem Bruchstein
    // und weißem Putz unter roten Ziegeln, ein- bis zweigeschossig am Ufer. Zuordnung erfunden
    hausfarben: [['#c9bfaa', '#b85a3a'], ['#eeebe3', '#c0603a'], ['#bdb39f', '#a9583c'], ['#d8cfbc', '#c0603a']],
    // von Norden, das Leuchtfeuer Rt Stončica (E3432) bleibt im Osten; Tiefen nach EMODnet, Ankerplatz und Lieger geschätzt
    start: { x: -250, y: 250, psiDeg: -113 },
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    anker: { lieger: [[-370, -180], [-430, -320], [-430, -140], [-350, -110], [-450, -390]], platz: [-420, -240], r: 36, text: 'in der Mitte der Bucht' },
    // Konoba Stončica (OpenStreetMap-Knoten 5521655821): Schild, Tische und Schirme vor der Seeseite, Anordnung angenommen
    gastro: [{ art: 'front', p: [-533.1, -561], q: [-542.1, -557], text: 'KONOBA STONČICA', farbe: '#5b6f4a' },
      { art: 'tische', x: -539.6, y: -553.6, n: 5, a: [2.5, -1.1], m: 2, b: [1.15, 2.6], platte: '#a88458', schirme: 2, schirm: '#efe6cf', gaeste: 0.6 }],
    hinweis: 'Quellen nennen in der Mitte 6 bis 7 m, manche mehr. Zum Strand am Ende wird es flach.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'NL'],
  },
  {
    id: 'stiniva', name: 'Uvala Stiniva (Ankerbucht)', land: 'HR', kueste: 'fels', laden: () => import('./stiniva.json'), dunst: 0.0005,
    // von Süden vor die Felsspalte; der Strand liegt dahinter. Tiefen nach EMODnet, Ankerplatz und Lieger geschätzt
    start: { x: 80, y: -420, psiDeg: 95 },
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    anker: { lieger: [[65, 0], [85, -160], [55, -240], [145, -290]], platz: [85, -80], r: 26, text: 'vor der Felsspalte' },
    hinweis: 'Badebucht zwischen hohen Felsen. Mehrere Quellen raten vom Ankern ab (Felsgrund, tief), in der Saison liegen wenige Bojen; die fehlen hier. Abstand zu den Schwimmern halten.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'NL'],
  },
  {
    id: 'krknjasi', name: 'Krknjaši (Ankerbucht)', land: 'HR', kueste: 'fels', laden: () => import('./krknjasi.json'), dunst: 0.0005,
    // von Süden an Drvenik Veli entlang in die flache Lagune hinter den beiden Inselchen; Tiefen nach EMODnet, Ankerplatz und Lieger geschätzt
    start: { x: -400, y: -330, psiDeg: 88 },
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    anker: { lieger: [[-250, 70], [-140, 60], [-140, 180], [-270, 140], [-100, 120]], platz: [-190, 120], r: 34, text: 'in der Blauen Lagune' },
    hinweis: 'Heller Sand auf 3 bis 6 m, zwischen den Inselchen flacher. Bei Süd und Südost ist es hier unruhig.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'NL'],
  },
  {
    id: 'lucice', name: 'Uvala Lučice (Ankerbucht)', land: 'HR', kueste: 'pinien', laden: () => import('./lucice.json'), dunst: 0.0005,
    // von Süden in die Bucht mit mehreren Armen; Tiefen nach EMODnet, Ankerplatz und Lieger geschätzt
    start: { x: 150, y: -150, psiDeg: 115 },
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    anker: { lieger: [[15, 395], [-115, 455], [-35, 535], [35, 325], [-195, 455]], platz: [-35, 455], r: 32, text: 'im Westarm' },
    hinweis: 'Mehrere Arme, jeder gegen andere Winde geschützt. In der Saison liegen hier Bojen; die fehlen.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'NL'],
  },
  {
    id: 'dubrovnik', name: 'Dubrovnik, vor dem alten Hafen (Ankerplatz)', land: 'HR', kueste: 'fels', laden: () => import('./dubrovnik.json'), geschosse: [3, 4], dunst: 0.0005,
    kaimauer: [[-130, -160, 90, 60]], // alter Hafen und Kaše gemauert
    // Nach Fotos (commons.wikimedia.org, „Old Port and historical center of Dubrovnik … from the south“, „Old harbour, Dubrovnik 01“, gesehen 2026-12-31): hellgrauer Kalkstein,
    // weiß und cremefarben verputzte Häuser in Ploče, am alten Hafen einzelne rosa und ockerfarbene Fassaden; Ziegel überwiegend leuchtend orange (nach 1991 neu gedeckt),
    // einige verblichen braun. Anteile abgeschätzt, nicht je Haus
    hausfarben: [['#e6e0d2', '#d0663a'], ['#d9d2c2', '#c75f36'], ['#f0ece3', '#d8703f'], ['#cfc7b5', '#b0704f'], ['#ebe4d4', '#d0663a'], ['#d8b2a2', '#c75f36'], ['#e2d6bb', '#d8703f'], ['#c4bcaa', '#d0663a'], ['#f2efe8', '#c75f36'], ['#dfd2b4', '#a8664a']],
    // In den alten Hafen dürfen Gastyachten nicht; vom Kopf der Porporela (rotes Feuer E3610) mindestens 25 m Abstand (my-sea, CruisersWiki, Noonsite; gelesen 2026-12-27).
    // Von Südwesten unter der Mauer entlang; Tiefen nach EMODnet, Ankerplatz und Lieger geschätzt
    start: { x: -330, y: -480, psiDeg: 12 },
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    anker: { lieger: [[330, -50], [180, -20], [340, -230], [450, -130], [200, -290]], platz: [235, -140], r: 38, text: 'zwischen altem Hafen und Lokrum' },
    hinweis: 'Der alte Hafen ist für Gastyachten gesperrt. Halte vom Molenkopf mit dem roten Feuer mindestens 25 m Abstand. Nach Süden offen: Bei Jugo nach Gruž oder Komolac.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'IT', 'SI'],
    // Stadtmauer, Türme und Festungen: Verlauf und Grundrisse aus OpenStreetMap, Höhen geschätzt (die Mauer ist stellenweise bis 25 m hoch). Kirchen: Lage und Grundriss von dort, Höhen geschätzt
    wahrzeichen: [
      { art: 'stadtmauer', x: -200, y: 0, psiDeg: 0, dick: 4,
        zug: [[-465, 50, 13], [-486, 10, 13], [-505, -32, 12], [-495, -53, 11], [-469, -102, 11], [-465, -125, 11], [-464, -148, 11], [-466, -166, 11], [-429, -194, 11], [-410, -215, 11], [-373, -219, 11], [-345, -232, 11], [-319, -237, 11], [-276, -259, 11], [-260, -266, 11], [-247, -273, 11], [-233, -264, 11], [-219, -246, 11], [-187, -254, 11], [-160, -249, 11], [-141, -252, 11], [-122, -240, 11], [-75, -216, 11], [-53, -223, 11], [-47, -211, 11], [-54, -195, 11], [-17, -173, 12],
          [-20, -135, 11], [-56, -130, 10], [-99, -130, 10], [-126, -131, 10], [-125, -109, 10], [-109, -92, 10], [-106, -34, 10], [-138, -32, 10], [-132, 7, 10], [-100, 27, 11], [-72, 50, 12], [-55, 50, 12], [-54, 74, 13], [-66, 84, 14],
          [-89, 93, 15], [-134, 95, 16], [-190, 96, 16], [-230, 116, 16], [-258, 145, 16], [-289, 166, 16], [-318, 183, 16], [-340, 174, 16], [-369, 143, 15], [-399, 98, 15], [-423, 63, 14], [-440, 74, 13], [-459, 57, 13]],
        tuerme: [
          { h: 25, kranz: true, pts: [[-342, 177], [-339, 176], [-331, 174], [-325, 174], [-321, 178], [-317, 186], [-316, 196], [-319, 202], [-323, 205], [-332, 209], [-342, 206], [-347, 202], [-350, 192], [-347, 182]] }, // Minčeta
          { h: 12, pts: [[-505, -32], [-514, -48], [-525, -43], [-532, -43], [-537, -37], [-537, -32], [-532, -25], [-521, -28], [-514, -29], [-509, -30]] }, // Bokar
          { h: 18, pts: [[4, -106], [9, -112], [11, -118], [10, -124], [3, -136], [0, -138], [3, -143], [12, -157], [9, -172], [-7, -169], [-17, -175], [-20, -171], [-14, -159], [-10, -148], [-22, -143], [-20, -135], [-6, -102]] }, // Sv. Ivan
          { h: 12, pts: [[-259, -265], [-257, -261], [-249, -265], [-235, -266], [-235, -265], [-233, -264], [-232, -270], [-234, -273], [-247, -273], [-256, -270], [-260, -266]] }, // Sv. Margarita
          { h: 11, pts: [[-53, 46], [-59, 30], [-51, 30], [-48, 32], [-46, 34], [-46, 37], [-46, 40], [-47, 43]] }, // Sv. Luka
          { h: 12, pts: [[-410, -215], [-411, -220], [-408, -223], [-404, -223], [-401, -219], [-404, -215]] }, // Sv. Petar
          { h: 12, pts: [[-124, -236], [-122, -239], [-141, -252], [-160, -255], [-160, -249]] }, // Sv. Stjepan
          { h: 12, pts: [[-50, -196], [-45, -211], [-53, -224], [-69, -223], [-75, -217]] }, // Sv. Spasitelj
          { h: 13, pts: [[-36, 107], [22, 129], [15, 89], [-24, 88], [-27, 103], [-34, 101]] }, // Revelin
          { h: 18, pts: [[-649, -73], [-649, -66], [-666, -44], [-681, -31], [-691, -27], [-695, -30], [-694, -42], [-691, -55], [-688, -82]] }, // Lovrijenac, auf dem Felsen
        ] },
      // Kathedrale, Sv. Vlaho, Sv. Ignacije, Franziskaner, Dominikaner, Uhrturm an der Luža (31 m)
      { art: 'kuppel', x: -178, y: -148, psiDeg: 0, r: 6, h: 24, wand: '#ded3ba', dach: '#8f9a96' }, { art: 'kirche', x: -178, y: -148, psiDeg: 0, h: 15, schiffe: [[-13, -9, 20, 9]], wand: '#ded3ba', dach: '#b0704a', sued: true },
      { art: 'kuppel', x: -182, y: -62, psiDeg: 0, r: 5, h: 19, wand: '#ded3ba', dach: '#8f9a96' }, { art: 'kirche', x: -182, y: -62, psiDeg: 76, h: 13, schiffe: [[-12, -9, 12, 9]], wand: '#ded3ba', dach: '#b0704a', sued: true },
      { art: 'kirche', x: -281, y: -178, psiDeg: -35, h: 15, schiffe: [[-18, -9, 18, 9]], wand: '#ded3ba', dach: '#b0704a', sued: true },
      { art: 'kirche', x: -392, y: 47, psiDeg: 167, h: 12, schiffe: [[-22, -8, 22, 8]], wand: '#ded3ba', dach: '#b0704a', sued: true }, { art: 'turm', x: -388, y: 58, psiDeg: -13, b: 6, h: 40, dach: '#a9a08c' },
      { art: 'kirche', x: -116, y: 44, psiDeg: 8, h: 14, schiffe: [[-18, -8, 14, 8]], wand: '#ded3ba', dach: '#b0704a', sued: true }, { art: 'turm', x: -106, y: 60, psiDeg: 8, b: 6, h: 38, dach: '#a9a08c' },
      { art: 'turm', x: -145, y: -29, psiDeg: 10, b: 5, h: 31, dach: '#a9a08c' },
    ],
  },
  {
    id: 'gruz', stadtkai: true, name: 'Dubrovnik-Gruž (Marina Frapa)', land: 'HR', kueste: 'fels', laden: () => import('./gruz.json'), geschosse: [2, 4], liegen: 'muring', schutz: 500, dunst: 0.0005,
    // Nach Fotos der Marina Frapa (my-sea.com „Marina Frapa Dubrovnik“, gesehen 2026-12-31): am Hang von Lapad weiß und cremefarben verputzte Häuser, einzelne aus Bruchstein
    hausfarben: STEIN_DUBROVNIK,
    // von Nordwesten durch den Hafen, an Fähren und Stadtkai vorbei zur Marina Frapa am Westufer. Tiefen am Stadtkai 1,4 bis 7,3 m je nach Quelle (my-sea, SeaHelp; gelesen 2026-12-27);
    // das Raster zeigt hier nur grobe Werte, Fahrwasser darum als Richtwert
    start: { x: -700, y: 690, psiDeg: -35 },
    fairways: [
      { line: [[-700, 690], [-470, 520], [-300, 290], [-130, 40], [-40, -160], [60, -330]], w: 110, depth: 8 },
      { line: [[20, -80], [72, -200], [108, -300]], w: 50, depth: 5 },
      { line: [[-90, -120], [-190, -222], [-285, -315]], w: 34, depth: 4.5 }, { line: [[-40, -200], [-135, -285], [-205, -352]], w: 26, depth: 4.5 },
    ],
    startAufgabe: { x: -120, y: 30, psiDeg: -62 },
    box: [-240, -245], boxText: 'an einem der Stege der Marina Frapa', quay: [78, -170], quayText: 'am Stadtkai von Gruž',
    hinweis: 'Fähren und Ausflugsschiffe haben hier viel Verkehr; der fehlt. Bei Westwind steht im Sommer Schwell am Stadtkai, nachgebildet ist er nicht.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'NL'],
    schiffe: [{ art: 'faehre', x: -279.3, y: 362.4, psiDeg: 128.6, l: 88, b: 17, farbe: '#f2f4f5' }, { art: 'faehre', x: -172.3, y: 232.9, psiDeg: 129.5, l: 60, b: 14, farbe: '#f2f4f5' }], // Fähren am Kai: Zahl, Größe und Lage erfunden
  },
  {
    id: 'komolac', name: 'Komolac (ACI Marina Dubrovnik)', land: 'HR', kueste: 'pinien', laden: () => import('./komolac.json'), geschosse: [2, 3], liegen: 'muring', schutz: 400, dunst: 0.0005,
    // Nach Fotos der Rijeka Dubrovačka (commons.wikimedia.org, „Komolac.jpg“, gesehen 2026-12-31): fast nur weiß verputzte neuere Häuser unter orangen Ziegeln. Zuordnung erfunden
    hausfarben: [['#f2efe8', '#c8643a'], ['#e9e5dc', '#d0703f'], ['#f5f3ee', '#b85f3c'], ['#ddd5c3', '#c8643a'], ['#efebe2', '#d0703f']],
    // die Rijeka Dubrovačka hinauf, am roten Feuer auf dem Wellenbrecher vorbei in die Marina. Quellen nennen 2,5 bis 5,7 m, ab Rožat schmaler und 3 bis 5 m
    // (my-sea, CruisersWiki; gelesen 2026-12-27); Linien, Breiten und Tiefen im Hafen sind Richtwerte
    start: { x: -860, y: 250, psiDeg: -8 },
    fairways: [
      { line: [[-860, 250], [-640, 200], [-420, 140], [-280, 60]], w: 60, depth: 4.5 },
      { line: [[-280, 60], [-225, 18], [-185, 40], [-165, 72], [-60, 58], [0, 52]], w: 20, depth: 4 }, { line: [[-137, 60], [-84, -48]], w: 24, depth: 3.5 },
    ],
    startAufgabe: { x: -430, y: 145, psiDeg: -20 },
    box: [-118, 0], boxText: 'an einem der Stege der ACI Marina', quay: [-150, 94], quayText: 'innen am Wellenbrecher',
    hinweis: 'Die Brücke an der Mündung ist 49 m hoch und liegt weiter westlich, hier nicht zu sehen. Bei Bora fallen kräftige Böen ins Tal; die sind nicht nachgebildet.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'SI'],
  },
  {
    id: 'cavtat', stadtkai: true, name: 'Cavtat', land: 'HR', kueste: 'pinien', laden: () => import('./cavtat.json'), geschosse: [2, 3], liegen: 'muring', schutz: 500, dunst: 0.0005,
    // Nach Fotos vom Hafen (commons.wikimedia.org, „4.1.17 4 Cavtat 01“, „… 10“, gesehen 2026-12-31): Bruchstein und heller Putz unter orangen Ziegeln, dazwischen Zypressen
    hausfarben: STEIN_DUBROVNIK,
    // von Nordwesten zwischen den Halbinseln Rat und Sustjepan zur Riva. Dort 4 bis 8 m, mit dem Heck zum Kai (my-sea, CruisersWiki; gelesen 2026-12-27); Linien und Breiten geschätzt
    start: { x: -820, y: 330, psiDeg: -40 },
    fairways: [{ line: [[-820, 330], [-640, 170], [-400, 30], [-190, 0]], w: 70, depth: 8 }, { line: [[-190, 0], [-150, -20], [-125, -80]], w: 26, depth: 4.5 }, { line: [[-190, 0], [-170, 40]], w: 26, depth: 4.5 }],
    // Plätze am Stadtkai: Lage und Zahl angenommen
    muringkai: [{ line: [[-129.4, 25.7], [-121, -5.8], [-108, -69.5]], gasse: 14 }],
    startAufgabe: { x: -380, y: 25, psiDeg: -8 },
    box: [-119, -15], boxText: 'an der Riva', quay: [-146, 54], quayText: 'am Nordende der Riva',
    hinweis: 'Hier wird auch einklariert. Ankern kann man nebenan in der Bucht Tiha, offen nach Norden.',
    flaggen: ['HR', 'HR', 'AT', 'DE', 'IT', 'IT', 'SI', 'SI'],
    // Kloster Gospa od Snijega und Mausoleum der Familie Račić auf der Halbinsel: Lage aus OpenStreetMap, Maße geschätzt
    wahrzeichen: [
      { art: 'kirche', x: -285, y: 139, psiDeg: 5, h: 8, schiffe: [[-12, -5, 12, 5]], wand: '#ddd2b8', dach: '#b0704a', sued: true }, { art: 'turm', x: -271, y: 146, psiDeg: 5, b: 4, h: 18 },
      { art: 'kuppel', x: -345, y: 274, psiDeg: 0, r: 4.5, h: 9, wand: '#efeade', dach: '#e4dfd2' },
    ],
  },
  {
    id: 'sipan', name: 'Šipanska Luka (Ankerbucht)', land: 'HR', kueste: 'pinien', laden: () => import('./sipan.json'), geschosse: [2, 3], dunst: 0.0005,
    // Nach Fotos vom Wasser (commons.wikimedia.org, „Šipanska Luka, pogled s morske strane“, gesehen 2026-12-31): Bruchsteinhäuser und heller Putz unter orangen Ziegeln
    hausfarben: STEIN_DUBROVNIK,
    // von Nordwesten in die lange Bucht. Am Kai nennen Quellen nur rund 1,5 m (CruisersWiki, my-sea; gelesen 2026-12-27), darum Ankern. Ankerplatz und Lieger geschätzt
    start: { x: -760, y: 400, psiDeg: -42 },
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    anker: { lieger: [[-420, 110], [-235, -30], [-245, -120], [-440, 20]], platz: [-330, 0], r: 34, text: 'vor dem Ort' },
    hinweis: 'Am Kai ist es für die meisten Yachten zu flach. Bei starkem Nordwest steht Schwell in die Bucht. Im Westen liegen in der Saison Bojen; die fehlen.',
    flaggen: ['HR', 'HR', 'AT', 'DE', 'IT', 'SI', 'SI'],
    wahrzeichen: [{ art: 'kirche', x: 38, y: -254, psiDeg: 10, h: 9, schiffe: [[-11, -5, 11, 5]], wand: '#ddd2b8', dach: '#b0704a', sued: true }, { art: 'turm', x: 27, y: -248, psiDeg: 10, b: 4, h: 19 }],
  },
  {
    id: 'lopud', name: 'Lopud (Ankerplatz)', land: 'HR', kueste: 'pinien', laden: () => import('./lopud.json'), geschosse: [2, 3], dunst: 0.0005,
    // Nach Fotos vom Wasser (commons.wikimedia.org, „Lopud Island (44399696484)“, gesehen 2026-12-31): Häuserzeile aus grauem Bruchstein am Ufer, wenige weiße, orange Ziegel
    hausfarben: STEIN_DUBROVNIK,
    // von Nordwesten vor den Ort; Tiefen nach EMODnet, für den kleinen Hafen ist keine belegt. Ankerplatz und Lieger geschätzt
    start: { x: -760, y: 520, psiDeg: -45 },
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    anker: { lieger: [[-520, 60], [-410, 280], [-620, 30], [-520, 270]], platz: [-455, 165], r: 36, text: 'vor der Bucht von Lopud' },
    hinweis: 'Im kleinen Hafen liegen Fischer und Fähren. Autos gibt es auf der Insel nicht.',
    flaggen: ['HR', 'HR', 'AT', 'DE', 'IT', 'IT', 'SI'],
    // Franziskanerkloster mit Kirche Gospa od Špilice auf der Huk, Festung Sutvrač auf dem Hügel: Lage aus OpenStreetMap, Maße geschätzt
    wahrzeichen: [
      { art: 'kirche', x: -318, y: 564, psiDeg: -38, h: 9, schiffe: [[-14, -5, 14, 5]], wand: '#ddd2b8', dach: '#b0704a', sued: true }, { art: 'turm', x: -330, y: 580, psiDeg: -38, b: 4.5, h: 24 },
      { art: 'festung', x: 314, y: 346, psiDeg: 0, h: 7, pts: [[-22, -14], [18, -17], [24, 10], [-6, 18], [-25, 8]] },
    ],
  },
  {
    id: 'polace', name: 'Polače, Mljet (Ankerbucht)', land: 'HR', kueste: 'pinien', laden: () => import('./polace.json'), geschosse: [2, 3], dunst: 0.0005,
    // Nach Luftbildern (commons.wikimedia.org, „Blick auf den Hafen Polace auf Mljet, Kroatien“, gesehen 2026-12-31): Häuserzeile am Ufer weiß und cremefarben verputzt,
    // wenige aus Bruchstein, Ziegel orange. Anteile abgeschätzt, Zuordnung erfunden
    hausfarben: [['#f2efe8', '#c8643a'], ['#e9e5dc', '#d0703f'], ['#ddd5c3', '#b85f3c'], ['#f5f3ee', '#c8643a'], ['#cfc6b2', '#d0703f']],
    // von Osten hinter den Inseln entlang in die Bucht. Vor den Wirtshausstegen ankert man auf 2 bis 5 m (CruisersWiki, my-sea; gelesen 2026-12-27); Ankerplatz und Lieger geschätzt
    start: { x: 720, y: 100, psiDeg: 180 },
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    anker: { lieger: [[-30, 120], [180, 40], [100, 180], [240, -40], [-60, 260]], platz: [85, -50], r: 38, text: 'vor dem Ort' },
    hinweis: 'Rundum geschützt, dahinter liegt der Nationalpark. Am Ufer stehen Reste eines spätrömischen Palasts; die fehlen hier.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI', 'SI'],
  },
  {
    id: 'pomena', name: 'Pomena, Mljet', land: 'HR', kueste: 'pinien', laden: () => import('./pomena.json'), geschosse: [2, 3], liegen: 'muring', schutz: 400, dunst: 0.0005,
    // Nach einem Luftbild (commons.wikimedia.org, „Luftbild des Hafens Pomena auf Mljet und der Insel Pomestak in Kroatien“, gesehen 2026-12-31): Hotel und Häuser
    // weiß und cremefarben verputzt unter orangen Ziegeln. Zuordnung erfunden
    hausfarben: [['#f2efe8', '#c8643a'], ['#e9e5dc', '#d0703f'], ['#ddd5c3', '#b85f3c'], ['#f5f3ee', '#c8643a'], ['#cfc6b2', '#d0703f']],
    // von Nordwesten hinter Pomeštak in die kleine Bucht. Am Steg rund 2 m, davor fällt der Grund steil ab (CruisersWiki; gelesen 2026-12-27); am Hotelkai Richtwert
    start: { x: -300, y: 240, psiDeg: -8 },
    fairways: [{ line: [[-300, 240], [-50, 230], [90, 190], [125, 100]], w: 50, depth: 9 }, { line: [[125, 100], [138, 40], [140, -15]], w: 34, depth: 4 }, { line: [[138, 60], [168, 36]], w: 26, depth: 3.5 }],
    // Plätze am Hotelkai: Lage und Zahl angenommen
    muringkai: [{ line: [[52, 58.3], [100, -11.5]], gasse: 14 }],
    startAufgabe: { x: 60, y: 200, psiDeg: -60 },
    box: [76, 24], boxText: 'am Kai vor dem Hotel', quay: [181, 35], quayText: 'am Ostufer nördlich des Stegs',
    hinweis: 'Von hier sind es ein paar Minuten zu Fuß zu den Salzseen von Mljet. Offen nach Nordwest.',
    flaggen: ['HR', 'HR', 'AT', 'DE', 'IT', 'SI', 'SI'],
  },
  {
    id: 'okuklje', name: 'Okuklje, Mljet (Ankerbucht)', land: 'HR', kueste: 'pinien', laden: () => import('./okuklje.json'), geschosse: [2, 3], dunst: 0.0005,
    // von Nordosten um die Huk (grünes Feuer) in die runde Bucht; das rote Feuer steht auf einem Felsen. Tiefen nach EMODnet und Richtwert, nicht belegt; Ankerplatz und Lieger geschätzt
    start: { x: 160, y: 330, psiDeg: -115 },
    untiefen: [{ x: -303, y: -37, r: 14, depth: 0.5 }],
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    anker: { lieger: [[-385, -52], [-255, 30], [-255, -55]], platz: [-335, 30], r: 28, text: 'in der Mitte der Bucht' },
    hinweis: 'Eng, aber fast rundum geschützt. Das rote Feuer steht auf einem Felsen mitten in der Bucht, halte Abstand. Wirtshausstege und Bojen fehlen.',
    flaggen: ['HR', 'HR', 'AT', 'DE', 'IT', 'SI', 'SI'],
  },
  {
    id: 'skrivenaluka', name: 'Skrivena Luka, Lastovo', land: 'HR', kueste: 'pinien', laden: () => import('./skrivenaluka.json'), geschosse: [1, 2], liegen: 'muring', schutz: 500, dunst: 0.0005,
    // von Südwesten am roten Feuer vorbei in die Bucht, der Leuchtturm Struga steht im Süden auf dem Kliff. Steg Porto Rosso mit Muring, 2,5 bis 4 m (my-sea, CruisersWiki; gelesen 2026-12-27)
    start: { x: -560, y: -60, psiDeg: 0 },
    fairways: [{ line: [[-560, -60], [-330, -60], [-150, 60], [-90, 220], [-110, 400]], w: 80, depth: 9 }, { line: [[-110, 400], [-180, 415], [-235, 425]], w: 40, depth: 4 }],
    startAufgabe: { x: -100, y: 260, psiDeg: 100 },
    box: [-225, 450], boxText: 'am Steg von Porto Rosso', quay: [-190, 449], quayText: 'außen am Steg von Porto Rosso',
    hinweis: 'Der Name heißt „versteckter Hafen“: Von See ist die Einfahrt kaum zu sehen. Man kann hier auch auf 5 bis 15 m ankern.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI'],
    // Leuchtturm Struga: Lage aus OpenStreetMap, Maße und Farbe geschätzt; Kirche Sv. Ciprijan ebenso
    wahrzeichen: [{ art: 'leuchtturm', x: -366, y: -600, psiDeg: 0, b: 6, h: 20, rund: ['#e6dfcf', '#e6dfcf', '#e6dfcf'] }, { art: 'kirche', x: 559, y: 376, psiDeg: 0, h: 5, schiffe: [[-6, -3.5, 6, 3.5]], wand: '#ddd2b8', dach: '#b0704a', sued: true }],
  },
  {
    id: 'zaklopatica', schwimmstege: true /* floating=yes in OpenStreetMap */, name: 'Zaklopatica, Lastovo', land: 'HR', kueste: 'pinien', laden: () => import('./zaklopatica.json'), geschosse: [2, 3], liegen: 'muring', schutz: 400, dunst: 0.0005,
    // von Norden östlich um das Inselchen (rotes Feuer an der Ostseite) zu den Wirtshauskais, dort Muring, 2 bis 5 m (my-sea, CruisersWiki; gelesen 2026-12-27); Linien und Breiten geschätzt
    start: { x: 60, y: 420, psiDeg: -70 },
    fairways: [{ line: [[60, 420], [118, 290], [126, 200], [122, 110], [90, 55]], w: 36, depth: 5 }, { line: [[172, 46], [150, 42], [90, 26], [40, 5]], w: 34, depth: 4 }],
    // Plätze an den Wirtshauskais: Lage und Zahl angenommen
    muringkai: [{ line: [[162.7, 8.3], [93.2, -16], [55, -28.2]], gasse: 14 }],
    startAufgabe: { x: 122, y: 215, psiDeg: -90 },
    box: [115, -8], boxText: 'am Kai vor den Wirtshäusern', quay: [184, 26], quayText: 'am Ostende der Wirtshauskais',
    hinweis: 'Westlich des Inselchens ist es eng und flach, nimm die östliche Einfahrt. Bei Bora wird es unruhig.',
    flaggen: ['HR', 'HR', 'AT', 'AT', 'DE', 'IT', 'SI'],
  },
  {
    id: 'losinj', stadtkai: true, name: 'Mali Lošinj', land: 'HR', kueste: 'fels', laden: () => import('./losinj.json'), geschosse: [2, 4], liegen: 'muring', schutz: 700, dunst: 0.0005,
    // Nach Tageslichtfotos der Hafenfront vom Wasser (commons.wikimedia.org, „J32 226 Hafen Mali Lošinj“ und „J32 227 Mali Lošinj“, gesehen 2026-12-31): Pastell in Gelb,
    // Creme und Weiß, dazwischen Hellblau, Rosa, Lindgrün und verwitterter grauer Putz; Dächer rote und ältere braune Ziegel. Anteile abgeschätzt, nicht je Haus
    hausfarben: [['#e8d48a', '#b8583a'], ['#efe9da', '#b8583a'], ['#e3d6b4', '#a86448'], ['#e6cf7a', '#a86448'], ['#aebbd0', '#b8583a'], ['#efe9da', '#9a6650'], ['#d9a59a', '#b8583a'],
      ['#c8d6a8', '#a86448'], ['#bfb7a6', '#9a6650'], ['#e8d48a', '#9a6650'], ['#f0e6c8', '#b8583a'], ['#d89a6a', '#a86448'], ['#e3d6b4', '#b8583a']],
    promenade: [[[123.6, -482.1], [225.6, -511.4], [312.7, -570.9]], [[-177.7, -240.4], [-118.6, -296.4], [-60.7, -360.7], [-31.4, -389], [-6.2, -428.3], [3.8, -438.7], [38.4, -476.6]]], // Riva, Kante aus dem Hafenplan
    // in der Bucht nordwestlich der Stadt, Kurs auf die Marina an der Nordostseite
    start: { x: -760, y: 690, psiDeg: -22 },
    // Tiefen nach Echolot-Spuren (OpenSeaMap, PDDL, abgelesen am 2026-12-22): Bucht 28–35 m, vor der Stadt 13–22 m, an der
    // Marina knapp 9 m. Breiten geschätzt, letztes Stück zur Stadt nach dem flachsten Wert dort
    fairways: [
      // EMODnet hat mitten in der Bucht eine Lücke (Tiefe 0): die Breite mit den Werten der Spuren gefüllt, zum Ufer hin geschätzt
      { line: [[-900, 780], [-760, 690], [-620, 620], [-380, 470], [-60, 90]], w: 260, depth: 29 },
      { line: [[-600, 380], [-480, 330], [-180, 40], [20, -140]], w: 200, depth: 12, luecke: true },
      { line: [[-380, 570], [-180, 590]], w: 60, depth: 12, luecke: true },
      { line: [[-60, 90], [117, -207], [190, -300]], w: 80, depth: 17 },
      { line: [[190, -300], [235, -400], [330, -470]], w: 60, depth: 12 },
    ],
    startAufgabe: { x: 150, y: -290, psiDeg: -50 },
    box: [335, -515], boxText: 'an einem der Stege vor der Altstadt',
    quay: [430, -470], quayText: 'an der Riva im Osten des Hafenbeckens',
    hinweis: 'Die Durchfahrt Privlaka im Norden mit ihrer Drehbrücke ist nicht nachgebildet.',
    flaggen: ['AT', 'AT', 'AT', 'HR', 'HR', 'IT', 'SI', 'DE'],
    // Schwimmdock der Werft: Lage und Grundriss aus OpenStreetMap, Höhe geschätzt
    // Pfarrkirche auf dem Hügel: Grundriss aus OpenStreetMap, vereinfacht; Höhe und Farbe geschätzt, der Turm im seitlichen Anbau ist angenommen
    wahrzeichen: [{ art: 'kirche', x: 819.4, y: -715.1, psiDeg: 56.6, h: 12, schiffe: [[-23, -14, 12, 2], [12, -11, 22, 0]], wand: '#e9dfc9', dach: '#b0704a', sued: true }, { art: 'turm', x: 815.2, y: -704.4, psiDeg: 56.6, b: 6, h: 32 }, { art: 'dock', x: -13, y: 414, psiDeg: -67.6, l: 122, b: 36, h: 12 }],
  },
  {
    id: 'cres', stadtkai: true, name: 'Cres', land: 'HR', kueste: 'fels', laden: () => import('./cres.json'), geschosse: [2, 4], liegen: 'muring', schutz: 400, dunst: 0.0005,
    // Nach Fotos des Mandrač bei Tag (my-sea.com, Hafen-Galerie Cres, gesehen 2026-12-31): venezianische Häuser in grauem Stein und Ocker, Blassgelb, Rosa, Hellblau,
    // Creme und Weiß; Dächer rote und braune Ziegel. Anteile abgeschätzt, nicht je Haus
    hausfarben: [['#c9c0ac', '#b0583c'], ['#d9c08a', '#a8604a'], ['#e9dca8', '#b0583c'], ['#dcb3b0', '#b0583c'], ['#b9c6d4', '#a8604a'], ['#ece3cf', '#b0583c'], ['#f1ede4', '#a8604a'], ['#b8ae9c', '#9c5a42'], ['#e3cf9c', '#b0583c']],
    // in der Bucht zwischen Rt Kovačine und der Stadt, Kurs auf die Marina im Südosten
    start: { x: -420, y: 120, psiDeg: -25 },
    // Richtwerte: ACI-Marina und Zufahrt mindestens 4 m, das Becken der Altstadt geschätzt
    fairways: [
      { line: [[-420, 120], [50, -150], [330, -480], [385, -610], [430, -700], [520, -840]], w: 50, depth: 5 },
      { line: [[-150, 60], [20, 230], [72, 330], [80, 420], [90, 458], [50, 530]], w: 26, depth: 3.5 },
    ],
    startAufgabe: { x: 380, y: -600, psiDeg: -55 },
    box: [570, -655], boxText: 'an einem der Stege der ACI-Marina',
    startQuay: { x: 20, y: 390, psiDeg: 10 }, quay: [12, 510], quayText: 'am Westkai im Becken der Altstadt',
    hinweis: 'Zur Altstadt geht es zwischen den beiden Molen hindurch, die Lücke ist schmal. Vor Rt Kovačine draußen an der Einfahrt der Bucht liegt ein Riff; der Kartenausschnitt beginnt erst dahinter.',
    flaggen: ['AT', 'AT', 'HR', 'HR', 'IT', 'SI', 'DE', 'DE'],
    // Türme: Lage und Grundriss aus OpenStreetMap, Höhen und Bauform geschätzt
    wahrzeichen: [{ art: 'turm', x: 82.7, y: 638, psiDeg: 0, b: 6.5, h: 28 }, { art: 'turm', x: 54.2, y: 630.7, psiDeg: 0, b: 5.5, h: 15 }, { art: 'wehrturm', x: -125.5, y: 709.3, psiDeg: 0, b: 9, h: 16, ecken: 24 },
      // Pfarrkirche und Heilig-Geist-Kirche: Grundriss aus OpenStreetMap, Höhe geschätzt
      { art: 'kirche', x: 105.7, y: 639.3, psiDeg: 17, h: 10, schiffe: [[-16, -9, 16, 9]], wand: '#e2d3b4', dach: '#b0704a', sued: true }, { art: 'kirche', x: 317, y: 503.1, psiDeg: -57.1, h: 7, schiffe: [[-11, -4, 9, 5]], wand: '#e2d3b4', dach: '#b0704a', sued: true }],
  },
  {
    id: 'rab', schiffe: RAB_SCHIFFE, stadtkai: true, name: 'Rab', land: 'HR', kueste: 'fels', laden: () => import('./rab.json'), geschosse: [2, 4], liegen: 'muring', schutz: 400, dunst: 0.0005,
    // Nach Tageslichtfotos vom Hafen (commons.wikimedia.org, „20140505 Rab town harbour“, „Grad Rab 03“, „City Rab – panoramio“, gesehen 2026-12-31): an der Riva grauer
    // Kalkstein und weißer Putz, dahinter Weiß, Creme, Ocker und blasses Rosa; Dächer orangerote Ziegel. Anteile abgeschätzt, nicht je Haus
    hausfarben: [['#cfc8b8', '#c0603c'], ['#f0ece2', '#c0603c'], ['#bdb4a2', '#b05a3a'], ['#ece3cc', '#c0603c'], ['#e3cf9a', '#b05a3a'], ['#f0ece2', '#b05a3a'], ['#dcbcae', '#c0603c'], ['#d9d2c2', '#a9563a'], ['#efe7d4', '#c0603c']],
    // von Südwesten zwischen Rt Frkanj und der Insel Tunera, die vier Glockentürme voraus an Backbord
    start: { x: -230, y: -430, psiDeg: 35 },
    // um die Spitze der Altstadt und zwischen den Molenfeuern hindurch; Tiefen sind Richtwerte
    fairways: [{ line: [[-230, -430], [60, -230], [190, -60], [150, 60], [84, 102], [38, 160], [10, 270], [-60, 400], [-110, 500]], w: 34, depth: 4.5 }],
    startAufgabe: { x: 165, y: 40, psiDeg: 135 },
    box: [80, 262], boxText: 'an einem der Stege der ACI-Marina', quay: [6, 190], quayText: 'an der Riva unter der Altstadt',
    hinweis: 'Zwischen dem grünen Feuer auf der Mole und dem roten am Stadtkai ist die Einfahrt nur gut 60 m breit. Ausflugsboote fehlen.',
    flaggen: ['AT', 'AT', 'HR', 'HR', 'IT', 'SI', 'DE', 'DE'],
    // die vier Glockentürme: Lage, Grundriss und Höhe aus OpenStreetMap, Bauform vereinfacht
    // Kirchen daneben: Grundrisse aus OpenStreetMap, vereinfacht; Höhen geschätzt. Leuchtfeuer Sv. Juraj: Höhe aus OpenStreetMap
    wahrzeichen: [...([[-59.9, 12.4, 7, 26], [-105.5, 48.1, 4.6, 16], [-140.4, 132.9, 4.6, 18], [-199.4, 206.5, 4.6, 20]] as const).map(([x, y, b, h]) => ({ art: 'turm', x, y, psiDeg: -57, b, h } as const)),
      { art: 'kirche', x: -4.4, y: -38.4, psiDeg: 42.6, h: 9, schiffe: [[-16, -14, 6, 15]], wand: '#d9c8ab', dach: '#b0704a', sued: true }, { art: 'kirche', x: -95.1, y: 46.8, psiDeg: -52, h: 7.5, schiffe: [[-9, -6, 7, 6]], wand: '#d9c8ab', dach: '#b0704a', sued: true },
      { art: 'kirche', x: -138.1, y: 120.1, psiDeg: -56, h: 8, schiffe: [[-10, -7, 14, 7]], wand: '#d9c8ab', dach: '#b0704a', sued: true }, { art: 'kirche', x: -187.3, y: 200.3, psiDeg: 38.9, h: 7, schiffe: [[-12, -5, 12, 5]], wand: '#d9c8ab', dach: '#b0704a', sued: true }, { art: 'kirche', x: 36.6, y: -83.3, psiDeg: -66.7, h: 7, schiffe: [[-7, -4.5, 7, 4.5]], wand: '#d9c8ab', dach: '#b0704a', sued: true }],
  },
  {
    id: 'krk', stadtkai: true, name: 'Krk', land: 'HR', kueste: 'fels', laden: () => import('./krk.json'), geschosse: [2, 4], liegen: 'muring', schutz: 350, dunst: 0.0005,
    // Nach zwei Fotos vom Hafen (commons.wikimedia.org, gesehen 2026-12-27): Weiß, Creme und blasses Rosa, Stein, orangerote Ziegel. Anteile abgeschätzt, nicht je Haus.
    // Dazu nach „J32 175 Krk-Stadt“ (commons.wikimedia.org, gesehen 2026-12-31): an der Riva auch grauer Kalkstein, Sandbeige und braun verwitterte Ziegel
    hausfarben: [['#eee8dc', '#b8623f'], ['#e6d9bd', '#b0593a'], ['#cfc4ae', '#a9502f'], ['#f1ede4', '#b8623f'], ['#e2c3ab', '#b0593a'], ['#ddd0b4', '#a5553a'], ['#bdb5a3', '#9c6a50'], ['#d8c79f', '#b8623f'], ['#c9c0ad', '#b0593a']],
    // von Südosten auf die Einfahrt zwischen dem Wellenbrecher und der Mole vor der Stadtmauer
    start: { x: 330, y: -230, psiDeg: 135 },
    fairways: [{ line: [[330, -230], [120, 90], [20, 100], [-80, 120], [-180, 100]], w: 40, depth: 4.5 }, { line: [[120, 90], [40, 110]], w: 90, depth: 5, luecke: true }],
    startAufgabe: { x: 85, y: 98, psiDeg: 175 },
    box: [-80, 72], boxText: 'am Schwimmsteg hinter dem Wellenbrecher', quay: [-55, 181], quayText: 'am Kai vor der Stadtmauer',
    hinweis: 'Gemeindehafen ohne Marina: Bei Jugo läuft Schwell in den Hafen, bei Bora ist er gut geschützt; das ist nicht nachgebildet.',
    flaggen: ['AT', 'AT', 'HR', 'HR', 'HR', 'IT', 'SI', 'DE'],
    // Turm von Sv. Kvirin mit Zwiebelhaube und die Wehrtürme: Lage aus OpenStreetMap, Höhen und Bauform geschätzt
    wahrzeichen: [{ art: 'turm', x: 2.1, y: 242.7, psiDeg: 0, b: 7, h: 32, zwiebel: true }, { art: 'wehrturm', x: -136.5, y: 232.1, psiDeg: 0, b: 8.5, h: 13, ecken: 6 },
      // Dom und runder Turm des Frankopanen-Kastells: Grundriss aus OpenStreetMap, Höhen geschätzt
      { art: 'kirche', x: 25.8, y: 258.4, psiDeg: 33, h: 10, schiffe: [[-24, -11, 20, 8]], wand: '#d9c8ab', dach: '#b0704a', sued: true }, { art: 'wehrturm', x: 73, y: 263, psiDeg: 0, b: 11, h: 16, ecken: 24 }],
  },
  {
    id: 'ilovik', stadtkai: 30, name: 'Ilovik', land: 'HR', kueste: 'fels', laden: () => import('./ilovik.json'), geschosse: [1, 2], liegen: 'muring', schutz: 250, dunst: 0.0005,
    // von Nordwesten in den Kanal zwischen Ilovik und Sveti Petar
    start: { x: -420, y: 90, psiDeg: -30 },
    // im Kanal 5 bis 10 m (veröffentlichte Angaben), am Kai geschätzt
    fairways: [{ line: [[-420, 90], [-200, -70], [-95, -230], [-90, -300], [-150, -290]], w: 44, depth: 5 }],
    startAufgabe: { x: -90, y: -190, psiDeg: 265 },
    box: [0, 0], boxText: '', quay: [-185, -243], quayText: 'innen an der Mole vor dem Dorf',
    anker: { lieger: [[-360, 175], [-290, 130], [-85, 88], [-30, 35], [30, -30], [85, -90], [140, -145]], platz: [-150, 115], r: 38, text: 'zwischen Ilovik und Sveti Petar' },
    hinweis: 'In der Saison liegen im Kanal gebührenpflichtige Bojen, dann ankert man dort nicht. Hier ist es ein Ankerplatz in der Vorsaison; die Bojen fehlen.',
    flaggen: ['AT', 'AT', 'HR', 'HR', 'IT', 'SI', 'DE', 'DE'],
    // Dorfkirche: Grundriss aus OpenStreetMap, Höhe geschätzt
    wahrzeichen: [{ art: 'kirche', x: -294, y: -241.4, psiDeg: 43.2, h: 7, schiffe: [[-10.5, -4.8, 10.5, 4.8]], wand: '#e2d3b4', dach: '#b0704a', sued: true }],
  },
  {
    id: 'krivica', name: 'Uvala Krivica (Ankerbucht)', land: 'HR', kueste: 'pinien', laden: () => import('./krivica.json'), dunst: 0.0005,
    // von Süden in die schmale, rundum bewaldete Bucht
    start: { x: 0, y: -230, psiDeg: 65 },
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    anker: { lieger: [[214, 345], [178, 288], [125, 232], [97, 176], [190, 25], [180, -70]], platz: [105, 85], r: 36, text: 'in der bewaldeten Bucht' },
    hinweis: 'Pinien bis ans Wasser, bei Bora und Jugo gut geschützt. In der Saison liegen innen gebührenpflichtige Bojen mit Landleinen; die fehlen hier.',
    flaggen: ['AT', 'AT', 'HR', 'HR', 'IT', 'SI', 'DE', 'DE'],
  },
  {
    id: 'balvanida', name: 'Uvala Balvanida (Ankerbucht)', land: 'HR', kueste: 'pinien', laden: () => import('./balvanida.json'), dunst: 0.0005,
    // von Südwesten um die Südhuk in die Bucht
    start: { x: -60, y: -160, psiDeg: 50 },
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    anker: { lieger: [[440, 40], [372, 24], [306, 22], [275, 115], [195, 132], [135, 105]], platz: [205, 55], r: 38, text: 'vor dem Pinienwald' },
    hinweis: 'Ruhige Bucht im Süden von Lošinj, im Wald darüber steht eine Konoba. In der Saison liegen auch hier Bojen; die fehlen.',
    flaggen: ['AT', 'AT', 'HR', 'HR', 'IT', 'SI', 'DE', 'DE'],
  },
  {
    id: 'oudeschild', stadtkai: 135, name: 'Oudeschild (Texel)', land: 'NL', laden: () => import('./oudeschild.json'), gemessen: () => import('../haeuser/oudeschild.json').then(haeuser), schutz: 200, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE', 'DE'],
    // De Traanroeier (achteckig, mit Galerie): Lage aus OpenStreetMap, 14 m nach Osten gerückt, weil dort der Kartenausschnitt endet; Höhe und Farbe geschätzt
    wahrzeichen: [{ art: 'muehle', x: -516.5, y: -364, psiDeg: 235, b: 10, h: 17, farbe: '#5f5140' }],
    // Werk- und Fischereihafen im Westen, Leitwand an der Einfahrt
    ohnePlaetze: [{ x0: -520, y0: -640, x1: -60, y1: 170 }],
    // Kutter am Westkai des Werkhafens vor den langen Hallen (Luftbild auf havenoudeschild.nl und „Texel - Oudeschild - Haven - View on Dock 02“ auf commons.wikimedia.org,
    // gesehen 2026-12-31). Kai aus OpenStreetMap, Zahl, Maße und Farben geschätzt
    schiffe: [
      { art: 'dampfer', form: 'kutter', x: -268.6, y: -89.1, psiDeg: 69.4, l: 30, b: 7.5, farbe: '#1f4f9a', flagge: 'NL' },
      { art: 'dampfer', form: 'kutter', x: -255.5, y: -54.1, psiDeg: 249.4, l: 26, b: 7, farbe: '#e8e5dc', flagge: 'NL' },
    ],
    // im Fahrwasser vor der Einfahrt, zwischen den Tonnen OS 2 und OS 3, Kurs auf die Lücke zwischen rotem und grünem Molenfeuer
    start: { x: 60, y: -425, psiDeg: 158 },
    fairways: [
      { line: [[60, -425], [-60, -375], [-203, -324], [-290, -278], [-310, -235]], w: 60, depth: 4 },
      { line: [[-310, -235], [-255, -90], [-215, -25], [-125, 5], [-66, 9]], w: 90, depth: 4 },
      // zwischen den Stegköpfen und dem Damm ins Nordbecken. Tiefen im Hafen und in der Rinne sind Richtwerte (geschätzt)
      { line: [[-66, 9], [-45, -3], [-10, -17], [28, -8], [52, 32], [80, 70], [128, 150], [129, 222], [155, 253], [193, 277], [221, 315], [200, 345]], w: 18, depth: 3 },
    ],
    startAufgabe: { x: -115, y: 8, psiDeg: 0 },
    box: [180, 350], boxText: 'im Nordbecken der Marina an einem der langen Stege',
    quay: [55, 12], quayText: 'am Ufer des Südbeckens der Marina',
    hinweis: 'Tide wählst du beim Start (Modell, geschätzt): Vor der Einfahrt setzt der Strom quer, im Hafen steht das Wasser. Ohne Tide gilt ein fester Wasserstand ohne Strom.',
    // Der Texelstrom läuft an der Küste entlang: Flut nach Nordosten
    tide: { hub: 1.4, strom: 1.5, flutNach: 40, still: [[-210, -345], [-185, -300], [-240, -210], [-100, -170], [20, -150], [205, 130], [300, 480], [365, 620], [-700, 700], [-700, -700], [-430, -660], [-290, -385]] },
  },
  {
    id: 'vlieland', stadtkai: true, name: 'Vlieland', land: 'NL', laden: () => import('./vlieland.json'), gemessen: () => import('../haeuser/vlieland.json').then(haeuser), schutz: 200, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE', 'DE'], naturufer: true,
    // Leitwand an der Einfahrt und Laufsteg am Damm: Dort bleibt die Fahrgasse vor den Stegköpfen frei
    ohnePlaetze: [{ x0: -1181, y0: -300, x1: -640, y1: 130 }, { x0: 60, y0: -120, x1: 200, y1: 25 }, { x0: 0, y0: 0, x1: 76, y1: 85 }, { x0: -60, y0: 85, x1: 8, y1: 132 }, { x0: 8, y0: 85, x1: 31, y1: 106 }],
    // Fähre „Vlieland“ (2005), 68 × 17 m (maritimeoptima.com, gelesen 2026-12-29), am Anleger von Oost-Vlieland; auf der tiefen Westseite, Lage an der Kaikante geschätzt, Farben wie die Fähre in Terschelling
    schiffe: [{ art: 'faehre', form: 'katamaran', x: -934, y: 25, psiDeg: 130.7, l: 68, b: 17, farbe: '#20407c', schlot: '#c8352c', flagge: 'NL' }],
    // vor den Molenköpfen, Kurs auf die Lücke zwischen rotem und grünem Feuer
    start: { x: 230, y: -210, psiDeg: 122 },
    // Tiefen im Hafen und in der Rinne sind Richtwerte (geschätzt)
    fairways: [
      { line: [[230, -210], [158, -96], [112, -36]], w: 20, depth: 4 },
      { line: [[112, -36], [98, 5], [66, 40], [40, 66], [14, 96], [9, 110], [16, 117], [47, 144]], w: 16, depth: 2.8 },
    ],
    startAufgabe: { x: 106, y: -18, psiDeg: 112 },
    box: [30, 150], boxText: 'in der Marina an einem der langen Stege',
    quay: [140, 60], quayText: 'am Kai an der Ostseite des Hafens',
    hinweis: 'Tide wählst du beim Start (Modell, geschätzt): Vor der Einfahrt setzt der Strom quer, im Hafen steht das Wasser. Ohne Tide gilt ein fester Wasserstand ohne Strom.',
    // Die Flut kommt vom Vliestrom und läuft unter der Küste nach Westen
    tide: { hub: 1.9, strom: 1.3, flutNach: 250, still: [[140, -100], [176, -98], [235, 0], [300, 35], [480, 280], [700, 640], [-700, 640], [-700, 105], [-150, 105], [0, 45], [100, -100]] },
  },
  {
    id: 'terschelling', schiffe: TERSCHELLING_SCHIFFE, stadtkai: true, name: 'Terschelling', land: 'NL', laden: () => import('./terschelling.json'), gemessen: () => import('../haeuser/terschelling.json').then(haeuser), schutz: 200, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE', 'DE'], naturufer: true,
    // Liegeplätze nur in der Marina im Norden, nicht an Fähranleger, Fischerei und Leitdamm
    ohnePlaetze: [{ x0: -900, y0: -900, x1: 900, y1: 690 }],
    // vor der Einfahrt zwischen Hafendamm (rotes Feuer) und Leitdamm (grünes)
    start: { x: 55, y: -520, psiDeg: 100 },
    // am Stadtkai und am Fähranleger vorbei nach Norden zur Marina. Tiefen sind Richtwerte (geschätzt)
    fairways: [
      { line: [[55, -520], [35, -400], [-20, -250], [-25, -100], [-45, 80], [-42, 150], [-25, 210], [15, 350], [60, 430], [103, 498], [160, 560]], w: 40, depth: 3.5 },
      { line: [[160, 560], [222, 625], [252, 672], [290, 685], [335, 698], [325, 760]], w: 16, depth: 2.8 },
    ],
    startAufgabe: { x: 200, y: 600, psiDeg: 50 },
    box: [317, 765], boxText: 'in der Marina an einem der langen Stege',
    quay: [112, 575], quayText: 'am Kai südlich der Marina',
    hinweis: 'Tide wählst du beim Start (Modell, geschätzt): Vor der Einfahrt setzt der Strom quer, im Hafen steht das Wasser. Ohne Tide gilt ein fester Wasserstand ohne Strom. Wie hoch die Dämme aus dem Wasser ragen, ist geschätzt.',
    // vor den Dämmen läuft die Flut nach Osten ins Watt
    tide: { hub: 2.0, strom: 1.5, flutNach: 95, still: [[-25, -412], [90, -396], [230, -325], [330, -280], [830, 180], [1100, 230], [1100, 950], [-950, 950], [-950, -760], [-600, -480], [-430, -260], [-180, -398]] },
    // Brandaris: Lage, Grundriss und Höhe aus OpenStreetMap, Bauform vereinfacht
    // Dachreiter der Westerkerk: Lage aus OpenStreetMap, Höhe geschätzt
    wahrzeichen: [{ art: 'leuchtturm', x: -283.1, y: 256.6, psiDeg: -8.5, b: 10.1, h: 54 }, { art: 'kirchturm', x: -225, y: 34.2, psiDeg: -60, b: 1.9, h: 14, helm: 4, dach: '#4b5058', wand: '#e6e2d6', laterne: true }],
  },
  {
    id: 'enkhuizen', schiffe: ENKHUIZEN_SCHIFFE, stadtkai: true, name: 'Enkhuizen', land: 'NL', laden: () => import('./enkhuizen.json'), gemessen: () => import('../haeuser/enkhuizen.json').then(haeuser), schutz: 200, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE', 'DE'],
    // Liegeplätze nur im Compagnieshaven
    ohnePlaetze: [{ x0: -900, y0: -900, x1: 900, y1: -30 }, { x0: -900, y0: -30, x1: -100, y1: 900 }],
    // im betonnten Fahrwasser zwischen KG 11 und KG 13, frei nach allen Seiten; die Einfahrt liegt hinter KG 13 an Steuerbord
    start: { x: 650, y: 300, psiDeg: 219 },
    // Das Fahrwasser ist gepeilt (Rijkswaterstaat); eingeprägt sind nur der Bogen durch die Einfahrt und die Gasse in der Marina (geschätzt)
    fairways: [
      { line: [[650, 300], [500, 180], [420, 150], [367, 228], [330, 292]], w: 70, depth: 3.5 },
      { line: [[330, 292], [230, 325], [120, 318], [76, 298], [69, 277], [80, 261], [86, 252]], w: 18, depth: 3 },
    ],
    startAufgabe: { x: 415, y: 160, psiDeg: 124 },
    box: [82, 240], boxText: 'im Compagnieshaven an einem der nördlichen Stege',
    quay: [-50, 175], quayText: 'am Ufer westlich der Marina',
    hinweis: 'Das IJsselmeer hat keine Tide. Bei viel Wind staut es sich aber, dann stimmt der Wasserstand nicht; das ist hier nicht nachgebildet.',
    // Drommedaris am alten Hafen: Lage, Grundriss und Höhe der Spitze aus OpenStreetMap, Bauform vereinfacht
    // Zuiderkerk: Lage aus OpenStreetMap, rund 75 m nach mehreren Beschreibungen, Backstein mit Holzlaterne, Aufteilung geschätzt
    wahrzeichen: [{ art: 'stadttor', x: -407, y: -247.4, psiDeg: -35, b: 15, h: 33 }, { art: 'kirchturm', x: -433, y: 83, psiDeg: 0, b: 9, h: 50, helm: 25, dach: '#4b5058', wand: '#8a5a45', laterne: true }],
  },
  {
    id: 'enkhuizen-naviduct', name: 'Enkhuizen (Naviduct)', land: 'NL', laden: () => import('./enkhuizen-naviduct.json'), gemessen: () => import('../haeuser/enkhuizen-naviduct.json').then(haeuser),
    schutz: 200, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE', 'DE'],
    // aus dem Markermeer auf die Wartestege zu
    start: { x: -340, y: -650, psiDeg: 40 }, startAufgabe: { x: -40, y: -402, psiDeg: 50 },
    // Fahrlinien aus OpenStreetMap, Tiefen gepeilt (Rijkswaterstaat) und in den Fahrwegen Richtwerte
    fairways: [{ line: [...NAVIDUCT_SUED].reverse(), w: 24, depth: 4 }, { line: NAVIDUCT_NORD, w: 24, depth: 3.5 }, { line: [[100, 224], [103, 420], [75, 699], [70, 758], [106, 874]], w: 40, depth: 4 }],
    // Westkammer 125 m lang, größter Tiefgang 4,5 m, Lage der Tore und Breite (12 m) aus OpenStreetMap nach vaarweginformatie.nl; die Ostkammer daneben bleibt hier geschlossen.
    // Beide Seen stehen im Sommer fast gleich hoch, der Hub von 10 cm ist angenommen. Unter der Schleuse fährt die Straße nach Lelystad durch einen Tunnel, er ist nicht zu sehen
    schleuse: { x: 38.1, y: -107.3, psi: (79.8 * Math.PI) / 180, l: 132, w: 12, breit: 12.4, hub: 0.1, tiefe: 4.5, bezug: 0.1, aus: { unten: NAVIDUCT_SUED, oben: NAVIDUCT_NORD } },
    // Leitstand zwischen Schleuse und Damm
    wahrzeichen: [{ art: 'leitstand', x: 95, y: -33, psiDeg: 260, l: 21, b: 8.5, r: 6.6, h: 12 }],
    // Schleuse und Mole der Werft bleiben frei
    ohnePlaetze: [{ x0: -170, y0: -420, x1: 200, y1: 290 }, { x0: -320, y0: 620, x1: 20, y1: 912 }],
    box: [-600, 570], boxText: 'im Krabbershaven', quay: [-655, 590], quayText: 'am langen Steg im Krabbershaven',
    hinweis: 'Das Naviduct verbindet das Markermeer mit dem IJsselmeer: Oben schleusen die Boote, darunter fährt die Straße hindurch. Der Wasserstand ändert sich kaum. Dargestellt ist die westliche Kammer (Modell). Die Stadt mit dem alten Hafen ist ein eigener Eintrag. Tiefen sind Richtwerte.',
  },
  {
    id: 'medemblik', stadtkai: true, name: 'Medemblik (Stadthafen)', liegeplatz: { hafen: 'medemblik', name: 'Stadthafen' }, land: 'NL', laden: () => import('./medemblik.json'), gemessen: () => import('../haeuser/medemblik.json').then(haeuser), schutz: 200, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE', 'DE'],
    wahrzeichen: MEDEMBLIK_BAUTEN,
    // Einfahrt und Oosterhaven bleiben frei: Liegeplätze im Middenhaven, im Westerhaven und in der Marina
    ohnePlaetze: [{ x0: -90, y0: 60, x1: 80, y1: 300 }],
    // nordöstlich der Einfahrt, Kurs auf die Lücke zwischen grünem und rotem Feuer
    start: { x: 170, y: 400, psiDeg: 225 },
    // Einfahrt, Oosterhaven, dann um die Ecke in den Middenhaven. Tiefen sind Richtwerte (geschätzt)
    // Gäste liegen im Oosterhaven hinter der Engstelle an Nord- und Südseite (hollandbovenamsterdam.com, gelesen am 2026-12-28); Linie abgeschätzt
    kanaele: [[[-110, 65], [-148, 28]]],
    fairways: [
      { line: [[170, 400], [31, 264]], w: 40, depth: 3.5 },
      { line: [[31, 264], [4, 215], [-37, 140], [-66, 75], [-55, 30], [-38, -10], [-31, -40], [-47, -61], [-82, -88]], w: 14, depth: 3 },
    ],
    startAufgabe: { x: -15, y: 180, psiDeg: 240 },
    box: [-110, -150], boxText: 'im Middenhaven an einem der Fingerstege',
    quay: [-130, 68], quayText: 'am Stadtkai im Oosterhaven',
    hinweis: MEDEMBLIK,
  },
  {
    id: 'medemblik-marina', stadtkai: true, name: 'Medemblik (Marina)', liegeplatz: { hafen: 'medemblik', name: 'Marina' }, land: 'NL', laden: () => import('./medemblik.json'), gemessen: () => import('../haeuser/medemblik.json').then(haeuser), schutz: 200, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE', 'DE'],
    wahrzeichen: MEDEMBLIK_BAUTEN,
    // vor den Molen des Regatta Centers, Kurs auf die Lücke zwischen grünem und rotem Feuer
    start: { x: 560, y: 80, psiDeg: 212 },
    fairways: [
      { line: [[560, 80], [440, 5], [400, -38], [345, -66]], w: 40, depth: 3.5 },
      { line: [[345, -66], [343, -108], [385, -113], [440, -127], [500, -170], [532, -225], [550, -290]], w: 18, depth: 3 },
    ],
    startAufgabe: { x: 345, y: -80, psiDeg: 270 },
    box: [430, -285], boxText: 'in der Marina an einem der langen Stege',
    quay: [267, -118], quayText: 'am Steg an der Westseite der Marina',
    hinweis: MEDEMBLIK,
  },
  {
    ...LEMMER, id: 'lemmer', name: 'Lemmer', liegeplatz: { hafen: 'lemmer', name: 'Vor der Schleuse' },
    // Braune Flotte, große Zweimaster (auf dem Foto auch Dreimaster), am Westkai der Landzunge mit dem Leuchtturm (commons.wikimedia.org „Vuurtoren Lemmer 01c“, gesehen 2026-12-31).
    // Kai aus OpenStreetMap, Zahl, Maße und Farben geschätzt; dort entstehen keine Liegeplätze
    schiffe: LEMMER_SCHIFFE, ohnePlaetze: [...LEMMER.ohnePlaetze, { x0: 72, y0: -340, x1: 115, y1: -244 }],
    // vom IJsselmeer auf die Einfahrt zwischen roter Tonne und grüner Bake
    start: { x: -330, y: -605, psiDeg: 4 },
    startAufgabe: { x: 140, y: -640, psiDeg: 100 },
    box: [120, -430], boxText: 'im Yachthafen westlich der langen Mole', quay: [178, -440], quayText: 'am Steg an der langen Mole',
    // Bahnen erfunden: im breiten Wasser warten, durch die Brücke, dahinter am Ufer fest. Strecke ab der Schleuse, Abstand nach Süden bzw. Westen
    stau: [
      { bruecke: 'Oude Sluisbrug', linie: ZIJLROEDE, bahnen: [[[210, -3], [220, 0], [310, 0], [418, 13.5]], [[195, -4], [218, 0], [310, 0], [400, 13.5]]] },
      { bruecke: 'Flevobrug', linie: ZIJLROEDE, bahnen: [[[529, -2], [537, 0], [560, 0], [618, -14]], [[514, -3], [537, 0], [560, 0], [600, -12]]] },
    ],
    hinweis: 'Durch die Lemstersluis geht es in den Ort: Bei Grün einlaufen, Vor- und Achterleine fest, dann schleust sie dich rund 30 cm nach unten. Dahinter liegen drei Klappbrücken. Wart langsam davor, bis sie öffnen: Das dauert unterschiedlich lange, und manchmal liegen schon Boote vor dir. Näher dran startest du in „Lemmer (im Ort, Schleuse)“. Schleusenzeiten und Brückengeld fehlen.',
  },
  {
    ...LEMMER, id: 'lemmer-ort', name: 'Lemmer (im Ort, Schleuse)', liegeplatz: { hafen: 'lemmer', name: 'Im Ort' },
    // in der Zijlroede vor den beiden Brücken: Von See aus ist der Weg zur Schleuse weit
    start: { x: -95, y: 449, psiDeg: -20 }, motorStart: true,
    box: [43, 417], boxText: '', quay: [43, 417], quayText: 'am Nordufer der Zijlroede vor der Flevobrug',
    stau: [
      { bruecke: 'Flevobrug', linie: ZIJLROEDE, bahnen: [[[561, 2], [553, 0], [530, 0], [482, -16]], [[576, 3], [553, 0], [530, 0], [500, -16.5]]] },
      { bruecke: 'Oude Sluisbrug', linie: ZIJLROEDE, bahnen: [[[318, 3], [300, 0], [215, 0], [168, -12]], [[333, 4], [300, 0], [215, 0], [186, -11]]] },
    ],
    hinweis: 'Du liegst in der Zijlroede. Vor dir sind zwei Klappbrücken, die Flevobrug und die Oude Sluisbrug, dahinter die Lemstersluis zum IJsselmeer. Wart langsam vor jeder Brücke, bis sie öffnet: Das dauert unterschiedlich lange, und manchmal liegen schon Boote vor dir. In die Schleuse bei Grün einlaufen, Vor- und Achterleine fest, dann hebt sie dich rund 30 cm. Schleusenzeiten und Brückengeld fehlen.',
  },
  {
    id: 'stavoren', stadtkai: true, name: 'Stavoren', land: 'NL', laden: () => import('./stavoren.json'), gemessen: () => import('../haeuser/stavoren.json').then(haeuser), schutz: 200, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE', 'DE'], naturufer: true,
    // Molenfeuer von 1885 (sechseckig, rot-weiß und grün-weiß, 7 m, Feuer auf 8 m) nach dem Leuchtturmverzeichnis von R. Rowlett; Kirchturm: Lage aus OpenStreetMap, Höhe geschätzt
    wahrzeichen: [{ art: 'gitterturm', x: -405.4, y: 733.4, psiDeg: 0, b: 2.6, h: 7, farben: ['#b3261e', '#f1efe8', '#b3261e', '#f1efe8'], laterne: '#b3261e', licht: 8 }, { art: 'gitterturm', x: -313.4, y: 688.7, psiDeg: 0, b: 2.6, h: 7, farben: ['#1f6b45', '#f1efe8', '#1f6b45', '#f1efe8'], laterne: '#1f6b45', licht: 8 }, { art: 'kirchturm', x: 116.6, y: 261.4, psiDeg: 10, b: 2.9, h: 15, helm: 5, dach: '#4b5058', wand: '#8a5a45' }],
    // von Südwesten auf die Lücke zwischen den Molen vor der Marina
    start: { x: -160, y: -620, psiDeg: 44 },
    // Tiefen in Zufahrt und Häfen sind Richtwerte (geschätzt)
    fairways: [
      { line: [[-160, -620], [30, -435], [85, -400], [138, -396], [160, -408], [167, -440], [174, -490], [187, -535], [202, -575], [238, -628], [290, -695]], w: 34, depth: 3 },
      { line: [[-470, 640], [-360, 705], [-270, 765], [-180, 812], [-50, 818], [120, 828]], w: 64, depth: 3 },
      { line: STAVOREN_VORHAFEN, w: 34, depth: 3.5 }, { line: STAVOREN_KANAL, w: 24, depth: 3.2 },
      // Marina am Kanal
      { line: [[640, -5], [740, 15], [900, 45], [1030, 80]], w: 40, depth: 3 },
    ],
    // Johan Frisosluis, Nordkammer von 1966: 9 m breit, 73 m nutzbar (63 m bei geschlossener Brücke), Stemmtore, Berufs- und Sportschifffahrt, UKW 18; IJsselmeer im Sommer NAP −0,1 m,
    // Kanal NAP −0,52 m, Drempel 3,2 m unter Kanalpeil (nl.wikipedia.org nach vaarweginformatie.nl, gelesen 2026-12-28); Lage und Torabstand aus OpenStreetMap. Hub gerundet.
    // Die gebogene Südkammer von 2014 (65 × 7 m, für Boote bis 15 × 4,5 × 2,1 m) hat einzelne Tore und bleibt hier geschlossen
    schleuse: { x: 300.8, y: -92.4, psi: (197 * Math.PI) / 180, l: 76, w: 9, hub: 0.4, tiefe: 3.2, bezug: 0.4, freiUnten: 16, aus: { unten: STAVOREN_KANAL, oben: STAVOREN_VORHAFEN } },
    // Klappbrücken der Straße Stadsfenne: Lage aus OpenStreetMap, Fahrbahnbreite und Höhe geschätzt, Aussehen erfunden. Die nördliche liegt über der Kammer; die südliche öffnet nie (nah: 0)
    klapp: [
      { name: 'Die Schleusenbrücke', x: 330.1, y: -83.4, psi: (17 * Math.PI) / 180, weite: 9, bahn: 8, hoch: 1.4, haupt: 'unten', warte: 5 },
      { name: 'Die Brücke der Südkammer', x: 340.4, y: -116.3, psi: (23.5 * Math.PI) / 180, weite: 7, bahn: 8, hoch: 1.4, nah: 0 },
    ],
    // an der Schleuse, in der Südkammer und im Vorhafen davor bleiben die Ufer frei
    ohnePlaetze: [{ x0: 170, y0: -215, x1: 460, y1: -20 }, { x0: 105, y0: 785, x1: 192, y1: 815 }],
    // Am Südkai der Oude Haven liegt die Braune Flotte, Zweimaster neben Einmastern (commons.wikimedia.org „Stavoren. Zicht op de haveningang“ und
    // „Stavoren, het Vrouwtje van Stavoren“, gesehen 2026-12-31). Kai aus OpenStreetMap, Zahl, Maße und Farben geschätzt
    schiffe: [
      { art: 'segler', form: 'plattboden', x: 119.3, y: 796.8, psiDeg: 189.75, l: 30, b: 6, farbe: '#3a2a35', masten: 2, mast: '#5a3a2a', flagge: 'NL' },
      { art: 'segler', form: 'plattboden', x: 146, y: 801.4, psiDeg: 9.75, l: 22, b: 5.2, farbe: '#b3261e', masten: 1, mast: '#7a3b28', flagge: 'NL' },
      { art: 'segler', form: 'plattboden', x: 170, y: 805.5, psiDeg: 9.75, l: 22, b: 5.2, farbe: '#1f4f7a', masten: 2, mast: '#d9cdb0', flagge: 'NL' },
    ],
    startAufgabe: { x: 168, y: -470, psiDeg: 285 },
    startQuay: { x: -60, y: 820, psiDeg: 2 },
    box: [350, -650], boxText: 'in der Marina hinter der südlichen Mole', quay: [80, 800], quayText: 'am Südkai im alten Hafen',
    hinweis: 'Die Marina liegt im Süden hinter der langen Bogenmole, der alte Hafen im Norden. Dazwischen führt die Johan Frisosluis in den Johan Frisokanaal: Lauf bei Grün in die nördliche Kammer ein, halte vor der Klappbrücke am Ende und mach Vor- und Achterleine fest. Es geht rund 40 cm hinunter, dann öffnen Tor und Brücke. Die südliche Kammer bleibt hier geschlossen. Schleusenzeiten und andere Schiffe fehlen, Tiefen sind Richtwerte.',
  },
  {
    id: 'dyvig', name: 'Dyvig (Ankerbucht)', laden: () => import('./dyvig.json'), naturufer: true, ferienhaeuser: 'dorf', geschosse: [1, 1], dunst: 0.0005, flaggen: DK_FLOTTE, schutz: 500,
    // Badehotel: rot mit weißem Zierwerk und dunklem Dach, Grundriss aus OpenStreetMap, Fronten nach Fotos
    wahrzeichen: [{ art: 'badehotel', x: 530.7, y: 625.1, psiDeg: -5.6 }],
    // bewaldeter Hang gleich hinter dem Hotel, nach Fotos; Waldfläche aus OpenStreetMap, Baumhöhen geschätzt
    dichterWald: [[390, 612, 780, 722]],
    // Nebengebäude daneben: rot mit dunklem Dach wie auf den Fotos, Höhe geschätzt
    einzelhaus: [[598.4, 645.1], [614, 644.2], [589.8, 651.7]].map(([x, y]) => ({ x, y, wand: '#a8262a', dach: '#33383f', h: 4.5 })),
    // ganz vorn auf der Spitze der Landzunge, direkt am Wasser an Backbord bei den roten Tonnen: eine steht, zwei liegen und käuen wieder (Beobachtung eines Seglers)
    kuehe: [{ x: -334, y: -428.2, psiDeg: -25 }, { x: -339.5, y: -429.6, psiDeg: -130, liegt: true }, { x: -327, y: -427.2, psiDeg: -65, liegt: true }],
    // im tiefen Teil vor der engen Durchfahrt, Kurs auf die Tonnen: Grün bleibt beim Einlaufen an Steuerbord, Rot an Backbord
    start: { x: -520, y: -545, psiDeg: 25 },
    // betonnte Rinne an der Sandzunge vorbei, das 50-m-Raster kennt sie nicht: an der engsten Stelle rund 30 m breit (sydals.dk), 3 bis 3,5 m tief (skipperguide.de, esys.org)
    fairways: [{ line: [[-560, -565], [-470, -520], [-400, -478], [-325, -463], [-272, -430], [-232, -392], [-190, -325], [-178, -230]], w: 30, depth: 3.5 },
      // vor der Durchfahrt bis an die erste rote Tonne heran: Dort hielt das Raster die Nordseite des Tonnenstrichs für flach (Rückmeldung eines Seglers)
      { line: [[-540, -550], [-471, -507], [-405, -474]], w: 36, depth: 3.5 },
      // hinter dem zweiten Tonnenpaar öffnet sich die Rinne bis an die roten Tonnen
      { line: [[-216, -368], [-206, -290], [-200, -200], [-160, -120], [-60, 60]], w: 46, depth: 3.5 },
      // betonnte Rinne nach Osten zum Mjels Vig, durch die Mitte jedes Tonnenpaars; Tiefe geschätzt
      { line: [[-160, -120], [0, -40], [102, -60], [231, -111], [430, -110], [644, -141], [768, -249], [917, -290], [985, -450], [1005, -603], [1162, -690]], w: 22, depth: 2.5 },
      { line: [[-60, 60], [80, 260], [330, 420], [500, 470]], w: 60, depth: 3.5 }],
    startAufgabe: { x: 300, y: 330, psiDeg: 40 },
    box: [560, 510], boxText: 'am Steg im Norden der Dyvig', quay: [548, 540], quayText: 'am Steg im Norden der Dyvig',
    anker: { lieger: [[40, 20], [140, 145], [-60, -25], [60, 105], [320, 480], [410, 500], [240, 430], [390, 400]], platz: [-40, 60], r: 45, text: 'in der inneren Bucht hinter der Durchfahrt' },
    hinweis: 'Die Durchfahrt an der Sandzunge ist nur wenige Bootsbreiten breit. Halt dich genau zwischen den Tonnen, daneben wird es sofort flach. Die Tiefen dort sind geschätzt.',
  },
  {
    id: 'korshavn', name: 'Korshavn (Ankerbucht)', laden: () => import('./korshavn.json'), ferienhaeuser: true, naturufer: true, geschosse: [1, 1], dunst: 0.0005, flaggen: DK_FLOTTE, schutz: 500,
    // südwestlich vor dem Haken, Kurs auf die Lücke südlich seiner Spitze
    start: { x: -430, y: -330, psiDeg: 14 },
    // Zugang um die Spitze herum; Tiefe geschätzt, das 50-m-Raster verwischt sie mit dem Strand
    fairways: [{ line: [[-430, -330], [-200, -290], [-60, -250], [30, -170], [50, -60]], w: 60, depth: 3.5 }, { line: [[50, -60], [40, 120]], w: 200, depth: 2.8 }],
    startAufgabe: { x: 40, y: -150, psiDeg: 90 },
    box: [-300, 0], boxText: 'am Steg hinter dem Haken', quay: [-300, 10], quayText: 'am Steg hinter dem Haken',
    anker: { lieger: [[70, 130], [120, 50], [-20, 100], [130, -60], [30, 165], [-40, -110], [-110, 60], [-60, -30], [-290, -180], [60, -110], [-130, -40]], platz: [40, 10], r: 40, text: 'in der Bucht hinter dem Haken' },
    hinweis: 'Naturhafen am Fuß von Fyns Hoved, geschützt durch einen schmalen Kieshaken. Im Nordwesten stehen die Steilküsten der Bæsbanke, rund 25 m hoch. An der Einfahrt ist es beiderseits flach. Die Tiefen dort sind geschätzt.',
    // Leitfeuer auf dem Haken: Lage aus OpenStreetMap, Bild nach Fotos
    wahrzeichen: [{ art: 'bake', x: -402.7, y: -64.3, psiDeg: 20 }],
  },
  {
    id: 'thuroebund', name: 'Thurø Bund (Ankerbucht)', laden: () => import('./thuroebund.json'), naturufer: true, dunst: 0.0006, flaggen: DK_FLOTTE, schutz: 500,
    // Schwarze Hütten mit Reetdach beim Yachthafen Gambøt: Aussehen nach Foto (visitdenmark.com, gesehen 2026-12-27); dass es diese Reihe ist, ist angenommen
    einzelhaus: [[-259, 10], [-252, 10], [-242, 11], [-220, 8], [-214, 9], [-207, 7], [-200, 6], [-193, 4.5], [-182, 0], [-176, -2]].map(([x, y]) => ({ x, y, r: 2.5, wand: '#26231f', dach: '#6f604c', h: 3.4 })),
    // aus dem Svendborgsund, Kurs in die Bucht
    start: { x: -790, y: -480, psiDeg: 45 },
    box: [-235, -70], boxText: 'an einem der Stege am Nordufer', quay: [-318, -100], quayText: 'an einem der langen Stege am Nordufer',
    anker: { lieger: [[-120, -255], [-25, -275], [80, -240], [180, -275], [-330, -275], [-425, -255], [280, -240], [370, -270]], platz: [-225, -262], r: 38, text: 'in der Mitte der Bucht' },
    hinweis: 'Die Bucht ist nach Westen offen und sonst rundum geschützt. Südlich der Mitte wird es schnell flach.',
  },
  {
    id: 'lindelse', name: 'Lindelse Nor (Ankerbucht)', laden: () => import('./lindelse.json'), naturufer: true, ferienhaeuser: 'dorf', geschosse: [1, 1], dunst: 0.0006, flaggen: DK_FLOTTE, schutz: 500,
    // von Norden in das Noor
    start: { x: 100, y: 800, psiDeg: 235 },
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    anker: { lieger: [[-520, 200], [-330, 200], [-600, 70], [-500, 5], [-700, 170], [-380, 290], [-240, 330]], platz: [-420, 100], r: 45, text: 'zwischen den Inseln' },
    hinweis: 'Flaches, buchtenreiches Noor an der Westküste von Langeland mit unbewohnten Inselchen, ohne Steg. Um die Inseln herum ist es flach.',
  },
  {
    id: 'cadzand', name: 'Cadzand-Bad', stadtkai: 60, land: 'NL', laden: () => import('./cadzand.json'), gemessen: () => import('../haeuser/cadzand.json').then(haeuser), dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE', 'DE'],
    // von See aus Nordost, die roten Tonnen bleiben an Backbord
    start: { x: 345, y: 440, psiDeg: 266 },
    // Rinne zwischen den Molenköpfen und Gasse vor den Stegköpfen; Tiefen geschätzt
    fairways: [{ line: [[345, 440], [310, 260], [266, 125], [238, 82], [216, 58], [216, 38], [240, 13], [266, -8], [284, -28], [287, -55], [289, -110], [290, -150]], w: 30, depth: 3 }, { line: [[310, 260], [266, 125], [238, 82], [222, 64]], w: 60, depth: 3, luecke: true }],
    startAufgabe: { x: 285, y: -35, psiDeg: 268 },
    box: [235, -118], boxText: 'an einem der Stege', quay: [306, -130], quayText: 'am Ostufer des Hafens',
    // Hub für eine mittlere Tide, der Flutstrom läuft die Küste entlang nach Nordosten (geschätzt)
    tide: { hub: 3.8, strom: 1.5, flutNach: 65, still: [[125, 0], [160, 100], [222, 118], [245, 45], [330, 0], [330, -90], [938, 110], [938, -700], [-300, -700], [-270, -497], [130, -205]] },
    hinweis: 'Tide wählst du beim Start (Modell, geschätzt): Vor der Einfahrt setzt der Strom quer, im Hafen steht das Wasser. Zwischen den Buhnen am Strand ist es flach.',
  },
  {
    id: 'veere', stadtkai: true, name: 'Veere', land: 'NL', laden: () => import('./veere.json'), gemessen: () => import('../haeuser/veere.json').then(haeuser),
    // Lage und Grundriss der Wahrzeichen aus OpenStreetMap, Höhe der Mühlen, Farben und Bauform geschätzt
    wahrzeichen: [{ art: 'schaft', x: 106.8, y: 7.8, psiDeg: 0, r: 5.8, h: 16, farbe: '#a98f78', fenster: 3, dach: { h: 5, farbe: '#4b5058' } }, { art: 'kirche', x: -36, y: -314.3, psiDeg: 26.4, h: 20, schiffe: [[-30, -15, 12, 13], [0, -23, 12, 23], [12, -14, 40, 1]], wand: '#b9a88a', dach: '#4b5058' }, { art: 'kirchturm', x: -66.9, y: -330.8, psiDeg: 26.4, b: 17, h: 38, helm: 8, dach: '#4b5058', wand: '#b9a88a' }, { art: 'kirchturm', x: -26.6, y: -111.2, psiDeg: 33, b: 5, h: 28, helm: 25, dach: '#59636b', wand: '#cdbf9f', laterne: true }, { art: 'muehle', x: -485, y: -56, psiDeg: 220, b: 8.5, h: 20, farbe: '#8a5a45' }],
    schutz: 200, naturufer: true, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE', 'DE'],
    // vom Veerse Meer auf den Campveerse Toren zu, die Einfahrt des Stadthafens liegt gleich nördlich davon
    start: { x: 360, y: 130, psiDeg: 200 },
    // schmale Einfahrt und Gasse zwischen den Stegen an beiden Ufern; Tiefen geschätzt
    fairways: [{ line: [[360, 130], [170, 52], [101, 36], [60, 20], [22, 1], [-10, -20], [-60, -52], [-130, -92]], w: 16, depth: 3 }],
    startAufgabe: { x: 180, y: 56, psiDeg: 200 },
    // in der engen Einfahrt liegt niemand
    ohnePlaetze: [{ x0: -20, y0: -20, x1: 125, y1: 50 }],
    box: [-105, -58], boxText: 'an den Stegen am Nordufer des Stadthafens', quay: [-35, -53], quayText: 'am Kai vor den Giebelhäusern',
    hinweis: 'Das Veerse Meer hat keine Tide. Im Winter wird der Wasserstand abgesenkt, danach sind die Tiefen hier gerechnet. Außerhalb der Tonnen ist es stellenweise sehr flach. Im Stadthafen und in seiner Einfahrt sind die Tiefen geschätzt.',
  },
  {
    id: 'brouwershaven', stadtkai: true, name: 'Brouwershaven', land: 'NL', laden: () => import('./brouwershaven.json'), gemessen: () => import('../haeuser/brouwershaven.json').then(haeuser),
    // Lage und Grundriss der Wahrzeichen aus OpenStreetMap, Höhe der Mühlen, Farben und Bauform geschätzt
    wahrzeichen: [{ art: 'kirche', x: -191.7, y: -352.4, psiDeg: 1, h: 15, schiffe: [[-32, -9, 20, 17], [20, -6, 37, 12], [7, -17, 17, 18]], wand: '#b9a88a', dach: '#4b5058' }, { art: 'kirchturm', x: -179.8, y: -348.2, psiDeg: 1, b: 3.6, h: 25, helm: 10, dach: '#4b5058', wand: '#59636b', laterne: true }, { art: 'muehle', x: -125, y: 1, psiDeg: 235, b: 7.5, h: 14, farbe: '#8a5a45' }],
    schutz: 200, naturufer: true, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE', 'BE'],
    // vom Grevelingenmeer zwischen den Baken auf die offene alte Schleuse zu
    start: { x: -45, y: 400, psiDeg: 285 },
    // Schleusenöffnung rund 9 m breit (Umriss aus OpenStreetMap), dahinter links am Ufer entlang ins alte Becken; Tiefen geschätzt.
    // Davor die schmale Rinne neben den Baken: auf der Mitte 2,0 bis 2,9 m gepeilt (Rijkswaterstaat), im 10-m-Raster stellenweise verwischt
    fairways: [
      { line: [[-12, 260], [-6, 200], [-4, 160], [2, 125], [15, 100], [22, 84]], w: 12, depth: 2.3 },
      { line: [[22, 84], [31, 69], [37, 54], [62, 18], [98, -30], [150, -92], [205, -145], [245, -190], [205, -248], [140, -290], [60, -330]], w: 9, depth: 2.8 },
      { line: [[37, 54], [45, 30], [20, 28], [0, 8], [-35, 10]], w: 12, depth: 2.8 },
    ],
    startAufgabe: { x: 2, y: 185, psiDeg: 280 },
    ohnePlaetze: [{ x0: -20, y0: 40, x1: 60, y1: 130 }],
    box: [70, -40], boxText: 'an den Stegen des Yachthafens', quay: [100, -324], quayText: 'am Kai im alten Hafen, kurz vor dem Markt',
    hinweis: 'Das Grevelingenmeer hat keine Tide. Die Zufahrt zur alten Schleuse ist schmal, gleich neben den Baken ist es unter 1 m tief. Die Tiefen im Hafen sind geschätzt.',
  },
  {
    id: 'zierikzee', stadtkai: true, name: 'Zierikzee', land: 'NL', laden: () => import('./zierikzee.json'), gemessen: () => import('../haeuser/zierikzee.json').then(haeuser),
    // Lage und Grundriss der Wahrzeichen aus OpenStreetMap, Höhe der Mühlen, Farben und Bauform geschätzt
    wahrzeichen: [{ art: 'kirchturm', x: 890.3, y: 638.8, psiDeg: 54, b: 8.6, h: 19, helm: 10, dach: '#4b5058', wand: '#9a7360', ecken: true }, { art: 'kirchturm', x: 913, y: 677, psiDeg: -20, b: 9, h: 9, helm: 7, dach: '#4b5058', wand: '#9a7360', giebel: true }, { art: 'kirchturm', x: 404, y: 967, psiDeg: 62, b: 5.5, h: 28, helm: 22, dach: '#59636b', wand: '#cdbf9f', laterne: true }, { art: 'kirche', x: 183.6, y: 945.9, psiDeg: 2.5, h: 12, schiffe: [[-26, -10, 29, 10]], wand: '#d9d2c0', dach: '#4b5058' }, { art: 'stumpf', x: 121, y: 943, psiDeg: 0, b: 25, h: 62 }, { art: 'muehle', x: 320, y: 561, psiDeg: 225, b: 9, h: 21, farbe: '#e8e2d2' }],
    schutz: 250, naturufer: true, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE', 'BE'],
    schiffe: ZIERIKZEE_SCHIFFE,
    // im Hafenkanal vor dem Sturmflutsperrwerk, das offen steht; dahinter Jachthaven, Nieuwe Haven und die Stadttore am alten Hafen
    start: { x: -330, y: -112, psiDeg: 41 },
    // Kanal und Hafenbecken; Tiefen geschätzt
    fairways: [{ line: [[-1000, -690], [-760, -485], [-330, -112], [-205, -5], [-143, 47], [-123, 64], [-60, 118], [40, 205], [180, 325], [330, 455], [430, 543], [600, 556], [780, 562], [850, 575], [890, 600]], w: 26, depth: 3 }],
    startAufgabe: { x: -205, y: -5, psiDeg: 41 },
    // am Schwimmsteg der Nieuwe Haven und vor der Zuidhavenpoort liegen die alten Schiffe (ZIERIKZEE_SCHIFFE)
    ohnePlaetze: [{ x0: -200, y0: 0, x1: -95, y1: 90 }, { x0: 660, y0: 565, x1: 800, y1: 600 }, { x0: 838, y0: 585, x1: 866, y1: 612 }],
    box: [-60, 165], boxText: 'an den Schwimmstegen im Hafenkanal', quay: [520, 575], quayText: 'am Kai der Nieuwe Haven vor der Altstadt',
    hinweis: 'Der Tidenhub ist hier in Wirklichkeit rund drei Meter; im Hafenkanal setzt kaum Strom. Die Tiefen sind geschätzt.',
  },
  {
    id: 'vlissingen', engstelle: true, stadtkai: true, name: 'Vlissingen', land: 'NL', laden: () => import('./vlissingen.json'), gemessen: () => import('../haeuser/vlissingen.json').then(haeuser),
    // Lage und Grundriss der Wahrzeichen aus OpenStreetMap, Höhe der Mühlen, Farben und Bauform geschätzt
    // Molenfeuer: 11 m hoch, Feuer in Wirklichkeit 15 m über Wasser; die Mole ist im Modell niedriger, das Licht sitzt darum tiefer in der Laterne
    wahrzeichen: [{ art: 'gitterturm', x: -44.6, y: -387.6, psiDeg: 0, b: 4, h: 11, farben: ['#b3261e'], laterne: '#b3261e', licht: 10.5 }, { art: 'kirche', x: -114.8, y: -31.6, psiDeg: 5, h: 12, schiffe: [[-26, -14, 12, 14], [1, -22, 10, 22], [10, -9, 28, 7]], wand: '#b9a88a', dach: '#4b5058' }, { art: 'kirchturm', x: -135.6, y: -34.4, psiDeg: 5, b: 10, h: 32, helm: 21, dach: '#4b5058', wand: '#b9a88a', laterne: true }, { art: 'schaft', x: 90, y: -244, psiDeg: 0, r: 2, h: 65, farbe: '#c4c8cb', kopf: { r: 4.2, h: 5, farbe: '#5d6a75' } }, { art: 'schaft', x: -224, y: -280, psiDeg: 0, r: 1.7, h: 24, farbe: '#d5d3cb', kopf: { r: 2.8, h: 3.5, farbe: '#5d6a75' } }, { art: 'schaft', x: -688.7, y: 485.8, psiDeg: 0, r: 5.2, h: 29, farbe: '#9a7360', fenster: 5, dach: { h: 6, farbe: '#4b5058' } }, { art: 'schaft', x: -462, y: -102.5, psiDeg: 0, r: 7.2, h: 17, farbe: '#9a7360', fenster: 3, dach: { h: 10, farbe: '#4b5058' } }, { art: 'muehle', x: 320, y: -265, psiDeg: 235, b: 10, h: 19, farbe: '#e8e2d2' }],
    schutz: 180, dunst: 0.0005, flaggen: ['NL', 'NL', 'BE', 'BE', 'DE'],
    // von der Westerschelde zwischen die Molenköpfe, dann durch die schmale Öffnung in den Michiel de Ruyterhaven
    start: { x: 110, y: -560, psiDeg: 125 },
    // Öffnung im Umriss von OpenStreetMap rund 6 m breit; Tiefen im Vorhafen und im Becken geschätzt (gepeilt sind im Vorhafen nur 1 bis 2 m unter LAT)
    fairways: [{ line: [[110, -560], [62, -475], [25, -400], [0, -345], [-14, -310], [-20, -290], [-21, -272], [-22, -250], [10, -212], [60, -176], [105, -142]], w: 8, depth: 3 }],
    startAufgabe: { x: 40, y: -430, psiDeg: 115 },
    ohnePlaetze: [{ x0: -60, y0: -480, x1: 60, y1: -268 }],
    box: [30, -221], boxText: 'im Michiel de Ruyterhaven', quay: [-85, -318], quayText: 'am Kai der Koopmanshaven',
    tide: { hub: 3.8, strom: 2, flutNach: 110, still: [[-3, -525], [120, -477], [20, -337], [700, -230], [900, -200], [900, 700], [-900, 700], [-900, 320], [-580, 80], [-480, -180], [-400, -320], [-150, -390], [-60, -450]] },
    hinweis: 'In der Öffnung zum Michiel de Ruyterhaven liegt in Wirklichkeit eine Schwelle, darüber eine Brücke, die nur zeitweise öffnet: Bei Niedrigwasser kommt man mit Tiefgang nicht hinein. Beides ist nicht nachgebildet, und auch der Vorhafen ist bei Niedrigwasser flacher als hier.',
  },
  {
    id: 'vlissingen-sluis', name: 'Vlissingen (Schleuse)', land: 'NL', laden: () => import('./vlissingen-sluis.json'), gemessen: () => import('../haeuser/vlissingen-sluis.json').then(haeuser),
    schutz: 200, dunst: 0.0005, flaggen: ['NL', 'NL', 'BE', 'BE', 'DE'], stadtkai: 60,
    // von der Westerschelde zwischen den Molenfeuern in den Buitenhaven
    start: { x: 478, y: -540, psiDeg: 92 }, startAufgabe: { x: 250, y: -233, psiDeg: 158 },
    // Buitenhaven gepeilt (Rijkswaterstaat), Kanal und Yachthafen sind Richtwerte
    fairways: [{ line: [...SLUIS_BUITENHAVEN].reverse(), w: 12, depth: 4 }, { line: SLUIS_KANAL, w: 10, depth: 3.5 }],
    // Kleine Kammer („Kleine kolk“): 64,8 × 8 m, größter Tiefgang 5,5 m, Lage der Tore und Umriss aus OpenStreetMap. Kanal rund NAP +0,9 m, dargestellt ist fallendes Wasser, draußen 1 m tiefer
    // (beide Wasserstände angenommen). Die große Kammer daneben (140,7 × 22,5 m, CEMT Va) ist für Schiffe und bleibt hier geschlossen
    schleuse: { x: -122.8, y: -92.1, psi: (158.5 * Math.PI) / 180, l: 74, w: 8, breit: 9.4, hub: 1, tiefe: 4.5, bezug: 1, aus: { unten: SLUIS_BUITENHAVEN, oben: SLUIS_KANAL } },
    // Kutter an der Ostseite des Fischereihafens: Belegung erfunden, übliche Maße
    schiffe: [[-263.5, 352, '#1f3f6b'], [-263.7, 318, '#2b2f33'], [-264, 210, '#1d5a45']].map(([x, y, farbe]) => ({ art: 'dampfer' as const, form: 'kutter' as const, x: x as number, y: y as number, psiDeg: 90, l: 26, b: 7, farbe: farbe as string, flagge: 'NL' as const })),
    // Schleusen, Fischereihafen, Fähranleger und Umschlagkajen bleiben frei
    ohnePlaetze: [{ x0: -480, y0: -240, x1: 60, y1: 640 }, { x0: 60, y0: -300, x1: 805, y1: 655 }],
    box: [-664, 480], boxText: 'im Yachthafen Schelde', quay: [-700, 425], quayText: 'am langen Steg vor dem Yachthafen',
    hinweis: 'Von der Westerschelde geht es durch den Buitenhaven und die kleine Schleusenkammer in den Kanaal door Walcheren, dahinter liegt der Yachthafen Schelde. Der Kanal steht immer gleich hoch, draußen steht das Wasser hier 1 m tiefer (Modell). Die Fähren nach Breskens und die großen Schiffe sind nicht dargestellt. Der Hafen im Zentrum ist ein eigener Eintrag. Tiefen sind Richtwerte.',
  },
  {
    id: 'haringvreter', name: 'Haringvreter (Veerse Meer)', land: 'NL', laden: () => import('./haringvreter.json'), gemessen: () => import('../haeuser/haringvreter.json').then(haeuser), schutz: 200, naturufer: true, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE', 'BE'],
    // Vor dem Nordufer ist es bis an die roten Tonnen unter 1 m flach. Geankert wird auf der Kante neben der Hauptrinne: südwestlich der Insel, 3 bis 5 m tief,
    // rund 100 m breit (Bodenhöhen von Rijkswaterstaat); näher am Ufer steigt der Grund auf gut 1 m an. Ob dort wirklich geankert wird, ist nicht belegt
    start: { x: -745, y: -500, psiDeg: 300 },
    anker: { platz: [-605, -700], r: 24, text: 'auf der Kante südwestlich der Insel Haringvreter, neben der Hauptrinne', lieger: [[-665, -520], [-655, -570], [-645, -625], [-660, -760], [-610, -782], [-655, -808]] },
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    hinweis: 'Das Veerse Meer hat keine Tide. Im Winter wird der Wasserstand abgesenkt, danach sind die Tiefen hier gerechnet. Rund um die Insel ist es außerhalb der Rinnen oft unter 1 m tief, der Ankerplatz ist nach Westen offen.',
  },
  {
    id: 'goes', engstelle: true, stadtkai: true, name: 'Goes', land: 'NL', laden: () => import('./goes.json'), gemessen: () => import('../haeuser/goes.json').then(haeuser),
    // Lage und Grundriss der Wahrzeichen aus OpenStreetMap, Höhe der Mühlen, Farben und Bauform geschätzt
    wahrzeichen: [{ art: 'kirche', x: -147.7, y: -752.7, psiDeg: -8, h: 20, schiffe: [[-33, -14, 0, 7], [0, -22, 15, 24], [14, -7, 38, 8], [-12, 7, 30, 20]], wand: '#b9a88a', dach: '#4b5058' }, { art: 'kirchturm', x: -141, y: -753, psiDeg: -8, b: 4.6, h: 32, helm: 17, dach: '#4b5058', wand: '#59636b', laterne: true }, { art: 'kirche', x: -227.1, y: -772.4, psiDeg: 12, h: 12, schiffe: [[-25, -10, 22, 8], [6, -14, 23, 15]], wand: '#9a4a38', dach: '#4b5058' }, { art: 'kirchturm', x: -233, y: -781, psiDeg: 12, b: 6, h: 27, helm: 20, dach: '#4b5058', wand: '#9a4a38' }, { art: 'schaft', x: -555.6, y: 92.2, psiDeg: 0, r: 5.4, h: 137, farbe: '#c9c7bf' }, { art: 'muehle', x: -447, y: -154, psiDeg: 225, b: 9, h: 21, farbe: '#8a5a45' }],
    schutz: 300, naturufer: true, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE', 'BE'],
    // im Kanal vor der Stadt; zwei Engstellen (Brücken), dahinter der Stadthafen mitten im Ort
    start: { x: -88, y: 150, psiDeg: 266 },
    // Kanal und Engstellen nach OpenStreetMap, die schmalste rund 8 m; Tiefen geschätzt
    fairways: [{ line: [[-55, 560], [-76, 270], [-92, 30], [-97, -30], [-97, -62], [-101, -130], [-110, -200], [-104, -262], [-88, -302], [-87, -338], [-97, -360], [-106, -374], [-125, -396], [-170, -437], [-205, -465]], w: 8, depth: 2.6 }],
    startAufgabe: { x: -89, y: -330, psiDeg: 255 },
    kanaele: [[[-55, 560], [-76, 270], [-92, 30]], [[-101, -130], [-110, -200], [-104, -262]]],
    ohnePlaetze: [{ x0: -115, y0: -75, x1: -80, y1: -20 }, { x0: -125, y0: -395, x1: -80, y1: -345 }],
    box: [-160, -412], boxText: 'im Stadthafen', quay: [-207, -488], quayText: 'am Kai im Stadthafen',
    hinweis: 'Vor dem Stadthafen liegen in Wirklichkeit eine Schleuse (Goese Sas) und Brücken, die nur zu bestimmten Zeiten öffnen. Die Brücken sind nicht nachgebildet.',
  },
  {
    id: 'norderney', schiffe: NORDERNEY_SCHIFFE, name: 'Norderney', land: 'DE', laden: () => import('./norderney.json'), schutz: 200, dunst: 0.0005, flaggen: ['DE', 'DE', 'DE', 'NL'], naturufer: true,
    // Wasserturm (42 m) und Inselmühle: Lage und Turmhöhe aus OpenStreetMap, Mühle mit Reet nach Beschreibung, übrige Maße und Farben angenommen
    wahrzeichen: [{ art: 'kirchturm', x: -575.5, y: 786.3, psiDeg: -14.5, b: 10.4, h: 36, helm: 6, dach: '#5a4a44', wand: '#9a4a38' }, { art: 'muehle', x: -569.9, y: 519.3, psiDeg: 225, b: 13, h: 19, farbe: '#7a6a52' }],
    // vom Riffgat um den Fähranleger herum in den langen Hafenbogen
    start: { x: 230, y: -460, psiDeg: 155 },
    // Hafentiefe bei Niedrigwasser rund 2,4 m (Angabe des Hafenbetreibers, gerundet)
    fairways: [
      { line: [[230, -460], [90, -400], [20, -342], [-40, -325], [-110, -262], [-165, -160], [-190, -60], [-182, 10], [-150, 70], [-100, 112], [-50, 130], [10, 150], [45, 190]], w: 30, depth: 2.6 },
      { line: [[-150, 70], [-85, 58], [-30, 62], [15, 80], [48, 76], [62, 20], [80, -30], [115, -5], [112, 60]], w: 16, depth: 2.6 },
    ],
    startAufgabe: { x: -165, y: 45, psiDeg: 30 },
    box: [0, 106], boxText: 'an den Stegen des Seglervereins', quay: [-212, 20], quayText: 'am Kai im Hafenbogen',
    tide: { hub: 2.4, strom: 2, flutNach: 90, still: [[-10, -410], [10, -300], [140, -90], [300, -30], [980, -20], [980, 930], [-980, 930], [-980, -470], [-250, -430]] },
  },
  {
    id: 'hoernum', name: 'Hörnum (Sylt)', land: 'DE', laden: () => import('./hoernum.json'), schutz: 200, dunst: 0.0005, flaggen: ['DE', 'DE', 'DE', 'DK'], naturufer: true,
    // St. Thomas: weiß und segelförmig nach Beschreibung; Lage aus OpenStreetMap, Maße und Ausrichtung angenommen
    einzelhaus: [{ x: -204, y: -63, wand: '#efeee8', dach: '#e4e2da', h: 4 }],
    // aus dem Hörnumtief von Nordosten hinter die beiden Wellenbrecher
    start: { x: 420, y: 60, psiDeg: 205 },
    // Hafentiefe geschätzt; EMODnet zeigt nur grob aufgelöste Werte
    fairways: [{ line: [[420, 60], [300, -20], [215, -62], [185, -112], [150, -116], [120, -85], [108, -30], [98, 20], [105, 70], [122, 108]], w: 26, depth: 2.8 }, { line: [[108, -30], [134, 20], [136, 55]], w: 14, depth: 2.8 }],
    startAufgabe: { x: 128, y: -100, psiDeg: 120 },
    box: [130, 72], boxText: 'am Steg des Yachtclubs', quay: [72, 22], quayText: 'am Kai im Hafen',
    tide: { hub: 2.1, strom: 2, flutNach: 25, still: [[145, -142], [168, -94], [175, 0], [170, 60], [420, 460], [420, 1040], [-890, 1040], [-890, -1040], [20, -1040], [30, -560], [120, -300], [160, -215], [135, -175]] },
    hinweis: 'In OpenStreetMap ist von der Steganlage nur ein Steg eingetragen, in Wirklichkeit sind es mehr. Die Hafentiefe ist geschätzt.',
    // Leuchtturm Hörnum: Lage, Höhe und Farben aus OpenStreetMap, Bauform vereinfacht
    wahrzeichen: [{ art: 'segelkirche', x: -204, y: -63, psiDeg: 50, h: 19 }, { art: 'leuchtturm', x: -115.9, y: -599.2, psiDeg: 0, b: 8.8, h: 34, rund: ['#b3261e', '#f1efe8', '#b3261e'] }],
  },
  {
    id: 'hooksiel', name: 'Hooksiel', land: 'DE', laden: () => import('./hooksiel.json'), schutz: 250, dunst: 0.0005, flaggen: ['DE', 'DE', 'DE', 'NL'], naturufer: true,
    // im Binnentief, von der Schleuse kommend auf die Stege zu
    start: { x: 330, y: 55, psiDeg: 203 },
    // Tiefen im Binnentief geschätzt
    fairways: [
      { line: [[850, 150], [600, 130], [440, 80], [330, 55], [200, 5], [80, -45], [-30, -95], [-130, -160], [-240, -205], [-330, -300], [-480, -360], [-620, -375]], w: 24, depth: 3 },
      { line: [[-30, -95], [-25, -50], [-14, 5], [-14, 80], [-18, 185]], w: 18, depth: 3 },
    ],
    startAufgabe: { x: 30, y: -72, psiDeg: 203 },
    box: [-90, 109], boxText: 'an den Stegen im nördlichen Becken', quay: [-306, -209], quayText: 'am langen Steg vor dem Ort',
    hinweis: 'Das Binnentief liegt hinter einer Schleuse und hat keine Tide. Die Schleuse liegt außerhalb des Ausschnitts, die Tiefen sind geschätzt.',
  },
  {
    // Vorhafen an der Jade, Schleuse und Werfthafen, 2 km östlich des Orts
    id: 'hooksiel-aussen', name: 'Hooksiel (Außenhafen)', land: 'DE', laden: () => import('./hooksiel-aussen.json'), dunst: 0.0005, flaggen: ['DE', 'DE', 'DE', 'NL'], naturufer: true, schwimmstege: true,
    // von der Jade in der Richtlinie auf die Einfahrt zu (Richtbaken aus OpenStreetMap)
    start: { x: 400, y: 43, psiDeg: 175 }, startAufgabe: { x: 105, y: 46, psiDeg: 205 },
    // Tiefen sind Richtwerte
    fairways: [
      { line: [[680, 18], [400, 43], [200, 61], [150, 60], ...HOOKSIEL_VORHAFEN], w: 24, depth: 3 },
      { line: HOOKSIEL_TIEF, w: 24, depth: 3 },
    ],
    // Kammer 70 × 7,9 m nutzbar, Drempel NN −3,5 m, binnen NN −0,2 m, mittleres Niedrigwasser NN −1,9 m, mittleres Hochwasser NN +1,5 m (Benutzungsordnung der Wangerland Touristik, gelesen 2026-12-29);
    // Lage und Torabstand aus OpenStreetMap. Dargestellt ist fallendes Wasser: draußen NN −1,0 m, also 0,8 m tiefer als binnen
    schleuse: { x: -218.4, y: -147, psi: (211.4 * Math.PI) / 180, l: 82, w: 7.9, breit: 9.4, hub: 0.8, tiefe: 2.5, bezug: 0.8, aus: { unten: [...HOOKSIEL_VORHAFEN].reverse(), oben: HOOKSIEL_TIEF } },
    // Klappbrücke der Bäderstraße am Außenhaupt: Lage und Breite aus OpenStreetMap, Höhe geschätzt, Aussehen erfunden
    klapp: [{ name: 'Die Brücke der Bäderstraße', x: -177.9, y: -119.2, psi: (31.4 * Math.PI) / 180, weite: 7.9, bahn: 8, hoch: 2.2, haupt: 'unten', warte: 5 }],
    ohnePlaetze: [{ x0: -290, y0: -200, x1: -105, y1: -55 }],
    // Umschlagkaje im Süden und Kai im Nordwesten des Vorhafens; Asphalt auf der Kaje angenommen
    kaimauer: [[-190, -155, 15, 70]], pflaster: [[[-60, -108], [-38, -140], [16, -103], [-3, -72]]],
    box: [-450, -245], boxText: 'an den Stegen der Werft', quay: [-60, 28], quayText: 'am Kai im Vorhafen',
    hinweis: 'Von der Jade geht es durch den Vorhafen und die Seeschleuse ins Hooksmeer, das immer gleich hoch steht. Dargestellt ist ablaufendes Wasser, draußen steht es 80 cm tiefer. Der alte Hafen im Ort ist ein eigener Eintrag. Tiefen sind Richtwerte.',
  },
  {
    id: 'omoe', name: 'Omø', land: 'DK', laden: () => import('./omoe.json'), schutz: 180, dunst: 0.0005, flaggen: ['DK', 'DK', 'DK', 'DE', 'DE'], naturufer: true, ferienhaeuser: 'dorf',
    // Omø Kirke (1828): weiß gekalkt, rote Dächer, schmaler Westturm nach Beschreibung; Lage aus OpenStreetMap, Höhen angenommen
    wahrzeichen: [{ art: 'kirchturm', x: -237.2, y: -756.8, psiDeg: -10, b: 3.8, h: 10, helm: 5, dach: '#a1452f', wand: '#f1eee4' }],
    einzelhaus: [{ x: -230, y: -758, wand: '#f1eee4', dach: '#a1452f', h: 8.5, teile: [[[-236.6, -753.4], [-222, -756.1], [-223.1, -762.7], [-237.6, -760.2]]] },
      // Fischerhafen: rote Backsteinhäuser mit grauen Wellplattendächern am Kai und Kutter davor, nach Foto (commons.wikimedia.org, „Omø Havn - panoramio“, 2010, gesehen 2026-12-31).
      // Welche Häuser am Kai es sind, nach Lage geschätzt; Zahl, Lage, Maße und Farben der Kutter geschätzt
      { x: 6, y: 135, r: 30, wand: '#a04a35', dach: '#6a6c6e', h: 3.5 }],
    schiffe: ([[24, 115, '#eef0ef'], [27, 131, '#a8302a'], [31, 147, '#a8302a']] as const).map(([x, y, farbe]) => ({ art: 'dampfer' as const, form: 'kutter' as const, x, y, psiDeg: 72, l: 13, b: 4.4, farbe })),
    start: { x: 230, y: 420, psiDeg: 240 },
    // Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[230, 420], [165, 310], [135, 262], [122, 215], [104, 186], [97, 166], [112, 162], [122, 150], [118, 100]], w: 16, depth: 2.7 }, { line: [[104, 186], [56, 168], [46, 130], [44, 100]], w: 16, depth: 2.7 }],
    startAufgabe: { x: 150, y: 290, psiDeg: 240 },
    box: [105, 125], boxText: 'an einem der Stege im Yachthafen', quay: [63, 125], quayText: 'an der Innenseite der Mole',
  },
  {
    id: 'agersoe', name: 'Agersø', land: 'DK', laden: () => import('./agersoe.json'), naturufer: true, ferienhaeuser: 'dorf',
    // Agersø Kirke: Backstein mit schmalem Westturm nach Beschreibung; Lage aus OpenStreetMap, Höhen angenommen
    einzelhaus: [{ x: -340, y: 20, wand: '#9a4a38', dach: '#a1452f', h: 9, teile: [[[-349.6, 14.3], [-330.7, 16.6], [-331.8, 26], [-350.7, 23.7]]] },
      // Fischerhütten und Schuppen rund ums Becken: rotes Holz, dunkle Dächer, nach dem Luftbild bei havneguide.dk (gesehen 2026-12-31); welche Häuser es sind, nach Lage geschätzt
      { x: -55, y: 15, r: 30, wand: '#8f2a22', dach: '#34373b', h: 3 }, { x: -135, y: -35, r: 35, wand: '#8f2a22', dach: '#4a4c4e', h: 3.5 }],
    // Agersø Mølle: Lage aus OpenStreetMap, 14 m nach Osten gerückt, weil dort der Kartenausschnitt endet; Höhe geschätzt. Geteerte schwarze Schindeln nach Foto
    // (commons.wikimedia.org, Agersø_Mølle.jpg, gesehen 2026-12-31); der gelbe Unterbau mit Galerie fehlt im Baustein
    wahrzeichen: [{ art: 'kirchturm', x: -351.2, y: 18.8, psiDeg: 7, b: 3.8, h: 11, helm: 5, dach: '#a1452f', wand: '#9a4a38' }, { art: 'muehle', x: -200, y: -114, psiDeg: 250, b: 9, h: 15, farbe: '#2b2b2d' }],
    schutz: 180, dunst: 0.0005, flaggen: ['DK', 'DK', 'DK', 'DE', 'DE'],
    start: { x: 330, y: -30, psiDeg: 187 },
    // Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[420, -20], [200, -50], [60, -95], [10, -92], [-8, -70], [-30, -48], [-46, -30], [-56, -13]], w: 16, depth: 2.7 }, { line: [[-30, -48], [-50, -66], [-92, -66]], w: 12, depth: 2.7 }],
    startAufgabe: { x: 70, y: -94, psiDeg: 180 },
    box: [-85, -38], boxText: 'an einem der Stege', quay: [-60, -4], quayText: 'am Kai unterhalb der Fischerhütten',
  },
  {
    id: 'vejroe', name: 'Vejrø', land: 'DK', laden: () => import('./vejroe.json'), schutz: 180, dunst: 0.0005, flaggen: ['DK', 'DK', 'DK', 'DE', 'DE'], naturufer: true, ferienhaeuser: 'dorf',
    // Vejrø Fyr: weißer Turm mit Galerie und heller Laterne nach Foto (commons.wikimedia.org, Vejrø_Fyr.jpg, gesehen 2026-12-31); Lage des Feuers aus OpenStreetMap, Höhe und Breite geschätzt
    wahrzeichen: [{ art: 'leuchtturm', x: -305.4, y: 336.2, psiDeg: 0, b: 4.6, h: 14, rund: ['#efefea'], laterne: '#d9dbd8' }],
    start: { x: 400, y: -220, psiDeg: 160 },
    // Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[400, -220], [230, -170], [152, -118], [125, -95], [125, -50], [108, -28], [60, -10]], w: 18, depth: 2.8 }, { line: [[125, -95], [106, -114], [82, -133], [40, -108]], w: 12, depth: 2.8 }],
    startAufgabe: { x: 200, y: -152, psiDeg: 150 },
    box: [95, -5], boxText: 'am nördlichen Steg', quay: [75, -44], quayText: 'am Kai der Mittelmole',
  },
  {
    id: 'femoe', name: 'Femø', land: 'DK', laden: () => import('./femoe.json'), schutz: 180, dunst: 0.0005, flaggen: ['DK', 'DK', 'DK', 'DE', 'DE'], naturufer: true, ferienhaeuser: 'dorf',
    // Femø Kirke: weiß gekalkt, rote Dächer, Westturm mit Pyramidenhelm nach Beschreibung; Lage aus OpenStreetMap, Höhen angenommen
    wahrzeichen: [{ art: 'kirchturm', x: 402.7, y: -26.7, psiDeg: 5, b: 6.2, h: 13, helm: 7, dach: '#a1452f', wand: '#f1eee4' }],
    einzelhaus: [{ x: 412, y: -26, wand: '#f1eee4', dach: '#a1452f', h: 9, teile: [[[405, -22], [419.1, -20.7], [420.4, -30.1], [405.9, -30.9]]] },
      // lange Halle am Nordkai: rotbraune Wände, graues Dach, nach dem Luftbild bei havneguide.dk (gesehen 2026-12-31); Höhe geschätzt
      { x: -81, y: -33, r: 10, wand: '#8a4a3a', dach: '#6a6c6e', h: 5 }],
    start: { x: -600, y: -88, psiDeg: 357 },
    // Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[-840, -85], [-470, -95], [-330, -108], [-240, -118], [-190, -122], [-160, -112], [-140, -92], [-122, -66], [-85, -72]], w: 24, depth: 2.7 }],
    startAufgabe: { x: -290, y: -113, psiDeg: 357 },
    box: [-95, -95], boxText: 'am Steg in der Hafenmitte', quay: [-92, -51], quayText: 'am Nordkai',
  },
  {
    id: 'dybvig', name: 'Dybvig (Fejø)', land: 'DK', laden: () => import('./dybvig.json'), schutz: 180, dunst: 0.0005, flaggen: ['DK', 'DK', 'DK', 'DE', 'DE'], naturufer: true, ferienhaeuser: 'dorf',
    // Fejø Mølle: Holländermühle, Lage aus OpenStreetMap; Höhe und Farbe geschätzt
    wahrzeichen: [{ art: 'muehle', x: -11.3, y: 876.2, psiDeg: 230, b: 13, h: 20, farbe: '#6f5a48' }],
    start: { x: 300, y: -620, psiDeg: 105 },
    // Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[330, -840], [300, -640], [268, -520], [262, -400], [262, -290], [232, -180], [216, -110], [180, 58], [176, 95], [188, 128]], w: 26, depth: 2.6 }, { line: [[176, 95], [160, 138]], w: 12, depth: 2.5 }],
    startAufgabe: { x: 200, y: -20, psiDeg: 100 },
    box: [226, 140], boxText: 'am Steg gegenüber der Einfahrt', quay: [208, 149], quayText: 'am kleinen Kai',
  },
  {
    id: 'karrebaeksminde', stadtkai: true, name: 'Karrebæksminde', land: 'DK', laden: () => import('./karrebaeksminde.json'), schutz: 180, dunst: 0.0005, flaggen: ['DK', 'DK', 'DK', 'DE', 'DE'], naturufer: true,
    start: { x: -830, y: -155, psiDeg: 30 },
    // Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[-850, -165], [-745, -108], [-690, -78], [-560, -45], [-430, -15], [-340, 12], [-200, 58]], w: 30, depth: 3.2 }, { line: [[-390, -2], [-371, -20], [-366, -42], [-300, -32], [-190, 4]], w: 16, depth: 2.8 }],
    startAufgabe: { x: -560, y: -45, psiDeg: 14 },
    box: [-260, -38], boxText: 'am langen Steg hinter der Südmole', quay: [-300, 46], quayText: 'am Kai am Nordufer des Kanals',
    hinweis: 'Im Kanal nach Næstved setzt in Wirklichkeit oft kräftiger Strom. Er ist nicht nachgebildet, du kannst ihn unter „Mehr“ einstellen.',
  },
  {
    id: 'vordingborg', name: 'Vordingborg (Nordhavn)', land: 'DK', laden: () => import('./vordingborg.json'), schutz: 180, dunst: 0.0005, flaggen: ['DK', 'DK', 'DK', 'DE', 'DE'], naturufer: true,
    // Vor Frue Kirke: Lage aus OpenStreetMap, Bauform, Höhen und Farben angenommen
    einzelhaus: [{ x: -390, y: 441, wand: '#9a4a38', dach: '#a1452f', h: 13, teile: [[[-409.5, 435.3], [-372, 435.3], [-372, 447.6], [-409.5, 447.6]]] }],
    start: { x: 760, y: -520, psiDeg: 130 },
    // Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[850, -640], [690, -410], [540, -285], [441, -224], [406, -196], [402, -140], [395, -62]], w: 20, depth: 2.5 }],
    startAufgabe: { x: 600, y: -335, psiDeg: 142 },
    box: [430, -138], boxText: 'an einem der langen Stege', quay: [398, -34], quayText: 'am Ufer zwischen den Stegen',
    // Gåsetårnet, der Gänseturm: Lage aus OpenStreetMap, Höhe 36 m veröffentlicht, Bauform vereinfacht
    wahrzeichen: [{ art: 'kirchturm', x: -409.4, y: 440.2, psiDeg: 0, b: 8.2, h: 20, helm: 9, dach: '#a1452f', wand: '#9a4a38' }, { art: 'wehrturm', x: 31, y: 299, psiDeg: 0, b: 10.5, h: 26, ecken: 24, helm: { h: 10, dach: '#6f9c86', wand: '#9a5a45' } }],
  },
  {
    id: 'stubbekoebing', stadtkai: true, name: 'Stubbekøbing', land: 'DK', laden: () => import('./stubbekoebing.json'), schutz: 180, dunst: 0.0005, flaggen: ['DK', 'DK', 'DK', 'DE', 'DE'], naturufer: true,
    // Stubbekøbing Kirke: kräftiger Backsteinturm mit Treppengiebeln nach Beschreibung; Lage aus OpenStreetMap, Höhen angenommen
    wahrzeichen: [{ art: 'kirchturm', x: -140.9, y: -261.1, psiDeg: -3.5, b: 11.8, h: 19, helm: 8, dach: '#a1452f', wand: '#9a4a38', giebel: true }],
    einzelhaus: [{ x: -120, y: -264, wand: '#9a4a38', dach: '#a1452f', h: 12, teile: [[[-134.6, -257.2], [-101.1, -259.6], [-101.9, -272.2], [-135.3, -269.8]]] }],
    start: { x: -75, y: 330, psiDeg: 268 },
    // Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[-75, 330], [-82, 180], [-85, 110], [-75, 52], [-40, 24], [-38, 0], [-42, -28], [-100, -42]], w: 20, depth: 3.2 }, { line: [[-82, 180], [60, 75], [215, 20], [228, -50], [196, -76], [110, -72], [60, -60]], w: 18, depth: 2.7 }],
    startAufgabe: { x: -82, y: 140, psiDeg: 268 },
    box: [100, -92], boxText: 'an den Stegen im Yachthafen östlich des Handelshafens', quay: [-100, -66], quayText: 'am Kai im alten Handelshafen',
  },
  {
    id: 'nyord', engstelle: true, name: 'Nyord', land: 'DK', laden: () => import('./nyord.json'), schutz: 180, dunst: 0.0005, flaggen: ['DK', 'DK', 'DK', 'DE', 'DE'], naturufer: true, ferienhaeuser: 'dorf',
    // Nyord Kirke (1846): achteckig, gelber Backstein, dunkles Dach mit Laterne nach Beschreibung; Lage aus OpenStreetMap, Höhen angenommen
    wahrzeichen: [{ art: 'achteck', x: -23.2, y: 267.8, psiDeg: 26, r: 7.9, h: 5.5, wand: '#c9a55c', dach: '#2f3135' }],
    einzelhaus: [{ x: -23.2, y: 267.8, wand: '#c9a55c', dach: '#2f3135', h: 3 },
      // Schuppen am Hafen: ochsenblutrotes Holz mit schwarzen Dächern, dazu das weiße Toilettenhaus, nach Drohnenbild (marinaguide.dk/nyord-havn) und nyord.nu
      // (gesehen 2026-12-31). Welches Haus das weiße ist, geschätzt
      { x: -101, y: 78, wand: '#efece4', dach: '#5a5d60', h: 3 }, { x: -100, y: 85, r: 30, wand: '#8a2d24', dach: '#2f3033', h: 2.8 }],
    start: { x: -230, y: -370, psiDeg: 65 },
    // Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[-250, -420], [-160, -180], [-105, -60], [-88.5, -16], [-90, 20], [-88, 52]], w: 9, depth: 2.4 }],
    startAufgabe: { x: -150, y: -160, psiDeg: 65 },
    box: [0, 0], boxText: '', quay: [-71, 25], quayText: 'an der Ostmole im kleinen Inselhafen',
    hinweis: 'Der Hafen ist winzig, die Einfahrt im Umriss von OpenStreetMap keine 10 m breit. Die Tiefen sind geschätzt.',
  },
  {
    id: 'troense', stadtkai: true, name: 'Troense', land: 'DK', laden: () => import('./troense.json'), schutz: 180, naturufer: true, dunst: 0.0005, flaggen: ['DK', 'DK', 'DK', 'DE', 'DE'],
    // Nach Fotos (visitdenmark.com, lex.dk, gesehen 2026-12-27): weiße und gelbe Schifferhäuser unter Reet, roten oder dunklen Ziegeln (Verteilung erfunden),
    // das weiße Hotel Troense mit dunklem Dach über dem Hafen (Höhe geschätzt)
    hausfarben: [['#f1eee6', '#6f604c'], ['#f3f1ea', '#a8432f'], ['#ecd9a0', '#6f604c'], ['#f1eee6', '#4a4b4d'], ['#e9dcc0', '#a8432f'], ['#9a4a38', '#a04a35'], ['#efece2', '#4a4b4d']],
    einzelhaus: [{ x: -238, y: -404, r: 6, wand: '#f5f4ef', dach: '#3c3f42', h: 8 }],
    start: { x: -20, y: 10, psiDeg: 240 },
    // Hafentiefe geschätzt
    startAufgabe: { x: -120, y: -110, psiDeg: 225 },
    box: [-255, -262], boxText: 'an der Brücke des Yachthafens', quay: [62, -262], quayText: 'an der alten Schiffsbrücke',
  },
  {
    id: 'kerteminde', stadtkai: true, name: 'Kerteminde', land: 'DK', laden: () => import('./kerteminde.json'), schutz: 180, naturufer: true, dunst: 0.0005, flaggen: ['DK', 'DK', 'DK', 'DE', 'DE'],
    // St.-Laurentii-Kirche (Backstein, rotes Ziegeldach) und Svanemøllen: Lage aus OpenStreetMap, Höhen angenommen
    wahrzeichen: [{ art: 'kirchturm', x: -439.5, y: -249.7, psiDeg: -2, b: 8, h: 17, helm: 6, dach: '#a1452f', wand: '#9a4a38' }, { art: 'muehle', x: -288.4, y: 482, psiDeg: 150, b: 11.5, h: 20, farbe: '#e8e2d2' }],
    start: { x: 420, y: 150, psiDeg: 130 },
    // Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[420, 150], [340, 320], [250, 345], [226, 300], [226, 250], [205, 170], [180, 100], [172, 15]], w: 20, depth: 3 }, { line: [[480, 38], [300, -30], [215, -68], [60, -112], [-100, -150], [-210, -215]], w: 26, depth: 3.2 }],
    startAufgabe: { x: 238, y: 335, psiDeg: 240 },
    box: [80, 77], boxText: 'an einem der langen Stege der Marina', quay: [90, -64], quayText: 'am Nordkai der Hafeneinfahrt',
  },
  {
    id: 'hoorn', schiffe: HOORN_SCHIFFE, stadtkai: true, name: 'Hoorn', land: 'NL', laden: () => import('./hoorn.json'), gemessen: () => import('../haeuser/hoorn.json').then(haeuser), schutz: 220, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE'],
    start: { x: 230, y: -520, psiDeg: 125 },
    // Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[430, -820], [300, -620], [200, -470], [172, -392], [165, -330], [125, -180], [110, -40], [97, 12]], w: 22, depth: 3.2 }, { line: [[172, -392], [140, -366], [30, -362], [-48, -300], [-48, -180], [-36, -40]], w: 18, depth: 3 }],
    // Binnenhaven: Platz für rund hundert Gäste (hollandbovenamsterdam.com, gelesen am 2026-12-28); Linie abgeschätzt
    kanaele: [[[100, 177], [150, 230], [230, 320]]],
    startAufgabe: { x: 172, y: -400, psiDeg: 105 },
    box: [-75, -105], boxText: 'im Grashaven, an den Stegen vor der Altstadt', quay: [78, 15], quayText: 'am Kai unter dem Hoofdtoren',
    hinweis: 'Das Markermeer hat keine Tide. In der Einfahrt und neben ihr ist es stellenweise unter 2 m tief. Im Hafen sind die Tiefen geschätzt.',
    // Hoofdtoren: Lage und Grundriss aus OpenStreetMap, Höhe und Bauform vereinfacht. Nach Fotos (commons.wikimedia.org „Hoorn, de Haven vanaf de Oude Doelenkade
    // met de Hoofdtoren“ und „Haven Hoorn met Hoofdtoren1“, gesehen 2026-12-31): Backstein statt hellem Stein, auf der Hafenseite ein schlankes helles Glockentürmchen
    // mit Uhr und Laterne über dem Schieferdach; Höhe des Türmchens geschätzt
    // Grote Kerk (rund 60 m nach einer Beschreibung), Koepelkerk (achteckige Kuppel, zwei schlanke Fronttürme), Dachreiter der Oosterkerk: Lage aus OpenStreetMap, übrige Höhen geschätzt
    wahrzeichen: [{ art: 'wehrturm', x: 76.8, y: 58.3, psiDeg: 0, b: 13, h: 15, ecken: 8, helm: { h: 11, dach: '#4b5058', wand: '#8a5a45' } }, { art: 'kirchturm', x: 77, y: 54, psiDeg: 0, b: 2.4, h: 25, helm: 4, dach: '#4b5058', wand: '#e6dcc4', laterne: true }, { art: 'kirchturm', x: -141, y: 435, psiDeg: 0, b: 9, h: 38, helm: 22, dach: '#4b5058', wand: '#8a5a45' }, { art: 'kuppel', x: -292.2, y: 368.5, psiDeg: 19, r: 9, h: 27, wand: '#9a5a45', dach: '#5d6b66' }, { art: 'kirchturm', x: -319, y: 384, psiDeg: 19, b: 4, h: 26, helm: 8, dach: '#5d6b66', wand: '#9a5a45' }, { art: 'kirchturm', x: -316, y: 374.5, psiDeg: 19, b: 4, h: 26, helm: 8, dach: '#5d6b66', wand: '#9a5a45' }, { art: 'kirchturm', x: 90, y: 350, psiDeg: 18, b: 3, h: 19, helm: 8, dach: '#4b5058', wand: '#7a7468', laterne: true }],
  },
  {
    id: 'hindeloopen', name: 'Hindeloopen', land: 'NL', laden: () => import('./hindeloopen.json'), gemessen: () => import('../haeuser/hindeloopen.json').then(haeuser), schutz: 200, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE'], naturufer: true,
    // Sint Gertrudis (Turm 1593, Spitze 1724 mit Kuppel): Lage und Grundriss aus OpenStreetMap, Höhe geschätzt
    // Weißes viereckiges Feuertürmchen auf dem Kopf der Westmole (commons.wikimedia.org „20190717 Haven van Hindeloopen“ und „Hindeloopen, de haven“, gesehen 2026-12-31):
    // Lage am grünen Feuer aus OpenStreetMap, Maße geschätzt
    wahrzeichen: [{ art: 'kirchturm', x: -105, y: -211.6, psiDeg: 0, b: 6.2, h: 22, helm: 17, dach: '#4b5058', wand: '#8a5a45', laterne: true },
      { art: 'kirchturm', x: 149.9, y: 31, psiDeg: 0, b: 1.8, h: 7, helm: 0.8, dach: '#f1efe8', wand: '#f1efe8' }],
    start: { x: 20, y: 380, psiDeg: 160 },
    // Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[-30, 600], [10, 430], [88, 280], [106, 215], [125, 130], [152, 62], [168, 5], [168, -26], [230, -20], [250, 40], [252, 106], [290, 106], [330, 106]], w: 22, depth: 2.8 }],
    startAufgabe: { x: 108, y: 205, psiDeg: 165 },
    box: [330, 60], boxText: 'an den Stegen der großen Marina', quay: [128, -44], quayText: 'am Steg im alten Vorhafen',
    hinweis: 'Das IJsselmeer hat keine Tide. Neben der Rinne ist es flach. Im Hafen sind die Tiefen geschätzt.',
  },
  {
    id: 'workum', name: 'Workum', land: 'NL', laden: () => import('./workum.json'), gemessen: () => import('../haeuser/workum.json').then(haeuser), schutz: 200, dunst: 0.0005, flaggen: ['NL', 'NL', 'NL', 'DE'], naturufer: true,
    // Lage und Grundrisse aus OpenStreetMap, Höhen von Kirche, Turm und Mühle nach 3DBAG gerundet
    wahrzeichen: [{ art: 'kirchturm', x: -459.7, y: -580.5, psiDeg: 45, b: 3.2, h: 7, helm: 2, dach: '#4b5058', wand: '#efece4' },
      { art: 'kirche', x: 1557, y: 1436, psiDeg: -10.4, h: 11.5, schiffe: [[-23, -10.7, 9, 13.3], [-2, -17, 9.5, 20.4], [9, -4, 27, 7.7]], wand: '#8a5a45', dach: '#4b5058' },
      { art: 'kirchturm', x: 1520.3, y: 1443, psiDeg: -9, b: 10.5, h: 26.5, helm: 9, dach: '#4b5058', wand: '#8a5a45', laterne: true },
      { art: 'muehle', x: 485, y: 128.9, psiDeg: 225, b: 8.5, h: 13, farbe: '#5a4636' }],
    start: { x: -1180, y: -650, psiDeg: 86 },
    // Rinne zwischen den Tonnen und der Leitmole, dann durch das It Soal bis vor die Zeesluis. Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[-1500, -680], [-1200, -655], [-816, -624], [-683, -599], [-560, -580]], w: 34, depth: 2.8 },
      { line: [[-560, -580], [-505, -557], [-420, -450], [-380, -408], [-150, -203], [0, -80], [60, -30], [300, 155], [620, 400], [880, 602], [945, 675]], w: 46, depth: 2.8 }],
    startAufgabe: { x: -60, y: -125, psiDeg: 50 },
    box: [10, 105], boxText: 'an den Stegen der Marina It Soal', quay: [140, 48], quayText: 'am Kai bei der Tankstelle',
    hinweis: 'Das IJsselmeer hat keine Tide. Bleib in der betonnten Rinne, daneben sitzt du schnell fest. Der Kanal endet hier vor der Zeesluis, sie bleibt geschlossen. Im Kanal und im Hafen sind die Tiefen geschätzt.',
  },
  {
    id: 'middelburg', stadtkai: true, name: 'Middelburg', land: 'NL', laden: () => import('./middelburg.json'), gemessen: () => import('../haeuser/middelburg.json').then(haeuser), schutz: 120, naturufer: true, dunst: 0.0005, flaggen: ['NL', 'NL', 'BE', 'DE'],
    // Lage und Grundriss aus OpenStreetMap; Höhen: Lange Jan 90 m, Oostkerk 50 m (skyscraperpage), sonst geschätzt
    wahrzeichen: [{ art: 'achteckturm', x: -223.3, y: 117.8, psiDeg: 0, r: 7.2, h: 90.4, wand: '#a98268', dach: '#59636b' }, { art: 'kirche', x: -255.9, y: 119.9, psiDeg: 10.5, h: 17, schiffe: [[-18, -10, 20, 10]], wand: '#a98f78', dach: '#4b5058' }, { art: 'kirche', x: -204.9, y: 134.6, psiDeg: 10.5, h: 20, schiffe: [[-20, -7, 18, 6]], wand: '#a98f78', dach: '#4b5058' },
      { art: 'kuppel', x: 182.8, y: 467.8, psiDeg: 20, r: 13.5, h: 22, wand: '#b9a88a', dach: '#59636b' }, { art: 'kirchturm', x: -482.7, y: 43.3, psiDeg: 27, b: 6, h: 30, helm: 20, dach: '#59636b', wand: '#cdbf9f', laterne: true }, { art: 'muehle', x: 665.3, y: 771.2, psiDeg: 225, b: 9.2, h: 22, farbe: '#e8e2d2' }, { art: 'muehle', x: -716, y: -457, psiDeg: 225, b: 10, h: 26, farbe: '#8a5a45' }],
    start: { x: 200, y: -168, psiDeg: 28 },
    // Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[130, -205], [400, -62], [505, 0], [512, 90], [455, 165], [405, 205], [350, 232], [290, 258], [250, 276], [200, 298], [150, 298]], w: 14, depth: 3 }],
    startAufgabe: { x: 400, y: -62, psiDeg: 28 },
    box: [150, 303], boxText: 'im Binnenhafen vor der Altstadt', quay: [376, 196], quayText: 'am Steg an der Einfahrt des Binnenhafens',
    hinweis: 'Am Kanal durch Walcheren, ohne Tide. Der Hafen liegt mitten in der Stadt, Brücken sind nicht nachgebildet. Die Tiefen sind angenommen.',
    // am Kanalkai liegt man längsseits: dort keine Boxen
    kanaele: [[[130, -205], [400, -62], [505, 0]]],
    ohnePlaetze: [{ x0: 0, x1: 200, y0: -260, y1: -100 }, { x0: 200, x1: 485, y0: -150, y1: 45 }, { x0: -300, x1: 0, y0: -440, y1: -360 }],
  },
  {
    id: 'greetsiel', stadtkai: true, name: 'Greetsiel', land: 'DE', laden: () => import('./greetsiel.json'), schutz: 160, dunst: 0.0005, flaggen: ['DE', 'DE', 'DE', 'NL'], naturufer: true,
    // Kirche mit dreigeschossigem Glockenturm (1641, Backstein, Zeltdach) nach Beschreibung; Lage aus OpenStreetMap, Höhen angenommen
    einzelhaus: [{ x: -155, y: -45, wand: '#9a4a38', dach: '#a1452f', h: 12, teile: [[[-170.5, -47.9], [-143.7, -32.6], [-138.6, -41.5], [-165.6, -56.6]]] }],
    start: { x: 520, y: 520, psiDeg: 232 },
    // Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[520, 520], [420, 400], [350, 300], [265, 245], [195, 185], [100, 130], [60, 118]], w: 14, depth: 2.5 }, { line: [[420, 400], [365, 270], [335, 205], [310, 150], [285, 115]], w: 14, depth: 2.5 }],
    startAufgabe: { x: 350, y: 300, psiDeg: 225 },
    box: [283, 158], boxText: 'an den Stegen des Sportboothafens', quay: [80, 160], quayText: 'am Kai im Kutterhafen',
    hinweis: 'Seit dem Bau der Schleuse Leysiel hat der Hafen keine Tide mehr. Die Tiefen sind angenommen, im Sportboothafen sind es rund 2 m.',
    // Die Greetsieler Zwillingsmühlen: Lage aus OpenStreetMap, Höhe und Farben geschätzt
    wahrzeichen: [{ art: 'kirchturm', x: -132.6, y: -48, psiDeg: 30, b: 4.9, h: 11.5, helm: 4.5, dach: '#a1452f', wand: '#9a4a38' }, { art: 'muehle', x: 322, y: -413, psiDeg: 135, b: 11, h: 22, farbe: '#8a4b3a' }, { art: 'muehle', x: 219, y: -336, psiDeg: 135, b: 11, h: 22, farbe: '#4f7a5a' }],
  },
  {
    id: 'vrsar', stadtkai: true, kueste: 'fels', uferbaenke: true, geschosse: [2, 4], liegen: 'muring', name: 'Vrsar', land: 'HR', laden: () => import('./vrsar.json'), schutz: 350, dunst: 0.0005, flaggen: ['AT', 'AT', 'HR', 'HR', 'HR', 'IT', 'SI', 'DE'],
    start: { x: -235, y: 360, psiDeg: 270 },
    // Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[-235, 360], [-228, 60], [-140, -35], [60, -92], [200, -95], [268, -60]], w: 40, depth: 5 }],
    startAufgabe: { x: -190, y: 0, psiDeg: 315 },
    box: [100, -25], boxText: 'an einem der Stege der Marina', quay: [302, -30], quayText: 'am Kai unter der Altstadt',
    hinweis: 'Vor dem Hafen liegt die Insel Sveti Juraj. Hafentiefen sind Richtwerte, Ausflugsboote fehlen.',
    // Glockenturm von Sv. Martin: 40 m (infovrsar.com); Kirchen: Grundrisse aus OpenStreetMap, vereinfacht, Höhen geschätzt
    wahrzeichen: [{ art: 'turm', x: 567.4, y: 109.8, psiDeg: 24.2, b: 6.4, h: 40 }, { art: 'kirche', x: 573.8, y: 127.7, psiDeg: -67.9, h: 11, schiffe: [[-17, -8, 20, 8]], wand: '#e2d3b4', dach: '#b0704a', sued: true }, { art: 'kirche', x: 227.1, y: 120.7, psiDeg: 21.5, h: 8, schiffe: [[-13.5, -5.5, 13.5, 5.5]], wand: '#cdbd9c', dach: '#b0704a', sued: true }],
  },
  {
    id: 'velilosinj', stadtkai: true, kueste: 'fels', geschosse: [2, 4], liegen: 'muring', name: 'Veli Lošinj und Rovenska', land: 'HR', laden: () => import('./velilosinj.json'), schutz: 250, dunst: 0.0005, flaggen: ['AT', 'AT', 'HR', 'HR', 'HR', 'IT', 'SI', 'DE'],
    // Nach Tageslichtfotos der Hafenbucht und von Rovenska (commons.wikimedia.org, „J32 199 Veli Lošinj, Hafen“, „J32 219“, „J32 276 Rovenska, Hafen“, gesehen 2026-12-31):
    // kräftig bunt, Ochsenblutrot, Lachs, Hellgrün, Hellblau, Gelb und Rosa neben Creme, Weiß und grauem Stein; Dächer orangerote Ziegel. Anteile abgeschätzt, nicht je Haus
    hausfarben: [['#c9655a', '#b8583a'], ['#e3a07a', '#b8583a'], ['#bcd3ad', '#a86448'], ['#a9bede', '#b8583a'], ['#e9d27e', '#b8583a'], ['#e3b8b4', '#a86448'], ['#efe3c4', '#b8583a'],
      ['#f1ede4', '#a86448'], ['#bdb6a6', '#9c5a42'], ['#e6cf96', '#b8583a'], ['#8fa6cf', '#a86448'], ['#efe3c4', '#a86448']],
    start: { x: -215, y: 520, psiDeg: 235 },
    // Fahrwasser und Hafentiefe geschätzt
    fairways: [{ line: [[-215, 520], [-335, 380], [-352, 300], [-330, 230], [-345, 185], [-352, 130], [-343, 85]], w: 22, depth: 4 }, { line: [[-60, 600], [150, 330], [185, 60], [196, -60], [150, -105]], w: 24, depth: 4 }],
    startAufgabe: { x: -352, y: 320, psiDeg: 275 },
    box: [0, 0], boxText: '', quay: [-366, 119], quayText: 'am Westkai der Hafenbucht',
    hinweis: 'Die Bucht ist schmal und bietet nur wenige Plätze. Bei Bora steht in Wirklichkeit Schwell hinein, das ist nicht nachgebildet.',
    // Glockenturm von Sv. Antun und der Uskokenturm: Lage und Grundriss aus OpenStreetMap, Höhen geschätzt
    // Kirchen: Grundrisse aus OpenStreetMap, vereinfacht; Höhen und Farben geschätzt
    wahrzeichen: [{ art: 'kirche', x: -295.6, y: 93.5, psiDeg: -69.1, h: 12, schiffe: [[-9, -12, 21, 12], [-20, -5, -9, 5]], wand: '#e7cdb0', dach: '#b0704a', sued: true }, { art: 'kirche', x: -228.6, y: -255.1, psiDeg: -53.1, h: 9, schiffe: [[-11.5, -6, 11.5, 6]], wand: '#e2d3b4', dach: '#b0704a', sued: true },
      { art: 'turm', x: -291.7, y: 131.3, psiDeg: -66.4, b: 6, h: 30 }, { art: 'wehrturm', x: -284, y: -14, psiDeg: 0, b: 9, h: 14, ecken: 24 }],
  },
  // ── Elbe und Weser ──────────────────────────────────────────────────
  {
    id: 'hamburg', name: 'Hamburg (City-Sporthafen)', land: 'DE', laden: () => import('./hamburg.json'), dunst: 0.0005, flaggen: ELBE, geschosse: [4, 6], schutz: 260, einzelhaus: SPEICHERSTADT, hausfarben: HAMBURG_FARBEN, wahrzeichen: HAMBURG_BAUTEN, schiffe: HAMBURG_SCHIFFE,
    // von der Norderelbe zwischen Überseebrücke und Elbphilharmonie auf die Ostseite des Hafens
    // Yachten liegen nur im Sporthafen, nicht an den Kaimauern und Pontons ringsum
    ohnePlaetze: [/* zuletzt in Stufen die Außenseite des schrägen Pontons, dort zieht der Strom */ { x0: 230, y0: -900, x1: 1300, y1: 900 }, { x0: -1300, y0: -900, x1: -60, y1: 900 }, { x0: -60, y0: -900, x1: 230, y1: -182 }, { x0: 178, y0: -182, x1: 230, y1: -80 }, ...Array.from({ length: 15 }, (_, i) => ({ x0: -50 + i * 10, y0: -182, x1: -40 + i * 10, y1: -117 - i * 4.5 }))],
    pflaster: [[[-900, -260], [1200, -260], [1200, 900], [-900, 900]]], // Innenstadt und HafenCity: Straßen und Kais statt Wiese, Parks bleiben grün
    start: { x: -150, y: -400, psiDeg: 15 }, startAufgabe: { x: 128, y: -235, psiDeg: 72 },
    box: [70, -125], boxText: 'an den Schwimmstegen im City-Sporthafen', quay: [30, -145], quayText: 'innen am Außenponton',
    // Tidenhub bis 3,6 m und Strom bis 3 kn, zeitweise quer (ADAC Skipper, gelesen 2026-12-28); Richtung nach dem Lauf der Elbe
    tide: { hub: 3.6, strom: 2.5, flutNach: 95, still: [[-1100, 150], [-600, 95], [-400, 40], [-160, -82], [-49, -113], [97, -178], [141, -181], [172, -140], [200, -90], [280, -20], [280, 140], [1100, 140], [1100, 820], [-1100, 820]] },
    hinweis: 'Vor dir der Michel, an Steuerbord die Elbphilharmonie, am Ufer Rickmer Rickmers und Cap San Diego. Hinein geht es auf der Ostseite. Tide wählst du beim Start (Modell): Der Strom setzt kräftig quer zur Einfahrt. Beim freien Fahren kommen Containerschiffe, Hafenfähren und Schlepper vorbei. Tiefen sind Richtwerte.',
  },
  {
    id: 'wedel', name: 'Wedel (Hamburger Yachthafen)', land: 'DE', laden: () => import('./wedel.json'), dunst: 0.0005, flaggen: ELBE, naturufer: true, schutz: 260,
    // Die westlichen Gassen bleiben leer: sonst lägen schon bei normaler Belegung über 700 Nachbarboote im Bild, zu viel für ältere Rechner
    ohnePlaetze: [{ x0: -450, y0: -120, x1: -180, y1: 430 }],
    start: { x: -60, y: -430, psiDeg: 85 }, startAufgabe: { x: -35, y: -205, psiDeg: 90 },
    fairways: [{ line: [[-60, -430], [-35, -260], [-34, -138], [-40, -95]], w: 16, depth: 3 }],
    box: [-30, 10], boxText: 'in einer der langen Gassen', quay: [60, 171], quayText: 'außen am Quersteg',
    // Tidenhub gerundet, Strom geschätzt
    tide: { hub: 3.3, strom: 2.5, flutNach: 100, still: [[-480, -40], [-360, -75], [-250, -112], [-75, -146], [-40, -141], [130, -190], [330, -205], [440, -240], [790, -300], [800, -200], [1150, -230], [1322, -420], [1322, 885], [-1322, 885], [-1322, 800], [-640, 220]] },
    hinweis: 'Hinter der langen Mole liegt einer der größten Yachthäfen Nordeuropas. Tide wählst du beim Start (Modell, geschätzt): Vor beiden Einfahrten setzt der Strom quer. Große Schiffe im Fahrwasser fehlen. Tiefen sind Richtwerte.',
  },
  {
    id: 'glueckstadt', name: 'Glückstadt', land: 'DE', laden: () => import('./glueckstadt.json'), hausfarben: GLUECKSTADT_FARBEN, dunst: 0.0005, flaggen: ELBE, stadtkai: 60, naturufer: true,
    // Am Rethövel gegenüber der Häuserzeile: weißes Palais mit Dachreiter und gelbes Nachbarhaus nach dem Foto „Glückstadt Hafen“ (Wikimedia Commons, 2018, gesehen 2026-12-31);
    // welcher Umriss der Karte welches Haus ist, nach der Blickrichtung geschätzt, Höhen geschätzt
    einzelhaus: [{ x: 490, y: -299, halle: false, wand: '#eeece6', dach: '#a8452e', h: 11 }, { x: 576, y: -294, halle: false, wand: '#e9d49a', dach: '#a8452e', h: 6.5 }, { x: 575, y: -320, halle: false, wand: '#e9d49a', dach: '#a8452e', h: 6.5 }],
    // Stadtkirche: Lage aus OpenStreetMap, Turm 53 m hoch (komoot.com nach Wikipedia), Teilung geschätzt
    // Wasserturm (1891) auf der alten Bastion: Lage und Grundriss aus OpenStreetMap, Höhe und Teilung geschätzt
    wahrzeichen: [{ art: 'schaft', x: 602.7, y: 312.6, psiDeg: 0, r: 6.4, h: 34, farbe: '#96503c', fenster: 3, kopf: { r: 7.8, h: 9, farbe: '#8a4835' }, dach: { h: 6, farbe: '#4b5058' } }, { art: 'kirchturm', x: 922, y: 68, psiDeg: 0, b: 8, h: 30, helm: 23, dach: '#5f7d6e', wand: '#9a5540', laterne: true },
      { art: 'molenfeuer', x: -129, y: -245.2, psiDeg: 45, h: 9 }, { art: 'treppenturm', x: 498.5, y: -162.4, psiDeg: 0, r: 2, h: 14.5 } ],
    // Fähranleger im Norden
    ohnePlaetze: [{ x0: -700, y0: 500, x1: 0, y1: 900 }],
    start: { x: -420, y: -330, psiDeg: 5 }, startAufgabe: { x: 20, y: -275, psiDeg: 8 }, startQuay: { x: 345, y: -250, psiDeg: 12 },
    fairways: [{ line: [[-420, -330], [-230, -314], [-130, -312], [-40, -290], [60, -270], [180, -246], [265, -253], [345, -250], [440, -222], [500, -206], [580, -210]], w: 16, depth: 3 }],
    // Fußgängerbrücke hinter dem Sperrtor: Lage aus OpenStreetMap, Maße geschätzt; dargestellt als Klappbrücke, in Wirklichkeit wird sie eingezogen
    klapp: [{ name: 'Die Fußgängerbrücke', x: 307.7, y: -252.6, psi: 0, weite: 12, bahn: 2.6, hoch: 1.6, gesamt: 19 }],
    box: [195, -285], boxText: 'an den Stegen im Außenhafen', quay: [468, -203], quayText: 'im Binnenhafen vor der Häuserzeile',
    tide: { hub: 2.8, strom: 2, flutNach: 155, still: [[-172, -285], [-160, -338], [-60, -400], [250, -830], [980, -830], [980, 820], [-130, 820], [-60, 0], [-130, -180]] },
    hinweis: 'Durch den Außenhafen geht es am Sperrtor vorbei in den Binnenhafen mit seiner langen Häuserzeile. Tide wählst du beim Start (Modell, geschätzt): Vor den Molen setzt der Strom quer. Tiefen sind Richtwerte.',
  },
  {
    id: 'stade', schwimmstege: true, name: 'Stade', land: 'DE', laden: () => import('./stade.json'), hausfarben: STADE_FARBEN, fachwerk: 0.7, dunst: 0.0005, flaggen: ELBE, stadtkai: 60, naturufer: true, motorStart: true, windraeder: wind([[-1923, 3770], [-1882, 4035]]),
    // St. Cosmae (62 m, Wikipedia) und St. Wilhadi (Höhe geschätzt): Lage aus OpenStreetMap. Schiffertorsmühle: Grundriss aus OpenStreetMap, Höhe geschätzt
    // Holztretkran am Alten Hafen und Bockwindmühle auf der Insel: Lage und Grundriss aus OpenStreetMap, Höhen geschätzt.
    // Küstenmotorschiff „Greundiek“ (1950): 46,55 × 7,60 m (hamburg.de, gelesen 2026-12-29), Liegeplatz aus OpenStreetMap, Bauform vereinfacht, Farben geschätzt
    schiffe: [{ art: 'dampfer', form: 'frachtschiff', x: 14.3, y: -8.6, psiDeg: 104.4, l: 46.6, b: 7.6, farbe: '#2b3a44', schlot: '#c8a24a', flagge: 'DE' }],
    wahrzeichen: [{ art: 'tretkran', x: -151, y: -43.4, psiDeg: 115, b: 7.6, h: 12 }, { art: 'muehle', x: -483.7, y: -448.9, psiDeg: 220, b: 6.2, h: 13, farbe: '#6b5a47', bock: true }, { art: 'muehle', x: -804.6, y: 169, psiDeg: 220, b: 10, h: 17, farbe: '#8f4f3a' }, { art: 'kirchturm', x: -147, y: -189, psiDeg: 0, b: 9, h: 32, helm: 30, dach: '#5f8a78', wand: '#9a5540', laterne: true }, { art: 'kirchturm', x: -40, y: -339, psiDeg: 0, b: 10, h: 34, helm: 12, dach: '#5a5553', wand: '#93503c' }],
    // Liegeplatz der Greundiek
    ohnePlaetze: [{ x0: 0, y0: -38, x1: 25, y1: 20 }],
    // Großes Haus links voraus vom Startplatz: Die Karte nennt keine Nutzung, die Hallenregel zeigte es als grauen Kasten. Klinker und Höhe geschätzt
    einzelhaus: [{ x: 376, y: 194, halle: false, wand: '#a5553f', dach: '#4e4b4a', h: 6.5 }],
    start: { x: 415, y: 272, psiDeg: -153 }, startAufgabe: { x: 150, y: 143, psiDeg: -150 },
    fairways: [{ line: [[415, 272], [250, 195], [150, 143], [80, 95], [38, 65], [33, 0], [38, -80], [46, -135]], w: 16, depth: 2.5 }],
    box: [48, -60], boxText: 'am Schwimmsteg auf der Ostseite', quay: [0, 42], quayText: 'am Westkai vor der Altstadt',
    hinweis: 'Die Schwinge führt aus der Elbe bis vor die Altstadt. Dargestellt ist halbe Tide mit rund 2,5 m Wasser; bei Niedrigwasser fallen die Schwimmstege im echten Hafen trocken. Tiefen sind Richtwerte.',
  },
  {
    id: 'bremerhaven', schwimmstege: true, name: 'Bremerhaven (Neuer Hafen)', liegeplatz: { hafen: 'bremerhaven', name: 'Neuer Hafen' }, land: 'DE', laden: () => import('./bremerhaven.json'), dunst: 0.0005, flaggen: ELBE, geschosse: [4, 6], schiffe: BREMERHAVEN_SCHIFFE, seeschiffe: BREMERHAVEN_SEESCHIFFE, einzelhaus: [{ x: 291, y: 41, wand: '#8f4a38', dach: '#4a4d50', h: 12 }], wahrzeichen: BREMERHAVEN_BAUTEN, windraeder: wind([[3151, 187], [3163, 753], [-647, -3385], [3277, 1391], [-704, -3526], [3602, 443]]),
    // Am Steg vor dem U-Boot liegen im Modell keine Yachten: Er ist der Zugang zum Museumsschiff
    ohnePlaetze: [[162, -250], [167, -257], [172, -265], [177, -273], [182, -281], [187, -289], [191, -297], [196, -305]].map(([x, y]) => ({ x0: x - 5, y0: y - 6, x1: x + 9, y1: y + 6 })),
    // aus der Weser in den Vorhafen
    pflaster: [[[-440, 100], [-250, 180], [300, -300], [500, 100], [0, 900], [-420, 900]]], // Havenwelten und Kais am Neuen Hafen, Grenze grob geschätzt
    start: { x: -640, y: 10, psiDeg: 15 }, startAufgabe: { x: -262, y: 300, psiDeg: 100 },
    fairways: [{ line: [[-640, 10], [-500, 60], [-425, 78], [-385, 125], [-345, 185], [-317, 218]], w: 24, depth: 4 }, { line: [[-279, 257], [-258, 290], [-262, 340], [-290, 430]], w: 24, depth: 3.5 }],
    // Kammer rund 50 × 14 m (bremerhaven.de, gelesen 2026-12-28), Lage aus OpenStreetMap; Hub geschätzt für halbe Tide
    schleuse: { x: -296.55, y: 235.8, psi: (50.3 * Math.PI) / 180, l: 50, w: 14, breit: 15.5, hub: 1.9, tiefe: 3.4, bezug: 1.9,
      aus: { unten: [[-317, 218], [-345, 185], [-385, 125], [-425, 78], [-500, 60], [-640, 10]], oben: [[-279, 257], [-258, 290], [-262, 340], [-290, 430], [-330, 500]] } },
    box: [-330, 410], boxText: 'an den Stegen der Marina', quay: [-256, 432], quayText: 'an der Ostkaje',
    hinweis: 'Durch die Sportbootschleuse neben dem Simon-Loschen-Leuchtturm geht es in den Neuen Hafen, dort liegt das Schulschiff Deutschland. Dargestellt ist halbe Tide: In der Schleuse geht es rund zwei Meter hinauf. Welche Museumsschiffe wie aussehen, ist vereinfacht. Im echten Hafen war die Schleuse ab Oktober 2026 für eine Überholung gesperrt. Tiefen sind Richtwerte.',
  },
  {
    // Weser vor dem Containerterminal, Karte und Tiefen wie überall, Brücken, Kaje und Hallen aus seehafen.json. Schiffe wie in Bremerhaven, dieselben Plätze.
    // Tidenhub 3,8 m wie Bremerhaven (src/physics/tide.ts), Strom geschätzt; der Flutstrom setzt längs der Kaje stromauf
    id: 'stromkaje', name: 'Bremerhaven (Stromkaje)', liegeplatz: { hafen: 'bremerhaven', name: 'Stromkaje' }, land: 'DE', laden: () => import('./stromkaje.json'), dunst: 0.0005, flaggen: ELBE, seehafenVon: 'bremerhaven', nurFrei: true, eben: true,
    seeschiffe: STROMKAJE_SCHIFFE, pflaster: [[[40, 1000], [1160, -990], [1160, 1000]]],
    start: { x: 640, y: -480, psiDeg: 119.4 },
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    tide: { hub: 3.8, strom: 2.5, flutNach: 150.6, still: [] },
    hinweis: 'Knapp fünf Kilometer Kaje mit Containerbrücken am Stück. Festmachen kann man hier nicht: Bleib vom Kai und von den Liegeplätzen klar und halte dich am Rand des Fahrwassers. Wer Platz braucht, findet ihn westlich der grünen Tonnen, dort wird es aber schnell flach. Tiefen sind Richtwerte.',
  },
  {
    id: 'harriersand', name: 'Harriersand (Ankerplatz)', land: 'DE', laden: () => import('./harriersand.json'), dunst: 0.0005, flaggen: ELBE, naturufer: true,
    // Weserinsel gegenüber von Brake; die roten Tonnen begrenzen das Fahrwasser, zwischen ihnen und dem Strand liegen die Anker (Plätze erfunden)
    ohnePlaetze: [{ x0: -900, y0: -1000, x1: 900, y1: 1000 }],
    start: { x: -450, y: -430, psiDeg: 62 },
    fairways: [],
    box: [0, 0], boxText: '', quay: [0, 0], quayText: '',
    anker: { lieger: [[-145, 20], [-100, 125], [-45, 235], [-270, -345], [-310, -455]], platz: [-165, -90], r: 30, text: 'zwischen den roten Tonnen und dem Strand' },
    tide: { hub: 3.8, strom: 2, flutNach: 200, still: [[-430, -912], [-385, -455], [-340, -345], [-300, -90], [-270, 20], [-190, 125], [-110, 235], [190, 912], [824, 912], [824, -912]] },
    hinweis: 'Flussinsel in der Weser, gegenüber liegt der Hafen von Brake. Große Schiffe laufen dicht vorbei und machen Wellen, also gut einfahren. Tide wählst du beim Start (Modell, geschätzt): Der Strom setzt nur im Fahrwasser, am Ankerplatz fehlt er. Ob du genau hier ankern darfst, zeigt dir die Seekarte; Tiefen sind Richtwerte.',
  },
  {
    id: 'vegesack', name: 'Bremen-Vegesack', land: 'DE', laden: () => import('./vegesack.json'), hausfarben: ELBE_FARBEN, dunst: 0.0005, flaggen: ELBE, stadtkai: 60, naturufer: true,
    // Fähranleger und Ufer der Lesum bleiben frei, ebenso die Stege in Lemwerder: Dort setzt im Modell der Strom
    ohnePlaetze: [{ x0: 0, y0: -900, x1: 260, y1: -640 }, { x0: 560, y0: -900, x1: 1100, y1: -250 }, { x0: 280, y0: -420, x1: 560, y1: -215 }, { x0: 150, y0: -200, x1: 300, y1: -60 },
      // Liegeplätze von Seenotrettungskreuzer und Löschboot
      { x0: 484, y0: -80, x1: 516, y1: -46 }, { x0: 424, y0: -140, x1: 456, y1: -104 }, /* Traditionssegler */ { x0: 444, y0: -116, x1: 488, y1: -72 }],
    start: { x: -60, y: -225, psiDeg: 8 }, startAufgabe: { x: 262, y: -170, psiDeg: 8 },
    fairways: [{ line: [[-60, -225], [150, -190], [255, -172], [330, -164], [381, -143], [420, -100], [450, -75]], w: 16, depth: 3 }],
    // Werften in Lemwerder: gegenüber Abeking & Rasmussen (An der Fähre 2), weiter westlich Lürssen. Grundrisse aus OpenStreetMap, Höhen nach Fotos geschätzt
    pflaster: [[[-22, -644], [90, -561], [92, -504], [-9, -367], [-150, -471]]], // Werfthof von Abeking & Rasmussen
    // Seenotrettungskreuzer und Löschboot an ihren Plätzen laut OpenStreetMap, Bauform vereinfacht; Radarturm 40 m (OpenStreetMap)
    schiffe: [{ art: 'dampfer', form: 'schlepper', x: 499.3, y: -62.6, psiDeg: 49, l: 17.4, b: 4.1, farbe: '#f0f0ec', aufbau: '#f0f0ec', marke: '#d8402c', flagge: 'DE' },
      { art: 'dampfer', form: 'schlepper', x: 440.2, y: -122, psiDeg: 45, l: 19.6, b: 5.3, farbe: '#b8282c', flagge: 'DE' },
      // Museumshaven: Traditionssegler am Schwimmsteg nach dem Foto „Atlantic“ auf esys.org (gesehen 2026-12-31) – gelb-schwarzer Zweimaster „Atlantic“ und schwarzer Ketsch „Pax“;
      // Plätze am Steg, Maße und Farben geschätzt
      { art: 'segler', x: 455.8, y: -103.8, psiDeg: 45, l: 22, b: 5.4, farbe: '#c9a447', masten: 2, flagge: 'DE' }, { art: 'segler', x: 476, y: -84, psiDeg: 45, l: 17, b: 4.6, farbe: '#1f2326', masten: 2, flagge: 'DE' }],
    wahrzeichen: [
      // Alter Wasserturm: Lage und Grundriss aus OpenStreetMap, Höhe und Teilung geschätzt
      { art: 'schaft', x: -255.4, y: 550.5, psiDeg: 0, r: 4.4, h: 30, farbe: '#96503c', fenster: 3, kopf: { r: 5.3, h: 8, farbe: '#8a4835' }, dach: { h: 5, farbe: '#4b5058' } },
      { art: 'schaft', x: 430, y: -462, psiDeg: 0, r: 2.2, h: 40, farbe: '#c9c8c2', kopf: { r: 4, h: 6, farbe: '#aeb4b6' } },
      { art: 'werft', x: -20.2, y: -511.9, psiDeg: 36.4, teile: [
        { r: [-20.3, -162, 15.8, -101], h: 27, wand: '#eceeee', dach: '#c9cccb', schau: 'u+', streifen: { n: 5, breit: 3.6, unten: 4, oben: 21 } },
        { r: [-76, -101, 15.8, -41], h: 23, wand: '#e4e6e6', dach: '#c4c7c6', schau: 'u+', band: [6, 10], schrift: [{ text: 'ABEKING & RASMUSSEN', mitte: 25, z: 17.5, breit: 27, hoch: 2.2, farbe: '#4b555c' }] },
        { r: [-76, -3, -17, 87], h: 22, wand: '#e2e4e4', dach: '#bfc3c2' },
        { r: [-17, 21.6, 20, 101], h: 26, wand: '#eceeee', dach: '#c9cccb', schau: 'v-', tor: [6, 31, 22] },
        { r: [20, 21.6, 64.2, 101], h: 15, wand: '#e4e6e6', dach: '#b4b8b7' },
        { r: [64.2, 8, 85, 26], h: 11, wand: '#e9e9e4', dach: '#a9adac', schau: 'u+', streifen: { n: 7, breit: 1.8, unten: 2, oben: 9.6 } },
        { r: [64.2, 26, 85, 89], h: 13, wand: '#eceeee', dach: '#a9adac', schau: 'u+', streifen: { n: 9, breit: 2.6, unten: 1.6, oben: 11, bis: 52 }, schrift: [{ text: 'A&R', mitte: 58.5, z: 7, breit: 5, hoch: 3.4, farbe: '#c1272d' }] },
      ] },
      { art: 'werft', x: -673.6, y: -88.9, psiDeg: -125.1, teile: [
        { r: [-75.6, 7, 89, 66.3], h: 16, wand: '#e6dcb4', dach: '#dedfd8', giebel: 3, schau: 'u-', tor: [24, 36, 11] },
        { r: [0, -69.4, 101, 7], h: 15, wand: '#8f5f4b', dach: '#d3cfc4', giebel: 3 },
      ] },
    ],
    // Klappbrücke für Fußgänger: Lage aus OpenStreetMap, Maße geschätzt
    klapp: [{ name: 'Die Klappbrücke', x: 380.5, y: -142.7, psi: (44 * Math.PI) / 180, weite: 12, bahn: 2.8, hoch: 2.4, gesamt: 40 }],
    box: [443, -60], boxText: 'am Steg im Vegesacker Hafen', quay: [465, -26], quayText: 'am Ponton vor der Westkaje',
    // Tidenhub gerundet, Strom geschätzt
    tide: { hub: 3.8, strom: 2, flutNach: 125, still: [[262, -156], [268, -188], [400, -300], [900, -660], [900, 830], [-900, 830], [-900, 300], [-560, 245], [0, 0], [146, -113], [240, -128]] },
    hinweis: 'Hinter der Klappbrücke liegt einer der ältesten künstlichen Häfen Deutschlands, gegenüber mündet die Lesum. Weiter hinauf nach Bremen kommst du mit stehendem Mast nicht. Tide wählst du beim Start (Modell, geschätzt). Tiefen sind Richtwerte.',
  },
  {
    id: 'fedderwardersiel', schwimmstege: true, name: 'Fedderwardersiel', land: 'DE', laden: () => import('./fedderwardersiel.json'), dunst: 0.0005, flaggen: ELBE, naturufer: true, windraeder: wind([[-1706, -622], [-1314, -2048], [-1766, -1680], [-1571, -1903], [-1131, -2326], [-1980, -1872], [-1542, -2352], [-1786, -2194], [-1292, -2562], [-2102, -2138], [-3044, -1700], [-3231, -1519], [-3400, -1335]]),
    start: { x: 430, y: 330, psiDeg: 192 }, startAufgabe: { x: 80, y: 215, psiDeg: -128 },
    fairways: [{ line: [[430, 330], [250, 285], [140, 265], [80, 215], [20, 140], [-40, 80], [-85, 10]], w: 16, depth: 2.4 }],
    box: [-95, 45], boxText: 'an den kurzen Stegen auf der Westseite', quay: [-47, 25], quayText: 'an der Kaje der Kutter',
    hinweis: 'Kleiner Kutterhafen in Butjadingen, am Rand des Wattenmeers. Dargestellt ist halbe Tide; bei Niedrigwasser bleibt im echten Hafen kaum Wasser. Tiefen sind Richtwerte.',
  },
  {
    id: 'cuxhaven', name: 'Cuxhaven (Yachthafen)', land: 'DE', laden: () => import('./cuxhaven.json'), dunst: 0.0005, flaggen: ['DE', 'DE', 'DE', 'DE', 'NL'],
    // Hapag-Hallen: Turm 37 m (dewiki.de), Form vereinfacht.
    // Hamburger Leuchtturm (23 m), Radarturm (34 m), Wasserturm (48 m): Lage und Höhe aus OpenStreetMap, Bauformen vereinfacht. Kirchturm in Ritzebüttel 37 m (OpenStreetMap). Windsemaphor: Zeiger in rund 10 m (de.wikipedia.org), Gesamthöhe angenommen
    // Betriebsgebäude um den Radarturm; die Karte gibt ihm die Höhe des Turms
    // Feuerschiff „Elbe 1“ (Bürgermeister O'Swald II): Länge über alles geschätzt nach 49,00 m zwischen den Loten, Breite 9,50 m (museum-digital.de, gelesen 2026-12-29);
    // Platz an der Alten Liebe aus OpenStreetMap, längs des Anlegers, Aufbau vereinfacht
    schiffe: [{ art: 'dampfer', form: 'feuerschiff', x: 299.8, y: -197, psiDeg: 123.3, l: 54, b: 9.5, farbe: '#c22a30', masten: 3, schriftzug: 'ELBE 1', flagge: 'DE' }],
    einzelhaus: [{ x: 185, y: -61, wand: '#a79378', dach: '#5b5148', h: 10 }],
    wahrzeichen: [{ art: 'kirchturm', x: 359, y: -642, psiDeg: 0, b: 8, h: 29, helm: 8, dach: '#5a7a6c', wand: '#96503c' }, { art: 'leuchtturm', x: 87, y: -165, psiDeg: 0, b: 6.4, h: 23, rund: ['#b2865f', '#b2865f', '#b2865f'] }, { art: 'schaft', x: 186, y: -59, psiDeg: 0, r: 4.2, h: 34, farbe: '#a79378', kopf: { r: 6.2, h: 7, farbe: '#8f8270' } }, { art: 'semaphor', x: 188, y: -141, psiDeg: 40, h: 18 }, { art: 'schaft', x: -398.6, y: -1279.3, psiDeg: 0, r: 7.5, h: 48, farbe: '#96503c', kopf: { r: 9.2, h: 12, farbe: '#8a4a38' }, dach: { h: 7, farbe: '#5a7a6c' } }, { art: 'kirchturm', x: -1098, y: 136, psiDeg: -20, b: 8, h: 28, helm: 20, dach: '#5a7a6c', wand: '#9a4a38' }],
    // von der Elbe auf die Einfahrt neben der Seebäderbrücke
    start: { x: 330, y: 330, psiDeg: 228 },
    fairways: [{ line: [[330, 330], [150, 125], [75, 45], [20, 5], [-20, 20]], w: 34, depth: 3.5 }, { line: [[-20, 20], [-45, 70], [-150, 205]], w: 24, depth: 3 }, { line: [[75, 45], [20, 5], [5, -20], [-50, 5], [-45, 70]], w: 60, depth: 3, luecke: true }],
    startAufgabe: { x: 10, y: -20, psiDeg: 110 },
    box: [-80, 130], boxText: 'an einem der langen Stege', quay: [-60, 0], quayText: 'an der Südwestmauer', stadtkai: 135,
    // die Flut läuft die Elbe hinauf (geschätzt)
    tide: { hub: 3.0, strom: 2.5, flutNach: 145, still: [[52, 92], [120, 15], [250, -95], [345, -185], [430, -310], [500, -400], [984, -900], [1120, -1020], [1120, -2000], [-1400, -2000], [-1400, 420], [-700, 450], [-480, 450], [-400, 400], [-170, 390], [-120, 330]] },
    hinweis: 'Tide wählst du beim Start (Modell, geschätzt): Auf der Elbe läuft der Strom hier kräftig, dicht vor der Einfahrt setzt er quer. Beim freien Fahren kommen große Schiffe vorbei; die Fähre fehlt.',
  },
  {
    id: 'borkum', name: 'Borkum (Schutzhafen)', land: 'DE', laden: () => import('./borkum.json'), schutz: 220, dunst: 0.0005, flaggen: ['DE', 'DE', 'DE', 'NL', 'NL'], naturufer: true,
    // von Süden auf die Einfahrt des Schutzhafens
    start: { x: 180, y: -540, psiDeg: 100 },
    // Einfahrt zwischen Molenkopf und Land; Tiefen geschätzt
    fairways: [{ line: [[180, -540], [135, -270], [116, -185], [112, -60], [60, 60], [60, 160]], w: 34, depth: 3.5 }, { line: [[150, -310], [135, -270], [116, -185], [112, -100]], w: 60, depth: 3.5, luecke: true }],
    startAufgabe: { x: 90, y: -20, psiDeg: 115 },
    box: [-50, 100], boxText: 'an einem der Stege am Westufer', quay: [282, 130], quayText: 'an der Ostmauer', stadtkai: 60,
    // Flutstrom in der Fischerbalje nach Osten (geschätzt)
    tide: { hub: 2.4, strom: 1.5, flutNach: 100, still: [[90, -140], [60, -240], [0, -285], [-320, -310], [-480, -405], [-530, -410], [-893, -470], [-893, 900], [700, 900], [700, 250], [640, 170], [460, 60], [290, -60], [150, -218]] },
    hinweis: 'Tide wählst du beim Start (Modell, geschätzt): Vor der Einfahrt setzt der Strom quer, im Hafen steht das Wasser. Die Fähren am Anleger im Osten fehlen.',
  },
  {
    id: 'helgoland', name: 'Helgoland (Südhafen)', land: 'DE', laden: () => import('./helgoland.json'), dunst: 0.0005, flaggen: ['DE', 'DE', 'DE', 'NL', 'NL'], eben: true,
    // Auf dem Oberland St. Nicolai (Turm 22 m), im Nordosten der Abgasturm des Heizkraftwerks (85 m): Lage und Höhen aus OpenStreetMap, Bauform vereinfacht
    // von Südosten auf die Lücke zwischen Ost- und Südmole
    start: { x: 640, y: -475, psiDeg: 170 },
    // durch den Vorhafen in den Südhafen; Tiefen in der Lücke geschätzt, das 50-m-Raster verwischt sie mit der Mole
    fairways: [{ line: [[640, -475], [430, -430], [330, -405], [255, -330], [190, -150], [163, -3], [125, 70], [60, 105]], w: 60, depth: 4 }],
    startAufgabe: { x: 150, y: 30, psiDeg: 125 },
    box: [10, 165], boxText: 'an den Schwimmstegen im Südhafen', quay: [130, 140], quayText: 'an der Nordostmauer', stadtkai: 135,
    // Flutstrom in der Deutschen Bucht nach Südosten (geschätzt)
    tide: { hub: 2.4, strom: 1.3, flutNach: 120, still: [[230, 95], [375, 0], [430, -280], [390, -360], [355, -500], [160, -640], [-180, -590], [-280, -300], [-400, 240], [-749, 260], [-749, 1300], [-330, 1180], [-240, 1085], [-145, 1035], [-125, 975], [-140, 900], [-20, 480], [-180, 370]] },
    // Steilküste nach OpenStreetMap; Höhen nach veröffentlichten Angaben: Westkante fast 60 m, Ostkante 35 m, Leuchtturm 35 m, Lange Anna 47 m
    wahrzeichen: [{ art: 'kirchturm', x: -583.4, y: 848.9, psiDeg: 0, b: 5, h: 16, helm: 6, dach: '#4b5058', wand: '#8a5a45' }, { art: 'schaft', x: -487.5, y: 1015.6, psiDeg: 0, r: 3, h: 85, farbe: '#b9b8b2' }, { art: 'felsen', x: -729.9, y: 730.7, psiDeg: 0, west: 58, ost: 35, turm: 35, nadeln: [{ x: -1550, y: 1431, r: 8, h: 47 }], pts: [[-665, 508], [-730, 533], [-735, 541], [-725, 561], [-742, 584], [-771, 598], [-785, 634], [-775, 653], [-805, 676], [-806, 690], [-839, 731], [-836, 748], [-848, 759], [-827, 777], [-837, 802], [-861, 826], [-920, 815], [-904, 832], [-906, 865], [-948, 874], [-929, 910], [-974, 937], [-1018, 1006], [-1026, 1031], [-1012, 1053], [-1023, 1083], [-1068, 1116], [-1091, 1114], [-1116, 1135], [-1128, 1129], [-1112, 1157], [-1133, 1181], [-1155, 1181], [-1167, 1194], [-1199, 1179], [-1235, 1208], [-1278, 1178], [-1259, 1195], [-1264, 1210], [-1291, 1209], [-1301, 1196], [-1310, 1201], [-1288, 1233], [-1293, 1248], [-1348, 1267], [-1369, 1265], [-1378, 1276], [-1371, 1294], [-1348, 1309], [-1366, 1345], [-1381, 1348], [-1370, 1372], [-1374, 1383], [-1399, 1390], [-1407, 1415], [-1422, 1427], [-1480, 1426], [-1474, 1454], [-1455, 1443], [-1366, 1437], [-1331, 1400], [-1297, 1409], [-1256, 1402], [-1229, 1424], [-1208, 1411], [-1186, 1410], [-1140, 1365], [-1096, 1357], [-1085, 1314], [-1055, 1288], [-1024, 1297], [-1005, 1293], [-976, 1244], [-959, 1253], [-913, 1196], [-873, 1201], [-816, 1171], [-766, 1160], [-701, 1118], [-687, 1097], [-647, 1085], [-559, 1004], [-440, 952], [-388, 911], [-396, 839], [-467, 569], [-555, 555], [-601, 571], [-658, 514]] }],
    hinweis: 'Tide wählst du beim Start (Modell, geschätzt). In der Saison liegt man hier in großen Päckchen; die fehlen. Rund um die Insel stehen Klippen und Molenreste knapp unter Wasser, bleib in der Einfahrt mittig.',
  },
];

const daten = new Map<string, PlanData>();
export const PLANS: PlanConfig[] = EINTRAEGE.map((e) => Object.defineProperty({ ...e, verkehr: VERKEHR[e.id === 'flensburg-museum' ? 'flensburg' : e.id] }, 'data', {
  enumerable: true,
  get: () => { const d = daten.get(e.id); if (!d) throw new Error(`Hafenplan ${e.id} ist noch nicht geladen`); return d; },
}) as PlanConfig);
/** Übungshafen (kein Plan nötig) oder schon geladen */
/** erfundene Häfen, die ohne Plan auskommen */
export const ERFUNDEN: [string, string][] = [['uebung', 'Fördeby (Übungshafen)'], ['schleuse', 'Fördeby – Schleuse']];
/** Kennungen früherer Einträge, damit alte Links weiter führen */
export const FRUEHER: Record<string, string> = { wackerballig: 'gelting' };
export const planDa = (id: string) => daten.has(id) || !PLANS.some((p) => p.id === id);
/** Hafenplan holen, gemessene Häuser gleich mit anfordern; beides nur einmal */
/** Hafen wählbar? Häfen hinter einem Schalter erst, wenn er an ist */
export const sichtbar = (id: string) => { const p = PLANS.find((q) => q.id === id); return !p?.schalter || an(p.schalter); };
export async function ladePlan(id: string): Promise<void> {
  const p = PLANS.find((q) => q.id === id);
  if (!p || daten.has(id)) return;
  void p.gemessen?.().catch(() => {}); // fehlen sie, baut harborView Häuser aus den Umrissen
  daten.set(id, (await p.laden()).default as PlanData);
}
/** für die Selbsttests */
export const ladeAllePlaene = () => Promise.all(PLANS.map((p) => ladePlan(p.id)));
