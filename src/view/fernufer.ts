import * as THREE from 'three';
import { baueBildbaeume, type Bildbaum } from './baumbild';
import { OHNE_VERDECKUNG } from './berge';
import type { Seehafen } from '../hafen/harbor';
import { imSeehafen, seehafenGeometrie, seehafenStoff } from './seehafen';

// Das Ufer jenseits des Hafenausschnitts bis 7 km: Höhen aus Copernicus GLO-30, Wald, Felder und Orte aus ESA WorldCover (scripts/import-harbors.ts,
// `fern`), nur die Felder, die man vom Wasser aus sieht. Farbe der Äcker, einzelne Bäume und Häuser sind erfunden. Nur fürs Bild.

export interface Fernufer { x0: number; y0: number; cell: number; n: number; /** Höhe in halben Metern, niederes Byte */ z: string; /** höheres Byte, nur in den Bergen */ h?: string; /** 0 verdeckt, 1 Wasser, 2 Feld, 3 Wald, 4 Ort */ a: string }

const zufall = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
/** Dunst je Meter: Der Nebel des Hafens verschluckte alles hinter 2 km; an klaren Tagen sieht man das andere Ufer der Förde (geschätzt) */
const DUNST = 1 / 9000;
/** Höhe eines Felds in m */
const hoehenVon = (f: Fernufer) => { const z = atob(f.z), h = f.h ? atob(f.h) : null; return (k: number) => (z.charCodeAt(k) + (h ? h.charCodeAt(k) * 256 : 0)) / 2; };
/** Bis hierhin (m um den Hafen) stehen einzelne Bäume, dahinter eine breite Tafel je Baumgruppe */
const NAH = 2300;

/** Helligkeit des fernen Ufers, nachts fast schwarz (nachtlichter.ts) */
export const fernDunkel = { value: 1 };
/** Farbe der fernen See, die nichts spiegelt: am Abend wie der Himmel darüber (nachtlichter.ts) */
export const FERNSEE = new THREE.Color('#7f9fae');
/** Stellen in Ortschaften am fernen Ufer [x, y, Höhe], gleichmäßig über alle verteilt */
export function fernOrte(f: Fernufer, hoechstens: number): [number, number, number][] {
  const zs = hoehenVon(f), as = atob(f.a), alle: number[] = []; for (let k = 0; k < as.length; k++) if (as.charCodeAt(k) === 4) alle.push(k);
  const jede = Math.max(1, alle.length / hoechstens), out: [number, number, number][] = [];
  for (let q = 0; q < alle.length; q += jede) { const k = alle[Math.floor(q)]; out.push([f.x0 + (k % f.n) * f.cell, f.y0 + Math.floor(k / f.n) * f.cell, zs(k)]); }
  return out;
}

