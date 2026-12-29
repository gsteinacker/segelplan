import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hoeheAt, type Harbor } from '../hafen/harbor';
import { nachtlampe } from './promenade';

// Gastronomie am Hafen: Tische mit Gästen, Schirme, Budenfronten mit Markise, Glasvorbau, Strandkörbe. Lage aus dem Hafenplan (dort steht die Herkunft),
// Gäste, Farben der Kleidung und Aufschriften erfunden. Alles ruht und wird nach Werkstoff zusammengefasst: höchstens vier Zeichenaufrufe je Hafen und einer je Schild.

type P = [number, number];
/** Punkte in m im Plan; „dreh“ in Grad gegen den Uhrzeigersinn von Ost */
export type Gastro =
  /** Reihe(n) von Tischen: n Stück im Schritt a, dazu m Reihen im Schritt b */
  | { art: 'tische'; x: number; y: number; n: number; a: P; m?: number; b?: P; platte: string; /** Bierbänke statt Stühle */ baenke?: true; /** jeder wievielte Tisch einen Schirm hat */ schirme?: number; schirm?: string; /** Anteil besetzter Plätze */ gaeste: number }
  /** Ladenfront von p nach q, Blick nach rechts der Linie: Fenster, Markise, Schild */
  | { art: 'front'; p: P; q: P; text: string; farbe: string }
  /** Glasvorbau mit weißen Sprossen auf diesem Umriss */
  | { art: 'glas'; pts: P[]; h: number }
  /** quadratisches Zeltdach auf vier Pfosten, Kantenlänge b, Mitte x, y */
  | { art: 'zeltdach'; x: number; y: number; b: number; dreh: number; farbe: string }
  /** Windschutz aus Glas entlang der Linie */
  | { art: 'windschutz'; line: P[] }
  /** Lichterkette zwischen Masten entlang der Linie */
  | { art: 'lichterkette'; line: P[] }
  | { art: 'strandkoerbe'; orte: P[]; dreh: number }
  /** Leute, die anstehen: n Stück ab Punkt x, y im Schritt a */
  | { art: 'schlange'; x: number; y: number; n: number; a: P };

const JACKEN = ['#2f5d8a', '#c9c3b4', '#a63d36', '#e6e2d8', '#3f4a52', '#d9a23b', '#5d7f62', '#7a4d6b', '#8fb3c9', '#1f2f45'], HAARE = ['#3a2a1e', '#6b4a2c', '#b9935a', '#c9c6bf', '#1e1a18', '#8a5a34'];
const HOLZ = '#8a6a48', EISEN = '#3a3f42', WEISS = '#f1efe8', GEFLECHT = '#d8c39a', GLAS = '#26303a';

