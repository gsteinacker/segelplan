import * as THREE from 'three';
import type { Schiff } from '../hafen/harbor';

// Weitere Schiffsformen für src/view/schiffe.ts: Feuerschiff, Schlepper, Plattbodenschiff, Katamaranfähre. Nach Fotos (Wikimedia Commons, gesehen 2026-12-28)
// vereinfacht; Quellen der Maße in docs/data.md, Abschnitt „Schiffe“, alles Übrige geschätzt. x nach vorn, y hoch, z nach Steuerbord; Ursprung in der Mitte auf dem Wasser.

export type V = [number, number, number];
/** Werkzeug eines Schiffs; alles landet eingefärbt im gemeinsamen Netz */
export interface Bau {
  s: Schiff;
  dazu(g: THREE.BufferGeometry, hex: string): void;
  kasten(l: number, h: number, b: number, x: number, y: number, hex: string, z?: number): void;
  rohr(a: V, b: V, r0: number, r1: number, hex: string): void;
  seil(a: V, b: V): void;
  rumpf(breite: (t: number) => number, bord: (t: number) => number, gaenge: [number, number, string][], deck: string): void;
}
const WEISS = '#f0eee6', GLAS = '#22303a', ROT = '#7a2a26';
const FLAGGEN = { DK: null, DE: ['#1c1c1e', '#c8202f', '#e8b91e'], NL: ['#b3202c', '#f4f2ec', '#23418c'], HR: ['#c8202f', '#f4f2ec', '#23418c'] } as const;

/** Flagge am Heck: drei Streifen, Dänemark mit Kreuz */
export function heckflagge({ s, kasten, rohr }: Bau, x: number, y: number, stock = '#a87a45') {
  const f = FLAGGEN[s.flagge ?? 'DK']; rohr([x, y - 0.2, 0], [x - 0.7, y + 3.2, 0], 0.05, 0.04, stock);
  if (f) f.forEach((hex, i) => kasten(1.7, 0.37, 0.04, x - 1.45, y + 2.64 - i * 0.37, hex));
  else { kasten(1.7, 1.1, 0.04, x - 1.45, y + 1.9, '#c8202f'); kasten(0.2, 1.12, 0.06, x - 1.15, y + 1.89, '#f4f2ec'); kasten(1.72, 0.2, 0.06, x - 1.45, y + 2.35, '#f4f2ec'); }
}

/** Kasten von x0 bis x1, der sich in Breite (b0, b1) und Höhe verjüngt; vorn reicht er von y2 bis y3 */
function keil(b: Bau, x0: number, x1: number, y0: number, y1: number, b0: number, b1: number, hex: string, z = 0, y3 = y1, y2 = y0) {
  const g = new THREE.BoxGeometry(1, 1, 1), p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const vorn = p.getX(i) > 0, oben = p.getY(i) > 0; p.setXYZ(i, vorn ? x1 : x0, vorn ? (oben ? y3 : y2) : oben ? y1 : y0, z + p.getZ(i) * (vorn ? b1 : b0)); }
  g.computeVertexNormals(); b.dazu(g, hex);
}
const trommel = (b: Bau, x: number, y: number, h: number, r0: number, r1: number, hex: string, n = 12) => b.dazu(new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, 0), hex);
/** Wanten eines Pfahlmasts */
const wanten = (b: Bau, x: number, y: number, z: number, top: V, d = [-1.6, 0.2]) => { for (const s of [1, -1]) for (const q of d) b.seil([x + q, y, s * z], top); };

/** Buchstaben aus Rechtecken (5 Zeilen zu 3 Punkten), beidseits am Rumpf */
const ZEICHEN: Record<string, string> = { '1': '010110010010111', E: '111100111100111', L: '100100100100111', B: '110101110101110', '3': '111001111001111', ' ': '' };
function schrift(b: Bau, text: string, y: number, h: number, z: number) {
  const p = h / 5, w = p * 4.2, x0 = (text.length * w) / 2;
  for (const s of [1, -1]) [...text].forEach((c, i) => { for (let r = 0; r < 5; r++) for (const m of ZEICHEN[c].slice(r * 3, r * 3 + 3).matchAll(/1+/g)) {
    const l = m[0].length * p, u = i * w + (m.index + m[0].length / 2) * p - x0; b.kasten(l, p * 1.02, 0.3, s * u, y + (4 - r) * p, WEISS, s * z); // von beiden Seiten lesbar
  } });
}

