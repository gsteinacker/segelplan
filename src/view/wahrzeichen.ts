import * as THREE from 'three';
import { eisturm, giebelreihe, treppenkirche } from './giebelreihe';
import { badehotel } from './badehotel';
import { elbphilharmonie } from './elbphilharmonie';
import { speicherstadt, wasserschloss } from './speicherstadt';
import { columbus, klimahaus, segelturm } from './bremerhaven';
import { werft } from './werft';
import { baueStadtmauer } from './stadtmauer';
import { steinMaterial } from './stein';
import { dachMaterial, satteldach, wandGeometrie, wandMaterial } from './mauerwerk';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { felsHoehe, type Wahrzeichen } from '../hafen/harbor';
import { SEE } from './brandung';
import { FENSTERLICHT } from './mauerwerk';
import { angestrahlt as belegt } from '../hafen/angestrahlt';

// Wahrzeichen, an denen man einen Hafen erkennt: Amphitheater, Werftkräne, Glockenturm. Maße nach veröffentlichten Angaben, soweit im
// Plan vermerkt (plans/index.ts), Form stark vereinfacht. Nachts angestrahlt nur, wo es belegt ist (src/hafen/angestrahlt.ts); Farben und Helligkeit sind Darstellung.

/** nachts von selbst leuchtend; `farbe` ist ein GLSL-Ausdruck */
function angestrahlt(m: THREE.MeshStandardMaterial, farbe: string, schluessel: string): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (s) => {
    s.uniforms.uNacht = FENSTERLICHT; s.uniforms.uZeit = SEE.uZeit;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHoehe;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vHoehe = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHoehe; uniform float uNacht; uniform float uZeit;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += (${farbe}) * uNacht;`);
  };
  m.customProgramCacheKey = () => `wahrzeichen-${schluessel}`;
  return m;
}

/** Außenmauer aus 72 Jochen: je zwei Bogenreihen und darüber ein Rechteckfenster, alles echte Öffnungen (man sieht hindurch) */
function arena(w: Extract<Wahrzeichen, { art: 'arena' }>): THREE.Group {
  const g = new THREE.Group(), n = 72, dick = 2.2, teile: THREE.BufferGeometry[] = [];
  const ort = (t: number) => new THREE.Vector2((w.l / 2) * Math.cos(t), (w.b / 2) * Math.sin(t));
  for (let i = 0; i < n; i++) {
    const a = ort((i / n) * 2 * Math.PI), b = ort(((i + 1) / n) * 2 * Math.PI), l = a.distanceTo(b), m = l / 2, r = l * 0.29;
    const s = new THREE.Shape([[0, 0], [l, 0], [l, w.h], [0, w.h]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (const [unten, hoch] of [[0.04, 0.27], [0.37, 0.25]]) {
      const p = new THREE.Path(), y0 = w.h * unten, y1 = y0 + w.h * hoch - r;
      p.moveTo(m - r, y0); p.lineTo(m - r, y1); p.absarc(m, y1, r, Math.PI, 0, true); p.lineTo(m + r, y0); p.closePath();
      s.holes.push(p);
    }
    const f = new THREE.Path(), y = w.h * 0.76, br = l * 0.18, ho = w.h * 0.11;
    f.moveTo(m - br, y); f.lineTo(m - br, y + ho); f.lineTo(m + br, y + ho); f.lineTo(m + br, y); f.closePath();
    s.holes.push(f);
    const joch = new THREE.ExtrudeGeometry(s, { depth: dick, bevelEnabled: false, curveSegments: 5 });
    joch.rotateY(Math.atan2(b.y - a.y, b.x - a.x)); joch.translate(a.x, 0, -a.y);
    teile.push(joch);
    // Gesimse zwischen den Geschossen
    for (const h of [0.34, 0.68, 0.985]) {
      const q = new THREE.BoxGeometry(l + 0.3, 0.55, 0.7).toNonIndexed(); q.translate(m, w.h * h, 0);
      q.rotateY(Math.atan2(b.y - a.y, b.x - a.x)); q.translate(a.x, 0, -a.y); teile.push(q);
    }
  }
  // von unten angestrahlt: am Fuß jedes Geschosses am hellsten
  const stein = angestrahlt(new THREE.MeshStandardMaterial({ color: '#ddd0b2', side: THREE.DoubleSide, roughness: 0.95 }),
    `diffuseColor.rgb * vec3(1.0, 0.66, 0.34) * (0.22 + 0.5 * pow(1.0 - fract(vHoehe / ${(w.h * 0.34).toFixed(2)}), 1.5))`, 'arena');
  const mauer = new THREE.Mesh(mergeGeometries(teile.map((q) => (q.index ? q.toNonIndexed() : q))), stein);
  teile.forEach((q) => q.dispose());
  mauer.castShadow = true;
  g.add(mauer);
  return g;
}

/** Werftkran auf Portal: vier Kastenbeine, Turm und Ausleger als Fachwerk, Maschinenhaus, Führerhaus, Gegengewicht, Seil und Haken; Ausleger zeigt nach +x.
 *  Höhe aus dem Plan, die übrigen Maße geschätzt */
function kran(w: Extract<Wahrzeichen, { art: 'kran' }>, nr: number): THREE.Group {
  type V = [number, number, number];
  const teile: THREE.BufferGeometry[] = [], dunkel: THREE.BufferGeometry[] = [];
  const stab = (a: V, b: V, d: number, wohin = teile) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B);
    const q = new THREE.BoxGeometry(d, l, d);
    q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
    q.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
    wohin.push(q);
  };
  const kasten = (l: number, h: number, b: number, x: number, y: number, z: number, wohin = teile) => wohin.push(new THREE.BoxGeometry(l, h, b).translate(x, y, z));
  /** Fachwerk zwischen zwei Vierecken: Gurte, Riegel und Diagonalen in jedem Feld */
  const fachwerk = (von: V[], bis: V[], felder: number, gurt: number, strebe: number) => {
    const p = (i: number, t: number): V => [0, 1, 2].map((k) => von[i][k] + (bis[i][k] - von[i][k]) * t) as V;
    for (let i = 0; i < 4; i++) {
      stab(von[i], bis[i], gurt); const j = (i + 1) % 4;
      for (let f = 0; f < felder; f++) { const a = f / felder, b = (f + 1) / felder; stab(p(i, b), p(j, b), strebe); if (f % 2) stab(p(i, a), p(j, b), strebe); else stab(p(j, a), p(i, b), strebe); }
    }
  };
  const viereck = (y: number, r: number): V[] => [[-r, y, -r], [r, y, -r], [r, y, r], [-r, y, r]];
  const p = w.h * 0.26, t = w.h * 0.56, s = 5;
  // Portal: Fahrwerke, Beine, Riegel, Bühne mit Geländer
  for (const z of [-s, s]) { kasten(3.4, 1.1, 1.3, -s, 0.55, z, dunkel); kasten(3.4, 1.1, 1.3, s, 0.55, z, dunkel); kasten(2 * s, 0.9, 0.7, 0, 2.6, z); }
  for (const x of [-s, s]) for (const z of [-s, s]) stab([x, 1, z], [x * 0.62, p, z * 0.62], 1.25);
  kasten(8, 1.3, 8, 0, p, 0); for (const q of [-3.9, 3.9]) { kasten(7.9, 0.1, 0.1, 0, p + 1.7, q); kasten(0.1, 0.1, 7.9, q, p + 1.7, 0); }
  fachwerk(viereck(p + 0.6, 2.4), viereck(t, 1.9), 4, 0.5, 0.24);
  // Drehkranz, Maschinenhaus mit Fensterband, Führerhaus vorn, Gegengewicht hinten
  teile.push(new THREE.CylinderGeometry(3, 3, 0.9, 20).translate(0, t + 0.4, 0));
  kasten(9, 3.6, 4.8, -2.6, t + 2.7, 0); kasten(9.3, 0.3, 5.1, -2.6, t + 4.6, 0, dunkel); kasten(6, 0.9, 4.9, -2.6, t + 3.3, 0, dunkel);
  kasten(2.2, 2.4, 2, 2.6, t + 2.1, 3, teile); kasten(2.3, 1.1, 2.1, 2.7, t + 2.5, 3, dunkel); kasten(2.6, 3, 5, -8, t + 2.4, 0, dunkel);
  // Bock über dem Haus, Ausleger, Abspannung
  const spitze: V = [w.h * 0.72, w.h, 0], bock: V = [-2.4, t + 12, 0];
  for (const z of [-1.7, 1.7]) { stab([0.8, t + 4.4, z], bock, 0.45); stab([-6, t + 4.4, z], bock, 0.4); }
  const fuss: V[] = [[1.6, t + 3, -1.6], [1.6, t + 3, 1.6], [0.6, t + 5, 1.6], [0.6, t + 5, -1.6]], ende: V[] = [-0.4, 0.4, 0.4, -0.4].map((z, i) => [spitze[0], spitze[1] - (i < 2 ? 0.8 : 0), z]);
  fachwerk(fuss, ende, 9, 0.36, 0.17);
  for (const z of [-0.6, 0.6]) stab([bock[0], bock[1], z], [spitze[0], spitze[1], z * 0.6], 0.14, dunkel);
  const haken = p * 0.9; for (const z of [-0.25, 0.25]) stab([spitze[0], spitze[1] - 0.5, z], [spitze[0], haken + 1.4, z], 0.09, dunkel); kasten(0.9, 1.5, 0.7, spitze[0], haken + 0.7, 0, dunkel);
  const f = (nr * 0.137) % 1;
  // Langsamer Farbwechsel, jeder Kran versetzt. Scheinwerfer von unten: am Portal und am Turmfuß am hellsten, nach oben schwächer, und jede Fläche nach ihrer Richtung verschieden hell
  const m = angestrahlt(new THREE.MeshStandardMaterial({ color: ['#c9a227', '#4d7fa8', '#b9bdc0'][nr % 3], roughness: 0.7 }),
    `(0.5 + 0.5 * cos(6.2832 * (uZeit * 0.02 + ${f.toFixed(3)} + vec3(0.0, 0.33, 0.67)))) * (0.12 + 0.5 * exp(-fract(vHoehe / ${(w.h * 0.3).toFixed(2)}) * 1.6)) * (0.3 + 0.9 * abs(normal.x) + 0.35 * max(0.0, -normal.y))`, `kran-${nr}`);
  const g = new THREE.Group();
  for (const [liste, stoff] of [[teile, m], [dunkel, new THREE.MeshStandardMaterial({ color: '#3a4046', roughness: 0.85 })]] as const) {
    const k = new THREE.Mesh(mergeGeometries(liste.map((q) => (q.index ? q.toNonIndexed() : q))), stoff); k.castShadow = true; g.add(k); liste.forEach((q) => q.dispose());
  }
  return g;
}

/** Glockenturm nach venezianischem Vorbild: Schaft, offene Glockenstube, Würfel, Pyramide, Figur auf der Spitze */
/** Holländische Windmühle: runder Turm, Galerie, drehbare Haube, vier Gatterfluegel (stehen still). Maße der Teile geschätzt */
/** Hafenkran mit Tretrad: rundes Bretterhaus, darüber das drehbare Dach mit schrägem Ausleger. Gliederung geschätzt */
function tretkran(w: Extract<Wahrzeichen, { art: 'tretkran' }>): THREE.Group {
  const { b, h } = w, r = b / 2, y1 = h * 0.42, balken = (x0: number, y0: number, x1: number, y2: number, d: number, z = 0) => { const l = Math.hypot(x1 - x0, y2 - y0); return new THREE.BoxGeometry(l, d, d).rotateZ(Math.atan2(y2 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y2) / 2, z); };
  return netze(new THREE.Group(), [
    [[new THREE.CylinderGeometry(r * 0.94, r, y1 + 1, 24).translate(0, (y1 - 1) / 2, 0)], '#7d6248'],
    [[...Array.from({ length: 12 }, (_, i) => new THREE.BoxGeometry(0.18, y1, 0.14).translate(0, y1 / 2, r * 0.98).rotateY((i * Math.PI) / 6)), new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.3, 24).translate(0, y1, 0),
      balken(-r * 0.7, y1 + 0.3, r * 2.5, h, 0.42, 0.45), balken(-r * 0.7, y1 + 0.3, r * 2.5, h, 0.42, -0.45), balken(r * 0.6, y1 * 0.95, r * 1.7, y1 + (h - y1) * 0.72, 0.28), new THREE.CylinderGeometry(0.4, 0.4, 0.9, 12).rotateX(Math.PI / 2).translate(r * 2.45, h - 0.1, 0)], '#4d3b2c'],
    [[new THREE.ConeGeometry(r * 1.16, h * 0.4, 24).translate(0, y1 + h * 0.2, 0)], '#5b5148'],
    [[new THREE.CylinderGeometry(0.05, 0.05, h * 0.55, 6).translate(r * 2.6, h * 0.72, 0), new THREE.BoxGeometry(0.35, 0.5, 0.35).translate(r * 2.6, h * 0.44, 0)], '#2b2723'],
  ]);
}

/** Stadttor aus Backstein mit Treppengiebeln und Durchfahrt (Nordertor Flensburg). Stufen, Blenden und Höhen geschätzt */
function torhaus(w: Extract<Wahrzeichen, { art: 'torhaus' }>): THREE.Group {
  const { l, b, h } = w, traufe = h * 0.46, stufen = 6, br = Math.min(3.6, l * 0.27), kaempfer = 2.6, a = l / 2;
  const tor = () => { const p = new THREE.Path(); p.moveTo(-br / 2, -0.9); p.lineTo(br / 2, -0.9); p.lineTo(br / 2, kaempfer); p.absarc(0, kaempfer, br / 2, 0, Math.PI, false); p.lineTo(-br / 2, -0.9); return p; };
  const haus = new THREE.Shape([[-a, -1], [a, -1], [a, traufe], [-a, traufe]].map(([x, y]) => new THREE.Vector2(x, y))); haus.holes.push(tor());
  const pts: [number, number][] = []; for (let i = 0; i <= stufen; i++) { const x = a * (1 - i / (stufen + 0.6)), y = traufe + ((h - traufe) * (i + 0.6)) / (stufen + 0.6); pts.push([x, y], [a * (1 - (i + 1) / (stufen + 0.6)), y]); }
  const rand = pts.slice(0, -1).concat([[a * 0.06, h]]), giebel = new THREE.Shape([[a, traufe - 0.02], ...rand, ...[...rand].reverse().map(([x, y]): [number, number] => [-x, y]), [-a, traufe - 0.02]].map(([x, y]) => new THREE.Vector2(x, y)));
  const dach = new THREE.Shape([[-a * 0.98, traufe], [a * 0.98, traufe], [0, h * 0.93]].map(([x, y]) => new THREE.Vector2(x, y)));
  const tiefe = (s: THREE.Shape, d: number, z: number) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, z);
  const blenden: THREE.BufferGeometry[] = []; for (const z of [1, -1]) for (const [y, n, hoch] of [[traufe * 0.72, 3, 1.2], [traufe + 0.7, 3, 1.5], [traufe + (h - traufe) * 0.42, 2, 1.5]]) for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * l * 0.2; if (y < traufe && Math.abs(x) < br * 0.6) continue; blenden.push(new THREE.BoxGeometry(1.05, hoch, 0.08).translate(x, y + hoch / 2, z * (b / 2 + 0.02))); }
  return netze(new THREE.Group(), [[[tiefe(haus, b, -b / 2), tiefe(giebel, 0.7, b / 2 - 0.7), tiefe(giebel, 0.7, -b / 2)], w.wand], [[tiefe(dach, b - 1.4, -b / 2 + 0.7)], w.dach], [blenden, '#e6dfd0']]);
}

/** Kompagnietor in Flensburg: Traufenhaus mit Zwerchgiebel, Durchfahrt links der Mitte (von der Schiffbrücke gesehen). Grundriss aus OpenStreetMap,
 *  Gliederung und Höhen nach einem Foto (Wikimedia Commons, „Kompagnietor Flensburg2007“) geschätzt */
function kompagnietor(w: Extract<Wahrzeichen, { art: 'kompagnietor' }>): THREE.Group {
  const { l, b, h } = w, a = l / 2, traufe = h * 0.55, tor = -0.09 * l, br = 3.6, gm = -0.07 * l, gb = l * 0.15;
  const form = (pts: number[][]) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), tiefe = (s: THREE.Shape, d: number, z: number) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, z);
  const haus = form([[-a, -1], [a, -1], [a, traufe], [-a, traufe]]), p = new THREE.Path();
  p.moveTo(tor - br / 2, -0.9); p.lineTo(tor + br / 2, -0.9); p.lineTo(tor + br / 2, 1.5); p.absarc(tor, 1.5, br / 2, 0, Math.PI, false); p.lineTo(tor - br / 2, -0.9); haus.holes.push(p);
  // Satteldach mit dem First längs l, Zwerchgiebel zu beiden Seiten
  const dach = tiefe(form([[-b / 2 - 0.35, traufe], [b / 2 + 0.35, traufe], [0, h]]), l, -a).rotateY(Math.PI / 2), wandgiebel = tiefe(form([[-b / 2, traufe], [b / 2, traufe], [0, h - 0.35]]), l + 0.12, -a - 0.06).rotateY(Math.PI / 2);
  const g1 = traufe + (h - traufe) * 0.42, giebel = tiefe(form([[gm - gb, traufe - 0.05], [gm + gb, traufe - 0.05], [gm + gb, g1], [gm, h], [gm - gb, g1]]), b + 0.24, -b / 2 - 0.12), querdach = tiefe(form([[gm - gb - 0.2, g1 - 0.1], [gm, h + 0.12], [gm + gb + 0.2, g1 - 0.1], [gm + gb + 0.2, g1 + 0.1], [gm, h + 0.32], [gm - gb - 0.2, g1 + 0.1]]), b - 0.2, -b / 2 + 0.1);
  const hell: THREE.BufferGeometry[] = [], glas: THREE.BufferGeometry[] = [], gruen: THREE.BufferGeometry[] = [], sockel: THREE.BufferGeometry[] = [], kasten = (z: THREE.BufferGeometry[], bx: number, hoch: number, x: number, y: number, t: number, s: number) => z.push(new THREE.BoxGeometry(bx, hoch, t).translate(x, y + hoch / 2, s * (b / 2 + t / 2)));
  for (const s of [1, -1]) {
    for (const [x, reihen] of [[-0.42, 2], [-0.305, 2], [-0.178, 1], [0.013, 1], [0.17, 2], [0.34, 2]]) for (let i = 0; i < reihen; i++) { const y = traufe * (i === reihen - 1 ? 0.62 : 0.1), hoch = traufe * 0.3; kasten(hell, 1.65, hoch, x * l, y, 0.08, s); for (const u of [-1, 1]) for (let k = 0; k < 2; k++) kasten(glas, 0.62, hoch / 2 - 0.18, x * l + u * 0.38, y + 0.12 + (k * hoch) / 2, 0.11, s); }
    kasten(gruen, 1.7, 1.9, gm, traufe + 0.35, 0.2, s); kasten(gruen, 0.9, 1, gm, traufe + (h - traufe) * 0.55, 0.2, s);
    kasten(sockel, tor - br / 2 + a, 1.6, (tor - br / 2 - a) / 2, -1, 0.06, s); kasten(sockel, a - tor - br / 2, 1.6, (tor + br / 2 + a) / 2, -1, 0.06, s);
  }
  return netze(new THREE.Group(), [[[tiefe(haus, b, -b / 2), wandgiebel, giebel], '#96694f'], [[dach, querdach], '#c05a38'], [[new THREE.BoxGeometry(0.8, 1.6, 0.8).translate(-a * 0.93, h + 0.1, 0)], '#7d4a38'], [hell, '#eeeae0'], [glas, '#39444a'], [gruen, '#24433f'], [sockel, '#2c2b2a']]);
}

/** Wiebke-Kruse-Turm: achteckiger Backsteinturm, Haube in zwei Schwüngen mit Kugel. Grundriss aus OpenStreetMap, Verhältnisse nach einem Foto
 *  (Wikimedia Commons, „Wiebeke-Kruse-Turm“), Höhe geschätzt */
function treppenturm(w: Extract<Wahrzeichen, { art: 'treppenturm' }>): THREE.Group {
  const { r, h } = w, ring = (ro: number, ru: number, y0: number, y1: number) => new THREE.CylinderGeometry(ro, ru, y1 - y0, 8).translate(0, (y0 + y1) / 2, 0), hell: THREE.BufferGeometry[] = [], glas: THREE.BufferGeometry[] = [], band: THREE.BufferGeometry[] = [];
  const fenster = (k: number, y: number, hoch: number) => { const ab = r * Math.cos(Math.PI / 8); for (const [z, b, d, q] of [[hell, 0.75, 0.1, 0], [glas, 0.55, 0.14, 0.1]] as const) z.push(new THREE.BoxGeometry(b, hoch - q * 2, d).translate(0, y, ab).rotateY(((k + 0.5) * Math.PI) / 4)); };
  for (let k = 0; k < 8; k++) fenster(k, h - 0.95, 1); for (const [y, k] of [[0.82, 0], [0.82, 4], [0.6, 0], [0.6, 4], [0.33, 0], [0.33, 4]]) fenster(k, h * y, 0.85);
  for (const y of [0.78, 0.56, 0.3]) band.push(ring(r * 1.012, r * 1.012, h * y - 0.12, h * y + 0.12));
  const profil = [[1.12, 0], [0.8, 0.35], [0.74, 0.9], [0.62, 1.45], [0.42, 1.85], [0.44, 1.95], [0.3, 2.25], [0.29, 2.75], [0.2, 3.15], [0.07, 3.4], [0.02, 4.1]].map(([q, y]) => new THREE.Vector2(q * r, y * r * 0.95));
  return netze(new THREE.Group(), [[[ring(r, r * 1.04, -1, h)], '#96452f'], [band, '#b99a62'], [hell, '#eeeae0'], [glas, '#39444a'],
    [[ring(r * 1.13, r * 1.1, h, h + 0.22), new THREE.LatheGeometry(profil, 8).translate(0, h + 0.2, 0), new THREE.SphereGeometry(0.2, 10, 8).translate(0, h + 0.2 + r * 4, 0), new THREE.CylinderGeometry(0.03, 0.04, 2.2, 6).translate(0, h + r * 4 + 1.1, 0), new THREE.BoxGeometry(0.7, 0.35, 0.05).translate(0, h + r * 4 + 1.4, 0)], '#4a4d52']]);
}

/** Leitstand am Naviduct Enkhuizen: runder Glaskranz mit flacher Kuppel über einem Betonblock. Grundriss aus OpenStreetMap, Höhe nach 3DBAG,
 *  Gliederung nach dem Luftbild von Rijkswaterstaat auf Wikimedia Commons („Krabbersgat naviduct“) geschätzt */
function leitstand({ l, b, r, h }: Extract<Wahrzeichen, { art: 'leitstand' }>): THREE.Group {
  const x = -l * 0.22, z = b * 0.35, zyl = (ro: number, ru: number, y0: number, y1: number) => new THREE.CylinderGeometry(ro, ru, y1 - y0, 32).translate(x, (y0 + y1) / 2, z), pfosten: THREE.BufferGeometry[] = [], block = h * 0.45;
  for (let k = 0; k < 16; k++) pfosten.push(new THREE.BoxGeometry(0.12, h * 0.2, 0.12).translate(x + r * 0.98 * Math.cos((k * Math.PI) / 8), h * 0.74, z + r * 0.98 * Math.sin((k * Math.PI) / 8)));
  return netze(new THREE.Group(), [[[new THREE.BoxGeometry(l, block + 1, b).translate(0, (block - 1) / 2, 0), zyl(r * 0.72, r * 0.72, -1, h * 0.58), zyl(r, r * 0.74, h * 0.56, h * 0.64)], '#a5a39c'], [[zyl(r * 0.97, r * 0.97, h * 0.64, h * 0.84)], '#33454e'],
    [[zyl(r * 1.08, r * 1.08, h * 0.84, h * 0.88), zyl(r * 0.45, r * 1.04, h * 0.88, h), ...pfosten], '#d3d5d3'], [[new THREE.BoxGeometry(2.2, block * 0.5, 0.1).translate(l * 0.2, block * 0.3, b / 2), new THREE.BoxGeometry(3, 1, 0.1).translate(l * 0.2, block * 0.75, b / 2), new THREE.BoxGeometry(3, 1, 0.1).translate(l * 0.2, block * 0.75, -b / 2)], '#33454e']]);
}

/** Molenfeuer Glückstadt (1995): weißer Zylinder mit breiter Galerie auf Granitsockel, 9 m (Lighthouse Directory, ibiblio.org), Verhältnisse nach einem Foto
 *  (Wikimedia Commons, „Glückstadt Nordmole Leitfeuer Leuchtturm“). Die Laterne bleibt ringsum offen, damit das Licht zu sehen ist */
function molenfeuer({ h }: Extract<Wahrzeichen, { art: 'molenfeuer' }>): THREE.Group {
  const zyl = (ro: number, ru: number, y0: number, y1: number, n = 24) => new THREE.CylinderGeometry(ro * h, ru * h, (y1 - y0) * h, n).translate(0, ((y0 + y1) / 2) * h, 0), weiss: THREE.BufferGeometry[] = [], rahmen: THREE.BufferGeometry[] = [];
  weiss.push(zyl(0.104, 0.104, 0.28, 0.61), zyl(0.232, 0.232, 0.62, 0.645), zyl(0.225, 0.11, 0.57, 0.62), zyl(0.147, 0.147, 0.645, 0.77), zyl(0.025, 0.17, 0.87, 0.94), zyl(0.17, 0.17, 0.86, 0.87), new THREE.SphereGeometry(0.025 * h, 12, 8).translate(0, 0.965 * h, 0));
  for (let k = 0; k < 24; k++) { const f = (k * Math.PI) / 12; weiss.push(zyl(0.0025, 0.0025, 0.645, 0.77, 4).translate(0.226 * h * Math.cos(f), 0, 0.226 * h * Math.sin(f))); if (k % 3 === 0) rahmen.push(zyl(0.005, 0.005, 0.77, 0.86, 5).translate(0.143 * h * Math.cos(f), 0, 0.143 * h * Math.sin(f))); }
  weiss.push(new THREE.TorusGeometry(0.226 * h, 0.004 * h, 5, 32).rotateX(Math.PI / 2).translate(0, 0.77 * h, 0));
  const vier = (ro: number, ru: number, y0: number, y1: number) => zyl(ro * Math.SQRT2, ru * Math.SQRT2, y0, y1, 4).rotateY(Math.PI / 4);
  return netze(new THREE.Group(), [[weiss, '#f1f1ec'], [rahmen, '#d8d8d2'], [[vier(0.24, 0.26, -0.1, 0.23)], '#7d706a'], [[vier(0.252, 0.252, 0.23, 0.285)], '#8a8986']]);
}

/** Bockwindmühle: Bretterkasten mit Satteldach, drehbar auf einem Bock. Maße nach b (Breite) und h (Firsthöhe), Gliederung geschätzt */
function bockmuehle(w: Extract<Wahrzeichen, { art: 'muehle' }>): THREE.Group {
  const { b, h } = w, unten = h * 0.28, t = b * 0.8, wand = h * 0.8, nabe = h * 0.78, vorn = b / 2 + 0.9, fl = h * 0.66, holz: THREE.BufferGeometry[] = [];
  const dach = new THREE.ExtrudeGeometry(new THREE.Shape([[-t / 2 - 0.25, wand], [t / 2 + 0.25, wand], [0, h]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: b + 0.5, bevelEnabled: false }).translate(0, 0, -b / 2 - 0.25).rotateY(Math.PI / 2);
  const bock: THREE.BufferGeometry[] = [0, 1, 2, 3].map((i) => new THREE.BoxGeometry(0.4, h * 0.42, 0.4).translate(0, h * 0.18, 0).rotateZ(0.62).translate(1.9, -0.2, 0).rotateY((i * Math.PI) / 2)); bock.push(new THREE.BoxGeometry(0.75, h * 0.4, 0.75).translate(0, h * 0.2, 0), new THREE.BoxGeometry(0.25, 0.25, 7).rotateX(0.35).translate(0, unten * 0.5, 0).rotateY(-Math.PI / 2).translate(-b * 0.7, 0, 0));
  bock.push(new THREE.CylinderGeometry(0.28, 0.28, vorn, 8).rotateZ(Math.PI / 2).translate(vorn / 2, nabe, 0));
  for (let k = 0; k < 4; k++) { const arm: THREE.BufferGeometry[] = [new THREE.BoxGeometry(0.2, fl, 0.22).translate(0, fl / 2, 0), new THREE.BoxGeometry(0.07, fl * 0.8, 0.07).translate(0, fl * 0.57, 1.4)]; for (let i = 0; i <= 10; i++) arm.push(new THREE.BoxGeometry(0.06, 0.06, 1.4).translate(0, fl * (0.17 + (0.8 * i) / 10), 0.7)); for (const q of arm) holz.push(q.rotateX((k * Math.PI) / 2 + Math.PI / 4).translate(vorn, nabe, 0)); }
  return netze(new THREE.Group(), [[[new THREE.BoxGeometry(b, wand - unten, t).translate(0, (wand + unten) / 2, 0)], w.farbe], [[dach], '#4a4540'], [bock, '#54432f'], [holz, '#e9e3d4']]);
}

function muehle(w: Extract<Wahrzeichen, { art: 'muehle' }>): THREE.Group {
  if (w.bock) return bockmuehle(w);
  const g = new THREE.Group(), { b, h } = w, oben = b * 0.3, holz: THREE.BufferGeometry[] = [], fluegel = h * 0.62;
  const teil = (teile: THREE.BufferGeometry[], color: string) => { const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ color, roughness: 0.9 })); teile.forEach((t) => t.dispose()); m.castShadow = true; g.add(m); };
  teil([new THREE.CylinderGeometry(oben, b / 2, h * 0.86, 20).translate(0, h * 0.43, 0)], w.farbe);
  const haube = new THREE.SphereGeometry(oben * 1.15, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.15, 1.1, 1).translate(0, h * 0.86, 0);
  const galerie = new THREE.CylinderGeometry(b * 0.68, b * 0.68, 0.25, 20).translate(0, h * 0.36, 0);
  const nabe = h * 0.92, vorn = oben * 1.7;
  teil([haube, galerie, new THREE.CylinderGeometry(0.35, 0.35, vorn, 8).rotateZ(Math.PI / 2).translate(vorn / 2, nabe, 0)], '#4d4238');
  for (let k = 0; k < 4; k++) {
    const arm: THREE.BufferGeometry[] = [new THREE.BoxGeometry(0.25, fluegel, 0.3).translate(0, fluegel / 2, 0), new THREE.BoxGeometry(0.08, fluegel * 0.82, 0.08).translate(0, fluegel * 0.57, 1.9)];
    for (let i = 0; i <= 12; i++) arm.push(new THREE.BoxGeometry(0.07, 0.07, 1.9).translate(0, fluegel * (0.17 + (0.8 * i) / 12), 0.95));
    for (const a of arm) holz.push(a.rotateX((k * Math.PI) / 2 + Math.PI / 4).translate(vorn, nabe, 0));
  }
  teil(holz, '#e9e3d4');
  return g;
}

/** Quadratischer Backsteinturm mit Strebepfeilern und Bogenfenstern, ohne Spitze. Gliederung geschätzt */
function stumpf({ b, h }: { b: number; h: number }): THREE.Group {
  const g = new THREE.Group(), stein: THREE.BufferGeometry[] = [new THREE.BoxGeometry(b * 0.76, h, b * 0.76).translate(0, h / 2, 0)], dunkel: THREE.BufferGeometry[] = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (const [k, y] of [[0.24, 0.42], [0.19, 0.72], [0.13, 0.96]]) stein.push(new THREE.BoxGeometry(b * k, h * y, b * k).translate(x * b * 0.38, (h * y) / 2, z * b * 0.38));
  for (const y of [0.34, 0.66, 0.99]) stein.push(new THREE.BoxGeometry(b * 0.8, h * 0.014, b * 0.8).translate(0, h * y, 0));
  for (const s of [-1, 1]) for (const [y, hh] of [[0.18, 0.2], [0.5, 0.22], [0.82, 0.22]]) for (const q of [-0.11, 0.11]) {
    dunkel.push(new THREE.BoxGeometry(b * 0.1, h * hh, 0.2).translate(q * b, h * y, s * b * 0.38), new THREE.BoxGeometry(0.2, h * hh, b * 0.1).translate(s * b * 0.38, h * y, q * b));
  }
  for (const [teile, color] of [[stein, '#a98f78'], [dunkel, '#3a3733']] as const) { const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ color, roughness: 0.95 })); teile.forEach((t) => t.dispose()); m.castShadow = true; g.add(m); }
  return g;
}

function turm(w: Extract<Wahrzeichen, { art: 'turm' }>): THREE.Mesh {
  const teile: THREE.BufferGeometry[] = [], b = w.b, h = w.h;
  const quader = (br: number, y0: number, y1: number, x = 0, z = 0) => teile.push(new THREE.BoxGeometry(br, y1 - y0, br).translate(x, (y0 + y1) / 2, z).toNonIndexed());
  quader(b, 0, h * 0.56);
  // Lisenen an den Kanten
  for (const x of [-1, 1]) for (const z of [-1, 1]) quader(b * 0.2, 0, h * 0.55, x * b * 0.44, z * b * 0.44);
  quader(b * 1.12, h * 0.555, h * 0.575);
  for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || z) quader(b * 0.14, h * 0.575, h * 0.67, x * b * 0.43, z * b * 0.43);
  quader(b * 1.12, h * 0.67, h * 0.69); quader(b * 0.86, h * 0.69, h * 0.76); quader(b * 0.96, h * 0.76, h * 0.77);
  if (w.zwiebel) teile.push(new THREE.LatheGeometry([[0.46, 0.77], [0.55, 0.8], [0.52, 0.84], [0.34, 0.88], [0.14, 0.915], [0.01, 0.95]].map(([r, y]) => new THREE.Vector2(b * r, h * y)), 12).toNonIndexed());
  else if (!w.dach) teile.push(new THREE.ConeGeometry(b * 0.6, h * 0.17, 4).rotateY(Math.PI / 4).translate(0, h * 0.855, 0).toNonIndexed());
  teile.push(new THREE.CylinderGeometry(0.35, 0.6, h * 0.06, 8).translate(0, h * 0.97, 0).toNonIndexed());
  const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ color: '#d9c9a8', roughness: 0.9 }));
  teile.forEach((g) => g.dispose());
  if (w.dach) { const s = new THREE.Mesh(new THREE.ConeGeometry(b * 0.64, h * 0.19, 4).rotateY(Math.PI / 4).translate(0, h * 0.865, 0), new THREE.MeshStandardMaterial({ color: w.dach, roughness: 0.8, flatShading: true })); s.castShadow = true; m.add(s); }
  m.castShadow = true;
  return m;
}

/** Vierflügelschloss (Sønderborg): Backstein, rote Ziegeldächer, runder Eckturm. Umriss aus der Karte, Höhen geschätzt, Fenster erfunden */
function schloss(w: Extract<Wahrzeichen, { art: 'schloss' }>): THREE.Group {
  const g = new THREE.Group(), waende: THREE.BufferGeometry[] = [], daecher: THREE.BufferGeometry[] = [];
  for (const f of w.fluegel) { const d = satteldach(f, w.h); waende.push(wandGeometrie(f, -1, d ? d.traufe : w.h)); if (d) daecher.push(d.g); }
  const netz = (teile: THREE.BufferGeometry[], m: THREE.Material) => { if (!teile.length) return; const n = new THREE.Mesh(mergeGeometries(teile), m); n.castShadow = n.receiveShadow = true; teile.forEach((t) => t.dispose()); g.add(n); };
  netz(waende, wandMaterial('#a3513a')); netz(daecher, dachMaterial('#a1452f'));
  const t = w.turm;
  netz([new THREE.CylinderGeometry(t.r, t.r * 1.05, t.h + 1, 24).translate(t.x, (t.h - 1) / 2, -t.y)], new THREE.MeshStandardMaterial({ color: '#96503c', roughness: 0.95 }));
  netz([new THREE.ConeGeometry(t.r * 1.12, t.r * 1.3, 24).translate(t.x, t.h + t.r * 0.65, -t.y)], new THREE.MeshStandardMaterial({ color: '#a1452f', roughness: 0.8 }));
  return g;
}

/** Ein Netz je Farbe aus zusammengefassten Teilen */
function netze(g: THREE.Group, liste: [THREE.BufferGeometry[], string][]): THREE.Group {
  for (const [teile, color] of liste) {
    if (!teile.length) continue;
    const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
    teile.forEach((t) => t.dispose()); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  return g;
}

function schaft(w: Extract<Wahrzeichen, { art: 'schaft' }>): THREE.Group {
  const { r, h, kopf, dach } = w, oben = h - (dach?.h ?? 0), y1 = oben - (kopf?.h ?? 0);
  return netze(new THREE.Group(), [
    [[w.trichter ? new THREE.LatheGeometry([...Array.from({ length: 13 }, (_, i) => new THREE.Vector2(r + (w.trichter! - r) * (i / 12) ** 2.6, -1 + ((y1 + 1) * i) / 12)), new THREE.Vector2(0.01, y1)], 32) : new THREE.CylinderGeometry(r * 0.94, r, y1 + 1, 24).translate(0, (y1 - 1) / 2, 0)], w.farbe],
    [kopf ? [new THREE.CylinderGeometry(kopf.r, kopf.r * 0.9, kopf.h, 24).translate(0, oben - kopf.h / 2, 0)] : [], kopf?.farbe ?? w.farbe],
    [Array.from({ length: (w.fenster ?? 0) * 8 }, (_, i) => new THREE.BoxGeometry(0.9, 1.4, 0.15).translate(0, (y1 * (Math.floor(i / 8) + 0.6)) / w.fenster!, r * 0.985).rotateY(((i % 8) + 0.5 * (Math.floor(i / 8) % 2)) * (Math.PI / 4))), '#2b2d30'],
    [dach ? [new THREE.ConeGeometry((kopf?.r ?? r) * 1.06, dach.h, 24).translate(0, oben + dach.h / 2, 0)] : [], dach?.farbe ?? w.farbe],
  ]);
}

function gitterturm(w: Extract<Wahrzeichen, { art: 'gitterturm' }>): THREE.Group {
  const n = 6, { b, h, farben } = w, oben = h * 0.76, r = (y: number) => (b / 2) * (1 - 0.62 * (y / oben)), je = farben.map((): THREE.BufferGeometry[] => []), lat: THREE.BufferGeometry[] = [], d = Math.max(0.09, h * 0.011);
  const ort = (k: number, y: number) => new THREE.Vector3(r(y) * Math.cos((k * 2 * Math.PI) / n), y, r(y) * Math.sin((k * 2 * Math.PI) / n));
  const stab = (z: THREE.BufferGeometry[], A: THREE.Vector3, B: THREE.Vector3, dick: number) => { const l = A.distanceTo(B), m = A.clone().add(B).multiplyScalar(0.5); z.push(new THREE.CylinderGeometry(dick, dick, l, 5).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())).translate(m.x, m.y, m.z)); };
  const felder = Math.max(farben.length, Math.round(h / 3));
  for (let f = 0; f < felder; f++) {
    const y0 = (oben * f) / felder, y1 = (oben * (f + 1)) / felder, z = je[Math.min(farben.length - 1, Math.floor((f * farben.length) / felder))];
    for (let k = 0; k < n; k++) { stab(z, ort(k, y0), ort(k, y1), d * 1.5); stab(z, ort(k, y1), ort(k + 1, y1), d); stab(z, ort(k, y0), ort(k + 1, y1), d * 0.6); stab(z, ort(k + 1, y0), ort(k, y1), d * 0.6); }
    // Treppenrohr in der Mitte
    z.push(new THREE.CylinderGeometry(h * 0.018, h * 0.018, y1 - y0, 8).translate(0, (y0 + y1) / 2, 0));
  }
  const ro = r(oben), y1 = h * 0.92;
  lat.push(new THREE.CylinderGeometry(ro * 1.7, ro * 1.3, h * 0.02, 12).translate(0, oben, 0), new THREE.CylinderGeometry(0.03, ro * 1.25, h - y1, 12).translate(0, (h + y1) / 2, 0), new THREE.CylinderGeometry(ro * 0.95, ro * 0.95, h * 0.04, 12).translate(0, oben + h * 0.03, 0));
  for (let k = 0; k < 8; k++) {
    const c = Math.cos((k * Math.PI) / 4), s = Math.sin((k * Math.PI) / 4), p = (q: number, y: number) => new THREE.Vector3(q * c, y, q * s), g1 = oben + Math.min(1.1, h * 0.09);
    stab(lat, p(ro * 0.9, oben), p(ro * 0.9, y1), d * 0.7); stab(lat, p(ro * 1.65, oben), p(ro * 1.65, g1), d * 0.5);
    stab(lat, p(ro * 1.65, g1), new THREE.Vector3(ro * 1.65 * Math.cos(((k + 1) * Math.PI) / 4), g1, ro * 1.65 * Math.sin(((k + 1) * Math.PI) / 4)), d * 0.5);
  }
  return netze(new THREE.Group(), [...je.map((t, i): [THREE.BufferGeometry[], string] => [t, farben[i]]), [lat, w.laterne]]);
}

function kuppel(w: Extract<Wahrzeichen, { art: 'kuppel' }>): THREE.Group {
  const { r, h } = w, wand: THREE.BufferGeometry[] = [], dach: THREE.BufferGeometry[] = [], dunkel: THREE.BufferGeometry[] = [];
  const acht = (z: THREE.BufferGeometry[], ru: number, ro: number, y0: number, y1: number) => z.push(new THREE.CylinderGeometry(ro, ru, y1 - y0, 8).translate(0, (y0 + y1) / 2, 0));
  acht(wand, r, r, -1, h); acht(wand, r * 1.05, r * 1.05, h - 0.6, h);
  // Haube in Absätzen, unten steil, oben flach
  for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 13, b = ((k + 1) * Math.PI) / 13; acht(dach, r * 1.02 * Math.cos(a), r * 1.02 * Math.cos(b), h + r * 1.15 * Math.sin(a), h + r * 1.15 * Math.sin(b)); }
  const y = h + r * 1.12;
  for (let k = 0; k < 8; k++) {
    wand.push(new THREE.BoxGeometry(r * 0.05, r * 0.42, r * 0.05).translate(0, y + r * 0.21, r * 0.19).rotateY((k * Math.PI) / 4));
    dunkel.push(new THREE.BoxGeometry(r * 0.26, r * 0.5, 0.1).translate(0, h - r * 0.42, r * Math.cos(Math.PI / 8) + 0.03).rotateY(((k + 0.5) * Math.PI) / 4));
  }
  acht(dach, r * 0.27, r * 0.16, y + r * 0.42, y + r * 0.6); acht(dach, r * 0.08, 0.03, y + r * 0.6, y + r * 0.95);
  return netze(new THREE.Group(), [[wand, w.wand], [dach, w.dach], [dunkel, '#23211f']]);
}

function semaphor(w: Extract<Wahrzeichen, { art: 'semaphor' }>): THREE.Group {
  const t: THREE.BufferGeometry[] = [], h = w.h, stab = (l: number, d: number) => new THREE.BoxGeometry(d, l, d);
  for (const x of [-1, 1]) for (const z of [-1, 1]) t.push(stab(h, 0.16).translate(x * 0.7, h / 2, z * 0.7));
  for (let k = 0; k < h / 1.6; k++) for (const s of [-1, 1]) t.push(stab(2.1, 0.08).rotateZ(s * 0.72).translate(0, k * 1.6 + 0.8, 0.7), stab(2.1, 0.08).rotateZ(s * 0.72).translate(0, k * 1.6 + 0.8, -0.7));
  // je sechs Arme für zwei Stationen, wie die Zeiger verschieden geneigt
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) t.push(new THREE.BoxGeometry(2.4, 0.28, 0.12).translate(1.2, 0, 0).rotateZ(k < 4 ? 0 : -1.2).rotateY(s < 0 ? Math.PI : 0).translate(s * 0.8, h * 0.52 + k * h * 0.08, 0));
  return netze(new THREE.Group(), [[t, '#3b4044']]);
}

function segelkirche(w: Extract<Wahrzeichen, { art: 'segelkirche' }>): THREE.Group {
  // Quader, dessen Oberseite zu einer Seite abfällt
  const keil = (b: number, t: number, hoch: number, tief: number, x: number, z: number, dreh: number) => {
    const g = new THREE.BoxGeometry(b, 1, t).toNonIndexed(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) < 0 ? -1 : p.getX(i) > 0 ? hoch : tief);
    g.computeVertexNormals(); return g.rotateY(dreh).translate(x, 0, z);
  };
  return netze(new THREE.Group(), [[[keil(9, 7, w.h, w.h * 0.45, 0, 0, 0), keil(12, 10, w.h * 0.6, w.h * 0.25, 5, 6, -1.9), keil(12, 9, w.h * 0.52, w.h * 0.22, -5, -5, 1.2)], '#efeee8']]);
}

/** Achteckige Kirche (Nyord, 1846): gelber Backstein mit Strebepfeilern an den Ecken, dunkles Zeltdach, Laterne mit Zinkspitze. Höhen und Fenster geschätzt */
/** Gotische Kirche: Schiffe mit Strebepfeilern und hohen Fenstern, Satteldach je Schiff. Grundriss aus der Karte vereinfacht, Höhen und Gliederung geschätzt */
function kirche(w: Extract<Wahrzeichen, { art: 'kirche' }>): THREE.Group {
  const wand: THREE.BufferGeometry[] = [], dach: THREE.BufferGeometry[] = [], dunkel: THREE.BufferGeometry[] = [], { h } = w;
  // Dreieckiges Prisma, First längs x
  const prisma = (l: number, b: number, hoch: number) => { const g = new THREE.BoxGeometry(l, hoch, b), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setZ(i, 0); g.computeVertexNormals(); return g; };
  for (const [u0, v0, u1, v1] of w.schiffe) {
    const quer = v1 - v0 > u1 - u0, l = quer ? v1 - v0 : u1 - u0, b = quer ? u1 - u0 : v1 - v0, hoch = w.sued ? b * 0.22 : Math.min(b * 0.6, 12);
    const setze = (z: THREE.BufferGeometry[], g: THREE.BufferGeometry) => z.push((quer ? g.rotateY(Math.PI / 2) : g).translate((u0 + u1) / 2, 0, -(v0 + v1) / 2));
    setze(wand, new THREE.BoxGeometry(l, h + 1, b).translate(0, (h - 1) / 2, 0));
    setze(wand, prisma(l + 0.1, b, hoch - 0.4).translate(0, h + (hoch - 0.4) / 2, 0));
    setze(dach, prisma(l - 0.8, b + 0.8, hoch).translate(0, h + hoch / 2, 0));
    const n = Math.max(1, Math.round(l / 6));
    if (w.sued) {
      // Gesims, kleine Fenster unter der Traufe, Portal und Rundfenster an beiden Giebeln
      setze(wand, new THREE.BoxGeometry(l + 0.5, 0.35, b + 0.5).translate(0, h - 0.17, 0));
      for (const s of [-1, 1]) {
        for (let k = 0; k < n; k++) setze(dunkel, new THREE.BoxGeometry(1, Math.min(2, h * 0.22), 0.12).translate(-l / 2 + (l * (k + 0.5)) / n, h * 0.74, s * (b / 2 + 0.02)));
        setze(dunkel, new THREE.BoxGeometry(0.12, Math.min(3.4, h * 0.36), Math.min(2, b * 0.2)).translate(s * (l / 2 + 0.03), Math.min(1.7, h * 0.18), 0));
        setze(dunkel, new THREE.CylinderGeometry(b * 0.06, b * 0.06, 0.12, 14).rotateZ(Math.PI / 2).translate(s * (l / 2 + 0.03), h * 0.76, 0));
      }
      continue;
    }
    for (const s of [-1, 1]) {
      for (let k = 0; k <= n; k++) setze(wand, new THREE.BoxGeometry(0.9, h * 0.8 + 1, 1.2).translate(-l / 2 + 0.45 + ((l - 0.9) * k) / n, h * 0.4 - 0.5, s * (b / 2 + 0.4)));
      for (let k = 0; k < n; k++) setze(dunkel, new THREE.BoxGeometry((l / n) * 0.42, h * 0.55, 0.12).translate(-l / 2 + (l * (k + 0.5)) / n, h * 0.52, s * (b / 2 + 0.02)));
      setze(dunkel, new THREE.BoxGeometry(0.12, h * 0.75, b * 0.22).translate(s * (l / 2 + 0.06), h * 0.62, 0));
    }
  }
  return netze(new THREE.Group(), [[wand, w.wand], [dach, w.dach], [dunkel, '#2b2d30']]);
}

/** Festung: Mauer rundum, reicht am Hang tiefer als der Boden in der Mitte; innen Erdwall auf Höhe der Krone */
function festung(w: Extract<Wahrzeichen, { art: 'festung' }>): THREE.Group {
  const oben = new THREE.ShapeGeometry(new THREE.Shape(w.pts.map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(-Math.PI / 2).translate(0, w.h - 1, 0);
  return netze(new THREE.Group(), [[[wandGeometrie(w.pts, -14, w.h, false)], '#c2b596'], [[oben], '#8b8c62']]);
}

/** Burg nach Umrissen aus der Karte (Kamerlengo in Trogir, nach Foto): Ringmauer um einen offenen Hof, Hauptturm mit vorkragendem Zinnenkranz */
function burg(w: Extract<Wahrzeichen, { art: 'burg' }>): THREE.Group {
  type P = [number, number];
  const stein: THREE.BufferGeometry[] = [], hell: THREE.BufferGeometry[] = [], roh = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k); return n; };
  const flaeche = (p: P[], z: number, loch?: P[]) => { const s = new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y))); if (loch) s.holes.push(new THREE.Path(loch.map(([x, y]) => new THREE.Vector2(x, y)))); return roh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).translate(0, z, 0)); };
  const t = w.turm, mx = t.pts.reduce((s, p) => s + p[0], 0) / t.pts.length, my = t.pts.reduce((s, p) => s + p[1], 0) / t.pts.length, weit = (k: number): P[] => t.pts.map(([x, y]) => [mx + (x - mx) * k, my + (y - my) * k]);
  /** Zinnen entlang der Kanten */
  const zinnen = (p: P[], z: number, breit: number, hoch: number, abstand: number, ohne?: (x: number, y: number) => boolean) => p.forEach(([ax, ay], i) => {
    const [bx, by] = p[(i + 1) % p.length], l = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(l / abstand));
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n, x = ax + (bx - ax) * u, y = ay + (by - ay) * u; if (l < breit || ohne?.(x, y)) continue;
      stein.push(roh(new THREE.BoxGeometry(breit, hoch + 0.1, 0.6).rotateY(Math.atan2(by - ay, bx - ax)).translate(x, z + hoch / 2 - 0.05, -y)));
    }
  });
  const amTurm = (x: number, y: number) => Math.hypot(x - mx, y - my) < 9.5;
  stein.push(roh(wandGeometrie(w.pts, -2, w.h, false)), roh(wandGeometrie(w.hof, -2, w.h, false)), roh(wandGeometrie(t.pts, -2, t.h * 0.91, false)), roh(wandGeometrie(weit(1.07), t.h * 0.9, t.h, false)));
  hell.push(flaeche(w.pts, w.h, w.hof), flaeche(weit(1.07), t.h - 0.4), flaeche(weit(1.07), t.h * 0.9));
  zinnen(w.pts, w.h, 1.4, 1.5, 2.3, amTurm); zinnen(weit(1.045), t.h, 0.8, 0.9, 1.5);
  // Konsolen unter dem Zinnenkranz
  t.pts.forEach(([ax, ay], i) => { const [bx, by] = t.pts[(i + 1) % t.pts.length], n = Math.round(Math.hypot(bx - ax, by - ay) / 1.1); for (let k = 0; k < n; k++) { const u = (k + 0.5) / n; stein.push(roh(new THREE.BoxGeometry(0.4, 1, 0.9).rotateY(Math.atan2(by - ay, bx - ax)).translate(mx + (ax + (bx - ax) * u - mx) * 1.03, t.h * 0.9 - 0.45, -(my + (ay + (by - ay) * u - my) * 1.03)))); } });
  // Tor mit Rundbogen in der längsten Mauer nach Süden, darüber eine Nische (nach Foto)
  let tor: [P, P] | null = null, lang = 0;
  w.pts.forEach((p, i) => { const q = w.pts[(i + 1) % w.pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if ((p[1] + q[1]) / 2 < 0 && !amTurm(...p) && l > lang) { lang = l; tor = [p, q]; } });
  // Schießscharten am Hauptturm in drei Reihen und in der Ringmauer (Lage erfunden)
  const scharten: THREE.BufferGeometry[] = [], scharte = (p: P[], abstand: number, zs: number[], ohne?: (x: number, y: number) => boolean) => { const um = p.reduce((s, [x, y], i) => { const q = p[(i + 1) % p.length]; return s + x * q[1] - q[0] * y; }, 0) > 0 ? 1 : -1; p.forEach(([ax, ay], i) => {
    const [bx, by] = p[(i + 1) % p.length], l = Math.hypot(bx - ax, by - ay), n = l < 4 ? 0 : Math.max(1, Math.floor(l / abstand));
    for (let k = 0; k < n; k++) for (const [r, z] of zs.entries()) { if ((i + k + r) % 2) continue; const u = (k + 0.5) / n, x = ax + (bx - ax) * u, y = ay + (by - ay) * u; if (ohne?.(x, y)) continue;
      scharten.push(new THREE.BoxGeometry(0.35, 1.3, 0.16).rotateY(Math.atan2(by - ay, bx - ax)).translate(x + ((by - ay) / l) * 0.03 * um, z, -(y - ((bx - ax) / l) * 0.03 * um))); }
  }); };
  scharte(t.pts, 6, [t.h * 0.3, t.h * 0.52, t.h * 0.74]); scharte(w.pts, 6, [w.h * 0.6], amTurm);
  const g = new THREE.Group();
  { const m = new THREE.Mesh(mergeGeometries(scharten), new THREE.MeshStandardMaterial({ color: '#3b342b', roughness: 1 })); scharten.forEach((q) => q.dispose()); g.add(m); }
  if (tor) {
    const [[ax, ay], [bx, by]] = tor as [P, P], w0 = Math.atan2(by - ay, bx - ax), bogen = (r: number, h: number) => { const s = new THREE.Shape(); s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h); s.absarc(0, h, r, 0, Math.PI, false); s.lineTo(-r, 0); return new THREE.ShapeGeometry(s, 8).toNonIndexed(); };
    const teile = [bogen(1.1, 2).translate(0, 0.3, 0), bogen(0.8, 1).translate(0, 5.6, 0)].flatMap((q) => { const h = q.clone().rotateY(Math.PI).translate(0, 0, -0.06); return [q.translate(0, 0, 0.06), h]; });
    const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ color: '#3b342b', roughness: 1 })); teile.forEach((q) => q.dispose()); m.rotation.y = w0; m.position.set(ax + (bx - ax) * 0.45, 0, -(ay + (by - ay) * 0.45)); g.add(m);
  }
  for (const [teile, color] of [[stein, '#cdbd99'], [hell, '#c2b697']] as const) {
    const m = steinMaterial(color);
    const n = new THREE.Mesh(mergeGeometries([...teile]), m); teile.forEach((q) => q.dispose()); n.castShadow = n.receiveShadow = true; g.add(n);
  }
  // Flaggenmast steht in der Karte mitten auf dem Turm
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 8, 8).translate(mx, t.h + 4, -my), new THREE.MeshStandardMaterial({ color: '#d8d8d4' })); g.add(mast);
  (['#c8102e', '#f4f4f2', '#21409a'] as const).forEach((color, i) => { const f = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 0.04).translate(mx + 1.3, t.h + 7.6 - i * 0.5, -my), new THREE.MeshStandardMaterial({ color, roughness: 0.9 })); g.add(f); });
  return g;
}

/** Südfront des Diokletianpalasts, zum Wasser nach Süden (+z): Mauer, Bogenreihe, Gesims, Ecktürme; Teilung nach Fotos geschätzt */
function palastfront(w: Extract<Wahrzeichen, { art: 'palastfront' }>): THREE.Group {
  const { l, h } = w, stein: THREE.BufferGeometry[] = [], dunkel: THREE.BufferGeometry[] = [], hell: THREE.BufferGeometry[] = [], dach: THREE.BufferGeometry[] = [];
  const quader = (z: THREE.BufferGeometry[], lx: number, ly: number, lz: number, x: number, y: number, zz: number) => z.push(new THREE.BoxGeometry(lx, ly, lz).translate(x, y, zz));
  quader(stein, l, h + 2, 2.4, 0, h / 2 - 1, 0);
  quader(hell, l, 0.5, 3, 0, h * 0.52, 0); quader(hell, l, 0.6, 3.1, 0, h - 0.6, 0);
  const n = Math.round(l / 4), dx = l / n, y0 = h * 0.52 + 0.5, hoch = h * 0.28, r = dx * 0.29;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5 - n / 2) * dx, offen = i % 7 === 3 || i % 11 === 5;
    const bogen = new THREE.Shape(); bogen.moveTo(-r, 0); bogen.lineTo(r, 0); bogen.lineTo(r, hoch); bogen.absarc(0, hoch, r, 0, Math.PI, false); bogen.lineTo(-r, 0);
    (offen ? dunkel : hell).push(new THREE.ShapeGeometry(bogen, 6).toNonIndexed().translate(x, y0, 1.23));
    if (!offen) dunkel.push(new THREE.PlaneGeometry(r * 0.9, hoch * 0.6).toNonIndexed().translate(x, y0 + hoch * 0.5, 1.25));
    stein.push(new THREE.CylinderGeometry(0.28, 0.3, hoch + r + 0.6, 8).translate(x + dx / 2, y0 + (hoch + r) / 2, 1.3));
  }
  for (const s of [-1, 1]) { quader(stein, 10, h + 5, 10, s * (l / 2 + 3), h / 2 + 0.5, -2); dach.push(new THREE.ConeGeometry(7.6, 2.4, 4).rotateY(Math.PI / 4).translate(s * (l / 2 + 3), h + 4.2, -2)); }
  const flach = (z: THREE.BufferGeometry[]) => z.map((t) => (t.index ? t.toNonIndexed() : t));
  return netze(new THREE.Group(), [[flach(stein), '#d2c5a6'], [flach(hell), '#e3dac3'], [flach(dunkel), '#3a3a38'], [flach(dach), '#b0704a']]);
}

/** Augustustempel in Pula: Sockel, Zella, Vorhalle mit vier Säulen vorn und je einer an der Seite, flacher Giebel; Höhe und Aufteilung geschätzt */
function tempel(w: Extract<Wahrzeichen, { art: 'tempel' }>): THREE.Group {
  const { l, b, h } = w, stein: THREE.BufferGeometry[] = [], dach: THREE.BufferGeometry[] = [], sockel = 1.6, oben = h * 0.8, zelle = l * 0.62;
  const quader = (lx: number, y0: number, y1: number, bz: number, x: number) => stein.push(new THREE.BoxGeometry(lx, y1 - y0, bz).translate(x, (y0 + y1) / 2, 0));
  quader(l, -1, sockel, b, 0); quader(zelle, sockel, oben, b * 0.94, -(l - zelle) / 2); quader(l, oben - 1.6, oben, b, 0);
  const saeule = (x: number, z: number) => stein.push(new THREE.CylinderGeometry(0.42, 0.5, oben - 1.6 - sockel, 12).translate(x, (oben - 1.6 + sockel) / 2, z));
  for (let k = 0; k < 4; k++) saeule(l / 2 - 0.6, (k / 3 - 0.5) * (b - 1.2));
  for (const s of [-1, 1]) saeule(l / 2 - 3.6, s * (b / 2 - 0.6));
  const prisma = (z: THREE.BufferGeometry[], lx: number, bz: number, hoch: number) => { const g = new THREE.BoxGeometry(lx, hoch, bz), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setZ(i, 0); g.computeVertexNormals(); z.push(g.translate(0, oben + hoch / 2, 0)); };
  prisma(stein, l, b, h - oben - 0.15); prisma(dach, l - 0.6, b + 0.4, h - oben);
  return netze(new THREE.Group(), [[stein, '#ddd4bf'], [dach, '#b0714c']]);
}

/** Lamellenfassade: je Geschoss (3,6 m) versetzte senkrechte Streifen aus dunklem Metall, dazwischen schmale Fenster; Muster erfunden nach Foto */
function lamellen(band: [number, number]): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, metalness: 0.15 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNacht = FENSTERLICHT;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; varying vec3 vN2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vN2 = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; varying vec3 vN2; uniform float uNacht; vec3 schein = vec3(0.0);\nfloat hl(vec2 p) { p = fract(p * vec2(0.1031, 0.1237)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }')
      .replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 c = vec3(0.045, 0.04, 0.038);
    if (abs(vN2.y) < 0.5) {
      vec2 q = vec2(abs(vN2.x) > 0.5 ? vL.z : vL.x, vL.y); float st = floor(q.y / 3.6), w = fwidth(q.x), fern = smoothstep(0.15, 0.6, w);
      float l = hl(vec2(floor(q.x / 0.3) + 200.0, st + 3.0)), f = floor(q.x / 1.8), z = hl(vec2(f + 90.0, st + 11.0)), lage = q.x / 1.8 - f, hoch = q.y / 3.6 - st;
      vec3 metall = l < 0.62 ? vec3(0.035, 0.03, 0.028) : l < 0.88 ? vec3(0.11, 0.08, 0.06) : vec3(0.36, 0.29, 0.2);
      c = mix(metall, vec3(0.08, 0.065, 0.052), fern);
      float an = z * 0.45, fenster = step(0.38, hl(vec2(f + 7.0, st + 60.0))) * step(an, lage) * step(lage, an + 0.34) * step(0.06, hoch) * step(hoch, 0.9), glas = q.y > ${band[0].toFixed(1)} && q.y < ${band[1].toFixed(1)} ? 1.0 : fenster;
      c = mix(c, vec3(0.12, 0.17, 0.22), glas);
      c *= 1.0 - 0.6 * (1.0 - smoothstep(0.02, 0.05, hoch));
      schein = vec3(1.0, 0.72, 0.4) * glas * (q.y > ${band[0].toFixed(1)} && q.y < ${band[1].toFixed(1)} ? 0.9 : step(0.6, hl(vec2(f, st + 40.0))));
    }
    diffuseColor.rgb = c; }`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += schein * uNacht;');
  };
  m.customProgramCacheKey = () => `lamellen-${band.join()}`;
  return m;
}

