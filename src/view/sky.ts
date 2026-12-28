import * as THREE from 'three';

/** Himmelsfarbe je Blickrichtung; auch das Wasser spiegelt damit den Himmel (Stufe „normal“ und „hoch“) */
export const HIMMEL_GLSL = /* glsl */ `
  #ifdef ABEND
  /** Abend: zur Sonne hin orange, gegenüber rosa, oben blau. Farben nach Augenschein (Darstellung) */
  vec3 himmelVerlauf(vec3 d, vec3 sun) {
    float h = max(d.y, 0.0), nah = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(sun.xz)); nah *= nah;
    vec3 rand = mix(vec3(0.62, 0.33, 0.30), vec3(1.0, 0.40, 0.11), nah), mitte = mix(vec3(0.28, 0.24, 0.38), vec3(0.72, 0.36, 0.25), nah);
    vec3 col = mix(mix(rand, mitte, smoothstep(0.0, 0.16, h)), vec3(0.055, 0.105, 0.26), smoothstep(0.10, 0.62, h));
    return mix(col, vec3(0.05, 0.07, 0.12), smoothstep(0.0, 0.12, -d.y));
  }
  #else
  vec3 himmelVerlauf(vec3 d, vec3 sun) {
    float h = d.y;
    vec3 zenith = vec3(0.06, 0.22, 0.48);
    vec3 mid = vec3(0.26, 0.52, 0.78);
    vec3 horizon = vec3(0.72, 0.82, 0.88);
    vec3 below = vec3(0.05, 0.16, 0.24);
    vec3 col = h > 0.0 ? mix(horizon, mid, smoothstep(0.0, 0.25, h)) : mix(horizon, below, smoothstep(0.0, 0.12, -h));
    col = h > 0.25 ? mix(mid, zenith, smoothstep(0.25, 0.9, h)) : col;
    return col;
  }
  #endif
  float hHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float hNoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    float a = hHash(i), b = hHash(i + vec2(1, 0)), c = hHash(i + vec2(0, 1)), d = hHash(i + vec2(1, 1));
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  #ifndef HIMMEL_OKTAVEN
    #define HIMMEL_OKTAVEN 5
  #endif
  float hFbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < HIMMEL_OKTAVEN; i++) { s += a * hNoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
    return s;
  }
  /** Haufenwolken auf einer gedachten Wolkenschicht, ziehen mit dem Wind */
  vec4 himmelWolken(vec3 d, vec3 sun, vec2 drift) {
    if (d.y <= 0.01) return vec4(0.0);
    vec2 p = d.xz / (d.y + 0.08) * 0.9 + drift;
    float n = hFbm(p);
    float dichte = smoothstep(0.5, 0.78, n) * smoothstep(0.01, 0.18, d.y);
    // Unterseite dunkler, zur Sonne hin heller
    float licht = 0.78 + 0.22 * max(dot(d, sun), 0.0) - 0.18 * smoothstep(0.6, 0.9, n);
    #ifdef ABEND
      return vec4(mix(vec3(0.60, 0.34, 0.36), vec3(1.0, 0.50, 0.28), 0.5 + 0.5 * dot(d, sun)) * licht, dichte * 0.85);
    #endif
    return vec4(vec3(0.95, 0.96, 0.98) * licht, dichte * 0.85);
  }
  #ifdef NACHT
  /** Sternklare Nacht ohne Mond, über dem Hafen (Norden) die Lichtglocke der Stadt. Heller als in Wirklichkeit, damit man am
   *  Bildschirm noch etwas unterscheidet (Darstellung, keine Messwerte) */
  vec3 himmel(vec3 d, vec3 sun, vec2 drift) {
    float h = max(d.y, 0.0);
    vec3 col = mix(vec3(0.020, 0.030, 0.050), vec3(0.004, 0.008, 0.020), smoothstep(0.0, 0.5, h));
    col += vec3(0.050, 0.032, 0.016) * exp(-h * 9.0) * smoothstep(-0.2, 1.0, -d.z);
    // unter dem Horizont dunkel: scheint sonst durchs Wasser und hört an der Kaimauer mit einer Kante auf
    col = mix(col, vec3(0.002, 0.004, 0.006), smoothstep(0.0, 0.06, -d.y));
    vec2 p = vec2(atan(d.z, d.x) * 60.0, d.y * 75.0), i = floor(p), f = fract(p) - 0.5;
    vec2 o = vec2(hHash(i + 3.1), hHash(i + 7.7)) - 0.5;
    float stern = step(0.86, hHash(i)) * smoothstep(0.12, 0.02, length(f - o * 0.7)) * smoothstep(0.04, 0.25, d.y) * (1.0 - smoothstep(0.85, 0.97, d.y));
    col += vec3(0.75, 0.82, 1.0) * stern * (0.15 + 0.6 * hHash(i + 1.3));
    #if defined(FOTOREAL) && !defined(OHNE_WOLKEN)
      vec4 w = himmelWolken(d, sun, drift);
      col = mix(col, vec3(0.013, 0.016, 0.024) + vec3(0.03, 0.019, 0.01) * exp(-h * 5.0), w.a);
    #endif
    return col;
  }
  #else
  vec3 himmel(vec3 d, vec3 sun, vec2 drift) {
    vec3 col = himmelVerlauf(d, sun);
    float sd = max(dot(d, sun), 0.0);
    col += vec3(1.0, 0.8, 0.55) * pow(sd, 12.0) * 0.18;
    #if defined(FOTOREAL) && !defined(OHNE_WOLKEN)
      vec4 w = himmelWolken(d, sun, drift);
      col = mix(col, w.rgb, w.a);
      col += vec3(1.0, 0.85, 0.6) * pow(sd, 400.0) * 0.9 * (1.0 - w.a);
    #else
      col += vec3(1.0, 0.85, 0.6) * pow(sd, 400.0) * 0.9;
      // leichte Schleierwolken
      float c = sin(d.x * 9.0 + d.z * 4.0) * sin(d.z * 7.0 - d.x * 3.0);
      #ifdef ABEND
        vec3 schleier = vec3(0.85, 0.48, 0.38);
      #else
        vec3 schleier = vec3(0.92, 0.95, 0.98);
      #endif
      col = mix(col, schleier, smoothstep(0.55, 1.0, c) * smoothstep(0.05, 0.35, d.y) * 0.25);
    #endif
    return col;
  }
  #endif
`;

