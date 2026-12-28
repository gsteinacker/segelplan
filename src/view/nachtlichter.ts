import * as THREE from 'three';
import type { Zeit } from './tageszeit';
import { feuerFarbe, type Feuer, type Harbor } from '../hafen/harbor';
import { leuchtet, lightSequence } from '../model/kennung';
import type { BoatPreset } from '../model/types';
import { SEE } from './brandung';
import { TIEFENFARBE } from './harborView';
import { fernDunkel, FERNSEE, fernOrte } from './fernufer';
import { FENSTERLICHT } from './mauerwerk';
import { TOPLICHT, disposeGroup } from './rigView';
import { windradLage } from './windrad';

// Lichter bei Nacht: Molenfeuer mit Kennung, Laternen am Kai, Lichter der Stadt, Positionslaternen der Boote. Gezeichnet als
// leuchtende Punkte mit Schein und als Streifen auf dem Wasser (zwei Zeichenaufrufe), nicht als echte Lichtquellen; nur die
// vier nächsten Laternen beleuchten Kai und Boote wirklich. Größe und Helligkeit sind Darstellung, keine Tragweiten.

const FARBE = { R: [1, 0.05, 0.03], G: [0.03, 1, 0.32], W: [1, 0.93, 0.8], warm: [1, 0.6, 0.26] } as const;
const MAX = 900, NAH = 4;
/** Tragweite (m) für ferne Feuer ohne Angabe, meist Tonnen: 3 sm geschätzt */
const TRAGWEITE = 3 * 1852;

/** Laterne eines Boots: Ort im Boot (x voraus, y hoch, z nach Steuerbord), sichtbar von … bis … Grad rechtweisend zum Bug */
export interface Laterne { ort: THREE.Vector3; farbe: keyof typeof FARBE; von: number; bis: number; nurMaschine?: boolean }

/** Lichterführung nach KVR Regel 21, 23 und 25: Seitenlichter 112,5°, Hecklicht 135°, Topplicht 225° nur unter Maschine */
export function laternen(b: BoatPreset): Laterne[] {
  const l = b.hull.loa / 2, f = b.hull.freeboard;
  const topp = b.motor ? new THREE.Vector3(0, f + 3, 0) : new THREE.Vector3(l - b.rig.mastFromBow + 0.2, f + b.rig.boomHeight + b.rig.P * 0.55, 0);
  return [
    { ort: new THREE.Vector3(l - 0.5, f + 0.6, -0.2), farbe: 'R', von: -112.5, bis: 0 },
    { ort: new THREE.Vector3(l - 0.5, f + 0.6, 0.2), farbe: 'G', von: 0, bis: 112.5 },
    { ort: new THREE.Vector3(-l, f + 0.6, 0), farbe: 'W', von: 112.5, bis: 247.5 },
    { ort: topp, farbe: 'W', von: -112.5, bis: 112.5, nurMaschine: true },
  ];
}
/** Sieht man die Laterne aus der Seitenpeilung `peil` (Grad, Steuerbord positiv)? */
export const imSektor = (l: { von: number; bis: number }, peil: number) => (((peil - l.von) % 360) + 360) % 360 <= l.bis - l.von;

/** `laternen`: eigene Lichterführung großer Schiffe (verkehrsschiffe.ts), sonst die eines Boots */
export interface Fahrzeug { boot?: BoatPreset; group: THREE.Object3D; maschine: boolean; laternen?: Laterne[] }

