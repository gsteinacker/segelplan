import * as THREE from 'three';
import { FENSTERLICHT } from './mauerwerk';

// Gemeinsames für gemalte Fassaden (Häuser, Speicherstadt, Hochhäuser in Bremerhaven): Rauschen, Flächen mit sauberer Kante und ein Sammler,
// der einen ganzen Bau in einem Netz und einem Zeichenaufruf hält. Fenster malt der Shader, sie kosten kein Dreieck.

export const MUSTER = /* glsl */ `
  float hz(vec2 p) { p = fract(p * vec2(0.1031, 0.1237)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
  float rz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hz(i), hz(i + vec2(1, 0)), f.x), mix(hz(i + vec2(0, 1)), hz(i + vec2(1, 1)), f.x), f.y); }
  // Anteil des Bildpunkts (Breite w), der zwischen a und b liegt. Weiche Kanten allein (smoothstep) liefen in der Ferne und an schräg gesehenen
  // Wänden über: aus Rahmen und Sprossen wurden weiße Striche
  float streifen(float p, float a, float b, float w) { return clamp((min(p + 0.5 * w, b) - max(p - 0.5 * w, a)) / w, 0.0, 1.0); }
  // dasselbe in einem Raster der Weite zelle (p von der Mitte aus); ist ein Bildpunkt so groß wie eine Zelle, bleibt der mittlere Anteil
  float raster(float p, float a, float b, float w, float zelle) { return mix(streifen(p, a, b, min(w, zelle)), clamp((b - a) / zelle, 0.0, 1.0), smoothstep(0.4, 1.0, w / zelle)); }
  // w: Größe eines Bildpunkts; wird von der stetigen Lage auf der Wand genommen, sonst entstehen Striche an den Fensterachsen
  float feld(vec2 p, vec2 a, vec2 b, vec2 w, vec2 zelle) { return raster(p.x, a.x, b.x, w.x, zelle.x) * raster(p.y, a.y, b.y, w.y, zelle.y); }
  // Linie der halben Breite r im Abstand d; mittel: ihr Anteil an der Fläche, zelle: Abstand der Linien
  float linie(float d, float r, float w, float mittel, float zelle) { return mix(clamp((r - d) / w + 0.5, 0.0, 1.0), mittel, smoothstep(0.3, 1.0, w / zelle)); }
  float matt;
`;

export type P3 = [number, number, number];

/** Sammelt Flächen in lokalen Koordinaten (x, y, Höhe). Je Ecke: Farbe, Lage auf der Wand (längs, Höhe), Wandlänge, Art und Zufallszahl der Fläche */
export class Bau {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private lage: number[] = []; private art: number[] = [];
  private farbe = new THREE.Color();

  /** ebenes, konvexes Vieleck, von außen gegen den Uhrzeigersinn; laenge: Wandlänge für das Fensterraster, sonst die Breite der Fläche */
  flaeche(poly: P3[], farbe: string, art: number, z = 0, laenge?: number) {
    const n = new THREE.Vector3();
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; n.x += (a[1] - b[1]) * (a[2] + b[2]); n.y += (a[2] - b[2]) * (a[0] + b[0]); n.z += (a[0] - b[0]) * (a[1] + b[1]); });
    if (n.lengthSq() < 1e-8) return;
    n.normalize();
    const l = Math.hypot(n.x, n.y), tx = l > 1e-3 ? -n.y / l : 1, ty = l > 1e-3 ? n.x / l : 0, u = poly.map((v) => v[0] * tx + v[1] * ty), u0 = Math.min(...u), lang = laenge ?? Math.max(...u) - u0;
    const { r, g, b } = this.farbe.set(farbe);
    for (let i = 1; i < poly.length - 1; i++) for (const k of [0, i, i + 1]) {
      const v = poly[k];
      this.p.push(v[0], v[2], -v[1]); this.n.push(n.x, n.z, -n.y); this.c.push(r, g, b); this.lage.push(u[k] - u0, v[2], lang); this.art.push(art, z);
    }
  }

  /** Wände auf einem Umriss gegen den Uhrzeigersinn */
  waende(pts: [number, number][], von: number, bis: number, farbe: string, art: number, z = 0) {
    pts.forEach(([ax, ay], i) => { const [bx, by] = pts[(i + 1) % pts.length]; this.flaeche([[ax, ay, von], [bx, by, von], [bx, by, bis], [ax, ay, bis]], farbe, art, z + i); });
  }

  /** waagerechte Fläche auf einem beliebigen Umriss gegen den Uhrzeigersinn; unten: von unten zu sehen */
  deckel(pts: [number, number][], hoehe: number, farbe: string, art: number, unten = false) {
    const { r, g, b } = this.farbe.set(farbe);
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(pts.map(([x, y]) => new THREE.Vector2(x, y)), [])) {
      const [a, e, f] = [pts[i], pts[j], pts[k]], links = (e[0] - a[0]) * (f[1] - a[1]) - (e[1] - a[1]) * (f[0] - a[0]) > 0;
      for (const v of links !== unten ? [a, e, f] : [a, f, e]) { this.p.push(v[0], hoehe, -v[1]); this.n.push(0, unten ? -1 : 1, 0); this.c.push(r, g, b); this.lage.push(v[0], v[1], 0); this.art.push(art, 0); }
    }
  }

  /** dünner vierkantiger Stab von a nach b, Dicke d */
  stab(a: P3, b: P3, d: number, farbe: string, art: number) {
    const w = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), q = new THREE.Vector3(0, 0, 1);
    if (Math.abs(w.z) > 0.9) q.set(1, 0, 0);
    const s = new THREE.Vector3().crossVectors(w, q).normalize(), t = new THREE.Vector3().crossVectors(w, s), o = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => s.clone().multiplyScalar((i * d) / 2).addScaledVector(t, (j * d) / 2));
    const e = (v: P3, k: number): P3 => [v[0] + o[k].x, v[1] + o[k].y, v[2] + o[k].z];
    for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; this.flaeche([e(a, k), e(a, m), e(b, m), e(b, k)], farbe, art); }
  }

  bauen(m: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry(), f = (name: string, werte: number[], k: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(werte, k));
    f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('aLage', this.lage, 3); f('aArt', this.art, 2);
    const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true;
    return o;
  }
}

/** Material zu `Bau`: `malen` ändert c (Farbe), matt und schein (Licht bei Nacht); bekannt sind vLage (längs, Höhe, Wandlänge), vArt (Art, Zufall), vOrt, vNorm */
export function fassadenMaterial(kennung: string, malen: string, metall = 0): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: metall });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNacht = FENSTERLICHT;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aLage; attribute vec2 aArt; varying vec3 vLage; varying vec2 vArt; varying vec3 vOrt; varying vec3 vNorm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLage = aLage; vArt = aArt; vOrt = position; vNorm = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLage; varying vec2 vArt; varying vec3 vOrt; varying vec3 vNorm; uniform float uNacht; vec3 schein = vec3(0.0);\n${MUSTER}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n vec3 c = diffuseColor.rgb; matt = 0.9; int art = int(vArt.x + 0.5); vec2 q = vLage.xy, px = fwidth(q) + 1e-4;\n${malen}\n diffuseColor.rgb = c;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += schein * uNacht;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = matt;');
  };
  m.customProgramCacheKey = () => `fassade-${kennung}`;
  return m;
}
