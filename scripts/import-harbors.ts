// Hafenpläne aus OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL) für das Hafenkino.
// Liest die OSM-Rohdaten (Overpass, zwischengespeichert in .cache/osm/), rechnet sie in lokale Meter um
// (x Osten, y Norden, Ursprung in der Mitte des Ausschnitts) und schreibt src/hafen/plans/<id>.json:
//   land     Landflächen aus der Küstenlinie (am Ausschnitt geschlossen)
//   moles    Molen/Wellenbrecher als Flächen mit Höhe
//   piers    Stege als Flächen (Linien bekommen eine Breite) samt Mittellinie
//   buildings Gebäude mit Höhe (nur nahe am Wasser)
//   marks    Seezeichen (Tonnen, Baken), piles: Dalben
//   feuer    Leuchtfeuer mit Kennung und Sektoren, auch knapp außerhalb des Ausschnitts
//   umgebung Bäume, Baumreihen, Wald, Gebüsch, Grünflächen und Dachformen (nur fürs Bild)
//   depth    Wassertiefe im 10-m-Raster (dm, base64): draußen aus EMODnet Bathymetry (DDM 50 m,
//            zwischengespeichert in .cache/depth/), im Hafen – nahe an Stegen, Molen und Kaimauern,
//            wo das grobe Raster nichts taugt – die Hafentiefe als Richtwert mit Übergang nach außen.
//            Dänische Häfen mit `ddm`: draußen aus Danmarks Dybdemodel (scripts/data/ddm50-<id>.bin.gz)
//            Niederländische Häfen mit `rws`: draußen aus den Bodenhöhen von Rijkswaterstaat (scripts/data/rws-<id>.bin.gz)
// Aufruf: npx tsx scripts/import-harbors.ts [--nur-feuer | --nur-zeichen | --nur-umgebung | --nur-details | --nur-bloecke | --nur-baeume | --nur-tiefen | --nur-hoehen] [id …]   (lädt fehlende Rohdaten selbst)
// --nur-feuer, --nur-zeichen (Tonnen und Baken) und --nur-umgebung tragen nur diesen Teil in die vorhandenen Pläne ein; Stege und Boxen, auf die Tests abgestimmt sind, bleiben.
// --nur-details trägt Hecken, Wege, Teiche und Kleinteile in die Häfen mit `details` ein, der Rest der Umgebung bleibt.
// --nur-tiefen rechnet nur das Tiefenraster der Häfen mit `ddm` oder `rws` neu, ohne Rohdaten aus dem Netz.
import { BAUM, BUSCH, bodenklassen } from './worldcover';
import { offenerRand } from './rand-oeffnen';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { gelaende } from './gelaende';
import { lantmateriet } from './lantmateriet';
import { sucheFelsstellen } from './felsstellen';
import { cropFile, cropFromTiff, ddmSampler, loadCrop, saveCrop } from './ddm50';
import { schneide } from './osm-auszug';
import { rwsAusschnitt, rwsSampler, type RwsCrop } from './rws';

type P = [number, number];
/** bbox: S, W, N, E; harbourDepth: Wassertiefe im Hafen (m, Richtwert nach Hafenhandbüchern) */
interface Def {
  id: string; name: string; bbox: [number, number, number, number]; harbourDepth: number;
  /** fester Nullpunkt (Breite, Länge), wenn der Ausschnitt später gewachsen ist: Startpunkte und Liegeplätze in plans/index.ts behalten so ihre Koordinaten; sonst die Mitte */
  ursprung?: [number, number];
  /** größerer Ausschnitt für die Rohdaten, damit auch Feuer weit vor dem Hafen dabei sind */
  holen?: [number, number, number, number];
  /** Feines Gelände aus Copernicus GLO-30 statt EMODnet (gelaende.ts), dazu das Ufer ringsum bis 7 km fürs Bild (`fern`). ufer: so breit (m) steigt der Hang am Wasser an;
   *  hoechst: bekannte Höhen in m als [x, y, Umkreis, Höhe], darüber wird gekappt, weil das Modell Baumkronen teilweise mitmisst */
  fein?: { ufer: number; /** ebene Stadt: auch kleine Häuser aus dem Gelände rechnen, sonst wölben sich Plätze und Kais (Veere, 2026-12-28); nicht, wo Dünen im Ort stehen */ flach?: true; /** Felswand am Wasser: höchster Wert im Umkreis (m), weil das 30-m-Raster Klippen zu Hängen verschleift */ klippe?: number; hoechst?: [number, number, number, number][];
    /** Schweden: Bodenhöhen aus der Markhöjdmodell von Lantmäteriet (1-m-Laserscan, scripts/lantmateriet.ts) statt GLO-30, im 6-m-Raster; außerhalb der Blätter GLO-30 */ lm?: true;
    /** Leuchtfeuer der weiteren Umgebung aus scripts/data/feuer-<name>.json: Seezeichen mit `seamark:light` aus den Länderauszügen von Geofabrik (OpenStreetMap, ODbL) */ feuer?: string };
  /** Stadt am Hang: Häuser im ganzen Ausschnitt (ab dieser Grundfläche, m²) und Geländehöhen aus EMODnet, nur fürs Bild */
  stadt?: number;
  /** Hecken, Wege, Deiche, Gräben, Teiche, bewohnte Grundstücke und Kleinteile (Bänke, Laternen, Masten …) mitnehmen, nur fürs Bild; gilt überall, `false` nur mit Begründung */
  details?: false;
  /** Gehölze nach der Satellitenkarte ESA WorldCover (worldcover.ts) gelten überall; `false` nur mit Begründung */
  baumdecke?: false;
  /** Häuserblocks mit Innenhof (in OpenStreetMap Relationen), die der Import sonst auslässt; im Bild werden daraus Hauszeilen */
  bloecke?: true;
  /** Tiefen draußen aus Danmarks Dybdemodel 50 m statt EMODnet: Name des eingecheckten Ausschnitts (scripts/data/ddm50-<name>.bin.gz) */
  ddm?: string;
  /** Tiefen draußen aus den Bodenhöhen von Rijkswaterstaat (scripts/rws.ts): Teilgebiete des 1-m-Rasters, dazu das Zeeland-Raster; stand: Wasserstand der Karte in m
   *  über NAP (an der Tide LAT, im See der Winterstand). Lücken wie bei EMODnet vom Nachbarn, bei `seeTiefe` mit deren Abfall zum Ufer */
  rws?: { netz: string[]; zeeland?: boolean; stand: number };
  /** Hafenbecken als Umriss (lokale Meter), auch gegen gepeilte Werte: Der Richtwert `harbourDepth` gilt nur darin statt bis 90 m um Stege und Molen (Birkholm: gleich davor ist es flach) */
  nurIm?: P[];
  /** Steilküste: Das Gelände steigt gleich am Ufer auf dieser Breite (m) an statt erst dahinter; hoch: Faktor auf die Höhen, weil das grobe Raster Kuppen abflacht */
  steil?: { breit: number; hoch: number };
  /** Felsküste (Adria): EMODnet hat hier leere 80-m-Blöcke mit 0 bis 2 m, wo steile Ufer in tiefes Wasser fallen. Werte unter 2,5 m gelten als unbekannt und werden
   *  aus dem Wasser ringsum gefüllt; am Ufer 1 m, dann 1 m tiefer je 4 m Abstand oder je angegebener Strecke (geschätzt). Echte Untiefen stehen in `untiefen` (plans/index.ts) */
  felskueste?: true | number;
  /** Häuser (Way-Nummer), die als Wahrzeichen eigens gebaut sind (src/hafen/plans/index.ts) */
  ohne?: number[];
  /** Hafenbecken sind eigene Wasserflächen (natural=water, water=harbour) hinter der Küstenlinie */
  becken?: boolean;
  /** Hafen an einem See ohne Küstenlinie (IJsselmeer): Nummer der Seefläche (Relation); ihr Rand dient als Küste, Becken wie bei `becken` */
  see?: number;
  /** zweiter See hinter einer Schleuse (Markermeer), Relation wie `see` */
  zweiterSee?: number;
  /** See ohne Tiefen in EMODnet (Veerse Meer, Grevelingen): angenommene Tiefe (m) in der Mitte, zum Ufer hin 1 m flacher je 12 m (geschätzt) */
  seeTiefe?: number;
  /** Hafenbecken an einem tieferen Fluss: Umriss (m) und größte Tiefe darin (Richtwert) */
  beckentiefe?: { pts: P[]; tiefe: number; fest?: true /* überall so tief: EMODnet verschmiert dort Land und Wasser */ }[];
  /** Becken hat an der gemeinsamen Kante Punkte, die im See fehlen: dort einfügen, sonst bleibt die Einfahrt zu (Hindeloopen) */
  naht?: true;
  /** Hafen an einem Kanal, keine Küstenlinie im Ausschnitt: Der Ausschnitt ist Land, alle Wasserflächen (wie `becken`) werden herausgeschnitten */
  binnen?: boolean;
  /** Wo das Wasser aus einem Rechteck aus Land gestanzt ist (`binnen`, `becken`, `see`): Am Kartenrand bleibt das Wasser offen statt durch 2 m Land geschlossen (rand-oeffnen.ts) */
  offen?: true;
  /** weitere Wasserflächen (Way-Nummer), die zum Hafen gehören, aber nicht als Hafenbecken eingetragen sind */
  auchWasser?: number[];
  /** Kajen, die in der Karte als Steg (man_made=pier) eingetragen sind: Mauerwerk statt Holz (Way-Nummer) */
  kaje?: number[];
  /** Klappbrücken: Wasserfläche darunter (Way-Nummer) und Höhe über Wasser (m); immer geschlossen, also ein festes Hindernis */
  bruecken?: Record<number, number>;
  /** Steg (Way-Nummer) endet in der Karte kurz vor dem Ufer: diesen Punkt (m) am näheren Ende anfügen */
  anschluss?: Record<number, P>;
  /** feste niedrige Brücken als Hindernis, wo sie in OpenStreetMap nur Straßen sind: Mittellinie, Breite und Höhe (m) */
  querung?: { line: P[]; w: number; h: number }[];
  /** Lichtfarbe einer Bake (Knotennummer), wo OpenStreetMap der Farbe des Zeichens widerspricht */
  lichtFarbe?: Record<number, string>;
  /** Schären: Felsstellen zum Festmachen mit dem Bug suchen (scripts/felsstellen.ts), braucht `fein.lm` */
  felsstellen?: true;
  /** Stege, die als ein verzweigter Umriss eingetragen sind (Way-Nummer): Mittellinien mit Breite, aus dem Umriss abgelesen – nur an Linien entstehen Liegeplätze */
  mitten?: Record<number, { w: number; line: P[] }[]>;
}

const nullpunkt = (d: Def): [number, number] => d.ursprung ?? [(d.bbox[0] + d.bbox[2]) / 2, (d.bbox[1] + d.bbox[3]) / 2];

