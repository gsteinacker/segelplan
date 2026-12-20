// Wellen im Fahrmodell (Modell, siehe docs/plaene/hafenkino-seegang.md): lineare Wellen in tiefem Wasser, ω² = g·k.
// Koordinaten wie in maneuver.ts: Welt (x Ost, y Nord), h nach oben.

const G = 9.81;

/** Zustand des Wassers an einem Ort */
export interface WellenPunkt {
  /** Höhe der Oberfläche (m) und wie schnell sie steigt (m/s) */
  h: number; vh: number;
  /** Geschwindigkeit (m/s) und Beschleunigung (m/s²) der Wasserteilchen, waagerecht in Weltkoordinaten */
  vx: number; vy: number; ax: number; ay: number;
}
/** Wellen zu einem festen Zeitpunkt; tiefe: so weit unter der Oberfläche (m), dort bewegt sich das Wasser weniger */
export type WellenAn = (x: number, y: number, tiefe: number) => WellenPunkt;

/** Ein Schiff fährt geradeaus vorbei: Lage bei t = 0, Kurs (rad, 0 = Ost), Fahrt (m/s), Wellenhöhe Tal bis Kamm (m) in 20 m
 *  Abstand. Wellen macht es nur zwischen von und bis (m längs des Kurses ab x, y); danach läuft sein Keil ohne Schiff aus.
 *  mauerY: Kaimauer längs der x-Achse, dahinter (nördlich) gibt es keine Wellen. */
export interface SchiffsWelle { x: number; y: number; kurs: number; fahrt: number; hoehe: number; von?: number; bis?: number; mauerY?: number }

/** Öffnung des Wellenkeils je Seite: asin(1/3) ≈ 19,5°; die Wellen an seinem Rand laufen 35,3° zum Kurs (Kelvin 1887) */
const KEIL = Math.tan(Math.asin(1 / 3));
const SCHRAEG = Math.atan(Math.SQRT1_2);
/** weicher Anfang und Auslauf der Wellen (m) */
const RAND = 8;
const weich = (x: number) => { const q = Math.max(0, Math.min(1, x / RAND)); return q * q * (3 - 2 * q); };

/** Länge der Wellengruppe (σ, m): 1,2 Querwellen – Annahme */
const gruppe = (fahrt: number) => (1.2 * 2 * Math.PI * fahrt * fahrt) / G;

/** Maße der Wellen am Rand des Keils, dort sind sie am höchsten */
export function keilWelle(fahrt: number) {
  const c = fahrt * Math.cos(SCHRAEG), k = G / (c * c);
  return { k, omega: k * c, laenge: (2 * Math.PI) / k, periode: (2 * Math.PI) / (k * c) };
}

const GLATT: WellenPunkt = { h: 0, vh: 0, vx: 0, vy: 0, ax: 0, ay: 0 };

/** An einer Mauer längs der x-Achse (y = mauerY) zurückgeworfen: wirkt wie ein zweites, gespiegeltes Schiff */
export function gespiegelt(s: SchiffsWelle, mauerY: number): SchiffsWelle { return { ...s, y: 2 * mauerY - s.y, kurs: -s.kurs, mauerY }; }

/** Wellen eines Schiffs: eine Gruppe, die mit dem Keil mitläuft. Höhe nimmt mit Abstand^(−1/3) ab (Havelock); die Länge der
 *  Gruppe (σ ≈ 1,2 Querwellen) ist eine Annahme. Nur die Randwellen, nicht das schwächere Muster im Innern des Keils. */
