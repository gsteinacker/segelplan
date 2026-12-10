// Werkzeuge auf der Karte: Kursdreieck, Stechzirkel, Bleistift und Radierer.
// Jedes Werkzeug ist ein eigenes SVG-Element in der „Welt“ (1 mm Karte = K CSS-px) und wird nur per
// CSS-Transform bewegt – die Karte darunter wird dabei nicht neu gezeichnet.
// Ohne Ablesehilfe liest man wie am echten Tisch ab: Gradskala des Dreiecks am Meridian, Zirkel an der Breitenskala.
import { COL, K, Projection, rhumb, s } from './chart';

const D2R = Math.PI / 180;
const f2 = (v: number) => (Math.round(v * 100) / 100).toString();
const deg3 = (v: number) => String(Math.round(((v % 360) + 360) % 360) % 360).padStart(3, '0');
const nmFmt = (v: number) => v.toFixed(v < 10 ? 2 : 1).replace('.', ',');
type V = [number, number];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1];
/** so nah (Bildschirmpixel) an einer Dreieckskante klebt der Bleistift an ihr */
const PEN_EDGE_PX = 14;

export interface ToolHost {
  /** Bildschirm → Karten-mm */
  toMM(e: PointerEvent): V;
  /** Karten-mm je Bildschirmpixel (für Fangabstände, die bei jedem Zoom gleich groß wirken) */
  mmPerPx(): number;
  proj: Projection;
  helper(): boolean;
  /** Pointer bis zum Loslassen binden; move/up bekommen Karten-mm */
  capture(e: PointerEvent, move: (x: number, y: number, ev: PointerEvent) => void, up?: (moved: boolean) => void): void;
  /** Werkzeug geändert (Anzeigen nachführen) */
  changed(): void;
  /** Hinweis einblenden */
  hint(title: string, text: string): void;
}

/** SVG-Element für ein Werkzeug: lokale Einheit mm, Ausschnitt (x0, y0, w, h), gedreht um den lokalen Ursprung */
export function spriteSvg(cls: string, x0: number, y0: number, w: number, h: number): SVGSVGElement {
  const el = s('svg', { class: `tool ${cls}`, viewBox: `${x0} ${y0} ${w} ${h}`, width: w * K, height: h * K });
  el.style.left = `${x0 * K}px`; el.style.top = `${y0 * K}px`;
  el.style.transformOrigin = `${-x0 * K}px ${-y0 * K}px`;
  return el;
}
/** Beim Ziehen eigene Ebene, danach wieder scharf rastern */
function lift(el: Element, on: boolean) { (el as SVGElement).style.willChange = on ? 'transform' : ''; }

/** Kurs der Hypotenuse so wählen, dass die Spitze nach unten zeigt (rechtes Ende nach Westen: 180° … <360°) */
export function apexDown(course: number): number {
  const c = ((course % 360) + 360) % 360;
  return c < 180 ? c + 180 : c;
}

// ── Kursdreieck ────────────────────────────────────────────────────────
interface Edge { a: V; b: V }

export class Triangle {
  readonly el: SVGSVGElement;
  private readonly shadow: SVGPathElement;
  x = 0; y = 0;
  /** Richtung der Hypotenuse zum rechten Ende als rechtweisender Kurs (°), immer 180 … <360 (Spitze unten) */
  course = 270;
  visible = true;
  /** Darstellungsgröße (1 = volle Länge L); beim Hineinzoomen kleiner, damit das Dreieck handlich bleibt */
  sz = 1;
  host?: ToolHost;
  onGrab: (e: PointerEvent, rotating: boolean) => void = () => {};

  constructor(readonly L: number) {
    const h = L / 2, inset = 38;
    this.el = spriteSvg('triangle', -h - 3, -h - 3, L + 6, h + 6);
    const outer = `M${-h} 0L${h} 0L0 ${-h}Z`;
    const ih = h - inset * (1 + Math.SQRT2);
    const inner = `M${-ih} ${-inset}L${ih} ${-inset}L0 ${-inset - ih}Z`;
    this.shadow = s('path', { d: outer + inner, 'fill-rule': 'evenodd', fill: 'rgba(0,0,0,0.16)', 'pointer-events': 'none' });
    const body = s('path', { d: outer + inner, 'fill-rule': 'evenodd', fill: 'rgba(225,240,250,0.34)', stroke: 'rgba(20,50,80,0.75)', 'stroke-width': 0.35, class: 'tri-body' });
    this.el.append(this.shadow, body);
    this.el.append(s('path', { d: outer + inner, 'fill-rule': 'evenodd', fill: 'url(#triSheen)', 'pointer-events': 'none' }));
    this.el.append(kursMarks(h, inset));
    // Mauszeiger zeigt, was passiert: an der Kante zeichnen, innen greifen
    body.addEventListener('pointermove', (e) => {
      if (!this.pencilMode()) { body.style.cursor = ''; return; }
      const [mx, my] = this.host?.toMM(e) ?? [0, 0];
      body.style.cursor = this.nearEdge(mx, my, PEN_EDGE_PX * (this.host?.mmPerPx() ?? 0)) ? 'crosshair' : 'grab';
    });
    body.addEventListener('pointerdown', (e) => {
      const [mx, my] = this.host?.toMM(e) ?? [0, 0];
      // mit dem Bleistift: an der Kante angesetzt wird gezeichnet (Ereignis geht an die Karte weiter),
      // weiter innen gegriffen wird das Dreieck verschoben oder gedreht – ohne Werkzeugwechsel
      if (this.pencilMode() && this.nearEdge(mx, my, PEN_EDGE_PX * (this.host?.mmPerPx() ?? 0))) return;
      e.stopPropagation();
      const along = dot([mx - this.x, my - this.y], this.dir());
      this.onGrab(e, Math.abs(along) > (h - 50) * this.sz);
    });
  }

