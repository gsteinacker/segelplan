import * as THREE from 'three';
import { felsHoehe, imFels, naechsteKante, rauschen, riss, SOCKEL, type Fels } from '../hafen/fels';

// Granitkuppe der Schären (ADR 0051): Netz über dem Umriss mit der Höhe aus felsHoehe, damit Crew und Haken genau darauf stehen.
// Farben nach Fotos aus Bohuslän (Augenschein): rötlich grauer Granit; über dem Wasser die typischen Bänder der Felsküste,
// zuerst nass und dunkel, dann schwarze Flechten, darüber orange Flechten, oben graue Flechtenflecken. Körnung je Bildpunkt.

const RASTER = 0.4;

const FARBE = {
  granit: new THREE.Color('#968b87'), rot: new THREE.Color('#a98476'), hell: new THREE.Color('#c9bdb3'),
  nass: new THREE.Color('#34302c'), schwarz: new THREE.Color('#262523'), orange: new THREE.Color('#c98a3e'),
  grau: new THREE.Color('#8e948a'), wasser: new THREE.Color('#0f4a55'), riss: new THREE.Color('#3b3532'),
};

function farbeAn(x: number, y: number, z: number, c: THREE.Color) {
  const n1 = rauschen(x * 0.3, y * 0.3), n2 = rauschen(x * 1.1 + 3, y * 1.1), n3 = rauschen(x * 0.7 - 4, y * 0.7 + 8);
  c.copy(FARBE.granit).lerp(FARBE.rot, Math.max(0, n1 - 0.25) * 0.9).lerp(FARBE.hell, Math.max(0, n2 - 0.6) * 1.2);
  // graue Flechten oben, fleckig
  if (z > 1.3) c.lerp(FARBE.grau, Math.max(0, n3 - 0.5) * 1.5 * Math.min(1, (z - 1.3) / 0.5));
  // orange Flechten im Spritzwasser, nach oben ausfransend
  const oben = 1.15 + 0.35 * n2;
  if (z > 0.55 && z < oben) c.lerp(FARBE.orange, 0.75 * Math.min(1, (z - 0.55) / 0.15) * Math.min(1, (oben - z) / 0.2) * (0.5 + 0.5 * n3));
  // schwarzes Band direkt darüber, darunter nass
  const band = 0.6 + 0.12 * n1;
  if (z < band) c.lerp(FARBE.schwarz, Math.min(1, (band - z) / 0.12) * 0.85);
  if (z < 0.12) c.lerp(FARBE.nass, Math.min(1, (0.12 - z) / 0.2));
  // unter Wasser in die Farbe des Wassers übergehen, sonst zeichnet sich der Rand des Netzes ab
  if (z < -0.1) c.lerp(FARBE.wasser, Math.min(1, (-0.1 - z) / 0.9));
  const r = riss(x, y);
  if (r > 0) c.lerp(FARBE.riss, r * 0.45);
}

export function buildFels(f: Fels): THREE.Mesh {
  const xs = f.pts.map((p) => p[0]), ys = f.pts.map((p) => p[1]);
  const x0 = Math.min(...xs) - 1.5, x1 = Math.max(...xs) + 1.5, y0 = Math.min(...ys) - 1.5, y1 = Math.max(...ys) + 1.5;
  const nx = Math.ceil((x1 - x0) / RASTER), ny = Math.ceil((y1 - y0) / RASTER);
  const ort: number[] = [], farbe: number[] = [], idx: number[] = [], nr = new Int32Array((nx + 1) * (ny + 1)).fill(-1), c = new THREE.Color();
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    let x = x0 + i * RASTER, y = y0 + j * RASTER;
    // knapp außerhalb: auf den Rand des Sockels ziehen, damit er glatt endet statt in Stufen des Rasters
    if (!imFels(f, x, y)) { const k = naechsteKante(f, x, y); if (k.d > SOCKEL + 1.5 * RASTER) continue; if (k.d > SOCKEL) { x = k.x + ((x - k.x) * SOCKEL * 0.999) / k.d; y = k.y + ((y - k.y) * SOCKEL * 0.999) / k.d; } }
    const z = felsHoehe(f, x, y);
    if (z === null) continue;
    nr[j * (nx + 1) + i] = ort.length / 3;
    ort.push(x, z, -y);
    farbeAn(x, y, z, c);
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
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  // Körnung des Granits: Feldspat hell und rötlich, Glimmer dunkel; je Bildpunkt, sonst verschwimmt es zwischen den Netzpunkten
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFelsOrt;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFelsOrt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vFelsOrt;
      float felsHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float felsKorn(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
        return mix(mix(felsHash(i), felsHash(i + vec2(1, 0)), u.x), mix(felsHash(i + vec2(0, 1)), felsHash(i + vec2(1, 1)), u.x), u.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = vFelsOrt.xz; float k = felsKorn(q * 9.0) * 0.55 + felsKorn(q * 23.0) * 0.45;
        diffuseColor.rgb *= 0.82 + 0.34 * k; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1), smoothstep(0.78, 0.9, felsKorn(q * 31.0 + 7.0)) * 0.5); }`);
  };
  mat.customProgramCacheKey = () => 'fels';
  const m = new THREE.Mesh(g, mat);
  // wirft keinen Schatten: Bei tiefer Sonne gäbe die flache Kuppe auf sich selbst und unter Wasser gestufte schwarze Flächen
  m.castShadow = false; m.receiveShadow = true; m.name = 'fels';
  return m;
}
