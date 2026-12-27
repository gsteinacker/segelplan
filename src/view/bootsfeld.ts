import { mittelform, mittelstoff } from './mittelform';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Neighbor } from '../hafen/harbor';
import type { BoatPreset } from '../model/types';
import { deckHeight } from '../model/rig';
import { buildHydro } from '../physics/hydro';
import { buildFlagge, type Land } from './flagge';
import { buildMotorSuperstructure, stations } from './hull';
import type { Qualitaet } from './quality';

// Große Marinas: Hunderte ausgearbeiteter Boote brauchen Tausende Zeichenaufrufe. Darum zeigt das Feld alle Boote als
// einfache Form (Rumpf, Aufbau, Mast, Flagge), je Bootstyp in einem Aufruf, näher eine Mittelform und nur für die allernächsten das volle Modell.

/** ab so vielen Nachbarbooten lohnt sich das Feld: Svendborg und Vlieland brauchten mit rund 100 einzeln gezeichneten Booten über 20 s bis zum ersten Bild */
export const FELD_AB = 14;
/**
 * Reichweiten (m ab Kamera) und Höchstzahlen je Stufe. Mittelform: ein Aufruf je Bootstyp, rund 5000 Dreiecke je Boot. Voll ausgearbeitet: rund 20
 * Aufrufe und 20 000 Dreiecke, darum nur die allernächsten; „einfach“ verzichtet ganz darauf (Richtwerte, gemessen in ADR 0040).
 */
const REICHWEITE: Record<Qualitaet, { mitte: number; mitteZahl: number; voll: number; vollZahl: number }> = {
  hoch: { mitte: 220, mitteZahl: 80, voll: 34, vollZahl: 5 }, normal: { mitte: 150, mitteZahl: 40, voll: 26, vollZahl: 2 }, einfach: { mitte: 80, mitteZahl: 16, voll: 0, vollZahl: 0 },
};

/**
 * einfache Form: gleiche Umrisse und Farben wie das ausgearbeitete Boot, unter 1000 Dreiecke. Beim Motorboot ist der Aufbau derselbe wie am
 * ausgearbeiteten (Fensterband, Flybridge, Bimini): Er prägt das Bild, und ein bloßer Kasten sprang beim Näherkommen sichtbar um.
 */
