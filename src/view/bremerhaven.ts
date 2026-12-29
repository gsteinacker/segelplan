import type * as THREE from 'three';
import type { Wahrzeichen } from '../hafen/harbor';
import { Bau, fassadenMaterial, type P3 } from './fassade';

// Atlantic Hotel Sail City und Columbus-Center, Bremerhaven. Grundrisse der Gebäudeteile aus OpenStreetMap, Höhen von dort und aus Wikipedia (docs/data.md);
// Fassaden nach Fotos auf Wikimedia Commons (nur als Vorlage), Geschosshöhen, Fensterteilung und Fachwerk des Masts geschätzt.
// Je Bau ein Netz; Fenster malt der Shader.

type P = [number, number];
const GLATT = 0, HOTEL = 1, LOGGIA = 2, LOCH = 3, SOCKEL = 4, GLAS = 5;

const MALEN = /* glsl */ `
  c *= 0.94 + 0.1 * rz(q * 0.3 + vArt.y);
  if (art >= ${HOTEL}) {
    // Geschoss, Achse, Fenster: von, bis (Höhe im Geschoss), Pfosten
    float stock = art == ${HOTEL} ? 3.5 : art == ${SOCKEL} ? 4.3 : art == ${GLAS} ? 3.0 : 2.9, achse = art == ${HOTEL} ? 1.35 : art == ${LOCH} ? 3.1 : art == ${SOCKEL} ? 6.0 : art == ${GLAS} ? 1.5 : 3.4;
    float n = max(1.0, floor(vLage.z / achse + 0.5)), breit = vLage.z / n, i = clamp(floor(q.x / breit), 0.0, n - 1.0), j = floor(q.y / stock);
    vec2 l = vec2(q.x - (i + 0.5) * breit, q.y - j * stock), z = vec2(breit, stock);
    vec2 a = art == ${HOTEL} ? vec2(-breit * 0.5 + 0.06, 0.95) : art == ${LOCH} ? vec2(-0.85, 0.9) : art == ${SOCKEL} ? vec2(-breit * 0.5 + 0.3, 1.5) : art == ${GLAS} ? vec2(-breit * 0.5 + 0.05, 0.1) : vec2(-breit * 0.5 + 0.12, 0.95);
    vec2 b = art == ${HOTEL} ? vec2(breit * 0.5 - 0.06, 2.95) : art == ${LOCH} ? vec2(0.85, 2.3) : art == ${SOCKEL} ? vec2(breit * 0.5 - 0.3, 3.3) : art == ${GLAS} ? vec2(breit * 0.5 - 0.05, 2.9) : vec2(breit * 0.5 - 0.12, 2.6);
    float innen = feld(l, a, b, px, z), h = hz(vec2(i, j) + floor(vArt.y) * 3.0);
    vec3 glas = mix(vec3(0.03, 0.045, 0.06), vec3(0.2, 0.28, 0.34), 0.35 * h + 0.45 * smoothstep(a.y, b.y, l.y));
    if (art == ${HOTEL}) { glas = mix(glas, vec3(0.42, 0.45, 0.45), 0.6 * step(0.72, h)); c *= 1.0 - 0.18 * streifen(l.y, 2.95, 3.12, px.y); } // manche Fenster mit hellem Vorhang
    if (art == ${LOGGIA}) { glas = mix(glas * 0.8, vec3(0.3, 0.31, 0.31), 0.35 * step(0.6, h)); c *= 1.0 - 0.25 * streifen(l.y, 2.6, 2.75, px.y); }
    if (art == ${SOCKEL}) glas *= 0.6;
    c = mix(c, glas, innen); matt = mix(0.75, 0.16, innen);
    schein = mix(vec3(1.0, 0.6, 0.28), vec3(1.0, 0.82, 0.58), hz(vec2(j, i) + 9.0)) * innen * step(art == ${GLAS} ? 0.3 : 0.7, hz(vec2(i, j) + 21.0 + floor(vArt.y))) * 0.8;
  }
`;
let material: THREE.Material | null = null;
const fertig = (o: Bau) => o.bauen((material ??= fassadenMaterial('bremerhaven', MALEN)));

