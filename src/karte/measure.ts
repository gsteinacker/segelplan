// Messen mit dem Stechzirkel: Startpunkt anklicken, dann die nächsten Punkte. Der Zirkel schreitet jede Teilstrecke
// mit seiner Spanne ab (Animation), das Reststück wird zugeklappt abgegriffen; an jedem Schritt bleibt ein Einstich.
// Mehrere Strecken bleiben nebeneinander stehen (zum Vergleichen von Wegen).
import { Projection, rhumb, s } from './chart';
import { spriteSvg, type Dividers, type Pencil, type ToolHost } from './tools';
import { el } from '../ui/controls';

type V = [number, number];
const nmFmt = (v: number) => v.toFixed(2).replace('.', ',');
const COLORS = ['#1d4f86', '#b0167a', '#1f7a3a', '#b25a00', '#5b3aa8'];

/** Kamera: Ansicht verschieben, damit Punkte sichtbar sind, und wieder zurück */
export interface Cam { save(): unknown; show(pts: V[]): Promise<void>; restore(state: unknown): Promise<void> }
interface Leg { a: V; b: V; steps: number; spanNm: number; restNm: number; nm: number }
interface Route { no: number; color: string; start: V; legs: Leg[]; pricks: V[]; done: boolean }

const pause = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
function anim(ms: number, f: (t: number) => void): Promise<void> {
  return new Promise((res) => {
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      f(ease(t));
      if (t < 1) requestAnimationFrame(tick); else res();
    };
    requestAnimationFrame(tick);
  });
}

export class Measure {
  readonly layer: SVGSVGElement;
  readonly panel: HTMLElement;
  routes: Route[] = [];
  private cur: Route | null = null;
  private queue: V[] = [];
  private busy = false;
  private nextNo = 1;
  private spanOut: HTMLElement;
  private list: HTMLElement;

  constructor(private host: ToolHost, private D: Dividers, private pencil: Pencil, private proj: Projection,
    sheet: { x0: number; y0: number; w: number; h: number }, private cam?: Cam, onClose?: () => void) {
    this.layer = spriteSvg('measure', sheet.x0, sheet.y0, sheet.w, sheet.h);
    this.spanOut = el('b', {}, '');
    this.list = el('div', { class: 'm-list' });
    const spanBtns = el('div', { class: 'seg small' });
    for (const nm of [0.5, 1, 2, 5]) {
      const b = el('button', { type: 'button' }, nm === 0.5 ? '½ sm' : `${nm} sm`);
      b.addEventListener('click', () => void this.setSpan(nm));
      spanBtns.append(b);
    }
    const newBtn = el('button', { type: 'button', class: 'chip' }, 'Neue Strecke');
    newBtn.addEventListener('click', () => this.finish());
    const clearBtn = el('button', { type: 'button', class: 'chip' }, 'Alle löschen');
    clearBtn.addEventListener('click', () => { this.routes = []; this.cur = null; this.nextNo = 1; this.render(); });
    const closeBtn = el('button', { type: 'button', class: 'm-close', title: 'Abschreiten beenden (Esc) – der Zirkel bleibt frei benutzbar' }, '×');
    closeBtn.addEventListener('click', () => onClose?.());
    this.panel = el('div', { class: 'panel measure-panel' },
      el('div', { class: 'm-title' }, el('span', {}, 'Strecke abschreiten mit dem Zirkel'), closeBtn),
      el('div', { class: 'm-row' }, el('span', {}, 'Zirkelspanne '), this.spanOut, spanBtns),
      el('p', { class: 'm-help' }, 'Klick: Startpunkt, weitere Klicks: nächste Punkte – der Zirkel schreitet die Strecke ab. Doppelklick oder Enter beendet die Strecke, der nächste Klick beginnt eine neue. Die Spanne lässt sich auch an den Zirkelspitzen einstellen, z. B. an der Breitenskala. Der letzte Schritt geht über das Ziel hinaus; das Reststück wird am Kartenrand abgegriffen.'),
      this.list,
      el('div', { class: 'm-row' }, newBtn, clearBtn));
    this.render();
  }

