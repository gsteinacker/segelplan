// Skizzen auf dem Schmierzettel (Millimeterpapier) für das Szenario: Stromdreieck und Abdrift, Schritt für Schritt
// aufgebaut. Nordoben, eigener Maßstab (1 kn = 1 cm bzw. 5 mm) – so zeichnet man es auf einem Koppelblatt, wenn in der
// Karte kein Platz ist; übertragen wird nur die Richtung mit dem Kursdreieck.

import { s } from '../chart';
import { adiff, fmtCourse, norm } from '../course';

type P2 = [number, number];
// wie kn1 in fahrt.ts – hier nachgebildet, weil die Aufgaben (lessons.ts) die Skizzen nutzen und fahrt.ts lessons.ts importiert
const kn1 = (v: number) => v.toFixed(1).replace('.', ',');
const BLUE = '#1d4f86', RED = '#c0271d', GREEN = '#1f7a3a', INK = '#2a2a2a', FONT = 'Inter, system-ui, sans-serif';
const dir = (d: number): P2 => [Math.sin((d * Math.PI) / 180), -Math.cos((d * Math.PI) / 180)];
const add = (a: P2, b: P2, k = 1): P2 => [a[0] + b[0] * k, a[1] + b[1] * k];
const course = (a: P2, b: P2) => norm((Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180) / Math.PI);

export interface Skizze { svg: SVGSVGElement; steps: { text: string; show: SVGElement[] }[] }

/** Millimeterpapier mit Nordpfeil; Inhalt in mm */
function paper(x0: number, y0: number, w: number, h: number, northLeft = false): SVGSVGElement {
  const svg = s('svg', { viewBox: `${x0} ${y0} ${w} ${h}`, class: 'sz-paper' });
  const g = s('g', {});
  for (let x = Math.ceil(x0); x <= x0 + w; x++) g.append(s('line', { x1: x, x2: x, y1: y0, y2: y0 + h, stroke: '#e0a37a', 'stroke-width': x % 10 === 0 ? 0.25 : x % 5 === 0 ? 0.14 : 0.06 }));
  for (let y = Math.ceil(y0); y <= y0 + h; y++) g.append(s('line', { y1: y, y2: y, x1: x0, x2: x0 + w, stroke: '#e0a37a', 'stroke-width': y % 10 === 0 ? 0.25 : y % 5 === 0 ? 0.14 : 0.06 }));
  const nx = northLeft ? x0 + 6 : x0 + w - 6, ny = y0 + 4;
  svg.append(s('rect', { x: x0, y: y0, width: w, height: h, fill: '#fffdf6' }), g,
    s('path', { d: `M${nx} ${ny + 9}L${nx} ${ny}M${nx - 1.5} ${ny + 3}L${nx} ${ny}L${nx + 1.5} ${ny + 3}`, stroke: INK, 'stroke-width': 0.4, fill: 'none' }),
    s('text', { x: nx, y: ny + 12.5, 'font-size': 3, 'text-anchor': 'middle', fill: INK, 'font-family': FONT }, 'N'));
  return svg;
}
/** Strecke mit n Pfeilspitzen am Ende (1 KdW, 2 KüG, 3 Strom); inset: Spitzen so weit vor dem Ende (dort sitzt ein Punkt) */
function vec(a: P2, b: P2, colour: string, n: number, dash = false, inset = 0): SVGElement {
  const g = s('g', {});
  g.append(s('path', { d: `M${a.join(' ')}L${b.join(' ')}`, stroke: colour, 'stroke-width': 0.5, fill: 'none', ...(dash ? { 'stroke-dasharray': '2 1.2' } : {}) }));
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], q: P2 = [-u[1], u[0]];
  for (let i = 0; i < n; i++) {
    const m = add(b, u, -inset - i * 1.6);
    g.append(s('path', { d: `M${add(add(m, u, -1.4), q, 1).join(' ')}L${m.join(' ')}L${add(add(m, u, -1.4), q, -1).join(' ')}`, stroke: colour, 'stroke-width': 0.5, fill: 'none' }));
  }
  return g;
}
function label(p: P2, text: string, colour: string, anchor = 'start'): SVGElement {
  return s('text', { x: p[0], y: p[1], 'font-size': 3.2, 'font-weight': 600, fill: colour, stroke: '#fffdf6', 'stroke-width': 0.8, 'paint-order': 'stroke', 'text-anchor': anchor, 'font-family': FONT }, text);
}
function dot(p: P2, name: string): SVGElement[] { return [s('circle', { cx: p[0], cy: p[1], r: 0.8, fill: INK }), label(add(p, [-1.5, -1.5]), name, INK, 'end')]; }
function frame(pts: P2[]): [number, number, number, number] {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), m = 12;
  const x0 = Math.min(...xs) - m, y0 = Math.min(...ys) - m;
  return [x0, y0, Math.max(...xs) + m - x0, Math.max(...ys) + m - y0];
}

