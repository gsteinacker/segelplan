import * as THREE from 'three';
import type { Becher, Essen } from './essen';
import type { BoatPreset } from '../model/types';
import { deckHeight } from '../model/rig';
import type { ManeuverState } from '../physics/maneuver';
import type { Mooring } from '../hafen/crew';
import type { ShorePoint } from '../hafen/harbor';
import { disposeGroup } from './rigView';
import { Figur, HALTUNG, type Aussehen } from './figur';

// Leinen (durchhängend, Farbe nach Last) und Crew-Figuren.

const SEG = 16;
const C_SLACK = new THREE.Color('#e8e4d8');
const C_LOAD = new THREE.Color('#ff9a3c');
const C_HIGH = new THREE.Color('#ff2b2b');

/** Bild einer Person: Figur, Leine in der Hand und was sich nur im Bild bewegt (Ort, Blick, Schritt) */
interface CrewBild { figur: Figur; leine: THREE.Mesh; ort: THREE.Vector3; blick: number; tempo: number; phase: number; /** 1 → 0: Schritt über die Bordwand */ sprung: number }
/** Reihenfolge wie CREW_NAMES in crew.ts: Anna, Ben, Carla */
export const AUSSEHEN: Omit<Aussehen, 'jacke'>[] = [{ haar: '#6b3f22', lang: true }, { haar: '#2c241d', muetze: '#22364f' }, { haar: '#c9a15c', lang: true, haut: '#e3b592' }];

export class MooringView {
  group = new THREE.Group();
  private lines = new Map<string, THREE.Mesh>();
  private crew: CrewBild[] = [];
  private zuletzt = 0;

  constructor(private boatGroup: () => THREE.Object3D) {}

  figuren() { return this.crew.map((c) => c.figur.group); }

  /** Klampen an Deck (Bug, Mitte, Heck je Seite) – hängen am Boot */
  private cleats = new THREE.Group();

