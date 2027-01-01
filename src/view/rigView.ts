import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import type { BoatPreset, SailRole, V3 } from '../model/types';
import { chordDir, sailPoint, type RigGeom, type SailGeom, type SailShape } from '../model/rig';
import type { SailResult, StripResult, TelltaleState } from '../physics/aero';

export type SailColorMode = 'tuch' | 'druck' | 'stroemung';

const SU = 22, SV = 30; // Darstellungsauflösung

// ---- Farbskalen -------------------------------------------------------------------
const PRESSURE_STOPS: [number, THREE.Color][] = [
  [0.0, new THREE.Color('#0b1a5c')],
  [0.18, new THREE.Color('#1f5fd1')],
  [0.38, new THREE.Color('#27c3d9')],
  [0.58, new THREE.Color('#9be15d')],
  [0.78, new THREE.Color('#ffd23f')],
  [1.0, new THREE.Color('#ff3b2f')],
];
export function pressureColor(t: number, out: THREE.Color): THREE.Color {
  t = Math.max(0, Math.min(1, t));
  for (let i = 1; i < PRESSURE_STOPS.length; i++) {
    if (t <= PRESSURE_STOPS[i][0]) {
      const [t0, c0] = PRESSURE_STOPS[i - 1];
      const [t1, c1] = PRESSURE_STOPS[i];
      return out.copy(c0).lerp(c1, (t - t0) / (t1 - t0));
    }
  }
  return out.copy(PRESSURE_STOPS[PRESSURE_STOPS.length - 1][1]);
}
const C_ATT = new THREE.Color('#38e0a8');
const C_LUFF = new THREE.Color('#5b7cff');
const C_SEP = new THREE.Color('#ff5a36');
export function stateColor(st: StripResult, out: THREE.Color): THREE.Color {
  out.copy(C_ATT);
  out.lerp(C_SEP, Math.min(1, st.sep * 1.2));
  out.lerp(C_LUFF, Math.min(1, st.luff * 1.2));
  return out;
}

// ---- Tuch-Textur mit Bahnen und Trimmstreifen ---------------------------------------
function clothTexture(kind: string, color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 1024;
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  const lam = kind === 'laminat';
  if (lam) {
    // Membran: diagonale Fasern
    g.strokeStyle = 'rgba(40,40,40,0.18)';
    g.lineWidth = 1.2;
    for (let i = -40; i < 60; i++) {
      g.beginPath(); g.moveTo(i * 24, 1024); g.quadraticCurveTo(i * 24 + 260, 500, i * 24 + 120, 0); g.stroke();
    }
    g.fillStyle = 'rgba(30,30,30,0.25)';
    g.fillRect(0, 0, 512, 1024);
  }
  // Bahnen (Querschnitt)
  g.strokeStyle = lam ? 'rgba(0,0,0,0.25)' : 'rgba(120,110,90,0.35)';
  g.lineWidth = 2;
  for (let y = 0; y < 1024; y += 64) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(512, y + 10); g.stroke();
  }
  // Trimmstreifen (Bauchstreifen) in 1/4, 1/2, 3/4 Höhe
  g.fillStyle = '#d7263d';
  for (const f of [0.25, 0.5, 0.75]) g.fillRect(0, 1024 * (1 - f) - 5, 512, 10);
  // Liek-Verstärkung
  g.fillStyle = 'rgba(80,70,60,0.35)';
  g.fillRect(0, 0, 10, 1024);
  g.fillRect(502, 0, 10, 1024);
  g.fillRect(0, 1014, 512, 10);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Relief des Tuchs, für alle Segel dasselbe: Bahnen wölben sich leicht zwischen den Nähten, dazu Lieken, Verstärkungen und Zugfalten an den drei Ecken. Muster und Stärke geschätzt */
