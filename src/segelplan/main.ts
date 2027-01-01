import * as THREE from 'three';
import { BOATS, cloneBoat, findBoat } from '../model/boats';
import { buildRig, DEFAULT_TRIMS, sailArea, type RigGeom } from '../model/rig';
import { heuristicTrims } from '../physics/vpp';
import type { BoatPreset, ClothType, KeelType, PropType, RigType, SailRole, SailTrim, SecondJib, SternType, Trims, WindState } from '../model/types';
import { CLOTH, KN } from '../physics/aero';
import { buildHydro, propDiameter, rightingMoment, type HydroModel } from '../physics/hydro';
import type { FromWorker, ToWorker, Variant, VariantResult, VppLite } from '../physics/protocol';
import type { PolarPoint } from '../physics/vpp';
import type { Streamline } from '../physics/flow';
import { createStage, type ViewName } from '../view/scene';
import { buildSchoenesBoot } from '../view/schoenesBoot';
import { SCHOT_MAX } from '../model/rig';
import { RigView, disposeGroup, type SailColorMode } from '../view/rigView';
import { FlowView } from '../view/flowView';
import { ForceView, WakeView, fmtN } from '../view/forceView';
import { el, section, segmented, select, slider, tabs, toggle, type Slider } from '../ui/controls';
import { Compass } from '../ui/compass';
import { bars, drawPolar, drawStability } from '../ui/charts';
import { makeInsights } from '../ui/insights';
import { Cockpit } from '../ui/cockpit';
import { LESSONS, type AppApi, type Lesson, type LessonVariant } from '../ui/lessons';
import { AufgabenPanel } from '../ui/aufgabenPanel';
import { feedbackKnopf } from '../ui/feedback';
import { siteNav } from '../ui/siteNav';
import { LINKS } from '../ui/links';
import { starteZaehler, zaehle } from '../ui/zaehler';

starteZaehler('segelplan');

// ---------------------------------------------------------------------------------
// Zustand
// ---------------------------------------------------------------------------------
interface ViewState {
  colorMode: SailColorMode;
  flow: boolean;
  field: boolean;
  particles: boolean;
  wake: boolean;
  tips: boolean;
  flowHeight: number;
  forces: boolean;
  windArrows: boolean;
  telltales: boolean;
  labels: boolean;
  waterClear: boolean;
}

const state = {
  // Startboot: ?boot=<id> (z. B. von der Auguste-Webseite verlinkt), sonst das erste Preset
  boat: cloneBoat(findBoat(new URLSearchParams(location.search).get('boot')) ?? BOATS[0]),
  trims: JSON.parse(JSON.stringify(DEFAULT_TRIMS)) as Trims,
  wind: { mode: 'segeln', tws: 12, twa: 50, aws: 14, awa: 30, crew: 160, maxHeel: 25 } as WindState,
  view: {
    colorMode: 'druck', flow: true, field: true, particles: true, wake: true, tips: false, flowHeight: 5,
    forces: true, windArrows: true, telltales: true, labels: false, waterClear: false,
  } as ViewState,
  result: null as VppLite | null,
  snapshot: null as { label: string; r: VppLite } | null,
  polar: [] as PolarPoint[],
  polarRef: null as PolarPoint[] | null,
  polarKey: '',
};
/** Diagnose einer Aufgabe: Regler gesperrt, Werte und Tipps verdeckt (verdeckeRegler) */
let reglerZu = false;

// ---------------------------------------------------------------------------------
// Worker
// ---------------------------------------------------------------------------------
const worker = new Worker(new URL('../physics/worker.ts', import.meta.url), { type: 'module' });
// Auf Touch-Geräten (Akku, Wärme, Speicher) weniger Rechen-Worker
const TOUCH = matchMedia('(pointer: coarse)').matches;
const POOL = Math.max(2, Math.min(TOUCH ? 3 : 6, (navigator.hardwareConcurrency || 4) - 1));
const pool = Array.from({ length: POOL }, () => new Worker(new URL('../physics/worker.ts', import.meta.url), { type: 'module' }));
const heavy = pool[0];
let msgId = 0;
let solving = false;
let solveDirty = false;
let lastSolveId = 0;
const pending = new Map<number, (m: FromWorker) => void>();
const onMsg = (ev: MessageEvent<FromWorker>) => {
  const m = ev.data;
  if (m.type === 'error') { console.error(m.message); setBusy(false); solving = false; return; }
  const h = pending.get(m.id);
  if (h) h(m);
};
worker.onmessage = onMsg;
for (const w of pool) w.onmessage = onMsg;
const send = (m: ToWorker, handler?: (m: FromWorker) => void, target?: Worker) => {
  if (handler) pending.set(m.id, handler);
  (target ?? (m.type === 'solve' ? worker : heavy)).postMessage(m);
};
/** Varianten parallel auf den Worker-Pool verteilen. */
function compareParallel(variants: Variant[], done: (r: VariantResult[]) => void, progress?: (n: number) => void) {
  const results: VariantResult[] = new Array(variants.length);
  let left = variants.length;
  variants.forEach((v, i) => {
    const id = ++msgId;
    send({ id, type: 'compare', variants: [v] }, (m) => {
      if (m.type !== 'compared') return;
      pending.delete(id);
      results[i] = m.results[0];
      left--;
      progress?.(variants.length - left);
      if (left === 0) done(results);
    }, pool[(i + 1) % POOL]);
  });
}

function requestSolve() {
  if (solving) { solveDirty = true; return; }
  solving = true;
  solveDirty = false;
  const id = ++msgId;
  lastSolveId = id;
  const flowReq = state.view.flow || state.view.field ? { height: state.view.flowHeight, lines: state.view.flow ? 30 : 0, tips: state.view.tips && state.view.flow, field: state.view.field } : null;
  setBusy(true);
  send({ id, type: 'solve', boat: state.boat, trims: state.trims, wind: state.wind, flow: flowReq }, (m) => {
    if (m.type === 'solved') {
      state.result = m.result;
      onResult(m.result);
      if (!flowReq) finish();
    } else if (m.type === 'flow') {
      if (id === lastSolveId) { onFlow(m.lines); flowView.setField(m.field); }
      finish();
    }
  });
  function finish() {
    pending.delete(id);
    solving = false;
    setBusy(false);
    if (solveDirty) requestSolve();
  }
}

// ---------------------------------------------------------------------------------
// 3D
// ---------------------------------------------------------------------------------
const app = document.getElementById('app')!;
const viewport = document.getElementById('viewport')!;
const stage = createStage(viewport, { kantenglaettung: true, wolken: true });
const boatGroup = new THREE.Group();
const hullHolder = new THREE.Group();
const rigView = new RigView();
const flowView = new FlowView();
const forceView = new ForceView();
const wake = new WakeView();
boatGroup.add(hullHolder, rigView.group);
stage.scene.add(boatGroup, flowView.group, forceView.group, wake.points);

let rig: RigGeom = buildRig(state.boat, state.trims);
let hydro: HydroModel = buildHydro(state.boat);
let heelVis = 0;
let heelTarget = 0;
let speedVis = 0;
let lastBend = -1;

const underTint = el('div', { class: 'under-tint' });
viewport.append(underTint);
stage.onFrame.push(() => {
  const y = stage.camera.position.y;
  underTint.style.opacity = String(Math.max(0, Math.min(1, -y / 1.2)));
});
stage.onFrame.push((t, dt) => {
  heelVis += (heelTarget - heelVis) * Math.min(1, dt * 2.5);
  const bob = Math.sin(t * 0.9) * 0.012 * state.boat.hull.loa * 0.1;
  boatGroup.rotation.set(THREE.MathUtils.degToRad(-heelVis) + Math.sin(t * 0.7) * 0.004, 0, Math.sin(t * 0.55) * 0.006);
  boatGroup.position.y = bob;
  const v = state.wind.mode === 'segeln' ? (state.result?.speed ?? 0) : 0;
  speedVis += (v - speedVis) * Math.min(1, dt * 2);
  const lw = state.result?.res?.leeway ?? 0;
  // Wolken ziehen mit dem wahren Wind (im Windkanal mit dem scheinbaren), Richtung wie die Windpfeile
  const wa = ((state.wind.mode === 'windkanal' ? state.wind.awa : state.wind.twa) * Math.PI) / 180;
  const wkn = state.wind.mode === 'windkanal' ? state.wind.aws : state.wind.tws;
  stage.wind.set(-Math.cos(wa), -Math.sin(wa)).multiplyScalar(wkn * 0.5144);
  stage.water.uniforms.uFlow.value.x += speedVis * dt;
  stage.water.uniforms.uFlow.value.y -= speedVis * Math.sin((lw * Math.PI) / 180) * dt;
  wake.speed = speedVis;
  wake.leeway = lw;
  wake.animate(dt);
  rigView.animate(t);
  flowView.animate(t, dt);
});

function rebuildBoat() {
  hydro = buildHydro(state.boat);
  rig = buildRig(state.boat, state.trims);
  disposeGroup(hullHolder);
  hullHolder.add(buildSchoenesBoot(state.boat, hydro));
  // unter Segeln hängen keine Fender außenbords
  hullHolder.traverse((o) => { if (o.name === 'fender') o.visible = false; if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true; });
  rigView.buildStatic(state.boat, rig);
  lastBend = rig.masts[0]?.bend ?? 0;
  wake.setBoat(state.boat.hull.loa, state.boat.hull.beam);
  ensureTrimPanel();
  renderBoatInfo();
  invalidatePolar();
}

function onResult(r: VppLite) {
  rig = buildRig(state.boat, state.trims);
  const bend = rig.masts[0]?.bend ?? 0;
  if (Math.abs(bend - lastBend) > 1e-4) { lastBend = bend; rigView.buildStatic(state.boat, rig); }
  heelTarget = r.heel;
  rigView.update(state.boat, rig, r.aero.sails);
  forceView.showForces = state.view.forces;
  forceView.showWind = state.view.windArrows;
  const front = rig.sails.filter((x) => x.headsail).sort((a, b) => b.luffBottom[0] - a.luffBottom[0])[0] ?? rig.sails[0];
  forceView.luff = front ? [front.luffBottom, front.luffTop] : null;
  forceView.update(state.boat, state.wind, r);
  flowView.setSeparation(r);
  if (!state.view.flow && !state.view.field) flowView.setStreamlines([]);
  updateHud(r);
  updateInsights(r);
  updateForcesTab(r);
  updateCompass(r);
  updatePolarMarker();
  checkLessonGoal(r);
  aufgaben.onResult(r);
  updateLegend();
  cockpit.update(r);
  showFeedback(r);
}

function onFlow(lines: Streamline[]) {
  flowView.setVisibility(state.view.flow, state.view.particles, state.view.wake);
  flowView.setStreamlines(lines);
  if (state.result) flowView.setSeparation(state.result);
}

// ---------------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------------
const left = document.getElementById('left')!;
const right = document.getElementById('right')!;
const hud = document.getElementById('hud')!;
const dock = document.getElementById('dock')!;
const topbar = document.getElementById('topbar')!;
const legend = document.getElementById('legend')!;
const busy = document.getElementById('busy')!;
function setBusy(b: boolean) { busy.classList.toggle('on', b); }

// ---- Topbar ----------------------------------------------------------------------
const modeSeg = segmented<WindState['mode']>([['segeln', 'Segeln'], ['windkanal', 'Windkanal']], state.wind.mode, (m) => {
  state.wind.mode = m;
  syncWindUi();
  requestSolve();
});
function setView(v: ViewName) {
  const size = Math.max(state.boat.hull.loa, state.boat.rig.I * state.boat.rig.mastHeightFactor);
  stage.setView(v, size);
  if (v === 'unterwasser') { state.view.waterClear = true; waterToggle.set(true); applyWater(); }
}
const colorSeg = segmented<SailColorMode>([['tuch', 'Tuch'], ['druck', 'Druck ΔCp'], ['stroemung', 'Strömung']], state.view.colorMode, (m) => setColorMode(m), 'small');
function setColorMode(m: SailColorMode) {
  state.view.colorMode = m;
  rigView.colorMode = m;
  colorSeg.set(m);
  simpleColor.set(m);
  if (state.result) rigView.update(state.boat, rig, state.result.aero.sails);
  updateLegend();
}
rigView.colorMode = state.view.colorMode;

