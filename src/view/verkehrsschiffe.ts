import * as THREE from 'three';
import { HARBOR_BOATS, findBoat } from '../model/boats';
import type { BoatPreset } from '../model/types';
import { typ, type SchiffsTyp, type TypId, type Verkehr } from '../hafen/verkehr';
import { buildMooredBoat } from './harborView';
import type { Fahrzeug, Laterne } from './nachtlichter';
import { Rauchfahne } from './rauch';
import { disposeGroup } from './rigView';
import { buildSchiffe } from './schiffe';

// Bild der passierenden Schiffe (src/hafen/verkehr.ts): Rumpf aus src/view/schiffe.ts bzw. eine Yacht mit gesetzten Segeln, dazu Schaum an Bug und Heck und die Lichter
// nach KVR. Jeder Typ entsteht einmal, wenn er zum ersten Mal kommt. In der Ferne lösen sich Schiffe in einem festen Punktmuster auf (wie der Sichtkegel).

/** Lampen: Topplichter (von vorn), Seitenlichter und Hecklicht als [x, Höhe] bzw. [x, Höhe, seitlicher Abstand] in m */
interface Lampen { topp: [number, number][]; seite: [number, number, number]; heck: [number, number]; rundum?: { y: number; farbe: 'R' | 'G' | 'W' }[] }
/** Orte der Lampen nach den Bauformen in schiffe.ts und verkehrsformen.ts */
function lampen(id: TypId, t: SchiffsTyp): Lampen {
  const L = t.bau.l, B = t.bau.b;
  if ('yacht' in t.bau) { const b = findBoat(t.bau.yacht, HARBOR_BOATS)!; return { topp: [[L / 2 - b.rig.mastFromBow + 0.25, b.hull.freeboard + b.rig.boomHeight + b.rig.P * 0.55]], seite: [L / 2 - 0.5, b.hull.freeboard + 0.6, 0.2], heck: [-L / 2, b.hull.freeboard + 0.6] }; }
  switch (t.bau.form) {
    case 'frachtschiff': { const k = B / 14, yb = (4.13 + (t.bau.kisten ? 5 : 3) * 2.6) * k; return { topp: [[L * 0.43 + 0.4, 14.2 * k], [-L * 0.39 + 0.5, yb + 9.1 * k]], seite: [-L * 0.37, yb + 0.9 * k, B * 0.5 + 0.2], heck: [-L * 0.5 - 0.3, 4.6 * k] }; }
    case 'binnenschiff': return { topp: [[L * 0.44 + 0.3, 7], [-L * 0.325 + 0.3, 9.2]], seite: [-L * 0.32, 5, B * 0.47], heck: [-L * 0.5 - 0.3, 2.2] };
    case 'schlepper': return { topp: [[L * 0.2, 12]], seite: [L * 0.1, 5.6, B * 0.36], heck: [-L * 0.5 - 0.2, 2.4] };
    // Trawler: grün über weiß rundum (KVR Regel 26), unter 50 m ohne Topplicht
    case 'kutter': return { topp: t.bau.fang ? [] : [[L * 0.1 + 0.3, 8.8]], seite: [-L * 0.1, 3.6, B * 0.34], heck: [-L * 0.5 - 0.2, 2.2], rundum: t.bau.fang ? [{ y: 9.3, farbe: 'G' }, { y: 8.1, farbe: 'W' }] : [] };
    case 'seenotretter': return { topp: [[L * 0.03, 11.2]], seite: [L * 0.1, 5.2, B * 0.33], heck: [-L * 0.5 - 0.2, 2.6] };
    case 'polizeiboot': return { topp: [[L * 0.02, 7.6]], seite: [L * 0.08, 3.9, B * 0.33], heck: [-L * 0.5 - 0.2, 2] };
    case 'ausflug': return { topp: [[L * 0.15 + 0.2, 8.6]], seite: [L * 0.18, 4.9, B * 0.3], heck: [-L * 0.5 - 0.2, 2.2] };
    case 'plattboden': return { topp: [[L * 0.17 + 0.5, L * 0.6]], seite: [L * 0.3, 2.4, B * 0.44], heck: [-L * 0.5 - 0.2, 2] };
  }
  // Fähren (ab 50 m zwei Topplichter) und der Salondampfer
  if (id === 'dampfer') return { topp: [[L * 0.3, 12]], seite: [L * 0.14, 5.4, B * 0.3], heck: [-L * 0.5 - 0.2, 3.4] };
  return { topp: L >= 50 ? [[L * 0.38, 9.5], [L * 0.055 + 0.4, 14.1]] : [[L * 0.055 + 0.4, 14.1]], seite: [L * 0.08, 8.4, B * 0.36], heck: [-L * 0.5 - 0.3, 5] };
}
/** Laternen nach KVR Regel 21 und 23: Topplicht 225°, Seitenlichter je 112,5°, Hecklicht 135°; ab 50 m ein zweites, höheres Topplicht weiter achtern.
 *  gedreht: Pendelfähre auf dem Rückweg, ihr Bild dreht nicht mit, die Lichter schon */