/** Hotel Alsik, Sønderborg: Sockelbau auf dem Umriss der Karte, darauf die Stufen zum Turm mit Glasgeschoss; Aufteilung nach Foto geschätzt */
function stufenturm(w: Extract<Wahrzeichen, { art: 'stufenturm' }>): THREE.Group {
  const sockel = new THREE.ExtrudeGeometry(new THREE.Shape(w.pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: w.h + 1, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -1, 0);
  const teile = [sockel, ...w.stufen.map(([x0, y0, x1, y1, h]) => new THREE.BoxGeometry(x1 - x0, h, y1 - y0).toNonIndexed().translate((x0 + x1) / 2, h / 2, -(y0 + y1) / 2))].map((t) => { for (const n of Object.keys(t.attributes)) if (n !== 'position' && n !== 'normal') t.deleteAttribute(n); return t.index ? t.toNonIndexed() : t; });
  const m = new THREE.Mesh(mergeGeometries(teile), lamellen(w.band)), g = new THREE.Group();
  teile.forEach((t) => t.dispose()); m.castShadow = m.receiveShadow = true; g.add(m);
  return g;
}

/** Lange Jan, Middelburg: achteckiger Backsteinschaft in zwei Absätzen mit Umgängen, darüber durchbrochene Laterne und Zwiebelhaube. Aufteilung der Höhe geschätzt */
function achteckturm(w: Extract<Wahrzeichen, { art: 'achteckturm' }>): THREE.Group {
  const wand: THREE.BufferGeometry[] = [], dach: THREE.BufferGeometry[] = [], hell: THREE.BufferGeometry[] = [], dunkel: THREE.BufferGeometry[] = [], { r, h } = w;
  const acht = (z: THREE.BufferGeometry[], ru: number, ro: number, y0: number, y1: number) => z.push(new THREE.CylinderGeometry(ro * r, ru * r, (y1 - y0) * h, 8).translate(0, ((y0 + y1) / 2) * h, 0));
  const rundum = (z: THREE.BufferGeometry[], b: number, y0: number, y1: number, t: number, ab: number, ecke = 0) => { for (let k = 0; k < 8; k++) z.push(new THREE.BoxGeometry(b * r, (y1 - y0) * h, t * r).translate(0, ((y0 + y1) / 2) * h, ab * r).rotateY(((k + (ecke ? 0 : 0.5)) * Math.PI) / 4)); };
  acht(wand, 1, 0.96, -0.01, 0.44); acht(hell, 1.08, 1.08, 0.44, 0.455); acht(wand, 0.88, 0.85, 0.455, 0.64); acht(hell, 0.98, 0.98, 0.64, 0.655);
  rundum(wand, 0.2, 0, 0.42, 0.2, 0.98, 1); rundum(dunkel, 0.26, 0.24, 0.39, 0.03, 0.905); rundum(dunkel, 0.26, 0.49, 0.61, 0.03, 0.8);
  // hölzerne Laterne in zwei Stufen
  acht(hell, 0.62, 0.62, 0.655, 0.675); rundum(hell, 0.1, 0.67, 0.75, 0.1, 0.58, 1); acht(dunkel, 0.4, 0.4, 0.67, 0.75); acht(hell, 0.68, 0.68, 0.75, 0.76);
  for (const [a, b, y0, y1] of [[0.68, 0.72, 0.76, 0.785], [0.72, 0.5, 0.785, 0.825], [0.5, 0.26, 0.825, 0.85], [0.3, 0.32, 0.885, 0.9], [0.32, 0.1, 0.9, 0.93], [0.08, 0.01, 0.93, 1]]) acht(dach, a, b, y0, y1);
  rundum(hell, 0.06, 0.85, 0.885, 0.06, 0.22, 1);
  return netze(new THREE.Group(), [[wand, w.wand], [dach, w.dach], [hell, '#d8d0bb'], [dunkel, '#2b2d30']]);
}

function achteck(w: Extract<Wahrzeichen, { art: 'achteck' }>): THREE.Group {
  const g = new THREE.Group(), { r, h } = w, wand: THREE.BufferGeometry[] = [], dach: THREE.BufferGeometry[] = [], zink: THREE.BufferGeometry[] = [], dunkel: THREE.BufferGeometry[] = [];
  const acht = (z: THREE.BufferGeometry[], ru: number, ro: number, y0: number, y1: number) => z.push(new THREE.CylinderGeometry(ro, ru, y1 - y0, 8).translate(0, (y0 + y1) / 2, 0));
  acht(wand, r, r, -1, h); acht(dach, r * 1.06, r * 0.2, h, h + r * 0.6);
  acht(zink, r * 0.17, r * 0.17, h + r * 0.55, h + r * 0.95); acht(zink, r * 0.21, 0.02, h + r * 0.95, h + r * 1.6);
  for (let k = 0; k < 8; k++) {
    wand.push(new THREE.BoxGeometry(0.7, h * 0.85 + 1, 0.7).translate(0, h * 0.425 - 0.5, r).rotateY((k * Math.PI) / 4));
    dunkel.push(new THREE.BoxGeometry(1.1, h * 0.5, 0.1).translate(0, h * 0.52, r * Math.cos(Math.PI / 8) + 0.02).rotateY(((k + 0.5) * Math.PI) / 4));
  }
  for (const [teile, farbe, rau] of [[wand, w.wand, 0.92], [dach, w.dach, 0.7], [zink, '#8d959a', 0.5], [dunkel, '#2a2c2e', 0.6]] as const) {
    const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ color: farbe, roughness: rau, flatShading: true }));
    teile.forEach((t) => t.dispose()); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  return g;
}