const flowToggle = toggle('Stromlinien', state.view.flow, (v) => { state.view.flow = v; if (!v) flowView.setStreamlines([]); requestSolve(); }, 'Stromlinien aus dem Wirbelgitter-Verfahren (berechnet)');
const fieldToggle = toggle('Druckfeld', state.view.field, (v) => { state.view.field = v; flowView.showField = v; if (!v) flowView.setField(null); requestSolve(); }, 'Geschwindigkeit in der Schnittebene: rot = schneller (Sog), blau = langsamer (Staudruck) – berechnet');
const partToggle = toggle('Partikel', state.view.particles, (v) => { state.view.particles = v; flowView.setVisibility(state.view.flow, v, state.view.wake); });
const wakeToggle = toggle('Verwirbelung', state.view.wake, (v) => { state.view.wake = v; flowView.setVisibility(state.view.flow, state.view.particles, v); }, 'Abgelöste Strömung hinter überzogenen Segelbereichen – MODELL (abgeschätzt, nicht berechnet)');
const tipToggle = toggle('Randwirbel', state.view.tips, (v) => { state.view.tips = v; requestSolve(); }, 'Stromlinien, die an Kopf und Fuß der Segel starten (berechnet)');
const forceToggle = toggle('Kräfte', state.view.forces, (v) => { state.view.forces = v; forceView.showForces = v; if (state.result) forceView.update(state.boat, state.wind, state.result); });
const windToggle = toggle('Wind', state.view.windArrows, (v) => { state.view.windArrows = v; forceView.showWind = v; if (state.result) forceView.update(state.boat, state.wind, state.result); });
const ttToggle = toggle('Telltales', state.view.telltales, (v) => { state.view.telltales = v; rigView.setTelltales(v); });
const lblToggle = toggle('Beschriftung', state.view.labels, (v) => { state.view.labels = v; rigView.setLabels(v); app.classList.toggle('no-labels', !v); });
app.classList.toggle('no-labels', !state.view.labels);
rigView.setLabels(state.view.labels);
const waterToggle = toggle('Klares Wasser', state.view.waterClear, (v) => { state.view.waterClear = v; applyWater(); });
function applyWater() { stage.water.uniforms.uOpacity.value = state.view.waterClear ? 0.18 : 0.72; }
const flowHeight = slider({ label: 'Schnitthöhe', min: 1, max: 20, step: 0.25, value: state.view.flowHeight, fmt: (v) => `${v.toFixed(1)} m`, onInput: (v) => { state.view.flowHeight = v; requestSolve(); } });
flowHeight.root.classList.add('compact');

// ---- Panels bei Bedarf ein-/ausblenden (Zustand wird gemerkt) ------------------------
const UI_KEY = 'segelplan.ui';
const ui: { left: boolean; right: boolean; display: boolean; legend: boolean; pro: boolean } = { left: false, right: true, display: false, legend: false, pro: false, ...JSON.parse(localStorage.getItem(UI_KEY) ?? '{}') };
// ?pro=1 / ?pro=0 überschreibt die gemerkte Stufe (z. B. für Links)
{
  const p = new URLSearchParams(location.search).get('pro');
  if (p !== null) ui.pro = p !== '0' && p !== 'false';
}
const leftBtn = el('button', { type: 'button', class: 'tb-toggle panel-btn', title: 'Boot wählen, Rigg & Rumpf' }, '⚙ ', el('span', { class: 'pro-only' }, 'Boot & Rigg'), el('span', { class: 'simple-only' }, 'Boot'));
const displayBtn = el('button', { type: 'button', class: 'tb-toggle panel-btn pro-only', title: 'Segelfarben, Strömung, Kräfte, Telltales …' }, '◐ Darstellung');
const rightBtn = el('button', { type: 'button', class: 'tb-toggle panel-btn', title: 'Wind, Kompass und Trimm' }, '🧭 ', el('span', { class: 'pro-only' }, 'Wind & Trimm'), el('span', { class: 'simple-only' }, 'Wind & Kurs'));
const proBtn = el('button', { type: 'button', class: 'tb-toggle pro-btn', title: 'Pro: Rigg- und Rumpfmaße, Einzelregler für jedes Segel, Windkanal, Darstellung, Polardiagramm, Kräfte & Stabilität' }, 'Pro');
proBtn.addEventListener('click', () => { ui.pro = !ui.pro; zaehle('modus', ui.pro ? 'pro' : 'einfach'); applyUi(); applyLevel(); });
function applyUi() {
  document.body.classList.toggle('no-left', !ui.left);
  document.body.classList.toggle('no-right', !ui.right);
  document.body.classList.toggle('show-display', ui.display);
  legend.classList.toggle('closed', !ui.legend);
  leftBtn.classList.toggle('on', ui.left);
  rightBtn.classList.toggle('on', ui.right);
  displayBtn.classList.toggle('on', ui.display);
  proBtn.classList.toggle('on', ui.pro);
  localStorage.setItem(UI_KEY, JSON.stringify(ui));
  setTimeout(updateFocus, 380);
}
// Im Kino-Modus sind alle Panels ausgeblendet: ein Klick auf einen Panel-Knopf beendet ihn
// und öffnet das gewünschte Panel (statt unsichtbar umzuschalten).
const panelButton = (key: 'left' | 'right' | 'display') => () => {
  if (cinema) {
    // Aus dem Kino-Modus nur das angeklickte Panel öffnen, der Rest bleibt ruhig
    ui.left = ui.right = ui.display = ui.legend = false;
    ui[key] = true;
    dock.classList.add('collapsed');
    dockToggle.textContent = '▴';
    cockpit.setCollapsed(true);
    setCinema(false);
  } else ui[key] = !ui[key];
  applyUi();
};
leftBtn.addEventListener('click', panelButton('left'));
rightBtn.addEventListener('click', panelButton('right'));
displayBtn.addEventListener('click', panelButton('display'));
legend.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('.lg-head')) { ui.legend = !ui.legend; applyUi(); updateLegend(); } });
window.addEventListener('ui-layout', () => setTimeout(updateFocus, 360));

topbar.append(
  el('div', { class: 'brand' }, el('span', { class: 'logo' }, '⛵'), el('div', {}, el('b', {}, 'Segelplan'), el('small', {}, 'Der perfekte Trimm & die Einflussgrößen'))),
  leftBtn,
  modeSeg.root,
  el('div', { class: 'grow' }),
  busy,
  displayBtn,
  rightBtn,
  proBtn,
);
modeSeg.root.classList.add('mode-seg');
const displayBar = document.getElementById('displaybar')!;
displayBar.classList.add('pro-only');
displayBar.append(
  el('div', { class: 'grp' }, el('span', { class: 'cap' }, 'Segel'), colorSeg.root),
  el('div', { class: 'grp' }, el('span', { class: 'cap' }, 'Strömung'), flowToggle.root, fieldToggle.root, partToggle.root, wakeToggle.root, tipToggle.root, flowHeight.root),
  el('div', { class: 'grp' }, el('span', { class: 'cap' }, 'Anzeige'), forceToggle.root, windToggle.root, ttToggle.root, lblToggle.root, waterToggle.root),
);

// ---- Linkes Panel: Boot / Rigg / Rumpf -------------------------------------------------
const leftTabs = tabs([['boot', 'Boot'], ['rigg', 'Rigg & Segel'], ['rumpf', 'Rumpf']], (id) => showLeft(id), 'boot');
const leftBody = el('div', { class: 'panel-body' });
leftTabs.root.classList.add('pro-only');
left.append(leftTabs.root, leftBody);
const paneBoot = el('div', { class: 'pane' });
const paneRigg = el('div', { class: 'pane' });
const paneRumpf = el('div', { class: 'pane' });
leftBody.append(paneBoot, paneRigg, paneRumpf);
function showLeft(id: string) {
  paneBoot.hidden = id !== 'boot'; paneRigg.hidden = id !== 'rigg'; paneRumpf.hidden = id !== 'rumpf';
}
showLeft('boot');

const boatCards = el('div', { class: 'boat-cards' });
for (const b of BOATS) {
  const card = el('button', { type: 'button', class: 'boat-card' },
    el('b', {}, b.name), el('span', {}, `${b.year} · ${b.designer}`), el('small', {}, `${b.hull.loa.toFixed(1)} m · ${(b.hull.displacement / 1000).toFixed(1)} t · ${rigName(b.rig.rigType)}`));
  card.dataset.id = b.id;
  card.addEventListener('click', () => { loadBoat(b.id); });
  boatCards.append(card);
}
const boatInfo = el('div', { class: 'boat-info' });
paneBoot.append(section('Boot wählen', boatCards), section('Datenblatt', boatInfo));

const PROP_NAME: Record<PropType, string> = { ohne: 'ohne (idealisiert)', falt: 'Faltpropeller', drehfluegel: 'Drehflügelpropeller', drehfluegel4: 'Drehflügelpropeller, 4 Flügel', fest2: 'fest, 2 Flügel', fest3: 'fest, 3 Flügel' };

function rigName(r: RigType): string {
  return ({ slup_topp: 'Toppslup', slup_frak: 'Frak-Slup', kutter: 'Kutter', ketsch: 'Ketsch', yawl: 'Yawl', schoner: 'Schoner', kat: 'Kat-Takelung' } as const)[r];
}

function renderBoatInfo() {
  const b = state.boat;
  boatCards.querySelectorAll('.boat-card').forEach((c) => c.classList.toggle('on', (c as HTMLElement).dataset.id === b.id));
  const area = rig.sails.reduce((s, x) => s + sailArea(x), 0);
  const sad = area / Math.pow(hydro.vol, 2 / 3);
  const dl = (b.hull.displacement / 1000) / Math.pow(b.hull.lwl, 3) * 1000;
  boatInfo.innerHTML = `
    <div class="kv"><span>Länge ü. a. / WL</span><b>${b.hull.loa.toFixed(2)} / ${b.hull.lwl.toFixed(2)} m</b></div>
    <div class="kv"><span>Breite / Tiefgang</span><b>${b.hull.beam.toFixed(2)} / ${b.hull.draft.toFixed(2)} m</b></div>
    <div class="kv"><span>Verdrängung / Ballast</span><b>${(b.hull.displacement / 1000).toFixed(2)} t / ${(b.hull.ballast / 1000).toFixed(2)} t (${Math.round((b.hull.ballast / b.hull.displacement) * 100)} %)</b></div>
    <div class="kv"><span>I / J / P / E</span><b>${b.rig.I.toFixed(2)} / ${b.rig.J.toFixed(2)} / ${b.rig.P.toFixed(2)} / ${b.rig.E.toFixed(2)} m</b></div>
    <div class="kv"><span>Segelfläche (gesetzt)</span><b>${reglerZu ? 'verdeckt' : `${area.toFixed(1)} m²`}</b></div>
    <div class="kv"><span>Segeltragezahl SA/D</span><b>${reglerZu ? 'verdeckt' : sad.toFixed(1)}</b></div>
    <div class="kv"><span>Rumpfgeschw. (Fn 0,4)</span><b>${(hydro.hullSpeed / KN).toFixed(1)} kn</b></div>
    <div class="kv"><span>Anfangsstabilität GM</span><b>${hydro.gm.toFixed(2)} m · ${Math.round(rightingMoment(b, hydro, 1, 0))} N·m/°</b></div>
    <div class="kv"><span>Kiel</span><b>${hydro.keelLabel}, Lateralfläche ${hydro.keelArea.toFixed(1)} m²</b></div>
    <div class="kv"><span>Propeller</span><b>${PROP_NAME[b.hull.prop ?? 'ohne']}${(b.hull.prop ?? 'ohne') === 'ohne' ? '' : `, ${b.hull.propDiameter ? '' : '≈ '}${(propDiameter(b.hull) / 0.0254).toFixed(0)}″ (${Math.round(propDiameter(b.hull) * 100)} cm)`}</b></div>
    <div class="kv"><span>Benetzte Fläche</span><b>${hydro.sw.toFixed(1)} m²</b></div>
    <div class="kv"><span>Δ/L-Verhältnis</span><b>${dl.toFixed(1)} kg/m³</b></div>
    <p class="note">${b.note ?? ''}</p>
    <p class="src"><b>Quelle:</b> ${b.source}</p>`;
}

