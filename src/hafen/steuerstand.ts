// Bedienelemente des Steuerstands: Gashebel (senkrecht), Rad bzw. Pinne und das Bild des Bootes von oben,
// an dem man die Segel wählt und am Desktop die Schot zieht. Nur Darstellung und Eingabe – was ein Wert
// bedeutet, weiß main.ts.
import type { Steering } from '../view/helmView';
import { el } from '../ui/controls';

const NS = 'http://www.w3.org/2000/svg';
function svg(tag: string, attrs: Record<string, string | number>, ...children: SVGElement[]): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.append(...children);
  return e;
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** nur bei Änderung schreiben – der Steuerstand wird jedes Bild aufgefrischt */
function attr(e: Element, k: string, v: string) { if (e.getAttribute(k) !== v) e.setAttribute(k, v); }

export interface Regler { root: HTMLElement; set(v: number): void }

/** Gashebel: oben voraus (+1), unten zurück (−1), rastet um Neutral ein */
export function gashebel(o: { text: (v: number) => string; onInput: (v: number) => void }): Regler {
  const griff = el('i', { class: 'gas-griff' });
  const weg = el('i', { class: 'gas-weg' });
  const root = el('div', { class: 'gas', role: 'slider', tabindex: '0', title: 'Gashebel: oben voraus, unten zurück (↑ / ↓)',
    'aria-label': 'Gashebel', 'aria-orientation': 'vertical', 'aria-valuemin': '-100', 'aria-valuemax': '100' }, el('i', { class: 'gas-bahn' }, weg), griff);
  let val = 0;
  const set = (v: number) => {
    val = v;
    root.style.setProperty('--v', String(v));
    root.classList.toggle('zurueck', v < 0);
    root.classList.toggle('neutral-lage', v === 0);
    attr(root, 'aria-valuenow', String(Math.round(v * 100)));
    attr(root, 'aria-valuetext', o.text(v));
  };
  let griffY: number | null = null; // Abstand Finger – Griffmitte
  const hub = () => (root.clientHeight - griff.offsetHeight) / 2;
  const mitte = () => { const r = root.getBoundingClientRect(); return r.top + r.height / 2; };
  const zieh = (y: number) => {
    const roh = clamp((mitte() - (y - griffY!)) / Math.max(1, hub()), -1, 1);
    const v = Math.abs(roh) < 0.08 ? 0 : Math.round(roh * 20) / 20;
    if (v !== val) { set(v); o.onInput(v); }
  };
  root.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    root.setPointerCapture(e.pointerId);
    const ab = e.clientY - (mitte() - val * hub());
    // am Griff gefasst: nicht springen; auf die Bahn getippt: Hebel dorthin
    griffY = Math.abs(ab) <= griff.offsetHeight / 2 + 4 ? ab : 0;
    zieh(e.clientY);
  });
  root.addEventListener('pointermove', (e) => { if (griffY !== null) zieh(e.clientY); });
  const los = () => { griffY = null; };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) root.addEventListener(ev, los);
  set(0);
  return { root, set };
}

/** Umdrehung des gezeichneten Rads je Grad Ruder */
const RAD_UEBERSETZUNG = 4;

/** Zug am Rad: seitlich ziehen oder im Kreis drehen, beides geht. Anfangs zählt der seitliche Weg. Bleibt der Finger dabei
 *  am Kranz (gleicher Abstand zur Nabe), dreht er das Rad und es folgt ihm genau; verlässt er den Kranz, bleibt es beim
 *  Ziehen. Die Art gilt bis zum Loslassen. Orte in Radien des Kranzes um die Nabe (y nach unten), Werte in Grad Ruder. */
