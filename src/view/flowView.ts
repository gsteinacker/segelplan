import * as THREE from 'three';
import type { SliceField, Streamline } from '../physics/flow';
import type { VppLite } from '../physics/protocol';
import { disposeGroup } from './rigView';

// Stromlinien + leuchtende Partikel, die mit lokaler Geschwindigkeit entlang der Linien wandern.
// Ablösungswirbel (Modell) werden als turbulente Partikelwolken hinter abgelösten Segelbereichen gezeigt.

const SPEED_STOPS: [number, THREE.Color][] = [
  [0.55, new THREE.Color('#1426b8')],
  [0.8, new THREE.Color('#2f7bff')],
  [0.93, new THREE.Color('#8fd8ff')],
  [1.0, new THREE.Color('#b8f1ff')],
  [1.1, new THREE.Color('#ffe066')],
  [1.25, new THREE.Color('#ff8a2f')],
  [1.5, new THREE.Color('#ff1f5a')],
];
export function speedColor(r: number, out: THREE.Color): THREE.Color {
  if (r <= SPEED_STOPS[0][0]) return out.copy(SPEED_STOPS[0][1]);
  for (let i = 1; i < SPEED_STOPS.length; i++) {
    if (r <= SPEED_STOPS[i][0]) {
      const [a, ca] = SPEED_STOPS[i - 1], [b, cb] = SPEED_STOPS[i];
      return out.copy(ca).lerp(cb, (r - a) / (b - a));
    }
  }
  return out.copy(SPEED_STOPS[SPEED_STOPS.length - 1][1]);
}