const WEISS = '#d6dadc', GRAU = '#8f979c', STAHL = '#b9c0c4';
/** Umriss am Boden und oben (74 m), gegen den Uhrzeigersinn ab der Nordostecke, Punkt für Punkt zugeordnet; um (-85, -132). Die runde Seite zeigt nach Westen zur Weser */
const FUSS: P[] = [[10.3, 17.7], [-9.6, 6.7], [-16.3, 1.3], [-18.2, -5], [-16.5, -12], [-9.9, -18.2], [-5.1, -18.5], [0.3, -17.2], [20.7, -6.3]];
const KOPF: P[] = [[9.5, 10.6], [-11.1, -1.6], [-12.6, -4], [-12.4, -8.3], [-11.2, -11.4], [-8.2, -13], [-5.2, -13], [-0.5, -12.3], [16.8, -3.6]];

export function segelturm(_: Extract<Wahrzeichen, { art: 'segelturm' }>): THREE.Mesh {
  const o = new Bau(), H = 73.5, STOCK = 3.5;
  // Bauch des Segels: unten fast senkrecht, nach oben immer schräger
  const ring = (h: number): P[] => { const t = Math.max(0, (h - 14) / (H - 14)) ** 2; return FUSS.map(([x, y], i) => [x + (KOPF[i][0] - x) * t, y + (KOPF[i][1] - y) * t]); };
  const n = FUSS.length, aussen = (r: P[], d: number): P[] => r.map(([x, y]) => { const l = Math.hypot(x - 1, y + 3); return [x + ((x - 1) / l) * d, y + ((y + 3) / l) * d]; });
  const laengen = FUSS.map(([x, y], i) => Math.hypot(FUSS[(i + 1) % n][0] - x, FUSS[(i + 1) % n][1] - y));
  for (let h = 0; h < H - 0.1; h += STOCK) {
    const u = ring(h), v = ring(h + STOCK);
    for (let i = 0; i < n; i++) { const k = (i + 1) % n; o.flaeche([[...u[i], h ? h : -1], [...u[k], h ? h : -1], [...v[k], h + STOCK], [...v[i], h + STOCK]], WEISS, HOTEL, i, laengen[i]); }
    // Sonnenblenden um die runde Seite
    if (h) { const w = aussen(u, 0.75); for (let i = 1; i < 7; i++) { const e = (r: P[], k: number, z: number): P3 => [...r[k], z]; o.flaeche([e(w, i, h), e(w, i + 1, h), e(w, i + 1, h + 0.22), e(w, i, h + 0.22)], '#eef0f0', GLATT); o.flaeche([e(u, i, h), e(u, i + 1, h), e(w, i + 1, h), e(w, i, h)], GRAU, GLATT); o.flaeche([e(w, i, h + 0.22), e(w, i + 1, h + 0.22), e(u, i + 1, h + 0.22), e(u, i, h + 0.22)], WEISS, GLATT); } }
  }
  const dach = ring(H); o.deckel(dach, H, GRAU, GLATT);
  // Kommandobrücke (74 bis 78 m) und Kern bis zur oberen Plattform (86 m), die als spitzer Flügel nach Nordosten auskragt
  const kreis = (x: number, y: number, r: number, m = 20): P[] => Array.from({ length: m }, (_, i) => [x + r * Math.cos((i * 2 * Math.PI) / m), y + r * Math.sin((i * 2 * Math.PI) / m)]);
  const bruecke = kreis(-2.7, -5.4, 9.8), rand = kreis(-2.7, -5.4, 11);
  o.waende(bruecke, 74, 77.6, STAHL, GLAS); o.deckel(rand, 77.6, WEISS, GLATT, true); o.waende(rand, 77.6, 78.2, WEISS, GLATT); o.deckel(rand, 78.2, GRAU, GLATT);
  const kern: P[] = [[14.1, -1.1], [9.8, 7.1], [4.6, 4.2], [-1.7, -1.3], [0.8, -6], [8.9, -3.7]];
  o.waende(kern, H, 86, STAHL, HOTEL); 
  const fluegel: P[] = [[14.1, -9.2], [17.4, -7.5], [14.1, -1.1], [9.8, 7.1], [6.3, 13.9], [3, 12], [4.6, 4.2], [8.9, -3.7]];
  o.deckel(fluegel, 86, GRAU, GLATT, true); o.waende(fluegel, 86, 87.2, WEISS, GLATT); o.deckel(fluegel, 87.2, GRAU, GLATT);
  // Gerüst über der runden Seite: steht vor der Fassade und läuft über das Dach hinaus
  const geruest = (h: number) => aussen(ring(Math.min(h, H)), 2.2);
  for (const i of [2, 3, 4, 5, 6]) for (let h = 28; h < 77; h += 7) o.stab([...geruest(h)[i], h], [...geruest(h + 7)[i], h + 7], 0.28, '#dfe3e4', GLATT);
  for (let h = 35; h < 78; h += 7) for (let i = 2; i < 6; i++) o.stab([...geruest(h)[i], h], [...geruest(h)[i + 1], h], 0.2, '#dfe3e4', GLATT);
  // Gittermast bis 147 m
  const [mx, my] = [11.4, 2.6], eck = (h: number, k: number): P3 => { const r = 1.7 - (1.25 * (h - 86)) / 50; return [mx + (k % 3 ? -r : r), my + (k < 2 ? r : -r), h]; };
  for (let h = 86; h < 136; h += 5) for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; o.stab(eck(h, k), eck(h + 5, k), 0.3, STAHL, GLATT); o.stab(eck(h, k), eck(h + 5, m), 0.16, STAHL, GLATT); o.stab(eck(h + 5, k), eck(h + 5, m), 0.16, STAHL, GLATT); }
  o.stab([mx, my, 134], [mx, my, 147], 0.4, STAHL, GLATT);
  return fertig(o);
}

