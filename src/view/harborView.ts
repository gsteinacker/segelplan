import { baueFoerdeby, baueWimpel } from './foerdeby';
import { rumpfWelle, type WellenAn } from '../physics/seegang';
import * as THREE from 'three';
import type { BoatPreset, SailRole } from '../model/types';
import { buildRig, deckHeight, DEFAULT_TRIMS } from '../model/rig';
import { buildHydro } from '../physics/hydro';
import { buildSchoenesBoot, type BootsBild, schildStoff, type Schild } from './schoenesBoot';
import { buildBaum } from './persenning';
import { grundBild } from './grund';

// Erfundene Namen und Heimathäfen für die Spiegel, je Boot fest gewählt
const NAMEN = ['Möwe', 'Seeschwalbe', 'Albatros', 'Brise', 'Nordlicht', 'Lütte Deern', 'Kormoran', 'Undine', 'Windspiel', 'Halunder', 'Freya', 'Swantje'];
const HAEFEN = ['Kiel', 'Flensburg', 'Lübeck', 'Rostock', 'Stralsund', 'Eckernförde', 'Wismar', 'Kappeln', 'Heiligenhafen', 'Hamburg'];
/** eigenes Boot: Auguste und Avenir tragen ihren wirklichen Namen, alle anderen einen erfundenen */
export const eigenerName = (b: BoatPreset): [string, string] => b.id === 'vindo50ketch' ? AUGUSTE : b.id === 'avenir' ? ['Avenir', 'Flensburg'] : bootsName(0);
export function bootsName(n: number): [string, string] { return [NAMEN[n % NAMEN.length], HAEFEN[(n * 7 + 3) % HAEFEN.length]]; }
import { buildSteinmole } from './steinmole';
import { buildPrahm } from './prahm';
import { buildHolzmole } from './holzmole';
import { baueFernufer } from './fernufer';
import { buildLandschaft } from './landschaft';
import { Bootsfeld, FELD_AB, flaggenOrt } from './bootsfeld';
import { buildFlagge } from './flagge';
import { AUGUSTE } from './holz';
import { buildFeuertraeger, buildSeezeichen } from './seezeichen';
import { buildWahrzeichen } from './wahrzeichen';
import { baueBerge } from './berge';
import { baueWindraeder } from './windrad';
import { buildSchiffe } from './schiffe';
import { dorfWalm, haeuserAusUmriss, haeuserGemessen } from './haeuser';
import { SEE } from './brandung';
import { buildSchaere } from './felsBild';
import { AM_WASSER } from './uferband';
import { schilfFuerStufe } from './naturufer';
import type { Qualitaet } from './quality';
import { buildPromenade } from './promenade';
import { buildGastro } from './gastro';
import { buildAbstellplaetze } from './parkplatz';
import { KuehView } from './kuehe';
import { hausPfaehle, stegPfaehle } from './pfahlwerk';
import { dachMaterial, dalbenMaterial, istHalle, kaiMaterial, landMaterial, stegMaterial, wandGeometrie, satteldach, wandMaterial } from './mauerwerk';
import { RigView, disposeGroup } from './rigView';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { amFesten, imWahrzeichen, hoeheAt, type Harbor, type Neighbor, type ShorePoint, type Task } from '../hafen/harbor';

// Darstellung des Hafens. Weltkoordinaten der Simulation (x Ost, y Nord) → Three.js (X, −Z).

const ALL_SAILS: SailRole[] = ['main', 'jib', 'jib2', 'mizzen', 'foresail'];

/** Boot im Hafen: Rumpf, Masten und Wanten, Segel geborgen */
export function buildMooredBoat(b: BoatPreset, bild: BootsBild = {}): THREE.Group {
  const g = new THREE.Group();
  const hm = buildHydro(b);
  g.add(buildSchoenesBoot(b, hm, bild));
  if (b.motor) { g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; }); return g; } // Motorboot: kein Rigg
  const clone: BoatPreset = { ...b, rig: { ...b.rig, hidden: ALL_SAILS } };
  const rig = buildRig(clone, DEFAULT_TRIMS);
  const rv = new RigView();
  rv.buildStatic(clone, rig);
  g.add(rv.group);
  // Großsegel aufgetucht auf dem Baum (Persenning)
  const cover = new THREE.MeshStandardMaterial({ color: b.hull.keel === 'langkiel' ? '#2d4a7a' : '#1f3550', roughness: 0.85 });
  const addBoom = (mastA: number, len: number, height: number, role: 'main' | 'mizzen') => {
    if (!bild.nachbar) {
      // eigenes Boot: ausgeformte Persenning mit Baum und Schot
      const L = b.hull.loa, x = L / 2 - mastA, schotA = Math.min(mastA + len * 0.9, L * 0.86);
      const q = buildBaum({ x, y: height, laenge: len, deck: deckHeight(b, mastA), gaffel: (role === 'main' ? b.rig.gaffel : b.rig.mizzen?.gaffel)?.laenge, holz: b.hull.optik?.masttop ? b.hull.optik.mast : undefined, schot: role === 'main' ? [L / 2 - schotA, deckHeight(b, schotA) + 0.1] : undefined, farbe: b.hull.optik?.persenning ?? b.hull.optik?.sprayhood ?? `#${cover.color.getHexString()}` });
      q.userData.furled = role;
      g.add(q);
      return;
    }
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, Math.max(0.3, len - 0.3), 4, 10), cover);
    m.rotation.z = Math.PI / 2;
    m.position.set(b.hull.loa / 2 - mastA - len / 2, height, 0);
    m.castShadow = true;
    m.userData.furled = role; // ausgeblendet, solange dieses Segel gesetzt ist
    g.add(m);
  };
  const deck = b.hull.freeboard;
  addBoom(b.rig.mastFromBow, b.rig.E * 0.95, deck + b.rig.boomHeight + 0.1, 'main');
  if (b.rig.mizzen && ['ketsch', 'yawl', 'schoner'].includes(b.rig.rigType)) {
    addBoom(b.rig.mizzen.mastFromBow, b.rig.mizzen.E * 0.95, deck + b.rig.boomHeight + 0.1, 'mizzen');
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return g;
}