/** Dänischer Kirchturm: quadratischer Schaft mit Gesims und je zwei Schallöffnungen, darauf Pyramidenhelm oder Haube, offene Laterne und Spitze. Aufteilung geschätzt */
function kirchturm(w: Extract<Wahrzeichen, { art: 'kirchturm' }>): THREE.Group {
  const g = new THREE.Group(), { b, h, helm } = w, wand: THREE.BufferGeometry[] = [], dach: THREE.BufferGeometry[] = [], dunkel: THREE.BufferGeometry[] = [];
  const quader = (z: THREE.BufferGeometry[], br: number, y0: number, y1: number) => z.push(new THREE.BoxGeometry(br, y1 - y0, br).translate(0, (y0 + y1) / 2, 0));
  // Kegel mit vier Seiten, Kanten parallel zum Schaft; ru, ro: halbe Breite unten und oben
  const vier = (z: THREE.BufferGeometry[], ru: number, ro: number, y0: number, y1: number) => z.push(new THREE.CylinderGeometry(ro * Math.SQRT2, ru * Math.SQRT2, y1 - y0, 4).rotateY(Math.PI / 4).translate(0, (y0 + y1) / 2, 0));
  quader(wand, b, -1, h); quader(wand, b * 1.06, h - 0.5, h);
  for (let k = 0; k < 4; k++) for (const s of [-1, 1]) dunkel.push(new THREE.BoxGeometry(0.1, h * 0.12, b * 0.15).translate(b / 2 + 0.02, h * 0.82, s * b * 0.18).rotateY((k * Math.PI) / 2));
  if (w.laterne) {
    vier(dach, b * 0.54, b * 0.24, h, h + helm * 0.3);
    for (const x of [-1, 1]) for (const z of [-1, 1]) dach.push(new THREE.BoxGeometry(b * 0.07, helm * 0.25, b * 0.07).translate(x * b * 0.18, h + helm * 0.42, z * b * 0.18));
    vier(dach, b * 0.26, b * 0.12, h + helm * 0.54, h + helm * 0.7); vier(dach, b * 0.1, 0.02, h + helm * 0.7, h + helm);
  } else if (w.giebel) {
    const first = new THREE.BoxGeometry(b - 0.8, helm, b * 1.02).translate(0, h + helm / 2, 0), p = first.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > h + helm / 2) p.setZ(i, 0);
    dach.push(first);
    const n = 6; // Stufen je Giebel
    for (const s of [-1, 1]) for (let k = 0; k <= n; k++) wand.push(new THREE.BoxGeometry(0.7, helm / n + 0.02, Math.max(b * (1 - k / n), 0.9)).translate(s * (b / 2 - 0.35), h + (helm / n) * (k + 0.5), 0));
  } else vier(dach, b * 0.55, 0.03, h, h + helm);
  if (w.ecken) for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const an = (g: THREE.BufferGeometry) => g.translate((x * b) / 2, 0, (z * b) / 2);
    wand.push(an(new THREE.CylinderGeometry(b * 0.13, b * 0.13, h * 0.3, 8).translate(0, h * 0.95, 0)), an(new THREE.CylinderGeometry(b * 0.13, 0.05, h * 0.1, 8).translate(0, h * 0.75, 0)));
    dach.push(an(new THREE.ConeGeometry(b * 0.16, helm * 0.6, 8).translate(0, h * 1.1 + helm * 0.3, 0)));
  }
  for (const [teile, farbe, rau] of [[wand, w.wand, 0.92], [dach, w.dach, 0.7], [dunkel, '#23211f', 0.9]] as const) {
    const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ color: farbe, roughness: rau, flatShading: true }));
    teile.forEach((t) => t.dispose()); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  return g;
}

