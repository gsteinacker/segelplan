import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Was eine Küste verrät: blühender Oleander und Agaven an der Adria, Kartoffelrosen in den Dünen der Nordsee, Schafe auf den Deichen.
// Arten aus Allgemeinwissen, Anfang Juni; Standorte, Zahl und Größe erfunden (Modell). Je Art ein bis zwei Zeichenaufrufe, nur Bild, kein Hindernis.

export interface Ort { x: number; y: number; z: number }
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const faerbe = (g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry => {
  const o = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), n = o.attributes.position.count; o.deleteAttribute('uv'); o.computeVertexNormals();
  o.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat()), 3)); return o;
};
const stoff = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });

/** Setzt eine Form an viele Orte; mass: Grundgröße, streu: Anteil, um den sie schwankt */
function setze(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, orte: Ort[], mass: number, streu: number, dreh: (o: Ort) => number, farbe?: (o: Ort) => string): THREE.InstancedMesh {
  const im = new THREE.InstancedMesh(geo, mat, orte.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), oben = new THREE.Vector3(0, 1, 0), f = new THREE.Color();
  orte.forEach((o, i) => {
    const s = mass * (1 - streu / 2 + hash(o.y, o.x) * streu);
    im.setMatrixAt(i, m.compose(new THREE.Vector3(o.x, o.z, -o.y), q.setFromAxisAngle(oben, dreh(o)), new THREE.Vector3(s, s, s)));
    if (farbe) im.setColorAt(i, f.set(farbe(o)));
  });
  im.name = name; im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); return im;
}
const zufallsdreh = (o: Ort) => hash(o.x + 3, o.y) * 6.28;

/** Büsche mit Blüten. Einheit: rund 1 m hoch; Oleander schmal und hoch, Kartoffelrose flach und breit */
export function buildBluehend(orte: Ort[], art: 'oleander' | 'rose'): THREE.Group {
  const g = new THREE.Group(); g.name = art;
  if (!orte.length) return g;
  const hoch = art === 'oleander', laub = hoch ? '#5d7a45' : '#4f7038';
  const ballen: [number, number, number, number][] = hoch ? [[0, 0.62, 0, 0.42], [0.24, 0.45, 0.12, 0.3], [-0.2, 0.42, -0.16, 0.32]] : [[0, 0.3, 0, 0.5], [0.5, 0.24, 0.2, 0.42], [-0.45, 0.22, -0.25, 0.4]];
  const gruen = mergeGeometries(ballen.map(([x, y, z, r]) => faerbe(new THREE.IcosahedronGeometry(r, 1).scale(1, hoch ? 1.1 : 0.7, 1).translate(x, y, z), laub)));
  const bluete = mergeGeometries(ballen.flatMap(([x, y, z, r], b) => Array.from({ length: 7 }, (_, i) => {
    const w = i * 2.4 + b, h = 0.15 + ((i * 0.37) % 0.8), q = Math.sqrt(1 - h * h) * r;
    return faerbe(new THREE.OctahedronGeometry(hoch ? 0.07 : 0.06).translate(x + Math.cos(w) * q, y + h * r * (hoch ? 1.1 : 0.7), z + Math.sin(w) * q), '#ffffff');
  })));
  const farben = hoch ? ['#e58aa8', '#d95f86', '#f3eeea', '#e9a0b4'] : ['#cf4f8a', '#d6649a', '#cf4f8a', '#f0e6ec'];
  g.add(setze(`${art}-laub`, gruen, stoff(), orte, hoch ? 2.1 : 1.35, 0.5, zufallsdreh), setze(`${art}-blueten`, bluete, stoff(), orte, hoch ? 2.1 : 1.35, 0.5, zufallsdreh, (o) => farben[Math.floor(hash(o.x, o.y + 7) * farben.length)]));
  return g;
}

/** Agaven: Rosette aus spitzen, graugrünen Blättern, rund 1 m hoch */
export function buildAgaven(orte: Ort[]): THREE.Group {
  const g = new THREE.Group(); g.name = 'agaven';
  if (!orte.length) return g;
  const blatt = (w: number, neig: number, lang: number) => faerbe(new THREE.ConeGeometry(0.09, lang, 4).scale(1, 1, 0.45).translate(0, lang / 2, 0).rotateX(neig).rotateY(w), '#86a08c');
  g.add(setze('agave', mergeGeometries(Array.from({ length: 16 }, (_, i) => blatt(i * 2.4, 0.2 + (i / 16) * 1.05, 1.05 - (i % 3) * 0.12))), stoff(), orte, 1.05, 0.6, zufallsdreh));
  return g;
}

/** Schafe: wolliger Leib, heller Kopf, vier Beine; etwa jedes dritte liegt. `psi`: Blickrichtung (rad) */
export function buildSchafe(orte: (Ort & { psi: number; liegt: boolean })[]): THREE.Group {
  const g = new THREE.Group(); g.name = 'schafe';
  const form = (liegt: boolean) => {
    const h = liegt ? 0.3 : 0.62, wolle = '#e6e0d2', haut = '#cfc4b0';
    return mergeGeometries([faerbe(new THREE.IcosahedronGeometry(0.34, 1).scale(1.55, 0.95, 0.95).translate(0, h, 0), wolle), faerbe(new THREE.IcosahedronGeometry(0.2, 1).scale(1, 1, 0.9).translate(0.45, h + 0.14, 0), wolle),
      faerbe(new THREE.IcosahedronGeometry(0.13, 1).scale(1.45, 0.95, 0.8).translate(0.68, h + 0.16, 0), haut), ...[-1, 1].map((s) => faerbe(new THREE.BoxGeometry(0.05, 0.05, 0.15).translate(0.58, h + 0.24, s * 0.15), haut)),
      ...(liegt ? [] : [[0.32, 0.14], [0.32, -0.14], [-0.32, 0.14], [-0.32, -0.14]].map(([x, z]) => faerbe(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 5).translate(x, 0.21, z), '#6b5f52')))]);
  };
  for (const liegt of [false, true]) { const l = orte.filter((o) => o.liegt === liegt); if (l.length) g.add(setze(liegt ? 'schafe-liegend' : 'schafe-stehend', form(liegt), stoff(), l, 1.15, 0.25, (o) => (o as Ort & { psi: number }).psi)); }
  return g;
}
