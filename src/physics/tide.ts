// Gezeiten als Modell (nicht amtlich, nicht zur Navigation) – je Gezeitengebiet ein Bezugsort mit Teiltiden,
// Anschlussorten und Stromgebieten. Aktiv ist immer ein Gebiet (setzeGezeitengebiet); Standard: Deutsche Bucht.
//
// Deutsche Bucht:
//
// Bezugsort Helgoland: harmonische Synthese aus sieben Teiltiden mit astronomischen Argumenten (Mondlauf, Sonnenlauf,
// Knotenumlauf). Amplituden und Phasen sind gerundete Richtwerte, abgestimmt auf das Hochwasserintervall von
// Helgoland (10 h 35 min nach dem Monddurchgang durch Greenwich, BSH Gezeitentafeln, Erläuterungen) und das Alter der
// Gezeit von rund zwei Tagen. Die amtlichen Konstanten des BSH sind nicht frei verfügbar.
//
// Anschlussorte werden wie in den Gezeitentafeln aus Helgoland abgeleitet: Zeitunterschied für HW und NW und
// Höhenunterschied für HW und NW (Teil II der Gezeitentafeln). Zwischen HW und NW wird der Unterschied stetig
// übergeblendet – so entsteht eine Kurve, deren Scheitel genau die Tabellenrechnung ergeben. Zwischen den Orten
// werden die Unterschiede räumlich gewichtet (inverse Distanz), damit überall im Revier eine Tide gilt.
//
// Höhen in m über Seekartennull (SKN ≈ LAT, niedrigstmöglicher Gezeitenwasserstand); Zeiten in UTC (ms),
// Gezeitentafeln geben MEZ (UTC+1) an.
//
// Gezeitenströme: Stromgebiete mit Flutstromrichtung, mittlerer Springstromgeschwindigkeit und Lage des
// Flutstrommaximums relativ zum örtlichen Hochwasser – Faustwerte nach Seehandbuch-Beschreibungen (Modell).
// Die Stärke folgt dem Tidenhub (Spring/Nipp); Ebbstrom setzt in Gegenrichtung.
//
// Windstau: Faustregel (Modell) – Wind aus West bis Nordwest staut Wasser in die Deutsche Bucht, Ostwind drückt es
// hinaus; in der Größe etwa 0,6 m bei 6 Bft aus NW an der Küste, quadratisch mit der Windgeschwindigkeit.

const D2R = Math.PI / 180;
const HOUR = 3600e3;

type Teiltide = { a: number; g: number };
/** Teiltiden des Bezugsorts (Modell): Mittelwasser z0 über SKN, Amplitude (m), Phase g (Grad, Greenwich, UTC) */
interface Teiltiden { z0: number; M2: Teiltide; S2: Teiltide; N2: Teiltide; K2: Teiltide; K1: Teiltide; O1: Teiltide; M4: Teiltide }
export interface Gezeitengebiet {
  id: string;
  /** Bezugsort der Gezeitentafel (Station mit dHW = 0) */
  bezug: { id: string; name: string };
  tiden: Teiltiden;
  /** mittlerer Tidenhub am Bezugsort im Modell (m) */
  hub: number;
  /** Anstieg des Mittelwassers über SKN je Meter Tidenhub (damit SKN etwa beim niedrigsten Gezeitenwasser liegt) */
  z0Steigung: number;
  stations: TideStation[];
  streams: StreamZone[];
  /** Windstau: Faktor (m je (m/s)²) und Windrichtung mit dem größten Stau */
  stau: { k: number; von: number };
  /** Anschlussorte nach Admiralty-Art: Hub skaliert mit dem Tidenhub am Bezugsort, Höhenunterschiede je MHWS/MHWN/MLWN/MLWS */
  skaliert?: boolean;
  /** Bezugsort der Stromangaben (Stromatlas, Rauten), falls nicht der Bezugsort der Tafel; dt: dessen HW nach HW Bezugsort (min) */
  strom?: { id: string; name: string; dt: number };
  /** Bezugsorte mit eigenem Gezeitenkalender (erster = Bezugsort) */
  bezugsorte: string[];
  /** für Texte: „der Deutschen Bucht“, Herausgeber der amtlichen Tafeln, auflandiger/ablandiger Wind */
  im: string; amt: string; auflandig: string; ablandig: string;
}
let G: Gezeitengebiet;
let HELGOLAND: Teiltiden;
/** mittlerer Tidenhub am Bezugsort im Modell (m) */
export let HUB_HELGOLAND = 2.3;
/** Mittelwasser über SKN je Tidenhub (Modell) */
export const z0ForHub = (hub: number) => HELGOLAND.z0 + G.z0Steigung * (hub - HUB_HELGOLAND);

