import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import type { BoatPreset, WindState, V3 } from '../model/types';
import type { VppLite } from '../physics/protocol';
import { KN, windAtHeight } from '../physics/aero';

class Arrow {
  group = new THREE.Group();
  private shaft: THREE.Mesh;
  private head: THREE.Mesh;
  label: CSS2DObject | null = null;
  labelAt: 'end' | 'mid' = 'end';
  constructor(color: string, radius = 0.06, glow = 1.0, labelClass?: string) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(glow), transparent: true, opacity: 0.95, depthTest: true });
    this.shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 10), mat);
    this.head = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.6, 1, 14), mat);
    this.group.add(this.shaft, this.head);
    if (labelClass) {
      const d = document.createElement('div');
      d.className = 'arrow-label ' + labelClass;
      this.label = new CSS2DObject(d);
      this.group.add(this.label);
    }
  }
  set(from: THREE.Vector3, vec: THREE.Vector3, text?: string) {
    const len = vec.length();
    this.group.visible = len > 0.05;
    if (!this.group.visible) return;
    const dir = vec.clone().divideScalar(len);
    const headLen = Math.min(len * 0.35, 0.25 + len * 0.12);
    this.group.position.copy(from);
    this.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    this.shaft.scale.set(1, Math.max(0.001, len - headLen), 1);
    this.shaft.position.set(0, (len - headLen) / 2, 0);
    this.head.scale.set(1, headLen, 1);
    this.head.position.set(0, len - headLen / 2, 0);
    if (this.label) {
      this.label.position.set(0, this.labelAt === 'mid' ? len * 0.55 : len + 0.3, 0);
      if (text !== undefined) this.label.element.innerHTML = text;
    }
  }
}

export class ForceView {
  group = new THREE.Group();
  private sailArrows: Arrow[] = [];
  private total = new Arrow('#ffd23f', 0.075, 1.4, 'al-total');
  private drive = new Arrow('#3dff8b', 0.08, 1.4, 'al-drive');
  private side = new Arrow('#ff4d6d', 0.08, 1.4, 'al-side');
  private keel = new Arrow('#4dc3ff', 0.08, 1.4, 'al-keel');
  private resist = new Arrow('#ff9f43', 0.07, 1.4, 'al-res');
  private windGroup = new THREE.Group();
  private trueArrows: Arrow[] = [];
  private appArrows: Arrow[] = [];
  private boatArrow = new Arrow('#c8d6e5', 0.05, 1, 'al-boat');
  showForces = true;
  showWind = true;

  constructor() {
    this.side.labelAt = 'mid';
    this.group.add(this.total.group, this.drive.group, this.side.group, this.keel.group, this.resist.group, this.windGroup);
    for (let i = 0; i < 6; i++) {
      const t = new Arrow('#dfe9f5', 0.022, 0.6);
      const a = new Arrow('#33e1ff', 0.035, 1.05, i === 5 ? 'al-app' : undefined);
      this.trueArrows.push(t); this.appArrows.push(a);
      this.windGroup.add(t.group, a.group);
    }
    this.windGroup.add(this.boatArrow.group);
  }

  /** Vorliek des vordersten Segels (Bug → Topp), dort enden die Pfeile des scheinbaren Windes */
  luff: [V3, V3] | null = null;