  /** ist gerade der Bleistift gewählt? (Modus steht am Viewport) */
  private pencilMode() { return this.el.closest<HTMLElement>('[data-mode]')?.dataset.mode === 'bleistift'; }

  private get rot() { return this.course - 90; }
  /** Richtung der Hypotenuse (Welt) */
  dir(): V { return [Math.cos(this.rot * D2R), Math.sin(this.rot * D2R)]; }
  toWorld(lx: number, ly: number): V {
    const c = Math.cos(this.rot * D2R), sn = Math.sin(this.rot * D2R);
    lx *= this.sz; ly *= this.sz;
    return [this.x + lx * c - ly * sn, this.y + lx * sn + ly * c];
  }
  corners(): [V, V, V] { const h = this.L / 2; return [this.toWorld(-h, 0), this.toWorld(h, 0), this.toWorld(0, -h)]; }
  edges(): Edge[] { const [a, b, c] = this.corners(); return [{ a, b }, { a: b, b: c }, { a: c, b: a }]; }
  contains(px: number, py: number): boolean {
    const [a, b, c] = this.corners();
    const side = (p: V, q: V) => (q[0] - p[0]) * (py - p[1]) - (q[1] - p[1]) * (px - p[0]);
    const s1 = side(a, b), s2 = side(b, c), s3 = side(c, a);
    return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
  }
  place(x: number, y: number, course?: number) { this.x = x; this.y = y; if (course !== undefined) this.course = apexDown(course); this.update(); }
  update() {
    this.el.style.transform = `translate(${f2(this.x * K)}px, ${f2(this.y * K)}px) rotate(${f2(this.rot)}deg) scale(${this.sz.toFixed(4)})`;
    this.el.style.display = this.visible ? '' : 'none';
    // Schatten fällt in Weltrichtung (rechts unten), unabhängig von der Drehung
    const c = Math.cos(-this.rot * D2R), sn = Math.sin(-this.rot * D2R);
    this.shadow.setAttribute('transform', `translate(${f2(1.4 * c - 2 * sn)} ${f2(1.4 * sn + 2 * c)})`);
  }
  /** nächste Kante zu einem Punkt (Welt) innerhalb tol: Lotfußpunkt und Kante */
  nearEdge(px: number, py: number, tol: number): { e: Edge; q: V } | null {
    if (!this.visible) return null;
    let best: { e: Edge; q: V; d: number } | null = null;
    for (const e of this.edges()) {
      const ab: V = [e.b[0] - e.a[0], e.b[1] - e.a[1]], L2 = dot(ab, ab);
      const t = Math.max(0, Math.min(1, dot([px - e.a[0], py - e.a[1]], ab) / L2));
      const q: V = [e.a[0] + t * ab[0], e.a[1] + t * ab[1]];
      const d = Math.hypot(px - q[0], py - q[1]);
      if (d <= tol && (!best || d < best.d)) best = { e, q, d };
    }
    return best;
  }
  /** Strecke p→q an der ersten Kante des Dreiecks kappen (der Bleistift kann nicht hindurch) */
  clip(p: V, q: V): V {
    if (!this.visible) return q;
    let tMin = 1;
    const d: V = [q[0] - p[0], q[1] - p[1]];
    for (const e of this.edges()) {
      const f: V = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
      const den = d[0] * f[1] - d[1] * f[0];
      if (Math.abs(den) < 1e-9) continue;
      const w: V = [e.a[0] - p[0], e.a[1] - p[1]];
      const t = (w[0] * f[1] - w[1] * f[0]) / den, u = (w[0] * d[1] - w[1] * d[0]) / den;
      if (t > 1e-6 && t < tMin && u >= 0 && u <= 1) tMin = t;
    }
    return [p[0] + d[0] * tMin, p[1] + d[1] * tMin];
  }
}

