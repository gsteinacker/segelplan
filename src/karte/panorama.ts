// Rundumblick vom Boot: Küste, Gelände, Orte, Landmarken und Seezeichen so, wie man sie von Deck sieht.
// Gelände aus den EMODnet-Höhen, Erdkrümmung mit Refraktion, Kimm aus der Augeshöhe, Dunst mit der Entfernung.
// Maßstab echt: flache Inseln sind auf einigen Seemeilen nur schmale Streifen – zum Erkennen hineinzoomen.
import type { ChartData, DepthGrid, Mark, Projection } from './chart';
import { el } from '../ui/controls';
import { lightSequence } from '../model/kennung';

import { aspekt, sichtbar, type Fahrzeug, type Koerper } from './kvr/fahrzeuge';

type V = [number, number];

export interface PanoHost {
  proj: Projection; data: ChartData; depth: DepthGrid;
  onLand(lon: number, lat: number): boolean;
  /** Missweisung (° E positiv) für den Peilkompass */
  variation?: () => number;
  /** Peilung genommen: rechtweisende Zielrichtung, Objekt im Fadenkreuz (null: keins zu erkennen) */
  onBearing?: (b: { aim: number; at: [number, number]; mark: Mark | null; label: string }) => void;
  /** Hilfe (Shift-Klick): zeigen, wo das angeklickte Objekt in der Karte liegt */
  onReveal?: (b: { at: [number, number]; mark: Mark | null; label: string }) => void;
  /** Nacht? Dann sieht man nur Feuer – und die Kimm kaum */
  night?: () => boolean;
  /** Farbe (W, R, G, Y), in der das Feuer vom Boot aus zu sehen ist; null: dunkel (Sektor) oder außer Tragweite. brg: vom Boot zum Feuer, nm: Abstand */
  lightSeen?: (m: Mark, brg: number, nm: number) => string | null;
  /** Nebel: Sichtweite in m; null: klare Sicht */
  fog?: () => number | null;
  /** auf das Objekt im Peilstrich zuhalten (nur Seezeichen, Landmarken, Feuer – keine Landkanten) */
  onSteer?: (b: { at: [number, number]; mark: Mark; label: string }) => void;
  /** andere Fahrzeuge in Sicht: Typ, Peilung vom Boot (rw), Abstand (m), Kurs (rw) */
  fahrzeuge?: () => { typ: Fahrzeug; brg: number; d: number; kurs: number }[];
}

const NIGHT_GLOW: Record<string, string> = { W: '#fff6dc', R: '#ff4b3a', G: '#46ff86', Y: '#ffd84a' };
const NIGHT_NAME: Record<string, string> = { W: 'weiß', R: 'rot', G: 'grün', Y: 'gelb' };
/** leuchtet ein Feuer mit dieser Folge zur Zeit t (s)? */
function litAt(seq: number[], t: number) {
  if (!seq.length) return true;
  const per = seq.reduce((a, b) => a + b, 0);
  let x = ((t % per) + per) % per;
  for (let i = 0; i < seq.length; i++) { if (x < seq[i]) return i % 2 === 0; x -= seq[i]; }
  return false;
}

/** Fernglas 7×50: Sichtfeld etwa 7°, 7-fache Vergrößerung gegenüber dem Normalblick */
const BINO_FOV = 45 / 7;
/** sichtbare Höhe (m) über Grund – zum Prüfen, ob etwas hinter Land oder Kimm verschwindet */
function topOf(m: Mark): number {
  if (m.type === 'landmark') return m.cat === 'windmotor' ? 108 : m.cat === 'chimney' ? 60 : m.cat === 'tower' ? 25 : 27;
  if (m.type === 'light_major') return 27.5;
  if (m.type === 'light_minor') return 8.4;
  return m.type.startsWith('beacon') ? 5.5 : 4.5;
}
const DE_COL: Record<string, string> = { red: 'rot', green: 'grün', yellow: 'gelb', black: 'schwarz', white: 'weiß', orange: 'orange', blue: 'blau' };
/** was man sieht – nicht, wie es in der Karte heißt; das herauszufinden ist die Aufgabe */
export function seenAs(m: Mark): string {
  if (m.type === 'landmark') return m.cat === 'windmotor' ? 'Windrad' : m.cat === 'chimney' ? 'Schornstein' : m.cat === 'tower' ? 'Turm' : 'Kirchturm';
  if (m.type === 'light_major') return 'Leuchtturm';
  if (m.type === 'light_minor') return 'Leuchtfeuer';
  const w = [...new Set((m.colour ?? '').split(';').map((c) => DE_COL[c]).filter(Boolean))];
  const adj = w.length ? `${w.slice(0, -1).map((x) => x + '-').join('')}${w[w.length - 1]}e ` : '';
  return adj + (m.type.startsWith('beacon') ? 'Bake' : 'Tonne');
}

