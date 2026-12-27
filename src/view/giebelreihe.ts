import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Wahrzeichen } from '../hafen/harbor';
import { FENSTERLICHT } from './mauerwerk';

// Holzhäuser mit Giebeln zum Wasser und die Kirche mit Treppengiebeln (Bagenkop). Lage und Größe aus OpenStreetMap, Aufteilung nach Fotos (nur als
// Vorlage), Höhen daraus geschätzt. Rahmen: x entlang der Front, z zum Betrachter, Ursprung an der linken Ecke der Front.

const DACH = '#34373b', WEISS = '#f1efe9', GLAS = '#26303a';

/** sammelt Teile mit Farbe je Ecke: ein Zeichenaufruf je Bauwerk; Scheiben leuchten nachts zum Teil */
class Bau {
  private teile: THREE.BufferGeometry[] = [];
  private farbe = new THREE.Color();
  private scheiben = 0;
  dazu(farbe: string, g: THREE.BufferGeometry, licht = 0) {
    const n = g.index ? g.toNonIndexed() : g, z = n.getAttribute('position').count, a = new Float32Array(z * 3);
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
    this.farbe.set(farbe);
    for (let i = 0; i < z; i++) a.set([this.farbe.r, this.farbe.g, this.farbe.b], i * 3);
    n.setAttribute('color', new THREE.BufferAttribute(a, 3)); n.setAttribute('aLicht', new THREE.BufferAttribute(new Float32Array(z).fill(licht), 1));
    this.teile.push(n);
  }
  kasten(farbe: string, x: number, y: number, z: number, b: number, h: number, t: number, dreh = 0, licht = 0) { this.dazu(farbe, new THREE.BoxGeometry(b, h, t).rotateZ(dreh).translate(x, y, z), licht); }
  /** Sprossenfenster auf der Front, auf Wunsch mit weißen Läden */
  fenster(x: number, y: number, z: number, b: number, h: number, laeden = false) {
    this.kasten(WEISS, x, y, z + 0.03, b + 0.24, h + 0.24, 0.06);
    this.kasten(GLAS, x, y, z + 0.06, b, h, 0.05, 0, this.scheiben++ % 5 < 2 ? 1 : 0);
    this.kasten(WEISS, x, y, z + 0.09, 0.07, h, 0.03); this.kasten(WEISS, x, y + h * 0.1, z + 0.09, b, 0.06, 0.03);
    if (laeden) for (const s of [-1, 1]) this.kasten(WEISS, x + s * (b * 0.75 + 0.16), y, z + 0.05, b * 0.5, h + 0.1, 0.06);
  }
  /** Geländer: Handlauf, Fußleiste und Stäbe */
  gelaender(x0: number, x1: number, y: number, z: number, abstand = 0.45) {
    const b = x1 - x0, m = (x0 + x1) / 2;
    this.kasten(WEISS, m, y + 1, z, b, 0.09, 0.09); this.kasten(WEISS, m, y + 0.12, z, b, 0.07, 0.06);
    for (let i = 0, n = Math.round(b / abstand); i <= n; i++) this.kasten(WEISS, x0 + (b * i) / n, y + 0.55, z, 0.07, 0.9, 0.05);
  }
  /** Haus mit Giebel nach vorn und hinten: Mitte x, Vorderkante z, Breite, Tiefe, Unterkante, Traufe, Steigung; gibt die Firsthöhe */
  giebel(wand: string, dach: string, x: number, z: number, b: number, t: number, unten: number, traufe: number, steil: number, ortgang = WEISS): number {
    const first = traufe + (b / 2) * steil, lang = Math.hypot(b / 2, first - traufe), w = Math.atan2(first - traufe, b / 2);
    this.dazu(wand, new THREE.ExtrudeGeometry(new THREE.Shape([[-b / 2, unten], [b / 2, unten], [b / 2, traufe], [0, first], [-b / 2, traufe]].map(([p, q]) => new THREE.Vector2(p, q))), { depth: t, bevelEnabled: false }).translate(x, 0, z - t));
    for (const s of [-1, 1]) {
      const lage = (g: THREE.BufferGeometry, zz: number, y = 0) => g.translate(s * -0.05, y, 0).rotateZ(s * w).translate(x - (s * b) / 4, (traufe + first) / 2, zz);
      this.dazu(dach, lage(new THREE.BoxGeometry(lang + 0.12, 0.14, t + 0.6), z - t / 2, 0.08));
      for (const zz of [z + 0.32, z - t - 0.32]) this.dazu(ortgang, lage(new THREE.BoxGeometry(lang + 0.14, 0.24, 0.07), zz));
    }
    return first;
  }
  fertig(): THREE.Group {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), g = new THREE.Group();
    m.onBeforeCompile = (s) => {
      s.uniforms.uFensterlicht = FENSTERLICHT;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLicht; varying float vLicht;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLicht = aLicht;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFensterlicht; varying float vLicht;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.72, 0.38) * vLicht * uFensterlicht;');
    };
    m.customProgramCacheKey = () => 'giebelreihe';
    const mesh = new THREE.Mesh(mergeGeometries(this.teile), m);
    this.teile.forEach((t) => t.dispose()); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
    return g;
  }
}

