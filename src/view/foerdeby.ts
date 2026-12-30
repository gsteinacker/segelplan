import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { entlang, hoeheMit, KAI, ortsHoehe, rinnenAbstand, STRASSEN, ufer, type OrtLage } from '../hafen/foerdeby';
import type { Harbor } from '../hafen/harbor';
import { baueBildbaeume, type Bildbaum } from './baumbild';
import { Figur, HALTUNG } from './figur';
import { buildGastro } from './gastro';
import { Netz, type P3 } from './haeuser';
import { baueHauszeilen } from './hauszeile';
import { dachMaterial, wandGeometrie, wandMaterial } from './mauerwerk';
import { buildAbstellplaetze } from './parkplatz';

// Fördeby: der erfundene Ort um den Übungshafen, gleich neben Glücksburg gedacht, mit der „Segelschule Auguste“ am Kai. Nur Bild. Die Häuser am Kai
// stehen genau auf den Grundrissen aus `buildHarbor` (harbor.ts), damit Windschutz und Vorführungen gleich bleiben; alles andere liegt dahinter.

const HINTEN = 41.8;
/** Gelände des Orts, mit der Rinne der Schleuse, falls sie hier liegt (gesetzt in baueFoerdeby) */
let hoehe = ortsHoehe, lage: OrtLage | null = null;
const inRinne = (x: number, y: number, r: number) => !!lage && rinnenAbstand(lage, x, y) < r;
const zufall = (k: number) => { const v = Math.sin(k * 127.1 + 11.7) * 43758.5; return v - Math.floor(v); };
const weich = (a: number, b: number, v: number) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

const farbig = (g: THREE.BufferGeometry, hex: string) => {
  const n = g.index ? g.toNonIndexed() : g, q = n.getAttribute('position').count, a = new Float32Array(3 * q), c = new THREE.Color(hex); if (n !== g) g.dispose();
  for (let i = 0; i < q; i++) c.toArray(a, 3 * i);
  n.setAttribute('color', new THREE.BufferAttribute(a, 3)); n.deleteAttribute('uv'); return n;
};
/** Quader im Plan: Mitte x, y, Unterkante z */
const quader = (hex: string, x: number, y: number, z: number, lx: number, ly: number, lz: number) => farbig(new THREE.BoxGeometry(lx, lz, ly).translate(x, z + lz / 2, -y), hex);

function gelaende(): THREE.Mesh {
  const x0 = -520, x1 = 520, y1 = 520, nx = 208, ny = 96, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
  const wiese = new THREE.Color('#6f8a45'), korn = new THREE.Color('#b9a457'), sand = new THREE.Color('#d8c79c'), pflaster = new THREE.Color('#a39d92');
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const t = j / ny, x = x0 + ((x1 - x0) * i) / nx, y = HINTEN - 10 * +(Math.abs(x) > 74) + (y1 - HINTEN) * t * t * 0.7 + (y1 - HINTEN) * t * 0.3, z = hoehe(x, y);
    // Felder oben am Hang, je 90 m eine Frucht
    const feld = zufall(Math.floor((x + y * 0.3) / 95) * 7 + Math.floor((y - x * 0.15) / 80) * 31);
    c.copy(wiese).multiplyScalar(0.85 + 0.25 * zufall(i * 3.1 + j * 17.3)); if (y > 200) c.lerp(feld > 0.55 ? korn : feld > 0.3 ? new THREE.Color('#87a04a') : wiese, 0.7);
    if (Math.abs(x) < 74) c.lerp(pflaster, 1 - weich(52, 62, y)); else c.lerp(sand, 1 - weich(0.9, 1.5, z));
    pos.push(x, z, -y); col.push(c.r, c.g, c.b);
    if (i < nx && j < ny) { const a = j * (nx + 1) + i; idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); m.receiveShadow = true; return m;
}

