// Pläne: Ausschnitte der Karte in größerem Maßstab für enge Fahrwasser (wie die Pläne auf echten Seekarten).
// Gleiche Zeichnung wie die Karte, aber Zeichen und Schrift bleiben gleich groß – die Rinne wird breiter.
// Ein Plan liegt als eigenes Blatt über der Karte; die Zeichengeräte bleiben auf der Karte (ihr Maßstab).
import { DepthGrid, K, MARGIN, Projection, renderChart, s, type ChartData, type ChartMeta, type Rendered } from './chart';
import { el } from '../ui/controls';

/** rose: Lage der Kompassrose (lon, lat), wo die automatische Wahl (Land) Zeichen verdecken würde */
export interface PlanDef { id: string; title: string; bbox: [number, number, number, number]; scale: number; rose?: [number, number] }

export const PLANS: PlanDef[] = [
  { id: 'A', title: 'Svendborgsund', bbox: [55.028, 10.548, 55.070, 10.680], scale: 15000 },
  { id: 'B', title: 'Faaborg', bbox: [55.040, 10.192, 55.100, 10.290], scale: 15000 },
  { id: 'C', title: 'Rudkøbing Løb', bbox: [54.908, 10.650, 54.985, 10.725], scale: 15000 },
  { id: 'D', title: 'Marstal', bbox: [54.835, 10.500, 54.880, 10.575], scale: 15000, rose: [10.5636, 54.8693] },
];

export interface PlanSheet { def: PlanDef; proj: Projection; chart: Rendered; hl: SVGSVGElement }

export class PlanView {
  readonly root = el('div', { class: 'plan-view', hidden: '' });
  private world = el('div', { class: 'world' });
  private title = el('b', {}, '');
  readonly bar: HTMLElement;
  private sheets = new Map<string, PlanSheet>();
  sheet: PlanSheet | null = null;
  readonly view = { x: 0, y: 0, mmPerPx: 0.3 };
  private settle = 0;
  onClose: () => void = () => {};
  /** Mauszeiger über dem Plan (Lage in Plan-mm) – für die Anzeige von Ort und Tiefe */
  onMove: (P: Projection, x: number, y: number) => void = () => {};

  constructor(private data: ChartData, private meta: ChartMeta, private depth: DepthGrid,
    /** Klick ohne Ziehen auf den Plan: Lage in Plan-mm */
    private onPick: (sh: PlanSheet, x: number, y: number, mmPerPx: number) => void) {
    const close = el('button', { type: 'button', class: 'chip', title: 'Plan weglegen, zurück zur Karte (Esc)' }, '× Zurück zur Karte');
    close.addEventListener('click', () => this.close());
    this.bar = el('div', { class: 'panel plan-bar', hidden: '' }, this.title, close);
    this.root.append(this.world);
    this.wire();
  }

  get isOpen() { return !this.root.hidden; }

  open(id: string) {
    let sh = this.sheets.get(id);
    if (!sh) {
      const def = PLANS.find((p) => p.id === id)!;
      const proj = new Projection(def.bbox, def.scale);
      const meta: ChartMeta = {
        ...this.meta, scale: def.scale, grid: 1, roseCount: 1, roses: def.rose ? [def.rose] : undefined, plans: undefined,
        title: `Plan ${def.id} – ${def.title}`, subtitle: `Ausschnitt aus der Karte „${this.meta.title}“ in größerem Maßstab`,
      };
      const chart = renderChart({ ...this.data, id: `plan-${def.id}`, bbox: def.bbox }, meta, proj, this.depth);
      const w = proj.width + MARGIN.l + MARGIN.r, h = proj.height + MARGIN.t + MARGIN.b;
      const hl = s('svg', { class: 'highlight', viewBox: `${-MARGIN.l} ${-MARGIN.t} ${w} ${h}`, width: w * K, height: h * K });
      hl.style.left = `${-MARGIN.l * K}px`; hl.style.top = `${-MARGIN.t * K}px`;
      sh = { def, proj, chart, hl };
      this.sheets.set(id, sh);
    }
    this.sheet = sh;
    this.world.replaceChildren(sh.chart.root, sh.hl);
    this.title.textContent = `Plan ${sh.def.id} – ${sh.def.title} · 1 : ${sh.def.scale.toLocaleString('de-DE')}`;
    this.root.hidden = false; this.bar.hidden = false;
    this.fit();
  }

  close() {
    if (!this.isOpen) return;
    this.root.hidden = true; this.bar.hidden = true;
    this.sheet?.hl.replaceChildren();
    this.onClose();
  }

  /** Zeichen im Plan hervorheben (pulsierender Kreis wie in der Karte) */
  highlight(x?: number, y?: number) {
    if (!this.sheet) return;
    this.sheet.hl.replaceChildren(...(x === undefined || y === undefined ? [] : [s('circle', { cx: x, cy: y, r: 5, class: 'pulse' }), s('circle', { cx: x, cy: y, r: 5, class: 'pulse late' })]));
  }

