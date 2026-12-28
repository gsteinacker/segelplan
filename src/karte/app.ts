import { istMausrad } from '../ui/mausrad';
import { DepthGrid, fmtLat, fmtLon, K, lightLabel, MARGIN, Projection, renderChart, s, type ChartData, type ChartMeta, type Mark, type Rendered } from './chart';
import { PlanView } from './plan';
import { Bench, toolDefs, type ToolHost } from './tools';
import { lightBook, lightEntries } from './lights';
import { Measure } from './measure';
import { deviationBook, Lessons, schemaBook } from './lessons';
import { Toern, type Sicht } from './toern';
import { Szenario } from './szenario/szenario';
import { Demo } from './szenario/demo';
import { Willkommen, type DemoTeil } from './willkommen';
import { fensterVerschiebbar } from './fenster';
import { el, segmented, toggle } from '../ui/controls';
import { int1Book, int1Key } from './int1';
import { charKey, describe, KennungPlayer } from './kennung';
import { feedbackKnopf } from '../ui/feedback';
import { siteNav } from '../ui/siteNav';
import { differencesBook, streamAtlasBook, streamTableBook, tideCalendarBook, tideCurveBook, tideSchemaBook } from './gezeitenbuch';
import { karte, revier, REVIERE, wechsleRevier } from './reviere';
import { BEZUG, STROM } from '../physics/tide';
import { LINKS } from '../ui/links';
import { ansteuerungBook } from './ansteuerungbuch';
import { Radar, type RadarLage } from './radar';
import { Panorama } from './panorama';
import type { PanoLage } from './lessons';
import { kvrBook } from './kvr/buch';
import { seenLight } from './fahrt';
import { zaehle } from '../ui/zaehler';
import { Trainer } from './trainer';

// Kartentisch, Stufe 0: eine Seekarte auf dem Tisch, Kursdreieck, Stechzirkel, Bleistift und
// das Leuchtfeuerverzeichnis des Reviers. Noch ohne Aufgaben und Fahrt – erst einmal die Optik und das Gefühl.
//
// Darstellung: Die „Welt“ (Karte, Bleistift, Werkzeuge; 1 mm = K px) wird nur per CSS-Transform verschoben
// und gezoomt. Während einer Geste ist sie eine eigene Ebene (will-change), danach wird sie einmal scharf gerastert.

const data: ChartData = karte();
const META: ChartMeta = revier.meta;

const proj = new Projection(data.bbox, META.scale);
const depth = new DepthGrid(data.depth);

type Mode = 'hand' | 'bleistift' | 'radierer' | 'messen';
const st = { mode: 'hand' as Mode, helper: localStorage.getItem('karte.hilfe') !== 'aus' };

// ── Gerüst ─────────────────────────────────────────────────────────────
const viewport = document.getElementById('viewport')!;
const world = el('div', { class: 'world' });
const readoutLayer = el('div', { class: 'readouts' });
viewport.append(toolDefs(), world, readoutLayer);
const chart = renderChart(data, META, proj, depth);
const sheetW = proj.width + MARGIN.l + MARGIN.r, sheetH = proj.height + MARGIN.t + MARGIN.b;
const hlLayer = s('svg', { class: 'highlight', viewBox: `${-MARGIN.l} ${-MARGIN.t} ${sheetW} ${sheetH}`, width: sheetW * K, height: sheetH * K });
hlLayer.style.left = `${-MARGIN.l * K}px`; hlLayer.style.top = `${-MARGIN.t * K}px`;

const host: ToolHost = {
  proj,
  toMM: (e) => toMM(e.clientX, e.clientY),
  mmPerPx: () => view.mmPerPx,
  hint: (title, text) => showHint(title, text),
  helper: () => st.helper,
  capture: (e, move, up) => {
    const id = e.pointerId, sx = e.clientX, sy = e.clientY;
    let moved = false;
    viewport.setPointerCapture(id);
    const mv = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 3) moved = true;
      const [x, y] = toMM(ev.clientX, ev.clientY); move(x, y, ev);
    };
    const done = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      viewport.removeEventListener('pointermove', mv); viewport.removeEventListener('pointerup', done); viewport.removeEventListener('pointercancel', done);
      up?.(moved);
    };
    viewport.addEventListener('pointermove', mv); viewport.addEventListener('pointerup', done); viewport.addEventListener('pointercancel', done);
  },
  changed: () => { scheduleReadouts(); if (st.mode === 'messen') measure.refreshSpan(); },
};
const bench = new Bench(host, { x0: -MARGIN.l, y0: -MARGIN.t, w: sheetW, h: sheetH });
function animView(x: number, y: number, ms = 650): Promise<void> {
  const x0 = view.x, y0 = view.y, t0 = performance.now();
  return new Promise((res) => {
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / ms), e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      view.x = x0 + (x - x0) * e; view.y = y0 + (y - y0) * e; applyView();
      if (t < 1) requestAnimationFrame(tick); else res();
    };
    requestAnimationFrame(tick);
  });
}
const cam = {
  save: () => ({ x: view.x, y: view.y }),
  show(pts: [number, number][]) {
    // links liegt ggf. das Messen-Feld über der Karte
    const m = view.mmPerPx, w = viewport.clientWidth * m, h = viewport.clientHeight * m;
    const padL = (measure.panel.hidden ? 80 : 400) * m, padR = 80 * m, padY = 100 * m;
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const inside = Math.min(...xs) > view.x + padL && Math.max(...xs) < view.x + w - padR && Math.min(...ys) > view.y + padY && Math.max(...ys) < view.y + h - padY;
    if (inside) return Promise.resolve();
    // der Rand (erste Punkte) muss ins Bild, von der Strecke so viel wie möglich
    const ex = pts[0][0];
    const vx = ex < (Math.min(...xs) + Math.max(...xs)) / 2 ? ex - padL : ex + padR - w;
    return animView(vx, (pts[0][1] + pts[1][1]) / 2 - h / 2);
  },
  restore: (st: unknown) => { const s = st as { x: number; y: number }; return animView(s.x, s.y); },
};
const measure = new Measure(host, bench.dividers, bench.pencil, proj, { x0: -MARGIN.l, y0: -MARGIN.t, w: sheetW, h: sheetH }, cam, () => setMode('hand'));
let pickCb: ((p: [number, number]) => void) | null = null, pickCancel: (() => void) | null = null;
// Radar an Bord: in Aufgaben mit fester Lage, im Törn und im Szenario mit der Lage des Boots
const radar = new Radar(proj, chart.onLand, data.marks);
document.getElementById('app')!.append(radar.root);
let radarQuelle: 'aufgabe' | 'fahrt' | null = null;
function radarAufgabe(l: RadarLage | null) {
  if (l) { radarQuelle = 'aufgabe'; radar.show(l); }
  else if (radarQuelle === 'aufgabe') { radar.hide(); radarQuelle = null; }
}
// Rundumblick zu KVR-Aufgaben: feste Lage, andere Fahrzeuge, Tag, Nacht oder Nebel
let panoLage: PanoLage | null = null;
const aufgabenPano = new Panorama({ proj, data, depth, onLand: chart.onLand,
  variation: () => META.variation, night: () => !!panoLage?.night, fog: () => panoLage?.fog ?? null,
  lightSeen: (m, brg, nm) => seenLight(m, brg, nm)?.colour ?? null, fahrzeuge: () => panoLage?.fahrzeuge ?? [] });