/** Straßen als Bänder auf dem Gelände, oben am Hang als Feldweg */
function strassen(): THREE.Mesh {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], teer = new THREE.Color('#77777a'), sand = new THREE.Color('#b3a582'), c = new THREE.Color();
  STRASSEN.forEach((l, n) => {
    const punkte = entlang(l, 3); let vorher = false; punkte.forEach(({ x, y }, i) => {
      // an Schleuse und Kanal endet die Straße auf beiden Seiten
      if (inRinne(x, y, 12)) { vorher = false; return; }
      // Richtung aus den Nachbarn, damit das Band in den Biegungen nicht reißt
      const a = punkte[Math.max(0, i - 2)], b = punkte[Math.min(punkte.length - 1, i + 2)], w = Math.atan2(b.y - a.y, b.x - a.x), br = 2.6 - 1 * weich(165, 210, y); c.copy(teer).lerp(sand, weich(165, 205, y));
      for (const s of [-1, 0, 1]) { const u = x - s * br * Math.sin(w), v = y + s * br * Math.cos(w); pos.push(u, hoehe(u, v) + 0.1 + 0.01 * n, -v); col.push(c.r, c.g, c.b); }
      if (vorher) { const k = pos.length / 3 - 6; for (const q of [k, k + 1]) idx.push(q, q + 3, q + 1, q + 1, q + 3, q + 4); }
      vorher = true;
    });
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); m.receiveShadow = true; return m;
}

/** Wohnhaus im Ort: Mitte, Drehung, Front × Tiefe, Traufhöhe */
function haus(netz: Netz, k: number, x: number, y: number, dreh: number, b: number, t: number, h: number, wand: string, dach: string, stil: 'dkStadt' | 'dkZiegel' | 'dkFach' = 'dkStadt', auf?: number) {
  const c = Math.cos(dreh), s = Math.sin(dreh), o = ([u, v, q]: P3): P3 => [x + c * u - s * v, y + s * u + c * v, q], boden = auf ?? Math.min(...[[-b, -t], [b, -t], [b, t], [-b, t]].map(([u, v]) => hoehe(x + (c * u - s * v) / 2, y + (s * u + c * v) / 2))) + 0.25;
  const f = boden - 1.4, tr = boden + h, r = tr + (t / 2) * 0.95, B = b / 2, T = t / 2, w = (p: P3[]) => netz.wand(p.map(o), boden, tr, stil, k, wand), d = (p: P3[]) => netz.dach(p.map(o), dach);
  w([[-B, -T, f], [B, -T, f], [B, -T, tr], [-B, -T, tr]]); w([[B, T, f], [-B, T, f], [-B, T, tr], [B, T, tr]]);
  w([[B, -T, f], [B, T, f], [B, T, tr], [B, 0, r], [B, -T, tr]]); w([[-B, T, f], [-B, -T, f], [-B, -T, tr], [-B, 0, r], [-B, T, tr]]);
  d([[-B - 0.3, -T - 0.35, tr - 0.3], [B + 0.3, -T - 0.35, tr - 0.3], [B + 0.3, 0, r], [-B - 0.3, 0, r]]); d([[B + 0.3, T + 0.35, tr - 0.3], [-B - 0.3, T + 0.35, tr - 0.3], [-B - 0.3, 0, r], [B + 0.3, 0, r]]);
}

/** Dorfkirche auf dem Hügel, weiß gekalkt mit spitzem Turm: Merkpunkt beim Einlaufen */
function kirche(netz: Netz, x: number, y: number) {
  const z = hoehe(x, y) - 0.3, w = (x0: number, y0: number, x1: number, y1: number, h: number) => ([[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]] as const).forEach(([a, b, c, d], i) => netz.wand([[a, b, z], [c, d, z], [c, d, z + h], [a, b, z + h]], z, z, 'dkStadt', 900 + i, '#efe9dc'));
  haus(netz, 910, x + 13, y, 0, 18, 9, 6.5, '#efe9dc', '#a4492f'); w(x - 3, y - 3, x + 3, y + 3, 17);
  for (const [a, b, c, d] of [[-3.3, -3.3, 3.3, -3.3], [3.3, -3.3, 3.3, 3.3], [3.3, 3.3, -3.3, 3.3], [-3.3, 3.3, -3.3, -3.3]]) netz.dach([[x + a, y + b, z + 17], [x + c, y + d, z + 17], [x, y, z + 32]], '#4c5a58');
}

