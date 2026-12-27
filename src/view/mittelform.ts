import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Mittelform der Nachbarboote: das ausgearbeitete Boot, gröber geteilt und zu einem einzigen Netz zusammengelegt. Farbe, Rauheit und Metall stehen je
// Ecke im Netz statt in 20 Werkstoffen. So kostet ein ganzer Bootstyp einen Zeichenaufruf, und unterwegs wird nichts mehr gebaut (ADR 0040).

/** Unter Wasser sieht man aus dieser Tiefe (m) nichts mehr */
const TIEF = -0.4;

const mittelwerte = new Map<THREE.Texture, THREE.Color>();
/** mittlere Farbe einer Textur (linear) */
function mittlere(t: THREE.Texture): THREE.Color {
  let c = mittelwerte.get(t); if (c) return c;
  const cv = document.createElement('canvas'); cv.width = cv.height = 8;
  const q = cv.getContext('2d', { willReadFrequently: true })!; q.drawImage(t.image as CanvasImageSource, 0, 0, 8, 8);
  const d = q.getImageData(0, 0, 8, 8).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k] / 255 / 64;
  c = new THREE.Color().setRGB(s[0], s[1], s[2], THREE.SRGBColorSpace); mittelwerte.set(t, c);
  return c;
}

/** Farben der Rumpfhaut für die Mittelform (siehe rumpfMaterial in schoenesBoot.ts) */
export interface RumpfFarben { anti: THREE.Color; pass: THREE.Color; streifen?: THREE.Color; lage: [number, number] }

type Ecke = number[]; // Lage, Normale, aRumpf
/** Dreiecke entlang wert = grenze teilen, damit Wasserpass und Streifen scharfe Kanten behalten */
function teile(dreiecke: Ecke[][], wert: (e: Ecke) => number, grenze: number): Ecke[][] {
  const aus: Ecke[][] = [];
  for (const d of dreiecke) {
    const w = d.map((e) => wert(e) - grenze);
    if (w.every((x) => x >= 0) || w.every((x) => x <= 0)) { aus.push(d); continue; }
    for (const oben of [1, -1]) {
      const v: Ecke[] = [];
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3; if (w[i] * oben >= 0) v.push(d[i]);
        if (w[i] * w[j] < 0) { const k = w[i] / (w[i] - w[j]); v.push(d[i].map((x, n) => x + (d[j][n] - x) * k)); }
      }
      for (let i = 1; i + 1 < v.length; i++) aus.push([v[0], v[i], v[i + 1]]);
    }
  }
  return aus;
}

export function mittelform(boot: THREE.Group): THREE.BufferGeometry {
  const fertig: THREE.BufferGeometry[] = [];
  boot.updateMatrixWorld(true);
  boot.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh || !m.visible) return;
    const stoff = m.material as THREE.MeshStandardMaterial; if (stoff.transparent || (stoff as THREE.Material).type === 'MeshBasicMaterial') return;
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld), p = g.getAttribute('position'), n = g.getAttribute('normal'), a = g.getAttribute('aRumpf');
    let d: Ecke[][] = [];
    for (let i = 0; i < p.count; i += 3) {
      if (Math.max(p.getY(i), p.getY(i + 1), p.getY(i + 2)) < TIEF) continue;
      d.push([0, 1, 2].map((k) => { const j = i + k; return [p.getX(j), p.getY(j), p.getZ(j), n.getX(j), n.getY(j), n.getZ(j), ...(a ? [a.getX(j), a.getY(j)] : [])]; }));
    }
    const grund = stoff.color.clone(); if (stoff.map) grund.multiply(mittlere(stoff.map));
    const r = stoff.userData.rumpf as RumpfFarben | undefined;
    if (r) { d = teile(teile(d, (e) => e[1], 0.03), (e) => e[1], 0.11); if (r.streifen) d = teile(teile(d, (e) => e[7], r.lage[0]), (e) => e[7], r.lage[1]); if (stoff.userData.holz) grund.multiply(mittlere(stoff.userData.holz)); }
    const zahl = d.length * 3, pos = new Float32Array(zahl * 3), nor = new Float32Array(zahl * 3), col = new Float32Array(zahl * 3), art = new Float32Array(zahl * 2); let i = 0;
    for (const e of d) {
      const y = (e[0][1] + e[1][1] + e[2][1]) / 3, ab = a ? (e[0][7] + e[1][7] + e[2][7]) / 3 : 0;
      const f = !r ? grund : y < 0.03 ? r.anti : y < 0.11 ? r.pass : r.streifen && ab > r.lage[0] && ab < r.lage[1] ? r.streifen : grund;
      for (const q of e) { pos.set(q.slice(0, 3), i * 3); nor.set(q.slice(3, 6), i * 3); col.set([f.r, f.g, f.b], i * 3); art.set([stoff.roughness, stoff.metalness], i * 2); i++; }
    }
    g.dispose(); if (!zahl) return;
    const neu = new THREE.BufferGeometry(); neu.setAttribute('position', new THREE.BufferAttribute(pos, 3)); neu.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); neu.setAttribute('color', new THREE.BufferAttribute(col, 3)); neu.setAttribute('aStoff', new THREE.BufferAttribute(art, 2));
    fertig.push(neu);
  });
  const g = mergeGeometries(fertig); fertig.forEach((q) => q.dispose());
  return g;
}

/** Ein Werkstoff für alle Mittelformen: Rauheit und Metall kommen aus dem Netz */
export function mittelstoff(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aStoff; varying vec2 vStoff;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vStoff = aStoff;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vStoff;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vStoff.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vStoff.y;');
  };
  m.customProgramCacheKey = () => 'mittelform';
  return m;
}
