import '../style.css';
import './hafen.css';
import * as THREE from 'three';
import { BOATS, cloneBoat, findBoat } from '../model/boats';
import type { BoatPreset } from '../model/types';
import { buildManeuverParams, KN, RUDDER_MAX, step, type Contact, type Environment, type Forces, type ManeuverParams, type ManeuverState } from '../physics/maneuver';
import { propDiameter } from '../physics/hydro';
import { createStage } from '../view/scene';
import { buildMooredBoat, HarborView, placeBoat, Track } from '../view/harborView';
import { disposeGroup } from '../view/rigView';
import { el, section, segmented, select, slider, toggle } from '../ui/controls';
import { buildHarbor, ENTRANCE_Y, QUAY_Y, type Harbor, type LineId, type TaskId } from './harbor';
import { LINE_DEFS, linesDone, Mooring } from './crew';
import { MooringView } from '../view/mooringView';
import { loadStored, trialsPanel } from './trialsPanel';
import { shelterFactor } from '../physics/shelter';
import { buildHelm, steeringOf, type Steering } from '../view/helmView';
import { PLANS } from './plans';
import { buildPlanHarbor } from './planHarbor';
import { PILOTS } from './pilots';
import { HARBOR_LESSONS, type HarborLesson, type LessonApi } from './lessons';

// Hafen: An- und Ablegen. Physik in festen Zeitschritten (1/120 s) im Hauptthread – das Modell ist klein.

const DT = 1 / 120;
const deg = (r: number) => (r * 180) / Math.PI;
const rad = (d: number) => (d * Math.PI) / 180;
const fmt = (v: number, d = 1) => v.toFixed(d).replace('.', ',');

type CamMode = 'oben' | 'achtern' | 'frei';

const params = new URLSearchParams(location.search);
const st = {
  boat: cloneBoat(findBoat(params.get('boot')) ?? BOATS[0]),
  task: ((params.get('aufgabe') as TaskId) || 'laengsseits') as TaskId,
  /** 'uebung' oder die id eines echten Hafenplans */
  harbor: PLANS.some((p) => p.id === params.get('hafen')) ? params.get('hafen')! : 'uebung',
  windKn: 8,
  windFromDeg: 270,   // nautisch: aus West
  gust: 0.2,
  currentKn: 0,
  currentToDeg: 90,
  cam: 'achtern' as CamMode,
  showForces: true,
  paused: false,
  crew: 2,
  steering: 'rad' as Steering,
};
st.steering = steeringOf(st.boat);

/** gespeicherten Abgleich aus der Probefahrt übernehmen */
function applyStoredTrim(b: BoatPreset) { b.hull.manoeuvre = loadStored(b.id).trim; }
applyStoredTrim(st.boat);
let mp: ManeuverParams = buildManeuverParams(st.boat);
function makeHarbor(): Harbor {
  const plan = PLANS.find((p) => p.id === st.harbor);
  return plan ? buildPlanHarbor(st.boat, plan) : buildHarbor(st.boat);
}
let harbor: Harbor = makeHarbor();
if (!harbor.available.includes(st.task)) st.task = harbor.available[0];
let sim: ManeuverState = { ...harbor.tasks[st.task].start };
let mooring = new Mooring(mp, harbor, st.crew);
let crewWarned = false;
const input = { throttle: 0, rudder: 0 };
let lastForces: Forces | null = null;
let simTime = 0;
let bumps = 0;
let maxBump = 0;
let doneTimer = 0;
let finished = false;

// ── Szene ─────────────────────────────────────────────────────────────
const stage = createStage(document.getElementById('viewport')!);
stage.controls.maxDistance = 160;
stage.controls.maxPolarAngle = Math.PI * 0.48; // nicht unter Wasser
stage.scene.add(stage.sun.target);
const sc = stage.sun.shadow.camera as THREE.OrthographicCamera;
sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.updateProjectionMatrix();
stage.water.uniforms.uWave.value = 0.04; // Hafenbecken: kaum Seegang

const harborView = new HarborView();
stage.scene.add(harborView.group);
let boatGroup = new THREE.Group();
let helm3d: ReturnType<typeof buildHelm> | null = null;
stage.scene.add(boatGroup);
const track = new Track();
stage.scene.add(track.line);
const mooringView = new MooringView(() => boatGroup);
stage.scene.add(mooringView.group);
/** Höhe des Lands an einer Stelle (Steg niedriger als Kai) */
function pointIn(pts: [number, number][], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function landZ(x: number, y: number) {
  if (harbor.areas.length) {
    // Stege zuerst (liegen über dem Wasser, oft neben dem Land)
    const a = harbor.areas.find((ar) => ar.kind === 'steg' && pointIn(ar.pts, x, y)) ?? harbor.areas.find((ar) => pointIn(ar.pts, x, y));
    return (a?.top ?? 1.3) + 0.06;
  }
  const steg = harbor.blocks.find((b) => b.kind === 'steg' && x >= b.x0 - 0.3 && x <= b.x1 + 0.3 && y >= b.y0 && y <= b.y1);
  if (steg) return 0.51;
  // auf dem Päckchen-Nachbarn: Deckshöhe
  const kai = y > QUAY_Y - 0.1;
  if (!kai) for (const n of harbor.neighbors) if (Math.hypot(x - n.x, y - n.y) < n.boat.hull.loa / 2) return n.boat.hull.freeboard + 0.05;
  return 1.36;
}

// Kraftpfeile (bootsfest): Schub, Radeffekt, Ruder, Wind
const arrows = {
  thrust: new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, 0x33e1ff, 0.35, 0.22),
  walk: new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(), 1, 0xff7a59, 0.35, 0.22),
  rudder: new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(), 1, 0x3dff8b, 0.35, 0.22),
  wind: new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(), 1, 0xffd23f, 0.45, 0.28),
};
const arrowGroup = new THREE.Group();
Object.values(arrows).forEach((a) => { arrowGroup.add(a); a.renderOrder = 5; });

function setArrow(a: THREE.ArrowHelper, x: number, y: number, fx: number, fy: number) {
  // bootsfest: fx nach vorn, fy nach Backbord (Three: −Z)
  const len = Math.hypot(fx, fy) / 250; // 1 m Pfeil = 250 N
  a.visible = st.showForces && len > 0.15;
  if (!a.visible) return;
  a.position.set(x, y, 0);
  a.setDirection(new THREE.Vector3(fx, 0, -fy).normalize());
  a.setLength(Math.min(8, len), Math.min(0.5, 0.25 + len * 0.08), 0.25);
}