/** Klimahaus: rundum gewölbte Glashülle aus über 4700 Scheiben um einen Kern von 125 × 82 m, 23 m hoch (baunetzwissen.de, heinze.de; gelesen 2026-12-29).
 *  Umriss und 30 m Höhe aus OpenStreetMap; Wölbung, Teilung der Scheiben und die Grenze zum Metalldach geschätzt */
export function klimahaus(w: Extract<Wahrzeichen, { art: 'klimahaus' }>): THREE.Mesh {
  const o = new Bau(), n = w.pts.length, PROFIL: P[] = [[-1, 0.88], [3, 0.93], [7, 0.975], [11, 1], [15, 1], [19, 0.97], [22.5, 0.9], [25.5, 0.78], [28, 0.58], [29.5, 0.32], [30, 0]];
  const ring = ([z, k]: P): P3[] => w.pts.map(([x, y]) => [(x - w.x) * k, (y - w.y) * k, z * (w.h / 30)]);
  for (let j = 0; j + 1 < PROFIL.length; j++) {
    const a = ring(PROFIL[j]), b = ring(PROFIL[j + 1]), dach = PROFIL[j][0] >= 22;
    for (let i = 0; i < n; i++) { const k = (i + 1) % n; o.flaeche(PROFIL[j + 1][1] ? [a[i], a[k], b[k], b[i]] : [a[i], a[k], b[i]], dach ? '#b4bdc1' : '#c9d2d5', dach ? GLATT : GLAS, i); }
  }
  return fertig(o);
}

export function columbus(w: Extract<Wahrzeichen, { art: 'columbus' }>): THREE.Mesh {
  const o = new Bau(), lokal = (pts: P[]): P[] => { const f = pts.reduce((s, [ax, ay], i) => { const [bx, by] = pts[(i + 1) % pts.length]; return s + ax * by - bx * ay; }, 0), q = pts.map(([x, y]): P => [x - w.x, y - w.y]); return f > 0 ? q : q.reverse(); };
  // Sockel: Parkdecks und Einkaufszentrum mit dunklen Bändern
  const sockel = lokal(w.pts); o.waende(sockel, -1, w.h, '#b9b3a6', SOCKEL); o.deckel(sockel, w.h, '#77787a', GLATT);
  w.tuerme.forEach(([h, pts], k) => {
    const p = lokal(pts);
    p.forEach(([ax, ay], i) => {
      const [bx, by] = p[(i + 1) % p.length], l = Math.hypot(bx - ax, by - ay); if (l < 0.3) return;
      // Loggien nach Westen und Südwesten zum Wasser, sonst weiße Wände mit einzelnen Fenstern; schmale Rücksprünge bleiben glatt
      const west = (by - ay) / l < -0.35, art = l < 2.2 ? GLATT : west ? LOGGIA : LOCH;
      o.flaeche([[ax, ay, w.h - 0.5], [bx, by, w.h - 0.5], [bx, by, h], [ax, ay, h]], west ? '#c3c8ca' : '#e4e5e3', art, k * 7 + i);
    });
    o.deckel(p, h, '#6d6f70', GLATT);
  });
  // Technik und Aufzugköpfe auf den Dächern
  for (const [x, y, h, von] of w.aufbau) { const e: P[] = [[4, 0], [0, 4], [-4, 0], [0, -4]].map(([a, b]) => [x - w.x + a * 0.87 - b * 0.5, y - w.y + a * 0.5 + b * 0.87]); o.waende(e, von, h, '#cfd2d2', GLATT); o.deckel(e, h, '#6d6f70', GLATT); }
  return fertig(o);
}