const R_EFF = 6371000 / (1 - 0.13); // Erdradius mit Refraktion (k = 0,13)
const EYE = 2.5;                      // Augeshöhe an Deck (m)
const MAX_D = 26000;                  // Sichtweite für Land (m)
const D2R = Math.PI / 180;
/** Himmelsrichtungen (16 Striche) */
const POINTS = ['N', 'NNO', 'NO', 'ONO', 'O', 'OSO', 'SO', 'SSO', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
/** Richtung relativ zum Bug in Bordsprache */
function relName(rel: number): string {
  const r = ((rel % 360) + 540) % 360 - 180, a = Math.abs(r), side = r < 0 ? 'Backbord' : 'Steuerbord';
  if (a < 12) return 'voraus';
  if (a > 168) return 'achteraus';
  if (a < 70) return `${side} voraus`;
  if (a <= 110) return `${side} querab`;
  return `${side} achteraus`;
}

/** Winkel über der Horizontalen (rad) für einen Punkt der Höhe h (m) in d (m) Abstand */
const elev = (h: number, d: number) => (h - EYE) / d - d / (2 * R_EFF);
const DIP = -Math.sqrt((2 * EYE) / R_EFF);
const HORIZON_D = Math.sqrt(2 * EYE * R_EFF);

// deterministisches Rauschen für Bewuchs und Häuser (gleiches Bild bei jedem Blick)
function hash(i: number, j: number, seed: number) {
  let h = (i * 374761393 + j * 668265263 + seed * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number, cell: number, seed: number) {
  const fx = x / cell, fy = y / cell, i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
  const s = (t: number) => t * t * (3 - 2 * t), a = hash(i, j, seed), b = hash(i + 1, j, seed), c = hash(i, j + 1, seed), d = hash(i + 1, j + 1, seed);
  return (a * (1 - s(tx)) + b * s(tx)) * (1 - s(ty)) + (c * (1 - s(tx)) + d * s(tx)) * s(ty);
}

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const HAZE = hex('#c9d6df'), FOG = hex('#bcc3c6');
/** Dunst: Farbe und Abstand, auf dem er ein Drittel deckt – bei Nebel dicht (wird je Bild gesetzt) */
let hazeC = HAZE, hazeD = 9000;
function haze(c: RGB, d: number): string {
  const f = 1 - Math.exp(-d / hazeD);
  return `rgb(${Math.round(c[0] + (hazeC[0] - c[0]) * f)},${Math.round(c[1] + (hazeC[1] - c[1]) * f)},${Math.round(c[2] + (hazeC[2] - c[2]) * f)})`;
}
const FIELD = [hex('#93a25a'), hex('#a8a663'), hex('#7f9350'), hex('#b3a46a')];
const FOREST = hex('#3d5030'), BEACH = hex('#d9c99c'), ROOF = [hex('#a5462f'), hex('#8c3a2a'), hex('#5c5c5c')], WALL = hex('#ece6da');

const COLOURS: Record<string, string> = { red: '#c8102e', green: '#11803b', yellow: '#f2c200', black: '#1b1b1b', white: '#f4f4f2', orange: '#ef7d00', blue: '#1f4fa0' };

/** Spanne einer Bildspalte: sichtbarer Teil von Gelände in Abstand d zwischen zwei Höhenwinkeln */
interface Span { x: number; a0: number; a1: number; d: number; col: string }
/** Punktobjekt: Landmarke oder Seezeichen */
interface Obj { m: Mark; d: number; brg: number; ground: number }

export class Panorama {
  readonly root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private title: HTMLElement;
  private pos: V = [0, 0];
  private head = 0;
  private centre = 0;
  private fov = 45;
  private places: { x: number; y: number; r: number }[] | null = null;
  /** Orte nach 1-km-Zellen (Kartenmeter) für die schnelle Suche */
  private placeGrid = new Map<string, { x: number; y: number; r: number }[]>();
  /** berechnete Strahlen: Schlüssel Richtung/Auflösung; gilt für einen Bootsort und eine Auflösung */
  private rays = new Map<number, { a0: number; a1: number; d: number; col: string }[]>();
  private rayKey = '';
  private frame = 0;
  /** Fernglas vor den Augen (Sichtfeld fest) */
  private binos = false;
  private eyeFov = 45;
  /** Peilkompass: Fadenkreuz in der Mitte, Kompassrose unten */
  private compass = false;
  private hint: HTMLElement;
  private hintText = '';
  private hintTimer = 0;
  private takeBtn: HTMLButtonElement;
  private steerBtn: HTMLButtonElement;
  private head0: HTMLElement;
  private view: HTMLElement;
  /** Blick nach unten (°, negativ: nach oben) – nahe Tonnen liegen deutlich unter der Kimm */
  private tilt = 0;
  /** Bildaufbau des letzten Zeichnens (für die Peilung) */
  private lay = { W: 800, H: 270, scaleH: 26, yh: 150, ppr: 1000 };
  /** Nacht: Bild ohne Feuer (zum schnellen Neuzeichnen im Takt) und die Feuer im Bild */
  private nightBg: HTMLCanvasElement | null = null;
  private nightLights: { x: number; y: number; glow: string; seq: number[]; phase: number; size: number }[] = [];
  private nightRaf = 0;
  /** Fernglas oder Kompass an/aus, Panorama zu – für die Anzeige im Cockpit-Menü */
  onChange: (() => void) | null = null;

  constructor(private h: PanoHost) {
    this.canvas = el('canvas', { class: 'pano-canvas', tabindex: '0' });
    this.title = el('span', { class: 'pano-title' });
    const btn = (label: string, title: string, f: () => void) => { const b = el('button', { type: 'button', class: 'chip', title }, label); b.addEventListener('click', f); return b; };
    const close = el('button', { type: 'button', class: 'm-close', title: 'Schließen (Esc)' }, '×');
    close.addEventListener('click', () => this.close());
    this.takeBtn = btn('Peilung nehmen', 'Objekt im Fadenkreuz peilen und ins Logbuch schreiben (Enter)', () => this.take());
    this.takeBtn.classList.add('primary'); this.takeBtn.hidden = true;
    this.steerBtn = btn('Darauf zuhalten', 'Rudergänger hält auf das Objekt im Peilstrich zu (Tonne, Bake, Leuchtfeuer, Landmarke) – bis es erreicht ist oder außer Sicht gerät (K)', () => this.take(this.centre, 'steer'));
    this.steerBtn.hidden = true;
    this.hintText = 'Ziehen zum Umsehen, Mausrad zum Vergrößern. Oben die Himmelsrichtungen, ▲ der Bug. Maßstab wie mit bloßem Auge – flache Küsten sind schmale Streifen. Fernglas (G) und Peilkompass (P) liegen im Cockpit.';
    this.hint = el('div', { class: 'pano-hint' }, this.hintText);
    this.head0 = el('div', { class: 'pano-head' }, this.title, this.takeBtn, this.steerBtn,
      btn('◀', 'nach links drehen (←)', () => this.turn(-30)), btn('Bug voraus', 'zum Bug drehen, Blick auf die Kimm', () => { this.centre = this.head; this.tilt = 0; this.render(); }), btn('▶', 'nach rechts drehen (→)', () => this.turn(30)),
      btn('−', 'weiter (weniger Vergrößerung)', () => this.zoom(1.5)), btn('+', 'enger (mehr Vergrößerung)', () => this.zoom(1 / 1.5)), close);
    this.view = el('div', { class: 'pano-view' }, this.canvas);
    this.root = el('div', { class: 'panel pano', hidden: '' }, this.head0, this.view, this.hint);
    this.wire();
  }

  get isOpen() { return !this.root.hidden; }
  /** Anzeige über dem Bild (z. B. Echolot) */
  addInstrument(e: HTMLElement) { this.view.append(e); }
  /** Knopf in der Kopfzeile vor den Drehknöpfen */
  addTool(e: HTMLElement) { this.steerBtn.after(e); }
  get binosOn() { return this.binos; }
  get compassOn() { return this.compass; }

  open(pos: V, head: number) {
    this.pos = pos; this.head = head;
    if (this.root.hidden) { this.centre = head; this.root.hidden = false; }
    this.render();
    this.canvas.focus({ preventScroll: true });
  }
  /** neuer Bootsort (Zeit verstrichen) – Blickrichtung bleibt */
  update(pos: V, head: number) { if (!this.isOpen) return; this.pos = pos; this.head = head; this.render(); }
  close() {
    if (this.root.hidden) return;
    this.root.hidden = true;
    if (this.binos) this.setBinos(false);
    if (this.compass) this.setCompass(false);
    cancelAnimationFrame(this.nightRaf); this.nightRaf = 0;
    this.onChange?.();
  }

  /** Blick (und Peilstrich) auf eine rechtweisende Richtung legen, Blick auf die Kimm – für die Demo */
  aimAt(brg: number) { this.centre = ((brg % 360) + 360) % 360; this.tilt = 0; this.render(); }
  /** Peilung mit dem Peilkompass nehmen, wie „Peilung nehmen“ */
  takeBearing() { this.take(); }
  private turn(deg: number) { this.centre = (this.centre + deg + 360) % 360; this.render(); }
  private zoom(f: number) {
    if (this.binos) this.setBinos(false);   // −/+ nehmen das Fernglas herunter
    this.fov = Math.max(6, Math.min(140, this.fov * f)); this.render();
  }
  /** Sichtfeld setzen (Grad, 6 … 140) */
  setFov(deg: number) { if (this.binos) this.setBinos(false); this.fov = Math.max(6, Math.min(140, deg)); this.render(); }
  setBinos(on: boolean) {
    if (on === this.binos) return;
    this.binos = on;
    if (on) {
      this.eyeFov = this.fov; this.fov = BINO_FOV;
      // Kimm in die Mitte der Gläser (sonst liegt sie etwas unter der Bildmitte)
      const { W, H, scaleH } = this.lay;
      this.tilt = ((H - scaleH) * 0.12) / (W / (this.fov * D2R)) / D2R;
    } else { this.fov = this.eyeFov; this.tilt = 0; }
    this.render(); this.onChange?.();
  }
  setCompass(on: boolean) {
    if (on === this.compass) return;
    this.compass = on;
    this.canvas.classList.toggle('compass', on);
    this.takeBtn.hidden = !this.compass || !this.h.onBearing;
    this.steerBtn.hidden = !this.compass || !this.h.onSteer;
    this.say(on ? `Peilkompass: Objekt oder Landkante mit dem senkrechten Strich anvisieren (Pfeiltasten 1°, mit Umschalt 0,2°; ↑↓ Blick heben/senken; Klick richtet aus), dann „Peilung nehmen“ oder Enter${this.h.onSteer ? ' – oder „Darauf zuhalten“ (K)' : ''}.` : '');
    this.render(); this.onChange?.();
  }
  /** Fokus ins Bild, damit die Tasten wirken */
  focus() { this.canvas.focus({ preventScroll: true }); }
  /** kurzer Hinweis unter dem Bild; leer: wieder der Standardtext */
  private say(text: string, ms = 0) {
    clearTimeout(this.hintTimer);
    this.hint.textContent = text || this.hintText;
    if (ms) this.hintTimer = window.setTimeout(() => this.say(this.compass ? 'Peilkompass: nächstes Objekt anvisieren und peilen – oder P zum Weglegen.' : ''), ms);
  }

  /** Peilung auf das Objekt im Fadenkreuz */
  /** mode: peilen, nur zeigen, wo es in der Karte liegt (Hilfe), oder darauf zuhalten */
  private take(aim = this.centre, mode: 'peil' | 'reveal' | 'steer' = 'peil') {
    const reveal = mode === 'reveal';
    if (reveal ? !this.h.onReveal : !this.compass || !(mode === 'steer' ? this.h.onSteer : this.h.onBearing)) return;
    this.applyFog();
    const P = this.h.proj, lon0 = P.lon(this.pos[0]), lat0 = P.lat(this.pos[1]), cosLat = Math.cos(lat0 * D2R);
    const W = Math.max(200, this.canvas.clientWidth), tol = Math.max(0.25, (6 * this.fov) / W);
    const mPerMm = 1852 / P.mmPerNm(this.pos[1]);
    // Bildlage aus dem aktuellen Blick (das letzte Zeichnen kann nach schnellem Schwenken noch ausstehen)
    const night = !!this.h.night?.();
    const L0 = this.lay, ppr = L0.W / (this.fov * D2R), L = { ...L0, ppr, yh: L0.scaleH + (L0.H - L0.scaleH) * 0.62 - this.tilt * D2R * ppr };
    const yOf = (a: number) => L.yh - (a - DIP) * L.ppr, yMin = L.scaleH, yMax = L.H - (this.compass ? 30 : 0);
    let outOfFrame: 'oben' | 'unten' | null = null;
    const hit = this.objects(lon0, lat0, cosLat)
      .map((o) => ({ o, off: Math.abs(((o.brg - aim + 540) % 360) - 180) }))
      .filter((c) => c.off < tol && this.visible(c.o, lon0, lat0, cosLat, mPerMm))
      .filter((c) => !night || (!!c.o.m.light && !!this.h.lightSeen?.(c.o.m, c.o.brg, c.o.d / 1852)))
      .filter((c) => {
        // man muss es auch im Bild haben: zu nah unter der Kimm erst den Blick senken
        const yTop = yOf(elev(c.o.ground + topOf(c.o.m), c.o.d)), yBot = yOf(elev(c.o.ground, c.o.d));
        const inFrame = yBot > yMin && yTop < yMax;
        if (!inFrame) outOfFrame = yBot <= yMin ? 'oben' : 'unten';
        return inFrame;
      })
      .sort((a, b) => a.off - b.off || a.o.d - b.o.d)[0];
    const fmt = String(this.mwAt(aim)).padStart(3, '0');
    const nameOf = (o: Obj) => night ? `Feuer ${NIGHT_NAME[this.h.lightSeen?.(o.m, o.brg, o.d / 1852) ?? 'W'] ?? ''}`.trim() : seenAs(o.m);
    if (mode === 'steer') {
      if (!hit) { this.say(outOfFrame ? 'Das Objekt ist nicht im Bild – Blick heben oder senken.' : night ? 'Nachts nur auf ein Feuer zuhalten – den Strich genau darauf setzen.' : 'Im Peilstrich ist kein Objekt, auf das man zuhalten kann – Tonne, Bake, Leuchtfeuer oder Landmarke anvisieren.', 5000); return; }
      this.h.onSteer!({ at: [hit.o.m.lon, hit.o.m.lat], mark: hit.o.m, label: nameOf(hit.o) });
      this.say(`Rudergänger hält darauf zu: ${nameOf(hit.o)}.`, 5000);
      return;
    }
    if (hit && reveal) {
      this.h.onReveal!({ at: [hit.o.m.lon, hit.o.m.lat], mark: hit.o.m, label: nameOf(hit.o) });
      this.say(`Hilfe: ${nameOf(hit.o)} – in der Karte markiert.`, 5000);
      return;
    }
    if (hit) {
      const label = nameOf(hit.o);
      this.h.onBearing!({ aim: this.centre, at: [hit.o.m.lon, hit.o.m.lat], mark: hit.o.m, label });
      this.say(`${label} gepeilt: ${fmt}° – steht im Logbuch. Welches Objekt ist es in der Karte?`, 6000);
      return;
    }
    // eine Kante ist schärfer als ein Objekt: engere Toleranz
    const edge = night ? null : this.edgeAt(aim, Math.max(0.1, (3 * this.fov) / W), lon0, lat0, cosLat, mPerMm, yOf, yMin, yMax);
    if (edge && reveal) {
      this.h.onReveal!({ at: edge.at, mark: null, label: edge.label });
      this.say(`Hilfe: ${edge.label} – in der Karte markiert.`, 5000);
      return;
    }
    if (reveal) { this.say(night ? 'Hilfe: dort ist kein Feuer zu sehen.' : 'Hilfe: dort ist kein Objekt und keine Landkante zu erkennen.', 4000); return; }
    if (night && !hit) { this.say('Nachts ist nur ein Feuer peilbar – den Peilstrich genau auf ein Feuer setzen; es darf gerade dunkel sein.', 5000); return; }
    if (edge) {
      this.h.onBearing!({ aim: this.centre, at: edge.at, mark: null, label: edge.label });
      this.say(`${edge.label} gepeilt: ${fmt}° – steht im Logbuch. Welche Küste ist es in der Karte?`, 6000);
      return;
    }
    this.say(outOfFrame === 'unten' ? 'Das Objekt liegt unterhalb des Bildes – mit ↓ oder Ziehen nach oben den Blick senken.'
      : outOfFrame === 'oben' ? 'Das Objekt liegt oberhalb des Bildes – mit ↑ oder Ziehen nach unten den Blick heben.'
      : 'Im Peilstrich ist nichts Peilbares – genau auf Turm, Windrad, Leuchtfeuer, Tonne oder eine Landkante zielen; das Fernglas hilft.', 5000);
  }

  /** nächstes sichtbares Land in Richtung brg (m); Infinity: nur Wasser bis zur Kimm */
  private landD(brg: number, lon0: number, lat0: number, cosLat: number, mPerMm: number) {
    const s = this.castRay(brg, lon0, lat0, cosLat, mPerMm).find((r) => r.a1 > DIP + 1e-5);
    return s ? s.d : Infinity;
  }
  /** Landkante im Peilstrich: dort springt das nächste Land von nah auf fern (oder auf freies Wasser) */
  private edgeAt(aim: number, tol: number, lon0: number, lat0: number, cosLat: number, mPerMm: number, yOf: (a: number) => number, yMin: number, yMax: number) {
    const st = Math.max(0.02, Math.min(0.1, this.fov / this.lay.W)), n = Math.ceil(tol / st);
    const ds: { b: number; d: number }[] = [];
    for (let k = -n; k <= n; k++) { const b = aim + k * st; ds.push({ b, d: this.landD(b, lon0, lat0, cosLat, mPerMm) }); }
    let best: { off: number; b: number; d: number; left: boolean } | null = null;
    for (let i = 0; i + 1 < ds.length; i++) {
      const a = ds[i], c = ds[i + 1], near = Math.min(a.d, c.d), far = Math.max(a.d, c.d);
      if (!Number.isFinite(near) || far < near * 1.6 + 300) continue;
      const land = a.d < c.d ? a : c, off = Math.abs((a.b + c.b) / 2 - aim);
      // Land rechts vom Sprung: linke Kante
      if (!best || off < best.off) best = { off, b: land.b, d: land.d, left: land === c };
    }
    if (!best) return null;
    // die Kante muss im Bild sein (Kimm nicht aus dem Bild geschwenkt)
    const y = yOf(elev(1, best.d));
    if (y < yMin || y > yMax) return null;
    const br = best.b * D2R, lat = lat0 + (best.d * Math.cos(br)) / 111320, lon = lon0 + (best.d * Math.sin(br)) / (111320 * cosLat);
    return { at: [lon, lat] as [number, number], label: best.left ? 'linke Landkante' : 'rechte Landkante' };
  }
  private mwAt(trueBrg: number) { return Math.round((((trueBrg - (this.h.variation?.() ?? 0)) % 360) + 360) % 360) % 360; }
  /** von pos (Karten-mm) aus frei zu sehen: über der Kimm, nicht hinter Land (für den Ausguck) */
  sees(pos: V, m: Mark) {
    this.applyFog();
    const P = this.h.proj, lon0 = P.lon(pos[0]), lat0 = P.lat(pos[1]), cosLat = Math.cos(lat0 * D2R);
    const dy = (m.lat - lat0) * 111320, dx = (m.lon - lon0) * 111320 * cosLat, d = Math.hypot(dx, dy);
    const ground = m.type.startsWith('buoy') ? 0 : Math.max(0, this.h.depth.heightAt(m.lon, m.lat));
    return this.visible({ m, d, brg: (Math.atan2(dx, dy) / D2R + 360) % 360, ground }, lon0, lat0, cosLat, 1852 / P.mmPerNm(pos[1]));
  }
  /** ragt das Objekt über Kimm und davor liegendes Land hinaus? */
  private visible(o: Obj, lon0: number, lat0: number, cosLat: number, mPerMm: number) {
    if (o.d > this.sight()) return false;
    const a = elev(o.ground + topOf(o.m), o.d);
    if (a < DIP) return false;
    return !this.castRay(o.brg, lon0, lat0, cosLat, mPerMm).some((s) => s.d < o.d - 40 && s.a1 > a);
  }

  private wire() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      const sx = e.clientX, sy = e.clientY, c0 = this.centre, t0 = this.tilt, w = c.clientWidth;
      let moved = false;
      const mv = (ev: PointerEvent) => {
        if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 3) moved = true;
        if (!moved) return;
        this.centre = (c0 - ((ev.clientX - sx) / w) * this.fov + 720) % 360;
        this.setTilt(t0 + ((ev.clientY - sy) / w) * this.fov);   // Bild nach oben ziehen = Blick senken
      };
      const up = (ev: PointerEvent) => {
        c.removeEventListener('pointermove', mv); c.removeEventListener('pointerup', up);
        if (moved) return;
        const r = c.getBoundingClientRect(), rel = ((ev.clientX - r.left) / w - 0.5) * this.fov;
        // Hilfe: Shift-Klick zeigt das Objekt in der Karte
        if (ev.shiftKey) { this.take((this.centre + rel + 360) % 360, 'reveal'); return; }
        // mit dem Peilkompass richtet ein Klick das Fadenkreuz auf die Stelle aus
        if (this.compass) this.turn(rel);
      };
      c.addEventListener('pointermove', mv); c.addEventListener('pointerup', up);
    });
    c.addEventListener('wheel', (e) => { e.preventDefault(); if (!this.binos) this.zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15); }, { passive: false });
    c.addEventListener('keydown', (e) => {
      const step = this.compass ? (e.shiftKey ? 0.2 : 1) : e.shiftKey ? 1 : 10;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); this.turn((e.key === 'ArrowLeft' ? -1 : 1) * step); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); this.setTilt(this.tilt + (e.key === 'ArrowDown' ? 1 : -1) * (this.compass || e.shiftKey ? 1 : 3)); }
      else if (e.key === 'g' || e.key === 'G') { e.preventDefault(); e.stopPropagation(); this.setBinos(!this.binos); }
      else if (e.key === 'p' || e.key === 'P') { e.preventDefault(); e.stopPropagation(); this.setCompass(!this.compass); }
      else if ((e.key === 'k' || e.key === 'K') && this.compass) { e.preventDefault(); e.stopPropagation(); this.take(this.centre, 'steer'); }
      else if (e.key === 'Enter' && this.compass) { e.preventDefault(); e.stopPropagation(); this.take(); }
      else if (e.key === '+' || e.key === '-') { e.preventDefault(); e.stopPropagation(); this.zoom(e.key === '+' ? 1 / 1.5 : 1.5); }
      else if (e.key === 'Escape') { e.stopPropagation(); this.close(); }
    });
    new ResizeObserver(() => this.render()).observe(c);
  }

  /** Sichtweite (m): im Nebel kurz, sonst bis zur Geländegrenze */
  private sight() { return this.h.fog?.() ?? MAX_D; }
  private applyFog() { const f = this.h.fog?.(); hazeC = f ? FOG : HAZE; hazeD = f ? f / 3 : 9000; }

  private setTilt(v: number) { this.tilt = Math.max(-8, Math.min(40, v)); this.render(); }

  private render() {
    if (this.frame || this.root.hidden) return;
    this.frame = requestAnimationFrame(() => { this.frame = 0; this.draw(); });
  }

  // ── Zeichnen ──
  private draw() {
    const c = this.canvas, W = Math.max(200, c.clientWidth), H = Math.max(120, c.clientHeight), dpr = devicePixelRatio || 1;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);   // die Skala oben ist halbdurchsichtig – nichts vom letzten Bild durchscheinen lassen
    const P = this.h.proj, lon0 = P.lon(this.pos[0]), lat0 = P.lat(this.pos[1]);
    const ppr = W / (this.fov * D2R);                 // Pixel je Radiant
    const scaleH = 26, yh = scaleH + (H - scaleH) * 0.62 - this.tilt * D2R * ppr;  // Kimm etwas über der Mitte, mit dem Blick nach unten wandert sie hoch
    this.lay = { W, H, scaleH, yh, ppr };
    const yOf = (a: number) => yh - (a - DIP) * ppr;
    const brgOf = (x: number) => this.centre + (x / W - 0.5) * this.fov;
    this.applyFog();
    const fog = this.h.fog?.() ?? null;
    this.title.textContent = `Rundumblick${this.h.night?.() ? ' bei Nacht' : fog ? ' im Nebel' : ''} · Blick ${relName(this.centre - this.head)}, etwa ${POINTS[Math.round((((this.centre % 360) + 360) % 360) / 22.5) % 16]} · ${this.binos ? 'Fernglas 7×50' : `Sichtfeld ${Math.round(this.fov)}°`}`;

    // Himmel und See (nachts: fast schwarz, über der Kimm ein Rest Restlicht)
    const night = !!this.h.night?.();
    const sky = g.createLinearGradient(0, scaleH, 0, yh);
    if (night) { sky.addColorStop(0, '#02040a'); sky.addColorStop(0.8, '#0a1320'); sky.addColorStop(1, '#13202f'); }
    else if (fog) { sky.addColorStop(0, '#a9b1b5'); sky.addColorStop(1, '#bcc3c6'); }
    else { sky.addColorStop(0, '#8fb6db'); sky.addColorStop(0.75, '#c3d6e6'); sky.addColorStop(1, '#dde6ec'); }
    g.fillStyle = sky; g.fillRect(0, scaleH, W, yh - scaleH);
    const sea = g.createLinearGradient(0, yh, 0, H);
    if (night) { sea.addColorStop(0, '#0b131c'); sea.addColorStop(0.1, '#060b11'); sea.addColorStop(1, '#020407'); }
    else if (fog) { sea.addColorStop(0, '#bcc3c6'); sea.addColorStop(0.25, '#8d9a9f'); sea.addColorStop(1, '#4a5d66'); }
    else { sea.addColorStop(0, '#8ea6b6'); sea.addColorStop(0.08, '#5f8096'); sea.addColorStop(1, '#2c4f66'); }
    g.fillStyle = sea; g.fillRect(0, yh, W, H - yh);
    // leichte Wellenstriche, perspektivisch dichter zur Kimm
    g.strokeStyle = night ? 'rgba(160,190,220,0.035)' : 'rgba(255,255,255,0.10)'; g.lineWidth = 1;
    for (let k = 1; k < 26; k++) {
      const y = yh + (H - yh) * Math.pow(k / 26, 1.8);
      g.beginPath();
      for (let x = 0; x < W; x += 6) { const b = brgOf(x); const wv = Math.sin(b * 7 + k * 3.1) * Math.sin(b * 2.3 + k); if (wv > 0.55) { g.moveTo(x, y); g.lineTo(x + 4 + k * 0.4, y); } }
      g.stroke();
    }

    // Gelände: je Bildspalte einen Strahl vom Boot; von vorn nach hinten nur das zeichnen, was über das Nähere hinausragt.
    // Strahlen werden für Bootsort und Auflösung gepuffert – beim Umsehen kommen nur neue Richtungen dazu.
    const spans: Span[] = [];
    const mPerMm = 1852 / P.mmPerNm(this.pos[1]);
    if (!this.places) {
      this.places = this.h.data.places.filter((p) => p.kind === 'town' || p.kind === 'village' || p.kind === 'hamlet')
        .map((p) => ({ x: P.x(p.lon) * mPerMm, y: P.y(p.lat) * mPerMm, r: p.kind === 'town' ? 900 : p.kind === 'village' ? 380 : 170 }));
      for (const p of this.places) for (let i = Math.floor((p.x - p.r) / 1000); i <= Math.floor((p.x + p.r) / 1000); i++) for (let j = Math.floor((p.y - p.r) / 1000); j <= Math.floor((p.y + p.r) / 1000); j++) {
        const k = `${i},${j}`; if (!this.placeGrid.has(k)) this.placeGrid.set(k, []); this.placeGrid.get(k)!.push(p);
      }
    }
    const res = this.fov / W, key = `${this.pos[0].toFixed(3)},${this.pos[1].toFixed(3)},${res.toFixed(5)},${fog ?? ''}`;
    if (key !== this.rayKey) { this.rays.clear(); this.rayKey = key; }
    const cosLat = Math.cos(lat0 * D2R);
    for (let x = 0; x < W; x++) {
      const ri = Math.round(brgOf(x) / res);
      let ray = this.rays.get(ri);
      if (!ray) { ray = this.castRay(ri * res, lon0, lat0, cosLat, mPerMm); this.rays.set(ri, ray); }
      for (const r of ray) spans.push({ x, ...r });
    }
    // von hinten nach vorn zeichnen, Objekte im richtigen Abstand dazwischen
    const objs = this.objects(lon0, lat0, cosLat);
    type Item = { d: number; draw: () => void };
    // nachts ist Land nur eine dunkle Silhouette, die sich kaum vom Himmel abhebt
    const nightCol = (d: number) => { const f = Math.min(1, d / 15000); return `rgb(${Math.round(3 + 9 * f)},${Math.round(5 + 13 * f)},${Math.round(8 + 20 * f)})`; };
    const items: Item[] = spans.map((s) => ({ d: s.d, draw: () => { g.fillStyle = night ? nightCol(s.d) : s.col; const y1 = yOf(s.a1), y0 = Math.min(H, yOf(Math.max(s.a0, -1))); g.fillRect(s.x, y1, 1.02, Math.max(0.6, y0 - y1)); } }));
    const lights: typeof this.nightLights = [];
    for (const o of objs) {
      let rel = ((o.brg - this.centre + 540) % 360) - 180;
      const x = W / 2 + (rel / this.fov) * W;
      if (x < -60 || x > W + 60) continue;
      if (!night) { items.push({ d: o.d, draw: () => this.drawObj(g, o, x, yOf, ppr) }); continue; }
      // nachts: nur Feuer, die in Tragweite und im eigenen Sektor liegen und nicht hinter Land stehen
      const c = o.m.light ? this.h.lightSeen?.(o.m, o.brg, o.d / 1852) : null;
      if (!c || !this.visible(o, lon0, lat0, cosLat, mPerMm)) continue;
      const seq = lightSequence(o.m.light!), per = seq.reduce((a, b) => a + b, 0) || 1;
      const near = Math.max(0.15, 1 - o.d / 1852 / 16);
      lights.push({ x, y: yOf(elev(o.ground + topOf(o.m), o.d)), glow: NIGHT_GLOW[c] ?? NIGHT_GLOW.W, seq,
        phase: hash(Math.round(o.m.lon * 1e4), Math.round(o.m.lat * 1e4), 7) * per, size: (1.2 + 2.2 * near) * Math.min(2.2, Math.sqrt(45 / this.fov)) });
    }
    // andere Fahrzeuge: am Tag Silhouette mit Signalkörpern, nachts ihre Lichter, im Nebel erst nah zu sehen
    for (const v of this.h.fahrzeuge?.() ?? []) {
      if (fog !== null && v.d > fog) continue;
      const rel = ((v.brg - this.centre + 540) % 360) - 180, x = W / 2 + (rel / this.fov) * W;
      if (x < -200 || x > W + 200) continue;
      const asp = aspekt(v.kurs, v.brg + 180), k = ppr / v.d;
      // Lage eines Punkts am Fahrzeug (längs lx, quer ly in m) quer zur Sichtlinie → Bildpunkte
      const quer = (lx: number, ly: number) => { const a = (v.kurs - v.brg) * D2R; return (lx * Math.sin(a) + ly * Math.cos(a)) * k; };
      if (night) {
        for (const l of v.typ.lichter) {
          if (!sichtbar(l, asp)) continue;
          const lx = l.x * v.typ.laenge, ly = (l.y ?? 0) * Math.max(2, v.typ.laenge / 8);
          // Modell: Abstände der Lichter gespreizt (kleine Fahrzeuge dreifach, große anderthalbfach) – sonst verschmelzen sie
          // schon auf eine halbe Meile zu einem Punkt
          const y0 = yOf(elev(0, v.d)), E = v.typ.laenge > 50 ? 1.5 : 3;
          lights.push({ x: x + quer(lx, ly) * E, y: y0 - (y0 - yOf(elev(l.h, v.d))) * E, glow: NIGHT_GLOW[l.f], seq: [], phase: 0, size: Math.max(1, Math.min(2.6, 2 * (1 - v.d / 1852 / 8))) * Math.min(2, Math.sqrt(45 / this.fov)) });
        }
      } else items.push({ d: v.d, draw: () => zeichneFahrzeug(g, v.typ, x, (h) => yOf(elev(h, v.d)), k, quer, asp) });
    }
    items.sort((a, b) => b.d - a.d);
    for (const it of items) it.draw();
    this.nightLights = lights;

    // Himmelsrichtungen oben (keine Gradzahlen – die liefert erst der Peilkompass)
    g.fillStyle = 'rgba(12,24,36,0.88)'; g.fillRect(0, 0, W, scaleH);
    g.strokeStyle = '#cfe0ee'; g.textAlign = 'center';
    g.beginPath();
    const first = Math.ceil(brgOf(0) / 22.5), last = Math.floor(brgOf(W) / 22.5);
    for (let i = first; i <= last; i++) {
      const b = i * 22.5, x = ((b - brgOf(0)) / this.fov) * W, k = ((i % 16) + 16) % 16, main = k % 2 === 0, cardinal = k % 4 === 0;
      g.moveTo(x + 0.5, scaleH); g.lineTo(x + 0.5, scaleH - (cardinal ? 9 : main ? 7 : 4));
      if (main || this.fov < 100) {
        g.font = `${cardinal ? 700 : main ? 600 : 400} ${cardinal ? 13 : 11}px Inter, system-ui, sans-serif`;
        g.fillStyle = cardinal ? '#ffffff' : main ? '#cfe0ee' : '#8fa6bd';
        g.fillText(POINTS[k], x, 13);
      }
    }
    g.stroke();
    // Bug
    const relH = ((this.head - this.centre + 540) % 360) - 180;
    if (Math.abs(relH) < this.fov / 2) {
      const x = W / 2 + (relH / this.fov) * W;
      g.fillStyle = '#ffd34d'; g.beginPath(); g.moveTo(x, scaleH - 10); g.lineTo(x - 5, scaleH); g.lineTo(x + 5, scaleH); g.closePath(); g.fill();
    }
    if (night) {
      // Bild ohne Feuer merken; die Feuer zeichnet der Takt darüber
      if (!this.nightBg) this.nightBg = document.createElement('canvas');
      const bg = this.nightBg; bg.width = c.width; bg.height = c.height;
      bg.getContext('2d')!.drawImage(c, 0, 0);
      this.drawLights(g, W, H, scaleH, yh);
      if (!this.nightRaf) this.nightTick();
    } else if (this.binos) this.drawBinos(g, W, H, scaleH);
    if (!night && this.compass) this.drawCompass(g, W, H, scaleH, yh);
  }

  /** nachts: Feuer im Takt über das gemerkte Bild; Fernglas und Kompass obenauf */
  private drawLights(g: CanvasRenderingContext2D, W: number, H: number, scaleH: number, yh: number) {
    const t = performance.now() / 1000;
    for (const l of this.nightLights) {
      if (!litAt(l.seq, t + l.phase)) continue;
      const r = l.size * 5, halo = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, r);
      halo.addColorStop(0, l.glow); halo.addColorStop(0.18, l.glow); halo.addColorStop(0.45, l.glow + '40'); halo.addColorStop(1, l.glow + '00');
      g.fillStyle = halo; g.beginPath(); g.arc(l.x, l.y, r, 0, 7); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(l.x, l.y, Math.max(0.8, l.size * 0.55), 0, 7); g.fill();
      // Glitzern auf dem Wasser darunter
      if (l.y < yh + 4) { g.fillStyle = l.glow + '22'; g.fillRect(l.x - l.size * 0.6, yh + 1, l.size * 1.2, Math.min(H - yh, 10 + l.size * 8)); }
    }
    if (this.binos) this.drawBinos(g, W, H, scaleH);
    if (this.compass) this.drawCompass(g, W, H, scaleH, yh);
  }
  private nightTick() {
    this.nightRaf = requestAnimationFrame(() => {
      this.nightRaf = 0;
      if (this.root.hidden || !this.h.night?.() || !this.nightBg) return;
      const c = this.canvas, g = c.getContext('2d')!, dpr = devicePixelRatio || 1, L = this.lay;
      if (this.frame) { this.nightTick(); return; }   // gleich wird ohnehin neu gezeichnet
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.nightBg, 0, 0);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.drawLights(g, L.W, L.H, L.scaleH, L.yh);
      this.nightTick();
    });
  }

  /** Handpeilkompass: senkrechter Peilstrich und missweisende Rose unten */
  private drawCompass(g: CanvasRenderingContext2D, W: number, H: number, scaleH: number, yh: number) {
    const cx = Math.round(W / 2) + 0.5, rh = 30, y0 = H - rh;
    g.strokeStyle = 'rgba(255,60,40,0.9)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(cx, scaleH + 4); g.lineTo(cx, yh - 14); g.moveTo(cx, yh + 14); g.lineTo(cx, y0 - 22);
    g.moveTo(cx - 10, yh); g.lineTo(cx - 4, yh); g.moveTo(cx + 4, yh); g.lineTo(cx + 10, yh); g.stroke();
    // Rose: missweisende Grade, wandert gegen die Blickrichtung
    const vr = this.h.variation?.() ?? 0, mw = this.centre - vr, pxDeg = W / this.fov;
    const span = Math.min(this.fov, 40), step = span > 20 ? 5 : 1, lab = span > 20 ? 10 : 5;
    g.fillStyle = 'rgba(14,18,22,0.92)'; g.fillRect(0, y0, W, rh);
    g.save(); g.beginPath(); g.rect(W / 2 - span * pxDeg / 2, y0, span * pxDeg, rh); g.clip();
    g.strokeStyle = '#e8e2cf'; g.fillStyle = '#e8e2cf'; g.font = '600 11px Inter, system-ui, sans-serif'; g.textAlign = 'center';
    g.beginPath();
    for (let b = Math.ceil((mw - span / 2) / step) * step; b <= mw + span / 2; b += step) {
      const x = W / 2 + (b - mw) * pxDeg, bb = ((Math.round(b) % 360) + 360) % 360, major = bb % lab === 0;
      g.moveTo(x + 0.5, y0); g.lineTo(x + 0.5, y0 + (major ? 9 : 5));
      if (major) g.fillText(String(bb).padStart(3, '0'), x, y0 + 22);
    }
    g.stroke(); g.restore();
    // Ablesestrich und Anzeige
    g.fillStyle = '#ff3c28'; g.fillRect(cx - 1, y0, 2, rh);
    const txt = `${String(this.mwAt(this.centre)).padStart(3, '0')}° mw`;
    g.font = '700 13px Inter, system-ui, sans-serif'; const tw = g.measureText(txt).width + 14;
    g.fillStyle = 'rgba(14,18,22,0.92)'; g.fillRect(cx - tw / 2, y0 - 22, tw, 20);
    g.fillStyle = '#ffe9a8'; g.textAlign = 'center'; g.fillText(txt, cx, y0 - 7);
  }

  /** Fernglas: zwei überlappende Kreise, außen dunkel */
  private drawBinos(g: CanvasRenderingContext2D, W: number, H: number, scaleH: number) {
    const cy = scaleH + (H - scaleH) / 2, r = Math.min((H - scaleH) * 0.5, W * 0.2), dx = r * 0.62, x1 = W / 2 - dx, x2 = W / 2 + dx;
    g.fillStyle = '#05080b';
    for (let y = scaleH; y < H; y++) {
      const dy = y + 0.5 - cy, w = r * r - dy * dy > 0 ? Math.sqrt(r * r - dy * dy) : -1;
      if (w < 0) { g.fillRect(0, y, W, 1); continue; }
      if (x1 + w < x2 - w) { g.fillRect(0, y, x1 - w, 1); g.fillRect(x1 + w, y, x2 - x1 - 2 * w, 1); g.fillRect(x2 + w, y, W - x2 - w, 1); }
      else { g.fillRect(0, y, x1 - w, 1); g.fillRect(x2 + w, y, W - x2 - w, 1); }
    }
    // weicher Rand
    g.strokeStyle = 'rgba(5,8,11,0.55)'; g.lineWidth = 6;
    g.beginPath(); g.arc(x1, cy, r - 2, Math.PI * 0.38, Math.PI * 1.62); g.stroke();
    g.beginPath(); g.arc(x2, cy, r - 2, -Math.PI * 0.62, Math.PI * 0.62); g.stroke();
  }

  /** ein Strahl vom Boot in Richtung brg (°): sichtbare Geländestücke von vorn nach hinten */
  private castRay(brg: number, lon0: number, lat0: number, cosLat: number, mPerMm: number) {
    const P = this.h.proj, [bs, bw, bn, be] = this.h.data.bbox, out: { a0: number; a1: number; d: number; col: string }[] = [];
    const b = brg * D2R, sb = Math.sin(b), cb = Math.cos(b);
    let maxA = -1, onL = false, entry = 0;
    const maxD = Math.min(MAX_D, this.sight());
    for (let d = 12; d < maxD; d += Math.max(12, d * 0.006)) {
      const lat = lat0 + (d * cb) / 111320, lon = lon0 + (d * sb) / (111320 * cosLat);
      if (lat < bs || lat > bn || lon < bw || lon > be) break;
      if (!this.h.onLand(lon, lat)) { onL = false; continue; }
      if (!onL) { onL = true; entry = d; maxA = Math.max(maxA, elev(0, Math.min(d, HORIZON_D))); }
      // Gelände, Bewuchs, Häuser (in Metern, deterministisch nach Kartenort)
      const mx = P.x(lon) * mPerMm, my = P.y(lat) * mPerMm;
      let hgt = Math.max(0.8, this.h.depth.heightAt(lon, lat)), col: RGB;
      col = FIELD[Math.min(FIELD.length - 1, Math.floor(noise(mx, my, 700, 3) * FIELD.length * 0.999))];
      if (d - entry < 30 && hgt < 3) col = BEACH;
      const cell = this.placeGrid.get(`${Math.floor(mx / 1000)},${Math.floor(my / 1000)}`);
      const town = cell?.some((p) => (p.x - mx) ** 2 + (p.y - my) ** 2 < p.r * p.r);
      const hi = Math.floor(mx / 24), hj = Math.floor(my / 24);
      let wall = -1;   // Traufhöhe, wenn hier ein Haus steht: Wand darunter, Dach darüber
      if (town && d - entry > 25 && hash(hi, hj, 7) > 0.42) {
        // Satteldach: First in der Mitte der Parzelle
        const f = Math.abs(((mx / 24) % 1) - 0.5) * 2, eaves = 3.5 + hash(hi, hj, 8) * 3;
        wall = hgt + eaves; hgt += eaves + 3.5 * (1 - f) + 0.5;
        col = ROOF[Math.floor(hash(hi, hj, 10) * 2.99)];
      } else if (d - entry > 20) {
        // Wald mit ausgefranstem Rand und unruhigen Kronen; dazwischen einzelne Bäume und Hecken
        const n = noise(mx, my, 380, 11);
        if (n > 0.55) { const crown = noise(mx, my, 9, 12) * 0.6 + noise(mx, my, 23, 14) * 0.4; hgt += Math.min(1, (n - 0.55) / 0.06) * (10 + crown * 9); col = FOREST; }
        else if (hash(Math.floor(mx / 45), Math.floor(my / 45), 13) > 0.94) { hgt += 5 + noise(mx, my, 9, 12) * 8; col = FOREST; }
      }
      const a = elev(hgt, d);
      if (a > maxA) {
        if (wall >= 0) {
          const aw = elev(wall, d);
          if (aw > maxA) out.push({ a0: maxA, a1: Math.min(a, aw), d, col: haze(WALL, d) });
          if (a > aw) out.push({ a0: Math.max(maxA, aw), a1: a, d, col: haze(col, d) });
        } else out.push({ a0: maxA, a1: a, d, col: haze(col, d) });
        maxA = a;
      }
    }
    return out;
  }

  /** Landmarken und Seezeichen in Sichtweite */
  private objects(lon0: number, lat0: number, cosLat: number): Obj[] {
    const out: Obj[] = [];
    for (const m of this.h.data.marks) {
      const dy = (m.lat - lat0) * 111320, dx = (m.lon - lon0) * 111320 * cosLat, d = Math.hypot(dx, dy);
      const big = m.type === 'landmark' || m.type.startsWith('light');
      if (d < 15 || d > Math.min(this.sight(), big ? MAX_D : m.type.startsWith('buoy') || m.type.startsWith('beacon') ? 5600 : 0)) continue;
      const ground = m.type.startsWith('buoy') ? 0 : Math.max(0, this.h.depth.heightAt(m.lon, m.lat));
      out.push({ m, d, brg: (Math.atan2(dx, dy) / D2R + 360) % 360, ground });
    }
    return out;
  }

  /** Silhouette eines Objekts zeichnen; Maße in Metern, unten abgeschnitten von See und Kimm */
  private drawObj(g: CanvasRenderingContext2D, o: Obj, x: number, yOf: (a: number) => number, ppr: number) {
    const k = ppr / o.d;                       // Pixel je Meter in diesem Abstand
    const yBase = yOf(elev(o.ground, o.d));
    const seaClip = yOf(o.d > HORIZON_D ? DIP : elev(0, o.d));
    const m = o.m, col = (m.colour ?? '').split(';').map((c) => COLOURS[c] ?? '#888'), hz = (c: string) => haze(hex(c), o.d);
    g.save();
    g.beginPath(); g.rect(x - 400, -1e4, 800, Math.min(seaClip, yBase) + 1e4 + 0.5); g.clip();
    g.translate(x, yBase); g.scale(k, k);
    const box = (x0: number, y0: number, w: number, h: number, c: string) => { g.fillStyle = hz(c); g.fillRect(x0, -y0 - h, w, h); };
    const tri = (pts: number[], c: string) => { g.fillStyle = hz(c); g.beginPath(); g.moveTo(pts[0], -pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], -pts[i + 1]); g.closePath(); g.fill(); };
    const ball = (cx: number, cy: number, r: number, c: string) => { g.fillStyle = hz(c); g.beginPath(); g.arc(cx, -cy, r, 0, 7); g.fill(); };
    // mindestens als feiner Strich sichtbar
    const minW = 0.9 / k;
    const t = m.type;
    if (t === 'landmark' && m.cat === 'windmotor') {
      const hub = 68, rr = 40, ph = hash(Math.round(m.lon * 1e4), Math.round(m.lat * 1e4), 1) * 2.1;
      box(-Math.max(1.6, minW / 2), 0, Math.max(3.2, minW), hub, '#eef0f0');
      g.strokeStyle = hz('#eef0f0'); g.lineWidth = Math.max(1.6, minW); g.beginPath();
      for (let i = 0; i < 3; i++) { const a = ph + (i * 2 * Math.PI) / 3; g.moveTo(0, -hub); g.lineTo(Math.sin(a) * rr, -hub - Math.cos(a) * rr); }
      g.stroke();
    } else if (t === 'landmark' && (m.cat === 'chimney')) {
      box(-2, 0, 4, 60, '#9a4a3a');
    } else if (t === 'landmark' && (/kirke|kirche/i.test(m.name ?? '') || m.cat === 'church' || !m.cat)) {
      // dänische Dorfkirche: weißes Schiff mit rotem Dach, Turm mit Treppengiebel
      box(-4, 0, 26, 9, '#f1ede4'); tri([-4, 9, 22, 9, 22, 13, -4, 13], '#a5462f');
      box(-12, 0, 9, 20, '#f1ede4'); tri([-12, 20, -3, 20, -7.5, 27], '#a5462f');
    } else if (t === 'landmark' || t === 'light_major') {
      const hgt = t === 'light_major' ? 22 : 25;
      tri([-2.6, 0, 2.6, 0, 1.8, hgt, -1.8, hgt], '#f3f3f0');
      if (t === 'light_major' || m.light) { box(-2.4, hgt, 4.8, 3, '#2b2b2b'); tri([-2.4, hgt + 3, 2.4, hgt + 3, 0, hgt + 5.5], '#b22222'); }
    } else if (t === 'light_minor') {
      box(-0.9, 0, 1.8, 7, '#f3f3f0'); box(-1.1, 7, 2.2, 1.4, '#c8102e');
    } else {
      this.seamark(g, m, col, hz, box, tri, ball, minW);
    }
    g.restore();
  }

  /** Tonnen und Baken: Körper nach Form, Farben nach Muster, Toppzeichen */
  private seamark(g: CanvasRenderingContext2D, m: Mark, col: string[], hz: (c: string) => string,
    box: (x0: number, y0: number, w: number, h: number, c: string) => void, tri: (pts: number[], c: string) => void,
    ball: (cx: number, cy: number, r: number, c: string) => void, minW: number) {
    const c0 = col[0] ?? '#888', shape = m.shape ?? (m.type.startsWith('beacon') ? 'pole' : 'spar');
    // Farbbänder: waagerecht über die Höhe, senkrecht über die Breite
    const body = (x0: number, w: number, h: number) => {
      if (col.length > 1 && m.pattern === 'vertical') col.forEach((c, i) => box(x0 + (w / col.length) * i, 0, w / col.length, h, c));
      else if (col.length > 1) col.forEach((c, i) => box(x0, h - (h / col.length) * (i + 1), w, h / col.length, c));
      else box(x0, 0, w, h, c0);
      // aus der Nähe: rund schattiert, Schaum an der Wasserlinie
      if (w > minW * 6) {
        const sh = g.createLinearGradient(x0, 0, x0 + w, 0);
        sh.addColorStop(0, 'rgba(0,0,0,0.25)'); sh.addColorStop(0.3, 'rgba(255,255,255,0.18)'); sh.addColorStop(0.55, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.38)');
        g.fillStyle = sh; g.fillRect(x0, -h, w, h);
        g.fillStyle = 'rgba(235,242,245,0.55)'; g.beginPath(); g.ellipse(x0 + w / 2, 0, w * 0.68, Math.max(minW, w * 0.09), 0, 0, Math.PI * 2); g.fill();
      }
    };
    let top = 0;
    if (shape === 'spar' || shape === 'pole' || shape === 'pile' || shape === 'stake' || shape === 'tower' || shape === 'lattice') {
      const w = Math.max(shape === 'spar' ? 0.35 : 0.3, minW), hgt = shape === 'spar' ? 3.6 : 4.5;
      body(-w / 2, w, hgt); top = hgt;
    } else if (shape === 'can') { body(-0.75, 1.5, 1.6); top = 1.6; }
    else if (shape === 'conical') { tri([-0.85, 0, 0.85, 0, 0, 2], c0); top = 2; }
    else if (shape === 'spherical') { ball(0, 0.8, 0.8, c0); top = 1.6; }
    else if (shape === 'pillar') { body(-0.8, 1.6, 1.2); box(-0.25, 1.2, 0.5, 1.6, col[col.length - 1] ?? c0); top = 2.8; }
    else if (shape === 'barrel') { body(-0.8, 1.6, 1.1); top = 1.1; }
    else { body(-0.4, 0.8, 2.5); top = 2.5; }
    // Toppzeichen
    const tm = m.topmark ?? '', tc = m.type.includes('cardinal') || m.type.includes('isolated') ? '#1b1b1b' : c0;
    const s = 0.55, y = top + 0.15;
    const cone = (yb: number, up: boolean) => tri(up ? [-s, yb, s, yb, 0, yb + s * 1.6] : [-s, yb + s * 1.6, s, yb + s * 1.6, 0, yb], tc);
    if (!tm) return;
    if (tm.startsWith('2 cones')) {
      if (tm.includes('up')) { cone(y, true); cone(y + 1.1, true); }
      else if (tm.includes('down')) { cone(y, false); cone(y + 1.1, false); }
      else if (tm.includes('base')) { cone(y, false); cone(y + 0.95, true); }   // Ost
      else { cone(y, true); cone(y + 0.95, false); }                           // West: Spitze an Spitze
    } else if (tm.includes('cone')) cone(y, !tm.includes('down'));
    else if (tm === '2 spheres') { ball(0, y + 0.4, 0.4, tc); ball(0, y + 1.3, 0.4, tc); }
    else if (tm.includes('sphere')) ball(0, y + 0.45, 0.45, tc);
    else if (tm.includes('cylinder') || tm.includes('can')) box(-0.45, y, 0.9, 0.9, tc);
    else if (tm.includes('x-shape')) { g.strokeStyle = hz(tc); g.lineWidth = Math.max(0.18, minW); g.beginPath(); g.moveTo(-0.5, -y); g.lineTo(0.5, -y - 1); g.moveTo(0.5, -y); g.lineTo(-0.5, -y - 1); g.stroke(); }
    else if (tm.includes('triangle')) cone(y, !tm.includes('down'));
  }
}