/** Feuerschiff. Ohne `masten`: LV 13 von Trinity House (1952) mit Laternenturm mittschiffs. `masten: 3`: Elbe 3 (1909), drei weiße Masten, Laterne am mittleren */
export function feuerschiff(b: Bau) {
  const { s, kasten, rohr, seil, rumpf, dazu } = b, L = s.l, B = s.b, rot = s.farbe, creme = '#e6dcb8', dunkel = '#2b2f31', schein = '#f3dfae';
  const elbe = s.masten === 3, bord = (t: number) => 2.6 + 6 * Math.max(0, t - 0.45) ** 2 + 2.4 * Math.max(0, 0.35 - t) ** 2;
  rumpf((t) => Math.min(1, 0.6 + t * 2) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.6) / 0.4) ** 2.1)), bord, elbe ? [[0, 0.2, '#4a1916'], [0.2, 0.9, rot], [0.9, 1, WEISS]] : [[0, 0.2, '#4a1916'], [0.2, 1, rot]], '#8d6f4c');
  const D = 2.15, runde = (x: number, y: number, z: number) => { for (const q of [1, -1]) dazu(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 8).rotateX(Math.PI / 2).translate(x, y, q * z), GLAS); };
  if (elbe) {
    schrift(b, s.schriftzug ?? 'ELBE 3', 0.95, 1.25, B * 0.485);
    keil(b, L * 0.3, L * 0.47, D + 0.5, D + 2.1, B * 0.8, B * 0.22, WEISS, 0, D + 2.5, D + 1);
    kasten(L * 0.14, 2.1, B * 0.5, -L * 0.03, D, WEISS); kasten(L * 0.15, 0.12, B * 0.56, -L * 0.03, D + 2.1, '#b9b4a6'); for (let i = 0; i < 3; i++) runde(L * (-0.07 + i * 0.04), D + 1.4, B * 0.25);
    kasten(L * 0.1, 1.9, B * 0.42, -L * 0.3, D, WEISS); kasten(2.2, 1.6, B * 0.3, L * 0.15, D, WEISS);
    const top: V[] = [];
    for (const [x, h] of [[0.27, 17], [-0.005, 19.5], [-0.27, 16.5]]) { const k: V = [L * x - 0.5, D + h, 0]; top.push(k); rohr([L * x, D, 0], k, 0.26, 0.09, WEISS); wanten(b, L * x, bord(0.5 + x) - 0.1, B * 0.45, [L * x - 0.35, D + h * 0.72, 0], [-1.7, -0.6, 0.6]); }
    // Laterne am Großmast: Korb, Gehäuse mit Linsen, Dach
    const xl = -L * 0.005 - 0.3; trommel(b, xl, D + 10.6, 0.15, 1.05, 1.05, dunkel); trommel(b, xl, D + 10.75, 1.5, 0.75, 0.75, schein, 10); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; kasten(0.12, 1.5, 0.12, xl + 0.78 * Math.cos(a), D + 10.75, dunkel, 0.78 * Math.sin(a)); }
    trommel(b, xl, D + 12.25, 0.6, 0.9, 0.2, dunkel); rohr([L * 0.27 - 0.3, D + 11.5, -3], [L * 0.27 - 0.3, D + 11.5, 3], 0.09, 0.09, WEISS);
    for (const z of [1, -1]) { keil(b, -L * 0.19, -L * 0.11, D + 1.9, D + 2.8, 1.2, 0.9, WEISS, z * B * 0.36); for (const x of [-0.185, -0.115]) kasten(0.12, 2.6, 0.12, L * x, D, WEISS, z * B * 0.42); }
    seil(top[0], [L * 0.49, bord(1), 0]); seil(top[0], top[1]); seil(top[1], top[2]); seil(top[2], [-L * 0.49, bord(0), 0]);
    heckflagge(b, -L * 0.48, bord(0) - 0.2, WEISS); return;
  }
  // Vorschiff: heute Gastraum unter hellem, gewölbtem Dach mit Fensterband
  const x0 = L * 0.13, x1 = L * 0.41, b0 = B * 0.86, b1 = B * 0.5, y0 = D + 0.2, y1 = D + 1.7, y2 = D + 2.45;
  keil(b, x0, x1, y0, y1, b0, b1, creme, 0, y2, y0 + 0.8);
  for (const z of [1, -1]) for (let i = 0; i < 7; i++) { const q = (i + 0.6) / 7.4, w = (b0 + (b1 - b0) * q) / 2, g = new THREE.BoxGeometry(1.2, 0.62, 0.1).rotateY(z * Math.atan2((b0 - b1) / 2, x1 - x0)).translate(x0 + (x1 - x0) * q, y0 + 1.05 + q * 0.78, z * (w + 0.02)); dazu(g, GLAS); }
  { const g = new THREE.CylinderGeometry(1, 1, 1, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), p = g.getAttribute('position') as THREE.BufferAttribute; // liegender Halbzylinder, Wölbung nach oben
    for (let i = 0; i < p.count; i++) { const q = p.getX(i) + 0.5, r = (b0 + (b1 - b0) * q) / 2 + 0.12; p.setXYZ(i, x0 - 0.2 + (x1 - x0 + 0.4) * q, y1 + (y2 - y1) * q + Math.abs(p.getY(i)) * 0.75, p.getZ(i) * r); }
    g.computeVertexNormals(); dazu(g, '#d8cda6'); }
  // Deckshaus mittschiffs, rot mit hellem Band und Bullaugen, dahinter das niedrige Achterhaus
  kasten(L * 0.27, 2.3, B * 0.84, -L * 0.01, D, rot); kasten(L * 0.275, 0.55, B * 0.86, -L * 0.01, D + 2.3, creme); kasten(L * 0.27, 0.12, B * 0.84, -L * 0.01, D + 2.85, '#a89f86'); for (let i = 0; i < 6; i++) runde(L * (-0.12 + i * 0.043), D + 1.5, B * 0.42);
  kasten(L * 0.23, 2, B * 0.62, -L * 0.28, D, creme); for (const z of [1, -1]) for (let i = 0; i < 5; i++) kasten(1.2, 0.75, 0.08, L * (-0.365 + i * 0.042), D + 0.85, GLAS, z * B * 0.31); kasten(L * 0.245, 0.14, B * 0.7, -L * 0.28, D + 2, rot);
  // Laternenturm: vier Beine um den Schacht, Umgang, Laterne unter der Kuppel
  const T = D + 2.95, xt = -L * 0.02, f = '#c03a30';
  for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) rohr([xt + i * 1.7, T, j * 1.7], [xt + i * 0.85, T + 4.4, j * 0.85], 0.13, 0.11, f);
  for (const [y, r] of [[1.4, 1.42], [2.8, 1.15]]) for (const z of [1, -1]) { rohr([xt - r, T + y, z * r], [xt + r, T + y, z * r], 0.07, 0.07, f); rohr([xt + z * r, T + y, -r], [xt + z * r, T + y, r], 0.07, 0.07, f); }
  trommel(b, xt, T, 4.4, 0.62, 0.62, f, 8); trommel(b, xt, T + 4.3, 0.18, 1.75, 1.75, f); trommel(b, xt, T + 4.45, 1.5, 1.2, 1.2, f); trommel(b, xt, T + 5.95, 1.5, 1.05, 1.05, schein);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; kasten(0.1, 1.5, 0.1, xt + 1.08 * Math.cos(a), T + 5.95, f, 1.08 * Math.sin(a)); }
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, c = ((i + 1) / 10) * Math.PI * 2; for (const y of [0.6, 1.1]) seil([xt + 1.7 * Math.cos(a), T + 4.45 + y, 1.7 * Math.sin(a)], [xt + 1.7 * Math.cos(c), T + 4.45 + y, 1.7 * Math.sin(c)]); }
  trommel(b, xt, T + 7.45, 0.85, 1.3, 0.35, f); trommel(b, xt, T + 8.3, 0.4, 0.3, 0.2, f, 8); rohr([xt, T + 8.6, 0], [xt, T + 13, 0], 0.09, 0.04, f);
  const m: V = [L * 0.36 - 0.5, D + 17, 0]; rohr([L * 0.36, D + 1.5, 0], m, 0.24, 0.12, rot); wanten(b, L * 0.36, bord(0.86), B * 0.3, [m[0], m[1] - 1.5, 0]);
  seil(m, [L * 0.49, bord(1), 0]); seil(m, [xt, T + 12.8, 0]); seil([xt, T + 12.8, 0], [-L * 0.48, bord(0) + 1, 0]);
}

