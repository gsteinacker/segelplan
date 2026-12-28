import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Windrad } from '../hafen/harbor';

// Windräder am Horizont: Standorte aus OpenStreetMap, Nabenhöhe und Rotor meist geschätzt (Modell). Die meisten stehen 2 bis 5 km entfernt und damit hinter der
// Fernebene der Kamera. Sie werden darum auf NAH herangeholt und im selben Verhältnis verkleinert: Vom Hafen aus stimmen Richtung und Größe, nur beim
// Umherfahren wandern sie etwas zu schnell. Zwei Zeichenaufrufe für alle: Türme und Rotoren.

const NAH = 1500;
/** Ort in der Szene (m) und Maßstab eines Rads; `boden`: Höhe seines Standorts über dem Wasser, soweit bekannt */
export function windradLage(w: Windrad): { x: number; y: number; k: number } { const d = Math.hypot(w.x, w.y), k = d > NAH ? NAH / d : 1; return { x: w.x * k, y: w.y * k, k }; }

export function baueWindraeder(liste: Windrad[], boden: (x: number, y: number) => number): THREE.Group {
  const g = new THREE.Group(), n = liste.length; g.name = 'windraeder';
  // Einheit: Nabenhöhe 1; der Rotor schaut nach −x (Westen, die häufigste Windrichtung) und steht vor dem Turm
  const turm = mergeGeometries([new THREE.CylinderGeometry(0.014, 0.026, 1, 10).translate(0, 0.5, 0), new THREE.BoxGeometry(0.11, 0.042, 0.042).translate(0.01, 1.01, 0)]);
  // Einheit: Rotorradius 1; Blatt am Grund breiter als an der Spitze
  const blatt = (a: number) => { const b = new THREE.BoxGeometry(0.035, 0.97, 0.11, 1, 4, 1).translate(0, 0.51, 0), p = b.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (1.15 - 0.85 * p.getY(i))); return b.rotateX(a); };
  const rotor = mergeGeometries([0, 1, 2].map((i) => blatt((i * 2 * Math.PI) / 3))); rotor.computeVertexNormals();
  const zeit = { value: 0 }, stoff = (dreht: boolean) => {
    const m = new THREE.MeshStandardMaterial({ color: '#dfe5e8', roughness: 0.7, fog: false });
    if (dreht) {
      // rund 12 Umdrehungen in der Minute, jedes Rad etwas anders (geschätzt)
      m.onBeforeCompile = (s) => {
        s.uniforms.uZeit = zeit;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uZeit; vec3 dreh(vec3 p) { float n = float(gl_InstanceID), w = uZeit * (1.1 + 0.25 * fract(n * 0.37)) + n * 1.7, c = cos(w), s = sin(w); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }')
          .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = dreh(objectNormal);').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = dreh(transformed);');
      };
      m.customProgramCacheKey = () => 'windrad';
    }
    return m;
  };
  const tuerme = new THREE.InstancedMesh(turm, stoff(false), n), raeder = new THREE.InstancedMesh(rotor, stoff(true), n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  liste.forEach((w, i) => {
    const { x, y, k } = windradLage(w), fuss = boden(x, y) * k;
    tuerme.setMatrixAt(i, m4.compose(new THREE.Vector3(x, fuss, -y), q, new THREE.Vector3(1, 1, 1).multiplyScalar(w.nabe * k)));
    raeder.setMatrixAt(i, m4.compose(new THREE.Vector3(x - 0.06 * w.nabe * k, fuss + w.nabe * 1.01 * k, -y), q, new THREE.Vector3(1, 1, 1).multiplyScalar((w.rotor / 2) * k)));
  });
  raeder.onBeforeRender = () => { zeit.value = (performance.now() / 1000) % 3600; };
  for (const m of [tuerme, raeder]) { m.frustumCulled = false; g.add(m); }
  return g;
}