const HARBORS: Def[] = [
  { id: 'aeroeskoebing', name: 'Ærøskøbing', bbox: [54.8855, 10.4000, 54.9000, 10.4260], harbourDepth: 3.0, bloecke: true, ddm: 'suedsee', ursprung: [54.892200, 10.412650], stadt: 40, fein: { ufer: 12, feuer: 'suedsee' } },
  { id: 'marstal', name: 'Marstal', bbox: [54.8395, 10.5100, 54.8605, 10.5390], harbourDepth: 3.5, ddm: 'suedsee', ursprung: [54.848350, 10.529750], stadt: 40, fein: { ufer: 12, feuer: 'suedsee' }, bloecke: true }, // nach Norden bis über die Einfahrt an der Werft
  { id: 'faaborg', name: 'Faaborg', bbox: [55.0880, 10.2230, 55.1020, 10.2520], harbourDepth: 3.5, ddm: 'suedsee', ursprung: [55.095300, 10.234700], stadt: 40, fein: { ufer: 12, feuer: 'suedsee' }, bloecke: true, ohne: [586254782] },
  // Gammel Havn und Nyhavn am engen Belt, südlich der neuen und westlich der alten Brücke
  { id: 'middelfart', name: 'Middelfart (Gammel Havn)', bbox: [55.5025, 9.7150, 55.5145, 9.7420], harbourDepth: 3.5, ddm: 'middelfart', stadt: 40, fein: { ufer: 12, feuer: 'daenemark' }, bloecke: true },
  { id: 'kongebro', name: 'Kongebro', bbox: [55.5060, 9.6960, 55.5190, 9.7230], harbourDepth: 2.5, ddm: 'kongebro', stadt: 40, fein: { ufer: 12, feuer: 'daenemark' }, ohne: [206233684, 206233685, 206233686] }, // Pfeiler der alten Brücke, eigens gebaut
  { id: 'middelfart-marina', name: 'Middelfart (Marina)', bbox: [55.4855, 9.7130, 55.4985, 9.7370], harbourDepth: 3.0, ddm: 'middelfart-marina', stadt: 40, fein: { ufer: 12, feuer: 'daenemark' } },
  // Flensburger Förde. Deutsche Seite: Tiefen aus EMODnet (Danmarks Dybdemodel endet an der Grenze), im Hafen Richtwerte
  { id: 'flensburg', name: 'Flensburg', bbox: [54.7850, 9.4240, 54.8000, 9.4480], harbourDepth: 4.0, stadt: 40, fein: { ufer: 12, feuer: 'foerde' }, bloecke: true, ohne: [626918643, 626918644] }, // „Alexandra“ und „Gesine“ stehen als Haus in der Karte
  { id: 'bockholmwik', name: 'Bockholmwik', bbox: [54.8240, 9.6020, 54.8380, 9.6290], harbourDepth: 2.5, stadt: 40, fein: { ufer: 12, feuer: 'foerde' } },
  { id: 'langballigau', name: 'Langballigau', bbox: [54.8145, 9.6400, 54.8290, 9.6660], harbourDepth: 2.5, stadt: 40, fein: { ufer: 12, feuer: 'foerde' } },
  { id: 'gelting', name: 'Gelting', bbox: [54.7470, 9.8450, 54.7640, 9.8830], harbourDepth: 2.8, stadt: 40, fein: { ufer: 12, feuer: 'foerde' } },
  // Mündung der Schlei: Lotseninsel mit dem kleinen Hafen, Molen und Leuchtturm; Maasholm liegt drinnen auf seiner Halbinsel
  { id: 'schleimuende', name: 'Schleimünde', bbox: [54.6640, 10.0180, 54.6795, 10.0450], harbourDepth: 2.5, becken: true, naht: true, offen: true, auchWasser: [2340930], stadt: 40, fein: { ufer: 12, feuer: 'foerde' } },
  { id: 'maasholm', name: 'Maasholm', bbox: [54.6775, 9.9790, 54.6915, 10.0060], harbourDepth: 2.8, see: 2340930, becken: true, auchWasser: [26602924], stadt: 40, fein: { ufer: 12, feuer: 'foerde' } },
  { id: 'quellental', name: 'Glücksburg', bbox: [54.8310, 9.5080, 54.8460, 9.5370], harbourDepth: 2.5, stadt: 40, fein: { ufer: 12, feuer: 'foerde' } },
  { id: 'ochseninseln', name: 'Ochseninseln', bbox: [54.8480, 9.4830, 54.8670, 9.5230], harbourDepth: 2.5, ddm: 'ochseninseln', stadt: 40,
    // Store Okseø 18 m, Lille Okseø 8 m (lex.dk/Okseøerne, gesehen 2026-12-28)
    fein: { ufer: 12, feuer: 'foerde', hoechst: [[420, 20, 330, 18], [0, 10, 220, 8]] } },
  { id: 'egernsund', name: 'Egernsund', bbox: [54.8990, 9.5870, 54.9170, 9.6170], harbourDepth: 3.0, ddm: 'egernsund', stadt: 40, fein: { ufer: 12, feuer: 'foerde' } },
  { id: 'graasten', name: 'Gråsten', bbox: [54.9105, 9.5830, 54.9275, 9.6120], harbourDepth: 3.0, ddm: 'graasten', stadt: 40, fein: { ufer: 12, feuer: 'foerde' }, bloecke: true },
  { id: 'marinaminde', name: 'Marina Minde', bbox: [54.8880, 9.6010, 54.9030, 9.6320], harbourDepth: 3.0, ddm: 'marinaminde', stadt: 40, fein: { ufer: 12, feuer: 'foerde' } },
  { id: 'hoeruphav', name: 'Høruphav', bbox: [54.8990, 9.8750, 54.9130, 9.9030], harbourDepth: 3.0, ddm: 'hoeruphav', stadt: 40, fein: { ufer: 12, feuer: 'foerde' } },
  { id: 'soenderborg', name: 'Sønderborg', bbox: [54.8930, 9.7760, 54.9130, 9.8060], harbourDepth: 3.0, ddm: 'soenderborg', ursprung: [54.898500, 9.795000], stadt: 40, fein: { ufer: 12, feuer: 'daenemark' }, bloecke: true, ohne: [2415351] },
  // Stadthafen: vom Schloss durch die Klappbrücke bis in den Alssund an der Marina Verdens Ende
  { id: 'soenderborg-stadt', name: 'Sønderborg (Stadthafen)', bbox: [54.9040, 9.7690, 54.9195, 9.7945], harbourDepth: 5.0, ddm: 'soenderborg-stadt', ursprung: [54.908500, 9.785000], stadt: 40, fein: { ufer: 12, feuer: 'daenemark' }, bloecke: true, ohne: [2415351] },
  { id: 'bagenkop', name: 'Bagenkop', bbox: [54.7455, 10.6620, 54.7580, 10.6860], harbourDepth: 3.5, ddm: 'bagenkop', ursprung: [54.752100, 10.673250], stadt: 40, fein: { ufer: 12, feuer: 'suedsee' } },
  { id: 'birkholm', name: 'Birkholm', bbox: [54.9240, 10.4925, 54.9350, 10.5110], harbourDepth: 2.0, ddm: 'suedsee', nurIm: [[-1, -26], [-26, -4], [-6, 44], [4, 41], [24, 27], [27, -4], [14, -35], [6, -34]], ursprung: [54.927250, 10.499250], stadt: 40, fein: { ufer: 12, feuer: 'suedsee' } },
  { id: 'svendborg', name: 'Svendborg', bbox: [55.0470, 10.5985, 55.0650, 10.6260], harbourDepth: 3.0, ddm: 'suedsee', ursprung: [55.053000, 10.611500], stadt: 40, fein: { ufer: 12, feuer: 'suedsee' }, bloecke: true },
  // Bohuslän (Q3b): Höhen aus Lantmäteriet, Tiefen aus EMODnet (Sjöfartsverket gibt seine nicht frei), Hafentiefe Richtwert
  { id: 'karingon', name: 'Käringön', bbox: [58.1030, 11.3520, 58.1150, 11.3790], harbourDepth: 4.0, /* Gästehafen rund 4 m (orust.se, svalla.se, gelesen 2027-01-01) */ felskueste: true, stadt: 40, fein: { ufer: 4, lm: true }, felsstellen: true, anschluss: { 1530403377: [-368.1, 172.0], 1530403378: [-368.8, 169.3] } },
  // Gästehafen 1,5 bis 3,5 m (orust.se, svalla.se, gelesen 2027-01-02); Richtwert in der Mitte der Spanne
  { id: 'gullholmen', name: 'Gullholmen', bbox: [58.1720, 11.3900, 58.1860, 11.4200], harbourDepth: 2.8, felskueste: true, stadt: 40, fein: { ufer: 4, lm: true }, felsstellen: true },
  // Naturhafen zwischen Härmanö, Roparen und Slipestenen: Boje der SXK, Bolzen im Fels (svenskhamnguide.se, gelesen 2027-01-02); Tiefe Richtwert
  { id: 'roparen', name: 'Roparen', bbox: [58.1360, 11.3650, 58.1500, 11.3950], harbourDepth: 5.0, felskueste: true, stadt: 30, fein: { ufer: 4, lm: true }, felsstellen: true },
  { id: 'lyoe', name: 'Lyø', bbox: [55.0405, 10.1450, 55.0560, 10.1700], harbourDepth: 2.5, ddm: 'suedsee', ursprung: [55.051750, 10.158000], stadt: 40, fein: { ufer: 12, feuer: 'suedsee' } },
  // innere Bucht vom Durchlass bei Sv. Katarina bis zum Amphitheater; Rohdaten bis zu den Feuern der Einfahrt
  { id: 'pula', name: 'Pula', bbox: [44.8665, 13.8195, 44.8830, 13.8530], harbourDepth: 5.0, bloecke: true, ohne: [8832141, 9425201], holen: [44.862, 13.785, 44.900, 13.855], stadt: 60, fein: { ufer: 12, feuer: 'adria' } },
  // Stadthafen vor dem Diokletianpalast, Fährhafen und ACI Marina in einem Becken; nach Süden bis vor die beiden Molenköpfe
  { id: 'split', name: 'Split', bbox: [43.4965, 16.4225, 43.5115, 16.4465], harbourDepth: 5.0, holen: [43.488, 16.405, 43.514, 16.455], stadt: 50, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // Altstadtinsel zwischen Festland und Čiovo, ACI Marina gegenüber; Segler kommen von Westen (feste Brücke nach Čiovo)
  { id: 'trogir', name: 'Trogir', bbox: [43.5085, 16.2360, 43.5205, 16.2590], harbourDepth: 4.0, holen: [43.495, 16.200, 43.525, 16.265], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true,
    // Brücken nach Čiovo (Durchfahrt 2,4 bis 2,8 m je nach Quelle) und zum Festland; Lage aus dem Stadtplan abgelesen
    querung: [{ line: [[243, 116], [247, -4]], w: 9, h: 2.6 }, { line: [[232, 380], [234, 405]], w: 9, h: 2.2 }],
    // grüne Baken an der Steuerbordseite, das Licht ist dort als rot eingetragen (2026-12-27)
    lichtFarbe: { 3329142350: 'G', 3743353585: 'G' } },
  // Stadtbucht mit der Riva, dem Platz und der Festung am Hang; nach Süden bis vor die Insel Galešnik
  { id: 'palmizana', name: 'Palmižana', bbox: [43.1555, 16.3800, 43.1690, 16.4080], harbourDepth: 5.0, stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, anschluss: { 40773886: [-126, 25], 40773885: [-113, -19] } },
  { id: 'hvar', name: 'Hvar', bbox: [43.1640, 16.4290, 43.1765, 16.4500], harbourDepth: 5.0, holen: [43.150, 16.400, 43.180, 16.460], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // Bucht Sv. Juraj mit der Riva im Westen und dem Ortsteil Kut im Osten
  { id: 'vis', name: 'Vis', bbox: [43.0535, 16.1750, 43.0720, 16.2010], harbourDepth: 4.0, holen: [43.050, 16.170, 43.085, 16.215], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // offene Westbucht der Insel Vis, Ort und Mole im Osten
  { id: 'komiza', name: 'Komiža', bbox: [43.0370, 16.0770, 43.0510, 16.0970], harbourDepth: 4.0, holen: [43.030, 16.060, 43.058, 16.102], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // schmale Bucht an der Westspitze von Brač, zwei Marinas und der Stadtkai
  { id: 'milna', name: 'Milna', bbox: [43.3210, 16.4320, 43.3350, 16.4570], harbourDepth: 4.0, holen: [43.315, 16.420, 43.340, 16.462], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // Altstadt auf der Halbinsel am Pelješki-Kanal, ACI Marina östlich davon
  { id: 'korcula', name: 'Korčula', bbox: [42.9550, 17.1260, 42.9680, 17.1480], harbourDepth: 4.0, holen: [42.948, 17.115, 42.976, 17.160], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // lange Bucht im Norden von Hvar, Stadtkai am Ende
  { id: 'starigrad', name: 'Stari Grad', bbox: [43.1790, 16.5750, 43.1920, 16.6030], harbourDepth: 4.0, holen: [43.170, 16.560, 43.200, 16.612], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // schmaler Meeresarm mit der Wehrkirche, ACI Marina davor
  { id: 'vrboska', name: 'Vrboska', bbox: [43.1755, 16.6640, 43.1860, 16.6900], harbourDepth: 3.0, holen: [43.170, 16.655, 43.192, 16.705], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // offene Südküste von Brač, kleiner Hafen hinter der Mole
  { id: 'bol', name: 'Bol', bbox: [43.2540, 16.6450, 43.2660, 16.6680], harbourDepth: 3.0, holen: [43.250, 16.625, 43.270, 16.675], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // Westspitze von Šolta mit Schloss und Marina, davor sieben Inselchen
  { id: 'maslinica', name: 'Maslinica', bbox: [43.3925, 16.1960, 43.4030, 16.2150], harbourDepth: 4.0, holen: [43.388, 16.180, 43.408, 16.220], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // Ankerbuchten um Split: Šolta, Pakleni-Inseln, Vis, Drvenik, Brač (Lage der Buchten aus OpenStreetMap)
  { id: 'sesula', name: 'Šešula', bbox: [43.3880, 16.2010, 43.3975, 16.2155], harbourDepth: 5.0, stadt: 30, fein: { ufer: 12, feuer: 'adria' }, felskueste: 9 },
  { id: 'vinogradisce', name: 'Vinogradišće', bbox: [43.1500, 16.3810, 43.1610, 16.3980], harbourDepth: 5.0, stadt: 30, fein: { ufer: 12, feuer: 'adria' }, felskueste: 9 },
  { id: 'stoncica', name: 'Stončica', bbox: [43.0640, 16.2380, 43.0755, 16.2580], harbourDepth: 5.0, stadt: 30, fein: { ufer: 12, feuer: 'adria' }, felskueste: 9 },
  { id: 'stiniva', name: 'Stiniva', bbox: [43.0145, 16.1640, 43.0240, 16.1800], harbourDepth: 5.0, stadt: 30, fein: { ufer: 9, klippe: 40, feuer: 'adria' }, /* Felswände bis ans Wasser, nach Fotos geschätzt */ steil: { breit: 12, hoch: 1.3 }, felskueste: 9 },
  { id: 'krknjasi', name: 'Krknjaši', bbox: [43.4330, 16.1660, 43.4450, 16.1880], harbourDepth: 4.0, stadt: 30, fein: { ufer: 12, feuer: 'adria' }, felskueste: 9 },
  { id: 'lucice', name: 'Lučice', bbox: [43.3000, 16.4380, 43.3130, 16.4560], harbourDepth: 5.0, stadt: 30, fein: { ufer: 12, feuer: 'adria' }, felskueste: 9 },
  // Revier Dubrovnik
  // alter Hafen unter den Stadtmauern, Molo Porporela und Festung Sv. Ivan; davor Lokrum
  { id: 'dubrovnik', name: 'Dubrovnik (alter Hafen)', bbox: [42.635, 18.101, 42.6475, 18.124], harbourDepth: 5.0, holen: [42.625, 18.09, 42.655, 18.135], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // Hafenbucht westlich der Altstadt: Stadtkai, Fähren und Kreuzfahrer, im Norden die Franjo-Tuđman-Brücke
  { id: 'gruz', name: 'Dubrovnik-Gruž', bbox: [42.653, 18.072, 42.669, 18.096], harbourDepth: 5.0, holen: [42.64, 18.055, 42.68, 18.11], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // ACI Marina am Ende der Rijeka Dubrovačka, dem Mündungsarm der Ombla
  { id: 'komolac', name: 'Komolac (ACI Marina)', bbox: [42.664, 18.113, 42.676, 18.137], harbourDepth: 4.0, holen: [42.658, 18.095, 42.682, 18.145], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // zwei Buchten beiderseits der Altstadt-Halbinsel Rat
  { id: 'cavtat', name: 'Cavtat', bbox: [42.5755, 18.207, 42.589, 18.229], harbourDepth: 4.0, holen: [42.568, 18.195, 42.597, 18.24], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // Westbucht von Šipan, Ort und Kai am Ende
  { id: 'sipan', name: 'Šipanska Luka', bbox: [42.722, 17.852, 42.735, 17.876], harbourDepth: 4.0, holen: [42.715, 17.84, 42.742, 17.885], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // Bucht im Nordwesten von Lopud mit Kloster und Sandstrand
  { id: 'lopud', name: 'Lopud', bbox: [42.68, 17.934, 42.693, 17.956], harbourDepth: 4.0, holen: [42.672, 17.92, 42.7, 17.965], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // Nordbucht im Nationalpark Mljet, römischer Palast am Ufer
  { id: 'polace', name: 'Polače', bbox: [42.782, 17.365, 42.794, 17.389], harbourDepth: 4.0, holen: [42.775, 17.35, 42.802, 17.405], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // Westspitze von Mljet, Kai vor dem Hotel, davor Inselchen
  { id: 'pomena', name: 'Pomena', bbox: [42.782, 17.331, 42.794, 17.353], harbourDepth: 4.0, holen: [42.775, 17.32, 42.802, 17.362], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // runde Bucht mit enger Einfahrt an der Nordküste von Mljet, Stege der Wirtshäuser
  { id: 'okuklje', name: 'Okuklje', bbox: [42.7205, 17.662, 42.7325, 17.686], harbourDepth: 4.0, holen: [42.714, 17.652, 42.74, 17.695], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // fast geschlossene Südbucht von Lastovo, Leuchtturm Struga an der Einfahrt
  { id: 'skrivenaluka', name: 'Skrivena Luka', bbox: [42.7225, 16.878, 42.737, 16.9], harbourDepth: 5.0, holen: [42.715, 16.868, 42.745, 16.91], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  // Nordbucht von Lastovo hinter einer Insel, Stege der Wirtshäuser
  { id: 'zaklopatica', name: 'Zaklopatica', bbox: [42.7675, 16.865, 42.779, 16.887], harbourDepth: 4.0, holen: [42.76, 16.852, 42.787, 16.898], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, bloecke: true },
  { id: 'rovinj', name: 'Rovinj', bbox: [45.0725, 13.6225, 45.0865, 13.6425], harbourDepth: 5.0, stadt: 40, fein: { ufer: 12, feuer: 'adria' }, ohne: [297785257],
    mitten: {
      // ACI-Marina, Weststeg (zugleich Wellenbrecher) mit zwei Fingern
      228027343: [{ w: 11.5, line: [[199, -588], [80.5, -461.5]] }, { w: 15, line: [[83, -462.5], [51, -368.5]] }, { w: 11, line: [[50, -373.5], [87, -346.5]] }, { w: 4.3, line: [[80, -430], [121.4, -387.6]] }, { w: 4.2, line: [[120.7, -495.5], [177.3, -441.4]] }],
      // Oststeg mit zwei Fingern und dem Zugang vom Ufer
      681362926: [{ w: 9, line: [[137.5, -340.5], [155, -304]] }, { w: 8, line: [[154, -304], [278, -232]] }, { w: 8, line: [[211.6, -276.7], [239.7, -323]] }, { w: 5, line: [[304, -354.5], [243, -326]] }, { w: 4.5, line: [[243.5, -323], [284, -281.4]] }, { w: 3.5, line: [[238.6, -327.3], [185, -382.2]] }],
    } },
  // ferne Feuer an der Einfahrt der Bucht im Nordwesten
  { id: 'losinj', name: 'Mali Lošinj', bbox: [44.5285, 14.4480, 44.5480, 14.4760], harbourDepth: 5.0, bloecke: true, holen: [44.526, 14.405, 44.575, 14.479], stadt: 40, fein: { ufer: 12, feuer: 'adria' } },
  { id: 'cres', name: 'Cres', bbox: [44.9450, 14.3950, 44.9640, 14.4200], harbourDepth: 4.0, holen: [44.935, 14.370, 44.975, 14.424], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, ohne: [356899963, 356906245, 358229321] },
  { id: 'rab', name: 'Rab', bbox: [44.7470, 14.7480, 44.7620, 14.7760], harbourDepth: 4.0, bloecke: true, holen: [44.735, 14.740, 44.770, 14.790], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, ohne: [16228118, 16228119, 791493606, 791512464, 791823002, 798145784] },
  { id: 'krk', name: 'Krk', bbox: [45.0170, 14.5650, 45.0300, 14.5860], harbourDepth: 4.0, bloecke: true, holen: [45.005, 14.555, 45.034, 14.595], stadt: 40, fein: { ufer: 12, feuer: 'adria' }, felskueste: true, ohne: [4716858, 334186271, 374530332] },
  { id: 'ilovik', name: 'Ilovik', bbox: [44.4560, 14.5380, 44.4720, 14.5640], harbourDepth: 3.0, holen: [44.450, 14.525, 44.480, 14.575], stadt: 30, fein: { ufer: 12, feuer: 'adria' }, felskueste: true },
  { id: 'krivica', name: 'Krivica', bbox: [44.4930, 14.4850, 44.5030, 14.5000], harbourDepth: 5.0, stadt: 30, fein: { ufer: 12, feuer: 'adria' }, felskueste: 9 },
  { id: 'balvanida', name: 'Balvanida', bbox: [44.4860, 14.4900, 44.4960, 14.5060], harbourDepth: 5.0, stadt: 30, fein: { ufer: 12, feuer: 'adria' }, felskueste: 9 },
  // Wasserstände: LAT Oudeschild −1,17 m, Vlieland und West-Terschelling −1,48 m NAP; IJsselmeer und Markermeer Wintermittel −0,25 m NAP (Belege: docs/data.md)
  { id: 'oudeschild', name: 'Oudeschild', bbox: [53.0362, 4.84845, 53.0478, 4.86405], harbourDepth: 3.0, fein: { ufer: 12, flach: true, feuer: 'niederlande' }, rws: { netz: [], stand: -1.17 },
    // Hafen hinter dem Deich; das 20-m-Raster zeigt darin Landhöhen
    nurIm: [[290, 562], [300, 492], [262, 362], [210, 275], [172, 245], [165, 180], [108, 40], [8, -88], [-85, -160], [-186, -195], [-267, -237], [-274, -277], [-206, -304], [-220, -341], [-321, -331], [-472, -331], [-462, -190], [-327, -190], [-240, 152], [-52, 152], [28, 280], [149, 448]], becken: true },
  { id: 'vlieland', name: 'Vlieland', bbox: [53.2900, 5.0715, 53.3010, 5.0985], ursprung: [53.2955, 5.08925], harbourDepth: 2.8, fein: { ufer: 12, feuer: 'niederlande' }, rws: { netz: ['NN_waddenzee'], stand: -1.48 },
    // Hafenbecken; das 20-m-Raster mittelt an seinen Rändern die Höhe von Mole und Kai
    nurIm: [[-213, 208], [-129, 282], [-38, 276], [96, 148], [170, 61], [130, -26], [170, -87], [150, -90], [73, 7], [-11, 98], [-112, 141], [-203, 155]] },
  { id: 'terschelling', name: 'West-Terschelling', bbox: [53.3500, 5.2050, 53.3660, 5.2320], harbourDepth: 2.8, fein: { ufer: 12, feuer: 'niederlande' }, rws: { netz: ['NN_waddenzee'], stand: -1.48 },
    // Waddenhaven und Kai davor; an den Rändern wie Vlieland
    nurIm: [[164, 777], [473, 865], [513, 861], [506, 734], [412, 693], [264, 653], [261, 593], [211, 539], [110, 418], [43, 297], [3, 173], [-4, 89], [-91, 62], [-115, 123], [-48, 448], [26, 455], [110, 599], [164, 673]], stadt: 40, ohne: [270707952] },
  { id: 'enkhuizen', name: 'Enkhuizen', bbox: [52.6975, 5.2880, 52.7085, 5.3100], harbourDepth: 3.0, rws: { netz: ['MN_noord'], stand: -0.25 }, see: 945096, stadt: 60, fein: { ufer: 12, flach: true, feuer: 'niederlande' }, ohne: [276265474] },
  // Oosterhaven, Middenhaven, Westerhaven (hinter der Kwikkelsbrug, 1,7 m) und die Marina im Regatta Center
  // Krabbersgat südlich der Stadt: Naviduct zwischen IJsselmeer und Markermeer mit den Leitdämmen davor
  { id: 'enkhuizen-naviduct', name: 'Enkhuizen (Naviduct)', bbox: [52.6835, 5.2805, 52.7000, 5.3045], ursprung: [52.69175, 5.29475], harbourDepth: 3.5, rws: { netz: ['MN_noord'], stand: -0.25 }, see: 945096, zweiterSee: 49368, becken: true, naht: true, offen: true, auchWasser: [280277056, 280277057], stadt: 60, fein: { ufer: 12, flach: true, feuer: 'niederlande' } },
  { id: 'medemblik', name: 'Medemblik', bbox: [52.7672, 5.1025, 52.7770, 5.1235], harbourDepth: 3.0, rws: { netz: [], stand: -0.25 }, see: 945096, auchWasser: [90326545], bruecken: { 1013202369: 1.7 }, stadt: 60, fein: { ufer: 12, flach: true, feuer: 'niederlande' },
    // Fingerstege im Middenhaven
    mitten: { 115704319: [{ w: 1.7, line: [[-196.2, -264.8], [-231.4, -213.2]] }], 115704320: [{ w: 1.6, line: [[-220.6, -281.5], [-255.0, -231.1]] }], 849075935: [{ w: 1.7, line: [[-169.1, -246.3], [-205.5, -193.5]] }], 849075936: [{ w: 1.7, line: [[-107.3, -204.1], [-145.9, -148.0]] }], 849075937: [{ w: 1.6, line: [[-139.7, -226.3], [-177.2, -171.7]] }], 1105069062: [{ w: 1.4, line: [[-37.9, -157.3], [-78.9, -97.5]] }], 1105069063: [{ w: 1.5, line: [[-1.2, -131.9], [-43.4, -71.2]] }], 1105069064: [{ w: 1.5, line: [[-73.3, -181.5], [-112.9, -123.1]] }] } },
  // Lemstersluis im Ort und die Zijlroede dahinter; die Prinses Margrietsluis liegt außerhalb
  { id: 'lemmer', name: 'Lemmer', bbox: [52.8342, 5.6900, 52.8495, 5.7200], harbourDepth: 2.5, offen: true, fein: { ufer: 12, flach: true, feuer: 'niederlande' }, rws: { netz: [], stand: -0.25 }, see: 945096, auchWasser: [422928438, 84794995, 84795159, 84794962, 84794815] },
  // Johan Frisosluis mit beiden Kammern, Kanal dahinter und die Marina daran
  { id: 'stavoren', name: 'Stavoren', bbox: [52.8690, 5.3430, 52.8905, 5.3740], harbourDepth: 3.0, offen: true, fein: { ufer: 12, flach: true, feuer: 'niederlande' }, rws: { netz: [], stand: -0.25 }, see: 945096, auchWasser: [6430742, 476677033, 854944804, 84789542],
    // geschlossene Tore der Südkammer (Lage aus OpenStreetMap), sie ist nicht zu befahren
    querung: [{ line: [[263.1, -142.2], [264.6, -134]], w: 0.7, h: 1.6 }, { line: [[334.3, -114.6], [337.3, -122.2]], w: 0.7, h: 1.6 }] },
  { id: 'dyvig', name: 'Dyvig', bbox: [55.0280, 9.6720, 55.0520, 9.7220], harbourDepth: 2.5, ddm: 'dyvig', ursprung: [55.039250, 9.695500], stadt: 30, fein: { ufer: 12, feuer: 'daenemark' } },
  { id: 'korshavn', name: 'Korshavn', bbox: [55.5959, 10.5878, 55.6208, 10.6283], harbourDepth: 2.5, ddm: 'korshavn', ursprung: [55.604500, 10.614000], stadt: 30, fein: { ufer: 12, feuer: 'daenemark' }, steil: { breit: 14, hoch: 1.8 },
    // T-Steg des Segelclubs und Fischersteg davor
    mitten: { 849611813: [{ w: 3, line: [[-361.8, -17.9], [-301.6, 4.2]] }, { w: 2.6, line: [[-309.8, 31], [-295, -8.1]] }], 849611815: [{ w: 2.4, line: [[-309.2, -39], [-301.7, -36.8]] }, { w: 2.4, line: [[-289.4, -71.4], [-302.3, -36.6]] }, { w: 2, line: [[-296, -50], [-280, -43]] }, { w: 2, line: [[-301, -36.4], [-284.2, -28.8]] }] } },
  { id: 'thuroebund', name: 'Thurø Bund', bbox: [55.0310, 10.6480, 55.0540, 10.6970], harbourDepth: 2.5, bloecke: true, ddm: 'suedsee', ursprung: [55.042500, 10.672500], stadt: 30, fein: { ufer: 12, feuer: 'suedsee' } },
  { id: 'lindelse', name: 'Lindelse Nor', bbox: [54.8750, 10.6680, 54.8990, 10.7180], harbourDepth: 2.5, ddm: 'suedsee', ursprung: [54.887000, 10.693500], stadt: 30, fein: { ufer: 12, feuer: 'suedsee' }, steil: { breit: 40, hoch: 1.6 } },
  // Wasserstände: LAT Vlissingen −2,56 m, Cadzand −2,52 m NAP; Veerse Meer Winterstand −0,30 m, Grevelingen Mittelstand −0,20 m NAP (Belege: docs/data.md)
  { id: 'cadzand', name: 'Cadzand', bbox: [51.3755, 3.3650, 51.3845, 3.3920], harbourDepth: 2.5, fein: { ufer: 12, feuer: 'niederlande' }, rws: { netz: [], zeeland: true, stand: -2.52 },
    // vom Molenkopf bis in die Südecke; das 20-m-Raster zeigt darin gemittelte Höhen der Molen und des Strands
    nurIm: [[229, 99], [189, 76], [167, 50], [155, 20], [152, -10], [153, -44], [161, -137], [168, -137], [171, -199], [176, -219], [241, -229], [254, -235], [254, -286], [277, -288], [299, -201], [308, -129], [306, -81], [294, -46], [287, 6], [248, 26], [233, 36], [231, 44], [237, 54]] },
  { id: 'veere', name: 'Veere', bbox: [51.5430, 3.6560, 51.5570, 3.6800], harbourDepth: 3.0, offen: true, see: 1188130, seeTiefe: 6, rws: { netz: ['ZD_noord'], zeeland: true, stand: -0.3 }, auchWasser: [6284659, 46153661], ohne: [278995781], stadt: 40, fein: { ufer: 12, flach: true, feuer: 'niederlande' } },
  { id: 'zierikzee', name: 'Zierikzee', bbox: [51.6335, 3.8980, 51.6500, 3.9280], harbourDepth: 3.0, offen: true, binnen: true, auchWasser: [6285253, 46666346], ohne: [33487840, 276047341], stadt: 40, fein: { ufer: 12, flach: true, feuer: 'niederlande' } },
  { id: 'goes', name: 'Goes', bbox: [51.5030, 3.8810, 51.5170, 3.9040], harbourDepth: 2.5, binnen: true, auchWasser: [46410938, 46410945], ohne: [286905205], stadt: 40, fein: { ufer: 12, flach: true, feuer: 'niederlande' } },
  { id: 'vlissingen', name: 'Vlissingen', bbox: [51.4370, 3.5640, 51.4490, 3.5880], harbourDepth: 3.0, fein: { ufer: 12, flach: true, feuer: 'niederlande' }, becken: true, auchWasser: [127998223], rws: { netz: ['ZD_zuid'], zeeland: true, stand: -2.56 },
    // Vorhafen und Becken: gepeilt sind dort nur 1 bis 2 m unter LAT, das Hafenkino rechnet ohne Tide aber mit genau diesem Wasserstand
    nurIm: [[-5, -484], [22, -437], [45, -372], [18, -335], [-3, -284], [2, -259], [131, -152], [89, -131], [-50, -229], [-36, -279], [-61, -299], [-116, -272], [-65, -343], [-28, -367], [-29, -396]], ohne: [276968068], stadt: 40 },
  // Buitenhaven an der Westerschelde, beide Schleusenkammern und der Kanaal door Walcheren mit dem Yachthafen Schelde; der Hafen im Zentrum ist ein eigener Eintrag
  { id: 'vlissingen-sluis', name: 'Vlissingen (Schleuse)', bbox: [51.4380, 3.5852, 51.4498, 3.6084], harbourDepth: 4.0, becken: true, naht: true, offen: true, auchWasser: [11206585, 480922703, 491657971], rws: { netz: ['ZD_zuid'], zeeland: true, stand: -2.56 }, stadt: 40, fein: { ufer: 12, flach: true, feuer: 'niederlande' },
    // Der zweite Ponton am Fähranleger hängt am ersten; der Leitsteg vor der Schleuse beginnt am Ufer
    mitten: { 581207809: [{ w: 7, line: [[80, 14], [124, 15]] }] }, anschluss: { 581207808: [24, 0] } },
  { id: 'brouwershaven', name: 'Brouwershaven', bbox: [51.7210, 3.9000, 51.7370, 3.9260], harbourDepth: 2.5, see: 940363, seeTiefe: 5, rws: { netz: ['ZD_noord'], zeeland: true, stand: -0.2 }, ohne: [276104647], stadt: 40, fein: { ufer: 12, flach: true, feuer: 'niederlande' } },
  { id: 'haringvreter', name: 'Haringvreter', bbox: [51.5430, 3.6780, 51.5580, 3.7060], harbourDepth: 2.5, see: 1188130, seeTiefe: 6, rws: { netz: ['ZD_noord'], zeeland: true, stand: -0.3 }, stadt: 40, fein: { ufer: 12, flach: true, feuer: 'niederlande' } },
  { id: 'norderney', name: 'Norderney', bbox: [53.6930, 7.1500, 53.7100, 7.1800], harbourDepth: 2.5, stadt: 40, fein: { ufer: 12, feuer: 'nordsee' } },
  { id: 'hoernum', name: 'Hörnum', bbox: [54.7500, 8.2800, 54.7690, 8.3080], harbourDepth: 2.5, ohne: [198473719], stadt: 40, fein: { ufer: 12, feuer: 'nordsee' } },
  { id: 'hooksiel', name: 'Hooksiel', bbox: [53.6290, 8.0340, 53.6395, 8.0600], harbourDepth: 3.0, see: 949303, seeTiefe: 4, stadt: 40, fein: { ufer: 12, feuer: 'nordsee' } },
  // Vorhafen an der Jade, Seeschleuse und das östliche Ende des Hooksmeers mit der Werft; der Ort selbst liegt 2 km westlich (hooksiel)
  { id: 'hooksiel-aussen', name: 'Hooksiel (Außenhafen)', bbox: [53.6380, 8.0735, 53.6475, 8.0945], harbourDepth: 3.0, becken: true, naht: true, offen: true, auchWasser: [949303],
    // Die Kaimauer ist in der Karte zugleich Küstenlinie und liefe als Steg quer durch die Schleuse
    mitten: { 541664847: [] }, kaje: [505798762],
    beckentiefe: [{ pts: [[-692, -524], [-260, -524], [-260, -165], [-692, -165]], tiefe: 3, fest: true }, { pts: [[-185, -50], [-100, -160], [150, -40], [165, 85], [10, 110]], tiefe: 3, fest: true }], stadt: 40, fein: { ufer: 12, feuer: 'nordsee' } },
  { id: 'troense', name: 'Troense', bbox: [55.0290, 10.6355, 55.0450, 10.6625], harbourDepth: 2.5, bloecke: true, ddm: 'suedsee', stadt: 40, fein: { ufer: 12, feuer: 'suedsee' } },
  { id: 'kerteminde', name: 'Kerteminde', bbox: [55.4435, 10.6515, 55.4595, 10.6785], harbourDepth: 3.0, ddm: 'kerteminde', stadt: 40, fein: { ufer: 12, feuer: 'daenemark' }, bloecke: true },
  { id: 'hoorn', name: 'Hoorn', bbox: [52.6285, 5.0485, 52.6445, 5.0755], harbourDepth: 2.8, rws: { netz: [], stand: -0.25 }, ohne: [274859396], see: 49368, seeTiefe: 3.5, becken: true, stadt: 40, fein: { ufer: 12, flach: true, feuer: 'niederlande' } },
  { id: 'hindeloopen', name: 'Hindeloopen', bbox: [52.9370, 5.3865, 52.9530, 5.4135], harbourDepth: 2.5, rws: { netz: ['MN_noord'], stand: -0.25 }, see: 945096, becken: true, naht: true, stadt: 40, fein: { ufer: 12, flach: true, feuer: 'niederlande' } },
  // Ausschnitt bis zur Altstadt mit der Gertrudiskerk; die Wasserfläche reicht von der Marina durch das It Soal bis vor die Zeesluis
  { id: 'workum', name: 'Workum', bbox: [52.9570, 5.4000, 52.9800, 5.4450], harbourDepth: 2.5, rws: { netz: ['MN_noord'], stand: -0.25 }, ursprung: [52.966000, 5.419750], see: 945096, auchWasser: [83859796], ohne: [293110652, 293115062, 293114474, 517221886], stadt: 60, fein: { ufer: 12, flach: true, feuer: 'niederlande' } },
  { id: 'middelburg', name: 'Middelburg', bbox: [51.4905, 3.6045, 51.5065, 3.6315], harbourDepth: 3.0, binnen: true, seeTiefe: 5.5, auchWasser: [10843736, 11206585], stadt: 40, fein: { ufer: 12, flach: true, feuer: 'niederlande' } },
  { id: 'greetsiel', name: 'Greetsiel', bbox: [53.4930, 7.0825, 53.5090, 7.1095], harbourDepth: 2.4, offen: true, bloecke: true, binnen: true, seeTiefe: 3, ohne: [318964721, 318964896], auchWasser: [38079871, 171647606, 306300255, 330153316, 545221399, 545221403, 2586970, 4777795], stadt: 40, fein: { ufer: 12, feuer: 'nordsee' } },
  { id: 'vrsar', name: 'Vrsar', bbox: [45.1420, 13.5855, 45.1580, 13.6125], harbourDepth: 4.0, bloecke: true, felskueste: true, ohne: [232303181], stadt: 40, fein: { ufer: 12, feuer: 'adria' } },
  { id: 'velilosinj', name: 'Veli Lošinj und Rovenska', bbox: [44.5145, 14.4955, 44.5275, 14.5145], harbourDepth: 3.5, felskueste: true, ohne: [441173214, 1118057685], stadt: 40, fein: { ufer: 12, feuer: 'adria' } },
  { id: 'omoe', name: 'Omø', bbox: [55.1620, 11.1455, 55.1780, 11.1725], harbourDepth: 2.5, ddm: 'omoe', stadt: 40, fein: { ufer: 12, feuer: 'daenemark' } },
  { id: 'agersoe', name: 'Agersø', bbox: [55.2035, 11.1855, 55.2195, 11.2125], harbourDepth: 2.5, ddm: 'agersoe', ohne: [99052401], stadt: 40, fein: { ufer: 12, feuer: 'daenemark' } },
  { id: 'vejroe', name: 'Vejrø', bbox: [55.0275, 11.3605, 55.0435, 11.3875], harbourDepth: 2.5, ddm: 'vejroe', stadt: 40, fein: { ufer: 12, feuer: 'daenemark' } },
  { id: 'femoe', name: 'Femø', bbox: [54.9650, 11.5025, 54.9810, 11.5295], harbourDepth: 2.5, bloecke: true, ddm: 'femoe', stadt: 40, fein: { ufer: 12, feuer: 'daenemark' } },
  { id: 'dybvig', name: 'Dybvig (Fejø)', bbox: [54.9350, 11.4195, 54.9510, 11.4465], harbourDepth: 2.3, bloecke: true, ddm: 'dybvig', stadt: 40, fein: { ufer: 12, feuer: 'daenemark' } },
  { id: 'karrebaeksminde', name: 'Karrebæksminde', bbox: [55.1680, 11.6355, 55.1840, 11.6625], harbourDepth: 3.0, bloecke: true, ddm: 'karrebaeksminde', mitten: { 310543687: [{ line: [[-376, -73.5], [-349.5, -65.3], [-143, 2]], w: 2.5 }, { line: [[-143, 2], [-156, 43.5], [-213, 26]], w: 3 }] }, stadt: 40, fein: { ufer: 12, feuer: 'daenemark' } },
  { id: 'vordingborg', name: 'Vordingborg (Nordhavn)', bbox: [54.9965, 11.8985, 55.0125, 11.9255], harbourDepth: 2.3, ddm: 'vordingborg', ohne: [232096104], stadt: 40, fein: { ufer: 12, feuer: 'daenemark' }, bloecke: true },
  { id: 'stubbekoebing', name: 'Stubbekøbing', bbox: [54.8845, 12.0325, 54.9005, 12.0595], harbourDepth: 3.0, ddm: 'stubbekoebing', stadt: 40, fein: { ufer: 12, feuer: 'daenemark' } },
  { id: 'nyord', name: 'Nyord', bbox: [55.0310, 12.1815, 55.0470, 12.2085], harbourDepth: 2.0, bloecke: true, ddm: 'nyord', stadt: 40, fein: { ufer: 12, feuer: 'daenemark' } },
  // Elbe und Weser: Fluss mit Tide, im Hafen Richtwerte
  { id: 'hamburg', name: 'Hamburg (City-Sporthafen)', bbox: [53.5370, 9.9620, 53.5520, 10.0025], ursprung: [53.5445, 9.979], harbourDepth: 3.0, offen: true, ohne: [24981342], binnen: true, seeTiefe: 9, beckentiefe: [{ pts: [[-160, -70], [-50, -112], [97, -179], [141, -182], [172, -140], [200, -90], [200, -60]], tiefe: 4 }], auchWasser: [8177500, 6679987, 2956875, 8140959, 4260122, 4260664, 23478579, 23564288, 25388265, 25388748, 25388887, 25389054, 25490767, 25859616, 295231475, 25444539], stadt: 40, fein: { ufer: 12, feuer: 'nordsee' }, bloecke: true,
    // Schwimmstege des City-Sporthafens sind Flächen; Mittellinien aus den Umrissen
    mitten: { 161960990: [{ w: 4, line: [[48, -106], [50, -136]] }], 161960996: [{ w: 3.6, line: [[88, -105], [90.5, -144.5]] }], 161961000: [{ w: 3.8, line: [[127.5, -105], [130, -135]] }], 161961001: [{ w: 2.6, line: [[-48.5, -113], [96, -178]] }] } },
  { id: 'wedel', name: 'Wedel', bbox: [53.5640, 9.6600, 53.5800, 9.7000], harbourDepth: 2.5, binnen: true, offen: true, seeTiefe: 9, beckentiefe: [{ pts: [[-480, -60], [-340, -80], [-250, -112], [-75, -138], [150, -160], [230, 180], [60, 420], [-420, 420]], tiefe: 2.8 }], auchWasser: [6412874, 57500590, 56995721, 56995722], stadt: 40, fein: { ufer: 12, feuer: 'nordsee' } },
  // Weserinsel gegenüber von Brake: Strand, Anleger und Ausflugslokal
  { id: 'harriersand', name: 'Harriersand', bbox: [53.3250, 8.4862, 53.3415, 8.5110], harbourDepth: 3, offen: true, binnen: true, seeTiefe: 9, auchWasser: [24722210, 12249084, 27055110], stadt: 40, fein: { ufer: 12, feuer: 'nordsee' } },
  { id: 'glueckstadt', name: 'Glückstadt', bbox: [53.7800, 9.3960, 53.7950, 9.4260], harbourDepth: 2.5, offen: true, binnen: true, seeTiefe: 9, beckentiefe: [{ pts: [[-120, -290], [-100, -350], [150, -400], [980, -400], [980, -150], [-60, -180]], tiefe: 3.2 }], auchWasser: [5207907, 57390762], stadt: 40, fein: { ufer: 12, feuer: 'nordsee' }, bloecke: true },
  { id: 'stade', name: 'Stade', bbox: [53.5960, 9.4660, 53.6110, 9.4910], harbourDepth: 2.0, offen: true, binnen: true, seeTiefe: 2.5, auchWasser: [22900904, 197501850, 22900869, 22900832], stadt: 40, fein: { ufer: 12, feuer: 'nordsee' }, bloecke: true },
  { id: 'bremerhaven', name: 'Bremerhaven', bbox: [53.5350, 8.5610, 53.5530, 8.5890], harbourDepth: 3.0, offen: true, ohne: [184055372, 356048959], becken: true, auchWasser: [462988540, 144080225, 112655434, 118740614, 153136206, 36272620, 175997531], stadt: 40, fein: { ufer: 12, feuer: 'nordsee' }, bloecke: true },
  // Weser vor dem Containerterminal: kein Liegeplatz für Sportboote, nur zum Vorbeisegeln
  { id: 'stromkaje', name: 'Bremerhaven Stromkaje', bbox: [53.5700, 8.5080, 53.5880, 8.5430], harbourDepth: 12.5, stadt: 40, fein: { ufer: 12, feuer: 'nordsee' } },
  { id: 'vegesack', name: 'Bremen-Vegesack', bbox: [53.1620, 8.6060, 53.1770, 8.6330], harbourDepth: 2.5, offen: true, binnen: true, seeTiefe: 8, beckentiefe: [{ pts: [[262, -150], [268, -190], [420, -170], [560, -60], [560, 0], [440, 0]], tiefe: 3 }], auchWasser: [3391431, 25312367, 27044519], stadt: 40, anschluss: { 67328405: [194.3, -795.5] }, /* Lemwerder braucht den Auszug von Niedersachsen dazu */ fein: { ufer: 12, feuer: 'nordsee', hoechst: [[14, -589, 130, 4], [-691, -124, 130, 7]] } },
  { id: 'fedderwardersiel', name: 'Fedderwardersiel', bbox: [53.5890, 8.3430, 53.6050, 8.3690], harbourDepth: 2.5, stadt: 40, fein: { ufer: 12, feuer: 'nordsee' } },
  { id: 'cuxhaven', name: 'Cuxhaven', bbox: [53.8610, 8.6860, 53.8790, 8.7220], harbourDepth: 3.0, bloecke: true, ursprung: [53.873500, 8.707000], stadt: 60, fein: { ufer: 12, feuer: 'nordsee' } },
  { id: 'borkum', name: 'Borkum', bbox: [53.5535, 6.7350, 53.5665, 6.7620], harbourDepth: 3.0, stadt: 40, fein: { ufer: 12, feuer: 'nordsee' } },
  { id: 'helgoland', name: 'Helgoland', bbox: [54.1690, 7.8820, 54.1850, 7.9050], harbourDepth: 4.0, bloecke: true, ursprung: [54.175250, 7.893500], stadt: 40, fein: { ufer: 12, feuer: 'nordsee' } },
];
/** Rohdaten-Abfrage: etwas größer als der Ausschnitt, damit Küstenlinien über den Rand reichen */
const FETCH_MARGIN = 0.004;

type Teil = '' | '-umgebung' | '-wasser' | '-details' | '-bloecke';
function abfrage(d: Def, teil: Teil): string {
  const [s, w, n, e] = d.bbox;
  const bb = d.holen && !teil ? d.holen.join(',') : `${s - FETCH_MARGIN},${w - FETCH_MARGIN},${n + FETCH_MARGIN},${e + FETCH_MARGIN}`;
  const flaechen = ['["natural"~"^(wood|scrub|grassland|heath|beach|sand|wetland)$"]', '["landuse"~"^(forest|grass|meadow|farmland|recreation_ground|village_green|cemetery|orchard|allotments)$"]', '["leisure"~"^(park|garden|pitch|playground)$"]'];
  return teil === '-bloecke' ? `[out:json][timeout:60];relation["building"](${bb});out geom;` : teil === '-details' ? `[out:json][timeout:90];(way["barrier"="hedge"](${bb});way["highway"~"^(track|path|footway|unclassified|residential|service|living_street|tertiary)$"](${bb});way["man_made"="dyke"](${bb});way["waterway"~"^(ditch|drain|stream)$"](${bb});way["natural"="water"](${bb});way["landuse"~"^(residential|farmyard)$"](${bb});node["amenity"="bench"](${bb});node["leisure"="picnic_table"](${bb});node["playground"="swing"](${bb});node["highway"="street_lamp"](${bb});node["man_made"~"^(flagpole|crane)$"](${bb}););out geom;` : teil === '-wasser' ? `[out:json][timeout:60];(way["natural"="water"](${bb});relation["natural"="water"](${bb}););out geom;` : teil ? `[out:json][timeout:90];(node["natural"="tree"](${bb});way["natural"="tree_row"](${bb});${flaechen.map((f) => `way${f}(${bb});relation${f}(${bb});`).join('')}way["building"]["roof:shape"](${bb}););out geom;` : `[out:json][timeout:90];(way["man_made"~"pier|breakwater|groyne|quay"](${bb});way["natural"="coastline"](${bb});node["seamark:type"](${bb});way["seamark:type"](${bb});way["building"](${bb}););out geom;`;
}
async function fetchRaw(d: Def, teil: Teil = ''): Promise<any> {
  const file = `.cache/osm/${d.id}${teil}.json`;
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const q = abfrage(d, teil);
  let wait = 20;
  for (let i = 0; i < 6; i++) {
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'User-Agent': 'harbour-import' } });
    const txt = await r.text();
    if (txt.startsWith('{')) { mkdirSync('.cache/osm', { recursive: true }); writeFileSync(file, txt); return JSON.parse(txt); }
    if (r.status === 400) throw new Error(`${d.id}: Abfrage ungültig\n${txt.replace(/<[^>]+>/g, ' ').slice(0, 600)}`);
    console.log(`${d.id}: Overpass ausgelastet, neuer Versuch in ${wait} s`);
    await new Promise((res) => setTimeout(res, wait * 1000)); wait *= 2;
  }
  throw new Error(`${d.id}${teil}: keine Daten`);
}

// ── Geometrie ──────────────────────────────────────────────────────────
const r1 = (v: number) => Math.round(v * 10) / 10;
function simplify(pts: P[], tol: number): P[] {
  if (pts.length < 3) return pts;
  const keep = new Array(pts.length).fill(false); keep[0] = keep[pts.length - 1] = true;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const L = Math.hypot(bx - ax, by - ay) || 1;
    let best = -1, bd = tol;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L;
      if (d > bd) { bd = d; best = i; }
    }
    if (best >= 0) { keep[best] = true; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const area = (pts: P[]) => pts.reduce((s, [x, y], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; return s + x * y2 - x2 * y; }, 0) / 2;
const inRect = ([x, y]: P, R: Rect) => x >= R.x0 && x <= R.x1 && y >= R.y0 && y <= R.y1;
interface Rect { x0: number; y0: number; x1: number; y1: number }

/** Polylinie am Rechteck in Stücke zerlegen (Liang-Barsky je Segment) */
/** Fläche am Rechteck abschneiden (Sutherland-Hodgman) */
function clipFlaeche(pts: P[], R: Rect): P[] {
  let q = pts;
  for (const [k, w, s] of [[0, R.x0, 1], [0, R.x1, -1], [1, R.y0, 1], [1, R.y1, -1]] as const) {
    const out: P[] = [], drin = (v: P) => (v[k] - w) * s >= 0;
    q.forEach((b, i) => {
      const a = q[(i + q.length - 1) % q.length];
      if (drin(a) !== drin(b)) { const u = (w - a[k]) / (b[k] - a[k]); out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); }
      if (drin(b)) out.push(b);
    });
    q = out;
  }
  return q;
}
function clipLine(pts: P[], R: Rect): P[][] {
  const out: P[][] = []; let cur: P[] | null = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    let t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay; let ok = true;
    for (const [p, q] of [[-dx, ax - R.x0], [dx, R.x1 - ax], [-dy, ay - R.y0], [dy, R.y1 - ay]]) {
      if (p === 0) { if (q < 0) ok = false; continue; }
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    }
    if (!ok || t0 > t1) { if (cur) { out.push(cur); cur = null; } continue; }
    const A: P = [ax + t0 * dx, ay + t0 * dy], B: P = [ax + t1 * dx, ay + t1 * dy];
    if (!cur) cur = [A];
    cur.push(B);
    if (t1 < 1) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out;
}
/** Lage eines Randpunkts auf dem Rechteckumfang, gegen den Uhrzeigersinn ab unten links */
function perim([x, y]: P, R: Rect): number {
  const W = R.x1 - R.x0, H = R.y1 - R.y0, e = 1e-6;
  if (Math.abs(y - R.y0) < e) return x - R.x0;
  if (Math.abs(x - R.x1) < e) return W + (y - R.y0);
  if (Math.abs(y - R.y1) < e) return W + H + (R.x1 - x);
  return 2 * W + H + (R.y1 - y);
}
function corners(R: Rect): [number, P][] {
  const W = R.x1 - R.x0, H = R.y1 - R.y0;
  return [[W, [R.x1, R.y0]], [W + H, [R.x1, R.y1]], [2 * W + H, [R.x0, R.y1]], [2 * W + 2 * H, [R.x0, R.y0]]];
}

/** Küstenlinien (Land links) am Ausschnitt zu Landflächen schließen */
function landFromCoast(chains: P[][], R: Rect): P[][] {
  const polys: P[][] = [];
  const pieces: P[][] = [];
  for (const c of chains) {
    const closed = c.length > 3 && c[0][0] === c[c.length - 1][0] && c[0][1] === c[c.length - 1][1];
    if (closed && c.every((p) => inRect(p, R))) { polys.push(c.slice(0, -1)); continue; }
    // ganze Insel (Helgoland): außerhalb des Ausschnitts anfangen, sonst zerfällt ihr Stück am Anfangspunkt in zwei
    const k = closed ? c.findIndex((p) => !inRect(p, R)) : 0;
    for (const piece of clipLine(k > 0 ? [...c.slice(k, -1), ...c.slice(0, k + 1)] : c, R)) if (piece.length >= 2) pieces.push(piece);
  }
  const per = 2 * (R.x1 - R.x0 + R.y1 - R.y0);
  const used = new Array(pieces.length).fill(false);
  for (let s = 0; s < pieces.length; s++) {
    if (used[s]) continue;
    const poly: P[] = [];
    let i = s;
    for (let guard = 0; guard < 1000; guard++) {
      used[i] = true;
      poly.push(...pieces[i]);
      const exit = perim(pieces[i][pieces[i].length - 1], R);
      // nächster Eintrittspunkt gegen den Uhrzeigersinn
      let best = -1, bd = Infinity;
      for (let j = 0; j < pieces.length; j++) {
        if (used[j] && j !== s) continue;
        const d = (perim(pieces[j][0], R) - exit + per) % per;
        if (d < bd) { bd = d; best = j; }
      }
      // Ecken dazwischen
      for (const [cp, pt] of [...corners(R), ...corners(R).map(([c, p]) => [c + per, p] as [number, P])]) {
        const d = cp - exit;
        if (d > 0 && d < bd) poly.push(pt);
      }
      if (best === s || best < 0) break;
      i = best;
    }
    polys.push(poly);
  }
  return polys;
}

/**
 * Hafenbecken aus dem Land schneiden, wo die Küstenlinie außen am Hafen vorbeiläuft (Niederlande). Becken und Küste teilen sich ihre
 * Randpunkte: gemeinsame Kanten kürzen sich heraus, der Rest wird neu verkettet, die Einfahrt öffnet sich von selbst. Becken ohne
 * Verbindung zum Meer blieben als Loch übrig; sie werden weggelassen und gemeldet.
 */
/** Eckpunkte der Becken, die auf einer Kante des Umrisses liegen (30 cm), in den Umriss aufnehmen */
function genaeht(land: P[], becken: P[][]): P[] {
  const alle = becken.flat();
  return land.flatMap((a, i) => {
    const b = land[(i + 1) % land.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    const auf = alle.map((p) => [((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L, Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / L, p] as const).filter(([s, q]) => s > 0.05 && s < L - 0.05 && q < 0.3).sort((p, q) => p[0] - q[0]);
    return [a, ...auf.map(([, , p]) => p)];
  });
}
function ohneBecken(land: P[][], becken: P[][], loecher = false): P[][] {
  const kanten = new Map<string, [P, P]>(), k = ([x, y]: P) => `${x.toFixed(2)},${y.toFixed(2)}`;
  const kante = (a: P, b: P) => {
    if (k(a) === k(b)) return;
    if (!kanten.delete(`${k(b)}|${k(a)}`)) kanten.set(`${k(a)}|${k(b)}`, [a, b]);
  };
  const ring = (pts: P[], links: boolean) => { const q = area(pts) > 0 === links ? pts : [...pts].reverse(); q.forEach((p, i) => kante(p, q[(i + 1) % q.length])); };
  for (const l of land) ring(l, true);
  for (const b of becken) ring(b, false);
  const ab = new Map<string, [P, P][]>();
  for (const e of kanten.values()) ab.set(k(e[0]), [...(ab.get(k(e[0])) ?? []), e]);
  const out: P[][] = [], innen: P[][] = [];
  for (const start of kanten.values()) {
    if (!ab.get(k(start[0]))?.includes(start)) continue;
    const pts: P[] = [];
    for (let e: [P, P] | undefined = start; e;) {
      const liste: [P, P][] = ab.get(k(e[0]))!; liste.splice(liste.indexOf(e), 1);
      pts.push(e[0]);
      if (k(e[1]) === k(start[0])) break;
      e = ab.get(k(e[1]))?.[0];
    }
    if (area(pts) > 0) out.push(pts); else if (loecher) innen.push(pts); else if (area(pts) < -50) console.log(`  Becken ohne Verbindung zum Meer weggelassen (${Math.round(-area(pts))} m²)`);
  }
  // Loch über einen Schnitt ohne Breite mit dem Rand verbinden (kürzester, der keine Kante kreuzt): So bleibt es ein einfacher Umriss
  const kreuzt = (a: P, b: P, c: P, d: P) => { const s = (p: P, q: P, r: P) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0; };
  for (const loch of innen.sort((a, b) => area(a) - area(b))) {
    const i = out.findIndex((l) => pointIn(l, loch[0][0], loch[0][1])), l = out[i];
    if (!l) continue;
    const wege = loch.flatMap((p, m) => l.map((q, n) => [Math.hypot(p[0] - q[0], p[1] - q[1]), m, n])).sort((a, b) => a[0] - b[0]);
    const weg = wege.find(([, m, n]) => ![l, loch, ...innen].some((r) => r.some((p, j) => kreuzt(loch[m], l[n], p, r[(j + 1) % r.length]))));
    if (!weg) throw new Error('kein Schnitt zum Becken gefunden');
    const [, m, n] = weg;
    out[i] = [...l.slice(0, n + 1), ...loch.slice(m), ...loch.slice(0, m + 1), ...l.slice(n)];
  }
  return out;
}

/** Linie mit Breite zu einzelnen Rechtecken je Segment (genügt für Kollision und Darstellung) */
function buffer(line: P[], w: number): P[][] {
  const out: P[][] = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, ay] = line[i], [bx, by] = line[i + 1];
    const L = Math.hypot(bx - ax, by - ay); if (L < 0.2) continue;
    const nx = (-(by - ay) / L) * w / 2, ny = ((bx - ax) / L) * w / 2;
    const ex = ((bx - ax) / L) * w / 2 * (i === line.length - 2 ? 0 : 1), ey = ((by - ay) / L) * w / 2 * (i === line.length - 2 ? 0 : 1);
    out.push([[ax + nx, ay + ny], [ax - nx, ay - ny], [bx + ex - nx, by + ey - ny], [bx + ex + nx, by + ey + ny]]);
  }
  return out;
}

const FARBEN: Record<string, string> = { red: 'R', green: 'G', white: 'W' };
/** Leuchtfeuer aus seamark:light:*; Sektoren sind Peilungen von See zum Feuer (° rechtweisend), wie in der Feuerliste */
/** so weit (m) außerhalb des Ausschnitts kommen Tonnen und Baken noch mit */
const ZEICHEN_RAND = 450;

function feuerAus(d: Def, raw: any) {
  const [lat0, lon0] = nullpunkt(d), kx = Math.cos((lat0 * Math.PI) / 180) * 111320;
  const out: any[] = [];
  // Leuchttürme sind auch als Gebäude eingetragen (Brandaris): Standort ist die Mitte des Umrisses
  const orte = raw.elements.flatMap((el: any) => {
    if (el.type === 'node') return [el];
    if (el.type !== 'way' || el.tags?.man_made !== 'lighthouse' || !el.geometry) return [];
    const la = el.geometry.map((q: any) => q.lat), lo = el.geometry.map((q: any) => q.lon);
    return [{ tags: el.tags, turm: true, lat: (Math.min(...la) + Math.max(...la)) / 2, lon: (Math.min(...lo) + Math.max(...lo)) / 2 }];
  });
  for (const nd of orte) {
    const t = nd.tags ?? {}, L = (k: string) => t[`seamark:light:${k}`];
    const nrn = Array.from({ length: 24 }, (_, i) => i + 1).filter((i) => L(`${i}:colour`)), p = nrn.length ? '1:' : '';
    // Notlichter brennen nur, wenn das Hauptfeuer ausfällt
    if (!FARBEN[L(`${p}colour`)] || L('category') === 'emergency') continue;
    const tonne = /^buoy/.test(t['seamark:type'] ?? ''), num = (v?: string) => (v === undefined ? undefined : parseFloat(v));
    const sektoren = (nrn.length ? nrn.map((i) => `${i}:`) : ['']).filter((q) => L(`${q}sector_start`) !== undefined)
      .map((q) => ({ farbe: FARBEN[L(`${q}colour`)], von: num(L(`${q}sector_start`)), bis: num(L(`${q}sector_end`)) }));
    // Anfang gleich Ende meint die Richtung eines Richtfeuers (Langballigau): ± 5° wie unten
    for (const s of sektoren) if (s.von !== undefined && s.von === s.bis) { s.bis = (s.von + 5) % 360; s.von = (s.von + 355) % 360; }
    // Richtfeuer ohne Sektorangabe: nur um die eingetragene Peilung zu sehen; ± 5° sind eine Annahme
    const richtung = num(L('orientation'));
    if (!sektoren.length && L('category') === 'directional' && richtung !== undefined) sektoren.push({ farbe: FARBEN[L(`${p}colour`)], von: (richtung + 355) % 360, bis: (richtung + 5) % 360 });
    out.push({
      x: r1((nd.lon - lon0) * kx), y: r1((nd.lat - lat0) * 110540),
      z: num(L(`${p}height`)) ?? (tonne ? 2 : 3.5), // ohne Angabe: übliche Höhe (Annahme)
      farbe: d.lichtFarbe?.[nd.id] ?? FARBEN[L(`${p}colour`)],
      kennung: { char: L(`${p}character`) ?? 'F', ...(L(`${p}group`) ? { group: L(`${p}group`) } : {}), ...(L(`${p}period`) ? { period: num(L(`${p}period`)) } : {}) },
      ...(sektoren.length ? { sektoren } : {}), ...(tonne ? { tonne } : {}), ...(nd.turm ? { turm: true } : {}),
      ...(num(L(`${p}range`)) ? { weit: num(L(`${p}range`)) } : {}),
      name: t['seamark:name'] ?? '', nr: (L('reference') ?? '').replace(/\s+/g, ''),
    });
  }
  // Doppelt eingetragene Feuer: gleiche Farbe am selben Fleck, das ohne Nummer fällt weg (grünes Molenfeuer von Split)
  return out.filter((f) => f.nr || !out.some((q) => q !== f && q.nr && q.farbe === f.farbe && Math.hypot(q.x - f.x, q.y - f.y) < 1)).sort((a, b) => a.x - b.x);
}

/** Weinberge der Adria: eine Sammelabfrage für alle Häfen dort, gespeichert in .cache/osm/reben.json (löschen, um neu zu fragen) */
const ANDERADRIA = (d: Def) => d.bbox[0] < 46;
const rebenAbfrage = () => `[out:json][timeout:120];(${HARBORS.filter(ANDERADRIA).map((d) => `way["landuse"="vineyard"](${d.bbox.join(',')});`).join('')});out geom;`;
let reben: Promise<any> | null = null;
const rebenRoh = () => (reben ??= (async () => {
  const datei = '.cache/osm/reben.json', q = rebenAbfrage();
  if (existsSync(datei)) return JSON.parse(readFileSync(datei, 'utf8'));
  const a = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'User-Agent': 'harbour-import' } }), txt = await a.text();
  if (!txt.startsWith('{')) throw new Error(`Weinberge: keine Daten (${a.status})`);
  writeFileSync(datei, txt); return JSON.parse(txt);
})());

/** Art einer Grünfläche fürs Bild */
const FLAECHE: Record<string, 'wald' | 'busch' | 'gras' | 'acker' | 'sand' | 'wein'> = {
  vineyard: 'wein',
  wood: 'wald', forest: 'wald', scrub: 'busch', heath: 'busch', orchard: 'busch', beach: 'sand', sand: 'sand', farmland: 'acker',
  grassland: 'gras', wetland: 'gras', grass: 'gras', meadow: 'gras', recreation_ground: 'gras', village_green: 'gras', cemetery: 'gras', allotments: 'gras', park: 'gras', garden: 'gras', pitch: 'gras', playground: 'gras',
};
/** Umgebung: Bäume als Punkte (Baumreihen alle 8 m einer), Flächen als Umrisse, Häuser mit eingetragenem Flachdach als Mittelpunkte */
function umgebungAus(d: Def, raw: any) {
  const [s, w, n, e] = d.bbox, [lat0, lon0] = nullpunkt(d), kx = Math.cos((lat0 * Math.PI) / 180) * 111320, ky = 110540;
  const xy = (p: { lat: number; lon: number }): P => [(p.lon - lon0) * kx, (p.lat - lat0) * ky];
  const R: Rect = { x0: (w - lon0) * kx, y0: (s - lat0) * ky, x1: (e - lon0) * kx, y1: (n - lat0) * ky };
  const baeume: P[] = [], palmen: P[] = [], flaechen: { art: string; pts: P[] }[] = [], flach: P[] = [];
  const flaeche = (art: string | undefined, pts: P[]) => {
    if (!art || pts.length < 4 || Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) > 0.5) return;
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    if (Math.max(...xs) < R.x0 || Math.min(...xs) > R.x1 || Math.max(...ys) < R.y0 || Math.min(...ys) > R.y1) return;
    flaechen.push({ art, pts: simplify(pts.slice(0, -1), 1).map(([x, y]) => [Math.round(x), Math.round(y)]) });
  };
  for (const x of raw.elements) {
    const t = x.tags ?? {}, art = t.landuse === 'orchard' && ANDERADRIA(d) ? 'hain' /* dort fast immer Oliven */ : FLAECHE[t.natural] ?? FLAECHE[t.landuse] ?? FLAECHE[t.leisure];
    if (x.type === 'node') { const p = xy(x); if (inRect(p, R)) (x.tags?.leaf_type === 'palm' ? palmen : baeume).push(p); continue; }
    if (x.type === 'relation') { for (const m of x.members ?? []) if (m.role === 'outer' && m.geometry) flaeche(art, m.geometry.map(xy)); continue; }
    if (!x.geometry) continue;
    const pts: P[] = x.geometry.map(xy);
    if (t.building) { if (t['roof:shape'] === 'flat') flach.push([pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length]); continue; }
    if (t.natural === 'tree_row') {
      let rest = 0;
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay);
        for (; rest <= l; rest += 8) { const p: P = [ax + ((bx - ax) * rest) / l, ay + ((by - ay) * rest) / l]; if (inRect(p, R)) baeume.push(p); }
        rest -= l;
      }
    } else flaeche(art, pts);
  }
  const rund = (l: P[]) => l.map(([x, y]) => [r1(x), r1(y)]);
  return { baeume: rund(baeume), ...(palmen.length ? { palmen: rund(palmen) } : {}), flaechen, flach: rund(flach) };
}

/** Kleinteilige Landschaft (nur fürs Bild): Linien, Teiche, Grundstücke und Punkte aus OpenStreetMap, auf 0,1 m */
function detailsAus(d: Def, raw: any) {
  const [s, w, n, e] = d.bbox, [lat0, lon0] = nullpunkt(d), kx = Math.cos((lat0 * Math.PI) / 180) * 111320, ky = 110540;
  const xy = (p: { lat: number; lon: number }): P => [(p.lon - lon0) * kx, (p.lat - lat0) * ky];
  const R: Rect = { x0: (w - lon0) * kx, y0: (s - lat0) * ky, x1: (e - lon0) * kx, y1: (n - lat0) * ky };
  const linien: { art: string; pts: P[] }[] = [], teiche: P[][] = [], gaerten: P[][] = [], dinge: { art: string; x: number; y: number }[] = [];
  const rund = (l: P[]): P[] => simplify(l, 0.4).map(([x, y]) => [r1(x), r1(y)]);
  for (const x of raw.elements) {
    const t = x.tags ?? {};
    if (x.type === 'node') {
      const p = xy(x), art = t.amenity === 'bench' ? 'bank' : t.leisure === 'picnic_table' ? 'tisch' : t.playground === 'swing' ? 'schaukel' : t.highway === 'street_lamp' ? 'laterne' : t.man_made === 'flagpole' ? 'mast' : 'kran';
      if (inRect(p, R)) dinge.push({ art, x: r1(p[0]), y: r1(p[1]) });
      continue;
    }
    const pts: P[] = x.geometry.map(xy);
    if (!pts.some((p) => inRect(p, R)) || t.tunnel) continue;
    if (t.natural === 'water') { if (t.water !== 'lagoon' && pts.length > 3) teiche.push(rund(pts.slice(0, -1))); } // Lagunen gehören zur Küstenlinie
    else if (t.landuse) gaerten.push(rund(pts.slice(0, -1)));
    else if (t.area !== 'yes') linien.push({ art: t.barrier ? 'hecke' : t.man_made ? 'deich' : t.waterway ? 'graben' : /grass|ground|earth|dirt/.test(t.surface ?? '') || (!t.surface && /track|path/.test(t.highway)) ? 'grasweg' : 'weg', pts: rund(pts) });
  }
  return { linien, teiche, gaerten, dinge };
}

function convert(d: Def, raw: any, wasser?: any) {
  const [s, w, n, e] = d.bbox;
  const [lat0, lon0] = nullpunkt(d);
  const kx = Math.cos((lat0 * Math.PI) / 180) * 111320, ky = 110540;
  const xy = (p: { lat: number; lon: number }): P => [(p.lon - lon0) * kx, (p.lat - lat0) * ky];
  const R: Rect = { x0: (w - lon0) * kx, y0: (s - lat0) * ky, x1: (e - lon0) * kx, y1: (n - lat0) * ky };
  const ways = raw.elements.filter((el: any) => el.type === 'way' && el.geometry);

  // Küstenlinien zu Ketten verbinden
  let chains: P[][] = ways.filter((x: any) => x.tags?.natural === 'coastline').map((x: any) => x.geometry.map(xy));
  for (let merged = true; merged;) {
    merged = false;
    outer: for (let i = 0; i < chains.length; i++) for (let j = 0; j < chains.length; j++) {
      if (i === j) continue;
      const a = chains[i], b = chains[j];
      const [ex, ey] = a[a.length - 1];
      if (Math.abs(ex - b[0][0]) < 0.01 && Math.abs(ey - b[0][1]) < 0.01) {
        chains[i] = [...a, ...b.slice(1)]; chains.splice(j, 1); merged = true; break outer;
      }
    }
  }
  // Hafenbecken als eigene Wasserflächen, Ringe aus Teilstücken zusammengesetzt
  const becken: P[][] = [];
  const ringe = (teile: P[][]) => {
    const out: P[][] = [], gleich = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;
    while (teile.length) {
      const ring = [...teile.shift()!];
      for (let i = 0; !gleich(ring[0], ring[ring.length - 1]) && i < teile.length; i++) {
        const e = ring[ring.length - 1];
        if (gleich(teile[i][0], e)) ring.push(...teile[i].slice(1)); else if (gleich(teile[i][teile[i].length - 1], e)) ring.push(...[...teile[i]].reverse().slice(1)); else continue;
        teile.splice(i, 1); i = -1;
      }
      out.push(ring.slice(0, -1));
    }
    return out;
  };
  for (const nr of [d.see, d.zweiterSee]) {
   const see = nr && wasser?.elements.find((x: any) => x.type === 'relation' && x.id === nr);
   if (nr && !see) throw new Error(`${d.id}: Seefläche ${nr} fehlt in den Rohdaten`);
   if (see) for (const rolle of ['outer', 'inner']) for (const q of ringe(see.members.filter((m: any) => m.role === rolle && m.geometry).map((m: any) => m.geometry.map(xy)))) {
    // Land links wie bei einer Küstenlinie: außen im Uhrzeigersinn, Inseln dagegen; Anfang außerhalb des Ausschnitts, damit nichts zerschnitten wird
    const g = area(q) > 0 === (rolle === 'inner') ? q : [...q].reverse(), k = Math.max(0, g.findIndex((p) => !inRect(p, R)));
    chains.push([...g.slice(k), ...g.slice(0, k), g[k]]);
  }
  }
  for (const x of wasser?.elements ?? []) {
    if (x.tags?.water !== 'harbour' && !(d.auchWasser?.includes(x.id) || (x.type === 'way' && d.bruecken?.[x.id]))) continue;
    const teile: P[][] = (x.type === 'way' ? [x.geometry] : (x.members ?? []).filter((m: any) => m.role === 'outer').map((m: any) => m.geometry)).filter(Boolean).map((g: any) => g.map(xy));
    // Becken über den Rand hinaus knapp innerhalb abschneiden: sonst schneidet sich der Landumriss, und beim Zeichnen verlandet der Kanal (Lemmer)
    for (const q of ringe(teile)) {
      if (q.every((v) => inRect(v, R))) { becken.push(q); continue; }
      const k = clipFlaeche(q, { x0: R.x0 + 2, y0: R.y0 + 2, x1: R.x1 - 2, y1: R.y1 - 2 });
      if (k.length > 2) becken.push(k);
    }
  }
  // Fast gleiche Punkte (bis 0,3 m) auf die Küste rücken, sonst bleibt zwischen Becken und Meer ein Splitter Land (Hooksiel)
  if (d.naht) { const rand = chains.flat(); for (const b of becken) b.forEach((p, i) => { const q = rand.find((c) => Math.hypot(c[0] - p[0], c[1] - p[1]) < 0.3); if (q) b[i] = q; });
    // und umgekehrt: Punkte der Küste, die auf einer Kante des Beckens liegen (Vlissingen)
    becken.forEach((b, i) => { becken[i] = genaeht(b, [rand]); }); }
  const kueste = d.binnen ? [corners(R).map(([, p]) => p)] : landFromCoast(chains, R);
  const landRoh = (becken.length ? ohneBecken(d.naht ? kueste.map((l) => genaeht(l, becken)) : kueste, becken, d.binnen) : kueste).map((p) => simplify(p, 0.3)).filter((p) => Math.abs(area(p)) > 4);
  const land = d.offen ? offenerRand(landRoh, R) : landRoh;

  const near = (pts: P[], m = 30) => pts.some(([x, y]) => x > R.x0 - m && x < R.x1 + m && y > R.y0 - m && y < R.y1 + m);
  const widthOf = (t: any, def: number) => { const v = parseFloat(t?.width); return isFinite(v) && v >= 0.5 && v < 30 ? v : def; };
  const moles: { pts: P[]; h: number; holz?: true }[] = [];
  const piers: { pts: P[]; line?: P[]; w?: number; h: number }[] = [];
  for (const x of ways) {
    const t = x.tags ?? {}; const pts: P[] = x.geometry.map(xy);
    if (!near(pts)) continue;
    const closed = pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
    if (t.man_made === 'breakwater' || t.man_made === 'groyne') {
      if (closed) moles.push({ pts: simplify(pts.slice(0, -1), 0.2), h: 2.5, ...(t.material === 'wood' ? { holz: true as const } : {}) });
      else for (const q of buffer(simplify(pts, 0.2), widthOf(t, 5))) moles.push({ pts: q, h: 2.5, ...(t.material === 'wood' ? { holz: true as const } : {}) });
    } else if (t.man_made === 'pier' || t.man_made === 'quay') {
      const mitten = d.mitten?.[x.id];
      if (d.kaje?.includes(x.id)) moles.push({ pts: simplify(pts.slice(0, -1), 0.2), h: 1.6 });
      else if (mitten) for (const m of mitten) piers.push({ pts: [], line: m.line, w: m.w, h: 1.0 });
      else if (closed) piers.push({ pts: simplify(pts.slice(0, -1), 0.2), h: 1.0 });
      else {
        const line = simplify(pts, 0.2), wd = widthOf(t, 2.2);
        const an = d.anschluss?.[x.id];
        if (an) { const [v, h] = [line[0], line[line.length - 1]].map((q) => Math.hypot(q[0] - an[0], q[1] - an[1])); if (v < h) line.unshift(an); else line.push(an); }
        piers.push({ pts: [], line, w: wd, h: 0.9 });
      }
    }
  }
  for (const x of wasser?.elements ?? []) if (x.type === 'way' && d.bruecken?.[x.id]) piers.push({ pts: simplify(x.geometry.map(xy).slice(0, -1), 0.2), h: d.bruecken[x.id] });
  for (const q of d.querung ?? []) { const [[ax, ay], [bx, by]] = q.line, l = Math.hypot(bx - ax, by - ay), nx = (-(by - ay) / l) * (q.w / 2), ny = ((bx - ax) / l) * (q.w / 2); piers.push({ pts: [[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]], h: q.h }); }
  // Dämme, die als Linie und als Fläche eingetragen sind (Leitdamm von Terschelling): die Fläche genügt
  const flaechig = moles.filter((m) => m.pts.length > 4);
  for (let i = moles.length - 1; i >= 0; i--) {
    const p = moles[i].pts; if (p.length !== 4) continue;
    const proben = [0.1, 0.3, 0.5, 0.7, 0.9].flatMap((u) => [0, 1].map((k): P => { const a = p[k], b = p[(k + 1) % 4], c = p[(k + 2) % 4], e = p[(k + 3) % 4]; return [((a[0] + e[0]) / 2) * (1 - u) + ((b[0] + c[0]) / 2) * u, ((a[1] + e[1]) / 2) * (1 - u) + ((b[1] + c[1]) / 2) * u]; }));
    if (flaechig.some((f) => proben.every(([x, y]) => pointIn(f.pts, x, y)))) moles.splice(i, 1);
  }
  // Gebäude: nur nahe am Wasser (≤ 120 m von der Küstenlinie), Höhe aus height/levels
  const coastPts = land.flat();
  const nearWater = (pts: P[]) => pts.some(([x, y]) => coastPts.some(([cx, cy]) => Math.abs(cx - x) < 120 && Math.abs(cy - y) < 120 && Math.hypot(cx - x, cy - y) < 120));
  const buildings: { pts: P[]; h: number; c: number }[] = [], stadt: typeof buildings = [];
  for (const x of ways) {
    const t = x.tags ?? {}; if (!t.building || t.building === 'ship' /* schwimmt, Schiffe stehen im Hafenplan */ || d.ohne?.includes(x.id)) continue;
    const pts: P[] = x.geometry.map(xy);
    // Schwimmdock: kein Haus, sondern eine feste Fläche im Wasser
    if (t.dock === 'floating') { piers.push({ pts: simplify(pts.slice(0, -1), 0.3), h: 1.0 }); continue; }
    if (!pts.every((p) => inRect(p, R))) continue;
    const fern = !nearWater(pts);
    if (fern && (!d.stadt || Math.abs(area(pts)) < d.stadt)) continue;
    const lv = parseFloat(t['building:levels']); const hh = parseFloat(t.height);
    // Pavillons auf Pontons und Anlegern stehen im Wasser: ein Geschoss, sonst hielte sie das Bild für Stadthäuser ohne Angabe
    const ponton = !fern && !land.some((l) => pts.some(([x, y]) => pointIn(l, x, y)));
    const h = ponton ? Math.min(isFinite(hh) ? hh : 3.6, 6) : isFinite(hh) ? hh : isFinite(lv) ? lv * 3 + 2 : t.building === 'industrial' || t.building === 'warehouse' ? 9 : d.stadt && t.building === 'church' ? 16 : 6.5; // ohne Angabe geschätzt
    let c = 0; for (const ch of String(x.id)) c = (c * 31 + ch.charCodeAt(0)) % 997;
    (fern ? stadt : buildings).push({ pts: simplify(pts.slice(0, -1), fern ? 0.8 : 0.3), h: r1(h), c: c % 6 });
  }
  // Seezeichen und Dalben
  const marks: { x: number; y: number; kind: string }[] = [];
  const piles: P[] = [];
  for (const nd of raw.elements.filter((el: any) => el.type === 'node')) {
    const t = nd.tags ?? {}; const p = xy(nd);
    const st = t['seamark:type'];
    // Tonnen auch knapp außerhalb: Man sieht sie vom Hafen aus und fährt an ihnen vorbei
    if (!inRect(p, /buoy|beacon/.test(st ?? '') ? { x0: R.x0 - ZEICHEN_RAND, y0: R.y0 - ZEICHEN_RAND, x1: R.x1 + ZEICHEN_RAND, y1: R.y1 + ZEICHEN_RAND } : R)) continue;
    if (st === 'pile' || t.mooring === 'pile') { piles.push(p); continue; }
    if (/buoy|beacon/.test(st ?? '')) {
      const col = t[`seamark:${st}:colour`] ?? '';
      const cat = t[`seamark:${st}:category`] ?? '';
      // Kardinalzeichen heißen nach der Seite, auf der das tiefe Wasser liegt
      const kardinal = /cardinal/.test(st) ? ({ north: 'nord', east: 'ost', south: 'sued', west: 'west' } as Record<string, string>)[cat] : undefined;
      const kind = kardinal ?? (cat === 'leading' ? 'sonst' : /^green/.test(col) ? 'gruen' : /red/.test(col) || cat === 'port' ? 'rot' : /green/.test(col) || cat === 'starboard' ? 'gruen' : /yellow/.test(col) ? 'gelb' : 'sonst');
      marks.push({ x: r1(p[0]), y: r1(p[1]), kind: `${st.startsWith('beacon') ? 'bake' : 'tonne'}-${kind}` });
    }
  }
  const rp = (pts: P[]) => pts.map(([x, y]) => [r1(x), r1(y)]);
  return {
    id: d.id, name: d.name,
    attribution: d.fein?.lm ? '© OpenStreetMap-Mitwirkende (ODbL) · Geländehöhen © Lantmäteriet (CC BY 4.0)' : '© OpenStreetMap-Mitwirkende (ODbL)',
    origin: { lat: lat0, lon: lon0 },
    bounds: { x0: r1(R.x0), y0: r1(R.y0), x1: r1(R.x1), y1: r1(R.y1) },
    land: land.map(rp),
    moles: moles.map((m) => ({ ...m, pts: rp(m.pts) })),
    piers: piers.map((p) => (p.line ? { line: rp(p.line), w: p.w, h: p.h } : { pts: rp(p.pts), h: p.h })),
    buildings: buildings.map((b) => ({ pts: rp(b.pts), h: b.h, c: b.c })),
    ...(d.stadt ? { stadt: stadt.map((b) => ({ pts: rp(b.pts), h: b.h, c: b.c })) } : {}),
    marks, piles: piles.map(([x, y]) => [r1(x), r1(y)]), feuer: feuerAus(d, raw),
  };
}

// ── Tiefen ─────────────────────────────────────────────────────────────
/** EMODnet-Profile: je 25 m eine West-Ost-Linie über den Ausschnitt (1000 Werte, negativ = Wasser) */
async function fetchDepth(d: Def): Promise<{ lats: number[]; rows: (number | null)[][] }> {
  const file = `.cache/depth/${d.id}.json`;
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const [s, w, n, e] = d.bbox;
  const lats: number[] = [];
  for (let lat = s; lat <= n + 1e-9; lat += 25 / 110540) lats.push(lat);
  const rows: (number | null)[][] = [];
  for (const lat of lats) {
    const url = `https://rest.emodnet-bathymetry.eu/depth_profile?geom=LINESTRING(${w}%20${lat},${e}%20${lat})`;
    for (let i = 0; ; i++) {
      try {
        const r = await fetch(url, { headers: { 'User-Agent': 'harbour-import' } });
        rows.push(await r.json()); break;
      } catch (err) { if (i > 4) throw err; await new Promise((res) => setTimeout(res, 3000)); }
    }
    await new Promise((res) => setTimeout(res, 150));
  }
  mkdirSync('.cache/depth', { recursive: true });
  writeFileSync(file, JSON.stringify({ lats, rows }));
  return { lats, rows };
}

const CELL = 10;
function pointIn(pts: number[][], x: number, y: number) {
  let ins = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
function segD(ax: number, ay: number, bx: number, by: number, px: number, py: number) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2));
  return Math.hypot(ax + t * dx - px, ay + t * dy - py);
}
/** Erfundene Untiefen: Das 50-m-Raster mischt Molen und Kais mit dem Wasser daneben, dann steht vor der Mole ein Fleck mit 0 bis 2 m mitten in tiefem
 *  Wasser (gemeldet von Ortskundigen in Bagenkop, Faaborg und Svendborg). Erkannt werden sie daran, dass sie klein sind, nahe an einem Bauwerk liegen und
 *  auf 20 m um mehr als 1,2 m abfallen, und zwar an über einem Drittel ihres Rands; echte Flachs laufen aus (Faustregel). Ersatz: das Wasser ringsum */
function ohneScheinuntiefen(tief: Uint8Array, nx: number, ny: number, bauwerk: (k: number) => number, wo: (k: number) => string) {
  const FLACH = 20, gesehen = new Uint8Array(nx * ny), wert = (i: number, j: number) => (i < 0 || j < 0 || i >= nx || j >= ny ? 0 : tief[j * nx + i]);
  for (let k0 = 0; k0 < nx * ny; k0++) {
    if (gesehen[k0] || !tief[k0] || tief[k0] >= FLACH) continue;
    const fleck = [k0]; gesehen[k0] = 1;
    let rand = 0, sprung = 0, nah = Infinity, amRand = false;
    for (let q = 0; q < fleck.length; q++) {
      const i = fleck[q] % nx, j = Math.floor(fleck[q] / nx);
      nah = Math.min(nah, bauwerk(fleck[q]));
      if (!i || !j || i === nx - 1 || j === ny - 1) amRand = true;
      for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const w = wert(i + u, j + v), m = (j + v) * nx + i + u;
        if (w && w < FLACH) { if (!gesehen[m]) { gesehen[m] = 1; fleck.push(m); } }
        else if (w) { rand++; if (Math.max(w, wert(i + 2 * u, j + 2 * v)) > tief[fleck[q]] + 12) sprung++; }
      }
    }
    if (amRand || fleck.length > 150 || nah > 100 || sprung < rand / 3 || !rand) continue;
    console.log(`  Scheinuntiefe entfernt: ${fleck.length} Felder um ${wo(fleck[fleck.length >> 1])}, Sprung ${sprung} von ${rand}`);
    // samt dem Saum, in dem es noch ansteigt, von außen nach innen füllen
    const offen = new Set(fleck);
    for (let r = 0; r < 3; r++) for (const k of [...offen]) for (const m of [k + 1, k - 1, k + nx, k - nx]) if (tief[m] && tief[m] < 30) offen.add(m);
    while (offen.size) {
      const neu: [number, number][] = [];
      for (const k of offen) { const n = [k + 1, k - 1, k + nx, k - nx].filter((m) => tief[m] && !offen.has(m)).map((m) => tief[m]); if (n.length) neu.push([k, Math.round(n.reduce((a, b) => a + b, 0) / n.length)]); }
      if (!neu.length) break;
      for (const [k, v] of neu) { tief[k] = Math.max(tief[k], v); offen.delete(k); }
    }
  }
}
type Profile = Awaited<ReturnType<typeof fetchDepth>>;
/** raw: EMODnet-Profile; für Häfen mit `ddm` oder `rws` nicht nötig */
function depthGrid(d: Def, plan: Pick<ReturnType<typeof convert>, 'bounds' | 'land' | 'moles' | 'piers'>, raw: Profile | null, rws: RwsCrop | null = null) {
  const B = plan.bounds;
  const nx = Math.ceil((B.x1 - B.x0) / CELL), ny = Math.ceil((B.y1 - B.y0) / CELL);
  const [s, , n] = d.bbox;
  // Neuer Ausschnitt: einmal aus der ganzen Datei schneiden (nur lokal, Anmeldung nötig), danach gilt der eingecheckte
  const ganz = '.cache/chart/ddm_50m.dybde.tiff';
  if (d.ddm === d.id && !loadCrop(d.id) && existsSync(ganz)) saveCrop(d.id, cropFromTiff(ganz, d.bbox));
  const crop = d.ddm ? loadCrop(d.ddm) : null;
  if (d.ddm && !crop) throw new Error(`${d.name}: ${cropFile(d.ddm)} fehlt`);
  const boden = rws && rwsSampler(rws), ddm = crop && ddmSampler(crop), [lat0, lon0] = nullpunkt(d), kx = Math.cos((lat0 * Math.PI) / 180) * 111320;
  // Wassertiefe an einem Punkt: Rijkswaterstaat, Danmarks Dybdemodel oder EMODnet (bilinear zwischen den Profilen); Land/unbekannt = NaN
  const draussen = (x: number, y: number) => {
    // Was bei diesem Wasserstand trockenfällt, bleibt Wasser mit 0,1 m
    if (boden) return Math.max(0.1, d.rws!.stand - boden(lon0 + x / kx, lat0 + y / 110540));
    if (ddm) return ddm(lon0 + x / kx, lat0 + y / 110540);
    if (!raw) throw new Error(`${d.name}: Tiefenprofile fehlen`);
    const fy = ((y - B.y0) / (B.y1 - B.y0)) * ((n - s) / (25 / 110540));
    const fx = ((x - B.x0) / (B.x1 - B.x0)) * 999;
    const r0 = Math.max(0, Math.min(raw.rows.length - 1, Math.floor(fy))), r1 = Math.min(raw.rows.length - 1, r0 + 1);
    const c0 = Math.max(0, Math.min(999, Math.floor(fx))), c1 = Math.min(999, c0 + 1);
    const ty = Math.max(0, Math.min(1, fy - r0)), tx = fx - c0;
    let sum = 0, wsum = 0;
    for (const [r, wr] of [[r0, 1 - ty], [r1, ty]] as const) for (const [c, wc] of [[c0, 1 - tx], [c1, tx]] as const) {
      const v = raw.rows[r]?.[c];
      if (v == null || v >= 0 || wr * wc === 0) continue;
      sum += -v * wr * wc; wsum += wr * wc;
    }
    return wsum > 0.25 ? sum / wsum : NaN;
  };
  // Bauwerke: Stege, Molen und Landkanten in der Nähe von Stegen/Molen (Kaimauern)
  const segs: number[][] = [];
  const addRing = (pts: number[][], closed: boolean) => { for (let i = 0; i + (closed ? 0 : 1) < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; segs.push([a[0], a[1], b[0], b[1]]); } };
  for (const p of plan.piers) addRing(p.line ?? p.pts, !p.line);
  const built = [...segs];
  // Molen und Landkanten nur nahe an Stegen (Hafenbecken) – ein Wellenbrecher draußen im Flachen bleibt flach
  for (const ring of [...plan.moles.map((m) => m.pts), ...plan.land]) for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    if (built.some((q) => segD(q[0], q[1], q[2], q[3], mx, my) < 120)) segs.push([a[0], a[1], b[0], b[1]]);
  }
  const dist = (x: number, y: number) => { let m = Infinity; for (const q of segs) m = Math.min(m, segD(q[0], q[1], q[2], q[3], x, y)); return m; };
  const grid = new Float32Array(nx * ny), gemessen = new Uint8Array(nx * ny);
  const solid = [...plan.land, ...plan.moles.map((m) => m.pts)];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = B.x0 + (i + 0.5) * CELL, y = B.y0 + (j + 0.5) * CELL;
    grid[j * nx + i] = solid.some((pts) => pointIn(pts, x, y)) ? -1 : draussen(x, y);
    if (boden && grid[j * nx + i] >= 0) { gemessen[j * nx + i] = 1; continue; }
    if (d.seeTiefe && !boden && grid[j * nx + i] !== -1) { grid[j * nx + i] = d.seeTiefe; continue; }
    if (d.felskueste && grid[j * nx + i] >= 0 && grid[j * nx + i] < 2.5) grid[j * nx + i] = NaN;
  }
  // Lücken (Wasser, aber EMODnet sagt Land oder nichts) vom Nachbarn füllen
  for (let pass = 0; pass < 200; pass++) {
    let open = 0;
    const next = grid.slice();
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      if (!Number.isNaN(grid[k])) continue;
      let sum = 0, c = 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const v = grid[jj * nx + ii];
        if (v >= 0) { sum += v; c++; }
      }
      if (c) next[k] = sum / c; else open++;
    }
    grid.set(next);
    if (!open) break;
  }
  const kueste = d.felskueste || d.seeTiefe ? plan.land.flatMap((r) => r.map((a, i) => [...a, ...r[(i + 1) % r.length]])) : [];
  // Hafen: bis 30 m von Bauwerken die Hafentiefe, bis 90 m Übergang
  const out = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    let v = grid[k];
    const x = B.x0 + (i + 0.5) * CELL, y = B.y0 + (j + 0.5) * CELL;
    // Stege und Kai am Becken bekommen dessen Tiefe, sonst zöge das flache Wasser dahinter die Plätze an der Innenseite mit nach oben
    if (v < 0) { out[k] = d.nurIm && !d.rws && pointIn(d.nurIm, x, y) ? Math.round(d.harbourDepth * 10) : 0; continue; }
    if (Number.isNaN(v)) v = d.harbourDepth;
    // Becken und Kanäle ohne Peilung bekämen sonst die Tiefe des Fahrwassers davor
    if (boden && !gemessen[k] && !d.seeTiefe) v = Math.min(v, d.harbourDepth);
    const dd = dist(x, y);
    if (d.seeTiefe && !gemessen[k]) { let ufer = Infinity; for (const q of kueste) ufer = Math.min(ufer, segD(q[0], q[1], q[2], q[3], x, y)); v = Math.min(v, 0.6 + ufer / (d.binnen ? 4 : 12)); /* Kanalufer fallen steiler ab als Seeufer (Annahme) */ }
    for (const b of gemessen[k] ? [] : d.beckentiefe ?? []) if (pointIn(b.pts, x, y)) v = b.fest ? b.tiefe : Math.min(v, b.tiefe);
    if (d.felskueste) { let ufer = Infinity; for (const q of kueste) ufer = Math.min(ufer, segD(q[0], q[1], q[2], q[3], x, y)); v = Math.min(v, 1 + ufer / (d.felskueste === true ? 4 : d.felskueste)); }
    // Gepeilte Felder behalten ihren Wert auch neben Stegen und Molen, außer in einem angegebenen Becken (dort sind die Werte aus Landhöhen gemittelt)
    const w = d.nurIm ? +pointIn(d.nurIm, x, y) : gemessen[k] ? 0 : dd <= 30 ? 1 : dd >= 90 ? 0 : 1 - (dd - 30) / 60;
    v = Math.max(v, d.harbourDepth * w);
    // 0 heißt Land: Wasser bleibt mindestens 0,1 m, auch wo das grobe Raster ein Inselchen verschmiert
    out[k] = Math.max(1, Math.min(255, Math.round(v * 10)));
  }
  // im engen Hafen mit eigenem Umriss sind die Flachstellen vor den Molen echt
  if (d.ursprung && !d.nurIm) ohneScheinuntiefen(out, nx, ny, (k) => dist(B.x0 + ((k % nx) + 0.5) * CELL, B.y0 + (Math.floor(k / nx) + 0.5) * CELL), (k) => `${Math.round(B.x0 + ((k % nx) + 0.5) * CELL)}/${Math.round(B.y0 + (Math.floor(k / nx) + 0.5) * CELL)}`);
  return { x0: B.x0, y0: B.y0, cell: CELL, nx, ny, harbourDepth: d.harbourDepth, source: rws ? `Rijkswaterstaat, Bodenhöhen (${rws.date}), im Hafen Richtwert` : crop ? `Danmarks Dybdemodel 50 m (${crop.date}), im Hafen Richtwert` : d.stadt && !d.ursprung ? 'EMODnet Bathymetry, im Hafen Richtwert' : 'EMODnet Bathymetry (DDM 50 m), im Hafen Richtwert', dm: Buffer.from(out).toString('base64') };
}

/** Geländehöhe über Wasser (m · 4, 15-m-Raster) aus denselben EMODnet-Profilen; am Ufer auf null auslaufend, dort ist Kai */
function hoehenGrid(d: Def, plan: ReturnType<typeof convert>, raw: { lats: number[]; rows: (number | null)[][] }) {
  const B = plan.bounds, cell = 15, nx = Math.ceil((B.x1 - B.x0) / cell) + 1, ny = Math.ceil((B.y1 - B.y0) / cell) + 1;
  const kanten = plan.land.flatMap((pts) => pts.map((a, i) => [a, pts[(i + 1) % pts.length]])).filter(([a, b]) => {
    // Schnittkanten am Ausschnitt sind kein Ufer
    const rand = (p: number[]) => [p[0] <= B.x0 + 0.2, p[0] >= B.x1 - 0.2, p[1] <= B.y0 + 0.2, p[1] >= B.y1 - 0.2];
    const ra = rand(a), rb = rand(b); return !ra.some((v, i) => v && rb[i]);
  });
  const out = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = Math.min(B.x1, B.x0 + i * cell), y = Math.min(B.y1, B.y0 + j * cell);
    if (!plan.land.some((pts) => pointIn(pts, x, y))) continue;
    const fy = Math.min(raw.rows.length - 1.001, (y - B.y0) / 25), fx = ((x - B.x0) / (B.x1 - B.x0)) * 998.9;
    const r0 = Math.floor(fy), c0 = Math.floor(fx), h = (r: number, c: number) => Math.max(0, raw.rows[r]?.[c] ?? 0);
    const z = (h(r0, c0) * (1 - fx + c0) + h(r0, c0 + 1) * (fx - c0)) * (1 - fy + r0) + (h(r0 + 1, c0) * (1 - fx + c0) + h(r0 + 1, c0 + 1) * (fx - c0)) * (fy - r0);
    let dd = Infinity; for (const [a, b] of kanten) dd = Math.min(dd, segD(a[0], a[1], b[0], b[1], x, y));
    const t = Math.max(0, Math.min(1, d.steil ? (dd - 3) / d.steil.breit : (dd - 25) / 75));
    out[j * nx + i] = Math.min(255, Math.round(4 * Math.max(0, z - 1.3) * (d.steil?.hoch ?? 1) * t * t * (3 - 2 * t)));
  }
  return { x0: B.x0, y0: B.y0, cell, nx, ny, m: Buffer.from(out).toString('base64') };
}

/** Wald hebt das Höhenmodell um so viel an (m); geschätzt an den Ochseninseln, wo die wahren Höhen bekannt sind */
const KRONEN = 4;
/** ebenso dichte Bebauung (m, geschätzt) */
const HAEUSER = 2;
/** Das Höhenmodell misst Oberflächen: Hochhäuser, Speicher und Brücken stehen darin als Hügel. Neben großen Gebäuden (ab 500 m² oder 12 m hoch) und Großbauten fällt darum weg, was schmaler
 *  als 150 m aufragt (morphologisches Öffnen: tiefster Wert im Umkreis von 75 m, davon der höchste); bis 60 m voll, bis 105 m auslaufend. Gleichmäßige Hänge und breite Hügel bleiben,
 *  ebenso Dünen zwischen Einzelhäusern */
function ohneGebaeude(B: { x0: number; y0: number }, cell: number, nx: number, ny: number, z: (x: number, y: number) => number, gross: P[][]) {
  const r = Math.round(75 / cell), R = 2 * r + 1, w = nx + 2 * R, h = ny + 2 * R, scheibe: [number, number][] = [];
  for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (a * a + b * b <= r * r) scheibe.push([a, b]);
  const roh = new Float32Array(w * h), abstand = new Float32Array(w * h).fill(Infinity), ort = (i: number, j: number): P => [B.x0 + (i - R) * cell, B.y0 + (j - R) * cell];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) roh[j * w + i] = z(...ort(i, j));
  for (const pts of gross) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), von = (v: number, n: number) => Math.max(0, Math.floor((v - 105 - n) / cell) + R), bis = (v: number, n: number, m: number) => Math.min(m - 1, Math.ceil((v + 105 - n) / cell) + R);
    for (let j = von(Math.min(...ys), B.y0); j <= bis(Math.max(...ys), B.y0, h); j++) for (let i = von(Math.min(...xs), B.x0); i <= bis(Math.max(...xs), B.x0, w); i++) {
      const [x, y] = ort(i, j); let d = pointIn(pts, x, y) ? 0 : Infinity;
      for (let k = 0; d > 0 && k < pts.length; k++) { const q = pts[(k + 1) % pts.length]; d = Math.min(d, segD(pts[k][0], pts[k][1], q[0], q[1], x, y)); }
      abstand[j * w + i] = Math.min(abstand[j * w + i], d);
    }
  }
  const wert = (f: Float32Array, wahl: (a: number, b: number) => number) => f.map((v, n) => { const i = n % w, j = (n - i) / w; let m = v; for (const [a, b] of scheibe) { const p = i + a, q = j + b; if (p >= 0 && q >= 0 && p < w && q < h) m = wahl(m, f[q * w + p]); } return m; });
  const offen = wert(wert(roh, Math.min), Math.max);
  return (i: number, j: number) => {
    const n = (j + R) * w + i + R, k = Math.max(0, Math.min(1, (105 - abstand[n]) / 45)); if (!k) return roh[n];
    let m = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) m += offen[n + b * w + a] / 9; // Kanten des Filters glätten
    return roh[n] + k * (Math.min(roh[n], m) - roh[n]);
  };
}
const lageVon = (d: Def) => { const [lat0, lon0] = nullpunkt(d), kx = Math.cos((lat0 * Math.PI) / 180) * 111320, ky = 110540; return { lat: (y: number) => lat0 + y / ky, lon: (x: number) => lon0 + x / kx }; };