function rebuildBoat() {
  boatGroup.remove(arrowGroup);
  disposeGroup(boatGroup);
  stage.scene.remove(boatGroup);
  boatGroup = buildMooredBoat(st.boat);
  boatGroup.rotation.order = 'YXZ'; // Krängung im bootsfesten System
  boatGroup.add(arrowGroup);
  helm3d = buildHelm(st.boat, st.steering, mp.rudderX);
  boatGroup.add(helm3d.group);
  stage.scene.add(boatGroup);
  mooringView.rebuild(mooring);
}

function rebuildHarbor() {
  harbor = makeHarbor();
  harborView.build(harbor);
  harborView.setTask(harbor.tasks[st.task]);
}

// ── Lektionen ─────────────────────────────────────────────────────────
let lesson: HarborLesson | null = null;
const ls = { step: 0, hold: 0, t: 0, turned: 0, lastPsi: 0, done: false, fail: null as string | null };

// Vorführung: Ein Autopilot fährt die Lektion vor, Hebel und Ruder bewegen sich mit
const demo = { on: false, speed: 1, mem: {} as Record<string, any> };
/** welche Lektion eine Aufgabe vorführt */
const TASK_DEMO: Partial<Record<TaskId, string>> = { laengsseits: 'ablandig', box: 'box-seitenwind', paeckchen: 'paeckchen', boje: 'boje', ablegen: 'vorspring' };

function startLesson(l: HarborLesson, showMe = false) {
  // Lektionen spielen im Übungshafen
  if (st.harbor !== 'uebung') { setHarbor('uebung'); harborSel.set('uebung'); }
  demo.on = showMe && !!PILOTS[l.id];
  lessonPick.value = l.id; syncLessonBtns();
  demo.speed = 1;
  lesson = l;
  st.task = l.setup.task;
  taskSel.set(st.task);
  st.windKn = l.setup.wind.kn; windSl.set(st.windKn);
  st.windFromDeg = l.setup.wind.fromDeg; dirSl.set(st.windFromDeg);
  st.gust = l.setup.wind.gust ?? st.gust; gustSl.set(st.gust);
  st.currentKn = 0; curSl.set(0);
  if (l.setup.crew) { st.crew = l.setup.crew; crewSel.set(String(st.crew)); }
  restart();
  lessonCard.hidden = false;
  renderLesson();
}

/** Steuer übernehmen: Vorführung endet, die Lektion läuft von hier aus weiter */
function takeOver() {
  if (!demo.on) return;
  demo.on = false;
  showToast('Du hast das Ruder', 'info');
  renderLesson();
}

function endLesson() {
  demo.on = false;
  lesson = null;
  lessonCard.hidden = true;
  harborView.setTask(harbor.tasks[st.task]);
}

function lessonApi(): LessonApi {
  return { sim, boat: st.boat, p: mp, harbor, mooring, steering: st.steering, turned: ls.turned, sog: Math.hypot(sim.u, sim.v), t: ls.t };
}

function updateLesson(dt: number) {
  if (!lesson || ls.done || ls.fail) return;
  ls.t += dt;
  ls.turned += Math.atan2(Math.sin(sim.psi - ls.lastPsi), Math.cos(sim.psi - ls.lastPsi));
  ls.lastPsi = sim.psi;
  const a = lessonApi();
  const why = lesson.fail?.(a) ?? null;
  if (why) { ls.fail = why; showToast(why, 'warn'); renderLesson(); return; }
  const stp = lesson.steps[ls.step];
  if (stp.check(a)) ls.hold += dt; else ls.hold = 0;
  if (ls.hold >= (stp.hold ?? 0.4)) {
    ls.step++; ls.hold = 0;
    if (ls.step >= lesson.steps.length) { ls.done = true; showToast(`${lesson.title} ✓`, 'ok'); if (lesson.tag === 'Anlegen') mooringView.cheers = true; }
    else showToast(`Schritt ${ls.step} ✓`, 'ok');
    renderLesson();
  }
}

function restart() {
  const lz = lesson?.setup.zone?.(harbor, st.boat);
  sim = lesson?.setup.start ? lesson.setup.start(harbor, st.boat) : { ...harbor.tasks[st.task].start };
  harborView.setZone(lesson ? (lz ?? harbor.tasks[st.task].zone ?? null) : (harbor.tasks[st.task].zone ?? null));
  Object.assign(ls, { step: 0, hold: 0, t: 0, turned: 0, lastPsi: sim.psi, done: false, fail: null });
  demo.mem = { windFrom: rad(90 - st.windFromDeg) };
  mooring.reset(harbor.tasks[st.task], sim, st.crew);
  mooringView.rebuild(mooring);
  buildMooringUI();
  crewWarned = false;
  input.throttle = 0; input.rudder = 0;
  simTime = 0; bumps = 0; maxBump = 0; doneTimer = 0; finished = false;
  mooringView.cheers = false;
  track.reset();
  taskText.textContent = harbor.tasks[st.task].text;
  resultBox.hidden = true;
  helm.throttle.set(0); helm.rudder.set(0);
  if (lesson?.setup.throttle) { input.throttle = lesson.setup.throttle; helm.throttle.set(input.throttle); }
  snapCamera();
  if (lesson) renderLesson();
}

function setBoat(b: BoatPreset) {
  st.boat = cloneBoat(b);
  applyStoredTrim(st.boat);
  st.steering = steeringOf(st.boat);
  steerSel.set(st.steering);
  buildRudderControl();
  mp = buildManeuverParams(st.boat);
  rebuildHarbor();
  mooring = new Mooring(mp, harbor, st.crew);
  rebuildBoat();
  restart();
  renderBoatInfo();
  const url = new URL(location.href);
  url.searchParams.set('boot', st.boat.id);
  history.replaceState(null, '', url);
}

// ── Umwelt ────────────────────────────────────────────────────────────
let gustPhase = Math.random() * 100;
let shelter = 1;
function environment(t: number): Environment {
  // Böen: langsame Schwankung aus überlagerten Sinuswellen (Stärke und etwas Richtung)
  const g = st.gust;
  const n = Math.sin(t * 0.21 + gustPhase) * 0.6 + Math.sin(t * 0.53 + gustPhase * 2) * 0.3 + Math.sin(t * 1.3) * 0.1;
  const dir = rad(90 - st.windFromDeg) + g * 0.25 * Math.sin(t * 0.17 + gustPhase);
  // Windabdeckung durch Mauern, Gebäude und Nachbarboote am Ort des Boots
  shelter = shelterFactor(harbor.shelters, sim.x, sim.y, dir, mp.windH);
  const speed = st.windKn * KN * Math.max(0, 1 + g * n) * shelter;
  const cTo = rad(90 - st.currentToDeg);
  const c = st.currentKn * KN;
  return { windSpeed: speed, windFrom: dir, current: [c * Math.cos(cTo), c * Math.sin(cTo)] };
}