/** Beschriftung so gedreht, dass sie bei Spitze unten aufrecht steht */
function kursMarks(h: number, inset: number): SVGGElement {
  const marks = s('g', { stroke: 'rgba(20,40,70,0.85)', fill: 'rgba(20,40,70,0.9)', 'pointer-events': 'none' });
  const up = (x: number, y: number, extra = 0) => `rotate(${180 + extra} ${f2(x)} ${f2(y)})`;
  let par = '';
  for (let v = 10; v < inset - 4; v += 10) { const w = h - v; par += `M${-w + 2} ${-v}H${w - 2}`; }
  for (let x = -100; x <= 100; x += 20) if (x !== 0) par += `M${x} -2V${-Math.min(inset - 6, h - Math.abs(x) - 4)}`;
  marks.append(s('path', { d: par, 'stroke-width': 0.1, opacity: 0.55, fill: 'none' }));
  marks.append(s('path', { d: 'M0 0V-8M-3 -3L0 0L3 -3', 'stroke-width': 0.3, fill: 'none' }));
  marks.append(s('circle', { cx: 0, cy: 0, r: 0.8, fill: 'none', 'stroke-width': 0.25 }));
  // Zentimeterteilung an der Hypotenuse
  let ruler = '';
  for (let x = -140; x <= 140; x++) { const len = x % 10 === 0 ? 3 : x % 5 === 0 ? 2 : 1.1; ruler += `M${x} 0V${-len}`; }
  marks.append(s('path', { d: ruler, 'stroke-width': 0.08, fill: 'none' }));
  for (let x = -14; x <= 14; x++) if (x % 2 === 0 && x !== 0) marks.append(s('text', { x: x * 10, y: -4.2, transform: up(x * 10, -4.8), 'font-size': 1.8, 'text-anchor': 'middle', 'dominant-baseline': 'middle', stroke: 'none' }, String(Math.abs(x))));
  // Gradskala an den Katheten: Strahl vom Mittelpunkt unter Winkel a trifft die Kathete bei r = h/(sin a + |cos a|)
  let scale = '';
  for (let a = 2; a <= 178; a++) {
    const ca = Math.cos(a * D2R), sa = Math.sin(a * D2R);
    const r = h / (sa + Math.abs(ca));
    const len = a % 10 === 0 ? 5 : a % 5 === 0 ? 3.4 : 2;
    const r0 = r - 0.8, r1 = r - 0.8 - len;
    scale += `M${f2(ca * r0)} ${f2(-sa * r0)}L${f2(ca * r1)} ${f2(-sa * r1)}`;
    if (a % 10 === 0) {
      const rl = r - 8.5, rl2 = r - 12.5;
      for (const [rr, txt, fill, fs] of [[rl, String(a), 'rgba(20,40,70,0.95)', 2.6], [rl2, String(a + 180), COL.red, 2.2]] as const) {
        const x = ca * rr, y = -sa * rr;
        marks.append(s('text', { x: f2(x), y: f2(y), transform: up(x, y, 90 - a), 'font-size': fs, 'text-anchor': 'middle', 'dominant-baseline': 'middle', stroke: 'none', fill }, txt));
      }
    }
  }
  marks.append(s('path', { d: scale, 'stroke-width': 0.12, fill: 'none' }));
  for (const sx of [-1, 1]) {
    const gx = sx * (h - 26);
    marks.append(s('path', { d: `M${gx - 6} -3.5H${gx + 6}M${gx - 6} -5.5H${gx + 6}M${gx - 6} -7.5H${gx + 6}`, 'stroke-width': 0.35, opacity: 0.6, fill: 'none' }));
  }
  marks.append(s('text', { x: 0, y: -h + 48, transform: up(0, -h + 48), 'font-size': 3, 'text-anchor': 'middle', 'dominant-baseline': 'middle', stroke: 'none', opacity: 0.6, 'letter-spacing': 0.6 }, 'KURSDREIECK'));
  return marks;
}

// ── Stechzirkel ────────────────────────────────────────────────────────
export class Dividers {
  readonly el = s('svg', { class: 'tool dividers' });
  a: V = [0, 0];
  b: V = [30, 0];
  /** Darstellungsgröße (1 = Schenkel 130 mm); beim Hineinzoomen kleiner */
  sz = 1;
  /** Schenkellänge (mm) – nie kürzer, als die eingestellte Spanne verlangt */
  get leg() { return Math.max(130 * this.sz, this.spread() / 1.9); }
  /** Seite des Gelenks relativ zu a→b (+1/−1) */
  side = 1;
  visible = true;
  onTip: (e: PointerEvent, which: 'a' | 'b') => void = () => {};
  onHinge: (e: PointerEvent) => void = () => {};
  onGrip: (e: PointerEvent) => void = () => {};
  /** Spitze, die beim Drehen am Griff stehen bleibt: die zuletzt gesetzte oder angeklickte */
  pivot: 'a' | 'b' = 'a';
  /** Spanne festgestellt: Ziehen an einer Spitze schwenkt sie um die andere, der Abstand bleibt */
  locked = false;
  /** gerade wird gedreht (Drehpunkt hervorheben) */
  turning = false;