/** Höhenwerte als Base64: niederes Byte, dazu das höhere nur, wo ein Wert über 255 liegt (Berge der Adria) */
const zweiBytes = (w: Uint16Array): [string, string | null] => [Buffer.from(w.map((v) => v & 255)).toString('base64'), w.some((v) => v > 255) ? Buffer.from(w.map((v) => v >> 8)).toString('base64') : null];
/** wie hoehenGrid, aus dem feinen Höhenmodell */
async function feineHoehen(d: Def, plan: { bounds: { x0: number; y0: number; x1: number; y1: number }; land: P[][] }) {
  const lm = !!d.fein!.lm, B = plan.bounds, cell = lm ? 6 : 15, nx = Math.ceil((B.x1 - B.x0) / cell) + 1, ny = Math.ceil((B.y1 - B.y0) / cell) + 1, { lat, lon } = lageVon(d);
  const box: [number, number, number, number] = [lat(B.y0 - 250), lon(B.x0 - 250), lat(B.y1 + 250), lon(B.x1 + 250)], grob = await gelaende(box), klasse = await bodenklassen(box);
  // Lantmäteriet misst den Boden ohne Bäume und Häuser: dort nichts abziehen
  const fein = lm ? await lantmateriet(box) : null, z = fein ? (la: number, lo: number) => { const h = fein(la, lo); return Number.isNaN(h) ? grob(la, lo) : h; } : grob;
  const kanten = plan.land.flatMap((pts) => pts.map((a, i) => [a, pts[(i + 1) % pts.length]])).filter(([a, b]) => {
    const rand = (p: number[]) => [p[0] <= B.x0 + 0.2, p[0] >= B.x1 - 0.2, p[1] <= B.y0 + 0.2, p[1] >= B.y1 - 0.2], ra = rand(a), rb = rand(b);
    return !ra.some((v, i) => v && rb[i]);
  });
  const bauten = plan as { buildings?: any[]; stadt?: any[]; bloecke?: P[][]; grossbauten?: P[][] };
  const gross: P[][] = [...[...(bauten.buildings ?? []), ...(bauten.stadt ?? [])].filter((b) => d.fein!.flach || b.h >= 12 || Math.abs(area(b.pts)) >= 500).map((b) => b.pts), ...(bauten.bloecke ?? []).filter((b) => d.fein!.flach || Math.abs(area(b)) >= 500), ...(bauten.grossbauten ?? [])];
  const out = new Uint16Array(nx * ny), boden = ohneGebaeude(B, cell, nx, ny, (x, y) => z(lat(y), lon(x)), gross);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = Math.min(B.x1, B.x0 + i * cell), y = Math.min(B.y1, B.y0 + j * cell);
    if (!plan.land.some((pts) => pointIn(pts, x, y))) continue;
    let dd = Infinity; for (const [a, b] of kanten) dd = Math.min(dd, segD(a[0], a[1], b[0], b[1], x, y));
    const t = Math.max(0, Math.min(1, dd / d.fein!.ufer)), k = klasse(lat(y), lon(x)), hier = (d.fein!.klippe ? Math.max(boden(i, j), ...[0, 1, 2, 3, 4, 5, 6, 7].map((w) => z(lat(y + d.fein!.klippe! * Math.sin((w * Math.PI) / 4)), lon(x + d.fein!.klippe! * Math.cos((w * Math.PI) / 4))))) : boden(i, j)) - (lm ? 0 : k === BAUM ? KRONEN : k === 50 ? HAEUSER : 0);
    const hoechst = Math.min(Infinity, ...(d.fein!.hoechst ?? []).filter((h) => Math.hypot(h[0] - x, h[1] - y) < h[2]).map((h) => h[3]));
    out[j * nx + i] = Math.round(4 * Math.max(0, Math.min(hier, hoechst) - 1.3) * t * t * (3 - 2 * t));
  }
  const [m, h] = zweiBytes(out);
  return { x0: B.x0, y0: B.y0, cell, nx, ny, m, ...(h ? { h } : {}) };
}