/** Schlepper, Walfänger und Eisbrecher: hoher Bug, niedriges Achterdeck, Brücke vor dem Schornstein */
export function schlepper(b: Bau) {
  const { s, kasten, rohr, seil, rumpf } = b, L = s.l, B = s.b, k = Math.min(1.25, Math.max(0.5, L / 45)), haus = s.aufbau ?? WEISS, mast = s.mast ?? '#c9a052', gross = L > 25;
  const bord = (t: number) => k * (1.9 + (s.harpune ? 5 : 2.7) * Math.max(0, t - 0.3) ** 1.7 + 1.6 * Math.max(0, 0.3 - t) ** 2);
  rumpf((t) => Math.min(1, 0.62 + t * 2.2) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.58) / 0.42) ** 2.1)), bord, [[0, 0.24, ROT], [0.24, 0.94, s.farbe], [0.94, 1, WEISS]], '#7d6a52');
  const D = bord(0.45) * 0.84, U = (l: number, h: number, br: number, x: number, y: number, hex: string) => { kasten(l, h, B * br, x, y, hex); kasten(l + 0.5 * k, 0.12, B * br + 0.5 * k, x, y + h, '#8b8a80'); };
  // Deckshaus, darauf Karten- und Steuerhaus mit Fenstern
  U(L * 0.34, 2.2 * k, 0.62, -L * 0.02, D, haus); for (const z of [1, -1]) for (let i = 0; i < 6; i++) kasten(0.5 * k, 0.5 * k, 0.08, L * (-0.15 + i * 0.052), D + 1.1 * k, GLAS, z * B * 0.31);
  const xb = L * 0.1, y1 = D + 2.3 * k; U(L * 0.12, 2.1 * k, 0.52, xb, y1, WEISS); kasten(L * 0.121, 0.8 * k, B * 0.525, xb, y1 + 0.95 * k, GLAS);
  for (const z of [1, -1]) for (let i = 0; i < 4; i++) kasten(0.2 * k, 0.85 * k, 0.1, xb + L * (-0.05 + i * 0.033), y1 + 0.92 * k, WEISS, z * B * 0.264);
  if (gross) { U(L * 0.065, 1.9 * k, 0.4, xb + L * 0.01, y1 + 2.2 * k, WEISS); kasten(L * 0.066, 0.7 * k, B * 0.405, xb + L * 0.01, y1 + 3 * k, GLAS); }
  // Schornstein, leicht geneigt, mit schwarzem Kopf und Zeichen
  const xs = -L * 0.055, r = Math.min(1.35 * k, B * 0.17), hs = 6.4 * k, F = D + 2.2 * k;
  rohr([xs, F, 0], [xs - 0.35 * k, F + hs, 0], r, r * 0.97, s.schlot ?? '#1c1f22'); rohr([xs - 0.3 * k, F + hs * 0.86, 0], [xs - 0.36 * k, F + hs + 0.06, 0], r * 1.04, r * 1.04, '#15181a');
  if (s.marke) for (const z of [1, -1]) kasten(1.15 * k, 1.5 * k, 0.12, xs - 0.2 * k, F + hs * 0.46, s.marke, z * r * 0.98);
  if (gross) for (const z of [1, -1]) { const x = -L * 0.12, y = F + 0.7 * k; keil(b, x - 2.4 * k, x + 2.4 * k, y, y + 0.9 * k, 1.1 * k, 0.7 * k, s.aufbau ? '#d9793a' : WEISS, z * B * 0.33); for (const q of [-1.6, 1.6]) kasten(0.1, 2.2 * k, 0.1, x + q * k, F, WEISS, z * B * 0.37); }
  // Masten, Ankerspill, Schlepphaken
  const t1: V = [L * 0.2 - 0.4 * k, D + 15.5 * k, 0], t2: V = [-L * 0.2 - 0.4 * k, D + 11.5 * k, 0];
  rohr([L * 0.2, D, 0], t1, 0.22 * k, 0.08 * k, mast); wanten(b, L * 0.2, bord(0.7), B * 0.42, [t1[0], D + 11 * k, 0], [-1.8 * k, -0.6 * k, 0.6 * k]);
  rohr([t1[0] + 0.15, D + 11 * k, -1.8 * k], [t1[0] + 0.15, D + 11 * k, 1.8 * k], 0.07 * k, 0.07 * k, mast);
  if (gross) { rohr([-L * 0.2, D * 0.9, 0], t2, 0.18 * k, 0.07 * k, mast); wanten(b, -L * 0.2, bord(0.3), B * 0.44, [t2[0], D + 8.5 * k, 0]); seil(t1, t2); seil(t2, [-L * 0.49, bord(0), 0]); rohr([-L * 0.2 - 0.3, D + 1.6, 0], [-L * 0.36, D + 4 * k, 0], 0.1 * k, 0.08 * k, mast); }
  seil(t1, [L * 0.49, bord(1), 0]); kasten(1.6 * k, 0.9 * k, B * 0.3, L * 0.33, bord(0.83) * 0.84, '#3a3f41'); kasten(1.2 * k, 1 * k, 0.8 * k, -L * 0.24, bord(0.26) * 0.84, '#3a3f41');
  for (const z of [1, -1]) for (const y of [0.55, 1.05]) seil([-L * 0.2, F + y * k, z * B * 0.33], [L * 0.04, F + y * k, z * B * 0.33]);
  if (s.harpune) { // Laufsteg von der Brücke zur Kanone auf dem Bug, Krähennest
    const xk = L * 0.445, yk = bord(0.95) + 0.5; trommel(b, xk, yk, 0.18, 1.5, 1.7, WEISS, 10); trommel(b, xk, yk - 1.4, 1.4, 0.7, 0.9, WEISS, 8); rohr([xk, yk, 0], [xk, yk + 1.1, 0], 0.22, 0.16, '#3a3f41'); rohr([xk - 0.8, yk + 1.1, 0], [xk + 1.4, yk + 1.45, 0], 0.15, 0.1, '#3a3f41');
    const a: V = [xb + L * 0.06, y1 + 0.1, 0], c: V = [xk - 1.4, yk + 0.1, 0]; keil(b, a[0], c[0], a[1] - 0.12, a[1], 0.9, 0.9, '#8b8a80', 0, c[1], c[1] - 0.12); for (const z of [0.45, -0.45]) seil([a[0], a[1] + 1, z], [c[0], c[1] + 1, z]);
    trommel(b, t1[0], D + 11.6 * k, 1.2, 0.5, 0.6, WEISS, 8);
  }
  heckflagge(b, -L * 0.48, bord(0) - 0.2, mast);
}

