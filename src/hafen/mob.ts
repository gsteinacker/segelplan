import * as THREE from 'three';
import type { ManeuverParams, ManeuverState } from '../physics/maneuver';

// Mensch über Bord: eine Person (Carla), die vom Heck ins Wasser fällt und dort treibt. Sie treibt
// mit dem Strom und etwas mit dem Wind – deutlich langsamer als ein Boot, das ohne Fahrt quer
// zum Wind vertreibt. Dazu der Rettungsring mit Boje (Danboje), den man ihr zuwirft.

export const MOB_NAME = 'Carla';
const MOB_COLOR = '#3dff8b';
/** Windabdrift der Person im Wasser (Anteil der Windgeschwindigkeit) */
const WIND_DRIFT = 0.02;
/** so weit fliegt ein Rettungsring (m) */
export const RING_RANGE = 25;

export interface MobState {
  /** im Wasser (sonst noch an Bord, am Heck) */
  inWater: boolean;
  x: number; y: number;
  /** Sekunden seit dem Sturz */
  since: number;
  /** Rettungsring geworfen: bei der Person (true) oder zu kurz (Lage des Rings) */
  ring: null | { x: number; y: number; reached: boolean };
}

/** Punkt (Welt) im Bootssystem: x längs (+ = Bug), y quer (+ = Backbord) */
function toBoat(s: ManeuverState, x: number, y: number): [number, number] {
  const c = Math.cos(s.psi), n = Math.sin(s.psi), dx = x - s.x, dy = y - s.y;
  return [dx * c + dy * n, -dx * n + dy * c];
}

export class ManOverboard {
  st: MobState = { inWater: false, x: 0, y: 0, since: 0, ring: null };

  constructor(private p: () => ManeuverParams, private halfBeamAt: (x: number) => number) {}

  reset() { this.st = { inWater: false, x: 0, y: 0, since: 0, ring: null }; }

  /** Sturz an der Seite side (+1 = Backbord), auf Höhe des Cockpits */
  fall(s: ManeuverState, side: 1 | -1) {
    const L = this.p().loa, bx = -0.22 * L, by = side * (this.halfBeamAt(bx) + 0.6);
    const c = Math.cos(s.psi), n = Math.sin(s.psi);
    this.st = { inWater: true, x: s.x + bx * c - by * n, y: s.y + bx * n + by * c, since: 0, ring: null };
  }

  /** Rettungsring aus dem Cockpit werfen: landet bei der Person, wenn sie in Reichweite ist */
  throwRing(s: ManeuverState): 'ok' | 'short' | null {
    if (!this.st.inWater || this.st.ring) return null;
    const L = this.p().loa, c = Math.cos(s.psi), n = Math.sin(s.psi);
    const cx = s.x - (L / 2 - 1.5) * c, cy = s.y - (L / 2 - 1.5) * n;
    const dx = this.st.x - cx, dy = this.st.y - cy, d = Math.hypot(dx, dy);
    if (d <= RING_RANGE) { this.st.ring = { x: this.st.x + 0.7, y: this.st.y, reached: true }; return 'ok'; }
    this.st.ring = { x: cx + (dx / d) * RING_RANGE, y: cy + (dy / d) * RING_RANGE, reached: false };
    return 'short';
  }

  update(dt: number, wind: { speed: number; from: number }, current: [number, number]) {
    const m = this.st;
    if (!m.inWater) return;
    m.since += dt;
    const vx = current[0] - WIND_DRIFT * wind.speed * Math.cos(wind.from);
    const vy = current[1] - WIND_DRIFT * wind.speed * Math.sin(wind.from);
    m.x += vx * dt; m.y += vy * dt;
    if (m.ring) {
      m.ring.x += vx * dt; m.ring.y += vy * dt;
      if (m.ring.reached) { m.ring.x = m.x + 0.7; m.ring.y = m.y; }
    }
  }

  /** Lage der Person zum Boot: längs (bx), Abstand zur Bordwand (gap, < 0 = unter dem Rumpf), Seite */
  rel(s: ManeuverState) {
    const [bx, by] = toBoat(s, this.st.x, this.st.y);
    const L = this.p().loa;
    const inLen = Math.abs(bx) <= L / 2;
    const hb = inLen ? this.halfBeamAt(bx) : 0;
    const gap = inLen ? Math.abs(by) - hb : Math.hypot(Math.abs(bx) - L / 2, Math.max(0, Math.abs(by) - 0.3));
    return { bx, by, gap, side: (by >= 0 ? 1 : -1) as 1 | -1, dist: Math.hypot(this.st.x - s.x, this.st.y - s.y) };
  }

  /** Abstand zur Schraube (m) */
  propDist(s: ManeuverState) {
    const [bx, by] = toBoat(s, this.st.x, this.st.y);
    return Math.hypot(bx - this.p().propX, by);
  }
}

