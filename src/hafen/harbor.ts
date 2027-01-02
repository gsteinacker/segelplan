import { pointIn } from './kai';
import { punktIn } from '../model/umriss';
import type { TidePlan } from './tide';
import type { Kammer } from './schleuse';
import type { OrtLage } from './foerdeby';
import type { BrueckenPlan } from './klappbruecke';
import type { StauPlan } from './brueckenstau';
import type { Land } from '../view/flagge';
import type { Fahrweg } from './verkehr';
import type { Kennung } from '../model/kennung';
import { felsInsel, felsKante, type Fels } from './fels';
import type { BoatPreset } from '../model/types';
import { findBoat } from '../model/boats';
import type { ManeuverState, Obstacle } from '../physics/maneuver';
import { initialState } from '../physics/maneuver';
import type { Shelter } from '../physics/shelter';

// Hafenbecken (Weltkoordinaten in m: x Osten, y Norden). Kaimauer im Norden, Molen an den Seiten,
// Einfahrt im Süden. Am Steg liegen Boxen zwischen Dalben, am Kai eine Lücke zwischen zwei Booten,
// im Westen am Kai ein Boot, an das man sich ins Päckchen legt, im Osten des Beckens Mooringbojen.
// Die Maße der Liegeplätze richten sich nach dem eigenen Boot.

export const QUAY_Y = 30;
export const STEG_X = -20;   // Westkante des Stegs
export const ENTRANCE_Y = -60;
/** Südmole mit der Einfahrt: Kanten (y), Öffnung und Enden (x) – für den Seegang davor */
export const UEBUNG_MOLE = { aussen: ENTRANCE_Y - 8, innen: ENTRANCE_Y, einfahrt: [-14, 14] as [number, number], enden: [-75, 75] as [number, number] };
/** Molenfeuer des Übungshafens (erfunden): beim Einlaufen rot an Backbord, grün an Steuerbord (IALA-Region A). Unterbrochenes
 *  Feuer, weil man es länger sieht als einen Blitz; verschiedene Gruppen, damit Rot und Grün auch ohne Farbe zu trennen sind */
export const UEBUNG_FEUER: Feuer[] = [
  { x: UEBUNG_MOLE.einfahrt[0] - 2, y: ENTRANCE_Y - 4, z: 6, farbe: 'R', name: 'Molenfeuer West', kennung: { char: 'Oc', period: 4 } },
  { x: UEBUNG_MOLE.einfahrt[1] + 2, y: ENTRANCE_Y - 4, z: 6, farbe: 'G', name: 'Molenfeuer Ost', kennung: { char: 'Oc', group: 2, period: 6 } },
];
/** Dalben zum Wenden an der Leine (Übungshafen) */
export const TURN_PILE = { x: -38, y: -32 };
/** Mitte des Muring-Liegeplatzes am Kai (Übungshafen) */
export const MED_X = -9;

/** Tiefenraster: Zellen ab (x0,y0), Kantenlänge cell, Werte in m (zeilenweise von Süd nach Nord) */
export interface DepthGrid { x0: number; y0: number; cell: number; nx: number; ny: number; m: Float32Array; harbourDepth: number; source: string }

/** Tiefen draußen aus Danmarks Dybdemodel statt EMODnet (`ddm` in scripts/import-harbors.ts); seine Quellenangabe ist Pflicht */
export const ausDybdemodel = (g?: DepthGrid) => !!g?.source.startsWith('Danmarks Dybdemodel');
/** Tiefen draußen aus den Bodenhöhen von Rijkswaterstaat (`rws` in scripts/import-harbors.ts) */
export const ausRws = (g?: DepthGrid) => !!g?.source.startsWith('Rijkswaterstaat');

/** Wassertiefe an einem Punkt (bilinear zwischen den Zellmitten), außerhalb des Rasters der Randwert */
export function depthAt(g: DepthGrid, x: number, y: number): number {
  const fx = (x - g.x0) / g.cell - 0.5, fy = (y - g.y0) / g.cell - 0.5;
  const i0 = Math.max(0, Math.min(g.nx - 1, Math.floor(fx))), j0 = Math.max(0, Math.min(g.ny - 1, Math.floor(fy)));
  const i1 = Math.min(g.nx - 1, i0 + 1), j1 = Math.min(g.ny - 1, j0 + 1);
  const tx = Math.max(0, Math.min(1, fx - i0)), ty = Math.max(0, Math.min(1, fy - j0));
  const a = g.m[j0 * g.nx + i0], b = g.m[j0 * g.nx + i1], c = g.m[j1 * g.nx + i0], d = g.m[j1 * g.nx + i1];
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
}

export interface Neighbor {
  boat: BoatPreset; x: number; y: number; psi: number;
  /** erfunden: Flagge am Heck, Name und Heimathafen am Spiegel */
  flagge?: Land; name?: [string, string];
  /** Ankerlieger: Ort des Ankers und ausgesteckte Kette (m); das Boot liegt davon in Windrichtung (`schwojen`) */
  anker?: { x: number; y: number; kette: number };
  /** liegt mit dem Heck zum Steg, der Bug hängt an einer Muringleine */
  muring?: true;
  /** ein Boot, das der Skipper im Vorbeifahren erkennt (src/hafen/bekannte.ts) */
  bekannt?: true;
}
/** Windrad: Standort (m), Nabenhöhe und Rotordurchmesser (m) */
export interface Windrad { x: number; y: number; nabe: number; rotor: number }
/** Großes Schiff fest am Kai (Mitte x, Nord y, Bug nach psiDeg mathematisch wie bei den Booten): alter Segler mit 1 bis 3 Masten oder Fähre; Länge l, Breite b */
export interface Schiff {
  art: 'segler' | 'faehre' | 'dampfer' | 'rahsegler' | 'frachter'; x: number; y: number; psiDeg: number; l: number; b: number; farbe: string; masten?: 1 | 2 | 3; schlot?: string;
  /** eigene Bauform (src/view/schiffsformen.ts); `art` bestimmt dann nur Umriss und Windschatten: plattboden mit segler, feuerschiff und schlepper mit dampfer, katamaran mit faehre */
  form?: 'feuerschiff' | 'schlepper' | 'plattboden' | 'katamaran' | /* src/view/verkehrsformen.ts: */ 'frachtschiff' | 'binnenschiff' | 'kutter' | 'seenotretter' | 'polizeiboot' | 'ausflug' | /* src/view/schiffsformen.ts: */ 'uboot' | 'haffkahn';
  /** Aufschrift am Rumpf des Feuerschiffs mit drei Masten, sonst „ELBE 3“ */
  schriftzug?: string;
  /** Farben: Deckshaus und Zeichen am Schornstein (Schlepper), Mast (Fähre, Schlepper) oder Segeltuch (Plattboden), Ringe am Schornstein von oben (Fähre) */
  aufbau?: string; marke?: string; mast?: string; ringe?: string[];
  /** Walfänger: Kanone auf dem Bug und Laufsteg dorthin */
  harpune?: true;
  /** Frachtschiff: Container an Deck; Kutter: Bäume ausgeklappt, er fischt */
  kisten?: true; fang?: true;
  /** Flagge am Heck, ohne Angabe Dänemark */
  flagge?: 'DK' | 'DE' | 'NL' | 'HR';
  /** fährt beim freien Fahren selbst im Verkehr mit (Harbor.ausgelaufen); dann ist der Platz am Kai leer */
  faehrt?: true;
}
/** Wahrzeichen, vereinfacht gezeichnet: Amphitheater (Achsen und Höhe in m), Werftkran, Glockenturm und viereckiger Leuchtturm (Breite, Höhe), rundes Stadttor (Durchmesser, Höhe der Spitze), Schwimmdock, Felsen mit Steilküste (Umriss in Weltkoordinaten, Höhe der West- und der Ostkante; auf ihm bei x, y ein Turm, daneben frei stehende Nadeln); psi: lange Achse bzw. Ausleger */
interface Beltbruecke { x: number; y: number; psiDeg: 0; von: [number, number]; bis: [number, number]; h: number; pfeiler: number[]; turm: number; b: number }
/** Halle einer Werft: Rechteck [u0, v0, u1, v1] im Rahmen der Werft, Höhe h. `giebel`: so viele Schiffe mit flachem Giebeldach, Firste längs u.
 *  Alles Weitere sitzt auf der Seite `schau` (Maße in m ab ihrer linken Ecke): Fensterstreifen, Tor [von, bis, Höhe], Band [unten, oben], Schriftzüge */