function schild(text: string, b: number, h: number, grund: string, schrift: string, klein?: string): THREE.Mesh {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.round((1024 * h) / b); const c = cv.getContext('2d')!;
  c.fillStyle = grund; c.fillRect(0, 0, cv.width, cv.height); c.strokeStyle = schrift; c.lineWidth = 8; c.strokeRect(14, 14, cv.width - 28, cv.height - 28);
  c.fillStyle = schrift; c.textAlign = 'center'; c.textBaseline = 'middle'; let g = cv.height * (klein ? 0.46 : 0.6); c.font = `700 ${g}px Georgia, serif`; g *= Math.min(1, 940 / c.measureText(text).width); c.font = `700 ${g}px Georgia, serif`;
  c.fillText(text, 512, cv.height * (klein ? 0.4 : 0.53)); if (klein) { c.font = `600 ${g * 0.42}px Georgia, serif`; c.fillText(klein, 512, cv.height * 0.76); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(b, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }));
}

/** Optimist auf dem Slipwagen (2,36 × 1,12 m), Segel zum Trocknen gesetzt; Bug nach +x */
function opti(farbe: string, segel: string): THREE.BufferGeometry[] {
  const L = 1.18, form = new THREE.Shape([[-L, 0.42], [-L, 0.12], [-0.6, 0], [0.5, 0], [L, 0.2], [L, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)));
  const rumpf = new THREE.ExtrudeGeometry(form, { depth: 1.12, bevelEnabled: false }).translate(0, 0.42, -0.56), p = rumpf.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (0.72 + 0.28 * Math.min(1, (L - p.getX(i)) / 1.1)) * (p.getY(i) < 0.6 ? 0.88 : 1)); rumpf.computeVertexNormals();
  const tuch = new THREE.PlaneGeometry(2, 2, 6, 6), q = tuch.getAttribute('position'), m = 0.55;
  for (let i = 0; i < q.count; i++) { const u = (q.getX(i) + 1) / 2, v = (q.getY(i) + 1) / 2, oben = 2.2 + 0.75 * u; q.setXYZ(i, m - u * (1.95 - 0.55 * v), 1.25 + v * oben - 0.1 * u, 0.16 * Math.sin(Math.PI * u) * (1 - v * 0.6)); } tuch.computeVertexNormals();
  return [farbig(rumpf, farbe), farbig(new THREE.BoxGeometry(2, 0.03, 0.86).translate(-0.05, 0.9, 0), '#e9e4d6'), farbig(new THREE.CylinderGeometry(0.025, 0.025, 2.7, 6).translate(m, 2.2, 0), '#d7dadd'), farbig(new THREE.CylinderGeometry(0.02, 0.02, 2, 6).rotateZ(Math.PI / 2).translate(m - 1, 1.2, 0), '#d7dadd'), farbig(tuch, segel),
    farbig(new THREE.BoxGeometry(2, 0.05, 0.05).translate(-0.1, 0.38, 0.3), '#8d959b'), farbig(new THREE.BoxGeometry(2, 0.05, 0.05).translate(-0.1, 0.38, -0.3), '#8d959b'), ...[-0.55, 0.55].map((z) => farbig(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 12).rotateX(Math.PI / 2).translate(-0.3, 0.2, z), '#22262a'))];
}

