import * as THREE from 'three';
import type { BoatPreset } from '../model/types';
import { deckHeight } from '../model/rig';
import type { ManeuverState } from '../physics/maneuver';
import type { Mooring } from '../hafen/crew';
import { disposeGroup } from './rigView';

// Leinen (durchhängend, Farbe nach Last) und Crew-Figuren.

const SEG = 16;
const C_SLACK = new THREE.Color('#e8e4d8');
const C_LOAD = new THREE.Color('#ff9a3c');
const C_HIGH = new THREE.Color('#ff2b2b');

export class MooringView {
  group = new THREE.Group();
  private lines = new Map<string, THREE.Mesh>();
  private crew: THREE.Group[] = [];

  constructor(private boatGroup: () => THREE.Object3D) {}

  private figure(color: string): THREE.Group {
    const g = new THREE.Group();
    const vest = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.55, 4, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
    vest.position.y = 0.6;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshStandardMaterial({ color: '#e0b48c', roughness: 0.7 }));
    head.position.y = 1.18;
    const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.4, 4, 8), new THREE.MeshStandardMaterial({ color: '#1f2a3a', roughness: 0.8 }));
    legs.position.y = 0.25;
    // Arm mit Bierflasche (fürs Anlegebier, sonst versteckt): Drehpunkt an der Schulter
    const arm = new THREE.Group();
    arm.position.set(0, 0.95, 0.25); // rechte Schulter; die Figur blickt nach +x
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.38, 4, 8), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
    sleeve.position.y = -0.22;
    const bottle = new THREE.Group();
    const glass = new THREE.MeshStandardMaterial({ color: '#5a3410', roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.92 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 10), glass);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.03, 0.08, 8), glass);
    neck.position.y = 0.12;
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.06, 10), new THREE.MeshStandardMaterial({ color: '#e9dcb0', roughness: 0.8 }));
    bottle.add(body, neck, label);
    bottle.position.set(0.02, -0.46, 0);
    bottle.scale.setScalar(1.5);
    arm.add(sleeve, bottle);
    arm.visible = false;
    g.add(vest, head, legs, arm);
    g.userData.arm = arm;
    g.traverse((o) => { (o as THREE.Mesh).castShadow = true; });
    return g;
  }

  /** Klampen an Deck (Bug, Mitte, Heck je Seite) – hängen am Boot */
  private cleats = new THREE.Group();

  rebuild(m: Mooring, boat?: BoatPreset) {
    disposeGroup(this.group);
    this.group.clear();
    this.lines.clear();
    for (const c of this.crew) c.removeFromParent();
    this.crew = m.crew.map((c) => this.figure(c.color));
    for (const f of this.crew) this.group.add(f);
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
  /** Beginn des Zuprostens (s), sobald alle im Cockpit sitzen */
  private cheersAt: number | null = null;

  update(m: Mooring, boat: BoatPreset, s: ManeuverState, landZ: (x: number, y: number) => number) {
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
      const p1 = new THREE.Vector3(att.ax, l.anchor.z, -att.ay);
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
    m.crew.forEach((cm, i) => {
      const f = this.crew[i];
      if (!f) return;
      if (cm.aboard) {
        const parent = this.boatGroup();
        if (f.parent !== parent) parent.add(f);
        const hb = m.halfBeamAt(cm.x);
        // beim Anlegebier rücken alle im Cockpit zusammen, sonst stehen sie an der Bordwand
        const off = this.cheers && !cm.job ? Math.min(hb - 0.35, 0.6) : hb - 0.35;
        f.position.set(cm.x, deckAt(cm.x), -cm.side * Math.max(0.2, off));
        f.rotation.set(0, 0, 0);
      } else {
        if (f.parent !== this.group) this.group.add(f);
        f.position.set(cm.wx, landZ(cm.wx, cm.wy), -cm.wy);
      }
      // Anlegebier: erst wenn alle im Cockpit sind – einmal anstoßen, ein Schluck, dann Flasche aufrecht in der Hand
      const arm = f.userData.arm as THREE.Group;
      const bottle = arm.children[1] as THREE.Group;
      arm.visible = this.cheers && cm.aboard;
      if (arm.visible) {
        const t = this.cheersAt == null ? 0 : performance.now() / 1000 - this.cheersAt;
        const ease = (a: number, b: number) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
        const clink = ease(0, 0.8) * (1 - ease(1.4, 2.0));   // Arm nach vorn zur Mitte heben, anstoßen
        const drink = ease(2.0, 2.7) * (1 - ease(3.6, 4.3)); // Flasche zum Mund
        const armZ = 0.35 + 1.4 * clink + 2.0 * drink;      // 0 = Arm hängt, π/2 = waagerecht nach vorn
        arm.rotation.set(0, -0.35 * clink - 0.3 * drink, armZ);
        // Flasche gegen die Armdrehung aufrecht halten; nur beim Trinken kippt sie zum Mund (Boden nach oben)
        bottle.rotation.z = -armZ - 0.25 * clink + 1.9 * drink;
        f.rotation.y = (-Math.PI / 2) * cm.side;              // Blick zur Bootsmitte – man prostet sich zu
      }
    });
    if (!this.cheers) this.cheersAt = null;
    else if (this.cheersAt == null && m.inCockpit()) this.cheersAt = performance.now() / 1000;
  }
}
