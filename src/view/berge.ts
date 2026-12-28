import * as THREE from 'three';

// Berge am Horizont als drei Kulissen hintereinander: Silhouette aus echten Höhen (scripts/import-berge.ts, EMODnet), je weiter weg, desto mehr im Dunst.
// Gezeichnet wie der Himmel hinter allem, wandert mit der Kamera; nur wenige hundert Dreiecke. Farben und feine Zacken erfunden.

export interface Bergkulisse { /** Grad zwischen zwei Richtungen, ab Nord im Uhrzeigersinn */ schritt: number; /** Blickwinkel in Hundertstel Grad, nah bis fern */ lagen: number[][] }

const WEIT = 890;
/** Netze, die der Durchgang für die Umgebungsverdeckung auslässt (postprocessing.ts): Er rechnete sie sonst schwarz */
export const OHNE_VERDECKUNG = new Set<THREE.Object3D>();
const TON = [[0.16, 0.26, 0.12, 0.13], [0.25, 0.33, 0.27, 0.32], [0.33, 0.41, 0.48, 0.54]];

/** unten: Fuß der Kulisse unter dem Horizont; 0, wenn das ferne Ufer davor selbst gezeichnet wird */
export function baueBerge(k: Bergkulisse, unten = -0.02): THREE.Mesh {
  const pos: number[] = [], art: number[] = [], idx: number[] = [], fein = 4, zufall = (n: number) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
  // ferne zuerst, die nahen decken sie zu
  for (const l of [2, 1, 0]) {
    const w = k.lagen[l], n = w.length * fein, von = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const u = (i % n) / fein, a = Math.floor(u), t = u - a, hier = (w[a] * (1 - t) + w[(a + 1) % w.length] * t) / 100, zacke = hier * 0.07 * (zufall((i % n) + l * 500) - 0.5);
      const oben = Math.max(0, hier + zacke) * (Math.PI / 180), azi = (u * k.schritt * Math.PI) / 180;
      [unten, Math.tan(oben)].forEach((h, o) => { pos.push(Math.sin(azi), h, -Math.cos(azi)); art.push(l, o); });
      if (i) { const q = von + i * 2; idx.push(q - 2, q, q - 1, q - 1, q, q + 1); }
    }
  }
  // So weit weg wie der Himmel: Die Umgebungsverdeckung zeichnet das Netz mit eigenem Material und hielte es sonst für eine Wand vor der Kamera
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos.map((v) => v * WEIT), 3)); g.setAttribute('aArt', new THREE.Float32BufferAttribute(art, 2)); g.setIndex(idx);
  const nebel = { value: new THREE.Color() };
  const stoff = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthWrite: false, fog: false, uniforms: { uNebel: nebel, uTon: { value: TON.map((t) => new THREE.Vector4(...(t as [number, number, number, number]))) } },
    vertexShader: `attribute vec2 aArt; varying vec2 vArt; varying vec3 vOrt; void main(){ vArt = aArt; vOrt = position / ${WEIT}.0; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 uNebel; uniform vec4 uTon[3]; varying vec2 vArt; varying vec3 vOrt;
      float z(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float weich(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(z(i), z(i + vec2(1, 0)), f.x), mix(z(i + vec2(0, 1)), z(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec4 t = vArt.x < 0.5 ? uTon[0] : vArt.x < 1.5 ? uTon[1] : uTon[2];
        // Hänge: Rinnen und Rücken, unten mehr Dunst als am Kamm
        float azi = atan(vOrt.x, -vOrt.z), hang = weich(vec2(azi * 60.0 + vOrt.y * 90.0, vOrt.y * 60.0)) * 0.6 + weich(vec2(azi * 170.0 - vOrt.y * 120.0, vOrt.y * 150.0)) * 0.4;
        float helle = dot(uNebel, vec3(0.33)) / 0.81; // nachts dunkel wie der Nebel
        vec3 berg = t.rgb * (0.8 + 0.4 * hang) * helle;
        gl_FragColor = vec4(mix(berg, uNebel, clamp(t.a + (1.0 - vArt.y) * 0.2, 0.0, 0.94)), 1.0);
        #include <colorspace_fragment>
      }` });
  const m = new THREE.Mesh(g, stoff); m.name = 'berge'; m.renderOrder = 0.6; m.frustumCulled = false;
  // Lage unmittelbar setzen: Der Hafen ist als feste Gruppe eingefroren (matrixAutoUpdate aus)
  m.onBeforeRender = (_r, s, cam) => { m.matrixWorld.identity().copyPosition(cam.matrixWorld); const f = (s as THREE.Scene).fog; if (f) nebel.value.copy(f.color); };
  OHNE_VERDECKUNG.clear(); OHNE_VERDECKUNG.add(m); // es gibt immer nur einen Hafen
  return m;
}