// Rigg-Steuerung
const rigCtl: Record<string, { set: (v: never) => void }> = {};
const rigChanged = () => { rebuildBoat(); requestSolve(); };
const rs = (key: keyof BoatPreset['rig'], label: string, min: number, max: number, step: number, fmt: (v: number) => string, hint?: string) => {
  const s = slider({ label, min, max, step, value: state.boat.rig[key] as number, fmt, hint, onInput: (v) => { (state.boat.rig as unknown as Record<string, number>)[key] = v; rigChanged(); } });
  rigCtl[key] = s as unknown as { set: (v: never) => void };
  return s.root;
};
const rigTypeSel = select<RigType>('Takelung', [['slup_topp', 'Slup, Topptakelung'], ['slup_frak', 'Slup, Fraktionell'], ['kutter', 'Kutter'], ['ketsch', 'Ketsch'], ['yawl', 'Yawl'], ['schoner', 'Schoner'], ['kat', 'Kat-Takelung (ein Segel)']], state.boat.rig.rigType, (v) => {
  state.boat.rig.rigType = v;
  if (v === 'slup_frak' && state.boat.rig.fractional >= 0.99) { state.boat.rig.fractional = 0.875; }
  syncRigUi();
  rigChanged();
});
const secondSel = select<SecondJib>('Zweites Vorsegel', [['keine', 'keines'], ['kutterstag', 'Kutterfock am Innenstag'], ['passat', 'Zweite Fock ausgebaumt (Passat)']], state.boat.rig.secondJib, (v) => {
  state.boat.rig.secondJib = v;
  if (v === 'passat') { state.trims.jib2.sheet = -Math.abs(state.trims.jib2.sheet || 70); }
  else if (state.trims.jib2.sheet < 0) state.trims.jib2.sheet = 18;
  rigChanged();
});
const handlingSeg = segmented<'rollfock' | 'stagreiter'>([['rollfock', 'Rollfock'], ['stagreiter', 'Stagreiter']], state.boat.rig.handling, (v) => {
  state.boat.rig.handling = v;
  if (v === 'stagreiter') { state.boat.rig.furl = 0; }
  syncRigUi();
  rigChanged();
});
const clothSel = select<ClothType>('Segeltuch', (Object.keys(CLOTH) as ClothType[]).map((k) => [k, CLOTH[k].name]), state.boat.rig.cloth, (v) => { state.boat.rig.cloth = v; rigChanged(); });
const sizeSel = select<string>('Vorsegel', [['0.88', 'Selbstwendefock 88 %'], ['1', 'Fock 100 %'], ['1.1', 'Fock 110 %'], ['1.35', 'Genua 135 %'], ['1.5', 'Genua 150 %'], ['0.65', 'Sturmfock 65 %']], String(state.boat.rig.headsailOverlap), (v) => { state.boat.rig.headsailOverlap = Number(v); rigChanged(); });
const hideMain = toggle('Groß gesetzt', !(state.boat.rig.hidden ?? []).includes('main'), (v) => {
  const h = new Set(state.boat.rig.hidden ?? []);
  if (v) h.delete('main'); else h.add('main');
  state.boat.rig.hidden = [...h];
  rigChanged();
});
const hideJib = toggle('Vorsegel gesetzt', !(state.boat.rig.hidden ?? []).includes('jib'), (v) => {
  const h = new Set(state.boat.rig.hidden ?? []);
  if (v) h.delete('jib'); else h.add('jib');
  state.boat.rig.hidden = [...h];
  rigChanged();
});
const furlRow = el('div');
furlRow.append(rs('furl', 'Rollreff (eingerollt)', 0, 0.6, 0.05, (v) => `${Math.round(v * 100)} %`, 'Nur bei Rollfock: rollt das Vorsegel vom Vorliek her ein'));
paneRigg.append(
  section('Takelung', rigTypeSel.root, secondSel.root, el('div', { class: 'chips' }, hideMain.root, hideJib.root)),
  section('Abmessungen',
    rs('mastHeightFactor', 'Rigghöhe', 0.7, 1.4, 0.01, (v) => `${Math.round(v * 100)} %`, 'Skaliert Vorstag- und Großsegelhöhe'),
    rs('I', 'I – Vorstaghöhe', 4, 20, 0.05, (v) => `${v.toFixed(2)} m`),
    rs('J', 'J – Basis Vorsegeldreieck', 1.5, 7, 0.05, (v) => `${v.toFixed(2)} m`),
    rs('P', 'P – Vorliek Groß', 4, 20, 0.05, (v) => `${v.toFixed(2)} m`),
    rs('E', 'E – Unterliek Groß', 1.5, 7, 0.05, (v) => `${v.toFixed(2)} m`),
    rs('fractional', 'Vorstag-Anschlag (Frak)', 0.7, 1, 0.005, (v) => `${(v * 100).toFixed(1)} %`, 'Nur Frak-Rigg / Schoner: Höhe des Vorstags am Mast'),
    rs('mastFromBow', 'Mastposition vom Bug', 1, 9, 0.05, (v) => `${v.toFixed(2)} m`),
    rs('mainRoach', 'Achterliek-Rundung (Roach)', 0, 0.3, 0.01, (v) => `${Math.round(v * 100)} %`, '0 = Dreieck, 20 %+ = Square-Top'),
  ),
  section('Segel & Tuch',
    el('div', { class: 'row-label' }, 'Vorsegel-Anschlag'), handlingSeg.root,
    sizeSel.root, furlRow, clothSel.root,
    rs('mainReef', 'Reff im Groß', 0, 2, 1, (v) => (v === 0 ? 'ungerefft' : `${v}. Reff`)),
  ),
);

function syncRigUi() {
  const r = state.boat.rig;
  rigTypeSel.set(r.rigType);
  secondSel.set(r.secondJib);
  handlingSeg.set(r.handling);
  clothSel.set(r.cloth);
  sizeSel.set(String(r.headsailOverlap));
  hideMain.set(!(r.hidden ?? []).includes('main'));
  hideJib.set(!(r.hidden ?? []).includes('jib'));
  furlRow.hidden = r.handling !== 'rollfock';
  for (const k of Object.keys(rigCtl)) (rigCtl[k] as unknown as Slider).set((r as unknown as Record<string, number>)[k]);
}

// Rumpf
const hullCtl: Record<string, Slider> = {};
const hs = (key: keyof BoatPreset['hull'], label: string, min: number, max: number, step: number, fmt: (v: number) => string, hint?: string) => {
  const s = slider({ label, min, max, step, value: state.boat.hull[key] as number, fmt, hint, onInput: (v) => { (state.boat.hull as unknown as Record<string, number>)[key] = v; rebuildBoat(); requestSolve(); } });
  hullCtl[key] = s;
  return s.root;
};
const keelSel = select<KeelType>('Kiel', [['langkiel', 'Langkiel'], ['kurzkiel', 'Kurzkiel mit Skeg'], ['flossenkiel', 'Flossenkiel'], ['bulbkiel', 'Bulbkiel']], state.boat.hull.keel, (v) => { state.boat.hull.keel = v; rebuildBoat(); requestSolve(); });
const propSel = select<PropType>('Propeller (beim Segeln)', [['ohne', 'ohne (idealisiert)'], ['falt', 'Faltpropeller'], ['drehfluegel', 'Drehflügelpropeller, 2–3 Flügel'], ['drehfluegel4', 'Drehflügelpropeller, 4 Flügel'], ['fest2', 'fest, 2 Flügel (Welle blockiert)'], ['fest3', 'fest, 3 Flügel (Welle blockiert)']], state.boat.hull.prop ?? 'ohne', (v) => { state.boat.hull.prop = v; propDiaS.root.hidden = v === 'ohne'; rebuildBoat(); requestSolve(); });
propSel.root.title = 'Widerstand des Propellers unter Segeln – MODELL nach Schleppversuchen; Durchmesser aus der Wasserlinienlänge geschätzt';
const propDiaS = slider({ label: 'Propellerdurchmesser', min: 10, max: 22, step: 0.5, value: propDiameter(state.boat.hull) / 0.0254, fmt: (v) => `${v.toFixed(1)}″ · ${Math.round(v * 2.54)} cm`, hint: 'Ohne eigene Angabe aus der Wasserlinienlänge geschätzt', onInput: (v) => { state.boat.hull.propDiameter = v * 0.0254; rebuildBoat(); requestSolve(); } });
const sternSel = select<SternType>('Heck', [['spiegel', 'Spiegelheck'], ['spitzgatt', 'Spitzgatt'], ['modern', 'Modernes breites Heck']], state.boat.hull.stern, (v) => { state.boat.hull.stern = v; rebuildBoat(); requestSolve(); });
paneRumpf.append(
  section('Rumpf', keelSel.root, sternSel.root, propSel.root, propDiaS.root,
    hs('loa', 'Länge über alles', 5, 18, 0.05, (v) => `${v.toFixed(2)} m`),
    hs('lwl', 'Wasserlinienlänge', 4, 17, 0.05, (v) => `${v.toFixed(2)} m`),
    hs('beam', 'Breite', 1.5, 5.5, 0.02, (v) => `${v.toFixed(2)} m`),
    hs('bwl', 'Breite Wasserlinie', 1.2, 5, 0.02, (v) => `${v.toFixed(2)} m`),
    hs('draft', 'Tiefgang', 0.6, 3.2, 0.02, (v) => `${v.toFixed(2)} m`),
    hs('displacement', 'Verdrängung', 800, 16000, 50, (v) => `${(v / 1000).toFixed(2)} t`),
    hs('ballast', 'Ballast', 200, 7000, 25, (v) => `${(v / 1000).toFixed(2)} t`),
    hs('freeboard', 'Freibord', 0.4, 1.8, 0.01, (v) => `${v.toFixed(2)} m`),
    hs('clrFromBow', 'Lateralschwerpunkt vom Bug', 0.38, 0.62, 0.005, (v) => `${Math.round(v * 100)} % LüA`, 'Verschiebt Kiel → beeinflusst Luv-/Leegierigkeit'),
    hs('sectionFullness', 'Spantform', 1.6, 4, 0.05, (v) => (v < 2.2 ? `rund (${v.toFixed(1)})` : v < 3 ? `moderat (${v.toFixed(1)})` : `kastig (${v.toFixed(1)})`)),
  ),
  el('p', { class: 'note' }, 'Der Rumpf wird aus den Hauptmaßen erzeugt (kein Original-Linienriss). Widerstand: Reibung (ITTC-57), Restwiderstand über Froude-Zahl und Schlankheit (angelehnt an die Delfter Serie), induzierter Widerstand des Kiels, Ruderwiderstand und – falls gewählt – Propellerwiderstand (Modell).'),
);
function syncHullUi() {
  keelSel.set(state.boat.hull.keel);
  sternSel.set(state.boat.hull.stern);
  propSel.set(state.boat.hull.prop ?? 'ohne');
  propDiaS.set(propDiameter(state.boat.hull) / 0.0254);
  propDiaS.root.hidden = (state.boat.hull.prop ?? 'ohne') === 'ohne';
  for (const k of Object.keys(hullCtl)) hullCtl[k].set((state.boat.hull as unknown as Record<string, number>)[k]);
}