/** Felsstellen der Schären aus Gelände (Lantmäteriet), Bodenklassen (WorldCover) und Tiefenraster */
async function felsstellen(d: Def, plan: any, depth: { x0: number; y0: number; cell: number; nx: number; ny: number; dm: string }) {
  const B = plan.bounds, { lat, lon } = lageVon(d), box: [number, number, number, number] = [lat(B.y0), lon(B.x0), lat(B.y1), lon(B.x1)];
  const z = await lantmateriet(box), k = await bodenklassen(box), roh = Buffer.from(depth.dm, 'base64');
  const tiefe = (x: number, y: number) => { const i = Math.floor((x - depth.x0) / depth.cell), j = Math.floor((y - depth.y0) / depth.cell); return i < 0 || j < 0 || i >= depth.nx || j >= depth.ny ? 0 : roh[j * depth.nx + i] / 10; };
  return sucheFelsstellen(plan, (x, y) => { const h = z(lat(y), lon(x)); return Number.isNaN(h) ? 0 : h; }, (x, y) => k(lat(y), lon(x)), tiefe);
}

/** Feuer der Umgebung bis 14 km dazu, soweit man sie vom Wasser im Ausschnitt sieht (Augenhöhe 3 m, Wald 10 m höher als das Gelände) */
async function mitFernfeuer(d: Def, plan: { bounds: { x0: number; y0: number; x1: number; y1: number }; land: P[][] }, nah: any[]) {
  if (!d.fein?.feuer) return nah;
  const B = plan.bounds, R = 14000, { lat, lon } = lageVon(d), eigene = nah.filter((f) => !f.fern);
  const alle = feuerAus(d, { elements: JSON.parse(readFileSync(`scripts/data/feuer-${d.fein.feuer}.json`, 'utf8')) }).filter((f) => Math.hypot(f.x, f.y) < R && !eigene.some((q) => Math.hypot(q.x - f.x, q.y - f.y) < 10));
  const box: [number, number, number, number] = [lat(-R) - 0.002, lon(-R) - 0.002, lat(R) + 0.002, lon(R) + 0.002], z = await gelaende(box), klasse = await bodenklassen(box);
  const auge: P[] = []; for (let y = B.y0 + 60; y < B.y1; y += 300) for (let x = B.x0 + 60; x < B.x1; x += 300) if (!plan.land.some((pts) => pointIn(pts, x, y))) auge.push([x, y]);
  const frei = (f: any) => auge.some(([ax, ay]) => {
    const w = Math.hypot(f.x - ax, f.y - ay), n = Math.ceil(w / 50);
    for (let i = 1; i < n - 1; i++) { const t = i / n, x = ax + (f.x - ax) * t, y = ay + (f.y - ay) * t, k = klasse(lat(y), lon(x)); if (k === 80 || k === 0) continue; if (z(lat(y), lon(x)) + (k === BAUM ? 10 : 0) + (t * (1 - t) * w * w * 0.87) / 12_742_000 > 3 + (f.z - 3) * t) return false; }
    return true;
  });
  const da = alle.filter(frei).map((f) => ({ ...f, fern: true }));
  console.log(`  Feuer der Umgebung: ${da.length} von ${alle.length} zu sehen: ${da.map((f) => f.name || f.nr || (f.tonne ? 'Tonne' : 'Feuer')).join(', ')}`);
  return [...eigene, ...da];
}

