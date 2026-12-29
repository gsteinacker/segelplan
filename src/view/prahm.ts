import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Ausgedienter Lastkahn als Wellenbrecher (Wackerballig, Luftbild DOP20): rostiger Rumpf, Deck mit Resten der Aufbauten. Umriss aus der Karte, alles darüber geschätzt.
// Nur Bild; als Hindernis zählt der Umriss der Mole.

type P = [number, number];
const nackt = (t: THREE.BufferGeometry, farbe: string) => {
  const n = t.index ? t.toNonIndexed() : t, q = n.getAttribute('position').count, a = new Float32Array(3 * q), c = new THREE.Color(farbe);
  if (n !== t) t.dispose();
  for (let i = 0; i < q; i++) c.toArray(a, 3 * i);
  n.setAttribute('color', new THREE.BufferAttribute(a, 3)); n.deleteAttribute('uv'); return n;
};

export function buildPrahm(umriss: P[], top: number): THREE.Mesh {
  // längste Kante gibt die Richtung vor
  let l = 0, w = 0;
  umriss.forEach(([ax, ay], i) => { const [bx, by] = umriss[(i + 1) % umriss.length], d = Math.hypot(bx - ax, by - ay); if (d > l) { l = d; w = Math.atan2(by - ay, bx - ax); } });
  const mx = umriss.reduce((s, p) => s + p[0], 0) / umriss.length, my = umriss.reduce((s, p) => s + p[1], 0) / umriss.length;
  const quer = umriss.map(([x, y]) => -(x - mx) * Math.sin(w) + (y - my) * Math.cos(w)), b = Math.max(...quer) - Math.min(...quer), t: THREE.BufferGeometry[] = [];
  const quader = (f: string, lx: number, h: number, bz: number, x: number, y: number, z: number) => t.push(nackt(new THREE.BoxGeometry(lx, h, bz).translate(x, y, z), f));
  quader('#6b4a3a', l, 3.4, b, 0, top - 1.95, 0); quader('#4e4038', l + 0.12, 0.35, b + 0.12, 0, 0.12, 0); // Rumpf, dunkler Streifen an der Wasserlinie
  quader('#a39b8c', l - 0.5, 0.06, b - 0.5, 0, top - 0.24, 0);
  for (const s of [-1, 1]) { quader('#7a5442', l, 0.5, 0.22, 0, top, s * (b / 2 - 0.11)); quader('#7a5442', 0.22, 0.5, b, s * (l / 2 - 0.11), top, 0); }
  // Luken in einer Reihe, dazwischen Geröll und Schrott
  const n = Math.max(2, Math.round(l / 9));
  for (let i = 0; i < n; i++) {
    const x = -l / 2 + ((i + 0.5) * l) / n;
    quader('#8b6a55', (l / n) * 0.62, 0.45, b * 0.5, x, top, 0); quader(i % 2 ? '#5d5a54' : '#77705f', (l / n) * 0.56, 0.08, b * 0.44, x, top + 0.2, 0);
    quader('#8f8878', 0.9, 0.5, 0.7, x + (l / n) * 0.42, top - 0.02, (i % 2 ? 1 : -1) * b * 0.22);
  }
  quader('#8d8472', 4.2, 1.3, b * 0.6, l / 2 - 4, top + 0.4, 0);
  const m = new THREE.Mesh(mergeGeometries(t), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  m.position.set(mx, 0, -my); m.rotation.y = w; m.castShadow = m.receiveShadow = true; m.name = 'prahm';
  return m;
}