// ── Steuerung ─────────────────────────────────────────────────────────
const keys = new Set<string>();
let throttleDetent = false; // Hebel ist beim Durchfahren in Neutral eingerastet
window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).closest('input, select, textarea')) return;
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (e.repeat) { keys.add(k); return; }
  keys.add(k);
  if (k === ' ' || k === 'n') { input.throttle = 0; helm.throttle.set(0); }
  if (k === 'm') { input.rudder = 0; helm.rudder.set(0); }
  if (k === 'p') setPaused(!st.paused);
  if (k === 'r') restart();
  if (k === '1') setCam('oben');
  if (k === '2') setCam('achtern');
  if (k === '3') setCam('frei');
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys.delete(k);
  if (['arrowup', 'arrowdown', 'w', 's'].includes(k)) throttleDetent = false;
});
window.addEventListener('blur', () => keys.clear());

function applyKeys(dt: number) {
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  if (demo.on) {
    if (up || down || ['arrowleft', 'arrowright', 'a', 'd'].some((k) => keys.has(k))) takeOver();
    else return;
  }
  if ((up || down) && !throttleDetent) {
    const before = input.throttle;
    let next = Math.max(-1, Math.min(1, before + (up ? 1 : -1) * 0.7 * dt));
    // Raste in Neutral: erst loslassen und neu drücken, um den Gang zu wechseln
    if (before !== 0 && Math.sign(next) !== Math.sign(before)) { next = 0; throttleDetent = true; }
    input.throttle = next;
    helm.throttle.set(next);
  }
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  if (left || right) {
    // → schiebt Rad bzw. Pinne nach Steuerbord: Rad → Bug nach Stb, Pinne → Bug nach Bb
    const v = Math.max(-35, Math.min(35, rudderSliderValue() + (right ? 1 : -1) * 40 * dt));
    setRudderFromSlider(v);
    helm.rudder.set(v);
  }
}

// ── Kamera ────────────────────────────────────────────────────────────
const boatPos = new THREE.Vector3();
const lastBoatPos = new THREE.Vector3();
function camGoal(): { pos: THREE.Vector3; tgt: THREE.Vector3 } {
  const L = st.boat.hull.loa;
  const p = new THREE.Vector3(sim.x, 0, -sim.y);
  if (st.cam === 'oben') return { pos: p.clone().add(new THREE.Vector3(0, Math.max(55, L * 5.5), 6)), tgt: p };
  const fwd = new THREE.Vector3(Math.cos(sim.psi), 0, -Math.sin(sim.psi));
  return { pos: p.clone().addScaledVector(fwd, -L * 2.6).add(new THREE.Vector3(0, L * 1.5, 0)), tgt: p.clone().addScaledVector(fwd, L * 1.2).setY(0) };
}
function snapCamera() {
  const g = camGoal();
  stage.camera.position.copy(g.pos);
  stage.controls.target.copy(g.tgt);
  lastBoatPos.set(sim.x, 0, -sim.y);
}
function setCam(m: CamMode) {
  st.cam = m;
  camSeg.set(m);
  if (m !== 'frei') snapCamera();
}
let userOrbit = 0; // Sekunden seit der letzten Kamerabewegung durch den Nutzer
stage.controls.addEventListener('start', () => { userOrbit = -1; });
stage.controls.addEventListener('end', () => { userOrbit = 0; });

function updateCamera(dt: number) {
  boatPos.set(sim.x, 0, -sim.y);
  const delta = boatPos.clone().sub(lastBoatPos);
  lastBoatPos.copy(boatPos);
  // Immer mitfahren; in „oben“/„achtern“ nach kurzer Pause zurück in die Grundstellung gleiten
  stage.camera.position.add(delta);
  stage.controls.target.add(delta);
  if (userOrbit >= 0) userOrbit += dt;
  if (st.cam !== 'frei' && userOrbit > 2.5) {
    const g = camGoal();
    const k = 1 - Math.exp(-dt * 2.2);
    stage.camera.position.lerp(g.pos, k);
    stage.controls.target.lerp(g.tgt, k);
  }
  // Schatten und Wasser folgen dem Boot
  stage.sun.target.position.copy(boatPos);
  stage.sun.position.copy(boatPos).add(new THREE.Vector3(26, 40, -18));
  stage.water.mesh.position.set(Math.round(sim.x / 5) * 5, 0, Math.round(-sim.y / 5) * 5);
}

// ── Oberfläche ────────────────────────────────────────────────────────
const topbar = document.getElementById('topbar')!;
const camSeg = segmented<CamMode>([['oben', 'Von oben'], ['achtern', 'Von achtern'], ['frei', 'Frei']], st.cam, (v) => setCam(v), 'viewbar');
const pauseBtn = el('button', { type: 'button', class: 'ghost' }, '⏸ Pause');
pauseBtn.addEventListener('click', () => setPaused(!st.paused));
function setPaused(p: boolean) { st.paused = p; pauseBtn.textContent = p ? '▶ Weiter' : '⏸ Pause'; }
const toSegelplan = el('a', { class: 'ghost applink', href: './' }, '⛵ Segelplan');
toSegelplan.addEventListener('click', () => { toSegelplan.setAttribute('href', `./?boot=${st.boat.id}`); });
topbar.append(
  el('div', { class: 'brand' }, el('span', { class: 'logo' }, '⚓'), el('div', {}, el('b', {}, 'Hafen'), el('small', {}, 'An- und Ablegen, Manövrieren'))),
  camSeg.root, el('div', { class: 'grow' }), pauseBtn, toSegelplan,
);