/** eigener Dunst statt Nebel, und Tiefe jenseits der hinteren Bildebene zusammengestaucht: Die Kamera sieht sonst nur 2 km weit */
function fern(stoff: THREE.Material, nebel: { value: THREE.Color }) {
  const vorher = stoff.onBeforeCompile?.bind(stoff), key = stoff.customProgramCacheKey();
  stoff.onBeforeCompile = (s, r) => {
    vorher?.(s, r);
    s.uniforms.uNebel = nebel; s.uniforms.uDunkel = fernDunkel;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWeit;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWeit = length(mvPosition.xyz); if (vWeit > 1500.0) gl_Position.z = gl_Position.w * (0.99997 + 0.0000297 * min(1.0, (vWeit - 1500.0) / 9500.0));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uNebel; uniform float uDunkel; varying float vWeit;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\ngl_FragColor.rgb = mix(uNebel, gl_FragColor.rgb * uDunkel, exp(-vWeit * ${DUNST.toFixed(7)}));`);
  };
  stoff.customProgramCacheKey = () => `${key}-fern`;
  (stoff as THREE.MeshLambertMaterial).fog = false;
}

/** karst: Adria mit Macchia, Kalkfels und hellen Steinhäusern statt Feldern und Backstein */
export function baueFernufer(f: Fernufer, karst = false, seehafen?: Seehafen): THREE.Group {
  const gruppe = new THREE.Group(), n = f.n, zs = hoehenVon(f), as = atob(f.a), art = (k: number) => as.charCodeAt(k), nebel = { value: new THREE.Color('#cfd8dc') };
  gruppe.name = 'fernufer';
  const ort = (k: number): [number, number] => [f.x0 + (k % n) * f.cell, f.y0 + Math.floor(k / n) * f.cell];
  // Das Höhenmodell misst die Containerstapel mit; von nahem lägen sonst Hügel auf dem Terminal
  const hoehe = (k: number) => (art(k) < 2 ? -2.5 : seehafen?.nah && imSeehafen(seehafen, ...ort(k)) ? 1 : zs(k));
  // Gelände: ein Punkt je Feld; wo Wasser ist, liegt er darunter, so läuft das Ufer schräg hinein
  const pos: number[] = [], farbe: number[] = [], idx: number[] = [], nr = new Map<number, number>(), c = new THREE.Color();
  const punkt = (k: number) => {
    let i = nr.get(k); if (i !== undefined) return i;
    i = pos.length / 3; nr.set(k, i);
    const [x, y] = ort(k), a = art(k), t = zufall(x, y);
    pos.push(x, glatt(k), -y);
    if (a < 2) c.set(karst ? '#cfc8b6' : '#c9bd98'); // Strand, an der Adria heller Kalk
    else if (karst) { const q = zufall(Math.floor(x / 140), Math.floor(y / 140)); if (a === 3) c.setHSL(0.25, 0.32, 0.14 + t * 0.04); else if (q > 0.82) c.setHSL(0.12, 0.12, 0.42 + t * 0.08); else c.setHSL(0.2, 0.24, 0.24 + q * 0.08 + t * 0.03); }
    else if (seehafen && imSeehafen(seehafen, x, y)) c.setHSL(0.12, 0.03, 0.42 + t * 0.06);
    else if (a === 3) c.setHSL(0.27, 0.42, 0.13 + t * 0.03);
    else {
      // Schläge von rund 200 m: die nächste von neun verstreuten Mitten bestimmt die Frucht
      let best = Infinity, q = 0; const u = Math.floor(x / 220), v = Math.floor(y / 220);
      for (let i2 = u - 1; i2 <= u + 1; i2++) for (let j2 = v - 1; j2 <= v + 1; j2++) { const d = Math.hypot((i2 + zufall(i2, j2)) * 220 - x, (j2 + zufall(j2, i2)) * 220 - y); if (d < best) { best = d; q = zufall(i2 * 3, j2 * 7); } }
      if (a === 4) c.setHSL(0.25, 0.3, 0.26 + t * 0.05); else if (q < 0.14) c.set('#cdbb2c'); else if (q < 0.45) c.setHSL(0.17, 0.42, 0.42 + t * 0.03); else c.setHSL(0.25, 0.42, 0.27 + q * 0.1);
    }
    farbe.push(c.r, c.g, c.b);
    return i;
  };
  // Am Ufer die Höhen über die Nachbarfelder gemittelt und die Felder feiner geteilt: Sonst schneidet das Wasser die schrägen Dreiecke
  // als Sägezahn im Takt des Rasters (30 m), und die Spitzen stehen aus dem Strand hervor
  const glatt = (k: number) => {
    let s = 0, m = 0, wasser = false, land = false;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const i = (k % n) + di, j = Math.floor(k / n) + dj, q = j * n + i; if (i < 0 || j < 0 || i >= n || j >= n || !art(q)) continue;
      s += hoehe(q); m++; if (art(q) === 1) wasser = true; else land = true;
    }
    return wasser && land ? s / m : hoehe(k);
  };
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) {
    const k = j * n + i, e = [k, k + 1, k + n + 1, k + n]; if (e.some((q) => !art(q)) || !e.some((q) => art(q) > 1)) continue;
    const [a, b, d, g] = e.map(punkt);
    if (e.some((q) => art(q) === 1)) {
      // Uferfeld: TEIL × TEIL kleine Felder, Höhe und Farbe bilinear, damit die Wasserlinie gekrümmt statt gezackt verläuft
      const TEIL = 4, ecke = [a, b, d, g], n0 = pos.length / 3;
      for (let v = 0; v <= TEIL; v++) for (let u = 0; u <= TEIL; u++) {
        const p = u / TEIL, q = v / TEIL, w = [(1 - p) * (1 - q), p * (1 - q), p * q, (1 - p) * q];
        for (let c3 = 0; c3 < 3; c3++) { pos.push(ecke.reduce((s, ix, z) => s + pos[ix * 3 + c3] * w[z], 0)); farbe.push(ecke.reduce((s, ix, z) => s + farbe[ix * 3 + c3] * w[z], 0)); }
      }
      for (let v = 0; v < TEIL; v++) for (let u = 0; u < TEIL; u++) { const o = n0 + v * (TEIL + 1) + u; idx.push(o, o + 1, o + TEIL + 2, o, o + TEIL + 2, o + TEIL + 1); }
      continue;
    }
    // Diagonale entlang der flacheren Richtung, sonst zackt der Kamm
    if (Math.abs(hoehe(e[0]) - hoehe(e[2])) <= Math.abs(hoehe(e[1]) - hoehe(e[3]))) idx.push(a, b, d, a, d, g); else idx.push(a, b, g, b, d, g);
  }
  if (!idx.length) return gruppe;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const boden = new THREE.MeshLambertMaterial({ vertexColors: true });
  // Adria: Kalkfels zwischen der Macchia wie im Gelände des Hafens (mauerwerk.ts), sonst endet dessen Körnung am Rand des Ausschnitts an einer Kante
  if (karst) boden.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlaeche;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlaeche = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vFlaeche;
      float hFern(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float rFern(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f); return mix(mix(hFern(i), hFern(i + vec2(1, 0)), u.x), mix(hFern(i + vec2(0, 1)), hFern(i + vec2(1, 1)), u.x), u.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      // Körnung nur, wo ein Bildpunkt sie noch auflöst; weiter weg der Mittelwert, sonst flimmert der Hang bei jeder Bewegung
      float mproPx = length(fwidth(vFlaeche)), weg1 = smoothstep(0.2, 0.5, mproPx * 0.11), weg2 = smoothstep(0.2, 0.5, mproPx * 0.27), weg3 = smoothstep(0.2, 0.5, mproPx * 0.9);
      float flFern = mix(rFern(vFlaeche * 0.11), 0.5, weg1), kalkFern = smoothstep(0.45, 0.9, rFern(vFlaeche * 0.27 + 9.0) * 0.8 + mix(rFern(vFlaeche * 0.9), 0.5, weg3) * 0.25);
      kalkFern = mix(kalkFern, 0.2, weg2);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.8 + 0.4 * flFern), vec3(0.60, 0.57, 0.50), kalkFern * 0.55);`);
  };
  fern(boden, nebel);
  gruppe.add(new THREE.Mesh(geo, boden));

  // Die Wasserfläche des Spiels endet nach einigen hundert Metern; dahinter liegt ein glatter Ring in der Farbe, die flach gesehenes Wasser hat (Himmel mit etwas Blau, geschätzt)
  const see = new THREE.RingGeometry(420, 9000, 96, 48).rotateX(-Math.PI / 2), seePos = see.getAttribute('position');
  for (let i = 0; i < seePos.count; i++) { const x = seePos.getX(i), z = seePos.getZ(i), r = Math.hypot(x, z), q = (420 * Math.pow(9000 / 420, (r - 420) / 8580)) / r; seePos.setXYZ(i, x * q, -0.6, z * q); }
  const wasser = new THREE.MeshLambertMaterial(); wasser.color = FERNSEE; fern(wasser, nebel);
  const ring = new THREE.Mesh(see, wasser); ring.name = 'fernwasser'; gruppe.add(ring);

  // Bäume: im Wald dicht, an Feldrändern und in Orten einzeln. Eine Tafel steht für eine Baumgruppe
  const baeume: Bildbaum[] = [], waende: number[] = [], wandFarbe: number[] = [], flach = (x: number, y: number) => {
    const u = (x - f.x0) / f.cell, v = (y - f.y0) / f.cell, i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j, k = j * n + i;
    return (hoehe(k) * (1 - p) + hoehe(k + 1) * p) * (1 - q) + (hoehe(k + n) * (1 - p) + hoehe(k + n + 1) * p) * q;
  };
  const flaeche = (e: number[][], col: THREE.Color) => { for (const q of [0, 1, 2, 0, 2, 3]) { waende.push(...(e[q] ?? e[2])); wandFarbe.push(col.r, col.g, col.b); } };
  const WAND = (karst ? ['#e6dcc6', '#efe6d4', '#d9cbb0'] : ['#e9e4d8', '#f1ede4', '#9c5140', '#e3d3a6']).map((w) => new THREE.Color(w)), DACH = (karst ? ['#b5654a', '#a85a42', '#bd7354'] : ['#8c3b2c', '#a04a36', '#5a5552']).map((w) => new THREE.Color(w));
  for (let k = 0; k < n * n; k++) {
    const a = art(k); if (a < 2) continue;
    const [x, y] = ort(k); if (seehafen && imSeehafen(seehafen, x, y)) continue;
    const wasser = [1, -1, n, -n].some((d) => art(k + d) === 1), nah = Math.hypot(x, y) < NAH, anzahl = a === 3 ? (wasser ? 7 : 4) * (nah ? 3 : 1) : a === 4 ? 2 : zufall(y, x) < 0.22 ? 1 : 0;
    for (let i = 0; i < anzahl; i++) {
      const bx = x + (zufall(x + i, y) - 0.5) * f.cell, by = y + (zufall(y, x + i) - 0.5) * f.cell, z = flach(bx, by), t = zufall(bx, by); if (z < 0.8) continue;
      const wald = a === 3; baeume.push({ x: bx, y: by, z: z - 1, t, strauch: false, form: Math.floor(t * 1.999), hoch: ((wald ? 17 : 11) + t * 5) * (karst ? 0.65 : 1), breit: nah ? (wald ? 14 : 10) + t * 5 : (wald ? 24 : 13) + t * 8, farbe: new THREE.Color().setHSL(0.24 + t * 0.06, 0.45, 0.2 + zufall(by, bx) * 0.08) });
    }
    if (a === 4) for (let i = 0; i < 2; i++) {
      const hx = x + (zufall(x, y + 5 + i) - 0.5) * f.cell, hy = y + (zufall(y + 9 + i, x) - 0.5) * f.cell, z = flach(hx, hy); if (z < 1) continue;
      const w = zufall(hx, hy) * 3.14, l = 7 + zufall(hy, hx) * 5, b = 4.2, h = 3.4, first = 7.6, cs = Math.cos(w), sn = Math.sin(w), p = (u: number, v: number, o: number) => [hx + u * cs - v * sn, z + o, -(hy + u * sn + v * cs)];
      const wand = WAND[Math.floor(zufall(hx, 3) * WAND.length)], dach = DACH[Math.floor(zufall(3, hy) * DACH.length)];
      flaeche([p(-l, -b, -2), p(l, -b, -2), p(l, -b, h), p(-l, -b, h)], wand); flaeche([p(l, b, -2), p(-l, b, -2), p(-l, b, h), p(l, b, h)], wand);
      for (const s of [1, -1]) { flaeche([p(s * l, -s * b, -2), p(s * l, s * b, -2), p(s * l, s * b, h), p(s * l, -s * b, h)], wand); flaeche([p(s * l, -s * b, h), p(s * l, s * b, h), p(s * l, 0, first)], wand); }
      flaeche([p(-l, -b - 0.4, h - 0.3), p(l, -b - 0.4, h - 0.3), p(l, 0, first), p(-l, 0, first)], dach); flaeche([p(l, b + 0.4, h - 0.3), p(-l, b + 0.4, h - 0.3), p(-l, 0, first), p(l, 0, first)], dach);
    }
  }
  if (waende.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(waende, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(wandFarbe, 3)); g.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); fern(m, nebel); gruppe.add(new THREE.Mesh(g, m));
  }
  if (seehafen) { const m = seehafenStoff(); fern(m, nebel); const o = new THREE.Mesh(seehafenGeometrie(seehafen), m); o.name = 'seehafen'; gruppe.add(o); }
  const wald = baueBildbaeume(baeume, false, 3500), stoffe = new Set<THREE.Material>();
  wald.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh) { m.castShadow = false; m.boundingSphere!.radius += 30; stoffe.add(m.material as THREE.Material); } });
  stoffe.forEach((m) => fern(m, nebel)); gruppe.add(wald);
  gruppe.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; OHNE_VERDECKUNG.add(m); m.onBeforeRender = (_r, s, cam) => { if (m === ring) m.matrixWorld.makeTranslation(cam.matrixWorld.elements[12], 0, cam.matrixWorld.elements[14]); const q = (s as THREE.Scene).fog; if (q) nebel.value.copy(q.color); }; });
  return gruppe;
}