export function einfach(b: BoatPreset): THREE.BufferGeometry {
  const h = b.hull, st = stations(b, buildHydro(b).tc, 14), teile: THREE.BufferGeometry[] = [];
  const farbig = (g: THREE.BufferGeometry, farbe: string) => {
    const q = g.index ? g.toNonIndexed() : g, c = new THREE.Color(farbe), n = q.getAttribute('position').count, f = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) f.set([c.r, c.g, c.b], i * 3);
    q.setAttribute('color', new THREE.BufferAttribute(f, 3)); q.deleteAttribute('uv');
    teile.push(q);
  };
  const flaeche = (pos: number[], farbe: string) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); farbig(g, farbe);
  };
  const rumpf: number[] = [], deck: number[] = [], unten = (s: (typeof st)[0]) => Math.max(s.yb, -0.3);
  const viereck = (z: number[], a: number[], b2: number[], c: number[], d: number[]) => z.push(...a, ...b2, ...c, ...a, ...c, ...d);
  for (let i = 0; i < st.length - 1; i++) {
    const p = st[i], q = st[i + 1];
    viereck(rumpf, [p.x, unten(p), p.b * 0.75], [p.x, p.f, p.b], [q.x, q.f, q.b], [q.x, unten(q), q.b * 0.75]);
    viereck(rumpf, [q.x, unten(q), -q.b * 0.75], [q.x, q.f, -q.b], [p.x, p.f, -p.b], [p.x, unten(p), -p.b * 0.75]);
    viereck(deck, [p.x, p.f, p.b], [p.x, p.f, -p.b], [q.x, q.f, -q.b], [q.x, q.f, q.b]);
  }
  const e = st[st.length - 1];
  viereck(rumpf, [e.x, unten(e), e.b * 0.75], [e.x, e.f, e.b], [e.x, e.f, -e.b], [e.x, unten(e), -e.b * 0.75]);
  flaeche(rumpf, h.hullColor); flaeche(deck, h.optik?.deck === 'hell' ? '#e6e3d8' : '#cfc4ac');
  const L = h.loa, quader = (l: number, ho: number, br: number, x: number, y: number, farbe: string) => farbig(new THREE.BoxGeometry(l, ho, br).translate(x, y, 0), farbe);
  if (b.motor) {
    const stoff = (color: string) => new THREE.MeshBasicMaterial({ color }), stoffe = { weiss: stoff(b.motor.color), glas: stoff('#16222e'), teak: stoff('#b08a5a'), chrom: stoff('#d9dde2') };
    const oben = buildMotorSuperstructure(b, stoffe, true);
    oben.updateMatrixWorld(true);
    oben.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      farbig(g, `#${(m.material as THREE.MeshBasicMaterial).color.getHexString()}`); m.geometry.dispose();
    });
  } else {
    const y = deckHeight(b, L * 0.46) - 0.05;
    quader(L * 0.34, 0.42, h.beam * 0.55, L * 0.04, y + 0.21, '#ece9e0');
    // Fensterband
    quader(L * 0.24, 0.13, h.beam * 0.55 + 0.03, L * 0.05, y + 0.26, '#1c2833');
    const mast = (vomBug: number, hoch: number, baum: number) => {
      const x = L / 2 - vomBug, y = deckHeight(b, vomBug);
      farbig(new THREE.CylinderGeometry(0.06, 0.08, hoch, 5).translate(x, y + hoch / 2, 0), '#d4d6d8');
      farbig(new THREE.CylinderGeometry(0.13, 0.13, baum, 6).rotateZ(Math.PI / 2).translate(x - baum / 2, y + b.rig.boomHeight + 0.1, 0), '#1f3550');
    };
    mast(b.rig.mastFromBow, (b.rig.P + b.rig.boomHeight) * b.rig.mastHeightFactor + 0.4, b.rig.E * 0.95);
    if (b.rig.mizzen) mast(b.rig.mizzen.mastFromBow, b.rig.mizzen.P + b.rig.boomHeight + 0.3, b.rig.mizzen.E);
  }
  const g = mergeGeometries(teile);
  teile.forEach((t) => t.dispose());
  return g;
}

/** Stelle der Flagge am Heck (Bootskoordinaten, Szene) */
export const flaggenOrt = (b: BoatPreset) => new THREE.Vector3(b.hull.badeheck ? b.hull.loa * (0.5 - b.hull.badeheck.von) + 0.1 : -b.hull.loa / 2 + 0.25, b.hull.freeboard + 0.1, b.hull.beam * 0.2);

interface Platz {
  n: Neighbor; i: number; typ: Typ; platz: number; m: THREE.Matrix4;
  tuch?: { mesh: THREE.InstancedMesh; platz: number; m: THREE.Matrix4 };
  form: 'fern' | 'mitte' | 'voll'; voll?: THREE.Group;
  /** Lage auf dem Wasser: wiegt sich, solange das Boot nah ist */
  lage: THREE.Object3D;
}
interface Typ { fern: THREE.InstancedMesh; mitte?: THREE.InstancedMesh; boote: Platz[] }

export interface Bauhof {
  /** grob geteiltes Boot für die Mittelform */
  grob(n: Neighbor): THREE.Group;
  /** voll ausgearbeitetes Boot (Kopie eines Musters je Typ) */
  voll(n: Neighbor, i: number): THREE.Group;
  /** Boote mit gleichem Schlüssel teilen sich ein Muster */
  muster(n: Neighbor, i: number): string;
  /** das Boot beginnt bzw. hört auf, sich zu wiegen */
  an(o: THREE.Object3D, n: Neighbor, i: number): void;
  ab(o: THREE.Object3D): void;
}