/** Schulhaus auf dem Grundriss der alten Werkstatt (x −12 … 12, y 36 … 41,5), davor die Holzterrasse */
function segelschule(g: THREE.Group, teile: THREE.BufferGeometry[]) {
  const x0 = -12, x1 = 12, y0 = 36, y1 = 41.5, tr = KAI + 4.4, first = KAI + 7, blau = '#48728c', weiss = '#f3f1ea', d = y1 - y0;
  const wand = new THREE.Mesh(wandGeometrie([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], KAI, tr), wandMaterial(blau)); wand.castShadow = wand.receiveShadow = true; g.add(wand);
  const dreieck = (b: number, h: number, tief: number, u = 0.35) => new THREE.ExtrudeGeometry(new THREE.Shape([[-b / 2 - u, -u * (h / (b / 2))], [b / 2 + u, -u * (h / (b / 2))], [0, h]].map(([a, c]) => new THREE.Vector2(a, c))), { depth: tief, bevelEnabled: false });
  const dach = new THREE.Mesh(dreieck(d, first - tr, x1 - x0 + 0.7).rotateY(Math.PI / 2).translate(x0 - 0.35, tr, -(y0 + d / 2)), dachMaterial('#a8482f')); dach.castShadow = true; g.add(dach);
  // Giebel zum Wasser mit dem Schild, weiß abgesetzt
  const gb = 8.6, gx = -4, vor = 0.9, gt = KAI + 4.7, gh = 3.4;
  const vorbau = new THREE.Mesh(wandGeometrie([[gx - gb / 2, y0 - vor], [gx + gb / 2, y0 - vor], [gx + gb / 2, y0 + 1], [gx - gb / 2, y0 + 1]], KAI, gt), wandMaterial(blau)); vorbau.castShadow = vorbau.receiveShadow = true; g.add(vorbau);
  const gdach = new THREE.Mesh(dreieck(gb, gh, vor + d / 2 + 0.3, 0.45).translate(gx, gt, -(y0 + d / 2)), dachMaterial('#a8482f')); gdach.castShadow = true; g.add(gdach);
  const feld = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-gb / 2, 0], [gb / 2, 0], [0, gh - 0.3]].map(([a, c]) => new THREE.Vector2(a, c)))).translate(gx, gt, -(y0 - vor - 0.36)), new THREE.MeshStandardMaterial({ color: '#dfe7ea', roughness: 0.85 })); g.add(feld);
  for (const s of [-1, 1]) teile.push(farbig(new THREE.BoxGeometry(Math.hypot(gb / 2 + 0.4, gh) + 0.2, 0.26, 0.12).rotateZ(-s * Math.atan2(gh, gb / 2)).translate(gx + s * gb / 4, gt + gh / 2 - 0.02, -(y0 - vor - 0.42)), weiss));
  const sch = schild('Segelschule Auguste', 7.2, 1.45, '#f7f2e2', '#1f3f57', 'Fördeby'); sch.position.set(gx, gt + 0.25, -(y0 - vor - 0.56)); g.add(sch);
  for (const x of [x0, gx - gb / 2, gx + gb / 2, x1]) teile.push(quader(weiss, x, x === x0 || x === x1 ? y0 - 0.02 : y0 - vor, KAI, 0.24, 0.14, x === x0 || x === x1 ? tr - KAI : gt - KAI));
  // Bootshalle rechts: zwei weiße Tore
  for (const x of [4.9, 8.7]) { teile.push(quader(weiss, x, y0 - 0.04, KAI, 3.3, 0.1, 3.3), quader('#2f4f63', x, y0 - 0.1, KAI + 0.12, 2.9, 0.06, 3)); for (const u of [-1, 0, 1]) teile.push(quader(weiss, x + u * 0.97, y0 - 0.14, KAI + 0.12, 0.07, 0.05, 3)); }
  // Terrasse mit Geländer: Der Streifen an der Kaikante bleibt frei für die Leinen
  teile.push(quader('#a98a60', -4, 33.9, KAI, 14.4, 2.5, 0.22));
  for (let x = -11.1; x <= 3.2; x += 1.43) if (Math.abs(x + 4) > 1.2) teile.push(quader(weiss, x, 32.75, KAI + 0.22, 0.08, 0.08, 0.95));
  for (const [x, l] of [[-8.2, 5.9], [0.2, 5.9]]) for (const z of [0.62, 1.12]) teile.push(quader(weiss, x, 32.75, KAI + z, l, 0.07, 0.07));
  // Rettungsringe neben der Tür
  for (const x of [-10.2, 1.9]) g.add(new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.09, 8, 20).translate(x, KAI + 2, -(y0 - (x < 0 ? 0.1 : 0.12))), new THREE.MeshStandardMaterial({ color: '#e2542f', roughness: 0.7 })));
}