export function buildGastro(h: Harbor): THREE.Group {
  const g = new THREE.Group(); g.name = 'gastro';
  const top = h.areas.find((a) => a.kind === 'land')?.top ?? 1.3, bunt: THREE.BufferGeometry[] = [], glas: THREE.BufferGeometry[] = [], licht: THREE.BufferGeometry[] = [], scheiben: THREE.BufferGeometry[] = [], c = new THREE.Color();
  let saat = 7; const zufall = () => { saat = (saat * 16807) % 2147483647; return saat / 2147483647; }, eins = <T,>(l: T[]) => l[Math.floor(zufall() * l.length)];
  const boden = (x: number, y: number) => top + 0.02 + hoeheAt(h.hoehen, x, y);
  const nackt = (t: THREE.BufferGeometry) => { const n = t.index ? t.toNonIndexed() : t; if (n !== t) t.dispose(); n.deleteAttribute('uv'); return n; };
  /** Teil einfärben und an Ort und Richtung stellen */
  const dazu = (farbe: string, geo: THREE.BufferGeometry, x: number, y: number, w = 0, z = boden(x, y)) => {
    const n = nackt(geo).rotateY(w).translate(x, z, -y), q = n.getAttribute('position').count, a = new Float32Array(3 * q); c.set(farbe);
    for (let i = 0; i < q; i++) c.toArray(a, 3 * i);
    n.setAttribute('color', new THREE.BufferAttribute(a, 3)); bunt.push(n);
  };
  const quader = (l: number, hoch: number, b: number, x: number, y: number, z: number) => new THREE.BoxGeometry(l, hoch, b).translate(x, y, z);

  /** Mensch in Blickrichtung w: sitzend (Sitzhöhe 0,46 m) oder stehend, aus einfachen Körpern */
  const mensch = (x: number, y: number, w: number, sitzt: boolean) => {
    const jacke = eins(JACKEN), hose = eins(['#26323f', '#4a5560', '#8a7a62', '#2a2a2c']), s = 0.93 + 0.1 * zufall(), becken = sitzt ? 0.5 : 0.86, vor = sitzt ? 0.04 + 0.16 * zufall() : 0, z = boden(x, y);
    const teil = (f: string, t: THREE.BufferGeometry) => dazu(f, t.scale(s, sitzt ? 1 : s, s), x, y, w, z);
    teil(jacke, new THREE.CylinderGeometry(0.15, 0.13, 0.54, 8).scale(0.75, 1, 1.2).translate(0, 0.27, 0).rotateZ(-vor).translate(0, becken, 0));
    const kx = Math.sin(vor) * 0.72, ky = becken + 0.72;
    teil(eins(['#dca983', '#d59a78', '#c98f6c', '#e6b896']), new THREE.IcosahedronGeometry(0.115, 1).scale(0.95, 1.15, 0.88).translate(kx + 0.01, ky, 0));
    teil(eins(HAARE), new THREE.SphereGeometry(0.125, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 1.1, 0.95).rotateZ(0.4).translate(kx - 0.01, ky + 0.02, 0));
    for (const b of [-0.09, 0.09]) if (sitzt) { teil(hose, quader(0.44, 0.13, 0.13, 0.2, 0.5, b)); teil(hose, quader(0.11, 0.46, 0.11, 0.4, 0.23, b)); } else teil(hose, quader(0.14, 0.88, 0.13, 0, 0.44, b));
    for (const b of [-1, 1]) if (sitzt) { teil(jacke, new THREE.BoxGeometry(0.09, 0.3, 0.09).rotateZ(0.5).translate(0.1, becken + 0.35, b * 0.2)); teil(jacke, quader(0.26, 0.08, 0.08, 0.28, becken + 0.24, b * 0.17)); } else teil(jacke, quader(0.1, 0.56, 0.1, 0.02, 1.08, b * 0.21));
  };
  const schirm = (x: number, y: number, farbe: string) => {
    dazu(EISEN, new THREE.CylinderGeometry(0.03, 0.03, 2.5, 6).translate(0, 1.25, 0), x, y); dazu(EISEN, new THREE.CylinderGeometry(0.3, 0.32, 0.08, 8).translate(0, 0.04, 0), x, y);
    dazu(farbe, new THREE.ConeGeometry(1.55, 0.5, 8, 1, true).translate(0, 2.55, 0), x, y); dazu(farbe, new THREE.CylinderGeometry(1.55, 1.55, 0.16, 8, 1, true).translate(0, 2.23, 0), x, y);
  };
  const flaeche = (z: THREE.BufferGeometry[], a: P, b: P, za: number, zb: number, unten: number) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); z.push(nackt(new THREE.BoxGeometry(l, zb - za, 0.04).rotateY(Math.atan2(b[1] - a[1], b[0] - a[0])).translate((a[0] + b[0]) / 2, unten + (za + zb) / 2, -(a[1] + b[1]) / 2))); };

  for (const e of h.gastro ?? []) {
    if (e.art === 'tische') for (let j = 0; j < (e.m ?? 1); j++) for (let i = 0; i < e.n; i++) {
      // Platte quer zur Reihe, ein wenig verrückt wie im Betrieb
      const x = e.x + e.a[0] * i + (e.b?.[0] ?? 0) * j + 0.1 * (zufall() - 0.5), y = e.y + e.a[1] * i + (e.b?.[1] ?? 0) * j + 0.1 * (zufall() - 0.5), w = Math.atan2(e.a[1], e.a[0]) + Math.PI / 2 + 0.06 * (zufall() - 0.5), co = Math.cos(w), si = Math.sin(w);
      const ort = (l: number, q: number): P => [x + l * co - q * si, y + l * si + q * co];
      dazu(e.platte, quader(1.5, 0.05, 0.75, 0, 0.74, 0), x, y, w);
      for (const s of [-0.6, 0.6]) dazu(EISEN, quader(0.06, 0.72, 0.6, s, 0.36, 0), x, y, w);
      for (const s of [-1, 1]) {
        if (e.baenke) { dazu(e.platte, quader(1.5, 0.05, 0.28, 0, 0.44, s * 0.68), x, y, w); for (const k of [-0.6, 0.6]) dazu(EISEN, quader(0.05, 0.42, 0.24, k, 0.21, s * 0.68), x, y, w); }
        for (const k of [-0.4, 0.4]) {
          const [sx, sy] = ort(k, -s * 0.72);
          if (!e.baenke) { dazu(HOLZ, quader(0.44, 0.05, 0.44, k, 0.44, s * 0.72), x, y, w); dazu(HOLZ, quader(0.44, 0.44, 0.04, k, 0.7, s * 0.95), x, y, w); for (const q of [-0.19, 0.19]) dazu(EISEN, quader(0.04, 0.44, 0.4, k + q, 0.22, s * 0.72), x, y, w); }
          if (zufall() < e.gaeste) { mensch(sx, sy, w + (s * Math.PI) / 2, true); dazu(eins(['#e0a83a', WEISS, '#f3e3b0', '#7a4a2a']), new THREE.CylinderGeometry(0.035, 0.03, 0.16, 6).translate(k * 0.8, 0.85, s * 0.2), x, y, w); }
        }
      }
      if (e.schirme && (i + j) % e.schirme === 0) schirm(...ort(0, 1.25 * (e.baenke ? 0 : 1)), e.schirm ?? WEISS);
    }
    if (e.art === 'strandkoerbe') for (const [x, y] of e.orte) {
      const w = (e.dreh * Math.PI) / 180 + 0.7 * (zufall() - 0.5), streifen = eins(['#3f6f9f', '#b5473c', '#4f7f62']);
      dazu(GEFLECHT, quader(0.75, 0.5, 1.25, 0.1, 0.25, 0), x, y, w); dazu(streifen, quader(0.6, 0.1, 1.1, 0.14, 0.54, 0), x, y, w);
      dazu(GEFLECHT, new THREE.BoxGeometry(0.1, 1.15, 1.25).rotateZ(0.12).translate(-0.3, 1.0, 0), x, y, w); dazu(streifen, new THREE.BoxGeometry(0.04, 0.8, 1.08).rotateZ(0.12).translate(-0.22, 0.95, 0), x, y, w);
      for (const s of [-1, 1]) dazu(GEFLECHT, quader(0.62, 1.0, 0.05, 0.02, 1.04, s * 0.61), x, y, w); dazu(streifen, new THREE.BoxGeometry(0.85, 0.05, 1.3).rotateZ(-0.15).translate(0.06, 1.6, 0), x, y, w);
    }
    if (e.art === 'schlange') for (let i = 0; i < e.n; i++) mensch(e.x + e.a[0] * i + 0.25 * (zufall() - 0.5), e.y + e.a[1] * i + 0.25 * (zufall() - 0.5), Math.atan2(-e.a[1], -e.a[0]) + 0.8 * (zufall() - 0.5), false);
    if (e.art === 'zeltdach') {
      const w = (e.dreh * Math.PI) / 180, z = boden(e.x, e.y), r = e.b / 2;
      for (const u of [-1, 1]) for (const v of [-1, 1]) dazu(WEISS, quader(0.09, 2.5, 0.09, u * (r - 0.1), 1.25, v * (r - 0.1)), e.x, e.y, w, z);
      dazu(e.farbe, new THREE.ConeGeometry(r * Math.SQRT2, 1.5, 4, 1, true).rotateY(Math.PI / 4).translate(0, 3.25, 0), e.x, e.y, w, z);
      for (const s of [-1, 1]) { dazu(e.farbe, quader(e.b, 0.28, 0.03, 0, 2.38, s * r), e.x, e.y, w, z); dazu(e.farbe, quader(0.03, 0.28, e.b, s * r, 2.38, 0), e.x, e.y, w, z); }
    }
    if (e.art === 'windschutz') for (let i = 0; i + 1 < e.line.length; i++) {
      const [a, b] = [e.line[i], e.line[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 2)), z = boden(...a);
      flaeche(glas, a, b, 0.1, 1.5, z); for (let k = 0; k <= n; k++) dazu(WEISS, quader(0.07, 1.55, 0.07, 0, 0.78, 0), a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, 0, z);
    }
    if (e.art === 'lichterkette') for (let i = 0; i + 1 < e.line.length; i++) {
      const [a, b] = [e.line[i], e.line[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 0.9), z = boden(...a);
      for (const p of i ? [b] : [a, b]) dazu(EISEN, quader(0.08, 3.1, 0.08, 0, 1.55, 0), p[0], p[1], 0, z);
      for (let k = 0; k <= n; k++) { const t = k / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, d = 3 - 0.45 * 4 * t * (1 - t); licht.push(nackt(new THREE.SphereGeometry(0.06, 6, 4).translate(x, z + d, -y))); if (k < n) dazu(EISEN, quader(l / n, 0.015, 0.015, l / n / 2, d + 0.06, 0), x, y, Math.atan2(b[1] - a[1], b[0] - a[0]), z); }
    }
    if (e.art === 'glas') {
      const z = Math.min(...e.pts.map((p) => boden(...p))), form = new THREE.Shape(e.pts.map(([x, y]) => new THREE.Vector2(x, y)));
      glas.push(nackt(new THREE.ShapeGeometry(form).rotateX(-Math.PI / 2).translate(0, z + e.h, 0)));
      e.pts.forEach((a, i) => {
        const b = e.pts[(i + 1) % e.pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 1.4)), w = Math.atan2(b[1] - a[1], b[0] - a[0]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        flaeche(glas, a, b, 0.6, e.h, z); dazu(WEISS, quader(l, 0.6, 0.12, 0, 0.3, 0), mx, my, w, z); dazu(WEISS, quader(l, 0.14, 0.16, 0, e.h, 0), mx, my, w, z);
        for (let k = 0; k < n; k++) dazu(WEISS, quader(0.08, e.h, 0.08, 0, e.h / 2, 0), a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, 0, z);
      });
      // Dachsprossen von der ersten zur gegenüberliegenden Kante
      if (e.pts.length === 4) for (let k = 1; k < 12; k++) { const t = k / 12, [p, q, r, s] = e.pts, a: P = [p[0] + (s[0] - p[0]) * t, p[1] + (s[1] - p[1]) * t], b: P = [q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]; dazu(WEISS, quader(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.07, 0.07, 0, e.h + 0.02, 0), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[1] - a[1], b[0] - a[0]), z); }
    }
    if (e.art === 'front') {
      const l = Math.hypot(e.q[0] - e.p[0], e.q[1] - e.p[1]), w = Math.atan2(e.q[1] - e.p[1], e.q[0] - e.p[0]), x = (e.p[0] + e.q[0]) / 2, y = (e.p[1] + e.q[1]) / 2, z = boden(x, y);
      const teil = (f: string, t: THREE.BufferGeometry) => dazu(f, t, x, y, w, z);
      // +z zeigt vom Haus weg: rechts der Linie
      teil(WEISS, quader(l * 0.94, 1.5, 0.08, 0, 1.55, 0.06)); scheiben.push(nackt(quader(l * 0.88, 1.3, 0.06, 0, 1.55, 0.1)).rotateY(w).translate(x, z, -y)); teil(HOLZ, quader(l * 0.94, 0.8, 0.3, 0, 0.4, 0.15));
      const n = Math.round(l / 0.5); for (let k = 0; k < n; k++) teil(k % 2 ? WEISS : e.farbe, new THREE.BoxGeometry(l / n, 0.04, 1.7).rotateX(0.32).translate(-l / 2 + (k + 0.5) * (l / n), 2.55, 0.85));
      for (let k = 0.5; k < l / 2; k++) licht.push(nackt(new THREE.SphereGeometry(0.07, 6, 4).translate(-l / 2 + k * 2, 2.25, 1.5).rotateY(w).translate(x, z, -y)));
      const bild = document.createElement('canvas'); bild.width = 512; bild.height = 96; const k = bild.getContext('2d')!;
      k.fillStyle = e.farbe; k.fillRect(0, 0, 512, 96); k.fillStyle = '#fbf7ea'; k.font = '600 62px Georgia, serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(e.text, 256, 52, 480);
      const t = new THREE.CanvasTexture(bild); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const schild = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.64).translate(0, 3.05, 0.12).rotateY(w).translate(x, z, -y), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 })); g.add(schild);
    }
  }
  const netz = (teile: THREE.BufferGeometry[], mat: THREE.Material, schatten: boolean) => { if (!teile.length) return; const m = new THREE.Mesh(mergeGeometries(teile), mat); m.castShadow = schatten; m.receiveShadow = true; g.add(m); teile.forEach((t) => t.dispose()); };
  netz(bunt, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }), true);
  netz(glas, new THREE.MeshStandardMaterial({ color: '#b9d0d6', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }), false);
  netz(licht, nachtlampe(), false); netz(scheiben, nachtlampe(GLAS, 0.4), false);
  return g;
}
