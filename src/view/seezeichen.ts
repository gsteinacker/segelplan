import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Feuer, Harbor } from '../hafen/harbor';

// Seezeichen bei Tag und Nacht: Tonnen, Baken und die Träger der Leuchtfeuer. Orte und Art stammen aus dem Plan (OpenStreetMap), Farben
// und Toppzeichen folgen dem Betonnungssystem A der IALA: rot mit Zylinder an Backbord, grün mit Kegel an Steuerbord,
// Kardinalzeichen schwarz-gelb mit zwei Kegeln, Sonderzeichen gelb mit Kreuz. Größe und Bauform sind Darstellung.

const ROT = '#d3231c', GRUEN = '#12873c', GELB = '#f0c419', SCHWARZ = '#17181a', WEISS = '#eceae2', GRAU = '#8d949a';

/** Kardinalzeichen: Bänder von oben (s schwarz, g gelb), Kegel oben und unten (true: Spitze nach oben) */
const KARDINAL: Record<string, { baender: string; kegel: [boolean, boolean] }> = {
  nord: { baender: 'sg', kegel: [true, true] }, sued: { baender: 'gs', kegel: [false, false] },
  ost: { baender: 'sgs', kegel: [true, false] }, west: { baender: 'gsg', kegel: [false, true] },
};

/** Teile nach Farbe sammeln, je Farbe ein Netz */
class Teile {
  private nach = new Map<string, THREE.BufferGeometry[]>();
  add(farbe: string, g: THREE.BufferGeometry, y: number) { this.nach.set(farbe, [...(this.nach.get(farbe) ?? []), g.translate(0, y, 0)]); }
  /** stehender Zylinder oder Kegelstumpf von y0 bis y1 */
  rund(farbe: string, y0: number, y1: number, unten: number, oben = unten) { this.add(farbe, new THREE.CylinderGeometry(oben, unten, y1 - y0, 16), (y0 + y1) / 2); }
  kegel(farbe: string, y: number, r: number, h: number, auf = true) { const g = new THREE.ConeGeometry(r, h, 16); if (!auf) g.rotateX(Math.PI); this.add(farbe, g, y); }
  fertig(): THREE.Group {
    const gruppe = new THREE.Group();
    for (const [farbe, teile] of this.nach) {
      const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.55 }));
      teile.forEach((g) => g.dispose());
      m.castShadow = true;
      gruppe.add(m);
    }
    return gruppe;
  }
}

/** Tonne oder Bake, Ursprung an der Wasserlinie; Tonnen rund 3 m, Baken rund 4 m hoch */
export function buildSeezeichen(kind: string): THREE.Group {
  const t = new Teile(), bake = kind.startsWith('bake'), art = kind.split('-')[1], kard = KARDINAL[art];
  if (kard) {
    const r = bake ? 0.24 : 0.42, hoch = 3.3, teil = hoch / kard.baender.length, f = (b: string) => (b === 's' ? SCHWARZ : GELB);
    [...kard.baender].forEach((b, i) => t.rund(f(b), hoch - (i + 1) * teil, hoch - i * teil, r));
    t.rund(f(kard.baender.at(-1)!), -0.7, 0.5, bake ? 0.6 : 0.8, bake ? 0.5 : 0.95);
    t.rund(SCHWARZ, hoch, 4.9, 0.04);
    kard.kegel.forEach((auf, i) => t.kegel(SCHWARZ, 4.65 - i * 0.75, 0.36, 0.62, auf));
    return t.fertig();
  }
  const farbe = art === 'rot' ? ROT : art === 'gruen' ? GRUEN : art === 'gelb' ? GELB : GRAU, y = bake ? 3.7 : 2.95;
  if (bake) t.rund('#3a3a3a', -0.5, 3.5, 0.1, 0.08);
  else {
    // Schwimmkörper und Aufbau: rot stumpf, grün spitz zulaufend
    t.rund(farbe, -0.5, 0.55, 0.75, 0.85);
    t.rund(farbe, 0.55, 2.3, art === 'rot' ? 0.5 : 0.6, art === 'rot' ? 0.45 : 0.14);
    t.rund(farbe, 2.3, 2.75, 0.05);
  }
  if (art === 'gruen') t.kegel(farbe, y, 0.38, 0.65);
  else if (art === 'gelb') for (const w of [1, -1]) t.add(farbe, new THREE.BoxGeometry(0.75, 0.13, 0.13).rotateZ((w * Math.PI) / 4), y);
  else t.rund(farbe, y - 0.3, y + 0.3, 0.32);
  return t.fertig();
}

/** Träger eines Leuchtfeuers: Säule in der Farbe des Feuers mit Podest und Laterne; weiße und Sektorenfeuer auf weißem Turm */
function buildTraeger(f: Feuer, unten: number, schlank: boolean): THREE.Group {
  const t = new Teile(), farbe = f.sektoren || f.farbe === 'W' ? WEISS : f.farbe === 'R' ? ROT : GRUEN, r = schlank ? 0.12 : 0.38, podest = f.z - 0.55;
  if (!schlank) t.rund(GRAU, unten - 0.6, unten + 0.5, 1.1, 0.95);
  t.rund(farbe, unten, podest, r * 1.15, r * 0.85);
  t.rund(SCHWARZ, podest, podest + 0.1, r + 0.3);
  t.rund(WEISS, podest + 0.1, f.z + 0.12, Math.min(0.2, r));
  t.kegel(farbe, f.z + 0.25, Math.min(0.32, r + 0.1), 0.26);
  return t.fertig();
}

/** So weit (m) vor dem Ausschnitt werden Feuerträger noch gezeichnet */
const RAND = 600;

/** Träger aller Feuer in der Nähe, außer wo schon eine Tonne oder hohe Bake steht */
export function buildFeuertraeger(h: Harbor): THREE.Group {
  const gruppe = new THREE.Group(); gruppe.name = 'feuertraeger';
  const B = h.bounds, echt = h.areas.length > 0;
  for (const f of h.feuer ?? []) {
    if (f.x < B.x0 - RAND || f.x > B.x1 + RAND || f.y < B.y0 - RAND || f.y > B.y1 + RAND || f.tonne || f.turm) continue;
    const bake = h.marks.some((m) => Math.hypot(m.x - f.x, m.y - f.y) < 1);
    if (bake && f.z <= 4) continue;
    const g = buildTraeger(f, echt ? 0 : 1.5, echt && bake);
    g.position.set(f.x, 0, -f.y);
    gruppe.add(g);
  }
  return gruppe;
}
