import type { Forces, ManeuverParams, ManeuverState } from '../physics/maneuver';
import type { LineDef, Mooring } from './crew';
import { LINE_DEFS } from './crew';
import type { Harbor, LineId, ShorePoint } from './harbor';

// Leinenansicht (ADR 0019): maßstäbliche Draufsicht auf Boot, Steg und Leinen als SVG – eine zweite Darstellung
// neben 3D, in der die Leinenarbeit im Vordergrund steht. Norden oben, das Boot bleibt in der Mitte des freien
// Bereichs (zwischen Lektionskarte, Seitenleisten und Steuer). Bedienung direkt: Klampe antippen, dann Festpunkt.

const NS = 'http://www.w3.org/2000/svg';
const HIT_PX = 24; // Trefferradius in Pixeln (Finger)

export interface DeckFree { l: number; t: number; r: number; b: number }
export type DeckHit = { kind: 'cleat'; lines: LineId[]; at: [number, number] } | { kind: 'point'; pt: ShorePoint } | { kind: 'none' };

export interface DeckState {
  harbor: Harbor; mooring: Mooring; sim: ManeuverState; p: ManeuverParams;
  zone: { x: number; y: number; l: number; w: number; psi: number } | null;
  forces: Forces | null; showForces: boolean;
  /** Wind (Welt, nach wohin er weht, m/s) und Strom */
  wind: [number, number]; current: [number, number];
  /** gewählte Klampe (Leinen daran) und gewählte Festpunkte je Leine */
  selected: LineId[] | null; targets: Map<LineId, ShorePoint | null>;
  engineDead: boolean;
  /** bewegte Boote (Gegenverkehr) als Umriss */
  others: [number, number][][];
  free: DeckFree;
}

const el = (tag: string, attrs: Record<string, string | number> = {}) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};
const f2 = (v: number) => v.toFixed(2);

/** Klampen an Deck: eine je Art und Seite, mit den Leinen, die dort belegt werden */
interface CleatSpot { key: string; bx: number; by: number; lines: LineId[] }