export interface Werftteil {
  r: [number, number, number, number]; h: number; wand: string; dach: string; giebel?: number; schau?: 'u+' | 'u-' | 'v+' | 'v-';
  streifen?: { n: number; breit: number; unten: number; oben: number; /** nur bis hierher (m), sonst die ganze Seite */ bis?: number }; tor?: [number, number, number]; band?: [number, number];
  schrift?: { text: string; mitte: number; z: number; breit: number; hoch: number; farbe: string; /** eigene Tafel statt der Wandfarbe */ grund?: string }[];
  /** Farbfelder auf der Schauseite: von, bis, unten, oben, Farbe */ felder?: [number, number, number, number, string][];
  /** kleine Fenster auf der Schauseite: erstes, Abstand, Anzahl, Unterkante */ fenster?: [number, number, number, number][];
  /** so viele weiße Lichtkuppeln in Reihe auf dem flachen Dach */ kuppeln?: number;
}
export type Wahrzeichen = { art: 'arena'; x: number; y: number; psiDeg: number; l: number; b: number; h: number } | { art: 'kran'; x: number; y: number; psiDeg: number; h: number }
  | { art: 'bake'; x: number; y: number; psiDeg: number }
  /** Windmühle: b = Durchmesser unten, h = Höhe bis zur Haube; psiDeg: wohin die Flügel schauen */
  | { art: 'muehle'; x: number; y: number; psiDeg: number; b: number; h: number; farbe: string; /** Bockwindmühle: Bretterkasten auf einem Bock */ bock?: true }
  /** Hölzerner Hafenkran mit Tretrad im runden Haus: Durchmesser, Höhe der Auslegerspitze; psiDeg: wohin der Ausleger zeigt */
  | { art: 'tretkran'; x: number; y: number; psiDeg: number; b: number; h: number }
  /** Stadttor aus Backstein: Treppengiebel auf beiden Schauseiten (Länge l längs psiDeg), Durchfahrt quer (Tiefe b), Höhe h der Giebelspitze */
  /** Kompagnietor (Flensburg): breites Backsteinhaus mit Ziegeldach, Zwerchgiebel über der Durchfahrt; Länge l längs psiDeg, Tiefe b, First h */
  | { art: 'kompagnietor'; x: number; y: number; psiDeg: number; l: number; b: number; h: number }
  /** Achteckiger Treppenturm mit zweifach geschweifter Haube (Wiebke-Kruse-Turm): Umkreis r, Mauerhöhe h */
  | { art: 'treppenturm'; x: number; y: number; psiDeg: number; r: number; h: number }
  /** Leitstand des Naviducts: Betonblock (Länge l längs psiDeg, Tiefe b, um x, y), daneben auf rundem Fuß der Glaskranz mit Radius r, Höhe h */
  | { art: 'leitstand'; x: number; y: number; psiDeg: number; l: number; b: number; r: number; h: number }
  /** Kleines weißes Molenfeuer auf gemauertem Sockel (Glückstadt): h bis zur Dachspitze */
  | { art: 'molenfeuer'; x: number; y: number; psiDeg: number; h: number }
  | { art: 'torhaus'; x: number; y: number; psiDeg: number; l: number; b: number; h: number; wand: string; dach: string }
  /** Schloss aus Backsteinflügeln (Umrisse um x, y) mit roten Satteldächern und rundem Eckturm; Höhe h bis zum First etwa, geschätzt */
  | { art: 'schloss'; x: number; y: number; psiDeg: 0; h: number; fluegel: [number, number][][]; turm: { x: number; y: number; r: number; h: number } }
  /** Kirchturm: quadratischer Schaft (Breite b, Höhe h), darauf Pyramidenhelm oder Haube mit Laterne (Höhe helm); Maße geschätzt */
  | { art: 'kirchturm'; x: number; y: number; psiDeg: number; b: number; h: number; helm: number; dach: string; wand: string; laterne?: true; /** Satteldach (First in Richtung psiDeg, Höhe helm) zwischen Treppengiebeln statt Pyramidenhelm */ giebel?: true; /** Erkertürmchen mit Spitzen an den vier Ecken (Stadttor) */ ecken?: true }
  /** Runder Turm (Radarturm, Wasserturm, Schornstein): Radius r, Höhe h, wahlweise breiterer Kopf aus den obersten Metern und Kegeldach; Form vereinfacht */
  | { art: 'schaft'; x: number; y: number; psiDeg: 0; r: number; h: number; farbe: string; kopf?: { r: number; h: number; farbe: string }; dach?: { h: number; farbe: string }; /** Reihen kleiner Fenster (Wohn- und Wehrturm) */ fenster?: number; /** Radius oben: Der Schaft weitet sich wie ein Trompetentrichter */ trichter?: number }
  /** Windsemaphor (Cuxhaven): Gittermast mit waagerechten Armen zu beiden Seiten; Höhe und Zahl der Arme geschätzt */
  | { art: 'semaphor'; x: number; y: number; psiDeg: number; h: number }
  /** Kirche in Segelform (St. Thomas, Hörnum): drei weiße Baukörper mit schrägen Dächern; Maße geschätzt */
  | { art: 'segelkirche'; x: number; y: number; psiDeg: number; h: number }
  /** Achteckige Kirche (Nyord): Umkreis r, Wandhöhe h, Zeltdach mit achteckiger Laterne; Höhen geschätzt */
  | { art: 'achteck'; x: number; y: number; psiDeg: number; r: number; h: number; wand: string; dach: string }
  /** Gitterturm aus Gusseisen (Molenfeuer Stavoren, Lemmer): sechs Beine auf dem Fußdurchmesser b, Galerie und Laterne, h bis zur Spitze; farben von unten nach oben; Verstrebung vereinfacht */
  | { art: 'gitterturm'; x: number; y: number; psiDeg: number; b: number; h: number; farben: string[]; laterne: string; /** Feuerhöhe über dem Wasser in m */ licht?: number }
  /** Achteckige Vierungskuppel mit offener Laterne (Koepelkerk in Hoorn): Umkreis r, h bis zum Ansatz der Kuppel; Maße geschätzt */
  | { art: 'kuppel'; x: number; y: number; psiDeg: number; r: number; h: number; wand: string; dach: string }
  /** stumpfer gotischer Turm aus Backstein ohne Helm (Zierikzee) */
  /** gotische Kirche: Schiffe als Rechtecke [u0, v0, u1, v1] (m, vor der Drehung um psiDeg), Satteldach längs; h: Traufhöhe */
  | { art: 'kirche'; x: number; y: number; psiDeg: number; h: number; schiffe: [number, number, number, number][]; wand: string; dach: string; /** Mittelmeer: flaches Ziegeldach, glatter Putz, kleine hohe Fenster, Portal; keine Strebepfeiler */ sued?: true }
  /** Festung (Kastell in Pula): Mauerring auf dem Umriss pts (um x, y), h über dem Boden in der Mitte; Höhe geschätzt */
  | { art: 'festung'; x: number; y: number; psiDeg: number; h: number; pts: [number, number][] }
  /** Burg: Ringmauer mit Zinnen und Tor (nach Süden) um einen offenen Hof, vieleckiger Hauptturm mit vorkragendem Zinnenkranz; Umrisse um x, y */
  | { art: 'burg'; x: number; y: number; psiDeg: 0; h: number; pts: [number, number][]; hof: [number, number][]; turm: { pts: [number, number][]; h: number } }
  /** Stadtmauer in Weltkoordinaten: geschlossener Zug [x, y, Höhe über dem Gelände], Dicke, dazu Türme und Festungen nach ihrem Grundriss; kranz: die obersten Meter kragen vor */
  | { art: 'stadtmauer'; x: number; y: number; psiDeg: 0; dick: number; zug: [number, number, number][]; tuerme: { pts: [number, number][]; h: number; kranz?: true }[] }
  /** Südfront des Diokletianpalasts zum Hafen: Mauer der Länge l und Höhe h (Mitte, psiDeg längs), oben eine Reihe Bogenfenster zwischen Halbsäulen, die meisten vermauert, an den Enden Türme; Höhe und Teilung geschätzt */
  | { art: 'palastfront'; x: number; y: number; psiDeg: number; l: number; h: number }
  /** Römischer Tempel auf Sockel: Länge l, Breite b, Höhe h bis zum First, vier Säulen vor der Front (nach +x) */
  | { art: 'tempel'; x: number; y: number; psiDeg: number; l: number; b: number; h: number }
  /** hoher achteckiger Turm mit Umgängen, durchbrochener Laterne und Zwiebelhaube (Lange Jan) */
  | { art: 'achteckturm'; x: number; y: number; psiDeg: number; r: number; h: number; wand: string; dach: string }
  /** Abgetrepptes Hochhaus auf flachem Sockelbau (Hotel Alsik): Sockel als Umriss pts bis zur Höhe h, Stufen als [x0, y0, x1, y1, Höhe], alles im Rahmen psiDeg um x, y;
   *  band: Glasgeschoss von … bis. Höhe aus OpenStreetMap, Stufen nach Foto geschätzt */
  | { art: 'badehotel'; x: number; y: number; psiDeg: number }
  /** Holzhäuser mit n Giebeln zum Wasser: linke Ecke der Front, Länge l, Tiefe t, Traufe h; terrasse: weißes Erdgeschoss, das obere Haus so weit (m) zurückgesetzt; turm: Ausguck */
  | { art: 'giebelreihe'; x: number; y: number; psiDeg: number; l: number; t: number; n: number; h: number; wand: string; dach?: string; steil?: number; terrasse?: number; turm?: { x: number; b: number; h: number } }
  /** Quadratischer Turm mit Fensterkranz */
  | { art: 'eisturm'; x: number; y: number; psiDeg: number; b: number; h: number }
  /** Weiße Dorfkirche mit Treppengiebeln und Dachreiter: Mitte des Schiffs, Länge, Breite, Traufe, Chor (schließt bei −x an); helm 0: ohne Dachreiter */
  | { art: 'treppenkirche'; x: number; y: number; psiDeg: number; l: number; b: number; h: number; helm: number; chor: { l: number; b: number; /** Traufe, wenn dort statt des Chors ein Turm steht */ h?: number } }
  | { art: 'stufenturm'; x: number; y: number; psiDeg: number; h: number; pts: [number, number][]; stufen: [number, number, number, number, number][]; band: [number, number] }
  /** Elbphilharmonie: gemauerter Speicher auf dem Umriss pts (Weltkoordinaten) bis h1, darüber zurückgesetzte Fuge und Glasbau mit Wellendach bis h; x, y: Mitte */
  /** Speicherstadt: Häuser einer Zeile als [u0, u1, Südwand, Nordwand links, Nordwand rechts, Traufe, First, brauner statt grüner Kupfer]; u, v: Achsen des Hafenplans, um psiDeg gedreht */
  | { art: 'speicher'; x: number; y: number; psiDeg: number; haeuser: [number, number, number, number, number, number, number, true?][] }
  /** Wasserschloss in der Speicherstadt: Form steht in src/view/speicherstadt.ts */
  | { art: 'wasserschloss'; x: number; y: number; psiDeg: number }
  /** Atlantic Hotel Sail City, Bremerhaven: Form steht in src/view/bremerhaven.ts */
  | { art: 'segelturm'; x: number; y: number; psiDeg: 0 }
  /** Klimahaus Bremerhaven: Glashülle auf dem Umriss pts (m im Hafenplan), h hoch */
  | { art: 'klimahaus'; x: number; y: number; psiDeg: 0; h: number; pts: [number, number][] }
  /** Columbus-Center, Bremerhaven: Sockel bis h auf dem Umriss pts, darauf Hochhausteile [Höhe, Umriss] und Dachaufbauten [x, y, Höhe, von], alles in m im Hafenplan */
  | { art: 'columbus'; x: number; y: number; psiDeg: 0; h: number; pts: [number, number][]; tuerme: [number, [number, number][]][]; aufbau: [number, number, number, number][] }
  | { art: 'elbphilharmonie'; x: number; y: number; psiDeg: 0; h1: number; h: number; pts: [number, number][] }
  /** Werfthallen (src/view/werft.ts), Teile im Rahmen psiDeg um x, y */
  | { art: 'werft'; x: number; y: number; psiDeg: number; teile: Werftteil[] }
  | { art: 'stumpf'; x: number; y: number; psiDeg: number; b: number; h: number }
  | { art: 'turm'; x: number; y: number; psiDeg: number; b: number; h: number; /** Haube statt Pyramide */ zwiebel?: true; /** Farbe des Helms, sonst Stein */ dach?: string } | { art: 'wehrturm'; x: number; y: number; psiDeg: number; b: number; h: number; ecken: number; /** spitzer Helm darauf (Höhe in m), Farben von Dach und Mauer */ helm?: { h: number; dach: string; wand: string } } | { art: 'glockenturm'; x: number; y: number; psiDeg: number; b: number; h: number } | { art: 'leuchtturm'; x: number; y: number; psiDeg: number; b: number; h: number; /** runder Turm mit waagerechten Farbbändern, von unten; fehlt: viereckig aus Backstein (Brandaris) */ rund?: string[]; /** Farbe von Galerie und Dach (nur `rund`) */ laterne?: string }
  | { art: 'stadttor'; x: number; y: number; psiDeg: number; b: number; h: number }
  /** Schwimmdock; kraene: Kräne auf den Seitenkästen [Ort längs, Seite, Farbe], dalbe: runder Betondalben [u, v, Radius] im Rahmen des Docks */
  | { art: 'dock'; x: number; y: number; psiDeg: number; l: number; b: number; h: number; farbe?: string; boden?: string; kraene?: [number, 1 | -1, string][]; dalbe?: [number, number, number] }
  /** Brücken als Kulisse, in Weltkoordinaten von … bis: Durchfahrtshöhe h, Pfeiler in m ab `von`. Fachwerk: Kasten auf Strompfeilern, über ihnen höher (Kleiner Belt, 1935);
   *  Hängebrücke: zwei Pylone der Höhe turm, Tragseile und Hänger (Kleiner Belt, 1970) */
  | ({ art: 'fachwerkbruecke' } & Beltbruecke) | ({ art: 'haengebruecke' } & Beltbruecke)
  | { art: 'felsen'; x: number; y: number; psiDeg: 0; pts: [number, number][]; west: number; ost: number; turm: number; nadeln: { x: number; y: number; r: number; h: number }[] };
