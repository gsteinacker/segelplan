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
// einfache Form (Rumpf, Aufbau, Mast, Flagge), je Bootstyp in einem Aufruf, und nur nahe der Kamera die ausgearbeiteten.

/** ab so vielen Nachbarbooten lohnt sich das Feld: Svendborg und Vlieland brauchten mit rund 100 einzeln gezeichneten Booten über 20 s bis zum ersten Bild */
export const FELD_AB = 14;
/** ausgearbeitet bis zu dieser Entfernung von der Kamera (m); zurück zur einfachen Form erst etwas weiter weg */
const NAH: Record<Qualitaet, { nah: number; hoechstens: number }> = {
  // Jedes ausgearbeitete Boot kostet rund 25 Zeichenaufrufe, mit Schatten doppelt so viele
  hoch: { nah: 60, hoechstens: 40 }, normal: { nah: 45, hoechstens: 20 }, einfach: { nah: 30, hoechstens: 8 },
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

export class Bootsfeld {
  readonly group = new THREE.Group();
  private boote: { n: Neighbor; i: number; mesh: THREE.InstancedMesh; platz: number; tuch?: { mesh: THREE.InstancedMesh; platz: number; m: THREE.Matrix4 }; m: THREE.Matrix4; nah?: THREE.Group; an: boolean }[] = [];

  /** baue: ausgearbeitetes Boot, an seinem Platz; an/ab: das Boot kommt ins Bild bzw. verlässt es */
  constructor(nachbarn: Neighbor[], private baue: (n: Neighbor, i: number) => THREE.Group, private an: (g: THREE.Group, n: Neighbor) => void, private ab: (g: THREE.Group) => void) {
    const stoff = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), eins = new THREE.Vector3(1, 1, 1), hoch = new THREE.Vector3(0, 1, 0);
    const typen = new Map<string, number[]>(), laender = new Map<Land, number[]>();
    nachbarn.forEach((n, i) => {
      typen.set(n.boat.id, [...(typen.get(n.boat.id) ?? []), i]);
      if (n.flagge) laender.set(n.flagge, [...(laender.get(n.flagge) ?? []), i]);
    });
    for (const liste of typen.values()) {
      const mesh = new THREE.InstancedMesh(einfach(nachbarn[liste[0]].boat), stoff, liste.length);
      mesh.castShadow = true;
      liste.forEach((i, platz) => {
        const n = nachbarn[i], m = new THREE.Matrix4().compose(new THREE.Vector3(n.x, 0, -n.y), new THREE.Quaternion().setFromAxisAngle(hoch, n.psi), eins);
        mesh.setMatrixAt(platz, m);
        this.boote[i] = { n, i, mesh, platz, m, an: false };
      });
      mesh.computeBoundingSphere();
      this.group.add(mesh);
    }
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

  /** je Bild: höchstens ein Boot neu ausarbeiten, damit es beim Fahren nicht ruckelt */
  update(kamera: THREE.Camera, stufe: Qualitaet) {
    const { nah: NAH_AB, hoechstens } = NAH[stufe];
    // gemessen von einem Punkt 20 m vor der Kamera: Boote hinter ihr sieht man nicht
    const vor = kamera.getWorldDirection(new THREE.Vector3()).multiplyScalar(20).add(kamera.position);
    const d = (b: { n: Neighbor }) => Math.hypot(b.n.x - vor.x, -b.n.y - vor.z), leer = new THREE.Matrix4().makeScale(0, 0, 0);
    const zeige = (b: (typeof this.boote)[0], nah: boolean) => {
      b.an = nah;
      b.mesh.setMatrixAt(b.platz, nah ? leer : b.m); b.mesh.instanceMatrix.needsUpdate = true;
      if (b.tuch) { b.tuch.mesh.setMatrixAt(b.tuch.platz, nah ? leer : b.tuch.m); b.tuch.mesh.instanceMatrix.needsUpdate = true; }
      if (nah) { b.nah ??= this.baue(b.n, b.i); this.group.add(b.nah); this.an(b.nah, b.n); } else if (b.nah) { this.group.remove(b.nah); this.ab(b.nah); }
    };
    let zahl = 0, naechstes: (typeof this.boote)[0] | null = null, best = NAH_AB, weit: (typeof this.boote)[0] | null = null, weitD = 0;
    for (const b of this.boote) {
      const e = d(b);
      if (b.an && e > NAH_AB * 1.25) zeige(b, false);
      if (b.an) { zahl++; if (e > weitD) { weitD = e; weit = b; } } else if (e < best) { best = e; naechstes = b; }
    }
    // voll: Ein deutlich näheres Boot löst das fernste ab; nach einem Stufenwechsel gehen die fernsten nach und nach
    if (weit && (zahl > hoechstens || (zahl === hoechstens && naechstes && best < weitD * 0.8))) { zeige(weit, false); zahl--; }
    if (naechstes && zahl < hoechstens) zeige(naechstes, true);
  }

  /** auch die gerade nicht gezeigten Boote freigeben */
  leeren(weg: (g: THREE.Object3D) => void) { for (const b of this.boote) if (b.nah && !b.an) weg(b.nah); this.boote = []; }
}