document.getElementById('app')!.append(aufgabenPano.root);
function rundumblickAufgabe(l: PanoLage | null) {
  panoLage = l;
  if (!l) { aufgabenPano.close(); return; }
  aufgabenPano.open(l.pos, l.head); aufgabenPano.setFov(l.fov ?? 45); aufgabenPano.aimAt(l.blick); aufgabenPano.setBinos(!!l.binos);
}
const lessons = new Lessons({
  radar: radarAufgabe, rundumblick: rundumblickAufgabe,
  proj, meta: META, data, depth, onLand: chart.onLand, sheet: { x0: -MARGIN.l, y0: -MARGIN.t, w: sheetW, h: sheetH },
  focus: (pts) => focusOn(pts),
  pick: (cb, cancel) => { pickCancel?.(); pickCb = cb; pickCancel = cancel ?? null; viewport.classList.add('picking'); if (st.mode !== 'hand') setMode('hand'); },
  onClose: () => setLessons(false),
  openBook: (id, anker) => setBook(true, id, anker),
});
const toern = new Toern({
  proj, meta: META, data, depth, onLand: chart.onLand, sheet: { x0: -MARGIN.l, y0: -MARGIN.t, w: sheetW, h: sheetH },
  focus: (pts) => focusOn(pts),
  pick: (cb, cancel) => { pickCancel?.(); pickCb = cb; pickCancel = cancel ?? null; viewport.classList.add('picking'); if (st.mode !== 'hand') setMode('hand'); },
  onClose: () => setToern(false),
  setNight: (on) => { viewport.classList.toggle('night', on); plan.root.classList.toggle('night', on); },
  openBook: (id) => setBook(true, id),
});
function cancelPick() { pickCancel?.(); pickCb = null; pickCancel = null; viewport.classList.remove('picking'); }
const szenario = new Szenario({
  proj, meta: META, data, depth, onLand: chart.onLand, sheet: { x0: -MARGIN.l, y0: -MARGIN.t, w: sheetW, h: sheetH },
  focus: (pts) => focusOn(pts),
  pick: (cb, cancel) => { pickCancel?.(); pickCb = cb; pickCancel = cancel ?? null; viewport.classList.add('picking'); if (st.mode !== 'hand') setMode('hand'); },
  cancelPick,
  onClose: () => setSzenario(false),
  openBook: (id) => setBook(true, id),
});
world.append(chart.root, lessons.layer, toern.layer, szenario.layer, bench.pencil.el, measure.layer, hlLayer, bench.kurs.el, bench.dividers.el);
// Pläne in größerem Maßstab: eigenes Blatt über der Karte (Klick auf den Buchstaben im Planrahmen)
const plan = new PlanView(data, META, depth, (sh, x, y, mpp) => pickOn(sh.proj, sh.chart, x, y, mpp, (m) => plan.highlight(sh.proj.x(m.lon), sh.proj.y(m.lat)), () => plan.highlight()));
viewport.after(plan.root);
plan.onMove = (P, x, y) => showCursorAt(P, x, y);
document.getElementById('app')!.append(plan.bar);
// Zoom ohne Mausrad, Zweifingergeste und Tastatur; gilt dem Plan, wenn er offen liegt
{
  const knopf = (z: string, t: string, f: () => void) => { const b = el('button', { type: 'button', class: 'chip', title: t, 'aria-label': t }, z); b.addEventListener('click', f); return b; };
  const um = (f: number) => (plan.isOpen ? plan.zoomAt(innerWidth / 2, innerHeight / 2, f) : zoomAt(innerWidth / 2, innerHeight / 2, f));
  document.getElementById('app')!.append(el('div', { class: 'panel', id: 'zoomknoepfe', role: 'group', 'aria-label': 'Kartenausschnitt' },
    knopf('+', 'Karte vergrößern (+)', () => um(1.5)), knopf('−', 'Karte verkleinern (−)', () => um(1 / 1.5)), knopf('⤢', 'Ganze Karte zeigen', () => (plan.isOpen ? plan.fit() : fit()))));
}

// ── Ansicht ────────────────────────────────────────────────────────────
const view = { x: 0, y: 0, mmPerPx: 1 };
let rasterScale = 0;
let settleTimer = 0;
function applyView() {
  const sc = 1 / (K * view.mmPerPx);
  world.style.transform = `translate(${-view.x / view.mmPerPx}px, ${-view.y / view.mmPerPx}px) scale(${sc})`;
  bench?.setZoom(view.mmPerPx);
  // während der Geste: Ebene nur verschieben/skalieren; nach einem neuen Zoom einmal scharf rastern
  if (rasterScale !== sc) {
    world.style.willChange = 'transform';
    clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => { world.style.willChange = ''; rasterScale = sc; setLod(); }, 220);
  }
  scheduleReadouts();
}
/** Detailstufe und Mindestschriftgröße nach dem Zoom (CSS: --mpp = mm je Bildschirmpixel) */
function setLod() {
  const m = view.mmPerPx;
  chart.root.style.setProperty('--mpp', String(m));
  bench.pencil.el.style.setProperty('--mpp', String(m));
  chart.root.classList.toggle('lod-far', m > 0.42);
  chart.root.classList.toggle('lod-mid', m <= 0.42 && m > 0.2);
  chart.root.classList.toggle('lod-near', m <= 0.2);
}
function fit() {
  const w = viewport.clientWidth, h = viewport.clientHeight - 60;
  view.mmPerPx = Math.max((sheetW + 8) / w, (sheetH + 8) / h);
  view.x = -MARGIN.l + sheetW / 2 - (w * view.mmPerPx) / 2;
  view.y = -MARGIN.t - 4 - 60 * view.mmPerPx;
  applyView();
}
function toMM(cx: number, cy: number): [number, number] {
  const r = viewport.getBoundingClientRect();
  return [view.x + (cx - r.left) * view.mmPerPx, view.y + (cy - r.top) * view.mmPerPx];
}
function toScreen(x: number, y: number): [number, number] { return [(x - view.x) / view.mmPerPx, (y - view.y) / view.mmPerPx]; }
function zoomAt(cx: number, cy: number, factor: number) {
  const [mx, my] = toMM(cx, cy);
  const r = viewport.getBoundingClientRect();
  view.mmPerPx = Math.max(0.03, Math.min(3, view.mmPerPx / factor));
  view.x = mx - (cx - r.left) * view.mmPerPx;
  view.y = my - (cy - r.top) * view.mmPerPx;
  applyView();
}
function centerOn(x: number, y: number, mmPerPx?: number) {
  if (mmPerPx) view.mmPerPx = mmPerPx;
  view.x = x - (viewport.clientWidth * view.mmPerPx) / 2;
  view.y = y - (viewport.clientHeight * view.mmPerPx) / 2;
  applyView();
}
window.addEventListener('resize', applyView);

viewport.addEventListener('wheel', (e) => {
  e.preventDefault();
  // Trackpad-Zoom (ctrlKey) und Mausrad zoomen; Trackpad-Wischen verschiebt
  if (e.ctrlKey) zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.01));
  else if (istMausrad(e)) zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15);
  else { view.x += e.deltaX * view.mmPerPx; view.y += e.deltaY * view.mmPerPx; applyView(); }
}, { passive: false });

