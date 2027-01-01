import { gaffelMass, HECK_SCHMAL, PIEKFALL } from '../model/rig';
import { punktIn } from '../model/umriss';
import type { BoatPreset, PropType } from '../model/types';
import { buildHydro, G, propDiameter, resistance, rightingMoment, RHO_W, type HydroModel } from './hydro';
import { windAtHeight } from './aero';
import type { SailForce, SailModel, SheetSet } from './sailForces';
import { rumpfWelle, type WellenAn } from './seegang';

// Manövriermodell: ebene Bewegung mit drei Freiheitsgraden (Längs-, Querfahrt, Gieren),
// zeitlich integriert. Anders als die VPP des Segelplans gibt es hier kein Gleichgewicht,
// sondern Trägheit, mitbewegtes Wasser, Propellerschub, Radeffekt und Windversatz.
//
// Koordinaten (Welt, 2D auf der Wasseroberfläche): x nach Osten, y nach Norden, Kurs ψ
// gegen den Uhrzeigersinn von Osten. Bootsfest: u nach vorn, v nach Backbord, r = dψ/dt
// (positiv: Bug dreht nach Backbord). In Three.js: Welt-X = x, Welt-Z = −y, rotation.y = ψ.

export const RHO_AIR = 1.225;
export const KN = 0.5144;

export interface ManeuverState {
  x: number; y: number; psi: number;
  u: number; v: number; r: number;
  /** tatsächliche Gashebelstellung nach Verzögerung (Drehzahl folgt dem Hebel träge) */
  throttle: number;
  /** tatsächliche Ruderlage (rad), Ruder folgt der Pinne/dem Rad mit begrenzter Geschwindigkeit */
  rudder: number;
  /** Bugstrahlruder −1 … 1 (positiv = Bug nach Backbord), läuft kurz an */
  bow?: number;
  /** Krängung (rad), positiv = nach Backbord; nur unter Segeln */
  heel?: number;
  /** Schoten (fehlt: Autotrimm); back wird hier aus der Seite der Fock bestimmt */
  sheets?: SheetSet;
  /** Seite, auf der die Fock steht (1 = Backbord, −1 = Steuerbord); in Luv steht sie back */
  jibSide?: 1 | -1;
  /** Fockschot nicht loswerfen: Die Fock bleibt auf ihrer Seite (auch durch die Wende) */
  jibHold?: boolean;
  /** so lange (s) steht die Fock schon back */
  jibBackT?: number;
}

export interface ManeuverInput {
  /** Gashebel −1 (voll zurück) … 0 (neutral) … 1 (voll voraus) */
  throttle: number;
  /** gewünschte Ruderlage (rad), positiv = Bug nach Backbord */
  rudder: number;
  /** Bugstrahlruder −1 … 1, positiv = Bug nach Backbord (nur wenn das Boot eins hat) */
  bow?: number;
}

export interface Environment {
  /** wahrer Wind: Geschwindigkeit (m/s) und Richtung, aus der er weht (rad, mathematisch wie ψ) */
  windSpeed: number;
  windFrom: number;
  /** Strom (m/s) in Weltkoordinaten, Richtung in die er setzt */
  current: [number, number];
  /** Strom, der von Ort zu Ort verschieden ist (m/s); dann zählt er statt `current` an Bug, Mitte und Heck */
  strom?: (x: number, y: number) => [number, number];
  /** Wassertiefe (m) an einem Weltpunkt – ohne Angabe ist es überall tief genug */
  depthAt?: (x: number, y: number) => number;
  /** Wellen im Augenblick – ohne Angabe ist das Wasser glatt und das Modell rechnet genau wie ohne Wellen */
  wellen?: WellenAn;
}

/** Hindernis als Polygonzug (Kaimauer, Steg, Dalben) in Weltkoordinaten */
export interface Obstacle { pts: [number, number][]; closed: boolean; kind: 'kai' | 'steg' | 'dalbe' | 'boot' | 'boje'; /** Ausleger auf Schwimmern: gibt nach (ADR 0045) */ weich?: true; /** Felsufer der Schären: begehbar, Leinen an Schärenhaken (ADR 0051) */ fels?: true }

export interface ManeuverParams {
  boat: BoatPreset;
  mass: number; mx: number; my: number; iz: number; jz: number;
  /** mitbewegtes Wasser quer nur vom Rumpf (ohne Kiel), für das Munk-Moment */
  myHull: number;
  loa: number; lwl: number; beam: number;
  hm: HydroModel;
  // Lateralplan als Streifen entlang x: Mitte, Breite, Tiefe
  strips: { x: number; dx: number; depth: number }[];
  keelArea: number; keelX: number; keelClAlpha: number;
  /** Kiel in Abschnitten entlang x (Mitte, Flächenanteil) – ein Langkiel dämpft das Gieren stark */
  keelSegs: { x: number; frac: number }[];
  xClrKeel: number;
  rudderArea: number; rudderX: number; rudderClAlpha: number;
  /** Anteil der Ruderfläche im Schraubenstrahl */
  rudderInSlip: number;
  /** Nachstrom am Ruder: um diesen Anteil langsamer angeströmt als das Boot fährt */
  rudderWake: number;
  /** wie viel vom Strahlimpuls das Ruder höchstens quer umlenkt (Anteil von Schub · sin α) */
  jetEff: number;
  /** Bugstrahlruder: Schub (N, 0 = keins) und Lage des Tunnels (m vor Mitte) */
  bowThrust: number; bowX: number;
  /** zusätzliche lineare Gierdämpfung (N·m·s): ein langer Kiel muss beim Drehen viel Wasser seitlich verschieben */
  yawDamp: number;
  propX: number; propD: number; propType: PropType;
  /** Pfahlzug voraus bei Vollgas (N) */
  bollard: number;
  /** Wirkungsgrad achteraus relativ zu voraus */
  asternEff: number;
  /** Radeffekt: Querkraft am Heck als Anteil des Schubs (achteraus / voraus) */
  walkAstern: number; walkAhead: number;
  /** Propellerdrehsinn: +1 rechtsgängig (Heck läuft achteraus nach Backbord aus) */
  hand: 1 | -1;
  /** Drehzahl-Steigungsgeschwindigkeit bei Vollgas (m/s): darüber kein Schub mehr */
  pitchSpeed: number;
  enginePower: number; // W
  /** Windangriffsflächen über Wasser (m²) und Lage des Lateraldruckpunkts (x, m) */
  windAreaFront: number; windAreaSide: number; windX: number;
  /** Segel gesetzt (Autotrimm): Segelkräfte; null = Segel geborgen */
  sails: SailModel | null;
  /** mittlere Höhe der Windfläche ×2 (m): bis dahin muss ein Hindernis reichen, um das Boot ganz abzudecken */
  windH: number;
  /** Umriss in der Wasserlinie (bootsfest) für Berührungen */
  outline: [number, number][];
}

/** Motorleistung (W): Angabe aus den Bootsdaten, sonst Faustregel nach Verdrängung */
export function enginePower(b: BoatPreset): number {
  const kw = b.hull.enginePower ?? Math.max(4, Math.min(60, 3 + 3.2 * (b.hull.displacement / 1000)));
  return kw * 1000;
}

