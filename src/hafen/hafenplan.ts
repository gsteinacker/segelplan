// Hafenplan: Skizze des Hafens von oben, Norden oben, das eigene Boot fährt live mit (Taste 4 oder Knopf 🗺 Plan).
// Gezeichnet wird, was auch die Simulation kennt: Land, Molen, Stege, Dalben, Nachbarboote, Seezeichen, Feuer und Tiefen.
// Darstellung wie in Seekarten (INT 1) und mit denselben Farben wie im Kartentisch (COL in karte/chart.ts): Land gelblich,
// Wasser je flacher, desto dunkler blau, ab 10 m weiß, Tiefenlinien 2/5/10 m, Tiefenzahlen mit tiefgestellten Dezimetern, Feuer
// mit magentafarbenem Lichtkegel. Dazu wie auf elektronischen Karten eine kräftige Linie an der Grenze fürs eigene Boot.

import { el } from '../ui/controls';
import { istMausrad } from '../ui/mausrad';
import { ausDybdemodel, ausRws, boatPoly, depthAt, type DepthGrid, type Feuer, type Harbor, type Task } from './harbor';
import type { BoatPreset } from '../model/types';

type Zone = NonNullable<Task['zone']>;
const RAND = 10; // m um den Hafen herum

const FARBE = {
  t2: [143, 195, 223], t5: [182, 216, 234], t10: [217, 235, 243], tief: [255, 255, 255],
  land: '#efd998', mole: '#d8cdb0', steg: '#c9b48a', haus: '#cfae6a', rand: '#5e4b26',
  linie: '#4e7fa0', grenze: '#1d4f86', tinte: '#1b1b1b', magenta: '#b0167a',
  boot: '#e3e6ea', boje: '#ff8a3d', eigen: '#ff3b5c', ziel: '#1f8a3a', fels: '#8a3c8a',
  rot: '#d22a1e', gruen: '#1f8a3a', gelb: '#f2c200', sonst: '#1b1b1b',
} as const;
const TIEFENLINIEN = [2, 5, 10];
const tiefenfarbe = (d: number) => (d < 2 ? FARBE.t2 : d < 5 ? FARBE.t5 : d < 10 ? FARBE.t10 : FARBE.tief);
/** Kennung wie in der Karte, z. B. „Oc(2)G.6s“ */
const kennungText = (f: Feuer) => `${f.kennung.char ?? 'F'}${f.kennung.group ? `(${f.kennung.group})` : ''}${f.sektoren?.length ? [...new Set(f.sektoren.map((x) => x.farbe))].join('') : f.farbe}${f.kennung.period ? `.${String(f.kennung.period).replace('.', ',')}s` : ''}`;

export interface Hafenplan {
  root: HTMLElement;
  readonly offen: boolean;
  umschalten(an?: boolean): void;
  setHafen(h: Harbor, tiefgang: number): void;
  setZone(z: Zone | null): void;
  /** Skizze mit der eigenen Zeichnung aus den Optionen */
  male(): void;
  /** eigenes Boot zeichnen; nur wenn der Plan offen ist */
  zeichne(boot: BoatPreset, s: { x: number; y: number; psi: number }): void;
}

type Rahmen = { x0: number; y0: number; x1: number; y1: number };
/** Dieselbe Skizze für einen anderen Zweck (Rückblick): eigener Ausschnitt, eigene Zeichnung darüber, Bedienung darunter */
export interface PlanOptionen {
  id?: string; zeichen?: string; titel?: string; taste?: string;
  /** höchstens dieser Teil der Fensterhöhe */
  maxHoehe?: number;
  ausschnitt?: () => Rahmen;
  male?: (c: CanvasRenderingContext2D, px: (x: number) => number, py: (y: number) => number) => void;
  /** Knöpfe im Kopf, Bedienung unter dem Bild */
  kopf?: HTMLElement; unten?: HTMLElement;
}

