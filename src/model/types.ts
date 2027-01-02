import type { SchalterId } from '../ui/schalter';
// Gemeinsame Typen. Längen in Metern, Massen in kg, Winkel in Grad (wenn nicht anders angegeben).

/** flach: durchgehender flacher Kiel eines Verdränger-Motorboots, Propeller und Ruder dahinter */
export type KeelType = 'langkiel' | 'kurzkiel' | 'flossenkiel' | 'bulbkiel' | 'flach';
export type SternType = 'spiegel' | 'spitzgatt' | 'modern';
/** Propeller beim Segeln: ohne (idealisiert), Falt-, Drehflügel- (2–3 bzw. 4 Flügel), fester 2- oder 3-Flügel-Propeller (Welle blockiert) */
export type PropType = 'ohne' | 'falt' | 'drehfluegel' | 'drehfluegel4' | 'fest2' | 'fest3';
export type ClothType = 'baumwolle' | 'dacron_alt' | 'dacron_neu' | 'laminat';
export type HeadsailHandling = 'rollfock' | 'stagreiter';
export type RigType = 'slup_topp' | 'slup_frak' | 'kutter' | 'ketsch' | 'yawl' | 'schoner' | 'kat';
export type SecondJib = 'keine' | 'kutterstag' | 'passat';
export type SailRole = 'main' | 'jib' | 'jib2' | 'mizzen' | 'foresail';