// Linkes Panel: Boot, Aufgabe, Wind, Strom
const left = document.getElementById('left')!;
const body = el('div', { class: 'panel-body' });
left.append(body);
const boatSel = select('Boot', BOATS.map((b) => [b.id, b.name] as [string, string]), st.boat.id, (id) => setBoat(findBoat(id)!));
const harborSel = select('Hafen', [['uebung', 'Übungshafen'], ...PLANS.map((p) => [p.id, `${p.name} (DK)`] as [string, string])], st.harbor, (id) => setHarbor(id));
function setHarbor(id: string) {
  st.harbor = id;
  if (lesson) { lesson = null; demo.on = false; lessonCard.hidden = true; }
  rebuildHarbor();
  if (!harbor.available.includes(st.task)) st.task = harbor.available[0];
  syncTaskOptions();
  taskSel.set(st.task);
  harborView.setTask(harbor.tasks[st.task]);
  restart();
  const u = new URL(location.href);
  if (id === 'uebung') u.searchParams.delete('hafen'); else u.searchParams.set('hafen', id);
  history.replaceState(null, '', u);
}
function syncTaskOptions() {
  for (const o of taskSel.root.querySelectorAll('option')) {
    const ok = harbor.available.includes(o.value as TaskId);
    o.hidden = !ok; o.disabled = !ok;
  }
  attribution.hidden = !harbor.attribution;
  taskDemoBtn.hidden = !TASK_DEMO[st.task];
}
const attribution = el('p', { class: 'attribution' }, 'Kartendaten © ', el('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, 'OpenStreetMap-Mitwirkende'), ' (ODbL); Boxen und Nachbarboote erzeugt.');
const taskSel = select<TaskId>('Aufgabe', [['laengsseits', 'Längsseits an den Kai'], ['box', 'In die Box'], ['paeckchen', 'Ins Päckchen'], ['boje', 'An die Mooringboje'], ['ablegen', 'Ablegen vom Kai'], ['frei', 'Freies Fahren']], st.task, (t) => {
  st.task = t;
  taskDemoBtn.hidden = !TASK_DEMO[t];
  if (lesson) endLesson();
  harborView.setTask(harbor.tasks[t]);
  restart();
});
const taskText = el('p', { class: 'task-text' });
const trials = trialsPanel(() => cloneBoat(findBoat(st.boat.id)!), (trim) => {
  st.boat.hull.manoeuvre = trim ?? undefined;
  mp = buildManeuverParams(st.boat);
  renderBoatInfo();
}, (msg, kind) => showToast(msg, kind));
document.getElementById('app')!.append(trials.root);
const steerSel = select<Steering>('Steuerung', [['rad', 'Rad'], ['pinne', 'Pinne']], st.steering, (v) => {
  st.steering = v;
  buildRudderControl();
  rebuildBoat();
});
const trialsBtn = el('button', { type: 'button', class: 'ghost full' }, '⏱ Probefahrt & Abgleich …');
trialsBtn.addEventListener('click', () => trials.open());
const resultBox = el('div', { class: 'result' });
resultBox.hidden = true;
const restartBtn = el('button', { type: 'button', class: 'primary' }, '↺ Neu starten');
const taskDemoBtn = el('button', { type: 'button', class: 'ghost', title: 'Das Boot fährt die Aufgabe einmal selbst vor, mit Erklärung zum Nachmachen (im Übungshafen)' }, '▶ Vorführen');
taskDemoBtn.addEventListener('click', () => {
  const l = HARBOR_LESSONS.find((x) => x.id === TASK_DEMO[st.task]);
  if (l) startLesson(l, true);
});
restartBtn.addEventListener('click', restart);
const compassCanvas = el('canvas', { class: 'windrose' }) as HTMLCanvasElement;
const windSl = slider({ label: 'Windstärke', min: 0, max: 30, step: 1, value: st.windKn, fmt: (v) => `${v} kn (${bft(v)} Bft)`, onInput: (v) => { st.windKn = v; } });
const dirSl = slider({ label: 'Windrichtung (aus)', min: 0, max: 355, step: 5, value: st.windFromDeg, fmt: (v) => `${v}° ${compassName(v)}`, onInput: (v) => { st.windFromDeg = v; } });
const gustSl = slider({ label: 'Böigkeit', min: 0, max: 0.5, step: 0.05, value: st.gust, fmt: (v) => `±${Math.round(v * 100)} %`, onInput: (v) => { st.gust = v; } });
const curSl = slider({ label: 'Stromstärke', min: 0, max: 2, step: 0.1, value: st.currentKn, fmt: (v) => `${fmt(v)} kn`, onInput: (v) => { st.currentKn = v; } });
const crewSel = select('Crew (außer Skipper)', [['1', '1 Person'], ['2', '2 Personen'], ['3', '3 Personen']], String(st.crew), (v) => { st.crew = Number(v); restart(); });
// Lektionen: Auswahlliste links (nach Thema gruppiert), Karte mit Schritten oben in der Mitte
const lessonPick = el('select') as HTMLSelectElement;
lessonPick.append(el('option', { value: '' }, '– Lektion wählen –'));
for (const tag of ['Grundlagen', 'Ablegen', 'Anlegen'] as const) {
  const g = el('optgroup', { label: tag });
  for (const l of HARBOR_LESSONS.filter((x) => x.tag === tag)) g.append(el('option', { value: l.id }, l.title));
  lessonPick.append(g);
}
const pickedLesson = () => HARBOR_LESSONS.find((x) => x.id === lessonPick.value);
const lessonGo = el('button', { type: 'button', class: 'primary', title: 'Lektion starten und selbst fahren' }, 'Üben');
const lessonShow = el('button', { type: 'button', class: 'ghost', title: 'Das Boot fährt die Lektion selbst vor, mit Erklärung – zum Nachmachen' }, '▶ Vorführen');
const syncLessonBtns = () => { lessonGo.disabled = lessonShow.disabled = !pickedLesson(); };
lessonPick.addEventListener('change', syncLessonBtns);
syncLessonBtns();
lessonGo.addEventListener('click', () => { const l = pickedLesson(); if (l) startLesson(l); });
lessonShow.addEventListener('click', () => { const l = pickedLesson(); if (l) startLesson(l, true); });
const lessonList = el('div', { class: 'lesson-pick' }, el('label', { class: 'select' }, el('span', { class: 'lbl' }, 'Lektion'), lessonPick), el('div', { class: 'btnrow' }, lessonGo, lessonShow));
const lessonCard = el('section', { id: 'lesson', class: 'panel' });
lessonCard.hidden = true;
document.getElementById('app')!.append(lessonCard);
/** Vorführung: was gerade am Steuer passiert, laufend aktualisiert */
const demoLine = el('p', { class: 'demo-line' });
function updateDemoLine() {
  if (!demo.on) return;
  // Ruderlage wie in der Anzeige unten (Ruderblatt nach Bb/Stb); bei der Pinne zeigt die Pinne zur anderen Seite
  const rd = deg(input.rudder);
  const steer = `Ruder ${rudderText(rd)}${st.steering === 'pinne' && Math.abs(rd) >= 0.5 ? ` (Pinne nach ${rd > 0 ? 'Stb' : 'Bb'})` : ''}`;
  demoLine.textContent = ls.done ? 'Fertig – jetzt fahr es selbst nach.' : `Am Steuer: Gashebel ${gearText(input.throttle)} · ${steer} · ${fmt(Math.hypot(sim.u, sim.v) / KN)} kn`;
}
function renderLesson() {
  if (!lesson) return;
  const a = lessonApi();
  const again = el('button', { type: 'button', class: 'ghost' }, '↺ Lektion neu');
  again.addEventListener('click', () => restart());
  const end = el('button', { type: 'button', class: 'ghost' }, 'Beenden');
  end.addEventListener('click', endLesson);
  const head: Node[] = [el('span', { class: 'tag' }, lesson.tag), el('b', {}, lesson.title), el('div', { class: 'grow' })];
  if (demo.on) {
    const speed = segmented<string>([['1', '1×'], ['2', '2×'], ['4', '4×']], String(demo.speed), (v) => { demo.speed = Number(v); }, 'demo-speed');
    const take = el('button', { type: 'button', class: 'ghost', title: 'Die Vorführung endet, du steuerst ab hier selbst weiter' }, 'Übernehmen');
    take.addEventListener('click', takeOver);
    head.splice(1, 0, el('span', { class: 'tag demo' }, 'Vorführung'));
    head.push(speed.root, take, end);
  } else {
    const show = el('button', { type: 'button', class: 'ghost', title: 'Das Boot fährt die Lektion selbst vor' }, '▶ Vorführen');
    show.addEventListener('click', () => startLesson(lesson!, true));
    head.push(...(PILOTS[lesson.id] ? [show] : []), again, end);
  }
  const steps = el('ol', { class: 'steps' }, ...lesson.steps.map((s, i) => el('li', { class: i < ls.step ? 'done' : i === ls.step && !ls.done ? 'now' : '' }, s.text(a))));
  const parts: Node[] = [
    el('div', { class: 'lesson-head' }, ...head),
    el('p', { class: 'intro' }, lesson.intro(a)),
    steps,
  ];
  if (ls.fail) parts.push(el('p', { class: 'fail' }, ls.fail));
  if (ls.done) parts.push(el('p', { class: 'outro' }, '✓ ', lesson.outro));
  if (demo.on) {
    parts.push(demoLine);
    if (ls.done || ls.fail) {
      const now = el('button', { type: 'button', class: 'primary' }, '▶ Jetzt du');
      now.addEventListener('click', () => startLesson(lesson!, false));
      parts.push(el('div', { class: 'btnrow' }, now));
    }
  }
  lessonCard.replaceChildren(...parts);
}
body.append(
  section('Boot', boatSel.root, harborSel.root, trialsBtn, steerSel.root, crewSel.root),
  section('Lektionen', lessonList),
  section('Aufgabe', taskSel.root, taskText, attribution, resultBox, el('div', { class: 'btnrow' }, restartBtn, taskDemoBtn)),
  section('Wind',
    compassCanvas,
    windSl.root, dirSl.root, gustSl.root,
  ),
  section('Strom',
    curSl.root,
    slider({ label: 'setzt nach', min: 0, max: 355, step: 5, value: st.currentToDeg, fmt: (v) => `${v}° ${compassName(v)}`, onInput: (v) => { st.currentToDeg = v; } }).root,
  ),
  section('Anzeige', toggle('Kraftpfeile', st.showForces, (v) => { st.showForces = v; }).root),
);

// Rechtes Panel: Boot und Antrieb, Kräfte
const right = document.getElementById('right')!;
const boatInfo = el('div');
const forceBox = el('div');
const linesBox = el('div', { class: 'lines' });
const crewBox = el('div', { class: 'crew' });
const crewHelp = el('details', { class: 'crew-help' }, el('summary', {}, 'So arbeitet die Crew'),
  el('ul', {},
    el('li', {}, el('b', {}, 'fest'), ' schickt die nächste freie Person mit der Leine los. Sie geht zur Bordwand auf der Landseite und steigt über, sobald dort höchstens 1 m bis zum Land ist und das Boot fast steht (unter 0,9 kn). Dann belegt sie die Leine am Poller.'),
    el('li', {}, 'Steht schon jemand an Land, wirft die Person an Bord die Leine zu. Ist niemand mehr an Bord frei, wirft der Skipper.'),
    el('li', {}, 'Dalben: Lasso im Vorbeifahren (höchstens 3 m, langsam). Die Leine läuft aus, bis du ', el('b', {}, 'belegen'), ' drückst. Boje: mit dem Bootshaken, höchstens 2 m vom Bug, fast ohne Fahrt.'),
    el('li', {}, 'Vor- und Achterleinen gibt es für jede Seite: Nimm die Seite, an der das Land liegt. Die Springs gehen automatisch zur Landseite.'),
    el('li', {}, 'Ist gerade niemand frei, wird die Leine ', el('i', {}, 'vorgemerkt'), '. ', el('b', {}, 'stopp'), ' bricht einen Auftrag ab, solange die Leine noch an Bord ist.'),
    el('li', {}, el('b', {}, 'los'), ': Leinen auf Slip ↺ (um Dalben oder Poller und zurück) holt die Crew von Bord ein. An Land belegte Leinen muss jemand an Land loswerfen. Danach mit ', el('b', {}, 'an Bord'), ' zurückholen, solange das Boot noch am Kai liegt.'),
    el('li', {}, '− / + gedrückt halten: Leine dichtholen bzw. fieren.'),
  ));
right.append(section('Leinen', crewHelp, linesBox), section('Crew', crewBox), section('Antrieb', boatInfo), section('Kräfte jetzt', forceBox), section('Gut zu wissen', el('p', { class: 'hint' },
  'Der Radeffekt ist achteraus am stärksten und verschwindet mit zunehmender Fahrt. Ruder wirkt ohne Fahrt durchs Wasser nur im Schraubenstrahl, also nur bei eingekuppeltem Gang voraus. Bei wenig Fahrt treibt der Bug zuerst ab: Der Windangriffspunkt liegt vor dem Lateraldruckpunkt. ',
  el('br'), el('br'),
  'Eindampfen in die Vorspring: Spring belegt, langsam voraus, Ruder zum Kai – das Heck schwenkt ab. In die Achterspring: langsam zurück, der Bug schwenkt ab. Leinen auf Slip (↺) lassen sich von Bord loswerfen.',
)));

// Leinen- und Crew-Bedienung: Zeilen einmal bauen, Texte laufend aktualisieren
let hauling: { id: LineId; dir: number } | null = null;
window.addEventListener('pointerup', () => { hauling = null; });
const lineRows = new Map<LineId, { state: HTMLElement; btn: HTMLButtonElement }>();
const crewRows: { status: HTMLElement; btn: HTMLButtonElement }[] = [];
function holdBtn(label: string, title: string, id: LineId, dir: number) {
  const b = el('button', { type: 'button', class: 'mini', title }, label);
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); hauling = { id, dir }; });
  return b;
}
const LINE_BTN_TITLE = 'fest: Ein freies Crewmitglied nimmt die Leine, geht damit zur Bordwand auf der Landseite und steigt über, sobald sie höchstens 1 m vom Land ist und das Boot kaum Fahrt macht. Steht schon jemand an Land, wird die Leine zugeworfen; an Dalben und Bojen mit Lasso bzw. Bootshaken. Ist gerade niemand frei, wird die Leine vorgemerkt. – los: Leine loswerfen (auf Slip von Bord, sonst von jemandem an Land).';
function buildMooringUI() {
  linesBox.replaceChildren();
  lineRows.clear();
  for (const d of LINE_DEFS) {
    const state = el('span', { class: 'lstate' });
    const btn = el('button', { type: 'button', class: 'mini wide', title: LINE_BTN_TITLE }, 'fest');
    btn.addEventListener('click', () => {
      if (mooring.lines[d.id].running) { mooring.belay(d.id); return; }
      if (mooring.lines[d.id].busy || mooring.lines[d.id].queued) { mooring.cancel(d.id); return; }
      const msg = mooring.command(d.id, mooring.isFast(d.id) ? 'los' : 'fest');
      if (msg) showToast(msg, 'warn');
    });
    linesBox.append(el('div', { class: 'lrow' }, el('span', { class: 'lname' }, d.label), state, btn,
      holdBtn('−', 'dichtholen (gedrückt halten)', d.id, -1), holdBtn('+', 'fieren (gedrückt halten)', d.id, 1)));
    lineRows.set(d.id, { state, btn });
  }
  crewBox.replaceChildren();
  crewRows.length = 0;
  mooring.crew.forEach((c, i) => {
    const status = el('span', { class: 'cstatus' });
    const btn = el('button', { type: 'button', class: 'mini wide', title: 'Ohne Leine an Land steigen (dort kann sie Leinen annehmen) bzw. wieder an Bord kommen' }, '');
    btn.addEventListener('click', () => { const msg = mooring.crewCommand(i); if (msg) showToast(msg, 'warn'); });
    crewBox.append(el('div', { class: 'crow' }, el('i', { class: 'dot', style: `background:${c.color}` }), el('b', {}, c.name), status, btn));
    crewRows.push({ status, btn });
  });
}
function renderMooringUI() {
  for (const d of LINE_DEFS) {
    const l = mooring.lines[d.id], row = lineRows.get(d.id)!;
    let txt = 'lose';
    if (l.queued) txt = l.queued === 'fest' ? 'vorgemerkt – wartet auf freie Crew' : 'loswerfen vorgemerkt – wartet auf freie Crew';
    else if (l.busy) {
      const who = mooring.crew.find((c) => c.job && 'line' in c.job && c.job.line === d.id);
      txt = who ? `${who.name}: ${who.status.replace(`${d.label}: `, '')}` : 'Crew dabei …';
    }
    else if (l.att && l.running) txt = `${fmt(l.att.length)} m · läuft aus ↺`;
    else if (l.att) txt = `${fmt(l.att.length)} m · ${l.att.tension < 50 ? 'lose' : fmt(l.att.tension / 1000) + ' kN'}${l.slip ? ' ↺' : ''}`;
    else if (l.broken) txt = 'gerissen';
    row.state.textContent = txt;
    row.state.title = txt;
    row.state.classList.toggle('fast', !!l.att);
    row.state.classList.toggle('load', !!l.att && l.att.tension > 6000);
    const stop = (l.busy || !!l.queued) && mooring.cancelable(d.id);
    row.btn.textContent = l.running ? 'belegen' : stop ? 'stopp' : l.att ? 'los' : 'fest';
    row.btn.title = stop ? 'Auftrag abbrechen – die Crew bleibt mit der Leine an Bord' : LINE_BTN_TITLE;
    row.state.classList.toggle('running', l.running);
    row.btn.disabled = l.busy && !stop;
  }
  mooring.crew.forEach((c, i) => {
    const r = crewRows[i];
    if (!r) return;
    r.status.textContent = c.status;
    r.btn.textContent = c.aboard ? 'an Land' : 'an Bord';
    r.btn.disabled = !!c.job;
  });
}

