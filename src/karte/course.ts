// Kursbeschickung: Rechenregeln, Missweisung, Ablenkungstabelle des Übungsboots, Eingaben lesen.
// Schema (Ost +, West −):  MgK + Abl = mwK;  mwK + Mw = rwK;  rwK + BW = KdW  (Strom folgt später: KdW + BS = KüG)

import type { ChartMeta } from './chart';

export const norm = (a: number) => ((a % 360) + 360) % 360;
/** a − b, auf −180…180 gebracht */
export const adiff = (a: number, b: number) => ((((a - b) % 360) + 540) % 360) - 180;
export const fmtCourse = (a: number) => `${String(Math.round(norm(a)) % 360).padStart(3, '0')}°`;
export const fmtSigned = (v: number) => (v === 0 ? '0°' : `${v > 0 ? '+' : '−'}${Math.abs(v)}°`);
export const fmtEW = (v: number) => (v === 0 ? '0°' : `${Math.abs(v)}° ${v > 0 ? 'E' : 'W'}`);
export const fmtNm = (v: number) => `${v.toFixed(1).replace('.', ',')} sm`;
export const fmtTime = (min: number) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

// ── Missweisung ───────────────────────────────────────────────────────
/** Missweisung für ein Jahr, unbereinigt (Grad, Ost +) */
export const variationIn = (meta: ChartMeta, year: number) => meta.variation + meta.annualChange * (year - meta.variationYear);
/** auf ganze Grad gerundet, wie man mit ihr rechnet */
export const mwFor = (meta: ChartMeta, year: number) => Math.round(variationIn(meta, year));

// ── Ablenkung des Übungsboots ───────────────────────────────────────────
// glatte Kurve wie bei einem gut kompensierten Kompass (höchstens etwa ±4,5°), in 15°-Schritten tabelliert
export const DEV_STEP = 15;
/** wahre Ablenkung (die Tabelle ist auf ganze Grad gerundet) */
export const devCurve = (mgk: number) => { const r = (mgk * Math.PI) / 180; return 0.5 + 3 * Math.sin(r) + 1.2 * Math.cos(r) - 0.8 * Math.sin(2 * r); };
export const DEVIATION: { mgk: number; abl: number }[] = Array.from({ length: 360 / DEV_STEP }, (_, i) => {
  const abl = Math.round(devCurve(i * DEV_STEP));
  return { mgk: i * DEV_STEP, abl: abl === 0 ? 0 : abl };
});
const entry = (i: number) => DEVIATION[((i % DEVIATION.length) + DEVIATION.length) % DEVIATION.length];
/** Tabellenwert zum nächstgelegenen Kurs */
export const ablAt = (mgk: number) => entry(Math.round(norm(mgk) / DEV_STEP)).abl;
/** zulässige Werte: nächster Eintrag; liegt der Kurs fast mittig zwischen zwei Einträgen, beide */
export function ablSet(mgk: number): number[] {
  const f = norm(mgk) / DEV_STEP, lo = Math.floor(f), frac = f - lo;
  if (frac > 0.36 && frac < 0.64) return [...new Set([entry(lo).abl, entry(lo + 1).abl])];
  return [ablAt(mgk)];
}
/** vom mwK zum MgK: Ablenkung zunächst beim mwK nehmen, dann beim errechneten MgK nachsehen */
export function mgkFromMwk(mwk: number): { mgk: number; abl: number } {
  let mgk = mwk, abl = 0;
  for (let i = 0; i < 3; i++) { abl = ablAt(mgk); mgk = norm(mwk - abl); }
  return { mgk, abl };
}

// ── Abdrift ────────────────────────────────────────────────────────────
/** Wind von Backbord schiebt nach Steuerbord: BW positiv. windFrom und heading in Grad rechtweisend */
export const bwFor = (windFrom: number, heading: number, leeway: number) => (adiff(windFrom, heading) < 0 ? leeway : -leeway);
export const windSide = (windFrom: number, heading: number) => (adiff(windFrom, heading) < 0 ? 'Backbord' : 'Steuerbord');
const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const POINTS_DE: Record<string, string> = { N: 'Nord', NE: 'Nordost', E: 'Ost', SE: 'Südost', S: 'Süd', SW: 'Südwest', W: 'West', NW: 'Nordwest' };
export const windName = (deg: number) => { const p = POINTS[Math.round(norm(deg) / 22.5) % 16]; return POINTS_DE[p] ? `${p} (${POINTS_DE[p]})` : p; };