/** Aussehen im Hafenkino (ohne Einfluss auf die Physik) */
export interface BootsOptik {
  /** Form von Bug und Heck aus Riss oder Foto, nur fürs Aussehen; ohne Angabe Faustregel je Heckform */
  form?: {
    /** Überhang des Stevens vor der Wasserlinie (m); seine Krümmung: 1 = gerade, 1,5 = löffelig */
    steven?: number; stevenform?: number;
    /** Zulauf im Grundriss: 0,6 = füllig, 0,85 = scharf (mehr passt nicht zu Klampen und Kollisionsumriss) */
    schaerfe?: number;
    /** Hecküberhang hinter der Wasserlinie (m); Spiegelbreite als Anteil der größten Breite; Unterkante des Spiegels über Wasser (m) */
    heck?: number; heckbreite?: number; heckhoehe?: number;
    /** Freibord an Bug und Heck (m) aus Messung oder Riss, sonst Faustregel für den Decksprung */
    sprung?: [bug: number, heck: number];
    /** Neigung des Spiegels (m): positiv = Deck endet vor der Unterkante, negativ = Deck ragt darüber hinaus */
    spiegel?: number;
  };
  /** Rumpf: lackiert in `hullColor` oder geklinkerte Mahagoniplanken */
  rumpf: 'lack' | 'klinker';
  /** Farbton geklinkerter Planken, sonst rotes Mahagoni */
  holzton?: string;
  deck: 'teak' | 'hell';
  aufbau: 'mahagoni' | 'weiss';
  /** Kajütdach mit Teakstäben in einem Mahagonirahmen (sonst weiß) */
  dach?: 'teak';
  /** Fußreling, Scheuerleiste, Handläufe */
  leisten: 'mahagoni' | 'teak' | 'alu';
  /** rumpf = kleine Fenster in der Bordwand statt im Aufbau */
  fenster: 'einzeln' | 'band' | 'rumpf' | 'bullaugen';
  /** Beschläge aus Messing, Oberlicht und Lüfter auf dem Deckshaus, hölzernes Speichenrad */
  klassisch?: boolean;
  reling: boolean;
  /** Teak auf den Duchten, auch wenn das Deck keins hat */
  plichtTeak?: boolean;
  spiegel?: 'mahagoni';
  /** geneigter Spiegel mit außen angehängtem Ruder, Pinne darüber */
  heckruder?: boolean;
  /** Form der Kajüte; ohne Angabe eine durchgehende Kajüte vom Vorschiff bis zur Plicht */
  kajuete?: {
    /** Vorderkante (Anteil der Länge vom Bug, sonst 0,29) */
    von?: number;
    /** Höhe gegenüber der Regel, Länge der schrägen Vorderseite (m) */
    hoehe?: number; schraege?: number;
    /** Ab hier (Anteil der Länge) eine Stufe höher */
    stufe?: number;
    /** steile, im Grundriss runde Vorderseite */
    rund?: boolean;
    /** Fenster einzeln: Mitte (Anteil der Länge vom Bug), Breite (m) und Höhe (m, sonst 0,17; ab 0,25 mit schräger Vorderkante; Bullaugen oval in dieser Breite), sonst gleichmäßig verteilt */
    fenster?: [number, number, number?][];
    /** Luken auf dem Dach statt im Vordeck: Mitte (Anteil der Länge) und Kantenlänge (m) */
    luken?: [number, number][];
  };
  /** Plicht in der Mitte mit fester Windschutzscheibe, dahinter die Achterkajüte */
  mittelcockpit?: boolean;
  /** Achterkajüte ohne Windschutzscheibe davor: von–bis (Anteil der Länge vom Bug) */
  achterkajuete?: [number, number];
  /** Badeleiter am Heckkorb, Fender ohne blaue Kappen; nur am eigenen Boot */
  heckleiter?: boolean;
  /** Nationalflagge am Heck und Tasche mit der Rettungsschlinge statt des Rettungskragens; nur am eigenen Boot */
  hecktasche?: boolean;
  /** Höhe der Fußreling (m), sonst 0,07; ab 0,1 mit Metallschiene statt der Scheuerleiste aus Teak */
  fussreling?: number;
  /** Farben von Zierstreifen, Wasserpass und Antifouling */
  streifen?: string;
  /** Zierstreifen von–bis unter der Deckskante (m), sonst 0,13–0,2; breit = Farbband */
  streifenLage?: [number, number];
  /** Rumpffenster: Lage als Anteil der Länge vom Bug (sonst vier nach der HR 352), wahlweise mit Breite und Höhe (m, sonst 0,34 × 0,11) */
  rumpffenster?: (number | [number, number, number])[];
  wasserpass?: string;
  unterwasser?: string;
  /** schräge Lücken im Farbband am Heck: Lage als Anteil der Länge (von, bis) */
  streifenLuecken?: [number, number][];
  /** Farbband an den Seiten von Kajüte, Plichtsüll und Achterkajüte, darin die Fenster */
  band?: string;
  /** hohes Mahagonisüll, das die Plicht ganz umläuft und achtern gerundet ist: Höhe über Deck (m), sonst zwei niedrige Seiten */
  suell?: number;
  /** helle Scheuerleiste am Rumpf, so viele Meter unter der Deckskante (0 = keine, ohne Angabe Teak dicht darunter) */
  scheuerleiste?: number;
  /** weiße Radsäule mit Kompass, sonst Edelstahlrohr */
  radsaeule?: boolean;
  /** Steuerrad und Säule aus Holz, Kompass vor dem Rad */
  holzrad?: boolean;
  /** Farbe von Mast und Baum, sonst blankes Aluminium oder Holz nach Bauart */
  mast?: string;
  /** Masttopp oberhalb der oberen Saling in dieser Farbe gestrichen */
  masttop?: string;
  /** Plicht: Vorder- und Hinterkante (Anteil der Länge vom Bug), ohne Angabe Faustregel je Bauart */
  plicht?: [number, number];
  /** Fußreling aus Teak bei sonst metallenen Beschlägen */
  teakreling?: boolean;
  /** großes Rad, das bis dicht über den Plichtboden reicht: Halbmesser (m) */
  radgross?: number;
  /** so viele weitere Linien über dem Wasserpass, in derselben Farbe */
  wasserlinien?: number;
  /** schwarze Steuerräder mit dünnem Kranz */
  schwarzrad?: boolean;
  /** zwei Steuerräder bei nur einem Ruder */
  zweiRaeder?: boolean;
  /** hohes Plichtsüll mit Fenster, das die Kajütwand verlängert und hier (Anteil der Länge vom Bug) ausläuft */
  suellhoch?: number;
  /** Plichttisch mit geklappten Platten: Mitte (Anteil der Länge vom Bug) */
  tisch?: number;
  /** Steuersäule (Anteil der Länge vom Bug) */
  rad?: number;
  /** Tuchfarbe der Sprayhood; nur am eigenen Boot */
  sprayhood?: string;
  /** Tuchfarbe der Großsegelpersenning, sonst wie die Sprayhood; nur am eigenen Boot */
  persenning?: string;
  /** Tuchfarbe des umgelegten Biminis über der Plicht; nur am eigenen Boot */
  bimini?: string;
  /** Solarmodul an der Reling neben der Plicht, je Seite; nur am eigenen Boot */
  solar?: boolean;
}