  update(boat: BoatPreset, wind: WindState, r: VppLite) {
    const a = r.aero;
    const mastTop = boat.rig.I * boat.rig.mastHeightFactor + boat.hull.freeboard;
    const fMax = Math.max(200, Math.hypot(a.drive, a.side));
    const scale = (mastTop * 0.4) / fMax; // m pro N
    // Segelkräfte je Segel
    while (this.sailArrows.length < a.sails.length) {
      const ar = new Arrow('#ffe9a3', 0.04, 1.0);
      this.sailArrows.push(ar);
      this.group.add(ar.group);
    }
    this.sailArrows.forEach((ar, i) => {
      const s = a.sails[i];
      ar.group.visible = !!s && this.showForces;
      if (!s) return;
      let fx = 0, fy = 0, fz = 0, px = 0, py = 0, pz = 0, w = 0;
      for (const st of s.strips) {
        fx += st.force[0]; fy += st.force[1]; fz += st.force[2];
        const m = Math.hypot(st.force[0], st.force[2]);
        px += st.pos[0] * m; py += st.pos[1] * m; pz += st.pos[2] * m; w += m;
      }
      if (w < 1e-6) { ar.group.visible = false; return; }
      ar.set(new THREE.Vector3(px / w, py / w, pz / w), new THREE.Vector3(fx, 0, fz).multiplyScalar(scale));
    });
    // Gesamtkraft am Segeldruckpunkt
    const ph = (r.heel * Math.PI) / 180;
    const ceY = Math.abs(a.ceHeight) > 0.1 ? a.ceHeight : mastTop * 0.4;
    const ce = new THREE.Vector3(a.ceX, ceY * Math.cos(ph), -ceY * Math.sin(ph));
    const F = new THREE.Vector3(a.drive, 0, -a.side);
    this.total.set(ce, F.clone().multiplyScalar(scale), `Gesamt ${fmtN(F.length())}`);
    this.drive.set(ce, new THREE.Vector3(a.drive * scale, 0, 0), `Vortrieb ${fmtN(a.drive)}`);
    this.side.set(ce, new THREE.Vector3(0, 0, -a.side * scale), `Seitenkraft ${fmtN(a.side)}`);
    for (const ar of [this.total, this.drive, this.side]) ar.group.visible = ar.group.visible && this.showForces;
    // Hydrodynamik
    const sailing = wind.mode === 'segeln';
    const depth = 0.5 * boat.hull.draft;
    const clr = new THREE.Vector3(r.hydro.xClr, -depth * Math.cos(ph), depth * Math.sin(ph));
    this.keel.set(clr, new THREE.Vector3(0, 0, a.side * scale), `Kiel-Querkraft ${fmtN(a.side)}`);
    const resTot = r.res?.total ?? 0;
    this.resist.set(new THREE.Vector3(boat.hull.loa * -0.5, 0.05, 0), new THREE.Vector3(-resTot * scale, 0, 0), `Widerstand ${fmtN(resTot)}`);
    this.keel.group.visible = sailing && this.showForces;
    this.resist.group.visible = sailing && this.showForces;

    // Wind: Profil über der Höhe, wahrer und scheinbarer Wind
    this.windGroup.visible = this.showWind;
    const L = boat.hull.loa;
    const ta = (wind.twa * Math.PI) / 180;
    const heights = [1.5, 3, 5, 8, 11, Math.max(13, mastTop)];
    const ws = 0.55; // m pro kn
    heights.forEach((y, i) => {
      let tv: THREE.Vector3, av: THREE.Vector3;
      if (wind.mode === 'windkanal') {
        const aa = (wind.awa * Math.PI) / 180;
        av = new THREE.Vector3(-Math.cos(aa), 0, -Math.sin(aa)).multiplyScalar(wind.aws * ws);
        tv = av.clone();
      } else {
        const tw = windAtHeight(wind.tws, y);
        tv = new THREE.Vector3(-Math.cos(ta), 0, -Math.sin(ta)).multiplyScalar(tw * ws);
        av = tv.clone().add(new THREE.Vector3(-(r.speed / KN) * ws, 0, 0));
      }
      // Wind kommt von Steuerbord: Pfeile luvseitig vom Boot, auf das Boot zeigend
      // seitlich achteraus versetzt, damit die Pfeile am Boot vorbeiziehen (nicht in die Kamera)
      const dirT = tv.clone().normalize();
      const perp = new THREE.Vector3(dirT.z, 0, -dirT.x);
      if (perp.x > 0) perp.multiplyScalar(-1);
      const upwindT = dirT.clone().multiplyScalar(-(L * 0.6 + tv.length())).add(perp.multiplyScalar(L * 0.75));
      const tStart = new THREE.Vector3(upwindT.x, y, upwindT.z);
      this.trueArrows[i].set(tStart, tv, i === 5 ? `Wahrer Wind ${wind.mode === 'windkanal' ? wind.aws.toFixed(0) : windAtHeight(wind.tws, y).toFixed(1)} kn` : undefined);
      // Scheinbarer Wind endet am Vorliek in der jeweiligen Höhe (zeigt die Winddrehung über die Höhe)
      let end = new THREE.Vector3(L * 0.1, y, 0);
      if (this.luff) {
        const [b0, b1] = this.luff;
        const k = Math.max(0, Math.min(1, (y - b0[1]) / Math.max(0.1, b1[1] - b0[1])));
        end = new THREE.Vector3(b0[0] + (b1[0] - b0[0]) * k + 0.3, b0[1] + (b1[1] - b0[1]) * k, 0.4);
        if (y > b1[1] + 0.5) end.set(b1[0], y, 0.4);
      }
      const ph2 = (r.heel * Math.PI) / 180;
      end.set(end.x, end.y * Math.cos(ph2), -end.y * Math.sin(ph2) + end.z);
      const aStart = end.clone().sub(av);
      this.appArrows[i].set(aStart, av, i === 5 ? `Scheinbarer Wind ${av.length() / ws > 0 ? (av.length() / ws).toFixed(1) : 0} kn · ${angleOf(av).toFixed(0)}°` : undefined);
      this.trueArrows[i].group.visible = wind.mode === 'segeln' && this.showWind;
    });
    this.boatArrow.set(new THREE.Vector3(L * 0.55, 0.3, 0), new THREE.Vector3((r.speed / KN) * ws, 0, 0), sailing ? `Fahrt ${(r.speed / KN).toFixed(1)} kn` : '');
    this.boatArrow.group.visible = sailing && this.showWind;
  }
}