const PROP_ASTERN: Record<PropType, number> = {
  // Drehflügelpropeller stellen die Flügel achteraus um und ziehen fast so gut wie voraus,
  // Faltpropeller öffnen achteraus nur zögerlich (Fliehkraft) und schieben schwach.
  ohne: 0.6, falt: 0.4, drehfluegel: 0.85, drehfluegel4: 0.9, fest2: 0.55, fest3: 0.6,
};

/** Zeitkonstante der Langkiel-Gierdämpfung bei wenig Fahrt (s), an Beschreibungen von Vindö-Eignern abgestimmt */
const YAW_TAU = 12;
export function buildManeuverParams(b: BoatPreset): ManeuverParams {
  const h = b.hull;
  const hm = buildHydro(b);
  const mass = h.displacement;
  const langkiel = h.keel === 'langkiel';
  // Faustregel: Lange Flossenkiele (HR 352) liegen beim Drehen auf der Stelle zwischen Flosse (¼ der Wasserlinie: 0) und Langkiel (55 %: 1)
  const langAnteil = langkiel ? 1 : h.kielSehne ? Math.max(0, Math.min(1, (h.kielSehne / h.lwl - 0.25) / 0.3)) : 0;
  const kz = 0.25 * h.loa;
  const iz = mass * kz * kz;

  // Lateralplan als Streifen über die Wasserlinie: Tiefe des Kanu-Körpers (Spantform)
  const N = 24;
  const strips: ManeuverParams['strips'] = [];
  const xBow = h.heckUeberhang !== undefined ? h.loa / 2 - (h.loa - h.lwl - h.heckUeberhang) : h.lwl / 2 + (h.loa - h.lwl) * 0.05;
  for (let i = 0; i < N; i++) {
    const s = (i + 0.5) / N;
    const x = xBow - s * h.lwl;
    strips.push({ x, dx: h.lwl / N, depth: hm.tc * Math.pow(Math.sin(Math.PI * s), 0.6) });
  }
  const keelOnly = hm.keelArea - (langkiel ? 0.3 : h.keel === 'kurzkiel' ? 0.18 : 0.1) * h.lwl * hm.tc;

  // Kielsehne aus Fläche und Tiefe, Abschnitte um die Lateralflächenmitte
  const keelChord = Math.min(0.7 * h.lwl, Math.max(0.4, keelOnly / Math.max(0.3, h.draft - hm.tc)));
  const KS = 6;
  const keelSegs = Array.from({ length: KS }, (_, i) => ({ x: hm.xClrGeom + keelChord * (0.5 - (i + 0.5) / KS), frac: 1 / KS }));

  // Mitbewegtes Wasser nach Streifentheorie: je Meter Länge ρ·π·T²/2 (Platte der Tiefe T an der
  // Oberfläche), T = Tiefe von Rumpf bzw. Kiel an der Stelle. Ein Langkiel schiebt quer ein
  // Vielfaches seiner eigenen Masse Wasser mit – deshalb reagiert er so träge auf Böen.
  let my = 0, jz = 0, myHull = 0;
  for (const st of strips) {
    const inKeel = Math.abs(st.x - hm.xClrGeom) < keelChord / 2;
    const T = inKeel ? Math.max(st.depth, h.draft * 0.95) : st.depth;
    const mPer = (RHO_W * Math.PI * T * T) / 2;
    my += mPer * st.dx;
    jz += mPer * st.dx * st.x * st.x;
    myHull += ((RHO_W * Math.PI * st.depth * st.depth) / 2) * st.dx;
  }
  const mx = 0.05 * mass;

  const propD = propDiameter(h);
  const propType = h.prop ?? 'fest3';
  const propX = langkiel ? hm.xRudder + 0.35 : hm.xRudder + (h.saildrive ? 0.25 : 0.12) * h.lwl; // Saildrive dicht hinter dem Kiel
  const tr = h.manoeuvre ?? {};
  const P = enginePower(b) * (tr.power ?? 1);
  // Impulstheorie: Pfahlzug T = (2ρA P²)^(1/3), mit Gütegrad ≈ 0,5 (Reibung, Wirbel, Nachstrom)
  const A = (Math.PI * propD * propD) / 4;
  const bollard = 0.5 * Math.cbrt(2 * RHO_W * A * P * P);

  // Radeffekt: Langkiel mit Propeller im Ausschnitt und feste Propeller stark. Saildrive (Faustregel): halb so stark, weil die Achse
  // waagerecht liegt und der Propeller weiter vom Rumpf weg ist; Erfahrungsberichte reichen von „kaum“ bis „gar nicht“ spürbar
  const fixed = propType === 'fest2' || propType === 'fest3';
  const walkAstern = (langkiel ? 0.2 : 0.1) * (fixed ? 1.15 : 1) * (h.saildrive ? 0.5 : 1) * (tr.walk ?? 1);
  const walkAhead = 0.25 * walkAstern;

  // Windangriff: Rumpf + Aufbau seitlich, Masten, aufgerolltes Vorsegel – jeweils mit Höhe (z)
  // des Flächenschwerpunkts. Der Wind ist in 10 m Höhe angegeben; tiefer weht er schwächer
  // (Windgradient wie im Segelplan). Gespeichert wird die auf 10-m-Wind bezogene wirksame Fläche.
  const r = b.rig, mo = b.motor;
  const mastH = Math.max(r.I, r.P + r.boomHeight) * r.mastHeightFactor;
  const xMast = h.loa / 2 - r.mastFromBow;
  const deck = h.freeboard;
  const parts: { a: number; x: number; z: number }[] = [
    { a: h.loa * h.freeboard * 0.95, x: 0.02 * h.loa, z: deck * 0.5 },
  ];
  if (mo) {
    // Motorboot: Salon und Flybridge mit Bimini – viel Fläche, hoch und eher vorn
    const xc = h.loa / 2 - mo.cabinFromBow - mo.cabinLength / 2;
    parts.push({ a: mo.cabinLength * mo.cabinHeight, x: xc, z: deck + mo.cabinHeight / 2 });
    if (mo.flybridge) parts.push({ a: 0.75 * mo.cabinLength * 1.6, x: xc - 0.1 * mo.cabinLength, z: deck + mo.cabinHeight + 0.8 }); // Brüstung, Bimini, Persenning
  } else {
    parts.push({ a: 0.45 * h.loa * 0.45, x: -0.05 * h.loa, z: deck + 0.25 });
    parts.push({ a: mastH * 0.28, x: xMast, z: deck + mastH * 0.45 });  // Mast, Wanten, Großsegel am Baum
  }
  if (!mo && r.handling === 'rollfock') parts.push({ a: r.I * r.mastHeightFactor * 0.16, x: h.loa / 2 + r.bowsprit - 0.2, z: deck + r.I * r.mastHeightFactor * 0.4 });
  if (!mo && r.mizzen && (r.rigType === 'ketsch' || r.rigType === 'yawl' || r.rigType === 'schoner')) {
    const hoch = r.mizzen.P + (r.mizzen.gaffel ? gaffelMass(r.mizzen.gaffel).hoch + PIEKFALL : 0);
    parts.push({ a: (hoch + 1) * 0.28, x: h.loa / 2 - r.mizzen.mastFromBow, z: deck + hoch * 0.45 });
  }
  const gq = (z: number) => windAtHeight(1, z) ** 2; // Staudruck relativ zu 10 m
  const windAreaSide = parts.reduce((s, p) => s + p.a * gq(p.z), 0) * (tr.windage ?? 1);
  const windX = (parts.reduce((s, p) => s + p.a * gq(p.z) * p.x, 0) * (tr.windage ?? 1)) / windAreaSide
    + (tr.windHebel ?? 0) * h.loa; // Korrektur nach Erfahrung an Bord, wo es eine gibt
  const windH = 2 * parts.reduce((s, p) => s + p.a * gq(p.z) * p.z, 0) / parts.reduce((s, p) => s + p.a * gq(p.z), 0);
  const windAreaFront = (h.beam * h.freeboard * 1.3 * gq(deck * 0.6) + (mo
    ? h.beam * mo.cabinWidth * (mo.cabinHeight * gq(deck + mo.cabinHeight / 2) + (mo.flybridge ? 1.1 * gq(deck + mo.cabinHeight + 0.7) : 0))
    : mastH * 0.2 * gq(deck + mastH * 0.45))) * (tr.windage ?? 1);

  // Bugstrahlruder: Schub nach Faustregel der Hersteller (kp ≈ 0,35·LüA², Motorboote mit mehr
  // Windangriff ≈ 0,45·LüA²) oder aus den Bootsdaten
  const bt = h.bowThruster;
  const bowThrust = !bt ? 0 : (typeof bt === 'number' ? bt : (mo ? 0.45 : 0.35) * h.loa * h.loa) * G;

  // Wasserlinien-Umriss (etwas Fenderabstand eingerechnet)
  const outline: [number, number][] = [];
  const half = h.beam / 2;
  const sternW = h.badeheck ? HECK_SCHMAL : h.stern === 'spitzgatt' ? 0.08 : h.stern === 'modern' ? 0.9 : 0.6;
  const M = 10;
  for (let i = 0; i <= M; i++) {
    const s = i / M; // 0 Bug … 1 Heck
    const x = h.loa / 2 - s * h.loa;
    const g = s < 0.55 ? Math.pow(Math.sin((Math.PI / 2) * (s / 0.55)), 0.8) : 1 - (1 - sternW) * Math.pow((s - 0.55) / 0.45, 2);
    outline.push([x, half * Math.max(0.04, g)]);
  }
  for (let i = M; i >= 0; i--) outline.push([outline[i][0], -outline[i][1]]);

  return {
    boat: b, mass, mx, my, myHull, iz, jz, xClrKeel: hm.xClrGeom, loa: h.loa, lwl: h.lwl, beam: h.beam, hm, strips,
    keelArea: Math.max(0.2, keelOnly), keelX: hm.xClrGeom, keelClAlpha: hm.clAlpha, keelSegs,
    // Langkiel: Das Ruder hängt als Klappe an der Kielhinterkante. Es wirkt wie eine Wölbklappe des
    // ganzen, sehr gedrungenen Lateralplans – Auftriebsanstieg dessen geringer Streckung, nicht der des
    // Ruderblatts allein. Ruder und Propeller arbeiten im Totwasser hinter dem Kiel (Nachstrom), und der
    // Strahl aus dem Propellerausschnitt lässt sich vom kurzen Ruderblatt nur zum Teil umlenken.
    // Deshalb drehen Langkieler langsam und weit und lassen sich auf der Stelle kaum wenden.
    rudderArea: hm.rudderArea * (tr.rudder ?? 1), rudderX: hm.xRudder,
    rudderClAlpha: langkiel ? Math.min(hm.rudderClAlpha, 1.3 * hm.clAlpha) : hm.rudderClAlpha,
    // Doppelruder stehen seitlich neben Schraubenstrahl und Kielnachlauf: Ein Gasstoß bewirkt am Ruder nichts, es braucht Fahrt
    rudderInSlip: h.doppelruder ? 0 : Math.min(0.6, propD / hm.rudderSpan) * (langkiel ? 1 : 0.8),
    rudderWake: langkiel ? 0.3 : h.keel === 'kurzkiel' ? 0.15 : h.doppelruder ? 0 : 0.08,
    jetEff: langkiel ? 0.6 : 0.85,
    bowThrust, bowX: h.loa / 2 - 0.12 * h.loa,
    // Beim langsamen Drehen auf der Stelle ist die quadratische Querströmung fast null; ein durchgehender
    // Langkiel bremst das Drehen trotzdem spürbar (Wirbel an Vor- und Hinterkante, mitbewegtes Wasser).
    // Wirkt nur auf die Drehung, nicht auf das Gleichgewicht an der Spring.
    yawDamp: (langAnteil * (iz + jz)) / YAW_TAU,
    propX, propD, propType, bollard,
    asternEff: Math.min(1.2, PROP_ASTERN[propType] * (tr.astern ?? 1)), walkAstern, walkAhead, hand: h.propHand === 'links' ? -1 : 1,
    // Motorboote haben Propeller mit mehr Steigung (für Rumpfgeschwindigkeit und etwas darüber)
    pitchSpeed: (mo ? 1.5 : 1.25) * hm.hullSpeed, enginePower: P,
    windAreaFront, windAreaSide, windX, windH, outline,
    sails: null,
  };
}

