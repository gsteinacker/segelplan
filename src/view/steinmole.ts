import { punktIn } from '../model/umriss';
import * as THREE from 'three';
import { buildBrandung, type Ufer } from './brandung';

// Wellenbrecher aus geschütteten Granitblöcken, mit gelben Flechten über der Spritzzone und Bewuchs an der Wasserlinie.
// Reine Darstellung: Umriss und Höhe kommen aus dem Hafen, Kollision und Windschutz rechnen weiter mit dem Umriss.
// Die Böschung steigt darum vom Umriss aus nach innen an – was man an der Wasserlinie sieht, ist auch das Hindernis.

type P = [number, number];
/** Böschung knapp 1:1 (Faustregel für geschüttete Blöcke: 1:1 bis 1:1,5) */
const BOESCHUNG = 0.9;
const RASTER = 0.85;
/** Seitenlänge eines Abschnitts: wird einzeln ausgeblendet und in der Ferne gröber gezeichnet */
const ABSCHNITT = 36;
/** ab dieser Entfernung (m) zeichnet ein Abschnitt nur noch jeden dritten Stein, dafür breiter und ohne Schatten: Die Leitdämme von Terschelling haben über 80 000 Blöcke */
const WEIT = 200, WEIT_BREIT = 1.7;
/** Zellen, in denen nach Kanten gesucht wird (m) */
const ZELLE = 6;

function hash(x: number, y: number, k: number) { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); }
const innen = punktIn;

/** Kantiger, leicht gerundeter Block; feinheit 0 für die Ferne */
function block(feinheit: number, art: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.5, feinheit), p = g.getAttribute('position'), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // gleiche Ecke → gleiche Verschiebung, sonst reißt die Oberfläche auf
    const [x, y, z] = [v.x, v.y, v.z].map((q) => Math.round(q * 100));
    v.multiplyScalar(0.84 + 0.34 * hash(x + y * 1.7, z, art));
    // gebrochene Flächen: an zwei Ebenen abgeschnitten
    v.y = Math.max(-0.36, Math.min(0.34 + 0.06 * art, v.y));
    v.x = Math.min(0.42, v.x);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  // Bruchflächen bleiben erkennbar, die Kanten sind aber rund gewaschen: Flächennormale mit gemittelter Normale mischen
  const n = g.getAttribute('normal'), summe = new Map<string, THREE.Vector3>(), w = new THREE.Vector3();
  const key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((q) => q.toFixed(3)).join();
  for (let i = 0; i < p.count; i++) { const k = key(i); summe.set(k, (summe.get(k) ?? new THREE.Vector3()).add(w.fromBufferAttribute(n, i))); }
  for (let i = 0; i < p.count; i++) { w.fromBufferAttribute(n, i).multiplyScalar(0.45).add(summe.get(key(i))!.clone().normalize()).normalize(); n.setXYZ(i, w.x, w.y, w.z); }
  return g;
}

function material(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.94 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vOrt; varying vec3 vOben;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 ort = vec4(transformed, 1.0); vec3 nn = objectNormal;
        #ifdef USE_INSTANCING
          ort = instanceMatrix * ort; nn = mat3(instanceMatrix) * nn;
        #endif
        vOrt = (modelMatrix * ort).xyz; vOben = normalize(nn);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vOrt; varying vec3 vOben;
      float h3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float r3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float nah = 1.0 - smoothstep(18.0, 60.0, distance(cameraPosition, vOrt)); // feine Körnung nur aus der Nähe, sonst flimmert sie
      float korn = mix(0.5, r3(vOrt * 42.0), nah), grob = r3(vOrt * 3.1);
      vec3 stein = diffuseColor.rgb * (0.72 + 0.34 * grob + 0.3 * (korn - 0.5));
      // Flechten: oben und an sonnigen Seiten, erst über der Spritzzone; Rand ausgefranst
      float rand = r3(vOrt * 9.0) * 0.6 + mix(0.5, r3(vOrt * 27.0), nah) * 0.25;
      float licht = smoothstep(-0.1, 0.7, vOben.y) * smoothstep(0.65, 1.2, vOrt.y + (grob - 0.5) * 0.5);
      float gelb = smoothstep(0.50, 0.60, r3(vOrt * 1.3 + 7.0) * 0.62 + rand * 0.42) * licht;
      float grau = smoothstep(0.56, 0.64, r3(vOrt * 2.3 + 40.0) * 0.6 + rand * 0.45) * licht;
      stein = mix(stein, vec3(0.50, 0.52, 0.45) * (0.8 + 0.4 * korn), grau * 0.7);
      stein = mix(stein, mix(vec3(0.62, 0.33, 0.02), vec3(0.78, 0.55, 0.05), rand) * (0.75 + 0.5 * korn), gelb * 0.88);
      // Wasserlinie: nass und dunkel, darunter grüner Bewuchs
      float nass = 1.0 - smoothstep(0.25, 0.6, vOrt.y + (grob - 0.5) * 0.35);
      stein *= mix(1.0, 0.42, nass);
      stein = mix(stein, vec3(0.05, 0.08, 0.025) * (0.6 + korn), (1.0 - smoothstep(0.02, 0.3, vOrt.y + (rand - 0.4) * 0.3)) * 0.8);
      diffuseColor.rgb = stein;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.35, nass);');
  };
  m.customProgramCacheKey = () => 'steinmole';
  return m;
}