// ---- Rechtes Panel: Wind & Trimm ----------------------------------------------------
const compass = new Compass(196);
compass.onChange = (twa) => {
  if (state.wind.mode === 'windkanal') { state.wind.awa = Math.max(10, twa); awaS.set(state.wind.awa); }
  else { state.wind.twa = twa; twaS.set(twa); }
  requestSolve();
};
const twsS = slider({ label: 'Wahrer Wind (10 m)', min: 2, max: 35, step: 0.5, value: state.wind.tws, fmt: (v) => `${v.toFixed(1)} kn · ${beaufort(v)} Bft`, onInput: (v) => { state.wind.tws = v; requestSolve(); } });
const twaS = slider({ label: 'Wahrer Windwinkel', min: 25, max: 180, step: 1, value: state.wind.twa, fmt: (v) => `${v}° ${kurs(v)}`, onInput: (v) => { state.wind.twa = v; requestSolve(); } });
const awsS = slider({ label: 'Scheinbarer Wind', min: 2, max: 35, step: 0.5, value: state.wind.aws, fmt: (v) => `${v.toFixed(1)} kn`, onInput: (v) => { state.wind.aws = v; requestSolve(); } });
const awaS = slider({ label: 'Scheinbarer Windwinkel', min: 10, max: 180, step: 1, value: state.wind.awa, fmt: (v) => `${v}°`, onInput: (v) => { state.wind.awa = v; requestSolve(); } });
const heelS = slider({ label: 'Krängungsgrenze (Trimm-Optimierung)', min: 12, max: 40, step: 1, value: state.wind.maxHeel ?? 25, fmt: (v) => `${v}°`, hint: 'Der „perfekte Trimm“ depowert, bevor diese Krängung überschritten wird (wie in Rennwert-VPPs). Komfort und Ruderkontrolle!', onInput: (v) => { state.wind.maxHeel = v; } });
const crewS = slider({ label: 'Crew auf der Kante', min: 0, max: 400, step: 10, value: state.wind.crew, fmt: (v) => `${v} kg`, onInput: (v) => { state.wind.crew = v; requestSolve(); } });
crewS.root.classList.add('pro-only');
heelS.root.classList.add('pro-only');
const windSect = section('Wind', el('div', { class: 'compass-wrap' }, compass.canvas), twsS.root, twaS.root, awsS.root, awaS.root, crewS.root, heelS.root);
function syncWindUi() {
  const tunnel = state.wind.mode === 'windkanal';
  twsS.root.hidden = tunnel; twaS.root.hidden = tunnel; crewS.root.hidden = tunnel; heelS.root.hidden = tunnel;
  awsS.root.hidden = !tunnel; awaS.root.hidden = !tunnel;
  twsS.set(state.wind.tws); twaS.set(state.wind.twa); awsS.set(state.wind.aws); awaS.set(state.wind.awa); crewS.set(state.wind.crew);
  modeSeg.set(state.wind.mode);
  compass.mode = state.wind.mode;
  app.classList.toggle('tunnel', tunnel);
}
function beaufort(kn: number): number {
  const lim = [1, 3, 6, 10, 16, 21, 27, 33, 40, 47, 55, 63];
  let b = 0;
  while (b < lim.length && kn >= lim[b]) b++;
  return b;
}
function kurs(twa: number): string {
  if (twa < 35) return '· zu hoch';
  if (twa < 60) return '· am Wind';
  if (twa < 80) return '· halber Wind (hoch)';
  if (twa < 110) return '· halber Wind';
  if (twa < 150) return '· raumschots';
  return '· vor dem Wind';
}

const trimSect = el('div');
const autoBtn = el('button', { type: 'button', class: 'primary' }, '✦ Perfekter Trimm');
autoBtn.title = 'Sucht den schnellsten Trimm (Schot, Twist, Profiltiefe, Bauchlage) für den aktuellen Wind';
const snapBtn = el('button', { type: 'button', class: 'ghost' }, 'Als Vergleich merken');
const trimStatus = el('div', { class: 'trim-status' });
function runOptimize(silent: boolean) {
  autoBtn.disabled = true;
  autoBtn.textContent = 'Suche …';
  const before = state.result;
  const boatAtStart = state.boat;
  const id = ++msgId;
  send({ id, type: 'optimize', boat: state.boat, trims: state.trims, wind: state.wind }, (m) => {
    if (m.type !== 'optimized') return;
    pending.delete(id);
    autoBtn.disabled = reglerZu;
    autoBtn.textContent = '✦ Perfekter Trimm';
    // inzwischen anderes Boot geladen (z. B. eine Aufgabe gestartet): Ergebnis passt nicht mehr
    if (state.boat !== boatAtStart) return;
    if (before && !silent) state.snapshot = { label: 'vor Auto-Trimm', r: before };
    state.trims = m.trims;
    syncTrimUi();
    requestSolve();
    trimStatus.innerHTML = silent
      ? 'Trimm für diesen Wind optimiert. Trimme die Segel und beobachte Telltales, Farben und die Anzeige.'
      : '<b>Trimm optimiert.</b> Der vorherige Zustand ist als Vergleich gespeichert (Δ-Werte in der Anzeige).';
  });
}
autoBtn.addEventListener('click', () => { if (reglerZu) return; aufgaben.perfekterTrimm(); runOptimize(false); });
snapBtn.addEventListener('click', () => {
  if (state.result) {
    state.snapshot = { label: 'gemerkt', r: state.result };
    updateHud(state.result);
    trimStatus.innerHTML = 'Zustand gemerkt – Änderungen erscheinen jetzt als Δ in der Anzeige.';
  }
});
snapBtn.classList.add('pro-only');
trimSect.classList.add('pro-only');
// Einsteiger: statt der Einzelregler ein Hinweis aufs Cockpit und eine kleine Darstellungswahl
const cockpitHint = el('button', { type: 'button', class: 'ghost simple-only' }, '⛵ Segel einzeln trimmen');
cockpitHint.title = 'Schot, Traveller, Kicker, Holepunkt … am Boot verstellen';
cockpitHint.addEventListener('click', () => openCockpit());
const simpleColor = segmented<SailColorMode>([['druck', 'Druck'], ['stroemung', 'Strömung'], ['tuch', 'Tuch']], state.view.colorMode, (m) => setColorMode(m), 'small');
const simpleLegend = el('div', { class: 'simple-legend' });
const simpleView = el('div', { class: 'simple-only' }, section('Segelfarbe', simpleColor.root, simpleLegend));
const reglerHinweis = el('p', { class: 'regler-zu', hidden: '' }, 'Wind und Trimm sind gesperrt, bis du die Ursache gefunden hast.');
right.append(reglerHinweis, windSect, section('Trimm', el('div', { class: 'btnrow' }, autoBtn, snapBtn, cockpitHint), trimStatus, trimSect), simpleView);

/** Diagnose einer Aufgabe: Alles, was am Trimm dreht oder ihn verrät, sperren bzw. freigeben */
function verdeckeRegler(zu: boolean) {
  reglerZu = zu;
  cockpit.setVerdeckt(zu);
  trimSect.hidden = zu;
  reglerHinweis.hidden = !zu;
  autoBtn.disabled = zu;
  // „inert“ nimmt Maus, Tastatur und Vorleser zugleich weg
  windSect.inert = zu;
  modeSeg.root.inert = zu;
  leftTabs.root.inert = zu;
  if (zu) { leftTabs.set('boot'); showLeft('boot'); }
  trimStatus.innerHTML = '';
  renderBoatInfo();
  if (state.result) updateInsights(state.result);
}

let trimRoles = '';
const trimSliders: Partial<Record<SailRole, Record<keyof SailTrim, Slider>>> = {};
function ensureTrimPanel() {
  const roles = rig.sails.map((s) => s.role).join(',');
  if (roles === trimRoles) return;
  trimRoles = roles;
  trimSect.innerHTML = '';
  for (const s of rig.sails.filter((x) => !x.topp)) {
    const role = s.role;
    const passat = role === 'jib2' && state.boat.rig.secondJib === 'passat';
    const t = state.trims[role];
    const mk = (key: keyof SailTrim, label: string, min: number, max: number, step: number, fmt: (v: number) => string, hint: string) => {
      const sl = slider({ label, min, max, step, value: t[key], fmt, hint, onInput: (v) => { state.trims[role][key] = v; requestSolve(); } });
      return sl;
    };
    const head = s.headsail;
    const sheet = mk('sheet', head ? 'Schot / Holepunkt quer' : 'Schot / Traveller', passat ? -100 : -5, passat ? 0 : head ? SCHOT_MAX.vorn : SCHOT_MAX.achtern, 0.5, (v) => `${v.toFixed(1)}°`, 'Winkel des Unterlieks zur Mittschiffslinie. Größer = gefiert.');
    const twist = mk('twist', head ? 'Twist (Holepunkt längs)' : 'Twist (Kicker / Großschot)', 0, 35, 0.5, (v) => `${v.toFixed(1)}°`, 'Wie viel weiter das Segel oben öffnet als unten.');
    const camber = mk('camber', head ? 'Profiltiefe (Schotzug, Vorstagspannung)' : 'Profiltiefe (Unterliek, Achterstag)', 0.03, 0.22, 0.005, (v) => `${(v * 100).toFixed(1)} %`, 'Wölbung des Profils: tief = Kraft, flach = Höhe & wenig Krängung.');
    const draft = mk('draft', head ? 'Bauchlage (Fallspannung)' : 'Bauchlage (Cunningham)', 0.28, 0.6, 0.01, (v) => `${Math.round(v * 100)} %`, 'Wo die größte Tiefe sitzt (Anteil der Sehne vom Vorliek).');
    trimSliders[role] = { sheet, twist, camber, draft };
    const card = el('div', { class: 'trim-card' }, el('h4', {}, el('i', { class: 'dot', style: `background:${roleColor(role)}` }), s.label), sheet.root, twist.root, camber.root, draft.root);
    trimSect.append(card);
  }
}
function syncTrimUi() {
  for (const role of Object.keys(trimSliders) as SailRole[]) {
    const sl = trimSliders[role]!;
    for (const k of Object.keys(sl) as (keyof SailTrim)[]) sl[k].set(state.trims[role][k]);
  }
}
function roleColor(r: SailRole): string {
  return ({ main: '#ffd23f', jib: '#33e1ff', jib2: '#c77dff', mizzen: '#3dff8b', foresail: '#ff9f43' } as const)[r];
}

// ---- HUD ---------------------------------------------------------------------------
function metric(id: string, label: string, unit: string, hint: string) {
  const d = el('div', { class: 'metric', id: 'm-' + id, title: hint }, el('span', { class: 'ml' }, label), el('b', {}, '–'), el('span', { class: 'mu' }, unit), el('span', { class: 'md' }));
  hud.append(d);
}
metric('speed', 'Fahrt', 'kn', 'Bootsgeschwindigkeit im Gleichgewicht Vortrieb = Widerstand');
metric('vmg', 'VMG', 'kn', 'Fahrt in bzw. gegen die Windrichtung über Grund – mit Abdrift: Das Boot läuft um den Abdriftwinkel tiefer, als der Bug zeigt');
metric('heel', 'Krängung', '°', 'Gleichgewicht krängendes = aufrichtendes Moment');
metric('leeway', 'Abdrift', '°', 'Anstellwinkel des Kiels, um die Seitenkraft zu erzeugen');
metric('helm', 'Ruder', '°', 'Ruderlage, damit das Boot geradeaus läuft. Luv = das Boot will in den Wind (luvgierig), Lee = es will abfallen. 2–4° Luv sind gut, darüber bremst das Ruder.');
// Pinne als Bild: Heck von oben, Wind von Steuerbord (rechts = Luv); Ausschlag dreifach überhöht
const pinne = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
pinne.setAttribute('viewBox', '-16 -16 32 32');
pinne.setAttribute('class', 'pinne');
pinne.innerHTML = '<path d="M-11 14 Q-12 -2 -6 -14 M11 14 Q12 -2 6 -14" class="p-rumpf"/><line x1="-11" y1="14" x2="11" y2="14" class="p-rumpf"/><g class="p-arm"><line x1="0" y1="11" x2="0" y2="-9" class="p-pinne"/><line x1="0" y1="11" x2="0" y2="17" class="p-blatt"/></g><text x="15" y="-11" class="p-luv">Luv</text>';
document.getElementById('m-helm')!.append(pinne);
metric('aws', 'Schein. Wind', 'kn', 'Scheinbarer Wind in halber Masthöhe');
metric('awa', 'Schein. Winkel', '°', 'Scheinbarer Windwinkel in halber Masthöhe');
metric('drive', 'Vortrieb', 'N', 'Kraftkomponente in Fahrtrichtung (alle Segel)');
metric('side', 'Seitenkraft', 'N', 'Querkomponente – erzeugt Krängung und Abdrift');
metric('ld', 'L/D', '', 'Verhältnis Auftrieb zu Widerstand des Riggs');
for (const id of ['leeway', 'aws', 'awa', 'drive', 'side', 'ld']) document.getElementById('m-' + id)?.classList.add('pro-only');