/** Stromdreieck für den gewünschten KüG: Strom (1 h) am Startpunkt, Zirkelschlag mit der Fahrt durchs Wasser auf die KüG-Linie */
export function stromSkizze(kueg: number, fdw: number, cur: { set: number; rate: number }): Skizze | null {
  const u = dir(kueg), c = dir(cur.set);
  const sx = c[0] * cur.rate, sy = c[1] * cur.rate, us = u[0] * sx + u[1] * sy, disc = us * us - (sx * sx + sy * sy) + fdw * fdw;
  if (disc < 0) return null;
  const t = us + Math.sqrt(disc);
  if (t <= 0) return null;
  const big = Math.max(fdw, t, cur.rate) > 9, k = big ? 5 : 10;   // mm je kn
  const A: P2 = [0, 0], S = add(A, c, cur.rate * k), Pp = add(A, u, t * k), far = add(A, u, Math.max(t * 1.25, t + 1.5) * k);
  const kdw = course(S, Pp);
  const [x0, y0, w, h] = frame([A, S, Pp, far]);
  // Nordpfeil in die obere Ecke, in die die KüG-Linie nicht läuft
  const svg = paper(x0, y0, Math.max(w, 70), Math.max(h, 60), far[0] > x0 + Math.max(w, 70) / 2);
  const step1 = [vec(A, far, GREEN, 2, true), label(add(far, u, 2), `KüG ${fmtCourse(kueg)}`, GREEN), ...dot(A, 'A')];
  const step2 = [vec(A, S, BLUE, 3), label(add(S, [2, 3]), `Strom ${fmtCourse(cur.set)}, ${kn1(cur.rate)} kn`, BLUE)];
  const r = fdw * k, a0 = Math.atan2(Pp[1] - S[1], Pp[0] - S[0]);
  const arc = (da: number) => add(S, [Math.cos(a0 + da), Math.sin(a0 + da)], r);
  const step3 = [s('path', { d: `M${arc(-0.25).join(' ')}A${r} ${r} 0 0 1 ${arc(0.25).join(' ')}`, stroke: INK, 'stroke-width': 0.35, fill: 'none' }), ...dot(Pp, 'B')];
  const mid = add(S, [(Pp[0] - S[0]) / 2, (Pp[1] - S[1]) / 2]);
  // KdW auf der Seite der Stromspitze beschriften, FüG auf der anderen Seite der KüG-Linie
  const nrm: P2 = [-u[1], u[0]], sgn = Math.sign(S[0] * nrm[0] + S[1] * nrm[1]) || 1;
  const step4 = [vec(S, Pp, RED, 1, false, 1.4), label(add(mid, nrm, sgn * 4), `KdW ${fmtCourse(kdw)}`, RED, 'middle'), label(add(add(A, u, t * k * 0.5), nrm, -sgn * 5), `FüG ${kn1(t)} kn`, GREEN, 'middle')];
  const steps = [
    { text: `1. Startpunkt A, von dort die KüG-Linie ${fmtCourse(kueg)} zeichnen – lang genug, zwei Pfeilspitzen.`, show: step1 },
    { text: `2. Am Startpunkt den Strom für eine Stunde antragen: ${fmtCourse(cur.set)}, ${kn1(cur.rate)} kn = ${kn1(cur.rate * k / 10)} cm (drei Pfeilspitzen).`, show: step2 },
    { text: `3. Zirkel auf die Fahrt durchs Wasser spreizen (${kn1(fdw)} kn = ${kn1(fdw * k / 10)} cm), in die Stromspitze stechen und auf die KüG-Linie schlagen: Punkt B.`, show: step3 },
    { text: `4. Die Linie von der Stromspitze nach B ist der Kurs durchs Wasser: KdW ${fmtCourse(kdw)} (eine Pfeilspitze) – mit dem Kursdreieck ablesen. A bis B ist die Fahrt über Grund: ${kn1(t)} kn.`, show: step4 },
  ];
  for (const st of steps) for (const e of st.show) svg.append(e);
  svg.append(label([x0 + 3, y0 + Math.max(h, 60) - 3], `Maßstab 1 kn = ${k === 10 ? '1 cm' : '5 mm'}`, INK));
  return { svg, steps };
}

