import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Klappbruecke } from '../hafen/klappbruecke';

// Große Straßenbrücke mit zwei Klappen nach dem Vorbild der Kong Christian den X's Bro in Sønderborg: runde Betonpfeiler, Bogenfeld aus Stahl,
// flaches Feld, Zufahrt aus Beton. Form nach Fotos (Wikimedia Commons, nur als Vorlage), Lage und Breite der Klappe aus OpenStreetMap, übrige Maße geschätzt.
// Örtlich: x quer zur Fahrtrichtung der Boote (nach links), z in Fahrtrichtung, 0 = Mitte der Klappe auf dem Wasser.

const ROT = new THREE.Color('#ff3426'), AUS = new THREE.Color('#2a1512');
const quader = (l: number, h: number, b: number, x: number, y: number, z: number) => new THREE.BoxGeometry(l, h, b).translate(x, y, z);
/** Stab zwischen zwei Punkten in einer Ebene quer zur Fahrt (z fest) */
const stab = (x0: number, y0: number, x1: number, y1: number, z: number, d: number, b = d) => new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0) + d * 0.6, d, b).rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2, z);

export class ZweiklappenbrueckeView {
  readonly group = new THREE.Group();
  private klappen: [THREE.Group, number][] = [];
  private lampen: THREE.MeshBasicMaterial[] = [];
  constructor(private k: Klappbruecke) {
    const { x, y, psi, weite, bahn, hoch } = k.b, w = weite / 2, oben = hoch + 1.7, pf = 9, b2 = bahn / 2;
    const netz = (wo: THREE.Object3D, teile: THREE.BufferGeometry[], farbe: string, rau = 0.85, metall = 0) => {
      const m = new THREE.Mesh(mergeGeometries(teile.map((g) => (g.index ? g.toNonIndexed() : g))), new THREE.MeshStandardMaterial({ color: farbe, roughness: rau, metalness: metall }));
      m.castShadow = m.receiveShadow = true; wo.add(m); teile.forEach((g) => g.dispose());
    };
    const beton: THREE.BufferGeometry[] = [], sockel: THREE.BufferGeometry[] = [], stahl: THREE.BufferGeometry[] = [], strasse: THREE.BufferGeometry[] = [], gelaender: THREE.BufferGeometry[] = [], dunkel: THREE.BufferGeometry[] = [], kupfer: THREE.BufferGeometry[] = [];
    // Pfeiler mit runden Köpfen: Beton, an der Wasserlinie Mauerwerk
    const pfeiler = (x0: number, x1: number, lang: number, top: number) => {
      const r = (x1 - x0) / 2, m = (x0 + x1) / 2;
      for (const [z, rr, u, o] of [[beton, r, 0.6, top], [sockel, r + 0.15, -6, 1.3]] as const) {
        z.push(quader(2 * rr, o - u, lang - 2 * r, m, (u + o) / 2, 0));
        for (const s of [-1, 1]) z.push(new THREE.CylinderGeometry(rr, rr, o - u, 20).translate(m, (u + o) / 2, s * (lang / 2 - r)));
      }
    };
    for (const s of [-1, 1]) pfeiler(Math.min(s * w, s * (w + pf)), Math.max(s * w, s * (w + pf)), bahn + 9, oben - 0.1);
    const bogen0 = w + pf, bogen1 = bogen0 + 60, feld1 = bogen1 + 5 + 44;
    const balken = k.b.balken;
    if (!balken) { pfeiler(bogen1, bogen1 + 5, bahn + 5, hoch); pfeiler(feld1, feld1 + 4, bahn + 2, hoch); }
    // Fahrbahn der festen Teile, Geländer, Laternen
    const west = balken ? k.b.fest![0][0] : -(w + pf + 66), ost = balken ? k.b.fest![1][1] : feld1 + 82;
    for (const [a, e] of [[west, -w], [w, ost]] as const) {
      strasse.push(quader(e - a, 0.3, bahn - 3.4, (a + e) / 2, oben + 0.05, 0));
      beton.push(quader(e - a, 0.35, bahn, (a + e) / 2, oben - 0.12, 0));
      for (const s of [-1, 1]) { gelaender.push(quader(e - a, 0.07, 0.07, (a + e) / 2, oben + 1.15, s * b2), quader(e - a, 0.04, 0.04, (a + e) / 2, oben + 0.65, s * b2)); for (let q = a; q <= e; q += 2.5) gelaender.push(quader(0.06, 1.15, 0.06, q, oben + 0.6, s * b2)); }
      for (let q = a + 6, i = 0; q < e; q += 26, i++) { const s = i % 2 ? 1 : -1; if (!balken && q > bogen0 && q < bogen1) continue; gelaender.push(quader(0.14, 8, 0.14, q, oben + 4, s * (b2 - 0.3)), quader(0.12, 0.12, 1.6, q, oben + 8, s * (b2 - 1)), quader(0.35, 0.15, 0.7, q, oben + 7.95, s * (b2 - 1.9))); }
    }
    // Zufahrten aus Beton auf Stützen
    if (balken) for (const [a, e] of [[west, -(w + pf)], [w + pf, ost]] as const) {
      // Felder von rund 28 m auf schlanken Scheiben (Teilung geschätzt)
      for (const s of [-1, 0, 1]) stahl.push(quader(e - a, 1.2, 0.4, (a + e) / 2, oben - 0.85, s * (b2 - 1.3)));
      for (let q = 28; q < e - a - 6; q += 28) beton.push(quader(1.4, oben + 4.6, bahn - 2, a < 0 ? e - q : a + q, (oben - 7.4) / 2, 0));
    } else for (const [a, e] of [[west, -(w + pf)], [feld1, ost]] as const) {
      for (const s of [-1, 1]) beton.push(quader(e - a, 1.1, 0.5, (a + e) / 2, oben - 0.7, s * (b2 - 1)));
      for (let q = a + 1; q < e - 2; q += 11) { for (const s of [-1, 0, 1]) beton.push(quader(0.9, oben + 5, 0.9, q, (oben - 6.5) / 2, s * (b2 - 1.2))); beton.push(quader(1, 0.7, bahn - 1.5, q, oben - 1, 0)); }
    }
    // Stahlfelder: Träger längs, über dem ersten Feld zwei Bögen mit Hängern und Querriegeln
    if (!balken) for (const s of [-1, 1]) {
      stahl.push(quader(feld1 - bogen0, 1.5, 0.45, (bogen0 + feld1) / 2, oben - 0.85, s * (b2 - 0.6)));
      const n = 12, hoehe = (i: number) => oben + 0.2 + 11 * 4 * (i / n) * (1 - i / n), px = (i: number) => bogen0 + 1 + (58 * i) / n;
      for (let i = 0; i < n; i++) stahl.push(stab(px(i), hoehe(i), px(i + 1), hoehe(i + 1), s * (b2 - 0.9), 0.8, 0.6));
      for (let i = 1; i < n; i++) { stahl.push(quader(0.3, hoehe(i) - oben, 0.3, px(i), (hoehe(i) + oben) / 2, s * (b2 - 0.9))); if (s > 0 && i > 2 && i < n - 2) stahl.push(quader(0.35, 0.4, bahn - 1.8, px(i), hoehe(i), 0)); }
    }
    // Brückenhäuschen mit Kupferdach auf beiden Klappenpfeilern
    for (const [s, z] of [[-1, 1], [1, -1]] as const) { const hx = s * (w + 5), hz = z * (b2 + 1.7); dunkel.push(quader(2.6, 2.6, 2.4, hx, oben + 1.3, hz)); kupfer.push(new THREE.ConeGeometry(2.2, 0.9, 4).rotateY(Math.PI / 4).translate(hx, oben + 3, hz)); }
    // Signal am linken Pfeiler, für jede Fahrtrichtung zwei Kästen mit drei und zwei roten Lampen
    const lampe = new THREE.SphereGeometry(0.24, 12, 8);
    for (let i = 0; i < 5; i++) this.lampen.push(new THREE.MeshBasicMaterial());
    for (const s of [-1, 1]) {
      const sx = w + 2, sz = -s * (b2 + 1.6), sy = oben + 4.2;
      dunkel.push(quader(0.3, 6, 0.3, sx, oben + 3, sz));
      for (const q of [-1, 1]) dunkel.push(quader(0.95, 2.6, 0.4, sx + q * 0.75, sy, sz));
      for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(lampe, this.lampen[i]); m.position.set(sx + (i < 3 ? -0.75 : 0.75) * -s, sy + 0.8 - 0.8 * (i % 3), sz - s * 0.2); this.group.add(m); }
    }
    netz(this.group, beton, '#b3aea2'); netz(this.group, sockel, '#6f665c'); netz(this.group, stahl, '#d5d6d1', 0.75); netz(this.group, strasse, '#4c4d4f'); netz(this.group, gelaender, '#8f989c', 0.6, 0.2);
    netz(this.group, dunkel, '#33302c'); netz(this.group, kupfer, '#5f9583');
    // Klappen: Fahrbahn, zwei Längsträger, nach vorn niedriger, unten Fachwerk
    for (const s of balken ? [1] : [-1, 1]) {
      const g = new THREE.Group(), L = balken ? weite + 1.4 : w + 1.5, bahnT: THREE.BufferGeometry[] = [], t: THREE.BufferGeometry[] = [], gel: THREE.BufferGeometry[] = [], X = (v: number) => -s * v;
      bahnT.push(quader(L - 0.1, 0.25, bahn - 3.4, X(L / 2), 0.05, 0)); t.push(quader(L - 0.1, 0.25, bahn, X(L / 2), -0.1, 0));
      for (const z of [-1, 1]) {
        for (let i = 0; i < 4; i++) t.push(quader(L / 4, 1.5 - i * 0.28, 0.35, X((L * (i + 0.5)) / 4), -0.2 - (1.5 - i * 0.28) / 2, z * (b2 - 2.2)));
        gel.push(quader(L, 0.07, 0.07, X(L / 2), 1.1, z * b2)); for (let q = 0.5; q < L; q += 2.5) gel.push(quader(0.06, 1.1, 0.06, X(q), 0.55, z * b2));
      }
      for (let i = 0; i <= 4; i++) t.push(quader(0.3, 0.6, bahn - 4.4, X((L * i) / 4.1 + 0.2), -0.5, 0));
      for (let i = 0; i < 4; i++) { const lang = Math.hypot(L / 4, bahn - 4.4); t.push(new THREE.BoxGeometry(lang, 0.16, 0.16).rotateY((i % 2 ? 1 : -1) * Math.atan2(bahn - 4.4, L / 4)).translate(X((L * (i + 0.5)) / 4), -1.05, 0)); }
      netz(g, bahnT, '#4c4d4f'); netz(g, t, '#c4c7c4', 0.75); netz(g, gel, '#8f989c', 0.6, 0.2);
      g.position.set(s * (w + 1.5), oben, 0); this.group.add(g); this.klappen.push([g, -s]);
    }
    this.group.position.set(x, 0, -y); this.group.rotation.y = psi + Math.PI / 2;
    this.update();
  }
  update() {
    const a = this.k.auf * this.k.auf * (3 - 2 * this.k.auf) * 1.36, s = this.k.signal(), an = s === 'gruen' || (s === 'rotgruen' && performance.now() % 1000 < 550);
    for (const [g, r] of this.klappen) g.rotation.z = r * a;
    // ein festes Rot: verboten; fünf blinkend: wird vorbereitet; fünf fest: Sportboote dürfen in beiden Richtungen durch
    this.lampen.forEach((m, i) => m.color.copy(s === 'rot' ? (i ? AUS : ROT) : an ? ROT : AUS));
  }
}