  /** Spanne des Zirkels in sm, gemessen an seiner Lage (Breitenskala gilt auf derselben Breite) */
  spanNm(): number { return this.D.spread() / this.proj.mmPerNm((this.D.a[1] + this.D.b[1]) / 2); }

  /** Zirkel auf eine Spanne öffnen/schließen (Animation) */
  async setSpan(nm: number) {
    if (this.busy) return;
    this.busy = true;
    const D = this.D;
    D.visible = true;
    const [ax, ay] = D.a;
    const target = nm * this.proj.mmPerNm(ay);
    const d0 = D.spread() || 1, ux = (D.b[0] - ax) / d0, uy = (D.b[1] - ay) / d0;
    await anim(350, (t) => { const L = d0 + (target - d0) * t; D.b = [ax + ux * L, ay + uy * L]; D.update(); this.host.changed(); });
    this.busy = false;
    this.render();
  }

  /** Klick in die Karte (Karten-mm); rastet an Bleistiftlinien und ihren Enden ein */
  click(x: number, y: number) {
    this.queue.push(this.snap(x, y));
    void this.run();
  }
  /** Strecke beenden; der nächste Klick beginnt eine neue */
  finish() {
    if (this.cur) { this.cur.done = true; if (!this.cur.legs.length) this.routes = this.routes.filter((r) => r !== this.cur); }
    this.cur = null;
    this.render();
  }

