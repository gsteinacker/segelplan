import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Schiff } from '../hafen/harbor';
import { FENSTERLICHT } from './mauerwerk';
import { feuerschiff, heckflagge, katamaran, plattboden, schlepper, type Bau, type V, uboot, haffkahn } from './schiffsformen';
import { ausflug, binnenschiff, frachtschiff, kutter, polizeiboot, seenotretter } from './verkehrsformen';

// Große Schiffe am Kai: alte Holzsegler mit Gaffeltakelung und Inselfähren. Bauform nach Fotos aus Faaborg (visitdenmark.com, commons.wikimedia.org, gesehen
// 2026-12-27), Einzelheiten und Maße geschätzt. Alle Schiffe eines Hafens stecken in einem Netz, dazu das Tauwerk als Linien: zwei Zeichenaufrufe.

/** Scheiben und Bullaugen: Farben, an denen sie in den Bauplänen zu erkennen sind. Fähren sind hell, auf den anderen brennt hinter knapp der Hälfte Licht (Modell) */
const GLAS = new Set(['#22303a', '#25323b', '#1b2730', '#1d262d']), LATERNE = '#f3dfae';
/** Werkstoff aller Schiffe; aLicht je Ecke: wie hell es nachts leuchtet und wo längs im Schiff (m), damit lange Scheibenbänder in Fenster zerfallen. Tags steht FENSTERLICHT auf 0 */
function schiffsstoff() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNacht = FENSTERLICHT;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aLicht; varying vec2 vLicht;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vLicht = aLicht;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLicht; uniform float uNacht;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float w = fwidth(vLicht.y) / 1.7, q = abs(fract(vLicht.y / 1.7) - 0.5); totalEmissiveRadiance += vec3(1.0, 0.76, 0.45) * vLicht.x * uNacht * mix(1.0 - smoothstep(0.34, 0.36 + w, q), 0.7, smoothstep(0.3, 0.8, w)); }');
  };
  m.customProgramCacheKey = () => 'schiffe';
  return m;
}

const FORMEN = { feuerschiff, schlepper, plattboden, katamaran, frachtschiff, binnenschiff, kutter, seenotretter, polizeiboot, ausflug, uboot, haffkahn };

