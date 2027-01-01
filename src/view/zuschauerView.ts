import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Gerede, NAMEN, RANG, REGUNG, type Anlass, type Platz, type Regung, type Kasten, weicheAus } from '../hafen/zuschauer';
import { Figur, HALTUNG, type Haltung } from './figur';
import { disposeGroup } from './rigView';

// Zuschauer auf der Bank: Bank, zwei sitzende Figuren und ihre Sprechblasen.

const HOLZ = '#8a6a45', EISEN = '#2c3338', SITZ = 0.4, ABSTAND = 0.42;
/** Sekunden: Gegenrede kommt später, so lange steht ein Spruch */
const PAUSE = 1.7, DAUER = 5.5;
/** Sekunden Ruhe nach einem Dialog, bevor Kleinigkeiten (Rang unter 3) wieder einen Kommentar wert sind: Sie reden nicht ununterbrochen */
const RUHE = 12;

function haltung(r: Regung | null, t: number): Haltung {
  const h = HALTUNG.sitzen(t);
  if (r === 'lachen') { h.beuge = 0.22 + 0.13 * Math.sin(t * 9); h.kopf = -0.25 + 0.1 * Math.sin(t * 9); h.schulterR = 0.75 + 0.45 * Math.abs(Math.sin(t * 4.5)); h.ellbogenR = 0.7; }
  if (r === 'klatschen') { const k = Math.abs(Math.sin(t * 8)); h.schulterL = h.schulterR = 0.95; h.ellbogenL = h.ellbogenR = 0.85; h.weitL = h.weitR = -0.28 + 0.4 * k; }
  if (r === 'zeigen') { h.schulterR = 1.45; h.ellbogenR = 0.05; h.beuge = 0.18; }
  if (r === 'schuetteln') { h.dreh = 0.4 * Math.sin(t * 5); h.kopf = 0.12; }
  return h;
}

export class ZuschauerView {
  readonly group = new THREE.Group();
  private figuren = [
    new Figur({ jacke: '#2b3f63', haar: '#d9d9d6', muetze: '#1d2836', ohneWeste: true, bart: { art: 'voll', farbe: '#ecebe6' } }),
    new Figur({ jacke: '#6b5a3c', haar: '#c9c6bf', muetze: '#7a3b2e', ohneWeste: true, haut: '#d59a78', bart: { art: 'schnauzer', farbe: '#8d8a84' } }),
  ];
  private blasen: HTMLElement[];
  private szene: { anlass: Anlass; t: number; worte: [string, string] } | null = null;
  private gerede = new Gerede();
  /** Uhr (s) und Ende des letzten Dialogs */
  private uhr = 0; private ruhigBis = -1e9;
  private kopf = new THREE.Vector3();
  /** Blasen von Skipper und Crew, denen dieser Dialog ausweicht; bleiben gemerkt, damit er nicht springt, wenn sie verschwinden */
  private gemieden: (Kasten | null)[] = [];

  constructor(app: HTMLElement, private beiRegung: (r: Regung) => void) {
    const holz = new THREE.MeshStandardMaterial({ color: HOLZ, roughness: 0.85 }), eisen = new THREE.MeshStandardMaterial({ color: EISEN, roughness: 0.6, metalness: 0.4 });
    const teil = (b: number, h: number, t: number, x: number, y: number, z: number, m: THREE.Material, neig = 0) => {
      const n = new THREE.Mesh(new THREE.BoxGeometry(b, h, t), m);
      n.position.set(x, y, z); n.rotation.z = neig; n.castShadow = n.receiveShadow = true; this.group.add(n);
    };
    for (const x of [-0.16, 0, 0.16]) teil(0.14, 0.04, 1.9, x, SITZ - 0.02, 0, holz);
    for (const y of [0.62, 0.8]) teil(0.035, 0.13, 1.9, -0.27 - 0.2 * (y - 0.6), y, 0, holz, 0.2);
    for (const z of [-0.75, 0.75]) { teil(0.42, 0.05, 0.05, 0, SITZ - 0.065, z, eisen); teil(0.05, SITZ, 0.05, 0.17, SITZ / 2, z, eisen); teil(0.05, 0.9, 0.05, -0.27, 0.45, z, eisen, 0.12); }
    // Hinnerks Gehstock lehnt neben ihm an der Bank: Schaft und Krücke in einem Netz
    const stock = new THREE.Mesh(mergeGeometries([new THREE.CylinderGeometry(0.012, 0.012, 0.86, 6).translate(0, 0.43, 0), new THREE.TorusGeometry(0.05, 0.012, 4, 8, Math.PI).translate(0.05, 0.86, 0)]), new THREE.MeshStandardMaterial({ color: '#4a2f1a', roughness: 0.7 }));
    stock.position.set(0.32, 0, -ABSTAND - 0.4); stock.rotation.z = 0.28; stock.castShadow = true; this.group.add(stock);
    // gleich hinsetzen: Vor dem Start steht das Spiel, dann bewegt sich noch nichts
    this.figuren.forEach((f, i) => { f.bewege(haltung(null, i), 10); f.group.position.set(0.02, 0, i ? ABSTAND : -ABSTAND); this.group.add(f.group); });
    this.blasen = NAMEN.map((n) => { const e = document.createElement('div'); e.className = 'zuschauer'; e.hidden = true; e.append(document.createElement('b'), document.createElement('span')); e.firstChild!.textContent = n; app.append(e); return e; });
    this.group.visible = false;
  }