/** Geländehöhe über der Landfläche in m (nur Bild) */
export interface HoehenGrid { x0: number; y0: number; cell: number; nx: number; ny: number; m: Float32Array }
export function hoeheAt(g: HoehenGrid | undefined, x: number, y: number): number {
  if (!g) return 0;
  const fx = Math.max(0, Math.min(g.nx - 1.001, (x - g.x0) / g.cell)), fy = Math.max(0, Math.min(g.ny - 1.001, (y - g.y0) / g.cell));
  const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * g.nx + i;
  return (g.m[k] * (1 - u) + g.m[k + 1] * u) * (1 - v) + (g.m[k + g.nx] * (1 - u) + g.m[k + g.nx + 1] * u) * v;
}
export interface Pile { x: number; y: number }
/** Festpunkt zum Belegen einer Leine; z = Höhe über Wasser */
/** Pfähle an der Promenade: alle 3 m, 0,25 m hinter der Kante, Land rechts der Linie (Abstand nach Foto geschätzt) */
export function promenadenPfaehle(linien: [number, number][][]): [number, number][] {
  return linien.flatMap((line) => {
    const aus: [number, number][] = []; let s = 1.5;
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, ay] = line[i], [bx, by] = line[i + 1], l = Math.hypot(bx - ax, by - ay), c = (bx - ax) / l, q = (by - ay) / l;
      for (; s <= l; s += 3) aus.push([ax + c * s + q * 0.25, ay + q * s - c * 0.25]);
      s -= l;
    }
    return aus;
  });
}
/** steht fest (Kaimauer, Land, Dalbe) und sinkt im Bild mit dem Wasserstand; Klampen, Bojen und niedrige Poller auf Schwimmstegen gehen mit dem Wasser */
export const amFesten = (pt: ShorePoint) => pt.kind === 'dalbe' || (pt.kind === 'poller' && pt.z >= 1.2);
export interface ShorePoint { x: number; y: number; z: number; kind: 'poller' | 'klampe' | 'dalbe' | 'boje' | 'buegel' | 'anker' | 'muring' | 'haken'; /** Poller, den die Promenade zeichnet */ pfahl?: true; /** steht am bebauten Stadtkai: Dort ist gepflastert */ kai?: true; /** Klampe auf einem Nachbarboot (Päckchen) */ boot?: true; /** Klampe: Richtung längs zur Kante (rad) */ dir?: number }

/** Leinen am eigenen Boot (siehe crew.ts) */
export type LineId = 'vor-bb' | 'vor-stb' | 'mittel-bb' | 'mittel-stb' | 'achter-bb' | 'achter-stb' | 'vorspring' | 'achterspring' | 'vorspring2' | 'achterspring2' | 'bucht' | 'bucht2' | 'buchtvorn' | 'buchtvorn2' | 'anker' | 'heckanker' | 'muring';

export type TaskId = 'laengsseits' | 'box' | 'paeckchen' | 'boje' | 'ablegen' | 'ankern' | 'ankerauf' | 'mob' | 'quer' | 'traube' | 'fels' | 'frei';

export interface Buoy { x: number; y: number; free: boolean }

export interface Task {
  id: TaskId;
  title: string;
  text: string;
  start: ManeuverState;
  /** Zielbereich zum Anzeigen (Mitte, Länge, Breite, Richtung) */
  zone?: { x: number; y: number; l: number; w: number; psi: number };
  /** erfüllt? (Geschwindigkeit wird zusätzlich geprüft) */
  done: (s: ManeuverState) => boolean;
  /** Ziel ist Stillstand im Zielbereich (sonst: Bereich erreichen genügt) */
  stop: boolean;
  /** Welche Leinen belegt sein müssen (jede innere Liste: mindestens eine davon) */
  needLines?: LineId[][];
  /** true: längsseits an Dalben, die Crew wirft das Lasso auch ohne Steg voraus; false: an einem Boot, Dalben in der Nähe zählen nicht */
  anDalben?: boolean;
  /** Leinen, die zu Beginn belegt sind (auf Slip, damit die Crew sie von Bord loswerfen kann) */
  startLines?: { id: LineId; side: 1 | -1 }[];
  /** Beginn vor Anker: Ort des Ankers und Platz zum Schwojen (m); das Boot liegt mit dem Bug zum Wind davon weg */
  vorAnker?: { x: number; y: number; r: number };
  /** Beginn am Heckanker: Ort des Ankers (Schären, ADR 0051) */
  heckanker?: { x: number; y: number };
  /** Beginn auf freiem Wasser: Mitte und Halbmesser (m); Kurs mit halbem Wind (freiwasser.ts) */
  freiwasser?: { x: number; y: number; r: number };
}