/** Venezianischer Wehrturm (Cres, Krk): leicht geböschter Schaft, Kranz mit Zinnen. Höhe und Zinnen geschätzt */
function wehrturm(w: Extract<Wahrzeichen, { art: 'wehrturm' }>): THREE.Mesh {
  const r = w.b / 2, h = w.h, n = w.ecken, teile = [new THREE.CylinderGeometry(r * 0.94, r * 1.08, h * 0.86, n).translate(0, h * 0.43, 0), new THREE.CylinderGeometry(r * 1.06, r * 1.02, h * 0.08, n).translate(0, h * 0.89, 0)];
  // Viereckiger Turm mit Zeltdach: keine Zinnen, das Dach steht über
  const zelt = n === 4 && !!w.helm;
  if (!zelt) for (let k = 0; k < 12; k++) teile.push(new THREE.BoxGeometry(0.5, h * 0.08, r * 0.3).translate(r * 0.93, h * 0.96, 0).rotateY((k * Math.PI) / 6) as unknown as THREE.CylinderGeometry);
  const m = new THREE.Mesh(mergeGeometries(teile.map((g) => g.toNonIndexed())), new THREE.MeshStandardMaterial({ color: w.helm?.wand ?? '#cbbf9f', roughness: 0.95 }));
  m.geometry.computeVertexNormals(); m.castShadow = true;
  if (w.helm) { const s = new THREE.Mesh(new THREE.ConeGeometry(w.b * (zelt ? 0.6 : 0.44), w.helm.h, w.ecken), new THREE.MeshStandardMaterial({ color: w.helm.dach, roughness: 0.7 })); s.position.y = (zelt ? h * 0.93 : w.h) + w.helm.h / 2 - (zelt ? 0 : 0.3); s.castShadow = true; m.add(s); }
  return m;
}