/** Das Ufer ringsum, soweit man es vom Wasser im Ausschnitt sehen kann (Augenhöhe 8 m, mit Erdkrümmung): Höhe in halben Metern und Art
 *  (0 nichts zu sehen, 1 Wasser, 2 Feld oder Wiese, 3 Wald, 4 bebaut), 60-m-Raster bis 7 km. Gezeichnet in src/view/fernufer.ts */
async function fernufer(d: Def, plan: { bounds: { x0: number; y0: number; x1: number; y1: number }; land: P[][] }) {
  const B = plan.bounds, cell = 60, R = 7000, n = Math.round((2 * R) / cell) + 1, x0 = -R, y0 = -R, { lat, lon } = lageVon(d);
  const box: [number, number, number, number] = [lat(-R) - 0.002, lon(-R) - 0.002, lat(R) + 0.002, lon(R) + 0.002], z = await gelaende(box), klasse = await bodenklassen(box);
  const hoch = new Float32Array(n * n), art = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = x0 + i * cell, y = y0 + j * cell, zahl = [0, 0, 0, 0, 0];
    for (const u of [-20, 0, 20]) for (const v of [-20, 0, 20]) { const k = klasse(lat(y + v), lon(x + u)); zahl[k === 80 || k === 0 ? 1 : k === BAUM ? 3 : k === 50 ? 4 : 2]++; }
    if (zahl[4] >= 3) zahl[4] += 4; // Dörfer sind in 10 m meist Garten: schon ein Drittel bebaut zählt als Ort
    const a = zahl.indexOf(Math.max(...zahl)); art[j * n + i] = a;
    hoch[j * n + i] = a === 1 ? 0 : Math.max(1, z(lat(y), lon(x)) - (a === 3 ? KRONEN : 0));
  }
  const krone = (k: number) => hoch[k] + (art[k] === 3 ? 14 : art[k] === 4 ? 6 : 0), sichtbar = new Uint8Array(n * n);
  const auge: P[] = [];
  for (let y = B.y0 + 60; y < B.y1; y += 420) for (let x = B.x0 + 60; x < B.x1; x += 420) if (!plan.land.some((pts) => pointIn(pts, x, y))) auge.push([x, y]);
  // Wo nah am Hafen Hänge über 64 m stehen, auch von der Kamera über dem Boot (30 m) und ohne Kronen als Sichtschutz, verdeckte Mulden bis 1,5 km gefüllt: Sonst klafft zwischen Hafenhang und Berg dahinter ein Loch (Komolac, 2026-12-28)
  const blicke = [[8, 1], ...(hoch.some((v, k) => v > 64 && Math.hypot(x0 + (k % n) * cell, y0 + Math.floor(k / n) * cell) < 1500) ? [[30, 0]] : [])];
  for (const [hoehe, kronen] of blicke) for (const [ax, ay] of auge) for (let w = 0; w < 1440; w++) {
    const c = Math.cos((w * Math.PI) / 720), s = Math.sin((w * Math.PI) / 720); let steil = -1, mulde: number[] = [];
    for (let r = 60; r < R * 1.6; r += 40) {
      const i = Math.round((ax + c * r - x0) / cell), j = Math.round((ay + s * r - y0) / cell); if (i < 0 || j < 0 || i >= n || j >= n) break;
      const k = j * n + i; if (art[k] === 1) continue;
      const runter = hoehe + (r * r * 0.87) / 12_742_000, q = (krone(k) - runter) / r; if (q > steil - 0.0004) { sichtbar[k] = 1; if (!kronen && mulde.length <= 38) for (const m of mulde) sichtbar[m] = 1; mulde = []; } else mulde.push(k); steil = Math.max(steil, kronen ? q : (hoch[k] - runter) / r);
    }
  }
  const Z = new Uint16Array(n * n), A = new Uint8Array(n * n); let da = 0;
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, x = x0 + i * cell, y = y0 + j * cell;
    if (x > B.x0 + cell && x < B.x1 - cell && y > B.y0 + cell && y < B.y1 - cell) continue; // dort steht das Gelände des Hafens selbst
    if (![-1, 0, 1].some((v) => [-1, 0, 1].some((u) => sichtbar[k + v * n + u]))) continue;
    A[k] = art[k]; Z[k] = Math.round(hoch[k] * 2); if (art[k] > 1) da++;
  }
  console.log(`  Fernufer: ${da} von ${art.filter((a) => a > 1).length} Landfeldern zu sehen`);
  const [zz, h] = zweiBytes(Z);
  return { x0, y0, cell, n, z: zz, ...(h ? { h } : {}), a: Buffer.from(A).toString('base64') };
}