const PROP_NAME: Record<string, string> = { ohne: 'unbekannt', falt: 'Faltpropeller', drehfluegel: 'Drehflügelpropeller', drehfluegel4: 'Drehflügel, 4 Flügel', fest2: 'fest, 2 Flügel', fest3: 'fest, 3 Flügel' };
function kv(k: string, v: string, title?: string) {
  const row = el('div', { class: 'kv' }, el('span', {}, k), el('b', {}, v));
  if (title) row.title = title;
  return row;
}
function renderBoatInfo() {
  const h = st.boat.hull;
  const est = h.enginePower == null;
  const hand = h.propHand === 'links' ? 'linksgängig' : 'rechtsgängig';
  boatInfo.replaceChildren(
    kv('Motor', `${fmt(mp.enginePower / 1000, 0)} kW${est ? ' (geschätzt)' : ''}`, est ? 'Keine Angabe in den Bootsdaten: Faustregel nach Verdrängung' : ''),
    kv('Propeller', `${PROP_NAME[mp.propType]}, ${Math.round(propDiameter(h) / 0.0254)}″`),
    kv('Drehsinn', `${hand}${h.propHand ? '' : ' (angenommen)'}`),
    kv('Pfahlzug voraus', `${fmt(mp.bollard / 1000, 2)} kN`),
    kv('Schub achteraus', `${Math.round(mp.asternEff * 100)} %`),
    kv('Radeffekt achteraus', `Heck nach ${(mp.hand > 0) ? 'Backbord' : 'Steuerbord'}`),
    kv('Verdrängung', `${fmt(h.displacement / 1000, 1)} t`),
    kv('Abgleich', h.manoeuvre ? 'aus Probefahrt' : 'keiner (Modell)'),
  );
}