function setMetric(id: string, v: number, digits = 1, delta?: number, betterHigh = true) {
  const m = document.getElementById('m-' + id);
  if (!m) return;
  (m.querySelector('b') as HTMLElement).textContent = Number.isFinite(v) ? v.toFixed(digits) : '–';
  const d = m.querySelector('.md') as HTMLElement;
  if (delta !== undefined && Math.abs(delta) >= Math.pow(10, -digits) / 2) {
    const good = betterHigh ? delta > 0 : delta < 0;
    d.textContent = `${delta > 0 ? '+' : ''}${delta.toFixed(digits)}`;
    d.className = 'md ' + (good ? 'up' : 'down');
  } else { d.textContent = ''; d.className = 'md'; }
}

function updateHud(r: VppLite) {
  const s = state.snapshot?.r;
  const tunnel = state.wind.mode === 'windkanal';
  app.classList.toggle('tunnel', tunnel);
  setMetric('speed', r.speed / KN, 2, s ? (r.speed - s.speed) / KN : undefined);
  setMetric('vmg', Math.abs(r.vmg) / KN, 2, s ? (Math.abs(r.vmg) - Math.abs(s.vmg)) / KN : undefined);
  setMetric('heel', r.heel, 1, s ? r.heel - s.heel : undefined, false);
  setMetric('leeway', r.res?.leeway ?? 0, 1, s && s.res && r.res ? r.res.leeway - s.res.leeway : undefined, false);
  setMetric('helm', r.res?.helm ?? 0, 1, s && s.res && r.res ? Math.abs(r.res.helm) - Math.abs(s.res.helm) : undefined, false);
  { const h = r.res?.helm ?? 0; const mu = document.querySelector('#m-helm .mu'); if (mu) mu.textContent = h > 0.5 ? '° Luv' : h < -0.5 ? '° Lee' : '°'; }
  {
    const h = r.res?.helm ?? 0;
    // Luvruder (luvgierig): Pinne nach Luv (rechts), Blatt nach Lee
    pinne.querySelector('.p-arm')!.setAttribute('transform', `rotate(${Math.max(-50, Math.min(50, 3 * h)).toFixed(1)} 0 11)`);
    pinne.dataset.stufe = Math.abs(h) <= 4 ? 'gut' : Math.abs(h) <= 6 ? 'mittel' : 'hoch';
  }
  setMetric('aws', r.aero.aws, 1);
  setMetric('awa', r.aero.awa, 0);
  setMetric('drive', r.aero.drive, 0, s ? r.aero.drive - s.aero.drive : undefined);
  setMetric('side', r.aero.side, 0, s ? r.aero.side - s.aero.side : undefined, false);
  setMetric('ld', r.aero.lift / Math.max(1, r.aero.drag), 2, s ? r.aero.lift / Math.max(1, r.aero.drag) - s.aero.lift / Math.max(1, s.aero.drag) : undefined);
}

// ---- Dock: Einsichten / Experimente / Polare / Kräfte ----------------------------------
const dockTabs = tabs([['insights', 'Was passiert gerade?'], ['lessons', 'Experimente'], ['aufgaben', 'Aufgaben'], ['polar', 'Polardiagramm'], ['forces', 'Kräfte & Stabilität'], ['about', 'Modell']], (id) => {
  if (id === dockTab && !dock.classList.contains('collapsed') && !compact) { dock.classList.add('collapsed'); dockToggle.textContent = '▴'; setTimeout(updateFocus, 350); }
  else showDock(id);
}, 'insights');
const insightBadge = el('span', { class: 'badge' });
dockTabs.root.querySelector('button[data-id="insights"]')?.append(insightBadge);
for (const id of ['polar', 'forces', 'about']) dockTabs.root.querySelector(`button[data-id="${id}"]`)?.classList.add('pro-only');
const PRO_DOCK = new Set(['polar', 'forces', 'about']);
const dockToggle = el('button', { type: 'button', class: 'dock-toggle', title: 'Ein-/ausklappen' }, '▾');
dockToggle.addEventListener('click', () => { dock.classList.toggle('collapsed'); dockToggle.textContent = dock.classList.contains('collapsed') ? '▴' : '▾'; setTimeout(updateFocus, 350); });
const dockBody = el('div', { class: 'dock-body' });
dock.append(el('div', { class: 'dock-head' }, dockTabs.root, dockToggle), dockBody);
const paneInsights = el('div', { class: 'dpane insights' });
const paneLessons = el('div', { class: 'dpane lessons' });
const panePolar = el('div', { class: 'dpane polar' });
const paneForces = el('div', { class: 'dpane forces' });
const paneAbout = el('div', { class: 'dpane about' });
const aufgaben = new AufgabenPanel({
  lade: (z, a) => {
    activeLesson = null;
    lessonList.querySelectorAll('.lesson').forEach((x) => x.classList.remove('on'));
    const url = new URL(location.href);
    url.searchParams.set('boot', z.boat.id);
    history.replaceState(null, '', url);
    state.boat = z.boat;
    state.wind = { ...state.wind, ...z.wind, maxHeel: state.wind.maxHeel };
    state.trims = z.trims;
    state.snapshot = null;
    syncAll();
    rebuildBoat();
    setView(a.lage.ansicht ?? 'perspektive');
    if (a.lage.farbe) setColorMode(a.lage.farbe);
    // bei einer Diagnose verriete das Segel der Aufgabe die Ursache
    if (a.diagnose) cockpit.select('main');
    else if (a.segel && rig.sails.some((x) => x.role === a.segel)) cockpit.select(a.segel);
    // auf dem Desktop gleich die Leinen zeigen; auf dem Smartphone bleibt die Aufgabe offen (Hinweis „unten auf Segel“)
    if (!compact) openCockpit();
    // eine noch laufende Optimierung gilt dem alten Boot und wird verworfen – Knopf wieder freigeben
    autoBtn.disabled = reglerZu;
    autoBtn.textContent = '✦ Perfekter Trimm';
    requestSolve();
  },
  zustand: () => ({ boat: state.boat, wind: state.wind, result: state.result }),
  // pool[0] rechnet „Perfekter Trimm“; der automatische Trimm (eilig) hat den letzten Worker für sich und wartet nicht
  // hinter den Bestwert-Läufen, die sich auf die Worker dazwischen verteilen
  optimiere: (boat, trims, wind, eilig) => new Promise((resolve) => {
    const target = eilig ? pool[POOL - 1] : pool[1 + (aufgabenWorker++ % Math.max(1, POOL - 2))];
    const id = ++msgId;
    send({ id, type: 'optimize', boat, trims, wind }, (m) => {
      if (m.type !== 'optimized') return;
      pending.delete(id);
      const id2 = ++msgId;
      send({ id: id2, type: 'solve', boat, trims: m.trims, wind, flow: null }, (m2) => {
        if (m2.type !== 'solved') return;
        pending.delete(id2);
        resolve({ trims: m.trims, result: m2.result });
      }, target);
    }, target);
  }),
  zeige: (reff, trims, twa) => {
    const rigNeu = (state.boat.rig.mainReef ?? 0) !== reff;
    state.boat.rig.mainReef = reff;
    if (twa !== undefined) state.wind.twa = twa;
    state.trims = JSON.parse(JSON.stringify(trims));
    syncAll();
    if (rigNeu) rebuildBoat();
    requestSolve();
  },
  verdecke: (zu, segel) => {
    if (zu === reglerZu) return;
    verdeckeRegler(zu);
    if (zu) return;
    if (segel) cockpit.select(segel);
    if (!compact) openCockpit();
  },
  reffe: (reff) => { state.boat.rig.mainReef = reff; syncRigUi(); rebuildBoat(); requestSolve(); },
  experiment: (id) => {
    const i = LESSONS.findIndex((l) => l.id === id);
    if (i < 0) return null;
    return { titel: LESSONS[i].title, starte: () => { showDock('lessons'); startLesson(LESSONS[i], lessonList.children[i] as HTMLElement); } };
  },
  oeffne: () => { if (compact) setSheet('aufgaben'); else showDock('aufgaben'); },
  kompakt: () => compact,
  zaehle: (art, detail, nurEinmal) => zaehle(art, detail, nurEinmal),
});
app.append(aufgaben.leiste);
let aufgabenWorker = 0;
const paneAufgaben = aufgaben.root;
dockBody.append(paneInsights, paneLessons, paneAufgaben, panePolar, paneForces, paneAbout);
let dockTab = 'insights';
function showDock(id: string) {
  dockTab = id;
  dockTabs.set(id);
  dock.classList.remove('collapsed');
  dockToggle.textContent = '▾';
  dock.classList.toggle('tall', id === 'polar' || id === 'lessons' || id === 'aufgaben');
  setTimeout(updateFocus, 350);
  for (const [p, n] of [[paneInsights, 'insights'], [paneLessons, 'lessons'], [paneAufgaben, 'aufgaben'], [panePolar, 'polar'], [paneForces, 'forces'], [paneAbout, 'about']] as const) p.hidden = n !== id;
  if (id === 'polar') { redrawPolar(); setTimeout(redrawPolar, 350); }
  if (id === 'forces' && state.result) updateForcesTab(state.result);
}
showDock('insights');
dock.classList.add('collapsed');
dockToggle.textContent = '▴';

function updateInsights(r: VppLite) {
  if (reglerZu) {
    // die Tipps nennen die Ursache beim Namen
    paneInsights.innerHTML = '<p class="muted">Die Tipps sind verdeckt, bis du die Ursache gefunden hast.</p>';
    insightBadge.textContent = tabBadge.textContent = '';
    return;
  }
  const ins = makeInsights(state.boat, state.wind, r);
  const icon = { warn: '⚠', tip: '➜', info: 'ℹ', good: '✓', model: '≈' } as const;
  paneInsights.innerHTML = ins.map((i) => `<div class="ins ${i.level}"><span class="ic">${icon[i.level]}</span><div><b>${i.title}</b><p>${i.text}</p></div></div>`).join('')
    || '<p class="muted">Keine Auffälligkeiten.</p>';
  const warn = ins.filter((i) => i.level === 'warn').length;
  const tip = ins.filter((i) => i.level === 'tip').length;
  insightBadge.textContent = warn + tip > 0 ? String(warn + tip) : '';
  insightBadge.className = 'badge' + (warn ? '' : ' tip');
  insightBadge.title = warn ? `${warn} Warnung(en), ${tip} Tipp(s)` : `${tip} Tipp(s)`;
  tabBadge.textContent = insightBadge.textContent;
  tabBadge.className = insightBadge.className;
}