// Ziehen auf Tisch und Karte: je nach Werkzeug verschieben, zeichnen oder radieren; zwei Finger zoomen
const touches = new Map<number, { x: number; y: number }>();
let pinch: { d: number; cx: number; cy: number } | null = null;
viewport.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) { if (e.button === 1) panDrag(e, false); return; }
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size === 2) {
    const [a, b] = [...touches.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    return;
  }
  if (pickCb) panDrag(e, false, (cx, cy) => { const cb = pickCb!; pickCb = null; pickCancel = null; viewport.classList.remove('picking'); cb(toMM(cx, cy)); });
  else if (st.mode === 'messen') panDrag(e, false, (cx, cy) => { const [x, y] = toMM(cx, cy); measure.click(x, y); });
  else if (st.mode === 'bleistift') bench.draw(e);
  else if (st.mode === 'radierer') {
    const [x, y] = toMM(e.clientX, e.clientY); bench.erase(x, y);
    host.capture(e, (mx, my) => bench.erase(mx, my));
  } else panDrag(e, true);
});
const forget = (e: PointerEvent) => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null; };
viewport.addEventListener('pointerup', forget);
viewport.addEventListener('dblclick', () => { if (st.mode === 'messen') measure.finish(); });
viewport.addEventListener('pointercancel', forget);
viewport.addEventListener('pointermove', (e) => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && touches.size === 2) {
    const [a, b] = [...touches.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    view.x -= (cx - pinch.cx) * view.mmPerPx; view.y -= (cy - pinch.cy) * view.mmPerPx;
    zoomAt(cx, cy, d / pinch.d);
    pinch = { d, cx, cy };
  }
  showCursor(e);
});

function panDrag(e: PointerEvent, clickPicks: boolean, onClick?: (cx: number, cy: number) => void) {
  const sx = e.clientX, sy = e.clientY, vx = view.x, vy = view.y;
  let moved = false;
  viewport.classList.add('panning');
  const id = e.pointerId;
  viewport.setPointerCapture(id);
  const mv = (ev: PointerEvent) => {
    if (ev.pointerId !== id || pinch) return;
    if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 4) moved = true;
    view.x = vx - (ev.clientX - sx) * view.mmPerPx; view.y = vy - (ev.clientY - sy) * view.mmPerPx;
    applyView();
  };
  const up = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return;
    viewport.classList.remove('panning');
    viewport.removeEventListener('pointermove', mv); viewport.removeEventListener('pointerup', up); viewport.removeEventListener('pointercancel', up);
    if (!moved && onClick) onClick(ev.clientX, ev.clientY);
    else if (!moved && clickPicks) pickAt(ev.clientX, ev.clientY);
  };
  viewport.addEventListener('pointermove', mv); viewport.addEventListener('pointerup', up); viewport.addEventListener('pointercancel', up);
}