// Steuerstand unten: Gashebel und Ruder
const helmEl = document.getElementById('helm')!;
const helm = {
  throttle: slider({ label: 'Gashebel', min: -1, max: 1, step: 0.05, value: 0, fmt: gearText, onInput: (v) => { takeOver(); input.throttle = Math.abs(v) < 0.04 ? 0 : v; } }),
  rudder: null as unknown as ReturnType<typeof slider>,
};
// Regler = Stellung von Rad bzw. Pinne, rechts = nach Steuerbord. Ruderlage intern positiv = Bug nach Backbord:
// Rad nach Stb → Bug nach Stb (Ruderlage negativ), Pinne nach Stb → Bug nach Bb (Ruderlage positiv).
const steerSign = () => (st.steering === 'pinne' ? 1 : -1);
function setRudderFromSlider(v: number) { takeOver(); input.rudder = steerSign() * rad(v); }
function rudderSliderValue() { return steerSign() * deg(input.rudder); }
function steerText(v: number) {
  if (Math.abs(v) < 0.5) return st.steering === 'pinne' ? 'Pinne mittschiffs' : 'Rad mittschiffs';
  const side = v > 0 ? 'Stb' : 'Bb';
  return st.steering === 'pinne' ? `Pinne ${Math.round(Math.abs(v))}° ${side} → Bug ${v > 0 ? 'Bb' : 'Stb'}` : `Rad nach ${side} → Bug ${side}`;
}
const rudderCol = el('div', { class: 'helm-col' });
function buildRudderControl() {
  helm.rudder = slider({ label: st.steering === 'pinne' ? 'Pinne' : 'Rad', min: -35, max: 35, step: 1, value: rudderSliderValue(), fmt: steerText, onInput: (v) => setRudderFromSlider(v) });
  rudderCol.replaceChildren(helm.rudder.root, midBtn);
}
const neutralBtn = el('button', { type: 'button', class: 'ghost' }, 'Neutral');
neutralBtn.addEventListener('click', () => { takeOver(); input.throttle = 0; helm.throttle.set(0); });
const midBtn = el('button', { type: 'button', class: 'ghost' }, 'Mittschiffs');
midBtn.addEventListener('click', () => { takeOver(); input.rudder = 0; helm.rudder.set(0); });
buildRudderControl();
helmEl.append(el('div', { class: 'helm-col' }, helm.throttle.root, neutralBtn), rudderCol);

