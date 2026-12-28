import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Wahrzeichen } from '../hafen/harbor';
import { FENSTERLICHT } from './mauerwerk';

// Elbphilharmonie, Hamburg: Umriss und Höhe (110 m) aus OpenStreetMap. Höhe des Speichers, Lage und Zahl der Wellen im Dach nach dem Gesamteindruck geschätzt.
// Zwei Netze: der gemauerte Speicher und der Glasbau, dessen Scheiben und Fenster der Shader aus der Lage malt.

/** Dachhöhe über dem Glasbau (0…1): Bögen zwischen Spitzen, zum Wasser hin (Westen, kleines u) am höchsten */
const welle = (u: number, v: number) => (1 - 0.62 * u) * (0.62 + 0.38 * Math.abs(Math.cos(u * Math.PI * 3.5))) * (0.82 + 0.18 * Math.abs(Math.cos(v * Math.PI * 2)));

function scheiben(farbe: string, art: 'ziegel' | 'glas'): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: farbe, roughness: art === 'glas' ? 0.22 : 0.9, metalness: art === 'glas' ? 0.35 : 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNacht = FENSTERLICHT;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOrt; varying vec3 vSeite;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vOrt = position; vSeite = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vOrt; varying vec3 vSeite; uniform float uNacht;
float wuerfel(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float wand = step(abs(vSeite.y), 0.5), laengs = dot(vOrt.xz, normalize(vec2(-vSeite.z, vSeite.x) + 1e-5));
  vec2 raster = ${art === 'glas' ? 'vec2(4.3, 3.4)' : 'vec2(3.6, 4.2)'}, feld = vec2(laengs, vOrt.y) / raster, zelle = floor(feld), q = fract(feld);
  float zufall = wuerfel(zelle), weit = smoothstep(0.9, 0.35, max(fwidth(feld.x), fwidth(feld.y)));
  ${art === 'glas'
    ? 'float rahmen = step(q.x, 0.05) + step(q.y, 0.07); diffuseColor.rgb *= 1.0 + wand * weit * ((zufall - 0.5) * 0.35 - 0.3 * min(rahmen, 1.0));'
    : 'float rahmen = 1.0 - step(0.36, q.x) * step(q.x, 0.64) * step(0.4, q.y) * step(q.y, 0.66); diffuseColor.rgb *= 1.0 - wand * weit * 0.6 * (1.0 - rahmen);'}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += vec3(1.0, 0.78, 0.45) * uNacht * wand * step(${art === 'glas' ? '0.62' : '0.8'}, zufall) * (1.0 - min(rahmen, 1.0)) * 0.55;`);
  };
  m.customProgramCacheKey = () => `elbphilharmonie-${art}`;
  return m;
}

export function elbphilharmonie(w: Extract<Wahrzeichen, { art: 'elbphilharmonie' }>): THREE.Group {
  const g = new THREE.Group(), pts = w.pts.map(([x, y]) => new THREE.Vector2(x - w.x, y - w.y)), xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), glasAb = w.h1 + 4;
  const block = (von: number, bis: number, enger: number) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => p.clone().multiplyScalar(enger))), { depth: bis - von, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, von, 0);
  const oben = (x: number, y: number) => glasAb + (w.h - glasAb) * (0.42 + 0.58 * welle((x - x0) / (x1 - x0), (y - y0) / (y1 - y0)));
  // Glasbau: Wände in schmalen Feldern bis an die Welle, darüber das Dach als feines Netz im Umriss
  const p: number[] = [], sechs = (...q: number[][]) => { for (const i of [0, 1, 2, 0, 2, 3]) p.push(...q[i]); };
  pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(a.distanceTo(b) / 3)); for (let k = 0; k < n; k++) { const c = a.clone().lerp(b, k / n), d = a.clone().lerp(b, (k + 1) / n); sechs([c.x, glasAb, -c.y], [d.x, glasAb, -d.y], [d.x, oben(d.x, d.y), -d.y], [c.x, oben(c.x, c.y), -c.y]); } });
  const wand = new THREE.BufferGeometry(); wand.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); wand.computeVertexNormals();
  // Dach: jede Spalte reicht von der Süd- bis zur Nordwand des Umrisses
  const rand = (x: number): [number, number] => { const s: number[] = []; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; if (a.x !== b.x && (x - a.x) * (x - b.x) <= 0) s.push(a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x)); }); return [Math.min(...s), Math.max(...s)]; };
  const d: number[] = [], NX = 40, NY = 10, ort = (i: number, j: number) => { const x = x0 + 0.05 + ((x1 - x0 - 0.1) * i) / NX, [u, o] = rand(x), y = u + ((o - u) * j) / NY; return [x, oben(x, y), -y]; };
  for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) { const a = ort(i, j), b = ort(i + 1, j), c = ort(i + 1, j + 1), e = ort(i, j + 1); d.push(...a, ...b, ...c, ...a, ...c, ...e); }
  const dach = new THREE.BufferGeometry(); dach.setAttribute('position', new THREE.Float32BufferAttribute(d, 3)); dach.computeVertexNormals();
  const ziegel = block(-1, w.h1, 1), fuge = block(w.h1, glasAb, 0.93);
  const netz = (teile: THREE.BufferGeometry[], m: THREE.Material) => { const o = new THREE.Mesh(mergeGeometries(teile.map((t) => { t.deleteAttribute('uv'); return t.index ? t.toNonIndexed() : t; })), m); o.castShadow = o.receiveShadow = true; g.add(o); };
  netz([ziegel], scheiben('#a65f4a', 'ziegel')); netz([wand], scheiben('#a9c0cd', 'glas')); netz([fuge], new THREE.MeshStandardMaterial({ color: '#39434a', roughness: 0.6 })); netz([dach], new THREE.MeshStandardMaterial({ color: '#e6eaec', roughness: 0.7, side: THREE.DoubleSide }));
  return g;
}