/** Reihe aus n Giebeln; mit Terrasse: weißes Erdgeschoss über die ganze Tiefe, darauf zurückgesetzt das Holzhaus mit Balkon im Giebel */
export function giebelreihe(w: Extract<Wahrzeichen, { art: 'giebelreihe' }>): THREE.Group {
  const o = new Bau(), b = w.l / w.n, dach = w.dach ?? DACH;
  if (w.terrasse) {
    const eg = 3.1, vor = w.terrasse;
    o.kasten(WEISS, w.l / 2, eg / 2 - 0.2, -w.t / 2, w.l, eg + 0.4, w.t);
    o.gelaender(0, w.l, eg, -0.1);
    for (let i = 0; i < w.n; i++) {
      const x = b * (i + 0.5), z = -vor, traufe = eg + 3.3;
      const first = o.giebel(w.wand, dach, x, z, b, w.t - vor, eg, traufe, 1.05);
      // unten: Türen und Fenster im weißen Sockel, dazwischen halbhohe Trennwände der Terrassen
      for (const s of [-1, 1]) o.fenster(x + s * b * 0.22, 1.15, 0, 1.2, 2, false);
      o.kasten(WEISS, b * i + 0.05, 0.6, 1.1, 0.12, 1.6, 2.2);
      // oben: Terrassentür, Balkontür im Giebel, ein Fenster mit Läden
      o.fenster(x - b * 0.2, eg + 1.2, z, 1.5, 2.1, true); o.fenster(x + b * 0.27, eg + 1.4, z, 0.9, 1.3);
      o.fenster(x + b * 0.13, eg + 3.75, z, 0.9, 1.9); o.fenster(x - b * 0.17, eg + 3.9, z, 0.8, 0.9, true);
      o.kasten(WEISS, x + b * 0.13, eg + 2.75, z + 0.45, 1.9, 0.12, 0.9); o.gelaender(x + b * 0.13 - 0.95, x + b * 0.13 + 0.95, eg + 2.75, z + 0.87, 0.32);
      for (const s of [-1, 1]) o.kasten(WEISS, x + b * 0.13 + s * 0.93, eg + 3.75, z + 0.45, 0.06, 0.08, 0.86);
      // Zierkreuz und Spieß am First
      o.kasten(WEISS, x, first - 0.75, z + 0.34, b * 0.2, 0.09, 0.07); o.kasten(WEISS, x, first, z + 0.36, 0.09, 1.7, 0.07);
      if (i) { const g = new THREE.CylinderGeometry(0.05, 0.05, 3.2, 6).translate(b * i, eg + 1.7, z + 0.08); o.dazu('#c9ccca', g); }
      if (i % 3 === 1) o.kasten('#2b2d30', x + 0.6, first + 0.3, z - w.t * 0.45, 0.3, 1.2, 0.3);
    }
  } else {
    for (let i = 0; i < w.n; i++) {
      const x = b * (i + 0.5), first = o.giebel(w.wand, dach, x, 0, b - 0.06, w.t, -0.4, w.h, w.steil ?? 0.6);
      for (const s of b > 5.5 ? [-0.27, 0.05, 0.3] : [-0.22, 0.2]) o.fenster(x + s * b, 1.7, 0, 1.1, 1.3);
      if (first - w.h > 2.4) o.fenster(x, w.h + (first - w.h) * 0.35, 0, 0.8, 1.1);
    }
    o.gelaender(0, w.l, 0.3, 2.2, 0.6);
  }
  if (w.turm) turmTeile(o, w.turm.x, -w.t / 2, w.turm.b, w.turm.h, w.wand, dach);
  return o.fertig();
}