function gearText(v: number) { return Math.abs(v) < 0.04 ? 'Neutral' : `${v > 0 ? 'voraus' : 'zurück'} ${Math.round(Math.abs(v) * 100)} %`; }
function rudderText(v: number) { return Math.abs(v) < 0.5 ? 'mittschiffs' : `${Math.abs(Math.round(v))}° ${v > 0 ? 'Bb' : 'Stb'}`; }
function bft(kn: number) { const lim = [1, 4, 7, 11, 17, 22, 28, 34, 41, 48, 56, 64]; let i = 0; while (i < lim.length && kn >= lim[i]) i++; return i; }
function compassName(d: number) { return ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'][Math.round(((d % 360) + 360) % 360 / 45) % 8]; }

// HUD
const hud = document.getElementById('hud')!;
function metric(label: string) {
  const b = el('b', {}, '–'), u = el('span', { class: 'mu' });
  hud.append(el('div', { class: 'metric' }, el('span', { class: 'ml' }, label), b, u));
  return (v: string, unit = '') => { b.textContent = v; u.textContent = unit; };
}
const m = {
  sog: metric('Fahrt ü. Grund'), stw: metric('durchs Wasser'), hdg: metric('Kurs'), rot: metric('Drehrate'),
  gear: metric('Gang'), rudder: metric('Ruderlage'), time: metric('Zeit'),
};

const toast = document.getElementById('toast')!;
let toastTimer = 0;
function showToast(text: string, kind: 'warn' | 'ok' | 'info' = 'info') {
  toast.textContent = text;
  toast.className = 'on ' + kind;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toast.className = ''; }, 2600);
}

const KIND_NAME = { kai: 'Kaimauer', steg: 'Steg', dalbe: 'Dalben', boot: 'Nachbarboot', boje: 'Boje' } as const;
let lastBumpT = -10;
function handleContacts(cs: Contact[]) {
  if (!cs.length) return;
  const worst = cs.reduce((a, b) => (b.speed > a.speed ? b : a));
  if (worst.speed < 0.12 || simTime - lastBumpT < 1.2) return;
  lastBumpT = simTime;
  bumps++;
  maxBump = Math.max(maxBump, worst.speed);
  const kn = worst.speed / KN;
  if (kn > 0.6 || worst.kind === 'boot') showToast(`Rums! ${KIND_NAME[worst.kind]} mit ${fmt(kn)} kn berührt`, 'warn');
  else showToast(`Fender an ${KIND_NAME[worst.kind]} (${fmt(kn)} kn)`, 'info');
}

function checkTask(dt: number) {
  if (finished) return;
  const t = harbor.tasks[st.task];
  if (!t.done(sim)) { doneTimer = 0; return; }
  if (st.task === 'ablegen') {
    if (mooring.anyFast()) { doneTimer = 0; return; }
    if (!mooring.allAboard()) {
      if (!crewWarned) { crewWarned = true; showToast('Crew noch an Land! Zurück und an Bord holen', 'warn'); }
      doneTimer = 0; return;
    }
  }
  if (!linesDone(mooring, t).ok) { doneTimer = 0; return; }
  const sog = Math.hypot(sim.u, sim.v);
  if (t.stop && (sog > 0.12 || Math.abs(sim.r) > rad(1.5))) { doneTimer = 0; return; }
  doneTimer += dt;
  if (doneTimer < (t.stop ? 2.5 : 0)) return;
  finished = true;
  const grade = bumps === 0 ? 'Sauber, ohne Berührung.' : `${bumps} Berührung${bumps > 1 ? 'en' : ''}, härteste ${fmt(maxBump / KN)} kn.`;
  resultBox.replaceChildren(el('b', {}, '✓ Geschafft'), el('span', {}, ` in ${fmtTime(simTime)}. ${grade}`));
  resultBox.hidden = false;
  showToast(st.task === 'ablegen' ? 'Hafen verlassen ✓' : 'Fest ✓ – Zeit für das Anlegebier 🍺', 'ok');
  if (st.task !== 'ablegen' && st.task !== 'frei') mooringView.cheers = true;
}
function fmtTime(s: number) { return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }

function renderHud() {
  updateDemoLine();
  const cp = Math.cos(sim.psi), sp = Math.sin(sim.psi);
  const env = environment(simTime);
  const cu = env.current[0] * cp + env.current[1] * sp;
  m.sog(fmt(Math.hypot(sim.u, sim.v) / KN), 'kn');
  m.stw(fmt((sim.u - cu) / KN), 'kn');
  m.hdg(String(Math.round(((90 - deg(sim.psi)) % 360 + 360) % 360)).padStart(3, '0'), '°');
  m.rot(fmt(deg(sim.r) * 60, 0), '°/min');
  m.gear(gearText(sim.throttle));
  m.rudder(rudderText(deg(sim.rudder)));
  m.time(fmtTime(simTime));
  const f = lastForces;
  if (f) {
    forceBox.replaceChildren(
      kv('Schub', `${Math.round(f.thrust)} N`),
      kv('Radeffekt (quer)', `${Math.round(Math.abs(f.walk))} N ${f.walk > 1 ? 'Bb' : f.walk < -1 ? 'Stb' : ''}`),
      kv('Ruder (quer)', `${Math.round(Math.abs(f.rudderY))} N`),
      kv('Wind (quer)', `${Math.round(Math.abs(f.windY))} N`),
      kv('Wind am Boot', `${fmt(env.windSpeed / KN)} kn${shelter < 0.95 ? ` (abgedeckt, ${Math.round(shelter * 100)} %)` : ''}`),
    );
  }
  drawWindRose(env);
  renderMooringUI();
}