export interface HullParams {
  loa: number;          // Länge über alles
  lwl: number;          // Wasserlinienlänge
  beam: number;         // größte Breite
  bwl: number;          // Breite in der Wasserlinie
  draft: number;        // Tiefgang
  displacement: number; // kg
  ballast: number;      // kg
  freeboard: number;    // Freibord mittschiffs
  keel: KeelType;
  stern: SternType;
  /** Abstand Lateralschwerpunkt (Kielmitte) vom Bug, als Anteil der LOA */
  clrFromBow: number;
  hullColor: string;
  /** Holz, Leisten und Farben im Hafenkino; ohne Angabe nach Bauart */
  optik?: BootsOptik;
  /** Badeheck: Ab `von` (Anteil der Länge) fällt die Bordwand bis zur Plattform ab, `hoehe` (m) über dem Wasser; Stufen dazwischen */
  badeheck?: { von: number; hoehe: number };
  /** Überhang hinter der Wasserlinie (m); ohne Angabe Faustregel je Heckform */
  heckUeberhang?: number;
  sectionFullness: number; // Exponent Spantform 2 = rund, 3–4 = kastig/modern
  /** Propeller beim Segeln; ohne Angabe „ohne“ (kein Propellerwiderstand) */
  prop?: PropType;
  /** Saildrive: Propeller waagerecht und tief unter dem Rumpf, dicht hinter dem Kiel; ohne Angabe Welle */
  saildrive?: boolean;
  /** Propellerdurchmesser (m); ohne Angabe aus der Wasserlinienlänge geschätzt */
  propDiameter?: number;
  /** Motorleistung (kW); ohne Angabe aus der Verdrängung geschätzt */
  enginePower?: number;
  /** Leerlauf- und Höchstdrehzahl der Maschine (U/min), nur für die Anzeige; ohne Angabe runde Werte (model/drehzahl.ts) */
  drehzahl?: [number, number];
  /** Propellerdrehsinn voraus, von achtern gesehen; ohne Angabe rechtsgängig (Radeffekt achteraus: Heck nach Backbord) */
  propHand?: 'rechts' | 'links';
  /** mittlere Länge der Kielflosse unter dem Rumpf (m), aus dem Riss abgelesen; ohne Angabe Faustregel je Kielart */
  kielSehne?: number;
  /** Zwei Ruderblätter seitlich neben der Mittellinie (und zwei Steuerräder): Der Schraubenstrahl läuft zwischen ihnen durch */
  doppelruder?: boolean;
  /** Steuerung: Pinne oder Rad; ohne Angabe nach Bootsgröße geschätzt */
  steering?: 'pinne' | 'rad';
  /** Bugstrahlruder: true = Schub aus der Bootslänge geschätzt, Zahl = Schub in kp; ohne Angabe keins */
  bowThruster?: boolean | number;
  /** Korrekturfaktoren für das Manövriermodell in den Bootsdaten (1 = Modell unverändert) */
  manoeuvre?: ManoeuvreTrim;
}

export interface ManoeuvreTrim {
  /** Motorleistung/Schub */
  power?: number;
  /** Ruderwirkung */
  rudder?: number;
  /** Radeffekt */
  walk?: number;
  /** Schub achteraus */
  astern?: number;
  /** Windangriff */
  windage?: number;
  /** Winddruckpunkt so viel weiter vorn (Anteil der LüA, 0 = Modell unverändert): Das Boot dreht schneller mit dem Heck in den Wind */
  windHebel?: number;
}

/** Gaffel: Spiere an der Oberkante des Segels, Länge (m) und Winkel über der Waagerechten (°) */
export interface Gaffel { laenge: number; winkel: number; /** Toppsegel darüber, nur ungerefft; braucht einen Mast, der weit über die Gaffel reicht */ topp?: true }