// Experimente
let activeLesson: Lesson | null = null;
const lessonList = el('div', { class: 'lesson-list' });
const lessonDetail = el('div', { class: 'lesson-detail' });
paneLessons.append(lessonList, lessonDetail);
for (const l of LESSONS) {
  const b = el('button', { type: 'button', class: 'lesson' }, el('span', { class: 'tag' }, l.tag), el('b', {}, l.title));
  b.addEventListener('click', () => startLesson(l, b));
  lessonList.append(b);
}
lessonDetail.innerHTML = '<p class="muted">Wähle ein Experiment. Jedes stellt Boot, Wind und Trimm ein, erklärt worauf du achten sollst und kann Varianten automatisch vergleichen (jede Variante mit optimiertem Trimm).</p>';

const api: AppApi = {
  loadBoat: (id) => loadBoat(id, false),
  boat: () => state.boat,
  trims: () => state.trims,
  wind: () => state.wind,
  setWind: (p) => { Object.assign(state.wind, p); syncWindUi(); },
  setTrim: (role, p) => { Object.assign(state.trims[role], p); syncTrimUi(); },
  setRig: (p) => { Object.assign(state.boat.rig, p); syncRigUi(); rebuildBoat(); },
  setHull: (p) => { Object.assign(state.boat.hull, p); syncHullUi(); rebuildBoat(); },
  setView: (v) => setView(v),
  setColorMode: (m) => setColorMode(m),
  setFlow: (on, h) => { state.view.flow = on; flowToggle.set(on); state.view.field = on; fieldToggle.set(on); flowView.showField = on; if (h) { state.view.flowHeight = h; flowHeight.set(h); } },
  refresh: () => requestSolve(),
};

function startLesson(l: Lesson, btn: HTMLElement) {
  zaehle('lektion-start', l.id);
  if (aufgaben.aktiv) aufgaben.stop();
  activeLesson = l;
  lessonList.querySelectorAll('.lesson').forEach((x) => x.classList.toggle('on', x === btn));
  state.snapshot = null;
  l.setup(api);
  syncTrimUi();
  requestSolve();
  if (!l.keepTrim) runOptimize(true);
  lessonDetail.innerHTML = '';
  lessonDetail.append(
    el('h3', {}, l.title),
    el('p', {}, l.intro),
    el('ul', {}, ...l.watch.map((w) => el('li', {}, w))),
  );
  if (l.goal) lessonDetail.append(el('div', { class: 'goal', id: 'lesson-goal' }, l.goal.text));
  if (l.compare) {
    const btnC = el('button', { type: 'button', class: 'primary' }, `▶ Vergleich rechnen: ${l.compare.title}`);
    const out = el('div', { class: 'compare-out' });
    btnC.addEventListener('click', () => runCompare(l, btnC, out));
    lessonDetail.append(btnC, out);
  }
}

function checkLessonGoal(r: VppLite) {
  const g = document.getElementById('lesson-goal');
  if (!g || !activeLesson?.goal) return;
  const ok = activeLesson.goal.check(r);
  g.classList.toggle('ok', ok);
  if (ok) zaehle('lektion-geschafft', activeLesson.id, true);
  g.textContent = (ok ? '✓ Geschafft! ' : '') + activeLesson.goal.text;
}

function variantFor(v: LessonVariant, tunnel: boolean): Variant {
  const base = v.boat ? cloneBoat(BOATS.find((b) => b.id === v.boat)!) : cloneBoat(state.boat);
  if (v.rig) Object.assign(base.rig, v.rig);
  if (v.hull) Object.assign(base.hull, v.hull);
  const trims: Trims = JSON.parse(JSON.stringify(state.trims));
  if (v.trims) for (const k of Object.keys(v.trims) as SailRole[]) Object.assign(trims[k], v.trims[k]);
  const wind: WindState = { ...state.wind, ...(v.wind ?? {}) };
  if (tunnel) wind.mode = 'windkanal';
  return { label: v.label, boat: base, trims, wind, optimize: v.optimize ?? true };
}

function runCompare(l: Lesson, btn: HTMLButtonElement, out: HTMLElement) {
  if (!l.compare) return;
  btn.disabled = true;
  out.innerHTML = '<div class="spinner"></div><p class="muted">Rechne Varianten mit optimiertem Trimm …</p>';
  const variants = l.compare.variants.map((v) => variantFor(v, !!l.compare!.tunnel));
  compareParallel(variants, (results) => {
    btn.disabled = false;
    renderCompare(out, results, variants, !!l.compare!.tunnel, l.compare!.conclusion);
  }, (n) => {
    const p = out.querySelector('p');
    if (p) p.textContent = `Rechne Varianten mit optimiertem Trimm … ${n}/${variants.length}`;
  });
}

function renderCompare(out: HTMLElement, res: VariantResult[], variants: Variant[], tunnel: boolean, conclusion: string) {
  const rows: [string, (r: VppLite) => number, number, boolean][] = tunnel
    ? [
      ['Vortrieb (N)', (r) => r.aero.drive, 0, true],
      ['Seitenkraft (N)', (r) => r.aero.side, 0, false],
      ['Auftrieb (N)', (r) => r.aero.lift, 0, true],
      ['L/D', (r) => r.aero.lift / Math.max(1, r.aero.drag), 2, true],
    ]
    : [
      ['Fahrt (kn)', (r) => r.speed / KN, 2, true],
      ['VMG (kn)', (r) => Math.abs(r.vmg) / KN, 2, true],
      ['Krängung (°)', (r) => r.heel, 1, false],
      ['Abdrift (°)', (r) => r.res?.leeway ?? 0, 1, false],
      ['Ruder (°)', (r) => r.res?.helm ?? 0, 1, false],
      ['Vortrieb (N)', (r) => r.aero.drive, 0, true],
      ['Seitenkraft (N)', (r) => r.aero.side, 0, false],
    ];
  const sailNames = [...new Set(res.flatMap((x) => x.result.aero.sails.map((s) => s.geom.label)))];
  let html = '<table class="cmp"><thead><tr><th></th>' + res.map((r) => `<th>${r.label}</th>`).join('') + '</tr></thead><tbody>';
  for (const [name, f, d, high] of rows) {
    const vals = res.map((r) => f(r.result));
    const best = high ? Math.max(...vals) : Math.min(...vals.map(Math.abs));
    html += `<tr><td>${name}</td>` + vals.map((v) => `<td class="${(high ? v === best : Math.abs(v) === best) ? 'best' : ''}">${v.toFixed(d)}</td>`).join('') + '</tr>';
  }
  for (const sn of sailNames) {
    html += `<tr class="sub"><td>${tunnel ? 'CL' : 'Vortrieb'} ${sn}</td>` + res.map((r) => {
      const s = r.result.aero.sails.find((x) => x.geom.label === sn);
      if (!s) return '<td>–</td>';
      if (tunnel) {
        const q = 0.5 * 1.225 * (variants[0].wind.aws * KN) ** 2;
        return `<td>${(s.lift / (q * s.area)).toFixed(2)}</td>`;
      }
      return `<td>${Math.round(s.drive)} N</td>`;
    }).join('') + '</tr>';
  }
  html += '</tbody></table>';
  out.innerHTML = html + `<p class="conclusion">${conclusion}</p>`;
  const row = el('div', { class: 'btnrow' });
  res.forEach((r, i) => {
    const b = el('button', { type: 'button', class: 'ghost' }, `„${r.label}“ laden`);
    b.addEventListener('click', () => {
      if (reglerZu) aufgaben.stop();
      state.boat = cloneBoat(variants[i].boat);
      state.trims = JSON.parse(JSON.stringify(r.trims));
      state.wind = { ...variants[i].wind };
      syncAll();
      rebuildBoat();
      requestSolve();
    });
    row.append(b);
  });
  out.append(row);
}

// Polare
const polarCanvas = el('canvas', { class: 'polar-canvas' });
const polarBtn = el('button', { type: 'button', class: 'primary' }, '▶ Polare berechnen');
const polarRefBtn = el('button', { type: 'button', class: 'ghost' }, 'Als Referenz (gestrichelt)');
const polarInfo = el('div', { class: 'polar-info' });
panePolar.append(polarCanvas, el('div', { class: 'polar-side' }, el('p', {}, 'Geschwindigkeit über wahrem Windwinkel für 6–20 kn Wind, jeweils mit optimiertem Schot- und Twist-Trimm. Punkte: beste VMG am und vor dem Wind. Weißer Punkt: aktueller Zustand.'), el('div', { class: 'btnrow' }, polarBtn, polarRefBtn), polarInfo));
let polarRunning = 0;
polarBtn.addEventListener('click', () => {
  const id = ++msgId;
  polarRunning = id;
  state.polar = [];
  state.polarKey = JSON.stringify([state.boat, state.wind.crew]);
  const twa = [32, 38, 45, 52, 60, 70, 80, 90, 105, 120, 135, 150, 165, 180];
  const tws = [6, 10, 15, 20];
  polarBtn.disabled = true;
  let finished = 0;
  let count = 0;
  const total = tws.length * twa.length;
  tws.forEach((w, i) => {
    const pid = i === 0 ? id : ++msgId;
    send({ id: pid, type: 'polar', boat: state.boat, trims: state.trims, crew: state.wind.crew, tws: [w], twa }, (m) => {
      if (id !== polarRunning) return;
      if (m.type === 'polarPoint') {
        state.polar.push(m.point);
        count++;
        polarInfo.textContent = `${count} / ${total} Punkte`;
        redrawPolar();
      } else if (m.type === 'polarDone') {
        pending.delete(pid);
        if (++finished === tws.length) {
          polarBtn.disabled = false;
          polarInfo.innerHTML = polarSummary();
        }
      }
    }, pool[i % POOL]);
  });
});
polarRefBtn.addEventListener('click', () => { state.polarRef = state.polar.slice(); redrawPolar(); });
function invalidatePolar() {
  if (state.polar.length && state.polarKey !== JSON.stringify([state.boat, state.wind.crew])) {
    polarInfo.innerHTML = '<span class="muted">Boot/Rigg geändert – Polare neu berechnen.</span>';
  }
}
function polarSummary(): string {
  const out: string[] = [];
  for (const tws of [...new Set(state.polar.map((p) => p.tws))].sort((a, b) => a - b)) {
    const ps = state.polar.filter((p) => p.tws === tws);
    const up = ps.reduce((a, b) => (b.speed * Math.cos((b.twa * Math.PI) / 180) > a.speed * Math.cos((a.twa * Math.PI) / 180) ? b : a));
    const dn = ps.reduce((a, b) => (b.speed * Math.cos((b.twa * Math.PI) / 180) < a.speed * Math.cos((a.twa * Math.PI) / 180) ? b : a));
    const mx = ps.reduce((a, b) => (b.speed > a.speed ? b : a));
    out.push(`<div class="kv"><span>${tws} kn</span><b>am Wind ${up.twa}° / ${up.speed.toFixed(1)} kn · max ${mx.speed.toFixed(1)} kn bei ${mx.twa}° · vorm Wind ${dn.twa}°</b></div>`);
  }
  return out.join('');
}
function redrawPolar() {
  if (dockTab !== 'polar') return;
  const r = state.result;
  drawPolar(polarCanvas, state.polar, r && state.wind.mode === 'segeln' ? { twa: state.wind.twa, speed: r.speed / KN } : null, state.polarRef ?? undefined);
}
function updatePolarMarker() { redrawPolar(); }

