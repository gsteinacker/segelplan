import type { BoatPreset, PropType } from '../model/types';

export const RHO_W = 1025;
export const NU_W = 1.19e-6;
export const G = 9.81;

/** Hydrodynamischer Druckpunkt von Kiel+Rumpf: liegt vor der geometrischen Lateralflächen-Mitte
 *  (Druckpunkt eines Flügels bei ~25 % Tiefe, Munk-Moment des Rumpfes). Designer nennen den Abstand „Vorlauf“. */
export function hydroCenterX(b: BoatPreset): number {
  return b.hull.loa / 2 - b.hull.clrFromBow * b.hull.loa + 0.08 * b.hull.lwl;
}

export interface HydroModel {
  xClrGeom: number;
  vol: number;
  tc: number;           // Tiefgang Kanu-Körper
  sw: number;           // benetzte Fläche gesamt
  swCanoe: number;
  keelArea: number;     // Lateralfläche (Kiel + Rumpfanteil)
  span: number;         // wirksame Tiefe
  ar: number;           // effektive Streckung (mit Spiegelung an der Oberfläche)
  clAlpha: number;      // 1/rad
  e: number;            // Oswald-Faktor
  rudderArea: number;
  rudderClAlpha: number;
  rudderSpan: number;
  xClr: number;
  xRudder: number;
  ballastY: number;
  kg: number; kb: number; bm: number; gm: number;
  slenderness: number;
  hullSpeed: number;    // m/s (Fn ≈ 0.4)
  keelLabel: string;
}

const KEEL = {
  langkiel: { fin: 0.55, hull: 0.3, e: 0.7, bal: 0.5, label: 'Langkiel' },
  kurzkiel: { fin: 0.25, hull: 0.18, e: 0.8, bal: 0.55, label: 'Kurzkiel mit Skeg' },
  flossenkiel: { fin: 0.17, hull: 0.1, e: 0.86, bal: 0.62, label: 'Flossenkiel' },
  bulbkiel: { fin: 0.13, hull: 0.1, e: 0.9, bal: 0.85, label: 'Bulbkiel' },
  flach: { fin: 0.3, hull: 0.15, e: 0.7, bal: 0.5, label: 'Flacher Kiel (Motorboot)' },
} as const;

function clAlphaLowAR(ar: number): number {
  return (2 * Math.PI * ar) / (2 + Math.sqrt(ar * ar + 4));
}

export function buildHydro(b: BoatPreset): HydroModel {
  const h = b.hull;
  const vol = h.displacement / RHO_W;
  const k = KEEL[h.keel];
  const tc = Math.min(h.draft * 0.6, (0.85 * vol) / (0.42 * h.lwl * h.bwl));
  const fin = Math.max(0.1, h.draft - tc);
  const keelOnly = (h.kielSehne ?? k.fin * h.lwl) * fin;
  const keelArea = keelOnly + k.hull * h.lwl * tc;
  const span = h.draft;
  const ar = (2 * span * span) / Math.max(keelOnly, 0.5 * keelArea);
  const cm = 0.7;
  const swCanoe = (1.97 + 0.171 * (h.bwl / tc)) * Math.pow(0.65 / cm, 1 / 3) * Math.sqrt(vol * h.lwl);
  // Doppelruder (Faustregel): zwei kürzere Blätter mit zusammen etwa 20 % mehr Fläche; rudderSpan ist die gleichwertige Spannweite eines
  // einzelnen Blatts (√2 · Blattlänge), damit Streckung und induzierter Widerstand für beide zusammen stimmen
  const rudderArea = 0.045 * h.lwl * h.draft * (h.keel === 'langkiel' ? 0.8 : h.doppelruder ? 1.2 : 1);
  const rudderSpan = (h.keel === 'langkiel' ? 0.8 : h.doppelruder ? Math.SQRT2 * 0.65 : 0.85) * h.draft;
  const rudderAr = (2 * rudderSpan * rudderSpan) / rudderArea;
  const sw = swCanoe + 2.04 * keelOnly + 2.04 * rudderArea;
  const xClrGeom = h.loa / 2 - h.clrFromBow * h.loa;
  const xClr = hydroCenterX(b);
  const sternOverhang = h.heckUeberhang ?? (h.loa - h.lwl) * 0.4;
  const xRudder = h.loa / 2 - (h.loa - sternOverhang - 0.15);

  // Stabilität
  const ballastY = -(tc + k.bal * fin);
  const restY = 0.1 + 0.35 * h.freeboard;
  const kg = (h.ballast * ballastY + (h.displacement - h.ballast) * restY) / h.displacement;
  const kb = -0.38 * tc;
  const it = 0.045 * h.lwl * Math.pow(h.bwl, 3);
  const bm = it / vol;
  const gm = kb + bm - kg;
  return {
    vol, tc, sw, swCanoe, keelArea, span, ar, clAlpha: clAlphaLowAR(ar), e: k.e,
    rudderArea, rudderClAlpha: clAlphaLowAR(rudderAr), rudderSpan, xClr, xClrGeom, xRudder, ballastY,
    kg, kb, bm, gm, slenderness: h.lwl / Math.cbrt(vol),
    hullSpeed: 0.4 * Math.sqrt(G * h.lwl), keelLabel: h.kielSehne ? (h.keel === 'kurzkiel' ? 'Langer Flossenkiel mit Skeg' : 'Gemäßigter Langkiel, freies Ruder') : k.label,
  };
}