function turmTeile(o: Bau, x: number, z: number, b: number, h: number, wand: string, dach: string) {
  o.kasten(wand, x, h / 2 - 0.3, z, b, h + 0.6, b);
  for (const s of [-1, 1]) {
    o.fenster(x + s * b * 0.23, h - 1.1, z + b / 2, b * 0.32, 1.1);
    // gleiche Fenster an den Seiten
    o.kasten(GLAS, x + s * (b / 2 + 0.03), h - 1.1, z, 0.06, 1.1, b * 0.7); o.kasten(WEISS, x + s * (b / 2 + 0.03), h - 0.45, z, 0.1, 0.14, b * 0.8); o.kasten(WEISS, x + s * (b / 2 + 0.03), h - 1.75, z, 0.1, 0.14, b * 0.8);
  }
  o.dazu(dach, new THREE.ConeGeometry(b * 0.85, b * 0.3, 4).rotateY(Math.PI / 4).translate(x, h + b * 0.15, z));
}

/** Frei stehender Turm mit Fensterkranz unter dem flachen Zeltdach (alter Eisturm im Fischereihafen) */
export function eisturm(w: Extract<Wahrzeichen, { art: 'eisturm' }>): THREE.Group {
  const o = new Bau(); turmTeile(o, 0, 0, w.b, w.h, WEISS, '#6d6f70'); return o.fertig();
}

/** Weiß gekalkte Kirche: Schiff und niedrigerer Chor zwischen Treppengiebeln, rotes Ziegeldach, Dachreiter mit spitzem Helm. Ursprung in der Mitte des Schiffs, x längs */
export function treppenkirche(w: Extract<Wahrzeichen, { art: 'treppenkirche' }>): THREE.Group {
  const o = new Bau(), kalk = '#f2f0ea', ziegel = '#b4512f', stein = '#8b8780';
  const schiff = (x0: number, x1: number, b: number, traufe: number, stufen: number) => {
    const first = traufe + (b / 2) * 1.15, l = x1 - x0, m = (x0 + x1) / 2, lang = Math.hypot(b / 2, first - traufe), wn = Math.atan2(first - traufe, b / 2);
    o.kasten(kalk, m, traufe / 2, 0, l, traufe, b); o.kasten(stein, m, 0.2, 0, l + 0.25, 1, b + 0.25);
    for (const s of [-1, 1]) o.dazu(ziegel, new THREE.BoxGeometry(l - 0.5, 0.2, lang + 0.25).translate(0, 0.08, s * 0.08).rotateX(s * wn).translate(m, (traufe + first) / 2, (s * b) / 4));
    // Treppengiebel: übereinander schmaler werdende Lagen, überragen das Dach
    for (const x of [x0, x1]) for (let i = 0; i < stufen; i++) { const u = traufe + ((first - traufe) * i) / stufen, br = b * (1 - i / stufen) + 0.5; o.kasten(kalk, x, u + 0.55, 0, 0.6, (first - traufe) / stufen + 1.1, br); }
    const n = Math.max(2, Math.round(l / 4));
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) o.kasten(GLAS, x0 + (l * (i + 0.5)) / n, traufe * 0.55, s * (b / 2 + 0.02), 0.9, traufe * 0.42, 0.08, 0, i % 2);
    return first;
  };
  schiff(-w.l / 2 - w.chor.l, -w.l / 2 + 0.3, w.chor.b, w.chor.h ?? w.h * 0.72, 5);
  const first = schiff(-w.l / 2, w.l / 2, w.b, w.h, 7);
  // Portal mit dunkler Tür in der Giebelwand
  for (const x of [w.l / 2 + 0.32, -w.l / 2 - w.chor.l - 0.32]) { o.kasten('#3a3029', x, 1.6, 0, 0.06, 2.6, 1.6); o.kasten(GLAS, x, w.h + 0.6, 0, 0.06, 1.7, 0.8); }
  if (!w.helm) return o.fertig();
  const xr = -w.l * 0.2, blei = '#59605f';
  o.kasten(blei, xr, first + 0.4, 0, 1.9, 1.6, 1.9); for (const a of [-1, 1]) for (const e of [-1, 1]) o.kasten(blei, xr + a * 0.75, first + 1.9, e * 0.75, 0.2, 1.6, 0.2);
  o.dazu(blei, new THREE.ConeGeometry(1.35, w.helm, 8).translate(xr, first + 2.6 + w.helm / 2, 0));
  o.kasten('#c9a44a', xr, first + 2.9 + w.helm, 0, 0.09, 1.3, 0.09);
  return o.fertig();
}