// ── Anzeigen in Bildschirmgröße (Ablesehilfe, „fest“) ─────────────────
let readoutFrame = 0;
function scheduleReadouts() {
  if (readoutFrame) return;
  readoutFrame = requestAnimationFrame(() => {
    readoutFrame = 0;
    readoutLayer.replaceChildren(...bench.readouts().map((r) => {
      const [x, y] = toScreen(r.x, r.y);
      const d = el('div', { class: `readout ${r.cls ?? ''}` }, r.text);
      d.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`;
      return d;
    }));
  });
}

// ── Leuchtfeuerverzeichnis ─────────────────────────────────────────────
const entries = lightEntries(data);
// Bücher liegen in eigenen Fenstern, mehrere gleichzeitig; sie werden vor dieser Marke eingehängt (Stapelung im Dokument)
const bookAnchor = document.getElementById('book')!;
const book = lightBook(data, entries, (e) => showLight(e.mark, true));
// Kennung abspielen: kleines Nachtbild, nur das Feuer im Takt
const player = new KennungPlayer();
document.body.append(player.root);
const int1 = int1Book((l, label, text) => { player.play(l, label, text); placePlayer(); });
player.onExplain = (key) => { setBook(true, 'int1'); int1.showChar(key); placePlayer(); };
/** Film in die freie Kartenfläche neben dem Buch setzen */
function placePlayer() {
  const r = frontBook()?.getBoundingClientRect() ?? null;
  let a = 0, b = innerWidth;
  if (r && r.width) { if (r.left > innerWidth / 2) b = r.left; else a = r.right; }
  player.root.style.left = `${(a + b) / 2}px`;
  player.root.style.width = `${Math.min(640, b - a - 24)}px`;
}
// aus dem Leuchtfeuerverzeichnis zu den Kennungen in Karte 1
{
  const go = el('button', { type: 'button', class: 'book-link' }, 'Kennungen mit Taktbildern: Karte 1 (INT 1), Abschnitt P →');
  go.addEventListener('click', () => { setBook(true, 'int1'); int1.root.querySelector('#int1-kennungen')?.scrollIntoView({ block: 'start' }); });
  book.root.querySelector('.book-legend')?.append(el('div', {}, go));
}

// ── Bücherschapp: alle Publikationen an Bord ───────────────────────────
const BOOKS: { id: string; title: string; sub: string; colour: string; root: () => HTMLElement }[] = [
  { id: 'feuer', title: 'Leuchtfeuerverzeichnis', sub: revier.name, colour: '#1f3a5f', root: () => book.root },
  { id: 'int1', title: 'Karte 1 (INT 1)', sub: 'Zeichen und Abkürzungen', colour: '#35602e', root: () => int1.root },
  { id: 'abl', title: 'Ablenkungstabelle', sub: 'Übungsboot', colour: '#7a2e1f', root: (() => { let r: HTMLElement | null = null; return () => (r ??= deviationBook()); })() },
  { id: 'schema', title: 'Beschickung', sub: 'Spickzettel', colour: '#5a4a1f', root: (() => { let r: HTMLElement | null = null; return () => (r ??= schemaBook()); })() },
  { id: 'kvr', title: 'KVR', sub: 'Lichter, Signalkörper, Schall', colour: '#1f3f2f', root: (() => { let r: HTMLElement | null = null; return () => (r ??= kvrBook()); })() },
  { id: 'ansteuerung', title: 'Ansteuerung nach Sicht', sub: 'Spickzettel', colour: '#2a5a4a', root: (() => { let r: HTMLElement | null = null; return () => (r ??= ansteuerungBook()); })() },
  ...(revier.gezeiten ? [
    { id: 'tiden', title: 'Gezeitenkalender', sub: `${BEZUG.name}`, colour: '#1f4f5a', root: lazy(tideCalendarBook) },
    { id: 'unterschiede', title: 'Gezeitenunterschiede', sub: 'Anschlussorte', colour: '#2f5a3a', root: lazy(differencesBook) },
    { id: 'strom', title: 'Stromatlas', sub: `stündlich zu HW ${STROM.name}`, colour: '#3a3a6a', root: lazy(() => streamAtlasBook(data, (lon, lat) => depth.at(lon, lat) >= 1 && !chart.onLand(lon, lat))) },
    ...(META.rauten?.length ? [{ id: 'stromtabelle', title: 'Gezeitenstromtabelle', sub: 'Stromrauten der Karte', colour: '#6a2a4a', root: lazy(() => streamTableBook(META.rauten!)) }] : []),
    { id: 'tidenkurve', title: 'Tidenkurve', sub: `${BEZUG.name}, Spring und Nipp`, colour: '#2a4a6a', root: lazy(tideCurveBook) },
    { id: 'gezeiten', title: 'Gezeiten', sub: 'Spickzettel', colour: '#6a4a2a', root: lazy(tideSchemaBook) },
  ] : []),
];
function lazy(f: () => HTMLElement) { let r: HTMLElement | null = null; return () => (r ??= f()); }
const bookWins = new Map<string, HTMLElement>();
/** zuletzt geöffnetes bzw. angeklicktes Buch (liegt oben) */
function frontBook(): HTMLElement | null { return [...bookWins.values()].at(-1) ?? null; }
function bookToFront(id: string) {
  const w = bookWins.get(id)!;
  bookWins.delete(id); bookWins.set(id, w);
  if (w.nextElementSibling === bookAnchor) return;
  const top = w.scrollTop;   // Umhängen im Dokument setzt die Rollposition zurück
  bookAnchor.before(w);
  w.scrollTop = top;
}
/** Buch öffnen (oder nach vorn holen); `setBook(false)` schließt alle, `setBook(false, id)` eines */
function setBook(open: boolean, id?: string, anker?: string) {
  if (!open) { for (const k of id ? [id] : [...bookWins.keys()]) { bookWins.get(k)?.remove(); bookWins.delete(k); } return; }
  id ??= 'feuer';
  const had = bookWins.has(id);
  if (!had) {
    const close = el('button', { type: 'button', class: 'book-close', title: 'Buch schließen (Esc schließt alle)' }, '×');
    close.addEventListener('click', () => setBook(false, id));
    const w = el('aside', { class: 'book-win paper' }, close, el('div', { class: 'book-page' }, BOOKS.find((b) => b.id === id)!.root()));
    w.dataset.book = id;
    // neue Bücher versetzt auf den Stapel, damit die Kopfzeilen der anderen sichtbar bleiben
    const n = bookWins.size, links = !lessons.panel.hidden || !toern.panel.hidden || !szenario.panel.hidden;
    if (n) { w.style.translate = `${(links ? 28 : -28) * (n % 6)}px 0px`; w.style.top = `${64 + 28 * (n % 6)}px`; }
    w.addEventListener('pointerdown', () => bookToFront(id), true);
    bookWins.set(id, w);
  }
  bookToFront(id);
  const w = bookWins.get(id)!, ziel = anker ? w.querySelector<HTMLElement>(`#${anker}`) : null;
  if (ziel) w.scrollTop += ziel.getBoundingClientRect().top - w.getBoundingClientRect().top - 10;
  else if (!had) w.scrollTop = 0;
  // liegt das Aufgabenfeld rechts, kommen die Bücher nach links
  placeBooks();
}
function placeBooks() {
  const left = !lessons.panel.hidden || !toern.panel.hidden || !szenario.panel.hidden;
  for (const w of bookWins.values()) w.classList.toggle('left', left);
}
const shelf = el('div', { class: 'shelf' }, el('div', { class: 'shelf-title' }, 'Bücherschapp'),
  el('div', { class: 'shelf-row' }, ...BOOKS.map((b) => {
    const spine = el('button', { type: 'button', class: 'spine', title: `${b.title} – ${b.sub}` }, el('span', {}, b.title), el('small', {}, b.sub));
    spine.style.setProperty('--spine', b.colour);
    // schließt der Schapp beim Klick daneben, bleibt er beim Herausnehmen eines Buchs trotzdem offen
    spine.addEventListener('click', () => setBook(true, b.id));
    return spine;
  })));
shelf.hidden = true;
document.getElementById('app')!.append(shelf);
function setShelf(open: boolean) { shelf.hidden = !open; shelfToggle.set(open); }
// wie die Aufklappmenüs: schließt, wenn man daneben klickt (der Knopf schaltet selbst um)
document.addEventListener('pointerdown', (e) => {
  const t = e.target as Node;
  if (!shelf.hidden && !shelf.contains(t) && !shelfToggle.root.contains(t)) setShelf(false);
});

function showRaute(id: string) {
  setBook(true, 'stromtabelle');
  const w = document.querySelector<HTMLElement>('.book-win[data-book=stromtabelle]');
  w?.querySelectorAll('.gt-block').forEach((b) => b.classList.toggle('mark', b.id === `raute-${id}`));
  w?.querySelector(`#raute-${id}`)?.scrollIntoView({ block: 'center' });
}
function showLight(m: Mark, pan: boolean) {
  const x = proj.x(m.lon), y = proj.y(m.lat);
  hlLayer.replaceChildren(s('circle', { cx: x, cy: y, r: 5, class: 'pulse' }), s('circle', { cx: x, cy: y, r: 5, class: 'pulse late' }));
  if (pan) centerOn(x, y, Math.min(view.mmPerPx, 0.25));
}
function pickAt(cx: number, cy: number) {
  const [x, y] = toMM(cx, cy), pad = 2 * view.mmPerPx;
  // Buchstabe eines Plans: Plan auflegen
  const pb = chart.planBoxes.find((b) => x >= b.x0 - pad && x <= b.x1 + pad && y >= b.y0 - pad && y <= b.y1 + pad);
  if (pb) { openPlan(pb.id); return; }
  // Stromraute: Gezeitenstromtabelle bei diesem Buchstaben aufschlagen
  const rb = chart.rautenBoxes.find((b) => x >= b.x0 - pad && x <= b.x1 + pad && y >= b.y0 - pad && y <= b.y1 + pad);
  if (rb) { showRaute(rb.id); return; }
  pickOn(proj, chart, x, y, view.mmPerPx, (m) => showLight(m, false), () => hlLayer.replaceChildren());
}
function openPlan(id: string) {
  player.close(); setBook(false); setShelf(false); setNaviMenu(false); hlLayer.replaceChildren();
  if (st.mode !== 'hand') setMode('hand');
  plan.open(id);
}
/** Klick in Karte oder Plan (Lage in mm des jeweiligen Blatts): Kennung, Feuer oder Zeichen nachschlagen */
function pickOn(P: Projection, R: Rendered, x: number, y: number, mpp: number, mark: (m: Mark) => void, clear: () => void) {
  const tol = Math.max(0.8, 12 * mpp);
  // Klick auf die Beschriftung eines Feuers: Kennung in Karte 1 aufschlagen, dort lässt sie sich abspielen
  const pad = 2 * mpp;
  const lab = R.lightLabels.find((b) => x >= b.x0 - pad && x <= b.x1 + pad && y >= b.y0 - pad && y <= b.y1 + pad);
  if (lab) {
    const l = lab.mark.light!, key = charKey(l);
    mark(lab.mark);
    player.close();
    setBook(true, 'int1'); int1.showChar(key, { light: l, label: lightLabel(l), text: describe(l) });
    return;
  }
  // nächstes Zeichen: Feuer → Leuchtfeuerverzeichnis; Tonne, Bake, Landmarke, Fels … → Karte 1
  let light: Mark | null = null, ld = tol, mk: Mark | null = null, md = tol;
  for (const l of R.lights) {
    if (l.mark.type.startsWith('buoy')) continue;
    const d = Math.hypot(l.x - x, l.y - y);
    if (d < ld) { ld = d; light = l.mark; }
  }
  for (const m of data.marks) {
    if (!int1Key(m)) continue;
    const d = Math.hypot(P.x(m.lon) - x, P.y(m.lat) - y);
    if (d < md) { md = d; mk = m; }
  }
  if (light && (!mk || mk === light || ld <= md * 1.3)) { mark(light); setBook(true); book.highlight(light); return; }
  if (!mk) { clear(); return; }
  mark(mk);
  setBook(true, 'int1');
  int1.highlight(mk);
}

// ── Kopfleiste ─────────────────────────────────────────────────────────
const topbar = document.getElementById('topbar')!;
const naviTool = el('span', { class: 'tb-navitool' }, '');
// Alle Werkzeuge liegen im Navischapp; ohne Werkzeug verschiebt ein Ziehen die Karte (H, Esc)
const penToggle = toggle('✏️ Bleistift', false, (v) => setMode(v ? 'bleistift' : 'hand'), 'Bleistift (B): an einer Dreieckskante ansetzen – der Strich klebt an der Kante');
const eraserToggle = toggle('⌫ Radierer', false, (v) => setMode(v ? 'radierer' : 'hand'), 'Radierer (R): über Linien wischen');
// „Alles radieren“ gehört zum Radierer: nur sichtbar, solange er gewählt ist
const clearBtn = el('button', { type: 'button', class: 'chip clear-all', title: 'Alle Bleistiftlinien auf einmal radieren', hidden: '' }, '🧽 Alles radieren');
clearBtn.addEventListener('click', () => bench.clear());
// Strecke abschreiten gehört zum Zirkel: nur sichtbar, solange er liegt
const measureToggle = toggle('📏 Strecke abschreiten', false, (v) => setMode(v ? 'messen' : 'hand'), 'Strecke abschreiten (M): Punkte anklicken – der Zirkel schreitet die Strecke mit seiner Spanne ab; Doppelklick oder Enter beendet sie');
measureToggle.root.classList.add('tb-sub');
function setMode(m: Mode) {
  if (m !== 'hand') plan.close();   // gezeichnet und gemessen wird auf der Karte
  if (st.mode === 'messen' && m !== 'messen') measure.finish();
  st.mode = m; viewport.dataset.mode = m;
  penToggle.set(m === 'bleistift'); eraserToggle.set(m === 'radierer'); measureToggle.set(m === 'messen');
  clearBtn.hidden = m !== 'radierer';
  naviTool.textContent = m === 'bleistift' ? '✏️' : m === 'radierer' ? '⌫' : m === 'messen' ? '📏' : '';
  measure.panel.hidden = m !== 'messen';
  void measure.setActive(m === 'messen');
  if (m === 'messen' && !bench.dividers.visible) bringDividers(true);
  measureToggle.root.hidden = !bench.dividers.visible;
}
document.getElementById('app')!.append(measure.panel);
document.getElementById('app')!.append(lessons.panel, lessons.sketch, toern.panel, toern.pano.root, szenario.panel, szenario.pano.root, szenario.sketch);
lessons.panel.hidden = true;
szenario.panel.hidden = true;
toern.panel.hidden = true;
measure.panel.hidden = true;
setMode('hand');

/** Werkzeug holen (in die Mitte des Bildausschnitts) bzw. weglegen */
function screenCenter(): [number, number] { const r = viewport.getBoundingClientRect(); return toMM(r.left + r.width / 2, r.top + r.height / 2); }
function bringKurs(on: boolean) {
  if (on) plan.close();
  const [cx, cy] = screenCenter();
  bench.kurs.visible = on;
  if (on) bench.kurs.place(cx, cy - 40); else bench.kurs.update();
  kursToggle.set(on); scheduleReadouts();
}
function bringDividers(on: boolean) {
  if (on) plan.close();
  const [cx, cy] = screenCenter();
  bench.dividers.visible = on;
  if (on) { const h = proj.mmPerNm(cy) / 2; bench.dividers.place(cx - h, cy, cx + h, cy); } else bench.dividers.update();
  divToggle.set(on); scheduleReadouts();
  // ohne Zirkel kein Abschreiten
  if (!on && st.mode === 'messen') setMode('hand');
  measureToggle.root.hidden = !on;
}
const kursToggle = toggle('📐 Kursdreieck', true, bringKurs, 'Kursdreieck holen/weglegen (D). Ziehen verschiebt parallel, an den geriffelten Enden drehen (Umschalt: fein). Die Spitze zeigt immer nach unten.');
const divToggle = toggle('⟑ Zirkel', true, bringDividers, 'Stechzirkel (Z): Spitzen ziehen = spreizen, Gelenk ziehen = verschieben, Klick aufs Gelenk (F) = Spanne feststellen/lösen – dann trägt man den Zirkel an einer Spitze, an der Breitenskala legt er sich auf eine volle Minute. Knopf am oberen Ende = um die rot markierte Spitze drehen (Spanne bleibt; Klick auf eine Spitze macht sie zum Drehpunkt). Zum Abschreiten einer Strecke darunter „Strecke abschreiten“ (M).');
// Hinweis (z. B. warum das Kursdreieck mit der Spitze nach unten liegt)
const hintEl = document.getElementById('hint')!;
let hintTimer = 0;
function showHint(title: string, text: string) {
  hintEl.replaceChildren(el('b', {}, title), el('p', {}, text), el('button', { type: 'button', class: 'chip' }, 'Verstanden'));
  hintEl.querySelector('button')!.addEventListener('click', () => { hintEl.hidden = true; });
  hintEl.hidden = false;
  clearTimeout(hintTimer);
  hintTimer = window.setTimeout(() => { hintEl.hidden = true; }, 14000);
}
const helperToggle = toggle('🔍 Ablesehilfe', st.helper, (v) => setHelper(v), 'Ablesehilfe (A): ein Klick auf Kursdreieck oder Zirkel zeigt Kurs bzw. Distanz, bis das Werkzeug wieder bewegt wird. Ohne Hilfe: am Dreieck und an der Breitenskala ablesen.');
const lessonToggle = toggle('📝 Aufgaben', false, (v) => setLessons(v), 'Aufgaben: Kursbeschickung, Strom, Peilungen, Koppeln (U)');
const toernToggle = toggle('⛵ Törn', false, (v) => setToern(v), 'Törn in Wachen (T): von Hafen zu Hafen mit Logbuch, Peilungen und echtem Strom');
const szenarioToggle = toggle('🧭 Szenario', false, (v) => setSzenario(v), 'Szenario (N): du planst als Navigator, der Steuermann fährt deinen Plan und meldet sich unterwegs');
function setSzenario(v: boolean) {
  if (v) plan.close();
  if (v && !lessons.panel.hidden) setLessons(false);
  if (v && !toern.panel.hidden) setToern(false);
  szenarioToggle.set(v);
  szenario.panel.hidden = !v;
  if (v) szenario.start(); else { cancelPick(); szenario.hide(); if (demo.isRunning) demo.stop(); }
  syncToern();
  placeBooks();
}
function setToern(v: boolean) {
  if (v) plan.close();
  if (v && !lessons.panel.hidden) setLessons(false);
  if (v && !szenario.panel.hidden) setSzenario(false);
  toernToggle.set(v);
  toern.panel.hidden = !v;
  if (v) toern.start(); else toern.hide();
  dayNightBox.hidden = !v;
  syncToern();
  placeBooks();
}
function setLessons(v: boolean) {
  if (v) plan.close();
  if (v && !toern.panel.hidden) setToern(false);
  if (v && !szenario.panel.hidden) setSzenario(false);
  lessonToggle.set(v);
  lessons.panel.hidden = !v;
  if (v) lessons.start(); else lessons.hide();
  placeBooks();
}
/** Start und Ziel einer Aufgabe ins Bild holen (rechts liegt das Aufgabenfeld) */
function focusOn(pts: [number, number][]) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const free = Math.max(300, viewport.clientWidth - 440), H = viewport.clientHeight - 120;
  const m = Math.min(0.45, Math.max(0.12, Math.max((Math.max(...xs) - Math.min(...xs) + 40) / free, (Math.max(...ys) - Math.min(...ys) + 40) / H)));
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  view.mmPerPx = m;
  void animView(cx - (free / 2 + 20) * m, cy - (viewport.clientHeight / 2 + 20) * m);
  setLod();
}
// ── Aufklappmenüs der Kopfleiste: bleiben offen, bis man daneben klickt ──
function dropdown(btn: HTMLButtonElement, menu: HTMLElement, onOpen: () => void = () => {}) {
  const set = (open: boolean) => {
    menu.hidden = !open; btn.classList.toggle('on', open); btn.setAttribute('aria-expanded', String(open));
    if (!open) return;
    onOpen();
    const r = btn.getBoundingClientRect();
    menu.style.left = `${Math.round(r.left)}px`; menu.style.top = `${Math.round(r.bottom + 6)}px`;
  };
  btn.addEventListener('click', () => set(menu.hidden === true));
  document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target as Node) && !btn.contains(e.target as Node)) set(false); });
  document.getElementById('app')!.append(menu);
  return set;
}
const menuKey = (b: HTMLElement, key: string) => { b.append(el('kbd', {}, key)); return b; };
// ── Navischapp: Navigationsbesteck ──
const naviMenu = el('div', { class: 'panel tb-menu', hidden: '', role: 'menu' },
  menuKey(penToggle.root, 'B'), menuKey(eraserToggle.root, 'R'), clearBtn,
  el('div', { class: 'tb-menu-group' }, menuKey(kursToggle.root, 'D'), menuKey(divToggle.root, 'Z'), menuKey(measureToggle.root, 'M'), menuKey(helperToggle.root, 'A')));