/** Stromdreieck vorwärts: KdW und FdW bekannt, Strom am Ende antragen → KüG und FüG */
export function stromSkizzeVor(kdw: number, fdw: number, cur: { set: number; rate: number }): Skizze {
  const u = dir(kdw), c = dir(cur.set);
  const big = Math.max(fdw, cur.rate) > 9, k = big ? 5 : 10;
  const A: P2 = [0, 0], W = add(A, u, fdw * k), G = add(W, c, cur.rate * k);
  const kueg = course(A, G), fueg = Math.hypot(G[0] - A[0], G[1] - A[1]) / k;
  const [x0, y0, w, h] = frame([A, W, G]);
  const svg = paper(x0, y0, Math.max(w, 70), Math.max(h, 60), G[0] > x0 + Math.max(w, 70) / 2);
  const gu = dir(kueg), nrm: P2 = [-u[1], u[0]], sgn = Math.sign((G[0] - W[0]) * nrm[0] + (G[1] - W[1]) * nrm[1]) || 1;
  const step1 = [vec(A, W, RED, 1), label(add(add(A, u, fdw * k * 0.5), nrm, -sgn * 4), `KdW ${fmtCourse(kdw)}, ${kn1(fdw)} kn`, RED, 'middle'), ...dot(A, 'A')];
  const step2 = [vec(W, G, BLUE, 3), label(add(G, c, 3), `Strom ${fmtCourse(cur.set)}, ${kn1(cur.rate)} kn`, BLUE)];
  const step3 = [vec(A, G, GREEN, 2), label(add(add(A, gu, fueg * k * 0.5), nrm, sgn * 5), `KüG ${fmtCourse(kueg)}, FüG ${kn1(fueg)} kn`, GREEN, 'middle')];
  const steps = [
    { text: `1. Von A den Kurs durchs Wasser zeichnen: KdW ${fmtCourse(kdw)}, Länge = Fahrt durchs Wasser in einer Stunde (${kn1(fdw)} kn = ${kn1(fdw * k / 10)} cm), eine Pfeilspitze.`, show: step1 },
    { text: `2. An dessen Ende den Strom für eine Stunde antragen: wohin er setzt, ${fmtCourse(cur.set)}, ${kn1(cur.rate)} kn = ${kn1(cur.rate * k / 10)} cm (drei Pfeilspitzen).`, show: step2 },
    { text: `3. Von A zur Stromspitze: das ist der Kurs über Grund, KüG ${fmtCourse(kueg)} (zwei Pfeilspitzen); seine Länge ist die Fahrt über Grund, FüG ${kn1(fueg)} kn.`, show: step3 },
  ];
  for (const st of steps) for (const e of st.show) svg.append(e);
  svg.append(label([x0 + 3, y0 + Math.max(h, 60) - 3], `Maßstab 1 kn = ${k === 10 ? '1 cm' : '5 mm'}`, INK));
  return { svg, steps };
}