// Kräfte & Stabilität
const stabCanvas = el('canvas', { class: 'stab-canvas' });
const forceBars = el('div', { class: 'force-bars' });
const resBars = el('div', { class: 'force-bars' });
paneForces.append(
  el('div', { class: 'fcol' }, el('h4', {}, 'Segelkräfte'), forceBars),
  el('div', { class: 'fcol' }, el('h4', {}, 'Widerstand des Rumpfes'), resBars),
  el('div', { class: 'fcol' }, el('h4', {}, 'Stabilität: Moment über Krängung'), stabCanvas),
);
function updateForcesTab(r: VppLite) {
  if (dockTab !== 'forces') return;
  const rows = r.aero.sails.flatMap((s) => [
    { label: `${s.geom.label} – Vortrieb`, value: s.drive, color: '#3dff8b' },
    { label: `${s.geom.label} – Seitenkraft`, value: s.side, color: '#ff4d6d' },
  ]);
  rows.push({ label: 'Masten, Drähte, Rumpf (Luftwiderstand)', value: -r.aero.parasiticDrag / Math.max(0.1, r.aero.aws * KN), color: '#ff9f43' });
  forceBars.innerHTML = bars(rows);
  if (r.res) {
    resBars.innerHTML = bars([
      { label: 'Reibung', value: r.res.rf, color: '#4dc3ff' },
      { label: 'Wellen (Rest)', value: r.res.rr, color: '#33e1ff' },
      { label: 'Induziert (Kiel)', value: r.res.ri, color: '#c77dff' },
      { label: 'Krängung', value: r.res.rh, color: '#ff9f43' },
      { label: 'Ruder', value: r.res.rRudder, color: '#ff4d6d' },
      ...(r.res.rProp > 0 ? [{ label: 'Propeller (Modell)', value: r.res.rProp, color: '#c8d6e5' }] : []),
      { label: 'Gesamt', value: r.res.total, color: '#ffffff' },
    ]) + `<p class="muted">Froude-Zahl ${r.res.fn.toFixed(2)} · Rumpfgeschwindigkeit ${(r.hydro.hullSpeed / KN).toFixed(1)} kn</p>`;
  } else resBars.innerHTML = '<p class="muted">Im Windkanal steht das Boot still.</p>';
  const b = state.boat;
  const hm = r.hydro;
  drawStability(stabCanvas, (d) => rightingMoment(b, hm, d, state.wind.crew), r.heel, r.heelMomentTotal);
}

paneAbout.innerHTML = `
  <div class="about-grid">
  <div><h4>Berechnet</h4><ul>
  <li><b>Segel: Wirbelgitter-Verfahren (VLM)</b> – alle Segel gemeinsam, mit gegenseitiger Beeinflussung, Windgradient (Potenzgesetz), Krängung und Spiegelung an der Wasseroberfläche. Liefert Druckverteilung, Auftrieb, induzierten Widerstand und das Strömungsfeld (Stromlinien, Randwirbel).</li>
  <li><b>Gleichgewicht (VPP)</b>: Fahrt aus Vortrieb = Widerstand, Krängung aus krängendem = aufrichtendem Moment, Abdrift aus Kiel-Querkraft, Ruderlage aus dem Giermoment. VMG über Grund, also mit Abdrift.</li>
  <li><b>Rumpf</b>: Reibung nach ITTC-57, Restwiderstand über Froude-Zahl/Schlankheit, induzierter Kielwiderstand, Stabilität aus Wasserlinienfläche und Gewichtsschwerpunkt.</li></ul></div>
  <div><h4>Modell (abgeschätzt)</h4><ul>
  <li><b>Strömungsablösung</b> und <b>Killen</b>: aus effektivem Anstellwinkel am Vorliek und maximalem Auftriebsbeiwert je Profiltiefe. Bestimmt Telltales, die Farbe „Strömung“ und die orangen Verwirbelungs-Partikel – diese sind <b>nicht</b> berechnet.</li>
  <li><b>Raumschots / vor dem Wind</b>: Segel arbeiten mit abgelöster Strömung, die Kraft wird über einen Normalkraftbeiwert abgeschätzt – deutlich ungenauer als am Wind.</li>
  <li><b>Tuch</b>: Reck (Profiltiefe wächst mit dem Winddruck), Porosität und Rauigkeit als Kennwerte.</li>
  <li><b>Wechselwirkung dicht beieinander stehender Segel</b> (Spalt Genua–Groß, Doppelfock am selben Vorstag): Wirbelkerne werden aufgeweitet und Fremdgeschwindigkeiten begrenzt, damit das Gleichungssystem nicht singulär wird. Ein höherer Maximalauftrieb im beschleunigten Spaltstrom („Dumping-Effekt“) ist als Faustformel eingerechnet.</li>
  <li><b>Perfekter Trimm</b>: Mustersuche über Schot, Twist, Profiltiefe und Bauchlage mit Krängungsgrenze (einstellbar, Standard 25°) – wie in Rennwert-VPPs wird oberhalb depowert.</li>
  <li><b>Trimm am Boot</b>: Jede Leine wirkt über Faustregeln auf Schotwinkel, Twist, Profiltiefe und Bauchlage (z. B. Holepunkt achtern = mehr Twist, unten flacher). Das Achterstag biegt den Mast nach vorn (Fraktionalrigg stark, Topprigg schwächer, Holzmast kaum), macht das Groß flacher, öffnet das Achterliek und strafft das Vorstag.</li>
  <li><b>Propeller</b>: Widerstand unter Segeln über eine Widerstandsfläche je Bauart, abgestimmt auf veröffentlichte Schleppversuche (bei 6 kn und ≈ 38 cm: fest 3-flügelig ≈ 220 N, fest 2-flügelig ≈ 130 N, Drehflügel ≈ 25 N, Falt ≈ 15 N); Durchmesser aus der Wasserlinie geschätzt, im Langkiel-Ausschnitt teilweise abgeschirmt. Standard „ohne“ (idealisiert).</li>
  <li><b>Rumpf unter Krängung</b>: Kiel und Ruder verlieren an Wirkung, der asymmetrische Rumpf treibt mehr ab (breite, flache Rümpfe am meisten) und dreht nach Luv – nach Messungen der Delfter Serie (Keuning &amp; Verwerft 2009). Daher steigt die Ruderlage mit der Krängung.</li>
  <li><b>Aufgaben</b>: Grenzen für Krängung (je Bootstyp) und Ruder (6°) sind Faustregeln fürs Fahrtensegeln; der „beste Trimm“ zum Vergleich ist die Optimierung innerhalb dieser Grenzen.</li>
  <li><b>Rumpfform</b> wird aus Hauptmaßen erzeugt; Bootsdaten teils Richtwerte (siehe Datenblatt).</li></ul></div>
  <div><h4>Validierung</h4><ul>
  <li>Rechteckflügel AR 5, α = 5°: CL ≈ 0,40 (Theorie ≈ 0,37–0,39), induzierter Widerstand passend zu CL²/(π·AR).</li>
  <li>Plausibilitätscheck gegen typische Leistungsdaten von Fahrtenyachten.</li></ul></div>
  </div>`;

// ---- Kompass & Legende ---------------------------------------------------------------
function updateCompass(r: VppLite) {
  compass.twa = state.wind.twa;
  compass.awa = r.aero.awa;
  const loa = state.boat.hull.loa;
  compass.sails = rig.sails.map((s) => ({
    sheet: s.trim.sheet,
    len: (s.footChord * (1 - s.furl)) / loa,
    x: s.luffBottom[0] / loa,
    color: roleColor(s.role),
  }));
  compass.draw();
}

function updateLegend() {
  const m = state.view.colorMode;
  let html = '';
  if (m === 'druck') html += `<div class="lg"><span>Druckdifferenz ΔCp</span><i class="grad pressure"></i><div class="lgs"><em>gering</em><em>hoch</em></div></div>`;
  if (m === 'stroemung') html += `<div class="lg"><span>Strömungszustand <u title="Modell: aus Anstellwinkel abgeschätzt">(Modell)</u></span><div class="sw"><i style="background:#38e0a8"></i>anliegend <i style="background:#ff5a36"></i>abgelöst <i style="background:#5b7cff"></i>killt</div></div>`;
  if (state.view.flow || state.view.field) html += `<div class="lg"><span>Luft: langsamer (Druck) ↔ schneller (Sog)</span><i class="grad speed"></i><div class="lgs"><em>0,6×</em><em>1×</em><em>1,5×</em></div></div>`;
  if (state.view.wake) html += `<div class="lg"><span><i class="dotc" style="background:#ff7a2f"></i> Verwirbelung hinter abgelösten Bereichen <u>(Modell)</u></span></div>`;
  html += `<div class="lg"><span><i class="dotc" style="background:#ff2d2d"></i> Telltale Backbord <i class="dotc" style="background:#22e06b"></i> Steuerbord</span></div>`;
  legend.innerHTML = `<div class="lg-head">${ui.legend ? '▾' : '▸'} Farben & Symbole</div>` + html;
  simpleLegend.innerHTML = html;
}

// ---------------------------------------------------------------------------------
// Laden & Start
// ---------------------------------------------------------------------------------
function syncAll() {
  syncRigUi();
  syncHullUi();
  syncWindUi();
  trimRoles = '';
  rig = buildRig(state.boat, state.trims);
  ensureTrimPanel();
  syncTrimUi();
}

/** Starttrimm: erprobter Trimm des Presets (wenn der Wind passt), sonst Schätzung aus dem Wind. */
function startTrims(b: BoatPreset, wind: WindState): Trims {
  const base: Trims = JSON.parse(JSON.stringify(DEFAULT_TRIMS));
  if (b.rig.secondJib === 'passat') base.jib2.sheet = -70;
  const t = heuristicTrims(b, base, wind);
  const near = wind.mode === 'segeln' && Math.abs(wind.twa - 50) <= 15 && Math.abs(wind.tws - 12) <= 6;
  if (b.startTrims && near) for (const [role, tr] of Object.entries(b.startTrims)) Object.assign(t[role as SailRole], tr);
  return t;
}

function loadBoat(id: string, solve = true) {
  const b = findBoat(id);
  if (!b) return;
  // anderes Boot gewählt: Die Diagnose ist damit beendet
  if (reglerZu) aufgaben.stop();
  const url = new URL(location.href);
  url.searchParams.set('boot', b.id);
  history.replaceState(null, '', url);
  state.boat = cloneBoat(b);
  state.snapshot = null;
  state.trims = startTrims(state.boat, state.wind);
  syncAll();
  rebuildBoat();
  setView('perspektive');
  if (solve) { requestSolve(); runOptimize(true); }
}

window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'SELECT') return;
  const k = e.key;
  const map: Record<string, ViewName> = { '1': 'perspektive', '2': 'seite', '3': 'lee', '4': 'vorn', '5': 'achtern', '6': 'oben', '7': 'unterwasser' };
  if (map[k]) setView(map[k]);
  if (k === 'Tab' && aufgaben.diagnose && (e.target as HTMLElement).closest('.aufgaben, .auf-leiste')) return;
  if (!e.metaKey && !e.ctrlKey && !e.altKey && cockpit.handleKey(e)) e.preventDefault();
});

// ---- Trimm-Cockpit am Boot ------------------------------------------------------------
const cockpit = new Cockpit({
  sails: () => rig.sails.filter((s) => !s.topp),
  trims: () => state.trims,
  boat: () => state.boat,
  wind: () => state.wind,
  color: (r) => roleColor(r),
  selected: (r) => rigView.setSelected(r),
  changed: (kind, label, detail) => {
    if (kind === 'trim') syncTrimUi();
    if (kind === 'wind') { syncWindUi(); if (state.result) updateCompass(state.result); }
    if (kind === 'rig') rig = buildRig(state.boat, state.trims);
    feedback = { label, detail, before: feedback?.before ?? state.result };
    toast(label, detail, '<span class="muted">rechnet …</span>');
    requestSolve();
  },
});
app.append(cockpit.root);
cockpit.setCollapsed(true);