/** Leitfeuer Korshavn: rot-weißes Türmchen mit roter Laterne, daneben ein Pfahl mit orangefarbener Dreieckstafel aus Latten (nach Fotos, Maße geschätzt) */
function bake(): THREE.Group {
  const g = new THREE.Group(), zyl = (r: number, y0: number, y1: number) => new THREE.CylinderGeometry(r, r, y1 - y0, 20).translate(0, (y0 + y1) / 2, 0);
  const px = -7, latten: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 11; k++) latten.push(new THREE.BoxGeometry(0.05, 0.16, 2.1 * (1 - k / 11.5)).translate(px + 0.2, 4.3 + k * 0.215, 0));
  for (const s of [-1, 1]) latten.push(new THREE.BoxGeometry(0.06, 2.65, 0.1).rotateX(s * 0.415).translate(px + 0.16, 5.4, s * 0.52));
  for (const [teile, color] of [
    [[zyl(0.75, -0.3, 0.9), zyl(0.75, 1.8, 2.7)], '#f2f1ec'], [[zyl(0.755, 0.9, 1.8), zyl(0.3, 2.7, 2.9), zyl(0.24, 3.3, 3.65), new THREE.ConeGeometry(0.34, 0.4, 16).translate(0, 3.85, 0)], '#b3202a'],
    [[zyl(0.2, 2.9, 3.3)], '#d9e2e0'], [[new THREE.BoxGeometry(0.28, 8, 0.28).translate(px, 3.7, 0), new THREE.BoxGeometry(0.5, 2.6, 0.5).translate(px, 1, 0)], '#7d6f5e'], [latten, '#e58a35'],
  ] as [THREE.BufferGeometry[], string][]) {
    const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
    teile.forEach((t) => t.dispose()); m.castShadow = true; g.add(m);
  }
  return g;
}