/** 3D: Carla am Heck bzw. im Wasser, Rettungsring mit Danboje, ein Kreis auf dem Wasser als Markierung */
export class MobView {
  group = new THREE.Group();
  private person = new THREE.Group();
  private ring = new THREE.Group();
  private marker: THREE.Mesh;
  /** Übungsboje (freie Fahrt): ein Fender mit Fähnchen statt einer Person */
  private buoy = new THREE.Group();

  constructor() {
    const mat = (color: string, r = 0.6) => new THREE.MeshStandardMaterial({ color, roughness: r });
    const vest = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.55, 4, 10), mat(MOB_COLOR));
    vest.position.y = 0.6;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), mat('#e0b48c', 0.7));
    head.position.y = 1.18;
    const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.4, 4, 8), mat('#1f2a3a', 0.8));
    legs.position.y = 0.25;
    // Arm, der im Wasser winkt
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.4, 4, 8), mat(MOB_COLOR));
    arm.position.set(0, 1.25, 0.22);
    arm.name = 'arm';
    this.person.add(vest, head, legs, arm);
    this.person.traverse((o) => { (o as THREE.Mesh).castShadow = true; });

    const torus = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.08, 8, 24), mat('#ff6a1a', 0.5));
    torus.rotation.x = Math.PI / 2;
    torus.position.y = 0.04;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 6), mat('#e8e8e8'));
    pole.position.set(0.45, 1.1, 0);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.3), new THREE.MeshStandardMaterial({ color: '#ff8a00', side: THREE.DoubleSide }));
    flag.position.set(0.68, 2.0, 0);
    this.ring.add(torus, pole, flag);
    this.ring.traverse((o) => { (o as THREE.Mesh).castShadow = true; });

    this.marker = new THREE.Mesh(new THREE.RingGeometry(1.6, 1.9, 40), new THREE.MeshBasicMaterial({ color: '#ff8a00', transparent: true, opacity: 0.6, depthWrite: false }));
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.position.y = 0.05;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), mat('#ff6a1a', 0.45));
    ball.position.y = 0.1;
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 6), mat('#e8e8e8'));
    stick.position.y = 0.75;
    const pennant = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.22), new THREE.MeshStandardMaterial({ color: '#ffd23f', side: THREE.DoubleSide }));
    pennant.position.set(0.18, 1.22, 0);
    this.buoy.add(ball, stick, pennant);
    this.buoy.traverse((o) => { (o as THREE.Mesh).castShadow = true; });
    this.group.add(this.ring, this.marker, this.buoy);
    this.group.visible = false;
  }

  /** active: Lektion mit MOB; boatGroup: Carla steht vor dem Sturz am Heck */
  update(m: MobState | null, active: boolean, kind: 'person' | 'buoy', boatGroup: THREE.Object3D, aboard: { x: number; y: number; z: number }, t: number) {
    this.group.visible = active;
    if (!active || !m) { this.person.removeFromParent(); return; }
    this.buoy.visible = kind === 'buoy' && m.inWater;
    if (kind === 'buoy') {
      this.person.removeFromParent();
      this.buoy.position.set(m.x, 0.03 * Math.sin(t * 1.7), -m.y);
      this.buoy.rotation.z = 0.08 * Math.sin(t * 1.3);
      this.marker.visible = m.inWater;
      this.marker.position.set(m.x, 0.05, -m.y);
      const k = 1 + 0.15 * Math.sin(t * 3);
      this.marker.scale.set(k, k, k);
      this.ring.visible = !!m.ring;
      if (m.ring) this.ring.position.set(m.ring.x, 0, -m.ring.y);
      return;
    }
    const arm = this.person.getObjectByName('arm')!;
    if (!m.inWater) {
      if (this.person.parent !== boatGroup) boatGroup.add(this.person);
      this.person.position.set(aboard.x, aboard.z, -aboard.y);
      this.person.rotation.set(0, 0, 0);
      arm.visible = false;
      this.ring.visible = false; this.marker.visible = false;
      return;
    }
    if (this.person.parent !== this.group) this.group.add(this.person);
    // im Wasser: nur Kopf und Schultern schauen heraus, leichtes Auf und Ab, ein Arm winkt
    this.person.position.set(m.x, -0.85 + 0.05 * Math.sin(t * 1.7), -m.y);
    arm.visible = true;
    arm.rotation.x = 0.5 * Math.sin(t * 4);
    this.marker.visible = true;
    this.marker.position.set(m.x, 0.05, -m.y);
    const k = 1 + 0.15 * Math.sin(t * 3);
    this.marker.scale.set(k, k, k);
    this.ring.visible = !!m.ring;
    if (m.ring) this.ring.position.set(m.ring.x, 0, -m.ring.y);
  }
}