/** Fahrt (m/s), bei der das Ruder nur noch halb so gut greift (≈ 1 kn). Faustregel nach dem Alltag im Hafen („ohne Fahrt kein
 *  Ruder“): Die Kräfte an Ruder, Kiel und Rumpf wachsen alle mit dem Quadrat der Fahrt, ohne diese Schwelle drehte ein Boot mit
 *  0,5 kn auf derselben Strecke so weit wie mit 5 kn. Profilmessungen bei kleinen Reynoldszahlen (NACA 0018, 80 000/160 000:
 *  rund 20 % weniger Auftrieb bei halber Geschwindigkeit) erklären davon nur einen Teil. */
const RUDER_GREIFT = 0.5;
/** Achteraus kommt das Wasser von der scharfen Hinterkante: Das Ruder trägt weniger (Faustregel, zusätzlich zu normalCoeff) */
const RUDER_ACHTERAUS = 0.7;

/** Normalkraftbeiwert einer Fläche bei Anströmwinkel α (rad), für alle Winkel (auch achteraus):
 *  Auftrieb bei kleinen Winkeln, Querwiderstand einer Platte bei großen. */
export function normalCoeff(alpha: number, clAlpha: number, astern: boolean): number {
  const s = Math.sin(alpha), c = Math.cos(alpha);
  const lift = clAlpha * s * Math.abs(c) * (astern ? 0.6 : 1);
  // Auftrieb reißt bei ≈ 25° ab
  const stall = Math.abs(alpha) < 0.45 || Math.abs(alpha) > Math.PI - 0.45 ? 1 : 0.55;
  // quer angeströmt: Platte an der Oberfläche (Spiegelung verdoppelt die Streckung), Cd ≈ 1,5
  return lift * stall + 1.5 * s * Math.abs(s);
}

/** Festmacherleine zwischen einem Punkt am Boot (bootsfest) und einem Festpunkt an Land (Welt).
 *  Mit b2 läuft sie um den Festpunkt herum zurück an Bord (Slip oder Bucht, ADR 0019); jeder Schenkel zieht
 *  für sich, um den Poller rutscht sie erst bei deutlich ungleichem Zug (Seilreibung). */
