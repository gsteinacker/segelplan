import * as THREE from 'three';
import type { BoatPreset, SailRole } from '../model/types';
import { buildRig, DEFAULT_TRIMS } from '../model/rig';
import { buildHydro } from '../physics/hydro';
import { buildHull } from './hull';
import { RigView, disposeGroup } from './rigView';
import type { Harbor, Task } from '../hafen/harbor';

// Darstellung des Hafens. Weltkoordinaten der Simulation (x Ost, y Nord) → Three.js (X, −Z).

const ALL_SAILS: SailRole[] = ['main', 'jib', 'jib2', 'mizzen', 'foresail'];

/** Boot im Hafen: Rumpf, Masten und Wanten, Segel geborgen */
export function buildMooredBoat(b: BoatPreset): THREE.Group {
  const g = new THREE.Group();
  const hm = buildHydro(b);
  g.add(buildHull(b, hm));
  const clone: BoatPreset = { ...b, rig: { ...b.rig, hidden: ALL_SAILS } };
  const rig = buildRig(clone, DEFAULT_TRIMS);
  const rv = new RigView();
  rv.buildStatic(clone, rig);
  g.add(rv.group);
  // Großsegel aufgetucht auf dem Baum (Persenning)
  const cover = new THREE.MeshStandardMaterial({ color: b.hull.keel === 'langkiel' ? '#2d4a7a' : '#1f3550', roughness: 0.85 });
  const addBoom = (mastA: number, len: number, height: number) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, Math.max(0.3, len - 0.3), 4, 10), cover);
    m.rotation.z = Math.PI / 2;
    m.position.set(b.hull.loa / 2 - mastA - len / 2, height, 0);
    m.castShadow = true;
    g.add(m);
  };
  const deck = b.hull.freeboard;
  addBoom(b.rig.mastFromBow, b.rig.E * 0.95, deck + b.rig.boomHeight + 0.1);
  if (b.rig.mizzen && ['ketsch', 'yawl', 'schoner'].includes(b.rig.rigType)) {
    addBoom(b.rig.mizzen.mastFromBow, b.rig.mizzen.E * 0.95, deck + b.rig.boomHeight + 0.1);
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return g;
}

export function placeBoat(g: THREE.Object3D, x: number, y: number, psi: number) {
  g.position.set(x, 0, -y);
  g.rotation.set(0, psi, 0);
}

export class HarborView {
  group = new THREE.Group();
  private zone: THREE.Group | null = null;

  build(h: Harbor) {
    disposeGroup(this.group);
    this.group.clear();
    const stone = new THREE.MeshStandardMaterial({ color: '#8d8a82', roughness: 0.92 });
    const stoneTop = new THREE.MeshStandardMaterial({ color: '#a7a399', roughness: 0.85 });
    const wood = new THREE.MeshStandardMaterial({ color: '#8a6a45', roughness: 0.8 });
    const pileMat = new THREE.MeshStandardMaterial({ color: '#5a4630', roughness: 0.9 });
    const fender = new THREE.MeshStandardMaterial({ color: '#20242a', roughness: 0.6 });

    for (const b of h.blocks) {
      const w = b.x1 - b.x0, d = b.y1 - b.y0;
      if (b.kind === 'kai') {
        const top = 1.3, bottom = -3;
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
        floats.position.set(b.x0 + w / 2, 0.08, -(b.y0 + d / 2));
        this.group.add(floats);
        // Planken
        const lines: number[] = [];
        for (let y = b.y0; y < b.y1; y += 0.25) lines.push(b.x0, 0.515, -y, b.x1, 0.515, -y);
        const lg = new THREE.BufferGeometry();
        lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
        this.group.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#5e4a33', transparent: true, opacity: 0.5 })));
      }
    }
    // Fenderleiste an der Kaikante (schwarzer Gummi)
    {
      const kai = h.blocks[0];
      const m = new THREE.Mesh(new THREE.BoxGeometry(kai.x1 - kai.x0, 0.3, 0.15), fender);
      m.position.set((kai.x0 + kai.x1) / 2, 0.7, -kai.y0 + 0.08);
      this.group.add(m);
    }
    // Poller auf dem Kai
    const bollardMat = new THREE.MeshStandardMaterial({ color: '#2a2d33', metalness: 0.4, roughness: 0.5 });
    for (let x = -60; x <= 60; x += 6) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.45, 12), bollardMat);
      p.position.set(x, 1.55, -(h.blocks[0].y0 + 0.6));
      this.group.add(p);
    }
    // Gebäude: Wände und flaches Satteldach
    for (const b of h.buildings) {
      const w = b.x1 - b.x0, d = b.y1 - b.y0, top = 1.36;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, b.h, d), new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.9 }));
      wall.position.set(b.x0 + w / 2, top + b.h / 2, -(b.y0 + d / 2));
      wall.castShadow = true; wall.receiveShadow = true;
      this.group.add(wall);
      const roofH = Math.min(3, d * 0.3);
      const shape = new THREE.Shape([new THREE.Vector2(-d / 2 - 0.3, 0), new THREE.Vector2(d / 2 + 0.3, 0), new THREE.Vector2(0, roofH)]);
      const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: w + 0.4, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: b.roof, roughness: 0.7 }));
      roof.rotation.y = Math.PI / 2;
      roof.position.set(b.x0 - 0.2, top + b.h, -(b.y0 + d / 2));
      roof.castShadow = true;
      this.group.add(roof);
      // Fensterreihe
      const win = new THREE.MeshStandardMaterial({ color: '#2b3a48', roughness: 0.3, metalness: 0.4 });
      for (let x = b.x0 + 2; x < b.x1 - 1.5; x += 3.2) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 0.05), win);
        m.position.set(x + 0.7, top + Math.min(b.h - 1.5, 2.2), -b.y0 + 0.03);
        this.group.add(m);
      }
    }
    // Dalben
    for (const p of h.piles) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 7, 12), pileMat);
      m.position.set(p.x, 0.5, -p.y);
      m.castShadow = true;
      this.group.add(m);
    }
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
      this.group.add(g);
    }
    // Nachbarboote
    for (const n of h.neighbors) {
      const g = buildMooredBoat(n.boat);
      placeBoat(g, n.x, n.y, n.psi);
      this.group.add(g);
    }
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
