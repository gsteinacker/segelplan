// Aufprall als vorab gerechnete Bausteine (H13): Rumpf, Gegenüber, Rigg und Fender einzeln, in sound.ts je Stoß neu gemischt.
// Rechnet nur Zahlenfelder, ohne Web Audio und ohne DOM. Dazu das Schaben, wenn der Rumpf an einer Kante entlangrutscht.
// Kein Klirren (Wunsch vom 2026-12-28): Das Geschirr unter Deck ist weg, das Rigg pocht nur noch, im Laminat gibt es keine hellen Töne.
//
// Klang aus gedämpften Eigentönen. Woran man den Werkstoff erkennt, ist vor allem die Abklingzeit (Klatzky, Pai, Krotkov 2000): Kunststoff kurz, Holz kurz und
// dumpf, Metall lang. Hohe Töne klingen schneller ab als tiefe. Frequenzen und Zeiten sind nach diesem Muster geschätzt (Modell), nicht an Booten gemessen.

import type { BoatPreset } from '../model/types';
import { RATE, type Zufall } from './klangMotor';

export type Rumpfart = 'gfk' | 'holz' | 'metall';
export type Gegenart = 'stein' | 'holz' | 'boot' | 'boje';
type Feld = Float32Array<ArrayBuffer>;

/** Rumpf je Boot, wo Beschreibung oder Optik in boats.ts nicht GFK nahelegen: Avenir aus Aluminium, Schoner aus Holz (generisch), Klinker immer aus Holz */
export function rumpfVon(b: BoatPreset): Rumpfart {
  return b.id === 'avenir' ? 'metall' : b.id === 'schoner' || b.hull.optik?.rumpf === 'klinker' ? 'holz' : 'gfk';
}

const leer = (s: number): Feld => new Float32Array(Math.round(s * RATE));

/** einen gedämpften Ton ab t (s) dazulegen */
function ton(aus: Feld, t: number, f: number, tau: number, a: number, z: Zufall) {
  const i0 = Math.round(t * RATE), r = Math.exp(-1 / (tau * RATE)), w = (2 * Math.PI * f) / RATE, b1 = 2 * r * Math.cos(w), b2 = r * r, ph = 6.28 * z();
  let y1 = a * Math.sin(ph), y2 = (a / r) * Math.sin(ph - w); // Schwinger statt Sinus je Wert: rund zehnmal schneller
  const ende = Math.min(aus.length, i0 + Math.round(6 * tau * RATE));
  for (let i = i0; i < ende; i++) { aus[i] += y1 * Math.min(1, (i - i0) / 16); const y = b1 * y1 - b2 * y2; y2 = y1; y1 = y; }
}
/** gefiltertes Rauschen ab t (s): tief, hoch als Anteil je Schritt (0 … 1) */
function rauschen(aus: Feld, t: number, tau: number, a: number, tief: number, hoch: number, z: Zufall) {
  const i0 = Math.round(t * RATE), ende = Math.min(aus.length, i0 + Math.round(6 * tau * RATE)); let l = 0, h = 0;
  for (let i = i0; i < ende; i++) { l += tief * (2 * z() - 1 - l); h += hoch * (l - h); aus[i] += a * (l - h) * Math.exp(-(i - i0) / (tau * RATE)) * Math.min(1, (i - i0) / 20); }
}
/** Haften und Gleiten: Folge kleiner Rucke, deren Abstand sich ändert, angeregt durch Eigentöne – Ächzen (Holz), Quietschen (Fender) */
function rucke(aus: Feld, t: number, dauer: number, f: (q: number) => number, moden: [number, number, number][], a: number, z: Zufall) {
  for (let s = 0; s < dauer;) { const q = s / dauer; for (const [m, tau, g] of moden) ton(aus, t + s, m, tau, a * g * Math.sin(Math.PI * q) * (0.7 + 0.6 * z()), z); s += (1 + 0.16 * (z() - 0.5)) / f(q); }
}
/** Spitze auf 0,9 bringen, Ende ausblenden */
function fertig(aus: Feld): Feld {
  let m = 0; for (const v of aus) m = Math.max(m, Math.abs(v));
  const n = aus.length, k = Math.round(0.03 * RATE), g = 0.9 / (m || 1);
  for (let i = 0; i < n; i++) aus[i] *= g * Math.min(1, (n - i) / k);
  return aus;
}
const um = (f: number, z: Zufall) => f * (0.9 + 0.2 * z());

