import * as THREE from 'three';
import { pointIn } from '../hafen/kai';
import type { Seehafen } from '../hafen/harbor';
import { FENSTERLICHT } from './mauerwerk';
import { brueckeNah, containerschiffNah, hubwagen, kajeNah, lichtmast, stapelNah } from './seehafenNah';

// Seehafen am Horizont: Containerbrücken, Stapel, Hallen und große Schiffe an der Kaje, 1 bis 7 km vom Hafen. Lage von Brücken, Kaje, Terminal und Hallen
// aus OpenStreetMap (scripts/import-seehafen.ts). Geschätzt (Modell): Maße der Brücken nach den Richtwerten für heutige Großbrücken (Ausladung 75 m, Hub über 55 m;
// Senatsvorlage Kajenanpassung, rathaus.bremen.de, gelesen 2026-12-28), Farben, Stapel, Höhe der Kaje und welche Schiffe gerade liegen.
// Ein Netz mit Eckenfarben, ein Zeichenaufruf; aus dieser Entfernung ist ein Bildpunkt 2 bis 5 m groß, feiner wird darum nichts.

export type P = [number, number];
export type V = [number, number, number];
export const zufall = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
/** Oberkante der Kaje über dem mittleren Wasserstand (m), geschätzt */
export const KAJE = 6;
export const KISTEN = ['#8e3b2f', '#a8552f', '#2f5577', '#3d6f8e', '#c9c7bf', '#4c6b4f', '#7d8286', '#b98a35', '#5a2f35', '#d8d6cf'];

/** Fensterbänder des Kreuzfahrtschiffs */
export const FENSTER = '#8fa0ab';

/** bis hierher (m vom Hafen) wird mit `nah` fein gezeichnet */
const FEIN = 1600;

export class Netz {
  pos: number[] = []; farbe: number[] = []; /** leuchtet nachts */ licht: number[] = []; private c = new THREE.Color();
  viereck(a: V, b: V, d: V, e: V, f: string, hell = 1) {
    this.c.set(f).multiplyScalar(hell);
    for (const p of [a, b, d, a, d, e]) { this.pos.push(p[0], p[2], -p[1]); this.farbe.push(this.c.r, this.c.g, this.c.b); this.licht.push(f === FENSTER ? 1 : 0); }
  }
  /** Quader von unten nach oben; u zeigt nach w, v quer dazu nach links */
  quader(o: P, w: number, [u0, u1]: P, [v0, v1]: P, [z0, z1]: P, f: string) {
    const c = Math.cos(w), s = Math.sin(w), p = (u: number, v: number, z: number): V => [o[0] + u * c - v * s, o[1] + u * s + v * c, z];
    this.koerper([p(u0, v0, z0), p(u1, v0, z0), p(u1, v1, z0), p(u0, v1, z0)], [p(u0, v0, z1), p(u1, v0, z1), p(u1, v1, z1), p(u0, v1, z1)], f);
  }
  /** gerade Stange mit quadratischem Querschnitt von a nach b */
  stange(a: V, b: V, dick: number, f: string) {
    const r = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(0, 0, 1).cross(r); if (s.lengthSq() < 1e-4) s.set(1, 0, 0); s.normalize().multiplyScalar(dick / 2);
    const t = r.clone().cross(s), e = (o: V): V[] => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, k]) => [o[0] + s.x * i + t.x * k, o[1] + s.y * i + t.y * k, o[2] + s.z * i + t.z * k]);
    const u = e(a), v = e(b); for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; this.viereck(u[i], u[k], v[k], v[i], f); }
  }
  /** Boden und Deckel gegen den Uhrzeigersinn */
  koerper(b: V[], t: V[], f: string, dach = f) {
    b.forEach((p, i) => { const k = (i + 1) % b.length; this.viereck(p, b[k], t[k], t[i], f); });
    for (let i = 1; i + 1 < t.length; i += 2) this.viereck(t[0], t[i], t[i + 1], t[(i + 2) % t.length], dach, 1);
  }
  /** Vieleck (auch einspringend) hochziehen */
  haus(pts: P[], z0: number, z1: number, wand: string, dach: string) {
    let a = 0; pts.forEach(([x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; a += x * v - u * y; });
    const g = a < 0 ? [...pts].reverse() : pts;
    g.forEach((p, i) => { const q = g[(i + 1) % g.length]; this.viereck([...p, z0], [...q, z0], [...q, z1], [...p, z1], wand); });
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(g.map(([x, y]) => new THREE.Vector2(x, y)), [])) this.viereck([...g[i], z1], [...g[j], z1], [...g[k], z1], [...g[k], z1], dach);
  }
}