/** astronomische Grundgrößen (Grad) zum Zeitpunkt t (ms UTC) */
function astro(t: number) {
  const T = (t / 86400e3 + 2440587.5 - 2451545.0) / 36525;
  const hoursUT = ((t / HOUR) % 24 + 24) % 24;
  return {
    T: 180 + 15 * hoursUT,                       // Stundenwinkel der mittleren Sonne
    s: 218.3164477 + 481267.88123421 * T,        // mittlere Länge des Mondes
    h: 280.46646 + 36000.76983 * T,              // mittlere Länge der Sonne
    p: 83.3532465 + 4069.0137287 * T,            // Perigäum des Mondes
    N: 125.04452 - 1934.136261 * T,              // aufsteigender Knoten
  };
}

/** Gezeitenhöhe am Bezugsort (Helgoland bzw. St Helier) über SKN zur Zeit t (ms UTC), ohne Wetter */
export function helgoland(t: number): number {
  const { T, s, h, p, N } = astro(t), n = N * D2R, H = HELGOLAND;
  const c = (a: number, f: number, v: number, u: number, g: number) => a * f * Math.cos((v + u - g) * D2R);
  const fM = 1 - 0.037 * Math.cos(n), uM = -2.1 * Math.sin(n);
  const m2 = 2 * T - 2 * s + 2 * h;
  return H.z0
    + c(H.M2.a, fM, m2, uM, H.M2.g)
    + c(H.S2.a, 1, 2 * T, 0, H.S2.g)
    + c(H.N2.a, fM, 2 * T - 3 * s + 2 * h + p, uM, H.N2.g)
    + c(H.K2.a, 1.024 + 0.286 * Math.cos(n), 2 * T + 2 * h, -17.7 * Math.sin(n), H.K2.g)
    + c(H.K1.a, 1.006 + 0.115 * Math.cos(n), T + h - 90, -8.9 * Math.sin(n), H.K1.g)
    + c(H.O1.a, 1.009 + 0.187 * Math.cos(n), T - 2 * s + h + 90, 10.8 * Math.sin(n), H.O1.g)
    + c(H.M4.a, fM * fM, 2 * m2, 2 * uM, H.M4.g);
}

/** Stunden seit dem letzten (mittleren) Hochwasser Helgoland nach der M2-Phase, 0 … 12,42 */
export function hoursSinceHwHelgoland(t: number): number {
  const { T, s, h } = astro(t);
  const ph = (((2 * T - 2 * s + 2 * h - HELGOLAND.M2.g) % 360) + 360) % 360;
  return ph / 28.984104;
}
/** Winkel Mond – Sonne (mittlere Längen, Grad 0–360): 0 Neumond, 90 erstes Viertel, 180 Vollmond, 270 letztes Viertel */
export function moonElongation(t: number): number { const { s, h } = astro(t); return (((s - h) % 360) + 360) % 360; }
/** Verhältnis des heutigen Tidenhubs (Helgoland, aus M2 und S2) zum mittleren: Spring > 1, Nipp < 1 */
export function springFactor(t: number): number {
  const { s, h } = astro(t);
  // Phasenlage S2 gegen M2 inkl. Alter der Gezeit
  const d = (2 * s - 2 * h) - (HELGOLAND.S2.g - HELGOLAND.M2.g);
  const a = HELGOLAND.M2.a, b = HELGOLAND.S2.a;
  return Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(d * D2R)) / a;
}

// ── Orte ────────────────────────────────────────────────────────────────
export interface TideStation {
  id: string; name: string; lat: number; lon: number;
  /** Zeitunterschied zu Helgoland (min) für HW und NW */
  dHW: number; dNW: number;
  /** mittlerer Tidenhub (m) */
  hub: number;
  /** nur Stützstelle des Modells auf See, nicht in den Tafeln */
  hidden?: boolean;
  /** außerhalb des Reviers (nur Kalender, z. B. Dover): zählt nicht für die Tide im Revier */
  fern?: boolean;
}