export function rumpfKlang(art: Rumpfart, z: Zufall = Math.random): Feld {
  const aus = leer(art === 'metall' ? 2.4 : 1.3);
  ton(aus, 0, um(48, z), 0.09, 1.3, z); // das ganze Schiff, dumpf
  if (art === 'gfk') {
    // Laminat bricht trocken und faserig: dumpfer Schlag auf die hohle Schale, ein Knacks, dann reißt es in schneller Folge weiter und knarzt nach. Alles unter rund 1,5 kHz und ohne Nachklang
    for (const [f, tau, a] of [[92, 0.06, 1], [158, 0.042, 0.85], [262, 0.026, 0.6], [410, 0.015, 0.4]]) ton(aus, 0, um(f, z), tau, a, z);
    rauschen(aus, 0, 0.016, 2.2, 0.3, 0.04, z);
    const knack = (t: number, a: number) => { rauschen(aus, t, 0.003 + 0.005 * z(), 2.6 * a, 0.34, 0.07, z); ton(aus, t, um(330 + 330 * z(), z), 0.006 + 0.004 * z(), 0.5 * a, z); };
    knack(0.018, 1); knack(0.03 + 0.012 * z(), 0.8);
    for (let i = 0, t = 0.05; i < 26 && t < 0.62; i++) { t += (0.006 + 0.02 * z()) * (1 + i / 9); knack(t, (0.2 + 0.6 * z() * z()) / (1 + 0.09 * i)); }
    rucke(aus, 0.12, 0.3 + 0.2 * z(), (q) => 95 - 50 * q + 20 * Math.sin(11 * q), [[240, 0.006, 1], [520, 0.004, 0.6]], 0.2, z);
  } else if (art === 'holz') {
    // Planken: weicher, tiefer Schlag, danach ächzt der Verband
    for (const [f, tau, a] of [[88, 0.06, 1], [142, 0.045, 0.9], [236, 0.032, 0.7], [388, 0.02, 0.4], [610, 0.012, 0.25]]) ton(aus, 0, um(f, z), tau, a, z);
    rauschen(aus, 0, 0.014, 0.8, 0.4, 0.06, z);
    const h = 0.85 + 0.3 * z();
    rucke(aus, 0.17, 0.5 + 0.25 * z(), (q) => h * (62 - 34 * q + 9 * Math.sin(9 * q)), [[310 * h, 0.011, 1], [690 * h, 0.006, 0.7], [1240 * h, 0.003, 0.4]], 0.3, z);
    if (z() > 0.4) rucke(aus, 0.85, 0.22, (q) => h * (38 + 30 * q), [[350 * h, 0.01, 1], [820 * h, 0.005, 0.6]], 0.17, z);
  } else {
    // Blech: unharmonische Plattentöne, tiefe lang, hohe kurz
    for (const [f, tau, a] of [[71, 0.5, 0.9], [118, 0.62, 0.8], [187, 0.55, 0.7], [263, 0.45, 0.6], [391, 0.36, 0.42], [547, 0.27, 0.34], [823, 0.18, 0.24], [1290, 0.1, 0.17], [2070, 0.055, 0.12]]) { const g = um(f, z); ton(aus, 0, g, tau, a, z); ton(aus, 0, g * 1.011, tau * 0.9, a * 0.5, z); }
    rauschen(aus, 0, 0.008, 1.3, 0.9, 0.2, z);
  }
  return fertig(aus);
}

export function gegenKlang(art: Gegenart, z: Zufall = Math.random): Feld {
  const aus = leer(art === 'stein' ? 0.95 : 0.8);
  if (art === 'stein') {
    // Kante trifft, dann mahlen Körner am Rumpf
    rauschen(aus, 0, 0.012, 2.4, 0.35, 0.06, z); ton(aus, 0, um(520, z), 0.008, 0.6, z);
    for (let i = 0; i < 95; i++) { const t = 0.02 + 0.75 * z() * z(), a = Math.exp(-t / 0.25) * (0.15 + 0.85 * z() * z()); rauschen(aus, t, 0.002 + 0.004 * z(), 1.9 * a, 0.32, 0.06, z); }
    rauschen(aus, 0.01, 0.17, 0.45, 0.35, 0.06, z);
  } else if (art === 'holz') {
    for (const [f, tau, a] of [[215, 0.03, 1], [405, 0.022, 0.8], [735, 0.012, 0.5], [1180, 0.007, 0.3]]) ton(aus, 0, um(f, z), tau, a, z);
    rauschen(aus, 0, 0.006, 0.8, 0.7, 0.15, z);
    for (let i = 0; i < 4; i++) { const t = 0.05 + 0.2 * z(); rauschen(aus, t, 0.003, 0.4 * z(), 0.9, 0.35, z); ton(aus, t, um(560, z), 0.01, 0.16, z); }
  } else if (art === 'boot') {
    // zweite hohle Schale, federt zurück und stößt noch einmal leiser an
    for (const [t, v] of [[0, 1], [0.19 + 0.08 * z(), 0.42]]) { for (const [f, tau, a] of [[132, 0.085, 1], [221, 0.06, 0.8], [352, 0.042, 0.5], [610, 0.022, 0.3]]) ton(aus, t, um(f, z), tau, a * v, z); rauschen(aus, t, 0.009, 1.1 * v, 0.7, 0.15, z); }
  } else for (const [f, tau, a] of [[178, 0.05, 1], [334, 0.035, 0.5], [520, 0.02, 0.25]]) ton(aus, 0, um(f, z), tau, a, z);
  return fertig(aus);
}