export class Nachtlichter {
  /** immer sichtbar: Fielen die Lampen tags weg, übersetzte der Wechsel auf Nacht alle Shader neu. Tags haben sie die Stärke 0 */
  readonly group = new THREE.Group();
  /** alles, was man nur nachts sieht */
  private bild = new THREE.Group();
  private gebaut: Harbor | null = null;
  private fest = new THREE.Group();
  private geo = new THREE.BufferGeometry();
  private ort = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3);
  private farbe = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3);
  /** Helligkeit, Größe, Grenze des Wassers (Szene z): Dahinter liegt Land, dort spiegelt sich nichts */
  private wert = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3);
  private uniforms = { uPx: { value: 1 }, uZeit: { value: 0 } };
  private n = 0;
  private feuer: { i: number; seq: number[]; f: Feuer }[] = [];
  private kai: THREE.Vector3[] = [];
  private lampen: THREE.PointLight[] = [];

  constructor() {
    this.bild.visible = false; this.group.add(this.bild);
    this.geo.setAttribute('position', this.ort);
    this.geo.setAttribute('aFarbe', this.farbe);
    this.geo.setAttribute('aWert', this.wert);
    const gemeinsam = { uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    const kopf = 'attribute vec3 aFarbe; attribute vec3 aWert; uniform float uPx; varying vec3 vFarbe; varying float vFlach;';
    const licht = new THREE.Points(this.geo, new THREE.ShaderMaterial({
      ...gemeinsam,
      vertexShader: `${kopf}
        void main() {
          vFarbe = aFarbe * aWert.x; vFlach = 1.0;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float d = max(-mv.z, 1.0);
          gl_Position = projectionMatrix * mv;
          // ein Stück zur Kamera, sonst verdeckt das eigene Gehäuse das Licht
          vec4 vorn = projectionMatrix * vec4(mv.xyz * (1.0 - 0.35 / d), 1.0);
          gl_Position.z = vorn.z / vorn.w * gl_Position.w;
          // jenseits der hinteren Bildebene: gleiche Stauchung wie das ferne Ufer (fernufer.ts), ein Stück davor
          if (d > 1500.0) gl_Position.z = gl_Position.w * (0.99997 + 0.0000297 * min(1.0, (d * 0.97 - 1500.0) / 9500.0));
          gl_PointSize = aWert.x <= 0.0 ? 0.0 : uPx * aWert.y * (15.0 + 260.0 / d);
        }`,
      fragmentShader: `varying vec3 vFarbe;
        void main() {
          float r = length(gl_PointCoord * 2.0 - 1.0);
          if (r > 1.0) discard;
          gl_FragColor = vec4(vFarbe * (2.2 * smoothstep(0.30, 0.16, r) + 0.5 * pow(1.0 - r, 3.0)), 1.0);
        }`,
    }));
    // Spiegelbild: dort aufs Wasser gezeichnet, wo der Blick zum gespiegelten Licht die Oberfläche trifft
    const spiegel = new THREE.Points(this.geo, new THREE.ShaderMaterial({
      ...gemeinsam,
      vertexShader: `${kopf} varying float vNr;
        void main() {
          vFarbe = aFarbe * aWert.x; vNr = position.x;
          float hoch = cameraPosition.y;
          vec3 p = mix(cameraPosition, vec3(position.x, -position.y, position.z), hoch / (hoch + position.y));
          vec3 weg = cameraPosition - p; float d = length(weg);
          vFlach = clamp(hoch / d, 0.13, 1.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          vec4 vorn = projectionMatrix * viewMatrix * vec4(p + weg / d * 0.6, 1.0);
          gl_Position.z = vorn.z / vorn.w * gl_Position.w;
          bool weglassen = aWert.x <= 0.0 || hoch <= 0.1 || p.z < aWert.z;
          gl_PointSize = weglassen ? 0.0 : uPx * aWert.y * (46.0 + 500.0 / d);
        }`,
      fragmentShader: `varying vec3 vFarbe; varying float vFlach; varying float vNr; uniform float uZeit;
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0;
          q.x += (sin(q.y * 17.0 + uZeit * 2.3 + vNr) + sin(q.y * 29.0 - uZeit * 3.1)) * 0.035;
          float breit = mix(0.14, 0.6, smoothstep(0.13, 0.9, vFlach));
          float a = max(0.0, 1.0 - length(vec2(q.x / breit, q.y)));
          float kraus = 0.6 + 0.4 * sin(q.y * 38.0 + uZeit * 4.0 + vNr * 3.0);
          gl_FragColor = vec4(vFarbe * a * a * kraus * mix(0.6, 0.2, vFlach), 1.0);
        }`,
    }));
    for (const [o, r] of [[spiegel, 4], [licht, 5]] as const) { o.frustumCulled = false; o.renderOrder = r; this.bild.add(o); }
    for (let i = 0; i < NAH; i++) { const l = new THREE.PointLight(0xffa45c, 0, 34, 2); this.lampen.push(l); this.group.add(l); }
    this.bild.add(this.fest);
  }

  private setze(i: number, x: number, y: number, z: number, f: readonly number[], hell: number, gross: number, grenze = -1e9) {
    this.ort.setXYZ(i, x, y, z); this.farbe.setXYZ(i, f[0], f[1], f[2]); this.wert.setXYZ(i, hell, gross, grenze);
  }

  private tiefer = 0;
  private ankerWind?: number;
  /** tiefer: Land und Kai liegen um so viel unter dem mittleren Stand (Tide) */
  setZeit(z: Zeit, h: Harbor, tiefer = 0) {
    const an = z === 'nacht', abend = z === 'abend';
    this.bild.visible = an;
    if (!an) for (const l of this.lampen) l.intensity = 0;
    // am Abend brennen die ersten Lichter in den Fenstern, schwächer als nachts
    FENSTERLICHT.value = an ? 0.9 : abend ? 0.6 : 0; fernDunkel.value = an ? 0.04 : abend ? 0.7 : 1;
    SEE.uLicht.value = an ? 0.035 : abend ? 0.6 : 1;
    // die tiefe Sonne streift die Fläche nur; über 1, damit sie so hell wird wie der Himmel, den sie spiegeln müsste
    if (abend) FERNSEE.setRGB(1.6, 1.05, 0.84); else FERNSEE.set('#7f9fae');
    TIEFENFARBE.setScalar(an ? 0.035 : abend ? 0.6 : 1);
    TOPLICHT.color.set(an ? '#0b0d10' : abend ? '#8a6f60' : '#ffffff');
    if (!an || (this.gebaut === h && this.tiefer === tiefer && this.ankerWind === h.ankerWind)) return;
    this.gebaut = h; this.tiefer = tiefer; this.ankerWind = h.ankerWind;
    this.fest.position.y = -tiefer;
    disposeGroup(this.fest); this.fest.clear();
    this.n = 0; this.feuer = []; this.kai = [];
    const mast = new THREE.MeshStandardMaterial({ color: '#5c646c', roughness: 0.6, metalness: 0.4 });
    const saeule = (x: number, y: number, unten: number, oben: number, r: number, m: THREE.Material) => {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, oben - unten, 10), m);
      s.position.set(x, (oben + unten) / 2, -y); this.fest.add(s);
    };
    const echt = h.areas.length > 0;
    for (const f of h.feuer ?? []) {
      // der Träger steht auch bei Tag da (seezeichen.ts)
      this.feuer.push({ i: this.n, seq: lightSequence(f.kennung), f });
      this.setze(this.n++, f.x, f.z - tiefer, -f.y, FARBE[f.farbe], 1, f.fern ? 0.8 : 1.35);
    }
    for (const [x, y] of h.laternen ?? []) {
      saeule(x, y, echt ? 0.8 : 1.3, 5.6, 0.07, mast);
      this.kai.push(new THREE.Vector3(x, 5.5 - tiefer, -y));
      this.setze(this.n++, x, 5.7 - tiefer, -y, FARBE.warm, 0.75, 0.9);
    }
    // Rotes Hinderniskennlicht auf hohen Windrädern (ab rund 100 m Gesamthöhe Pflicht, hier als festes Licht)
    for (const w of h.windraeder ?? []) if (w.nabe + w.rotor / 2 >= 100) { const { x, y, k } = windradLage(w); this.setze(this.n++, x, (w.nabe * 1.04 + 8) * k - tiefer, -y, FARBE.R, 0.6, 0.6, 1e9); }
    // Seehafen: Kennlicht auf jeder zweiten Brücke, Flutlicht über dem Terminal (Zahl und Höhe geschätzt)
    h.seehafen?.kraene.forEach(([x, y, hoch], i) => { if (i % 2) return; this.setze(this.n++, x, (hoch || 105) - 12 - tiefer, -y, FARBE.R, 0.5, 0.5, 1e9); this.setze(this.n++, x + 60, 40 - tiefer, -y, FARBE.W, 0.8, 0.8, 1e9); });
    // Ankerlicht: weißes Rundumlicht im Topp
    for (const n of h.neighbors) if (n.anker) this.setze(this.n++, n.x, n.boat.hull.loa * 1.4, -n.y, FARBE.W, 0.7, 1);
    // Dörfer am anderen Ufer: erfunden, warm und schwach
    if (h.fern) for (const [x, y, z] of fernOrte(h.fern, 90)) this.setze(this.n++, x, z + 5 - tiefer, -y, FARBE.warm, 0.3, 0.4, 1e9);
    if (echt) {
      // Straßenlaternen an den Häusern des Plans: erfunden, nur warm und weiß, damit niemand sie für ein Feuer hält
      const z = (k: number) => { const v = Math.sin(k * 91.7 + 3.1) * 43758.5; return v - Math.floor(v); };
      const haeuser = h.buildings.map((b, k) => ({ b, r: z(k) })).sort((a, b) => a.r - b.r).slice(0, 60);
      haeuser.forEach(({ b }, k) => {
        const [x, y] = b.pts?.[0] ?? [b.x0, b.y0], mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2, d = Math.hypot(x - mx, y - my) || 1;
        this.setze(this.n++, x + (x - mx) / d * 2, (b.boden ?? 1.3) + 4.2 - tiefer, -(y + (y - my) / d * 2), z(k + 300) < 0.6 ? FARBE.warm : FARBE.W, 0.3 + 0.25 * z(k + 400), 0.5);
      });
      // Lichter der Stadt am Hang: vor ihnen muss man die Feuer finden
      const oben = (h.stadt ?? []).map((b, k) => ({ b, r: z(k + 1000) * (b.h > 12 ? 0.6 : 1) })).sort((a, b) => a.r - b.r).slice(0, 480);
      oben.forEach(({ b }, k) => this.setze(this.n++, b.x0, (b.boden ?? 1.3) + 5 + 4 * z(k + 1300) - tiefer, -b.y0, z(k + 1100) < 0.65 ? FARBE.warm : FARBE.W, 0.8 + 0.8 * z(k + 1200), 0.75, 1e9));
      return;
    }
    // Lichter der Stadt hinter dem Hafen: erfunden, dazwischen ein paar rote und grüne, die keine Feuer sind
    const kante = h.bounds.y1, zufall = (k: number) => { const v = Math.sin(k * 91.7 + 3.1) * 43758.5; return v - Math.floor(v); };
    for (let k = 0; k < 54; k++) {
      const x = (zufall(k) - 0.5) * 620, y = kante + 25 + zufall(k + 100) * 260, z = 4 + zufall(k + 200) * 13;
      const f = k % 18 === 5 ? FARBE.R : k % 18 === 11 ? FARBE.G : zufall(k + 300) < 0.6 ? FARBE.warm : FARBE.W;
      this.setze(this.n++, x, z, -y, f, 0.22 + 0.3 * zufall(k + 400), 0.45, -kante + 12);
    }
  }

  /** je Bild: Kennung, Laternen der Boote, nächste Kailaternen */
  bewege(t: number, cam: THREE.Camera, px: number, boote: Fahrzeug[]) {
    this.uniforms.uPx.value = px; this.uniforms.uZeit.value = t;
    for (const { i, seq, f } of this.feuer) {
      const farbe = leuchtet(seq, t) ? feuerFarbe(f, cam.position.x, -cam.position.z) : null;
      // ein fernes Feuer wird zum Rand seiner Tragweite hin schwächer und verschwindet dort
      const nah = f.fern ? 1 - Math.hypot(f.x - cam.position.x, f.y + cam.position.z) / (f.weit ? f.weit * 1852 : TRAGWEITE) : 1;
      this.wert.setX(i, farbe && nah > 0 ? (f.fern ? 0.4 + 0.6 * Math.min(1, nah * 2) : 1) : 0);
      if (farbe && f.sektoren) { const [r, g, b] = FARBE[farbe]; this.farbe.setXYZ(i, r, g, b); }
    }
    let i = this.n;
    const p = new THREE.Vector3(), c = new THREE.Vector3();
    for (const b of boote) {
      b.group.updateMatrixWorld();
      c.copy(cam.position); b.group.worldToLocal(c);
      const peil = THREE.MathUtils.radToDeg(Math.atan2(c.z, c.x));
      for (const l of b.laternen ?? laternen(b.boot!)) {
        p.copy(l.ort); b.group.localToWorld(p);
        this.setze(i++, p.x, p.y, p.z, FARBE[l.farbe], imSektor(l, peil) && (b.maschine || !l.nurMaschine) ? 0.8 : 0, 0.55);
      }
    }
    this.geo.setDrawRange(0, i);
    this.ort.needsUpdate = this.farbe.needsUpdate = this.wert.needsUpdate = true;
    // die vier Laternen, die dem ersten Boot am nächsten sind; ferne blenden aus, damit beim Wechsel nichts springt
    const mitte = boote[0].group.position;
    const nah = this.kai.map((k) => ({ k, d: Math.hypot(k.x - mitte.x, k.z - mitte.z) })).sort((a, b) => a.d - b.d);
    const grenze = nah[NAH]?.d ?? Infinity;
    this.lampen.forEach((l, j) => {
      const q = nah[j];
      l.intensity = q ? 14 * Math.min(1, (grenze - q.d) / 6) : 0;
      if (q) l.position.copy(q.k);
    });
  }
}
