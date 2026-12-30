import * as THREE from 'three';

// Wellenbild: kachelbares Bild mit den Steigungen vieler kurzer Wellen, beim ersten Gebrauch gerechnet (rund 50 ms, keine Datei).
// Das Wasser überlagert es in mehreren Größen, statt kurze Wellen ins Netz zu rechnen (Schalter „wasser“, water.ts).
// Vorgehen nach Finch, „Effective Water Simulation from Physical Models“ (GPU Gems, Kap. 1): lange Wellen ins Netz, kurze ins Bild.
// Modell: zufällige Richtungen und Längen, kein gemessenes Spektrum.

const N = 256, WELLEN = 90;
/** Wellenzahl je Kachel: von KMIN bis KMIN · 10 (höchstens 40, damit auch die kürzeste Welle über 6 Bildpunkte läuft) */
const KMIN = 4;

/** R, G: Steigung längs und quer (0,5 = eben, ±3 Streuungen); B: Quadrat der Steigung / 9. Mipmaps mitteln beides, daraus folgt in
 *  der Ferne, wie rau die geglättete Fläche in Wirklichkeit ist (Gedanke aus Olano & Baker, „LEAN Mapping“). Hauptrichtung: +R. */
export function wellenDaten(): Uint8Array {
  let saat = 12345; // fest, damit Bilder und Tests sich gleichen
  const zufall = () => { saat = (Math.imul(saat, 1664525) + 1013904223) >>> 0; return saat / 4294967296; };
  const sx = new Float32Array(N * N), sy = new Float32Array(N * N);
  const tafel = (k: number, f: (x: number) => number) => Float32Array.from({ length: N }, (_, i) => f((2 * Math.PI * k * i) / N));
  for (let j = 0; j < WELLEN; j++) {
    const m = KMIN * 10 ** zufall(), a = (zufall() + zufall() + zufall() - 1.5) * 1.25, ph = zufall() * 2 * Math.PI;
    // ganze Zahlen, sonst hätte die Kachel Nähte
    const kx = Math.round(m * Math.cos(a)), ky = Math.round(m * Math.sin(a)), k = Math.hypot(kx, ky), st = (k / 8) ** -0.25;
    const cx = tafel(kx, Math.cos), nx = tafel(kx, Math.sin), cy = tafel(ky, Math.cos), ny = tafel(ky, Math.sin), cp = Math.cos(ph), sp = Math.sin(ph);
    for (let y = 0; y < N; y++) {
      const A = cy[y] * cp - ny[y] * sp, B = ny[y] * cp + cy[y] * sp;
      for (let x = 0; x < N; x++) { const v = ((cx[x] * A - nx[x] * B) * st) / k; sx[y * N + x] += v * kx; sy[y * N + x] += v * ky; }
    }
  }
  let q = 0;
  for (let i = 0; i < N * N; i++) q += sx[i] ** 2 + sy[i] ** 2;
  const f = 1 / Math.sqrt(q / (N * N)); // mittleres Quadrat der Steigung = 1
  const d = new Uint8Array(N * N * 4), byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let i = 0; i < N * N; i++) {
    const a = sx[i] * f, b = sy[i] * f;
    d[4 * i] = byte(0.5 + a / 6); d[4 * i + 1] = byte(0.5 + b / 6); d[4 * i + 2] = byte((a * a + b * b) / 9); d[4 * i + 3] = 255;
  }
  return d;
}

export function wellenBild(): THREE.DataTexture {
  const t = new THREE.DataTexture(wellenDaten(), N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2; // flacher Blick übers Wasser; mehr kostet Zeit und ist kaum zu sehen
  t.needsUpdate = true;
  return t;
}