  rebuild(m: Mooring, boat?: BoatPreset) {
    disposeGroup(this.group);
    this.group.clear();
    this.lines.clear();
    for (const c of this.crew) { c.figur.group.removeFromParent(); disposeGroup(c.figur.group); }
    this.crew = m.crew.map((c, i) => {
      const leine = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: C_SLACK.clone(), roughness: 0.7 }));
      leine.castShadow = true; leine.frustumCulled = false; leine.visible = false;
      this.group.add(leine);
      return { figur: new Figur({ jacke: c.color, ...AUSSEHEN[i % AUSSEHEN.length] }), leine, ort: new THREE.Vector3(), blick: 0, tempo: 0, phase: 0, sprung: 0 };
    });
    this.cleats.removeFromParent();
    disposeGroup(this.cleats);
    this.cleats = new THREE.Group();
    if (boat) {
      const L = boat.hull.loa;
      const geo = new THREE.BoxGeometry(0.26, 0.06, 0.07);
      const horn = new THREE.BoxGeometry(0.05, 0.07, 0.05);
      const mat = new THREE.MeshStandardMaterial({ color: '#c9ced4', metalness: 0.7, roughness: 0.35 });
      for (const kind of ['bug', 'mitte', 'heck'] as const) for (const side of [1, -1] as const) {
        const [x, y] = m.cleatAt(kind, side);
        const g = new THREE.Group();
        const bar = new THREE.Mesh(geo, mat); bar.position.y = 0.07;
        const h1 = new THREE.Mesh(horn, mat); h1.position.set(0.06, 0.03, 0);
        const h2 = new THREE.Mesh(horn, mat); h2.position.set(-0.06, 0.03, 0);
        g.add(bar, h1, h2);
        g.position.set(x, deckHeight(boat, L / 2 - x), -y);
        this.cleats.add(g);
      }
      this.boatGroup().add(this.cleats);
    }
    // Schärenhaken (ADR 0051): Keil im Felsspalt mit Ring, höchstens zwei gleichzeitig
    const stahl = new THREE.MeshStandardMaterial({ color: '#8d959c', metalness: 0.6, roughness: 0.45 });
    this.haken = [0, 1].map(() => {
      const g = new THREE.Group(), keil = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.28, 6), stahl), ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 5, 12), stahl);
      keil.rotation.z = 0.35; keil.position.y = 0.06; ring.position.set(0.05, 0.19, 0);
      g.add(keil, ring); g.visible = false; this.group.add(g); return g;
    });
    for (const id of Object.keys(m.lines)) {
      const line = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: C_SLACK.clone(), roughness: 0.7 }));
      line.castShadow = true;
      line.frustumCulled = false;
      line.visible = false;
      this.lines.set(id, line);
      this.group.add(line);
    }
  }

  /** Anlegebier: sobald alles fest ist, gibt es eins (gesetzt von außen, zurückgesetzt beim Neustart) */
  cheers = false;
  /** zum Bier gibt es Hot Dogs */
  hotdogs = false;
  speise: { form: Essen; becher: Becher; plop?: true } = { form: 'hotdog', becher: 'flasche' };
  /** s seit dem Anstoßen; 0, solange noch jemand unterwegs ist */
  get seitProst() { return this.cheersAt === null ? 0 : performance.now() / 1000 - this.cheersAt; }
  /** Beginn des Zuprostens (s), sobald alle im Cockpit sitzen */
  private cheersAt: number | null = null;
  /** Die Flaschen stoßen zusammen (einmal je Anlegebier) */
  beimProst: (() => void) | null = null;
  private geprostet = false;

  /** Höhe eines Festpunkts im Bild (Tide, Schleuse): Festes sinkt mit dem Wasser unter dem Boot, Schwimmendes liegt auf seinem Wasser */
  bildHoehe: (pt: ShorePoint) => number = (pt) => pt.z;
  /** Boden an Land (m) unter einer Stelle, null über Wasser: Leinen laufen darüber, nicht durch den Fels */
  bodenUnter: ((x: number, y: number) => number | null) | null = null;
  private haken: THREE.Group[] = [];
  update(m: Mooring, boat: BoatPreset, s: ManeuverState, landZ: (x: number, y: number) => number, sitzen = false) {
    const gesetzt = m.hakenImFels();
    this.haken.forEach((g, i) => { const h = gesetzt[i]; g.visible = !!h; if (h) g.position.set(h.x, landZ(h.x, h.y), -h.y); });
    const c = Math.cos(s.psi), n = Math.sin(s.psi);
    const L = boat.hull.loa;
    const deckAt = (bx: number) => deckHeight(boat, L / 2 - bx);
    for (const [id, line] of this.lines) {
      const l = m.lines[id as keyof typeof m.lines];
      const att = l.att;
      line.visible = !!(att && l.anchor) || !!l.wet;
      const mat = line.material as THREE.MeshStandardMaterial;
      if (l.wet && !att) {
        // treibt an der Oberfläche (eine sinkende Muring liegt etwas tiefer); in der Schraube rot
        const y = l.wet.sink !== undefined ? -0.25 : 0.03;
        const pts = l.wet.pts.map(([x, z]) => new THREE.Vector3(x, y, -z));
        const [cx, cy] = [pts[0].x, -pts[0].z];
        pts[0].y = deckAt(m.toBoat(cx, cy)[0]) + 0.12;
        line.geometry.dispose();
        line.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), SEG * 2, 0.035, 5, false);
        mat.color.copy(l.fouled ? C_HIGH : C_SLACK);
        continue;
      }
      if (!att || !l.anchor) continue;
      const ax = s.x + att.bx * c - att.by * n, ay = s.y + att.bx * n + att.by * c;
      const p0 = new THREE.Vector3(ax, deckAt(att.bx) + 0.12, -ay);
      const p1 = new THREE.Vector3(att.ax, l.anchor.kind === 'haken' ? landZ(att.ax, att.ay) + 0.2 : this.bildHoehe(l.anchor), -att.ay);
      const legs: [THREE.Vector3, THREE.Vector3][] = [[p0, p1]];
      if (att.b2) {
        const bx = s.x + att.b2[0] * c - att.b2[1] * n, by = s.y + att.b2[0] * n + att.b2[1] * c;
        legs.push([p1, new THREE.Vector3(bx, deckAt(att.b2[0]) + 0.12, -by)]);
      }
      const total = legs.reduce((a, [u, v]) => a + u.distanceTo(v), 0);
      const slack = Math.max(0, att.length - total) / legs.length;
      const pts: THREE.Vector3[] = [];
      for (const [u, v] of legs) {
        const dist = u.distanceTo(v);
        const sag = Math.min(2.5, Math.sqrt((3 * dist * slack) / 8));
        for (let i = pts.length ? 1 : 0; i <= SEG; i++) {
          const t = i / SEG;
          const w = new THREE.Vector3().lerpVectors(u, v, t);
          w.y = Math.max(l.anchor.z < 0 ? l.anchor.z : 0.02, w.y - 4 * sag * t * (1 - t));
          const unten = this.bodenUnter?.(w.x, -w.z); if (unten != null) w.y = Math.max(w.y, unten + 0.04);
          pts.push(w);
        }
      }
      // Leine als dünne Röhre (Linien wären in WebGL nur 1 Pixel breit); etwas dicker als echt, damit sichtbar
      line.geometry.dispose();
      line.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), SEG * 2 * legs.length, 0.035, 5, false);
      const T = att.tension;
      if (T < 300) mat.color.copy(C_SLACK);
      else if (T < 6000) mat.color.copy(C_SLACK).lerp(C_LOAD, (T - 300) / 5700);
      else mat.color.copy(C_LOAD).lerp(C_HIGH, Math.min(1, (T - 6000) / 14000));
    }
    this.bewegeCrew(m, boat, s, landZ, sitzen);
    if (!this.cheers) { this.cheersAt = null; this.geprostet = false; this.hotdogs = false; }
    else if (this.cheersAt == null && m.inCockpit()) this.cheersAt = performance.now() / 1000;
    else if (!this.geprostet && performance.now() / 1000 - this.cheersAt! > 0.8) { this.geprostet = true; this.beimProst?.(); }
  }

  /** Crew: Lage und Aufgabe kommen aus dem Modell (crew.ts), Haltung, Blick und Schritte rechnet das Bild dazu */
  private bewegeCrew(m: Mooring, boat: BoatPreset, s: ManeuverState, landZ: (x: number, y: number) => number, sitzen: boolean) {
    const jetzt = performance.now() / 1000, dt = Math.min(0.1, Math.max(0, jetzt - this.zuletzt));
    this.zuletzt = jetzt;
    const L = boat.hull.loa, parent = this.boatGroup();
    const deckAt = (bx: number) => deckHeight(boat, L / 2 - bx);
    const plicht = sitzen ? plichtMasse(boat) : null;
    m.crew.forEach((cm, i) => {
      const c = this.crew[i];
      if (!c) return;
      c.figur.group.visible = !cm.fort;
      const f = c.figur, g = f.group, job = cm.job, t = jetzt + 1.7 * i;
      const l = job && 'line' in job ? m.lines[job.line] : null;
      const h = m.home(i), daheim = cm.aboard && !job && cm.side === h.side && Math.abs(cm.x - h.x) < 0.05;
      const sitzt = !!plicht && daheim && -cm.x > plicht.vorn && -cm.x < plicht.hinten;
      // Zielort: an Deck an der Bordwand, in der Plicht auf der Bank, an Land einen Schritt hinter dem Poller
      const ziel = new THREE.Vector3();
      let boot = s.psi; // Blickrichtung zu Hause (Welt)
      if (cm.aboard) {
        const x = Math.max(-L / 2 + 0.8, Math.min(L / 2 - 1.1, cm.x)), quer = m.halfBeamAt(x) - 0.35; // vor Bug- und Heckkorb bleiben
        if (sitzt) ziel.set(cm.x, deckAt(cm.x) - 0.45, -cm.side * plicht!.bank);
        else ziel.set(x, deckAt(x), -cm.side * Math.max(0.2, this.cheers && !job ? Math.min(quer, 0.6) : quer));
      } else {
        const [bx, by] = m.toBoat(cm.wx, cm.wy), seite = Math.abs(bx) < L / 2 + 0.3;
        const [ax, ay] = seite ? [0, Math.sign(by)] : [Math.sign(bx), 0], co = Math.cos(s.psi), si = Math.sin(s.psi);
        ziel.set(cm.wx + 0.4 * (ax * co - ay * si), landZ(cm.wx, cm.wy), -(cm.wy + 0.4 * (ax * si + ay * co)));
        boot = Math.atan2(s.y - cm.wy, s.x - cm.wx);
      }
      // Wechsel zwischen Boot und Land: am alten Ort bleiben und den Schritt hinüber zeigen
      const eltern = cm.aboard ? parent : this.group;
      if (g.parent !== eltern) {
        const war = !!g.parent;
        if (war) {
          g.parent!.updateWorldMatrix(true, false); eltern.updateWorldMatrix(true, false);
          c.ort.applyMatrix4(g.parent!.matrixWorld); eltern.worldToLocal(c.ort);
          c.sprung = 1;
        } else c.ort.copy(ziel);
        eltern.add(g);
      }
      // dem Ziel folgen, höchstens mit Laufschritt; bei einem Neustart springen
      const vor = c.ort.clone(), weg = Math.hypot(ziel.x - vor.x, ziel.z - vor.z);
      if (weg > 6) { c.ort.copy(ziel); vor.copy(ziel); } else {
        const k = weg > 1e-6 ? Math.min(1, (3 * dt) / weg) : 1;
        c.ort.x += (ziel.x - c.ort.x) * k; c.ort.z += (ziel.z - c.ort.z) * k;
        c.ort.y += (ziel.y - c.ort.y) * (weg > 0.05 ? k : 1 - Math.exp(-dt * 10));
      }
      const dx = c.ort.x - vor.x, dz = c.ort.z - vor.z, schritt = Math.hypot(dx, dz);
      const v = dt > 0 ? schritt / dt : 0;
      c.tempo += (v - c.tempo) * (1 - Math.exp(-dt * 12));
      if (c.sprung > 0) c.sprung = Math.max(0, c.sprung - dt / 0.5);
      // quer über das Vordeck geht es über den Aufbau: Dort nicht durch die Kajüte laufen
      const ueber = cm.aboard && !sitzt && -c.ort.x < 0.125 * L && -c.ort.x > -0.2 * L ? 0.42 * Math.max(0, 1 - (Math.abs(c.ort.z) / (0.32 * boat.hull.beam)) ** 4) : 0;
      g.position.set(c.ort.x, c.ort.y + ueber + 0.25 * Math.sin(Math.PI * c.sprung), c.ort.z);
      // Blick: in Gehrichtung, bei der Arbeit zum Festpunkt oder zur Klampe, sonst nach vorn (sitzend zur Bootsmitte)
      const eigen = cm.aboard ? s.psi : 0, geht = c.tempo > 0.35 && !sitzt;
      const phase = job?.phase, anker = job && 'anchor' in job ? job.anchor : null;
      let blick = boot;
      if (geht) blick = Math.atan2(-dz, dx) + eigen;
      else if (sitzt || (this.cheers && cm.aboard && !job)) blick = s.psi - (cm.side * Math.PI) / 2;
      else if (job && cm.aboard) blick = anker && phase !== 'gehen' ? Math.atan2(anker.y - m.toWorld(cm.x, 0)[1], anker.x - m.toWorld(cm.x, 0)[0]) : s.psi + (cm.side * Math.PI) / 2;
      const dreh = Math.atan2(Math.sin(blick - eigen - c.blick), Math.cos(blick - eigen - c.blick));
      c.blick += dreh * (1 - Math.exp(-dt * 9));
      g.rotation.set(0, c.blick, 0);

      const helfer = job?.kind === 'belegen' && l ? m.crew.some((o) => o.job?.kind === 'fest' && o.job.line === job.line && o.job.phase === 'werfen') : false;
      const boje = job?.kind === 'fest' && ((phase === 'lasso' && (anker?.kind === 'boje' || anker?.kind === 'buegel')) || (phase === 'warten' && cm.status.includes('Bootshaken')));
      const mitLeine = !!l && ((job!.kind === 'fest' && phase !== 'belegen' && !boje) || (job!.kind === 'belegen' && phase === 'gehen'));
      const prost = this.cheers && cm.aboard && !job && !geht;
      f.zubehoer({ flasche: prost, hotdog: (prost && this.hotdogs) || (job?.kind === 'kiosk' && phase === 'einholen'), essen: this.speise.form, becher: prost && this.hotdogs ? this.speise.becher : 'flasche', haken: boje, bund: mitLeine && !(phase === 'werfen' && job!.t > 1.2) && !(phase === 'lasso' && job!.t > 2.2) });
      if (geht) {
        c.phase += (schritt * 2 * Math.PI) / (1.15 + 0.35 * Math.min(1, c.tempo / 2.5));
        f.bewege(HALTUNG.gehen(c.phase, Math.max(0, Math.min(1, (c.tempo - 1.7) / 0.8))), dt, 16);
      } else if (prost) f.bewege(f.prost(this.cheersAt == null ? 0 : jetzt - this.cheersAt, sitzt, this.hotdogs), dt);
      else if (boje) f.bewege(phase === 'lasso' ? HALTUNG.haken(t) : HALTUNG.bereit(t), dt);
      else if (phase === 'steigen') f.bewege(HALTUNG.steigen(job!.t), dt, 12);
      else if (phase === 'werfen') f.bewege(HALTUNG.werfen(job!.t), dt, 20);
      else if (phase === 'lasso') f.bewege(HALTUNG.lasso(job!.t), dt, 20);
      else if ((phase === 'einholen' && job!.kind !== 'kiosk') || (phase === 'loesen' && (l?.def.id === 'anker' || l?.def.id === 'heckanker'))) f.bewege(HALTUNG.holen(t), dt, 14);
      else if (phase === 'belegen' || phase === 'loesen') f.bewege(HALTUNG.belegen(t), dt, 12);
      else if (job?.kind === 'belegen' && phase === 'warten') f.bewege(HALTUNG.fangen(t), dt);
      else if (mitLeine) f.bewege(HALTUNG.bereit(t), dt);
      else f.bewege(sitzt ? HALTUNG.sitzen(t) : HALTUNG.stehen(t), dt, 6);

      // Leine zwischen Klampe und Hand: beim Tragen und Belegen an Land, beim Werfen als Bogen durch die Luft
      const leine = c.leine;
      leine.visible = false;
      if (!l || l.att || !job) return;
      const [kx, ky] = m.cleatAt(l.def.cleat, l.side), [wx, wy] = m.toWorld(kx, ky);
      const a = new THREE.Vector3(wx, deckAt(kx) + 0.12, -wy);
      let e: THREE.Vector3 | null = null, hang = 0;
      const wurf = phase === 'werfen' ? (job.t - 1.2) / 0.6 : phase === 'lasso' && !boje ? (job.t - 2.2) / 0.6 : -1;
      if (!cm.aboard && ((job.kind === 'fest' && (phase === 'anLand' || phase === 'belegen')) || (job.kind === 'belegen' && !helfer && phase !== 'anLand' && phase !== 'warten'))) {
        g.updateWorldMatrix(true, true); e = f.handR.getWorldPosition(new THREE.Vector3());
        hang = 0.08 * a.distanceTo(e);
      } else if (wurf > 0 && anker) {
        g.updateWorldMatrix(true, true); a.copy(f.handL.getWorldPosition(new THREE.Vector3()));
        const w = Math.min(1, wurf), fern = new THREE.Vector3(anker.x, phase === 'lasso' ? anker.z : anker.z + 0.9, -anker.y);
        e = a.clone().lerp(fern, w); e.y += 1.2 * 4 * w * (1 - w); hang = -0.35 * w * (1 - 0.6 * w);
      }
      if (!e) return;
      const pts = Array.from({ length: 9 }, (_, n) => { const q = n / 8, p = a.clone().lerp(e!, q); p.y = Math.max(0.03, p.y - 4 * hang * q * (1 - q)); return p; });
      leine.geometry.dispose();
      leine.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.028, 5, false);
      leine.visible = true;
    });
  }
}

/** Plicht des schönen Boots (schoenesBoot.ts): Länge hinter der Bootsmitte und Abstand der Bankmitte; null ohne Plicht */
function plichtMasse(b: BoatPreset): { vorn: number; hinten: number; bank: number } | null {
  if (b.motor) return null;
  const pw = 0.29 * b.hull.beam;
  return { vorn: 0.14 * b.hull.loa, hinten: 0.3 * b.hull.loa, bank: pw - 0.2 };
}