export function radZug(x0: number, y0: number, wert: number, max: number) {
  const r0 = Math.hypot(x0, y0), grad = (x: number, y: number) => (Math.atan2(y, x) * 180) / Math.PI;
  // An der Nabe oder weit außerhalb angefasst: nur ziehen
  let art: 'offen' | 'kreis' | 'seitlich' = r0 < 0.45 || r0 > 1.5 ? 'seitlich' : 'offen';
  let a = grad(x0, y0), gedreht = 0, kreis = wert;
  return {
    get art() { return art; },
    zieh(x: number, y: number) {
      const r = Math.hypot(x, y);
      // Dicht an der Nabe springt der Winkel, dort nicht mitzählen
      if (r > 0.25) {
        const b = grad(x, y), d = ((b - a + 540) % 360) - 180;
        a = b; gedreht += d;
        kreis = clamp(kreis + d / RAD_UEBERSETZUNG, -max, max);
      }
      if (art === 'offen') {
        if (r < r0 * 0.72 || r > r0 * 1.28) art = 'seitlich';
        // Senkrecht am Kranz entlang kann nur Drehen sein; waagerecht zeigt es sich erst nach etwas mehr Weg
        else if (Math.abs(gedreht) > (Math.abs(y - y0) > 1.5 * Math.abs(x - x0) ? 10 : 32)) art = r > r0 * 1.13 ? 'seitlich' : 'kreis';
      }
      return art === 'kreis' ? kreis : clamp(wert + ((x - x0) * RAD_RADIUS / 0.9) * max, -max, max);
    },
  };
}
/** Radius des Kranzes, Anteil der Bildbreite */
const RAD_RADIUS = 0.38;

/** Rad oder Pinne. Pinne seitlich ziehen, Rad ziehen oder drehen. Wert = Stellung von Rad bzw. Pinne in Grad, + = nach Steuerbord */
export function ruder(art: Steering, o: { text: (v: number) => string; max: number; onInput: (v: number) => void; /** Schalter „rad“ (ADR 0042): Rad auch im Kreis drehen */ imKreis?: () => boolean }): Regler {
  const pinne = art === 'pinne';
  const dreh = svg('g', {});
  const bild = svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' });
  if (pinne) {
    // Von oben, Bug oben: Pinne zeigt nach vorn, das Ruderblatt hinter dem Drehpunkt schlägt zur anderen Seite aus
    bild.append(svg('path', { class: 'pn-heck', d: 'M14 46 C15 60 18 70 22 78 L78 78 C82 70 85 60 86 46' }));
    dreh.append(
      svg('path', { class: 'pn-blatt', d: 'M50 76 L50 97' }),
      svg('path', { class: 'pn-arm', d: 'M48 76 L48.5 14 A1.5 1.5 0 0 1 51.5 14 L52 76 Z' }),
      svg('path', { class: 'pn-griff', d: 'M50 12 L50 30' }),
      svg('circle', { class: 'pn-lager', cx: 50, cy: 76, r: 5 }),
    );
  } else {
    dreh.append(svg('circle', { class: 'rd-kranz', cx: 50, cy: 50, r: 38 }));
    for (let a = 300; a >= 0; a -= 60) dreh.append(svg('line', { class: a ? 'rd-speiche' : 'rd-speiche koenig', x1: 50, y1: 50, x2: 50, y2: 3, transform: `rotate(${a} 50 50)` }));
    dreh.append(svg('circle', { class: 'rd-nabe', cx: 50, cy: 50, r: 9 }));
  }
  bild.append(dreh);
  const name = pinne ? 'Pinne' : 'Rad';
  const root = el('div', { class: `rud rud-${art}`, role: 'slider', tabindex: '0', title: `${name}: nach links oder rechts ziehen (← / →)`,
    'aria-label': name, 'aria-valuemin': String(-o.max), 'aria-valuemax': String(o.max) });
  root.append(bild);
  let val = 0;
  const set = (v: number) => {
    val = v;
    attr(dreh, 'transform', pinne ? `rotate(${v.toFixed(1)} 50 76)` : `rotate(${(v * RAD_UEBERSETZUNG).toFixed(1)} 50 50)`);
    attr(root, 'aria-valuenow', String(Math.round(v)));
    attr(root, 'aria-valuetext', o.text(v));
  };
  let von: { x: number; v: number; zug: ReturnType<typeof radZug> | null } | null = null;
  /** Finger um die Nabe, in Radien des Kranzes */
  const amRad = (e: PointerEvent): [number, number] => {
    const r = bild.getBoundingClientRect(), k = Math.min(r.width, r.height) * RAD_RADIUS;
    return [(e.clientX - r.left - r.width / 2) / k, (e.clientY - r.top - r.height / 2) / k];
  };
  root.addEventListener('pointerdown', (e) => { e.preventDefault(); root.setPointerCapture(e.pointerId); von = { x: e.clientX, v: val, zug: pinne || !o.imKreis?.() ? null : radZug(...amRad(e), val, o.max) }; });
  root.addEventListener('pointermove', (e) => {
    if (!von) return;
    // Voller Ausschlag nach gut einer halben Bildbreite (Pinne) bzw. einer ganzen (Rad seitlich); im Kreis rund 140°
    const v = von.zug ? Math.round(von.zug.zieh(...amRad(e)) * (von.zug.art === 'kreis' ? 4 : 1)) / (von.zug.art === 'kreis' ? 4 : 1)
      : clamp(Math.round(von.v + ((e.clientX - von.x) / (root.clientWidth * (pinne ? 0.55 : 0.9))) * o.max), -o.max, o.max);
    if (v !== val) { set(v); o.onInput(v); }
  });
  const los = () => { von = null; };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) root.addEventListener(ev, los);
  set(0);
  return { root, set };
}