/** Anschlussorte Deutsche Bucht (Modell, gerundete Richtwerte – nicht die amtlichen Unterschiede) */
const STATIONS_DB: TideStation[] = [
  { id: 'helgoland', name: 'Helgoland', lat: 54.178, lon: 7.889, dHW: 0, dNW: 0, hub: 2.3 },
  { id: 'borkum', name: 'Borkum, Fischerbalje', lat: 53.557, lon: 6.748, dHW: -45, dNW: -50, hub: 2.35 },
  { id: 'norderney', name: 'Norderney, Riffgat', lat: 53.696, lon: 7.158, dHW: -30, dNW: -35, hub: 2.45 },
  { id: 'langeoog', name: 'Langeoog', lat: 53.722, lon: 7.503, dHW: -15, dNW: -20, hub: 2.7 },
  { id: 'wangerooge', name: 'Wangerooge', lat: 53.776, lon: 7.868, dHW: -5, dNW: -5, hub: 2.9 },
  { id: 'wilhelmshaven', name: 'Wilhelmshaven', lat: 53.514, lon: 8.146, dHW: 65, dNW: 80, hub: 3.8 },
  { id: 'bremerhaven', name: 'Bremerhaven', lat: 53.545, lon: 8.568, dHW: 80, dNW: 95, hub: 3.8 },
  { id: 'cuxhaven', name: 'Cuxhaven', lat: 53.868, lon: 8.718, dHW: 75, dNW: 90, hub: 3.0 },
  { id: 'brunsbuettel', name: 'Brunsbüttel', lat: 53.890, lon: 9.143, dHW: 130, dNW: 160, hub: 2.8 },
  { id: 'buesum', name: 'Büsum', lat: 54.120, lon: 8.858, dHW: 45, dNW: 55, hub: 3.4 },
  { id: 'wittduen', name: 'Wittdün (Amrum)', lat: 54.630, lon: 8.387, dHW: 40, dNW: 45, hub: 2.6 },
  { id: 'hoernum', name: 'Hörnum (Sylt)', lat: 54.758, lon: 8.297, dHW: 50, dNW: 45, hub: 2.0 },
  { id: 'list', name: 'List (Sylt)', lat: 55.017, lon: 8.440, dHW: 110, dNW: 105, hub: 1.8 },
  // Stützstellen auf See: der Hub nimmt nach Nordwesten zum Amphidromiepunkt hin ab, das HW kommt dort früher
  { id: 'see-sw', name: 'See vor der Ems', lat: 53.70, lon: 6.35, dHW: -65, dNW: -70, hub: 2.2, hidden: true },
  { id: 'see-w', name: 'See West', lat: 54.30, lon: 6.35, dHW: -110, dNW: -110, hub: 1.6, hidden: true },
  { id: 'see-nw', name: 'See Nordwest', lat: 55.08, lon: 6.55, dHW: -170, dNW: -170, hub: 1.1, hidden: true },
  { id: 'see-mitte', name: 'See Mitte', lat: 54.50, lon: 7.20, dHW: -25, dNW: -25, hub: 1.9, hidden: true },
  { id: 'see-n', name: 'See Nord', lat: 55.08, lon: 7.70, dHW: 60, dNW: 60, hub: 1.4, hidden: true },
];

/** Höhenunterschied HW und NW zu Helgoland (m) aus dem Tidenhub (Modell) */
export function heightDiffs(hub: number): { dHWH: number; dNWH: number } {
  const dz = z0ForHub(hub) - HELGOLAND.z0;
  return { dHWH: Math.round((dz + (hub - HUB_HELGOLAND) / 2) * 10) / 10, dNWH: Math.round((dz - (hub - HUB_HELGOLAND) / 2) * 10) / 10 };
}

interface Local { dHW: number; dNW: number; dHWH: number; dNWH: number; hub: number }
function localOf(st: TideStation): Local { return { dHW: st.dHW, dNW: st.dNW, hub: st.hub, ...heightDiffs(st.hub) }; }

/** Unterschiede am Ort: inverse Distanz zu allen Stützstellen (Potenz 2), dicht an einem Ort gilt dieser */
export function localAt(lon: number, lat: number): Local {
  let w = 0; const acc = { dHW: 0, dNW: 0, dHWH: 0, dNWH: 0, hub: 0 };
  for (const st of STATIONS) {
    if (st.fern) continue;
    const dx = (st.lon - lon) * Math.cos(lat * D2R) * 60, dy = (st.lat - lat) * 60, d2 = dx * dx + dy * dy;
    if (d2 < 0.25) return localOf(st);
    const k = 1 / d2, L = localOf(st);
    w += k; acc.dHW += L.dHW * k; acc.dNW += L.dNW * k; acc.dHWH += L.dHWH * k; acc.dNWH += L.dNWH * k; acc.hub += L.hub * k;
  }
  return { dHW: acc.dHW / w, dNW: acc.dNW / w, dHWH: acc.dHWH / w, dNWH: acc.dNWH / w, hub: acc.hub / w };
}
/** Mittelwasser über SKN am Ort (m) – für die Umrechnung NHN → SKN beim Import */
export const z0At = (lon: number, lat: number) => z0ForHub(localAt(lon, lat).hub);