// Restwiderstand Rr/(Δ·g) über der Froude-Zahl, typischer Verdrängerrumpf (Schlankheit 5)
const FN = [0, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.7, 0.8];
const RR = [0, 0.0002, 0.0005, 0.0012, 0.0025, 0.005, 0.0105, 0.023, 0.043, 0.064, 0.079, 0.087, 0.095, 0.1];

function interp(xs: number[], ys: number[], x: number): number {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) {
    if (x <= xs[i]) {
      const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
      return ys[i - 1] + t * (ys[i] - ys[i - 1]);
    }
  }
  return ys[ys.length - 1] + (x - xs[xs.length - 1]) * 0.02;
}

/**
 * Propellerwiderstand beim Segeln – MODELL. Wirksame Widerstandsfläche (Cd·A) als Anteil der
 * Propellerkreisfläche, abgestimmt auf veröffentlichte Schleppversuche bei 6 kn (≈ 38-cm-Propeller):
 * fest 3-flügelig blockiert ≈ 220 N, fest 2-flügelig ≈ 130 N, Drehflügel ≈ 25 N, Falt ≈ 15 N.
 * Drehflügel mit 4 Flügeln: keine veröffentlichten Werte – geschätzt ≈ 30 % über dem 3-Flügler.
 * Im Ausschnitt eines Langkiels ist ein fester Propeller teilweise abgeschirmt.
 */
const PROP_CDA: Record<PropType, number> = { ohne: 0, falt: 0.027, drehfluegel: 0.045, drehfluegel4: 0.058, fest2: 0.235, fest3: 0.4 };
export function propDiameter(h: BoatPreset['hull']): number {
  return h.propDiameter ?? Math.max(0.28, Math.min(0.5, 0.035 * h.lwl + 0.06));
}
function propDragArea(h: BoatPreset['hull']): number {
  const type = h.prop ?? 'ohne';
  const d = propDiameter(h);
  const fixed = type === 'fest2' || type === 'fest3';
  return PROP_CDA[type] * ((Math.PI * d * d) / 4) * (fixed && h.keel === 'langkiel' ? 0.65 : 1);
}

export interface Resistance {
  rf: number; rr: number; ri: number; rh: number; rRudder: number; rProp: number; total: number;
  leeway: number;  // Grad
  helm: number;    // Ruderlage in Grad, + = Luvruder (luvgierig)
  fn: number;
}