/** Barocker Glockenturm (Klokketårn in Faaborg): gelb verputzter Schaft mit Uhr, dunkle Haube, offene Laterne, Spitze. Aufteilung der Höhe geschätzt */
function glockenturm(w: Extract<Wahrzeichen, { art: 'glockenturm' }>): THREE.Group {
  const g = new THREE.Group(), b = w.b, h = w.h, schaft: THREE.BufferGeometry[] = [], dunkel: THREE.BufferGeometry[] = [], hell: THREE.BufferGeometry[] = [];
  const quader = (z: THREE.BufferGeometry[], br: number, y0: number, y1: number, x = 0, t = 0) => z.push(new THREE.BoxGeometry(br, y1 - y0, br).translate(x, (y0 + y1) / 2, t));
  const acht = (z: THREE.BufferGeometry[], ro: number, ru: number, y0: number, y1: number) => z.push(new THREE.CylinderGeometry(ro, ru, y1 - y0, 8).rotateY(Math.PI / 8).translate(0, (y0 + y1) / 2, 0));
  quader(schaft, b, 0, h * 0.58);
  for (const x of [-1, 1]) for (const t of [-1, 1]) quader(schaft, b * 0.16, 0, h * 0.58, x * b * 0.45, t * b * 0.45);
  for (const y of [0.3, 0.57]) quader(hell, b * 1.08, h * y, h * (y + 0.015));
  for (let k = 0; k < 4; k++) {
    const dreh = (q: THREE.BufferGeometry) => q.rotateY((k * Math.PI) / 2);
    hell.push(dreh(new THREE.CylinderGeometry(b * 0.17, b * 0.17, 0.12, 16).rotateZ(Math.PI / 2).translate(b * 0.51, h * 0.51, 0)));
    for (const y of [0.13, 0.4]) dunkel.push(dreh(new THREE.BoxGeometry(0.1, h * 0.09, b * 0.16).translate(b * 0.505, h * y, 0)));
  }
  // Haube: geschweift, in drei Absätzen
  acht(dunkel, b * 0.6, b * 0.72, h * 0.585, h * 0.63); acht(dunkel, b * 0.42, b * 0.6, h * 0.63, h * 0.7); acht(dunkel, b * 0.24, b * 0.42, h * 0.7, h * 0.74);
  acht(hell, b * 0.18, b * 0.18, h * 0.74, h * 0.81);
  acht(dunkel, b * 0.12, b * 0.27, h * 0.81, h * 0.86); acht(dunkel, 0.04, b * 0.12, h * 0.86, h);
  for (const [teile, color] of [[schaft, '#dfae4a'], [dunkel, '#33363a'], [hell, '#efe9da']] as [THREE.BufferGeometry[], string][]) {
    const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
    teile.forEach((t) => t.dispose()); m.castShadow = true; g.add(m);
  }
  return g;
}