  fit() {
    if (!this.sheet) return;
    const P = this.sheet.proj, w = this.root.clientWidth, h = this.root.clientHeight - 60;
    const sw = P.width + MARGIN.l + MARGIN.r, shh = P.height + MARGIN.t + MARGIN.b;
    this.view.mmPerPx = Math.max((sw + 8) / w, (shh + 8) / h);
    this.view.x = -MARGIN.l + sw / 2 - (w * this.view.mmPerPx) / 2;
    this.view.y = -MARGIN.t - 4 - 60 * this.view.mmPerPx;
    this.apply();
  }

  zoomAt(cx: number, cy: number, factor: number) {
    const r = this.root.getBoundingClientRect(), v = this.view;
    const mx = v.x + (cx - r.left) * v.mmPerPx, my = v.y + (cy - r.top) * v.mmPerPx;
    v.mmPerPx = Math.max(0.03, Math.min(3, v.mmPerPx / factor));
    v.x = mx - (cx - r.left) * v.mmPerPx; v.y = my - (cy - r.top) * v.mmPerPx;
    this.apply();
  }

  centerOn(x: number, y: number, mmPerPx?: number) {
    if (mmPerPx) this.view.mmPerPx = mmPerPx;
    this.view.x = x - (this.root.clientWidth * this.view.mmPerPx) / 2;
    this.view.y = y - (this.root.clientHeight * this.view.mmPerPx) / 2;
    this.apply();
  }

  private apply() {
    const v = this.view, sc = 1 / (K * v.mmPerPx);
    this.world.style.transform = `translate(${-v.x / v.mmPerPx}px, ${-v.y / v.mmPerPx}px) scale(${sc})`;
    this.world.style.willChange = 'transform';
    clearTimeout(this.settle);
    this.settle = window.setTimeout(() => {
      this.world.style.willChange = '';
      const root = this.sheet?.chart.root; if (!root) return;
      const m = v.mmPerPx;
      root.style.setProperty('--mpp', String(m));
      root.classList.toggle('lod-far', m > 0.42);
      root.classList.toggle('lod-mid', m <= 0.42 && m > 0.2);
      root.classList.toggle('lod-near', m <= 0.2);
    }, 220);
  }

  private toMM(cx: number, cy: number): [number, number] {
    const r = this.root.getBoundingClientRect();
    return [this.view.x + (cx - r.left) * this.view.mmPerPx, this.view.y + (cy - r.top) * this.view.mmPerPx];
  }

  /** Verschieben, Zoomen (Mausrad, Trackpad, zwei Finger), Klick zum Anklicken von Zeichen – wie in der Karte */
  private wire() {
    const R = this.root, v = this.view;
    R.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey) this.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.01));
      else if (e.deltaMode !== 0 || (Math.abs(e.deltaY) >= 50 && !e.deltaX && Number.isInteger(e.deltaY))) this.zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15);
      else { v.x += e.deltaX * v.mmPerPx; v.y += e.deltaY * v.mmPerPx; this.apply(); }
    }, { passive: false });
    const touches = new Map<number, { x: number; y: number }>();
    let pinch: { d: number; cx: number; cy: number } | null = null;
    R.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        const [a, b] = [...touches.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
        return;
      }
      const sx = e.clientX, sy = e.clientY, vx = v.x, vy = v.y, id = e.pointerId;
      let moved = false;
      R.classList.add('panning'); R.setPointerCapture(id);
      const mv = (ev: PointerEvent) => {
        if (ev.pointerId !== id || pinch) return;
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 4) moved = true;
        v.x = vx - (ev.clientX - sx) * v.mmPerPx; v.y = vy - (ev.clientY - sy) * v.mmPerPx; this.apply();
      };
      const up = (ev: PointerEvent) => {
        if (ev.pointerId !== id) return;
        R.classList.remove('panning');
        R.removeEventListener('pointermove', mv); R.removeEventListener('pointerup', up); R.removeEventListener('pointercancel', up);
        if (!moved && !pinch && this.sheet && e.button === 0) { const [x, y] = this.toMM(ev.clientX, ev.clientY); this.onPick(this.sheet, x, y, v.mmPerPx); }
      };
      R.addEventListener('pointermove', mv); R.addEventListener('pointerup', up); R.addEventListener('pointercancel', up);
    });
    const forget = (e: PointerEvent) => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null; };
    R.addEventListener('pointerup', forget); R.addEventListener('pointercancel', forget);
    R.addEventListener('pointermove', (e) => {
      if (this.sheet) { const [x, y] = this.toMM(e.clientX, e.clientY); this.onMove(this.sheet.proj, x, y); }
      if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && touches.size === 2) {
        const [a, b] = [...touches.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        v.x -= (cx - pinch.cx) * v.mmPerPx; v.y -= (cy - pinch.cy) * v.mmPerPx;
        this.zoomAt(cx, cy, d / pinch.d);
        pinch = { d, cx, cy };
      }
    });
    window.addEventListener('resize', () => { if (this.isOpen) this.apply(); });
  }
}
