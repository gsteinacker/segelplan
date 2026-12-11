// Pilotage nach RYA Day Skipper: Leitlinien (Deckpeilung, Leitmarke voraus oder achteraus), Abbiegepeilungen und
// Gefahrenpeilungen (engl. clearing lines). Der Navigator plant sie in der Karte, der Steuermann hält die Leitlinie
// und biegt bei der geplanten Peilung ab. Reine Rechnungen ohne DOM; die Oberfläche steckt im Szenario.

import { rhumb, type Mark, type Projection } from '../chart';
import { adiff, norm, parseCourse } from '../course';
import { markName, peilName } from '../lessons';
import type { V } from '../fahrt';

export interface PilotMark { m: Mark; p: V; name: string }
/** Eingaben je Strecke: Leitmarke (Index in den Marken, −1 keine), ihre Peilung, Abbiegemarke und Abbiegepeilung */
export interface PilotLeg { mark: number; rwp: string; ab: number; abRwp: string }
/** Gefahrenpeilung: Peilung zur Marke nicht mehr als (max) bzw. nicht weniger als (min) rwp */
export interface Clearing { mark: number; side: 'max' | 'min'; rwp: string }
export interface Gefahr { p: V; name: string }

const brg = (P: Projection, a: V, b: V) => rhumb(P, a[0], a[1], b[0], b[1]).course;
const nm = (P: Projection, a: V, b: V) => rhumb(P, a[0], a[1], b[0], b[1]).nm;

