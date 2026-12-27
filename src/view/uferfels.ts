import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mitSichtkegel } from './sichtkegel';

// Kalksteinufer der Adria: meist Steine von Fußball- bis Medizinballgröße, einzelne große Brocken, gelblich (Hinweis eines Nutzers; Verteilung erfunden).
// Die vielen kleinen Steine sind gemalt wie das Laub der Bäume (baumbild.ts): Ein flacher Buckel trägt ihr Bild, in der Nähe liegen einige echte obenauf.
// Beide Bilder entstehen beim Laden auf einer Zeichenfläche und liegen nach dem Ort in der Welt auf, darum braucht kein Stein eigene Bildkoordinaten.

const G = 256;
const bilder: Partial<Record<'geroell' | 'stein', THREE.CanvasTexture>> = {};

/** Rot = Helligkeit, Grün = Anteil Ocker; kachelt nahtlos */
function bild(art: 'geroell' | 'stein'): THREE.CanvasTexture {
  const schon = bilder[art]; if (schon) return schon;
  const cv = document.createElement('canvas'); cv.width = cv.height = G;
  const c = cv.getContext('2d')!; let samen = art === 'stein' ? 11 : 5;
  const z = () => { samen = (samen * 16807) % 2147483647; return samen / 2147483647; };
  // Was über den Rand ragt, kommt auf der anderen Seite wieder herein
  const rundum = (x: number, y: number, r: number, male: (x: number, y: number) => void) => { for (const dx of [-G, 0, G]) for (const dy of [-G, 0, G]) if (x + dx > -r && x + dx < G + r && y + dy > -r && y + dy < G + r) male(x + dx, y + dy); };
  const farbe = (hell: number, ocker: number, alpha = 1) => `rgba(${Math.round(255 * hell)},${Math.round(255 * ocker)},0,${alpha})`;
  c.fillStyle = farbe(art === 'stein' ? 0.55 : 0.12, 0.2); c.fillRect(0, 0, G, G);
  if (art === 'geroell') {
    // Drei Lagen übereinander, oben die hellsten; jeder Stein ein unrunder Umriss mit Schatten unten und Licht oben
    for (const lage of [0, 1, 2]) for (let n = 0; n < 75; n++) {
      const r = 9 + z() * z() * 13, ecken = Array.from({ length: 7 }, (_, i) => [(i / 7) * 6.283 + z() * 0.5, r * (0.78 + z() * 0.3)]), hell = 0.4 + lage * 0.08 + z() * 0.16, ocker = z() * 0.7;
      rundum(z() * G, z() * G, r + 6, (x, y) => {
        const form = (dx: number, dy: number, k: number) => { c.beginPath(); ecken.forEach(([w, q], i) => { const px = x + dx + Math.cos(w) * q * k, py = y + dy + Math.sin(w) * q * k * 0.85; if (i) c.lineTo(px, py); else c.moveTo(px, py); }); c.closePath(); c.fill(); };
        c.fillStyle = farbe(0.08, 0.2, 0.75); form(1.5, 3, 1.08); c.fillStyle = farbe(hell, ocker); form(0, 0, 1); c.fillStyle = farbe(Math.min(1, hell + 0.16), ocker * 0.8, 0.75); form(-1, -2, 0.68);
      });
    }
  } else {
    // Verwitterter Kalk: Flecken, Löcher und Risse
    for (let n = 0; n < 160; n++) { const r = 6 + z() * 26, hell = 0.42 + z() * 0.3, ocker = z() * 0.8; rundum(z() * G, z() * G, r, (x, y) => { c.fillStyle = farbe(hell, ocker, 0.22); c.beginPath(); c.ellipse(x, y, r, r * 0.6, hell * 9, 0, 6.283); c.fill(); }); }
    for (let n = 0; n < 220; n++) { const r = 0.8 + z() * 2.4; rundum(z() * G, z() * G, r, (x, y) => { c.fillStyle = farbe(0.18, 0.3, 0.6); c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill(); }); }
    for (let n = 0; n < 12; n++) { const w = z() * 6.283, zug = Array.from({ length: 6 }, () => (z() - 0.5) * 16); rundum(z() * G, z() * G, 90, (x, y) => { c.strokeStyle = farbe(0.15, 0.25, 0.7); c.lineWidth = 1.3; c.beginPath(); c.moveTo(x, y); zug.forEach((q, i) => c.lineTo(x + Math.cos(w) * (i + 1) * 13 - Math.sin(w) * q, y + Math.sin(w) * (i + 1) * 13 + Math.cos(w) * q)); c.stroke(); }); }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 2;
  return (bilder[art] = t);
}

function steinstoff(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGeroell = { value: bild('geroell') }; s.uniforms.uStein = { value: bild('stein') };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGemalt; varying float vGemalt; varying vec3 vStein;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGemalt = aGemalt; vStein = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGeroell; uniform sampler2D uStein; varying float vGemalt; varying vec3 vStein;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Bild von der Seite auflegen, in die die Fläche am stärksten zeigt; das Geröll kachelt alle 2,6 m, der einzelne Stein alle 1,1 m
        vec3 seite = abs(cross(dFdx(vStein), dFdy(vStein)));
        vec2 ort = vGemalt > 0.5 ? vec2(vStein.x + vStein.z * 0.35, vStein.z - vStein.y * 1.3) : seite.y > max(seite.x, seite.z) ? vStein.xz : seite.x > seite.z ? vStein.zy : vStein.xy;
        vec4 muster = vGemalt > 0.5 ? texture2D(uGeroell, ort / 2.6) : texture2D(uStein, ort / 1.1);
        diffuseColor.rgb *= (0.35 + 1.15 * muster.r) * mix(vec3(1.0), vec3(1.10, 0.96, 0.72), muster.g);
        // am Wasser nass und dunkel
        diffuseColor.rgb *= mix(0.5, 1.0, smoothstep(0.08, 0.38, vStein.y));`);
  };
  m.customProgramCacheKey = () => 'uferfels';
  return mitSichtkegel(m) as THREE.MeshStandardMaterial;
}

/** Punkt am Ufer: w zeigt so entlang der Kante, dass das Land links liegt; t und u sind Zufallswerte von 0 bis 1 */
export interface Uferpunkt { x: number; y: number; w: number; t: number; u: number }
/** Abstand der Punkte entlang der Kante (m) */
export const UFER_SCHRITT = 1.6;
/** Feldgröße und Entfernung, ab der nur noch der gemalte Buckel zu sehen ist (m) */
const FELD = 90, FERN = 130;

export function baueUferfels(punkte: Uferpunkt[]): THREE.Group {
  const gruppe = new THREE.Group(), stoff = steinstoff(), felder = new Map<string, Uferpunkt[]>(); gruppe.name = 'uferfels';
  for (const p of punkte) { const k = `${Math.floor(p.x / FELD)},${Math.floor(p.y / FELD)}`; (felder.get(k) ?? felder.set(k, []).get(k)!).push(p); }
  const zufall = (n: number, k: number) => { const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  const mitArt = (g: THREE.BufferGeometry, gemalt: number) => { g.deleteAttribute('uv'); g.setAttribute('aGemalt', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(gemalt), 1)); return g; };
  const buckel = () => { const g = new THREE.IcosahedronGeometry(1, 0), n = g.getAttribute('normal'), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) n.setXYZ(i, p.getX(i) * 0.6, Math.abs(p.getY(i)) + 0.5, p.getZ(i) * 0.6); g.normalizeNormals(); return mitArt(g.scale(1.35, 0.5, 1.25).translate(0, 0.16, 0), 1); };
  const kleine = Array.from({ length: 6 }, (_, n) => {
    const r = 0.12 + 0.13 * zufall(n, 1), quer = (zufall(n, 2) - 0.4) * 1.6;
    return mitArt(new THREE.OctahedronGeometry(1, 0).rotateX(zufall(n, 3) * 6).rotateZ(zufall(n, 4) * 6).scale(r * 1.15, r * 0.85, r).translate((n / 6 - 0.42) * 1.7, 0.6 - quer * quer * 0.3, -quer), 0);
  });
  const nah = mergeGeometries([buckel(), ...kleine]), fern = buckel(), brocken = mitArt(new THREE.DodecahedronGeometry(1, 0), 0);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), achse = new THREE.Vector3(0, 1, 0), eins = new THREE.Vector3(1, 1, 1), ton = (t: number) => new THREE.Color().setHSL(0.112 + t * 0.018, 0.26 + t * 0.12, 0.52 + t * 0.14);
  for (const liste of felder.values()) {
    const mx = liste.reduce((s, p) => s + p.x, 0) / liste.length, my = liste.reduce((s, p) => s + p.y, 0) / liste.length, lod = new THREE.LOD(); lod.position.set(mx, 0, -my);
    for (const [form, ab] of [[nah, 0], [fern, FERN]] as const) {
      const m = new THREE.InstancedMesh(form, stoff, liste.length);
      liste.forEach((p, n) => { q.setFromAxisAngle(achse, p.w); m.setMatrixAt(n, m4.compose(new THREE.Vector3(p.x - mx, (p.t - 0.5) * 0.16, my - p.y), q, eins)); m.setColorAt(n, ton(p.t)); });
      m.computeBoundingSphere(); m.receiveShadow = true; lod.addLevel(m, ab);
    }
    gruppe.add(lod);
  }
  const gross = punkte.filter((p) => p.u < 0.07);
  if (gross.length) {
    const m = new THREE.InstancedMesh(brocken, stoff, gross.length);
    gross.forEach((p, n) => { const v = (p.t * 7.3) % 1, r = 0.5 + v * v * 1.1; q.setFromEuler(new THREE.Euler(p.t * 2, p.t * 40, p.t * 3)); m.setMatrixAt(n, m4.compose(new THREE.Vector3(p.x + (v - 0.5) * 1.6, 0.3 + p.t * 0.3, -p.y - (p.u * 14 - 0.5) * 1.6), q, new THREE.Vector3(r * 1.15, r * 0.75, r))); m.setColorAt(n, ton(p.t)); });
    m.castShadow = m.receiveShadow = true; gruppe.add(m);
  }
  return gruppe;
}

// Felsufer: ein durchgehendes Band aus schräg geschichtetem Kalk nach dem Foto eines typischen Uferstreifens (Kroatien): am Wasser ocker, darüber ein
// schwarzgrauer Streifen, oben fast weiß. Höhe, Breite und Verlauf der Schichten sind geschätzt (Modell).
let schichtbild: THREE.CanvasTexture | null = null;

/** Rot = Helligkeit; schräge Schichten mit Rissen und Schattenfugen, kachelt nahtlos */
function schichten(): THREE.CanvasTexture {
  if (schichtbild) return schichtbild;
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const c = cv.getContext('2d')!; let samen = 23; const z = () => { samen = (samen * 16807) % 2147483647; return samen / 2147483647; };
  const grau = (v: number, a = 1) => `rgba(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)},${a})`;
  const rundum = (male: () => void) => { for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { c.save(); c.translate(dx, dy); male(); c.restore(); } };
  c.fillStyle = grau(0.72); c.fillRect(0, 0, N, N);
  for (let n = 0; n < 90; n++) { const x = z() * N, y = z() * N, r = 15 + z() * 50, v = 0.55 + z() * 0.4; rundum(() => { c.fillStyle = grau(v, 0.25); c.beginPath(); c.ellipse(x, y, r, r * 0.35, 0.75, 0, 6.283); c.fill(); }); }
  // Schichtplatten: heller Rücken, darunter die dunkle Fuge; Neigung rund 40 Grad
  for (let n = 0; n < 190; n++) {
    const x = z() * N, y = z() * N, l = 25 + z() * z() * 150, w = 0.72 + (z() - 0.5) * 0.3, d = 1 + z() * z() * 5, zug = Array.from({ length: 5 }, () => (z() - 0.5) * 7);
    const linie = (q: number) => { c.beginPath(); zug.forEach((v, i) => { const s = (i / 4 - 0.5) * l, px = x + Math.cos(w) * s - Math.sin(w) * (v + q), py = y + Math.sin(w) * s + Math.cos(w) * (v + q); if (i) c.lineTo(px, py); else c.moveTo(px, py); }); c.stroke(); };
    rundum(() => { c.lineCap = 'round'; c.strokeStyle = grau(0.95, 0.5); c.lineWidth = d * 1.6; linie(-d * 1.2); c.strokeStyle = grau(0.16, 0.75); c.lineWidth = d; linie(0); });
  }
  for (let n = 0; n < 70; n++) { const x = z() * N, y = z() * N, w = -0.9 + z() * 0.6, l = 8 + z() * 30; rundum(() => { c.strokeStyle = grau(0.2, 0.6); c.lineWidth = 1 + z(); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(w) * l, y + Math.sin(w) * l); c.stroke(); }); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return (schichtbild = t);
}

/** Punkt der Uferlinie: nx, ny zeigt aufs Wasser, tief = wie weit das Band ins Land reicht (0 bis 1), oben = Geländehöhe am hinteren Rand (m über Wasser) */
export interface Felspunkt { x: number; y: number; nx: number; ny: number; tief: number; oben: number }

/** baenke: flache, fast waagerechte Bänke, die in Stufen ins Wasser laufen (Istrien) */
export function baueFelsband(ketten: Felspunkt[][], baenke = false): THREE.Group {
  const gruppe = new THREE.Group(); gruppe.name = 'felsband';
  const stoff = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true, side: THREE.DoubleSide });
  stoff.onBeforeCompile = (s) => {
    s.uniforms.uSchicht = { value: schichten() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aLage; varying vec2 vLage; varying float vHoch;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLage = aLage; vHoch = (modelMatrix * vec4(position, 1.0)).y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uSchicht; varying vec2 vLage; varying float vHoch;').replace('#include <color_fragment>', `#include <color_fragment>
      ${baenke ? 'vec2 l = mat2(0.71, -0.71, 0.71, 0.71) * (vLage * vec2(0.45, 1.5));' : 'vec2 l = vLage;'}
      float fein = texture2D(uSchicht, l / 7.0).r, grob = texture2D(uSchicht, vLage / 31.0 + 0.37).r;
      float hoch = vHoch + (grob - 0.6) * 0.9 + (fein - 0.6) * 0.35;
      vec3 ton = mix(vec3(0.36, 0.25, 0.10), vec3(0.13, 0.125, 0.115), smoothstep(0.22, 0.5, hoch));
      ton = mix(ton, vec3(0.80, 0.70, 0.53), smoothstep(0.85, 1.35, hoch));
      ton *= mix(0.45, 1.0, smoothstep(-0.05, 0.18, vHoch));
      // Fugen und Schichtkanten kräftig, dazu große helle und fleckig graue Partien
      diffuseColor.rgb = ton * (0.12 + 1.15 * fein) * (0.62 + 0.55 * grob);`);
  };
  stoff.customProgramCacheKey = () => `felsband${baenke ? '-baenke' : ''}`;
  mitSichtkegel(stoff);
  const zufall = (n: number, k: number) => { const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  // Querschnitt vom Wasser zum Land: Abstand von der Uferlinie (+ = Wasser) und Höhe in m
  const PROFIL: [number, number][] = baenke ? [[3.4, -0.7], [2.5, 0.2], [1.2, 0.55], [0.2, 1.3], [-4.6, 1.5], [-8, 0]] : [[1.9, -0.7], [1.0, 0.25], [0.3, 1.0], [-1.6, 2.0], [-4.4, 2.6], [-8, 0]], STUECK = 60;
  ketten.forEach((kette, nr) => {
    for (let von = 0; von < kette.length - 1; von += STUECK) {
      const teil = kette.slice(von, von + STUECK + 1), pos: number[] = [], lage: number[] = [], idx: number[] = [];
      teil.forEach((p, i) => {
        const n = von + i, rand = Math.min(1, Math.min(n, kette.length - 1 - n) / 4), s = n * 1.6; // an den Enden läuft das Band flach aus
        PROFIL.forEach(([d, hoch], k) => {
          // Schichtköpfe springen sägezahnartig vor, nach oben hin versetzt wie die schrägen Fugen
          const zahn = ((s / 4.3 + k * 0.45 + zufall(nr, 5)) % 1) - 0.4, wirr = zufall(baenke ? Math.floor(n / 4) + nr * 977 : n + nr * 977, k), letzte = k === PROFIL.length - 1;
          const ab = letzte ? d * p.tief : (d < 0 ? d * p.tief : d * (0.45 + 0.55 * rand)) + ((baenke ? 0 : zahn * 0.8) + (wirr - 0.5) * (baenke ? 1.3 : 0.7)) * rand;
          const y = letzte ? p.oben - 0.35 : k === PROFIL.length - 2 ? Math.max(1.35, p.oben + 0.1 + (wirr - 0.3) * 0.6 * rand) : k === 0 ? hoch : Math.min(p.oben + 0.4, hoch + ((baenke ? 0 : zahn * 0.35) + (wirr - 0.5) * (baenke ? 0.2 : 0.35)) * rand);
          pos.push(p.x + p.nx * ab, y, -(p.y + p.ny * ab)); lage.push(s, -d * 1.0 + y);
        });
        if (i) for (let k = 0; k < PROFIL.length - 1; k++) { const q = (i - 1) * PROFIL.length + k, r = q + PROFIL.length; idx.push(q, r, q + 1, q + 1, r, r + 1); }
      });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aLage', new THREE.Float32BufferAttribute(lage, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, stoff); m.receiveShadow = true; gruppe.add(m);
    }
  });
  return gruppe;
}