/** Containerbrücke: v zeigt zum Wasser. Portal, Katzbahn, Maschinenhaus, Bock mit Zugstangen; ohne Schiff steht der Ausleger hoch */
function bruecke(n: Netz, o: P, w: number, hoch: number, arbeitet: boolean, f: string) {
  const gross = hoch > 0, H = gross ? 52 : 42, arm = gross ? 74 : 56, z = KAJE, q = (u: P, v: P, h: P, farbe = f) => n.quader(o, w, u, v, [z + h[0], z + h[1]], farbe);
  for (const u of [-12, 10.2]) {
    for (const v of [-15, 13.2]) q([u, u + 1.8], [v, v + 1.8], [0, H]);
    q([u, u + 1.8], [-15, 15], [13, 15.2]); q([u + 0.3, u + 1.5], [-15, 15], [H - 3, H]);
  }
  for (const v of [-15, 13.2]) { q([-12, 12], [v, v + 1.8], [H - 4, H - 1.5]); q([-12, 12], [v, v + 1.6], [2, 4]); }
  for (const u of [-4.2, 2.6]) q([u, u + 1.6], [-36, 15], [H, H + 3]); // Katzbahn mit Hinterausleger
  q([-5, 5], [-30, -17], [H + 3, H + 9], '#d5d7d4'); // Maschinenhaus
  const spitze = H + 26; for (const u of [-4.2, 2.6]) q([u, u + 1.6], [11, 13], [H, spitze]); q([-4.2, 4.2], [11, 13], [spitze - 2, spitze]);
  // schräge Teile in der Ebene quer zur Kaje
  const c = Math.cos(w), s = Math.sin(w), p = (u: number, v: number, h: number): V => [o[0] + u * c - v * s, o[1] + u * s + v * c, z + h];
  const stab = (v0: number, h0: number, v1: number, h1: number, dick: number, breit: number, mitte: number) => {
    const l = Math.hypot(v1 - v0, h1 - h0), a = (-(h1 - h0) / l) * dick * 0.5, b = ((v1 - v0) / l) * dick * 0.5, e = (m: number, r: number): V[] => [p(m - breit / 2, v0 + a * r, h0 + b * r), p(m + breit / 2, v0 + a * r, h0 + b * r), p(m + breit / 2, v1 + a * r, h1 + b * r), p(m - breit / 2, v1 + a * r, h1 + b * r)];
    n.koerper(e(mitte, -1), e(mitte, 1), f);
  };
  const winkel = arbeitet ? 0 : 1.4, av = 15 + arm * Math.cos(winkel), ah = H + 1.5 + arm * Math.sin(winkel);
  for (const u of [-3.4, 3.4]) {
    stab(15, H + 1.5, av, ah, 3, 1.6, u);
    stab(12, spitze - 1, 15 + (av - 15) * 0.62, H + 3 + (ah - H - 1.5) * 0.62, 0.9, 0.7, u); stab(12, spitze - 1, -30, H + 4, 0.9, 0.7, u);
  }
  if (arbeitet) q([-2.5, 2.5], [15 + arm * 0.45, 15 + arm * 0.45 + 6], [H - 4, H], '#c9ccc8'); // Katze
}