let relief: THREE.CanvasTexture | null = null;
function tuchRelief(): THREE.CanvasTexture {
  if (relief) return relief;
  const B = 256, H = 1024, c = document.createElement('canvas'); c.width = B; c.height = H;
  const g = c.getContext('2d')!, bild = g.createImageData(B, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < B; x++) {
    const u = x / (B - 1), v = 1 - y / (H - 1), bahn = (((y - (10 * x) / B) % 64) + 64) % 64;
    let h = 118 + 34 * Math.sin((Math.PI * bahn) / 64);
    if (bahn < 3) h += 26; // doppelt liegendes Tuch der Naht
    if (u < 0.02 || u > 0.98 || v < 0.01) h += 40;
    for (const [eu, ev] of [[0, 0], [1, 0], [0.5, 1]]) {
      const du = u - eu, dv = (v - ev) * 2.6, d = Math.hypot(du, dv);
      if (d < 0.45) h += (1 - d / 0.45) ** 2 * (14 + 22 * Math.sin(Math.atan2(dv, du) * 22));
      for (const lage of [0.14, 0.2]) if (d < lage) h += 9;
    }
    const k = (y * B + x) * 4; bild.data[k] = bild.data[k + 1] = bild.data[k + 2] = Math.max(0, Math.min(255, h)); bild.data[k + 3] = 255;
  }
  g.putImageData(bild, 0, 0);
  relief = new THREE.CanvasTexture(c); relief.anisotropy = 8;
  return relief;
}
/** Sonne von hinten scheint durch das Tuch: ein Teil des Lichts der anderen Seite kommt an (Anteil geschätzt) */
const DURCHSCHEIN = `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
 reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(1.0, 0.95, 0.84) * RECIPROCAL_PI * 0.6 * max(0.0, dot(-normal, directionalLights[0].direction));
#endif`;

interface SailMesh {
  mesh: THREE.Mesh;
  base: Float32Array;
  normals: Float32Array;
  luffByV: Float32Array; // 0..1 je Zeile
  sepByV: Float32Array;
  chord: Float32Array;
  geom: SailGeom;
  result: SailResult;
  label: CSS2DObject;
}

interface Telltale {
  line: THREE.Line;
  base: THREE.Vector3;
  dir: THREE.Vector3;    // Strömungsrichtung entlang des Tuchs
  normal: THREE.Vector3; // nach außen (Seite des Fadens)
  up: THREE.Vector3;
  state: TelltaleState;
  leeward: boolean;
  leech: boolean;
  seed: number;
}

/** Glas der Toplaterne; nachts dunkel, denn im Hafen und auf See brennt das Ankerlicht nicht */
export const TOPLICHT = new THREE.MeshBasicMaterial({ color: '#ffffff' });

/**
 * Wanten und Stage als Linien: Die Grafikkarte zeichnet sie immer mindestens einen Bildpunkt breit, in 300 m Entfernung also viel zu dick.
 * Darum verblassen sie ab rund 25 m mit der Entfernung (Richtwert nach Augenmaß).
 */