/** Baumflächen im 10-m-Raster des Plans, ein Bit je Zelle, zeilenweise von Süden */
async function baumdecke(d: Def, B: { x0: number; y0: number; x1: number; y1: number }) {
  const [lat0, lon0] = nullpunkt(d), kx = Math.cos((lat0 * Math.PI) / 180) * 111320, ky = 110540, cell = 10, nx = Math.ceil((B.x1 - B.x0) / cell), ny = Math.ceil((B.y1 - B.y0) / cell);
  const lat = (j: number) => lat0 + (B.y0 + (j + 0.5) * cell) / ky, lon = (i: number) => lon0 + (B.x0 + (i + 0.5) * cell) / kx;
  const klasse = await bodenklassen([lat(0), lon(0), lat(ny), lon(nx)]);
  const maske = (k: number) => { const bits = new Uint8Array(Math.ceil((nx * ny) / 8)); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (klasse(lat(j), lon(i)) === k) bits[(j * nx + i) >> 3] |= 1 << ((j * nx + i) & 7); return Buffer.from(bits).toString('base64'); };
  // Buschland nur am Mittelmeer: dort ist es Macchia, im Norden kaum vorhanden
  return { x0: B.x0, y0: B.y0, cell, nx, ny, m: maske(BAUM), ...(B.y0 < 0 && lat0 < 46 ? { b: maske(BUSCH) } : {}) };
}