export function schiffsWellen(s: SchiffsWelle, t: number): WellenAn {
  const { k, omega } = keilWelle(s.fahrt);
  const c = Math.cos(s.kurs), n = Math.sin(s.kurs);
  const sigma = gruppe(s.fahrt);
  return (x, y, tiefe) => {
    if (y > (s.mauerY ?? Infinity)) return GLATT;
    const laengs = (x - s.x) * c + (y - s.y) * n, quer = -(x - s.x) * n + (y - s.y) * c;
    const d = Math.abs(quer), seite = quer < 0 ? -1 : 1;
    const hinter = s.fahrt * t - laengs - d / KEIL; // so weit (m) ist der Rand des Keils schon vorbei
    const e = hinter / sigma;
    if (Math.abs(e) > 4) return GLATT;
    // Hier laufen die Wellen, die das Schiff d·√2 weiter hinten gemacht hat (35,3° zum Kurs)
    const her = laengs - d * Math.SQRT2, aktiv = weich(her - (s.von ?? -Infinity)) * weich((s.bis ?? Infinity) - her);
    if (aktiv === 0) return GLATT;
    const a = aktiv * 0.5 * s.hoehe * Math.cbrt(20 / Math.max(5, d)) * Math.exp(-0.5 * e * e);
    const kl = Math.cos(SCHRAEG), kq = seite * Math.sin(SCHRAEG);
    const ph = k * (kl * laengs + kq * quer) - omega * t;
    return welle(a, k, omega, ph, kl * c - kq * n, kl * n + kq * c, tiefe);
  };
}

/** Ist die Wellengruppe des Schiffs (Lage jetzt) an diesem Ort durch? Ab 2,5 σ ist sie unter 5 % der Höhe */
export function vorbei(s: SchiffsWelle, x: number, y: number): boolean {
  const c = Math.cos(s.kurs), n = Math.sin(s.kurs);
  const laengs = (x - s.x) * c + (y - s.y) * n, quer = -(x - s.x) * n + (y - s.y) * c;
  return -laengs - Math.abs(quer) / KEIL > 2.5 * gruppe(s.fahrt);
}

/** Seegang, der von See her auf eine Mole mit Einfahrt läuft. Die Mole liegt längs der x-Achse. */
export interface Seegang {
  /** kennzeichnende Wellenhöhe Hs (m) draußen */
  hoehe: number;
  /** Laufrichtung (rad, 0 = Ost); muss nach Norden zeigen, auf die Mole zu */
  nach: number;
  /** Außen- und Innenkante der Mole (y), Einfahrt und Enden der Mole (x) */
  mole: { aussen: number; innen: number; einfahrt: [number, number]; enden: [number, number] };
}
export interface SeeWelle { k: number; omega: number; a: number; dx: number; dy: number; phase: number }

/** Vier Wellen statt eines Spektrums (Modell): Längen um 22 m (3,8 s) wie in kurzer Küstensee. Über Hs 1,2 m wachsen sie mit
 *  der Höhe, damit die See nicht steiler als 1:18 wird (Annahme; 2 m: 37 m, 4,8 s). Gedacht für 0,4 bis 2 m. Richtungen gestreut. Durch die
 *  Streuung läuft keine Welle genau längs des Boots – das bringt es zum Gieren. Summe der Energien ergibt Hs = 4·√(Σa²/2). */
const SEE_LAENGE = 22, SEE_STEIL_AB = 1.2;
const SEE_ANTEILE = [[1.25, 8, 0.8], [1, -12, 1], [0.8, 20, 0.75], [0.62, -25, 0.5]] as const;
export function seeWellen(s: Seegang): SeeWelle[] {
  const norm = (s.hoehe / 4) * Math.SQRT2 / Math.hypot(...SEE_ANTEILE.map(([, , a]) => a));
  return SEE_ANTEILE.map(([laenge, grad, a], i) => {
    const k = (2 * Math.PI) / (SEE_LAENGE * Math.max(1, s.hoehe / SEE_STEIL_AB) * laenge), r = s.nach + (grad * Math.PI) / 180;
    return { k, omega: Math.sqrt(G * k), a: a * norm, dx: Math.cos(r), dy: Math.sin(r), phase: i * 1.7 };
  });
}