  place(ax: number, ay: number, bx: number, by: number) { this.a = [ax, ay]; this.b = [bx, by]; this.side = bx >= ax ? 1 : -1; this.update(); }
  spread() { return Math.hypot(this.b[0] - this.a[0], this.b[1] - this.a[1]); }

  /** Neigung der Zirkelebene gegen das Papier (0 = flach liegend, π/2 = senkrecht stehend) */
  tilt = 0;
  /** Höhe der Spitzen über dem Papier (mm) */
  za = 0;
  zb = 0;

  /** Gelenk im Raum: Lage auf dem Papier, Höhe und Richtung Mitte→Gelenk */
  hinge3(): { p: V; z: number; w: [number, number, number] } {
    const [ax, ay] = this.a, [bx, by] = this.b;
    const dx = bx - ax, dy = by - ay, dz = this.zb - this.za;
    const d3 = Math.hypot(dx, dy, dz) || 1, dh = Math.hypot(dx, dy) || 1;
    const h = Math.sqrt(Math.max(0, this.leg * this.leg - (d3 / 2) ** 2));
    // bevorzugte Richtung: zur Gelenkseite, um tilt angehoben; senkrecht zur Verbindung der Spitzen gemacht
    const c = Math.cos(this.tilt), sn = Math.sin(this.tilt);
    let w: [number, number, number] = [(dy / dh) * this.side * c, (-dx / dh) * this.side * c, sn];
    const e = [dx / d3, dy / d3, dz / d3], we = w[0] * e[0] + w[1] * e[1] + w[2] * e[2];
    w = [w[0] - we * e[0], w[1] - we * e[1], w[2] - we * e[2]];
    const wl = Math.hypot(...w) || 1;
    w = [w[0] / wl, w[1] / wl, w[2] / wl];
    return { p: [(ax + bx) / 2 + w[0] * h, (ay + by) / 2 + w[1] * h], z: (this.za + this.zb) / 2 + w[2] * h, w };
  }
  hinge(): V { return this.hinge3().p; }

