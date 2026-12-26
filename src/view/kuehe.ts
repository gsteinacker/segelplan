import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Harbor } from '../hafen/harbor';

// Kühe auf der Weide (Dyvig): schwarzbunt, eine steht, andere liegen und käuen wieder. Nur Bild, kein Hindernis. Maße nach Faustwerten für Holsteiner
// (Schulter gut 1,4 m), Flecken und Verhalten erfunden. Alle Teile einer Kuh teilen ein Material; bewegt werden nur Kopf, Kiefer, Ohren und Schwanz.

type V3 = [number, number, number];
/** ab hier (m) steht das Bild der Kuh still, und so nah muss ein Boot sein, damit sie den Kopf hebt */
const NAH = 150, SCHAUT = 95;
const FELL = '#ffffff', ROSA = '#c99a8e', HORN = '#2a2522', DUNKEL = '#1c1a19';

/** Schlauch aus Ringen: [x, Mitte y, halbe Höhe, halbe Breite] entlang x, an beiden Enden geschlossen */
function schlauch(ringe: [number, number, number, number][], farbe: string, seiten = 12): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (const [x, y, h, b] of ringe) for (let k = 0; k < seiten; k++) { const w = (k / seiten) * 2 * Math.PI; pos.push(x, y + Math.sin(w) * h, Math.cos(w) * b); }
  for (let r = 0; r + 1 < ringe.length; r++) for (let k = 0; k < seiten; k++) { const a = r * seiten + k, b = r * seiten + ((k + 1) % seiten); idx.push(a, a + seiten, b, b, a + seiten, b + seiten); }
  for (const r of [0, ringe.length - 1]) { const m = pos.length / 3; pos.push(ringe[r][0], ringe[r][1], 0); for (let k = 0; k < seiten; k++) { const a = r * seiten + k, b = r * seiten + ((k + 1) % seiten); if (r) idx.push(a, m, b); else idx.push(a, b, m); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return faerbe(g, farbe);
}
function faerbe(g: THREE.BufferGeometry, farbe: string): THREE.BufferGeometry {
  const c = new THREE.Color(farbe), n = g.attributes.position.count, f = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) f.set([c.r, c.g, c.b], i * 3);
  g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(f, 3)); return g;
}
/** Bein oder Schwanz: verjüngter Stab von a nach b */
function stab(a: V3, b: V3, ra: number, rb: number, farbe: string): THREE.BufferGeometry {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length();
  return faerbe(new THREE.CylinderGeometry(rb, ra, l, 8).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a), farbe);
}
const kugel = (m: V3, r: V3, farbe: string) => faerbe(new THREE.SphereGeometry(1, 10, 7).scale(...r).translate(...m), farbe);

