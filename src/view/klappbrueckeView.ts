import * as THREE from 'three';
import type { Klappbruecke } from '../hafen/klappbruecke';

// Niederländische Klappbrücke mit Portal, Waagebalken und Gegengewicht (ADR 0033), vereinfacht. Höhen gelten für den Wasserstand des Hafens.

const ROT = new THREE.Color('#ff3b30'), GRUEN = new THREE.Color('#34ff7a'), AUS = new THREE.Color('#15181c');

export class KlappbrueckeView {
  readonly group = new THREE.Group();
  private klappe = new THREE.Group();
  private balken = new THREE.Group();
  private rot = new THREE.MeshBasicMaterial();
  private gruen = new THREE.MeshBasicMaterial();
  constructor(private k: Klappbruecke) {
    const { x, y, psi, weite, bahn, hoch } = k.b, H = 5.2, L = weite + 0.8;
    const weiss = new THREE.MeshStandardMaterial({ color: '#eef0ee', roughness: 0.6 }), decke = new THREE.MeshStandardMaterial({ color: '#5a5148', roughness: 0.9 }), stein = new THREE.MeshStandardMaterial({ color: '#8d5a45', roughness: 0.9 });
    const kasten = (l: number, h: number, b: number, m: THREE.Material, px: number, py: number, pz: number, wo: THREE.Object3D) => {
      const q = new THREE.Mesh(new THREE.BoxGeometry(l, h, b), m); q.position.set(px, py, pz); q.castShadow = q.receiveShadow = true; wo.add(q); return q;
    };
    // örtlich: x quer über das Wasser ab dem Drehpunkt, z längs der Fahrtrichtung der Boote
    this.klappe.position.y = this.balken.position.y = 0;
    kasten(L, 0.25, bahn, decke, L / 2, 0, 0, this.klappe);
    for (const s of [-1, 1]) { kasten(L, 0.08, 0.08, weiss, L / 2, 1.05, s * bahn / 2, this.klappe); for (let i = 0; i <= 4; i++) kasten(0.06, 1, 0.06, weiss, (L * i) / 4, 0.6, s * bahn / 2, this.klappe); }
    this.klappe.position.y = hoch + 0.12;
    for (const s of [-1, 1]) {
      kasten(0.35, H, 0.35, weiss, -0.6, hoch + H / 2, s * (bahn / 2 + 0.3), this.group);
      kasten(L * 1.25, 0.28, 0.25, weiss, L * 0.225, 0, s * (bahn / 2 - 0.2), this.balken);
    }
    kasten(0.4, 0.4, bahn + 1, weiss, -0.6, hoch + H, 0, this.group);
    kasten(1.2, 0.7, bahn - 0.4, weiss, -L * 0.4, 0, 0, this.balken);
    this.balken.position.set(-0.6, hoch + H + 0.3, 0);
    // Widerlager an beiden Ufern
    for (const px of [-1.3, L + 0.6]) kasten(1.9, hoch + 3, bahn + 1.2, stein, px, (hoch - 3) / 2, 0, this.group);
    const seite = ((k.b.gesamt ?? weite) - weite) / 2;
    if (seite > 0.5) for (const px of [-0.4 - seite / 2, L + seite / 2 - 0.4]) kasten(seite, 0.45, bahn, decke, px, hoch + 0.1, 0, this.group);
    // Lichter zu beiden Seiten der Durchfahrt, für jede Fahrtrichtung eigene (Binnenvaartpolitiereglement Art. 6.26: Rot oben, Grün darunter);
    // der Kasten verdeckt sie nach hinten
    const lampe = new THREE.SphereGeometry(0.16, 12, 8), kiste = new THREE.MeshStandardMaterial({ color: '#17191b', roughness: 0.8 });
    for (const s of [-1, 1]) for (const px of [-0.6, L + 0.6]) {
      const z = s * (bahn / 2 + 0.75);
      kasten(0.55, 1.15, 0.3, kiste, px, hoch + 2.25, z, this.group);
      if (px > 0) kasten(0.12, 2.6, 0.12, weiss, px, hoch + 1.3, s * (bahn / 2 + 0.52), this.group);
      for (const [m, h] of [[this.rot, 0.27], [this.gruen, -0.27]] as const) { const q = new THREE.Mesh(lampe, m); q.position.set(px, hoch + 2.25 + h, z + s * 0.15); this.group.add(q); }
    }
    this.group.add(this.klappe, this.balken);
    // Drehpunkt am Ufer an Backbord der Fahrtrichtung
    this.group.position.set(x - Math.sin(psi) * (weite / 2 + 0.4), 0, -(y + Math.cos(psi) * (weite / 2 + 0.4)));
    this.group.rotation.y = psi - Math.PI / 2;
    this.update();
  }
  update() {
    const a = this.k.auf * this.k.auf * (3 - 2 * this.k.auf) * 1.4, s = this.k.signal();
    this.klappe.rotation.z = this.balken.rotation.z = a;
    this.rot.color.copy(s === 'gruen' ? AUS : ROT); this.gruen.color.copy(s === 'rot' ? AUS : GRUEN);
  }
}