/** Fläche zum Zeichnen (echte Hafenpläne): Land/Kai, Mole, Steg mit Oberkante über Wasser */
export interface Area { kind: 'land' | 'mole' | 'steg'; pts: [number, number][]; top: number; holz?: true; /** alter Lastkahn statt Steinen (nur Bild) */ prahm?: true; /** dieser Steg schwimmt, obwohl der Hafen sonst feste hat (nur Bild) */ schwimmt?: true }
/** Schmaler Ausleger an einem Schwimmsteg, nicht begehbar (ADR 0045): von der Wurzel am Steg zur Spitze mit Schwimmer und Bügel, Breite des Holms */
export interface Ausleger { von: [number, number]; bis: [number, number]; b: number }
export interface Mark { x: number; y: number; kind: string }

/** Abgegrast: So weit (m) um eine Kuh wachsen weder Schilf noch erfundene Bäume, sonst sähe man sie vom Wasser aus nicht */
export const beweidet = (h: Pick<Harbor, 'kuehe'>, x: number, y: number, r: number) => !!h.kuehe?.some((k) => Math.hypot(k.x - x, k.y - y) < r);
/** Steht ein Haus mit Mittelpunkt x, y dort, wo ein Wahrzeichen eigens gebaut ist? Dann entfällt es */
export function imWahrzeichen(w: Wahrzeichen, px: number, py: number): boolean {
  const x = px - w.x, y = py - w.y, d = Math.hypot(x, y);
  if (w.art === 'tempel') return d < w.l / 2;
  if (w.art === 'giebelreihe' || w.art === 'treppenkirche') {
    const c = Math.cos((w.psiDeg * Math.PI) / 180), s = Math.sin((w.psiDeg * Math.PI) / 180), u = x * c + y * s, v = -x * s + y * c;
    return w.art === 'treppenkirche' ? Math.abs(u) < w.l && Math.abs(v) < w.b / 2 : u > 0 && u < w.l && v > 0 && v < w.t + 2;
  }
  if (w.art === 'tretkran') return d < w.b / 2;
  if (w.art === 'torhaus' || w.art === 'kompagnietor') return d < w.l / 3;
  if (w.art === 'treppenturm') return d < w.r * 0.6;
  if (w.art === 'molenfeuer') return d < 2;
  if (w.art === 'leuchtturm' && w.rund) return d < w.b * 0.4;
  if (w.art === 'leitstand') return d < w.l / 2;
  if (w.art === 'segelturm') return d < 16;
  if (w.art === 'wasserschloss') return d < 14;
  if (w.art === 'columbus' || w.art === 'klimahaus') return punktIn(w.pts, px, py);
  if (w.art === 'speicher') {
    const c = Math.cos((w.psiDeg * Math.PI) / 180), s = Math.sin((w.psiDeg * Math.PI) / 180), u = px * c + py * s, v = -px * s + py * c;
    return w.haeuser.some(([u0, u1, s0, nl, nr]) => u > u0 && u < u1 && v > s0 && v < Math.max(nl, nr));
  }
  if (w.art === 'wehrturm') return d < w.b * 0.25;
  if (w.art === 'burg') return punktIn(w.pts, x, y) || punktIn(w.hof, x, y);
  if (w.art === 'stadtmauer') return w.tuerme.some((t) => punktIn(t.pts, px, py));
  if (w.art === 'badehotel') return Math.hypot(x - 34, y - 6) < 12; // Mitte des Umrisses
  if (w.art === 'werft') { const c = Math.cos((w.psiDeg * Math.PI) / 180), s = Math.sin((w.psiDeg * Math.PI) / 180), u = (px - w.x) * c + (py - w.y) * s, v = -(px - w.x) * s + (py - w.y) * c; return w.teile.some(({ r }) => u > r[0] && u < r[2] && v > r[1] && v < r[3]); }
  if (w.art === 'stufenturm') { // Mitte des Umrisses, auf den Meter genau reicht
    const c = Math.cos((w.psiDeg * Math.PI) / 180), s = Math.sin((w.psiDeg * Math.PI) / 180), u = x * c + y * s, v = -x * s + y * c, xs = w.pts.map((p) => p[0]), ys = w.pts.map((p) => p[1]);
    return Math.hypot(u - (Math.min(...xs) + Math.max(...xs)) / 2, v - (Math.min(...ys) + Math.max(...ys)) / 2) < 15;
  }
  if (w.art !== 'kirche') return (w.art === 'schaft' && d < w.r) || (w.art === 'muehle' && d < w.b * 0.3) || (w.art === 'kuppel' && d < w.r * 0.4);
  const c = Math.cos((w.psiDeg * Math.PI) / 180), s = Math.sin((w.psiDeg * Math.PI) / 180), u = x * c + y * s, v = -x * s + y * c;
  return w.schiffe.some(([u0, v0, u1, v1]) => u > u0 && u < u1 && v > v0 && v < v1);
}
/** Wand oder Dachfläche eines gemessenen Hauses, an deren Stelle ein eigens gebauter Turm oder ein Kirchenschiff steht: Mittelpunkt px, py,
 *  Breite und Höhe der Oberkante in m. Vom gemessenen Turm entfallen auch die Teile knapp daneben, breitere Dächer bleiben */
export function imTurm(w: Wahrzeichen, px: number, py: number, breite: number, oben: number): boolean {
  const x = px - w.x, y = py - w.y, rand = 1.2;
  if (w.art === 'kirche') {
    const c = Math.cos((w.psiDeg * Math.PI) / 180), s = Math.sin((w.psiDeg * Math.PI) / 180), u = x * c + y * s, v = -x * s + y * c;
    return w.schiffe.some(([u0, v0, u1, v1]) => u > u0 - rand && u < u1 + rand && v > v0 - rand && v < v1 + rand);
  }
  if (w.art !== 'achteckturm' && w.art !== 'kirchturm' && w.art !== 'kuppel') return false;
  const r = w.art === 'kirchturm' ? w.b / 2 : w.r, d = Math.hypot(x, y);
  return breite < 2.8 * r + 1 && (d < r + rand || (oben > 0.55 * w.h && d < 2 * r + 3));
}
/** Umgebung eines echten Hafens: Bäume, Flächen und Häuser mit eingetragenem Flachdach (Mittelpunkte) */
export interface Umgebung { baeume: [number, number][]; /** eigens als Palmen eingetragen */ palmen?: [number, number][]; flaechen: { art: 'wald' | 'busch' | 'gras' | 'acker' | 'sand' | 'wein' | 'hain'; pts: [number, number][] }[]; flach: [number, number][];
  /** Nur in Häfen, die es im Import einschalten (`details`): Hecken, Wege (geschottert), Graswege, Deiche und Gräben als Linien, Teiche und bewohnte Grundstücke als Umrisse, Kleinteile als Punkte */
  linien?: { art: 'hecke' | 'weg' | 'grasweg' | 'deich' | 'graben'; pts: [number, number][] }[]; teiche?: [number, number][][]; gaerten?: [number, number][][];
  dinge?: { art: Kleinteil; x: number; y: number }[];
  /** Baumflächen nach ESA WorldCover (`baumdecke` im Import): ein Bit je Zelle, zeilenweise von Südwesten, base64 */
  baumdecke?: { x0: number; y0: number; cell: number; nx: number; ny: number; m: string; /** ebenso Buschland (Macchia), nur am Mittelmeer */ b?: string } }
/** Seehafen außerhalb des Ausschnitts (view/seehafen.ts): Kajenkante mit dem Land zur Rechten, Containerbrücken [x, y, Höhe mit Ausleger oben oder 0], Hallen nach Grundriss, Schiffe an der Kaje */
export interface Seehafen {
  kaje: [number, number][]; terminal: [number, number][]; /** übrige Hafenflächen: dort stehen keine erfundenen Häuser und Bäume */ flaechen: [number, number][][]; kraene: [number, number, number][]; hallen: { h: number; pts: [number, number][] }[];
  schiffe: { art: 'container' | 'autos' | 'kreuzfahrt'; x: number; y: number; psiDeg: number; l: number; b: number; farbe: string }[];
  /** Man fährt direkt davor: Container, Brücken und Kaje genauer */
  nah?: true;
}
export type Kleinteil = 'bank' | 'tisch' | 'laterne' | 'mast' | 'kran' | 'schaukel' | 'ring' | 'leiter';