/** Runder gusseiserner Leuchtturm, nach oben schlanker, mit Farbbändern, Galerie und Laterne. Aufteilung der Höhe geschätzt */
function runderLeuchtturm({ b, h, laterne }: { b: number; h: number; laterne?: string }, farben: string[]): THREE.Group {
  const g = new THREE.Group(), schaft = h * 0.84, r = (y: number) => (b / 2) * (1 - 0.32 * (y / schaft)), n = farben.length;
  const zyl = (ro: number, ru: number, y0: number, y1: number, k = 28) => new THREE.CylinderGeometry(ro, ru, y1 - y0, k).translate(0, (y0 + y1) / 2, 0);
  const teil = (teile: THREE.BufferGeometry[], color: string) => { const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ color, roughness: 0.75 })); teile.forEach((t) => t.dispose()); m.castShadow = true; g.add(m); };
  farben.forEach((f, i) => { const y0 = (schaft * i) / n, y1 = (schaft * (i + 1)) / n; teil([zyl(r(y1), r(y0), y0, y1)], f); });
  const ro = r(schaft), dunkel: THREE.BufferGeometry[] = [zyl(ro * 1.45, ro * 1.1, schaft, schaft + 0.35), zyl(0.05, ro * 0.95, h * 0.94, h, 16)];
  for (let k = 0; k < 12; k++) dunkel.push(zyl(0.05, 0.05, schaft + 0.35, schaft + 1.4, 5).translate(ro * 1.4 * Math.cos((k * Math.PI) / 6), 0, ro * 1.4 * Math.sin((k * Math.PI) / 6)));
  for (let k = 0; k < 8; k++) dunkel.push(zyl(0.07, 0.07, schaft + 0.35, h * 0.94, 5).translate(ro * 0.8 * Math.cos((k * Math.PI) / 4), 0, ro * 0.8 * Math.sin((k * Math.PI) / 4)));
  for (let k = 0; k < 4; k++) dunkel.push(new THREE.BoxGeometry(0.15, 1.6, 0.8).translate(r(schaft * (0.2 + k * 0.2)) + 0.02, schaft * (0.2 + k * 0.2), 0).rotateY(k * 1.3));
  teil(dunkel, laterne ?? '#3b3a37');
  return g;
}

/** Viereckiger Leuchtturm aus gelbem Backstein in vier Geschossen (Brandaris), offene Laterne mit rotem Dach. Maße der Absätze geschätzt */
function leuchtturm(w: Extract<Wahrzeichen, { art: 'leuchtturm' }>): THREE.Group {
  if (w.rund) return runderLeuchtturm(w, w.rund);
  const stein: THREE.BufferGeometry[] = [], rot: THREE.BufferGeometry[] = [], dunkel: THREE.BufferGeometry[] = [], { b, h } = w, g = new THREE.Group();
  const quader = (ziel: THREE.BufferGeometry[], bx: number, y0: number, y1: number, bz = bx, x = 0, z = 0) => ziel.push(new THREE.BoxGeometry(bx, y1 - y0, bz).translate(x, (y0 + y1) / 2, z));
  const stufe = (h * 0.86) / 4;
  for (let k = 0; k < 4; k++) {
    const br = b * (1 - 0.045 * k);
    quader(stein, br, k * stufe, (k + 1) * stufe);
    quader(stein, br * 1.05, (k + 1) * stufe - 0.5, (k + 1) * stufe);
    for (const s of [-1, 1]) { quader(dunkel, 1.1, (k + 0.45) * stufe, (k + 0.45) * stufe + 2, 0.1, 0, s * br / 2); quader(dunkel, 0.1, (k + 0.45) * stufe, (k + 0.45) * stufe + 2, 1.1, s * br / 2); }
  }
  // Galerie mit Geländer, Laterne aus Pfosten: Das Licht muss hindurchscheinen
  const y0 = h * 0.86, y1 = h * 0.95, r = b * 0.2;
  quader(dunkel, b * 0.98, y0, y0 + 0.3);
  for (const s of [-1, 1]) { quader(dunkel, b * 0.96, y0 + 1.2, y0 + 1.3, 0.08, 0, s * b * 0.48); quader(dunkel, 0.08, y0 + 1.2, y0 + 1.3, b * 0.96, s * b * 0.48); }
  for (let k = 0; k < 8; k++) rot.push(new THREE.CylinderGeometry(0.09, 0.09, y1 - y0, 6).translate(r * Math.cos(k * Math.PI / 4), (y0 + y1) / 2, r * Math.sin(k * Math.PI / 4)));
  rot.push(new THREE.CylinderGeometry(r, r, 0.3, 16).translate(0, y0 + 0.4, 0), new THREE.ConeGeometry(r * 1.2, h * 0.05, 16).translate(0, h * 0.975, 0));
  for (const [teile, color] of [[stein, '#c9ad72'], [rot, '#a8281f'], [dunkel, '#3b3a37']] as const) {
    const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
    teile.forEach((t) => t.dispose()); m.castShadow = true; g.add(m);
  }
  return g;
}

/** Rundes Stadttor aus Backstein mit Kegeldach und Glockentürmchen (Drommedaris in Enkhuizen). Aufteilung der Höhe geschätzt */
function stadttor(w: Extract<Wahrzeichen, { art: 'stadttor' }>): THREE.Group {
  const g = new THREE.Group(), r = w.b / 2, h = w.h;
  const zyl = (ro: number, ru: number, y0: number, y1: number, n: number) => new THREE.CylinderGeometry(ro, ru, y1 - y0, n).translate(0, (y0 + y1) / 2, 0);
  const fenster: THREE.BufferGeometry[] = [];
  for (const y of [h * 0.16, h * 0.32]) for (let k = 0; k < 10; k++) fenster.push(new THREE.BoxGeometry(0.15, 1.8, 1.1).translate(r, y, 0).rotateY((k * Math.PI) / 5));
  for (const [teile, color] of [
    [[zyl(r, r * 1.02, 0, h * 0.44, 32), zyl(r * 1.03, r * 1.03, h * 0.425, h * 0.445, 32),
      // kleiner Rundbau daneben, in Richtung psi
      zyl(r * 0.54, r * 0.56, 0, h * 0.3, 24).translate(r * 1.64, 0, 0), new THREE.BoxGeometry(r * 1.2, h * 0.3, r * 0.75).translate(r * 1.05, h * 0.15, 0)], '#8d5a43'],
    [[zyl(r * 0.24, r * 1.06, h * 0.445, h * 0.66, 32), zyl(r * 0.3, r * 0.3, h * 0.8, h * 0.815, 8), zyl(0.05, r * 0.27, h * 0.815, h, 8), zyl(0.05, r * 0.6, h * 0.3, h * 0.42, 24).translate(r * 1.64, 0, 0)], '#4a4d52'],
    [[zyl(r * 0.22, r * 0.22, h * 0.64, h * 0.8, 8)], '#e4dfd2'],
    [fenster, '#2f2f30'],
  ] as [THREE.BufferGeometry[], string][]) {
    const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
    teile.forEach((t) => t.dispose()); m.castShadow = true; g.add(m);
  }
  return g;
}

/** Schwimmdock: Ponton mit zwei Seitenkästen, an den Enden offen; Kräne und Betondalben nach Fotos (Svendborg), Maße geschätzt */
function dock(w: Extract<Wahrzeichen, { art: 'dock' }>): THREE.Mesh {
  const teile: THREE.BufferGeometry[] = [], wand = w.farbe ?? '#6d7f8c', spur = `#${new THREE.Color(wand).multiplyScalar(0.8).getHexString()}`;
  const dazu = (g: THREE.BufferGeometry, hex: string) => { const f = new THREE.Color(hex), n = g.getAttribute('position').count; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [f.r, f.g, f.b][i % 3]), 3)); teile.push(g.index ? g.toNonIndexed() : g); };
  dazu(new THREE.BoxGeometry(w.l, 2.4, w.b).translate(0, 0.4, 0), w.boden ?? wand);
  for (const s of [-1, 1]) {
    const z = s * (w.b / 2 - 1.9);
    dazu(new THREE.BoxGeometry(w.l * 0.94, w.h, 3.6).translate(0, w.h / 2 + 1, z), wand);
    dazu(new THREE.BoxGeometry(w.l * 0.94, 0.25, 4.4).translate(0, w.h + 1.1, z), w.farbe ? '#8d969c' : wand);
    if (!w.farbe) continue;
    // Rostrand an der Wasserlinie, Laufspuren; Geländer und Aufbauten oben, Rippen innen
    dazu(new THREE.BoxGeometry(w.l * 0.942, 0.9, 3.66).translate(0, 2, z), '#6e4a3a');
    for (let i = 0; i < w.l / 4; i++) { const k = (i * 0.618 + 0.3 * s + 1) % 1, hoch = w.h * (0.25 + 0.6 * ((i * 0.37) % 1)); dazu(new THREE.BoxGeometry(0.3 + 0.9 * ((i * 0.73) % 1), hoch, 3.64).translate(w.l * 0.93 * (k - 0.5), w.h + 0.95 - hoch / 2, z), i % 3 ? spur : '#75685f'); }
    for (const k of [-1, 1]) dazu(new THREE.BoxGeometry(w.l * 0.94, 0.08, 0.08).translate(0, w.h + 2.2, z + k * 2.1), '#c9ced0');
    for (let i = 0; i < 4; i++) dazu(new THREE.BoxGeometry(4 + 2 * ((i * 7) % 3), 2.2, 2.4).translate(w.l * (-0.36 + 0.22 * i + 0.03 * s), w.h + 2.3, z), '#a9b0b3');
    for (let x = -w.l * 0.44; x < w.l * 0.45; x += 9) dazu(new THREE.BoxGeometry(0.5, w.h * 0.9, 0.5).translate(x, w.h / 2 + 1, z - s * 1.95), '#4a4440');
  }
  for (const [u, s, hex] of w.kraene ?? []) {
    const z = -s * (w.b / 2 - 1.9), y = w.h + 1.2;
    dazu(new THREE.CylinderGeometry(0.7, 1.3, 5, 8).translate(u, y + 2.5, z), hex); dazu(new THREE.BoxGeometry(2.6, 2.4, 2.2).translate(u, y + 6, z), hex);
    dazu(new THREE.BoxGeometry(0.7, 15, 0.7).translate(0, 7.5, 0).rotateZ(-0.3).translate(u + 0.8, y + 6.5, z), hex);
  }
  if (w.dalbe) { const [u, v, r] = w.dalbe; dazu(new THREE.CylinderGeometry(r, r, 5, 24).translate(u, 0.9, -v), '#a9a797'); dazu(new THREE.BoxGeometry(r * 1.6, 0.5, 1.6).translate(u + r * 1.4, 3, -v), '#9b9a8d'); }
  const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  teile.forEach((g) => g.dispose());
  m.castShadow = m.receiveShadow = true;
  return m;
}

/**
 * Felsinsel mit Steilküste (Helgoland): rote Buntsandsteinwände mit hellen Bändern, oben Gras, fällt von West nach Ost ab. Umriss aus der Karte,
 * Bänder und Vorsprünge erfunden. Der Turm ist viereckig aus rotem Backstein.
 */