/** Zeichen auf den Knöpfen des Bugstrahlruders: Rumpf mit Pfeil am Bug */
export function bugZeichen(seite: 'bb' | 'stb'): SVGElement {
  return svg('svg', { class: 'bug-zeichen', viewBox: '0 0 32 30', 'aria-hidden': 'true' },
    svg('path', { class: 'bz-rumpf', d: 'M16 3 C20.5 8 21.5 14 21 20 L20 27 L12 27 L11 20 C10.5 14 11.5 8 16 3 Z' }),
    svg('path', { class: 'bz-pfeil', d: seite === 'bb' ? 'M9 10 L3 10 M5.5 7.5 L3 10 L5.5 12.5' : 'M23 10 L29 10 M26.5 7.5 L29 10 L26.5 12.5' }));
}

export type Segel = 'main' | 'mizzen' | 'head';
export type Segelzustand = 'steht' | 'dicht' | 'killt' | 'back' | 'unten';
export interface SegelLage { da: boolean; winkel: number; zustand: Segelzustand }
/** Drehpunkt und Länge im Bild (Schema, nicht maßstäblich) */
const LAGE: Record<Segel, { y: number; len: number }> = { head: { y: 22, len: 54 }, main: { y: 78, len: 54 }, mizzen: { y: 142, len: 34 } };
const MX = 65;
/** Ausschnitt des Bilds: x, y, Breite, Höhe */
const BILD = [8, 2, 114, 210];