  update() {
    this.el.style.display = this.visible ? '' : 'none';
    const H = this.hinge3();
    const [hx, hy] = H.p;
    // Schatten: Licht von oben links; je höher ein Punkt, desto weiter fällt sein Schatten nach rechts unten
    const q = this.sz;
    const sh = (x: number, y: number, z: number): V => [x + (1.2 + z * 0.16) * q, y + (1.8 + z * 0.24) * q];
    const grow = (z: number) => (1 + Math.max(0, z) / 260) * q;
    const shH = sh(hx, hy, H.z);
    const pts = [this.a, this.b, H.p, shH, sh(...this.a, this.za), sh(...this.b, this.zb)];
    const x0 = Math.min(...pts.map((p) => p[0])) - 18 * q, y0 = Math.min(...pts.map((p) => p[1])) - 18 * q;
    const x1 = Math.max(...pts.map((p) => p[0])) + 18 * q, y1 = Math.max(...pts.map((p) => p[1])) + 18 * q;
    this.el.setAttribute('viewBox', `${f2(x0)} ${f2(y0)} ${f2(x1 - x0)} ${f2(y1 - y0)}`);
    this.el.setAttribute('width', f2((x1 - x0) * K)); this.el.setAttribute('height', f2((y1 - y0) * K));
    this.el.style.left = `${f2(x0 * K)}px`; this.el.style.top = `${f2(y0 * K)}px`;
    this.el.replaceChildren();
    const legPath = (h: V, tp: V, wh: number, wt: number) => {
      const [tx, ty] = tp;
      const L = Math.hypot(tx - h[0], ty - h[1]) || 1;
      const ux = (tx - h[0]) / L, uy = (ty - h[1]) / L, px = -uy, py = ux, tl = Math.min(6 * q, L * 0.3);
      return `M${f2(h[0] + px * wh)} ${f2(h[1] + py * wh)}L${f2(tx - ux * tl + px * wt)} ${f2(ty - uy * tl + py * wt)}L${f2(tx)} ${f2(ty)}L${f2(tx - ux * tl - px * wt)} ${f2(ty - uy * tl - py * wt)}L${f2(h[0] - px * wh)} ${f2(h[1] - py * wh)}Z`;
    };
    // Schatten zuerst, beide Schenkel
    for (const [tip, z] of [[this.a, this.za], [this.b, this.zb]] as const) {
      this.el.append(s('path', { d: legPath(shH, sh(tip[0], tip[1], z), 1.6 * q, 0.6 * q), fill: 'rgba(0,0,0,0.15)', 'pointer-events': 'none' }));
    }
    // der höher liegende Schenkel wird zuletzt gezeichnet
    const order = this.za > this.zb ? (['b', 'a'] as const) : (['a', 'b'] as const);
    for (const which of order) {
      const tip = this[which], z = which === 'a' ? this.za : this.zb;
      const [tx, ty] = tip;
      const L = Math.hypot(tx - hx, ty - hy) || 1;
      const ux = (tx - hx) / L, uy = (ty - hy) / L;
      const leg = s('path', { d: legPath(H.p, tip, 1.6 * grow(H.z), 0.6 * grow(z)), fill: 'url(#brass)', stroke: '#5a4a1c', 'stroke-width': 0.2, class: 'div-leg' });
      const hit = s('circle', { cx: f2(tx - ux * 12 * q), cy: f2(ty - uy * 12 * q), r: 9 * q, fill: 'transparent', class: 'div-tip' });
      for (const el of [leg, hit]) el.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.onTip(e, which); });
      this.el.append(leg, hit);
      if (z > 0.3) this.el.append(s('circle', { cx: f2(tx), cy: f2(ty), r: 0.35 * q, fill: '#3a3020', 'pointer-events': 'none' }));
    }
    // Griff: verkürzt, wenn er aus dem Papier heraus nach oben zeigt
    const g = 11 * grow(H.z), gs = grow(H.z);   // grow enthält q
    const hingeEl = s('g', { class: 'div-hinge' },
      s('path', { d: `M${f2(shH[0])} ${f2(shH[1])}L${f2(shH[0] + H.w[0] * g)} ${f2(shH[1] + H.w[1] * g)}`, stroke: 'rgba(0,0,0,0.15)', 'stroke-width': 2.2 * q, 'stroke-linecap': 'round' }),
      s('circle', { cx: f2(shH[0]), cy: f2(shH[1]), r: 4.6 * q, fill: 'rgba(0,0,0,0.13)' }),
      s('path', { d: `M${f2(hx)} ${f2(hy)}L${f2(hx + H.w[0] * g)} ${f2(hy + H.w[1] * g)}`, stroke: '#5a4a1c', 'stroke-width': 2.2 * gs, 'stroke-linecap': 'round' }),
      s('circle', { cx: f2(hx), cy: f2(hy), r: 4.6 * gs, fill: 'url(#brass)', stroke: this.locked ? '#b3261e' : '#5a4a1c', 'stroke-width': this.locked ? 0.9 : 0.3 }),
      s('circle', { cx: f2(hx), cy: f2(hy), r: 1.3 * gs, fill: this.locked ? '#b3261e' : '#6b5a24' }));
    hingeEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.onHinge(e); });
    // Drehknopf am oberen Ende: dreht um die feste Spitze, die Spanne bleibt
    const gx = hx + H.w[0] * g, gy = hy + H.w[1] * g;
    const grip = s('g', { class: 'div-grip' },
      s('circle', { cx: f2(gx), cy: f2(gy), r: 2.3 * gs, fill: 'url(#brass)', stroke: '#5a4a1c', 'stroke-width': 0.3 }),
      s('path', { d: `M${f2(gx - 1.1 * gs)} ${f2(gy)}h${f2(2.2 * gs)}M${f2(gx)} ${f2(gy - 1.1 * gs)}v${f2(2.2 * gs)}`, stroke: '#5a4a1c', 'stroke-width': 0.25 }),
      s('circle', { cx: f2(gx), cy: f2(gy), r: 6 * q, fill: 'transparent' }));
    grip.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.onGrip(e); });
    // feste Spitze markieren
    const [px, py] = this[this.pivot];
    this.el.append(hingeEl, grip,
      s('circle', { cx: f2(px), cy: f2(py), r: (this.turning ? 2.2 : 1.4) * q, fill: 'none', stroke: '#b3261e', 'stroke-width': this.turning ? 0.45 : 0.25, opacity: this.turning ? 1 : 0.7, 'pointer-events': 'none' }));
  }
}
// ── Bleistift ──────────────────────────────────────────────────────────
export interface PencilLine { x1: number; y1: number; x2: number; y2: number }

export class Pencil {
  lines: PencilLine[] = [];
  readonly el: SVGSVGElement;
  constructor(x0: number, y0: number, w: number, h: number) {
    this.el = spriteSvg('pencil', x0, y0, w, h);
  }
  render(extra?: PencilLine) {
    const all = extra ? [...this.lines, extra] : this.lines;
    this.el.replaceChildren(...all.map((l) => s('line', { x1: f2(l.x1), y1: f2(l.y1), x2: f2(l.x2), y2: f2(l.y2), stroke: '#262626', 'stroke-width': 0.4, 'stroke-linecap': 'round', opacity: 0.92 })));
  }
  /** nächste Linie zu einem Punkt */
  nearest(x: number, y: number, tol: number): number {
    let best = -1, bd = tol;
    this.lines.forEach((l, i) => {
      const dx = l.x2 - l.x1, dy = l.y2 - l.y1, L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - l.x1) * dx + (y - l.y1) * dy) / L2));
      const d = Math.hypot(l.x1 + t * dx - x, l.y1 + t * dy - y);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
}