function angleOf(av: THREE.Vector3): number {
  return (Math.atan2(-av.z, -av.x) * 180) / Math.PI;
}

export function fmtN(n: number): string {
  return Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(2)} kN` : `${Math.round(n)} N`;
}

// ---- Kielwasser / Gischt ---------------------------------------------------------
export class WakeView {
  points: THREE.Points;
  private p: { x: number; z: number; age: number; life: number; vz: number }[] = [];
  speed = 0;
  leeway = 0;
  private loa = 10;
  private beam = 3;
  constructor() {
    const n = 1400;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(n), 1));
    for (let i = 0; i < n; i++) this.p.push({ x: 0, z: 0, age: 1e9, life: 1, vz: 0 });
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `attribute float aAlpha; varying float vA; void main(){ vA=aAlpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize = 90.0/-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying float vA; void main(){ float r=length(gl_PointCoord-0.5); float a=smoothstep(0.5,0.1,r)*vA; gl_FragColor=vec4(vec3(0.95,0.98,1.0), a); }`,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
  }
  setBoat(loa: number, beam: number) { this.loa = loa; this.beam = beam; }
  animate(dt: number) {
    const pos = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const al = this.points.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;
    const pa = pos.array as Float32Array, aa = al.array as Float32Array;
    const v = this.speed;
    const drift = v * Math.sin((this.leeway * Math.PI) / 180);
    const rate = Math.min(1, v / 3);
    for (let i = 0; i < this.p.length; i++) {
      const q = this.p[i];
      q.age += dt;
      if (q.age > q.life) {
        if (Math.random() > rate * 0.6) { aa[i] = 0; continue; }
        // Bugwelle oder Heckwasser
        const bow = Math.random() < 0.45;
        const side = Math.random() < 0.5 ? -1 : 1;
        q.x = bow ? this.loa * 0.38 : -this.loa * 0.45;
        q.z = side * (bow ? this.beam * 0.25 : this.beam * 0.3) * Math.random();
        q.vz = side * (0.2 + Math.random() * 0.4) * v * 0.35;
        q.age = 0; q.life = 2 + Math.random() * 3;
      }
      q.x -= v * dt;
      q.z += (q.vz + drift) * dt;
      pa[i * 3] = q.x; pa[i * 3 + 1] = 0.03; pa[i * 3 + 2] = q.z;
      aa[i] = (1 - q.age / q.life) * 0.55 * rate;
    }
    pos.needsUpdate = true; al.needsUpdate = true;
  }
}
