import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Kleinteil } from '../hafen/harbor';

// Kleinteile an Land: Bänke, Picknicktische, Laternen, Fahnenmasten, Hafenkran und Schaukel. Die Orte stehen in OpenStreetMap, Maße und Farben
// sind nach Fotos geschätzt, die Drehung ist erfunden (Modell). Alles steckt in einem Netz mit Farbe je Ecke: ein Zeichenaufruf.

const HOLZ = '#8a7356', GRAU = '#8b8d8c', WEISS = '#eceae4', ROT = '#c8102e', GELB = '#d79a1c', DUNKEL = '#4a443c';

const farbig = (g: THREE.BufferGeometry, farbe: string) => {
  const o = g.index ? g.toNonIndexed() : g, c = new THREE.Color(farbe), n = o.getAttribute('position').count;
  o.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  o.deleteAttribute('uv');
  return o;
};
/** Quader: Mitte (x, y hoch, z), Maße, wahlweise um die z-Achse gekippt */
const quader = (x: number, y: number, z: number, l: number, h: number, b: number, farbe: string, kipp = 0) => farbig(new THREE.BoxGeometry(l, h, b).rotateZ(kipp).translate(x, y, z), farbe);
const rohr = (r0: number, r1: number, h: number, farbe: string) => farbig(new THREE.CylinderGeometry(r1, r0, h, 6).translate(0, h / 2, 0), farbe);

/** Landesflagge am Mast, 2,1 × 1,6 m: weht nicht, steht leicht gewellt. Streifen von unten nach oben, ohne Wappen; sonst Dannebrog */
const QUER: Record<string, string[]> = { DE: ['#ffce00', '#d00000', '#1a1a1a'], NL: ['#21468b', '#ffffff', '#ae1c28'], HR: ['#1d3a8f', '#ffffff', '#d5202a'] };
function flagge(hoch: number, nation: string): THREE.BufferGeometry[] {
  const quer = QUER[nation];
  const b = 2.1, h = 1.6, wo = (u: number) => Math.sin(u * 5) * 0.12 * u, aus: THREE.BufferGeometry[] = [];
  const spalten = [0, 0.29, 0.41, 0.6, 0.8, 1], reihen = quer ? [0, 1 / 3, 2 / 3, 1] : [0, 0.42, 0.58, 1];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    const [u0, u1, v0, v1] = [spalten[i], spalten[i + 1], reihen[j], reihen[j + 1]], y = (v: number, u: number) => hoch - h + v * h - 0.25 * u * u;
    const a = [0.06 + u0 * b, y(v0, u0), wo(u0)], c = [0.06 + u1 * b, y(v0, u1), wo(u1)], d = [0.06 + u1 * b, y(v1, u1), wo(u1)], e = [0.06 + u0 * b, y(v1, u0), wo(u0)];
    const g = new THREE.BufferGeometry(); // beide Seiten
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...c, ...d, ...a, ...d, ...e, ...a, ...d, ...c, ...a, ...e, ...d], 3)); g.computeVertexNormals();
    aus.push(farbig(g, quer ? quer[j] : i === 1 || j === 1 ? WEISS : ROT));
  }
  return aus;
}

const BAU: Record<Kleinteil, (nation: string) => THREE.BufferGeometry[]> = {
  bank: () => [quader(0, 0.45, 0, 1.6, 0.06, 0.42, HOLZ), quader(0, 0.75, -0.22, 1.6, 0.35, 0.05, HOLZ), quader(-0.65, 0.22, 0, 0.08, 0.44, 0.4, DUNKEL), quader(0.65, 0.22, 0, 0.08, 0.44, 0.4, DUNKEL)],
  tisch: () => [quader(0, 0.74, 0, 1.8, 0.06, 0.75, HOLZ), quader(0, 0.44, 0.7, 1.8, 0.05, 0.28, HOLZ), quader(0, 0.44, -0.7, 1.8, 0.05, 0.28, HOLZ), quader(-0.6, 0.38, 0, 0.08, 0.7, 1.4, DUNKEL), quader(0.6, 0.38, 0, 0.08, 0.7, 1.4, DUNKEL)],
  laterne: () => [rohr(0.06, 0.05, 3.8, GRAU), farbig(new THREE.CylinderGeometry(0.32, 0.2, 0.16, 8).translate(0, 3.85, 0), DUNKEL)],
  mast: (nation) => [rohr(0.07, 0.035, 9, WEISS), ...flagge(8.9, nation)],
  // Säulenkran für Jollen und Lasten (gut 2 t): gelber Ständer, Ausleger, Strebe, Drahtseil
  kran: () => [rohr(0.17, 0.14, 4.2, GELB), quader(1.5, 4.05, 0, 3.4, 0.22, 0.16, GELB), quader(0.75, 3.35, 0, 1.9, 0.1, 0.1, GELB, 0.75), quader(2.9, 3, 0, 0.03, 2, 0.03, DUNKEL), quader(0.1, 1.2, 0.25, 0.4, 0.5, 0.3, GRAU)],
  schaukel: () => [quader(0, 2.4, 0, 3.4, 0.12, 0.12, HOLZ), ...[-1.6, 1.6].flatMap((x) => [0.35, -0.35].map((k) => farbig(new THREE.BoxGeometry(0.1, 2.55, 0.1).rotateX(k).translate(x, 1.2, k * -1.25), HOLZ))),
    ...[-0.7, 0.7].flatMap((x) => [quader(x - 0.22, 1.45, 0, 0.02, 1.8, 0.02, DUNKEL), quader(x + 0.22, 1.45, 0, 0.02, 1.8, 0.02, DUNKEL), quader(x, 0.55, 0, 0.5, 0.04, 0.2, DUNKEL)])],
};

/** hoehe: Boden am Ort (m über Wasser); richtung: Drehung (rad), z. B. Kran zum Wasser */
export function buildKleinteile(dinge: { art: Kleinteil; x: number; y: number }[], hoehe: (x: number, y: number) => number, richtung: (art: Kleinteil, x: number, y: number) => number, nation = 'DK'): THREE.Mesh | null {
  const teile = dinge.flatMap((d) => { const y = hoehe(d.x, d.y), w = richtung(d.art, d.x, d.y); return BAU[d.art](nation).map((g) => g.rotateY(w).translate(d.x, y, -d.y)); });
  if (!teile.length) return null;
  const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  teile.forEach((g) => g.dispose());
  m.castShadow = m.receiveShadow = true; m.name = 'kleinteile';
  return m;
}