/** weißes Fell bekommt schwarze Flecken; `aKuh` verschiebt das Muster, damit jede anders aussieht */
function fell(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKuh; varying vec4 vKuh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKuh = vec4(position, aKuh);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vKuh;
float hk(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rk(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hk(i), hk(i + vec3(1, 0, 0)), f.x), mix(hk(i + vec3(0, 1, 0)), hk(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hk(i + vec3(0, 0, 1)), hk(i + vec3(1, 0, 1)), f.x), mix(hk(i + vec3(0, 1, 1)), hk(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  if (min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)) > 0.95) {
    float n = rk(vKuh.xyz * vec3(2.1, 2.3, 1.7) + vKuh.w * 13.7) + 0.25 * rk(vKuh.xyz * 6.0 + vKuh.w), rand = fwidth(n) + 0.012;
    diffuseColor.rgb = mix(vec3(0.72, 0.69, 0.63), vec3(0.022, 0.02, 0.02), smoothstep(0.58 - rand, 0.58 + rand, n));
  }`);
  };
  m.customProgramCacheKey = () => 'kuh';
  return m;
}

interface Kuh { g: THREE.Group; kopf: THREE.Group; kiefer: THREE.Object3D; ohren: THREE.Object3D[]; schwanz: THREE.Object3D; x: number; y: number; psi: number; liegt: boolean; nr: number; hoch: number; dreh: number }

export class KuehView {
  readonly group = new THREE.Group();
  private kuehe: Kuh[] = [];
  private mat = fell();
  private zuletzt = NaN;

  constructor(liste: NonNullable<Harbor['kuehe']>, boden: (x: number, y: number) => number) {
    this.group.name = 'kuehe';
    liste.forEach((k, nr) => {
      const liegt = !!k.liegt, g = new THREE.Group(), netz = (teile: THREE.BufferGeometry[]) => {
        const geo = mergeGeometries(teile.map((t) => (t.index ? t.toNonIndexed() : t)))!, n = geo.attributes.position.count;
        geo.setAttribute('aKuh', new THREE.BufferAttribute(new Float32Array(n).fill(nr + 1), 1)); teile.forEach((t) => t.dispose());
        const m = new THREE.Mesh(geo, this.mat); m.castShadow = m.receiveShadow = true; return m;
      };
      // Rumpf: stehend trägt ihn das Bein, liegend ruht er breit im Gras
      const y = liegt ? 0.44 : 1.0, breit = liegt ? 1.14 : 1, teile = [schlauch([[-0.86, y + 0.12, 0.12, 0.1], [-0.8, y + 0.08, 0.3, 0.24], [-0.55, y + 0.02, 0.41, 0.33 * breit], [-0.1, y - 0.03, 0.44, 0.37 * breit], [0.35, y, 0.41, 0.33 * breit], [0.66, y + 0.04, 0.33, 0.24], [0.82, y + 0.1, 0.2, 0.15]], FELL, 14)];
      // Hals zum Kopf
      const hals: V3 = [1.12, y + (liegt ? 0.5 : 0.42), 0];
      teile.push(stab([0.62, y + 0.12, 0], hals, 0.25, 0.13, FELL));
      if (liegt) {
        for (const s of [-1, 1]) teile.push(stab([0.55, 0.16, 0.2 * s], [0.95, 0.09, 0.26 * s], 0.1, 0.07, FELL), stab([0.95, 0.09, 0.26 * s], [0.68, 0.06, 0.32 * s], 0.065, 0.05, FELL));
        teile.push(kugel([-0.5, 0.26, 0.34], [0.33, 0.24, 0.15], FELL), stab([-0.35, 0.12, 0.42], [0.12, 0.07, 0.5], 0.08, 0.05, FELL), kugel([0.16, 0.06, 0.5], [0.08, 0.06, 0.06], HORN));
      } else {
        for (const [x, s] of [[0.56, 1], [0.5, -1], [-0.6, 1], [-0.68, -1]]) {
          const hinten = x < 0, knie: V3 = [x + (hinten ? -0.08 : 0.02), 0.5, 0.2 * s];
          teile.push(stab([x + (hinten ? 0.06 : 0), 0.92, 0.18 * s], knie, hinten ? 0.16 : 0.12, 0.07, FELL), stab(knie, [x, 0.08, 0.2 * s], 0.065, 0.045, FELL), stab([x, 0.1, 0.2 * s], [x + 0.02, 0, 0.2 * s], 0.06, 0.07, HORN));
        }
        teile.push(kugel([-0.4, 0.6, 0], [0.2, 0.15, 0.17], ROSA));
      }
      g.add(netz(teile));
      // Kopf: Drehpunkt am Ende des Halses, Maul nach vorn unten
      const kopf = new THREE.Group(); kopf.position.set(...hals);
      kopf.add(netz([schlauch([[-0.12, 0.05, 0.1, 0.09], [0, 0.04, 0.15, 0.125], [0.16, 0, 0.13, 0.11], [0.32, -0.05, 0.1, 0.095], [0.4, -0.06, 0.092, 0.1]], FELL, 10), kugel([0.41, -0.06, 0], [0.065, 0.085, 0.1], ROSA), kugel([0.1, 0.08, 0.108], [0.022, 0.024, 0.016], DUNKEL), kugel([0.1, 0.08, -0.108], [0.022, 0.024, 0.016], DUNKEL)]));
      const kiefer = netz([schlauch([[0.02, -0.1, 0.04, 0.06], [0.25, -0.13, 0.04, 0.055], [0.4, -0.13, 0.025, 0.05]], FELL, 8)]); kopf.add(kiefer);
      const ohren = [-1, 1].map((s) => { const o = netz([kugel([0, 0, 0.11 * s], [0.045, 0.03, 0.11], DUNKEL)]); o.position.set(-0.04, 0.12, 0.1 * s); kopf.add(o); return o; });
      g.add(kopf);
      const schwanz = netz(liegt ? [stab([0, 0, 0], [-0.1, -0.42, 0.1], 0.03, 0.02, FELL), kugel([-0.1, -0.46, 0.12], [0.05, 0.08, 0.05], DUNKEL)] : [stab([0, 0, 0], [-0.06, -0.75, 0], 0.03, 0.018, FELL), kugel([-0.06, -0.82, 0], [0.045, 0.13, 0.045], DUNKEL)]);
      schwanz.position.set(-0.86, y + 0.18, 0); g.add(schwanz);
      g.position.set(k.x, boden(k.x, k.y) - 0.02, -k.y); g.rotation.y = (k.psiDeg * Math.PI) / 180;
      this.group.add(g);
      const kuh: Kuh = { g, kopf, kiefer, ohren, schwanz, x: k.x, y: k.y, psi: g.rotation.y, liegt, nr, hoch: 0, dreh: 0 };
      this.kuehe.push(kuh); this.haltung(kuh, 0);
    });
  }

  /** t in Sekunden; Boot bei bx, by. Bei „Bewegung reduzieren“ und weit weg bleibt alles, wie es ist */
  bewege(t: number, bx: number, by: number, ruhig: boolean) {
    const dt = Math.min(0.1, Math.max(0, t - this.zuletzt)) || 0; this.zuletzt = t;
    if (ruhig) return;
    for (const k of this.kuehe) {
      const dx = bx - k.x, dy = by - k.y, d = Math.hypot(dx, dy); if (d > NAH) continue;
      // Nur eine hebt den Kopf und schaut dem Boot nach, die anderen kauen weiter
      const schaut = k.nr === 0 && d < SCHAUT;
      const w = Math.atan2(Math.sin(Math.atan2(dy, dx) - k.psi), Math.cos(Math.atan2(dy, dx) - k.psi)), ziel = schaut ? Math.max(-0.9, Math.min(0.9, w)) : 0.12 * Math.sin(t * 0.13 + k.nr * 2);
      k.hoch += ((schaut ? 1 : 0) - k.hoch) * Math.min(1, dt * 1.2); k.dreh += (ziel - k.dreh) * Math.min(1, dt * 0.9);
      this.haltung(k, t);
    }
  }

  private haltung(k: Kuh, t: number) {
    const p = k.nr * 1.9, zucken = (s: number) => Math.max(0, Math.sin(t * 0.7 + p * 3 + s) - 0.93) * 14;
    k.kopf.rotation.set(0, k.dreh, (k.liegt ? -0.22 : -0.62) + 0.5 * k.hoch + 0.02 * Math.sin(t * 0.9 + p));
    // Wiederkäuen: der Unterkiefer mahlt seitlich, gut einmal je Sekunde, nach einer Weile kurze Pause (Faustwert)
    const kaut = k.hoch < 0.3 && Math.sin(t * 0.11 + p) > -0.85 ? 1 : 0, f = t * 2 * Math.PI * 1.1 + p;
    k.kiefer.position.set(0, -0.014 * kaut * (1 + Math.sin(f)), 0.028 * kaut * Math.cos(f));
    k.ohren.forEach((o, i) => { o.rotation.x = (i ? -1 : 1) * (0.15 - 0.5 * Math.min(1, zucken(i * 2))); });
    k.schwanz.rotation.set((k.liegt ? 0.05 : 0.32) * Math.sin(t * 2.1 + p) * Math.max(0, Math.sin(t * 0.31 + p * 2)), 0, 0);
    // der Hafen friert die Lage fester Teile ein
    for (const o of [k.kopf, k.kiefer, ...k.ohren, k.schwanz]) { o.updateMatrix(); o.matrixWorldNeedsUpdate = true; }
  }
}
