import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Palmen an den Promenaden der Adria: Standorte aus OpenStreetMap (leaf_type=palm), Wuchsform und Höhe (7 bis 11 m) geschätzt.
// Ein Baum hat rund 150 Dreiecke, alle zusammen brauchen zwei Zeichenaufrufe.

const hash = (x: number, y: number) => { const s = Math.sin(x * 91.7 + y * 47.3) * 43758.5453; return s - Math.floor(s); };

/** Krone: zwei Kränze aus geknickten Wedeln, beidseitig zu sehen */
function krone(): THREE.BufferGeometry {
  const pos: number[] = [], wedel = (w: number, auf: number, lang: number) => {
    const c = Math.cos(w), s = Math.sin(w), p = (r: number, y: number, q: number) => pos.push(c * r - s * q, y, s * r + c * q);
    // Rippe steigt an und hängt am Ende über; die Fiederblätter fallen zu beiden Seiten ab
    const rippe: [number, number, number][] = [[0, 0, 0.12], [lang * 0.4, auf, 0.42], [lang * 0.78, auf * 0.45, 0.36], [lang, auf * 0.45 - lang * 0.3, 0.02]];
    for (let i = 0; i < 3; i++) for (const q of [-1, 1]) {
      const [r0, y0, b0] = rippe[i], [r1, y1, b1] = rippe[i + 1];
      p(r0, y0, 0); p(r1, y1, 0); p(r1, y1 - b1 * 0.55, q * b1);
      p(r0, y0, 0); p(r1, y1 - b1 * 0.55, q * b1); p(r0, y0 - b0 * 0.55, q * b0);
    }
  };
  for (let i = 0; i < 6; i++) wedel((i / 6) * Math.PI * 2, 1.3, 2.5);
  for (let i = 0; i < 6; i++) wedel(((i + 0.5) / 6) * Math.PI * 2, 0.35, 2.7);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function buildPalmen(orte: { x: number; y: number; z: number }[]): THREE.Group {
  const g = new THREE.Group(); g.name = 'palmen';
  const stamm = mergeGeometries([new THREE.CylinderGeometry(0.17, 0.26, 1, 7, 1, true).translate(0, 0.5, 0)]), H = 8;
  const st = new THREE.InstancedMesh(stamm, new THREE.MeshStandardMaterial({ color: '#8a7760', roughness: 1 }), orte.length);
  const kr = new THREE.InstancedMesh(krone(), new THREE.MeshStandardMaterial({ color: '#55773d', roughness: 0.85, side: THREE.DoubleSide }), orte.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), oben = new THREE.Vector3(0, 1, 0), farbe = new THREE.Color();
  orte.forEach((o, i) => {
    const h = H * (0.88 + hash(o.x, o.y) * 0.5), dick = 0.85 + hash(o.y, o.x) * 0.35;
    q.setFromAxisAngle(oben, hash(o.x + 3, o.y) * 6.28);
    st.setMatrixAt(i, m.compose(new THREE.Vector3(o.x, o.z - 0.2, -o.y), q, new THREE.Vector3(dick, h, dick)));
    kr.setMatrixAt(i, m.compose(new THREE.Vector3(o.x, o.z - 0.25 + h, -o.y), q, new THREE.Vector3(dick, dick, dick)));
    kr.setColorAt(i, farbe.setScalar(0.85 + hash(o.x, o.y + 9) * 0.3));
  });
  for (const x of [st, kr]) { x.castShadow = x.receiveShadow = true; x.computeBoundingSphere(); g.add(x); }
  return g;
}
