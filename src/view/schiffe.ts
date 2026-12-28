import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Schiff } from '../hafen/harbor';

// Große Schiffe am Kai: alte Holzsegler mit Gaffeltakelung und Inselfähren. Bauform nach Fotos aus Faaborg (visitdenmark.com, commons.wikimedia.org, gesehen
// 2026-12-27), Einzelheiten und Maße geschätzt. Alle Schiffe eines Hafens stecken in einem Netz, dazu das Tauwerk als Linien: zwei Zeichenaufrufe.

type V = [number, number, number];

export function buildSchiffe(liste: Schiff[]): THREE.Group {
  const gruppe = new THREE.Group(), teile: THREE.BufferGeometry[] = [], tau: number[] = []; gruppe.name = 'schiffe';
  for (const s of liste) {
    const lage = new THREE.Matrix4().makeRotationY((s.psiDeg * Math.PI) / 180).setPosition(s.x, 0, -s.y), L = s.l, B = s.b, farbe = new THREE.Color();
    const dazu = (g: THREE.BufferGeometry, hex: string) => {
      const q = (g.index ? g.toNonIndexed() : g).applyMatrix4(lage), n = q.getAttribute('position').count, c = new Float32Array(n * 3); farbe.set(hex);
      for (let i = 0; i < n; i++) c.set([farbe.r, farbe.g, farbe.b], i * 3);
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
        netz(p, hex);
      }
      const p: number[] = []; for (let i = 0; i < N; i++) { const a = ort(i / N, 0.86, 1), b = ort((i + 1) / N, 0.86, 1), c = ort((i + 1) / N, 0.86, -1), d = ort(i / N, 0.86, -1); p.push(...[a, b, c, a, c, d].flat()); }
      netz(p, deck);
    };
    if (s.art === 'segler') {
      // Marstal-Schoner, Jagt und Galease: völliger Bug, deutlicher Sprung, plattes Heck
      const bord = (t: number) => 1.5 + L * 0.028 + 1.5 * (t - 0.42) ** 2 * 3.2, holz = '#a87a45', dunkel = '#6b4a2b';
      rumpf((t) => Math.min(1, 0.68 + t * 1.1) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.55) / 0.45) ** 2.4)), bord, [[0, 0.26, '#5b2a22'], [0.26, 0.8, s.farbe], [0.8, 0.88, '#e9e4d4'], [0.88, 1, s.farbe]], '#b59a6e');
      const yB = bord(1), yM = bord(0.5) - 0.3;
      rohr([L * 0.44, yB - 0.2, 0], [L * 0.5 + L * 0.2, yB + L * 0.055, 0], 0.17, 0.09, holz);
      kasten(L * 0.13, 1.25, B * 0.46, -L * 0.3, yM, '#f0ebdd'); kasten(L * 0.14, 0.12, B * 0.5, -L * 0.3, yM + 1.25, dunkel); kasten(L * 0.1, 0.35, B * 0.47, -L * 0.3, yM + 0.6, '#1d262d');
      kasten(L * 0.12, 0.6, B * 0.4, L * 0.02, yM, dunkel); kasten(L * 0.05, 0.75, B * 0.3, L * 0.33, yM + 0.1, dunkel);
      const masten = s.masten === 1 ? [[0.12, 1]] : s.masten === 3 ? [[0.27, 0.94], [0.02, 1], [-0.24, 0.86]] : [[0.2, 1], [-0.2, 0.82]];
      const top: V[] = [];
      masten.forEach(([wo, wie], m) => {
        const x = wo * L, H = L * 0.86 * wie, y0 = yM - 0.3, f = 0.62 * H, bl = L * (s.masten === 1 ? 0.5 : 0.27);
        rohr([x, y0, 0], [x - H * 0.02, y0 + H * 0.72, 0], 0.2, 0.15, holz); rohr([x - H * 0.015, y0 + H * 0.66, 0], [x - H * 0.03, y0 + H, 0], 0.11, 0.05, holz);
        // Baum und Gaffel, das Segel dazwischen aufgetucht
        rohr([x - 0.2, y0 + 1.9, 0], [x - bl, y0 + 2.3, 0], 0.12, 0.09, holz); rohr([x - 0.2, y0 + 2.4, 0], [x - bl * 0.92, y0 + 2.75, 0], 0.27, 0.16, m % 2 ? '#d9cdb0' : '#8d4a35');
        rohr([x - 0.2, y0 + 2.7, 0], [x - bl * 0.8, y0 + 3.15, 0], 0.09, 0.07, holz);
        const wt: V = [x - H * 0.02, y0 + H * 0.68, 0], tt: V = [x - H * 0.03, y0 + H, 0]; top.push(tt);
        for (const z of [1, -1]) { for (const d of [-1.3, -0.4, 0.5]) seil([x + d, bord(0.5 + wo) - 0.1, z * B * 0.47], wt); seil([x - 1.6, bord(0.5 + wo) - 0.1, z * B * 0.47], tt); for (let k = 1; k < 8; k++) { const q = k / 11, zz = z * B * 0.47 * (1 - q), y = bord(0.5 + wo) + (wt[1] - bord(0.5 + wo)) * q; seil([x - 1.3 * (1 - q), y, zz], [x + 0.5 * (1 - q), y, zz]); } }
        seil([x - bl, y0 + 2.3, 0], [x - H * 0.02, y0 + f, 0]);
      });
      seil(top[0], [L * 0.69, yB + L * 0.054, 0]); seil([top[0][0], top[0][1] * 0.72, 0], [L * 0.58, yB + L * 0.02, 0]); seil([top[0][0], top[0][1] * 0.72, 0], [L * 0.49, yB, 0]);
      for (let i = 1; i < top.length; i++) seil(top[i - 1], top[i]); seil(top[top.length - 1], [-L * 0.5, bord(0), 0]);
      // Dannebrog am Heck
      const x = -L * 0.5, y = bord(0); rohr([x, y - 0.2, 0], [x - 0.7, y + 3.2, 0], 0.05, 0.04, holz); kasten(1.7, 1.1, 0.04, x - 1.45, y + 1.9, '#c8202f'); kasten(0.2, 1.12, 0.06, x - 1.15, y + 1.89, '#f4f2ec'); kasten(1.72, 0.2, 0.06, x - 1.45, y + 2.35, '#f4f2ec');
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
    } else {
      // Inselfähre: vorn und achtern Klappen, offenes Autodeck zwischen hohen Seiten, Salon und Brücke darüber
      const form = (t: number) => Math.min(1, 0.72 + 3.2 * Math.min(t, 1 - t)), D = 2.9, weiss = '#eef0ef', glas = '#1b2730';
      rumpf(form, () => D, [[0, 0.24, '#7a2a26'], [0.24, 0.72, s.farbe], [0.72, 1, weiss]], '#5d6a68');
      for (const z of [1, -1]) { kasten(L * 0.66, 2.3, 0.35, -L * 0.02, D - 0.3, weiss, z * (B / 2 - 0.3)); for (let i = 0; i < 9; i++) kasten(1.5, 0.75, 0.42, L * (-0.3 + i * 0.07), D + 0.7, glas, z * (B / 2 - 0.3)); }
      kasten(L * 0.6, 0.25, B * 0.97, -L * 0.02, D + 2, weiss); kasten(L * 0.4, 2.2, B * 0.74, -L * 0.04, D + 2.25, weiss); kasten(L * 0.38, 0.8, B * 0.75, -L * 0.04, D + 3, glas); kasten(L * 0.43, 0.18, B * 0.86, -L * 0.04, D + 4.45, weiss);
      kasten(L * 0.12, 2, B * 0.62, L * 0.08, D + 4.6, weiss); kasten(L * 0.125, 0.85, B * 0.63, L * 0.08, D + 5.4, glas); kasten(L * 0.15, 0.16, B * 0.7, L * 0.08, D + 6.6, weiss);
      rohr([L * 0.07, D + 6.7, 0], [L * 0.055, D + 11, 0], 0.13, 0.06, weiss); kasten(0.25, 0.2, 2.4, L * 0.062, D + 8.9, weiss); kasten(L * 0.06, 2.6, B * 0.18, -L * 0.15, D + 4.6, s.schlot ?? s.farbe, B * 0.24); kasten(L * 0.06, 2.6, B * 0.18, -L * 0.15, D + 4.6, s.schlot ?? s.farbe, -B * 0.24);
      kasten(0.4, 3.6, B * 0.56, L * 0.47, D - 1, '#c9ced0'); kasten(0.4, 3.2, B * 0.56, -L * 0.47, D - 1, '#c9ced0');
      for (const z of [1, -1]) for (let i = 0; i < 4; i++) kasten(1.6, 0.8, 0.8, L * (-0.2 + i * 0.05), D + 4.65, '#e8762c', z * B * 0.4);
      // Reling
      for (const z of [1, -1]) for (const y of [0.5, 1]) seil([-L * 0.31, D + 2.25 + y, z * B * 0.48], [L * 0.27, D + 2.25 + y, z * B * 0.48]);
    }
  }
  if (!teile.length) return gruppe;
  const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));
  teile.forEach((t) => t.dispose()); m.castShadow = m.receiveShadow = true; m.name = 'schiffsrumpf'; gruppe.add(m);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tau, 3)); gruppe.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#2b2723' })));
  return gruppe;
}
