// Radargerät an Bord: Schirm (PPI) mit Bug oben (Head-up) oder Nord oben, Entfernungsringe, elektronische Peillinie
// (EBL) und Messring (VRM). Klick auf den Schirm stellt beide auf den Punkt. Das Bild rechnet radarbild.ts (Modell).

import { el } from '../ui/controls';
import type { Mark, Projection } from './chart';
import { radarBild, type RadarBild } from './radarbild';

type V = [number, number];
export interface RadarLage { pos: V; head: number; ziele?: { brg: number; nm: number; alt?: boolean }[]; titel?: string; range?: number }

const BEREICHE = [0.75, 1.5, 3, 6, 12];
const f3 = (v: number) => String(Math.round(((v % 360) + 360) % 360) % 360).padStart(3, '0');
const f1 = (v: number) => v.toFixed(v < 10 ? 2 : 1).replace('.', ',');

export class Radar {
  readonly root: HTMLElement;
  private canvas = el('canvas', { width: '440', height: '440', class: 'radar-schirm' }) as HTMLCanvasElement;
  private lage: RadarLage | null = null;
  private bild: RadarBild | null = null;
  private range = 3;
  private headUp = true;
  private zeigen = true;
  private ebl = 0;
  private vrm = 1;
  private titel = el('span', {}, 'Radar');
  private anzeige = el('div', { class: 'radar-anzeige' });
  private rangeSel: HTMLSelectElement;
  private modeBtn: HTMLButtonElement;

  constructor(private P: Projection, private land: (lon: number, lat: number) => boolean, private marks: Mark[]) {
    this.rangeSel = el('select', { class: 'sz-select', title: 'Bereich' }, ...BEREICHE.map((r) => el('option', { value: String(r) }, `${String(r).replace('.', ',')} sm`))) as HTMLSelectElement;
    this.rangeSel.value = String(this.range);
    this.rangeSel.addEventListener('change', () => { this.range = +this.rangeSel.value; this.rechnen(); });
    this.modeBtn = el('button', { type: 'button', class: 'chip', title: 'Bug oben (Head-up) oder Nord oben (North-up)' }, 'Head-up') as HTMLButtonElement;
    this.modeBtn.addEventListener('click', () => { this.headUp = !this.headUp; this.modeBtn.textContent = this.headUp ? 'Head-up' : 'North-up'; this.zeichnen(); });
    const show = el('label', { class: 'sz-check', title: 'Ablesewerte von Peillinie und Messring anzeigen – aus: Ringe schätzen' }, el('input', { type: 'checkbox', checked: '' }), ' Werte');
    show.querySelector('input')!.addEventListener('change', (e) => { this.zeigen = (e.target as HTMLInputElement).checked; this.zeichnen(); });
    const close = el('button', { type: 'button', class: 'm-close', title: 'Radar ausschalten' }, '×');
    close.addEventListener('click', () => this.hide());
    this.canvas.addEventListener('click', (e) => {
      const r = this.canvas.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 440 - 220, y = ((e.clientY - r.top) / r.height) * 440 - 220;
      this.ebl = ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360; this.vrm = Math.min(1, Math.hypot(x, y) / 200) * this.range;
      this.zeichnen();
    });
    this.root = el('div', { class: 'panel radar', hidden: '' },
      el('div', { class: 'radar-head' }, this.titel, close),
      this.canvas,
      el('div', { class: 'm-row radar-bed' }, this.modeBtn, this.rangeSel, show),
      this.anzeige,
      el('p', { class: 't-howto' }, 'Klick auf den Schirm: Peillinie (EBL) und Messring (VRM) auf den Punkt. Head-up: Peilung vom Bug aus (Seitenpeilung). Modell aus den Kartendaten – Land echot ab der Küste, dahinter Schatten.'));
  }

  get isOpen() { return !this.root.hidden; }
  show(l: RadarLage) {
    this.lage = l; this.root.hidden = false;
    if (l.range) { this.range = l.range; this.rangeSel.value = String(l.range); }
    this.titel.textContent = l.titel ?? 'Radar';
    this.rechnen();
  }
  update(pos: V, head: number) { if (!this.lage || this.root.hidden) return; this.lage = { ...this.lage, pos, head }; this.rechnen(); }
  hide() { this.root.hidden = true; }

