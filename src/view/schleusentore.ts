import * as THREE from 'three';
import type { Haupt, Schleuse } from '../hafen/schleuse';

// Tore und Lichter einer Schleuse (ADR 0033). Höhen gelten bei Unterwasser; harborView schiebt die Gruppe mit dem Wasserstand.

const ROT = new THREE.Color('#ff3b30'), GRUEN = new THREE.Color('#34ff7a'), AUS = new THREE.Color('#15181c');

export class Schleusentore {
  readonly group = new THREE.Group();
  private fluegel: { h: Haupt; i: number; m: THREE.Mesh }[] = [];
  private lichter: { h: Haupt; innen: boolean; rot: THREE.MeshBasicMaterial; gruen: THREE.MeshBasicMaterial }[] = [];
  constructor(private s: Schleuse, private oben: number) {
    const holz = new THREE.MeshStandardMaterial({ color: '#3d5a4a', roughness: 0.8 }), mast = new THREE.MeshStandardMaterial({ color: '#d8dbde', roughness: 0.6 });
    const kasten = new THREE.MeshStandardMaterial({ color: '#15181c', roughness: 0.7 }), kugel = new THREE.SphereGeometry(0.17, 14, 10);
    for (const h of ['unten', 'oben'] as const) {
      for (const i of [0, 1]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(1, oben + 3.3, 1), holz);
        m.castShadow = m.receiveShadow = true;
        this.group.add(m); this.fluegel.push({ h, i, m });
      }
      const vorn = h === 'oben' ? 1 : -1;
      for (const innen of [false, true]) {
        // rechts der Fahrtrichtung: außen für den, der hineinwill, innen für den, der hinausfährt
        const aus = innen ? vorn : -vorn, [x, y] = s.welt(vorn * (s.k.l / 2 + (innen ? -2.5 : 3)), -aus * (s.k.w / 2 + 1.4));
        const g = new THREE.Group();
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3, 8), mast); p.position.y = oben + 1.5;
        const k = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.95, 0.5), kasten); k.position.y = oben + 3.1;
        const rot = new THREE.MeshBasicMaterial(), gruen = new THREE.MeshBasicMaterial();
        const a = new THREE.Mesh(kugel, rot), b = new THREE.Mesh(kugel, gruen);
        a.position.set(-0.14, oben + 3.34, 0); b.position.set(-0.14, oben + 2.88, 0);
        g.add(p, k, a, b);
        // Lichter zeigen dem entgegenkommenden Boot entgegen
        g.position.set(x, 0, -y); g.rotation.y = s.k.psi + (aus > 0 ? 0 : Math.PI);
        this.group.add(g); this.lichter.push({ h, innen, rot, gruen });
      }
    }
    this.update();
  }
  update() {
    for (const { h, i, m } of this.fluegel) {
      const [a, b, c] = this.s.fluegel(h)[i], dx = b[0] - a[0], dy = b[1] - a[1];
      m.scale.set(Math.hypot(dx, dy), 1, Math.hypot(c[0] - b[0], c[1] - b[1]));
      m.position.set((a[0] + c[0]) / 2, (this.oben - 0.25 - 3.3) / 2, -(a[1] + c[1]) / 2);
      m.rotation.y = Math.atan2(dy, dx);
    }
    for (const l of this.lichter) {
      const s = this.s.signal(l.h, l.innen);
      l.rot.color.copy(s === 'gruen' ? AUS : ROT); l.gruen.color.copy(s === 'rot' ? AUS : GRUEN);
    }
  }
}