/** Feuer oder Laterne: Ort (m), Höhe über Wasser (m) */
export type FeuerFarbe = 'R' | 'G' | 'W';
export interface Feuer {
  x: number; y: number; z: number; farbe: FeuerFarbe; name: string; kennung: Kennung;
  /** Sektoren: Peilung vom Schiff zum Feuer, von … bis im Uhrzeigersinn (°); außerhalb ist es dunkel */
  sektoren?: { farbe: FeuerFarbe; von: number; bis: number }[];
  /** sitzt auf einer Tonne; internationale Nummer der Feuerliste */
  tonne?: boolean; nr?: string;
  /** Tragweite (sm); fern: weit außerhalb des Ausschnitts, nur als Licht am Horizont */
  weit?: number; fern?: boolean;
  /** Leuchtturm: der Turm steht als Wahrzeichen im Hafen, ein eigener Träger entfällt */
  turm?: boolean;
}
/** Farbe, die ein Schiff aus (x, y) sieht; null = dunkler Sektor */
export function feuerFarbe(f: Feuer, x: number, y: number): FeuerFarbe | null {
  if (!f.sektoren) return f.farbe;
  const peil = (Math.atan2(f.x - x, f.y - y) * 180) / Math.PI, um = (w: number) => ((w % 360) + 360) % 360;
  return f.sektoren.find((s) => um(peil - s.von) < um(s.bis - s.von))?.farbe ?? null;
}
/** Haus: h Oberkante, boden Gelände (beide über Wasser) */
export type Haus = Shelter & { color: string; roof: string; boden?: number; /** Dachform laut Karte (dachform.json): 0 flach, 1 geneigt, 2 Kirche */ dach?: number; /** Farben und Höhe nach Fotos: gelten auch für landestypische Häuser */ fest?: true; /** Zelt- oder Walmdach statt Satteldach */ /** Werkhalle: flaches Dach, keine Fenster; false: keine Halle, auch wenn die Faustregel eine sähe */ halle?: boolean; zelt?: true };

/** Bauweise der Häuser im Bild: Dänemark, Niederlande, Kroatien (src/view/haeuser.ts) */
export type Hausland = 'dk' | 'nl' | 'hr' | 'de';
/** gemessene Häuser in dm: Baujahr, Lage, Ecken (relativ, Höhe über Gelände), Wände und Dachflächen als Nummern der Ecken */
export interface Haeuser3d { quelle: string; haeuser: [jahr: number, x: number, y: number, ecken: number[], waende: number[][], daecher: number[][]][] }

export interface Harbor {
  id: string;
  name: string;
  /** Fahrwege passierender Schiffe */
  verkehr?: Fahrweg[];
  /** Quellenangabe (Kartendaten) */
  attribution?: string;
  /** Molen als Holzbollwerk statt Steinschüttung (nur Darstellung) */
  molen?: 'holz';
  /** Stege schwimmen auch ohne Tide im Modell: Führungspfähle statt Pfahlreihen (nur Bild) */
  schwimmstege?: true;
  /** Lage der Liegeplätze aus einem Luftbild abgelesen: Quelle nennen */
  platzLuftbild?: boolean;
  /** Aufgaben, die es in diesem Hafen gibt (Reihenfolge der Auswahl) */
  available: TaskId[];
  /** echte Umrisse (statt blocks) */
  areas: Area[];
  marks: Mark[];
  /** Ausdehnung des Plans (für Kamera und Wasser) */
  bounds: { x0: number; y0: number; x1: number; y1: number };
  /** Feuer und Laternen auf Kai und Stegen (x, y); ohne `feuer` gibt es den Hafen nur bei Tag */
  feuer?: Feuer[];
  /** Kailaternen, geschätzt; wo die Karte Laternen kennt, entfallen sie (lampen.ts) */
  laternen?: [number, number][];
  /** Leuchten an den Stromsäulen der Marinastege, geschätzt: x, y, Höhe des Stegs */
  stegleuchten?: [number, number, number][];
  /** Laternen und Lokale aus der Karte, erst nachts geladen */
  kartenlampen?: () => Promise<import('./lampen').Kartenlampen | undefined>;
  /** Wassertiefe (m); ohne Angabe überall tief genug (Übungshafen) */
  depth?: DepthGrid;
  /** Wind (° aus), in dem die Ankerlieger gerade liegen; ohne: keine da */
  ankerWind?: number;
  obstacles: Obstacle[];
  neighbors: Neighbor[];
  piles: Pile[];
  buoys: Buoy[];
  ausleger?: Ausleger[];
  /** Führungspfähle eines Schwimmstegs: stehen fest im Grund, der Steg gleitet daran auf und ab */
  fuehrung?: Pile[];
  /** Poller, Klampen, Dalben, Bojen, Klampen am Päckchen-Nachbarn */
  points: ShorePoint[];
  /** begehbares Land (Kai, Molen, Steg, Päckchen-Nachbar) – zum Übersteigen */
  land: Obstacle[];
  /** Windschutz: Mauern, Gebäude, Nachbarboote (Rechteck + Höhe) */
  shelters: Shelter[];
  /** Tide (Modell), nur wo es eine gibt */
  tide?: TidePlan;
  /** Land, in dem der Hafen liegt (Flagge an den Fahnenmasten) */
  nation?: string;
  /** Schleusenkammer (ADR 0033) */
  schleuse?: Kammer;
  /** Klappbrücken, die für wartende Boote öffnen */
  klapp?: BrueckenPlan[];
  /** Kühe auf der Weide (nur Bild): Lage, Blickrichtung; die erste schaut Booten nach */
  kuehe?: { x: number; y: number; psiDeg: number; liegt?: true }[];
  /** Zeilen schmaler Häuser vor den Blöcken der Karte (nur Bild), Land links der Linie: Breite b, Traufhöhe h über Boden, Farben; Giebel zur Straße oder Zwerchgiebel
   *  [Lage, Breite]; Balkone als Anteil der Front; Maße nach Fotos geschätzt */
  hauszeilen?: { von: [number, number]; bis: [number, number]; haeuser: { b: number; h: number; wand: string; dach: string; ziegel?: true; giebel?: true; /** Fachwerk */ fach?: true; zwerch?: [number, number][]; balkon?: number[]; markise?: string }[]; /** Haustiefe, sonst 11 m */ tief?: number }[];
  /** Umrisse, in denen der Boden zwischen den Häusern gepflastert ist und nichts wächst (nur Bild) */
  pflaster?: [number, number][][];
  /** Parkplätze: befestigter Boden, darauf wächst nichts (nur Bild) */
  parkflaeche?: [number, number][][];
  /** Fähren und alte Segler am Kai; im Hafen feste Hindernisse */
  schiffe?: Schiff[];
  /** Die Schiffe mit `faehrt` sind unterwegs: nicht am Kai zu sehen und dort kein Hindernis (setzt main.ts) */
  ausgelaufen?: boolean;
  /** Anteil der kleinen Häuser mit Fachwerk (Dänemark und Deutschland, Auswahl erfunden) */
  fachwerk?: number;
  /** Hafenpromenaden (nur Bild): Linie an der Kaikante, das Wasser liegt links */
  promenade?: [number, number][][];
  /** Tische, Buden und Strandkörbe am Ufer (nur Bild) */
  gastro?: import('../view/gastro').Gastro[];
  /** Parkende Autos, Boote an Land, Bootskräne (nur Bild) */
  abstellplatz?: import('../view/parkplatz').Abstellplatz[];
  /** Boote, die davor warten können */
  stau?: StauPlan[];
  /** Start unter Maschine mit geborgenen Segeln */
  motorStart?: boolean;
  /** Gebäude zum Zeichnen */
  /** Bäume und Grünflächen aus OpenStreetMap (nur Bild); ohne: erfunden (landschaft.ts) */
  umgebung?: Umgebung;
  /** Rechtecke (x0, y0, x1, y1), in denen eingetragener Wald hoch und dicht steht, z. B. ein Buchenhang direkt am Hafen */
  dichterWald?: [number, number, number, number][];
  /** Mittelmeerküste, nur fürs Bild: Kalkfelsen am unbebauten Ufer; „pinien“: dazu Wald bis ans Wasser, auch wo OpenStreetMap nichts verzeichnet */
  kueste?: 'fels' | 'pinien';
  /** Felsufer in einem echten Hafen: Kreise (m), in denen das Ufer Fels ist, mit Schärenhaken statt Pollern und ohne Fender (ADR 0051) */
  felsstellen?: { x: number; y: number; r: number; /** Kurs auf den Fels zu (Grad); für die Karte */ psiDeg?: number }[];
  /** Schären: Boden aus Granit, glatte Felsplatten am Ufer statt Sand und Schilf (ADR 0051) */
  granit?: true;
  windraeder?: Windrad[];
  /** großer Seehafen am Horizont, nur fürs Bild; braucht `fern` */
  seehafen?: Seehafen;
  /** das Ufer ringsum bis 7 km, nur fürs Bild */
  fern?: import('../view/fernufer').Fernufer;
  /** Berge am Horizont (berge.json) */
  berge?: import('../view/berge').Bergkulisse;
  /** Breite, gepflasterte Uferpromenade */
  riva?: [number, number][];
  /** Ufer aus flachen, fast waagerechten Kalkbänken (Istrien) statt schräg geschichtetem Fels */
  uferbaenke?: true;
  /** Meeresgrund unter klarem Wasser (view/grund.ts); ohne Angabe trüb wie in der Nordsee */
  grund?: 'sund' | 'karst';
  /** Seegraswiesen erst so weit (m) von Stegen und Molen; ohne Angabe 60, in großen Hafenbecken mehr (dort liegt Schlick) */
  wiesenAb?: number;
  /** Rechtecke (Süd-West, Nord-Ost), in denen das Ufer gemauert ist: dort keine Felsblöcke trotz `kueste` */
  kaimauer?: [number, number, number, number][];
  /** Sandstreifen, Schilf und Findlinge statt Steinkante am unbebauten Ufer (nur Bild, view/naturufer.ts) */
  naturufer?: boolean;
  /** erfundener Ort um den Übungshafen (view/foerdeby.ts), nur Bild */
  ort?: 'foerdeby';
  /** Felsufer der Schären, begehbar (ADR 0051) */
  felsen?: Fels[];
  /** Fördeby liegt verschoben, mit Rinne für Schleuse und Kanal; ohne Angabe ist der Ort der Übungshafen selbst */
  ortLage?: OrtLage;
  buildings: Haus[];  // pts gesetzt: Umriss mit Flachdach
  /** Häuser weiter weg vom Wasser: nur Bild, ohne Windschutz */
  stadt?: Haus[];
  /** landestypische Häuser: Bauweise, geschätzte Geschosszahl (nur Bild), gemessene Formen zum Nachladen */
  haeuser?: { land: Hausland; geschosse: [number, number]; gemessen?: () => Promise<Haeuser3d> };
  hoehen?: HoehenGrid;
  wahrzeichen?: Wahrzeichen[];
  /** helle Häuser gekalkt statt mit Holzschalung (Bauerndörfer); 'stuelp': Holzhäuser mit waagerechter Schalung (Schweden) */
  putz?: boolean | 'stuelp';
  /** Sicht in der Ferne: Dichte des Dunstes je m (nur Bild) */
  dunst?: number;
  /** Kai, Molen, Steg als Rechtecke zum Zeichnen */
  blocks: { kind: 'kai' | 'steg'; /** Oberkante einer Kaimauer (m), sonst 1,3 */ hoch?: number; /** Höhe einer Steinmole (nur Darstellung) */ mole?: number; x0: number; y0: number; x1: number; y1: number }[];
  tasks: Record<TaskId, Task>;
}