export function hafenplan(onToggle?: (offen: boolean) => void, opt: PlanOptionen = {}): Hafenplan {
  const name = opt.titel ?? 'Hafenplan', taste = opt.taste ?? '4';
  const canvas = el('canvas', { 'aria-hidden': 'true' }) as HTMLCanvasElement;
  const titel = el('b', {});
  const fuss = el('small', { class: 'hp-fuss' });
  const zu = el('button', { type: 'button', class: 'ghost hp-zu', 'aria-label': `${name} schließen (${taste})`, title: `Schließen (${taste} oder Esc)` }, '✕');
  const lupe = (z: string, t: string, f: () => void) => { const b = el('button', { type: 'button', class: 'ghost', title: t, 'aria-label': t }, z); b.addEventListener('click', f); return b; };
  const zumBoot = lupe('⌖', 'Karte wieder dem Boot folgen lassen', () => { mitte = null; neu = true; });
  const lupen = opt.male ? [] : [zumBoot, lupe('−', 'Karte verkleinern (auch Mausrad oder zwei Finger)', () => zoome(1 / 1.6)), lupe('+', 'Karte vergrößern (auch Mausrad oder zwei Finger)', () => zoome(1.6))];
  zumBoot.hidden = true;
  const root = el('div', { id: opt.id ?? 'hafenplan', class: 'panel hplan', role: 'dialog', 'aria-label': name, hidden: '' },
    el('div', { class: 'hp-kopf' }, el('span', {}, `${opt.zeichen ?? '🗺'} `), titel, el('span', { class: 'grow' }), ...lupen, ...(opt.kopf ? [opt.kopf] : []), zu), canvas, ...(opt.unten ? [opt.unten] : []), fuss);
  const grund = document.createElement('canvas');
  let h: Harbor | null = null, tiefgang = 1.5, zone: Zone | null = null, neu = true, offen = false;
  // Weltausschnitt und Maßstab
  let x0 = 0, y1 = 0, mpp = 1, dpr = 1;
  // Zoom: 1 = ganzer Hafen. Der Ausschnitt folgt dem Boot, bis jemand ihn verschiebt (mitte)
  let zoom = 1, mitte: [number, number] | null = null, bootsort: [number, number] = [0, 0], cw = 0, ch = 0;
  const px = (x: number) => (x - x0) / mpp, py = (y: number) => (y1 - y) / mpp;

  /** um den Faktor vergrößern; mit Bildpunkt (ax, ay) bleibt die Stelle darunter liegen */
  function zoome(f: number, ax?: number, ay?: number) {
    const wx = x0 + (ax ?? cw / 2) * mpp, wy = y1 - (ay ?? ch / 2) * mpp, vor = zoom;
    // höchstens 16fach und nicht feiner als 0,1 m je Bildpunkt
    zoom = Math.max(1, Math.min(16, mpp * zoom / 0.1, zoom * f));
    if (zoom === 1) mitte = null;
    else if (ax !== undefined && ay !== undefined) { const m = mpp * vor / zoom; mitte = [wx - (ax - cw / 2) * m, wy + (ay - ch / 2) * m]; }
    neu = true;
  }
  if (!opt.male) {
    canvas.style.touchAction = 'none';
    const finger = new Map<number, [number, number]>();
    const ort = (e: MouseEvent): [number, number] => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = ort(e); zoome(istMausrad(e) ? (e.deltaY < 0 ? 1.25 : 0.8) : Math.exp(-e.deltaY * 0.01), x, y); }, { passive: false });
    canvas.addEventListener('pointerdown', (e) => { if (e.button) return; finger.set(e.pointerId, ort(e)); canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      const alt = finger.get(e.pointerId); if (!alt) return;
      const jetzt = ort(e), anderer = [...finger].find(([id]) => id !== e.pointerId)?.[1];
      finger.set(e.pointerId, jetzt);
      if (anderer) {
        const vor = Math.hypot(alt[0] - anderer[0], alt[1] - anderer[1]), nach = Math.hypot(jetzt[0] - anderer[0], jetzt[1] - anderer[1]);
        if (vor > 5) { zoome(nach / vor, (jetzt[0] + anderer[0]) / 2, (jetzt[1] + anderer[1]) / 2); if (offen && h) grundZeichnen(); }
      } else if (zoom > 1) { mitte = [x0 + cw / 2 * mpp - (jetzt[0] - alt[0]) * mpp, y1 - ch / 2 * mpp + (jetzt[1] - alt[1]) * mpp]; grundZeichnen(); }
    });
    for (const n of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(n, (e) => finger.delete(e.pointerId));
  }

  function umschalten(an = !offen) {
    offen = an;
    root.hidden = !an;
    if (an) neu = true;
    onToggle?.(an);
  }
  zu.addEventListener('click', () => umschalten(false));

  function poly(c: CanvasRenderingContext2D, pts: [number, number][], zu = true) {
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(px(x), py(y)) : c.moveTo(px(x), py(y))));
    if (zu) c.closePath();
  }

  /** Tiefenlinie: Raster im Bild alle 3 px abgetastet, je Quadrat die Schnittpunkte verbunden (Marching Squares) */
  function tiefenlinie(c: CanvasRenderingContext2D, g: DepthGrid, t: number, cw: number, ch: number, farbe: string, breite: number) {
    const S = 3, nx = Math.ceil(cw / S) + 1, ny = Math.ceil(ch / S) + 1, w = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) w[j * nx + i] = depthAt(g, x0 + i * S * mpp, y1 - j * S * mpp) - t;
    c.beginPath();
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = w[j * nx + i], b = w[j * nx + i + 1], d = w[(j + 1) * nx + i], e = w[(j + 1) * nx + i + 1], p: [number, number][] = [];
      if (a < 0 !== b < 0) p.push([i + a / (a - b), j]);
      if (b < 0 !== e < 0) p.push([i + 1, j + b / (b - e)]);
      if (d < 0 !== e < 0) p.push([i + d / (d - e), j + 1]);
      if (a < 0 !== d < 0) p.push([i, j + a / (a - d)]);
      for (let k = 0; k + 1 < p.length; k += 2) { c.moveTo(p[k][0] * S, p[k][1] * S); c.lineTo(p[k + 1][0] * S, p[k + 1][1] * S); }
    }
    c.strokeStyle = farbe; c.lineWidth = breite; c.stroke();
  }

  /** Tiefenzahlen im versetzten Raster, nur wo ringsum freies Wasser gezeichnet ist (nicht auf Linien, Booten, Stegen) */
  function tiefenzahlen(c: CanvasRenderingContext2D, g: DepthGrid, cw: number, ch: number) {
    const bild = c.getImageData(0, 0, cw * dpr, ch * dpr), wasser = [FARBE.t2, FARBE.t5, FARBE.t10, FARBE.tief];
    const frei = (x: number, y: number) => {
      for (let v = -6; v <= 6; v += 2) for (let u = -9; u <= 9; u += 2) {
        const X = Math.round((x + u) * dpr), Y = Math.round((y + v) * dpr), o = (Y * bild.width + X) * 4;
        if (X < 0 || Y < 0 || X >= bild.width || Y >= bild.height || !wasser.some((f) => f[0] === bild.data[o] && f[1] === bild.data[o + 1] && f[2] === bild.data[o + 2])) return false;
      }
      return true;
    };
    c.fillStyle = FARBE.tinte; c.textAlign = 'left';
    for (let y = 20, z = 0; y < ch - 28; y += 30, z++) for (let x = z % 2 ? 40 : 18; x < cw - 12; x += 44) {
      const d = depthAt(g, x0 + x * mpp, y1 - y * mpp);
      if (d < 0.1 || !frei(x, y)) continue;
      // abgerundet: lieber zu flach als zu tief angeben; ab 10 m ganze Meter
      const dm = Math.floor(d * 10 + 1e-3), m = String(Math.floor(dm / 10)), sub = d < 10 && dm % 10 ? String(dm % 10) : '';
      c.font = 'italic 10px system-ui, sans-serif';
      const b = c.measureText(m).width;
      c.fillText(m, x - b / 2 - (sub ? 2 : 0), y + 3.5);
      if (sub) { c.font = 'italic 7.5px system-ui, sans-serif'; c.fillText(sub, x + b / 2 - 1.5, y + 6); }
    }
  }

  /** Tonne: Rot stumpf, Grün spitz, sonst rund; Bake: Punkt am Stiel */
  function seezeichen(c: CanvasRenderingContext2D, x: number, y: number, kind: string) {
    const [art, f] = kind.split('-');
    const kegel = ({ nord: [1, 1], sued: [0, 0], ost: [1, 0], west: [0, 1] } as Record<string, number[]>)[f];
    if (kegel) { // Kardinalzeichen: nur die Kegel, wie auf der Seekarte
      c.fillStyle = FARBE.tinte;
      kegel.forEach((auf, i) => { const u = y - 6 + i * 6, s = auf ? 1 : -1; c.beginPath(); c.moveTo(x - 3, u + 2.5 * s); c.lineTo(x + 3, u + 2.5 * s); c.lineTo(x, u - 2.5 * s); c.closePath(); c.fill(); });
      return;
    }
    c.fillStyle = f === 'rot' ? FARBE.rot : f === 'gruen' ? FARBE.gruen : f === 'gelb' ? FARBE.gelb : FARBE.sonst;
    c.strokeStyle = FARBE.tinte; c.lineWidth = 0.7;
    c.beginPath();
    if (art === 'bake') { c.moveTo(x, y + 3); c.lineTo(x, y - 3); c.stroke(); c.beginPath(); c.arc(x, y - 4, 2, 0, 7); }
    else if (f === 'rot') c.rect(x - 2.6, y - 5, 5.2, 6);
    else if (f === 'gruen') { c.moveTo(x - 3.4, y + 1); c.lineTo(x, y - 6); c.lineTo(x + 3.4, y + 1); c.closePath(); }
    else c.arc(x, y - 2, 3, 0, 7);
    c.fill(); c.stroke();
  }

  function grundZeichnen() {
    if (!h) return;
    const b = opt.ausschnitt?.() ?? h.bounds;
    const w = b.x1 - b.x0 + 2 * RAND, hh = b.y1 - b.y0 + 2 * RAND;
    // Platz: Breite aus dem CSS, Höhe höchstens 62 % des Fensters
    const breite = canvas.parentElement!.clientWidth - 16 || 400, maxH = window.innerHeight * (opt.maxHoehe ?? 0.62);
    const ganz = Math.max(w / breite, hh / maxH);
    cw = Math.round(w / ganz); ch = Math.round(hh / ganz);
    mpp = ganz / zoom;
    // Ausschnitt um das Boot oder die verschobene Mitte, nicht über den Hafen hinaus
    const [mx, my] = mitte ?? bootsort, hx = w / zoom / 2, hy = hh / zoom / 2;
    const ax = Math.max(b.x0 - RAND + hx, Math.min(b.x1 + RAND - hx, mx)), ay = Math.max(b.y0 - RAND + hy, Math.min(b.y1 + RAND - hy, my));
    x0 = ax - hx; y1 = ay + hy;
    if (mitte) mitte = [ax, ay];
    zumBoot.hidden = !mitte;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const k of [canvas, grund]) { k.width = cw * dpr; k.height = ch * dpr; }
    canvas.style.width = `${cw}px`; canvas.style.height = `${ch}px`;
    const c = grund.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = `rgb(${FARBE.tief})`; c.fillRect(0, 0, cw, ch);
    const g = h.depth;
    if (g) {
      // je Bildpunkt zwischen den Zellen gemittelt (depthAt), sonst wären die Flächen grobe Klötze
      const bild = new ImageData(cw, ch);
      for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
        const f = tiefenfarbe(depthAt(g, x0 + (i + 0.5) * mpp, y1 - (j + 0.5) * mpp));
        bild.data.set([f[0], f[1], f[2], 255], (j * cw + i) * 4);
      }
      const k = document.createElement('canvas'); k.width = cw; k.height = ch;
      k.getContext('2d')!.putImageData(bild, 0, 0);
      c.imageSmoothingEnabled = false;
      c.drawImage(k, 0, 0, cw, ch);
      for (const t of TIEFENLINIEN) tiefenlinie(c, g, t, cw, ch, FARBE.linie, 0.7);
      tiefenlinie(c, g, tiefgang + 0.3, cw, ch, FARBE.grenze, 2);
    }
    c.lineJoin = 'round'; c.lineCap = 'round';
    for (const a of h.areas) { poly(c, a.pts); c.fillStyle = FARBE[a.kind]; c.fill(); }
    for (const k of h.blocks) { c.fillStyle = k.kind === 'steg' ? FARBE.steg : k.mole ? FARBE.mole : FARBE.land; c.fillRect(px(k.x0), py(k.y1), (k.x1 - k.x0) / mpp, (k.y1 - k.y0) / mpp); }
    for (const s of [...h.buildings, ...(h.stadt ?? [])]) {
      c.fillStyle = FARBE.haus;
      if (s.pts) { poly(c, s.pts); c.fill(); } else c.fillRect(px(s.x0), py(s.y1), (s.x1 - s.x0) / mpp, (s.y1 - s.y0) / mpp);
    }
    const istZeichen = (x: number, y: number) => h!.marks.some((m) => Math.hypot(m.x - x, m.y - y) < 2);
    for (const o of h.obstacles) {
      if (o.kind === 'boot') { poly(c, o.pts); c.fillStyle = FARBE.boot; c.fill(); c.strokeStyle = '#6d7680'; c.lineWidth = 0.6; c.stroke(); }
      else if (o.kind === 'dalbe' || o.kind === 'boje') {
        const n = o.pts.length, mx = o.pts.reduce((s, p) => s + p[0], 0) / n, my = o.pts.reduce((s, p) => s + p[1], 0) / n;
        if (istZeichen(mx, my)) continue;
        c.beginPath(); c.arc(px(mx), py(my), o.kind === 'boje' ? 3 : Math.min(1.6, Math.max(0.6, 0.35 / mpp)), 0, 7);
        c.fillStyle = o.kind === 'boje' ? FARBE.boje : FARBE.tinte; c.fill();
        if (o.kind === 'boje') { c.strokeStyle = FARBE.tinte; c.lineWidth = 0.8; c.stroke(); }
      } else { poly(c, o.pts, o.closed); c.strokeStyle = FARBE.rand; c.lineWidth = 0.9; c.stroke(); }
    }
    for (const m of h.marks) seezeichen(c, px(m.x), py(m.y), m.kind);
    if (g) tiefenzahlen(c, g, cw, ch);
    const belegt: [number, number, number, number][] = [];
    c.font = 'italic 10px system-ui, sans-serif'; c.textBaseline = 'middle';
    for (const f of h.feuer ?? []) {
      if (f.fern) continue;
      const x = px(f.x), y = py(f.y);
      // Lichtkegel als Tropfen schräg nach unten rechts, Standort als Punkt
      c.save(); c.translate(x, y); c.rotate(Math.PI / 4);
      c.beginPath(); c.moveTo(2, 0); c.quadraticCurveTo(9, -4.5, 14, -2.2); c.quadraticCurveTo(16.5, 0, 14, 2.2); c.quadraticCurveTo(9, 4.5, 2, 0); c.fillStyle = FARBE.magenta; c.fill();
      c.restore();
      c.beginPath(); c.arc(x, y, 1.8, 0, 7); c.fillStyle = FARBE.tinte; c.fill();
      const t = kennungText(f), b = c.measureText(t).width, links = x + 14 + b > cw, tx = links ? x - 6 - b : x + 14;
      if (belegt.some(([u, v, w, z]) => tx < w && tx + b > u && y - 6 < z && y + 6 > v)) continue;
      belegt.push([tx, y - 6, tx + b, y + 6]);
      c.lineWidth = 2.5; c.strokeStyle = 'rgba(255,255,255,.85)'; c.strokeText(t, tx, y); c.fillStyle = FARBE.tinte; c.fillText(t, tx, y);
    }
    // Felsstellen (ADR 0051): Pfeil vom Ankerplatz achteraus zum Fels, am Fels ein Haken, dazu „Fels“; wie im Hafenführer vereinfacht
    for (const f of h.felsstellen ?? []) {
      if (f.psiDeg === undefined) continue;
      const w = (f.psiDeg * Math.PI) / 180, ax = f.x - Math.cos(w) * 25, ay = f.y - Math.sin(w) * 25, x = px(f.x), y = py(f.y);
      c.save(); c.strokeStyle = FARBE.fels; c.fillStyle = FARBE.fels; c.lineWidth = 1.6; c.setLineDash([3, 2]);
      c.beginPath(); c.moveTo(px(ax), py(ay)); c.lineTo(x, y); c.stroke(); c.setLineDash([]);
      // Anker am äußeren Ende, Haken (Dreieck) an der Felskante
      c.translate(px(ax), py(ay)); c.beginPath(); c.moveTo(0, -4); c.lineTo(0, 4); c.moveTo(-3, -2); c.lineTo(3, -2); c.moveTo(-4, 1.5); c.quadraticCurveTo(0, 7, 4, 1.5); c.stroke();
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.translate(x, y); c.rotate(-w); c.beginPath(); c.moveTo(3, 0); c.lineTo(-3, -3); c.lineTo(-3, 3); c.closePath(); c.fill();
      c.restore();
      c.font = 'italic 10px system-ui, sans-serif'; c.textBaseline = 'middle';
      const t = 'Fels', tx = x + 6, ty = y - 8;
      if (!belegt.some(([u, v, r, z]) => tx < r && tx + 20 > u && ty - 6 < z && ty + 6 > v)) { belegt.push([tx, ty - 6, tx + 20, ty + 6]); c.lineWidth = 2.5; c.strokeStyle = 'rgba(255,255,255,.85)'; c.strokeText(t, tx, ty); c.fillStyle = FARBE.fels; c.fillText(t, tx, ty); }
    }
    c.textBaseline = 'alphabetic';
    if (zone) {
      c.save(); c.translate(px(zone.x), py(zone.y)); c.rotate(-zone.psi);
      c.setLineDash([4, 3]); c.strokeStyle = FARBE.ziel; c.lineWidth = 2;
      c.strokeRect(-zone.l / 2 / mpp, -zone.w / 2 / mpp, zone.l / mpp, zone.w / mpp);
      c.restore();
    }
    // Nordpfeil und Maßstab auf hellem Grund, damit sie auch über Land und Häusern lesbar sind
    const meter = [5, 10, 20, 50, 100, 200, 500].find((m) => m / mpp >= 50) ?? 500, l = meter / mpp;
    c.font = '600 12px system-ui, sans-serif';
    c.fillStyle = 'rgba(255,255,255,.8)';
    c.fillRect(cw - 30, 4, 26, 38); c.fillRect(4, ch - 24, l + 18 + c.measureText(`${meter} m`).width, 20);
    c.fillStyle = c.strokeStyle = FARBE.tinte; c.lineWidth = 1.5; c.textAlign = 'center';
    c.beginPath(); c.moveTo(cw - 17, 8); c.lineTo(cw - 22, 23); c.lineTo(cw - 17, 20); c.lineTo(cw - 12, 23); c.closePath(); c.fill();
    c.fillText('N', cw - 17, 37);
    c.beginPath(); c.moveTo(10, ch - 14); c.lineTo(10 + l, ch - 14); c.moveTo(10, ch - 18); c.lineTo(10, ch - 10); c.moveTo(10 + l, ch - 18); c.lineTo(10 + l, ch - 10); c.stroke();
    c.textAlign = 'left'; c.fillText(`${meter} m`, 14 + l, ch - 10);
    titel.textContent = opt.titel ? `${opt.titel}: ${h.name}` : h.name;
    fuss.textContent = (h.attribution ? 'Skizze nach OpenStreetMap' : 'Fördeby, erfunden')
      + (g ? `, Tiefen in Metern nach ${ausDybdemodel(g) ? 'Danmarks Dybdemodel 50 m (Geodatastyrelsen)' : ausRws(g) ? 'Rijkswaterstaat' : 'EMODnet'}, im Hafen Richtwert (Modell) · dicke Linie: ${(tiefgang + 0.3).toFixed(1).replace('.', ',')} m, dein Tiefgang + 0,3 m` : ' · überall tief genug')
      + (h.felsstellen?.some((f) => f.psiDeg !== undefined) ? ' · Fels: mit dem Bug an den Fels, Heckanker achteraus (Stellen nach Gelände geschätzt)' : '')
      + ' · nicht zur Navigation';
    neu = false;
  }

  function male() {
    if (!offen || !h || !opt.male) return;
    if (neu) grundZeichnen();
    const c = canvas.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(grund, 0, 0); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    opt.male(c, px, py);
  }

  function zeichne(boot: BoatPreset, s: { x: number; y: number; psi: number }) {
    if (!offen || !h || opt.male) return;
    bootsort = [s.x, s.y];
    // folgt dem Boot erst nach, wenn es sich dem Rand nähert: Neu zeichnen kostet, ein ruhiges Bild liest sich besser
    if (zoom > 1 && !mitte && !neu) {
      const u = px(s.x) / cw, v = py(s.y) / ch, rand = (a: number, tief: boolean, hoch: boolean) => (a < 0.22 && tief) || (a > 0.78 && hoch);
      const b = h.bounds;
      if (rand(u, x0 > b.x0 - RAND + 1, x0 + cw * mpp < b.x1 + RAND - 1) || rand(v, y1 < b.y1 + RAND - 1, y1 - ch * mpp > b.y0 - RAND + 1)) neu = true;
    }
    if (neu) grundZeichnen();
    const c = canvas.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(grund, 0, 0);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Boot mindestens 14 px lang und mit Ring, damit man es in großen Häfen findet
    const k = Math.max(1, 14 * mpp / boot.hull.loa);
    c.beginPath(); c.arc(px(s.x), py(s.y), 13, 0, 7); c.strokeStyle = FARBE.eigen; c.lineWidth = 1.5; c.stroke();
    const pts = boatPoly(boot, 0, 0, s.psi).map(([a, b]) => [s.x + a * k, s.y + b * k] as [number, number]);
    poly(c, pts); c.fillStyle = FARBE.eigen; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.2; c.stroke();
  }

  window.addEventListener('resize', () => { neu = true; });
  return {
    root,
    get offen() { return offen; },
    umschalten,
    setHafen(nh, t) { if (nh.name !== h?.name) { zoom = 1; mitte = null; } h = nh; tiefgang = t; neu = true; },
    setZone(z) { zone = z; neu = true; },
    zeichne, male,
  };
}
