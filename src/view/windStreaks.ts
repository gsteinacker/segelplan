import * as THREE from 'three';
import type { Zeit } from './tageszeit';

/**
 * Windstriche auf dem Wasser rund ums Boot: helle Streifen, die mit dem Wind ziehen.
 * Richtung und Tempo zeigen den Wind, ihre Helligkeit die Windstärke am Ort
 * (im Windschatten von Gebäuden, Mauern und Booten sind sie blass oder fehlen).
 */
const N = 110;
const RADIUS = 42;

interface Streak { x: number; y: number; age: number; life: number; gain: number }

export class WindStreaks {
  readonly mesh: THREE.InstancedMesh;
  private streaks: Streak[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private col = new THREE.Color();

  constructor() {
    const geo = new THREE.PlaneGeometry(1, 0.2);
    geo.rotateX(-Math.PI / 2); // flach aufs Wasser, Länge entlang x
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
    this.mesh = new THREE.InstancedMesh(geo, mat, N);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    for (let i = 0; i < N; i++) this.mesh.setColorAt(i, new THREE.Color(0, 0, 0));
    for (let i = 0; i < N; i++) this.streaks.push({ x: 0, y: 0, age: 0, life: 0, gain: 0 });
  }

  setZeit(z: Zeit) { (this.mesh.material as THREE.MeshBasicMaterial).opacity = { tag: 0.9, abend: 0.3, nacht: 0.025 }[z]; }

  /**
   * @param cx,cy Mitte (Boot), Welt-m
   * @param windFrom Richtung, aus der der Wind kommt (rad, mathematisch)
   * @param speed Wind ohne Abdeckung (m/s)
   * @param local Anteil des Winds an einem Ort (0 = ganz abgedeckt … 1 = frei); null = überall frei
   * @param water liegt der Punkt auf dem Wasser?
   */
  update(dt: number, cx: number, cy: number, windFrom: number, speed: number,
    local: ((x: number, y: number) => number) | null, water: (x: number, y: number) => boolean) {
    const kn = speed / 0.514444;
    const to = windFrom + Math.PI;
    const ux = Math.cos(to), uy = Math.sin(to);
    // sichtbar ziehen, aber nicht in voller Windgeschwindigkeit (sonst flackert es)
    const v = 0.9 + speed * 0.45;
    const len = Math.min(7, 1.2 + kn * 0.28);
    this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), to);
    for (let i = 0; i < N; i++) {
      const s = this.streaks[i];
      s.age += dt;
      // neu setzen: abgelaufen oder zu weit vom Boot
      if (s.age >= s.life || Math.hypot(s.x - cx, s.y - cy) > RADIUS + 8) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * RADIUS;
        // eher stromauf (luvwärts) beginnen, damit die Striche durchs Bild ziehen
        s.x = cx + Math.cos(a) * r - ux * 6; s.y = cy + Math.sin(a) * r - uy * 6;
        s.life = 2.2 + Math.random() * 2.2;
        s.age = Math.random() * 0.3 * s.life;
        s.gain = kn < 1 || !water(s.x, s.y) ? 0 : (local ? local(s.x, s.y) : 1);
      }
      s.x += ux * v * dt; s.y += uy * v * dt;
      // weich ein- und ausblenden, Helligkeit wächst mit dem Wind
      const f = s.age / s.life;
      const fade = Math.sin(Math.PI * Math.min(1, Math.max(0, f)));
      const b = fade * s.gain * Math.min(1, 0.4 + kn / 15);
      this.m.compose(new THREE.Vector3(s.x, 0.12, -s.y), this.q, new THREE.Vector3(len * (0.6 + 0.4 * s.gain), 1, 1));
      this.mesh.setMatrixAt(i, this.m);
      this.mesh.setColorAt(i, this.col.setScalar(b));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
