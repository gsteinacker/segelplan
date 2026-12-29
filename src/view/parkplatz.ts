import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hoeheAt, type Harbor } from '../hafen/harbor';

// Parkende Autos, Boote an Land und Bootskräne. Lage und Ausrichtung der Reihen aus dem Hafenplan (dort steht die Herkunft), Farben und einzelne Wagen erfunden.
// Je Art eine Form, die vielfach gezeichnet wird: ein Zeichenaufruf für alle Autos und einer für alle Boote eines Hafens.

type P = [number, number];
/** Punkte in m im Plan; „dreh“ ist die Richtung von Motorhaube oder Bug in Grad gegen den Uhrzeigersinn von Ost */
export type Abstellplatz =
  /** n Stück ab x, y im Schritt a; „frei“: Anteil leerer Plätze */
  | { art: 'autos' | 'boote'; x: number; y: number; n: number; a: P; dreh: number; frei?: number }
  /** fahrbares Portal, das Boote in Gurten aus dem Wasser hebt */
  | { art: 'bootskran'; x: number; y: number; dreh: number };

// häufige Lackfarben: überwiegend Grau, Schwarz und Weiß
const LACK = ['#23272b', '#23272b', '#5b6166', '#8d9397', '#b9bdbf', '#eceeec', '#eceeec', '#2c4a78', '#1d2f4d', '#a02a24', '#6f7d86', '#3a4a40'];
const RUMPF = ['#ffffff', '#ffffff', '#f4efe2', '#e6ebee', '#c4d2de', '#ead9bf'];

const farbig = (t: THREE.BufferGeometry, farbe: string) => {
  const n = t.index ? t.toNonIndexed() : t, q = n.getAttribute('position').count, a = new Float32Array(3 * q), c = new THREE.Color(farbe);
  if (n !== t) t.dispose();
  for (let i = 0; i < q; i++) c.toArray(a, 3 * i);
  n.setAttribute('color', new THREE.BufferAttribute(a, 3)); n.deleteAttribute('uv'); return n;
};
const quader = (l: number, h: number, b: number, x: number, y: number, z = 0) => new THREE.BoxGeometry(l, h, b).translate(x, y, z);
/** Umriss von der Seite (x voraus, y hoch), auf die Breite b gezogen; oben um „ein“ je Seite schmaler */
const profil = (pts: P[], b: number, ein = 0) => {
  const t = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: b, bevelEnabled: false, steps: 1 }).translate(0, 0, -b / 2), p = t.getAttribute('position');
  if (ein) { const u = Math.min(...pts.map((q) => q[1])), o = Math.max(...pts.map((q) => q[1])); for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - Math.sign(p.getZ(i)) * ein * ((p.getY(i) - u) / (o - u))); t.computeVertexNormals(); }
  return t;
};

/** Kompaktwagen, 4,3 m lang, 1,8 m breit, 1,46 m hoch (übliche Maße); Weiß nimmt die Lackfarbe an */
function auto(): THREE.BufferGeometry {
  const t = [
    farbig(profil([[-2.1, 0.32], [-2.14, 0.62], [-2.05, 0.92], [0.95, 0.9], [1.85, 0.76], [2.12, 0.58], [2.14, 0.3]], 1.78, 0.05), '#ffffff'),
    farbig(profil([[-1.95, 0.9], [-1.5, 1.38], [0.15, 1.4], [1.02, 0.88]], 1.62, 0.17), '#1c242b'),
    farbig(quader(1.62, 0.06, 1.3, -0.68, 1.42), '#ffffff'),
    farbig(quader(0.03, 0.12, 0.36, 2.1, 0.62, 0.62), '#f3f1e6'), farbig(quader(0.03, 0.12, 0.36, 2.1, 0.62, -0.62), '#f3f1e6'),
    farbig(quader(0.03, 0.13, 0.32, -2.12, 0.74, 0.66), '#8c1f1a'), farbig(quader(0.03, 0.13, 0.32, -2.12, 0.74, -0.66), '#8c1f1a'),
  ];
  for (const x of [-1.3, 1.32]) for (const z of [-0.78, 0.78]) t.push(farbig(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10).rotateX(Math.PI / 2).translate(x, 0.32, z), '#15171a'), farbig(new THREE.CylinderGeometry(0.19, 0.19, 0.23, 8).rotateX(Math.PI / 2).translate(x, 0.32, z), '#9aa0a4'));
  const g = mergeGeometries(t); t.forEach((x) => x.dispose()); return g;
}