/** Anteil der Wellenhöhe, der an einem Ort ankommt (0 … 1). Faustregel, keine Beugungsrechnung: Was die Welle durch die
 *  Einfahrt lässt, läuft geradeaus weiter; die Ränder werden mit dem Weg s dahinter weich, Breite √(λ·s/π) wie bei der
 *  Beugung an einer Kante. Rückwurf an den Steinmolen und am Kai ist nicht enthalten. Gleiche Formel im Shader (water.ts). */
export function molenSchutz(m: Seegang['mole'], w: SeeWelle, x: number, y: number): number {
  const weg = y - m.aussen;
  if (weg <= 0) return 1;
  const x0 = x - (w.dx / w.dy) * weg, b = SCHUTZ_RAND + Math.sqrt((2 * weg) / (w.k * w.dy));
  const durch = ([l, r]: [number, number]) => 0.5 * (Math.tanh((x0 - l) / b) - Math.tanh((x0 - r) / b));
  // im Hafen zählt nur die Einfahrt, außen neben den Molen alles, was nicht hinter der Mole liegt
  return x > m.enden[0] && x < m.enden[1] ? durch(m.einfahrt) : 1 - durch(m.enden);
}
/** Laufrichtung (° nach) des Seegangs zum Wind: Weht er von See auf die Mole zu, läuft die See mit (höchstens 35° schräg, sonst
 *  passt das Modell der Einfahrt nicht); bei anderem Wind ist es Dünung, schräg aus Süd */
export function seeNach(windFromDeg: number): number {
  const nach = ((windFromDeg + 180 + 180) % 360 + 360) % 360 - 180; // −180 … 180, 0 = nach Nord
  return Math.abs(nach) > 70 ? 20 : Math.max(-35, Math.min(35, nach));
}
/** weicher Rand (m) schon in der Einfahrt */
export const SCHUTZ_RAND = 3;

/** Seegang zur Zeit t (s) */
export function seegang(s: Seegang, t: number): WellenAn {
  const wellen = seeWellen(s);
  return (x, y, tiefe) => {
    const r = { h: 0, vh: 0, vx: 0, vy: 0, ax: 0, ay: 0 };
    for (const w of wellen) {
      const p = welle(w.a * molenSchutz(s.mole, w, x, y), w.k, w.omega, w.k * (w.dx * x + w.dy * y) - w.omega * t + w.phase, w.dx, w.dy, tiefe);
      r.h += p.h; r.vh += p.vh; r.vx += p.vx; r.vy += p.vy; r.ax += p.ax; r.ay += p.ay;
    }
    return r;
  };
}

/** Wellen überlagern (z. B. einlaufende und an der Kaimauer zurückgeworfene) */
export function ueberlagert(felder: WellenAn[]): WellenAn {
  return (x, y, tiefe) => {
    const r = { h: 0, vh: 0, vx: 0, vy: 0, ax: 0, ay: 0 };
    for (const f of felder) { const w = f(x, y, tiefe); r.h += w.h; r.vh += w.vh; r.vx += w.vx; r.vy += w.vy; r.ax += w.ax; r.ay += w.ay; }
    return r;
  };
}

function welle(a: number, k: number, omega: number, ph: number, ex: number, ey: number, tiefe: number): WellenPunkt {
  const co = Math.cos(ph), si = Math.sin(ph), ab = Math.exp(-k * tiefe);
  const v = a * omega * ab * co, b = a * omega * omega * ab * si;
  return { h: a * co, vh: a * omega * si, vx: v * ex, vy: v * ey, ax: b * ex, ay: b * ey };
}

/** Mittel der Wellen über den Rumpf: Wellen, die kürzer als das Boot sind, heben sich dabei weitgehend auf */
export interface RumpfWelle {
  /** Geschwindigkeit und Beschleunigung des Wassers (bootsfest) */
  u: number; v: number; au: number; av: number;
  /** Drehbeschleunigung, die das Wasser dem Rumpf aufzwingt (rad/s²) */
  ar: number;
  /** Höhe des Boots über Ruhelage und Neigungen (Bug hoch, Backbord hoch; rad), mit Änderungsraten */
  h: number; vh: number; laengs: number; vLaengs: number; quer: number; vQuer: number;
  /** Geschwindigkeit des Wassers am Ruder (bootsfest): Läuft es dort mit, wird das Ruder weich */
  uRuder: number; vRuder: number;
}

