import * as THREE from 'three';
import { felsHoehe, type Fels } from '../hafen/fels';

// Granitkuppe der Schären (ADR 0051): Netz über dem Umriss mit der Höhe aus felsHoehe, damit Crew und Haken genau darauf stehen.
// Farbe nach Fotos aus Bohuslän (Augenschein): rötlich grauer Granit, an der Wasserlinie dunkel und nass, darüber ein heller Salzrand.

const RASTER = 0.6;

function wert(i: number, j: number) { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); }
/** Wertrauschen 0 … 1 */
function rauschen(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (wert(i, j) * (1 - u) + wert(i + 1, j) * u) * (1 - v) + (wert(i, j + 1) * (1 - u) + wert(i + 1, j + 1) * u) * v;
}

export function buildFels(f: Fels): THREE.Mesh {
  const xs = f.pts.map((p) => p[0]), ys = f.pts.map((p) => p[1]);
  const x0 = Math.min(...xs) - 3, x1 = Math.max(...xs) + 3, y0 = Math.min(...ys) - 3, y1 = Math.max(...ys) + 3;
  const nx = Math.ceil((x1 - x0) / RASTER), ny = Math.ceil((y1 - y0) / RASTER);
  const ort: number[] = [], farbe: number[] = [], idx: number[] = [], nr = new Int32Array((nx + 1) * (ny + 1)).fill(-1);
  const granit = new THREE.Color('#9b8983'), rot = new THREE.Color('#a57c6c'), nass = new THREE.Color('#3f3a36'), salz = new THREE.Color('#d6d0c6'), flechteFarbe = new THREE.Color('#4a4640'), c = new THREE.Color();
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * RASTER, y = y0 + j * RASTER, z = felsHoehe(f, x, y);
    if (z === null) continue;
    nr[j * (nx + 1) + i] = ort.length / 3;
    ort.push(x, z, -y);
    const fleck = rauschen(x * 0.35, y * 0.35) * 0.6 + rauschen(x * 1.4, y * 1.4) * 0.4, flechte = rauschen(x * 0.8 + 7, y * 0.8 - 3);
    c.copy(granit).lerp(rot, fleck * 0.8).multiplyScalar(0.82 + 0.3 * rauschen(x * 3.1, y * 3.1));
    // dunkle Flechten oben auf der Kuppe, Risse als feine dunkle Linien quer über den Fels
    if (z > 1) c.lerp(flechteFarbe, Math.max(0, flechte - 0.55) * 1.6);
    const riss = Math.abs(Math.sin(x * 0.42 + y * 0.9 + 2 * rauschen(x * 0.2, y * 0.2)));
    if (riss < 0.05) c.multiplyScalar(0.6 + 8 * riss);
    if (z < 0.5) c.lerp(nass, Math.min(1, (0.5 - z) / 0.35));
    else if (z < 1.0) c.lerp(salz, 0.45 * (1 - Math.abs(z - 0.75) / 0.25));
    farbe.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = nr[j * (nx + 1) + i], b = nr[j * (nx + 1) + i + 1], d = nr[(j + 1) * (nx + 1) + i], e = nr[(j + 1) * (nx + 1) + i + 1];
    if (a < 0 || b < 0 || d < 0 || e < 0) continue;
    idx.push(a, b, d, b, e, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }));
  m.castShadow = true; m.receiveShadow = true; m.name = 'fels';
  return m;
}