/**
 * Rumpf unter Krängung – MODELL nach Keuning & Verwerft, „A new Method for the Prediction of the Side Force on
 * Keel and Rudder of a Sailing Yacht based on the Results of the Delft Systematic Yacht Hull Series“,
 * 19. Chesapeake Sailing Yacht Symposium 2009:
 * - cHeel = 1 − 0,382·φ: Kiel und Ruder verlieren mit der Krängung an Auftrieb (Nähe zur Oberfläche).
 * - β₀ = (0,405 · Bwl/Tc · φ)² in Grad (φ im Bogenmaß; an Abb. 4 nachgeprüft): Der krängende, asymmetrische
 *   Rumpf braucht diesen Driftwinkel, bevor Querkraft entsteht – breite, flache Rümpfe deutlich mehr.
 * - Giermoment nach Luv durch die Krängung: Zuwachs gegenüber aufrecht in den DSYHS-Messungen (Abb. 9/10,
 *   volle Größe, Lwl ≈ 10 m) bei schmalem und breitem Rumpf ähnlich, ΔM/(q·Lwl) ≈ 0,15·φ m²; auf andere
 *   Längen mit Lwl³ übertragen.
 */
export function heelHull(b: BoatPreset, hm: HydroModel, heel: number): { cHeel: number; beta0: number; yawCoef: number } {
  const ph = (Math.max(0, heel) * Math.PI) / 180;
  return {
    cHeel: Math.max(0.5, 1 - 0.382 * ph),
    beta0: (0.405 * (b.hull.bwl / hm.tc) * ph) ** 2,
    yawCoef: 0.0015 * ph * b.hull.lwl ** 3,
  };
}

export function resistance(b: BoatPreset, hm: HydroModel, V: number, side: number, heel: number, yawMoment: number): Resistance {
  const h = b.hull;
  const v = Math.max(V, 0.05);
  const q = 0.5 * RHO_W * v * v;
  const re = (v * 0.7 * h.lwl) / NU_W;
  const cf = 0.075 / Math.pow(Math.log10(re) - 2, 2);
  const ph = (heel * Math.PI) / 180;
  const hh = heelHull(b, hm, heel);
  // positiv = leegierig (wie aero.yawMoment); der krängende Rumpf dreht nach Luv
  const yaw = yawMoment - hh.yawCoef * q;
  const rf = q * hm.sw * cf * 1.08;
  const fn = v / Math.sqrt(G * h.lwl);
  const slFactor = Math.pow(5 / hm.slenderness, 2.2);
  const rr = interp(FN, RR, fn) * slFactor * h.displacement * G;
  const rh = (rf + rr) * 0.25 * Math.sin(ph) * Math.sin(ph);
  const spanEff = hm.span * 0.9 * Math.cos(ph);
  // Der Kiel kann höchstens CLmax·q·A Seitenkraft aufbauen – der Rest wird zur Drift (Abtreiben).
  const sideMax = q * hm.keelArea * 1.1;
  const sideEff = Math.min(side, sideMax);
  const ri = (sideEff * sideEff) / (2 * Math.PI * q * spanEff * spanEff * hm.e);
  const leeway = ((side / (q * hm.keelArea * hm.clAlpha * hh.cHeel)) * 180) / Math.PI + hh.beta0;
  const lever = Math.max(0.5, hm.xClr - hm.xRudder);
  const lrMax = q * hm.rudderArea * 1.2 * hh.cHeel;
  const lr = Math.max(-lrMax, Math.min(lrMax, -yaw / lever)); // benötigte Ruderkraft
  const helmRad = -yaw / lever / (q * hm.rudderArea * hm.rudderClAlpha * hh.cHeel);
  const rRudder = (lr * lr) / (2 * Math.PI * q * hm.rudderSpan * hm.rudderSpan * 0.85);
  const rProp = q * propDragArea(h);
  return {
    rf, rr, ri, rh, rRudder, rProp, total: rf + rr + ri + rh + rRudder + rProp,
    leeway: Math.min(25, leeway), helm: Math.max(-40, Math.min(40, (helmRad * 180) / Math.PI)), fn,
  };
}

/** Aufrichtendes Moment (N·m) bei Krängung heel (Grad), inkl. Crew auf der Kante. */
export function rightingMoment(b: BoatPreset, hm: HydroModel, heel: number, crew: number): number {
  const ph = (heel * Math.PI) / 180;
  const f = heel / 90;
  const gz = hm.gm * Math.sin(ph) * (1 - 0.55 * f * f);
  return b.hull.displacement * G * gz + crew * G * (b.hull.beam / 2 - 0.15) * Math.cos(ph);
}
