import * as THREE from 'three';
import type { Water } from './scene';

// Handlampe bei Nacht: ein Lichtkegel vom Vorschiff dorthin, wo der Zeiger steht oder zuletzt getippt wurde. Die einzige
// gerichtete Lichtquelle im Bild und ohne Schattenwurf, sonst wird es auf dem Smartphone zu langsam. Helligkeit und
// Reichweite (rund 50 m) sind Darstellung, keine Angaben zu einer bestimmten Lampe.

const WEITE = 55, OEFFNUNG = 0.15;

export class Handlampe {
  /** im Baum der Nachtlichter: nur nachts sichtbar. Aus heißt Helligkeit 0, sonst übersetzt jedes Schalten alle Shader neu */
  readonly licht = new THREE.SpotLight(0xf2f5ff, 0, WEITE, OEFFNUNG, 0.6, 1.2);
  an = false;
  /** Zeiger im Bild (−1 … 1); null = Richtung `ziel` halten oder voraus */
  private zeiger: THREE.Vector2 | null = null;
  private ziel: THREE.Vector3 | null = null;
  private strahl = new THREE.Raycaster();
  private wartet = 0;
  private hier = new THREE.Vector3();

  constructor(private wasser: Water) {}

  /** Maus: Das Licht folgt dem Zeiger, auch wenn das Boot sich bewegt */
  folge(x: number, y: number) { (this.zeiger ??= new THREE.Vector2()).set(x, y); }
  /** Antippen: Das Licht bleibt auf der getroffenen Stelle */
  tippe(x: number, y: number, cam: THREE.Camera, szene: THREE.Object3D) {
    this.zeiger = null; this.ziel = this.triff(new THREE.Vector2(x, y), cam, szene);
  }
  /** auf einen Ort (Szene) */
  zeige(ort: THREE.Vector3) { this.zeiger = null; this.ziel = ort; }
  voraus() { this.zeiger = null; this.ziel = null; }

  /** Was der Blick trifft: Land, Dalben, Boote, sonst das Wasser; über dem Horizont weit voraus in Blickrichtung */
  private triff(p: THREE.Vector2, cam: THREE.Camera, szene: THREE.Object3D): THREE.Vector3 {
    this.strahl.setFromCamera(p, cam); this.strahl.far = 260;
    const { origin: o, direction: d } = this.strahl.ray;
    const t = d.y < -0.002 ? -o.y / d.y : Infinity;
    const treffer = this.strahl.intersectObject(szene, true).find((h) => (h.object as THREE.Mesh).isMesh);
    return treffer && treffer.distance < t ? treffer.point.clone() : o.clone().addScaledVector(d, Math.min(t, 200));
  }

  /** je Bild; boot: Gruppe des eigenen Boots, vorn/hoch: Ort der Lampe im Boot (m) */
  bewege(dt: number, cam: THREE.Camera, szene: THREE.Object3D, boot: THREE.Object3D, vorn: number, hoch: number) {
    const u = this.wasser.uniforms;
    this.licht.intensity = this.an ? 95 : 0;
    u.uLampe.value.w = this.an ? 1 : 0;
    if (!this.an) return;
    this.hier.set(vorn, hoch, 0); boot.localToWorld(this.hier);
    this.licht.position.copy(this.hier);
    // den Strahl durch die Szene nur achtmal je Sekunde rechnen
    this.wartet -= dt;
    if (this.zeiger && this.wartet <= 0) { this.wartet = 0.125; this.ziel = this.triff(this.zeiger, cam, szene); }
    const soll = this.ziel ?? boot.localToWorld(new THREE.Vector3(vorn + 22, 0, 0));
    // die Hand schwenkt, sie springt nicht: Richtung angleichen, nicht den Punkt
    const ist = this.licht.target.position.clone().sub(this.hier).normalize();
    const nach = soll.clone().sub(this.hier), weit = Math.max(1, nach.length());
    ist.lerp(nach.divideScalar(weit), 1 - Math.exp(-dt * 9));
    if (ist.lengthSq() < 0.01) ist.copy(nach);
    ist.normalize();
    this.licht.target.position.copy(this.hier).addScaledVector(ist, weit);
    this.licht.target.updateMatrixWorld();
    u.uLampe.value.set(this.hier.x, this.hier.y, this.hier.z, 1);
    u.uLampeNach.value.copy(ist);
  }
}
