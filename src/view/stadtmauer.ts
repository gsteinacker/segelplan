import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Wahrzeichen } from '../hafen/harbor';
import { steinMaterial } from './stein';

// Stadtmauer mit Zinnen und Türmen (Dubrovnik). Verlauf und Grundrisse aus OpenStreetMap (barrier=city_wall), Höhen und Dicke geschätzt.
// Die Krone folgt dem Gelände. Alles in Weltkoordinaten: x nach Osten, y nach Norden, z nach oben.

type P = [number, number];
type P3 = [number, number, number];

export function baueStadtmauer(w: Extract<Wahrzeichen, { art: 'stadtmauer' }>, boden: (x: number, y: number) => number): THREE.Mesh {
  const pos: number[] = [], nor: number[] = [], teile: THREE.BufferGeometry[] = [];
  /** Viereck mit der Vorderseite nach n; falsch herum aufgezogen, würde es von beiden Seiten schwarz */
  const vier = (a: P3, b: P3, c: P3, d: P3, n: P3) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    if ((u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] < 0) [b, d] = [d, b];
    for (const [x, y, z] of [a, b, c, a, c, d]) { pos.push(x, z, -y); nor.push(n[0], n[2], -n[1]); }
  };
  const zinne = (x: number, y: number, z: number, breit: number, a: number) => { const g = new THREE.BoxGeometry(breit, 1.5, 0.6).rotateY(a).translate(x, z + 0.7, -y).toNonIndexed(); g.deleteAttribute('uv'); teile.push(g); };
  // Lauf in Schritte teilen, damit die Krone dem Hang folgt
  const pts: P3[] = [];
  w.zug.forEach(([ax, ay, ah], i) => {
    const [bx, by, bh] = w.zug[(i + 1) % w.zug.length], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 14));
    for (let k = 0; k < n; k++) { const u = k / n, x = ax + (bx - ax) * u, y = ay + (by - ay) * u; pts.push([x, y, Math.max(1.3, boden(x, y)) + ah + (bh - ah) * u]); }
  });
  // Krone glätten: ein Wehrgang hat Stufen, aber keine Zacken
  for (let r = 0; r < 2; r++) { const z = pts.map((p) => p[2]); pts.forEach((p, i) => { p[2] = Math.max(z[i] - 1, (z[(i + z.length - 1) % z.length] + 2 * z[i] + z[(i + 1) % z.length]) / 4); }); }
  const um = Math.sign(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) || 1;
  // Innenkante auf Gehrung
  const innen = pts.map((p, i): P => {
    const v = pts[(i + pts.length - 1) % pts.length], n = pts[(i + 1) % pts.length], e = (a: P3, b: P3): P => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-((b[1] - a[1]) / l) * um, ((b[0] - a[0]) / l) * um]; };
    const a = e(v, p), b = e(p, n), m: P = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...m) || 1, k = Math.min(1.6, 1 / Math.max(0.3, (m[0] * a[0] + m[1] * a[1]) / l));
    return [p[0] + (m[0] / l) * w.dick * k, p[1] + (m[1] / l) * w.dick * k];
  });
  pts.forEach((a, i) => {
    const j = (i + 1) % pts.length, b = pts[j], [cx, cy] = innen[j], [dx, dy] = innen[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n: P3 = [((b[1] - a[1]) / l) * um, (-(b[0] - a[0]) / l) * um, 0], tief = -3;
    vier([a[0], a[1], tief], [b[0], b[1], tief], [b[0], b[1], b[2]], [a[0], a[1], a[2]], n);
    vier([dx, dy, tief], [cx, cy, tief], [cx, cy, b[2]], [dx, dy, a[2]], [-n[0], -n[1], 0]);
    vier([a[0], a[1], a[2]], [b[0], b[1], b[2]], [cx, cy, b[2]], [dx, dy, a[2]], [0, 0, 1]);
    const m = Math.floor(l / 2.6), dreh = Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (let k = 0; k < m; k++) { const u = (k + 0.5) / m; zinne(a[0] + (b[0] - a[0]) * u - n[0] * 0.3, a[1] + (b[1] - a[1]) * u - n[1] * 0.3, a[2] + (b[2] - a[2]) * u, 1.5, dreh); }
  });
  for (const t of w.tuerme) {
    const mx = t.pts.reduce((s, p) => s + p[0], 0) / t.pts.length, my = t.pts.reduce((s, p) => s + p[1], 0) / t.pts.length, z = Math.max(1.3, boden(mx, my)) + t.h, k = t.kranz ? 1.1 : 1;
    const dreh = Math.sign(t.pts.reduce((s, p, i) => { const q = t.pts[(i + 1) % t.pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) || 1;
    const ring = (f: number, von: number, bis: number) => t.pts.forEach(([ax, ay], i) => {
      const [bx, by] = t.pts[(i + 1) % t.pts.length], l = Math.hypot(bx - ax, by - ay) || 1, q = (x: number, y: number, h: number): P3 => [mx + (x - mx) * f, my + (y - my) * f, h];
      vier(q(ax, ay, von), q(bx, by, von), q(bx, by, bis), q(ax, ay, bis), [((by - ay) / l) * dreh, (-(bx - ax) / l) * dreh, 0]);
    });
    if (t.kranz) { ring(1, -3, z - 5); ring(k, z - 5.4, z); } else ring(1, -3, z);
    const deckel = (h: number) => { const g = new THREE.ShapeGeometry(new THREE.Shape(t.pts.map(([x, y]) => new THREE.Vector2(mx + (x - mx) * k, my + (y - my) * k)))).rotateX(-Math.PI / 2).translate(0, h, 0).toNonIndexed(); g.deleteAttribute('uv'); teile.push(g); };
    deckel(z - 0.05); if (t.kranz) deckel(z - 5.4);
    // Zinnen ringsum in gleichem Abstand, auch über kurze Kanten hinweg
    let rest = 1.3;
    t.pts.forEach(([ax, ay], i) => { const [bx, by] = t.pts[(i + 1) % t.pts.length], l = Math.hypot(bx - ax, by - ay) * k; for (; rest < l; rest += 2.6) { const u = rest / l, f = k - 0.3 / Math.max(4, Math.hypot(ax - mx, ay - my)); zinne(mx + (ax + (bx - ax) * u - mx) * f, my + (ay + (by - ay) * u - my) * f, z, 1.4, Math.atan2(by - ay, bx - ax)); } rest -= l; });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); teile.push(g);
  const m = new THREE.Mesh(mergeGeometries(teile), steinMaterial('#d6c8a8')); teile.forEach((q) => q.dispose());
  m.name = 'stadtmauer'; m.castShadow = m.receiveShadow = true;
  return m;
}