/** Gewicht 1 beim HW, 0 beim NW (nach der M2-Phase zur Zeit t in Helgoland) */
const hwWeight = (t: number) => (1 + Math.cos((hoursSinceHwHelgoland(t) / 12.42) * 2 * Math.PI)) / 2;

/** Gezeitenhöhe über SKN an einem Ort mit den Unterschieden L zur Zeit t (ms UTC) */
export function heightWith(L: Local, t: number): number {
  // Zeitunterschied zwischen HW- und NW-Wert überblenden (iteriert, weil die Phase selbst davon abhängt)
  let tt = t - L.dHW * 60e3;
  for (let i = 0; i < 2; i++) { const w = hwWeight(tt); tt = t - (L.dHW * w + L.dNW * (1 - w)) * 60e3; }
  const w = hwWeight(tt);
  // Admiralty-Art: Abweichung vom Mittelwasser im Verhältnis der Tidenhübe, Mittelwasser verschoben
  if (G.skaliert) return z0ForHub(L.hub) + (helgoland(tt) - HELGOLAND.z0) * (L.hub / HUB_HELGOLAND);
  return helgoland(tt) + L.dHWH * w + L.dNWH * (1 - w);
}
/** Höhe eines Scheitels am Anschlussort aus der Scheitelhöhe am Bezugsort (so rechnet man mit der Tabelle) */
export function hoeheAmOrt(st: TideStation, hBezug: number): number {
  if (G.skaliert) return z0ForHub(st.hub) + (hBezug - HELGOLAND.z0) * (st.hub / HUB_HELGOLAND);
  const { dHWH, dNWH } = heightDiffs(st.hub);
  return hBezug + (hBezug > HELGOLAND.z0 ? dHWH : dNWH);
}
/** mittlere Spring- und Nipphöhen am Bezugsort (MHWS, MHWN, MLWN, MLWS; m über SKN, Modell) */
export function niveaus(): { mhws: number; mhwn: number; mlwn: number; mlws: number } {
  const z = HELGOLAND.z0, s = HELGOLAND.M2.a + HELGOLAND.S2.a, n = HELGOLAND.M2.a - HELGOLAND.S2.a, r = (v: number) => Math.round(v * 10) / 10;
  return { mhws: r(z + s), mhwn: r(z + n), mlwn: r(z - n), mlws: r(z - s) };
}
/** Höhenunterschiede eines Anschlussorts zu MHWS, MHWN, MLWN, MLWS (Admiralty-Art, Modell) */
export function admiraltyDiffs(st: TideStation) {
  const N = niveaus(), d = (h: number) => Math.round((hoeheAmOrt(st, h) - h) * 10) / 10;
  return { mhws: d(N.mhws), mhwn: d(N.mhwn), mlwn: d(N.mlwn), mlws: d(N.mlws) };
}
export const heightAt = (lon: number, lat: number, t: number) => heightWith(localAt(lon, lat), t);
export const heightAtStation = (st: TideStation, t: number) => heightWith(localOf(st), t);

export interface Extreme { t: number; h: number; hw: boolean }
/** Hoch- und Niedrigwasser zwischen t0 und t1 (ms UTC) für die Höhenfunktion f */
export function extremes(f: (t: number) => number, t0: number, t1: number): Extreme[] {
  const step = 10 * 60e3, out: Extreme[] = [];
  let a = f(t0 - step), b = f(t0);
  for (let t = t0; t <= t1; t += step) {
    const c = f(t + step);
    if ((b > a && b >= c) || (b < a && b <= c)) {
      // Parabel durch drei Punkte → Scheitel
      const den = a - 2 * b + c, dt = den ? (0.5 * (a - c) / den) * step : 0, te = t + dt;
      if (te >= t0 && te < t1) out.push({ t: te, h: f(te), hw: b > a });
    }
    a = b; b = c;
  }
  return out;
}