const MAST = { x: 13.4, y: 33.9, h: 13 };
/** Wimpel am Mast der Schule: einer je Thema in der Reihenfolge der Auswahl, bunt, wenn alle seine Übungen geschafft sind */
export function baueWimpel(bunt: boolean[]): THREE.Mesh {
  const { x, y, h } = MAST, farben = ['#e2542f', '#f2b632', '#2f7fb8', '#3f9a5f', '#1f4f7a', '#c0392b', '#f2b632', '#2f9aa0', '#8a4f9e', '#e2542f'], halb = Math.ceil(bunt.length / 2), teile = bunt.map((an, i) => {
    const s = i < halb ? -1 : 1, t = ((i % halb) + 0.7) / (halb + 0.4), px = x + s * (0.2 + 6.2 * t), pz = KAI + h - 0.4 - (h - 3) * t, f = new THREE.BufferGeometry();
    f.setAttribute('position', new THREE.Float32BufferAttribute([px, pz, -y, px, pz - 0.62, -y, px + 1.05, pz - 0.36, -y + 0.18], 3)); f.computeVertexNormals(); return farbig(f, an ? farben[i % farben.length] : '#c3c7c7');
  });
  const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })); teile.forEach((t) => t.dispose()); return m;
}
/** Mast der Schule mit Rah und Leinen für die Wimpel */
function mast(teile: THREE.BufferGeometry[], x: number, y: number) {
  const h = MAST.h;
  teile.push(farbig(new THREE.CylinderGeometry(0.07, 0.13, h, 10).translate(x, KAI + h / 2, -y), '#f3f1ea'), farbig(new THREE.CylinderGeometry(0.05, 0.05, 6, 8).rotateZ(Math.PI / 2).translate(x, KAI + 9, -y), '#f3f1ea'), farbig(new THREE.SphereGeometry(0.16, 10, 8).translate(x, KAI + h, -y), '#d9a92e'));
  for (const s of [-1, 1]) teile.push(farbig(new THREE.CylinderGeometry(0.012, 0.012, Math.hypot(6.6, h - 1.2), 4).rotateZ(s * Math.atan2(6.6, h - 1.2)).translate(x + s * 3.3, KAI + (h + 0.6) / 2 + 0.3, -y), '#8d959b'));
}