const naviBtn = el('button', { type: 'button', class: 'chip', title: 'Navischapp: Bleistift, Radierer, Kursdreieck, Zirkel mit Strecke abschreiten, Ablesehilfe. Bleibt offen, bis man daneben klickt.', 'aria-haspopup': 'menu' }, '🧰 Navischapp ', naviTool, ' ▾');
const setNaviMenu = dropdown(naviBtn, naviMenu);
// ── Cockpit: an Deck – Ausguck mit Rundumblick, Fernglas und Peilkompass (nur im Törn) ──
const lookToggle = toggle('👀 Ausguck', false, (v) => { toern.cockpit(v); syncToern(); }, 'Ausguck (C): öffnet den Rundumblick vom Boot, der Ausguck meldet, was in Sicht ist (Tonnen bei Tag, Feuer bei Nacht)');
const binosToggle = toggle('🔭 Fernglas', false, (v) => { toern.optic('binos', v); syncToern(); }, 'Fernglas 7×50 (G): im Rundumblick vom Boot');
const compToggle = toggle('🧭 Peilkompass', false, (v) => { toern.optic('compass', v); syncToern(); }, 'Handpeilkompass (P): im Rundumblick ein Objekt oder eine Landkante anvisieren und peilen');
const radarToggle = toggle('📡 Radar', false, (v) => setRadarFahrt(v), 'Radar (X): Bild aus Küste und Seezeichen, Head-up oder North-up, Peillinie und Messring');
const cockpitMenu = el('div', { class: 'panel tb-menu', hidden: '', role: 'menu' },
  menuKey(lookToggle.root, 'C'), el('div', { class: 'tb-menu-group' }, menuKey(binosToggle.root, 'G'), menuKey(compToggle.root, 'P')), el('div', { class: 'tb-menu-group' }, menuKey(radarToggle.root, 'X')));