/** Leinen der Nachbarn am Muringplatz: vom Bug schräg ins Wasser, dazu zwei Achterleinen zur Mauer. Alle zusammen ein Netz, Lage geschätzt */
function baueMuringleinen(nachbarn: Neighbor[]): THREE.Mesh | null {
  const teile: THREE.BufferGeometry[] = [], hoch = new THREE.Vector3(0, 1, 0);
  for (const n of nachbarn) {
    if (!n.muring) continue;
    const c = Math.cos(n.psi), s = Math.sin(n.psi), L = n.boat.hull.loa, B = n.boat.hull.beam, ort = (x: number, y: number, z: number) => new THREE.Vector3(n.x + x * c - y * s, z, -(n.y + x * s + y * c));
    const zieh = (a: THREE.Vector3, b: THREE.Vector3) => { const d = b.clone().sub(a), l = d.length(); teile.push(new THREE.CylinderGeometry(0.022, 0.022, l, 4, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(hoch, d.divideScalar(l))).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)); };
    zieh(ort(L / 2 - 0.4, 0.25, deckHeight(n.boat, 0.4)), ort(L / 2 + 2.6, 0.1, -1));
    for (const q of [-1, 1]) zieh(ort(-L / 2 + 0.3, q * B * 0.32, deckHeight(n.boat, L - 0.3)), ort(-L / 2 - 1.1, q * B * 0.5, 1.45));
  }
  if (!teile.length) return null;
  const m = new THREE.Mesh(mergeGeometries(teile), new THREE.MeshStandardMaterial({ color: '#c9c3b2', roughness: 0.9 })); teile.forEach((t) => t.dispose());
  m.name = 'muringleinen'; m.userData.schwimmt = true; return m;
}

const muster = new Map<string, THREE.Group>();
/** Nachbarboot: je Typ (und Zustand des Teaks) einmal gebaut, dann kopiert. Netze und Werkstoffe teilen sich alle Kopien, eigen ist nur der Name. */
function nachbarboot(b: BoatPreset, name: [string, string], vergraut: boolean): THREE.Group {
  const k = `${b.id} ${vergraut}`; let m = muster.get(k);
  if (!m) muster.set(k, m = buildMooredBoat(b, { nachbar: true, name, vergraut }));
  const g = m.clone(true);
  g.traverse((o) => { if (o.userData.schild) (o as THREE.Mesh).material = schildStoff(name, o.userData.schild as Schild); });
  return g;
}

export function placeBoat(g: THREE.Object3D, x: number, y: number, psi: number) {
  g.position.set(x, 0, -y);
  g.rotation.set(0, psi, 0);
}

function imUmriss(p: [number, number][], x: number, y: number) {
  let r = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) r = !r;
  return r;
}

/** Viele gleiche Teile (Dalben, Poller) je 80-m-Feld in einem Netz: Medemblik hat 874 Dalben, einzeln wären das ebenso viele
 *  Zeichenaufrufe. In Feldern, damit außerhalb des Bilds nichts gezeichnet wird. */
function verteilt(form: THREE.BufferGeometry, stoff: THREE.Material, orte: [number, number, number][]): THREE.Mesh[] {
  const felder = new Map<string, THREE.BufferGeometry[]>();
  for (const [x, y, z] of orte) {
    const k = `${Math.floor(x / 80)} ${Math.floor(z / 80)}`, f = felder.get(k) ?? [];
    f.push(form.clone().translate(x, y, z)); felder.set(k, f);
  }
  form.dispose();
  return [...felder.values()].map((f) => { const m = new THREE.Mesh(mergeGeometries(f), stoff); f.forEach((g) => g.dispose()); return m; });
}

/** Was in dieser Gruppe liegt, bewegt sich nicht gegen sie: Lagen einmal rechnen statt in jedem Bild (Tausende Teile in großen Häfen) */
function steh(g: THREE.Object3D) { g.traverse((o) => { if (o !== g) { o.updateMatrix(); o.matrixAutoUpdate = false; } }); }

/** Helligkeit der Tiefenfarben auf dem Wasser, gemeinsam für alle Häfen; nachts fast aus (nachtlichter.ts) */
export const TIEFENFARBE = new THREE.Color(1, 1, 1);

export class HarborView {
  /** Schären: Höhe des Bodens an Land wie gezeichnet (landschaft.ts), sonst null */
  boden: ((x: number, y: number) => number) | null = null;
  group = new THREE.Group();
  private zone: THREE.Group | null = null;
  private raeder: THREE.Group | null = null;
  /** was schwimmt: Nachbarboote, Mooringbojen, Tonnen – mit größtem Ausschlag (rad), Periode (s), Hub (m), Länge und Breite (m) */
  private schwimmt: { g: THREE.Object3D; psi: number; mass: [number, number]; neigung: number; periode: number; hub: number; phase: number }[] = [];
  private schwimmer(g: THREE.Object3D, psi: number, neigung: number, periode: number, hub: number, mass: [number, number] = [0.6, 0.6], nr = this.schwimmt.length) {
    this.schwimmt.push({ g, psi, mass, neigung, periode, hub, phase: nr * 2.4 });
  }

