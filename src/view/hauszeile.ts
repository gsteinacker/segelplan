import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { felsHoehe, hoeheAt, type Harbor } from '../hafen/harbor';
import type { Netz } from './haeuser';

// Zeile schmaler Stadthäuser, wo die Karte nur ganze Blöcke kennt (Stadtkai Sønderborg). Reihenfolge, Breiten, Farben und Giebel nach Fotos (nur als
// Vorlage), Höhen daraus geschätzt. In Altstädten entstehen Zeilen auch aus den Blocks der Karte (`zeilenAusBloecken` in planHarbor.ts). Die Blöcke der Karte bleiben als niedrige Hinterhäuser stehen, siehe `hinterZeile`.

type P3 = [number, number, number];
const TIEFE = 11, STEIL = 0.85;

/** Steht dieser Umriss hinter einer Hauszeile? Dann verdeckt sie ihn, und er wird im Bild niedriger */
export const hinterZeile = (h: Harbor, innen: (x: number, y: number) => boolean) => !!h.hauszeilen?.some(({ von: [ax, ay], bis: [bx, by] }) => {
  const l = Math.hypot(bx - ax, by - ay), c = (bx - ax) / l, s = (by - ay) / l;
  return [0.2, 0.4, 0.6, 0.8].filter((t) => innen(ax + (bx - ax) * t - s * 3, ay + (by - ay) * t + c * 3)).length >= 2;
});

export function baueHauszeilen(h: Harbor, netz: Netz, gruppe: THREE.Group) {
  const teile: THREE.BufferGeometry[] = [], farbe = new THREE.Color();
  const hr = h.haeuser?.land === 'hr', steil = hr ? 0.45 : STEIL;
  (h.hauszeilen ?? []).forEach(({ von: [ax, ay], bis: [bx, by], haeuser, tief: d = TIEFE }, z) => {
    const lang = Math.hypot(bx - ax, by - ay), c = (bx - ax) / lang, s = (by - ay) / lang, mass = lang / haeuser.reduce((q, w) => q + w.b, 0);
    let u0 = 0;
    haeuser.forEach((w, i) => {
      const b = w.b * mass, k = 7000 + z * 100 + i, stil = hr ? 'hr' as const : w.ziegel ? 'dkZiegel' as const : w.fach ? 'dkFach' as const : 'dkStadt' as const;
      const mx = ax + c * (u0 + b / 2), my = ay + s * (u0 + b / 2), boden = felsHoehe(h.wahrzeichen, mx, my) ?? 1.3 + hoeheAt(h.hoehen, mx, my), t = boden + w.h, start = u0; u0 += b;
      // u entlang der Front, v ins Land (links der Linie)
      const o = ([u, v, q]: P3): P3 => [ax + c * (start + u) - s * (v - 0.25), ay + s * (start + u) + c * (v - 0.25), q];
      const wand = (p: P3[], traufe = t) => netz.wand(p.map(o), boden, traufe, stil, k, w.wand), dach = (p: P3[]) => netz.dach(p.map(o), w.dach), f = boden - 0.6;
      const kasten = (u: number, v: number, q: number, lx: number, ly: number, lz: number, hex: string, neig = 0) => {
        const g = new THREE.BoxGeometry(lx, lz, ly).toNonIndexed(), [x, y] = o([u, v, 0]), n = g.attributes.position.count, col = new Float32Array(n * 3); farbe.set(hex);
        for (let e = 0; e < n; e++) col.set([farbe.r, farbe.g, farbe.b], e * 3);
        g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv');
        teile.push(g.rotateX(neig).rotateY(Math.atan2(s, c)).translate(x, q, -y));
      };
      if (w.giebel) {
        const r = t + (b / 2) * 1.1;
        wand([[0, 0, f], [b, 0, f], [b, 0, t], [b / 2, 0, r], [0, 0, t]]); wand([[b, d, f], [0, d, f], [0, d, t], [b / 2, d, r], [b, d, t]]);
        wand([[b, 0, f], [b, d, f], [b, d, t], [b, 0, t]]); wand([[0, d, f], [0, 0, f], [0, 0, t], [0, d, t]]);
        dach([[0, -0.2, t], [b / 2, -0.2, r], [b / 2, d, r], [0, d, t]]); dach([[b, -0.2, t], [b, d, t], [b / 2, d, r], [b / 2, -0.2, r]]);
      } else {
        const r = t + (d / 2) * steil;
        wand([[0, 0, f], [b, 0, f], [b, 0, t], [0, 0, t]]); wand([[b, d, f], [0, d, f], [0, d, t], [b, d, t]]);
        wand([[b, 0, f], [b, d, f], [b, d, t], [b, d / 2, r], [b, 0, t]]); wand([[0, d, f], [0, 0, f], [0, 0, t], [0, d / 2, r], [0, d, t]]);
        dach([[0, -0.3, t - 0.25], [b, -0.3, t - 0.25], [b, d / 2, r], [0, d / 2, r]]); dach([[b, d, t], [0, d, t], [0, d / 2, r], [b, d / 2, r]]);
        // Zwerchgiebel: Lage (Anteil der Front) und Breite; bündig mit der Wand, ihr Dach läuft in das Hauptdach
        for (const [lage, breit] of w.zwerch ?? []) {
          const m = lage * b, l = m - breit / 2, e = m + breit / 2, hoch = Math.min(2.2, r - t - breit * 0.5 - 0.3), z0 = t + hoch, first = z0 + breit * 0.5, tief = hoch / steil;
          wand([[l, -0.06, t - 0.3], [e, -0.06, t - 0.3], [e, -0.06, z0], [m, -0.06, first], [l, -0.06, z0]], boden + (Math.floor(w.h / 3) + 1) * 3);
          wand([[e, -0.06, t], [e, tief, z0], [e, -0.06, z0]], t); wand([[l, -0.06, t], [l, -0.06, z0], [l, tief, z0]], t);
          dach([[l - 0.15, -0.25, z0 - 0.1], [m, -0.25, first], [m, (first - t) / steil, first], [l - 0.15, tief, z0 - 0.1]]); dach([[e + 0.15, -0.25, z0 - 0.1], [e + 0.15, tief, z0 - 0.1], [m, (first - t) / steil, first], [m, -0.25, first]]);
        }
      }
      for (const lage of w.balkon ?? []) for (let q = 3; q < w.h - 1; q += 3) {
        kasten(lage * b, -0.6, boden + q + 0.1, 2.3, 1.1, 0.12, '#d8d5cc'); kasten(lage * b, -1.13, boden + q + 0.65, 2.3, 0.05, 0.95, '#4b5257');
      }
      if (w.markise) kasten(b / 2, -0.95, boden + 2.75, b * 0.8, 1.9, 0.07, w.markise, 0.3);
      if (!w.giebel) kasten(b * 0.24, d / 2, t + (d / 2) * steil + 0.3, 0.7, 0.7, 1.5, '#8a4a3a');
    });
  });
  if (!teile.length) return;
  const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  teile.forEach((t) => t.dispose()); m.castShadow = m.receiveShadow = true; gruppe.add(m);
}
