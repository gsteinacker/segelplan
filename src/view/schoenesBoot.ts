import * as THREE from 'three';
import type { RumpfFarben } from './mittelform';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BoatPreset, BootsOptik } from '../model/types';
import type { HydroModel } from '../physics/hydro';
import { deckHeight } from '../model/rig';
import { bowThruster, buildAppendages, buildMotorSuperstructure, stations, type Station } from './hull';
import { AUGUSTE, mahagoniTextur, namensTextur, teakdeckGrauTextur, teakdeckTextur, teakGrauTextur, teakTextur } from './holz';

// Boot fürs Hafenkino: dieselbe Rumpfform wie hull.ts (mit ihr rechnet die Hydrodynamik), aber mit Holz, Lack und den
// Teilen, die man an Deck erwartet. Maße der Aufbauten sind Faustregeln aus den Hauptmaßen, kein Generalplan.
// Bootsfest: x nach vorn, y hoch, +z = Steuerbord; a = Abstand vom Bug.

/** Ohne Angabe in den Bootsdaten: Langkieler klassisch, alle anderen modern */
function optikVon(b: BoatPreset): BootsOptik {
  return b.hull.optik ?? (b.hull.keel === 'langkiel'
    ? { rumpf: 'lack', deck: 'teak', aufbau: 'mahagoni', leisten: 'mahagoni', fenster: 'einzeln', reling: true }
    : { rumpf: 'lack', deck: 'hell', aufbau: 'weiss', leisten: 'alu', fenster: 'einzeln', reling: true });
}

type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const grenze = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const weich = (t: number) => { const k = grenze(t, 0, 1); return k * k * (3 - 2 * k); };

/** Dreiecke sammeln; jede Fläche zeigt vom angegebenen inneren Punkt weg */
class Netz {
  private pos: number[] = [];
  tri(a: V, b: V, c: V, innen: V) {
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    const m = a.clone().add(b).add(c).divideScalar(3).sub(innen);
    for (const p of n.dot(m) >= 0 ? [a, b, c] : [a, c, b]) this.pos.push(p.x, p.y, p.z);
  }
  quad(a: V, b: V, c: V, d: V, innen: V) { this.tri(a, b, c, innen); this.tri(a, c, d, innen); }
  geo(knick = 0.5): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    return toCreasedNormals(g, knick);
  }
}
/** Texturkoordinaten in Metern, Faser längs der Bootsachse (an Querflächen quer) */
function uvMeter(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const quer = ax > ay && ax > az;
    uv[2 * i] = quer ? p.getZ(i) : p.getX(i);
    uv[2 * i + 1] = !quer && ay > az ? p.getZ(i) : p.getY(i);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Während eines Aufbaus: Teak vergraut (ungepflegt) statt honigbraun */
let grau = false;
/** Während eines Aufbaus: gröber geteilt, für die Mittelform der Nachbarboote (mittelform.ts) */
let grob = false;
const werkstoffe = new Map<string, THREE.Material>();
function stoff<T extends THREE.Material>(k: string, f: () => T): T { let m = werkstoffe.get(k); if (!m) werkstoffe.set(k, m = f()); return m as T; }
const M = {
  mahagoni: () => stoff('mahagoni', () => new THREE.MeshPhysicalMaterial({ map: mahagoniTextur(), roughness: 0.38, clearcoat: 0.9, clearcoatRoughness: 0.08 })),
  teak: () => grau ? stoff('teakGrau', () => new THREE.MeshStandardMaterial({ map: teakGrauTextur(), roughness: 0.9 }))
    : stoff('teak', () => new THREE.MeshStandardMaterial({ map: teakTextur(), roughness: 0.75 })),
  teakdeck: () => grau ? stoff('teakdeckGrau', () => new THREE.MeshStandardMaterial({ map: teakdeckGrauTextur(), roughness: 0.92 }))
    : stoff('teakdeck', () => new THREE.MeshStandardMaterial({ map: teakdeckTextur(), roughness: 0.82 })),
  weiss: () => stoff('weiss', () => new THREE.MeshPhysicalMaterial({ color: '#f1f0ea', roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.2 })),
  hell: () => stoff('hell', () => new THREE.MeshStandardMaterial({ color: '#d6d2c6', roughness: 0.92 })),
  glas: () => stoff('glas', () => new THREE.MeshPhysicalMaterial({ color: '#0c1822', roughness: 0.06, metalness: 0.2, clearcoat: 1 })),
  chrom: () => stoff('chrom', () => new THREE.MeshStandardMaterial({ color: '#e0deda', metalness: 0.8, roughness: 0.22 })),
  messing: () => stoff('messing', () => new THREE.MeshStandardMaterial({ color: '#c79a45', metalness: 0.9, roughness: 0.28 })),
  alu: () => stoff('alu', () => new THREE.MeshStandardMaterial({ color: '#c6c6c3', metalness: 0.4, roughness: 0.42 })),
  fender: () => stoff('fender', () => new THREE.MeshStandardMaterial({ color: '#eef0ef', roughness: 0.5 })),
  farbe: (f: string) => stoff(`farbe${f}`, () => new THREE.MeshPhysicalMaterial({ color: f, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.15 })),
  tuch: (f: string) => stoff(`tuch${f}`, () => new THREE.MeshStandardMaterial({ color: f, roughness: 0.92, side: THREE.DoubleSide })),
  /** klare Windschutzscheibe, leicht getönt */
  scheibe: () => stoff('scheibe', () => new THREE.MeshPhysicalMaterial({ color: '#6f858c', roughness: 0.06, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })),
  folie: () => stoff('folie', () => new THREE.MeshPhysicalMaterial({ color: '#c9d3d6', roughness: 0.12, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false })),
  leine: () => stoff('leine', () => new THREE.MeshStandardMaterial({ color: '#e6e2d4', roughness: 0.95 })),
  gelb: () => stoff('gelb', () => new THREE.MeshStandardMaterial({ color: '#f0d400', roughness: 0.7 })),
  solar: () => stoff('solar', () => new THREE.MeshPhysicalMaterial({ color: '#0b0f18', roughness: 0.18, clearcoat: 0.8 })),
  dunkel: () => stoff('dunkel', () => new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.9 })),
};

/** Geometrien je Werkstoff sammeln: ein Netz je Werkstoff statt hundert Einzelteile */
class Teile {
  private g = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(m: THREE.Material, g: THREE.BufferGeometry, uvFertig = false) {
    const q = g.index ? g.toNonIndexed() : g;
    if (!uvFertig) uvMeter(q);
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k);
    const l = this.g.get(m) ?? [];
    l.push(q); this.g.set(m, l);
  }
  kasten(m: THREE.Material, l: number, h: number, w: number, x: number, y: number, z: number) {
    const g = new THREE.BoxGeometry(l, h, w); g.translate(x, y, z); this.add(m, g);
  }
  rohr(m: THREE.Material, pts: V[], r: number, seiten = 6) {
    if (pts.length === 2) {
      const d = pts[1].clone().sub(pts[0]), g = new THREE.CylinderGeometry(r, r, d.length(), grob ? 3 : seiten, 1);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), d.clone().normalize()));
      g.translate(...pts[0].clone().add(pts[1]).multiplyScalar(0.5).toArray());
      this.add(m, g);
    } else this.add(m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * (grob ? 2 : 6), r, grob ? 3 : seiten));
  }
  fertig(ziel: THREE.Group) {
    for (const [m, gs] of this.g) {
      const mesh = new THREE.Mesh(mergeGeometries(gs), m);
      mesh.castShadow = mesh.receiveShadow = true;
      ziel.add(mesh);
      gs.forEach((g) => g.dispose());
    }
  }
}