  /** Was schwimmt, bewegt sich: Wiegen fürs Auge, dazu die Wellen eines vorbeifahrenden Schiffs; Schaum an den Molen.
   *  wind: Stärke in kn und Richtung, aus der er kommt (mathematisch, rad); ruhig: Bewegung reduzieren */
  bewege(t: number, wind: { kn: number; from: number }, ruhig: boolean, wellen?: WellenAn) {
    const k = Math.min(1, 0.25 + wind.kn / 20), w = Math.min(1, wind.kn / 20);
    SEE.uWind.value.set(Math.cos(wind.from) * w, -Math.sin(wind.from) * w);
    this.raeder?.userData.nachWind(wind.from, wind.kn, ruhig);
    if (ruhig) return;
    SEE.uZeit.value = t;
    for (const s of this.schwimmt) {
      const p = (6.2832 * t) / s.periode + s.phase;
      s.g.rotation.order = 'YXZ';
      s.g.rotation.set(s.neigung * k * (0.7 * Math.sin(p) + 0.3 * Math.sin(p * 1.63 + 1)), s.psi, s.neigung * k * 0.35 * Math.sin(p * 0.81 + 2));
      s.g.position.y = s.hub * k * Math.sin(p * 0.9 + 1);
      if (this.strom && s.g.name === 'seezeichen') {
        // Tonne legt sich in den Strom, rund 7° bei 1 kn (geschätzt), und zittert
        const [cx, cy] = this.strom(s.g.position.x, -s.g.position.z), f = 0.24 * (1 + 0.12 * Math.sin(t * 2.3 + s.phase));
        s.g.rotation.z -= f * cx; s.g.rotation.x -= f * cy;
      }
      if (!wellen) continue;
      const w = rumpfWelle(wellen, { x: s.g.position.x, y: -s.g.position.z, psi: s.psi }, s.mass[0], s.mass[1], 0);
      s.g.rotation.x += w.quer; s.g.rotation.z += w.laengs; s.g.position.y += w.h;
    }
  }
  /** größte Neigung eines Nachbarboots in Grad (für Tests) */
  get nachbarNeigung() { return Math.max(0, ...this.schwimmt.filter((s) => s.periode > 2.5).map((s) => Math.abs(s.g.rotation.x) * 57.3)); }