  private rechnen() {
    if (!this.lage) return;
    this.bild = radarBild(this.P, this.lage.pos, this.range, this.land, this.marks, this.lage.ziele);
    this.zeichnen();
  }

  private zeichnen() {
    const g = this.canvas.getContext('2d'), B = this.bild, L = this.lage;
    if (!g || !B || !L) return;
    const R = 200, cx = 220, cy = 220, rot = this.headUp ? L.head : 0;
    const xy = (brg: number, nm: number): V => { const a = ((brg - rot) * Math.PI) / 180, r = (nm / B.range) * R; return [cx + Math.sin(a) * r, cy - Math.cos(a) * r]; };
    g.fillStyle = '#0b1a12'; g.fillRect(0, 0, 440, 440);
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#061008'; g.fillRect(0, 0, 440, 440);
    // Land
    for (let b = 0; b < 360; b++) {
      const ray = B.land[b];
      for (let z = 0; z < B.zellen; z++) {
        if (!ray[z]) continue;
        g.fillStyle = `rgba(120,255,140,${0.35 + 0.6 * ray[z]})`;
        const [x, y] = xy(b, (z * B.range) / B.zellen), s = Math.max(1.6, (z / B.zellen) * R * 0.0175 + 1);
        g.fillRect(x - s / 2, y - s / 2, s, s);
      }
    }
    // Seegang nahe dem Schiff
    for (let i = 0; i < 140; i++) { const a = Math.random() * 360, r = Math.random() ** 2 * 0.12 * B.range; const [x, y] = xy(a, r); g.fillStyle = 'rgba(120,255,140,0.35)'; g.fillRect(x, y, 1.5, 1.5); }
    // Echos
    for (const e of B.echos) {
      const [x, y] = xy(e.brg, e.nm);
      g.fillStyle = e.kind === 'ziel' ? (e.alt ? 'rgba(160,255,170,0.35)' : 'rgba(200,255,200,1)') : 'rgba(170,255,180,0.95)';
      g.beginPath(); g.ellipse(x, y, e.kind === 'ziel' ? 3.5 : 2.4, e.kind === 'ziel' ? 2.5 : 2, 0, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    // Ringe, Vorauslinie, Peilskala
    g.strokeStyle = 'rgba(120,200,130,0.45)'; g.lineWidth = 1;
    for (let k = 1; k <= 4; k++) { g.beginPath(); g.arc(cx, cy, (R * k) / 4, 0, Math.PI * 2); g.stroke(); }
    const [hx, hy] = xy(L.head, B.range); g.strokeStyle = 'rgba(220,255,220,0.8)'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(hx, hy); g.stroke();
    g.fillStyle = 'rgba(160,220,170,0.9)'; g.font = '10px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let a = 0; a < 360; a += 30) { const t = this.headUp ? a : a, [x, y] = (() => { const ang = (a * Math.PI) / 180; return [cx + Math.sin(ang) * (R + 11), cy - Math.cos(ang) * (R + 11)]; })(); g.fillText(f3(t), x, y); }
    // EBL und VRM (EBL im Head-up relativ zum Bug)
    const eblAbs = this.headUp ? this.ebl + L.head : this.ebl;
    const [ex, ey] = xy(eblAbs, B.range);
    g.strokeStyle = 'rgba(255,210,120,0.9)'; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(cx, cy); g.lineTo(ex, ey); g.stroke();
    g.beginPath(); g.arc(cx, cy, (this.vrm / B.range) * R, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 2.5, 0, Math.PI * 2); g.fill();
    this.anzeige.textContent = `${this.headUp ? 'Head-up (Bug oben)' : 'North-up (Nord oben)'} · Bereich ${String(B.range).replace('.', ',')} sm · Ringe alle ${String(B.range / 4).replace('.', ',')} sm`
      + (this.zeigen ? ` · EBL ${f3(this.ebl)}°${this.headUp ? ' (vom Bug)' : ''} · VRM ${f1(this.vrm)} sm` : '');
  }
}