/** Rumpf mit Lack oder geklinkerten Planken; Antifouling, Wasserpass und Zierstreifen mit sauberer Kante im Shader */
function rumpfMaterial(o: BootsOptik, farbe: string, laenge: number): THREE.MeshPhysicalMaterial {
  const holz = o.rumpf === 'klinker';
  const m = new THREE.MeshPhysicalMaterial({ color: holz ? '#ffffff' : farbe, roughness: holz ? 0.34 : 0.26, clearcoat: 0.9, clearcoatRoughness: 0.08, side: THREE.DoubleSide });
  const u = {
    uAnti: { value: new THREE.Color(o.unterwasser ?? '#1c2b4a') }, uPass: { value: new THREE.Color(o.wasserpass ?? '#e9e6dc') },
    uStreifen: { value: new THREE.Color(o.streifen ?? farbe) }, uMitStreifen: { value: o.streifen ? 1 : 0 }, uStreifenLage: { value: new THREE.Vector2(...(o.streifenLage ?? [0.13, 0.2])) },
    uLuecken: { value: new THREE.Vector4(-1, -1, -1, -1).fromArray([...(o.streifenLuecken ?? []).flat().map((q) => q * laenge), -1, -1, -1, -1]) },
    uHolz: { value: holz ? mahagoniTextur() : null }, uTon: { value: new THREE.Color(o.holzton ?? '#ffffff') }, uMitTon: { value: o.holzton ? 1 : 0 }, uLinien: { value: o.wasserlinien ?? 0 },
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aRumpf; varying vec3 vRumpf; varying float vHoehe;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vRumpf = aRumpf; vHoehe = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRumpf; varying float vHoehe; // vRumpf: Abstand vom Bug (m), Abwicklung unter der Deckskante (m), Gang
      uniform vec3 uAnti, uPass, uStreifen; uniform float uMitStreifen; uniform vec2 uStreifenLage; uniform vec4 uLuecken; uniform float uLinien;
      ${holz ? 'uniform sampler2D uHolz; uniform vec3 uTon; uniform float uMitTon;' : ''}
      float kante(float x, float k) { float w = max(fwidth(x), 1e-4); return smoothstep(k - w, k + w, x); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${holz ? `float gang = floor(vRumpf.z), imGang = fract(vRumpf.z);
      vec3 rumpf = texture2D(uHolz, vec2(vRumpf.x / 2.4 + gang * 0.37, vRumpf.y / 0.6 + gang * 0.21)).rgb * (0.88 + 0.24 * fract(gang * 0.618));
      rumpf = mix(rumpf, uTon * (0.45 + 4.6 * dot(rumpf, vec3(0.3, 0.6, 0.1))), uMitTon); // Maserung behalten, Farbton tauschen
      // Schattenfuge unter der überlappenden Plankenkante
      rumpf *= mix(0.4, 1.0, smoothstep(0.0, 0.1 + fwidth(vRumpf.z), imGang));` : 'vec3 rumpf = diffuseColor.rgb;'}
      float schraeg = vRumpf.x - 0.75 * vRumpf.y; // Lücken im Band laufen nach unten achteraus
      float band = (1.0 - kante(schraeg, uLuecken.x) * (1.0 - kante(schraeg, uLuecken.y))) * (1.0 - kante(schraeg, uLuecken.z) * (1.0 - kante(schraeg, uLuecken.w)));
      rumpf = mix(rumpf, uStreifen, uMitStreifen * band * kante(vRumpf.y, uStreifenLage.x) * (1.0 - kante(vRumpf.y, uStreifenLage.y)));
      float linie = (vHoehe - 0.155) / 0.08; // 5 cm Linie, 3 cm Abstand
      rumpf = mix(rumpf, uPass, step(0.0, linie) * step(linie, uLinien) * (1.0 - kante(fract(linie), 0.62)));
      float ueber = kante(vHoehe, 0.03);
      diffuseColor.rgb = mix(uAnti, mix(uPass, rumpf, kante(vHoehe, 0.11)), ueber);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(0.85, roughnessFactor, ueber);');
    if (holz) s.fragmentShader = s.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
      { // jeder Gang neigt sich nach unten außen (18 mm auf eine Plankenbreite)
        vec3 q = -vViewPosition, sx = dFdx(q), sy = dFdy(q), r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1);
        vec3 gr = sign(det) * (dFdx(vRumpf.z) * r1 + dFdy(vRumpf.z) * r2) * 0.018 * ueber;
        normal = normalize(abs(det) * normal - gr); clearcoatNormal = normal;
      }`);
  };
  m.userData.rumpf = { anti: u.uAnti.value, pass: u.uPass.value, streifen: o.streifen ? u.uStreifen.value : undefined, lage: o.streifenLage ?? [0.13, 0.2] } satisfies RumpfFarben;
  if (holz) m.userData.holz = u.uHolz.value;
  m.customProgramCacheKey = () => `rumpf-${o.rumpf}`;
  return m;
}
/** Plankengänge je Seite (Folkeboot: geschätzt nach Fotos) */
const GAENGE = 12;

const NEIGUNG = 0.45;

/** Spant an beliebiger Stelle zwischen zwei Stationen */
function stelle(st: Station[], L: number, a: number): Station {
  const s = grenze(a / L, 0, 1) * (st.length - 1), i = Math.min(st.length - 2, Math.floor(s)), k = s - i, p = st[i], q = st[i + 1], m = (x: number, y: number) => x + (y - x) * k;
  return { a, x: m(p.x, q.x), b: m(p.b, q.b), f: m(p.f, q.f), yb: m(p.yb, q.yb) };
}

function rumpfNetz(st: Station[], boat: BoatPreset): THREE.BufferGeometry {
  const h = boat.hull, N = grob ? 9 : 30, ring = 2 * N + 1, n = h.sectionFullness, ratio = Math.min(1, h.bwl / h.beam);
  // geneigter Spiegel: unten weiter vorn als an Deck, nach vorn auslaufend
  const neigung = (s: Station, y: number) => (h.optik?.heckruder ? NEIGUNG * weich((s.a / h.loa - 0.84) / 0.16) * (s.f - y) : 0);
  // Spiegel nach `form`: Die Außenhaut bleibt, sie wird hinten nur schräg abgeschnitten (q = 0 unten, 1 an Deck)
  const sp = h.optik?.form?.spiegel ?? 0, versatz = (a: number, q: number) => (sp ? a - Math.abs(sp) * weich((a / h.loa - 0.8) / 0.2) * (sp > 0 ? q : 1 - q) : a);
  const pos: number[] = [], extra: number[] = [], idx: number[] = [];
  for (const s0 of st) {
    const halb: [number, number][] = [], laengs: Station[] = [];
    for (let k = 0; k <= N; k++) {
      const phi = (k / N) * (Math.PI / 2), cz = Math.pow(Math.cos(phi), 2 / n), sy = Math.pow(Math.sin(phi), 2 / n);
      const s = sp ? stelle(st, h.loa, versatz(s0.a, 1 - sy)) : s0, y = s.f - (s.f - s.yb) * sy;
      const pinch = y < 0 ? ratio : 1 - (1 - ratio) * 0.2 * Math.max(0, 1 - y / Math.max(0.1, s.f));
      halb.push([y, k === N ? 0 : s.b * cz * pinch]); laengs.push(s);
    }
    const weg = [0];
    for (let k = 1; k <= N; k++) weg.push(weg[k - 1] + Math.hypot(halb[k][0] - halb[k - 1][0], halb[k][1] - halb[k - 1][1]));
    for (let k = 0; k < ring; k++) {
      const kk = k <= N ? k : 2 * N - k, side = k < N ? -1 : 1, s = laengs[kk];
      pos.push(s.x + neigung(s, halb[kk][0]), halb[kk][0], side * halb[kk][1]);
      // Streifen laufen am Badeheck waagerecht weiter, obwohl die Bordwand abfällt
      extra.push(s.a, weg[kk] + deckHeight(boat, s.a) - s.f, (weg[kk] / (weg[N] || 1)) * GAENGE);
    }
  }
  for (let i = 0; i < st.length - 1; i++) for (let k = 0; k < ring - 1; k++) {
    const a = i * ring + k, b = a + 1, d = a + ring, e = d + 1;
    idx.push(a, d, b, b, d, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aRumpf', new THREE.Float32BufferAttribute(extra, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export interface BootsBild {
  /** Name und Heimathafen am Spiegel (nicht bei Spitzgattern) */
  name?: [string, string];
  /** Teak vergraut statt gepflegt */
  vergraut?: boolean;
  /** Nachbarboot: ohne Fender und Reling-Durchzug, spart Geometrie */
  nachbar?: boolean;
  /** gröber geteilt, nur für die Mittelform der Nachbarboote */
  grob?: boolean;
}

/** Namensschild: beim Kopieren eines Boots bekommt es seinen eigenen Namen */
export interface Schild { seite: boolean; farbe: string }
const schilder = new Map<string, THREE.Material>();
export function schildStoff([name, ort]: [string, string], s: Schild): THREE.Material {
  const k = [name, s.seite ? '' : ort, s.farbe].join('|'); let m = schilder.get(k);
  if (!m) schilder.set(k, m = new THREE.MeshStandardMaterial({ map: namensTextur(name, s.seite ? '' : ort, s.farbe), transparent: true, roughness: 0.4, side: s.seite ? THREE.DoubleSide : THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));
  return m;
}

export function buildSchoenesBoot(boat: BoatPreset, hm: HydroModel, bild: BootsBild = {}): THREE.Group {
  grau = !!bild.vergraut; grob = !!bild.grob;
  try { return baue(boat, hm, bild); } finally { grau = grob = false; }
}

function baue(boat: BoatPreset, hm: HydroModel, bild: BootsBild): THREE.Group {
  const group = new THREE.Group(), t = new Teile(), o = optikVon(boat), h = boat.hull, L = h.loa;
  const st = stations(boat, hm.tc, grob ? 20 : 72);
  const X = (a: number) => L / 2 - a;
  /** halbe Decksbreite und Deckshöhe an der Stelle a */
  const an = (a: number) => {
    const s = grenze(a / L, 0, 1) * (st.length - 1), i = Math.min(st.length - 2, Math.floor(s)), k = s - i;
    return { b: st[i].b + (st[i + 1].b - st[i].b) * k, f: st[i].f + (st[i + 1].f - st[i].f) * k };
  };
  /** Decksoberfläche (leicht gewölbt) */
  const deckY = (a: number, z: number) => { const { b, f } = an(a); return f + 0.06 * b * (1 - Math.min(1, (z / b) ** 2)); };
  const leiste = o.leisten === 'mahagoni' ? M.mahagoni() : o.leisten === 'teak' ? M.teak() : M.alu();
  const aufbau = o.aufbau === 'mahagoni' ? M.mahagoni() : M.weiss();

  const rumpfGeo = rumpfNetz(st, boat), rumpfMat = rumpfMaterial(o, h.hullColor, L);
  const rumpf = new THREE.Mesh(rumpfGeo, rumpfMat);
  rumpf.castShadow = rumpf.receiveShadow = true;
  group.add(rumpf);
  if (h.stern !== 'spitzgatt') {
    const p = rumpfGeo.getAttribute('position'), ring = p.count / st.length, base = p.count - ring;
    const ecke = (k: number) => v(p.getX(base + k), p.getY(base + k), p.getZ(base + k));
    const m = new Netz(), innen = v(0, 0.5, 0);
    for (let k = 1; k < ring - 1; k++) m.tri(ecke(0), ecke(k), ecke(k + 1), innen);
    // bis unter das gewölbte Deck schließen
    const aE = L - Math.max(0, o.form?.spiegel ?? 0), e = stelle(st, L, aE), zk = (k: number) => e.b * (k / 5 - 1);
    for (let k = 0; k < 10; k++) m.quad(v(e.x, e.f, zk(k)), v(e.x, e.f, zk(k + 1)), v(e.x, deckY(aE, zk(k + 1)), zk(k + 1)), v(e.x, deckY(aE, zk(k)), zk(k)), innen);
    if (o.spiegel === 'mahagoni') t.add(M.mahagoni(), m.geo());
    else {
      const g = m.geo(), q = g.getAttribute('position'), e = new Float32Array(q.count * 3);
      for (let i = 0; i < q.count; i++) { e[3 * i] = L; e[3 * i + 1] = 1; }
      g.setAttribute('aRumpf', new THREE.BufferAttribute(e, 3));
      const mesh = new THREE.Mesh(g, rumpfMat); mesh.castShadow = true; group.add(mesh);
    }
  }

  if (o.heckruder) {
    // Ruderblatt am Spiegel entlang nach unten bis zur Kielsohle; dreht nicht mit (wie die übrigen Ruder unter Wasser)
    const e = st[st.length - 1], xk = hm.xClrGeom - 0.279 * h.lwl, yu = e.yb, n = new THREE.Shape();
    const xu = e.x + NEIGUNG * (e.f - yu);
    n.moveTo(e.x - 0.02, e.f + 0.12); n.lineTo(xu - 0.02, yu); n.lineTo(xk, -h.draft * 0.95); n.lineTo(xk - 0.1 * h.lwl, -h.draft * 0.95);
    n.quadraticCurveTo(xu - 0.42, -0.35, xu - 0.36, yu * 0.5); n.lineTo(e.x - 0.2, e.f + 0.12); n.closePath();
    const g = new THREE.ExtrudeGeometry(n, { depth: 0.045, bevelEnabled: false }); g.translate(0, 0, -0.0225);
    t.add(M.mahagoni(), g);
  }

  // ── Plicht und Deck ──
  const motor = !!boat.motor, eigen = !bild.nachbar;
  const badeheck = h.badeheck, LE = badeheck ? badeheck.von * L : L - Math.max(0, o.form?.spiegel ?? 0); // LE: hier endet das Deck
  const pa0 = (o.plicht?.[0] ?? 0.625) * L, pa1 = (o.plicht?.[1] ?? (o.mittelcockpit ? 0.81 : h.stern === 'spitzgatt' ? 0.86 : 0.88)) * L;
  let pw = 0.29 * h.beam;
  for (let a = pa0; a <= pa1; a += 0.2) pw = Math.min(pw, an(a).b - 0.38);
  const as = [...st.map((s) => s.a), ...(motor ? [] : [pa0, pa1]), ...(LE < L ? [LE] : [])].sort((a, b) => a - b).filter((a, i, l) => !i || a - l[i - 1] > 1e-4);
  {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], spalten = 13;
    for (const a of as) {
      const { b } = an(a), ib = Math.min(pw, b * 0.6);
      for (let k = 0; k < spalten; k++) {
        const q = k < 4 ? -b + ((b - ib) * k) / 4 : k > 8 ? ib + ((b - ib) * (k - 8)) / 4 : -ib + (2 * ib * (k - 4)) / 4;
        const z = q * 0.998;
        pos.push(X(a), deckY(a, z), z);
        uv.push(a, b - Math.abs(q)); // Stäbe folgen der Deckskante
      }
    }
    for (let i = 0; i < as.length - 1; i++) for (let k = 0; k < spalten - 1; k++) {
      if (as[i] >= LE - 1e-6) continue; // Stufen: siehe badeheckStufen
      if (!motor && k >= 4 && k < 8 && as[i] >= pa0 - 1e-6 && as[i + 1] <= pa1 + 1e-6) continue; // Plicht offen
      const a = i * spalten + k, b = a + 1, d = a + spalten, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (g.getAttribute('normal').getY(Math.floor(pos.length / 6)) < 0) { g.setIndex(idx.map((_, i) => idx[i - (i % 3) + [0, 2, 1][i % 3]])); g.computeVertexNormals(); }
    t.add(o.deck === 'teak' ? M.teakdeck() : M.hell(), g, true);
  }
  /** Leiste mit rechteckigem Querschnitt entlang der Deckskante; aus = über die Kante hinaus, w × hoch = Querschnitt */
  const kantenleiste = (m: THREE.Material, a0: number, a1: number, aus: number, y: number, w: number, hoch: number) => {
    for (const side of [-1, 1]) {
      const n = new Netz(), N = grob ? 14 : 56;
      const p = (i: number, k: number) => { const a = a0 + ((a1 - a0) * i) / N, { b, f } = an(a); return v(X(a), f + y + (k > 1 ? hoch : 0), side * Math.max(0, b + aus - (k === 1 || k === 2 ? w : 0))); };
      for (let i = 0; i < N; i++) {
        const innen = p(i, 0).add(p(i, 2)).add(p(i + 1, 0)).add(p(i + 1, 2)).multiplyScalar(0.25);
        for (let k = 0; k < 4; k++) n.quad(p(i, k), p(i + 1, k), p(i + 1, (k + 1) % 4), p(i, (k + 1) % 4), innen);
      }
      for (const i of [0, N]) n.quad(p(i, 0), p(i, 1), p(i, 2), p(i, 3), p(N / 2, 0));
      t.add(m, n.geo());
    }
  };
  kantenleiste(o.teakreling ? M.teak() : leiste, 0.02, LE * 0.995, 0.005, 0, 0.035, o.fussreling ?? 0.07);       // Fußreling
  if (o.band) kantenleiste(M.alu(), 0.4, LE * 0.995, 0.02, -0.36, 0.05, 0.035); // Sunbeam: Metallschiene über dem Farbband
  else if ((o.fussreling ?? 0) >= 0.1) kantenleiste(M.alu(), 0.06, LE * 0.995, 0.014, -0.03, 0.03, 0.03); // Avenir: genietete Schiene am Rumpf
  else if (o.scheuerleiste === undefined) kantenleiste(M.teak(), 0.06, LE * 0.995, 0.035, -0.11, 0.05, 0.05);  // Scheuerleiste: immer Teak
  if (o.deck === 'teak') {
    kantenleiste(M.teak(), 0.1, LE * 0.99, -0.03, 0.002, 0.1, 0.012);  // Leibholz
    const n = new Netz(), a1 = motor ? boat.motor!.cabinFromBow : 0.3 * L; // Fischung in der Mitte des Vordecks
    for (let i = 0; i < 12; i++) {
      const q = (j: number, s: number) => { const a = 0.15 + ((a1 - 0.15) * j) / 12, w = Math.min(0.07, an(a).b * 0.5); return v(X(a), deckY(a, 0) + 0.006, s * w); };
      n.quad(q(i, -1), q(i + 1, -1), q(i + 1, 1), q(i, 1), v(X(1), 0, 0));
    }
    t.add(M.teak(), n.geo());
  }

  if (motor) {
    const g = buildMotorSuperstructure(boat, { teak: M.teakdeck(), glas: M.glas(), weiss: M.weiss(), chrom: M.chrom() }, grob);
    g.traverse((q) => { const m = q as THREE.Mesh; if (m.isMesh && m.material === M.teakdeck()) uvMeter(m.geometry); });
    group.add(g);
  } else {
    plicht(); kajuete(); decksbeschlaege();
    if (o.mittelcockpit) { achterkajuete(); windschutzscheibe(); } else if (o.achterkajuete) achterkajuete();
    if (badeheck) badeheckStufen();
    if (eigen) ausruestung();
  }

  function plicht() {
    const { f } = an((pa0 + pa1) / 2), boden = f - 0.46, sitz = f - 0.13, bank = Math.min(0.42, pw * 0.46);
    const x0 = X(pa0), x1 = X(pa1), xm = (x0 + x1) / 2, l = x0 - x1;
    const wand = o.aufbau === 'mahagoni' ? M.mahagoni() : M.weiss(), holzsitz = o.deck === 'teak' || o.plichtTeak ? M.teakdeck() : M.weiss();
    t.kasten(holzsitz, l, 0.03, 2 * pw, xm, boden, 0);
    for (const s of [-1, 1]) {
      t.kasten(wand, l, sitz - boden - 0.03, 0.03, xm, (sitz + boden) / 2 - 0.015, s * (pw - bank));
      t.kasten(holzsitz, l, 0.035, bank + 0.03, xm, sitz, s * (pw - bank / 2));
      t.kasten(wand, l, f - sitz + 0.06, 0.02, xm, (f + sitz) / 2, s * (pw + 0.008));
      // Süll: zur Achterkante hin niedriger
      const n = new Netz(), ende = o.suellhoch ? (o.suellhoch * L - pa0) / (pa1 - pa0) : 1, kh = (0.3 + 0.02 * L) * (o.kajuete?.hoehe ?? 1) * 0.97, NS = o.suellhoch ? 24 : 10;
      const y = (q: number) => (o.band ? 0.4 : o.suellhoch ? Math.max(0.05, (kh - 0.1 * q / ende) * (1 - weich((q - ende * 0.86) / (ende * 0.16)))) : 0.24 - 0.1 * weich(q));
      for (let i = 0; i < NS; i++) {
        const p = (j: number, k: number) => { const q = j / NS, a = pa0 + (pa1 - pa0) * q; return v(X(a), an(a).f + (k > 1 ? y(q) : -0.03), s * (pw + 0.015 + (k === 1 || k === 2 ? 0.035 : 0) + (k > 1 ? 0.03 : 0))); };
        const innen = p(i, 0).add(p(i, 2)).add(p(i + 1, 0)).add(p(i + 1, 2)).multiplyScalar(0.25);
        for (let k = 0; k < 4; k++) n.quad(p(i, k), p(i + 1, k), p(i + 1, (k + 1) % 4), p(i, (k + 1) % 4), innen);
      }
      if (!o.suell) t.add(wand, n.geo());
      if (o.suellhoch) {
        // dunkles Fenster im Süll
        const m = new Netz(), p = (j: number, u: number) => { const q = ende * (0.24 + 0.05 * u) + (ende * 0.5 * j) / 10, a = pa0 + (pa1 - pa0) * q; return v(X(a), an(a).f + y(q) * u, s * (pw + 0.058 + 0.03 * u)); };
        for (let i = 0; i < 10; i++) m.quad(p(i, 0.3), p(i + 1, 0.3), p(i + 1, 0.72), p(i, 0.72), v(X(pa0), f, 0));
        t.add(M.glas(), m.geo());
      }
      if (o.band) {
        const m = new Netz(), p = (j: number, u: number) => { const a = pa0 + ((pa1 - pa0) * j) / 10; return v(X(a), an(a).f + 0.4 * u, s * (pw + 0.056 + 0.03 * u)); };
        for (let i = 0; i < 10; i++) m.quad(p(i, 0.25), p(i + 1, 0.25), p(i + 1, 0.8), p(i, 0.8), v(X(pa0), f, 0));
        t.add(M.farbe(o.band), m.geo());
      }
      // Schotwinschen
      for (const q of [0.22, 0.5].slice(0, L > 9 ? 2 : 1)) {
        const a = pa0 + (pa1 - pa0) * q, w = new THREE.CylinderGeometry(0.055, 0.075, 0.14, 14), fuss = new THREE.CylinderGeometry(0.095, 0.11, 0.22, 14);
        const z = s * (pw + (o.band ? 0.03 : 0.17)), yd = an(a).f + (o.band ? 0.24 : 0);
        fuss.translate(X(a), yd + 0.11, z); w.translate(X(a), yd + 0.29, z);
        t.add(wand, fuss); t.add(M.chrom(), w);
      }
    }
    t.kasten(wand, 0.035, f - boden + (o.suell ? 0 : 0.14), 2 * pw + 0.1, x1 - 0.015, (f + boden) / 2 + (o.suell ? 0 : 0.07), 0);
    if (o.suell) {
      // Süll in einem Zug um die Plicht, achtern als Bogen hinter der letzten Bank, darauf eine Teakleiste
      const r = 0.58, w = pw + 0.03, am = pa1 - 0.25, hoch = o.suell, weg: [number, number, number, number][] = [], K = grob ? 4 : 12; // a, z und Richtung nach außen
      for (let i = 0; i < 10; i++) weg.push([pa0 + ((am - pa0) * i) / 10, w, 0, 1]);
      for (let i = 0; i <= K; i++) { const q = (Math.PI / 2) * (i / K); weg.push([am + r * Math.sin(q), w - r + r * Math.cos(q), Math.sin(q), Math.cos(q)]); }
      for (const [a, z, da, dz] of weg.slice().reverse()) weg.push([a, -z, da, -dz]);
      const zug = (m: THREE.Material, innen: number, dick: number, u: (a: number) => number, o2: (a: number) => number, lehn: number) => {
        const n = new Netz(), p = (i: number, k: number) => { const [a, z, da, dz] = weg[i], aus = innen + (k === 1 || k === 2 ? dick : 0) + (k > 1 ? lehn : 0), y = an(a).f + (k > 1 ? o2(a) : u(a)); return v(X(a + da * aus), y, z + dz * aus); };
        for (let i = 0; i < weg.length - 1; i++) { const mitte = p(i, 0).add(p(i, 2)).add(p(i + 1, 0)).add(p(i + 1, 2)).multiplyScalar(0.25); for (let k = 0; k < 4; k++) n.quad(p(i, k), p(i + 1, k), p(i + 1, (k + 1) % 4), p(i, (k + 1) % 4), mitte); }
        t.add(m, n.geo());
      };
      const scheibenfuss = o.aufbau !== 'mahagoni' ? (0.3 + 0.02 * L) * (o.kajuete?.hoehe ?? 1) + (o.kajuete?.stufe ? 0.2 : 0) : 0; // Kunststoff: fällt von der Kajüthöhe nach achtern ab
      const oben = (a: number) => scheibenfuss ? THREE.MathUtils.lerp(scheibenfuss, hoch, weich((a - pa0) / (0.8 * (pa1 - pa0)))) : hoch - 0.06 * weich((a - pa0) / (pa1 - pa0));
      zug(wand, 0, 0.03, () => -0.03, oben, 0.03); if (o.aufbau === 'mahagoni') zug(M.teak(), 0.02, 0.05, oben, (a) => oben(a) + 0.02, 0);
      else if (o.streifen && o.mittelcockpit) zug(M.farbe(o.streifen), 0.05, 0.008, (a) => oben(a) * 0.5, (a) => oben(a) * 0.76, 0.008);
    }
    t.kasten(wand, 0.03, f - boden, 2 * pw, x0 + 0.01, (f + boden) / 2, 0);
    if (o.tisch) {
      // Plichttisch: Edelstahlgestell, zwei Platten hängen seitlich herunter
      const x = X(o.tisch * L), lt = 0.95, yt = boden + 0.7;
      t.kasten(M.mahagoni(), lt, 0.03, 0.17, x, yt, 0);
      for (const s of [-1, 1]) { t.kasten(M.mahagoni(), lt, 0.34, 0.022, x, yt - 0.18, s * 0.1); t.rohr(M.chrom(), [v(x + s * lt * 0.46, boden, 0), v(x + s * lt * 0.46, yt + 0.1, 0)], 0.018); }
      t.rohr(M.chrom(), [v(x - lt * 0.46, yt + 0.1, 0), v(x + lt * 0.46, yt + 0.1, 0)], 0.018);
    }
    // Besanmast bis auf den Plichtboden
    const bm = boat.rig.mizzen?.mastFromBow;
    if (bm && ['ketsch', 'yawl'].includes(boat.rig.rigType) && bm > pa0 && bm < pa1) t.rohr(M.alu(), [v(X(bm), boden, 0), v(X(bm), an(bm).f + 0.05, 0)], 0.065, 12);
  }

  function kajuete() {
    const kj = o.kajuete ?? {}, a0 = (kj.von ?? 0.29) * L, a1 = pa0, H = (0.3 + 0.02 * L) * (kj.hoehe ?? 1), N = 28, modern = h.stern === 'modern';
    const schraege = kj.schraege ?? (modern ? 1.5 : 0.55), as = kj.stufe ? kj.stufe * L : Infinity;
    /** Hülle: s = Seite, w = 0 unten … 1 oben */
    const p = (a: number, s: number, w: number, vor = 0) => {
      if (kj.rund) {
        const k = grenze((a - a0) / 0.6, 0, 1), breit = Math.min(0.29 * h.beam, an(a).b - 0.36) * (0.5 + 0.5 * Math.sqrt(1 - (1 - k) ** 2));
        return v(X(a) - 0.05 * w * (1 - k), an(a).f - 0.01 + H * (0.95 + 0.05 * weich((a - a0) / 1.2)) * w, s * (breit - 0.09 * w + vor));
      }
      const q = weich((a - a0) / schraege), hoch = H * (0.22 + 0.78 * q) + 0.2 * weich((a - as) / 0.3); // Stufe: 20 cm höher
      const breit = Math.min(0.29 * h.beam, an(a).b - 0.36) * (0.72 + 0.28 * Math.sqrt(grenze((a - a0) / 0.8, 0, 1)));
      return v(X(a), an(a).f - 0.01 + hoch * w, s * (breit - 0.09 * w + vor));
    };
    const aDach = a0 + schraege, stelle = (i: number) => (i <= 10 ? a0 + (schraege * i) / 10 : aDach + ((a1 - aDach) * (i - 10)) / (N - 10));
    const dach = new Netz(), seiten = new Netz(), innen = (a: number) => v(X(a), an(a).f - 0.2, 0);
    const obenY = (a: number, z: number) => { const r = p(a, 1, 1); return r.y + 0.07 * (1 - (z / r.z) ** 2); };
    const oben = (a: number, k: number) => { const z = p(a, 1, 1).z * (k / 3 - 1); return v(X(a), obenY(a, z), z); };
    for (let i = 0; i < N; i++) {
      const a = stelle(i), b = stelle(i + 1);
      for (const s of [-1, 1]) seiten.quad(p(a, s, 0), p(b, s, 0), p(b, s, 1), p(a, s, 1), innen((a + b) / 2));
      // die schräge Vorderseite gehört bei Holzaufbauten zur Kajütwand, nicht zum Dach
      for (let k = 0; k < 6; k++) ((o.aufbau === 'mahagoni' || o.mittelcockpit && o.dach === 'teak') && b <= aDach + 1e-6 ? seiten : dach).quad(oben(a, k), oben(b, k), oben(b, k + 1), oben(a, k + 1), innen((a + b) / 2));
    }
    for (const a of [a0, a1]) {
      const m = v(X((a0 + a1) / 2), an(a).f + 0.1, 0);
      seiten.quad(p(a, -1, 0), p(a, 1, 0), p(a, 1, 1), p(a, -1, 1), m);
      for (let k = 0; k < 6; k++) { const q = oben(a, k), r = oben(a, k + 1); seiten.quad(q, r, v(r.x, p(a, 1, 1).y, r.z), v(q.x, p(a, 1, 1).y, q.z), m); }
    }
    t.add(aufbau, seiten.geo());
    t.add(o.dach === 'teak' ? M.teakdeck() : M.weiss(), dach.geo());
    if (o.dach === 'teak') {
      // Mahagonirahmen um die Teakfläche, 12 mm über dem Dach
      const n = new Netz(), w = 0.085;
      const r = (a: number, z: number, hoch: number) => v(X(a), obenY(a, z) + hoch, z);
      const band = (a: number, b: number, za: [number, number], zb: [number, number]) => {
        const u = v(X((a + b) / 2), an(a).f, (za[0] + za[1]) / 2);
        n.quad(r(a, za[0], 0.012), r(b, zb[0], 0.012), r(b, zb[1], 0.012), r(a, za[1], 0.012), u);
        for (const k of [0, 1]) n.quad(r(a, za[k], -0.01), r(b, zb[k], -0.01), r(b, zb[k], 0.012), r(a, za[k], 0.012), u);
      };
      for (let i = 10; i < N; i++) for (const s of [-1, 1]) {
        const a = stelle(i), b = stelle(i + 1), za = p(a, 1, 1).z, zb = p(b, 1, 1).z;
        band(a, b, [s * (za - w), s * za], [s * (zb - w), s * zb]);
      }
      for (const a of [aDach, a1 - w]) for (let k = 0; k < 8; k++) {
        const z = (q: number, j: number) => (p(q, 1, 1).z - w) * (j / 4 - 1);
        band(a, a + w, [z(a, k), z(a, k + 1)], [z(a + w, k), z(a + w, k + 1)]);
      }
      t.add(o.aufbau === 'mahagoni' ? M.mahagoni() : o.mittelcockpit ? M.weiss() : M.teak(), n.geo());
    }
    // Fenster: einzelne mit Rahmen oder ein durchgehendes dunkles Band
    const feld = (m: THREE.Material, s: number, f0: number, f1: number, w0: number, w1: number, vor: number) => {
      const n = new Netz();
      for (let i = 0; i < 24; i++) { const a = f0 + ((f1 - f0) * i) / 24, b = f0 + ((f1 - f0) * (i + 1)) / 24; n.quad(p(a, s, w0, vor), p(b, s, w0, vor), p(b, s, w1, vor), p(a, s, w1, vor), innen((a + b) / 2)); }
      t.add(m, n.geo());
    };
    /** Fenster mit runden Ecken und Metallrahmen: Mitte m, Breite l, Höhe d; hohe haben eine schräge Vorderkante */
    const rundfenster = (s: number, m: number, l: number, d = 0.165) => {
      const HF = H + (m > as ? 0.2 : 0), schraeg = d > 0.25 ? 0.16 : 0;
      for (const [mat, b, hoch, ecke, vor] of [[M.chrom(), l + 0.05, d + 0.07, 0.07, 0.008], [M.glas(), l - 0.02, d, 0.045, 0.014]] as const) {
        const n = new Netz(), N = 20, w = (q: number) => { const e = Math.max(0, ecke - Math.min(q, 1 - q) * b); return (hoch / 2 - ecke + Math.sqrt(Math.max(0, ecke * ecke - e * e))) / HF; };
        const pf = (a: number, u: number, q: number) => p(a + schraeg * (1 - u) * (q - 0.55) * 2, s, q, vor);
        for (let i = 0; i < N; i++) { const u = (1 - Math.cos((Math.PI * i) / N)) / 2, u1 = (1 - Math.cos((Math.PI * (i + 1)) / N)) / 2, a = m + (u - 0.5) * b, c = m + (u1 - 0.5) * b; n.quad(pf(a, u, 0.55 - w(u)), pf(c, u1, 0.55 - w(u1)), pf(c, u1, 0.55 + w(u1)), pf(a, u, 0.55 + w(u)), innen((a + c) / 2)); }
        t.add(mat, n.geo());
      }
    };
    const fa = a0 + (modern ? 0.9 : 0.75), fl = a1 - 0.3 - fa;
    for (const s of [-1, 1]) {
      if (o.band) feld(M.farbe(o.band), s, a0 + 0.35, a1, 0.2, 0.86, 0.004);
      if (kj.fenster && o.fenster !== 'bullaugen') for (const [m, l, d] of kj.fenster) rundfenster(s, m * L, l, d);
      else if (o.fenster === 'bullaugen') {
        // runde Fenster mit Messingring, flach auf der leicht geneigten Wand
        const fest = kj.fenster, anzahl = fest?.length ?? Math.max(3, Math.round(fl / 0.75));
        for (let i = 0; i < anzahl; i++) {
          const a = fest ? fest[i][0] * L : fa + (fl * (i + 0.5)) / anzahl, m = p(a, s, 0.55, 0.006), e = 0.09 / H, r = fest ? 0.24 * H : Math.min(0.105, 0.3 * H), oval = fest ? fest[i][1] / (2 * r) : 1;
          const lage = (g: THREE.BufferGeometry) => { g.scale(oval, 1, 1); g.rotateX(-s * Math.atan(e)); g.translate(m.x, m.y, m.z); return g; };
          t.add(M.messing(), lage(new THREE.TorusGeometry(r, 0.018, 8, 24)));
          const g = new THREE.CylinderGeometry(r, r, 0.012, 24); g.rotateX(Math.PI / 2); t.add(M.glas(), lage(g));
        }
      } else if (o.fenster === 'rumpf') { /* sitzen in der Bordwand, siehe rumpffenster */ }
      else if (kj.stufe) {
        // vorn kleine Fenster, hinter der Stufe zwei große
        for (const [von, bis, w0, w1] of [[fa, as - 0.1, 0.36, 0.72], [as + 0.32, a1 - 0.12, 0.36, 0.8]]) for (let i = 0; i < 2; i++) {
          const l = (bis - von) / 2, m = von + l * (i + 0.5), breit = l * 0.74;
          feld(M.chrom(), s, m - breit / 2 - 0.025, m + breit / 2 + 0.025, w0 - 0.05, w1 + 0.05, 0.007);
          feld(M.glas(), s, m - breit / 2, m + breit / 2, w0, w1, 0.013);
        }
      } else if (o.fenster === 'band') feld(M.glas(), s, fa, a1 - 0.25, 0.36, 0.76, 0.016);
      else {
        const anzahl = L < 8 ? 2 : 3, breit = (fl / anzahl) * 0.72;
        for (let i = 0; i < anzahl; i++) {
          const m = fa + (fl * (i + 0.5)) / anzahl;
          feld(M.chrom(), s, m - breit / 2 - 0.025, m + breit / 2 + 0.025, 0.31, 0.79, 0.007);
          feld(M.glas(), s, m - breit / 2, m + breit / 2, 0.37, 0.73, 0.013);
        }
      }
      // Handlauf auf dem Dach
      const pts: V[] = [], ha = fa + 0.1, hb = a1 - 0.5, hz = (a: number) => s * (Math.abs(p(a, 1, 1).z) - 0.13);
      for (let i = 0; i <= 6; i++) { const a = ha + ((hb - ha) * i) / 6; pts.push(v(X(a), obenY(a, hz(a)) + 0.07, hz(a))); if (i % 2 === 0) t.rohr(o.leisten === 'alu' ? M.chrom() : M.teak(), [v(X(a), obenY(a, hz(a)) - 0.01, hz(a)), v(X(a), obenY(a, hz(a)) + 0.07, hz(a))], 0.014); }
      t.rohr(o.leisten === 'alu' ? M.chrom() : M.teak(), pts, 0.017);
    }
    // Luken: dunkler Rahmen auf einem Mahagonisockel; ein flacher Pilzlüfter aus Edelstahl
    for (const [q, l] of kj.luken ?? []) {
      const a = q * L, y = obenY(a, 0) - 0.02;
      t.kasten(o.aufbau === 'mahagoni' ? M.mahagoni() : M.weiss(), l + 0.12, 0.045, l + 0.12, X(a), y + 0.01, 0); t.kasten(M.dunkel(), l, 0.075, l, X(a), y + 0.06, 0); t.kasten(M.glas(), l - 0.08, 0.012, l - 0.08, X(a), y + 0.098, 0);
    }
    if (kj.luken && !grob) { const a = a0 + 1.45, z = 0.36, g = new THREE.SphereGeometry(0.11, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, 0.5, 1); g.translate(X(a), obenY(a, z), z); t.add(M.chrom(), g); }
    if (o.klassisch) {
      // Oberlicht: satteldachförmig aus Mahagoni, Glas mit Messingstäben; daneben zwei Lüfter
      const am = a0 + 0.36 * (a1 - a0), l = 0.95, w = 0.36, y = obenY(am, 0) + 0.02, xm = X(am);
      t.kasten(M.mahagoni(), l, 0.12, 2 * w, xm, y + 0.03, 0);
      for (const s of [-1, 1]) {
        const neig = 0.45, tief = w / Math.cos(neig), platte = (m: THREE.Material, dx: number, lx: number, wz: number, dick: number, hoch: number) => {
          const g = new THREE.BoxGeometry(lx, dick, wz); g.rotateX(s * neig); g.translate(xm + dx, y + 0.09 + (w / 2) * Math.tan(neig) + hoch, (s * w) / 2); t.add(m, g);
        };
        platte(M.mahagoni(), 0, l, tief, 0.03, 0);
        for (const d of [-0.23, 0.23]) platte(M.glas(), d, 0.36, tief * 0.68, 0.012, 0.018);
        for (let i = 0; i < 7; i++) platte(M.messing(), -0.39 + 0.13 * i, 0.012, tief * 0.78, 0.012, 0.034);
      }
      const al = a0 + 0.45;
      for (const s of [-1, 1]) {
        const z = s * 0.45, yl = obenY(al, z);
        t.rohr(M.messing(), [v(X(al), yl - 0.02, z), v(X(al), yl + 0.16, z), v(X(al) + 0.05, yl + 0.25, z), v(X(al) + 0.15, yl + 0.28, z)], 0.045, 10);
        const g = new THREE.CylinderGeometry(0.09, 0.05, 0.08, 16); g.rotateZ(-Math.PI / 2); g.translate(X(al) + 0.18, yl + 0.28, z); t.add(M.messing(), g);
      }
    }
    // Schiebeluk, Steckschott
    const luk = o.aufbau === 'mahagoni' ? M.mahagoni() : o.leisten === 'alu' ? M.glas() : M.teak(), ly = obenY(a1 - 0.4, 0);
    t.kasten(luk, 0.8, 0.06, 0.64, X(a1 - 0.38), ly + 0.035, 0);
    for (const s of [-1, 1]) t.kasten(o.leisten === 'alu' ? M.alu() : M.teak(), 1.35, 0.045, 0.04, X(a1 - 0.68), ly + 0.02, s * 0.35);
    t.kasten(o.leisten === 'alu' ? M.glas() : M.mahagoni(), 0.03, H * 0.92, 0.56, X(a1) - 0.02, an(a1).f + H * 0.5, 0);
  }

  /** niedriger Aufbau hinter der Plicht (Mittelcockpit), mit Luk */
  function achterkajuete() {
    const ak = o.achterkajuete, a0 = ak ? ak[0] * L : pa1 + (o.suell ? 0.36 : 0.02), a1 = ak ? ak[1] * L : badeheck ? LE - 0.75 : 0.945 * L, H = o.band ? 0.4 : ak ? 0.37 : 0.27, N = ak ? (grob ? 8 : 22) : 10, n = new Netz(), d = new Netz();
    // Auguste nach Fotos: Dach auf einer Höhe, achtern im Grundriss gerundet, Wand oben weich ins Dach gezogen; Höhe geschätzt
    const rund = 0.32, schicht = ak && !grob ? [0, 0.74, 0.85, 0.93, 0.98, 1] : [0, 1];
    const p = (a: number, s: number, w: number) => {
      if (!ak) return v(X(a), an(a).f - 0.01 + H * w * (1 - 0.35 * weich((a - a1 + 0.5) / 0.5)), s * (Math.min(0.31 * h.beam, an(a).b - 0.36) - 0.06 * w));
      const q = grenze((a - a1 + rund) / rund, 0, 1), ecke = 0.68 + 0.32 * Math.sqrt(1 - q * q), k = grenze((w - 0.74) / 0.26, 0, 1), zug = 0.05 * w + 0.08 * (1 - Math.sqrt(1 - k * k));
      return v(X(a) + (0.1 * w + 0.6 * zug) * q * q, an(a).f - 0.01 + (an(a0).f + H - an(a).f) * w, s * (Math.min(0.3 * h.beam, an(a).b - 0.38) * ecke - zug));
    };
    /** Spanten achtern dichter, damit die Rundung glatt wird */
    const teil = (i: number) => a0 + (a1 - a0) * (ak ? Math.sin((Math.PI / 2) * (i / N)) : i / N);
    const oben = (a: number, k: number) => { const r = p(a, 1, 1), q = k / 3 - 1; return v(r.x, r.y + (ak ? 0.085 : 0.05) * (1 - q * q), r.z * q); };
    for (let i = 0; i < N; i++) {
      const a = teil(i), b = teil(i + 1), innen = v(X((a + b) / 2), an(a).f - 0.2, 0);
      for (const s of [-1, 1]) for (let j = 1; j < schicht.length; j++) n.quad(p(a, s, schicht[j - 1]), p(b, s, schicht[j - 1]), p(b, s, schicht[j]), p(a, s, schicht[j]), innen);
      for (let k = 0; k < 6; k++) d.quad(oben(a, k), oben(b, k), oben(b, k + 1), oben(a, k + 1), innen);
    }
    const m = v(X((a0 + a1) / 2), an(a1).f + 0.1, 0);
    for (const a of [a0, a1]) { for (let j = 1; j < schicht.length; j++) n.quad(p(a, -1, schicht[j - 1]), p(a, 1, schicht[j - 1]), p(a, 1, schicht[j]), p(a, -1, schicht[j]), m); for (let k = 0; k < 6; k++) { const q = oben(a, k), r = oben(a, k + 1), y = p(a, 1, 1).y; n.quad(q, r, v(r.x, y, r.z), v(q.x, y, q.z), m); } }
    t.add(aufbau, ak ? n.geo(0.9) : n.geo()); t.add(ak || o.dach === 'teak' ? M.teakdeck() : M.weiss(), ak ? d.geo(0.9) : d.geo());
    if (ak) {
      // Mahagonirahmen um das Teakdach, je Seite ein Fenster, Schiebeluk nach vorn, Lüfter
      const r = new Netz(), dach = (a: number, z: number) => { const e = p(a, 1, 1), q = z / e.z; return v(e.x, e.y + 0.085 * (1 - q * q) + 0.008, z); };
      for (let i = 0; i < N; i++) for (const s of [-1, 1]) { const a = teil(i), b = teil(i + 1), za = p(a, 1, 1).z, zb = p(b, 1, 1).z; r.quad(dach(a, s * za), dach(b, s * zb), dach(b, s * (zb - 0.075)), dach(a, s * (za - 0.075)), v(X(a), an(a).f, 0)); }
      for (const [a, b] of [[a0, a0 + 0.07], [a1 - 0.09, a1]]) for (let k = 0; k < 8; k++) { const z = (q: number, j: number) => p(q, 1, 1).z * (j / 4 - 1); r.quad(dach(a, z(a, k)), dach(b, z(b, k)), dach(b, z(b, k + 1)), dach(a, z(a, k + 1)), v(X(a), an(a).f, 0)); }
      t.add(M.mahagoni(), r.geo());
      const m = (a0 + a1 - rund) / 2, l = 0.42, mitte = 0.57; // ganz auf dem geraden Seitenstück, vor der Rundung und unter der Dachkante
      for (const s of [-1, 1]) for (const [mat, b, hoch, vor] of [[M.chrom(), l + 0.05, 0.19, 0.008], [M.glas(), l - 0.02, 0.125, 0.014]] as const) {
        const g = new Netz(), e = 0.05, J = 14;
        const w = (q: number) => { const d = Math.max(0, e - Math.min(q, 1 - q) * b); return (hoch / 2 - e + Math.sqrt(Math.max(0, e * e - d * d))) / H; };
        for (let i = 0; i < J; i++) { const u = (1 - Math.cos((Math.PI * i) / J)) / 2, u1 = (1 - Math.cos((Math.PI * (i + 1)) / J)) / 2, a = m + (u - 0.5) * b, c = m + (u1 - 0.5) * b, P = (x: number, y: number) => p(x, s, y).add(v(0, 0, s * vor)); g.quad(P(a, mitte - w(u)), P(c, mitte - w(u1)), P(c, mitte + w(u1)), P(a, mitte + w(u)), v(X(a), an(a).f, 0)); }
        t.add(mat, g.geo());
      }
      const y = oben(a0 + 0.36, 3).y;
      t.kasten(M.mahagoni(), 0.7, 0.055, 0.66, X(a0 + 0.35), y + 0.025, 0); t.kasten(M.teakdeck(), 0.58, 0.012, 0.54, X(a0 + 0.35), y + 0.056, 0);
      if (!grob) { const g = new THREE.SphereGeometry(0.09, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, 0.5, 1); g.translate(X(a1 - 0.3), oben(a1 - 0.3, 4).y, 0.3); t.add(M.chrom(), g); }
      return;
    }
    if (o.band) {
      // Farbband mit einem Fenster je Seite und zwei nach achtern
      const vor = (q: V, z: number) => v(q.x, q.y, q.z + z), feld = (m: THREE.Material, s: number, f0: number, f1: number, w0: number, w1: number, e: number) => {
        const g = new Netz();
        for (let i = 0; i < 8; i++) { const a = f0 + ((f1 - f0) * i) / 8, b = f0 + ((f1 - f0) * (i + 1)) / 8; g.quad(vor(p(a, s, w0), s * e), vor(p(b, s, w0), s * e), vor(p(b, s, w1), s * e), vor(p(a, s, w1), s * e), v(X(a), an(a).f, 0)); }
        t.add(m, g.geo());
      };
      const am = (a0 + a1) / 2;
      for (const s of [-1, 1]) {
        feld(M.farbe(o.band), s, a0, a1 - 0.02, 0.2, 0.86, 0.006);
        feld(M.chrom(), s, am - 0.29, am + 0.29, 0.28, 0.78, 0.01); feld(M.glas(), s, am - 0.25, am + 0.25, 0.34, 0.72, 0.015);
        const e = p(a1, 1, 0.5); t.kasten(M.farbe(o.band), 0.012, 0.17, e.z * 0.86, e.x - 0.004, e.y, s * e.z * 0.48); t.kasten(M.glas(), 0.012, 0.11, e.z * 0.6, e.x - 0.012, e.y, s * e.z * 0.48);
      }
    }
    const al = (a0 + a1) / 2, yl = oben(al, 3).y;
    t.kasten(M.weiss(), 0.52, 0.07, 0.52, X(al), yl + 0.03, 0); t.kasten(M.glas(), 0.42, 0.012, 0.42, X(al), yl + 0.07, 0);
  }

  /** feste Scheibe vor der Plicht: drei Felder vorn, je eins an der Seite, das zum Süll ausläuft */
  function windschutzscheibe() {
    const H = (0.3 + 0.02 * L) * (o.kajuete?.hoehe ?? 1), bu = Math.min(0.29 * h.beam, an(pa0).b - 0.36), fu = an(pa0).f + H, au = pa0 - 0.6, ao = pa0 - 0.2, ho = 0.46;
    const u = (q: number) => v(X(au + 0.12 * q * q), fu + 0.05 * (1 - q * q), q * (bu - 0.06)), ob = (q: number) => v(X(ao + 0.1 * q * q), fu + ho + 0.03 * (1 - q * q), q * (bu - 0.2));
    const n = new Netz(), scheibe = (a: V, b: V, c: V, d: V) => { const m = a.clone().add(c).multiplyScalar(0.5); for (const y of [-3, 3]) for (const x of [-3]) n.quad(a, b, c, d, v(m.x + x * Math.sign(y), m.y - y, 0)); };
    const Q = [-1, -0.36, 0.36, 1];
    for (let i = 0; i < 3; i++) scheibe(u(Q[i]), u(Q[i + 1]), ob(Q[i + 1]), ob(Q[i]));
    for (const q of Q) t.rohr(M.alu(), [u(q), ob(q)], 0.018);
    t.rohr(M.alu(), Q.map(u), 0.02); t.rohr(M.alu(), Q.map(ob), 0.02);
    for (const s of [-1, 1]) {
      const e = v(X(pa0 + 0.95), an(pa0 + 0.95).f + 0.26, s * (pw + 0.05)), k = v(X(pa0), fu, s * (bu - 0.07));
      scheibe(u(s), k, e, ob(s));
      t.rohr(M.alu(), [ob(s), e], 0.018); t.rohr(M.alu(), [u(s), k, e], 0.018);
    }
    t.add(o.fenster === 'rumpf' ? M.scheibe() : M.glas(), n.geo());
  }

  /** Badeheck: Wangen, die mit der Bordwand abfallen, dazwischen zwei Stufen und die Plattform (nach Fotos einer Sunbeam 40) */
  function badeheckStufen() {
    const bh = badeheck!, N = 24, w = 0.13, yd = an(LE).f, lang = L - LE, wange = new Netz(), boden = new Netz(), stirn = new Netz();
    const stufen: [number, number, number][] = [[0, 0.3, yd - 0.42], [0.3, 0.52, (yd - 0.42 + bh.hoehe) / 2 + 0.02], [0.52, 1, bh.hoehe + 0.01]];
    const innen = (a: number) => Math.max(0.1, an(a).b - w), hoch = (a: number, y: number) => Math.min(y, an(a).f - 0.005);
    for (const [von, bis, y] of stufen) for (let i = 0; i < N / 3; i++) {
      const a = LE + lang * (von + ((bis - von) * i) / (N / 3)), b = LE + lang * (von + ((bis - von) * (i + 1)) / (N / 3)), m = v(X(a), y - 1, 0);
      boden.quad(v(X(a), hoch(a, y), -innen(a)), v(X(b), hoch(b, y), -innen(b)), v(X(b), hoch(b, y), innen(b)), v(X(a), hoch(a, y), innen(a)), m);
      for (const s of [-1, 1]) {
        const p = (c: number, k: number) => (k === 0 ? v(X(c), an(c).f, s * an(c).b) : k === 1 ? v(X(c), an(c).f + 0.02, s * (an(c).b - w * 0.4)) : k === 2 ? v(X(c), an(c).f, s * innen(c)) : v(X(c), hoch(c, y) - 0.01, s * innen(c)));
        const kern = v(X(a), an(a).f - 0.4, s * (an(a).b - w / 2));
        for (let k = 0; k < 3; k++) wange.quad(p(a, k), p(b, k), p(b, k + 1), p(a, k + 1), kern);
      }
    }
    // senkrechte Flächen zwischen Deck, Stufen und Plattform
    for (const [i, [von, , y]] of stufen.entries()) {
      const a = LE + lang * von, o1 = i ? stufen[i - 1][2] : yd + 0.02, z = innen(a);
      stirn.quad(v(X(a), y, -z), v(X(a), y, z), v(X(a), o1, z), v(X(a), o1, -z), v(X(a) + 1, y, 0));
    }
    t.add(M.weiss(), wange.geo(0.9)); t.add(M.weiss(), stirn.geo()); t.add(o.deck === 'teak' ? M.teakdeck() : M.hell(), boden.geo());
    // Badeleiter, hochgeklappt auf der Plattform
    const al = LE + lang * 0.55, y0 = bh.hoehe + 0.03, oben = v(X(al) - 0.05, y0 + 0.62, 0), unten = v(X(al + 0.5), y0, 0);
    for (const s of [-1, 1]) t.rohr(M.chrom(), [v(unten.x, unten.y, s * 0.17), v(oben.x, oben.y, s * 0.17)], 0.014);
    for (let i = 1; i < 4; i++) { const q = unten.clone().lerp(oben, i / 3.4); t.rohr(M.chrom(), [v(q.x, q.y, -0.17), v(q.x, q.y, 0.17)], 0.012); }
  }

  /** Name an der Bordwand im Farbband, der Rumpfhaut nachgeformt */
  function seitenName(name: string) {
    const lage = o.streifenLage ?? [0.13, 0.2], ray = new THREE.Raycaster(), NX = 14, NY = 3, l = 1.5, hoch = (lage[1] - lage[0]) * 1.05, am = 0.8 * L;
    rumpf.updateMatrixWorld(true);
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(l, hoch, NX, NY), p = g.getAttribute('position'), y0 = an(am).f - (lage[0] + lage[1]) / 2;
      for (let i = 0; i < p.count; i++) {
        const x = X(am) + s * p.getX(i), y = y0 + p.getY(i);
        ray.set(v(x, y, s * h.beam), v(0, 0, -s));
        const r = ray.intersectObject(rumpf, false)[0]; p.setXYZ(i, x, y, r ? r.point.z + s * 0.006 : s * an(am).b);
      }
      g.computeVertexNormals();
      const schild: Schild = { seite: true, farbe: '#f4f4f0' }, m = new THREE.Mesh(g, schildStoff([name, ''], schild)); m.userData.schild = schild;
      group.add(m);
    }
  }

  /** Was nur das eigene Boot trägt: Ankerwinsch, Klampen, Rettungskragen, Sprayhood, Bimini, Solarmodule. Lage und Maße sind Richtwerte. */
  function ausruestung() {
    // Ankerwinsch und Anker in der Bugrolle
    if (L > 8.5) {
      const a = 0.085 * L, y = deckY(a, 0), g = new THREE.CylinderGeometry(0.075, 0.095, 0.16, 16), k = new THREE.CylinderGeometry(0.06, 0.06, 0.1, 16);
      g.translate(X(a), y + 0.08, 0); k.rotateX(Math.PI / 2); k.translate(X(a), y + 0.13, 0.11); t.add(M.weiss(), g); t.add(M.chrom(), k);
      t.rohr(M.alu(), [v(X(a) + 0.08, y + 0.05, 0), v(X(0.12), an(0.12).f + 0.1, 0)], 0.014, 5);
      const yb = an(0).f + 0.07;
      t.rohr(M.alu(), [v(X(0.35), yb + 0.03, 0), v(X(-0.16), yb - 0.02, 0)], 0.02);
      for (const s of [-1, 1]) { const n = new Netz(); n.quad(v(X(-0.16), yb - 0.02, 0), v(X(-0.02), yb - 0.1, s * 0.13), v(X(0.16), yb - 0.3, s * 0.03), v(X(0.02), yb - 0.2, 0), v(X(0.2), yb, 0)); n.quad(v(X(-0.16), yb - 0.02, 0), v(X(-0.02), yb - 0.1, s * 0.13), v(X(0.16), yb - 0.3, s * 0.03), v(X(0.02), yb - 0.2, 0), v(X(-0.4), yb - 0.4, 0)); t.add(M.alu(), n.geo()); }
    }
    // Klampen, dieselbe Lage wie in crew.ts
    for (const s of [-1, 1]) for (const a of [1.1, L / 2, (badeheck ? LE : L) - 0.6]) {
      const { b, f } = an(a), z = s * (b - 0.1), y = f + 0.075;
      for (const d of [-0.05, 0.05]) t.rohr(M.chrom(), [v(X(a) + d, f, z), v(X(a) + d, y, z)], 0.014);
      t.rohr(M.chrom(), [v(X(a) - 0.14, y + 0.012, z), v(X(a) - 0.05, y, z), v(X(a) + 0.05, y, z), v(X(a) + 0.14, y + 0.012, z)], 0.014);
    }
    if (o.heckleiter) {
      // hochgeklappte Badeleiter an Backbord
      const x = X(L) - 0.04, y = an(L).f, z0 = -0.12, zl = [z0, z0 - 0.38];
      for (const z of zl) t.rohr(M.chrom(), [v(x, y - 0.02, z), v(x, y + 0.72, z)], 0.014);
      for (let i = 0; i < 4; i++) t.kasten(M.alu(), 0.05, 0.022, 0.36, x, y + 0.1 + i * 0.19, z0 - 0.19);
    }
    if (o.hecktasche) {
      const g = new THREE.CapsuleGeometry(0.12, 0.34, 4, 12); g.scale(0.75, 1, 1.1); g.translate(X(L - 0.22), an(L - 0.22).f + 0.42, an(L - 0.22).b * 0.72); t.add(M.tuch('#eceae2'), g);
    }
    if (o.reling && L > 8.5 && !o.hecktasche) {
      // Rettungskragen am Heckkorb
      const a = LE - 0.55, g = new THREE.TorusGeometry(0.17, 0.05, 8, 18, Math.PI * 1.5); g.rotateZ(-Math.PI * 0.25); g.translate(X(a), an(a).f + 0.38, -(an(a).b + 0.03)); t.add(M.gelb(), g);
    }
    // aufgeschossene Leine am Mastfuß
    const am = boat.rig.mastFromBow + 0.3;
    if (!motor && am < pa0) for (let i = 0; i < 3; i++) { const g = new THREE.TorusGeometry(0.13 - 0.02 * i, 0.012, 6, 20); g.scale(1, 1.4, 1); g.rotateY(Math.PI / 2); g.translate(X(am) - 0.02 * i, deckY(am, 0) + 0.85, 0.08); t.add(M.leine(), g); }
    if (o.sprayhood) sprayhood(o.sprayhood);
    if (o.bimini) {
      // umgelegt: zwei Bügel über der Plicht, das Tuch aufgerollt am vorderen
      const a = pa1 - 0.35, y = an(a).f + (o.band ? 0.4 : 0.2), z = pw + 0.1, bogen = (da: number, hoch: number) => [v(X(a), y, -z), v(X(a - da * 0.8), y + hoch * 0.8, -z), v(X(a - da), y + hoch, -z * 0.72), v(X(a - da), y + hoch + 0.05, 0), v(X(a - da), y + hoch, z * 0.72), v(X(a - da * 0.8), y + hoch * 0.8, z), v(X(a), y, z)];
      t.rohr(M.chrom(), bogen(-0.25, 1.5), 0.014); t.rohr(M.chrom(), bogen(-0.12, 1.52), 0.014);
      const b = bogen(-0.2, 1.52); t.rohr(M.tuch(o.bimini), b.slice(1, 6), 0.06, 8);
    }
    if (o.solar) for (const s of [-1, 1]) {
      const a = (pa1 + pa0) / 2 + 0.75, { b, f } = an(a), g = new THREE.BoxGeometry(1.5, 0.66, 0.03), r = new THREE.BoxGeometry(1.54, 0.7, 0.022);
      for (const [q, m] of [[r, M.alu()], [g, M.solar()]] as const) { q.rotateX(-s * 0.12); q.translate(X(a), f + 0.32, s * (b + 0.01)); t.add(m, q); }
    }
  }

  /** Sprayhood über dem Niedergang: Tuch über zwei Bügel, vorn Klarsichtfenster (Maße als Faustregel) */
  function sprayhood(farbe: string) {
    const kh = (0.3 + 0.02 * L) * (o.kajuete?.hoehe ?? 1) + (o.kajuete?.stufe ? 0.2 : 0), scheibe = !!o.mittelcockpit;
    const av = pa0 - (scheibe ? 0.22 : 0.85), ah = pa0 + (scheibe ? 0.75 : 0.4), breit = Math.min(0.29 * h.beam, an(pa0).b - 0.36) - (scheibe ? 0.16 : 0.03);
    const fuss = (a: number) => an(a).f + (a <= pa0 ? kh + (scheibe ? 0.44 : 0) : THREE.MathUtils.lerp(kh + (scheibe ? 0.44 : 0), o.band ? 0.42 : 0.24, weich((a - pa0) / (ah - pa0))));
    const gipfel = an(pa0).f + kh + (scheibe ? 0.74 : 0.62), NU = 14, NV = 20;
    const p = (i: number, k: number) => {
      const u = i / NU, a = av + (ah - av) * u, w = (k / NV) * Math.PI, y0 = fuss(a), hoch = (gipfel - y0) * (u < 0.5 ? Math.sin((Math.PI / 2) * (u / 0.5)) ** 0.8 : 1);
      const c = Math.cos(w), z = Math.sign(c) * Math.abs(c) ** 0.55 * (breit + 0.06 * u), si = Math.sin(w) ** 0.6;
      return v(X(a), y0 + 0.02 + Math.max(0.01, hoch) * si, z);
    };
    const tuch = new Netz(), folie = new Netz();
    for (let i = 0; i < NU; i++) for (let k = 0; k < NV; k++) {
      const klar = i >= 1 && i < 4 && [[4, 7], [8, 12], [13, 16]].some(([x, y]) => k >= x && k < y);
      (klar ? folie : tuch).quad(p(i, k), p(i + 1, k), p(i + 1, k + 1), p(i, k + 1), v(X((av + ah) / 2), fuss(pa0), 0));
    }
    t.add(M.tuch(farbe), tuch.geo(0.9)); t.add(M.folie(), folie.geo(0.9));
    for (const i of [NU / 2, NU]) { const pts: V[] = []; for (let k = 0; k <= NV; k += 2) pts.push(p(i, k)); t.rohr(M.chrom(), pts, 0.013); }
  }

  function decksbeschlaege() {
    // Vorluk
    const av = 0.2 * L, y = deckY(av, 0), s = L < 8 ? 0.4 : 0.52;
    if (an(av).b > 0.45 && !o.kajuete?.luken) { t.kasten(o.aufbau === 'mahagoni' ? M.mahagoni() : M.weiss(), s, 0.09, s, X(av), y + 0.04, 0); t.kasten(M.glas(), s - 0.12, 0.012, s - 0.12, X(av), y + 0.09, 0); }
    // Bugbeschlag
    t.kasten(M.chrom(), 0.34, 0.03, 0.09, X(0.1), an(0.1).f + 0.075, 0);
  }

  if (o.scheuerleiste) {
    // Hallberg-Rassy: Leiste auf der Bordwand unter dem Farbband, vorn läuft sie aus
    const ray = new THREE.Raycaster(); rumpf.updateMatrixWorld(true);
    for (const s of [-1, 1]) {
      const pts: V[] = [];
      for (let i = 0; i <= (grob ? 10 : 28); i++) { const a = L * (0.16 + (0.825 * i) / (grob ? 10 : 28)); ray.set(v(X(a), an(a).f - o.scheuerleiste, s * h.beam), v(0, 0, -s)); const r = ray.intersectObject(rumpf, false)[0]; if (r) pts.push(r.point.clone()); }
      if (pts.length > 2) t.rohr(M.hell(), pts, 0.026, 8);
    }
  }

  if (o.fenster === 'rumpf' || o.rumpffenster) {
    // vier Fenster in der Bordwand (Lage nach dem Segelriss der HR 352), auf die Rumpfhaut gesetzt
    const ray = new THREE.Raycaster(); rumpf.updateMatrixWorld(true);
    for (const q of o.rumpffenster ?? [0.335, 0.475, 0.62, 0.825]) for (const s of [-1, 1]) {
      const [lage, fl, fh] = typeof q === 'number' ? [q, 0.34, 0.11] : q, a = lage * L; ray.set(v(X(a), an(a).f - (o.streifenLage && o.band ? (o.streifenLage[0] + o.streifenLage[1]) / 2 : 0.3), s * h.beam), v(0, 0, -s));
      const r = ray.intersectObject(rumpf, false)[0]; if (!r?.face) continue;
      const n = r.face.normal.clone(); if (n.z * s < 0) n.negate();
      for (const [m, l, hoch, vor] of [[typeof q === 'number' ? M.chrom() : M.dunkel(), fl + 0.06, fh + 0.06, 0.004], [M.glas(), fl, fh, 0.009]] as const) {
        const g = new THREE.BoxGeometry(l, hoch, 0.012); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0, 0, s), n)); g.translate(r.point.x + n.x * vor, r.point.y + n.y * vor, r.point.z + n.z * vor);
        t.add(m, g);
      }
    }
  }

  if (o.reling) {
    const rz = (a: number) => an(a).b - 0.06, hoch = 0.6, av = 1.1, ah = LE - 0.9, m = o.klassisch ? M.messing() : M.chrom();
    for (const s of [-1, 1]) {
      const p = (a: number, y: number) => v(X(a), an(a).f + y, s * rz(a));
      const n = Math.max(3, Math.round((ah - av) / 1.9)), stuetzen: number[] = [];
      for (let i = 0; i <= n; i++) stuetzen.push(av + ((ah - av) * i) / n);
      for (const a of stuetzen) t.rohr(m, [p(a, 0), p(a, hoch)], 0.013);
      for (const y of bild.nachbar ? [hoch - 0.01] : [hoch - 0.01, hoch * 0.52]) for (let i = 0; i < n; i++) t.rohr(m, [p(stuetzen[i], y), p(stuetzen[i + 1], y)], 0.006, 4);
      t.rohr(m, [p(0.45, 0.02), p(0.45, hoch + 0.02)], 0.013);
      t.rohr(m, [p(ah, 0), p(ah, hoch)], 0.013);
    }
    // Bug- und Heckkorb
    const b = (a: number, s: number, y: number) => v(X(a), an(a).f + y, s * rz(a));
    t.rohr(m, [b(av, -1, hoch), b(0.45, -1, hoch + 0.02), v(X(-0.05), an(0).f + hoch + 0.05, 0), b(0.45, 1, hoch + 0.02), b(av, 1, hoch)], 0.015);
    if (h.stern !== 'spitzgatt') for (const s of [-1, 1]) t.rohr(m, [b(ah, s, hoch), b(LE - 0.12, s, hoch + 0.02), v(X(LE - 0.06), an(LE).f + hoch + 0.02, s * Math.max(0.2, an(LE).b * 0.45))], 0.015), t.rohr(m, [v(X(LE - 0.06), an(LE).f, s * Math.max(0.2, an(LE).b * 0.45)), v(X(LE - 0.06), an(LE).f + hoch + 0.02, s * Math.max(0.2, an(LE).b * 0.45))], 0.013);
  }

  if (bild.name && badeheck) seitenName(bild.name[0]);
  else if (bild.name && h.stern !== 'spitzgatt') {
    // Spiegel liegt bei a = L; Schrift knapp dahinter, mittig zwischen Wasserpass und Deck
    const e = st[st.length - 1], hoehe = Math.max(0.12, e.f - 0.25), breit = Math.min(1.9, e.b * 1.25);
    const auguste = bild.name[0] === AUGUSTE[0];
    const hell = new THREE.Color(h.hullColor).getHSL({ h: 0, s: 0, l: 0 }).l < 0.45 || o.spiegel === 'mahagoni' || o.rumpf === 'klinker';
    const schild: Schild = { seite: false, farbe: hell ? '#f0dc9c' : '#1a2a48' };
    const plat = new THREE.Mesh(new THREE.PlaneGeometry(breit * (auguste ? 0.86 : 1), auguste ? breit * 0.43 : Math.min(hoehe, breit / 4)), schildStoff(bild.name, schild));
    plat.userData.schild = schild;
    plat.rotation.y = -Math.PI / 2;
    // geneigter Spiegel: Schrift mitneigen und etwas weiter nach achtern
    if (o.heckruder) plat.rotation.z = 0;
    plat.position.set(X(L) - 0.025, 0.25 + hoehe * 0.55, 0);
    const sp = o.form?.spiegel;
    if (sp) {
      const ku = sp < 0 ? stelle(st, L, L + sp).yb : e.yb, ko = an(LE).f, q = (plat.position.y - ku) / (ko - ku);
      plat.position.x = X(L) + (sp > 0 ? sp * q : -sp * (1 - q)) - 0.03; plat.rotation.set(0, 0, 0);
      plat.rotation.order = 'ZYX'; plat.rotation.y = -Math.PI / 2; plat.rotation.z = -Math.atan2(sp, ko - ku);
    }
    group.add(plat);
  }

  // Fender: main.ts blendet sie beim Segeln aus
  const fender = new Teile(), fg = new THREE.Group();
  fg.name = 'fender';
  if (!bild.nachbar) for (const s of [-1, 1]) for (const q of [0.36, 0.52, 0.7]) {
    const a = q * L, { b, f } = an(a), r = 0.085 + 0.003 * L, l = 0.35 + 0.02 * L, z = s * (b + r * 0.6), g = new THREE.CapsuleGeometry(r, l, 5, 12), y = 0.22 + l / 2;
    g.translate(X(a), y, z);
    fender.add(M.fender(), g);
    // dunkelblaue Köpfe mit Öse wie bei den üblichen Langfendern
    if (eigen && !o.heckleiter) for (const e of [-1, 1]) { const k = new THREE.SphereGeometry(r * 0.72, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2); if (e < 0) k.rotateX(Math.PI); k.translate(X(a), y + e * (l / 2 + r * 0.42), z); fender.add(M.farbe('#16264d'), k); }
    fender.rohr(M.dunkel(), [v(X(a), y + l / 2 + r, z), v(X(a), f + 0.07, s * (b - 0.01))], 0.008, 4);
  }
  fender.fertig(fg);
  group.add(fg);

  t.fertig(group);
  group.add(buildAppendages(boat, hm));
  if (h.bowThruster) group.add(bowThruster(boat, rumpf));
  return group;
}