// ── Gezeitenströme ──────────────────────────────────────────────────────
export interface StreamZone {
  name: string; lat: number; lon: number;
  /** Flutstrom setzt nach (Grad rw) */
  flood: number;
  /** mittlere Springstromgeschwindigkeit (kn) */
  rate: number;
  /** Flutstrommaximum: Stunden relativ zum örtlichen HW (negativ = vorher) */
  peak: number;
  /** Drehstrom: Querstrom im Verhältnis zum Hauptstrom (0 = nur hin und her), dreht im Uhrzeigersinn (Nordhalbkugel, offene See) */
  quer?: number;
}
/** Stromgebiete Deutsche Bucht (Modell, Faustwerte) */
const STREAMS_DB: StreamZone[] = [
  { name: 'See West', lat: 54.0, lon: 6.5, flood: 75, rate: 0.9, peak: -0.5 },
  { name: 'See Nordwest', lat: 54.9, lon: 6.7, flood: 40, rate: 0.5, peak: -0.5 },
  { name: 'See Mitte', lat: 54.45, lon: 7.3, flood: 70, rate: 0.7, peak: -0.5 },
  { name: 'See Nord', lat: 54.95, lon: 7.7, flood: 10, rate: 0.6, peak: -0.5 },
  { name: 'Vor den Ostfriesischen Inseln', lat: 53.80, lon: 7.2, flood: 90, rate: 1.3, peak: -1 },
  { name: 'Emsmündung', lat: 53.60, lon: 6.65, flood: 125, rate: 1.8, peak: -2 },
  { name: 'Helgoland', lat: 54.17, lon: 7.95, flood: 115, rate: 1.3, peak: -1 },
  { name: 'Jade', lat: 53.70, lon: 8.08, flood: 165, rate: 2.0, peak: -2.5 },
  { name: 'Außenweser', lat: 53.80, lon: 8.33, flood: 145, rate: 2.0, peak: -2.5 },
  { name: 'Elbe, Außenbereich', lat: 53.98, lon: 8.30, flood: 105, rate: 2.2, peak: -2.5 },
  { name: 'Elbe vor Cuxhaven', lat: 53.91, lon: 8.62, flood: 120, rate: 3.0, peak: -2.5 },
  { name: 'Elbe bei Brunsbüttel', lat: 53.88, lon: 9.05, flood: 105, rate: 3.0, peak: -2.5 },
  { name: 'Dithmarscher Bucht', lat: 54.10, lon: 8.55, flood: 80, rate: 1.2, peak: -2 },
  { name: 'Vor Amrum und Sylt', lat: 54.65, lon: 8.05, flood: 15, rate: 1.2, peak: -1 },
  { name: 'Vortrapptief', lat: 54.62, lon: 8.30, flood: 70, rate: 1.8, peak: -2.5 },
  { name: 'Hörnumtief', lat: 54.73, lon: 8.36, flood: 50, rate: 2.0, peak: -2.5 },
  { name: 'Lister Tief', lat: 55.03, lon: 8.36, flood: 95, rate: 2.2, peak: -2.5 },
];

const M2H = 12.42;
/** Faktor der Stromstärke heute gegenüber der Springzeit: mittlere Springzeit ≙ 1 */
const SPRING = () => (HELGOLAND.M2.a + HELGOLAND.S2.a) / HELGOLAND.M2.a;
export const streamScale = (t: number) => springFactor(t) / SPRING();