/** Radar im Törn bzw. Szenario: folgt der Lage des Boots */
function fahrtLage() { return (toern.panel.hidden ? null : toern.lage()) ?? (szenario.panel.hidden ? null : szenario.lage()); }
function setRadarFahrt(on: boolean) {
  const l = fahrtLage();
  if (on && l) { radarQuelle = 'fahrt'; radar.show({ ...l, titel: 'Radar' }); }
  else if (radarQuelle === 'fahrt') { radar.hide(); radarQuelle = null; }
  radarToggle.set(radar.isOpen && radarQuelle === 'fahrt');
}
let radarZuletzt = '';
setInterval(() => {
  if (radarQuelle !== 'fahrt' || !radar.isOpen) { if (radarQuelle === 'fahrt') { radarQuelle = null; radarToggle.set(false); } return; }
  const l = fahrtLage();
  if (!l) { radar.hide(); radarQuelle = null; radarToggle.set(false); return; }
  const key = `${l.pos[0].toFixed(2)},${l.pos[1].toFixed(2)},${l.head.toFixed(0)}`;
  if (key !== radarZuletzt) { radarZuletzt = key; radar.update(l.pos, l.head); }
}, 500);
const cockpitBtn = el('button', { type: 'button', class: 'chip', title: 'Cockpit (nur im Törn): Ausguck mit Rundumblick, Fernglas und Peilkompass. Bleibt offen, bis man daneben klickt.', 'aria-haspopup': 'menu' }, '⚓ Cockpit ▾');
const setCockpitMenu = dropdown(cockpitBtn, cockpitMenu, () => syncToern());
// Tag oder Nacht – gilt für den Törn (später auch fürs freie Fahren)
const dayNight = segmented<Sicht>([['tag', '☀️ Tag'], ['nacht', '🌙 Nacht'], ['nebel', '🌫️ Nebel']], 'tag', (v) => toern.setWeather(v), 'viewbar');
const dayNightBox = el('div', { class: 'tb-daynight', hidden: '', title: 'Törn bei Tag, bei Nacht (nur Feuer zu sehen) oder im Nebel (kurze Sicht – Kompass, Koppeln, Echolot)' }, dayNight.root);
/** Schalter der Kopfleiste an den Törn angleichen */
function syncToern() {
  dayNight.set(toern.weather);
  const inToern = toern.panel.hidden !== true, inFahrt = inToern || szenario.panel.hidden !== true;
  cockpitBtn.disabled = !inFahrt;
  if (!inFahrt && !cockpitMenu.hidden) setCockpitMenu(false);
  (radarToggle.root as HTMLButtonElement).disabled = !fahrtLage() && !(radar.isOpen && radarQuelle === 'fahrt');
  radarToggle.set(radar.isOpen && radarQuelle === 'fahrt');
  lookToggle.set(toern.cockpitOpen);
  binosToggle.set(toern.pano.binosOn); compToggle.set(toern.pano.compassOn);
  for (const [b, on] of [[lookToggle.root, toern.cockpitOpen], [binosToggle.root, toern.pano.binosOn], [compToggle.root, toern.pano.compassOn]] as const) (b as HTMLButtonElement).disabled = !inToern || (!on && !toern.canLook);
}
toern.onChange = syncToern;
const shelfToggle = toggle('📚 Bücherschapp', false, (v) => setShelf(v), 'Bücherschapp (S): Leuchtfeuerverzeichnis, Karte 1 (INT 1), Ablenkungstabelle … (L öffnet direkt das Leuchtfeuerverzeichnis)');
function setHelper(v: boolean) {
  st.helper = v; helperToggle.set(v);
  localStorage.setItem('karte.hilfe', v ? 'an' : 'aus');
  statusDepth.hidden = !v;
  scheduleReadouts();
}
// Kurzhilfe als Tooltip, ausführlich auf der Hilfeseite
const helpBtn = el('a', { class: 'ghost applink only-mouse', href: LINKS.hilfeKarte, target: '_blank', rel: 'noopener', title: [
  'Ziehen: Karte verschieben · Mausrad/zwei Finger: zoomen',
  'Kursdreieck: Körper ziehen = parallel verschieben, geriffelte Enden = drehen (Umschalt: fein), [ ] = 1° drehen; Spitze immer unten',
  'Ablesehilfe: Klick auf Kursdreieck oder Zirkel zeigt Kurs bzw. Distanz',
  'Zirkel: Spitzen ziehen = spreizen, Gelenk ziehen = verschieben, Klick aufs Gelenk (F) = Spanne fest – dann an einer Spitze tragen; Knopf oben = um die rot markierte Spitze drehen',
  'Breitenskala: eine Spitze über das Skalenband am linken oder rechten Rand ziehen – sie rastet auf 0,1′ ein, nahe einer vollen Minute auf diese',
  'Strecke abschreiten (M, im Navischapp unter dem Zirkel): Spanne wählen, Startpunkt anklicken, dann die nächsten Punkte – der Zirkel schreitet ab; Doppelklick/Enter beendet die Strecke',
  'Bleistift: an einer Dreieckskante ansetzen – der Strich klebt an der Kante; durch das Dreieck geht er nicht. Weiter innen gegriffen lässt sich das Dreieck auch mit dem Bleistift verschieben und drehen. Radierer: über Linien wischen, daneben „Alles radieren“',
  'Tasten: H Karte · B Bleistift · R Radierer · D Kursdreieck · Z Zirkel · F Spanne fest · M Strecke abschreiten · U Aufgaben · T Törn · N Szenario · S Bücherschapp · L Leuchtfeuer · A Ablesehilfe · C Cockpit/Ausguck · G Fernglas · P Peilkompass · K darauf zuhalten (im Törn) · X Radar · 0 ganze Karte · +/− Zoom',
  'Klick: alle Tasten auf der Hilfeseite (neuer Tab)',
  'Klick auf ein Feuer: Eintrag im Leuchtfeuerverzeichnis · Klick auf Tonne, Bake, Landmarke, Fels: Karte 1 (INT 1)',
].join('\n') }, '?');