/** Rumpf mit Bugspitze; u nach vorn. Rückgabe: Deck auf Höhe d */
function rumpf(n: Netz, o: P, w: number, l: number, b: number, d: number, f: string, unten = '#6e2a26') {
  const c = Math.cos(w), s = Math.sin(w), form = (k: number, bug: number, z: number): V[] => ([[-l / 2, -b / 2 * k], [l * 0.33, -b / 2 * k], [l * 0.44, -b * 0.3 * k], [l / 2 + bug, 0], [l * 0.44, b * 0.3 * k], [l * 0.33, b / 2 * k], [-l / 2, b / 2 * k]] as P[]).map(([u, v]) => [o[0] + u * c - v * s, o[1] + u * s + v * c, z]);
  n.koerper(form(0.96, -6, -1), form(0.98, -5, 1.6), unten); n.koerper(form(0.98, -5, 1.6), form(1, 0, d), f, '#7b5a48');
}
function schiff(n: Netz, q: Seehafen['schiffe'][number]) {
  const { x, y, l, b, farbe } = q, o: P = [x, y], w = (q.psiDeg * Math.PI) / 180, t = (u: P, v: P, h: P, f: string) => n.quader(o, w, u, v, h, f);
  if (q.art === 'container') {
    const d = b * 0.3; rumpf(n, o, w, l, b, d, farbe);
    const lang = l > 320, hausU = lang ? l * 0.2 : -l * 0.3, schlot = -l * 0.3, hoch = b * 0.42;
    t([hausU - 7, hausU + 7], [-b * 0.46, b * 0.46], [d, d + hoch + 14], '#e6e7e3'); t([hausU - 4, hausU + 5], [-b / 2, b / 2], [d + hoch + 9, d + hoch + 12], '#e6e7e3');
    t([schlot - (lang ? 6 : 16), schlot + (lang ? 8 : -8)], [-b * 0.2, b * 0.2], [d, d + hoch + (lang ? 12 : 8)], lang ? '#dcddd8' : farbe);
    // Container: je Lage 14 m lang und ein Achtel der Breite, drei Lagen zu zwei bis drei Kisten; Höhe wechselt von Reihe zu Reihe
    for (let u = -l * 0.48; u < l * 0.4; u += 15) {
      if (Math.abs(u + 7 - hausU) < 15 || Math.abs(u + 7 - schlot) < 15) continue;
      const voll = Math.min(1, (l * 0.52 - u) / (l * 0.2)) * (0.62 + 0.38 * zufall(u, l)), breit = u > l * 0.3 ? 0.6 : 0.96;
      for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { if ((j + zufall(u + i, y) * 0.8) / 3 > voll) continue; const v = (-0.5 + i / 8) * b * breit; t([u, u + 13], [v, v + (b * breit) / 8], [d + (j * hoch) / 3, d + ((j + 1) * hoch) / 3], KISTEN[Math.floor(zufall(u * 3 + i, x + j * 7) * KISTEN.length)]); }
    }
  } else if (q.art === 'autos') {
    // Autotransporter: geschlossener Kasten, oben die flache Brücke
    rumpf(n, o, w, l, b, 12, farbe); const c = Math.cos(w), s = Math.sin(w), r = (z: number): V[] => ([[-l / 2, -b / 2], [l * 0.38, -b / 2], [l * 0.47, -b * 0.25], [l * 0.47, b * 0.25], [l * 0.38, b / 2], [-l / 2, b / 2]] as P[]).map(([u, v]) => [o[0] + u * c - v * s, o[1] + u * s + v * c, z]);
    n.koerper(r(12), r(31), '#e3e4e0', '#aeb1ae'); t([l * 0.3, l * 0.38], [-b * 0.45, b * 0.45], [31, 35], '#eceded'); t([-l * 0.35, -l * 0.28], [-4, 4], [31, 38], farbe);
  } else {
    // Kreuzfahrtschiff: weiße Decks mit dunklen Fensterbändern, nach oben kürzer
    rumpf(n, o, w, l, b, 14, farbe, '#33414d');
    for (let k = 0; k < 9; k++) { const u: P = [-l * (0.47 - 0.012 * k), l * (0.36 - 0.013 * k)], h = 14 + k * 3; t(u, [-b * 0.49, b * 0.49], [h, h + 1.3], '#eef0ef'); t([u[0] + 1, u[1] - 1], [-b * 0.47, b * 0.47], [h + 1.3, h + 3], FENSTER); }
    t([-l * 0.33, l * 0.2], [-b * 0.35, b * 0.35], [41, 44.5], '#eef0ef'); t([-l * 0.27, -l * 0.21], [-b * 0.16, b * 0.16], [44, 57], '#2d6a94'); t([l * 0.14, l * 0.16], [-3, 3], [44, 55], '#dfe2e2');
  }
}

/** Gehört der Ort zum Hafen? */
export const imSeehafen = (h: Seehafen, x: number, y: number) => pointIn(h.terminal, x, y) || h.flaechen.some((q) => pointIn(q, x, y)) || h.hallen.some((q) => pointIn(q.pts, x, y));

/** Eckenfarben, nachts leuchten die Fensterbänder. Das Licht kommt nach dem Dunst dazu, der nachts alles andere abdunkelt (fern in fernufer.ts) */
export function seehafenStoff(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNacht = FENSTERLICHT;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLicht; varying float vLicht;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vLicht = aLicht;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLicht; uniform float uNacht;').replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb += vec3(1.0, 0.78, 0.5) * vLicht * uNacht * 0.42;\n#include <tonemapping_fragment>');
  };
  m.customProgramCacheKey = () => 'seehafen';
  return m;
}