// ── Werkbank: Zusammenspiel der Werkzeuge ─────────────────────────────
export class Bench {
  readonly kurs = new Triangle(300);
  readonly dividers = new Dividers();
  readonly pencil: Pencil;
  /** Ablesehilfe: Wert erst nach Klick auf das Werkzeug zeigen, bis es wieder bewegt wird */
  private shown = { kurs: false, dividers: false };
  private lastHint = -Infinity;

  /** Werkzeuge an den Zoom anpassen: beim Hineinzoomen bis auf die halbe Größe kleiner, damit sie handlich bleiben */
  setZoom(mmPerPx: number) {
    // höchstens auf die Hälfte: tiefer hineinzoomen vergrößert dann wieder – zum Ablesen der Gradzahlen
    const k = Math.max(0.5, Math.min(1, (900 * mmPerPx) / this.kurs.L)), d = Math.max(0.5, Math.min(1, (380 * mmPerPx) / 130));
    if (Math.abs(k - this.kurs.sz) > 0.02 * k) { this.kurs.sz = k; this.kurs.update(); }
    if (Math.abs(d - this.dividers.sz) > 0.02 * d) { this.dividers.sz = d; this.dividers.update(); }
  }

  constructor(private host: ToolHost, sheet: { x0: number; y0: number; w: number; h: number }) {
    this.pencil = new Pencil(sheet.x0, sheet.y0, sheet.w, sheet.h);
    this.kurs.host = host;
    this.kurs.onGrab = (e, rot) => (rot ? this.rotate(e) : this.move(e));
    this.dividers.onTip = (e, w) => this.dragTip(e, w);
    this.dividers.onHinge = (e) => this.dragHinge(e);
    this.dividers.onGrip = (e) => this.dragGrip(e);
  }

