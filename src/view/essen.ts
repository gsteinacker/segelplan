import * as THREE from 'three';

/** Was die Crew von Land mitbringt: Form für die linke Hand, Gefäß für die rechte (Formen frei vereinfacht) */
export type Essen = 'hotdog' | 'broetchen' | 'teller' | 'tuete' | 'eis' | 'kuchen';
export type Becher = 'flasche' | 'schnaps' | 'wein' | 'tasse';

type Teil = [THREE.BufferGeometry, string];
const kasten = (l: number, h: number, b: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(l, h, b).translate(x, y, z);
const kugel = (r: number, sx: number, sy: number, sz: number, y = 0) => new THREE.SphereGeometry(r, 12, 8).scale(sx, sy, sz).translate(0, y, 0);

/** Teile mit Farbe, Ursprung in der Hand, y nach oben */
export function speise(e: Essen): Teil[] {
  if (e === 'broetchen') return [[kugel(0.058, 1.15, 0.42, 0.95, -0.012), '#d9a868'], [new THREE.CylinderGeometry(0.07, 0.07, 0.008, 9).scale(1.1, 1, 0.95).translate(0, 0.008, 0), '#6f9b4a'], [kasten(0.17, 0.014, 0.055, 0, 0.018), '#b9c4cc'], [kugel(0.058, 1.12, 0.5, 0.92, 0.036), '#c98f4e']];
  if (e === 'teller') return [ // gegrillter Fisch mit Mangold und Zitrone
    [new THREE.CylinderGeometry(0.12, 0.08, 0.018, 20), '#f3f1ea'], [new THREE.SphereGeometry(0.03, 10, 8).scale(3, 0.7, 1.1).translate(0.01, 0.026, 0.01), '#a9834f'], [new THREE.ConeGeometry(0.035, 0.05, 4).rotateZ(Math.PI / 2).translate(-0.095, 0.026, 0.01), '#7d5c34'],
    [kugel(0.028, 1.3, 0.5, 1, 0.02).translate(0.02, 0, -0.06), '#4f7a3a'], [new THREE.CylinderGeometry(0.018, 0.018, 0.01, 10).translate(0.05, 0.022, 0.065), '#f0d23c']];
  if (e === 'tuete') return [[new THREE.ConeGeometry(0.05, 0.15, 12, 1, true).rotateX(Math.PI).translate(0, 0.01, 0), '#f0ece0'], ...([[0, 0.09, 0], [0.024, 0.085, 0.014], [-0.022, 0.088, 0.012], [0.004, 0.084, -0.026], [0.016, 0.106, -0.006]] as const).map(([x, y, z]): Teil => [new THREE.DodecahedronGeometry(0.02).translate(x, y, z), '#d89b45'])];
  if (e === 'eis') return [[new THREE.ConeGeometry(0.03, 0.12, 12).rotateX(Math.PI), '#d9a05a'], [kugel(0.036, 1, 1, 1, 0.075), '#f6ead0'], [kugel(0.034, 1, 1, 1, 0.118), '#e79aa8']];
  if (e === 'kuchen') return [[kasten(0.13, 0.03, 0.09), '#d3a262'], [kasten(0.125, 0.014, 0.085, 0, 0.02), '#8a4f24']];
  // Hot Dog: Brötchen, Würstchen in dänischem Rot, Senf
  return [[new THREE.CapsuleGeometry(0.032, 0.11, 4, 10).rotateZ(Math.PI / 2).scale(1, 0.8, 1.15), '#d9a05a'], [new THREE.CapsuleGeometry(0.019, 0.15, 4, 10).rotateZ(Math.PI / 2).translate(0, 0.024, 0), '#b8372a'], [kasten(0.12, 0.008, 0.012, 0, 0.046), '#e8c13a']];
}
/** Gefäß statt der Bierflasche */
export function gefaess(b: Exclude<Becher, 'flasche'>): THREE.Mesh {
  const p = (b === 'schnaps' ? [[0.016, 0], [0.021, 0.07], [0.018, 0.07], [0.014, 0.012]] : b === 'wein' ? [[0.032, 0], [0.032, 0.004], [0.005, 0.01], [0.005, 0.08], [0.036, 0.115], [0.034, 0.17], [0.03, 0.17]] : [[0.022, 0], [0.042, 0.06], [0.038, 0.06], [0.018, 0.008]]).map(([x, y]) => new THREE.Vector2(x, y - 0.03));
  return new THREE.Mesh(new THREE.LatheGeometry(p, 16), new THREE.MeshStandardMaterial(b === 'tasse' ? { color: '#f4f1ea', roughness: 0.4, side: THREE.DoubleSide } : { color: b === 'wein' ? '#e8d58a' : '#dfeaf0', roughness: 0.1, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
}
