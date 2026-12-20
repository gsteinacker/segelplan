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
}

/** Heben und Neigen quasistatisch: Das Boot folgt der gemittelten Wasserfläche ohne eigenes Nachschwingen */
export function rumpfWelle(an: WellenAn, s: { x: number; y: number; psi: number }, lwl: number, breite: number, tiefe: number): RumpfWelle {
  const c = Math.cos(s.psi), n = Math.sin(s.psi);
  const r: RumpfWelle = { u: 0, v: 0, au: 0, av: 0, ar: 0, h: 0, vh: 0, laengs: 0, vLaengs: 0, quer: 0, vQuer: 0 };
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