// ── Eingaben lesen ─────────────────────────────────────────────────────
export function parseCourse(s: string): number | null {
  const m = s.trim().match(/^(\d{1,3})(?:[.,](\d+))?\s*°?$/);
  if (!m) return null;
  const v = parseFloat(`${m[1]}.${m[2] ?? 0}`);
  return v > 360 ? null : norm(v);
}
export interface Signed { v: number; noSign: boolean }
/** „+4“, „−4“, „4 E“, „4°W“, „4 O“; ohne Vorzeichen: noSign */
export function parseSigned(s: string): Signed | null {
  const m = s.trim().replace('−', '-').match(/^([+-]?)\s*(\d+(?:[.,]\d+)?)\s*°?\s*([EeOoWw]?)$/);
  if (!m) return null;
  const n = parseFloat(m[2].replace(',', '.'));
  const letter = m[3].toUpperCase(), sign = m[1];
  if (sign && letter && (sign === '-') !== (letter === 'W')) return null;
  const neg = sign === '-' || letter === 'W';
  return { v: neg ? -n : n, noSign: !sign && !letter && n !== 0 };
}
export function parseNm(s: string): number | null {
  const m = s.trim().replace(/\s*(sm|nm|M)$/i, '').replace(',', '.').match(/^\d+(?:\.\d+)?$/);
  return m ? parseFloat(m[0]) : null;
}
/** „14:35“, „1435“, „14.35“ → Minuten */
export function parseTime(s: string): number | null {
  const m = s.trim().replace(/\s*uhr$/i, '').match(/^(\d{1,2})[:.h]?(\d{2})$/);
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  return h < 24 && mi < 60 ? h * 60 + mi : null;
}

// ── Strom ──────────────────────────────────────────────────────────────
/** Strom: setzt nach `set` (Grad rechtweisend) mit `rate` kn */
export interface Current { set: number; rate: number }
const vec = (deg: number, len: number): [number, number] => [Math.sin((deg * Math.PI) / 180) * len, Math.cos((deg * Math.PI) / 180) * len];
const dirOf = (v: [number, number]) => norm((Math.atan2(v[0], v[1]) * 180) / Math.PI);
/** Stromdreieck vorwärts: KdW und FdW plus Strom → KüG und FüG */
export function overGround(kdw: number, fdw: number, c: Current): { kueg: number; fueg: number } {
  const w = vec(kdw, fdw), s = vec(c.set, c.rate), g: [number, number] = [w[0] + s[0], w[1] + s[1]];
  return { kueg: dirOf(g), fueg: Math.hypot(...g) };
}
/** Vorhalten: gewünschter KüG → KdW und FüG; null, wenn der Strom zu stark ist */
export function holdAgainst(kueg: number, fdw: number, c: Current): { kdw: number; fueg: number } | null {
  const r = (x: number) => (x * Math.PI) / 180;
  const sinA = (-c.rate * Math.sin(r(c.set - kueg))) / fdw;
  if (Math.abs(sinA) >= 1) return null;
  const a = Math.asin(sinA);
  const fueg = fdw * Math.cos(a) + c.rate * Math.cos(r(c.set - kueg));
  return fueg > 0 ? { kdw: norm(kueg + (a * 180) / Math.PI), fueg } : null;
}
export function parseKn(s: string): number | null {
  const m = s.trim().replace(/\s*(kn|kt|knoten)$/i, '').replace(',', '.').match(/^\d+(?:\.\d+)?$/);
  return m ? parseFloat(m[0]) : null;
}
export const fmtKn = (v: number) => `${v.toFixed(1).replace('.', ',')} kn`;