// Rückmeldung nach jeder Leine: was passiert ist und was es gebracht hat
let feedback: { label: string; detail: string; before: VppLite | null } | null = null;
const toastEl = el('div', { class: 'trim-toast' });
app.append(toastEl);
let toastTimer = 0;
function toast(label: string, detail: string, result: string) {
  toastEl.innerHTML = `<b>${label}</b><p>${detail}</p><div class="tr">${result}</div>`;
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('on'), 6500);
}
function showFeedback(r: VppLite) {
  if (!feedback || solveDirty) return;
  const b = feedback.before;
  const f = feedback;
  feedback = null;
  if (!b) return;
  const fmt = (v: number, d: number, unit: string, goodUp: boolean | null) => {
    const zero = Math.abs(v) < 0.5 * Math.pow(10, -d);
    const s = (zero ? '±' : v > 0 ? '+' : '−') + Math.abs(zero ? 0 : v).toFixed(d) + ' ' + unit;
    const cls = goodUp === null || zero ? '' : (v > 0) === goodUp ? 'up' : 'down';
    return `<span class="${cls}">${s}</span>`;
  };
  const parts: string[] = [];
  if (state.wind.mode === 'segeln') {
    parts.push(`Fahrt ${fmt((r.speed - b.speed) / KN, 2, 'kn', true)}`);
    parts.push(`VMG ${fmt((r.vmg - b.vmg) / KN, 2, 'kn', true)}`);
    parts.push(`Krängung ${fmt(r.heel - b.heel, 1, '°', false)}`);
    if (r.res && b.res) parts.push(`Ruder ${fmt(r.res.helm - b.res.helm, 1, '°', null)}`);
  } else {
    parts.push(`Vortrieb ${fmt(r.aero.drive - b.aero.drive, 0, 'N', true)}`);
    parts.push(`Seitenkraft ${fmt(r.aero.side - b.aero.side, 0, 'N', false)}`);
  }
  const sr = r.aero.sails.find((s) => s.geom.role === cockpit.selectedRole);
  let tt = '';
  if (sr) {
    const n = Math.max(1, sr.strips.length);
    const lee = sr.strips.filter((x) => x.telltale === 'lee').length / n;
    const luv = sr.strips.filter((x) => x.telltale === 'luv' || x.telltale === 'killt').length / n;
    tt = lee > 0.3 ? `${sr.geom.label}: Lee-Fäden reißen ab – zu dicht.` : luv > 0.3 ? `${sr.geom.label}: Luv-Fäden steigen – zu offen.` : `${sr.geom.label}: Fäden strömen sauber.`;
  }
  toast(f.label, f.detail, parts.join(' · ') + (tt ? `<div class="tt-line">${tt}</div>` : ''));
}

// Segel im 3D-Bild anklicken = fürs Cockpit auswählen
{
  const canvas = stage.renderer.domElement;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pickAt = (e: PointerEvent) => {
    const rc = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1);
    ray.setFromCamera(ndc, stage.camera);
    return rigView.pick(ray);
  };
  let down: [number, number] | null = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5;
    down = null;
    if (moved) return;
    const role = pickAt(e);
    if (role) { cockpit.select(role); openCockpit(); }
  });
  let hoverT = 0;
  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons || performance.now() - hoverT < 60) return;
    hoverT = performance.now();
    canvas.style.cursor = pickAt(e) ? 'pointer' : '';
  });
}

// ---- Kino-Modus: Panels weg, Kamera kreist langsam ----------------------------------
let cinema = false;
function setCinema(on: boolean) {
  if (on && !cinema) zaehle('modus', 'kino');
  cinema = on;
  document.body.classList.toggle('cinema', on);
  stage.controls.autoRotate = on;
  stage.controls.autoRotateSpeed = 0.55;
  cinemaBtn.classList.toggle('on', on);
  if (on && compact) setSheet(null);
  leftBtn.classList.toggle('on', ui.left && !on);
  rightBtn.classList.toggle('on', ui.right && !on);
  displayBtn.classList.toggle('on', ui.display && !on);
  setTimeout(updateFocus, 30);
}
const cinemaBtn = el('button', { type: 'button', class: 'tb-toggle cinema-btn', title: 'Kino-Modus (K) – Panels ausblenden, Kamera kreist' }, '🎬', el('span', { class: 'cinema-lbl' }, ' Kino'));
cinemaBtn.addEventListener('click', () => setCinema(!cinema));
topbar.append(cinemaBtn);
topbar.append(feedbackKnopf({ app: 'Segelplan', angaben: () => ({ Boot: state.boat.name, Lektion: activeLesson?.title, Aufgabe: aufgaben.titel }) }));
topbar.append(el('a', { class: 'tb-toggle applink', href: LINKS.hilfeSegelplan, target: '_blank', rel: 'noopener', title: 'Tastaturbelegung (neuer Tab)' }, '?'));
topbar.append(siteNav('segelplan', () => state.boat.id));
window.addEventListener('keydown', (e) => {
  const tg = (e.target as HTMLElement).tagName;
  if (tg === 'INPUT' || tg === 'SELECT') return;
  if (e.key === 'k' || e.key === 'K') setCinema(!cinema);
  if (e.key === 'Escape' && cinema) setCinema(false);
});
stage.renderer.domElement.addEventListener('pointerdown', () => { if (cinema) stage.controls.autoRotate = false; });

function updateFocus() {
  if (compact) {
    // Smartphone: 3D-Bild zwischen Instrumenten und Sheet (hochkant) bzw. links vom Sheet (quer)
    const vr = viewport.getBoundingClientRect();
    const hr = hud.getBoundingClientRect();
    const top = Math.max(topbar.getBoundingClientRect().bottom, hr.height > 0 ? hr.bottom : 0) + 4;
    let bottom = tabbar.getBoundingClientRect().top;
    let rightEdge = vr.right;
    const open = sheet && !cinema ? sheetEls[sheet] : null;
    if (open) {
      const r = open.getBoundingClientRect();
      if (r.height > 0) { if (sideSheet) rightEdge = r.left; else bottom = r.top; }
    }
    stage.setFocus({ x: 0, y: top - vr.top, w: rightEdge - vr.left, h: Math.max(80, bottom - top) });
    return;
  }
  if (cinema) {
    const vr = viewport.getBoundingClientRect();
    const bottom = hud.getBoundingClientRect().top;
    const ck = cockpit.root.getBoundingClientRect();
    stage.setFocus({ x: 0, y: 70, w: ck.width > 0 ? ck.left - 8 : vr.width, h: Math.max(100, bottom - vr.top - 70) });
    return;
  }
  const vr = viewport.getBoundingClientRect();
  const l = left.getBoundingClientRect(), rr = right.getBoundingClientRect();
  const top = (ui.display ? displayBar.getBoundingClientRect().bottom : topbar.getBoundingClientRect().bottom) + 4;
  const bottom = hud.getBoundingClientRect().top;
  const ck = cockpit.root.getBoundingClientRect();
  const leftEdge = ui.left ? l.right : vr.left;
  const panelRight = ui.right ? rr.left : vr.right;
  // Ein eingeklapptes Cockpit ist nur eine Kopfzeile – dann darf das Boot darunter weiterlaufen
  const ckOpen = ck.width > 0 && !cockpit.root.classList.contains('collapsed');
  const rightEdge = ckOpen ? Math.min(panelRight, ck.left - 8) : panelRight;
  stage.setFocus({ x: leftEdge - vr.left, y: top - vr.top, w: rightEdge - leftEdge, h: Math.max(100, bottom - top) });
}
window.addEventListener('resize', updateFocus);
dock.addEventListener('transitionend', updateFocus);

// ---- Kompaktes Layout (Smartphone, Tablet hochkant) ---------------------------------
// Ein Panel zur Zeit als Sheet (unten bzw. im Querformat rechts), umgeschaltet über die Tab-Leiste.
type SheetId = 'segel' | 'wind' | 'boot' | 'ansicht' | 'aufgaben' | 'analyse';
const sheetEls: Record<SheetId, HTMLElement> = { segel: cockpit.root, wind: right, boot: left, ansicht: displayBar, aufgaben: dock, analyse: dock };
let compact = false;
let sideSheet = false;
let sheet: SheetId | null = 'segel';
const tabbar = document.getElementById('tabbar')!;
const tabBadge = el('span', { class: 'badge' });
const tabBtns = new Map<SheetId, HTMLButtonElement>();
for (const [id, icon, label, cls] of [
  ['segel', '⛵', 'Segel', ''],
  ['wind', '🧭', 'Wind', ''],
  ['boot', '⚙', 'Boot', ''],
  ['ansicht', '◐', 'Ansicht', 'pro-only'],
  ['aufgaben', '🎯', 'Aufgaben', ''],
  ['analyse', '💡', 'Tipps', ''],
] as [SheetId, string, string, string][]) {
  const b = el('button', { type: 'button', class: cls }, el('i', {}, icon), el('span', {}, label));
  if (id === 'analyse') b.append(tabBadge);
  b.addEventListener('click', () => {
    if (cinema) setCinema(false);
    setSheet(sheet === id ? null : id);
  });
  tabBtns.set(id, b);
  tabbar.append(b);
}
function setSheet(id: SheetId | null) {
  sheet = id;
  // mehrere Blätter teilen sich ein Element (Aufgaben und Tipps liegen beide im Dock)
  for (const e of new Set(Object.values(sheetEls))) e.classList.toggle('sheet-open', id !== null && sheetEls[id] === e);
  for (const [k, b] of tabBtns) b.classList.toggle('on', k === id);
  if (id === 'segel') cockpit.setCollapsed(false);
  if (id === 'aufgaben') showDock('aufgaben');
  if (id === 'analyse') showDock(dockTab === 'aufgaben' ? 'insights' : dockTab);
  if (id === 'wind' && state.result) updateCompass(state.result);
  setTimeout(updateFocus, 30);
}
cockpit.canFold = () => !compact;
function applyLayout() {
  const w = window.innerWidth, h = window.innerHeight;
  const c = w < 900 || h < 560;
  const side = c && w > h * 1.25;
  if (c === compact && side === sideSheet) return;
  compact = c;
  sideSheet = side;
  document.body.classList.toggle('compact', c);
  document.body.classList.toggle('side-sheet', side);
  if (c) setSheet(sheet);
  else if (!ui.pro) cockpit.setCollapsed(false);
  setTimeout(updateFocus, 30);
}
window.addEventListener('resize', applyLayout);

/** Trimm-Cockpit zeigen: auf dem Smartphone als Sheet, sonst ausgeklappt. */
function openCockpit() {
  if (cinema) setCinema(false);
  if (compact) setSheet('segel');
  else cockpit.setCollapsed(false);
}

// ---- Einsteiger / Pro ----------------------------------------------------------------
function applyLevel() {
  const simple = !ui.pro;
  document.body.classList.toggle('simple', simple);
  tabBtns.get('wind')!.querySelector('span')!.textContent = simple ? 'Wind' : 'Trimm';
  tabBtns.get('analyse')!.querySelector('span')!.textContent = simple ? 'Tipps' : 'Analyse';
  if (simple) {
    leftTabs.set('boot');
    showLeft('boot');
    if (PRO_DOCK.has(dockTab)) {
      const collapsed = dock.classList.contains('collapsed');
      showDock('insights');
      if (collapsed) { dock.classList.add('collapsed'); dockToggle.textContent = '▴'; }
    }
    if (sheet === 'ansicht') setSheet('segel');
    if (!compact) cockpit.setCollapsed(false);
  }
  setTimeout(updateFocus, 380);
}
setTimeout(updateFocus, 0);

applyUi();
applyLayout();
applyLevel();
state.trims = startTrims(state.boat, state.wind);
syncAll();
rebuildBoat();
updateLegend();
setTimeout(() => setView('perspektive'), 50);
requestSolve();
runOptimize(true);
// Startbildschirm-Hinweis
const intro = document.getElementById('intro');
intro?.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
  intro.classList.add('leaving');
  setTimeout(() => intro.remove(), 450);
  if (b.dataset.go === 'kino') setCinema(true);
}));

// Debug-Zugriff
(window as unknown as Record<string, unknown>).segelplan = { state, requestSolve, fmtN };