  /** Höhe der Bank ohne Tide; um so viel (m) liegt das Land im Bild tiefer (Tide, Schleuse) */
  private z = 0;
  set tiefer(m: number) { this.group.position.y = this.z - m; }

  setze(p: Platz | null, tiefer: number) {
    this.group.visible = !!p;
    this.still(); this.ruhigBis = -1e9;
    if (p) { this.z = p.z; this.group.position.set(p.x, p.z - tiefer, -p.y); this.group.rotation.y = p.psi; }
  }
  still() { if (this.szene) this.ruhigBis = this.uhr + RUHE; this.szene = null; this.gemieden = []; for (const b of this.blasen) b.hidden = true; }

  /** Kommentar zum Anlass; Kleinigkeiten fallen unter den Tisch, solange noch geredet wird */
  reagiere(anlass: Anlass) {
    if (!this.group.visible || (this.szene && RANG[anlass] <= RANG[this.szene.anlass]) || (!this.szene && RANG[anlass] < 3 && this.uhr < this.ruhigBis)) return;
    this.szene = { anlass, t: 0, worte: this.gerede.zieh(anlass) };
    this.beiRegung(REGUNG[anlass][0] === 'klatschen' ? 'klatschen' : REGUNG[anlass].includes('lachen') ? 'lachen' : REGUNG[anlass][0]);
  }
  get spricht() { return this.szene?.worte ?? null; }

  /** feld: freier Bildausschnitt für die Sprechblasen; liegt die Bank außerhalb, bleiben sie an seinem Rand. meiden: was sie nicht verdecken sollen, in fester Reihenfolge, null = gerade nicht da */
  update(t: number, dt: number, kamera: THREE.Camera, bild: { w: number; h: number }, feld: Kasten, meiden: () => (Kasten | null)[] = () => []) {
    if (!this.group.visible) return;
    this.uhr += dt;
    const s = this.szene;
    if (s && (s.t += dt) > DAUER + PAUSE) this.still();
    this.figuren.forEach((f, i) => {
      const an = !!this.szene && s!.t > i * PAUSE;
      f.bewege(haltung(an ? REGUNG[s!.anlass][i] : null, t + 2.3 * i), dt, an ? 14 : 5);
    });
    if (!this.szene) return;
    this.group.updateWorldMatrix(true, false);
    // Hinnerk sitzt je nach Blickrichtung links oder rechts: Seine Blase rückt auf seine Seite
    const [ha, hb] = [-ABSTAND, ABSTAND].map((z) => new THREE.Vector3(0, 1.2, z).applyMatrix4(this.group.matrixWorld).project(kamera).x), rueck = ha < hb ? 14 : -14;
    this.kopf.set(0, 1.55, 0).applyMatrix4(this.group.matrixWorld);
    const hinten = this.kopf.clone().applyMatrix4(kamera.matrixWorldInverse).z > 0;
    this.kopf.project(kamera);
    let x = ((this.kopf.x + 1) / 2) * bild.w, y = ((1 - this.kopf.y) / 2) * bild.h;
    if (hinten) { x = bild.w - x; y = feld.u; }
    // Beide Blasen untereinander, die Gegenrede unten: So überdecken sie sich nie
    const hoehen = this.blasen.map((b, i) => { b.hidden = s!.t < i * PAUSE; b.lastChild!.textContent = s!.worte[i]; return b.offsetHeight; });
    const breit = Math.max(...this.blasen.map((b) => b.offsetWidth)) / 2 + 14, ganz = hoehen[0] + hoehen[1] + 6;
    x = Math.max(feld.l + breit, Math.min(feld.r - breit, x)); y = Math.max(feld.o + ganz, Math.min(feld.u, y - 8));
    meiden().forEach((m, i) => { if (m) this.gemieden[i] = m; });
    const [l, o] = weicheAus(x - breit, y - ganz, 2 * breit, ganz, feld, this.gemieden.filter((m) => !!m));
    x = l + breit; y = o + ganz;
    this.blasen[0].style.transform = `translate(${x - rueck}px, ${y - ganz}px) translate(-50%, 0)`;
    this.blasen[1].style.transform = `translate(${x + rueck}px, ${y - hoehen[1]}px) translate(-50%, 0)`;
  }
  dispose() { disposeGroup(this.group); for (const b of this.blasen) b.remove(); }
}