const particleVS = /* glsl */ `
  attribute float aSize; attribute vec3 aColor; attribute float aAlpha;
  varying vec3 vColor; varying float vAlpha;
  void main() {
    vColor = aColor; vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (300.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;
const particleFS = /* glsl */ `
  varying vec3 vColor; varying float vAlpha;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d);
    float a = smoothstep(0.5, 0.0, r);
    a = a * a;
    gl_FragColor = vec4(vColor * (1.0 + a), a * vAlpha);
  }`;

function particleMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: particleVS, fragmentShader: particleFS,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

interface Line { pts: Float32Array; speed: Float32Array; cum: Float32Array; len: number; kind: string }

export class FlowView {
  group = new THREE.Group();
  private lines: Line[] = [];
  private particles: THREE.Points | null = null;
  private pState: { line: number; s: number }[] = [];
  private wake: THREE.Points | null = null;
  private wakeP: { p: THREE.Vector3; v: THREE.Vector3; age: number; life: number; src: number }[] = [];
  private wakeSources: { pos: THREE.Vector3; strength: number; dir: THREE.Vector3 }[] = [];
  showLines = true;
  showParticles = true;
  showWake = true;
  showField = true;
  flowSpeed = 1;
  private fieldMesh: THREE.Mesh | null = null;
  private windSpeed = 5;

  setStreamlines(ls: Streamline[]) {
    disposeGroup(this.group);
    this.particles = null;
    this.wake = null;
    this.fieldMesh = null;
    this.lines = [];
    const c = new THREE.Color();
    for (const l of ls) {
      const n = l.pts.length / 3;
      if (n < 2) continue;
      const cum = new Float32Array(n);
      for (let i = 1; i < n; i++) {
        cum[i] = cum[i - 1] + Math.hypot(l.pts[i * 3] - l.pts[i * 3 - 3], l.pts[i * 3 + 1] - l.pts[i * 3 - 2], l.pts[i * 3 + 2] - l.pts[i * 3 - 1]);
      }
      this.lines.push({ pts: l.pts, speed: l.speed, cum, len: cum[n - 1], kind: l.kind });
      if (this.showLines) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(l.pts, 3));
        const col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          if (l.kind === 'tip') c.set('#c77dff'); else speedColor(l.speed[i], c);
          const fade = Math.min(1, i / 8, (n - i) / 12);
          col[i * 3] = c.r * fade; col[i * 3 + 1] = c.g * fade; col[i * 3 + 2] = c.b * fade;
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        const m = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: l.kind === 'tip' ? 0.7 : 0.62, depthWrite: false });
        const line = new THREE.Line(g, m);
        line.renderOrder = 6;
        this.group.add(line);
      }
    }
    // Partikel
    const perLine = 16;
    const count = this.lines.length * perLine;
    this.pState = [];
    for (let li = 0; li < this.lines.length; li++) for (let k = 0; k < perLine; k++) this.pState.push({ line: li, s: (k / perLine) * this.lines[li].len + Math.random() * 0.5 });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const sizes = new Float32Array(count).fill(0.32);
    g.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(count).fill(1), 1));
    this.particles = new THREE.Points(g, particleMaterial());
    this.particles.frustumCulled = false;
    this.particles.renderOrder = 7;
    this.particles.visible = this.showParticles;
    this.group.add(this.particles);
    this.buildWake();
  }

  /** Quellen der Ablösungswirbel aus den Streifenergebnissen (Modell). */
  setSeparation(r: VppLite) {
    this.wakeSources = [];
    const w = r.aero.windDir;
    this.windSpeed = Math.max(2, r.aero.aws * 0.5144);
    for (const s of r.aero.sails) {
      const geomChordEnd = s.strips;
      for (const st of geomChordEnd) {
        const strength = Math.max(st.sep, st.luff * 0.6);
        if (strength < 0.15) continue;
        // Kraftangriff liegt ca. bei 40 % Tiefe – Hinterkante grob in Windrichtung versetzt
        const pos = new THREE.Vector3(st.pos[0], st.pos[1], st.pos[2]).addScaledVector(new THREE.Vector3(w[0], 0, w[2]), st.chord * 0.55);
        this.wakeSources.push({ pos, strength, dir: new THREE.Vector3(w[0], w[1], w[2]) });
      }
    }
    this.buildWake();
  }

  private buildWake() {
    if (this.wake) { this.group.remove(this.wake); this.wake.geometry.dispose(); }
    const n = 900;
    this.wakeP = [];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n).fill(0.3), 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(n), 1));
    for (let i = 0; i < n; i++) this.wakeP.push({ p: new THREE.Vector3(0, -100, 0), v: new THREE.Vector3(), age: 1e9, life: 1, src: -1 });
    this.wake = new THREE.Points(g, particleMaterial());
    this.wake.frustumCulled = false;
    this.wake.visible = this.showWake;
    this.group.add(this.wake);
  }

  /** Farbiges Geschwindigkeits-/Druckfeld in der Schnittebene. */
  setField(f: SliceField | null) {
    if (this.fieldMesh) {
      this.group.remove(this.fieldMesh);
      this.fieldMesh.geometry.dispose();
      const m = this.fieldMesh.material as THREE.MeshBasicMaterial;
      m.map?.dispose(); m.dispose();
      this.fieldMesh = null;
    }
    if (!f || !this.showField) return;
    const n = f.n;
    const data = new Uint8Array(n * n * 4);
    const c = new THREE.Color();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const r = f.ratio[j * n + i];
      speedColor(r, c);
      const k = (j * n + i) * 4;
      const ex = Math.min(i, n - 1 - i, j, n - 1 - j) / (n * 0.18);
      const edge = Math.min(1, ex);
      const dev = Math.min(1, Math.abs(r - 1) * 4.5);
      data[k] = c.r * 255; data[k + 1] = c.g * 255; data[k + 2] = c.b * 255;
      data[k + 3] = 255 * edge * (0.12 + 0.6 * dev);
    }
    const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    const g = new THREE.PlaneGeometry(f.size, f.size);
    g.rotateX(-Math.PI / 2);
    // PlaneGeometry nach rotateX: u läuft in +x, v in -z → Textur-Zeile j = z aufsteigend: v spiegeln
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - uv.getY(k));
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    mesh.position.set(f.x0 + f.size / 2, f.height, f.z0 + f.size / 2);
    mesh.renderOrder = 5;
    this.fieldMesh = mesh;
    this.group.add(mesh);
  }

  setVisibility(lines: boolean, particles: boolean, wake: boolean) {
    const rebuild = lines !== this.showLines;
    this.showLines = lines; this.showParticles = particles; this.showWake = wake;
    if (this.particles) this.particles.visible = particles;
    if (this.wake) this.wake.visible = wake;
    return rebuild;
  }

  animate(t: number, dt: number) {
    if (this.particles && this.showParticles) {
      const pos = this.particles.geometry.getAttribute('position') as THREE.BufferAttribute;
      const col = this.particles.geometry.getAttribute('aColor') as THREE.BufferAttribute;
      const alp = this.particles.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;
      const pa = pos.array as Float32Array, ca = col.array as Float32Array, aa = alp.array as Float32Array;
      const c = new THREE.Color();
      for (let k = 0; k < this.pState.length; k++) {
        const ps = this.pState[k];
        const L = this.lines[ps.line];
        // Index suchen
        let lo = 0, hi = L.cum.length - 1;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L.cum[m] < ps.s) lo = m; else hi = m; }
        const f = (ps.s - L.cum[lo]) / Math.max(1e-6, L.cum[hi] - L.cum[lo]);
        const sp = L.speed[lo];
        ps.s += dt * this.flowSpeed * this.windSpeed * 0.35 * sp;
        if (ps.s >= L.len) ps.s -= L.len;
        for (let d = 0; d < 3; d++) pa[k * 3 + d] = L.pts[lo * 3 + d] * (1 - f) + L.pts[hi * 3 + d] * f;
        if (L.kind === 'tip') c.set('#d9a6ff'); else speedColor(sp, c);
        ca[k * 3] = c.r; ca[k * 3 + 1] = c.g; ca[k * 3 + 2] = c.b;
        aa[k] = Math.min(1, ps.s / 3, (L.len - ps.s) / 3);
      }
      pos.needsUpdate = true; col.needsUpdate = true; alp.needsUpdate = true;
    }
    if (this.wake && this.showWake) {
      const pos = this.wake.geometry.getAttribute('position') as THREE.BufferAttribute;
      const col = this.wake.geometry.getAttribute('aColor') as THREE.BufferAttribute;
      const alp = this.wake.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;
      const pa = pos.array as Float32Array, ca = col.array as Float32Array, aa = alp.array as Float32Array;
      const ns = this.wakeSources.length;
      const c1 = new THREE.Color('#ff7a2f'), c2 = new THREE.Color('#ff2a55'), c = new THREE.Color();
      for (let k = 0; k < this.wakeP.length; k++) {
        const p = this.wakeP[k];
        p.age += dt;
        if (p.age > p.life) {
          if (ns === 0) { aa[k] = 0; continue; }
          const src = this.wakeSources[Math.floor(Math.random() * ns)];
          if (Math.random() > src.strength) { aa[k] = 0; p.age = p.life - 0.05; continue; }
          p.p.copy(src.pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3));
          p.v.copy(src.dir).multiplyScalar(this.windSpeed * 0.25);
          p.age = 0; p.life = 1.2 + Math.random() * 1.4;
        }
        // Wirbel: Rotation um Windachse + Rauschen
        const sw = Math.sin(t * 6 + k) * 1.4, cw = Math.cos(t * 5 + k * 1.7) * 1.4;
        p.p.x += (p.v.x + sw * 0.3) * dt;
        p.p.y += cw * dt * 0.8;
        p.p.z += (p.v.z + Math.sin(t * 7 + k * 0.3) * 0.9) * dt;
        pa[k * 3] = p.p.x; pa[k * 3 + 1] = p.p.y; pa[k * 3 + 2] = p.p.z;
        c.copy(c1).lerp(c2, p.age / p.life);
        ca[k * 3] = c.r; ca[k * 3 + 1] = c.g; ca[k * 3 + 2] = c.b;
        aa[k] = Math.sin(Math.PI * (p.age / p.life)) * 0.75;
      }
      pos.needsUpdate = true; col.needsUpdate = true; alp.needsUpdate = true;
    }
  }
}