/** Der Mast schüttelt nach: dumpfes Pochen der Fallen, ohne helles Klingeln */
export function riggKlang(z: Zufall = Math.random): Feld {
  const aus = leer(2), h = 0.9 + 0.2 * z();
  for (let i = 0, t = 0.02; t < 1.35; i++) { const v = (0.45 + 0.55 * z()) * Math.exp(-t / 0.55); for (const [f, tau, a] of [[150, 0.05, 1], [290, 0.035, 0.7], [520, 0.018, 0.3]]) ton(aus, t, f * h, tau, a * v * (0.7 + 0.6 * z()), z); t += 0.05 + 0.13 * z() * (1 + i / 6); }
  for (const f of [83, 127, 211]) ton(aus, 0.01, um(f, z), 0.4, 0.22, z);
  return fertig(aus);
}

/** Fender zwischen Rumpf und Kante: Gummi haftet und rutscht, die Tonhöhe wandert */
export function fenderKlang(z: Zufall = Math.random): Feld {
  const aus = leer(1.15), h = 0.85 + 0.35 * z(), d = 0.55 + 0.35 * z(), ph = 6.28 * z();
  rucke(aus, 0.04, d, (q) => h * (255 + 95 * Math.sin(3.1 * q + ph) + 30 * Math.sin(17 * q)), [[640 * h, 0.005, 1], [1290 * h, 0.003, 0.55]], 0.4, z);
  rauschen(aus, 0, 0.16, 0.9, 0.12, 0.02, z); // Druck auf den Fender, dumpf
  return fertig(aus);
}

export type Schabart = 'stein' | 'holz' | 'boot';
/** Schaben, wenn der Rumpf an einer Kante entlangrutscht: nahtlose Schleife von 3 s, sound.ts regelt Tempo und Stärke. Stein: Körner kratzen dicht an dicht, dazu grollt die hohle Schale;
 *  Holz: weicheres Reiben mit Ächzen; Boot an Boot: Fender quietschen und reiben. Dichte und Klangfarbe geschätzt (Modell) */
export function schabKlang(art: Schabart, z: Zufall = Math.random): Feld {
  const s = 3, n = s * RATE, lang = leer(s + 0.5), p = 6.28 * z(), wogt = (t: number) => 0.62 + 0.25 * Math.sin((6.2832 * 2 * t) / s + p) + 0.13 * Math.sin((6.2832 * 7 * t) / s + 2 * p);
  const koerner = art === 'stein' ? 1500 : art === 'holz' ? 520 : 220, [tief, hoch] = art === 'stein' ? [0.42, 0.07] : art === 'holz' ? [0.22, 0.04] : [0.14, 0.03];
  for (let i = 0; i < koerner; i++) { const t = s * z(), v = z(); rauschen(lang, t, 0.002 + 0.006 * z(), (0.15 + 0.85 * v * v * v) * wogt(t), tief, hoch, z); }
  // große Brocken und Fugen: Die Schale antwortet
  for (let t = 0.05; t < s; t += 0.05 + 0.16 * z()) { const a = 0.35 * wogt(t) * (0.3 + 0.7 * z()); for (const [f, tau] of [[118, 0.03], [205, 0.02], [345, 0.012]]) ton(lang, t, um(f, z), tau, a, z); }
  if (art !== 'stein') for (let t = 0.2 * z(); t < s - 0.6; t += 0.7 + 0.5 * z()) { const h = 0.85 + 0.3 * z(), g = art === 'holz' ? 60 : 210; rucke(lang, t, 0.3 + 0.25 * z(), (q) => h * g * (1 + 0.3 * Math.sin(5 * q)), [[(art === 'holz' ? 300 : 560) * h, 0.007, 1], [(art === 'holz' ? 640 : 1050) * h, 0.004, 0.4]], 0.3, z); }
  const aus = leer(s); for (let i = 0; i < lang.length; i++) aus[i % n] += lang[i]; // was über das Ende klingt, vorn anfügen
  let q = 0; for (const v of aus) q += v * v; const g = 0.2 / Math.sqrt(q / n || 1);
  for (let i = 0; i < n; i++) aus[i] = Math.tanh(g * aus[i]);
  return aus;
}