export interface RigParams {
  rigType: RigType;
  I: number;  // Vorstaghöhe über Deck
  J: number;  // Vorsegeldreieck-Basis (Stag bis Mast)
  P: number;  // Großsegel-Vorliek
  E: number;  // Großsegel-Unterliek (Baum)
  mastFromBow: number; // Abstand Großmast vom Bug (m)
  boomHeight: number;  // Baumhöhe über Deck
  mastHeightFactor: number; // Skalierung des Riggs in der Höhe (1 = Original)
  fractional: number;  // Anteil der Masthöhe, an dem das Vorstag angreift (1 = Topp)
  headsailOverlap: number; // LP/J: 0.85 Selbstwendefock, 1.0 Fock, 1.35 / 1.5 Genua
  handling: HeadsailHandling;
  furl: number;          // 0..0.6 eingerollter Anteil (nur Rollfock)
  secondJib: SecondJib;
  /** Achterstagspannung 0..1 (Mastbiegung, Vorstagdurchhang); ohne Angabe 0.3 */
  backstay?: number;
  cloth: ClothType;
  mainReef: number;      // 0,1,2
  mainRoach: number;     // 0..0.3 Achterliek-Rundung (Anteil E)
  bowsprit: number;      // m
  /** Segel, die nicht gesetzt sind (z. B. Groß geborgen) */
  hidden?: SailRole[];
  /** optionale Besan-/Fockmast-Maße, sonst aus Hauptrigg abgeleitet */
  mizzen?: { P: number; E: number; mastFromBow: number; gaffel?: Gaffel };
  /** Gaffel am Großsegel, sonst Hochsegel; P reicht dann nur bis zur Klau */
  gaffel?: Gaffel;
}

export interface SailTrim {
  sheet: number;   // Schotwinkel des Unterlieks zur Mittschiffslinie (°), + = nach Lee
  twist: number;   // zusätzlicher Öffnungswinkel im Topp (°)
  camber: number;  // Profiltiefe f/c (0.03..0.2)
  draft: number;   // Lage der größten Tiefe (0.3..0.6 der Sehne)
}

export type Trims = Record<SailRole, SailTrim>;

export interface MotorSuperstructure {
  /** Steuerhaus/Salon: Beginn hinter dem Bug, Länge, Höhe über Deck, Breite als Anteil der Breite */
  cabinFromBow: number; cabinLength: number; cabinHeight: number; cabinWidth: number;
  /** Flybridge mit Bimini obendrauf */
  flybridge: boolean;
  /** Farbe des Aufbaus */
  color: string;
}

export interface BoatPreset {
  id: string;
  name: string;
  year: string;
  designer: string;
  /** Quelle / Verlässlichkeit der Daten */
  source: string;
  note?: string;
  hull: HullParams;
  /** Rigg; beim Motorboot ein Platzhalter ohne Wirkung (siehe motor) */
  rig: RigParams;
  /** Motorboot: Aufbau statt Rigg (Windangriff, Darstellung); nur im Hafen */
  motor?: MotorSuperstructure;
  /** Erprobte Trimmung für den Start (12 kn, am Wind); sonst wird aus dem Wind geschätzt */
  startTrims?: Partial<Trims>;
  /** nur im Hafenkino zu sehen, solange dieser Schalter an ist (docs/schalter.md) */
  schalter?: SchalterId;
}

export interface WindState {
  mode: 'segeln' | 'windkanal';
  tws: number;     // wahre Windgeschwindigkeit in 10 m Höhe (kn)
  twa: number;     // wahrer Windwinkel (°) von Steuerbord
  aws: number;     // nur Windkanal: scheinbarer Wind (kn)
  awa: number;     // nur Windkanal: scheinbarer Windwinkel (°)
  crew: number;    // Crewgewicht auf der Luvkante (kg)
  maxHeel?: number; // Krängungsgrenze für den optimalen Trimm (°)
  maxHelm?: number; // Grenze der Ruderlage (luvgierig, °) für den optimalen Trimm; ohne Angabe nur schwache Strafe
}

export type V3 = [number, number, number];