  private snap(x: number, y: number): V {
    const tol = 10 * this.host.mmPerPx();
    let best: V = [x, y], bd = tol;
    for (const l of this.pencil.lines) for (const p of [[l.x1, l.y1], [l.x2, l.y2]] as V[]) {
      const d = Math.hypot(p[0] - x, p[1] - y);
      if (d < bd) { bd = d; best = p; }
    }
    if (bd < tol) return best;
    const i = this.pencil.nearest(x, y, tol * 0.7);
    if (i < 0) return [x, y];
    const l = this.pencil.lines[i];
    const dx = l.x2 - l.x1, dy = l.y2 - l.y1, L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - l.x1) * dx + (y - l.y1) * dy) / L2));
    return [l.x1 + t * dx, l.y1 + t * dy];
  }

  private async run() {
    if (this.busy) return;
    this.busy = true;
    while (this.queue.length) {
      const p = this.queue.shift()!;
      if (!this.cur) {
        this.cur = { no: this.nextNo++, color: COLORS[(this.nextNo - 2) % COLORS.length], start: p, legs: [], pricks: [p], done: false };
        this.routes.push(this.cur);
        await this.moveTo(p);
        this.render();
        continue;
      }
      const from = this.cur.legs.length ? this.cur.legs[this.cur.legs.length - 1].b : this.cur.start;
      if (Math.hypot(p[0] - from[0], p[1] - from[1]) < 0.5) continue;
      await this.walk(this.cur, from, p);
      this.render();
    }
    this.busy = false;
  }

  /** Zirkel mit der aktuellen Spanne so ansetzen, dass Spitze a auf p steht */
  private async moveTo(p: V) {
    const D = this.D;
    D.visible = true;
    const a0: V = [...D.a], b0: V = [...D.b];
    await anim(450, (t) => {
      D.a = [a0[0] + (p[0] - a0[0]) * t, a0[1] + (p[1] - a0[1]) * t];
      D.b = [b0[0] + (p[0] - a0[0]) * t, b0[1] + (p[1] - a0[1]) * t];
      D.update(); this.host.changed();
    });
  }

  /** Eine Teilstrecke abschreiten: der Zirkel steht schräg auf dem Papier und wird um die stehende Spitze
   *  umgeschlagen, abwechselnd links und rechts herum (die freie Spitze hebt dabei ab). Der letzte Schritt
   *  schießt über das Ziel hinaus; das Reststück wird zugeklappt und an der Breitenskala abgegriffen. */
  private async walk(route: Route, a: V, b: V) {
    const D = this.D;
    const span = Math.max(D.spread(), 0.5);
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u: V = [(b[0] - a[0]) / dist, (b[1] - a[1]) / dist];
    const nL: V = [u[1], -u[0]];
    const n = Math.floor(dist / span + 1e-6);
    const mmNm = this.proj.mmPerNm((a[1] + b[1]) / 2);
    const at = (k: number): V => [a[0] + u[0] * span * k, a[1] + u[1] * span * k];
    const set = (p: V, q: V, zq = 0) => { D.a = p; D.b = q; D.za = 0; D.zb = zq; D.update(); this.host.changed(); };
    const TILT = 0.95, BETA = 1.0; // Neigung der Zirkelebene, Steilheit der Schwenkbahn
    // ansetzen: Spitze a auf den Startpunkt, die andere voraus in Richtung Ziel; dabei aufrichten
    const a0: V = [...D.a], b0: V = [...D.b], tilt0 = D.tilt;
    const ang0 = Math.atan2(b0[1] - a0[1], b0[0] - a0[0]), ang1 = Math.atan2(u[1], u[0]);
    let dAng = ang1 - ang0; while (dAng > Math.PI) dAng -= 2 * Math.PI; while (dAng < -Math.PI) dAng += 2 * Math.PI;
    let side = 1;
    D.side = side;
    await anim(550, (t) => {
      const p: V = [a0[0] + (a[0] - a0[0]) * t, a0[1] + (a[1] - a0[1]) * t];
      const g = ang0 + dAng * t;
      D.tilt = tilt0 + (TILT - tilt0) * t;
      set(p, [p[0] + Math.cos(g) * span, p[1] + Math.sin(g) * span], 8 * Math.sin(Math.PI * t));
    });
    const ms = Math.max(500, Math.min(800, 10000 / Math.max(1, n)));
    const hold = Math.round(ms * 0.35);
    /** um P umschlagen: die freie Spitze kommt von hinten, hebt ab und setzt vorn auf (Länge L am Ende) */
    const flip = async (P: V, Lend = span) => {
      side = -side; D.side = side;           // die Rollen der Spitzen tauschen → Gelenkseite wechselt
      const sw = side;                       // geschwenkt wird zur Seite gegenüber dem Gelenk … und abwechselnd
      await anim(ms, (t) => {
        const ph = Math.PI * t, L = span + (Lend - span) * t;
        const lat = Math.sin(ph) * Math.cos(BETA) * L * sw, up = Math.sin(ph) * Math.sin(BETA) * L;
        set(P, [P[0] - u[0] * L * Math.cos(ph) + nL[0] * lat, P[1] - u[1] * L * Math.cos(ph) + nL[1] * lat], up);
      });
    };
    if (n >= 1) { route.pricks.push(at(1)); this.render(); await pause(hold); }
    for (let k = 1; k < n; k++) {
      await flip(at(k));
      route.pricks.push(at(k + 1));
      this.render();
      await pause(hold);
    }
    const last = at(n), rest = dist - n * span;
    let restNm = rest / mmNm;
    if (rest > 0.05) {
      // über das Ziel hinaus (bei n = 0 steht die vordere Spitze schon jenseits des Ziels)
      if (n >= 1) await flip(last);
      await pause(Math.max(hold, 350));
      // zuklappen: die vordere Spitze auf das Ziel zurück
      await anim(550, (t) => { const L = span + (rest - span) * t; set(last, [last[0] + u[0] * L, last[1] + u[1] * L]); });
      route.pricks.push(b);
      this.render();
      await pause(300);
      restNm = await this.readAtScale(last, b, (a[1] + b[1]) / 2);
    }
    route.legs.push({ a, b, steps: n, spanNm: span / mmNm, restNm, nm: rhumb(this.proj, a[0], a[1], b[0], b[1]).nm });
    // wieder auf die Spanne öffnen, Spitze a auf dem Ziel, bereit für den nächsten Abschnitt
    const p0: V = [...D.a], q0: V = [...D.b];
    const L0 = Math.hypot(q0[0] - p0[0], q0[1] - p0[1]) || 1;
    const v: V = [(q0[0] - p0[0]) / L0, (q0[1] - p0[1]) / L0];
    await anim(450, (t) => { const L = L0 + (span - L0) * t; set(p0, [p0[0] + v[0] * L, p0[1] + v[1] * L]); });
  }

  /** Spanne p→q zur Breitenskala am näheren Kartenrand tragen, dort an einer vollen Minute ansetzen und ablesen.
   *  Liefert das Abgelesene in sm (= Bogenminuten der Breite); stellt den Zirkel danach mit Spitze a auf q ab. */
  private async readAtScale(p: V, q: V, yRef: number): Promise<number> {
    const D = this.D, P = this.proj;
    const r = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const W = P.width, Hh = P.height;
    const left = (p[0] + q[0]) / 2 < W / 2;
    const x = left ? -2 : W + 2;
    let minute = Math.round(P.lat(yRef) * 60);
    let y1 = P.y(minute / 60), y2 = y1 - r;                 // eine Spitze auf der Minute, die andere nach Norden
    if (y2 < 0) { y2 = y1 + r; }
    if (y2 > Hh || y1 > Hh || y1 < 0) { minute = Math.round(P.lat(Hh / 2) * 60); y1 = P.y(minute / 60); y2 = y1 - r; }
    const A: V = [x, y1], B: V = [x, y2];
    const saved = this.cam?.save();
    // hinübertragen: angehoben, dabei in die Senkrechte drehen; Gelenk nach außen
    const camGo = this.cam?.show([A, B, p, q]);
    D.side = (left ? -1 : 1) * (y2 < y1 ? 1 : -1);   // Gelenk zur Karte hin
    await this.carry([p, q], [A, B], 900);
    await camGo;
    const nm = Math.abs(P.lat(y2) - P.lat(y1)) * 60;
    const ly = Math.max(y1, y2) + 7;   // unter der unteren Spitze, frei von den Schenkeln
    const tag = s('g', {},
      s('rect', { x: left ? x + 4 : x - 34, y: ly - 3.2, width: 30, height: 6.4, rx: 1.2, fill: 'rgba(255,253,245,0.94)', stroke: '#1d4f86', 'stroke-width': 0.25 }),
      s('text', { x: left ? x + 19 : x - 19, y: ly + 1.1, 'font-size': 3.2, 'font-weight': 700, fill: '#1d4f86', 'text-anchor': 'middle' }, `Rest ${nmFmt(nm)} sm`));
    this.layer.append(tag);
    await pause(1600);
    tag.remove();
    // zurück: Spitze a auf das Ziel q, die andere zurück auf der Strecke
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const back: V = [q[0] - ((q[0] - p[0]) / L) * r, q[1] - ((q[1] - p[1]) / L) * r];
    const camBack = saved ? this.cam!.restore(saved) : undefined;
    await this.carry([A, B], [q, back], 900);
    await camBack;
    return nm;
  }

  /** Zirkel angehoben von einer Lage zur anderen tragen (Spanne bleibt) */
  private async carry(from: [V, V], to: [V, V], ms: number) {
    const D = this.D;
    const m0: V = [(from[0][0] + from[1][0]) / 2, (from[0][1] + from[1][1]) / 2], m1: V = [(to[0][0] + to[1][0]) / 2, (to[0][1] + to[1][1]) / 2];
    const g0 = Math.atan2(from[1][1] - from[0][1], from[1][0] - from[0][0]), g1 = Math.atan2(to[1][1] - to[0][1], to[1][0] - to[0][0]);
    let dg = g1 - g0; while (dg > Math.PI) dg -= 2 * Math.PI; while (dg < -Math.PI) dg += 2 * Math.PI;
    const r = Math.hypot(from[1][0] - from[0][0], from[1][1] - from[0][1]) / 2;
    await anim(ms, (t) => {
      const m: V = [m0[0] + (m1[0] - m0[0]) * t, m0[1] + (m1[1] - m0[1]) * t], g = g0 + dg * t, z = 22 * Math.sin(Math.PI * t);
      D.a = [m[0] - Math.cos(g) * r, m[1] - Math.sin(g) * r]; D.b = [m[0] + Math.cos(g) * r, m[1] + Math.sin(g) * r];
      D.za = z; D.zb = z; D.update(); this.host.changed();
    });
    D.za = 0; D.zb = 0; D.update();
  }

  /** im Messen-Modus steht der Zirkel schräg auf dem Papier, sonst liegt er flach */
  async setActive(on: boolean) {
    const D = this.D, t0 = D.tilt, t1 = on ? 0.95 : 0;
    if (t0 === t1) return;
    await anim(350, (t) => { D.tilt = t0 + (t1 - t0) * t; D.update(); this.host.changed(); });
  }

  refreshSpan() { this.spanOut.textContent = `${nmFmt(this.spanNm())} sm`; }

  render() {
    this.spanOut.textContent = `${nmFmt(this.spanNm())} sm`;
    // Karte: gepunktete Strecke, Einstiche, Nummer am Start
    this.layer.replaceChildren();
    for (const r of this.routes) {
      if (!r.legs.length && r.done) continue;
      let d = `M${r.start[0]} ${r.start[1]}`;
      for (const l of r.legs) d += `L${l.b[0]} ${l.b[1]}`;
      this.layer.append(s('path', { d, fill: 'none', stroke: r.color, 'stroke-width': 0.25, 'stroke-dasharray': '0.6 0.9', opacity: 0.8 }));
      for (const p of r.pricks) this.layer.append(s('circle', { cx: p[0], cy: p[1], r: 0.45, fill: 'none', stroke: r.color, 'stroke-width': 0.2 }), s('circle', { cx: p[0], cy: p[1], r: 0.12, fill: '#222' }));
      this.layer.append(s('text', { x: r.start[0] - 2.2, y: r.start[1] - 1.6, 'font-size': 3, 'font-weight': 700, fill: r.color, 'text-anchor': 'end' }, String(r.no)));
    }
    // Liste
    this.list.replaceChildren(...this.routes.filter((r) => r.legs.length || !r.done).map((r) => {
      const total = r.legs.reduce((a, l) => a + l.steps * l.spanNm + l.restNm, 0);
      const del = el('button', { type: 'button', class: 'm-del', title: 'Strecke löschen' }, '×');
      del.addEventListener('click', () => { this.routes = this.routes.filter((q) => q !== r); if (this.cur === r) this.cur = null; this.render(); });
      // jeder Abschnitt so, wie er abgeschritten wurde: Schritte × Spanne + am Rand abgegriffener Rest
      const calc = r.legs.length
        ? r.legs.map((l) => l.restNm > 0.005 ? `(${l.steps} × ${nmFmt(l.spanNm)} + ${nmFmt(l.restNm)})` : `(${l.steps} × ${nmFmt(l.spanNm)})`).join(' + ') + ' = '
        : 'Startpunkt gesetzt – nächsten Punkt anklicken';
      return el('div', { class: `m-route${r === this.cur ? ' active' : ''}` },
        el('span', { class: 'm-no' }, String(r.no)),
        el('span', { class: 'm-calc' }, calc, r.legs.length ? el('b', {}, `${nmFmt(total)} sm`) : null),
        del);
    }));
    this.list.querySelectorAll<HTMLElement>('.m-no').forEach((e, i) => { e.style.background = this.routes.filter((r) => r.legs.length || !r.done)[i].color; });
  }
}