/** Krankenhäuser, Schulen, Rathäuser, Märkte, Hochhäuser: große Einzelbauten, keine Zeile schmaler Häuser (Auswahl nach Merkmalen der Karte, ab 6000 m² angenommen) */
const grossbau = (t: Record<string, string>, flaeche: number) => /^(hospital|school|university|college|townhall|social_facility|community_centre)$/.test(t.amenity ?? '') || /^(hospital|school|university|college|hotel|retail|industrial|warehouse|chapel|church|public|civic)$/.test(t.building ?? '') || Number(t['building:levels'] ?? 0) >= 4 || flaeche > 6000;
/** Anteil von p, der schon unter einem der Häuser liegt (Raster aus 20 × 20 Punkten) */
function verdeckt(p: P[], haeuser: P[][]): number {
  const x = p.map((q) => q[0]), y = p.map((q) => q[1]), x0 = Math.min(...x), x1 = Math.max(...x), y0 = Math.min(...y), y1 = Math.max(...y);
  const nah = haeuser.filter((h) => Math.min(...h.map((q) => q[0])) < x1 && Math.max(...h.map((q) => q[0])) > x0 && Math.min(...h.map((q) => q[1])) < y1 && Math.max(...h.map((q) => q[1])) > y0);
  let alle = 0, belegt = 0;
  for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) {
    const u = x0 + ((x1 - x0) * (i + 0.5)) / 20, v = y0 + ((y1 - y0) * (j + 0.5)) / 20;
    if (pointIn(p, u, v)) { alle++; if (nah.some((h) => pointIn(h, u, v))) belegt++; }
  }
  return alle ? belegt / alle : 0;
}
/** Umrisse der Häuserblocks: Außenringe aneinandergesetzt, gegen den Uhrzeigersinn, damit die Häuser links der Linie stehen */
function bloeckeAus(d: Def, plan: any, raw: any): { bloecke: P[][]; grossbauten?: P[][] } {
  const { lat, lon } = plan.origin, kx = 111320 * Math.cos((lat * Math.PI) / 180), aus: P[][] = [], gross: P[][] = [], b = plan.bounds, haeuser: P[][] = [...plan.buildings, ...(plan.stadt ?? [])].map((q: { pts: P[] }) => q.pts);
  for (const x of raw.elements) {
    if (x.type !== 'relation' || d.ohne?.includes(x.id) || x.tags?.building === 'roof') continue;
    const offen: P[][] = x.members.filter((m: any) => m.role !== 'inner' && (x.tags?.type !== 'building' || m.role === 'outline') /* Gebäudeteile sind keine Häuser */ && m.geometry).map((m: any) => m.geometry.map((p: any): P => [(p.lon - lon) * kx, (p.lat - lat) * 110540]));
    const gleich = (p: P, q: P) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.05;
    while (offen.length) {
      let ring = offen.shift()!;
      while (!gleich(ring[0], ring[ring.length - 1])) {
        const i = offen.findIndex((o) => gleich(o[0], ring[ring.length - 1]) || gleich(o[o.length - 1], ring[ring.length - 1])); if (i < 0) break;
        const o = offen.splice(i, 1)[0]; ring = [...ring, ...(gleich(o[0], ring[ring.length - 1]) ? o : o.reverse()).slice(1)];
      }
      if (!gleich(ring[0], ring[ring.length - 1]) || !ring.every(([px, py]) => px > b.x0 && px < b.x1 && py > b.y0 && py < b.y1)) continue;
      const p = simplify(ring.slice(0, -1), 1), flaeche = Math.abs(area(p)); if (flaeche < 60) continue;
      // Relationen vom Typ „building“ fassen ein Haus und seine Teile zusammen: Das Haus steht dann schon im Plan, beides steckte ineinander (Helgoland)
      if (verdeckt(p, haeuser) > 0.3 || verdeckt(p, [...aus, ...gross]) > 0.3) continue;
      (grossbau(x.tags ?? {}, flaeche) ? gross : aus).push((area(p) > 0 ? p : p.reverse()).map(([px, py]): P => [r1(px), r1(py)]));
    }
  }
  return { bloecke: aus, ...(gross.length ? { grossbauten: gross } : {}) };
}