function felsen(w: Extract<Wahrzeichen, { art: 'felsen' }>): THREE.Group {
  const g = new THREE.Group(), xs = w.pts.map((p) => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
  const kante = (x: number) => w.west + ((w.ost - w.west) * (x - x0)) / (x1 - x0);
  // Kanten auf höchstens 14 m teilen, damit die Wand nicht glatt wirkt
  const rand = w.pts.flatMap(([ax, ay], i): [number, number][] => {
    const [bx, by] = w.pts[(i + 1) % w.pts.length], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 14));
    return Array.from({ length: n }, (_, k) => [ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  });
  const lagen = 11, pos: number[] = [], farbe: number[] = [], index: number[] = [], N = rand.length;
  const rot = ['#8f3f2c', '#a24a33', '#7d3526', '#b0563b', '#94432f'].map((c) => new THREE.Color(c)), hell = new THREE.Color('#c79a7c'), geroell = new THREE.Color('#7a4a3a');
  for (let j = 0; j <= lagen; j++) for (let i = 0; i < N; i++) {
    const [x, y] = rand[i], [vx, vy] = rand[(i + N - 1) % N], [nx, ny] = rand[(i + 1) % N], l = Math.hypot(nx - vx, ny - vy) || 1, t = j / lagen;
    // unten steht die Wand etwas vor (Schutthalde), dazwischen Vorsprünge
    const vor = 7 * (1 - t) ** 2 + 1.6 * Math.sin(i * 2.4 + j * 1.7) * (j < lagen ? 1 : 0), innen = Math.sign(THREE.ShapeUtils.area(w.pts.map(([a, b]) => new THREE.Vector2(a, b)))) || 1;
    pos.push(x + ((ny - vy) / l) * vor * innen, -1.5 + t * (kante(x) + 1.5), -(y - ((nx - vx) / l) * vor * innen));
    const c = j === 0 ? geroell : j % 4 === 2 ? hell : rot[j % rot.length]; farbe.push(c.r, c.g, c.b);
    if (j < lagen) { const a = j * N + i, b = j * N + ((i + 1) % N); index.push(a, b, a + N, b, b + N, a + N); }
  }
  const wand = new THREE.BufferGeometry();
  wand.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wand.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3)); wand.setIndex(index); wand.computeVertexNormals();
  const mw = new THREE.Mesh(wand, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, flatShading: true }));
  const oben = new THREE.BufferGeometry();
  oben.setAttribute('position', new THREE.Float32BufferAttribute(rand.flatMap(([x, y]) => [x, kante(x), -y]), 3));
  oben.setIndex(THREE.ShapeUtils.triangulateShape(rand.map(([x, y]) => new THREE.Vector2(x, y)), []).flat()); oben.computeVertexNormals();
  const mo = new THREE.Mesh(oben, new THREE.MeshStandardMaterial({ color: '#7f9a56', roughness: 1, side: THREE.DoubleSide }));
  const stein: THREE.BufferGeometry[] = [];
  for (const n of w.nadeln) stein.push(new THREE.CylinderGeometry(n.r * 0.75, n.r * 1.25, n.h + 1.5, 7, 6).translate(n.x, n.h / 2 - 0.75, -n.y).toNonIndexed());
  const y0 = kante(w.x), ziegel = [new THREE.BoxGeometry(8, w.turm * 0.86, 8).translate(w.x, y0 + w.turm * 0.43, -w.y), new THREE.BoxGeometry(9.6, 0.8, 9.6).translate(w.x, y0 + w.turm * 0.86, -w.y)];
  const laterne = [new THREE.CylinderGeometry(0.3, 2.4, w.turm * 0.05, 12).translate(w.x, y0 + w.turm * 0.985, -w.y), ...[0, 1, 2, 3, 4, 5].map((k) => new THREE.CylinderGeometry(0.1, 0.1, w.turm * 0.1, 6).translate(w.x + 2.1 * Math.cos((k * Math.PI) / 3), y0 + w.turm * 0.91, -w.y + 2.1 * Math.sin((k * Math.PI) / 3)))];
  g.add(mw, mo);
  for (const [teile, color] of [[stein, '#94432f'], [ziegel, '#8d4a3c'], [laterne, '#3b3a37']] as const) {
    if (!teile.length) continue;
    g.add(new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }))); teile.forEach((t) => t.dispose());
  }
  return g;
}

/**
 * Beltbrücken: aus wenigen Stäben gebaut, alles ein Netz. Ohne Nebel, sonst wären sie auf 1,5 km verschwunden; dafür ist der Dunst in die Farbe gemischt.
 * Gliederung nach Fotos vereinfacht, Zahl der Felder geschätzt.
 */
function beltbruecke(w: Extract<Wahrzeichen, { art: 'fachwerkbruecke' | 'haengebruecke' }>): THREE.Group {
  const g = new THREE.Group(), l = Math.hypot(w.bis[0] - w.von[0], w.bis[1] - w.von[1]), stahl: THREE.BufferGeometry[] = [], beton: THREE.BufferGeometry[] = [];
  const stab = (a: [number, number, number], b: [number, number, number], d: number, ziel = stahl) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), q = new THREE.BoxGeometry(d, A.distanceTo(B), d);
    ziel.push(q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2));
  };
  const q = w.b / 2;
  if (w.art === 'fachwerkbruecke') {
    // Obergurt: über den Pfeilern doppelt so hoch wie in Feldmitte
    const oben = (x: number) => { const d = Math.min(...w.pfeiler.map((p) => Math.abs(p - x))); return w.h + 9 + 13 * Math.max(0, 1 - d / 55) ** 1.3; };
    const a = w.pfeiler[0] - 137, e = w.pfeiler.at(-1)! + 137, n = Math.round((e - a) / 13.7);
    stahl.push(new THREE.BoxGeometry(l, 2.2, w.b).translate(l / 2, w.h, 0));
    for (let i = 0; i < n; i++) for (const z of [-q, q]) {
      const x0 = a + ((e - a) * i) / n, x1 = a + ((e - a) * (i + 1)) / n;
      stab([x0, oben(x0), z], [x1, oben(x1), z], 1.3); stab([x0, w.h, z], [x0, oben(x0), z], 0.8);
      stab(i % 2 ? [x0, oben(x0), z] : [x0, w.h, z], i % 2 ? [x1, w.h, z] : [x1, oben(x1), z], 0.8);
    }
    for (const p of w.pfeiler) beton.push(new THREE.BoxGeometry(9, w.h + 4, w.b + 4).translate(p, (w.h - 5) / 2, 0));
    for (const p of [a, e]) beton.push(new THREE.BoxGeometry(12, w.h + 3, w.b + 3).translate(p, w.h / 2 - 2, 0));
    // Zufahrten auf Betonstützen
    for (let x = a - 30; x > 8; x -= 30) beton.push(new THREE.BoxGeometry(3, w.h, w.b).translate(x, w.h / 2, 0));
    for (let x = e + 30; x < l - 8; x += 30) beton.push(new THREE.BoxGeometry(3, w.h, w.b).translate(x, w.h / 2, 0));
  } else {
    const [p0, p1] = w.pfeiler, seil = (x: number) => x < p0 ? w.h + (w.turm - w.h) * (1 - (p0 - x) / 240) ** 1.15 : x > p1 ? w.h + (w.turm - w.h) * (1 - (x - p1) / 240) ** 1.15 : w.h + 4 + (w.turm - w.h - 4) * ((2 * x - p0 - p1) / (p1 - p0)) ** 2;
    beton.push(new THREE.BoxGeometry(l, 3, w.b).translate(l / 2, w.h, 0));
    for (const p of [p0, p1]) for (const z of [-q, q]) beton.push(new THREE.BoxGeometry(7, w.turm + 4, 5).translate(p, w.turm / 2 - 2, z));
    for (const p of [p0, p1]) for (const y of [w.h - 5, w.turm - 4]) beton.push(new THREE.BoxGeometry(5, 5, w.b).translate(p, y, 0));
    for (const z of [-q, q]) for (let x = p0 - 238; x < p1 + 236; x += 20) { const n = Math.min(x + 20, p1 + 238); stab([x, seil(x), z], [n, seil(n), z], 0.9); if (seil(n) > w.h + 3) stab([n, w.h, z], [n, seil(n), z], 0.25); }
    for (let x = p0 - 240; x > 10; x -= 40) beton.push(new THREE.BoxGeometry(3, w.h, w.b * 0.7).translate(x, w.h / 2, 0));
    for (let x = p1 + 240; x < l - 10; x += 40) beton.push(new THREE.BoxGeometry(3, w.h, w.b * 0.7).translate(x, w.h / 2, 0));
  }
  for (const [teile, color] of [[stahl, '#8d9aa3'], [beton, '#a9b1b4']] as const) {
    g.add(new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ color, roughness: 1, fog: false }))); teile.forEach((t) => t.dispose());
  }
  g.position.set(w.von[0], 0, -w.von[1]); g.rotation.y = Math.atan2(w.bis[1] - w.von[1], w.bis[0] - w.von[0]);
  return g;
}

/** Flutlicht auf einem fertigen Bau: senkrechte Flächen warm, in Kegeln nebeneinander, Dächer und Mauerkronen kaum. Tags ohne Wirkung, darum übersetzt der Wechsel auf Nacht nichts */
function flutlicht(o: THREE.Object3D) {
  const fertig = new Set<THREE.Material>();
  o.traverse((q) => {
    const m = (q as THREE.Mesh).material as THREE.MeshStandardMaterial; if (!(q as THREE.Mesh).isMesh || !m.isMeshStandardMaterial || fertig.has(m)) return; fertig.add(m);
    const vorher = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
    m.onBeforeCompile = (s, r) => {
      vorher(s, r); s.uniforms.uFlut = FENSTERLICHT;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlutOrt; varying float vFlutWand;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vFlutOrt = (modelMatrix * vec4(position, 1.0)).xyz; vFlutWand = 1.0 - abs(normal.y);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlutOrt; varying float vFlutWand; uniform float uFlut;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.72, 0.42) * uFlut * (0.03 + vFlutWand * (0.24 + 0.11 * cos((vFlutOrt.x + vFlutOrt.z) * 0.45)));');
    };
    m.customProgramCacheKey = () => `${key}-flut`;
  });
}

export function buildWahrzeichen(liste: Wahrzeichen[], boden: (x: number, y: number) => number, hafen = ''): THREE.Group {
  const g = new THREE.Group();
  liste.forEach((w, i) => {
    if (w.art === 'felsen') { g.add(felsen(w)); return; } // steht schon in Weltkoordinaten
    if (w.art === 'fachwerkbruecke' || w.art === 'haengebruecke') { g.add(beltbruecke(w)); return; } // ebenso
    if (w.art === 'stadtmauer') { const m = baueStadtmauer(w, boden); if (belegt(hafen, w.art)) flutlicht(m); g.add(m); return; } // ebenso
    const o = w.art === 'arena' ? arena(w) : w.art === 'muehle' ? muehle(w) : w.art === 'stumpf' ? stumpf(w) : w.art === 'tretkran' ? tretkran(w) : w.art === 'torhaus' ? torhaus(w) : w.art === 'kompagnietor' ? kompagnietor(w) : w.art === 'treppenturm' ? treppenturm(w) : w.art === 'molenfeuer' ? molenfeuer(w) : w.art === 'leitstand' ? leitstand(w) : w.art === 'turm' ? turm(w) : w.art === 'elbphilharmonie' ? elbphilharmonie(w) : w.art === 'speicher' ? speicherstadt(w) : w.art === 'wasserschloss' ? wasserschloss() : w.art === 'segelturm' ? segelturm(w) : w.art === 'columbus' ? columbus(w) : w.art === 'klimahaus' ? klimahaus(w) : w.art === 'stufenturm' ? stufenturm(w) : w.art === 'werft' ? werft(w) : w.art === 'badehotel' ? badehotel() : w.art === 'giebelreihe' ? giebelreihe(w) : w.art === 'eisturm' ? eisturm(w) : w.art === 'treppenkirche' ? treppenkirche(w) : w.art === 'festung' ? festung(w) : w.art === 'burg' ? burg(w) : w.art === 'palastfront' ? palastfront(w) : w.art === 'tempel' ? tempel(w) : w.art === 'schloss' ? schloss(w) : w.art === 'schaft' ? schaft(w) : w.art === 'gitterturm' ? gitterturm(w) : w.art === 'kuppel' ? kuppel(w) : w.art === 'kirche' ? kirche(w) : w.art === 'achteckturm' ? achteckturm(w) : w.art === 'semaphor' ? semaphor(w) : w.art === 'segelkirche' ? segelkirche(w) : w.art === 'achteck' ? achteck(w) : w.art === 'kirchturm' ? kirchturm(w) : w.art === 'wehrturm' ? wehrturm(w) : w.art === 'glockenturm' ? glockenturm(w) : w.art === 'bake' ? bake() : w.art === 'leuchtturm' ? leuchtturm(w) : w.art === 'stadttor' ? stadttor(w) : w.art === 'dock' ? dock(w) : kran(w, i);
    o.position.set(w.x, (felsHoehe(liste, w.x, w.y) ?? boden(w.x, w.y)) - 0.3, -w.y);
    o.rotation.y = (w.psiDeg * Math.PI) / 180;
    // Arena und Kräne in Pula haben eigenes Licht
    if (w.art !== 'arena' && w.art !== 'kran' && belegt(hafen, w.art)) flutlicht(o);
    g.add(o);
  });
  return g;
}