export function seehafenGeometrie(h: Seehafen): THREE.BufferGeometry {
  const n = new Netz(), wasserseits = (i: number): { w: number; l: number } => { const [a, b] = [h.kaje[i], h.kaje[i + 1]]; return { w: Math.atan2(b[1] - a[1], b[0] - a[0]), l: Math.hypot(b[0] - a[0], b[1] - a[1]) }; };
  /** Ort zur Kaje: Abstand landeinwärts und Richtung des nächsten Stücks. Die Kaje läuft mit dem Land zur Rechten, v zeigt also zum Wasser */
  const zurKaje = (p: P) => { let best = { d: Infinity, w: 0 }; for (let i = 0; i + 1 < h.kaje.length; i++) { const { w, l } = wasserseits(i), a = h.kaje[i], u = Math.max(0, Math.min(l, (p[0] - a[0]) * Math.cos(w) + (p[1] - a[1]) * Math.sin(w))), d = Math.hypot(p[0] - a[0] - u * Math.cos(w), p[1] - a[1] - u * Math.sin(w)); if (d < best.d) best = { d, w }; } return best; };
  const fein = (p: P) => !!h.nah && Math.hypot(p[0], p[1]) < FEIN;
  // Kaje: Betonkante und befestigte Fläche dahinter
  for (let i = 0; i + 1 < h.kaje.length; i++) { const { w, l } = wasserseits(i);
    // in Kacheln: fernufer.ts staucht die Tiefe je Eckpunkt, ein kilometerlanges Viereck läge sonst vor den Schiffen
    const nu = Math.ceil(l / 70), c = Math.cos(w), s = Math.sin(w), a = h.kaje[i]; if (l < 60) continue;
    for (let j = 0; j < nu; j++) for (let k = 0; k < (h.nah ? 12 : 6); k++) { const u = (j * l) / nu, m: P = [a[0] + u * c + k * 70 * s, a[1] + u * s - k * 70 * c]; if (!k || pointIn(h.terminal, m[0] + 35 * s, m[1] - 35 * c)) n.quader(m, w, [0, l / nu], [-70, 0], [-3, KAJE], '#8b8d8a'); }
  }
  const FARBEN = ['#3b6a92', '#9c3f36', '#c4c8c6', '#3b6a92'];
  h.kraene.forEach(([x, y, hoch]) => {
    const { w } = zurKaje([x, y]), liegt = h.schiffe.some((s) => s.art === 'container' && Math.hypot(s.x - x, s.y - y) < s.l * 0.42 + 30);
    const farbe = FARBEN[Math.floor((y - h.kaje[0][1]) / 1100) % FARBEN.length]; // je Terminal gleich
    bruecke(n, [x, y], w, hoch, liegt, farbe); if (fein([x, y])) brueckeNah(n, [x, y], w, hoch, liegt, farbe);
  });
  // Stapel: Blöcke hinter den Brücken, zwei bis drei Kisten hoch, dazwischen Fahrgassen
  for (let i = 0; i + 1 < h.kaje.length; i++) {
    const { w, l } = wasserseits(i), a = h.kaje[i], c = Math.cos(w), s = Math.sin(w);
    for (let u = 40; u < l - 40; u += 62) for (let v = 85; v < 400; v += 34) {
      const m: P = [a[0] + (u + 25) * c + v * s, a[1] + (u + 25) * s - v * c]; if (!pointIn(h.terminal, m[0], m[1]) || h.hallen.some((q) => pointIn(q.pts, m[0], m[1])) || zufall(u, v + i) < 0.14) continue;
      if (fein(m)) { stapelNah(n, m, w); continue; }
      for (let k = 0; k < 4; k++) { const z = 2.6 * (1 + Math.floor(zufall(m[0] + k, m[1]) * 3)); n.quader(m, w, [-25 + k * 12.6, -25 + k * 12.6 + 12.2], [-12, 12], [KAJE, KAJE + z], KISTEN[Math.floor(zufall(m[1], m[0] + k * 5) * KISTEN.length)]); }
    }
  }
  h.hallen.forEach((q, i) => n.haus(q.pts, 0, 4 + q.h, ['#cfd1cc', '#b9bebd', '#d9d6c9', '#9fa8ad'][i % 4], '#a3a6a3'));
  h.schiffe.forEach((q) => (q.art === 'container' && fein([q.x, q.y]) ? containerschiffNah(n, q) : schiff(n, q)));
  if (h.nah) for (let i = 0; i + 1 < h.kaje.length; i++) {
    const { w, l } = wasserseits(i), a = h.kaje[i], c = Math.cos(w), s = Math.sin(w); if (l < 60) continue;
    kajeNah(n, a, w, l);
    for (let u = 30; u < l; u += 62) {
      const m = (v: number): P => [a[0] + u * c + v * s, a[1] + u * s - v * c];
      if (fein(m(60)) && zufall(u, i) < 0.45) hubwagen(n, m(56 + 16 * zufall(i, u)), w + (zufall(u, 3) < 0.3 ? Math.PI / 2 : 0), zufall(u, 9) < 0.6);
      if (Math.round((u - 30) / 62) % 3 === 0 && pointIn(h.terminal, ...m(72))) lichtmast(n, m(72));
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(n.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(n.farbe, 3)); g.setAttribute('aLicht', new THREE.Float32BufferAttribute(n.licht, 1)); g.computeVertexNormals();
  return g;
}