/** Fahrtenboot von 9,5 m auf dem Lagerbock, Mast gelegt; Kiel, Ruder und Stützen vereinfacht */
function landlieger(): THREE.BufferGeometry {
  const L = 9.5, B = 3.1, unten = 1.65, n = 12, t: THREE.BufferGeometry[] = [], rot: number[] = [], weiss: number[] = [], deck: number[] = [];
  const spant = (i: number) => { const u = i / n, b = (B / 2) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.3 + 0.7 * (1 - u))), 0.75) * (u < 0.999 ? 1 : 0), kiel = unten + 0.75 * Math.pow(Math.abs(u - 0.45) / 0.55, 2.2); return { x: -L / 2 + L * u, b: u > 0.999 ? 0.02 : b, kiel, wl: unten + 0.8, f: unten + 1.75 + 0.25 * u }; };
  const viereck = (z: number[], a: number[], b: number[], c: number[], d: number[]) => z.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < n; i++) {
    const p = spant(i), q = spant(i + 1);
    for (const s of [1, -1]) {
      viereck(rot, [p.x, p.kiel, 0], [p.x, p.wl, s * p.b * 0.88], [q.x, q.wl, s * q.b * 0.88], [q.x, q.kiel, 0]);
      viereck(weiss, [p.x, p.wl, s * p.b * 0.88], [p.x, p.f, s * p.b], [q.x, q.f, s * q.b], [q.x, q.wl, s * q.b * 0.88]);
    }
    viereck(deck, [p.x, p.f, p.b], [p.x, p.f, -p.b], [q.x, q.f, -q.b], [q.x, q.f, q.b]);
  }
  const h = spant(0);
  viereck(weiss, [h.x, h.wl, h.b * 0.88], [h.x, h.f, h.b], [h.x, h.f, -h.b], [h.x, h.wl, -h.b * 0.88]);
  rot.push(h.x, h.kiel, 0, h.x, h.wl, h.b * 0.88, h.x, h.wl, -h.b * 0.88);
  for (const [z, f] of [[rot, '#7d3a33'], [weiss, '#ffffff'], [deck, '#d9d4c6']] as [number[], string][]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(z, 3)); g.computeVertexNormals(); t.push(farbig(g, f)); }
  t.push(farbig(profil([[-1.0, 0.3], [-0.6, unten + 0.2], [1.0, unten + 0.2], [0.55, 0.3]], 0.2), '#7d3a33'), farbig(quader(0.45, 1.4, 0.08, -L / 2 + 0.7, unten + 0.1), '#7d3a33'));
  t.push(farbig(profil([[-1.3, unten + 1.8], [-1.2, unten + 2.3], [1.6, unten + 2.25], [2.6, unten + 1.9]], 1.7, 0.2), '#f2f0ea'), farbig(quader(2.2, 0.16, 1.56, 0.1, unten + 2.08), '#1f2a33'), farbig(quader(L * 1.1, 0.14, 0.14, 0, unten + 2.55), '#b8bcbe'));
  for (const x of [-1.9, 1.9]) { t.push(farbig(quader(0.12, 0.12, 2.4, x, 0.12), '#5b4a3a')); for (const s of [-1, 1]) t.push(farbig(quader(0.09, 2.2, 0.09, x, 1.15, s * 1.1), '#3f5d80')); }
  for (const s of [-0.5, 0.5]) t.push(farbig(quader(4, 0.14, 0.14, 0, 0.2, s), '#3f5d80'));
  const g = mergeGeometries(t); t.forEach((x) => x.dispose()); return g;
}

/** Portal auf vier Rädern, rund 6 m im Lichten und 7 m hoch, Maße geschätzt */
function bootskran(): THREE.BufferGeometry {
  const blau = '#2f62a3', t: THREE.BufferGeometry[] = [];
  for (const z of [-3, 3]) {
    t.push(farbig(quader(7, 0.4, 0.4, 0, 1.1, z), blau), farbig(quader(7, 0.45, 0.4, 0, 6.8, z), blau));
    for (const x of [-3.1, 3.1]) t.push(farbig(quader(0.38, 5.7, 0.38, x, 3.9, z), blau), farbig(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 14).rotateX(Math.PI / 2).translate(x, 0.55, z), '#1b1d1f'));
    for (const x of [-1.7, 1.7]) t.push(farbig(quader(0.05, 2.9, 0.05, x, 5.2, z * 0.8), '#22262a'));
  }
  for (const x of [-1.7, 1.7]) t.push(farbig(quader(0.25, 0.04, 4.8, x, 3.75), '#c9b23a'));
  t.push(farbig(quader(0.45, 0.45, 6.4, -3.1, 6.8), blau), farbig(quader(1.6, 1.1, 0.8, -1.6, 1.85, 3.1), '#e8e6df'));
  const g = mergeGeometries(t); t.forEach((x) => x.dispose()); return g;
}

export function buildAbstellplaetze(h: Harbor): THREE.Group {
  const g = new THREE.Group(); g.name = 'abstellplaetze';
  const top = h.areas.find((a) => a.kind === 'land')?.top ?? 1.3, stoff = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide });
  let saat = 11; const zufall = () => { saat = (saat * 16807) % 2147483647; return saat / 2147483647; };
  const o = new THREE.Object3D(), c = new THREE.Color();
  for (const [art, form, farben] of [['autos', auto, LACK], ['boote', landlieger, RUMPF], ['bootskran', bootskran, ['#ffffff']]] as const) {
    const orte: { x: number; y: number; w: number; s: number }[] = [];
    for (const e of h.abstellplatz ?? []) {
      if (e.art !== art) continue;
      const w = (e.dreh * Math.PI) / 180;
      if (e.art === 'bootskran') { orte.push({ x: e.x, y: e.y, w, s: 1 }); continue; }
      // ein wenig schief und versetzt, jedes zweite Auto rückwärts eingeparkt
      for (let i = 0; i < e.n; i++) if (zufall() >= (e.frei ?? 0)) orte.push({ x: e.x + e.a[0] * i + 0.3 * (zufall() - 0.5), y: e.y + e.a[1] * i + 0.3 * (zufall() - 0.5), w: w + 0.06 * (zufall() - 0.5) + (art === 'autos' && zufall() < 0.35 ? Math.PI : 0), s: (art === 'autos' ? 0.95 : 0.85) + (art === 'autos' ? 0.12 : 0.25) * zufall() });
    }
    if (!orte.length) continue;
    const m = new THREE.InstancedMesh(form(), stoff, orte.length); m.castShadow = m.receiveShadow = true;
    orte.forEach((p, i) => { o.position.set(p.x, top + 0.02 + hoeheAt(h.hoehen, p.x, p.y), -p.y); o.rotation.set(0, p.w, 0); o.scale.setScalar(p.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(farben[Math.floor(zufall() * farben.length)])); });
    m.computeBoundingSphere(); g.add(m);
  }
  return g;
}