/** Plattbodenschiff der Charterflotte: Klipper mit niedrigem Bord, Seitenschwertern und langen Bäumen; masten 1 oder 2 */
export function plattboden(b: Bau) {
  const { s, kasten, rohr, seil, rumpf, dazu } = b, L = s.l, B = s.b, holz = '#b98247', bord = (t: number) => 1.05 + 4.2 * Math.max(0, t - 0.5) ** 2 + 2.4 * Math.max(0, 0.4 - t) ** 2, D = 0.84, tuch = s.mast ?? '#7a3b28';
  rumpf((t) => Math.min(1, 0.5 + 3.4 * t) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.72) / 0.28) ** 2)), bord, [[0, 0.32, '#23262a'], [0.32, 0.8, s.farbe], [0.8, 0.9, WEISS], [0.9, 1, s.farbe]], '#7f8a84');
  // wo früher die Ladeluken waren: Salon und Kammern unter einem langen, flachen Dach mit Oberlichtern
  kasten(L * 0.4, 0.75, B * 0.62, 0, D, '#e4dfd0'); kasten(L * 0.41, 0.1, B * 0.66, 0, D + 0.75, '#6f5a42'); for (let i = 0; i < 4; i++) kasten(1.1, 0.28, 1.1, L * (-0.14 + i * 0.09), D + 0.85, i % 2 ? holz : GLAS);
  for (const z of [1, -1]) for (let i = 0; i < 6; i++) kasten(0.7, 0.3, 0.06, L * (-0.16 + i * 0.064), D + 0.28, GLAS, z * B * 0.31);
  kasten(L * 0.09, 1.25, B * 0.46, -L * 0.33, D, WEISS); kasten(L * 0.092, 0.4, B * 0.465, -L * 0.33, D + 0.62, GLAS); kasten(L * 0.1, 0.1, B * 0.52, -L * 0.33, D + 1.25, holz);
  dazu(new THREE.TorusGeometry(0.62, 0.05, 4, 12).rotateY(Math.PI / 2).translate(-L * 0.4, D + 1.15, 0), holz); kasten(0.3, 1, 0.3, -L * 0.405, D, '#3a3f41');
  // Seitenschwerter, aufgeholt: vorn drehbar, hinten breit
  const form = new THREE.Shape([[0, 0.35], [0.5, 0], [0, -0.3], [-2, -0.6], [-3.5, -0.62], [-4.05, 0], [-4, 0.75], [-3.2, 1.25], [-1, 0.75]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const z of [1, -1]) { dazu(new THREE.ExtrudeGeometry(form, { depth: 0.12, bevelEnabled: false }).translate(L * 0.09, 1.05, z * (B * 0.5 + 0.1) - 0.06), holz); seil([L * 0.09 - 3.8, 1.9, z * (B * 0.5 + 0.1)], [-L * 0.3, bord(0.2) + 0.4, z * B * 0.4]); }
  const top: V[] = [];
  for (const [wo, wie] of s.masten === 2 ? [[0.24, 0.9], [-0.17, 0.78]] : [[0.17, 1]]) {
    const x = L * wo, H = Math.min(26, L * 0.92) * wie, y = D + 0.1, bl = L * (s.masten === 2 ? 0.33 : 0.52), k: V = [x, y + H, 0]; top.push(k);
    rohr([x, y, 0], [x, y + H * 0.86, 0], 0.2, 0.13, holz); rohr([x, y + H * 0.85, 0], k, 0.1, 0.05, WEISS);
    rohr([x - 0.2, y + 2, 0], [x - bl, y + 2.5, 0], 0.13, 0.09, holz); rohr([x - 0.3, y + 2.4, 0], [x - bl * 0.93, y + 2.85, 0], 0.3, 0.15, tuch); // Segel aufgetucht auf dem Baum
    rohr([x - 0.2, y + 2.75, 0], [x - bl * 0.42, y + 3.3, 0], 0.09, 0.06, holz); seil([x - bl, y + 2.5, 0], [x, y + H * 0.84, 0]);
    wanten(b, x, bord(0.5 + wo) - 0.05, B * 0.48, [x, y + H * 0.82, 0], [-1.5, -0.5]); kasten(0.9, 0.35, 0.02, x - 0.5, y + H - 0.35, '#c8202f'); // Wimpel
  }
  // Klüverbaum im Hafen aufgeholt, Fock am Vorstag aufgetucht
  const yb = bord(1), nock: V = [L * 0.6, yb + L * 0.12, 0]; rohr([L * 0.45, yb - 0.1, 0], nock, 0.13, 0.08, holz); seil(top[0], [L * 0.49, yb, 0]); seil(top[0], nock);
  rohr([L * 0.46, yb + 0.4, 0], [L * 0.38, yb + 3, 0], 0.2, 0.1, tuch); if (top[1]) seil(top[0], top[1]); seil(top[top.length - 1], [-L * 0.48, bord(0), 0]);
  kasten(1, 0.6, B * 0.3, L * 0.38, bord(0.88) * 0.84, '#3a3f41'); rohr([-L * 0.49, 0, 0], [-L * 0.495, bord(0) + 0.5, 0], 0.16, 0.16, s.farbe);
  heckflagge(b, -L * 0.475, bord(0), holz);
}

