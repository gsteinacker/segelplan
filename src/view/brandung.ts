import * as THREE from 'three';

// Schaumsaum am Fuß der Steinmolen. Nur Bild, ohne Wirkung im Fahrmodell. Stark ist der Saum dort, wo der Wind
// auf die Mole steht und davor freies Wasser liegt; im Hafenbecken plätschert es nur.

/** gemeinsame Werte für alle Molen; HarborView.bewege setzt sie je Bild */
export const SEE = { uZeit: { value: 0 }, /** Richtung, aus der der Wind kommt (Szene x/z), Länge = Stärke 0…1 */ uWind: { value: new THREE.Vector2() }, /** 1 am Tag */ uLicht: { value: 1 } };

/** Kantenstück der Mole: Anfang, Ende (Hafen-Koordinaten), Normale zum Wasser, freies Wasser davor 0…1 */
export interface Ufer { a: [number, number]; b: [number, number]; n: [number, number]; offen: number }
const INNEN = 0.5, AUSSEN = 1.5;

export function buildBrandung(ufer: Ufer[]): THREE.Mesh {
  const pos: number[] = [], saum: number[] = [], nrm: number[] = [], idx: number[] = [];
  // an gemeinsamen Ecken die Normalen mitteln, sonst klafft der Saum auseinander
  const key = (p: [number, number]) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
  const ecken = new Map<string, [number, number]>();
  for (const u of ufer) for (const p of [u.a, u.b]) { const e = ecken.get(key(p)) ?? [0, 0]; ecken.set(key(p), [e[0] + u.n[0], e[1] + u.n[1]]); }
  let laenge = 0;
  for (const u of ufer) {
    const l = Math.hypot(u.b[0] - u.a[0], u.b[1] - u.a[1]), i = pos.length / 3;
    for (const [p, s] of [[u.a, laenge], [u.b, laenge + l]] as const) {
      const e = ecken.get(key(p))!, d = Math.hypot(...e) || 1, nx = e[0] / d, ny = e[1] / d;
      for (const [v, w] of [[0, -INNEN], [1, AUSSEN]]) {
        pos.push(p[0] + nx * w, 0.09, -(p[1] + ny * w));
        saum.push(s, v, u.offen);
        nrm.push(u.n[0], -u.n[1]);
      }
    }
    idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    laenge += l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aSaum', new THREE.Float32BufferAttribute(saum, 3));
  g.setAttribute('aN', new THREE.Float32BufferAttribute(nrm, 2));
  // nach oben gerichtet: Der eigene Shader braucht das nicht, die Umgebungsverdeckung (Stufe „hoch“) malt den Saum sonst schwarz
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: SEE, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 aSaum; attribute vec2 aN; uniform vec2 uWind; varying vec3 vSaum; varying vec2 vOrt; varying float vKraft;
      void main() {
        vSaum = aSaum; vOrt = position.xz;
        vKraft = 0.34 + 0.14 * length(uWind) + 0.5 * max(0.0, dot(aN, uWind)) * aSaum.z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform float uZeit; uniform float uLicht; varying vec3 vSaum; varying vec2 vOrt; varying float vKraft;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float r(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        // jede Welle läuft auf (schnell) und zieht sich zurück (langsam), entlang der Mole versetzt
        float ph = fract(uZeit * 0.24 + r(vec2(vSaum.x * 0.11, 3.0)) * 2.0);
        float lauf = ph < 0.3 ? ph / 0.3 : 1.0 - (ph - 0.3) / 0.7;
        float breite = 0.3 + vKraft * (0.25 + 0.6 * lauf);
        float n = r(vOrt * 2.3 + uZeit * 0.15) * 0.6 + r(vOrt * 6.5 - uZeit * 0.25) * 0.4;
        float rand = 1.0 - smoothstep(breite * 0.45, breite, vSaum.y + (n - 0.5) * 0.45);
        float a = rand * smoothstep(0.62 - 0.45 * vKraft - 0.12 * lauf, 0.8 - 0.25 * vKraft, n) * (0.35 + 0.6 * vKraft);
        gl_FragColor = vec4(vec3(0.86, 0.91, 0.92) * uLicht, clamp(a, 0.0, 0.9));
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.renderOrder = 3; // über dem Wasser
  m.name = 'brandung';
  return m;
}