  private wimpel: THREE.Mesh | null = null; private geschafft: boolean[] = []; private mast = false; private versatz: [number, number] = [0, 0];
  /** Fördeby: Wimpel am Mast der Segelschule, je Thema der Übungen einer; bunt = geschafft */
  setzeWimpel(geschafft: boolean[]) {
    this.geschafft = geschafft; if (this.wimpel) { this.wimpel.removeFromParent(); this.wimpel.geometry.dispose(); (this.wimpel.material as THREE.Material).dispose(); this.wimpel = null; }
    if (this.mast && geschafft.length) { this.group.add(this.wimpel = baueWimpel(geschafft)); this.wimpel.position.set(this.versatz[0], -this.tiefer, -this.versatz[1]); }
  }
  build(h: Harbor) {
    this.hafen = h; this.boden = null;
    this.feld?.leeren(disposeGroup); this.feld = null; this.kuehe = null;
    disposeGroup(this.group);
    this.group.clear();
    this.schwimmt = []; this.raeder = null; this.aufStufe = []; this.klampen = null; this.stufenHoehe = [];
    const stone = kaiMaterial('#9a968d');
    const stoneTop = kaiMaterial('#a7a399');
    const wood = stegMaterial('#8a6a45');
    const pileMat = dalbenMaterial('#6a5338');
    const fender = new THREE.MeshStandardMaterial({ color: '#20242a', roughness: 0.6 });

    for (const b of h.blocks) {
      const w = b.x1 - b.x0, d = b.y1 - b.y0;
      if (b.mole) {
        const eck = (q: typeof b): [number, number][] => [[q.x0, q.y0], [q.x1, q.y0], [q.x1, q.y1], [q.x0, q.y1]];
        this.group.add(buildSteinmole(eck(b), b.mole, h.blocks.filter((q) => q !== b && q.kind === 'kai').map(eck)));
      } else if (b.kind === 'kai') {
        const top = b.hoch ?? 1.3, bottom = -3;
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, top - bottom, d), stone);
        m.position.set(b.x0 + w / 2, (top + bottom) / 2, -(b.y0 + d / 2));
        m.receiveShadow = true; m.castShadow = true;
        this.group.add(m);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.12, d + 0.1), stoneTop);
        cap.position.set(b.x0 + w / 2, top + 0.06, -(b.y0 + d / 2));
        cap.receiveShadow = true;
        this.group.add(cap);
      } else {
        // Schwimmsteg: Holzdeck auf Schwimmkörpern
        const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), wood);
        deck.position.set(b.x0 + w / 2, 0.42, -(b.y0 + d / 2));
        deck.receiveShadow = true; deck.castShadow = true;
        this.group.add(deck);
        const floats = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.5, d), new THREE.MeshStandardMaterial({ color: '#c9c6bd', roughness: 0.7 }));
        floats.position.set(b.x0 + w / 2, 0.08, -(b.y0 + d / 2)); deck.userData.schwimmt = floats.userData.schwimmt = true;
        this.aufStufe.push({ o: deck, x: b.x0 + w / 2, y: b.y0 + d / 2, z: 0.42 }, { o: floats, x: b.x0 + w / 2, y: b.y0 + d / 2, z: 0.08 });
        this.group.add(floats);
      }
    }
    for (const f of h.felsen ?? []) this.group.add(buildSchaere(f));
    if (h.areas.length) this.buildAreas(h);
    if (h.feuer?.length) this.group.add(buildFeuertraeger(h));
    if (h.depth) this.buildDepthTint(h);
    // Fenderleiste an der Kaikante (schwarzer Gummi)
    if (h.blocks.length && !h.blocks[0].hoch) {
      const kai = h.blocks[0];
      const m = new THREE.Mesh(new THREE.BoxGeometry(kai.x1 - kai.x0, 0.3, 0.15), fender);
      m.position.set((kai.x0 + kai.x1) / 2, 0.7, -kai.y0 + 0.08);
      this.group.add(m);
    }
    // Poller auf dem Kai
    const bollardMat = new THREE.MeshStandardMaterial({ color: '#2a2d33', metalness: 0.4, roughness: 0.5 });
    // genau dort, wo die Crew belegt
    for (const fest of [true, false]) {
      const pollerNetze = verteilt(new THREE.CylinderGeometry(0.14, 0.18, 0.45, 12), bollardMat,
        h.points.filter((pt) => pt.kind === 'poller' && !pt.pfahl && amFesten(pt) === fest).map((pt) => [pt.x, pt.z - 0.05, -pt.y]));
      // Poller auf Schwimmstegen gehen mit dem Wasser
      for (const m of pollerNetze) m.userData.schwimmt = !fest;
      if (pollerNetze.length) this.group.add(...pollerNetze);
    }
    // Klampen auf Stegen (und auf dem Päckchen-Nachbarn): Fuß mit zwei Hörnern, längs zur Kante
    const cleats = h.points.filter((pt) => pt.kind === 'klampe');
    if (cleats.length) {
      const base = new THREE.BoxGeometry(0.16, 0.05, 0.06); base.translate(0, 0.025, 0);
      const horn = new THREE.CylinderGeometry(0.022, 0.022, 0.34, 8); horn.rotateZ(Math.PI / 2); horn.translate(0, 0.075, 0);
      const posts = [-0.05, 0.05].map((x) => { const g = new THREE.CylinderGeometry(0.02, 0.026, 0.06, 8); g.translate(x, 0.05, 0); return g; });
      const geo = mergeGeometries([base, horn, ...posts]);
      [base, horn, ...posts].forEach((g) => g.dispose());
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#b8bec6', metalness: 0.7, roughness: 0.35 }), cleats.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
      cleats.forEach((pt, i) => {
        // z der Klampe ist die Leinenhöhe (Oberkante); der Fuß steht 0,12 m tiefer auf dem Deck
        q.setFromAxisAngle(up, pt.dir ?? 0);
        m4.compose(new THREE.Vector3(pt.x, pt.z - 0.12, -pt.y), q, one);
        mesh.setMatrixAt(i, m4);
      });
      mesh.castShadow = true; mesh.userData.schwimmt = true;
      this.group.add(mesh); this.klampen = { mesh, pts: cleats };
    }
    // Gebäude: Wände und flaches Satteldach
    this.wimpel = null; this.mast = h.ort === 'foerdeby'; this.versatz = [h.ortLage?.dx ?? 0, h.ortLage?.dy ?? 0];
    if (this.mast) { const o = baueFoerdeby(h); o.position.set(this.versatz[0], 0, -this.versatz[1]); this.group.add(o); this.setzeWimpel(this.geschafft); }
    for (const b of h.ort ? [] : h.buildings) {
      if (b.pts) continue; // echte Umrisse: in buildAreas
      const w = b.x1 - b.x0, d = b.y1 - b.y0, top = (h.schleuse ? h.blocks[0].hoch! : 1.3) + 0.06;
      const wall = new THREE.Mesh(wandGeometrie([[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]], top, top + b.h), wandMaterial(b.color));
      wall.castShadow = true; wall.receiveShadow = true;
      this.group.add(wall);
      const roofH = Math.min(3, d * 0.3);
      const shape = new THREE.Shape([new THREE.Vector2(-d / 2 - 0.3, 0), new THREE.Vector2(d / 2 + 0.3, 0), new THREE.Vector2(0, roofH)]);
      const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: w + 0.4, bevelEnabled: false }), dachMaterial(b.roof));
      roof.rotation.y = Math.PI / 2;
      roof.position.set(b.x0 - 0.2, top + b.h, -(b.y0 + d / 2));
      roof.castShadow = true;
      this.group.add(roof);
    }
    // Ankerlieger: Kette vom Bug schräg ins Wasser und der schwarze Ankerball
    const ankernd = h.neighbors.filter((n) => n.anker);
    if (ankernd.length) {
      const ball = new THREE.InstancedMesh(new THREE.SphereGeometry(0.25, 12, 8), new THREE.MeshStandardMaterial({ color: '#0c0d0f', roughness: 0.8 }), ankernd.length);
      const kette = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 6), new THREE.MeshStandardMaterial({ color: '#7d838a', metalness: 0.5, roughness: 0.5 }), ankernd.length);
      const m4 = new THREE.Matrix4(), hoch = new THREE.Vector3(0, 1, 0);
      ankernd.forEach((n, i) => {
        const L = n.boat.hull.loa / 2, c = Math.cos(n.psi), s = Math.sin(n.psi), ort = (l: number, z: number) => new THREE.Vector3(n.x + c * l, z, -(n.y + s * l));
        ball.setMatrixAt(i, m4.makeTranslation(...ort(L * 0.72, 3.2).toArray()));
        const a = ort(L - 0.1, 0.95), b = ort(L + 3.2, -0.6), d = b.clone().sub(a), len = d.length();
        kette.setMatrixAt(i, m4.compose(a.add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(hoch, d.divideScalar(len)), new THREE.Vector3(1, len, 1)));
      });
      for (const m of [ball, kette]) { m.userData.schwimmt = true; this.group.add(m); }
    }
    // Ausleger am Schwimmsteg: schmaler Holm, Schwimmer und Bügel an der Spitze; Führungspfähle stehen fest
    if (h.ausleger?.length) {
      const alu = new THREE.MeshStandardMaterial({ color: '#aeb4b8', metalness: 0.55, roughness: 0.45 }), grau = new THREE.MeshStandardMaterial({ color: '#c9c6bd', roughness: 0.7 });
      const n = h.ausleger.length, netz = (g: THREE.BufferGeometry, m: THREE.Material, je: number) => { const k = new THREE.InstancedMesh(g, m, n * je); k.castShadow = k.receiveShadow = true; k.userData.schwimmt = true; this.group.add(k); return k; };
      const balken = netz(new THREE.BoxGeometry(1, 0.12, 0.09), alu, 2), platte = netz(new THREE.BoxGeometry(1, 0.03, 1), wood, 1), schwimmer = netz(new THREE.BoxGeometry(1.3, 0.5, 0.62), grau, 1);
      const buegel = netz(new THREE.TorusGeometry(0.13, 0.018, 8, 18, Math.PI), alu, 1);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), hoch = new THREE.Vector3(0, 1, 0);
      h.ausleger.forEach(({ von, bis, b }, i) => {
        const l = Math.hypot(bis[0] - von[0], bis[1] - von[1]), w = Math.atan2(bis[1] - von[1], bis[0] - von[0]), c = Math.cos(w), s = Math.sin(w);
        const setze = (k: THREE.InstancedMesh, j: number, laengs: number, quer: number, z: number, sx = 1, sz = 1) => k.setMatrixAt(j, m4.compose(new THREE.Vector3(von[0] + c * laengs - s * quer, z, -(von[1] + s * laengs + c * quer)), q.setFromAxisAngle(hoch, w), new THREE.Vector3(sx, 1, sz)));
        // zwei Holme, außen zusammenlaufend gedacht: an der Wurzel und an der Spitze gleich weit, dazwischen ein schmaler Laufrost zum Abstützen
        setze(balken, 2 * i, l / 2, b / 2 - 0.05, 0.4, l); setze(balken, 2 * i + 1, l / 2, -b / 2 + 0.05, 0.4, l);
        setze(platte, i, l / 2, 0, 0.47, l, b - 0.12); setze(schwimmer, i, l - 0.65, 0, 0.1); setze(buegel, i, l - 0.25, 0, 0.6);
      });
    }
    if (h.fuehrung?.length) { const f = verteilt(new THREE.CylinderGeometry(0.16, 0.16, 8, 14), new THREE.MeshStandardMaterial({ color: '#5b6166', metalness: 0.4, roughness: 0.6 }), h.fuehrung.map((p) => [p.x, -1.4, -p.y])); for (const m of f) m.castShadow = true; this.group.add(...f); }
    // Pfahlwerk unter den Stegen; wo Ausleger gezeichnet werden, stehen deren Führungspfähle schon
    if (!h.ausleger?.length) {
      const orte = stegPfaehle(h), oben = 1.1 + (h.tide?.hub ?? 0) / 2;
      const hoehen = [...new Set(orte.map((o) => o.deck))];
      for (const deck of hoehen) for (const schwimmt of [false, true]) {
        const kopf = schwimmt ? deck + oben : deck - 0.2, fuss = schwimmt ? -4 : -1.2;
        const m = verteilt(schwimmt ? new THREE.CylinderGeometry(0.16, 0.16, kopf - fuss, 10) : new THREE.CylinderGeometry(0.11, 0.12, kopf - fuss, 6, 1, true), schwimmt ? new THREE.MeshStandardMaterial({ color: '#5b6166', metalness: 0.4, roughness: 0.6 }) : pileMat,
          orte.filter((o) => o.deck === deck && o.schwimmt === schwimmt).map((o) => [o.x, (kopf + fuss) / 2, -o.y]));
        if (m.length) this.group.add(...m);
      }
    }
    // Pfahlrost: Häuser, die über das Ufer hinausragen, stehen auf Pfählen bis knapp unter den Fußboden
    { const rost = verteilt(new THREE.CylinderGeometry(0.13, 0.14, 2.6, 6, 1, true), pileMat, hausPfaehle(h).map((o) => [o.x, 0.1, -o.y])); if (rost.length) this.group.add(...rost); }
    // Dalben
    const dalben = verteilt(new THREE.CylinderGeometry(0.18, 0.2, 7, 12), pileMat, h.piles.map((p) => [p.x, 0.5, -p.y]));
    for (const m of dalben) m.castShadow = true;
    if (dalben.length) this.group.add(...dalben);
    // Mooringbojen: Kugel mit Ring, die freie rot
    for (const b of h.buoys) {
      const g = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), new THREE.MeshStandardMaterial({ color: b.free ? '#e0362c' : '#f2f2ee', roughness: 0.5 }));
      ball.position.y = 0.12;
      ball.castShadow = true;
      g.add(ball);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 20), new THREE.MeshStandardMaterial({ color: '#b8bec4', metalness: 0.8, roughness: 0.3 }));
      ring.position.y = 0.5;
      g.add(ring);
      g.position.set(b.x, 0, -b.y);
      this.schwimmer(g, 0, 0.1, 2.1, 0.04);
      this.group.add(g);
    }
    // Nachbarboote
    const baue = (n: Neighbor, i: number) => {
      // jedes dritte Nachbarboot mit vergrautem Teak
      const g = nachbarboot(n.boat, n.name ?? bootsName(i + 1), i % 3 === 1);
      if (n.flagge) { const f = buildFlagge(n.flagge); f.position.copy(flaggenOrt(n.boat)); g.add(f); }
      steh(g);
      placeBoat(g, n.x, n.y, n.psi);
      return g;
    };
    const muringleinen = baueMuringleinen(h.neighbors); if (muringleinen) this.group.add(muringleinen);
    // Rollperiode wächst mit der Breite (Faustregel rund 1 s je Meter)
    const schwimmt = (g: THREE.Object3D, n: Neighbor, i: number) => this.schwimmer(g, n.psi, 0.016, Math.max(2.6, n.boat.hull.beam), 0.02, [n.boat.hull.lwl, n.boat.hull.beam], i);
    if (h.neighbors.length >= FELD_AB) {
      this.feld = new Bootsfeld(h.neighbors, { voll: baue, muster: (_n, i) => String(i % 3 === 1), grob: (n) => buildMooredBoat(n.boat, { nachbar: true, grob: true }), an: schwimmt, ab: (g) => { this.schwimmt = this.schwimmt.filter((s) => s.g !== g); } });
      this.group.add(this.feld.group);
    } else h.neighbors.forEach((n, i) => { const g = baue(n, i); schwimmt(g, n, i); this.group.add(g); });
    const beweglich = new Set(this.schwimmt.map((s) => s.g));
    for (const c of this.group.children) { steh(c); if (!beweglich.has(c)) { c.updateMatrix(); c.matrixAutoUpdate = false; } }
    this.group.matrixAutoUpdate = false;
    const steht = this.tiefer; this.tiefer = 0; this.setWasserstand(steht);
    this.setSchwimmHoehe(this.schwimmHoehe);
  }
  /** Schwimmstege (Blöcke) und Klampen mit ihrer Lage, damit sie auf dem Wasser ihres Bereichs liegen */
  private aufStufe: { o: THREE.Object3D; x: number; y: number; z: number }[] = [];
  private klampen: { mesh: THREE.InstancedMesh; pts: ShorePoint[] } | null = null;
  private stufenHoehe: number[] = [];
  private schwimmHoehe: ((x: number, y: number) => number) | null = null;
  /** Wasser mit eigener Höhe (Ober- und Unterwasser einer Schleuse, ADR 0049): um so viel (m) liegt das Wasser an einem Ort über dem unter dem Boot.
   *  Schwimmstege aus Blöcken und alle Klampen gehen mit; null: überall dasselbe Wasser */
  setSchwimmHoehe(f: ((x: number, y: number) => number) | null) {
    this.schwimmHoehe = f;
    const k = this.klampen, neu = [...this.aufStufe, ...(k?.pts ?? [])].map((q) => (f ? f(q.x, q.y) : 0));
    if (neu.length === this.stufenHoehe.length && neu.every((v, i) => v === this.stufenHoehe[i])) return;
    this.stufenHoehe = neu;
    this.aufStufe.forEach((s, i) => { s.o.position.y = s.z + neu[i]; s.o.updateMatrix(); });
    if (!k) return;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), n = this.aufStufe.length;
    k.pts.forEach((pt, i) => k.mesh.setMatrixAt(i, m4.compose(new THREE.Vector3(pt.x, pt.z - 0.12 + neu[n + i], -pt.y), q.setFromAxisAngle(up, pt.dir ?? 0), one)));
    k.mesh.instanceMatrix.needsUpdate = true; k.mesh.computeBoundingSphere();
  }
  kuehe: KuehView | null = null;
  /** Schiffe, die beim freien Fahren mitfahren und dann nicht am Kai liegen */
  ausflug: THREE.Group | null = null;
  private feld: Bootsfeld | null = null;
  /** um so viel (m) liegen Land, Kaimauern und Pfähle tiefer als bei mittlerem Wasserstand (Tide) */
  private tiefer = 0;
  /** Wasserstand im Bild: Boote, Tonnen und Schwimmstege bleiben auf dem Wasser, alles Feste rückt nach unten oder oben */
  setWasserstand(ueber: number) { if (ueber === this.tiefer) return; const d = this.tiefer - ueber; this.tiefer = ueber; for (const c of this.group.children) this.hebe(c, d); }
  private hebe(c: THREE.Object3D, d: number) {
    if (c === this.zone || c === this.feld?.group || c.userData.schwimmt || this.schwimmt.some((s) => s.g === c)) return;
    c.position.y += d; c.updateMatrix();
    // Schaum an der Wasserlinie bleibt auf dem Wasser
    c.traverse((o) => { if (o.name === 'brandung') { o.position.y -= d; o.updateMatrix(); } });
  }
  /** Strom an einem Ort (m/s, x Ost, y Nord): Tonnen legen sich davon schräg; null: keiner */
  strom: ((x: number, y: number) => [number, number]) | null = null;
  private stufe: Qualitaet = 'einfach';
  setStufe(q: Qualitaet) { this.stufe = q; schilfFuerStufe(this.group, q === 'einfach'); }
  /** Kamera hat sich bewegt: in großen Häfen nur die Boote in der Nähe ausarbeiten */
  setKamera(p: THREE.Camera) { this.feld?.update(p, this.stufe); }

  /** Flachwasser wie auf der Seekarte: je flacher, desto heller (sandig-türkis) getönt */
  private buildDepthTint(h: Harbor) {
    const g = h.depth!;
    const c = document.createElement('canvas');
    c.width = g.nx; c.height = g.ny;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(g.nx, g.ny);
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const d = g.m[j * g.nx + i];
      // Bild: Zeile 0 oben = Norden
      const k = ((g.ny - 1 - j) * g.nx + i) * 4;
      const a = d <= 0 ? 0 : d < 1 ? 0.78 : d < 2 ? 0.62 : d < 3 ? 0.36 : d < 5 ? 0.16 : 0;
      img.data[k] = d < 2 ? 214 : 170; img.data[k + 1] = d < 2 ? 226 : 228; img.data[k + 2] = d < 2 ? 196 : 222;
      img.data[k + 3] = Math.round(a * 255);
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(h.grund ? grundBild(h, h.grund) : c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
    const w = g.nx * g.cell, hgt = g.ny * g.cell;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, hgt), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    plane.material.color = TIEFENFARBE;
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(g.x0 + w / 2, 0.06, -(g.y0 + hgt / 2));
    plane.renderOrder = 1; plane.userData.schwimmt = true;
    this.group.add(plane);
  }

  /** Echter Hafen: Flächen aus dem Plan hochziehen, Gebäude mit Flachdach, Seezeichen */
  private buildAreas(h: Harbor) {
    const extrude = (pts: [number, number][], bottom: number, top: number) => {
      const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: top - bottom, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      g.translate(0, bottom, 0);
      return g;
    };
    const ls = buildLandschaft(h);
    const land = landMaterial(h.kueste ? '#c9c1ad' : '#a29d92', /* an der Adria heller Kalkstein, nach Fotos aus Trogir */ ls.maske, ls.rechteck, h.kueste !== undefined || h.haeuser?.land === 'hr', ls.felder?.textur, !!h.granit);
    if (ls.huegel) ls.huegel.material = land;
    this.boden = ls.boden;
    ls.uferband?.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = land; });
    this.group.add(ls.group);
    if (h.promenade) this.group.add(buildPromenade(h));
    if (h.gastro) this.group.add(buildGastro(h));
    if (h.abstellplatz) this.group.add(buildAbstellplaetze(h));
    if (h.kuehe) {
      // Boden aus dem Bild: Am Ufer läuft der Hang flach aus, mit der Geländehöhe allein schwebten sie
      const strahl = new THREE.Raycaster(), flach = h.areas.find((a) => a.kind === 'land')?.top ?? 1.3;
      this.kuehe = new KuehView(h.kuehe, (x, y) => { strahl.set(new THREE.Vector3(x, 100, -y), new THREE.Vector3(0, -1, 0)); return Math.max(flach, ls.huegel ? strahl.intersectObject(ls.huegel)[0]?.point.y ?? 0 : 0); });
      this.group.add(this.kuehe.group);
    }
    schilfFuerStufe(ls.group, this.stufe === 'einfach');
    const mats = {
      land,
      mole: kaiMaterial('#8d8a83'),
      steg: stegMaterial('#8a6a45'),
    };
    const groups: Record<string, THREE.BufferGeometry[]> = { land: [], mole: [], steg: [] };
    const festes = h.areas.filter((a) => a.kind !== 'steg');
    const poller = h.points.filter((p) => p.kind === 'poller');
    for (const a of h.areas) {
      // Wo man anlegt (Poller) oder die Kaimauer ausdrücklich eingetragen ist und sie ganz enthält, bleibt die Mole eine Mauer; sonst geschüttete Steine
      const mauer = h.kaimauer?.some(([x0, y0, x1, y1]) => a.pts.every(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1));
      if (a.kind === 'mole' && !mauer && !poller.some((p) => imUmriss(a.pts, p.x, p.y))) {
        const fest = festes.filter((q) => q !== a).map((q) => q.pts);
        this.group.add(a.prahm ? buildPrahm(a.pts, a.top) : h.molen === 'holz' || a.holz ? buildHolzmole(a.pts, a.top, fest) : buildSteinmole(a.pts, a.top, fest));
      }
      // Schären: Die Landfläche liegt unter Gelände und Uferband knapp über dem Wasser, die Kante zeichnet das Uferband
      else groups[a.kind].push(extrude(a.pts, a.kind === 'steg' ? a.top - 0.25 : -3, h.granit && a.kind === 'land' ? AM_WASSER - 0.05 : a.top));
    }
    for (const [k, gs] of Object.entries(groups)) {
      if (!gs.length) continue;
      const m = new THREE.Mesh(mergeGeometries(gs), mats[k as keyof typeof mats]);
      m.receiveShadow = true; m.castShadow = k !== 'land'; m.userData.schwimmt = k === 'steg';
      this.group.add(m);
      gs.forEach((g) => g.dispose());
    }
    if (h.schiffe) {
      const amKai = h.schiffe.filter((s) => !s.faehrt), faehrt = h.schiffe.filter((s) => s.faehrt);
      if (amKai.length) this.group.add(buildSchiffe(amKai));
      if (faehrt.length) { this.ausflug = buildSchiffe(faehrt); this.ausflug.visible = !h.ausgelaufen; this.group.add(this.ausflug); }
    }
    if (h.berge) this.group.add(baueBerge(h.fern ? { ...h.berge, lagen: [h.berge.lagen[0].map(() => 0), ...h.berge.lagen.slice(1)] } : h.berge, h.fern ? 0 : undefined));
    if (h.fern) this.group.add(baueFernufer(h.fern, h.grund === 'karst', h.seehafen));
    if (h.windraeder) this.group.add(this.raeder = baueWindraeder(h.windraeder, (x, y) => 1.3 + hoeheAt(h.hoehen, x, y)));
    if (h.wahrzeichen) this.group.add(buildWahrzeichen(h.wahrzeichen, (x, y) => 1.3 + hoeheAt(h.hoehen, x, y), h.id));
    if (h.haeuser) this.buildHaeuser(h, h.haeuser);
    // Gebäude: Wände in Farbe, Satteldach auf schmalen Häusern, sonst Flachdach (je Farbe und Dachart eine zusammengefasste Geometrie)
    const byColor = new Map<string, { walls: THREE.BufferGeometry[]; roofs: THREE.BufferGeometry[]; sattel: THREE.BufferGeometry[]; roof: string }>();
    for (const b of h.haeuser ? [] : [...h.buildings, ...(h.stadt ?? [])]) {
      if (!b.pts) continue;
      const n = b.pts.length, mx = b.pts.reduce((q, p) => q + p[0], 0) / n, my = b.pts.reduce((q, p) => q + p[1], 0) / n;
      if (h.wahrzeichen?.some((w) => imWahrzeichen(w, mx, my))) continue; // dort steht das eigens gebaute Wahrzeichen
      const e = byColor.get(b.color) ?? { walls: [], roofs: [], sattel: [], roof: b.roof };
      const flach = h.umgebung?.flach.some(([x, y]) => imUmriss(b.pts!, x, y));
      const sattel = flach ? null : satteldach(b.pts, b.h);
      const walm = sattel || flach ? null : dorfWalm(b.pts), traufe = b.h - (walm ? 1 : 0.25);
      e.walls.push(wandGeometrie(b.pts, b.boden === undefined ? 1.3 : b.boden - 0.05, sattel ? sattel.traufe : traufe, !!sattel || !!walm || !istHalle(b.pts)));
      if (sattel) e.sattel.push(sattel.g); else if (walm) e.sattel.push(...walm.map((g) => g.translate(0, traufe, 0))); else e.roofs.push(extrude(b.pts, b.h - 0.25, b.h));
      byColor.set(b.color, e);
    }
    for (const [color, e] of byColor) {
      const w = new THREE.Mesh(mergeGeometries(e.walls), wandMaterial(color, h.putz === 'stuelp' ? 'stuelp' : h.putz ? 'putz' : false));
      w.castShadow = w.receiveShadow = true;
      this.group.add(w);
      for (const gs of [e.roofs, e.sattel]) if (gs.length) {
        const r = new THREE.Mesh(mergeGeometries(gs), dachMaterial(e.roof));
        r.castShadow = true;
        this.group.add(r);
      }
      [...e.walls, ...e.roofs, ...e.sattel].forEach((g) => g.dispose());
    }
    // Seezeichen: rote Tonne (Zylinder), grüne Spitztonne (Kegel), Baken als Stange mit Toppzeichen
    for (const m of h.marks) {
      const g = buildSeezeichen(m.kind); g.name = 'seezeichen';
      g.position.set(m.x, 0, -m.y);
      if (!m.kind.startsWith('bake')) this.schwimmer(g, 0, 0.12, 2.4, 0.06);
      this.group.add(g);
    }
  }

  private hafen: Harbor | null = null;
  /** Landestypische Häuser. Gemessene Formen kommen nach; lassen sie sich nicht laden, stehen dort Häuser aus den Umrissen der Karte */
  private buildHaeuser(h: Harbor, stil: NonNullable<Harbor['haeuser']>) {
    const umrisse = () => haeuserAusUmriss(h, stil.land, stil.geschosse);
    if (!stil.gemessen) { this.group.add(umrisse()); return; }
    stil.gemessen().then((d) => haeuserGemessen(h, d), umrisse).then((g) => { if (this.hafen === h) { this.group.add(g); this.hebe(g, -this.tiefer); } else disposeGroup(g); });
  }

  /** Zielbereich als leuchtender Rahmen auf dem Wasser */
  setTask(t: Task) { this.setZone(t.zone ?? null); }

  setZone(z: { x: number; y: number; l: number; w: number; psi: number } | null) {
    if (this.zone) { disposeGroup(this.zone); this.group.remove(this.zone); this.zone = null; }
    if (!z) return;
    const g = new THREE.Group();
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(z.l, z.w), new THREE.MeshBasicMaterial({ color: '#3dff8b', transparent: true, opacity: 0.12, depthWrite: false }));
    fill.rotation.x = -Math.PI / 2;
    g.add(fill);
    const pts = [[-z.l / 2, -z.w / 2], [z.l / 2, -z.w / 2], [z.l / 2, z.w / 2], [-z.l / 2, z.w / 2], [-z.l / 2, -z.w / 2]]
      .map(([a, b]) => new THREE.Vector3(a, 0, -b));
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#3dff8b' })));
    g.position.set(z.x, 0.12, -z.y);
    g.rotation.y = z.psi;
    g.renderOrder = 3;
    this.zone = g;
    this.group.add(g);
  }

  animate(t: number) {
    if (!this.zone) return;
    const m = (this.zone.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial;
    m.opacity = 0.1 + 0.06 * Math.sin(t * 3);
  }
}

/** Kielwasser-Spur: die letzten Positionen als Linie auf dem Wasser */
export class Track {
  line: THREE.Line;
  private pts: THREE.Vector3[] = [];
  private last = new THREE.Vector3(1e9, 0, 0);
  constructor(max = 600) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(max * 3), 3));
    geo.setDrawRange(0, 0);
    this.line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45 }));
    this.line.frustumCulled = false;
    this.line.renderOrder = 3;
    (this.line as unknown as { max: number }).max = max;
  }
  reset() { this.pts = []; this.last.set(1e9, 0, 0); this.flush(); }
  add(x: number, y: number) {
    const p = new THREE.Vector3(x, 0.1, -y);
    if (p.distanceTo(this.last) < 0.4) return;
    this.last.copy(p);
    this.pts.push(p);
    const max = (this.line as unknown as { max: number }).max;
    if (this.pts.length > max) this.pts.shift();
    this.flush();
  }
  private flush() {
    const attr = this.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.pts.forEach((p, i) => attr.setXYZ(i, p.x, p.y, p.z));
    attr.needsUpdate = true;
    this.line.geometry.setDrawRange(0, this.pts.length);
  }
}
