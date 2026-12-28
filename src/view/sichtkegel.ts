import * as THREE from 'three';

// Sichtkegel: Häuser und Bäume zwischen Kamera und eigenem Boot lösen sich im Bild weich auf, damit sie das Boot nicht verdecken.
// Nur das Bild: Schatten (eigener Tiefenshader), Windschutz und Kollision bleiben. Aufgelöst wird mit einem festen
// Punktmuster je Bildpunkt (kein Durchsichtig-Sortieren nötig, darum billig).

/** Kamera, Zielpunkt (Boot) und Halbmesser des Kegels am Boot in m; an = 0 schaltet ab */
export const SICHT = {
  uSichtKamera: { value: new THREE.Vector3() },
  uSichtZiel: { value: new THREE.Vector3() },
  uSichtRadius: { value: 6 },
  uSichtAn: { value: 0 },
};

const KOPF = 'uniform vec3 uSichtKamera; uniform vec3 uSichtZiel; uniform float uSichtRadius; uniform float uSichtAn; varying vec3 vSichtOrt;';
const PRUEFUNG = /* glsl */ `
  if (uSichtAn > 0.5) {
    vec3 ab = uSichtZiel - uSichtKamera; float lang = length(ab);
    float t = dot(vSichtOrt - uSichtKamera, ab) / (lang * lang);
    // fast ein Zylinder: auch dicht vor der Kamera breit genug, sonst bleibt beim Heranzoomen ein Dach als Abdeckung;
    // hinter der Kamera und kurz vor dem Boot nichts
    float r = mix(0.7, 1.0, clamp(t, 0.0, 1.0)) * uSichtRadius;
    float d = length(vSichtOrt - (uSichtKamera + ab * t));
    float weg = (1.0 - smoothstep(0.65 * r, r, d)) * step(0.0, t) * (1.0 - smoothstep(0.86, 0.97, t));
    // 4×4-Punktmuster (Bayer): je mehr weg, desto mehr Bildpunkte fallen aus
    vec2 q = mod(floor(gl_FragCoord.xy), 4.0);
    float b = mod(q.x * 2.0 + q.y * 3.0, 4.0) * 0.25 + (mod(q.x, 2.0) * 2.0 + mod(q.y, 2.0)) * 0.0625;
    if (weg > b + 0.03) discard;
  }
`;

/** Material um den Sichtkegel erweitern (verträgt ein vorhandenes onBeforeCompile) */
export function mitSichtkegel<M extends THREE.Material>(m: M): M {
  const vorher = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => {
    vorher(s, r);
    Object.assign(s.uniforms, SICHT);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vSichtOrt;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 sp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            sp = instanceMatrix * sp;
          #endif
          vSichtOrt = (modelMatrix * sp).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `${KOPF}\nvoid main() {`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${PRUEFUNG}`);
  };
  m.customProgramCacheKey = () => key() + '-sicht';
  return m;
}

/** Steht die Kamera in einem Haus, sieht man hindurch: Die Umgebungsverdeckung zeichnet Wände aber beidseitig (postprocessing.ts) und malte die Zimmerecke als Streifen
 *  ins Bild. Für dieses Netz zählen dort nur die Außenseiten.
 *  needsUpdate: Das Shaderprogramm hängt an der Seite, three.js behielte sonst das zuerst übersetzte – dann stimmt die Verdeckung an Himmel, Rümpfen und Segeln nicht (dunkler Himmel) */
export function nurAussen(m: THREE.Mesh) {
  let vorher: THREE.Side | null = null;
  const setze = (stoff: THREE.Material, seite: THREE.Side) => { stoff.side = seite; stoff.needsUpdate = true; };
  m.onBeforeRender = (_r, _s, _k, _g, stoff) => { if (stoff !== m.material && stoff.side === THREE.DoubleSide) { vorher = stoff.side; setze(stoff, THREE.FrontSide); } };
  m.onAfterRender = (_r, _s, _k, _g, stoff) => { if (vorher !== null) { setze(stoff, vorher); vorher = null; } };
}