  // Kursdreieck ──────────────────────────────────────────
  private move(e: PointerEvent) {
    const t = this.kurs;
    const [mx, my] = this.host.toMM(e);
    const x0 = t.x, y0 = t.y;
    lift(t.el, true);
    this.host.capture(e, (x, y) => {
      t.x = x0 + x - mx; t.y = y0 + y - my; t.update();
      this.shown.kurs = false; this.host.changed();
    }, (moved) => {
      lift(t.el, false);
      if (!moved) this.shown.kurs = !this.shown.kurs;
      this.host.changed();
    });
  }
  private rotate(e: PointerEvent) {
    const t = this.kurs;
    const [mx, my] = this.host.toMM(e);
    const a0 = Math.atan2(my - t.y, mx - t.x), c0 = t.course;
    lift(t.el, true);
    const sx = e.clientX, sy = e.clientY;
    this.host.capture(e, (x, y, ev) => {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) <= 3) return;   // Klick, kein Drehen
      this.shown.kurs = false;
      let c = c0 + (Math.atan2(y - t.y, x - t.x) - a0) / D2R;
      if (ev.shiftKey) c = c0 + (c - c0) * 0.15;
      if (this.host.helper()) c = Math.round(c * 2) / 2;
      const n = apexDown(c);
      // über die Senkrechte gedreht: Dreieck umgedreht, die Linie bleibt dieselbe
      if (Math.abs(n - t.course) > 90) this.flipHint();
      t.course = n;
      t.update(); this.host.changed();
    }, (moved) => {
      lift(t.el, false);
      if (!moved) this.shown.kurs = !this.shown.kurs;   // auch an den Enden: Klick zeigt den Kurs
      this.host.changed();
    });
  }
  /** Kursdreieck um einen Betrag drehen (Tasten), Spitze bleibt unten */
  turn(by: number) {
    const n = apexDown(this.kurs.course + by);
    if (Math.abs(n - this.kurs.course) > 90) this.flipHint();
    this.kurs.course = n; this.kurs.update(); this.shown.kurs = false; this.host.changed();
  }
  private flipHint() {
    const now = performance.now();
    if (now - this.lastHint < 15000) return;
    this.lastHint = now;
    this.host.hint('Spitze nach unten',
      'Das Kursdreieck liegt immer mit der Spitze nach unten – deshalb wurde es umgedreht, die Linie bleibt dieselbe. ' +
      'So gilt eine feste Leseregel am Meridian: Kurs nach Osten → schwarze Zahl, Kurs nach Westen → rote Zahl (+180°). ' +
      'Mit der Spitze nach oben kehrt sich die Regel um – eine typische Ursache für 180°-Fehler.');
  }

  // Zirkel ────────────────────────────────────────────────
  /** Spitze ziehen. Frei: spreizen. Spanne fest: der ganze Zirkel wird an dieser Spitze getragen.
   *  Über der Breitenskala am linken/rechten Rand rastet die Spitze auf die Teilung ein (volle Minute bevorzugt);
   *  mit fester Spanne legt sich der Zirkel dann an der Skala entlang. */
  private dragTip(e: PointerEvent, which: 'a' | 'b') {
    const D = this.dividers;
    D.pivot = which;
    const [mx, my] = this.host.toMM(e);
    const ox = D[which][0] - mx, oy = D[which][1] - my;
    const otherKey = which === 'a' ? 'b' : 'a';
    const spread0 = D.locked ? D.spread() : null;
    const rel0: V = [D[otherKey][0] - D[which][0], D[otherKey][1] - D[which][1]];
    lift(D.el, true);
    this.host.capture(e, (px, py) => {
      let x = px + ox, y = py + oy;
      const sc = this.scaleSnap(x, y);
      if (sc) [x, y] = sc.p;
      if (spread0 !== null) {
        // tragen: Abstand bleibt; an der Skala senkrecht entlang, sonst Richtung beibehalten
        let o: V = [x + rel0[0], y + rel0[1]];
        if (sc) {
          const H = this.host.proj.height;
          let dir = rel0[1] > 0 ? 1 : -1;
          if (y + dir * spread0 > H || y + dir * spread0 < 0) dir = -dir;
          o = [x, y + dir * spread0];
        }
        D[which] = [x, y]; D[otherKey] = o;
        // an der Skala: Gelenk zur Karte hin, nicht über den Rand hinaus
        if (sc) D.side = Math.sign(D.b[1] - D.a[1]) * (x < 0 ? 1 : -1) || 1;
      } else {
        const [cx, cy] = D[otherKey];
        const d = Math.hypot(x - cx, y - cy) || 1, max = D.leg * 1.9;
        if (d > max) { x = cx + ((x - cx) / d) * max; y = cy + ((y - cy) / d) * max; }
        D[which] = [x, y];
      }
      D.update(); this.shown.dividers = false; this.host.changed();
    }, (moved) => {
      lift(D.el, false);
      if (!moved) this.shown.dividers = !this.shown.dividers;
      this.host.changed();
    });
  }
  /** Einrasten auf der Breitenskala (Band am linken/rechten Kartenrand): x auf die Bandmitte, y auf 0,1′, nahe einer vollen Minute auf diese */
  private scaleSnap(x: number, y: number): { p: V; full: boolean } | null {
    const P = this.host.proj, W = P.width, H = P.height, B = 4;
    const tol = B / 2 + 10 * this.host.mmPerPx();
    const cx = Math.abs(x + B / 2) < tol ? -B / 2 : Math.abs(x - (W + B / 2)) < tol ? W + B / 2 : null;
    if (cx === null || y < 0 || y > H) return null;
    const minutes = P.lat(y) * 60;
    const full = Math.abs(minutes - Math.round(minutes)) < Math.max(0.2, (8 * this.host.mmPerPx()) / P.mmPerNm(y));
    const m = full ? Math.round(minutes) : Math.round(minutes * 10) / 10;
    return { p: [cx, P.y(m / 60)], full };
  }
  /** am Drehknopf: um die feste Spitze drehen, Spanne bleibt */
  private dragGrip(e: PointerEvent) {
    const D = this.dividers;
    const fixed = D.pivot, free = fixed === 'a' ? 'b' : 'a';
    const P: V = [...D[fixed]], Q: V = [...D[free]];
    const r = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
    const [mx, my] = this.host.toMM(e);
    const g0 = Math.atan2(my - P[1], mx - P[0]), q0 = Math.atan2(Q[1] - P[1], Q[0] - P[0]);
    D.turning = true; lift(D.el, true);
    this.host.capture(e, (x, y) => {
      const g = q0 + Math.atan2(y - P[1], x - P[0]) - g0;
      D[free] = [P[0] + Math.cos(g) * r, P[1] + Math.sin(g) * r];
      D.update(); this.shown.dividers = false; this.host.changed();
    }, (moved) => {
      D.turning = false; lift(D.el, false);
      if (!moved) this.shown.dividers = !this.shown.dividers;
      D.update(); this.host.changed();
    });
  }
  private dragHinge(e: PointerEvent) {
    const D = this.dividers;
    const [mx, my] = this.host.toMM(e);
    const a0: V = [...D.a], b0: V = [...D.b];
    lift(D.el, true);
    this.host.capture(e, (x, y) => {
      D.a = [a0[0] + x - mx, a0[1] + y - my]; D.b = [b0[0] + x - mx, b0[1] + y - my];
      D.update(); this.host.changed();
    }, (moved) => {
      lift(D.el, false);
      if (!moved) this.setLocked(!D.locked);
      this.host.changed();
    });
  }
  /** Spanne feststellen/lösen (Klick aufs Gelenk, Taste F) */
  setLocked(on: boolean) { this.dividers.locked = on; this.dividers.update(); this.host.changed(); }

  // Bleistift ─────────────────────────────────────────────
  /** Strich ziehen. Nah an einer Dreieckskante (oder auf dem Dreieck) angesetzt klebt er an der Kante;
   *  freie Striche enden an der Kante – durch das Dreieck hindurch geht es nicht. */
  draw(e: PointerEvent) {
    const T = this.kurs;
    const [x0, y0] = this.host.toMM(e);
    const tol = PEN_EDGE_PX * this.host.mmPerPx();
    let glue = T.nearEdge(x0, y0, tol);
    if (!glue && T.visible && T.contains(x0, y0)) glue = T.nearEdge(x0, y0, Infinity);
    // am Lineal liegt der Strich knapp außerhalb der Kante (nicht unter dem Kantenstrich des Dreiecks)
    let off: V = [0, 0];
    if (glue) {
      const { a, b } = glue.e, [gx, gy] = T.toWorld(0, -T.L / 6);
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      let n: V = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
      if (dot(n, [glue.q[0] - gx, glue.q[1] - gy]) < 0) n = [-n[0], -n[1]];
      off = [n[0] * 0.6, n[1] * 0.6];
    }
    const start: V = glue ? [glue.q[0] + off[0], glue.q[1] + off[1]] : [x0, y0];
    const line: PencilLine = { x1: start[0], y1: start[1], x2: start[0], y2: start[1] };
    this.host.capture(e, (x, y) => {
      let end: V;
      if (glue) {
        const { a, b } = glue.e;
        const ab: V = [b[0] - a[0], b[1] - a[1]], L2 = dot(ab, ab);
        const t = Math.max(0, Math.min(1, dot([x - a[0], y - a[1]], ab) / L2));
        end = [a[0] + t * ab[0] + off[0], a[1] + t * ab[1] + off[1]];
      } else end = T.clip(start, [x, y]);
      line.x2 = end[0]; line.y2 = end[1];
      this.pencil.render(line);
    }, () => {
      if (Math.hypot(line.x2 - line.x1, line.y2 - line.y1) >= 0.8) this.pencil.lines.push(line);
      this.pencil.render(); this.host.changed();
    });
  }
  erase(x: number, y: number) {
    const i = this.pencil.nearest(x, y, Math.max(2.5, 8 * this.host.mmPerPx()));
    if (i < 0) return;
    this.pencil.lines.splice(i, 1); this.pencil.render(); this.host.changed();
  }
  clear() { this.pencil.lines = []; this.pencil.render(); this.host.changed(); }

  /** Wert am Werkzeug zeigen wie nach einem Klick (Demo) */
  reveal(kind: 'kurs' | 'dividers', on = true) { this.shown[kind] = on; this.host.changed(); }

  // Anzeigen (Bildschirm-Overlay, Karten-mm) ──────────────
  readouts(): { x: number; y: number; text: string; cls?: string }[] {
    const out: { x: number; y: number; text: string; cls?: string }[] = [];
    const help = this.host.helper();
    const t = this.kurs;
    if (t.visible && help && this.shown.kurs) {
      const [dx, dy] = t.dir();
      // auf der freien Seite der Hypotenuse (oberhalb, die Spitze zeigt nach unten)
      out.push({ x: t.x + dy * 8, y: t.y - dx * 8, text: `${deg3(t.course - 180)}° / ${deg3(t.course)}°` });
    }
    const D = this.dividers;
    if (D.visible) {
      const [hx, hy] = D.hinge();
      const mx = (D.a[0] + D.b[0]) / 2, my = (D.a[1] + D.b[1]) / 2, gl = Math.hypot(hx - mx, hy - my) || 1;
      const ox = hx + ((hx - mx) / gl) * 18, oy = hy + ((hy - my) / gl) * 18;
      const parts: string[] = [];
      if (help && this.shown.dividers) parts.push(`${nmFmt(rhumb(this.host.proj, D.a[0], D.a[1], D.b[0], D.b[1]).nm)} sm`);
      if (D.locked) parts.push('Spanne fest');
      if (parts.length) out.push({ x: ox, y: oy, text: parts.join(' · '), cls: D.locked ? 'lock' : '' });
    }
    return out;
  }
}

/** Gemeinsame Verläufe für alle Werkzeug-SVGs (verstecktes SVG im Dokument) */
export function toolDefs(): SVGSVGElement {
  const svg = s('svg', { width: 0, height: 0, style: 'position:absolute', 'aria-hidden': 'true' });
  svg.append(s('defs', {},
    s('linearGradient', { id: 'brass', x1: 0, y1: 0, x2: 1, y2: 1 },
      s('stop', { offset: '0', 'stop-color': '#f3e3a1' }), s('stop', { offset: '0.45', 'stop-color': '#c9a548' }), s('stop', { offset: '1', 'stop-color': '#8a6d24' })),
    s('linearGradient', { id: 'triSheen', x1: 0, y1: 0, x2: 0.6, y2: 1 },
      s('stop', { offset: '0', 'stop-color': '#ffffff', 'stop-opacity': 0.35 }), s('stop', { offset: '0.5', 'stop-color': '#ffffff', 'stop-opacity': 0 }), s('stop', { offset: '1', 'stop-color': '#ffffff', 'stop-opacity': 0.18 }))));
  return svg;
}