/** Silhouette eines Fahrzeugs am Tag: Rumpf, Aufbau oder Segel, Mast mit Signalkörpern (Regeln 24–30) */
function zeichneFahrzeug(g: CanvasRenderingContext2D, f: Fahrzeug, x: number, y: (h: number) => number, k: number, quer: (lx: number, ly: number) => number, asp: number) {
  const L = f.laenge, bug = quer(L / 2, 0), heck = quer(-L / 2, 0), breit = Math.max(3, L / 6) * k * Math.abs(Math.cos(asp * D2R)) * 0.5;
  const x0 = x + Math.min(bug, heck) - breit, x1 = x + Math.max(bug, heck) + breit, hRumpf = Math.max(1.5, L / 14), w = y(0);
  g.save();
  g.fillStyle = f.art === 'gross' ? '#3a3f45' : f.art === 'fischer' ? '#2d5a7a' : f.art === 'segel' ? '#f4f4f0' : '#e9e6df';
  g.strokeStyle = '#30353a'; g.lineWidth = 0.8;
  g.beginPath(); g.moveTo(x0, w); g.lineTo(x1, w); g.lineTo(x1 + (bug > heck ? 2 : 0), y(hRumpf)); g.lineTo(x0 - (bug < heck ? 2 : 0), y(hRumpf)); g.closePath(); g.fill(); g.stroke();
  // Aufbau bzw. Segel
  const xm = x + quer(f.art === 'segel' ? 0.05 * L : -0.15 * L, 0), mast = f.art === 'segel' ? L * 1.3 : f.art === 'gross' ? L / 6 : L / 3;
  if (f.art === 'segel') {
    if (f.id === 'segler') { g.fillStyle = '#fbfaf5'; g.beginPath(); g.moveTo(xm, y(hRumpf + 1)); g.lineTo(xm, y(mast)); g.lineTo(xm + (bug > heck ? -1 : 1) * Math.max(4, L * 0.45 * k), y(hRumpf + 1)); g.closePath(); g.fill(); g.stroke(); }
  } else {
    g.fillStyle = f.art === 'gross' ? '#d9d6cf' : '#f1efe9';
    const ax = x + quer(-0.3 * L, 0), bx = x + quer(0.05 * L, 0);
    g.fillRect(Math.min(ax, bx) - 1, y(hRumpf + L / 18), Math.abs(bx - ax) + 2, y(hRumpf) - y(hRumpf + L / 18)); g.strokeRect(Math.min(ax, bx) - 1, y(hRumpf + L / 18), Math.abs(bx - ax) + 2, y(hRumpf) - y(hRumpf + L / 18));
  }
  g.strokeStyle = '#30353a'; g.lineWidth = 1; g.beginPath(); g.moveTo(xm, y(hRumpf)); g.lineTo(xm, y(mast)); g.stroke();
  // Signalkörper untereinander, oben am Mast (Größe nach Regel: Ball 0,6 m – hier etwas größer, damit man sie sieht)
  const s = Math.max(3, 1.2 * k);
  let top = y(mast) + s * 0.6;
  for (const kk of f.koerper) { koerper(g, kk, xm, top, s); top += s * 1.5; }
  g.restore();
}
function koerper(g: CanvasRenderingContext2D, k: Koerper, x: number, y: number, s: number) {
  g.fillStyle = '#111'; g.beginPath();
  if (k === 'ball') g.arc(x, y, s / 2, 0, 7);
  else if (k === 'kegel-oben') { g.moveTo(x, y - s / 2); g.lineTo(x + s / 2, y + s / 2); g.lineTo(x - s / 2, y + s / 2); }
  else if (k === 'kegel-unten') { g.moveTo(x, y + s / 2); g.lineTo(x + s / 2, y - s / 2); g.lineTo(x - s / 2, y - s / 2); }
  else if (k === 'zylinder') g.rect(x - s / 3, y - s / 2, (2 * s) / 3, s);
  else { g.moveTo(x, y - s / 2); g.lineTo(x + s / 3, y); g.lineTo(x, y + s / 2); g.lineTo(x - s / 3, y); }
  g.closePath(); g.fill();
}