export class DeckView {
  readonly el: HTMLDivElement;
  private svg: SVGSVGElement;
  private stat: SVGGElement;
  private dyn: SVGGElement;
  private builtFor: Harbor | null = null;
  /** Meter je Pixel, Mitte der Ansicht (Welt) */
  private mpp = 0.05;
  private cx = 0; private cy = 0;
  zoom = 1;
  onPick: (h: DeckHit) => void = () => {};
  private spots: CleatSpot[] = [];
  private spotsFor: Mooring | null = null;
  private spotsLoa = 0;
  private last: DeckState | null = null;

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'deckview';
    this.el.hidden = true;
    this.svg = el('svg') as SVGSVGElement;
    this.stat = el('g') as SVGGElement;
    this.dyn = el('g') as SVGGElement;
    this.svg.append(this.stat, this.dyn);
    const zoomIn = document.createElement('button'), zoomOut = document.createElement('button');
    zoomIn.type = zoomOut.type = 'button';
    zoomIn.className = zoomOut.className = 'ghost dzoom';
    zoomIn.textContent = '+'; zoomOut.textContent = '−';
    zoomIn.title = 'näher heran'; zoomOut.title = 'weiter weg';
    zoomIn.addEventListener('click', () => { this.zoom = Math.min(4, this.zoom * 1.4); });
    zoomOut.addEventListener('click', () => { this.zoom = Math.max(0.3, this.zoom / 1.4); });
    const zbox = document.createElement('div');
    zbox.className = 'dzoombox';
    zbox.append(zoomIn, zoomOut);
    this.el.append(this.svg, zbox);
    this.svg.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom = Math.max(0.3, Math.min(4, this.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); }, { passive: false });
    this.svg.addEventListener('pointerdown', (e) => this.pick(e));
  }

  /** Welt → Bildschirm (für Tests) */
  toScreen(x: number, y: number): [number, number] {
    const r = this.svg.getBoundingClientRect();
    return [r.left + r.width / 2 + (x - this.cx) / this.mpp, r.top + r.height / 2 - (y - this.cy) / this.mpp];
  }

  /** Bildschirm → Welt */
  private toWorld(px: number, py: number): [number, number] {
    const r = this.svg.getBoundingClientRect();
    return [this.cx + (px - r.left - r.width / 2) * this.mpp, this.cy - (py - r.top - r.height / 2) * this.mpp];
  }

  private pick(e: PointerEvent) {
    const s = this.last;
    if (!s) return;
    const [wx, wy] = this.toWorld(e.clientX, e.clientY);
    const lim = HIT_PX * this.mpp;
    const m = s.mooring;
    let best: DeckHit = { kind: 'none' }, bd = lim;
    for (const c of this.spots) {
      const [x, y] = m.toWorld(c.bx, c.by);
      const d = Math.hypot(x - wx, y - wy);
      if (d < bd) { bd = d; best = { kind: 'cleat', lines: c.lines, at: [c.bx, c.by] }; }
    }
    // Festpunkte nur, wenn keine Klampe getroffen ist
    if (best.kind === 'none') {
      for (const pt of s.harbor.points) {
        const d = Math.hypot(pt.x - wx, pt.y - wy);
        if (d < bd) { bd = d; best = { kind: 'point', pt }; }
      }
    }
    e.preventDefault();
    this.onPick(best);
  }

  /** Klampen an Deck mit ihren Leinen (Springs an der Seitenklampe, Bucht an der Heckklampe) */
  private buildSpots(m: Mooring) {
    const map = new Map<string, CleatSpot>();
    for (const d of LINE_DEFS) {
      if (d.extra && d.id !== 'anker' && d.id !== 'muring') continue;
      const sides: (1 | -1)[] = d.side === 0 ? [1, -1] : [d.side];
      for (const side of sides) {
        const [bx, by] = m.cleatAt(d.cleat, side);
        const key = `${d.cleat}:${d.cleat === 'bug' && (d.id === 'anker' || d.id === 'muring') ? 0 : side}`;
        const spot = map.get(key) ?? { key, bx, by: d.cleat === 'bug' && (d.id === 'anker' || d.id === 'muring') ? 0 : by, lines: [] };
        if (!spot.lines.includes(d.id)) spot.lines.push(d.id);
        map.set(key, spot);
      }
    }
    this.spots = [...map.values()];
  }

  /** Hafen einmal zeichnen (Land, Stege, Nachbarn, Dalben, Festpunkte) */
  private buildStatic(h: Harbor) {
    this.stat.replaceChildren();
    const poly = (pts: [number, number][], fill: string, stroke = 'none', sw = 0) =>
      el('polygon', { points: pts.map(([x, y]) => `${f2(x)},${f2(-y)}`).join(' '), fill, stroke, 'stroke-width': sw });
    const b = h.bounds;
    this.stat.append(el('rect', { x: b.x0 - 200, y: -(b.y1 + 200), width: b.x1 - b.x0 + 400, height: b.y1 - b.y0 + 400, fill: '#123b5a' }));
    if (h.areas.length) {
      for (const a of h.areas) this.stat.append(poly(a.pts, a.kind === 'steg' ? '#8a6f4e' : a.kind === 'mole' ? '#6d7278' : '#5d5348', '#2c2a26', 0.08));
    } else {
      for (const k of h.blocks) this.stat.append(el('rect', { x: k.x0, y: -k.y1, width: k.x1 - k.x0, height: k.y1 - k.y0, fill: k.kind === 'steg' ? '#8a6f4e' : '#6d7278', stroke: '#2c2a26', 'stroke-width': 0.08 }));
    }
    for (const bl of h.buildings) {
      if (bl.pts) this.stat.append(poly(bl.pts, bl.roof));
      else this.stat.append(el('rect', { x: bl.x0, y: -bl.y1, width: bl.x1 - bl.x0, height: bl.y1 - bl.y0, fill: bl.roof }));
    }
    for (const o of h.obstacles) if (o.kind === 'boot') this.stat.append(poly(o.pts, '#dfe3e6', '#8b949c', 0.06));
    for (const pl of h.piles) this.stat.append(el('circle', { cx: pl.x, cy: -pl.y, r: 0.22, fill: '#5b3d22', stroke: '#2b1d10', 'stroke-width': 0.05 }));
    for (const bu of h.buoys) this.stat.append(el('circle', { cx: bu.x, cy: -bu.y, r: 0.32, fill: bu.free ? '#e0362c' : '#f2f2ee', stroke: '#333', 'stroke-width': 0.04 }));
    for (const pt of h.points) {
      if (pt.kind === 'poller') this.stat.append(el('circle', { cx: pt.x, cy: -pt.y, r: 0.17, fill: '#22252a', stroke: '#000', 'stroke-width': 0.03 }));
      else if (pt.kind === 'klampe') {
        const r = el('rect', { x: pt.x - 0.17, y: -pt.y - 0.05, width: 0.34, height: 0.1, rx: 0.04, fill: '#c6ccd3' });
        r.setAttribute('transform', `rotate(${(-(pt.dir ?? 0) * 180) / Math.PI} ${f2(pt.x)} ${f2(-pt.y)})`);
        this.stat.append(r);
      } else if (pt.kind === 'muring') {
        this.stat.append(el('circle', { cx: pt.x, cy: -pt.y, r: 0.4, fill: 'none', stroke: '#9fb8c8', 'stroke-width': 0.06, 'stroke-dasharray': '0.2 0.15' }));
        const t = el('text', { x: pt.x + 0.6, y: -pt.y + 0.2, 'font-size': 0.7, fill: '#9fb8c8' });
        t.textContent = 'Muring (am Grund)';
        this.stat.append(t);
      }
    }
    this.builtFor = h;
  }

  render(s: DeckState) {
    if (this.el.hidden) return;
    this.last = s;
    if (this.builtFor !== s.harbor) this.buildStatic(s.harbor);
    if (this.spotsFor !== s.mooring || this.spotsLoa !== s.p.loa) { this.buildSpots(s.mooring); this.spotsFor = s.mooring; this.spotsLoa = s.p.loa; }
    const r = this.svg.getBoundingClientRect();
    if (!r.width || !r.height) return;
    // Maßstab: gut drei Bootslängen über die freie Breite, mit Zoom
    const fw = Math.max(80, r.width - s.free.l - s.free.r), fh = Math.max(80, r.height - s.free.t - s.free.b);
    const span = Math.max(16, s.p.loa * 2.6) / this.zoom;
    this.mpp = span / Math.min(fw, fh * 1.4);
    // Mitte des freien Bereichs soll auf dem Boot liegen
    const offX = ((s.free.l - s.free.r) / 2) * this.mpp, offY = ((s.free.t - s.free.b) / 2) * this.mpp;
    this.cx = s.sim.x - offX; this.cy = s.sim.y + offY;
    const W = r.width * this.mpp, H = r.height * this.mpp;
    this.svg.setAttribute('viewBox', `${f2(this.cx - W / 2)} ${f2(-this.cy - H / 2)} ${f2(W)} ${f2(H)}`);
    this.dyn.innerHTML = this.dynamic(s);
  }

  private dynamic(s: DeckState): string {
    const m = s.mooring, sim = s.sim, px = this.mpp;
    const W = (bx: number, by: number) => m.toWorld(bx, by);
    const P = ([x, y]: [number, number]) => `${f2(x)},${f2(-y)}`;
    let o = '';
    // Zielfeld
    if (s.zone) {
      const z = s.zone, c = Math.cos(z.psi), n = Math.sin(z.psi);
      const pts = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => [z.x + (a * z.l) / 2 * c - (b * z.w) / 2 * n, z.y + (a * z.l) / 2 * n + (b * z.w) / 2 * c] as [number, number]);
      o += `<polygon points="${pts.map(P).join(' ')}" fill="rgba(61,255,139,0.12)" stroke="#3dff8b" stroke-width="${f2(px * 2)}" stroke-dasharray="${f2(px * 8)} ${f2(px * 5)}"/>`;
    }
    for (const pts of s.others) o += `<polygon points="${pts.map(P).join(' ')}" fill="#f2d7a6" stroke="#8b6b3a" stroke-width="${f2(px * 1.5)}"/>`;
    // Leinen im Wasser (unter dem Rumpf)
    for (const l of Object.values(m.lines)) if (l.wet && !l.att) {
      o += `<polyline points="${l.wet.pts.map((q) => P(q)).join(' ')}" fill="none" stroke="${l.fouled ? '#ff4a3d' : l.wet.sink !== undefined ? '#7f97a6' : '#e8d9a8'}" stroke-width="${f2(Math.max(0.06, px * 2.2))}" stroke-linecap="round" stroke-dasharray="${l.wet.sink !== undefined ? `${f2(px * 6)} ${f2(px * 4)}` : ''}"/>`;
    }
    // Rumpf, Aufbau, Mittellinie
    const hull = s.p.outline.map(([bx, by]) => W(bx, by));
    o += `<polygon points="${hull.map(P).join(' ')}" fill="#f4f1ea" stroke="#7f8b97" stroke-width="${f2(px * 1.5)}"/>`;
    const L = s.p.loa;
    const cabin = s.p.outline.map(([bx, by]) => [bx * 0.55 + 0.08 * L, by * 0.62] as [number, number]).map(([bx, by]) => W(bx, by));
    o += `<polygon points="${cabin.map(P).join(' ')}" fill="#e3ddd0" stroke="#c9c2b2" stroke-width="${f2(px)}"/>`;
    // Schraube
    const [prx, pry] = W(s.p.propX, 0);
    o += `<circle cx="${f2(prx)}" cy="${f2(-pry)}" r="${f2(Math.max(0.2, px * 6))}" fill="none" stroke="${s.engineDead ? '#ff4a3d' : Math.abs(sim.throttle) > 0.05 ? '#33e1ff' : '#7d8b99'}" stroke-width="${f2(px * 2)}" stroke-dasharray="${f2(px * 4)} ${f2(px * 3)}"/>`;
    // Leinen
    for (const l of Object.values(m.lines)) {
      const a = l.att;
      if (!a) continue;
      const c0 = W(a.bx, a.by), an: [number, number] = [a.ax, a.ay];
      const legs: [[number, number], [number, number]][] = [[c0, an]];
      if (a.b2) legs.push([an, W(...a.b2)]);
      const T = a.tension;
      const col = T < 300 ? '#efe9d8' : T < 6000 ? '#ffb347' : '#ff4a3d';
      const total = legs.reduce((sum, [u, v]) => sum + Math.hypot(v[0] - u[0], v[1] - u[1]), 0);
      const slack = Math.max(0, a.length - total) / legs.length;
      let d = `M${P(c0)}`;
      for (const [u, v] of legs) {
        // lose Leine: Bogen nach Lee (in der Draufsicht nach „unten“ zur Seite), Tiefe aus der Lose
        const dx = v[0] - u[0], dy = v[1] - u[1], len = Math.hypot(dx, dy) || 1;
        const sag = Math.min(2, Math.sqrt((3 * len * slack) / 8));
        const mx = (u[0] + v[0]) / 2 + (-dy / len) * sag * 0.6, my = (u[1] + v[1]) / 2 + (dx / len) * sag * 0.6;
        d += ` Q${f2(mx)},${f2(-my)} ${P(v)}`;
      }
      o += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${f2(Math.max(0.05, px * (T > 300 ? 3 : 2.2)))}" stroke-linecap="round"${l.running ? ` stroke-dasharray="${f2(px * 7)} ${f2(px * 4)}"` : ''}/>`;
      if (s.showForces && T > 150) {
        // Kraftpfeil an jeder Klampe: Richtung der Leine, Länge nach Zug
        for (const [u, v] of legs.map(([u, v], i) => (i === 0 ? [u, v] : [v, u]) as [[number, number], [number, number]])) {
          const dx = v[0] - u[0], dy = v[1] - u[1], len = Math.hypot(dx, dy) || 1;
          o += this.arrow(u[0], u[1], (dx / len) * T, (dy / len) * T, '#ffd23f');
        }
      }
    }
    // Klampen an Deck
    const sel = new Set(s.selected ?? []);
    for (const c of this.spots) {
      const [x, y] = W(c.bx, c.by);
      const on = c.lines.some((id) => sel.has(id));
      const used = c.lines.some((id) => m.lines[id].att || m.lines[id].busy);
      const mid = c.key.startsWith('mitte');
      o += `<rect x="${f2(x - 0.17)}" y="${f2(-y - 0.06)}" width="0.34" height="0.12" rx="0.04" fill="${mid ? '#d7dde3' : '#b7bec6'}" stroke="${on ? '#ffd23f' : used ? '#3dff8b' : '#4f5a66'}" stroke-width="${f2(px * (on ? 3 : 1.5))}" transform="rotate(${f2((-sim.psi * 180) / Math.PI)} ${f2(x)} ${f2(-y)})"/>`;
      if (on) o += `<circle cx="${f2(x)}" cy="${f2(-y)}" r="${f2(px * 16)}" fill="none" stroke="#ffd23f" stroke-width="${f2(px * 2)}"/>`;
    }
    // Festpunkte zur Wahl: blaue Ringe um erreichbare Punkte, goldene um gewählte
    if (s.selected?.length) {
      const [cx0, cy0] = m.toWorld(...m.cleat(m.lines[s.selected[0]]));
      for (const pt of s.harbor.points) {
        if (pt.kind === 'muring' || Math.hypot(pt.x - cx0, pt.y - cy0) > 30) continue;
        o += `<circle cx="${f2(pt.x)}" cy="${f2(-pt.y)}" r="${f2(px * 12)}" fill="rgba(51,225,255,0.12)" stroke="#33e1ff" stroke-width="${f2(px * 1.5)}"/>`;
      }
    }
    for (const [, t] of s.targets) if (t) o += `<circle cx="${f2(t.x)}" cy="${f2(-t.y)}" r="${f2(px * 13)}" fill="none" stroke="#ffd23f" stroke-width="${f2(px * 2.5)}"/>`;
    // Crew
    m.crew.forEach((c) => {
      const [x, y] = c.aboard ? W(c.x, c.side * Math.max(0.2, m.halfBeamAt(c.x) - 0.35)) : [c.wx, c.wy];
      o += `<circle cx="${f2(x)}" cy="${f2(-y)}" r="${f2(Math.max(0.28, px * 9))}" fill="${c.color}" stroke="#0a1a2a" stroke-width="${f2(px * 1.5)}"/>`;
      o += `<text x="${f2(x)}" y="${f2(-y + px * 4)}" font-size="${f2(px * 11)}" text-anchor="middle" fill="#0a1a2a" font-weight="700">${c.name[0]}</text>`;
    });
    // Kräfte: Schub, Wind, Summe
    if (s.showForces && s.forces) {
      const f = s.forces, cp = Math.cos(sim.psi), sp = Math.sin(sim.psi);
      const toW = (bx: number, by: number): [number, number] => [bx * cp - by * sp, bx * sp + by * cp];
      if (Math.abs(f.thrust) > 30) { const [fx, fy] = toW(f.thrust, f.walk); o += this.arrow(prx, pry, fx, fy, '#33e1ff'); }
      if (Math.abs(f.windY) > 30) { const [wx, wy] = W(s.p.windX, 0), [fx, fy] = toW(0, f.windY); o += this.arrow(wx, wy, fx, fy, '#cfd8e3'); }
      const [rx, ry] = toW(f.X, f.Y);
      if (Math.hypot(rx, ry) > 60) o += this.arrow(sim.x, sim.y, rx, ry, '#ff6bd6');
    }
    // Maßstab und Nordpfeil (unten links im freien Bereich)
    const r = this.svg.getBoundingClientRect();
    const bx = this.cx - (r.width / 2 - s.free.l - 16) * px, by = this.cy - (r.height / 2 - s.free.b - 18) * px;
    const scale = [1, 2, 5, 10, 20].find((v) => v / px > 60) ?? 20;
    o += `<line x1="${f2(bx)}" y1="${f2(-by)}" x2="${f2(bx + scale)}" y2="${f2(-by)}" stroke="#e6f0fa" stroke-width="${f2(px * 2)}"/>`;
    o += `<text x="${f2(bx + scale / 2)}" y="${f2(-by - px * 6)}" font-size="${f2(px * 11)}" text-anchor="middle" fill="#e6f0fa">${scale} m</text>`;
    o += `<text x="${f2(bx)}" y="${f2(-by - px * 22)}" font-size="${f2(px * 12)}" fill="#8fa8c0" font-weight="700">N ↑</text>`;
    // Wind und Strom als kleine Pfeile neben dem Maßstab
    const wl = Math.hypot(...s.wind);
    if (wl > 0.3) o += this.arrow(bx + scale + px * 40, by + px * 10, s.wind[0], s.wind[1], '#ffd23f', 30 / wl);
    const cl = Math.hypot(...s.current);
    if (cl > 0.05) o += this.arrow(bx + scale + px * 90, by + px * 10, s.current[0], s.current[1], '#33e1ff', 30 / cl);
    return o;
  }

  /** Pfeil ab (x,y) in Richtung (fx,fy); Länge: 1 m je 250 N bzw. k Pixel je Einheit */
  private arrow(x: number, y: number, fx: number, fy: number, color: string, kPx?: number): string {
    const px = this.mpp;
    const n = Math.hypot(fx, fy);
    if (n < 1e-6) return '';
    const len = kPx ? n * kPx * px : Math.min(8, n / 250);
    if (len < px * 6) return '';
    const ux = fx / n, uy = fy / n, ex = x + ux * len, ey = y + uy * len, hw = px * 5, hl = px * 9;
    return `<line x1="${f2(x)}" y1="${f2(-y)}" x2="${f2(ex - ux * hl * 0.6)}" y2="${f2(-(ey - uy * hl * 0.6))}" stroke="${color}" stroke-width="${f2(px * 2.5)}"/>`
      + `<polygon points="${f2(ex)},${f2(-ey)} ${f2(ex - ux * hl - uy * hw)},${f2(-(ey - uy * hl + ux * hw))} ${f2(ex - ux * hl + uy * hw)},${f2(-(ey - uy * hl - ux * hw))}" fill="${color}"/>`;
  }
}

/** Kurzname einer Leine für Knöpfe */
export function lineShort(d: LineDef): string {
  return d.label.replace('Vorleine', 'Vor').replace('Achterleine', 'Achter').replace('Mittelleine', 'Mitte');
}