export interface LineAttach {
  bx: number; by: number;
  ax: number; ay: number;
  /** zweites Ende an Bord (bootsfest): Slip (gleiche Klampe) oder Bucht (andere Klampe) */
  b2?: [number, number];
  /** Länge der Leine zwischen Klampe und Festpunkt (m), mit b2 die ganze Länge beider Schenkel */
  length: number;
  /** mit b2: Länge des ersten Schenkels (ergibt sich aus dem Rutschen um den Poller) */
  split?: number;
  /** Höhe des Festpunkts über der Klampe jetzt und beim Belegen (m), wenn der Wasserstand sich ändert (Schleuse) */
  hoehe?: number; hoehe0?: number;
  /** läuft gerade aus (Ankerkette rauscht): zieht nur mit dieser festen Kraft (N), ohne Länge */
  pull?: number;
  /** Ergebnis: aktuelle Zugkraft (N), mit b2 die des stärker ziehenden Schenkels */
  tension: number;
}

/** Polyamid-Festmacher (≈ 14 mm): Dehnsteifigkeit EA und Bruchlast */
export const LINE_EA = 120_000;
export const LINE_BREAK = 32_000;
/** Seilreibung um einen Poller (Eytelwein e^(μ·θ), μ ≈ 0,3 auf Stahl, halbe Umschlingung θ = π) – Faustregel, Modell */
export const LINE_GRIP = Math.exp(0.3 * Math.PI);

/** Höhenunterschied Klampe zu Poller in Ruhe (m): Faustregel, nur für das Heben in der Welle */
const KLAMPE_UEBER = 0.5;

export interface Forces {
  X: number; Y: number; N: number;
  thrust: number; walk: number; rudderY: number; windY: number; contact: number;
  /** Querkraft des Bugstrahlruders (N) */
  bow: number;
  /** Segelkraft (bootsfest) und Krängungsmoment, null ohne Segel */
  sail: SailForce | null;
  /** Summe der Leinenkräfte (Betrag) */
  lines: number;
  /** Last auf dem Grund (N), 0 = frei */
  ground: number;
  /** Der Rumpf rutscht an einer Kante entlang: Fahrt längs der Kante (m/s) und Andruck (N) an der schnellsten Stelle; nur Meldung (Ton), wirkt nicht zurück */
  schleif: { fahrt: number; druck: number; kind: Obstacle['kind'] } | null;
}

export interface Contact { speed: number; kind: Obstacle['kind'] | 'grund'; x: number; y: number; /** am Felsufer (ADR 0051) */ fels?: true }

/** Kräfte (bootsfest) im Zustand s */
/**
 * Strom in Bootskoordinaten: Mittel über den Rumpf und Drehung (rad/s). Liegt der Bug schon im stillen Hafen und das Heck noch im Strom,
 * dreht das Wasser das Boot – das ist der Querstrom in der Einfahrt. Bei gleichmäßigem Strom ist rw = 0.
 */
export function stromAmRumpf(p: { lwl: number }, s: { x: number; y: number; psi: number }, env: Pick<Environment, 'current' | 'strom'>): { cu: number; cv: number; rw: number } {
  const c = Math.cos(s.psi), n = Math.sin(s.psi), quer = (q: readonly number[]) => -q[0] * n + q[1] * c, laengs = (q: readonly number[]) => q[0] * c + q[1] * n;
  if (!env.strom) return { cu: laengs(env.current), cv: quer(env.current), rw: 0 };
  const a = 0.35 * p.lwl, bug = env.strom(s.x + a * c, s.y + a * n), mitte = env.strom(s.x, s.y), heck = env.strom(s.x - a * c, s.y - a * n);
  return { cu: (laengs(bug) + laengs(mitte) + laengs(heck)) / 3, cv: (quer(bug) + quer(mitte) + quer(heck)) / 3, rw: (quer(bug) - quer(heck)) / (2 * a) };
}