/** Strom am Ort bei `hwH` Stunden nach HW am Strombezugsort (STROM), Stärke × scale (1 = mittlere Springzeit) */
export function streamField(lon: number, lat: number, hwH: number, scale: number): { set: number; rate: number } {
  const L = localAt(lon, lat);
  // Stunden seit dem örtlichen HW
  const hrs = (((hwH + STROM.dt / 60 - L.dHW / 60) % M2H) + M2H) % M2H;
  let w = 0, vx = 0, vy = 0;
  for (const z of STREAMS) {
    const dx = (z.lon - lon) * Math.cos(lat * D2R) * 60, dy = (z.lat - lat) * 60, d2 = Math.max(1, dx * dx + dy * dy), k = 1 / (d2 * d2);
    // Stromellipse: Hauptstrom entlang der Flutrichtung, Querstrom eine Viertelperiode später rechts davon (Drehung im Uhrzeigersinn)
    const ph = ((hrs - z.peak) / M2H) * 2 * Math.PI, v = z.rate * Math.cos(ph), q = z.rate * (z.quer ?? 0) * Math.sin(ph);
    vx += (Math.sin(z.flood * D2R) * v + Math.sin((z.flood + 90) * D2R) * q) * k; vy += (Math.cos(z.flood * D2R) * v + Math.cos((z.flood + 90) * D2R) * q) * k; w += k;
  }
  vx = (vx / w) * scale; vy = (vy / w) * scale;
  return { set: ((Math.atan2(vx, vy) / D2R) + 360) % 360, rate: Math.hypot(vx, vy) };
}
/** Strom (setzt nach set, rate kn) am Ort zur Zeit t (ms UTC) */
export const streamAt = (lon: number, lat: number, t: number) => streamField(lon, lat, hoursSinceHwHelgoland(t) - STROM.dt / 60, streamScale(t));
/** Nippzeit im Verhältnis zur Springzeit (Strom) */
export let NEAP = 0;
/** mittlerer Tidenhub am Bezugsort zur Spring- und Nippzeit im Modell (m) */
export let HUB_SPRING = 0, HUB_NEAP = 0;

// ── Windstau ────────────────────────────────────────────────────────────
/** Windgeschwindigkeit (m/s) zur Beaufortstärke (Mitte der Stufe) */
const BFT_MS = [0, 1, 2.5, 4.4, 6.7, 9.3, 12.3, 15.5, 18.9, 22.6];
/** Windstau (m) an der Küste bei Wind aus `from` (Grad) mit `bft` (Modell, Faustregel) */
export function windSetup(from: number, bft: number): number {
  const v = BFT_MS[Math.max(0, Math.min(9, Math.round(bft)))];
  return G.stau.k * v * v * Math.cos((from - G.stau.von) * D2R);
}

// ── Gezeitengebiete ─────────────────────────────────────────────────────
export const DEUTSCHE_BUCHT: Gezeitengebiet = {
  id: 'deutsche-bucht', bezug: { id: 'helgoland', name: 'Helgoland' },
  tiden: {
    z0: 1.80,
    M2: { a: 1.12, g: 306.7 }, S2: { a: 0.30, g: 356 }, N2: { a: 0.18, g: 282 }, K2: { a: 0.08, g: 356 },
    K1: { a: 0.08, g: 190 }, O1: { a: 0.11, g: 30 }, M4: { a: 0.06, g: 200 },
  },
  hub: 2.3, z0Steigung: 0.85, stations: STATIONS_DB, streams: STREAMS_DB,
  // Wind aus West bis Nordwest staut Wasser in die Deutsche Bucht (etwa 0,6 m bei 6 Bft aus NW)
  stau: { k: 0.004, von: 300 },
  bezugsorte: ['helgoland', 'cuxhaven', 'buesum', 'norderney'],
  im: 'der Deutschen Bucht', amt: 'BSH', auflandig: 'West bis Nordwest', ablandig: 'Ost bis Südost',
};