function drawWindRose(env: Environment) {
  const size = 120, dpr = Math.min(2, devicePixelRatio || 1);
  if (compassCanvas.width !== size * dpr) { compassCanvas.width = compassCanvas.height = size * dpr; compassCanvas.style.width = compassCanvas.style.height = size + 'px'; }
  const c = compassCanvas.getContext('2d')!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, size, size);
  const R = size / 2 - 12;
  c.translate(size / 2, size / 2);
  c.strokeStyle = 'rgba(140,190,240,0.3)'; c.lineWidth = 1;
  c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.stroke();
  c.fillStyle = '#8fa8c0'; c.font = '10px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const [t, a] of [['N', 0], ['O', 90], ['S', 180], ['W', 270]] as [string, number][]) {
    c.fillText(t, Math.sin(rad(a)) * (R + 7), -Math.cos(rad(a)) * (R + 7));
  }
  // Boot (Kurs)
  const hdg = 90 - deg(sim.psi);
  c.save(); c.rotate(rad(hdg));
  c.fillStyle = '#e6f0fa';
  c.beginPath(); c.moveTo(0, -14); c.quadraticCurveTo(7, -2, 5, 12); c.lineTo(-5, 12); c.quadraticCurveTo(-7, -2, 0, -14); c.fill();
  c.restore();
  // Wind: Pfeil von außen zur Mitte, Länge ~ Stärke
  const from = 90 - deg(env.windFrom);
  c.save(); c.rotate(rad(from));
  const len = Math.min(R - 16, 8 + (env.windSpeed / KN) * 1.6);
  c.strokeStyle = '#ffd23f'; c.fillStyle = '#ffd23f'; c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(0, -R); c.lineTo(0, -R + len); c.stroke();
  c.beginPath(); c.moveTo(0, -R + len + 7); c.lineTo(-5, -R + len); c.lineTo(5, -R + len); c.fill();
  c.restore();
  if (st.currentKn > 0) {
    c.save(); c.rotate(rad(st.currentToDeg));
    c.strokeStyle = '#33e1ff'; c.lineWidth = 2; c.setLineDash([3, 3]);
    c.beginPath(); c.moveTo(0, 18); c.lineTo(0, -R + 6); c.stroke();
    c.restore();
  }
}

// ── Schleife ──────────────────────────────────────────────────────────
let acc = 0;
let hudT = 0;
stage.onFrame.push((t, dt) => {
  applyKeys(dt);
  if (!st.paused) {
    // Zeitraffer nur in der Vorführung
    const sdt = Math.min(dt, 0.1) * (demo.on ? demo.speed : 1);
    acc += sdt;
    const contacts: Contact[] = [];
    while (acc >= DT) {
      if (demo.on && lesson && !ls.done && !ls.fail) {
        const o = PILOTS[lesson.id](lessonApi(), ls.step, demo.mem, DT);
        input.throttle = o.throttle; input.rudder = o.rudder;
      }
      lastForces = step(mp, sim, input, environment(simTime), harbor.obstacles, DT, contacts, mooring.attachments());
      simTime += DT;
      acc -= DT;
    }
    if (demo.on && lesson && (ls.done || ls.fail)) { input.throttle = 0; input.rudder = 0; }
    if (hauling) mooring.haul(hauling.id, hauling.dir, sdt);
    mooring.update(sdt);
    for (const e of mooring.drain()) showToast(e, e.includes('gerissen') || e.includes('zu weit') ? 'warn' : e.includes('✓') ? 'ok' : 'info');
    handleContacts(contacts);
    checkTask(sdt);
    updateLesson(sdt);
    if (demo.on) { helm.throttle.set(input.throttle); helm.rudder.set(rudderSliderValue()); }
    track.add(sim.x, sim.y);
  }
  placeBoat(boatGroup, sim.x, sim.y, sim.psi);
  // leichte Krängung durch Querwind und Drehung (nur Optik)
  const heel = lastForces ? Math.max(-0.12, Math.min(0.12, -lastForces.windY / (st.boat.hull.displacement * 9.81) * 2.5)) : 0;
  boatGroup.rotation.x = heel;
  boatGroup.position.y = 0.03 * Math.sin(t * 1.3);
  if (lastForces) {
    const f = lastForces;
    setArrow(arrows.thrust, mp.propX, -0.3, f.thrust, 0);
    setArrow(arrows.walk, mp.propX, -0.2, 0, f.walk);
    setArrow(arrows.rudder, mp.rudderX, 0.2, 0, f.rudderY);
    setArrow(arrows.wind, mp.windX, st.boat.hull.freeboard + 1.5, 0, f.windY);
  }
  mooringView.update(mooring, st.boat, sim, landZ);
  helm3d?.update(sim.rudder);
  harborView.animate(t);
  updateCamera(dt);
  hudT += dt;
  if (hudT > 0.1) { hudT = 0; renderHud(); }
});

// Start
rebuildHarbor();
syncTaskOptions();
mooring = new Mooring(mp, harbor, st.crew);
rebuildBoat();
restart();
renderBoatInfo();
const intro = document.getElementById('intro');
setPaused(true);
intro?.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
  intro.classList.add('leaving');
  setTimeout(() => intro.remove(), 450);
  setPaused(false);
}));
if (!intro) setPaused(false);

// Für Tests und Screenshots (scripts/shot.mjs): Zustand von außen lesen und steuern
(window as unknown as { __hafen: unknown }).__hafen = {
  get sim() { return sim; }, input, st, setPaused, restart, setCam, mooringView, stage, demo, get ls() { return ls; },
  setTask: (t: TaskId) => { st.task = t; taskSel.set(t); harborView.setTask(harbor.tasks[t]); restart(); },
  setBoat: (id: string) => { boatSel.set(id); setBoat(findBoat(id)!); },
};
Object.defineProperty((window as unknown as { __hafen: object }).__hafen, 'mooring', { get: () => mooring });