export function buildSchiffe(liste: Schiff[]): THREE.Group {
  const gruppe = new THREE.Group(), teile: THREE.BufferGeometry[] = [], tau: number[] = []; gruppe.name = 'schiffe';
  for (const s of liste) {
    const lage = new THREE.Matrix4().makeRotationY((s.psiDeg * Math.PI) / 180).setPosition(s.x, 0, -s.y), L = s.l, B = s.b, farbe = new THREE.Color(), hell = s.art === 'faehre' || s.form === 'katamaran'; let scheibe = 1 + Math.abs(Math.round(s.x * 31 + s.y * 17));
    const dazu = (g: THREE.BufferGeometry, hex: string) => {
      const q = g.index ? g.toNonIndexed() : g, ort = q.getAttribute('position'), n = ort.count, laengs = Array.from({ length: n }, (_, i) => ort.getX(i)), c = new Float32Array(n * 3); farbe.set(hex); q.applyMatrix4(lage);
      for (let i = 0; i < n; i++) c.set([farbe.r, farbe.g, farbe.b], i * 3);
      const an = hex === LATERNE ? 1.5 : !GLAS.has(hex) ? 0 : hell ? 0.8 : (scheibe = (scheibe * 16807) % 2147483647) % 100 < 45 ? 0.6 : 0;
      q.setAttribute('aLicht', new THREE.BufferAttribute(new Float32Array(laengs.flatMap((x) => [an, x])), 2));
      q.setAttribute('color', new THREE.BufferAttribute(c, 3)); q.deleteAttribute('uv'); teile.push(q);
    };
    // x nach vorn, y hoch, z nach Steuerbord
    const kasten = (l: number, h: number, b: number, x: number, y: number, hex: string, z = 0) => dazu(new THREE.BoxGeometry(l, h, b).translate(x, y + h / 2, z), hex);
    const rohr = (a: V, b: V, r0: number, r1: number, hex: string) => {
      const u = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(u), g = new THREE.CylinderGeometry(r1, r0, d.length(), 7).translate(0, d.length() / 2, 0);
      dazu(g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(u.x, u.y, u.z), hex);
    };
    const seil = (a: V, b: V) => { for (const p of [a, b]) { const v = new THREE.Vector3(...p).applyMatrix4(lage); tau.push(v.x, v.y, v.z); } };
    /** Rumpf aus Spanten; breite und bord hängen von t = 0 (Heck) bis 1 (Bug) ab. Gänge: [Anteil der Höhe unten, oben, Farbe] */
    const rumpf = (breite: (t: number) => number, bord: (t: number) => number, gaenge: [number, number, string][], deck: string) => {
      const N = 16, tief = -0.5, ort = (t: number, q: number, seite: number): V => [(t - 0.5) * L * (0.93 + 0.07 * q), tief + (bord(t) - tief) * q, (seite * breite(t) * B * (0.8 + 0.2 * Math.sqrt(q))) / 2];
      const netz = (p: number[], hex: string) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); dazu(g, hex); };
      for (const [u, o, hex] of gaenge) {
        const p: number[] = [];
        for (let i = 0; i < N; i++) for (const s2 of [1, -1]) { const a = ort(i / N, u, s2), b = ort((i + 1) / N, u, s2), c = ort((i + 1) / N, o, s2), d = ort(i / N, o, s2); p.push(...(s2 > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).flat()); }
        const h1 = ort(0, u, 1), h2 = ort(0, u, -1), h3 = ort(0, o, -1), h4 = ort(0, o, 1); p.push(...[h1, h3, h2, h1, h4, h3].flat());
        if (breite(1) > 0.05) { const [v1, v2, v3, v4] = [ort(1, u, 1), ort(1, u, -1), ort(1, o, -1), ort(1, o, 1)]; p.push(...[v1, v2, v3, v1, v3, v4].flat()); } // stumpfer Bug der Fähren
        netz(p, hex);
      }
      const p: number[] = []; for (let i = 0; i < N; i++) { const a = ort(i / N, 0.86, 1), b = ort((i + 1) / N, 0.86, 1), c = ort((i + 1) / N, 0.86, -1), d = ort(i / N, 0.86, -1); p.push(...[a, b, c, a, c, d].flat()); }
      netz(p, deck);
    };
    const bau: Bau = { s, dazu, kasten, rohr, seil, rumpf };
    if (s.form) FORMEN[s.form](bau);
    else if (s.art === 'segler') {
      // Marstal-Schoner, Jagt und Galease: völliger Bug, deutlicher Sprung, plattes Heck
      const bord = (t: number) => 1.5 + L * 0.028 + 1.5 * (t - 0.42) ** 2 * 3.2, holz = '#a87a45', dunkel = '#6b4a2b', d = Math.min(1, L / 21); // d: Rundhölzer kleiner Boote dünner
      rumpf((t) => Math.min(1, 0.68 + t * 1.1) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.55) / 0.45) ** 2.4)), bord, [[0, 0.26, '#5b2a22'], [0.26, 0.8, s.farbe], [0.8, 0.88, '#e9e4d4'], [0.88, 1, s.farbe]], '#b59a6e');
      const yB = bord(1), yM = bord(0.5) - 0.3;
      rohr([L * 0.44, yB - 0.2, 0], [L * 0.5 + L * 0.2, yB + L * 0.055, 0], 0.17 * d, 0.09 * d, holz);
      kasten(L * 0.13, 1.25, B * 0.46, -L * 0.3, yM, '#f0ebdd'); kasten(L * 0.14, 0.12, B * 0.5, -L * 0.3, yM + 1.25, dunkel); kasten(L * 0.1, 0.35, B * 0.47, -L * 0.3, yM + 0.6, '#1d262d');
      kasten(L * 0.12, 0.6, B * 0.4, L * 0.02, yM, dunkel); kasten(L * 0.05, 0.75, B * 0.3, L * 0.33, yM + 0.1, dunkel);
      const masten = s.masten === 1 ? [[0.12, 1]] : s.masten === 3 ? [[0.27, 0.94], [0.02, 1], [-0.24, 0.86]] : [[0.2, 1], [-0.2, 0.82]];
      const top: V[] = [];
      masten.forEach(([wo, wie], m) => {
        const x = wo * L, H = L * 0.86 * wie, y0 = yM - 0.3, f = 0.62 * H, bl = L * (s.masten === 1 ? 0.5 : 0.27);
        rohr([x, y0, 0], [x - H * 0.02, y0 + H * 0.72, 0], 0.2 * d, 0.15 * d, holz); rohr([x - H * 0.015, y0 + H * 0.66, 0], [x - H * 0.03, y0 + H, 0], 0.11 * d, 0.05 * d, holz);
        // Baum und Gaffel, das Segel dazwischen aufgetucht
        rohr([x - 0.2, y0 + 1.9, 0], [x - bl, y0 + 2.3, 0], 0.12 * d, 0.09 * d, holz); rohr([x - 0.2, y0 + 2.4, 0], [x - bl * 0.92, y0 + 2.75, 0], 0.27 * d, 0.16 * d, m % 2 ? '#d9cdb0' : '#8d4a35');
        rohr([x - 0.2, y0 + 2.7, 0], [x - bl * 0.8, y0 + 3.15, 0], 0.09 * d, 0.07 * d, holz);
        const wt: V = [x - H * 0.02, y0 + H * 0.68, 0], tt: V = [x - H * 0.03, y0 + H, 0]; top.push(tt);
        for (const z of [1, -1]) { for (const v of [-1.3, -0.4, 0.5]) seil([x + v, bord(0.5 + wo) - 0.1, z * B * 0.47], wt); seil([x - 1.6, bord(0.5 + wo) - 0.1, z * B * 0.47], tt); for (let k = 1; k < 8; k++) { const q = k / 11, zz = z * B * 0.47 * (1 - q), y = bord(0.5 + wo) + (wt[1] - bord(0.5 + wo)) * q; seil([x - 1.3 * (1 - q), y, zz], [x + 0.5 * (1 - q), y, zz]); } }
        seil([x - bl, y0 + 2.3, 0], [x - H * 0.02, y0 + f, 0]);
      });
      seil(top[0], [L * 0.69, yB + L * 0.054, 0]); seil([top[0][0], top[0][1] * 0.72, 0], [L * 0.58, yB + L * 0.02, 0]); seil([top[0][0], top[0][1] * 0.72, 0], [L * 0.49, yB, 0]);
      for (let i = 1; i < top.length; i++) seil(top[i - 1], top[i]); seil(top[top.length - 1], [-L * 0.5, bord(0), 0]);
      heckflagge(bau, -L * 0.5, bord(0), holz);
    } else if (s.art === 'dampfer') {
      // Salondampfer „Alexandra“ (1908): 36,96 × 7,17 m (Deutsche Digitale Bibliothek); Aufbauten und Farben geschätzt
      const bord = (t: number) => 2.1 + 3.4 * (t - 0.45) ** 2, weiss = '#f0eee6', holz = '#9a6a3a', glas = '#22303a';
      rumpf((t) => Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.6) / 0.4) ** 2.2)) * Math.min(1, 0.62 + t * 1.6), bord, [[0, 0.22, '#7a2a26'], [0.22, 0.84, s.farbe], [0.84, 1, weiss]], '#b08a58');
      const D = 1.9;
      kasten(L * 0.6, 2.1, B * 0.66, -L * 0.06, D, weiss); for (const z of [1, -1]) for (let i = 0; i < 11; i++) kasten(1, 0.8, 0.1, L * (-0.33 + i * 0.054), D + 0.9, glas, z * B * 0.33);
      kasten(L * 0.66, 0.14, B * 0.92, -L * 0.06, D + 2.1, weiss); kasten(2.6, 2, B * 0.42, L * 0.14, D + 2.24, holz); kasten(2.7, 0.7, B * 0.43, L * 0.14, D + 3.2, glas); kasten(3.2, 0.12, B * 0.52, L * 0.14, D + 4.24, weiss);
      rohr([L * 0.03, D + 2.2, 0], [L * 0.01, D + 8, 0], 0.62, 0.58, s.schlot ?? '#d9a441'); rohr([L * 0.0125, D + 7.3, 0], [L * 0.01, D + 8.05, 0], 0.62, 0.61, '#1c1f22');
      for (const [x, h] of [[0.3, 12], [-0.32, 11]]) { rohr([L * x, D, 0], [L * x - 0.6, D + h, 0], 0.16, 0.07, holz); for (const z of [1, -1]) seil([L * x - 1.2, D + 0.4, z * B * 0.42], [L * x - 0.55, D + h * 0.9, 0]); }
      seil([L * 0.3 - 0.6, D + 12, 0], [L * 0.5, bord(1), 0]); seil([L * 0.3 - 0.6, D + 12, 0], [-L * 0.32 - 0.6, D + 11, 0]); seil([-L * 0.32 - 0.6, D + 11, 0], [-L * 0.5, bord(0), 0]);
      for (const z of [1, -1]) for (const y of [0.5, 1]) seil([-L * 0.38, D + 2.24 + y, z * B * 0.45], [L * 0.26, D + 2.24 + y, z * B * 0.45]);
    } else if (s.art === 'rahsegler') {
      // Dreimaster mit Rahen, die Segel aufgetucht: Großmast 54 m bei 97 m Länge über alles (Rickmer Rickmers, yacht.de, gelesen 2026-12-28); alles andere geschätzt.
      // masten 2: am hinteren Mast nur Gaffelsegel (Bark), sonst Rahen an allen drei Masten (Vollschiff)
      const bord = (t: number) => 3.9 + 5 * (t - 0.42) ** 2, holz = '#b98a4e', weiss = '#efece2', yD = bord(0.5) - 0.4;
      rumpf((t) => Math.min(1, 0.55 + t * 1.8) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.62) / 0.38) ** 2)), bord, [[0, 0.2, '#7a2a26'], [0.2, 0.86, s.farbe], [0.86, 1, weiss]], '#b59a6e');
      const spitze: V = [L * 0.6, bord(1) + 4.5, 0]; rohr([L * 0.46, bord(1) - 0.3, 0], spitze, 0.4, 0.16, holz);
      for (const [x, l] of [[-0.36, 0.14], [-0.06, 0.12], [0.36, 0.1]]) { kasten(L * l, 2, B * 0.5, L * x, yD, weiss); kasten(L * l * 1.05, 0.15, B * 0.56, L * x, yD + 2, holz); }
      const koepfe: V[] = [], H0 = L * 0.6;
      ([[0.24, 0.95], [-0.04, 1], [-0.3, 0.86]] as const).forEach(([wo, wie], m) => {
        const x = wo * L, H = H0 * wie, k: V = [x - H * 0.035, H, 0], am = (q: number): V => [x - H * 0.035 * q, yD + (H - yD) * q, 0]; koepfe.push(k);
        rohr([x, yD, 0], am(0.42), 0.42, 0.36, holz); rohr(am(0.4), am(0.72), 0.27, 0.2, holz); rohr(am(0.7), k, 0.15, 0.07, holz);
        const bark = s.masten === 2 && m === 2;
        if (bark) { rohr([x - 0.3, yD + 2.6, 0], [x - L * 0.17, yD + 3.2, 0], 0.2, 0.14, holz); rohr([x - 0.3, yD + 3.3, 0], [x - L * 0.15, yD + 3.8, 0], 0.4, 0.22, weiss); rohr(am(0.36), [x - L * 0.12, yD + H * 0.46, 0], 0.16, 0.1, holz); }
        else for (const [q, l] of [[0.24, 1.9], [0.4, 1.7], [0.5, 1.55], [0.64, 1.3], [0.78, 1]]) { const p = am(q), z = (B * l) / 2; rohr([p[0] + 0.5, p[1], -z], [p[0] + 0.5, p[1], z], 0.17, 0.17, holz); rohr([p[0] + 0.6, p[1] + 0.3, -z * 0.92], [p[0] + 0.6, p[1] + 0.3, z * 0.92], 0.24, 0.24, weiss); }
        for (const z of [1, -1]) for (const [q, d] of [[0.4, -1], [0.4, 0.4], [0.4, 1.6], [0.72, -2.4], [0.98, -3.4]]) seil([x - 1 + d, bord(0.5 + wo), z * B * 0.48], am(q));
      });
      seil(koepfe[0], spitze); seil([koepfe[0][0], koepfe[0][1] * 0.72, 0], [L * 0.54, bord(1) + 2, 0]); seil([koepfe[0][0], koepfe[0][1] * 0.44, 0], [L * 0.49, bord(1), 0]);
      for (const i of [1, 2]) { seil([koepfe[i][0], koepfe[i][1], 0], [koepfe[i - 1][0], koepfe[i - 1][1] * 0.74, 0]); seil([koepfe[i][0], koepfe[i][1] * 0.72, 0], [koepfe[i - 1][0], koepfe[i - 1][1] * 0.42, 0]); }
      seil(koepfe[2], [-L * 0.5, bord(0), 0]);
    } else if (s.art === 'frachter') {
      // Stückgutfrachter „Cap San Diego“: 159,4 × 21,4 m, Baujahr 1961/62 (hamburg.de, gelesen 2026-12-28); Aufteilung, Höhen und Ladegeschirr geschätzt
      const bord = (t: number) => 7 + 10 * (t - 0.4) ** 2 * (t > 0.4 ? 1.1 : 0.6), weiss = '#f1f1ec', rot = '#a83a30', glas = '#25323b', D = 6.9;
      rumpf((t) => Math.min(1, 0.6 + t * 2.4) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.62) / 0.38) ** 1.7)), bord, [[0, 0.16, rot], [0.16, 1, s.farbe]], '#8d5a45');
      // Aufbau hinter der Mitte in Stufen, vorn abgerundet gedacht; Fensterbänder
      for (const [l, b, y, h] of [[0.25, 0.86, 0, 2.7], [0.21, 0.8, 2.7, 2.6], [0.17, 0.74, 5.3, 2.6], [0.1, 0.68, 7.9, 2.6]]) { kasten(L * l, h, B * b, -L * 0.12 + L * (0.25 - l) * 0.18, D + y, weiss); kasten(L * l * 0.94, 0.7, B * b + 0.12, -L * 0.12 + L * (0.25 - l) * 0.18, D + y + 1.2, glas); kasten(L * l + 1, 0.16, B * b + 1.2, -L * 0.12 + L * (0.25 - l) * 0.18, D + y + h, weiss); }
      kasten(L * 0.045, 5.4, B * 0.3, -L * 0.17, D + 10.4, weiss); kasten(L * 0.046, 1.8, B * 0.31, -L * 0.17, D + 13.4, rot);
      for (const x of [0.36, 0.25, 0.13, 0.03, -0.31, -0.41]) kasten(L * 0.065, 1.1, B * 0.4, L * x, D, '#6f7a78');
      for (const [x, h] of [[0.305, 19], [0.19, 22], [0.075, 19], [-0.36, 18]]) {
        for (const z of [1, -1]) { rohr([L * x, D, z * B * 0.2], [L * x, D + h, z * B * 0.13], 0.42, 0.26, weiss); for (const d of [1, -1]) { rohr([L * x + d, D + 1.5, z * B * 0.2], [L * x + d * L * 0.045, D + h * 0.82, z * B * 0.2], 0.2, 0.13, '#d9b56a'); seil([L * x, D + h, z * B * 0.13], [L * x + d * L * 0.045, D + h * 0.82, z * B * 0.2]); } }
        kasten(0.8, 0.6, B * 0.34, L * x, D + h * 0.84, weiss);
      }
      seil([L * 0.305, D + 19, 0], [L * 0.49, bord(1), 0]);
    } else {
      // Inselfähre: vorn und achtern Klappen, offenes Autodeck zwischen hohen Seiten, Salon und Brücke darüber
      const form = (t: number) => Math.min(1, 0.72 + 3.2 * Math.min(t, 1 - t)), D = 2.9, weiss = '#eef0ef', glas = '#1b2730';
      rumpf(form, () => D, [[0, 0.24, '#7a2a26'], [0.24, 0.72, s.farbe], [0.72, 1, weiss]], '#5d6a68');
      for (const z of [1, -1]) { kasten(L * 0.66, 2.3, 0.35, -L * 0.02, D - 0.3, weiss, z * (B / 2 - 0.3)); for (let i = 0; i < 9; i++) kasten(1.5, 0.75, 0.42, L * (-0.3 + i * 0.07), D + 0.7, glas, z * (B / 2 - 0.3)); }
      kasten(L * 0.6, 0.25, B * 0.97, -L * 0.02, D + 2, weiss); kasten(L * 0.4, 2.2, B * 0.74, -L * 0.04, D + 2.25, weiss); kasten(L * 0.38, 0.8, B * 0.75, -L * 0.04, D + 3, glas); kasten(L * 0.43, 0.18, B * 0.86, -L * 0.04, D + 4.45, weiss);
      kasten(L * 0.12, 2, B * 0.62, L * 0.08, D + 4.6, weiss); kasten(L * 0.125, 0.85, B * 0.63, L * 0.08, D + 5.4, glas); kasten(L * 0.15, 0.16, B * 0.7, L * 0.08, D + 6.6, weiss);
      rohr([L * 0.07, D + 6.7, 0], [L * 0.055, D + 11, 0], 0.13, 0.06, s.mast ?? weiss); kasten(0.25, 0.2, 2.4, L * 0.062, D + 8.9, weiss); kasten(L * 0.06, 2.6, B * 0.18, -L * 0.15, D + 4.6, s.schlot ?? s.farbe, B * 0.24); kasten(L * 0.06, 2.6, B * 0.18, -L * 0.15, D + 4.6, s.schlot ?? s.farbe, -B * 0.24);
      s.ringe?.forEach((hex, i) => { for (const z of [1, -1]) kasten(L * 0.062, 0.45, B * 0.19, -L * 0.15, D + 6.75 - i * 0.45, hex, z * B * 0.24); });
      kasten(0.4, 3.6, B * 0.56, L * 0.47, D - 1, '#c9ced0'); kasten(0.4, 3.2, B * 0.56, -L * 0.47, D - 1, '#c9ced0');
      for (const z of [1, -1]) for (let i = 0; i < 4; i++) kasten(1.6, 0.8, 0.8, L * (-0.2 + i * 0.05), D + 4.65, '#e8762c', z * B * 0.4);
      // Reling
      for (const z of [1, -1]) for (const y of [0.5, 1]) seil([-L * 0.31, D + 2.25 + y, z * B * 0.48], [L * 0.27, D + 2.25 + y, z * B * 0.48]);
    }
  }
  if (!teile.length) return gruppe;
  const m = new THREE.Mesh(mergeGeometries(teile), schiffsstoff());
  teile.forEach((t) => t.dispose()); m.castShadow = m.receiveShadow = true; m.name = 'schiffsrumpf'; gruppe.add(m);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tau, 3)); gruppe.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#2b2723' })));
  return gruppe;
}