/** Katamaran: bis rund 45 m schnelle Personenfähre, darüber Autofähre mit zweitem Deck */
export function katamaran(b: Bau) {
  const { s, kasten, rohr, seil } = b, L = s.l, B = s.b, gross = L > 55, k = gross ? 1.45 : 1, streifen = s.schlot ?? WEISS, D = 2.5 * k;
  for (const z of [1, -1]) { // zwei schmale Rümpfe mit scharfem Bug
    const zz = z * B * 0.365, w = B * 0.27; keil(b, -L * 0.5, L * 0.24, -0.5, 0.45, w * 0.86, w * 0.86, ROT, zz); keil(b, L * 0.24, L * 0.47, -0.5, 0.45, w * 0.86, 0.1, ROT, zz);
    keil(b, -L * 0.5, L * 0.22, 0.45, D, w, w, s.farbe, zz); keil(b, L * 0.22, L * 0.5, 0.45, D, w, 0.25, s.farbe, zz, D + 0.5 * k); kasten(L * 0.7, 0.3 * k, w + 0.12, -L * 0.13, D - 0.6 * k, streifen, zz);
  }
  kasten(L * 0.84, 0.9 * k, B * 0.98, -L * 0.07, D - 0.35 * k, WEISS); keil(b, L * 0.35, L * 0.44, D - 0.35 * k, D + 0.55 * k, B * 0.96, B * 0.8, WEISS, 0, D + 0.4 * k);
  // Salon mit durchgehendem Fensterband und schräger Front
  const deck = (x0: number, x1: number, y: number, h: number, br: number, schraeg: number) => {
    const l = (x1 - x0) * L, xm = ((x0 + x1) / 2) * L, w = B * br, v = x1 * L;
    kasten(l, h, w, xm, y, WEISS); keil(b, v, v + schraeg, y, y + h, w, w * 0.86, WEISS, 0, y + h * 0.55); kasten(l * 0.95, h * 0.42, w + 0.1, xm, y + h * 0.36, GLAS);
    keil(b, v, v + schraeg * 0.72, y + h * 0.42, y + h * 1.02, w * 0.94, w * 0.82, GLAS, 0, y + h * 0.72); kasten(l + 0.6, 0.12, w + 0.5, xm, y + h, '#dcdedd');
  };
  let y = D + 0.5 * k;
  if (gross) { // offenes Autodeck achtern zwischen hohen Seiten
    for (const z of [1, -1]) { kasten(L * 0.76, 3.6, 0.5, -L * 0.09, y, WEISS, z * B * 0.475); for (let i = 0; i < 10; i++) kasten(3, 1.1, 0.56, L * (-0.4 + i * 0.07), y + 1.5, GLAS, z * B * 0.475); }
    keil(b, L * 0.2, L * 0.36, y, y + 3.6, B * 0.97, B * 0.7, WEISS, 0, y + 1.4); kasten(L * 0.5, 0.25, B, -L * 0.02, y + 3.6, WEISS); y += 3.8; deck(-0.27, 0.2, y, 2.6, 0.9, 5); y += 2.7;
  } else { deck(-0.37, 0.26, y, 2.3, 0.88, 3.6); y += 2.4; }
  const xb = gross ? 0.12 : 0.1; deck(gross ? -0.16 : -0.14, xb, y, 2.1, gross ? 0.62 : 0.56, 2.2); y += 2.2;
  rohr([L * (xb - 0.08), y, 0], [L * (xb - 0.1), y + 4.5 * k, 0], 0.16, 0.06, WEISS); kasten(0.25, 0.2, 2.6, L * (xb - 0.09), y + 2.4 * k, WEISS); kasten(1.6, 0.18, 0.3, L * (xb - 0.09), y + 3.2 * k, '#c9ced0');
  for (const z of [1, -1]) {
    { const x = -L * (gross ? 0.22 : 0.3), l = L * 0.05; kasten(l, 1.9, B * 0.1, x, y - 2.2, WEISS, z * B * 0.37); kasten(l * 1.02, 0.6, B * 0.105, x, y - 1.3, s.schlot ?? s.farbe, z * B * 0.37); kasten(l * 0.6, 0.35, B * 0.06, x, y - 0.3, '#1c1f22', z * B * 0.37); } for (let i = 0; i < 3; i++) kasten(1.4, 0.7, 0.7, L * (-0.12 + i * 0.05), y - 2, '#e8762c', z * B * 0.4);
    const x0 = gross ? -0.27 : -0.36; for (const h of [0.55, 1.05]) seil([L * x0, y - 2.2 + h, z * B * 0.43], [L * 0.1, y - 2.2 + h, z * B * 0.43]);
  }
}