/** Boot von oben: zeigt die Segel; antippen wählt, mit der Maus zieht man die Schot */
export function segelbild(o: { waehle: (g: Segel) => void; schot: (g: Segel, winkel: number) => void }) {
  const wind = svg('path', { class: 'sb-wind', d: 'M0 -15 L0 0 M-5 -5 L0 0 L5 -5' });
  const root = svg('svg', { class: 'segelbild', viewBox: BILD.join(' '), role: 'img', 'aria-label': 'Segelstellung von oben, der Pfeil zeigt den scheinbaren Wind' });
  const hinweis = svg('text', { class: 'sb-hinweis', x: 65, y: 209, 'text-anchor': 'middle' });
  hinweis.textContent = 'Pfeil: scheinbarer Wind';
  root.append(svg('path', { class: 'sb-rumpf', d: 'M65 18 C82 44 89 82 87 118 C86 146 82 168 79 182 L51 182 C48 168 44 146 43 118 C41 82 48 44 65 18 Z' }), wind, hinweis);
  const teile = {} as Record<Segel, { linie: SVGElement; griff: SVGElement }>;
  for (const g of ['mizzen', 'head', 'main'] as Segel[]) {
    teile[g] = { linie: svg('path', {}), griff: svg('circle', { class: 'sb-griff', r: 5 }) };
    root.append(teile[g].linie, teile[g].griff);
  }
  let lee = 1, lagen: Record<Segel, SegelLage> | null = null;
  const ende = (g: Segel) => {
    const l = lagen![g], { y, len } = LAGE[g], a = (l.winkel * Math.PI) / 180, n = l.zustand === 'unten' ? 0.3 : 1;
    return { x: MX + lee * Math.sin(a) * len * n, y: y + Math.cos(a) * len * n, nx: lee * Math.cos(a), ny: -Math.sin(a) };
  };
  /** awa: scheinbarer Windwinkel am Bug (°, + = von Steuerbord) */
  const update = (awa: number, l: Record<Segel, SegelLage>, gewaehlt: Segel) => {
    lagen = l;
    // genau im Wind bzw. vor dem Wind bleibt die bisherige Seite, sonst flackert das Bild
    if (Math.abs(awa) > 2 && Math.abs(awa) < 178) lee = awa > 0 ? -1 : 1;
    const w = (awa * Math.PI) / 180;
    attr(wind, 'transform', `translate(${(65 + Math.sin(w) * 41).toFixed(1)} ${(100 - Math.cos(w) * 84).toFixed(1)}) rotate(${awa.toFixed(0)})`);
    for (const g of Object.keys(LAGE) as Segel[]) {
      const { linie, griff } = teile[g], s = l[g];
      const anzeige = s.da ? '' : 'none';
      attr(linie, 'display', anzeige);
      const mitGriff = s.da && g === gewaehlt && s.zustand !== 'unten';
      attr(griff, 'display', mitGriff ? '' : 'none');
      if (!s.da) continue;
      const e = ende(g), b = s.zustand === 'unten' || s.zustand === 'killt' ? 0 : s.zustand === 'back' ? -7 : 7;
      const y0 = LAGE[g].y;
      attr(linie, 'd', `M${MX} ${y0} Q${((MX + e.x) / 2 + e.nx * b).toFixed(1)} ${((y0 + e.y) / 2 + e.ny * b).toFixed(1)} ${e.x.toFixed(1)} ${e.y.toFixed(1)}`);
      attr(linie, 'class', `sb-segel z-${s.zustand}${g === gewaehlt ? ' on' : ''}`);
      attr(griff, 'cx', e.x.toFixed(1)); attr(griff, 'cy', e.y.toFixed(1));
    }
  };
  const punkt = (e: PointerEvent): [number, number] => {
    const r = root.getBoundingClientRect(), [bx, by, bw, bh] = BILD, k = Math.min(r.width / bw, r.height / bh);
    return [bx + (e.clientX - r.left - (r.width - bw * k) / 2) / k, by + (e.clientY - r.top - (r.height - bh * k) / 2) / k];
  };
  let zug: { g: Segel; x: number; y: number; los: boolean } | null = null;
  root.addEventListener('pointerdown', (e) => {
    if (!lagen) return;
    const [x, y] = punkt(e);
    let best: Segel | null = null, bd = Infinity;
    for (const g of Object.keys(LAGE) as Segel[]) {
      if (!lagen[g].da) continue;
      const p = ende(g);
      const d = Math.min(Math.hypot(x - p.x, y - p.y), Math.hypot(x - (MX + p.x) / 2, y - (LAGE[g].y + p.y) / 2), Math.hypot(x - MX, y - LAGE[g].y));
      if (d < bd) { bd = d; best = g; }
    }
    if (!best) return;
    o.waehle(best);
    // Mit dem Finger nur wählen: Das Bild ist dafür zu klein, getrimmt wird mit „dicht“ und „fieren“
    if (e.pointerType === 'touch' || lagen[best].zustand === 'unten' || lagen[best].zustand === 'back') return;
    e.preventDefault();
    root.setPointerCapture(e.pointerId);
    zug = { g: best, x: e.clientX, y: e.clientY, los: false };
  });
  root.addEventListener('pointermove', (e) => {
    if (!zug) return;
    if (!zug.los && Math.hypot(e.clientX - zug.x, e.clientY - zug.y) < 4) return;
    zug.los = true;
    const [x, y] = punkt(e);
    o.schot(zug.g, clamp((Math.atan2((x - MX) * lee, y - LAGE[zug.g].y) * 180) / Math.PI, 0, 90));
  });
  const los = () => { zug = null; };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) root.addEventListener(ev, los as EventListener);
  return { root, update };
}
