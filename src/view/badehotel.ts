import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Badehotel an der Dyvig: rotes Holz mit weißem Zierwerk, dunkle Dächer. Grundriss aus OpenStreetMap, Aufteilung der Fronten nach Fotos (nur als Vorlage),
// Höhen daraus geschätzt. Lage: x entlang der Wasserfront nach Osten, z zum Wasser, Ursprung an der Südwestecke.

type Topf = THREE.BufferGeometry[];
const TRAUFE = 6.3, ROT = '#a8262a', DACH = '#33383f', WEISS = '#f1efe9', GLAS = '#26303a', GRUEN = '#24594a', HECKE = '#5f7d47';

/** ein Mesh mit Farbe je Ecke: ein Zeichenaufruf für das ganze Haus */
export function badehotel(): THREE.Group {
  const toepfe = new Map<string, Topf>(), topf = (f: string) => toepfe.get(f) ?? toepfe.set(f, []).get(f)!;
  /** Haus mit Giebel zum Betrachter; stelle() setzt es an seinen Platz */
  const haus = (stelle: THREE.Matrix4) => {
    const dazu = (farbe: string, g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(n.attributes)) if (a !== 'position' && a !== 'normal') n.deleteAttribute(a); topf(farbe).push(n.applyMatrix4(stelle)); };
    const kasten = (farbe: string, x: number, y: number, z: number, b: number, h: number, t: number, dreh = 0) => dazu(farbe, new THREE.BoxGeometry(b, h, t).rotateZ(dreh).translate(x, y, z));
    /** Sprossenfenster mit Rahmen; auf der Front (z) oder, mit seite, auf einer Längswand (x) */
    const fenster = (x: number, y: number, z: number, b: number, h: number, sturz = false) => {
      kasten(WEISS, x, y, z + 0.04, b + 0.36, h + 0.36, 0.1); kasten(GLAS, x, y, z + 0.09, b, h, 0.06);
      kasten(WEISS, x, y, z + 0.13, 0.09, h, 0.04); kasten(WEISS, x, y + h * 0.12, z + 0.13, b, 0.08, 0.04);
      if (sturz) kasten(WEISS, x, y + h / 2 + 0.28, z + 0.08, b + 0.7, 0.2, 0.2);
    };
    const balkon = (x: number, y: number, z: number, b: number) => {
      kasten(WEISS, x, y, z + 0.35, b, 0.1, 0.7); kasten(WEISS, x, y + 1, z + 0.68, b, 0.1, 0.08);
      for (const s of [-1, 0, 1]) kasten(WEISS, x + (s * b) / 2, y + 0.5, z + 0.68, 0.09, 1, 0.08);
      for (const s of [-1, 1]) for (const w of [-1, 1]) kasten(WEISS, x + (s * b) / 4, y + 0.5, z + 0.68, Math.hypot(b / 2, 0.9), 0.07, 0.05, w * Math.atan2(0.9, b / 2));
    };
    /** Satteldach auf Wänden: Breite b, Tiefe t, First längs; Ortgang und Kreuz am vorderen Giebel weiß */
    const giebel = (x: number, z: number, b: number, t: number, traufe: number, steil: number, hinten = false) => {
      const first = traufe + (b / 2) * steil, lang = Math.hypot(b / 2, first - traufe), w = Math.atan2(first - traufe, b / 2);
      const form = new THREE.Shape([[-b / 2, -1], [b / 2, -1], [b / 2, traufe], [0, first], [-b / 2, traufe]].map(([p, q]) => new THREE.Vector2(p, q)));
      dazu(ROT, new THREE.ExtrudeGeometry(form, { depth: t, bevelEnabled: false }).translate(x, 0, z - t));
      for (const s of [-1, 1]) {
        dazu(DACH, new THREE.BoxGeometry(lang + 0.35, 0.16, t + 0.7).translate(s * -0.17, 0.09, 0).rotateZ(s * w).translate(x - (s * b) / 4, (traufe + first) / 2, z - t / 2));
        for (const [zz, da] of [[z + 0.38, true], [z - t - 0.38, hinten]] as const) if (da) dazu(WEISS, new THREE.BoxGeometry(lang + 0.4, 0.3, 0.08).translate(s * -0.17, 0, 0).rotateZ(s * w).translate(x - (s * b) / 4, (traufe + first) / 2, zz));
        kasten(WEISS, x, first + 0.35, z + 0.4, 0.07, 1.3, 0.06, s * 0.7);
      }
      kasten(WEISS, x, first + 0.7, z + 0.4, 0.1, 1.9, 0.08);
      return first;
    };
    return { kasten, fenster, balkon, giebel };
  };
  const lage = (x: number, z: number, dreh = 0) => new THREE.Matrix4().makeRotationY(dreh).setPosition(x, 0, z);

  // zwei Gruppen zu vier schmalen Giebeln: unten weiß verputzt, oben rotes Holz mit Balkontür
  const w = haus(lage(0, 0));
  for (const [x0, b, tief, front] of [[0, 5, 13.4, [0, 1.5, 1.5, 0]], [20, 4.5, 12.5, [-3.5, -3.5, -3.5, -3.5]]] as [number, number, number, number[]][]) front.forEach((z, i) => {
    const x = x0 + b * (i + 0.5);
    w.giebel(x, z, b, tief, TRAUFE, 0.95);
    w.kasten(WEISS, x, 1, z, b + 0.02, 4.1, 0.12); if (!x0 && !i) w.kasten(WEISS, 0, 1, z - tief / 2, 0.12, 4.1, tief);
    w.fenster(x, 4.75, z, 1.25, 2, true); w.balkon(x, 3.6, z, 1.9);
    for (const s of [-1, 1]) { w.fenster(x + s * b * 0.36, 5, z, 0.6, 0.9); w.fenster(x + s * b * 0.24, 1.5, z + 0.06, 1, 1.5); }
  });
  // großer Giebel zum Wasser, First nach Norden
  const m = haus(lage(43.75, 4.5)), b = 11.5;
  m.giebel(0, 0, b, 34, TRAUFE, 0.97, true);
  for (const s of [-1, 1]) {
    m.fenster(s * 3.6, 1.7, 0, 2, 1.9, true); m.fenster(s * 2.6, 5, 0, 1.3, 2.1, true); m.balkon(s * 2.6, 3.8, 0, 2);
    m.fenster(s * 4.7, 5.2, 0, 0.75, 1); m.fenster(s * 0.7, 5.2, 0, 0.75, 1); m.fenster(s * 2.1, 8.3, 0, 0.8, 0.9);
    m.kasten(WEISS, s * 0.55, 7.35, 0.06, 1.25, 0.24, 0.12, -s * 0.4);
  }
  m.kasten(WEISS, 0, 3.35, 0.03, b, 0.12, 0.08); m.kasten(WEISS, 0, 10, 0.1, 1, 0.12, 0.2);
  // Vordach über der Tür
  const vordach = (t: ReturnType<typeof haus>, x: number) => { t.kasten(GLAS, x, 1.1, 0.05, 1.5, 2.2, 0.08); for (const s of [-1, 1]) { t.kasten(WEISS, x + s * 1.3, 1.1, 1.3, 0.14, 2.3, 0.14); t.kasten(WEISS, x + s * 0.95, 1.1, 0.06, 0.3, 2.3, 0.12); t.kasten(DACH, x + s * 0.8, 2.75, 0.75, 2.1, 0.12, 1.7, -s * 0.75); t.kasten(WEISS, x + s * 0.8, 2.72, 1.62, 2.1, 0.2, 0.06, -s * 0.75); } };
  vordach(m, 0);
  // Ostseite des großen Giebels, soweit er vorspringt
  const mo = haus(lage(49.5, 0.9, Math.PI / 2)); for (const s of [-1, 1]) { mo.fenster(s * 1.7, 1.7, 0, 1.4, 1.9, true); mo.fenster(s * 1.7, 5, 0, 1, 1.2); }
  // Ostflügel: First quer dazu, Giebel nach Osten
  const o = haus(lage(64.5, -8.1, Math.PI / 2));
  o.giebel(0, 0, 10.8, 18, TRAUFE, 0.97);
  for (const x of [-3.5, 0, 3.5]) { o.fenster(x, 1.7, 0, 1.6, 1.9, true); if (x) o.fenster(x, 5.1, 0, 0.9, 1); }
  o.fenster(0, 5, 0, 1.4, 2.1, true); o.balkon(0, 3.8, 0, 2); for (const s of [-1, 1]) { o.fenster(s * 1.8, 8.3, 0, 0.8, 0.9); o.kasten(WEISS, s * 0.5, 9.1, 0.06, 1.1, 0.2, 0.12, -s * 0.4); }
  const f = haus(lage(57, -2.7));
  for (const x of [-6, -3.9, 1.8, 4, 6.2]) f.fenster(x, 1.7, 0, 1.3, 1.9, true);
  for (const x of [-6, -3.6, -1.2, 1.2, 3.6, 6]) f.fenster(x, 5.05, 0, 0.95, 1.2);
  vordach(f, -1.2);
  // Schornstein, Dachgauben (kleine weiße Spitzen), Hecke mit Rosen und Sonnenschirme auf der Terrasse
  f.kasten(WEISS, 0.5, 12, -5.4, 0.9, 2.4, 0.9);
  for (const x of [-4.5, -1.5, 1.5, 4.5]) f.kasten(WEISS, x, 8.6, -1.9, 0.5, 0.75, 0.3, Math.PI / 4);
  w.kasten(HECKE, 27, 0.4, 7.2, 22, 1.1, 0.8);
  for (const x of [23, 27.5, 32]) { w.kasten(WEISS, x, 1.2, 3, 0.07, 2.6, 0.07); const t = new THREE.ConeGeometry(1.7, 0.7, 8).toNonIndexed().translate(x, 2.6, 3); t.deleteAttribute('uv'); topf(GRUEN).push(t); }

  const alle: Topf = [], c = new THREE.Color();
  for (const [farbe, teile] of toepfe) for (const t of teile) {
    c.set(farbe); const n = t.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    t.setAttribute('color', new THREE.BufferAttribute(a, 3)); alle.push(t);
  }
  const mesh = new THREE.Mesh(mergeGeometries(alle), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })), g = new THREE.Group();
  alle.forEach((t) => t.dispose()); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  return g;
}
