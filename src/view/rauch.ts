import * as THREE from 'three';
import { OHNE_VERDECKUNG } from './berge';

// Rauchfahne eines Kohledampfers: Ballen steigen aus dem Schornstein, treiben mit dem wahren Wind und werden größer und blasser. Weil jeder Ballen dort bleibt, wo er
// ausgestoßen wurde, und nur der Wind ihn versetzt, liegt die Fahne von selbst so, wie man sie von Dampfern kennt: Bei achterlichem Wind steigt sie steil, gegenan
// zieht sie weit nach achtern. Ein Zeichenaufruf. Steighöhe, Lebensdauer und Dichte nach Augenschein (Modell).

/** Ballen in Umlauf, Ausstoß je Sekunde; ein Ballen lebt ZAHL / JE_S Sekunden */
const ZAHL = 230, JE_S = 7, LEBEN = ZAHL / JE_S;

export class Rauchfahne {
  readonly group = new THREE.Group();
  private ort = new Float32Array(ZAHL * 3); private art = new Float32Array(ZAHL * 3); // art: Alter 0…1, Dichte, Zufall
  private alter = new Float32Array(ZAHL).fill(1e9); private dicht = new Float32Array(ZAHL);
  private naechster = 0; private rest = 0; private zeit = NaN; private uhr = 0;
  private aOrt: THREE.InstancedBufferAttribute; private aArt: THREE.InstancedBufferAttribute;
  private stoff: THREE.ShaderMaterial; private netz: THREE.Mesh;

  constructor() {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.getAttribute('position')); g.instanceCount = ZAHL;
    this.aOrt = new THREE.InstancedBufferAttribute(this.ort, 3).setUsage(THREE.DynamicDrawUsage); this.aArt = new THREE.InstancedBufferAttribute(this.art, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('ort', this.aOrt); g.setAttribute('art', this.aArt);
    this.stoff = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uJung: { value: new THREE.Color('#231f1c') }, uAlt: { value: new THREE.Color('#6d665f') }, uHell: { value: 1 }, uDa: { value: 1 } }]),
      transparent: true, depthWrite: false, fog: true,
      vertexShader: `attribute vec3 ort; attribute vec3 art; varying vec2 vP; varying vec3 vA;
        #include <fog_pars_vertex>
        void main() {
          vP = position.xy; vA = art; float r = 0.65 + 6.2 * pow(art.x, 0.75), w = art.z * 6.28 + art.x * 1.5;
          vec4 mvPosition = viewMatrix * vec4(ort, 1.0);
          if (art.x >= 1.0) r = 0.0;
          mvPosition.xy += mat2(cos(w), sin(w), -sin(w), cos(w)) * position.xy * r;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform vec3 uJung, uAlt; uniform float uHell, uDa; varying vec2 vP; varying vec3 vA;
        #include <common>
        #include <fog_pars_fragment>
        float w2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float rausch(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(w2(i), w2(i + vec2(1, 0)), f.x), mix(w2(i + vec2(0, 1)), w2(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float n = rausch(vP * 2.2 + vA.z * 37.0) * 0.65 + rausch(vP * 5.0 + vA.z * 71.0) * 0.35, d = length(vP) + (n - 0.5) * 0.55;
          float a = smoothstep(1.0, 0.15, d) * vA.y * smoothstep(0.0, 0.012, vA.x) * pow(max(0.0, 1.0 - vA.x), 1.6) * uDa;
          if (a < 0.004) discard;
          // oben heller als unten, sonst sieht die Fahne aus wie ausgeschnitten
          gl_FragColor = vec4(mix(uJung, uAlt, min(1.0, vA.x * 1.7)) * (0.82 + 0.4 * n) * uHell, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    this.netz = new THREE.Mesh(g, this.stoff); this.netz.frustumCulled = false; this.netz.renderOrder = 4; this.group.name = 'rauch'; this.group.add(this.netz);
    this.leeren();
  }

  leeren() { this.alter.fill(1e9); for (let i = 0; i < ZAHL; i++) this.art[i * 3] = 1; this.aArt.needsUpdate = true; this.zeit = NaN; this.rest = 0; }

  /** Ballen, die gerade zu sehen sind (Browser-Test) */
  get zahl() { let n = 0; for (const a of this.alter) if (a < LEBEN) n++; return n; }

  /** t: Uhr der Simulation (s). quelle: Schornsteinmündung in Weltkoordinaten, null wenn kein Dampfer fährt; wx, wz: Wind (m/s); hell: 1 am Tag; da: Schiff eingeblendet */
  bewege(t: number, quelle: THREE.Vector3 | null, wx: number, wz: number, hell: number, da: number) {
    let dt = t - this.zeit; if (!(dt >= 0 && dt < 5)) { if (dt < 0 || dt >= 5) this.leeren(); dt = 0; } this.zeit = t;
    this.stoff.uniforms.uHell.value = hell; this.stoff.uniforms.uDa.value = da;
    OHNE_VERDECKUNG.add(this.netz);
    if (dt > 0) {
      this.uhr += dt;
      for (let i = 0; i < ZAHL; i++) {
        const a = (this.alter[i] += dt); if (a >= LEBEN) { this.art[i * 3] = 1; continue; }
        // Auftrieb lässt nach, dazu Wirbel; am Schornstein nimmt der Wind den Ballen erst allmählich mit
        const mit = 1 - Math.exp(-(a + 0.3) / 0.8), z = this.art[i * 3 + 2] * 40;
        this.ort[i * 3] += (wx * mit + 0.35 * Math.sin(a * 0.7 + z)) * dt; this.ort[i * 3 + 2] += (wz * mit + 0.35 * Math.cos(a * 0.6 + z * 1.7)) * dt;
        this.ort[i * 3 + 1] += (2.2 * Math.exp(-a / 3) + 0.12) * dt;
        this.art[i * 3] = a / LEBEN;
      }
      if (quelle) for (this.rest += dt * JE_S; this.rest >= 1; this.rest--) {
        const i = this.naechster; this.naechster = (i + 1) % ZAHL;
        const v = Math.sin((this.uhr + this.rest) * 91.7) * 43758.5, r = v - Math.floor(v);
        this.alter[i] = this.rest / JE_S; this.ort.set([quelle.x, quelle.y, quelle.z], i * 3);
        // Der Heizer legt alle 40 s nach: dann wird der Rauch für einige Sekunden schwarz und dicht
        this.dicht[i] = 0.34 + 0.4 * Math.max(0, Math.sin((this.uhr * Math.PI) / 20)) ** 2;
        this.art.set([this.alter[i] / LEBEN, this.dicht[i], r], i * 3);
      }
      this.aOrt.needsUpdate = this.aArt.needsUpdate = true;
    }
    this.group.visible = this.zahl > 0;
  }
  entferne() { OHNE_VERDECKUNG.delete(this.netz); this.netz.geometry.dispose(); this.stoff.dispose(); this.group.removeFromParent(); }
}