/** U-Boot des Typs XXI (Wilhelm Bauer): flacher grauer Rumpf mit schmalem Deck, langer verkleideter Turm, Sehrohre. Aufteilung und Farben geschätzt */
export function uboot(b: Bau) {
  const { s, kasten, rohr, seil, rumpf } = b, L = s.l, B = s.b, grau = s.farbe, dunkel = '#3a4044';
  rumpf((t) => Math.min(1, 0.12 + t * 3) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.7) / 0.3) ** 2)), (t) => 1.35 + 1.1 * Math.max(0, t - 0.75) * 3, [[0, 0.3, '#4a3b36'], [0.3, 1, grau]], dunkel);
  const x = L * 0.03, l = 14, y = 1.3;
  keil(b, x - l * 0.5, x + l * 0.3, y, y + 3.6, 1.9, 2.1, grau); keil(b, x + l * 0.3, x + l * 0.5, y, y + 3.6, 2.1, 0.7, grau, 0, y + 3.2); keil(b, x - l * 0.62, x - l * 0.5, y, y + 3.6, 0.6, 1.9, grau, 0, y + 3.6);
  keil(b, x - l * 0.2, x + l * 0.24, y + 3.6, y + 4.15, 1.5, 1.7, grau); kasten(1.6, 0.45, 1.72, x + l * 0.1, y + 3.62, GLAS);
  for (const [d, h, r] of [[0.02, 4.6, 0.11], [-0.07, 3.6, 0.13], [-0.16, 2.2, 0.22]]) rohr([x + l * d, y + 3.6, 0], [x + l * d, y + 3.6 + h, 0], r, r * 0.8, dunkel);
  for (const z of [0.5, -0.5]) { for (const q of [0.55, 1]) { seil([-L * 0.44, 1.2 + q, z * B * 0.42], [x - l * 0.64, 1.2 + q, z * B * 0.5]); seil([x + l * 0.52, 1.2 + q, z * B * 0.5], [L * 0.4, 1.7 + q, z * B * 0.36]); } }
  heckflagge(b, x - l * 0.55, y + 3.8, WEISS);
}