// Kanalinseln und Golf von St-Malo (Modell, gerundete Richtwerte nach allgemein zugänglichen Angaben: mittlerer
// Springtidenhub St Helier um 9,6 m, Nipp um 4 m; Hochwasserintervall um 6 h 20 min; HW Braye etwa 40 min, Cherbourg
// etwa 1 h 30 min nach St Helier; Granville und die Baie du Mont-Saint-Michel mit dem größten Hub). Die amtlichen
// Konstanten und Tafeln (UKHO, SHOM) sind nicht frei; die Werte sind bewusst gerundet.
//
// Ströme: Alderney Race bis etwa 7 kn zur Springzeit (örtlich mehr), The Swinge um 5–6 kn, Little Russel um 5 kn;
// im offenen Wasser Drehströme (Ellipse, im Uhrzeigersinn, Querstrom 30–60 % des Hauptstroms), in den Engstellen
// fast nur hin und her; im Golf mit dem Maximum um Halbtide. Flutstrom = der in den Kanal nach Nordost bzw. in den Golf
// nach Südost setzende Strom; Maximum relativ zum örtlichen HW (Modell, Faustwerte).
export const KANALINSELN: Gezeitengebiet = {
  id: 'kanalinseln', bezug: { id: 'sthelier', name: 'St Helier' },
  tiden: {
    z0: 6.1,
    M2: { a: 3.42, g: 183.5 }, S2: { a: 1.38, g: 228 }, N2: { a: 0.66, g: 160 }, K2: { a: 0.38, g: 228 },
    K1: { a: 0.09, g: 90 }, O1: { a: 0.07, g: 340 }, M4: { a: 0.14, g: 120 },
  },
  hub: 6.85, z0Steigung: 0.8, skaliert: true,
  stations: [
    // Dover: Bezugsort der britischen Stromatlanten (Tidal Stream Atlas); HW St Helier etwa 4 h 55 min vor HW Dover (Modell)
    { id: 'dover', name: 'Dover', lat: 51.114, lon: 1.322, dHW: 295, dNW: 300, hub: 4.7, fern: true },
    { id: 'sthelier', name: 'St Helier (Jersey)', lat: 49.178, lon: -2.115, dHW: 0, dNW: 0, hub: 6.85 },
    { id: 'gorey', name: 'Gorey (Jersey)', lat: 49.199, lon: -2.017, dHW: 5, dNW: 10, hub: 7.1 },
    { id: 'stpeterport', name: 'St Peter Port (Guernsey)', lat: 49.457, lon: -2.530, dHW: -10, dNW: -10, hub: 5.8 },
    { id: 'sark', name: 'Sark, Maseline', lat: 49.433, lon: -2.343, dHW: -5, dNW: -5, hub: 6.0 },
    { id: 'braye', name: 'Braye (Alderney)', lat: 49.723, lon: -2.195, dHW: 40, dNW: 50, hub: 4.2 },
    { id: 'cherbourg', name: 'Cherbourg', lat: 49.645, lon: -1.620, dHW: 90, dNW: 85, hub: 3.9 },
    { id: 'goury', name: 'Goury', lat: 49.715, lon: -1.945, dHW: 65, dNW: 60, hub: 4.8 },
    { id: 'dielette', name: 'Diélette', lat: 49.553, lon: -1.862, dHW: 40, dNW: 35, hub: 6.0 },
    { id: 'carteret', name: 'Carteret', lat: 49.373, lon: -1.792, dHW: 15, dNW: 20, hub: 7.4 },
    { id: 'granville', name: 'Granville', lat: 48.833, lon: -1.597, dHW: 10, dNW: 20, hub: 9.0 },
    { id: 'chausey', name: 'Îles Chausey', lat: 48.873, lon: -1.825, dHW: 5, dNW: 15, hub: 8.6 },
    { id: 'stmalo', name: 'St-Malo', lat: 48.640, lon: -2.025, dHW: 0, dNW: 10, hub: 8.0 },
    { id: 'minquiers', name: 'Les Minquiers', lat: 48.975, lon: -2.130, dHW: 0, dNW: 5, hub: 7.4, hidden: true },
    // Stützstellen auf See: nach Nordwesten nimmt der Hub ab, das HW kommt in der Kanalmitte später
    { id: 'see-w', name: 'See West von Guernsey', lat: 49.40, lon: -2.90, dHW: -20, dNW: -20, hub: 4.8, hidden: true },
    { id: 'see-nw', name: 'See Nordwest', lat: 49.80, lon: -2.80, dHW: 30, dNW: 30, hub: 3.6, hidden: true },
    { id: 'see-n', name: 'See Nord', lat: 49.80, lon: -1.90, dHW: 75, dNW: 70, hub: 3.6, hidden: true },
    { id: 'see-sw', name: 'See Südwest', lat: 48.80, lon: -2.80, dHW: -10, dNW: -5, hub: 6.8, hidden: true },
  ],
  streams: [
    { name: 'Alderney Race', lat: 49.69, lon: -2.00, flood: 40, rate: 7.0, peak: 0, quer: 0.05 },
    { name: 'The Swinge', lat: 49.72, lon: -2.24, flood: 60, rate: 5.5, peak: 0, quer: 0.1 },
    { name: 'Nördlich von Alderney', lat: 49.80, lon: -2.15, flood: 75, rate: 3.0, peak: 0, quer: 0.35 },
    { name: 'Casquets', lat: 49.72, lon: -2.45, flood: 70, rate: 3.5, peak: 0, quer: 0.3 },
    { name: 'Vor Cherbourg', lat: 49.72, lon: -1.60, flood: 90, rate: 2.5, peak: 0.5, quer: 0.2 },
    { name: 'Westküste Cotentin', lat: 49.55, lon: -1.95, flood: 15, rate: 3.5, peak: -0.5, quer: 0.25 },
    { name: 'Little Russel', lat: 49.48, lon: -2.49, flood: 30, rate: 5.0, peak: -0.5, quer: 0.15 },
    { name: 'Big Russel', lat: 49.45, lon: -2.42, flood: 35, rate: 4.0, peak: -0.5, quer: 0.2 },
    { name: 'Westlich von Guernsey', lat: 49.45, lon: -2.75, flood: 20, rate: 2.5, peak: -1, quer: 0.5 },
    { name: 'Zwischen Guernsey und Jersey', lat: 49.33, lon: -2.35, flood: 60, rate: 2.5, peak: -1.5, quer: 0.55 },
    { name: 'Nördlich von Jersey', lat: 49.28, lon: -2.10, flood: 90, rate: 3.0, peak: -2, quer: 0.45 },
    { name: 'Passage de la Déroute', lat: 49.25, lon: -1.85, flood: 160, rate: 3.5, peak: -2.5, quer: 0.2 },
    { name: 'Südöstlich von Jersey', lat: 49.12, lon: -1.95, flood: 110, rate: 3.5, peak: -2.5, quer: 0.4 },
    { name: 'Corbière (Südwest-Jersey)', lat: 49.17, lon: -2.27, flood: 130, rate: 3.0, peak: -2, quer: 0.4 },
    { name: 'Les Minquiers', lat: 48.98, lon: -2.10, flood: 110, rate: 2.5, peak: -2.5, quer: 0.5 },
    { name: 'Chausey und Granville', lat: 48.88, lon: -1.70, flood: 120, rate: 2.0, peak: -3, quer: 0.4 },
    { name: 'Vor St-Malo', lat: 48.72, lon: -2.10, flood: 150, rate: 2.0, peak: -3, quer: 0.35 },
    { name: 'Offene See Südwest', lat: 49.00, lon: -2.80, flood: 70, rate: 1.5, peak: -2, quer: 0.6 },
  ],
  // kaum Windstau im Modell: Faustregel, Südwest drückt etwas Wasser in den Golf
  stau: { k: 0.001, von: 240 },
  bezugsorte: ['sthelier', 'stpeterport', 'stmalo', 'cherbourg', 'dover'],
  strom: { id: 'dover', name: 'Dover', dt: 295 },
  im: 'der Kanalinseln', amt: 'UKHO bzw. SHOM', auflandig: 'Südwest bis West', ablandig: 'Nordost bis Ost',
};
export const GEZEITENGEBIETE = [DEUTSCHE_BUCHT, KANALINSELN];