/** Abdrift: Der Wind schiebt das Boot nach Lee; um den KdW zu fahren, steuert man um BW nach Luv vor (rwK = KdW − BW) */
export function abdriftSkizze(kdw: number, windFrom: number, bw: number): Skizze {
  const A: P2 = [0, 0], L = 45, rwk = norm(kdw - bw);
  // kleine Winkel sieht man nicht: zur Deutlichkeit mindestens 12° zeichnen
  const big = bw !== 0 && Math.abs(bw) < 12, drawn = norm(kdw - Math.sign(bw) * Math.max(Math.abs(bw), 12));
  const K = add(A, dir(kdw), L), R = add(A, dir(bw === 0 ? kdw : drawn), L), W0 = add(A, dir(windFrom), 32), W1 = add(A, dir(windFrom), 9);
  const side = (deg: number, sgn: number): P2 => dir(deg + sgn * 90);
  const away = Math.sign(adiff(kdw, drawn)) || 1;   // Seite des KdW gegenüber dem rwK
  const lk = add(add(K, dir(kdw), 3), side(kdw, away), 3), lr = add(add(R, dir(drawn), 3), side(drawn, -away), 3), lw = add(W0, dir(windFrom), 4);
  const [x0, y0, w, h] = frame([A, K, R, W0, lk, lr, lw, add(lw, [26, 0]), add(lw, [-26, 0])]);
  const svg = paper(x0, y0, Math.max(w, 70), Math.max(h, 60));
  const rel = adiff(windFrom, rwk), sideTxt = rel < 0 ? 'Backbord' : 'Steuerbord';
  const anchor = (p: P2) => (p[0] < -3 ? 'end' : p[0] > 3 ? 'start' : 'middle');
  const step1 = [vec(A, K, RED, 1), label(lk, `KdW ${fmtCourse(kdw)}`, RED, anchor(lk)), ...dot(A, 'A')];
  const wd = dir(windFrom), wq: P2 = [-wd[1], wd[0]];
  const step2 = [s('path', { d: `M${W0.join(' ')}L${W1.join(' ')}`, stroke: BLUE, 'stroke-width': 0.7 }),
    s('path', { d: `M${W1.join(' ')}L${add(add(W1, wd, 3), wq, 1.4).join(' ')}L${add(add(W1, wd, 3), wq, -1.4).join(' ')}Z`, fill: BLUE }),
    label(lw, `Wind aus ${fmtCourse(windFrom)}`, BLUE, anchor(lw))];
  const r = 14, a0 = add(A, dir(kdw), r), a1 = add(A, dir(drawn), r);
  const step3 = bw === 0 ? [label(add(A, [3, 6]), 'keine Abdrift', INK)] : [vec(A, R, INK, 0, true), label(lr, `rwK ${fmtCourse(rwk)}`, INK, anchor(lr)),
    s('path', { d: `M${a0.join(' ')}A${r} ${r} 0 0 ${adiff(drawn, kdw) > 0 ? 1 : 0} ${a1.join(' ')}`, stroke: INK, 'stroke-width': 0.3, fill: 'none' }),
    label(add(A, dir((kdw + adiff(drawn, kdw) / 2 + 360) % 360), r + 4), `BW ${bw > 0 ? '+' : '−'}${Math.abs(bw)}°`, INK, 'middle'),
    ...(big ? [label([x0 + 3, y0 + Math.max(h, 60) - 3], 'Winkel zur Deutlichkeit vergrößert', INK)] : [])];
  const steps = [
    { text: `1. Den Kurs durchs Wasser zeichnen, den du fahren willst: KdW ${fmtCourse(kdw)}.`, show: step1 },
    { text: `2. Woher kommt der Wind? Aus ${fmtCourse(windFrom)} – er fällt etwa ${Math.round(Math.abs(rel))}° von ${sideTxt} ein.`, show: step2 },
    { text: bw === 0 ? '3. Wind von achtern: keine Abdrift, rwK = KdW.' : `3. Der Wind schiebt nach ${sideTxt === 'Backbord' ? 'Steuerbord' : 'Backbord'}. Damit das Boot auf dem KdW bleibt, steuert man um ${Math.abs(bw)}° in den Wind: BW ${bw > 0 ? '+' : '−'}${Math.abs(bw)}° (Wind von ${sideTxt} ${sideTxt === 'Backbord' ? '+' : '−'}), rwK = KdW − BW = ${fmtCourse(rwk)}.`, show: step3 },
  ];
  for (const st of steps) for (const e of st.show) svg.append(e);
  return { svg, steps };
}