export function schiffslaternen(id: TypId, gedreht = false): Laterne[] {
  const l = lampen(id, typ(id)), q = gedreht ? -1 : 1, um = gedreht ? 180 : 0, ort = (x: number, y: number, z = 0) => new THREE.Vector3(q * x, y, q * z);
  return [
    ...l.topp.map(([x, y]): Laterne => ({ ort: ort(gedreht ? -x : x, y), farbe: 'W', von: -112.5 + um, bis: 112.5 + um, nurMaschine: true })),
    { ort: ort(l.seite[0], l.seite[1], -l.seite[2]), farbe: 'R', von: -112.5 + um, bis: um }, { ort: ort(l.seite[0], l.seite[1], l.seite[2]), farbe: 'G', von: um, bis: 112.5 + um },
    { ort: ort(l.heck[0], l.heck[1]), farbe: 'W', von: 112.5 + um, bis: 247.5 + um },
    ...(l.rundum ?? []).map((r): Laterne => ({ ort: ort(typ(id).bau.l * 0.1 + 0.3, r.y), farbe: r.farbe, von: 0, bis: 360 })),
  ];
}

/** Stoff, der sich auflösen lässt und jenseits von 1500 m wie das ferne Ufer in der Tiefe gestaucht wird (die Kamera sieht nur 2 km) */
function mitAufloesung(m: THREE.Material, uDa: { value: number }) {
  const vorher = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => {
    vorher(s, r); s.uniforms.uDa = uDa;
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { float weit = length(mvPosition.xyz); if (weit > 1500.0) gl_Position.z = gl_Position.w * (0.99997 + 0.0000297 * min(1.0, (weit - 1500.0) / 9500.0)); }`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform float uDa;\nvoid main() {
      { vec2 q = mod(floor(gl_FragCoord.xy), 4.0); float b = mod(q.x * 2.0 + q.y * 3.0, 4.0) * 0.25 + (mod(q.x, 2.0) * 2.0 + mod(q.y, 2.0)) * 0.0625; if (uDa < b + 0.03) discard; }`);
  };
  m.customProgramCacheKey = () => `${key()}-verkehr`;
  return m;
}

/** Schaum: Streifen an beiden Seiten vom Bug weg und das Schraubenwasser achteraus; nach Augenschein (Modell) */
function schaum(L: number, B: number): THREE.Mesh {
  const ort: number[] = [], farbe: number[] = [], N = 26, wirr = (i: number) => { const v = Math.sin(i * 78.23) * 43758.5; return v - Math.floor(v); };
  const band = (punkt: (q: number) => [number, number, number], hell: (q: number) => number) => {
    for (let i = 0; i < N; i++) for (const [k, seite] of [[i, -1], [i + 1, -1], [i + 1, 1], [i, -1], [i + 1, 1], [i, 1]] as const) {
      const q = k / N, [x, z, w] = punkt(q), a = Math.max(0, hell(q)) * (0.55 + 0.45 * wirr(k * 2 + seite));
      ort.push(x, 0.1, z + seite * w * (0.8 + 0.4 * wirr(k * 3 + seite))); farbe.push(1, 1, 1, a);
    }
  };
  const lang = Math.min(90, 30 + L);
  band((q) => [-L / 2 + 1 - q * lang, 0, B * (0.3 + 0.35 * q)], (q) => 0.6 * (1 - q) ** 1.3);
  for (const z of [1, -1]) band((q) => [L * 0.47 - q * (L * 0.95 + lang * 0.3), z * (B * 0.12 + B * 0.42 * Math.min(1, q * 3.4) + q * q * (2 + L * 0.05)), 0.12 + B * 0.07 + q * Math.min(1.2, B * 0.14)], (q) => 0.75 * (1 - q) ** 1.6);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 4));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(ort.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 2; m.name = 'schaum';
  return m;
}