export class Bootsfeld {
  readonly group = new THREE.Group();
  private boote: Platz[] = [];
  private typen: Typ[] = [];
  /** noch zu bauende Muster: eins je Bild, gleich nach dem Laden, damit unterwegs nichts mehr entsteht */
  private bauliste: (() => void)[] = [];
  /** volle Muster, nur wenn die Stufe volle Boote zeigt */
  private vollListe: (() => void)[] = [];
  private mitVollen = false;
  private stoff = mittelstoff();
  private leer = new THREE.Matrix4().makeScale(0, 0, 0);

  constructor(nachbarn: Neighbor[], private hof: Bauhof) {
    const stoff = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), eins = new THREE.Vector3(1, 1, 1), hoch = new THREE.Vector3(0, 1, 0);
    const typen = new Map<string, number[]>(), laender = new Map<Land, number[]>();
    nachbarn.forEach((n, i) => {
      typen.set(n.boat.id, [...(typen.get(n.boat.id) ?? []), i]);
      if (n.flagge) laender.set(n.flagge, [...(laender.get(n.flagge) ?? []), i]);
    });
    for (const liste of typen.values()) {
      const mesh = new THREE.InstancedMesh(einfach(nachbarn[liste[0]].boat), stoff, liste.length), typ: Typ = { fern: mesh, boote: [] };
      mesh.castShadow = true;
      liste.forEach((i, platz) => {
        const n = nachbarn[i], m = new THREE.Matrix4().compose(new THREE.Vector3(n.x, 0, -n.y), new THREE.Quaternion().setFromAxisAngle(hoch, n.psi), eins), lage = new THREE.Object3D();
        lage.position.set(n.x, 0, -n.y); lage.rotation.set(0, n.psi, 0);
        mesh.setMatrixAt(platz, m);
        typ.boote.push(this.boote[i] = { n, i, typ, platz, m, form: 'fern', lage });
      });
      mesh.computeBoundingSphere();
      this.group.add(mesh); this.typen.push(typ);
      this.bauliste.push(() => this.baueMitte(typ, nachbarn[liste[0]]));
    }
    // je Typ mit gepflegtem und mit vergrautem Teak
    for (const liste of typen.values()) for (const i of new Map(liste.map((q) => [hof.muster(nachbarn[q], q), q])).values()) this.vollListe.push(() => this.zeigeKurz(hof.voll(nachbarn[i], i)));
    for (const [land, liste] of laender) {
      const muster = buildFlagge(land).children[1] as THREE.Mesh;
      const mesh = new THREE.InstancedMesh(muster.geometry.translate(muster.position.x, muster.position.y, 0), muster.material, liste.length);
      liste.forEach((i, platz) => {
        const b = this.boote[i], o = flaggenOrt(b.n.boat), m = b.m.clone().multiply(new THREE.Matrix4().makeTranslation(o.x, o.y, o.z));
        mesh.setMatrixAt(platz, m); b.tuch = { mesh, platz, m };
      });
      mesh.computeBoundingSphere();
      this.group.add(mesh);
    }
  }

  private baueMitte(typ: Typ, n: Neighbor) {
    const g = mittelform(this.hof.grob(n)), m = new THREE.InstancedMesh(g, this.stoff, typ.boote.length);
    // Ein Bild lang winzig zeichnen: So liegen Netz und Grafikprogramm schon bereit, wenn das erste Boot näher kommt
    m.setMatrixAt(0, new THREE.Matrix4().makeScale(1e-5, 1e-5, 1e-5)); m.count = 1; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = 'mittelform';
    typ.mitte = m; this.group.add(m);
  }
  private kurz: THREE.Object3D[] = [];
  private zeigeKurz(g: THREE.Object3D) { g.scale.setScalar(1e-5); g.traverse((o) => { o.frustumCulled = false; }); g.updateMatrixWorld(true); this.group.add(g); this.kurz.push(g); }

  private setze(b: Platz, form: Platz['form']) {
    if (b.form === form) return;
    const vorher = b.form; b.form = form;
    b.typ.fern.setMatrixAt(b.platz, form === 'fern' ? b.m : this.leer); b.typ.fern.instanceMatrix.needsUpdate = true;
    if (b.tuch) { b.tuch.mesh.setMatrixAt(b.tuch.platz, form === 'voll' ? this.leer : b.tuch.m); b.tuch.mesh.instanceMatrix.needsUpdate = true; }
    if (vorher === 'fern') this.hof.an(b.lage, b.n, b.i); else if (form === 'fern') this.hof.ab(b.lage);
    if (form === 'voll') this.group.add(b.voll ??= this.hof.voll(b.n, b.i)); else if (vorher === 'voll' && b.voll) this.group.remove(b.voll);
  }

  private kegel = new THREE.Frustum();
  /** je Bild: Wer groß im Bild steht, wird ausgearbeitet; was die Kamera nicht sieht, zählt nicht */
  update(kamera: THREE.Camera, stufe: Qualitaet) {
    for (const g of this.kurz) this.group.remove(g);
    this.kurz = [];
    const w = REICHWEITE[stufe], k = kamera as THREE.PerspectiveCamera, ort = kamera.position;
    this.mitVollen = w.vollZahl > 0;
    (this.bauliste.shift() ?? (w.vollZahl ? this.vollListe.shift() : undefined))?.();
    kamera.updateMatrixWorld();
    this.kegel.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(k.projectionMatrix, kamera.matrixWorldInverse));
    const kugel = new THREE.Sphere(), wahl: [number, Platz][] = [];
    for (const b of this.boote) {
      if (!b.typ.mitte) continue;
      // scheinbare Größe: ein 14-m-Boot zählt aus derselben Entfernung mehr als ein 7-m-Boot. Wer schon ausgearbeitet ist, behält einen Vorsprung, sonst flackerte die Wahl
      const e = Math.hypot(b.n.x - ort.x, -b.n.y - ort.z, ort.y) * Math.sqrt(10 / b.n.boat.hull.loa) * (b.form === 'fern' ? 1 : 0.88);
      if (e > w.mitte) continue;
      kugel.center.set(b.n.x, 4, -b.n.y); kugel.radius = b.n.boat.hull.loa * 0.9 + 4;
      if (this.kegel.intersectsSphere(kugel)) wahl.push([e, b]);
    }
    wahl.sort((p, q) => p[0] - q[0]); wahl.length = Math.min(wahl.length, w.mitteZahl);
    const nah = new Set(wahl.map(([, b]) => b));
    for (const b of this.boote) if (b.form !== 'fern' && !nah.has(b)) this.setze(b, 'fern');
    // Volle Boote erst, wenn alle Muster stehen; höchstens eins je Bild dazu
    let neu = 1;
    wahl.forEach(([e, b], j) => {
      const voll = j < w.vollZahl && e < w.voll * (b.form === 'voll' ? 1.15 : 1) && !this.vollListe.length;
      if (voll && b.form !== 'voll' && neu-- <= 0) { if (b.form === 'fern') this.setze(b, 'mitte'); return; }
      this.setze(b, voll ? 'voll' : 'mitte');
    });
    for (const t of this.typen) {
      if (!t.mitte || t.mitte.userData.neu !== true) { if (t.mitte) t.mitte.userData.neu = true; continue; }
      let z = 0;
      for (const b of t.boote) {
        if (b.form === 'fern') continue;
        if (b.form === 'voll') { b.voll!.position.copy(b.lage.position); b.voll!.rotation.copy(b.lage.rotation); continue; }
        b.lage.updateMatrix(); t.mitte.setMatrixAt(z++, b.lage.matrix);
      }
      t.mitte.count = z; t.mitte.visible = z > 0; if (z) t.mitte.instanceMatrix.needsUpdate = true;
    }
  }

  /** wie viele Boote gerade in welcher Form stehen (für Tests) */
  get zahl() { const z = { fern: 0, mitte: 0, voll: 0, offen: this.bauliste.length + (this.mitVollen ? this.vollListe.length : 0) }; for (const b of this.boote) z[b.form]++; return z; }

  /** auch die gerade nicht gezeigten Boote freigeben */
  leeren(weg: (g: THREE.Object3D) => void) { for (const b of this.boote) if (b.voll && b.form !== 'voll') weg(b.voll); this.boote = []; this.typen = []; this.bauliste = []; this.vollListe = []; }
}