const revierSel = el('select', { class: 'tb-revier', title: 'Revier (Seekarte) wählen – lädt die Seite mit der anderen Karte neu' },
  ...REVIERE.map((r) => el('option', { value: r.id }, `🗺️ ${r.name}`)));
revierSel.value = revier.id;
revierSel.addEventListener('change', () => wechsleRevier(revierSel.value));
// Willkommen und Demo
/** Zeichengeräte für die Demo: gleiten an ihren Platz, die Ablesehilfe zeigt den Wert */
function glide(ms: number, f: (t: number) => void): Promise<void> {
  const t0 = performance.now();
  return new Promise((res) => { const tick = (now: number) => { const t = Math.min(1, (now - t0) / ms), e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; f(e); if (t < 1) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });
}
const demoTools = {
  /** Kursdreieck mit der Kante auf die Strecke a→b legen und daran entlang schieben, bis seine Mitte auf einem Meridian liegt */
  async kurs(a: [number, number], b: [number, number]) {
    const K = bench.kurs, x0 = K.x, y0 = K.y;
    const course = (Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180) / Math.PI;
    let mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    // nächster Meridian des Gradnetzes (alle gridMin Minuten); die Kante bleibt auf der (verlängerten) Kurslinie
    const step = (META.grid ?? 5) / 60, lon = Math.round(proj.lon(mx) / step) * step, gx = proj.x(lon), dx = b[0] - a[0];
    if (Math.abs(dx) > 1e-6) { const t = (gx - a[0]) / dx; mx = gx; my = a[1] + (b[1] - a[1]) * t; }
    if (!K.visible) bringKurs(true);
    bench.reveal('kurs', false);
    // die Spitze zeigt nach unten: das Dreieck liegt unter der Kante; oben Platz für die Erklärung der Demo
    const h = (K.L / 2) * K.sz;
    focusOn([[mx - h, my - h * 1.2], [mx + h, my + h * 0.9]]);
    K.place(K.x, K.y, course);
    await glide(1000, (e) => K.place(x0 + (mx - x0) * e, y0 + (my - y0) * e));
    bench.reveal('kurs');
  },
  /** Zirkel mit den Spitzen auf a und b */
  async zirkel(a: [number, number], b: [number, number]) {
    const D = bench.dividers, a0 = [...D.a], b0 = [...D.b];
    if (!D.visible) bringDividers(true);
    bench.reveal('dividers', false);
    await glide(900, (e) => D.place(a0[0] + (a[0] - a0[0]) * e, a0[1] + (a[1] - a0[1]) * e, b0[0] + (b[0] - b0[0]) * e, b0[1] + (b[1] - b0[1]) * e));
    bench.reveal('dividers');
  },
  /** Zirkel mit derselben Spanne an die Breitenskala links, in Höhe von y (Seemeilen = Minuten der Breite) */
  async skala(y: number) {
    const D = bench.dividers, span = Math.hypot(D.b[0] - D.a[0], D.b[1] - D.a[1]), a0 = [...D.a], b0 = [...D.b], x = -2;
    bench.reveal('dividers', false);
    focusOn([[x - 20, y - span / 2 - 15], [x + 120, y + span / 2 + 15]]);
    await glide(1100, (e) => D.place(a0[0] + (x - a0[0]) * e, a0[1] + (y - span / 2 - a0[1]) * e, b0[0] + (x - b0[0]) * e, b0[1] + (y + span / 2 - b0[1]) * e));
    bench.reveal('dividers');
  },
  focus: (pts: [number, number][]) => focusOn(pts),
};
const demo = new Demo(szenario, () => setSzenario(true), (own) => { if (!own) setSzenario(false); }, demoTools, { aufgaben: (v) => setLessons(v) });
function startDemo(teil: DemoTeil = 'alle') {
  if (!lessons.panel.hidden) setLessons(false);
  if (!toern.panel.hidden) setToern(false);
  zaehle('demo', teil);
  void demo.run(teil);
}
const trainer = new Trainer(data);
const welcome = new Willkommen({
  demo: startDemo, revier: (id) => wechsleRevier(id), planer: () => setSzenario(true), simulator: () => setToern(true), trainer: () => trainer.show(),
  boot: () => { setToern(true); const b = toern.panel.querySelector<HTMLSelectElement>('.t-boat'); b?.focus(); b?.classList.add('demo-hl'); setTimeout(() => b?.classList.remove('demo-hl'), 2500); },
});
document.getElementById('app')!.append(welcome.root, demo.bar, trainer.root);
const brand = el('div', { class: 'brand', title: 'Willkommen – Einstieg und Demo' }, el('span', { class: 'logo' }, '🧭'), el('div', {}, el('b', {}, 'Kartentisch'), el('small', {}, 'Navigation und Kartenarbeit')));
brand.addEventListener('click', () => { if (!demo.isRunning) welcome.show(); });
topbar.append(
  brand,
  el('div', { class: 'tb-tools' }, revierSel),
  el('div', { class: 'tb-tools' }, lessonToggle.root, toernToggle.root, szenarioToggle.root),
  el('div', { class: 'tb-tools' }, cockpitBtn),
  el('div', { class: 'tb-tools' }, naviBtn, shelfToggle.root),
  el('div', { class: 'grow' }), dayNightBox,
  feedbackKnopf({ app: 'Kartentisch', angaben: () => ({ Karte: revier.name, Aufgabe: lessons.panel.hidden ? null : lessons.titel, Offen: !toern.panel.hidden ? 'Törn' : !szenario.panel.hidden ? 'Szenario' : null }) }),
  helpBtn,
);
topbar.prepend(siteNav('karte'));

// ── Statuszeile: Position unter dem Zeiger ─────────────────────────────
const statusEl = document.getElementById('status')!;
const statusPos = el('span', {}, '');
const statusDepth = el('span', { class: 'muted' }, '');
statusEl.append(statusPos, statusDepth);
statusEl.hidden = true;
function showCursor(e: PointerEvent) {
  const [x, y] = toMM(e.clientX, e.clientY);
  showCursorAt(proj, x, y);
}
/** Ort und Tiefe unter dem Mauszeiger – in der Karte oder im Plan (P: Projektion des Blatts) */
function showCursorAt(P: Projection, x: number, y: number) {
  const out = x < 0 || y < 0 || x > P.width || y > P.height;
  statusEl.hidden = out;
  if (out) return;
  const lat = P.lat(y), lon = P.lon(x);
  statusPos.textContent = `${fmtLat(lat, 2)}   ${fmtLon(lon, 2)}`;
  const d = depth.at(lon, lat);
  statusDepth.textContent = d > 0.3 ? `Tiefe ≈ ${d.toFixed(1).replace('.', ',')} m` : d < -0.2 && !chart.onLand(lon, lat) ? `trockenfallend ≈ ${(-d).toFixed(1).replace('.', ',')} m` : '';
}

// ── Tastatur ───────────────────────────────────────────────────────────
window.addEventListener('keydown', (e) => {
  if ((e.target instanceof HTMLInputElement && e.key !== 'Escape') || e.metaKey || e.ctrlKey || e.altKey) return;
  // Enter/Leertaste auf einem Knopf lösen den Knopf aus, nicht ein Tastenkürzel
  if ((e.target instanceof HTMLButtonElement || e.target instanceof HTMLSelectElement) && (e.key === 'Enter' || e.key === ' ')) return;
  const k = e.key.toLowerCase();
  // im Plan: Zoom und Esc gelten dem Plan (Zeichengeräte, Aufgaben und Törn legen ihn selbst weg)
  if (plan.isOpen) {
    if (k === '0') { plan.fit(); e.preventDefault(); return; }
    if (k === '+' || k === '=') { plan.zoomAt(innerWidth / 2, innerHeight / 2, 1.3); e.preventDefault(); return; }
    if (k === '-') { plan.zoomAt(innerWidth / 2, innerHeight / 2, 1 / 1.3); e.preventDefault(); return; }
    if (k === 'escape' && !bookWins.size && shelf.hidden && player.root.hidden) { plan.close(); e.preventDefault(); return; }
  }
  if (k === 'h' || k === 'k') setMode('hand');
  else if (k === 'b') setMode('bleistift');
  else if (k === 'r') setMode('radierer');
  else if (k === 'd') bringKurs(!bench.kurs.visible);
  else if (k === 'z') bringDividers(!bench.dividers.visible);
  else if (k === 'm') setMode('messen');
  else if (k === 'u') setLessons(lessons.panel.hidden === true);
  else if (k === 't') setToern(toern.panel.hidden === true);
  else if (k === 'n') setSzenario(szenario.panel.hidden === true);
  else if (k === 'f') bench.setLocked(!bench.dividers.locked);
  else if (k === 'enter') { if (st.mode === 'messen') measure.finish(); }
  else if (k === 'a') setHelper(!st.helper);
  else if (k === 'c' && szenario.panel.hidden !== true) szenario.cockpit();
  else if ((k === 'g' || k === 'p') && szenario.panel.hidden !== true) szenario.optic(k === 'g' ? 'binos' : 'compass');
  else if (k === 'c') { if (toern.panel.hidden !== true) { toern.cockpit(!toern.cockpitOpen); syncToern(); } }
  else if (k === 'g' || k === 'p') { if (toern.panel.hidden !== true) { const kind = k === 'g' ? 'binos' : 'compass'; toern.optic(kind, !(kind === 'binos' ? toern.pano.binosOn : toern.pano.compassOn)); syncToern(); } }
  else if (k === 'l') setBook(!bookWins.has('feuer'), 'feuer');
  else if (k === 's') setShelf(shelf.hidden === true);
  else if (k === 'x') { if (radar.isOpen && radarQuelle === 'fahrt') setRadarFahrt(false); else if (fahrtLage()) setRadarFahrt(true); }
  else if (k === '0') fit();
  else if (k === '+' || k === '=') zoomAt(innerWidth / 2, innerHeight / 2, 1.3);
  else if (k === '-') zoomAt(innerWidth / 2, innerHeight / 2, 1 / 1.3);
  else if (k === '[' || k === ']') { if (bench.kurs.visible) bench.turn((k === ']' ? 1 : -1) * (e.shiftKey ? 0.1 : 1)); }
  else if (k === 'escape' && welcome.isOpen) welcome.hide();
  else if (k === 'escape' && trainer.isOpen) trainer.hide();
  else if (k === 'escape') { player.close(); setNaviMenu(false); setCockpitMenu(false); pickCancel?.(); pickCb = null; pickCancel = null; viewport.classList.remove('picking'); setBook(false); setShelf(false); hlLayer.replaceChildren(); hintEl.hidden = true; if (st.mode === 'messen') setMode('hand'); }
  else return;
  e.preventDefault();
});

// ── Hinweis für kleine Bildschirme ─────────────────────────────────────
const small = Math.min(screen.width, screen.height) < 600 || innerWidth < 700;
const notice = document.getElementById('small-notice')!;
if (small && sessionStorage.getItem('karte.klein') !== 'ok') {
  notice.hidden = false;
  zaehle('klein', 'hinweis');
  const weg = (was: string) => { notice.hidden = true; sessionStorage.setItem('karte.klein', 'ok'); zaehle('klein', was); };
  notice.querySelector('[data-klein=trotzdem]')!.addEventListener('click', () => weg('trotzdem'));
  notice.querySelector('[data-klein=trainer]')!.addEventListener('click', () => { weg('trainer'); welcome.hide(); trainer.show(); });
}

// ── Start ──────────────────────────────────────────────────────────────
fit();
bench.kurs.place(proj.width * 0.42, proj.height * 0.72, 62);
// Zirkel zu Beginn auf 1 sm gespreizt (= 1′ Breite)
bench.dividers.place(proj.width * 0.78, proj.height * 0.62, proj.width * 0.78 + proj.mmPerNm(proj.height * 0.62), proj.height * 0.62);
fensterVerschiebbar();
bench.pencil.render();
setHelper(st.helper);
setLod();
// Demo direkt (nach dem Revierwechsel) oder das Willkommensfenster
{
  const u = new URL(location.href);
  if (u.searchParams.has('demo')) { u.searchParams.delete('demo'); history.replaceState(null, '', u.toString()); startDemo(); }
  else if (Willkommen.wanted() && notice.hidden) welcome.show();
}
// nur in der Entwicklung: Ansicht für Bildschirmfotos und Tests steuern
if (import.meta.env.DEV) Object.assign(window, { karte: { centerOn, proj, bench, measure, lessons, toern, szenario, demo, welcome, setBook, setHelper, view, toScreen, chart, player, plan, openPlan } });