/** Dreieckiges Tuch mit Bauch: Vorliek von unten nach oben, Fuß `fuss` nach achtern (−x); der Bauch liegt in +z */
function tuch(hoehe: number, fuss: number, bauch: number, vorn = 0): THREE.BufferGeometry {
  const M = 10, F = 5, p: number[] = [], idx: number[] = [];
  for (let i = 0; i <= M; i++) for (let k = 0; k <= F; k++) { const q = i / M, f = k / F, l = fuss * (1 - q) * (1 + 0.25 * q); p.push(-f * l - q * vorn, q * hoehe, bauch * l * Math.sin(Math.PI * f ** 0.8)); }
  for (let i = 0; i < M; i++) for (let k = 0; k < F; k++) { const a = i * (F + 1) + k; idx.push(a, a + 1, a + F + 2, a, a + F + 2, a + F + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Segel einer Yacht; `trimme` stellt sie zum Wind. Baum dicht am Wind 10°, vor dem Wind 80° (vereinfacht) */
class Besegelung {
  readonly group = new THREE.Group(); private gross = new THREE.Group(); private vor = new THREE.Group();
  constructor(b: BoatPreset) {
    const r = b.rig, f = b.hull.freeboard, l = b.hull.loa / 2, mast = l - r.mastFromBow, stoff = new THREE.MeshStandardMaterial({ color: '#f2efe6', roughness: 0.8, side: THREE.DoubleSide });
    this.gross.add(new THREE.Mesh(tuch(r.P * 0.97, r.E, 0.1), stoff), new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, r.E, 8).rotateZ(Math.PI / 2).translate(-r.E / 2, -0.08, 0), new THREE.MeshStandardMaterial({ color: '#c9ccce', roughness: 0.5 })));
    this.gross.position.set(mast - 0.12, f + r.boomHeight, 0);
    this.vor.add(new THREE.Mesh(tuch(r.I * 0.9, r.J * 1.15, 0.13, r.J * 0.88), stoff)); this.vor.position.set(l - 0.35, f + 0.35, 0);
    this.group.add(this.gross, this.vor); this.group.traverse((o) => { o.castShadow = true; });
  }
  /** rel: woher der Wind weht, relativ zum Bug (rad, Backbord positiv) */
  trimme(rel: number) {
    const lee = rel > 0 ? 1 : -1, auf = Math.max(0, Math.min(1, (Math.abs(rel) - AM_WIND) / (Math.PI - AM_WIND)));
    // Segel nach Lee: Steht der Wind von Backbord, wandert das Achterliek nach Steuerbord (+z)
    this.gross.rotation.y = lee * (0.17 + 1.2 * auf); this.vor.rotation.y = lee * (0.22 + 0.7 * auf); this.gross.scale.z = this.vor.scale.z = lee;
  }
}
/** höher am Wind segelt keine Yacht: Dann läuft die Maschine, die Segel sind geborgen */
const AM_WIND = (45 * Math.PI) / 180;

interface Bild { group: THREE.Group; koerper: THREE.Group; da: { value: number }; schaum: THREE.Mesh; laternen: [Laterne[], Laterne[]]; segel?: Besegelung; baum: THREE.Object3D[]; segelt: boolean; /** wiederverwendet, damit nichts je Bild entsteht */ licht: Fahrzeug }

export class Verkehrsbild {
  readonly group = new THREE.Group();
  private bilder = new Map<TypId, Bild>();
  private zeigt: (Bild | null)[] = [null, null];
  private lichter: Fahrzeug[] = [];
  /** entsteht mit dem ersten Dampfer */
  rauch: Rauchfahne | null = null; private schlot = new THREE.Vector3();
  constructor() { this.group.name = 'verkehr'; }

  private baue(id: TypId): Bild {
    const t = typ(id), da = { value: 1 }, group = new THREE.Group(), koerper = new THREE.Group(); let segel: Besegelung | undefined;
    if ('yacht' in t.bau) { const b = findBoat(t.bau.yacht, HARBOR_BOATS)!; koerper.add(buildMooredBoat(b, { nachbar: true })); segel = new Besegelung(b); koerper.add(segel.group); }
    else koerper.add(buildSchiffe([{ ...t.bau, x: 0, y: 0, psiDeg: 0 }]));
    const s = schaum(t.bau.l, t.bau.b), baum: THREE.Object3D[] = []; group.add(koerper, s);
    // eigene Kopien der Stoffe: Die Nachbarboote teilen sich ihre, dort soll sich nichts auflösen
    const neu = new Map<THREE.Material, THREE.Material>(), eigen = (m: THREE.Material) => { let n = neu.get(m); if (!n) { n = m.clone(); n.onBeforeCompile = m.onBeforeCompile; n.customProgramCacheKey = m.customProgramCacheKey; neu.set(m, n = mitAufloesung(n, da)); } return n; };
    group.traverse((o) => { const m = o as THREE.Mesh; if (m.userData.furled) baum.push(m); if (m.material) m.material = Array.isArray(m.material) ? m.material.map(eigen) : eigen(m.material); });
    this.group.add(group);
    const b: Bild = { group, koerper, da, schaum: s, laternen: [schiffslaternen(id), schiffslaternen(id, true)], segel, baum, segelt: false, licht: { group, maschine: true } }; this.bilder.set(id, b);
    return b;
  }

  /** je Bild; windAus: Richtung, aus der es weht (rad, 0 = Ost); windKn Stärke; t: Uhr der Simulation (s); hell: 1 am Tag */
  bewege(v: Verkehr, windAus: number, windKn: number, t: number, hell: number) {
    for (const b of this.bilder.values()) b.group.visible = false;
    this.lichter.length = 0;
    v.fahrten.forEach((f, i) => {
      if (!f.aktiv) { this.zeigt[i] = null; return; }
      const b = this.bilder.get(f.typ) ?? this.baue(f.typ); this.zeigt[i] = b;
      b.group.visible = f.da > 0.02; b.da.value = f.da;
      b.group.position.set(f.x, 0, -f.y); b.group.rotation.y = f.psi + (f.achteraus ? Math.PI : 0);
      const fahrt = f.v / f.welle.fahrt; (b.schaum.material as THREE.Material).opacity = fahrt * fahrt; b.schaum.visible = fahrt > 0.15; b.schaum.rotation.y = f.achteraus ? Math.PI : 0;
      if (b.segel) {
        const rel = Math.atan2(Math.sin(windAus - f.psi), Math.cos(windAus - f.psi)), grenze = b.segelt ? AM_WIND - 0.12 : AM_WIND;
        b.segelt = windKn > 4 && Math.abs(rel) > grenze; b.segel.group.visible = b.segelt; for (const o of b.baum) o.visible = !b.segelt;
        if (b.segelt) b.segel.trimme(rel);
        b.koerper.rotation.x = b.segelt ? (rel > 0 ? 1 : -1) * Math.min(0.24, windKn * 0.012) * Math.sin(Math.min(Math.PI / 2, Math.PI - Math.abs(rel))) : 0;
      }
      if (f.da > 0.4) { b.licht.maschine = !b.segelt; b.licht.laternen = b.laternen[f.achteraus ? 1 : 0]; this.lichter.push(b.licht); }
    });
    this.rauche(v, windAus, windKn, t, hell);
  }
  /** Mündung des Schornsteins wie in schiffe.ts (Dampfer): fast mittschiffs, 9,9 m hoch */
  private rauche(v: Verkehr, windAus: number, windKn: number, t: number, hell: number) {
    const f = v.fahrten.find((q) => q.aktiv && q.typ === 'dampfer');
    if (!f && !this.rauch) return;
    if (!this.rauch) this.group.add((this.rauch = new Rauchfahne()).group);
    const ms = windKn * 0.5144;
    if (f) this.schlot.set(f.x + Math.cos(f.psi) * f.t.bau.l * 0.01, 10.1, -(f.y + Math.sin(f.psi) * f.t.bau.l * 0.01));
    this.rauch.bewege(t, f ? this.schlot : null, -Math.cos(windAus) * ms, Math.sin(windAus) * ms, hell, f ? f.da : 1);
  }
  /** für Nachtlichter.bewege */
  get fahrzeuge(): Fahrzeug[] { return this.lichter; }
  /** Stand je Schiff (Browser-Test) */
  get stand() { return this.zeigt.map((b) => b && { sichtbar: b.group.visible, segelt: b.segelt, lichter: b.laternen[0].length }); }
  entferne() { this.rauch?.entferne(); disposeGroup(this.group); this.group.removeFromParent(); this.bilder.clear(); }
}