/** Oder-Haffkahn (Emma, 1928/29, 41,5 m): langer flacher Rumpf mit braunen Luken, drei klappbare Masten mit Spreizgaffeln, Seitenschwerter.
 *  Aufteilung nach dem Foto auf dsm.museum, Maße der Takelage daraus geschätzt */
export function haffkahn(b: Bau) {
  const { s, kasten, rohr, seil, rumpf } = b, L = s.l, B = s.b, braun = '#7a4a35', holz = '#8a5233';
  rumpf((t) => Math.min(1, 0.45 + t * 9) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.9) / 0.1) ** 2.2)), (t) => 1.75 + 0.55 * Math.max(0, (t - 0.82) / 0.18) ** 1.5 + 0.35 * Math.max(0, (0.1 - t) / 0.1), [[0, 0.72, s.farbe], [0.72, 0.9, braun], [0.9, 1, WEISS]], '#6d5a48');
  kasten(L * 0.66, 0.75, B * 0.72, -L * 0.01, 1.35, braun); for (let i = 0; i < 9; i++) kasten(0.12, 0.12, B * 0.74, -L * 0.31 + (i * L * 0.6) / 8, 2.1, '#5f3a2a');
  kasten(L * 0.07, 1.1, B * 0.6, -L * 0.42, 1.4, holz); kasten(L * 0.078, 0.1, B * 0.66, -L * 0.42, 2.5, '#4d4a45');
  for (const [d, h, weit] of [[0.21, 19, 7], [-0.27, 15.5, 5.2], [-0.4, 11, 2.4]]) {
    const x = L * d, y = 1.6; rohr([x, y, 0], [x, y + h, 0], 0.17, 0.1, holz); rohr([x + 0.3, y + 0.8, 0], [x + weit, y + h * 0.94, 0], 0.13, 0.08, holz);
    seil([x, y + h * 0.95, 0], [x + weit, y + h * 0.94, 0]); seil([x, y + h * 0.9, 0], [x - h * 0.22, 1.9, B * 0.42]); seil([x, y + h * 0.9, 0], [x - h * 0.22, 1.9, -B * 0.42]); seil([x + weit, y + h * 0.94, 0], [x + weit + 0.6, 1.9, 0]);
  }
  for (const z of [1, -1]) keil(b, -L * 0.36, -L * 0.29, 0.2, 2, 0.12, 0.12, braun, z * (B * 0.5 + 0.14));
  heckflagge(b, -L * 0.485, 2, WEISS);
}