function wantenstoff(): THREE.LineBasicMaterial {
  const m = new THREE.LineBasicMaterial({ color: '#2b3036', transparent: true, opacity: 0.9 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vWeit;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n  vWeit = -mvPosition.z;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vWeit;\nvoid main() {').replace('#include <opaque_fragment>', 'diffuseColor.a *= clamp(25.0 / max(vWeit, 1.0), 0.06, 1.0);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'wanten';
  return m;
}

/** Rollfock zum Zeichnen: Um das Vorstag gewickelt fehlt überall derselbe Streifen am Vorliek, übrig bleibt ein ähnliches, kleineres Dreieck; auch die Spitze kommt herunter.
 *  Die Fläche ist dieselbe wie in der Rechnung, die nur die Breite kürzt (rig.ts, chordAt) */
function eingerollt(s: SailGeom): SailGeom {
  if (!s.furl) return s;
  const k = Math.sqrt(1 - s.furl), [a, b] = [s.luffBottom, s.luffTop];
  return { ...s, furl: 0, footChord: s.footChord * k, headChord: s.headChord * k, luffTop: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k] };
}

export class RigView {
  group = new THREE.Group();
  private static = new THREE.Group();
  private sailsGroup = new THREE.Group();
  private telltaleGroup = new THREE.Group();
  private sails: SailMesh[] = [];
  private telltales: Telltale[] = [];
  private textures = new Map<string, THREE.CanvasTexture>();
  colorMode: SailColorMode = 'tuch';
  /** Tuch mit Nähten, Falten und durchscheinender Sonne; nur im Hafenkino */
  stofflich = false;
  showTelltales = true;
  showLabels = true;

  constructor() {
    this.group.add(this.static, this.sailsGroup, this.telltaleGroup);
  }

  buildStatic(boat: BoatPreset, rig: RigGeom) {
    disposeGroup(this.static);
    const classic = boat.rig.cloth === 'baumwolle' || boat.hull.keel === 'langkiel' && boat.rig.cloth !== 'laminat' && boat.year < '1960';
    const farbe = boat.hull.optik?.mast;
    const mastMat = farbe ? new THREE.MeshStandardMaterial({ color: farbe, metalness: classic ? 0 : 0.45, roughness: 0.4 }) : classic
      ? new THREE.MeshPhysicalMaterial({ color: '#9b6a3a', roughness: 0.5, clearcoat: 0.5 })
      : new THREE.MeshStandardMaterial({ color: '#c4cad1', metalness: 0.85, roughness: 0.28 });
    for (const m of rig.masts) {
      const h = m.top - m.base;
      const bend = m.bend ?? 0;
      const bx = (f: number) => bend * 4 * f * (1 - f);
      let mesh: THREE.Mesh;
      if (bend > 0.005) {
        // gebogener Mast als Rohr entlang einer Kurve (Auslenkung nach vorn in der Mitte)
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 16; i++) { const f = i / 16; pts.push(new THREE.Vector3(m.x + bx(f), m.base + h * f, 0)); }
        mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, m.diameter * 0.45, 12, false), mastMat);
      } else {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(m.diameter * 0.35, m.diameter / 2, h, 16), mastMat);
        mesh.position.set(m.x, m.base + h / 2, 0);
      }
      mesh.castShadow = true;
      this.static.add(mesh);
      const topp = boat.hull.optik?.masttop;
      if (topp && bend <= 0.005) {
        const q = 0.28 * h, dick = (f: number) => m.diameter * (0.5 - 0.15 * f) + 0.004, weiss = new THREE.Mesh(new THREE.CylinderGeometry(dick(1), dick(0.72), q, 16), new THREE.MeshStandardMaterial({ color: topp, roughness: 0.5 }));
        weiss.position.set(m.x, m.top - q / 2 + 0.003, 0); this.static.add(weiss);
      }
      // Salinge
      for (const f of [0.45, 0.72]) {
        const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, boat.hull.beam * (f < 0.5 ? 0.62 : 0.42), 8), mastMat);
        sp.rotation.x = Math.PI / 2;
        sp.position.set(m.x - 0.05 + bx(f), m.base + h * f, 0);
        this.static.add(sp);
      }
      // Toplicht
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), TOPLICHT);
      light.position.set(m.x, m.top + 0.05, 0);
      this.static.add(light);
    }
    const pts: number[] = [];
    for (const [a, b] of rig.stays) pts.push(...a, ...b);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.static.add(new THREE.LineSegments(sg, wantenstoff()));
    if (rig.bowsprit) {
      const { from, to } = rig.bowsprit;
      const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, len, 12), mastMat);
      spar.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, 0);
      spar.rotation.z = -Math.atan2(to[0] - from[0], to[1] - from[1]);
      spar.castShadow = true;
      this.static.add(spar);
    }
    for (const f of rig.furledStays) {
      const len = Math.hypot(f.to[0] - f.from[0], f.to[1] - f.from[1]);
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(f.diameter / 2, f.diameter / 2 * 1.4, len, 12), new THREE.MeshStandardMaterial({ color: '#e9e4d8', roughness: 0.8 }));
      cyl.position.set((f.from[0] + f.to[0]) / 2, (f.from[1] + f.to[1]) / 2, 0);
      cyl.rotation.z = Math.atan2(f.to[0] - f.from[0], f.to[1] - f.from[1]) * -1;
      this.static.add(cyl);
      // Trommel
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 16), new THREE.MeshStandardMaterial({ color: '#9aa1a8', metalness: 0.8, roughness: 0.3 }));
      drum.position.set(f.from[0], f.from[1], 0);
      this.static.add(drum);
    }
  }

  private texture(cloth: string, color: string): THREE.CanvasTexture {
    const key = cloth + color;
    if (!this.textures.has(key)) this.textures.set(key, clothTexture(cloth, color));
    return this.textures.get(key)!;
  }

  update(boat: BoatPreset, rig: RigGeom, results: SailResult[]) {
    for (const s of this.sails) {
      s.mesh.geometry.dispose();
      (s.mesh.material as THREE.Material).dispose();
      s.label.element.remove();
    }
    disposeGroup(this.sailsGroup);
    disposeGroup(this.telltaleGroup);
    this.sails = [];
    this.telltales = [];

    results.forEach((res, si) => {
      const geom = eingerollt(rig.sails[si] ?? res.geom);
      const shape: SailShape = res.shape;
      const n = (SU + 1) * (SV + 1);
      const pos = new Float32Array(n * 3);
      const uv = new Float32Array(n * 2);
      const col = new Float32Array(n * 3);
      const p: V3 = [0, 0, 0];
      const c = new THREE.Color();
      const luffByV = new Float32Array(SV + 1);
      const sepByV = new Float32Array(SV + 1);
      const chord = new Float32Array(SV + 1);
      const strips = res.strips;
      const ns = strips.length;
      const nc = res.dcp.length / ns;
      // dcp-Normierung
      let maxD = 0;
      for (const d of res.dcp) maxD = Math.max(maxD, d);
      const norm = Math.max(1.5, Math.min(6, maxD * 0.7));
      for (let j = 0; j <= SV; j++) {
        const v = j / SV;
        const sj = Math.min(ns - 1, Math.max(0, v * ns - 0.5));
        const j0 = Math.floor(sj), j1 = Math.min(ns - 1, j0 + 1), fj = sj - j0;
        luffByV[j] = strips[j0].luff * (1 - fj) + strips[j1].luff * fj;
        sepByV[j] = strips[j0].sep * (1 - fj) + strips[j1].sep * fj;
        chord[j] = strips[j0].chord;
        for (let i = 0; i <= SU; i++) {
          const u = i / SU;
          sailPoint(geom, shape, u, v, p);
          const k = j * (SU + 1) + i;
          pos.set(p, k * 3);
          uv[k * 2] = u; uv[k * 2 + 1] = v;
          if (this.colorMode === 'druck') {
            // Plattenkoordinate (Kosinus-Teilung in der Tiefe)
            const ci = Math.min(nc - 1, Math.max(0, (Math.acos(1 - 2 * u) / Math.PI) * nc - 0.5));
            const i0 = Math.floor(ci), i1 = Math.min(nc - 1, i0 + 1), fi = ci - i0;
            const d00 = res.dcp[j0 * nc + i0], d01 = res.dcp[j0 * nc + i1], d10 = res.dcp[j1 * nc + i0], d11 = res.dcp[j1 * nc + i1];
            const d = (d00 * (1 - fi) + d01 * fi) * (1 - fj) + (d10 * (1 - fi) + d11 * fi) * fj;
            pressureColor(Math.sqrt(d / norm), c);
          } else if (this.colorMode === 'stroemung') {
            const a = stateColor(strips[j0], new THREE.Color());
            const b = stateColor(strips[j1], new THREE.Color());
            c.copy(a).lerp(b, fj);
          } else c.setRGB(1, 1, 1);
          col.set([c.r, c.g, c.b], k * 3);
        }
      }
      const idx: number[] = [];
      for (let j = 0; j < SV; j++) for (let i = 0; i < SU; i++) {
        const a = j * (SU + 1) + i, b = a + 1, d = a + SU + 1, e = d + 1;
        idx.push(a, b, d, b, e, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const tuch = this.colorMode === 'tuch';
      const mat = new THREE.MeshPhysicalMaterial({
        map: tuch ? this.texture(geom.cloth, geom.color) : null,
        vertexColors: !tuch,
        color: tuch ? '#ffffff' : '#ffffff',
        roughness: geom.cloth === 'laminat' ? 0.45 : 0.75,
        sheen: 0.4, sheenColor: new THREE.Color('#ffffff'),
        side: THREE.DoubleSide,
        transparent: true, opacity: tuch ? 0.97 : 0.93,
        emissive: tuch ? new THREE.Color('#000000') : new THREE.Color('#ffffff'),
        emissiveIntensity: tuch ? 0 : 0.0,
      });
      if (tuch && this.stofflich) {
        mat.bumpMap = tuchRelief(); mat.bumpScale = geom.cloth === 'laminat' ? 1.2 : 2.5;
        mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', DURCHSCHEIN); };
        mat.customProgramCacheKey = () => 'segeltuch';
      }
      if (!tuch) {
        mat.onBeforeCompile = (sh) => {
          // Farbskala leicht selbstleuchtend, damit sie im Schatten lesbar bleibt
          sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.35;');
        };
      }
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = true;
      mesh.renderOrder = 3;
      this.sailsGroup.add(mesh);

      // Beschriftung
      const div = document.createElement('div');
      div.className = 'sail-label';
      div.innerHTML = `<b>${geom.label}</b><span>${res.area.toFixed(1)} m² · Vortrieb ${Math.round(res.drive)} N</span>`;
      const label = new CSS2DObject(div);
      const mid = sailPoint(geom, shape, 0.4, 0.55);
      label.position.set(mid[0], mid[1], mid[2]);
      label.visible = this.showLabels;
      this.sailsGroup.add(label);

      const sm: SailMesh = { mesh, base: pos.slice(), normals: (g.getAttribute('normal').array as Float32Array).slice(), luffByV, sepByV, chord, geom, result: res, label };
      this.sails.push(sm);

      // Baum
      if (geom.onMast && !geom.topp) {
        const holz = boat.hull.optik?.masttop ? boat.hull.optik.mast : undefined;
        const spiere = holz ? new THREE.MeshStandardMaterial({ color: holz, roughness: 0.45 }) : new THREE.MeshStandardMaterial(this.stofflich ? { color: '#c6c6c3', metalness: 0.4, roughness: 0.42 } : { color: '#b9c0c7', metalness: 0.8, roughness: 0.3 });
        const d = chordDir(geom, 0);
        const L = geom.footChord * 1.04;
        const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, L, 10), spiere);
        boom.position.set(geom.luffBottom[0] + (d[0] * L) / 2, geom.luffBottom[1] - 0.08, geom.luffBottom[2] + (d[2] * L) / 2);
        boom.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(d[0], d[1], d[2]));
        boom.castShadow = true;
        this.sailsGroup.add(boom);
        if (geom.piek) {
          // Gaffel an der Oberkante mit Piekfall zum Mast
          const klau = new THREE.Vector3(...sailPoint(geom, shape, 0, 1)), nock = new THREE.Vector3(...sailPoint(geom, shape, 1, 1)), lang = nock.clone().sub(klau), l = lang.length() * 1.05;
          const gaffel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, l, 10), spiere);
          gaffel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lang.clone().normalize());
          gaffel.position.copy(klau).addScaledVector(lang.normalize(), l / 2 - 0.03).y += 0.05;
          gaffel.castShadow = true;
          this.sailsGroup.add(gaffel);
          const mast = rig.masts.find((m) => m.role === geom.role);
          if (mast) {
            const oben = new THREE.Vector3(mast.x, Math.min(mast.top - 0.3, nock.y + 0.9), 0), pts = [0.45, 0.85].flatMap((q) => [oben, klau.clone().lerp(nock, q).setY(klau.y + (nock.y - klau.y) * q + 0.09)]);
            this.sailsGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), wantenstoff()));
          }
        }
      }
      // Spibaum für ausgebaumte Fock
      if (geom.role === 'jib2' && boat.rig.secondJib === 'passat') {
        const clew = sailPoint(geom, shape, 1, 0.02);
        const mast = rig.masts[0];
        const a = new THREE.Vector3(mast.x + 0.1, mast.base + 1.4, 0);
        const b = new THREE.Vector3(clew[0], clew[1], clew[2]);
        const len = a.distanceTo(b);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 8), new THREE.MeshStandardMaterial({ color: '#aab2ba', metalness: 0.8, roughness: 0.3 }));
        pole.position.copy(a).add(b).multiplyScalar(0.5);
        pole.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        this.sailsGroup.add(pole);
      }

      // Telltales
      const bulge = shape.bulgeSign;
      const heights = geom.headsail ? [0.25, 0.5, 0.75] : [0.3, 0.55, 0.8];
      for (const v of heights) {
        const st = strips[Math.min(ns - 1, Math.floor(v * ns))];
        if (geom.headsail) {
          for (const leeward of [true, false]) this.addTelltale(geom, shape, 0.1, v, leeward, bulge, st.telltale, false);
        } else {
          this.addTelltale(geom, shape, 0.995, v, true, bulge, st.telltale, true);
        }
      }
    });
    this.telltaleGroup.visible = this.showTelltales;
  }

  private addTelltale(geom: SailGeom, shape: SailShape, u: number, v: number, leeward: boolean, bulge: number, state: TelltaleState, leech: boolean) {
    const p0 = sailPoint(geom, shape, u, v);
    const pu = sailPoint(geom, shape, Math.min(1, u + 0.02), v);
    const pv = sailPoint(geom, shape, u, Math.min(1, v + 0.02));
    const dir = new THREE.Vector3(pu[0] - p0[0], pu[1] - p0[1], pu[2] - p0[2]);
    if (leech) {
      const pb = sailPoint(geom, shape, u - 0.03, v);
      dir.set(p0[0] - pb[0], p0[1] - pb[1], p0[2] - pb[2]);
    }
    dir.normalize();
    const up = new THREE.Vector3(pv[0] - p0[0], pv[1] - p0[1], pv[2] - p0[2]).normalize();
    const nrm = new THREE.Vector3().crossVectors(dir, up).normalize();
    // Normale so ausrichten, dass sie zur Bauchseite (Lee) zeigt
    const lee = new THREE.Vector3(0, 0, 0);
    const cd = chordDir(geom, v);
    lee.set(-cd[2], 0, cd[0]).multiplyScalar(bulge);
    if (nrm.dot(lee) < 0) nrm.negate();
    if (!leeward) nrm.negate();
    const base = new THREE.Vector3(p0[0], p0[1], p0[2]).addScaledVector(nrm, 0.015);
    const sideZ = nrm.z < 0 ? -1 : 1; // Backbord rot, Steuerbord grün
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 3), 3));
    const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: sideZ < 0 ? '#ff2d2d' : '#22e06b', linewidth: 2 }));
    line.renderOrder = 5;
    this.telltaleGroup.add(line);
    this.telltales.push({ line, base, dir, normal: nrm, up, state, leeward, leech, seed: Math.random() * 100 });
    this.rebuildOutline();
  }

  /** Gewähltes Segel (Trimm-Cockpit) – wird mit leuchtender Kontur markiert */
  selected: SailRole | null = null;
  private outline: THREE.LineSegments | null = null;

  pick(ray: THREE.Raycaster): SailRole | null {
    const hits = ray.intersectObjects(this.sails.map((x) => x.mesh), false);
    if (!hits.length) return null;
    return this.sails.find((x) => x.mesh === hits[0].object)?.geom.role ?? null;
  }

  setSelected(role: SailRole | null) {
    this.selected = role;
    this.rebuildOutline();
  }

  private rebuildOutline() {
    if (this.outline) {
      this.outline.removeFromParent();
      this.outline.geometry.dispose();
      (this.outline.material as THREE.Material).dispose();
      this.outline = null;
    }
    const sm = this.sails.find((x) => x.geom.role === this.selected);
    if (!sm) return;
    const P = sm.base;
    const at = (i: number, j: number) => { const k = (j * (SU + 1) + i) * 3; return [P[k], P[k + 1], P[k + 2]]; };
    const ring: number[][] = [];
    for (let i = 0; i <= SU; i++) ring.push(at(i, 0));
    for (let j = 1; j <= SV; j++) ring.push(at(SU, j));
    for (let i = SU - 1; i >= 0; i--) ring.push(at(i, SV));
    for (let j = SV - 1; j >= 0; j--) ring.push(at(0, j));
    const pts: number[] = [];
    for (let n = 0; n < ring.length - 1; n++) pts.push(...ring[n], ...ring[n + 1]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const m = new THREE.LineBasicMaterial({ color: new THREE.Color(0.5, 2.4, 2.8), transparent: true, opacity: 0.95 });
    this.outline = new THREE.LineSegments(g, m);
    this.outline.renderOrder = 6;
    this.sailsGroup.add(this.outline);
  }

  setLabels(on: boolean) {
    this.showLabels = on;
    for (const s of this.sails) s.label.visible = on;
  }
  setTelltales(on: boolean) {
    this.showTelltales = on;
    this.telltaleGroup.visible = on;
  }

  /** Animation: Killen/Schlagen des Tuchs und Telltales. */
  animate(t: number) {
    for (const s of this.sails) {
      const posAttr = s.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      let any = false;
      for (let j = 0; j <= SV; j++) {
        const luff = s.luffByV[j];
        const sep = s.sepByV[j];
        if (luff < 0.03 && sep < 0.3) continue;
        any = true;
        const c = s.chord[j];
        for (let i = 0; i <= SU; i++) {
          const u = i / SU;
          const k = (j * (SU + 1) + i) * 3;
          // Killen: Welle läuft vom Vorliek nach achtern; Ablösung: leichtes Zittern am Achterliek
          const envL = luff * Math.sin(Math.PI * Math.min(1, u * 1.4)) * (0.35 + 0.65 * (1 - u)) * 0.09 * c;
          const envS = (sep > 0.3 ? (sep - 0.3) : 0) * u * u * 0.025 * c;
          const w = Math.sin(t * 14 - u * 9 + j * 0.35) * envL + Math.sin(t * 22 + j * 0.8 + u * 5) * envS;
          arr[k] = s.base[k] + s.normals[k] * w;
          arr[k + 1] = s.base[k + 1] + s.normals[k + 1] * w;
          arr[k + 2] = s.base[k + 2] + s.normals[k + 2] * w;
        }
      }
      if (any) posAttr.needsUpdate = true;
    }
    const tmp = new THREE.Vector3();
    const seg = 0.045;
    for (const tt of this.telltales) {
      const arr = (tt.line.geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
      const st = tt.state;
      // Ziel-Richtung abhängig vom Zustand
      let lift = 0, wobble = 0.04, curl = 0;
      if (tt.leech) {
        if (st === 'lee') { curl = 1.6; wobble = 0.5; }
        else if (st === 'killt') { wobble = 0.8; }
      } else if (tt.leeward) {
        if (st === 'lee') { lift = 0.9; curl = 2.2; wobble = 0.6; }
        else if (st === 'killt') { wobble = 0.9; lift = 0.4; }
      } else {
        if (st === 'luv' || st === 'killt') { lift = 1.4; wobble = 0.7; curl = 0.8; }
      }
      for (let k = 0; k < 8; k++) {
        const f = k / 7;
        const ph = t * (9 + tt.seed % 3) + tt.seed + f * 4;
        tmp.copy(tt.base)
          .addScaledVector(tt.dir, seg * k * Math.cos(curl * f))
          .addScaledVector(tt.normal, seg * k * (Math.sin(curl * f) * 0.6 + 0.02))
          .addScaledVector(tt.up, seg * k * (lift * f * 0.7 + Math.sin(ph) * wobble * f))
          .addScaledVector(tt.normal, Math.sin(ph * 1.3) * wobble * f * 0.06);
        arr[k * 3] = tmp.x; arr[k * 3 + 1] = tmp.y; arr[k * 3 + 2] = tmp.z;
      }
      tt.line.geometry.getAttribute('position').needsUpdate = true;
    }
  }
}

export function disposeGroup(g: THREE.Object3D) {
  for (const c of [...g.children]) {
    disposeGroup(c);
    g.remove(c);
    const m = c as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else if (mat && !(mat as THREE.MeshStandardMaterial).map) mat.dispose();
    if (c instanceof CSS2DObject) c.element.remove();
  }
}
