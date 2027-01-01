import * as THREE from 'three';
import { OHNE_VERDECKUNG } from './berge';

// Kielwasser und Bugwelle fahrender Boote, nur Bild ohne Wirkung im Fahrmodell.
// Stärke nach der Rumpfgeschwindigkeit v ≈ 1,25·√L m/s (Faustregel 1,34·√(LWL in ft) kn), Keilwinkel 19,5° nach Kelvin,
// Länge der Heckwellen λ = 2πv²/g (Tiefwasser); Breite, Lebensdauer und Aufbrechen des Schaums nach Augenschein (Modell).

/** Punkte der Spur je Boot */
const N = 48;
/** so lange (s) bleibt die Spur sichtbar */
const LEBEN = 22;

const RAUSCHEN = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
`;

const spurMaterial = (hell: { value: number }) => new THREE.ShaderMaterial({
  uniforms: { uHell: hell },
  transparent: true, depthWrite: false,
  vertexShader: /* glsl */ `
    attribute vec3 aSpur; varying vec3 vSpur; varying vec2 vOrt;
    void main() { vSpur = aSpur; vOrt = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform float uHell; varying vec3 vSpur; varying vec2 vOrt;
    ${RAUSCHEN}
    void main() {
      // vSpur: Seite (−1 … 1), Alter (0 … 1), Stärke
      float alter = vSpur.y, rand = 1.0 - smoothstep(0.35, 1.0, abs(vSpur.x));
      // junger Schaum dicht, älterer reißt zu Streifen und Flecken auf
      float n = noise(vOrt * 1.3) * 0.6 + noise(vOrt * 4.1) * 0.4;
      float schaum = smoothstep(0.3 + 0.45 * alter, 0.5 + 0.45 * alter, n);
      float a = vSpur.z * rand * schaum * pow(1.0 - alter, 2.0) * 0.5;
      if (a < 0.01) discard;
      gl_FragColor = vec4(vec3(0.92, 0.96, 0.97) * uHell, a);
      #include <colorspace_fragment>
    }
  `,
});

const bugMaterial = (hell: { value: number }) => new THREE.ShaderMaterial({
  uniforms: { uHell: hell, uStaerke: { value: 0 }, uV: { value: 0 }, uMass: { value: new THREE.Vector3() }, uZeit: { value: 0 } },
  transparent: true, depthWrite: false,
  vertexShader: /* glsl */ `
    varying vec2 vLok; varying vec2 vOrt;
    void main() { vLok = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); vOrt = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }
  `,
  fragmentShader: /* glsl */ `
    uniform float uHell, uStaerke, uV, uZeit; uniform vec3 uMass; varying vec2 vLok; varying vec2 vOrt;
    ${RAUSCHEN}
    void main() {
      // uMass: Bug (m vor der Mitte), halbe Breite, Länge des Keils
      float hinter = uMass.x - vLok.x, q = abs(vLok.y), hb = uMass.y;
      if (hinter < 0.0) discard;
      float weg = hinter / uMass.z;
      // Bugwelle: liegt am Bug an der Bordwand und läuft im Kelvin-Winkel auseinander
      float arm = hb * 0.95 * sqrt(clamp(hinter / (uMass.x * 0.7), 0.0, 1.0)) + hinter * 0.354;
      float breite = 0.12 + hinter * 0.05;
      float d = (q - arm) / breite;
      float n = noise(vOrt * 2.2 + uZeit * 0.5) * 0.6 + noise(vOrt * 6.0) * 0.4;
      float schaum = exp(-d * d) * smoothstep(0.2 + 0.55 * weg, 0.4 + 0.55 * weg, n) * (1.0 - smoothstep(0.3, 1.0, weg));
      // Querwellen im Keil und schräge Wellen außen am Arm: heller Kamm, dunkleres Tal
      float lambda = max(6.2832 * uV * uV / 9.81, 0.6);
      float innen = smoothstep(0.0, 0.6, arm - q) * smoothstep(0.0, lambda, hinter);
      float aussen = smoothstep(0.0, 0.3, q - arm) * exp(-(q - arm) / (1.0 + hinter * 0.15));
      float welle = cos(6.2832 * hinter / lambda) * innen + cos(6.2832 * (q - arm) * 0.92 / (lambda * 0.6) - 6.2832 * hinter / lambda) * aussen * 0.8;
      float ab = (1.0 - smoothstep(0.0, 1.0, weg)) * uStaerke;
      vec3 col = welle > 0.0 ? vec3(0.85, 0.93, 0.95) : vec3(0.0, 0.04, 0.07);
      float a = abs(welle) * 0.14 * ab;
      col = mix(col, vec3(0.92, 0.96, 0.97), clamp(schaum * uStaerke * 1.4, 0.0, 1.0));
      a = max(a, schaum * 0.8 * uStaerke);
      if (a < 0.01) discard;
      gl_FragColor = vec4(col * uHell, a);
      #include <colorspace_fragment>
    }
  `,
});

interface Punkt { x: number; z: number; nx: number; nz: number; t: number; s: number }

class Spur {
  readonly spur: THREE.Mesh;
  readonly bug: THREE.Mesh;
  private pkt: Punkt[] = [];
  private ort: THREE.BufferAttribute;
  private daten: THREE.BufferAttribute;
  private alt: { x: number; y: number; t: number } | null = null;
  private v = 0;
  private L = 0;
  gesehen = 0;

  constructor(spurMat: THREE.ShaderMaterial, hell: { value: number }) {
    const g = new THREE.BufferGeometry();
    this.ort = new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.daten = new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.ort); g.setAttribute('aSpur', this.daten);
    const idx: number[] = [];
    for (let i = 0; i < N; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    g.setIndex(idx); g.setDrawRange(0, 0);
    this.spur = new THREE.Mesh(g, spurMat); this.spur.frustumCulled = false; this.spur.renderOrder = 3;
    this.bug = new THREE.Mesh(new THREE.BufferGeometry(), bugMaterial(hell)); this.bug.renderOrder = 3; this.bug.frustumCulled = false;
  }

  private baueBug(L: number, B: number) {
    this.L = L;
    const lang = L * 2.2 + 6, breit = B / 2 + lang * 0.4 + 2, g = new THREE.PlaneGeometry(lang + 1, 2 * breit);
    g.rotateX(-Math.PI / 2); g.translate(L * 0.48 + 0.5 - (lang + 1) / 2, 0.06, 0);
    this.bug.geometry.dispose(); this.bug.geometry = g;
  }

  bewege(x: number, y: number, psi: number, L: number, B: number, t: number) {
    if (L !== this.L) this.baueBug(L, B);
    const a = this.alt, dt = a ? t - a.t : 0;
    if (a && (dt < 0 || Math.hypot(x - a.x, y - a.y) > Math.max(15 * dt, 3))) { this.pkt = []; this.v = 0; } // neu begonnen oder versetzt statt gefahren
    else if (a && dt > 1e-4) {
      const vx = (x - a.x) / dt, vy = (y - a.y) / dt, vl = vx * Math.cos(psi) + vy * Math.sin(psi);
      this.v += (vl - this.v) * Math.min(1, dt * 2);
    }
    if (!a || dt > 1e-4 || dt < 0) this.alt = { x, y, t };
    const v = Math.abs(this.v), c = Math.cos(psi), s = Math.sin(psi);
    const staerke = Math.max(0, Math.min(1, (v / (1.25 * Math.sqrt(L)) - 0.04) / 0.5));
    // Heck: bei Rückwärtsfahrt läuft die Welle vom Heck aus, die Spur vor dem Bug
    const vor = this.v >= 0, hx = x - (vor ? 1 : -1) * c * L * 0.45, hy = y - (vor ? 1 : -1) * s * L * 0.45;
    const letzter = this.pkt[this.pkt.length - 1];
    if (!letzter || Math.hypot(hx - letzter.x, -hy - letzter.z) > Math.max(0.6, L / 6)) {
      this.pkt.push({ x: hx, z: -hy, nx: -s, nz: -c, t, s: staerke });
      if (this.pkt.length > N) this.pkt.shift();
    }
    while (this.pkt.length && t - this.pkt[0].t > LEBEN) this.pkt.shift();
    const alle = [...this.pkt, { x: hx, z: -hy, nx: -s, nz: -c, t, s: staerke }];
    alle.forEach((p, i) => {
      const alter = Math.min(1, Math.max(0, (t - p.t) / LEBEN)), w = B * 0.28 + (t - p.t) * (0.12 + 0.25 * p.s);
      this.ort.setXYZ(2 * i, p.x + p.nx * w, 0.05, p.z + p.nz * w); this.ort.setXYZ(2 * i + 1, p.x - p.nx * w, 0.05, p.z - p.nz * w);
      // am frischen Ende weich einsetzen, sonst steht eine Kante am Heck
      const s = p.s * Math.min(1, (t - p.t) * 2 + 0.3);
      this.daten.setXYZ(2 * i, -1, alter, s); this.daten.setXYZ(2 * i + 1, 1, alter, s);
    });
    this.ort.needsUpdate = true; this.daten.needsUpdate = true;
    this.spur.geometry.setDrawRange(0, Math.max(0, alle.length - 1) * 6);
    this.bug.position.set(x, 0, -y); this.bug.rotation.set(0, psi + (vor ? 0 : Math.PI), 0);
    const u = (this.bug.material as THREE.ShaderMaterial).uniforms;
    u.uStaerke.value = staerke; u.uV.value = v; u.uZeit.value = t; u.uMass.value.set(L * 0.48, B / 2, L * 0.9 + 14 * staerke);
    this.bug.visible = staerke > 0.01;
  }

  dispose() { this.spur.geometry.dispose(); this.bug.geometry.dispose(); (this.bug.material as THREE.Material).dispose(); }
}

/** Kielwasser aller fahrenden Boote; je Bild einmal bewege() mit allen Booten, die gerade zu sehen sind */
export class Kielwasser {
  readonly group = new THREE.Group();
  private hell = { value: 1 };
  private mat = spurMaterial(this.hell);
  private spuren = new Map<object, Spur>();
  private runde = 0;
  constructor() { this.group.name = 'kielwasser'; }

  /** Helligkeit des Schaums: Tag 1, Abend und Nacht dunkler */
  setHell(h: number) { this.hell.value = h; }

  /** @param boote key: dasselbe Objekt, solange es dasselbe Boot ist (z. B. seine Gruppe); t: Simulationszeit (s) */
  bewege(boote: { key: object; x: number; y: number; psi: number; L: number; B: number }[], t: number) {
    this.runde++;
    // nicht in die Umgebungsverdeckung (Stufe „hoch“): Die flachen Bänder dunkelten dort das Wasser ums Boot schwarz ab
    OHNE_VERDECKUNG.add(this.group);
    for (const b of boote) {
      let s = this.spuren.get(b.key);
      if (!s) { s = new Spur(this.mat, this.hell); this.spuren.set(b.key, s); this.group.add(s.spur, s.bug); }
      s.gesehen = this.runde;
      s.bewege(b.x, b.y, b.psi, b.L, b.B, t);
    }
    for (const [k, s] of this.spuren) if (s.gesehen !== this.runde) { this.group.remove(s.spur, s.bug); s.dispose(); this.spuren.delete(k); }
  }
}