export function forces(p: ManeuverParams, s: ManeuverState, env: Environment, obstacles: Obstacle[], contacts?: Contact[], lines?: LineAttach[]): Forces {
  const cp = Math.cos(s.psi), sp = Math.sin(s.psi);
  // Fahrt durchs Wasser = über Grund minus Strom
  const { cu, cv, rw } = stromAmRumpf(p, s, env);
  // Wellen: Das Wasser schiebt das Boot hin und her (Geschwindigkeit wie Strom) und beschleunigt es mit
  const we = env.wellen ? rumpfWelle(env.wellen, s, p.lwl, p.beam, 0.4 * p.boat.hull.draft, p.rudderX) : null;
  const u = s.u - cu - (we?.u ?? 0), v = s.v - cv - (we?.v ?? 0), r = s.r - rw;
  let X = 0, Y = 0, N = 0;
  if (we) {
    // Druck der Welle auf den Rumpf (Froude-Krylow) und mitbewegtes Wasser: (Masse + hydrodynamische Masse) · Beschleunigung
    X += (p.mass + p.mx) * we.au; Y += (p.mass + p.my) * we.av; N += (p.iz + p.jz) * we.ar;
  }

  // Rumpf-Querströmung, streifenweise
  for (const st of p.strips) {
    const vl = v + r * st.x;
    // Querwiderstand: Rumpf reicht durch die Oberfläche, das Wasser kann nur unten herum (Cd ≈ 1)
    const f = -0.5 * RHO_W * 1.0 * st.depth * st.dx * Math.abs(vl) * vl;
    Y += f; N += f * st.x;
  }

  // Kiel als Tragfläche, abschnittsweise mit örtlicher Anströmung; gekrängt wirkt nur die Projektion
  const heel = s.heel ?? 0, ch = Math.cos(heel);
  let keelY = 0;
  // Unter Segeln: Ein Kiel mit kleinem Seitenverhältnis trägt vor allem vorn (schlanke Körper), der hintere
  // Teil liegt im Abwind – der Anstellwinkel aus der Drehung zählt dort nur zu KEEL_ROT (sonst dämpft der
  // Langkiel jede Wende viel zu stark). Unter Motor bleibt es bei der abgestimmten Streifenrechnung (OFFEN).
  const kr = p.sails ? KEEL_ROT : 1;
  for (const k of p.keelSegs) {
    const vl = v + r * (p.xClrKeel + (k.x - p.xClrKeel) * kr);
    const q = 0.5 * RHO_W * (u * u + vl * vl);
    const a = Math.atan2(vl, Math.abs(u) + 1e-6);
    const f = -q * p.keelArea * k.frac * normalCoeff(a, p.keelClAlpha, u < 0) * ch;
    Y += f; N += f * k.x; keelY += f;
  }

  // Längswiderstand aus dem Rumpfmodell des Segelplans (achteraus ungünstiger). Unter Segeln wie im
  // Segelplan zusätzlich induzierter Widerstand des Kiels, Krängungswiderstand und – Maschine aus –
  // der mitgeschleppte Propeller. (Beim Manövrieren unter Motor bleibt es vorerst beim Rumpfwiderstand.)
  const sp0 = Math.abs(u);
  if (sp0 > 1e-3) {
    if (p.sails) {
      const res = resistance(p.boat, p.hm, sp0, Math.abs(keelY), Math.abs(heel) * 180 / Math.PI, 0);
      // Ohne den induzierten Widerstand der Polare: Den bringt hier die Querströmung am Kiel (Abdrift) selbst
      // mit – bei wenig Fahrt würde ihn die Polarformel (Seitenkraft²/Staudruck) vielfach überschätzen.
      const R = (res.rf + res.rr + res.rh + (Math.abs(s.throttle) < 0.02 ? res.rProp : 0)) * (u < 0 ? 1.4 : 1);
      X -= Math.sign(u) * R;
    } else {
      const res = resistance(p.boat, p.hm, sp0, 0, 0, 0);
      const R = (res.rf + res.rr) * (u < 0 ? 1.4 : 1);
      X -= Math.sign(u) * R;
    }
  }

  N -= (p.yawDamp * r) / (1 + (u * u) / 0.36); // vor allem bei wenig Fahrt; mit Fahrt übernimmt die Kielumströmung

  // Propeller: Schub fällt mit der Fahrt (Steigung), achteraus schwächer
  const th = s.throttle;
  let thrust = 0;
  if (Math.abs(th) > 0.02) {
    const t0 = p.bollard * th * Math.abs(th) * (th < 0 ? p.asternEff : 1);
    const vp = p.pitchSpeed * Math.abs(th);
    const ua = th > 0 ? u : -u; // Anströmung in Schubrichtung
    thrust = t0 * Math.max(0, Math.min(1.4, 1 - ua / vp));
  }
  X += thrust;
  // Radeffekt: Querkraft am Heck; nimmt mit Fahrt durchs Wasser ab (Ruder/Kiel übernehmen)
  const walkK = thrust < 0 ? p.walkAstern : p.walkAhead;
  const fade = 1 / (1 + Math.pow(Math.abs(u) / 1.2, 2));
  // rechtsgängig: achteraus wandert das Heck nach Backbord (+v), voraus leicht nach Steuerbord
  const walk = p.hand * walkK * Math.abs(thrust) * fade * (thrust < 0 ? 1 : -1);
  Y += walk; N += walk * p.propX;

  // Bugstrahlruder: Querkraft am Bug; mit Fahrt reißt der Strahl ab und der Tunnel wirkt kaum noch
  let bowY = 0;
  if (p.bowThrust > 0 && s.bow) {
    bowY = p.bowThrust * s.bow / (1 + (u * u) / 0.6);
    Y += bowY; N += bowY * p.bowX;
  }

  // Ruder: Teil im Schraubenstrahl, Teil in freier Anströmung
  let rudderY = 0;
  {
    // In Wellen zählt das Wasser am Heck, nicht das Mittel über den Rumpf
    const uh = we ? u + we.u - we.uRuder : u, vl = (we ? v + we.v - we.vRuder : v) + r * p.rudderX;
    const slip2 = thrust > 0 ? (8 * thrust) / (RHO_W * Math.PI * p.propD * p.propD) : 0;
    const flap = !!p.sails && p.boat.hull.keel === 'langkiel' && Math.abs(s.throttle) < 0.02;
    // freier Teil: normale Anströmung; Strahlteil: Schraubenstrahl (auch bei leichter Fahrt achteraus)
    for (const inSlip of [false, true]) {
      const frac = inSlip ? p.rudderInSlip : 1 - p.rudderInSlip;
      // Nachstrom nur voraus: achteraus liegt das Ruder vorn. Unter Segeln (ohne Schraubenstrahl) wirkt das
      // Ruder am Langkiel als Klappe der Kielflosse: Es wölbt den ganzen Kiel und hat volle Anströmung.
      const ur = uh > 0 ? uh * (1 - (flap ? 0 : p.rudderWake)) : uh;
      const ux = inSlip && slip2 > 0 ? Math.sqrt(Math.max(0, Math.sign(ur) * ur * ur + slip2)) : ur;
      const q = 0.5 * RHO_W * (ux * ux + vl * vl);
      // Bei wenig Fahrt greift das gelegte Ruder schlechter; als Flosse dämpft das Blatt weiter. Der Schraubenstrahl ist schnell genug.
      const greift = inSlip && slip2 > 0 ? 1 : 1 / (1 + (RUDER_GREIFT / Math.max(1e-3, Math.hypot(ux, vl))) ** 3);
      const lage = s.rudder * greift;
      const a = Math.atan2(vl, Math.abs(ux) + 1e-6) + (ux >= 0 ? lage : -lage);
      let n = -q * p.rudderArea * frac * (ux < 0 ? RUDER_ACHTERAUS : 1) * normalCoeff(a, p.rudderClAlpha * (flap ? FLAP_GAIN : 1), ux < 0);
      // Im Strahl kann das Ruder nicht mehr Kraft erzeugen als der Strahl Impuls hat
      if (inSlip && slip2 > 0) {
        const cap = p.jetEff * thrust * Math.abs(Math.sin(a)) + 0.5 * RHO_W * ur * ur * p.rudderArea * frac * 1.2;
        n = Math.max(-cap, Math.min(cap, n));
      }
      const fy = n * Math.cos(s.rudder);
      // Freie Anströmung: Normalkraft am Blatt. Im Strahl lenkt das Ruder den Strahl um:
      // Längsverlust = Querkraft · tan(δ/2) (Impulsbilanz), deutlich weniger als am freien Blatt.
      const fx = inSlip && slip2 > 0
        ? -Math.abs(fy) * Math.tan(Math.abs(s.rudder) / 2)
        : -Math.sign(ux || 1) * Math.abs(n * Math.sin(s.rudder));
      rudderY += fy; X += fx;
    }
    Y += rudderY; N += rudderY * p.rudderX;
  }

  // Wind: scheinbarer Wind aus wahrem Wind minus Bootsgeschwindigkeit über Grund
  // (unter Segeln rechnet die Segelkraft den Windwiderstand von Rumpf und Rigg mit)
  let windY = 0;
  if (env.windSpeed > 0.05 && !p.sails) {
    const wx = -env.windSpeed * Math.cos(env.windFrom), wy = -env.windSpeed * Math.sin(env.windFrom);
    const au = wx * cp + wy * sp - s.u;
    const av = -wx * sp + wy * cp - s.v;
    const va2 = au * au + av * av;
    const g = Math.atan2(av, au); // Richtung, in die der scheinbare Wind strömt (bootsfest)
    const q = 0.5 * RHO_AIR * va2;
    const fx = q * p.windAreaFront * 0.7 * Math.cos(g);
    windY = q * p.windAreaSide * 0.95 * Math.sin(g);
    // Druckpunkt wandert: vorlich einfallend nach vorn, achterlich nach achtern
    const xce = p.windX + 0.12 * p.loa * Math.cos(g) * -1;
    X += fx; Y += windY; N += windY * xce;
  }

  // Segel (Autotrimm): Wind über dem Wasser relativ zur Bootsachse, Fahrt voraus durchs Wasser
  let sail: SailForce | null = null;
  const wind = windUeberWasser(env);
  if (p.sails && wind.speed > 0.05) {
    const rel = Math.atan2(Math.sin(wind.from - s.psi), Math.cos(wind.from - s.psi)); // > 0: Wind von Backbord
    const lee: 1 | -1 = rel <= 0 ? 1 : -1; // Wind von Stb → Lee ist Backbord
    const back = (s.jibSide ?? lee) !== lee;
    sail = p.sails.at(-rel, wind.speed, s.u - cu, heel, { head: s.sheets?.head ?? null, main: s.sheets?.main ?? null, mizzen: s.sheets?.mizzen ?? null, back });
    X += sail.X; Y += sail.Y; N += sail.N;
  }

  // Berührung mit Hindernissen: Fender als weiche Feder mit Dämpfung
  let contact = 0, schleif: Forces['schleif'] = null;
  if (obstacles.length) {
    const k = p.mass * 60;   // Federsteifigkeit (N/m)
    const c = p.mass * 6;    // Dämpfung (N·s/m)
    // Ein Ausleger weicht aus und taucht ein, statt hart zu stoßen: Anteil der Federkraft geschätzt (Modell)
    const nachgiebig = (o: Obstacle) => (o.weich ? 0.3 : 1);
    const reach = p.loa / 2 + 0.5;
    const near = obstacles.filter((o) => {
      const bb = obstacleBox(o);
      return s.x > bb.x0 - reach && s.x < bb.x1 + reach && s.y > bb.y0 - reach && s.y < bb.y1 + reach;
    });
    for (const [bx, by] of p.outline) {
      const wxp = s.x + bx * cp - by * sp, wyp = s.y + bx * sp + by * cp;
      for (const o of near) {
        const hit = penetration(o, wxp, wyp);
        if (!hit) continue;
        // Geschwindigkeit des Umrisspunkts (Welt)
        const pu = s.u - s.r * by, pv = s.v + s.r * bx;
        const vwx = pu * cp - pv * sp, vwy = pu * sp + pv * cp;
        const vn = vwx * hit.nx + vwy * hit.ny; // < 0: auf das Hindernis zu
        const fn = nachgiebig(o) * Math.max(0, k * hit.depth - c * vn);
        // Reibung am Fender
        const vt = -vwx * hit.ny + vwy * hit.nx;
        const ft = -Math.sign(vt) * Math.min(Math.abs(vt) * c, 0.3 * fn);
        const fwx = fn * hit.nx - ft * hit.ny, fwy = fn * hit.ny + ft * hit.nx;
        const fbx = fwx * cp + fwy * sp, fby = -fwx * sp + fwy * cp;
        X += fbx; Y += fby; N += bx * fby - by * fbx;
        contact += fn;
        if (fn > 0 && Math.abs(vt) > (schleif?.fahrt ?? 0)) schleif = { fahrt: Math.abs(vt), druck: fn, kind: o.kind };
        if (contacts && vn < -0.05) contacts.push({ speed: -vn, kind: o.kind, x: wxp, y: wyp, ...(o.fels ? { fels: true as const } : {}) });
      }
    }
    // Umgekehrt: Ecken von Hindernissen (Dalben, Poller, Stegecken), die zwischen zwei Umrisspunkten
    // in den Rumpf ragen. Die Bordwand drückt sie hinaus – Kraft am Boot entgegen der Außennormalen.
    for (const o of near) {
      if (!o.closed) continue;
      for (const [ox, oy] of o.pts) {
        const dx = ox - s.x, dy = oy - s.y;
        if (dx * dx + dy * dy > reach * reach) continue;
        const lx = dx * cp + dy * sp, ly = -dx * sp + dy * cp; // bootsfest
        if (!punktIn(p.outline, lx, ly)) continue;
        // nächste Umrisskante: Tiefe und Außennormale (bootsfest)
        let best = Infinity, mx = 0, my = 0;
        const n = p.outline.length;
        for (let i = 0; i < n; i++) {
          const [ax, ay] = p.outline[i], [bx2, by2] = p.outline[(i + 1) % n];
          const d = segDist(ax, ay, bx2, by2, lx, ly);
          if (d.d < best) { best = d.d; mx = d.cx - lx; my = d.cy - ly; }
        }
        const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
        // Geschwindigkeit des Rumpfs an der Stelle (bootsfest), positiv = tiefer hinein
        const pu = s.u - s.r * ly, pv = s.v + s.r * lx;
        const vin = pu * mx + pv * my;
        const fn = nachgiebig(o) * Math.max(0, k * best + c * vin);
        const vt = -pu * my + pv * mx;
        const ft = -Math.sign(vt) * Math.min(Math.abs(vt) * c, 0.3 * fn);
        const fbx = -fn * mx - ft * my, fby = -fn * my + ft * mx;
        X += fbx; Y += fby; N += lx * fby - ly * fbx;
        contact += fn;
        if (fn > 0 && Math.abs(vt) > (schleif?.fahrt ?? 0)) schleif = { fahrt: Math.abs(vt), druck: fn, kind: o.kind };
        if (contacts && vin > 0.05) contacts.push({ speed: vin, kind: o.kind, x: ox, y: oy, ...(o.fels ? { fels: true as const } : {}) });
      }
    }
  }

  // Grundberührung: Wo der Kiel tiefer reicht als das Wasser, trägt der Grund einen Teil des Gewichts
  // (verlorener Auftrieb ≈ Eintauchen × Wasserlinienfläche). Reibung darauf bremst das Boot –
  // je tiefer es sich hineinschiebt, desto fester sitzt es.
  let ground = 0;
  if (env.depthAt) {
    const T = p.boat.hull.draft;
    const awp = 0.7 * p.lwl * p.beam;
    for (const k of p.keelSegs) {
      const wxk = s.x + k.x * cp, wyk = s.y + k.x * sp;
      const pen = T - env.depthAt(wxk, wyk);
      if (pen <= 0) continue;
      // etwa die Hälfte geht in Krängung und Trimm, der Rest liegt auf dem Grund
      const nG = 0.5 * Math.min(pen, 0.6) * RHO_W * 9.81 * awp * k.frac;
      const pu = s.u, pv = s.v + s.r * k.x;
      const vm = Math.hypot(pu, pv);
      const f = (0.3 * nG) / Math.max(vm, 0.04); // Coulomb-Reibung (Sand, Schlick), bei Stillstand weich
      const fx = -f * pu, fy = -f * pv;
      X += fx; Y += fy; N += k.x * fy;
      ground += nG;
      if (contacts && vm > 0.05) contacts.push({ speed: vm, kind: 'grund', x: wxk, y: wyk });
    }
  }

  // Festmacherleinen: elastisch (Polyamid dehnt sich bei Last ≈ 10–15 %), nur Zug, gedämpft.
  // Läuft eine Leine um den Festpunkt zurück an Bord, hat jeder Schenkel seine eigene Länge. Sie rutscht
  // erst um den Poller, wenn ein Schenkel mehr als GRIP-mal so stark zieht wie der andere (Seilreibung).
  let lineSum = 0;
  if (lines) {
    for (const l of lines) {
      const legs: [number, number][] = l.b2 ? [[l.bx, l.by], l.b2] : [[l.bx, l.by]];
      const geo = legs.map(([bx, by]) => {
        const wx = s.x + bx * cp - by * sp, wy = s.y + bx * sp + by * cp;
        const dx = l.ax - wx, dy = l.ay - wy;
        let d = Math.hypot(dx, dy) || 1e-6;
        let ex = dx / d, ey = dy / d; // Richtung zum Festpunkt (Welt)
        const pu = s.u - s.r * by, pv = s.v + s.r * bx;
        const vwx = pu * cp - pv * sp, vwy = pu * sp + pv * cp;
        let rate = -(vwx * ex + vwy * ey); // Dehnrate (> 0: Leine wird länger)
        if (we) {
          // Das Boot hebt sich mit der Welle: Die Klampe liegt um dz höher, die Leine läuft schräger und wird länger.
          // Ohne Welle (dz = 0) bleibt die Länge genau die waagerechte wie bisher.
          const dz = we.h + bx * we.laengs + by * we.quer, vz = we.vh + bx * we.vLaengs + by * we.vQuer;
          const schraeg = Math.hypot(d, KLAMPE_UEBER + dz), ruhe = Math.hypot(d, KLAMPE_UEBER);
          const w = d / schraeg;
          rate = rate * w + (vz * (KLAMPE_UEBER + dz)) / schraeg;
          d += schraeg - ruhe; ex *= w; ey *= w;
        }
        // Wasserstand geändert: Die Leine läuft steiler und wird knapp (oder lose), wie bei einer Welle
        if (l.hoehe !== undefined && l.hoehe !== l.hoehe0) { const w = d / Math.hypot(d, l.hoehe); d += Math.hypot(d, l.hoehe) - Math.hypot(d, l.hoehe0!); ex *= w; ey *= w; }
        return { bx, by, d, ex, ey, rate };
      });
      if (l.b2) {
        // Aufteilung auf die Schenkel: anfangs nach der Geometrie, danach rutscht nur der Überschuss
        if (l.split === undefined) l.split = (l.length * geo[0].d) / (geo[0].d + geo[1].d);
        const e1 = geo[0].d - l.split, e2 = geo[1].d - (l.length - l.split);
        if (e1 > LINE_GRIP * Math.max(0, e2)) l.split += (e1 - LINE_GRIP * Math.max(0, e2)) / (1 + LINE_GRIP);
        else if (e2 > LINE_GRIP * Math.max(0, e1)) l.split -= (e2 - LINE_GRIP * Math.max(0, e1)) / (1 + LINE_GRIP);
        l.split = Math.max(0.2, Math.min(l.length - 0.2, l.split));
      }
      let Tmax = 0;
      geo.forEach((g, i) => {
        const len = l.b2 ? (i === 0 ? l.split! : l.length - l.split!) : l.length;
        const ext = g.d - len;
        if (ext <= 0 && l.pull === undefined) return;
        const k = LINE_EA / Math.max(0.5, len);
        const c = 0.5 * Math.sqrt(k * p.mass);
        const T = l.pull ?? Math.max(0, k * ext + c * g.rate);
        Tmax = Math.max(Tmax, T);
        lineSum += T;
        const fbx = T * (g.ex * cp + g.ey * sp), fby = T * (-g.ex * sp + g.ey * cp);
        X += fbx; Y += fby; N += g.bx * fby - g.by * fbx;
      });
      l.tension = Tmax;
    }
  }

  return { X, Y, N, thrust, walk, rudderY, windY, bow: bowY, sail, contact, lines: lineSum, ground, schleif };
}