/** Horizontfarbe der Nacht, für den Nebel */
export const HORIZONT_NACHT = new THREE.Color(0.024, 0.032, 0.048);
/** am Abend: Mittel ringsum aus `himmelVerlauf`, denn der Nebel kennt keine Blickrichtung */
export const HORIZONT_ABEND = new THREE.Color(0.70, 0.38, 0.28);
/** Horizontfarbe aus `himmelVerlauf`; Nebel in dieser Farbe lässt Ferne in den Himmel übergehen */
export const HORIZONT = new THREE.Color(0.72, 0.82, 0.88);

export interface Himmel {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  uniforms: { uSun: { value: THREE.Vector3 }; uDrift: { value: THREE.Vector2 } };
}

// Eigener Verlaufs-Shader statt three/addons Sky.js: begrenzte Helligkeit, damit Bloom nur Leuchtendes erfasst
export function makeSky(sunDir: THREE.Vector3): Himmel {
  const uniforms = { uSun: { value: sunDir.clone() }, uDrift: { value: new THREE.Vector2() } };
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
      uniform vec3 uSun; uniform vec2 uDrift; varying vec3 vDir;
      ${HIMMEL_GLSL}
      void main(){
        gl_FragColor = vec4(himmel(normalize(vDir), normalize(uSun), uDrift), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), material);
  // nach Booten und Land zeichnen: Der Wolken-Shader rechnet dann nur, wo Himmel zu sehen ist
  mesh.renderOrder = 0.5;
  // Himmel wandert mit der Kamera: sonst fährt man in großen Häfen (Ausschnitt über 1,8 km) aus der Kugel heraus
  mesh.onBeforeRender = (_r, _s, cam) => { mesh.position.copy(cam.position); mesh.updateMatrixWorld(); };
  mesh.frustumCulled = false;
  return { mesh, material, uniforms };
}

/** Umgebungskarte aus dem Himmel; nur bei Wechsel neu rechnen, nicht je Bild */
export function himmelsUmgebung(renderer: THREE.WebGLRenderer, material: THREE.ShaderMaterial): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const kugel = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), material);
  envScene.add(kugel);
  const tex = pmrem.fromScene(envScene).texture;
  kugel.geometry.dispose();
  pmrem.dispose();
  return tex;
}
