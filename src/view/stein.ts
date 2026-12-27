import * as THREE from 'three';

/** Mauer aus Kalkstein (Burg in Trogir, Stadtmauer von Dubrovnik) */
export function steinMaterial(color: string): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide });
  // Quaderlagen und Verwitterung aus dem Ort in der Welt, ohne Bild
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOrt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOrt = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vOrt; float zufallB(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float weichB(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(zufallB(i), zufallB(i + vec2(1, 0)), f.x), mix(zufallB(i + vec2(0, 1)), zufallB(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float laengs = vOrt.x + vOrt.z, lage = floor(vOrt.y / 0.45); vec2 q = vec2(floor((laengs + mod(lage, 2.0) * 0.45) / 0.9), lage);
      // In der Ferne verschwimmen die Quader, sonst flimmern sie
      float nah = 1.0 - smoothstep(0.15, 0.6, max(fwidth(vOrt.y), fwidth(laengs)));
      diffuseColor.rgb *= 1.0 + (zufallB(q) - 0.5) * 0.4 * nah;
      // Fugen zwischen den Quadern; Regenfahnen von oben, dunkler Sockel
      vec2 fu = abs(fract(vec2((laengs + mod(lage, 2.0) * 0.45) / 0.9, vOrt.y / 0.45)) - 0.5); diffuseColor.rgb *= 1.0 - 0.35 * nah * max(smoothstep(0.46, 0.5, fu.x), smoothstep(0.42, 0.5, fu.y));
      diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.55, 0.85, weichB(vec2(laengs * 1.3, vOrt.y * 0.07))) - 0.2 * (1.0 - smoothstep(1.0, 4.0, vOrt.y));
      diffuseColor.rgb *= 0.74 + 0.62 * weichB(vec2(laengs * 0.35, vOrt.y * 0.12)) * (0.6 + 0.4 * weichB(vec2(laengs, vOrt.y) * 0.9));`);
  };
  m.customProgramCacheKey = () => 'burg';
  return m;
}