/** Eindringtiefe eines Punkts in ein Hindernis und Normale (aus dem Hindernis heraus) */
const boxCache = new WeakMap<Obstacle, { x0: number; y0: number; x1: number; y1: number }>();
function obstacleBox(o: Obstacle) {
  let b = boxCache.get(o);
  if (!b) {
    b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const [x, y] of o.pts) { b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); }
    boxCache.set(o, b);
  }
  return b;
}

function penetration(o: Obstacle, px: number, py: number): { depth: number; nx: number; ny: number } | null {
  const pts = o.pts;
  const n = pts.length;
  const segs = o.closed ? n : n - 1;
  // Geschlossene Körper: nur innen; offene Linien (Kaikante): Seite links des Zugs ist „innen“, Dicke 1 m
  if (o.closed) {
    const bb = obstacleBox(o);
    if (px < bb.x0 || px > bb.x1 || py < bb.y0 || py > bb.y1 || !punktIn(pts, px, py)) return null;
    let best = Infinity, nx = 0, ny = 0;
    for (let i = 0; i < segs; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n];
      const d = segDist(ax, ay, bx, by, px, py);
      if (d.d < best) { best = d.d; nx = px - d.cx; ny = py - d.cy; }
    }
    const l = Math.hypot(nx, ny) || 1;
    // Punkt liegt innen: Normale zeigt vom Punkt zur Kante, also nach außen
    return { depth: best, nx: -nx / l, ny: -ny / l };
  }
  for (let i = 0; i < segs; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const ex = bx - ax, ey = by - ay;
    const l = Math.hypot(ex, ey);
    const tx = ex / l, ty = ey / l;
    const t = (px - ax) * tx + (py - ay) * ty;
    if (t < 0 || t > l) continue;
    const side = (px - ax) * -ty + (py - ay) * tx; // > 0: rechts vom Zug (Wasserseite)
    if (side < 0 && side > -1.0) return { depth: -side, nx: ty, ny: -tx };
  }
  return null;
}