export function baueFoerdeby(h: Harbor): THREE.Group {
  const g = new THREE.Group(), teile: THREE.BufferGeometry[] = [], netz = new Netz(); g.name = 'foerdeby';
  lage = h.ortLage ?? null; hoehe = hoeheMit(lage);
  g.add(gelaende(), strassen());
  // ── am Kai: dieselben Grundrisse wie bisher ──
  const fake = { ...h, hoehen: undefined, wahrzeichen: undefined, haeuser: { land: 'dk', geschosse: [1, 2] }, areas: [{ kind: 'land', top: KAI, pts: [] }],
    hauszeilen: [
      { von: [-62, 35], bis: [-34, 35], tief: 6.5, haeuser: [{ b: 6.5, h: 5.4, wand: '#e3b04b', dach: '#a4492f', giebel: true }, { b: 7.5, h: 5.8, wand: '#f1eadb', dach: '#8d3f2b', zwerch: [[0.5, 3]] }, { b: 6, h: 5.2, wand: '#7fa3ad', dach: '#a4492f', giebel: true }, { b: 8, h: 5.6, wand: '#c4694c', dach: '#6b3527', ziegel: true, markise: '#3f7a5a' }] },
      { von: [38, 34.5], bis: [62, 34.5], tief: 7, haeuser: [{ b: 7.5, h: 5.2, wand: '#9c2f24', dach: '#3b4146', giebel: true }, { b: 8.5, h: 6, wand: '#efe3c4', dach: '#a4492f', fach: true }, { b: 8, h: 6.4, wand: '#d98a5b', dach: '#8d3f2b', giebel: true }] },
    ],
    gastro: [{ art: 'tische', x: -9.8, y: 34.1, n: 3, a: [2, 0], platte: '#efe6d2', schirme: 2, schirm: '#f1efe8', gaeste: 0.6 }, { art: 'tische', x: -33, y: 33.6, n: 2, a: [2.2, 0], platte: '#8a6a48', baenke: true, gaeste: 0.6 }, { art: 'strandkoerbe', orte: ([[96, 53], [101, 54.5], [107, 54], [113, 56], [-99, 54], [-106, 55.5]] as [number, number][]).filter(([x, y]) => !inRinne(x, y, 30)), dreh: -90 }],
    abstellplatz: [{ art: 'autos', x: 40, y: 47, n: 7, a: [2.8, 0], dreh: 90, frei: 0.3 }, { art: 'boote', x: 19, y: 47, n: 4, a: [4.4, 0.2], dreh: -90 }],
  } as unknown as Harbor;
  baueHauszeilen(fake, netz, g); g.add(buildGastro(fake), buildAbstellplaetze(fake));
  segelschule(g, teile);
  // Hafenmeister und Kiosk (x −29 … −23, y 32,5 … 37)
  haus(netz, 40, -26, 34.75, 0, 6, 4.5, 2.7, '#f1eadb', '#a4492f');
  const ki = schild('Hafenkiosk', 3.4, 0.6, '#c0392b', '#fff8e8'); ki.position.set(-26, KAI + 2.95, -31.98); g.add(ki);
  // Schulboote: Optis auf dem Kai, Segel zum Trocknen
  [['#f4f2ea', '#fbfaf5'], ['#e2542f', '#fbfaf5'], ['#f2b632', '#fbfaf5'], ['#2f7fb8', '#fbfaf5'], ['#f4f2ea', '#f6d36b']].forEach(([a, b], i) => teile.push(...opti(a, b).map((t) => t.rotateY(-2.1 + 0.12 * zufall(i)).translate(15.6 + 3.1 * i, KAI, -(37.6 + 0.4 * zufall(i + 9))))));
  mast(teile, MAST.x, MAST.y);
  // ── der Ort dahinter ──
  const wand = ['#f1eadb', '#e3b04b', '#c4694c', '#f3f0e8', '#d9b48a', '#9db4b0', '#b5553c', '#efe3c4', '#e7c9b0'], dach = ['#a4492f', '#8d3f2b', '#b0563a', '#5b4038', '#4a4f52'], orte: [number, number, number][] = [];
  const frei = (x: number, y: number, r: number) => !inRinne(x, y, r + 9) && orte.every(([a, b, q]) => Math.hypot(a - x, b - y) > q + r);
  orte.push([-66, 122, 17], [26, 48, 13], [50, 47, 5], [42, 47, 5], [58, 47, 5]); for (const l of STRASSEN) for (const p of entlang(l, 3)) orte.push([p.x, p.y, 2.4]);
  let k = 60;
  for (const [y0, n, breit] of [[56, 13, 160], [76, 14, 200], [98, 14, 230], [122, 12, 240], [148, 10, 260]] as const) for (let i = 0; i < n; i++) {
    k++; const x = -breit / 2 + (breit * (i + 0.5)) / n + 5 * (zufall(k) - 0.5), y = y0 + 5 * (zufall(k + 400) - 0.5) + (Math.abs(x) > 72 ? 14 : 0); if (!frei(x, y, 6)) continue;
    const l = 8 + 4 * zufall(k + 1), t = 6.4 + 1.4 * zufall(k + 2); orte.push([x, y, 6]);
    haus(netz, k, x, y, (zufall(k + 3) < 0.35 ? Math.PI / 2 : 0) + 0.16 * (zufall(k + 4) - 0.5), l, t, zufall(k + 5) < 0.4 ? 5.4 : 3.1, wand[Math.floor(zufall(k + 6) * wand.length)], dach[Math.floor(zufall(k + 7) * dach.length)], zufall(k + 8) < 0.16 ? 'dkFach' : 'dkStadt');
  }
  kirche(netz, -72, 122);
  // Wärterhaus auf der Mauer der Schleuse (erstes Haus des Plans)
  if (lage) { const w = h.buildings[0], x = (w.x0 + w.x1) / 2 - lage.dx, y = (w.y0 + w.y1) / 2 - lage.dy; haus(netz, 950, x, y, Math.PI / 2, w.y1 - w.y0, w.x1 - w.x0, 3.1, w.color, w.roof, 'dkStadt', lage.krone + 0.1);
    // Namensschild an der Wand zur Kammer
    const sch = schild('Schleuse Fördeby', 5.4, 0.62, '#f7f2e2', '#1f3f57'); sch.rotation.y = -Math.PI / 2; sch.position.set(x - (w.x1 - w.x0) / 2 - 0.12, lage.krone + 2.75, -y); g.add(sch); }
  netz.bauen(g);
  // ── Bäume: im Ort einzeln, am Hang Buchenwald ──
  const baeume: Bildbaum[] = [], gruen = ['#5f7a35', '#6c8a3c', '#4f6d30', '#77904a'];
  const baum = (x: number, y: number, hoch: number, i: number, strauch = false) => baeume.push({ x, y, z: hoehe(x, y) - 0.2, hoch, breit: hoch * (0.75 + 0.3 * zufall(i + 1)), t: zufall(i + 2), strauch, farbe: new THREE.Color(gruen[Math.floor(zufall(i + 3) * 4)]) });
  for (let i = 0; i < 260; i++) { const x = -140 + 280 * zufall(i + 1000), y = 47 + 125 * zufall(i + 1300); if (Math.abs(x) > 74 && y < ufer(x) + 26) continue; if (frei(x, y, 3.2)) { const st = zufall(i + 1600) < 0.4; baum(x, y, st ? 2.4 : 6 + 5 * zufall(i + 1700), i + 2000, st); orte.push([x, y, 1.5]); } }
  for (let i = 0; i < 1500; i++) { const x = -500 + 1000 * zufall(i + 5000), y = 150 + 340 * zufall(i + 7000), w = Math.sin(x * 0.014 + 1.3) + Math.sin(y * 0.019 + x * 0.006), rand = Math.abs(x) > 150 && y > ufer(x) + 34; if (w > 0.35 || (rand && w > -0.2)) if (frei(x, y, 4)) baum(x, y, 13 + 6 * zufall(i + 9000), i + 11000); }
  g.add(baueBildbaeume(baeume));
  // ── Enno vor der Schule ──
  const enno = new Figur({ jacke: '#e0a726', haar: '#e6e3dc', muetze: '#1d2f49', ohneWeste: true }); enno.bewege({ ...HALTUNG.stehen(0.6), schulterR: 0.95, ellbogenR: 1.5, weitR: 0.25 }, 10); enno.group.position.set(-4, KAI, -32.2); enno.group.rotation.y = -Math.PI / 2; g.add(enno.group);
  // ── andere Seite der Förde und ein paar Segel davor (weit weg, nur Bild) ──
  const fern: number[] = [], fi: number[] = [];
  for (let i = 0; i <= 90; i++) { const x = -3600 + 80 * i, hh = 16 + 13 * (Math.sin(i * 0.31) * 0.5 + Math.sin(i * 0.83 + 1) * 0.3 + 0.6), y = -2100 - 160 * Math.sin(i * 0.12); fern.push(x, -1, -y, x, hh, -y + 60); if (i < 90) { const a = 2 * i; fi.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fern, 3)); fg.setIndex(fi); fg.computeVertexNormals(); g.add(new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: '#7f988f', side: THREE.DoubleSide })));
  for (const [x, y, s] of [[-210, -620, 1], [90, -780, -1], [260, -540, 1], [-60, -980, 1], [420, -900, -1]]) for (const [a, b, hh] of [[0.2, -3.6 * s, 11], [0.3, 3.4 * s, 9]]) { const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute([x + a * s, 1.4, -y, x + b, 1.4, -y + 1, x + a * s, hh, -y], 3)); f.computeVertexNormals(); teile.push(farbig(f, '#fbfaf5')); }
  const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })); teile.forEach((t) => t.dispose()); m.castShadow = m.receiveShadow = true; g.add(m);
  return g;
}