export let STATIONS: TideStation[] = [];
export let STREAMS: StreamZone[] = [];
/** Bezugsort des aktiven Gebiets */
export let BEZUG = DEUTSCHE_BUCHT.bezug;
/** Bezugsort der Stromangaben (meist = BEZUG; Kanalinseln: Dover), dt in min nach HW BEZUG */
export let STROM: { id: string; name: string; dt: number } = { ...DEUTSCHE_BUCHT.bezug, dt: 0 };
/** Gezeitengebiet wählen (App beim Laden des Reviers, Import je Karte, Tests) */
export function setzeGezeitengebiet(id: string) {
  G = GEZEITENGEBIETE.find((g) => g.id === id) ?? DEUTSCHE_BUCHT;
  HELGOLAND = G.tiden; HUB_HELGOLAND = G.hub; STATIONS = G.stations; STREAMS = G.streams; BEZUG = G.bezug;
  STROM = G.strom ?? { ...G.bezug, dt: 0 };
  NEAP = (HELGOLAND.M2.a - HELGOLAND.S2.a) / (HELGOLAND.M2.a + HELGOLAND.S2.a);
  HUB_SPRING = Math.round(2 * (HELGOLAND.M2.a + HELGOLAND.S2.a) * 100) / 100;
  HUB_NEAP = Math.round(2 * (HELGOLAND.M2.a - HELGOLAND.S2.a) * 100) / 100;
}
export const gezeitengebiet = () => G;
setzeGezeitengebiet('deutsche-bucht');

// ── Zeit ────────────────────────────────────────────────────────────────
/** Mitteleuropäische Sommerzeit? (letzter Sonntag im März 01 UTC bis letzter Sonntag im Oktober 01 UTC) */
export function isSummerTime(t: number): boolean {
  const y = new Date(t).getUTCFullYear();
  const lastSun = (m: number) => { const d = new Date(Date.UTC(y, m + 1, 0, 1)); return d.getTime() - d.getUTCDay() * 86400e3; };
  return t >= lastSun(2) && t < lastSun(9);
}