function rect(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

/** Umriss eines Nachbarboots als einfaches Achteck in Weltkoordinaten */
export function boatPoly(b: BoatPreset, x: number, y: number, psi: number): [number, number][] {
  const L = b.hull.loa / 2, B = b.hull.beam / 2;
  const local: [number, number][] = [[L, 0], [L * 0.55, B * 0.85], [0, B], [-L * 0.8, B * 0.92], [-L, B * 0.7], [-L, -B * 0.7], [-L * 0.8, -B * 0.92], [0, -B], [L * 0.55, -B * 0.85]];
  const c = Math.cos(psi), s = Math.sin(psi);
  return local.map(([a, bb]) => [x + a * c - bb * s, y + a * s + bb * c]);
}


/** Klampen eines Nachbarboots zum Belegen im Päckchen: Lage längs und halbe Breite dort, 15 cm innerhalb der Bordwand (Umriss wie boatPoly) */
export function nachbarKlampen(b: BoatPreset): [number, number][] {
  const L = b.hull.loa / 2, B = b.hull.beam / 2, bug = L - 1.2;
  return [[bug, Math.min(0.85 * B, (0.85 * B * (L - bug)) / (0.45 * L)) - 0.15], [L * 0.25, B * 0.9 - 0.15], [-L * 0.3, B * 0.95 - 0.15], [-L + 0.5, B * 0.75 - 0.15]];
}

/** `ausleger`: der Übungssteg mit Auslegern statt Dalben, je zwei Boote zwischen zweien (ADR 0045) */
/** Aufgabe „Mit dem Bug an den Fels“ (ADR 0051): Stelle an der Felskante (x, y), Kurs des Boots auf den Fels zu (psi, rad) */
export function felsAufgabe(x: number, y: number, psi: number, loa: number, start: ManeuverState): Task {
  const c = Math.cos(psi), s = Math.sin(psi), ab = loa / 2 + 0.7, mx = x - c * ab, my = y - s * ab;
  return {
    id: 'fels', title: 'Mit dem Bug an den Fels',
    text: 'Fahr langsam auf die grüne Stelle am Fels zu und wirf ein bis zwei Bootslängen vorher den Heckanker. Seine Leine läuft aus, während du heranfährst. Am Fels steigt die Crew über den Bug und belegt an Backbord und Steuerbord eine Vorleine an einem Schärenhaken. Dann den Heckanker belegen und dichtholen, bis der Bug einen halben bis einen Meter vor dem Fels liegt, und die Crew wieder an Bord holen.',
    needLines: [['vor-bb'], ['vor-stb'], ['heckanker']],
    start,
    zone: { x: mx, y: my, l: loa + 1.5, w: 7, psi },
    done: (q) => { const dx = q.x - mx, dy = q.y - my; return Math.abs(dx * c + dy * s) < 1.2 && Math.abs(-dx * s + dy * c) < 3.5 && Math.cos(q.psi - psi) > 0.94; },
    stop: true,
  };
}

/** Übungsschäre vor Fördeby (ADR 0051, Schalter „fels“): Granitinsel südlich der Einfahrt */
export const UEBUNG_SCHAERE = {
  ...felsInsel(0, ENTRANCE_Y - 120, 22, 13, 0.12, 3.5),
  // windzerzauste Kiefern in einer Mulde im Süden, das Bootshaus mit dem Giebel zum Wasser am Ostende
  kiefern: [[6, ENTRANCE_Y - 125, 5.5], [9.5, ENTRANCE_Y - 123, 4.2], [7.5, ENTRANCE_Y - 129, 6.2], [-9, ENTRANCE_Y - 127, 3.6], [-6.5, ENTRANCE_Y - 128.5, 4.8]] as [number, number, number][],
  bootshaus: { x: 19.5, y: ENTRANCE_Y - 119.5, w: 0.1 },
};

export function buildHarbor(own: BoatPreset, ausleger = false, schaere = false): Harbor {
  const loa = own.hull.loa, beam = own.hull.beam;
  const blocks: Harbor['blocks'] = [
    { kind: 'kai', x0: -75, y0: QUAY_Y, x1: 75, y1: QUAY_Y + 12 },          // Kaimauer
    { kind: 'kai', mole: 2.5, x0: -75, y0: ENTRANCE_Y, x1: -64, y1: QUAY_Y }, // Westmole
    { kind: 'kai', mole: 2.5, x0: 64, y0: ENTRANCE_Y, x1: 75, y1: QUAY_Y }, // Ostmole
    { kind: 'kai', mole: 2.5, x0: -75, y0: ENTRANCE_Y - 8, x1: -14, y1: ENTRANCE_Y }, // Südmole West
    { kind: 'kai', mole: 2.5, x0: 14, y0: ENTRANCE_Y - 8, x1: 75, y1: ENTRANCE_Y }, // Südmole Ost
    { kind: 'steg', x0: STEG_X, y0: -2, x1: STEG_X + 2.2, y1: QUAY_Y },     // Steg
  ];
  const obstacles: Obstacle[] = blocks.map((b) => ({ pts: rect(b.x0, b.y0, b.x1, b.y1), closed: true, kind: b.kind }));
  const land = obstacles.slice();
  if (schaere) { const fels: Obstacle = { pts: UEBUNG_SCHAERE.pts, closed: true, kind: 'kai', fels: true }; obstacles.push(fels); land.push(fels); }
  // Gebäude auf dem Kai und am Stegkopf (Höhe in m)
  const buildings: Harbor['buildings'] = [
    { x0: -62, y0: QUAY_Y + 5, x1: -34, y1: QUAY_Y + 11.5, h: 9, color: '#b5553c', roof: '#5b6670' },   // Lagerhalle
    { x0: -12, y0: QUAY_Y + 6, x1: 12, y1: QUAY_Y + 11.5, h: 7, color: '#d9d2c3', roof: '#3f4a55' },    // Werkstatt
    { x0: 38, y0: QUAY_Y + 4.5, x1: 62, y1: QUAY_Y + 11.5, h: 10, color: '#8f9aa3', roof: '#4a535c' },  // Halle
    { x0: -29, y0: QUAY_Y + 2.5, x1: -23, y1: QUAY_Y + 7, h: 5, color: '#e9e3d4', roof: '#a33a2c' },    // Hafenmeister
  ];
  // Mauern als Windschutz: Kai 1,3 m, Molen 2,5 m (Wellenbrecher)
  const shelters: Shelter[] = [
    ...blocks.filter((b) => b.kind === 'kai').map((b, i) => ({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, h: i === 0 ? 1.3 : 2.5 })),
    ...buildings,
  ];
  // Poller auf dem Kai (alle 4 m, 0,6 m hinter der Kante), Klampen auf beiden Stegseiten (alle 2,5 m)
  const points: ShorePoint[] = [];
  for (let x = -62; x <= 62; x += 4) points.push({ x, y: QUAY_Y + 0.6, z: 1.6, kind: 'poller' });
  for (let y = 0; y <= QUAY_Y - 1; y += 2.5) {
    points.push({ x: STEG_X + 0.15, y, z: 0.62, kind: 'klampe', dir: Math.PI / 2 });
    points.push({ x: STEG_X + 2.05, y, z: 0.62, kind: 'klampe', dir: Math.PI / 2 });
  }

  // Boxen westlich des Stegs: Bug zum Steg, Heck zwischen den Dalben
  const boxW = Math.max(3.9, beam + 1.1);
  const boxL = Math.max(11, loa + 1.5);
  const pileX = STEG_X - boxL;
  const piles: Pile[] = [];
  const nBox = 6;
  const y0 = 1;
  // Ausleger alle zwei Boxen, gut halb so lang wie das Boot (übliche Anlagen: 6 bis 8 m für Boote um 10 m, Richtwert)
  const holm = 0.5, paar = 2 * boxW + holm, paare = y0 + 3 * paar < QUAY_Y - 1 ? 3 : 2, plaetze = ausleger ? 2 * paare : nBox;
  const arme: Ausleger[] = ausleger ? Array.from({ length: paare + 1 }, (_, i) => ({ von: [STEG_X, y0 + i * paar], bis: [STEG_X - Math.max(5, 0.62 * loa), y0 + i * paar], b: holm })) : [];
  const platzY = (i: number) => (ausleger ? y0 + Math.floor(i / 2) * paar + holm / 2 + ((i % 2) + 0.5) * boxW : y0 + (i + 0.5) * boxW);
  for (const { von, bis, b } of arme) {
    obstacles.push({ pts: rect(bis[0], bis[1] - b / 2, von[0], von[1] + b / 2), closed: true, kind: 'steg', weich: true });
    points.push({ x: bis[0] + 0.25, y: bis[1], z: 0.75, kind: 'buegel' });
  }
  if (!ausleger) for (let i = 0; i <= nBox; i++) piles.push({ x: pileX, y: y0 + i * boxW });
  for (const p of piles) {
    obstacles.push({ pts: rect(p.x - 0.2, p.y - 0.2, p.x + 0.2, p.y + 0.2), closed: true, kind: 'dalbe' });
    points.push({ x: p.x, y: p.y, z: 1.2, kind: 'dalbe' });
  }
  // einzelner Dalben im Westbecken zum Wenden an der Leine (rundum frei)
  obstacles.push({ pts: rect(TURN_PILE.x - 0.2, TURN_PILE.y - 0.2, TURN_PILE.x + 0.2, TURN_PILE.y + 0.2), closed: true, kind: 'dalbe' });
  points.push({ x: TURN_PILE.x, y: TURN_PILE.y, z: 1.2, kind: 'dalbe' });
  piles.push({ ...TURN_PILE });
  // Muring-Liegeplatz am Kai östlich des Stegs: Heck zur Pier, das Grundgewicht 1,7 Bootslängen davor
  points.push({ x: MED_X, y: QUAY_Y - 1.7 * loa, z: -2, kind: 'muring' });
  const freeBox = 3;

  // Nachbarn: andere Boote der Sammlung
  const fleet = ['contessa32', 'hr352', 'folkeboot', 'cruiser2005', 'fellowship28', 'performance36', 'cruiser2022']
    .map((id) => findBoat(id)!).filter((b) => b && b.id !== own.id);
  const neighbors: Neighbor[] = [];
  let k = 0;
  for (let i = 0; i < plaetze; i++) {
    if (i === freeBox) continue;
    const b = fleet[k++ % fleet.length];
    if (b.hull.beam > boxW - 0.4) continue;
    neighbors.push({ boat: b, x: STEG_X - 0.6 - b.hull.loa / 2, y: platzY(i), psi: 0 });
  }
  // Kai-Lücke: 1,6 Bootslängen zwischen zwei längsseits liegenden Booten
  const gap = 1.6 * loa;
  const gapX = 28;
  const nbA = findBoat('hr352')!.id === own.id ? findBoat('contessa32')! : findBoat('hr352')!;
  const nbB = findBoat('cruiser2022')!.id === own.id ? findBoat('cruiser2005')! : findBoat('cruiser2022')!;
  neighbors.push({ boat: nbA, x: gapX - gap / 2 - nbA.hull.loa / 2, y: QUAY_Y - nbA.hull.beam / 2 - 0.35, psi: 0 });
  neighbors.push({ boat: nbB, x: gapX + gap / 2 + nbB.hull.loa / 2, y: QUAY_Y - nbB.hull.beam / 2 - 0.35, psi: Math.PI });
  // Päckchen: ein breites Boot liegt im Westen längsseits am Kai, Bug nach Westen; man legt sich an seine Außenseite
  // (angelaufen wird von Süden durch das Becken westlich der Boxen, dann Kurs West)
  const host = findBoat('cruiser2022')!.id === own.id ? findBoat('cruiser2005')! : findBoat('cruiser2022')!;
  const hostN: Neighbor = { boat: host, x: -50, y: QUAY_Y - host.hull.beam / 2 - 0.35, psi: Math.PI };
  neighbors.push(hostN);
  for (const n of neighbors) {
    obstacles.push({ pts: boatPoly(n.boat, n.x, n.y, n.psi), closed: true, kind: 'boot' });
    // Nachbarboot als Windschutz: Rumpf + Aufbau ≈ 1,6 m hoch (das Rigg ist zu licht)
    const L = n.boat.hull.loa / 2, B = n.boat.hull.beam / 2, c = Math.abs(Math.cos(n.psi)), sn = Math.abs(Math.sin(n.psi));
    const ex = L * c + B * sn, ey = L * sn + B * c;
    shelters.push({ x0: n.x - ex, y0: n.y - ey, x1: n.x + ex, y1: n.y + ey, h: 1.6 });
  }

  // Das Päckchen-Boot ist begehbar; Klampen an seiner Außenseite (Süden = Backbord) auf Deckshöhe
  const hostPoly = boatPoly(host, hostN.x, hostN.y, hostN.psi);
  land.push({ pts: hostPoly, closed: true, kind: 'boot' });
  {
    const z = host.hull.freeboard;
    for (const [dx, q] of nachbarKlampen(host)) points.push({ x: hostN.x - dx, y: hostN.y - q, z, kind: 'klampe', dir: hostN.psi, boot: true });
  }
  const raftY = hostN.y - host.hull.beam / 2 - beam / 2 - 0.3;

  // Mooringbojen im Osten des Beckens; die mittlere ist frei
  const buoys: Buoy[] = [{ x: 48, y: -6, free: false }, { x: 36, y: -22, free: true }, { x: 50, y: -38, free: false }];
  for (const b of buoys) {
    obstacles.push({ pts: rect(b.x - 0.3, b.y - 0.3, b.x + 0.3, b.y + 0.3), closed: true, kind: 'boje' });
    if (b.free) points.push({ x: b.x, y: b.y, z: 0.4, kind: 'boje' });
  }
  const buoy = buoys.find((b) => b.free)!;

  const berthY = QUAY_Y - beam / 2 - 0.35;
  const boxY = platzY(freeBox);
  const boxX = STEG_X - 0.6 - loa / 2;
  const basin = initialState(0, -35, Math.PI / 2);

  const tasks: Record<TaskId, Task> = {
    laengsseits: {
      id: 'laengsseits', title: 'Längsseits an den Kai',
      text: `Leg in der Lücke zwischen den beiden Booten am Kai an (${gap.toFixed(1)} m, 1,6 Bootslängen), Backbord oder Steuerbord an der Mauer. Die Crew steigt über, wenn die Bordwand nah genug am Kai ist und das Boot kaum noch Fahrt macht. Fest bist du mit Vor- und Achterleine.`,
      needLines: [['vor-bb', 'vor-stb'], ['achter-bb', 'achter-stb']],
      start: basin,
      zone: { x: gapX, y: berthY, l: gap, w: beam + 0.8, psi: 0 },
      done: (s) => Math.abs(s.x - gapX) < (gap - loa) / 2 + 0.3 && Math.abs(s.y - berthY) < 0.5 && Math.abs(Math.sin(s.psi)) < 0.2,
      stop: true,
    },
    box: {
      id: 'box', title: 'In die Box',
      text: `Fahr in die freie Box zwischen den Dalben (${boxW.toFixed(1)} m breit), vorwärts oder rückwärts. Beim Durchfahren legt die Crew die Achterleinen über die Dalben (Lasso, höchstens 2,5 m entfernt), am Steg steigt sie mit der Vorleine über. Fest bist du mit beiden Leinen an den Dalben und einer am Steg.`,
      needLines: [['achter-bb'], ['achter-stb'], ['vor-bb', 'vor-stb']],
      start: basin,
      zone: { x: boxX, y: boxY, l: loa + 0.8, w: boxW - 0.4, psi: 0 },
      done: (s) => {
        const fwd = Math.cos(s.psi) > 0.985, back = Math.cos(s.psi) < -0.985;
        if (!fwd && !back) return false;
        const end = s.x + (fwd ? 1 : -1) * loa / 2; // Bug bzw. Heck zum Steg
        return Math.abs(s.y - boxY) < 0.6 && end > STEG_X - 1.4 && end < STEG_X + 0.1; // am Fender anliegen ist in Ordnung
      },
      stop: true,
    },
    paeckchen: {
      id: 'paeckchen', title: 'Ins Päckchen',
      text: `Am Kai im Westen liegt ${host.name} längsseits. Leg dich an ihre Außenseite, Bug nach Westen wie sie – also mit Steuerbord an ihre Backbordseite. Anlauf von Süden durch das Becken westlich der Boxen. Die Crew steigt auf das Nachbarboot über und belegt an dessen Klampen. Fest bist du mit Vor- und Achterleine und mindestens einer Spring – im Päckchen halten die Springs das Boot in Längsrichtung.`,
      needLines: [['vor-bb', 'vor-stb'], ['achter-bb', 'achter-stb'], ['vorspring', 'achterspring']],
      start: basin,
      zone: { x: hostN.x, y: raftY, l: loa + 1, w: beam + 0.6, psi: Math.PI },
      done: (s) => Math.abs(s.x - hostN.x) < 3 && Math.abs(s.y - raftY) < 0.6 && Math.abs(Math.sin(s.psi)) < 0.2,
      stop: true,
    },
    boje: {
      id: 'boje', title: 'An die Mooringboje',
      text: 'Nimm die freie Mooringboje (rot) auf: Lauf sie gegen den Wind an und stopp so, dass sie am Bug liegt. Die Crew vorn pickt sie mit dem Bootshaken auf (höchstens 2 m vom Bug, fast ohne Fahrt) und zieht die Vorleine durch den Ring. Fest bist du mit einer Vorleine an der Boje.',
      needLines: [['vor-bb', 'vor-stb']],
      start: basin,
      zone: { x: buoy.x, y: buoy.y, l: 3, w: 3, psi: 0 },
      done: (s) => Math.hypot(s.x - buoy.x, s.y - buoy.y) < loa / 2 + 6,
      stop: false,
    },
    ablegen: schaere ? (() => {
      // Vom Fels ablegen (ADR 0051): Bug einen knappen Meter vor dem Fels, Vorleinen auf Slip an den Schärenhaken, Heckanker gut anderthalb Bootslängen achteraus
      const kante = felsKante(UEBUNG_SCHAERE, 0), y = kante + loa / 2 + 0.8, anker = y + loa / 2 + 1.6 * loa;
      return {
        id: 'ablegen' as const, title: 'Vom Fels ablegen',
        text: 'Du liegst mit dem Bug am Fels, die Vorleinen sind auf Slip um die Schärenhaken, der Heckanker hält das Boot achteraus. Wirf die Vorleinen von Bord los, hol dich am Heckanker vom Fels weg und den Anker auf, ohne Leine in die Schraube zu bekommen. Fertig bist du drei Bootslängen vor dem Fels, mit der ganzen Crew an Bord.',
        start: initialState(0, y, -Math.PI / 2),
        startLines: [{ id: 'vor-bb', side: 1 }, { id: 'vor-stb', side: -1 }] as { id: LineId; side: 1 | -1 }[],
        heckanker: { x: 0, y: anker },
        done: (q: ManeuverState) => q.y > kante + 3 * loa,
        stop: false,
      };
    })() : {
      id: 'ablegen', title: 'Ablegen vom Kai',
      text: 'Du liegst längsseits zwischen zwei Booten, Steuerbord an der Mauer, mit Vor- und Achterleine und beiden Springs auf Slip. Leg ab, ohne die Nachbarn zu berühren, z. B. durch Eindampfen in eine Spring, und verlass den Hafen durch die Einfahrt im Süden – mit der ganzen Crew an Bord.',
      start: initialState(gapX, berthY - 0.02, Math.PI),
      startLines: [{ id: 'vor-stb', side: -1 }, { id: 'achter-stb', side: -1 }, { id: 'vorspring', side: -1 }, { id: 'achterspring', side: -1 }],
      done: (s) => s.y < ENTRANCE_Y - 10,
      stop: false,
    },
    // Bug am Fels mit Heckanker (ADR 0051): Platz an der Nordseite der Übungsschäre, Bug nach Süden
    fels: felsAufgabe(0, felsKante(UEBUNG_SCHAERE, 0), -Math.PI / 2, loa, initialState(0, felsKante(UEBUNG_SCHAERE, 0) + 55, -Math.PI / 2)),
    frei: schaere ? {
      id: 'frei', title: 'Mit dem Bug an den Fels',
      text: 'Übungsschäre, erfunden. Fahr langsam auf den Fels zu und wirf ein bis zwei Bootslängen vorher den Heckanker. Seine Leine läuft aus, während du heranfährst. Am Fels steigt die Crew über den Bug, schlägt Schärenhaken in den Fels und belegt die Vorleinen. Dann den Heckanker belegen und dichtholen, bis der Bug frei vom Fels liegt.',
      start: initialState(0, ENTRANCE_Y - 45, -Math.PI / 2),
      done: () => false,
      stop: false,
    } : {
      id: 'frei', title: 'Freies Fahren',
      text: 'Ohne Aufgabe: Probier aus, wie das Boot auf Ruder, Gas und Wind reagiert, z. B. den Radeffekt beim Rückwärtsfahren oder wie weit das Boot aufstoppt.',
      start: basin,
      done: () => false,
      stop: false,
    },
    get quer() { return this.frei; }, get traube() { return this.frei; }, // nur in echten Häfen, wenn sie knallvoll sind
    get ankern() { return this.frei; }, get ankerauf() { return this.frei; }, get mob() { return this.frei; }, // eigene Lektion „Ankern“, hier keine Aufgabe
  };
  if (ausleger) {
    tasks.box = { ...tasks.box, title: 'In die Box mit Ausleger',
      text: 'Fahr langsam in die freie Box. An Backbord liegt ein schmaler Ausleger, der niemanden trägt: Die Crew zieht die Leine vom Boot aus durch den Bügel an seiner Spitze. Über den Bug geht es auf den Hauptsteg. Fest bist du mit beiden Vorleinen und einer Leine am Ausleger.',
      needLines: [['vor-bb'], ['vor-stb'], ['mittel-bb', 'achter-bb', 'achterspring', 'mittel-stb', 'achter-stb']] };
  }
  return {
    id: schaere ? 'schaere' : ausleger ? 'schwimmsteg' : 'uebung', name: schaere ? 'Fördeby (Übungsschäre)' : ausleger ? 'Übungssteg' : 'Fördeby (Übungshafen)', available: schaere ? ['fels', 'ablegen', 'frei'] : ['laengsseits', 'box', 'paeckchen', 'boje', 'ablegen', 'frei'],
    ...(schaere ? { felsen: [UEBUNG_SCHAERE] } : {}),
    areas: [], marks: [], // Süden offen bis auf die Übungsfläche vor dem Hafen (Start unter Segeln, Segel-Lektionen)
    bounds: { x0: -75, y0: ENTRANCE_Y - (schaere ? 160 : 140), x1: 75, y1: QUAY_Y + 12 },
    obstacles, neighbors, piles, buoys, points, land, shelters, buildings, blocks, tasks, ort: 'foerdeby',
    ...(ausleger ? { ausleger: arme, fuehrung: [2, 12, 22].map((y) => ({ x: STEG_X + 2.45, y })) } : {}),
    feuer: UEBUNG_FEUER, laternen: [-69, -48, -17, 4, 25, 46, 69].map((x) => [x, QUAY_Y + 2]),
  };
}

/** Oberkante (m) des Felsens an dieser Stelle, null daneben (Helgoländer Oberland) */
export function felsHoehe(liste: Wahrzeichen[] | undefined, x: number, y: number): number | null {
  for (const w of liste ?? []) {
    if (w.art !== 'felsen' || !pointIn(w.pts, x, y)) continue;
    const xs = w.pts.map((p) => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
    return w.west + ((w.ost - w.west) * (x - x0)) / (x1 - x0);
  }
  return null;
}