function segDist(ax: number, ay: number, bx: number, by: number, px: number, py: number) {
  const ex = bx - ax, ey = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey || 1)));
  const cx = ax + t * ex, cy = ay + t * ey;
  return { d: Math.hypot(px - cx, py - cy), cx, cy };
}

export const RUDDER_MAX = (35 * Math.PI) / 180;
const RUDDER_RATE = (25 * Math.PI) / 180; // rad/s, Hartlage zu Hartlage in ≈ 3 s
const THROTTLE_TAU = 0.8;                 // s, Drehzahl folgt dem Hebel

/** Ein Zeitschritt (semi-implizites Euler-Verfahren). Gibt die Kräfte des Schritts zurück. */
export function step(p: ManeuverParams, s: ManeuverState, inp: ManeuverInput, env: Environment, obstacles: Obstacle[], dt: number, contacts?: Contact[], lines?: LineAttach[]): Forces {
  // Getriebe: ein Gangwechsel geht durch Neutral, die Drehzahl folgt träge
  let target = inp.throttle;
  if (Math.sign(target) !== Math.sign(s.throttle) && Math.abs(s.throttle) > 0.05) target = 0;
  s.throttle += (target - s.throttle) * Math.min(1, dt / THROTTLE_TAU);
  const dr = Math.max(-RUDDER_RATE * dt, Math.min(RUDDER_RATE * dt, inp.rudder - s.rudder));
  s.rudder = Math.max(-RUDDER_MAX, Math.min(RUDDER_MAX, s.rudder + dr));
  // Bugstrahlruder: Elektromotor läuft in etwa einer halben Sekunde hoch
  const bw = p.bowThrust > 0 ? Math.max(-1, Math.min(1, inp.bow ?? 0)) : 0;
  s.bow = (s.bow ?? 0) + (bw - (s.bow ?? 0)) * Math.min(1, dt / 0.25);

  const f = forces(p, s, env, obstacles, contacts, lines);
  // Krängung: folgt dem Gleichgewicht aus Krängungsmoment und aufrichtendem Moment (quasistatisch, gedämpft)
  if (p.sails) {
    // Fock: Die Crew nimmt sie erst rüber, wenn der Bug JIB_OVER durch den Wind ist (bis dahin steht sie
    // back und drückt den Bug herum); vor dem Wind (Halse) sofort. Mit jibHold bleibt sie, wo sie ist.
    const wind = windUeberWasser(env);
    const rel = Math.atan2(Math.sin(wind.from - s.psi), Math.cos(wind.from - s.psi));
    const lee: 1 | -1 = rel <= 0 ? 1 : -1;
    // Bleibt das Boot in der Wende stehen, wartet die Crew nicht ewig (sonst liegt es beigedreht)
    if (s.jibSide === undefined) s.jibSide = lee;
    else if (s.jibSide !== lee && !s.jibHold) {
      s.jibBackT = (s.jibBackT ?? 0) + dt;
      if (Math.abs(rel) > JIB_OVER || (s.jibBackT > JIB_WAIT && Math.abs(rel) > (12 * Math.PI) / 180)) s.jibSide = lee;
    }
    if (s.jibSide === lee) s.jibBackT = 0;
    const target = heelFor(p, f.sail?.heel ?? 0);
    s.heel = (s.heel ?? 0) + (target - (s.heel ?? 0)) * Math.min(1, dt / HEEL_TAU);
  } else if (s.heel) s.heel *= 1 - Math.min(1, dt / HEEL_TAU);
  const m = p.mass;
  // Bewegungsgleichungen mit mitbewegtem Wasser (inkl. Munk-Moment)
  // Unter Segeln wie beim Munk-Moment: Den Kielanteil der Kopplung (Querströmung × Drehung) bringt schon
  // das Tragflächenmodell des Kiels mit; voll gezählt bremst jede Drehung (Wende!) einen Langkiel zu stark.
  const myC = p.sails ? p.myHull + MUNK_KEEL * (p.my - p.myHull) : p.my;
  // Gerechnet wird mit der Fahrt durchs Wasser: Gleichmäßiger Strom trägt Boot und mitbewegtes Wasser gemeinsam, er darf
  // weder drehen noch bremsen. Über Grund kommt nur hinzu, dass der Strom in Bootskoordinaten mitdreht (± r · Strom).
  const { cu, cv } = stromAmRumpf(p, s, env);
  const uw = s.u - cu, vw = s.v - cv;
  const du = (f.X + (m + myC) * vw * s.r) / (m + p.mx) + s.r * cv;
  const dv = (f.Y - (m + p.mx) * uw * s.r) / (m + p.my) - s.r * cu;
  // Munk-Moment: in idealer Strömung (my − mx)·u·v; die Ablösung am Heck nimmt ihm real etwa
  // die Hälfte (Schiffsmanöver-Messungen), sonst drehen Boote mit großem Lateralplan zu eng.
  // Achteraus (Faustregel): Hinter Ruder, Skeg und Kiel ist die Strömung am Rumpf überall abgelöst, das Moment entfällt.
  // Voll gezählt drehte jedes Boot rückwärts auf einer Bootslänge, auch der Langkieler, der vorwärts drei braucht.
  // Unter Segeln zählt das vom Kiel mitbewegte Wasser nur zu MUNK_KEEL: Die Querkraft des Kiels rechnet
  // schon das Tragflächenmodell – voll gezählt wäre ein Langkiel am Wind doppelt luvgierig und käme nicht
  // auf Fahrt (an der Polare des Segelplans abgestimmt). Unter Motor bleibt es vorerst beim vollen Wert,
  // an dem Drehkreise und Vorführungen abgestimmt sind. OFFEN: beides in ein Modell bringen.
  const drr = (f.N - (uw < 0 ? 0 : 0.5) * (p.myHull + (p.sails ? MUNK_KEEL : 1) * (p.my - p.myHull) - p.mx) * uw * vw) / (p.iz + p.jz);
  s.u += du * dt; s.v += dv * dt; s.r += drr * dt;
  const cp = Math.cos(s.psi), sp = Math.sin(s.psi);
  s.x += (s.u * cp - s.v * sp) * dt;
  s.y += (s.u * sp + s.v * cp) * dt;
  s.psi += s.r * dt;
  return f;
}