/** Heben und Neigen quasistatisch: Das Boot folgt der gemittelten Wasserfläche ohne eigenes Nachschwingen */
export function rumpfWelle(an: WellenAn, s: { x: number; y: number; psi: number }, lwl: number, breite: number, tiefe: number, ruderX?: number): RumpfWelle {
  const c = Math.cos(s.psi), n = Math.sin(s.psi);
  const r: RumpfWelle = { u: 0, v: 0, au: 0, av: 0, ar: 0, h: 0, vh: 0, laengs: 0, vLaengs: 0, quer: 0, vQuer: 0, uRuder: 0, vRuder: 0 };
  let xx = 0, yy = 0, N = 0;
  for (const fx of [-0.4, -0.2, 0, 0.2, 0.4]) for (const fy of [-0.25, 0.25]) {
    const bx = fx * lwl, by = fy * breite;
    const w = an(s.x + bx * c - by * n, s.y + bx * n + by * c, tiefe);
    const av = -w.ax * n + w.ay * c;
    r.u += w.vx * c + w.vy * n; r.v += -w.vx * n + w.vy * c;
    r.au += w.ax * c + w.ay * n; r.av += av; r.ar += bx * av;
    r.h += w.h; r.vh += w.vh;
    r.laengs += bx * w.h; r.vLaengs += bx * w.vh; r.quer += by * w.h; r.vQuer += by * w.vh;
    xx += bx * bx; yy += by * by; N++;
  }
  r.u /= N; r.v /= N; r.au /= N; r.av /= N; r.h /= N; r.vh /= N;
  r.ar /= xx; r.laengs /= xx; r.vLaengs /= xx; r.quer /= yy; r.vQuer /= yy;
  if (ruderX !== undefined) {
    const w = an(s.x + ruderX * c, s.y + ruderX * n, tiefe);
    r.uRuder = w.vx * c + w.vy * n; r.vRuder = -w.vx * n + w.vy * c;
  }
  return r;
}

/** Festwerte des Wellenkeils für den Wasser-Shader, damit Bild und Fahrmodell dieselben benutzen */
export const KEIL_FEST = { jeAbstand: 1 / KEIL, herkunft: Math.SQRT2, laengs: Math.cos(SCHRAEG), quer: Math.sin(SCHRAEG), rand: RAND };

/** Dieselben Wellen für den Wasser-Shader: je Schiff seine Lage jetzt und die festen Maße (siehe SCHWELL_GLSL in
 *  src/view/water.ts). Das Muster steht relativ zum Schiff still, darum braucht der Shader keine Zeit. */
export function schwellWerte(s: SchiffsWelle) {
  const { k } = keilWelle(s.fahrt);
  return { lage: [s.x, s.y, Math.cos(s.kurs), Math.sin(s.kurs)], mass: [k, gruppe(s.fahrt), 0.5 * s.hoehe], strecke: [s.von ?? -1e6, s.bis ?? 1e6, s.mauerY ?? 1e6] };
}

/** Derselbe Seegang für den Wasser-Shader (SEE_GLSL in src/view/water.ts): je Welle kx, ky, Höhe, Phase jetzt; dazu die Mole */
export function seeWerte(s: Seegang, t: number) {
  const { aussen, einfahrt, enden } = s.mole;
  return { wellen: seeWellen(s).map((w) => [w.k * w.dx, w.k * w.dy, w.a, (w.phase - w.omega * t) % (2 * Math.PI)]), mole: [aussen, ...einfahrt], enden: [...enden] };
}