const TOENE = ['#8f8c86', '#a19b92', '#7d7c7a', '#a58f80', '#6f7072', '#b3aca0'].map((c) => new THREE.Color(c));

/** Mole als Steinschüttung. `fest` sind die übrigen festen Flächen: dort, wo sie anschließen, fällt die Mole nicht ab. */
export function buildSteinmole(umriss: P[], hoehe: number, fest: P[][]): THREE.Group {
  const group = new THREE.Group();
  // Kanten am freien Wasser, in kurze Stücke geteilt
  let drehsinn = 0;
  umriss.forEach(([ax, ay], i) => { const [bx, by] = umriss[(i + 1) % umriss.length]; drehsinn += ax * by - bx * ay; });
  const frei: [number, number, number, number][] = [], ufer: Ufer[] = [];
  umriss.forEach(([ax, ay], i) => {
    const [bx, by] = umriss[(i + 1) % umriss.length], l = Math.hypot(bx - ax, by - ay);
    if (l < 1e-3) return;
    const n = Math.ceil(l / 3), nx = ((by - ay) / l) * Math.sign(drehsinn), ny = (-(bx - ax) / l) * Math.sign(drehsinn);
    for (let k = 0; k < n; k++) {
      const x = ax + ((bx - ax) * (k + 0.5)) / n, y = ay + ((by - ay) * (k + 0.5)) / n;
      if (fest.some((q) => innen(q, x + nx * 0.5, y + ny * 0.5))) continue;
      const s: [number, number, number, number] = [ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n, ax + ((bx - ax) * (k + 1)) / n, ay + ((by - ay) * (k + 1)) / n];
      frei.push(s);
      // freies Wasser davor: bis 200 m abtasten (Faustregel: so viel Anlauf braucht die Welle hier mindestens)
      let weit = 5;
      while (weit < 200 && !fest.some((q) => innen(q, x + nx * weit, y + ny * weit))) weit += 5;
      ufer.push({ a: [s[0], s[1]], b: [s[2], s[3]], n: [nx, ny], offen: Math.min(1, weit / 200) ** 2 });
    }
  });
  // Raster für lange Molen (Leitdamm von Terschelling: 2 km): je Zelle nur die Kanten, die dort zählen. Weiter als `satt` vom Wasser ist
  // die Krone erreicht, dort ist der genaue Abstand gleichgültig. Das Ergebnis ist dasselbe wie ohne Raster.
  const satt = (hoehe + 0.1) / BOESCHUNG + 0.01, zelle = (v: number) => Math.floor(v / ZELLE);
  const eintragen = (karte: Map<string, number[]>, s: [number, number, number, number], i: number, rand: number) => {
    const [ax, ay, bx, by] = s, l = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(l / ZELLE));
    for (let k = 0; k < n; k++) {
      const [ux, uy, vx, vy] = [ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n, ax + ((bx - ax) * (k + 1)) / n, ay + ((by - ay) * (k + 1)) / n];
      for (let cx = zelle(Math.min(ux, vx) - rand); cx <= zelle(Math.max(ux, vx) + rand); cx++) for (let cy = zelle(Math.min(uy, vy) - rand); cy <= zelle(Math.max(uy, vy) + rand); cy++) {
        const key = `${cx},${cy}`, liste = karte.get(key);
        if (!liste) karte.set(key, [i]); else if (liste[liste.length - 1] !== i) liste.push(i);
      }
    }
  };
  const freiNah = new Map<string, number[]>(), kanteNah = new Map<string, number[]>(), lage = new Map<string, boolean>();
  frei.forEach((s, i) => eintragen(freiNah, s, i, satt));
  umriss.forEach((a, i) => { const b = umriss[(i + 1) % umriss.length]; eintragen(kanteNah, [a[0], a[1], b[0], b[1]], i, 0.5); });
  /** Zelle ohne Kante liegt ganz innen oder ganz außen: einmal prüfen genügt */
  const drin = (x: number, y: number) => {
    const cx = zelle(x), cy = zelle(y), key = `${cx},${cy}`;
    if (kanteNah.has(key)) return innen(umriss, x, y);
    let r = lage.get(key);
    if (r === undefined) lage.set(key, r = innen(umriss, (cx + 0.5) * ZELLE, (cy + 0.5) * ZELLE));
    return r;
  };
  const abstand = (x: number, y: number) => {
    let d = Infinity;
    for (const i of freiNah.get(`${zelle(x)},${zelle(y)}`) ?? []) {
      const [ax, ay, bx, by] = frei[i];
      const ux = bx - ax, uy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy)));
      d = Math.min(d, (x - ax - t * ux) ** 2 + (y - ay - t * uy) ** 2);
    }
    return Math.sqrt(d);
  };
  const profil = (d: number) => Math.min(hoehe, -0.1 + BOESCHUNG * d);

  const xs = umriss.map((p) => p[0]), ys = umriss.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  interface Stein { m: THREE.Matrix4; c: THREE.Color }
  const abschnitte = new Map<string, Stein[]>();
  const q = new THREE.Quaternion(), e = new THREE.Euler(), kern: number[] = [];
  const lege = (x: number, y: number, h: number, gr: number) => {
    const r = (k: number) => hash(x, y, k), key = `${Math.floor(x / ABSCHNITT)},${Math.floor(y / ABSCHNITT)}`;
    e.set((r(1) - 0.5) * 0.9, r(2) * 6.28, (r(3) - 0.5) * 0.9);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, h, -y), q.setFromEuler(e), new THREE.Vector3(gr * (0.95 + r(4) * 0.5), gr * (0.75 + r(5) * 0.35), gr * (0.8 + r(6) * 0.35)));
    const l = abschnitte.get(key) ?? [];
    l.push({ m, c: TOENE[Math.floor(r(7) * TOENE.length)].clone().multiplyScalar(0.85 + r(8) * 0.3) });
    abschnitte.set(key, l);
  };
  // Innenfläche: versetztes Raster
  let reihe = 0;
  for (let y = y0; y <= y1; y += RASTER * 0.87, reihe++) for (let x = x0 + (reihe % 2) * RASTER * 0.5; x <= x1; x += RASTER) {
    const px = x + (hash(x, y, 11) - 0.5) * 0.4, py = y + (hash(x, y, 12) - 0.5) * 0.4;
    if (!drin(px, py)) continue;
    const d = abstand(px, py);
    if (d < 0.45) continue;
    const h = profil(d), gr = 1.0 + 0.45 * hash(x, y, 13);
    lege(px, py, h - 0.28 * gr, gr);
    // dunkler Kern unter den Steinen, damit man nicht hindurchsieht
    const s = RASTER * 0.8, k = h - 0.75;
    kern.push(x - s, k, -(y - s), x + s, k, -(y - s), x + s, k, -(y + s), x - s, k, -(y - s), x + s, k, -(y + s), x - s, k, -(y + s));
  }
  // Fuß an der Wasserlinie: große Blöcke, höchstens eine Handbreit über den Umriss hinaus
  for (const [ax, ay, bx, by] of frei) {
    const l = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(l / 0.8));
    for (let k = 0; k < n; k++) {
      const x = ax + ((bx - ax) * (k + 0.5)) / n, y = ay + ((by - ay) * (k + 0.5)) / n, nx = (-(by - ay) / l) * Math.sign(drehsinn), ny = ((bx - ax) / l) * Math.sign(drehsinn);
      lege(x + nx * 0.5, y + ny * 0.5, -0.05 + 0.2 * hash(x, y, 14), 1.15);
      lege(x + nx * 0.35, y + ny * 0.35, -0.7, 1.4);
    }
  }
  if (kern.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(kern, 3));
    g.computeVertexNormals();
    group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#22211f', roughness: 1 })));
  }
  if (ufer.length) group.add(buildBrandung(ufer));
  const mat = material(), nahGeo = [block(1, 0), block(1, 1)], fernGeo = [block(0, 0), block(0, 1)];
  for (const steine of abschnitte.values()) {
    const mitte = new THREE.Vector3(), p = new THREE.Vector3();
    for (const s of steine) mitte.add(p.setFromMatrixPosition(s.m));
    mitte.divideScalar(steine.length);
    for (const s of steine) s.m.premultiply(new THREE.Matrix4().makeTranslation(-mitte.x, 0, -mitte.z));
    const lod = new THREE.LOD();
    lod.position.set(mitte.x, 0, mitte.z);
    for (const [geos, ab] of [[nahGeo, 0], [fernGeo, 70]] as const) {
      const g = new THREE.Group();
      geos.forEach((geo, art) => {
        const teil = steine.filter((_, i) => i % 2 === art);
        if (!teil.length) return;
        const im = new THREE.InstancedMesh(geo, mat, teil.length);
        teil.forEach((s, i) => { im.setMatrixAt(i, s.m); im.setColorAt(i, s.c); });
        im.castShadow = im.receiveShadow = true;
        im.computeBoundingSphere();
        g.add(im);
      });
      lod.addLevel(g, ab);
    }
    const jeder = steine.filter((_, i) => i % 3 === 0), weit = new THREE.InstancedMesh(fernGeo[0], mat, jeder.length), breit = new THREE.Matrix4().makeScale(WEIT_BREIT, 1.1, WEIT_BREIT);
    jeder.forEach((s, i) => { weit.setMatrixAt(i, s.m.clone().multiply(breit)); weit.setColorAt(i, s.c); });
    weit.receiveShadow = true;
    weit.computeBoundingSphere();
    lod.addLevel(weit, WEIT);
    group.add(lod);
  }
  return group;
}