const HEEL_TAU = 1.2; // s
const MUNK_KEEL = 0.4;
/** Langkiel unter Segeln: Anteil des Anstellwinkels aus der Drehung längs des Kiels */
const KEEL_ROT = 0.5;
/** so weit (rad) muss der Bug durch den Wind sein, bevor die Crew die Fock rübernimmt */
const JIB_OVER = (35 * Math.PI) / 180;
/** spätestens nach so vielen Sekunden back nimmt die Crew die Fock rüber, wenn der Bug durch den Wind ist */
const JIB_WAIT = 4;
/** Langkiel unter Segeln: Ruder als Klappe am Kiel (Auftriebsanstieg gegenüber dem freien Blatt) */
const FLAP_GAIN = 1.6;
/** Krängung (rad, mit Vorzeichen), bei der das aufrichtende Moment dem Krängungsmoment M gleich ist */
function heelFor(p: ManeuverParams, M: number): number {
  const a = Math.abs(M);
  if (a < 1) return 0;
  let lo = 0, hi = 80;
  if (rightingMoment(p.boat, p.hm, hi, 0) < a) return Math.sign(M) * (hi * Math.PI) / 180;
  for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (rightingMoment(p.boat, p.hm, mid, 0) < a) lo = mid; else hi = mid; }
  return (Math.sign(M) * ((lo + hi) / 2) * Math.PI) / 180;
}

/** Krängung (°), die sich mit diesen Segeln hoch am Wind (50°) einstellt; für den Vorschlag zum Reffen */
export function kraengungAmWind(p: ManeuverParams, windSpeed: number): number {
  if (!p.sails) return 0;
  // Fahrt: 90 % der Rumpfgeschwindigkeit (Annahme); Krängung in wenigen Schritten eingependelt
  const u = 0.9 * 0.4 * Math.sqrt(9.81 * p.boat.hull.lwl); let h = 0.35;
  for (let k = 0; k < 5; k++) h = (h + Math.abs(heelFor(p, p.sails.at((50 * Math.PI) / 180, windSpeed, u, h).heel))) / 2;
  return (h * 180) / Math.PI;
}

/** Wahrer Wind über dem Wasser: Wind über Grund minus Strom. Ein treibendes Boot spürt nur diesen; ohne Strom der Wind selbst. */
function windUeberWasser(env: Environment): { speed: number; from: number } {
  const [cx, cy] = env.current;
  if (!cx && !cy) return { speed: env.windSpeed, from: env.windFrom };
  const x = env.windSpeed * Math.cos(env.windFrom) + cx, y = env.windSpeed * Math.sin(env.windFrom) + cy;
  return { speed: Math.hypot(x, y), from: Math.atan2(y, x) };
}

export function initialState(x = 0, y = 0, psi = 0): ManeuverState {
  return { x, y, psi, u: 0, v: 0, r: 0, throttle: 0, rudder: 0 };
}

/** Scheinbarer Wind am Boot: Stärke (m/s) und Winkel zum Bug (rad, + = von Steuerbord).
 *  u und v gelten über Grund, der Strom steckt also schon darin und darf nicht noch einmal dazu. */
export function scheinbarerWind(s: Pick<ManeuverState, 'psi' | 'u' | 'v'>, env: Pick<Environment, 'windSpeed' | 'windFrom'>) {
  const rel = env.windFrom - s.psi; // > 0: Wind von Backbord
  const voraus = env.windSpeed * Math.cos(rel) + s.u, quer = env.windSpeed * Math.sin(rel) + s.v;
  return { speed: Math.hypot(voraus, quer), winkel: -Math.atan2(quer, voraus) };
}