/** benannte Objekte (Tonnen, Baken, Feuer, Landmarken) bis 4 sm neben der Route */
export function pilotMarks(P: Projection, marks: Mark[], route: V[]): PilotMark[] {
  const out: PilotMark[] = [];
  for (const m of marks) {
    const name = peilName(m) ?? markName(m)?.split(' auf ')[0];
    if (!name) continue;
    const p: V = [P.x(m.lon), P.y(m.lat)];
    if (route.some((q) => nm(P, p, q) <= 4)) out.push({ m, p, name });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

/** Gefahren neben der Route: flache Stellen (Kartentiefe unter need) 0,15–0,5 sm quer ab, höchstens zwei, weit auseinander */
export function findGefahren(P: Projection, depth: (q: V) => number, route: V[], need: number, named: PilotMark[]): Gefahr[] {
  const cands: { p: V; d: number; along: number }[] = [];
  let along = 0;
  for (let i = 0; i + 1 < route.length; i++) {
    const a = route[i], b = route[i + 1], len = nm(P, a, b), c = brg(P, a, b), mm = P.mmPerNm(a[1]);
    for (let s = 0; s < len; s += 0.2) {
      const q: V = [a[0] + ((b[0] - a[0]) * s) / len, a[1] + ((b[1] - a[1]) * s) / len];
      for (const side of [-90, 90]) for (const off of [0.15, 0.25, 0.35, 0.5]) {
        const r = ((c + side) * Math.PI) / 180, x: V = [q[0] + Math.sin(r) * off * mm, q[1] - Math.cos(r) * off * mm];
        if (depth(x) < need) { cands.push({ p: x, d: off, along: along + s }); break; }
      }
    }
    along += len;
  }
  // die nächsten zuerst, mindestens 1,5 sm auseinander und nicht am Start oder Ziel (dort ist die Hafeneinfahrt)
  const total = along, out: Gefahr[] = [];
  for (const c of cands.filter((x) => x.along > 0.6 && x.along < total - 0.6).sort((a, b) => a.d - b.d)) {
    if (out.length >= 2) break;
    if (out.some((g) => nm(P, g.p, c.p) < 1.5)) continue;
    const near = named.filter((n) => nm(P, n.p, c.p) < 0.15 && /Fels|Wrack|Untiefe|Gefahr/i.test(n.name))[0];
    out.push({ p: c.p, name: near ? near.name : `Flach ${String.fromCharCode(65 + out.length)}` });
  }
  return out;
}

/** erfüllt eine Peilung die Gefahrenpeilung? */
export function clear(b: number, c: { side: 'max' | 'min'; rwp: number }): boolean {
  const d = adiff(b, c.rwp);
  return c.side === 'max' ? d <= 0.5 : d >= -0.5;
}

/** Punkte entlang der geplanten Strecke, alle 0,1 sm */
export function samples(P: Projection, wps: V[]): V[] {
  const out: V[] = [];
  for (let i = 0; i + 1 < wps.length; i++) {
    const a = wps[i], b = wps[i + 1], n = Math.max(1, Math.ceil(nm(P, a, b) / 0.1));
    for (let k = 0; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}

export interface PilotCheck { leg: string[][]; global: string[] }
/** Plan prüfen (Übungsmodus): Leitlinie passt zur Strecke, Abbiegepeilung zum Wegpunkt, Gefahren gedeckt, Strecke frei */
export function checkPilot(P: Projection, wps: V[], legs: PilotLeg[], marks: PilotMark[], clearing: Clearing[], gefahren: Gefahr[]): PilotCheck {
  const leg = legs.map((L, i) => {
    const bad: string[] = [], a = wps[i], b = wps[i + 1], c = brg(P, a, b), last = i === legs.length - 1;
    const M = marks[L.mark];
    if (!M) bad.push('Leitmarke fehlt');
    else {
      const toM = brg(P, a, M.p), back = Math.abs(adiff(toM, c + 180)) < Math.abs(adiff(toM, c));
      const rwp = parseCourse(L.rwp);
      if (Math.abs(adiff(back ? toM + 180 : toM, c)) > 3) bad.push(`Leitmarke liegt nicht in Verlängerung der Strecke (${back ? 'achteraus' : 'voraus'} ${Math.round(Math.abs(adiff(back ? toM + 180 : toM, c)))}° daneben)`);
      if (!back && nm(P, a, M.p) < nm(P, a, b) - 0.05) bad.push('Leitmarke liegt vor dem Wegpunkt – das Boot käme vorher an ihr an');
      if (rwp === null) bad.push('Peilung zur Leitmarke fehlt');
      else if (Math.abs(adiff(rwp, toM)) > 2) bad.push(`Peilung zur Leitmarke ${Math.round(toM) % 360}° statt ${Math.round(rwp)}°`);
    }
    if (!last) {
      const A = marks[L.ab], ab = parseCourse(L.abRwp);
      if (!A) bad.push('Abbiegemarke fehlt');
      else if (ab === null) bad.push('Abbiegepeilung fehlt');
      else {
        const want = brg(P, b, A.p);
        if (Math.abs(adiff(ab, want)) > 3) bad.push(`Abbiegepeilung am Wegpunkt ${Math.round(want) % 360}° statt ${Math.round(ab)}°`);
        const cut = Math.abs(adiff(want, c)); if (Math.min(cut, 180 - cut) < 30) bad.push('Abbiegemarke schneidet die Strecke zu spitz – besser eine Marke querab');
      }
    }
    return bad;
  });
  const global: string[] = [];
  const pts = samples(P, wps);
  const cs = clearing.map((c) => ({ c, M: marks[c.mark], rwp: parseCourse(c.rwp) }));
  cs.forEach(({ M, rwp, c }, k) => {
    if (!M || rwp === null) { global.push(`Gefahrenpeilung ${k + 1}: Marke oder Peilung fehlt`); return; }
    const bad = pts.find((q) => !clear(brg(P, q, M.p), { side: c.side, rwp }));
    if (bad) global.push(`Gefahrenpeilung ${k + 1} (${M.name} ${c.side === 'max' ? 'nicht mehr als' : 'nicht weniger als'} ${String(Math.round(rwp)).padStart(3, '0')}°): die geplante Strecke selbst verletzt sie`);
  });
  for (const g of gefahren) {
    const ok = cs.some(({ M, rwp, c }) => M && rwp !== null && !clear(brg(P, g.p, M.p), { side: c.side, rwp }));
    if (!ok) global.push(`${g.name}: keine Gefahrenpeilung hält dich davon frei`);
  }
  return { leg, global };
}

export const legBack = (P: Projection, a: V, b: V, M: PilotMark) => Math.abs(adiff(brg(P, a, M.p), brg(P, a, b) + 180)) < Math.abs(adiff(brg(P, a, M.p), brg(P, a, b)));
export { brg as pilotBrg, nm as pilotNm, norm };

/** Ein gültiger Plan für Beispiel und Vorführung entlang der Route der Wegsuche: Wegpunkte auf der Route, jede
 *  Strecke frei von Flachs und mit einer Leitmarke in Verlängerung (voraus oder achteraus), je Wegpunkt eine
 *  Abbiegemarke querab. null, wenn keiner gefunden wird. */
export function autoPlan(P: Projection, marks: PilotMark[], route: V[], frei: (a: V, b: V) => boolean, dbg?: string[]): { wps: V[]; legs: PilotLeg[] } | null {
  const fmt = (b: number) => String(Math.round(norm(b)) % 360).padStart(3, '0');
  const ok = marks.map((m, k) => ({ m, k })).filter((x) => x.m.name);
  const abFor = (wp: V, c: number) => {
    let best = -1, sc = 1e9;
    for (const { m, k } of ok) { const d = nm(P, wp, m.p), x = Math.abs(adiff(brg(P, wp, m.p), c)), cut = Math.min(x, 180 - x); if (d < 0.2 || d > 3 || cut < 45) continue; const v = Math.abs(cut - 90) / 30 + d; if (v < sc) { sc = v; best = k; } }
    return best;
  };
  /** Leitmarke für die Strecke a → b: höchstens 2,5° neben der Verlängerung (voraus) bzw. der Gegenrichtung (achteraus) */
  const leit = (a: V, b: V): number => {
    const c = brg(P, a, b), L = nm(P, a, b);
    let best = -1, bd = 1e9;
    for (const { m, k } of ok) {
      const t = brg(P, a, m.p), d = nm(P, a, m.p);
      const fwd = Math.abs(adiff(t, c)) <= 2.5 && d > L + 0.1 && d < L + 6, back = Math.abs(adiff(t, c + 180)) <= 2.5 && d > 0.1 && d < 5;
      if ((fwd || back) && d < bd) { bd = d; best = k; }
    }
    return best;
  };
  // Kandidaten für Wegpunkte: Punkte der Route alle 0,1 sm und je 0,1 sm seitlich daneben (mehr Linien zu Marken)
  const base = samples(P, route).filter((q, k, a) => k === 0 || nm(P, a[k - 1], q) > 0.01);
  const pts: V[] = [], idx: number[] = [];
  base.forEach((q, k) => {
    const nx = base[Math.min(base.length - 1, k + 1)], pv = base[Math.max(0, k - 1)], c = brg(P, pv, nx), mm = P.mmPerNm(q[1]);
    for (const o of k === 0 || k === base.length - 1 ? [0] : [-0.1, 0, 0.1]) {
      const r = ((c + 90) * Math.PI) / 180, p: V = [q[0] + Math.sin(r) * o * mm, q[1] - Math.cos(r) * o * mm];
      if (o && !frei(q, p)) continue;
      pts.push(p); idx.push(k);
    }
  });
  // Suche vom Ziel her: welche Punkte erreichen das Ziel? Je Punkt die weiteste Strecke nach vorn
  const n = pts.length, next: ({ j: number; leg: PilotLeg } | null)[] = new Array(n).fill(null), reach = new Array(n).fill(false);
  reach[n - 1] = true;
  for (let i = n - 2; i >= 0; i--) {
    for (let j = n - 1; j > i; j--) {
      if (!reach[j] || idx[j] <= idx[i]) continue;
      const d = nm(P, pts[i], pts[j]);
      if (d < 0.25 || d > 6 || !frei(pts[i], pts[j])) continue;
      const lm = leit(pts[i], pts[j]);
      if (lm < 0) continue;
      const last = j === n - 1, ab = last ? -1 : abFor(pts[j], brg(P, pts[i], pts[j]));
      if (!last && ab < 0) continue;
      next[i] = { j, leg: { mark: lm, rwp: fmt(brg(P, pts[i], marks[lm].p)), ab, abRwp: ab >= 0 ? fmt(brg(P, pts[j], marks[ab].p)) : '' } };
      reach[i] = true; break;
    }
  }
  if (!reach[0]) { dbg?.push(`kein Plan: erreichbar ab ${idx[reach.findIndex(Boolean)]} von ${base.length}`); return null; }
  const wps: V[] = [pts[0]], legs: PilotLeg[] = [];
  for (let i = 0; i < n - 1;) { const x = next[i]!; legs.push(x.leg); wps.push(pts[x.j]); i = x.j; }
  return { wps, legs };
}

/** Gefahrenpeilung für eine Untiefe, die die geplante Strecke frei lässt (für Beispiel und Vorführung) */
export function autoClearing(P: Projection, marks: PilotMark[], wps: V[], g: Gefahr): Clearing | null {
  const pts = samples(P, wps);
  let best = null as { c: Clearing; m: number } | null;
  marks.forEach((M, k) => {
    if (!M.name) return;
    const d = nm(P, g.p, M.p);
    if (d < 0.3 || d > 5) return;
    const sg = brg(P, g.p, M.p), rel = pts.map((q) => adiff(brg(P, q, M.p), sg));
    const lo = Math.max(...rel), hi = Math.min(...rel);
    // alle Punkte der Strecke auf einer Seite, mit Abstand zur Grenze
    if (lo < -2) { const c: Clearing = { mark: k, side: 'max', rwp: String(Math.round(norm(sg + lo / 2)) % 360).padStart(3, '0') }; if (!best || -lo > best.m) best = { c, m: -lo }; }
    else if (hi > 2) { const c: Clearing = { mark: k, side: 'min', rwp: String(Math.round(norm(sg + hi / 2)) % 360).padStart(3, '0') }; if (!best || hi > best.m) best = { c, m: hi }; }
  });
  return best?.c ?? null;
}