const mitReben = async (d: Def) => { const roh = await fetchRaw(d, '-umgebung'); return ANDERADRIA(d) ? { ...roh, elements: [...roh.elements, ...(await rebenRoh()).elements] } : roh; };
const mitBaeumen = async (d: Def, umgebung: any, bounds: any) => (umgebung && d.baumdecke !== false ? { ...umgebung, baumdecke: await baumdecke(d, bounds) } : umgebung);
const bodenVon = async (d: Def) => (d.rws ? rwsAusschnitt(d.id, d.bbox, d.rws.netz, !!d.rws.zeeland) : null);
const nurHoehen = process.argv.includes('--nur-hoehen'), nurFelsstellen = process.argv.includes('--nur-felsstellen');
const auszug = process.argv.find((a) => a.startsWith('--auszug='))?.slice(9);
const nurUmgebung = process.argv.includes('--nur-umgebung'), nurFeuer = process.argv.includes('--nur-feuer'), nurZeichen = process.argv.includes('--nur-zeichen'), nurTiefen = process.argv.includes('--nur-tiefen'), nurDetails = process.argv.includes('--nur-details'), nurBloecke = process.argv.includes('--nur-bloecke'), nurBaeume = process.argv.includes('--nur-baeume'), want = process.argv.slice(2).filter((a) => !a.startsWith('--'));
// Fehlende Rohdaten auf einmal aus einem Länderauszug schneiden, statt Overpass zu fragen (scripts/osm-auszug.ts)
if (auszug) {
  const alle = HARBORS.filter((d) => want.includes(d.id)).flatMap((d) => (['', '-umgebung', '-details', ...(d.becken || d.see || d.binnen ? ['-wasser'] : []), ...(d.bloecke ? ['-bloecke'] : [])] as Teil[]).map((t) => ({ datei: `.cache/osm/${d.id}${t}.json`, q: abfrage(d, t) })));
  if (HARBORS.some((d) => want.includes(d.id) && ANDERADRIA(d))) alle.push({ datei: '.cache/osm/reben.json', q: rebenAbfrage() });
  const offen = alle.filter((a) => !existsSync(a.datei));
  mkdirSync('.cache/osm', { recursive: true });
  // Mehrere Auszüge mit Komma: Häfen an einer Landesgrenze (Vegesack: Bremen und Niedersachsen). Was in beiden steht, zählt einmal, mit dem längeren Verlauf
  const gemischt = () => {
    const [erster, ...weitere] = auszug.split(',').map((f) => schneide(f, offen.map((a) => a.q)));
    const umfang = (e: any) => (e.geometry?.length ?? 0) + (e.members ?? []).reduce((n: number, m: any) => n + (m.geometry?.length ?? 0), 0);
    return erster.map((e, i) => { const m = new Map<string, any>(); for (const q of [e, ...weitere.map((w) => w[i])]) for (const o of q.elements as any[]) { const k = `${o.type}${o.id}`, da = m.get(k); if (!da || umfang(o) > umfang(da)) m.set(k, o); } return { ...e, elements: [...m.values()] }; });
  };
  if (offen.length) gemischt().forEach((e, i) => { writeFileSync(offen[i].datei, JSON.stringify(e)); console.log(`${offen[i].datei}: ${e.elements.length} Objekte aus dem Auszug`); });
}
for (const d of HARBORS) {
  if (want.length && !want.includes(d.id)) continue;
  if (nurTiefen) {
    if (!d.ddm && !d.rws) { if (want.length) console.log(`${d.name}: ohne \`ddm\` und \`rws\`, übersprungen`); continue; }
    const datei = `src/hafen/plans/${d.id}.json`, { depth: _, ...alt } = JSON.parse(readFileSync(datei, 'utf8')), depth = depthGrid(d, alt, null, await bodenVon(d));
    writeFileSync(datei, JSON.stringify({ ...alt, depth }));
    console.log(`${d.name}: Tiefenraster ${depth.nx} × ${depth.ny}, ${depth.source}`);
    continue;
  }
  if (nurFelsstellen) {
    if (!d.felsstellen) { if (want.length) console.log(`${d.name}: ohne \`felsstellen\`, übersprungen`); continue; }
    const datei = `src/hafen/plans/${d.id}.json`, alt = JSON.parse(readFileSync(datei, 'utf8')), f = await felsstellen(d, alt, alt.depth);
    writeFileSync(datei, JSON.stringify({ ...alt, felsstellen: f }));
    console.log(`${d.name}: ${f.length} Felsstellen ${f.map((q) => `${q.x}/${q.y} (${q.wert})`).join(', ')}`);
    continue;
  }
  if (nurHoehen) {
    if (!d.fein) { if (want.length) console.log(`${d.name}: ohne \`fein\`, übersprungen`); continue; }
    const datei = `src/hafen/plans/${d.id}.json`, alt = JSON.parse(readFileSync(datei, 'utf8'));
    writeFileSync(datei, JSON.stringify({ ...alt, feuer: await mitFernfeuer(d, alt, alt.feuer), hoehen: await feineHoehen(d, alt), fern: await fernufer(d, alt) }));
    console.log(`${d.name}: Höhen und Fernufer aus GLO-30`);
    continue;
  }
  if (nurBaeume) {
    const datei = `src/hafen/plans/${d.id}.json`, { depth, umgebung, ...alt } = JSON.parse(readFileSync(datei, 'utf8')), { baumdecke: _alt, ...rest } = umgebung ?? {}, decke = d.baumdecke === false ? undefined : await baumdecke(d, alt.bounds);
    writeFileSync(datei, JSON.stringify({ ...alt, umgebung: { ...rest, ...(decke ? { baumdecke: decke } : {}) }, depth }));
    const zahl = (m?: string) => (m ? Buffer.from(m, 'base64').reduce((q, v) => q + v.toString(2).replace(/0/g, '').length, 0) / 100 : 0);
    console.log(`${d.id}: ${zahl(decke?.m).toFixed(1)} ha Bäume, ${zahl(decke?.b).toFixed(1)} ha Busch`);
    continue;
  }
  const details = d.details !== false && !nurFeuer && !nurZeichen ? { ...detailsAus(d, await fetchRaw(d, '-details')) } : undefined;
  if (nurDetails) {
    if (!details) { if (want.length) console.log(`${d.name}: ohne \`details\`, übersprungen`); continue; }
    const datei = `src/hafen/plans/${d.id}.json`, plan = JSON.parse(readFileSync(datei, 'utf8'));
    writeFileSync(datei, JSON.stringify({ ...plan, umgebung: { ...plan.umgebung, ...details } }));
    console.log(`${d.name}: ${details.linien.length} Linien, ${details.teiche.length} Teiche, ${details.gaerten.length} Grundstücke, ${details.dinge.length} Kleinteile`);
    continue;
  }
  if (nurBloecke) {
    if (!d.bloecke) { if (want.length) console.log(`${d.name}: ohne \`bloecke\`, übersprungen`); continue; }
    const datei = `src/hafen/plans/${d.id}.json`, { depth, grossbauten: _alt, ...alt } = JSON.parse(readFileSync(datei, 'utf8')), neu = bloeckeAus(d, alt, await fetchRaw(d, '-bloecke'));
    writeFileSync(datei, JSON.stringify({ ...alt, ...neu, depth }));
    console.log(`${d.name}: ${neu.bloecke.length} Häuserblocks, ${neu.grossbauten?.length ?? 0} große Einzelbauten`);
    continue;
  }
  const umgebung = nurFeuer || nurZeichen ? null : { ...umgebungAus(d, await mitReben(d)), ...details };
  if (nurUmgebung) {
    const datei = `src/hafen/plans/${d.id}.json`, { depth, umgebung: _, ...alt } = JSON.parse(readFileSync(datei, 'utf8'));
    writeFileSync(datei, JSON.stringify({ ...alt, umgebung: await mitBaeumen(d, umgebung, alt.bounds), depth }));
    console.log(`${d.name}: ${umgebung!.baeume.length} Bäume, ${umgebung!.flaechen.length} Flächen`);
    continue;
  }
  const raw = await fetchRaw(d);
  if (nurFeuer) {
    const datei = `src/hafen/plans/${d.id}.json`, { depth, ...alt } = JSON.parse(readFileSync(datei, 'utf8'));
    const feuer = await mitFernfeuer(d, alt, feuerAus(d, raw));
    writeFileSync(datei, JSON.stringify({ ...alt, feuer, depth }));
    console.log(`${d.name}: ${feuer.length} Feuer`);
    continue;
  }
  const plan = convert(d, raw, d.becken || d.see || d.binnen ? await fetchRaw(d, '-wasser') : undefined);
  if (nurZeichen) {
    const datei = `src/hafen/plans/${d.id}.json`, { depth, ...alt } = JSON.parse(readFileSync(datei, 'utf8'));
    writeFileSync(datei, JSON.stringify({ ...alt, marks: plan.marks, depth }));
    console.log(`${d.name}: ${plan.marks.length} Seezeichen (vorher ${alt.marks.length})`);
    continue;
  }
  const profile = await fetchDepth(d), depth = depthGrid(d, plan, profile, await bodenVon(d));
  writeFileSync(`src/hafen/plans/${d.id}.json`, JSON.stringify({ ...plan, ...(d.bloecke ? bloeckeAus(d, plan, await fetchRaw(d, '-bloecke')) : {}), ...(d.fein ? { feuer: await mitFernfeuer(d, plan, plan.feuer), hoehen: await feineHoehen(d, plan), fern: await fernufer(d, plan) } : d.stadt ? { hoehen: hoehenGrid(d, plan, profile) } : {}), umgebung: await mitBaeumen(d, umgebung, plan.bounds), depth, ...(d.felsstellen ? { felsstellen: await felsstellen(d, plan, depth) } : {}) }));
  const n = (k: keyof typeof plan) => (Array.isArray(plan[k]) ? (plan[k] as unknown[]).length : 0);
  console.log(`${d.name}: ${Math.round(plan.bounds.x1 - plan.bounds.x0)} × ${Math.round(plan.bounds.y1 - plan.bounds.y0)} m, Land ${n('land')}, Molen ${n('moles')}, Stege ${n('piers')}, Gebäude ${n('buildings')}, Seezeichen ${n('marks')}, Dalben ${n('piles')}, Tiefenraster ${depth.nx} × ${depth.ny}`);
}
