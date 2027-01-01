import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Geborgenes Großsegel am eigenen Boot: Persenning mit hochgezogener Schürze am Mast, darunter Baum, Baumniederholer und
// Großschot. Formen nach Fotos üblicher Baumpersenninge, Maße als Faustregel. Bootsfest: x nach vorn, y hoch.

export interface BaumLage { /** Mast */ x: number; /** Baumhöhe */ y: number; laenge: number; /** Mastfuß bzw. Deck */ deck: number; /** Fußpunkt der Großschot */ schot?: [number, number]; farbe: string; /** Holzton, sonst Aluminium */ holz?: string; /** Länge der Gaffel, die auf dem geborgenen Segel liegt (m) */ gaffel?: number }

const alu = new THREE.MeshStandardMaterial({ color: '#c6c6c3', metalness: 0.4, roughness: 0.42 });
const leine = new THREE.MeshStandardMaterial({ color: '#dfe3e8', roughness: 0.9 });

export function buildBaum(b: BaumLage): THREE.Group {
  const g = new THREE.Group(), NU = 24, NV = 12, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= NU; i++) {
    const u = i / NU, x = b.x + 0.12 - u * (b.laenge * 0.97), schuerze = Math.exp(-(((u * b.laenge) / 0.38) ** 1.5));
    const hoch = 0.2 + 0.17 * (1 - u) + 0.55 * schuerze, breit = 0.1 + 0.05 * (1 - u) + 0.012 * Math.sin(u * 40), hang = 0.012 * Math.sin(u * Math.PI * 7);
    for (let k = 0; k <= NV; k++) {
      // Tropfenform: unten rund um den Baum, oben spitz zusammenlaufend
      const w = (k / NV) * Math.PI * 2, s = Math.sin(w), c = (1 - Math.cos(w)) / 2;
      pos.push(x, b.y - 0.07 + hang + c * hoch, s * breit * (1 - 0.55 * c));
    }
  }
  for (let i = 0; i < NU; i++) for (let k = 0; k < NV; k++) { const a = i * (NV + 1) + k, d = a + NV + 1; idx.push(a, a + 1, d, a + 1, d + 1, d); }
  const tuch = new THREE.BufferGeometry();
  tuch.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tuch.setIndex(idx); tuch.computeVertexNormals();
  g.add(new THREE.Mesh(tuch, new THREE.MeshStandardMaterial({ color: b.farbe, roughness: 0.9, side: THREE.DoubleSide })));
  const rohr = (von: [number, number], bis: [number, number], r: number, z = 0) => {
    const a = new THREE.Vector3(...von, z), e = new THREE.Vector3(...bis, z), d = e.clone().sub(a);
    return new THREE.CylinderGeometry(r, r, d.length(), 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((a.x + e.x) / 2, (a.y + e.y) / 2, z);
  };
  const y = b.y - 0.1, metall = [rohr([b.x - 0.06, y], [b.x - b.laenge, y], 0.06), rohr([b.x - 0.08, b.deck + 0.15], [b.x - 0.3 * b.laenge, y], 0.028)];
  if (b.gaffel) metall.push(rohr([b.x - 0.1, b.y + 0.31], [b.x - 0.1 - b.gaffel, b.y + 0.19], 0.042));
  g.add(new THREE.Mesh(mergeGeometries(metall), b.holz ? new THREE.MeshPhysicalMaterial({ color: b.holz, roughness: 0.45, clearcoat: 0.4 }) : alu));
  if (b.schot) g.add(new THREE.Mesh(mergeGeometries([-0.04, 0, 0.04].map((z) => rohr([b.x - b.laenge * 0.9, y - 0.05], b.schot!, 0.007, z))), leine));
  return g;
}
