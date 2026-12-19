import '../style.css';
import './hafen.css';
import * as THREE from 'three';
import { cloneBoat, findBoat, HARBOR_BOATS } from '../model/boats';
import type { BoatPreset, SailRole } from '../model/types';
import { buildManeuverParams, KN, RUDDER_MAX, step, type Contact, type Environment, type Forces, type ManeuverParams, type ManeuverState } from '../physics/maneuver';
import { propDiameter } from '../physics/hydro';
import { buildSailModel, type SailModel } from '../physics/sailForces';
import { createStage } from '../view/scene';
import { buildMooredBoat, HarborView, placeBoat, Track } from '../view/harborView';
import { disposeGroup, RigView } from '../view/rigView';
import { el, section, segmented, select, slider, tabs, toggle } from '../ui/controls';
import { buildHarbor, depthAt, ENTRANCE_Y, QUAY_Y, type Harbor, type LineId, type ShorePoint, type TaskId } from './harbor';
import { LINE_DEFS, linesDone, Mooring } from './crew';
import { MooringView } from '../view/mooringView';
import { shelterFactor } from '../physics/shelter';
import { WindStreaks } from '../view/windStreaks';
import { bugZeichen, gashebel, ruder, segelbild, type Regler, type SegelLage, type Segelzustand } from './steuerstand';
import { buildHelm, steeringOf, type Steering } from '../view/helmView';
import { PLANS } from './plans';
import { buildPlanHarbor } from './planHarbor';
import { PILOTS } from './pilots';
import { HARBOR_LESSONS, LESSON_TAGS, type HarborLesson, type LessonApi } from './lessons';
import { HarborSound } from './sound';
import { siteNav } from '../ui/siteNav';
import { ManOverboard, MOB_NAME, MobView } from './mob';
import { deckHeight } from '../model/rig';
import { LINKS } from '../ui/links';
import { starteZaehler, zaehle } from '../ui/zaehler';
import { Traffic } from './traffic';

starteZaehler('hafenkino');

// Hafenkino: An- und Ablegen. Physik in festen Zeitschritten (1/120 s) im Hauptthread – das Modell ist klein.

const DT = 1 / 120;
const deg = (r: number) => (r * 180) / Math.PI;
const rad = (d: number) => (d * Math.PI) / 180;
const fmt = (v: number, d = 1) => v.toFixed(d).replace('.', ',');

type CamMode = 'oben' | 'achtern' | 'frei';

const params = new URLSearchParams(location.search);
const st = {
  boat: cloneBoat(findBoat(params.get('boot'), HARBOR_BOATS) ?? HARBOR_BOATS[0]),
  task: ((params.get('aufgabe') as TaskId) || 'frei') as TaskId,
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
  /** Schoten: null = Autotrimm, sonst Schotwinkel (°) */
  sheet: { head: null, main: null, mizzen: null } as Record<SheetGroup, number | null>,
  /** einzeln gesetzt bzw. geborgen (Vorsegel samt Schonersegel) */
  up: { head: false, main: false, mizzen: false } as Record<SheetGroup, boolean>,
};
st.steering = steeringOf(st.boat);

type SheetGroup = 'head' | 'main' | 'mizzen';
const anySailUp = () => st.up.main || st.up.head || (st.up.mizzen && hasMizzen());
/** Segel für einen Start setzen (alle) bzw. bergen, Schoten zurück an die Crew */
function resetSails(up: boolean) {
  const u = up && !st.boat.motor;
  st.sheet = { head: null, main: null, mizzen: null };
  st.up = { head: u, main: u, mizzen: u };
}
let mp: ManeuverParams = buildManeuverParams(st.boat);
/** Segelmodell an die Manöverparameter hängen bzw. abnehmen (Motorboote haben keine Segel) */
/** Leeseite beim letzten Schritt (für die Halse), 0 = unbekannt */
let gybeLee = 0;
/** Halsen seit dem letzten Neustart (für die Lektionen) */
const gybeStats = { clean: 0, crash: 0 };
let lastGear = 0;
const sailModels = new Map<string, SailModel>();
let sailModelsFor: BoatPreset | null = null;
function applySails() {
  // Alle Segel geborgen: Motorfahrt mit der dafür abgestimmten Rechnung (Rumpf und Rigg im Wind)
  if (st.boat.motor || !anySailUp()) { mp.sails = null; return; }
  if (sailModelsFor !== st.boat) { sailModels.clear(); sailModelsFor = st.boat; }
  const key = `${st.up.main ? 'G' : ''}${st.up.mizzen ? 'B' : ''}${st.up.head ? 'F' : ''}`;
  let m = sailModels.get(key);
  if (!m) {
    // geborgene Segel: wie im Segelplan ausgeblendet; Rigg und Rumpf bleiben im Wind
    const down: SailRole[] = [...(st.up.main ? [] : ['main'] as const), ...(st.up.mizzen ? [] : ['mizzen'] as const), ...(st.up.head ? [] : ['jib', 'jib2', 'foresail'] as const)];
    m = buildSailModel({ ...st.boat, rig: { ...st.boat.rig, hidden: [...(st.boat.rig.hidden ?? []), ...down] } });
    sailModels.set(key, m);
  }
  mp.sails = m;
}
function makeHarbor(): Harbor {
  const plan = PLANS.find((p) => p.id === st.harbor);
  return plan ? buildPlanHarbor(st.boat, plan) : buildHarbor(st.boat);
}
let harbor: Harbor = makeHarbor();
if (!harbor.available.includes(st.task)) st.task = harbor.available[0];
let sim: ManeuverState = { ...harbor.tasks[st.task].start };
let mooring = new Mooring(mp, harbor, st.crew);
let crewWarned = false;
const input = { throttle: 0, rudder: 0, bow: 0 };
let lastForces: Forces | null = null;
let simTime = 0;
let bumps = 0;
/** Grundberührung: einmal melden, bis das Boot wieder frei ist */
let aground = false;
let groundings = 0;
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
// Mensch über Bord (nur in diesen Lektionen)
const mob = new ManOverboard(() => mp, (x) => mooring.halfBeamAt(x));
const mobView = new MobView();
stage.scene.add(mobView.group);
const windStreaks = new WindStreaks();
stage.scene.add(windStreaks.mesh);
/** liegt der Punkt auf freiem Wasser (nicht auf Land, Mole, Steg oder einem Nachbarboot)? */
function isWater(x: number, y: number) {
  if (harbor.areas.length ? harbor.areas.some((a) => pointIn(a.pts, x, y))
    : harbor.blocks.some((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1)) return false;
  return !harbor.obstacles.some((o) => o.closed && o.kind === 'boot' && pointIn(o.pts, x, y));
}

// Windanzeige im Bild: bezogen aufs Boot (Bug oben) – woher der Wind kommt, wie stark, wie abgedeckt
const gaugeCanvas = el('canvas', {}) as HTMLCanvasElement;
const gaugeText = el('div', { class: 'wg-text' });
const windLess = el('button', { type: 'button', class: 'wg-btn', title: 'Wind schwächer (Taste ,)' }, '−');
const windMore = el('button', { type: 'button', class: 'wg-btn', title: 'Wind stärker (Taste .)' }, '+');
const windGauge = el('div', { id: 'windgauge', title: 'Wind am Boot, Bug zeigt nach oben. Gelber Pfeil: woher der Wind kommt; Länge = Stärke. N: Norden.\nAm Ring ziehen (Tasten K / L): Windrichtung. −/+, Mausrad (Tasten , / .): Windstärke.' },
  gaugeCanvas, gaugeText, el('div', { class: 'wg-row' }, windLess, windMore));
document.getElementById('app')!.append(windGauge);
// Wind direkt an der Anzeige einstellen; Regler in der Seitenleiste laufen mit
function setWindKn(kn: number) {
  st.windKn = Math.max(0, Math.min(30, Math.round(kn)));
  windSl.set(st.windKn);
}
function setWindFrom(fromDeg: number) {
  st.windFromDeg = ((Math.round(fromDeg / 5) * 5) % 360 + 360) % 360;
  dirSl.set(st.windFromDeg);
}
windLess.addEventListener('click', () => setWindKn(st.windKn - 1));
windMore.addEventListener('click', () => setWindKn(st.windKn + 1));
gaugeCanvas.addEventListener('wheel', (e) => { e.preventDefault(); setWindKn(st.windKn + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
let gaugeDrag = false;
function gaugeAim(e: PointerEvent) {
  const r = gaugeCanvas.getBoundingClientRect();
  const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
  if (Math.hypot(x, y) < 6) return;
  // bootsfest: rel = 0 voraus (oben), > 0 nach Backbord (links) – wie beim Zeichnen
  const rel = Math.atan2(-x, -y);
  setWindFrom(90 - deg(rel + sim.psi));
}
gaugeCanvas.addEventListener('pointerdown', (e) => { gaugeDrag = true; gaugeCanvas.setPointerCapture(e.pointerId); gaugeAim(e); e.preventDefault(); });
gaugeCanvas.addEventListener('pointermove', (e) => { if (gaugeDrag) gaugeAim(e); });
const endGaugeDrag = () => { gaugeDrag = false; };
gaugeCanvas.addEventListener('pointerup', endGaugeDrag);
gaugeCanvas.addEventListener('pointercancel', endGaugeDrag);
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
  bow: new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(), 1, 0xc77dff, 0.35, 0.22),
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

// Kraftpfeile der Leinen (an jeder Klampe in Richtung der Leine) und die Summe aller Kräfte am Boot
const lineArrows: THREE.ArrowHelper[] = [];
const sumArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, 0xff6bd6, 0.45, 0.28);
sumArrow.renderOrder = 5;
arrowGroup.add(sumArrow);
function updateLineArrows() {
  let i = 0;
  const show = st.showForces;
  if (show) for (const l of Object.values(mooring.lines)) {
    const a = l.att;
    if (!a || a.tension < 150) continue;
    for (const [bx, by] of a.b2 ? [[a.bx, a.by], a.b2] : [[a.bx, a.by]]) {
      // Richtung zum Festpunkt, bootsfest
      const [tx, ty] = mooring.toBoat(a.ax, a.ay);
      const fx = tx - bx, fy = ty - by;
      let ar = lineArrows[i];
      if (!ar) { ar = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, 0xffd23f, 0.35, 0.22); ar.renderOrder = 5; arrowGroup.add(ar); lineArrows.push(ar); }
      const n = Math.hypot(fx, fy) || 1, len = Math.min(6, a.tension / 250);
      ar.visible = len > 0.3;
      ar.position.set(bx, deckHeight(st.boat, st.boat.hull.loa / 2 - bx) + 0.15, -by);
      ar.setDirection(new THREE.Vector3(fx / n, 0, -fy / n));
      ar.setLength(len, Math.min(0.5, 0.25 + len * 0.08), 0.25);
      i++;
    }
  }
  for (; i < lineArrows.length; i++) lineArrows[i].visible = false;
  const f = lastForces;
  const len = f ? Math.hypot(f.X, f.Y) / 250 : 0;
  sumArrow.visible = show && !!f && len > 0.25 && mooring.anyFast();
  if (sumArrow.visible && f) {
    sumArrow.position.set(0, st.boat.hull.freeboard + 0.6, 0);
    sumArrow.setDirection(new THREE.Vector3(f.X, 0, -f.Y).normalize());
    sumArrow.setLength(Math.min(8, len), Math.min(0.5, 0.25 + len * 0.08), 0.25);
  }
}

// Gesetzte Segel: Form und Strömung aus der Segelrechnung, neu aufgebaut nur bei neuem Zustand
const sailView = new RigView();
sailView.showLabels = false;
let sailShown = '', sailShownAt = 0;
function updateSailView(t: number) {
  const vis = mp.sails?.lastVisual() ?? null;
  const up = !!vis;
  sailView.group.visible = up;
  boatGroup.traverse((o) => { if (o.userData.furled) o.visible = !mp.sails || !st.up[o.userData.furled as SheetGroup]; });
  if (!vis) return;
  // auch neu aufbauen, wenn ein Segel gesetzt oder geborgen wurde (anderes Modell, gleicher Windzustand)
  const key = vis.key + (vis.mirror ? 'B' : 'S') + JSON.stringify(st.up);
  // Neuaufbau höchstens viermal je Sekunde: Die Form ändert sich langsam, der Aufbau kostet Zeit
  if (key !== sailShown && (t - sailShownAt > 0.25 || !sailShown)) {
    sailShown = key; sailShownAt = t;
    sailView.update(st.boat, vis.rig, vis.sails);
    // Rechnung kennt nur Wind von Steuerbord (z = Stb); bei Wind von Backbord spiegeln
    sailView.group.scale.z = vis.mirror ? -1 : 1;
  }
  sailView.animate(t);
}

function rebuildBoat() {
  // Pfeile und Segelansicht leben weiter: vor dem Abräumen herausnehmen, sonst gehen ihre Teile mit
  boatGroup.remove(arrowGroup);
  boatGroup.remove(sailView.group);
  disposeGroup(boatGroup);
  stage.scene.remove(boatGroup);
  boatGroup = buildMooredBoat(st.boat);
  boatGroup.rotation.order = 'YXZ'; // Krängung im bootsfesten System
  boatGroup.add(arrowGroup);
  helm3d = buildHelm(st.boat, st.steering, mp.rudderX);
  boatGroup.add(helm3d.group);
  boatGroup.add(sailView.group);
  sailShown = '';
  stage.scene.add(boatGroup);
  mooringView.rebuild(mooring, st.boat);
}

function rebuildHarbor() {
  harbor = makeHarbor();
  harborView.build(harbor);
  harborView.setTask(harbor.tasks[st.task]);
}

// ── Lektionen ─────────────────────────────────────────────────────────
let lesson: HarborLesson | null = null;
const ls = { step: 0, hold: 0, t: 0, turned: 0, lastPsi: 0, done: false, fail: null as string | null,
  /** Antwort auf die Frage des aktuellen Schritts (Index der Möglichkeit) und wie lange sie schon steht */
  picked: null as number | null, pickedT: 0, askT: 0,
  /** falsche Antworten seit Beginn */
  wrong: 0,
  /** Prüfung: ohne Hilfen, Wind leicht verändert, Bewertung am Ende */
  exam: false };

// Vorführung: Ein Autopilot fährt die Lektion vor, Hebel und Ruder bewegen sich mit
const demo = { on: false, speed: 1, mem: {} as Record<string, any>,
  /** Haltepunkte: Die Vorführung hält nach jedem Schritt an, bis man „weiter“ drückt */
  stops: localStorage.getItem('hafen.vorfuehrung.halt') !== 'aus', halted: false };
/** welche Lektion eine Aufgabe vorführt */
const TASK_DEMO: Partial<Record<TaskId, string>> = { laengsseits: 'ablandig', box: 'box-seitenwind', paeckchen: 'paeckchen', boje: 'boje', ablegen: 'vorspring' };

function startLesson(l: HarborLesson, showMe = false, exam = false) {
  if (l.setup.sails && st.boat.motor) { showToast('Segel-Lektionen gehen nur mit einem Segelboot – wähle oben ein anderes Boot.', 'warn'); return; }
  // Segel nach Lektion: gesetzt (Schoten bei der Crew) oder geborgen
  // Lektionen spielen im Übungshafen
  if (st.harbor !== 'uebung') { setHarbor('uebung'); harborSel.set('uebung'); }
  demo.on = showMe && !!PILOTS[l.id];
  demo.halted = false;
  ls.exam = exam && !demo.on;
  zaehle(demo.on ? 'lektion-vorfuehrung' : ls.exam ? 'lektion-pruefung' : 'lektion-start', l.id);
  demo.speed = 1;
  lesson = l;
  setMode('lektion');
  st.task = l.setup.task;
  taskSel.set(st.task);
  // Prüfung: Wind etwas anders als in der Übung (± 20°, ± 25 %), damit man nicht nur auswendig fährt
  const jitter = ls.exam && l.setup.wind.kn > 0;
  st.windKn = Math.round(l.setup.wind.kn * (jitter ? 0.75 + 0.5 * Math.random() : 1)); windSl.set(st.windKn);
  st.windFromDeg = (l.setup.wind.fromDeg + (jitter ? Math.round((Math.random() * 40 - 20) / 5) * 5 : 0) + 360) % 360; dirSl.set(st.windFromDeg);
  st.gust = l.setup.wind.gust ?? st.gust; gustSl.set(st.gust);
  st.currentKn = l.setup.current?.kn ?? 0; curSl.set(st.currentKn);
  if (l.setup.current) st.currentToDeg = l.setup.current.toDeg;
  if (l.setup.crew) { st.crew = l.setup.crew; crewSel.set(String(st.crew)); }
  restart();
  lessonCard.hidden = false;
  renderLesson();
  renderLessonList();
  syncEnvLock();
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
  ls.exam = false;
  lesson = null;
  setupTraffic();
  lessonCard.hidden = true;
  harborView.setTask(harbor.tasks[st.task]);
  mob.reset();
  renderLessonList();
  syncEnvLock();
  renderMobBtn();
}

function lessonApi(): LessonApi {
  const env = environment(simTime);
  const twa = -deg(Math.atan2(Math.sin(env.windFrom - sim.psi), Math.cos(env.windFrom - sim.psi)));
  return { sim, boat: st.boat, p: mp, harbor, mooring, steering: st.steering, turned: ls.turned, sog: Math.hypot(sim.u, sim.v), t: ls.t,
    twa, sheets: { ...st.sheet }, up: { ...st.up }, gybes: { ...gybeStats }, throttle: input.throttle, jibBack: backHeld, mob: mobApi(),
    wet: mooring.wetCount(), fouls: care.fouls, engineDead, order: [...mooring.order], traffic };
}
function mobApi(): LessonApi['mob'] {
  if (!lesson?.setup.mob) return null;
  const m = mob.st, r = mob.rel(sim);
  return { inWater: m.inWater, since: m.since, ring: !m.ring ? 'none' : m.ring.reached ? 'ok' : 'short', bx: r.bx, gap: r.gap, side: r.side, dist: r.dist, propDist: mob.propDist(sim), x: m.x, y: m.y, fell: lesson.setup.mob.side };
}
// Übungsboje in freier Fahrt: Z wirft sie über Bord, X den Rettungsring; geborgen, wenn das Boot neben ihr steht
const drill = { on: false, hold: 0, warnT: 0 };
/** was gerade im Wasser treibt bzw. gleich fällt: Carla (Lektion), Übungsboje (freie Fahrt) oder nichts */
function mobKind(): 'person' | 'buoy' | null { return lesson?.setup.mob ? 'person' : drill.on ? 'buoy' : null; }
function mobLabel() { return mobKind() === 'buoy' ? 'Boje' : MOB_NAME; }
/** Mensch über Bord: Carla fällt zur in der Lektion festgelegten Zeit; danach treibt sie */
function updateMob(dt: number) {
  const cfg = lesson?.setup.mob;
  if (cfg && !mob.st.inWater && !ls.done && !ls.fail && ls.t >= cfg.at) {
    mob.fall(sim, cfg.side);
    sound.splash();
    showToast(`Mensch über Bord! ${MOB_NAME} ist an ${cfg.side > 0 ? 'Backbord' : 'Steuerbord'} ins Wasser gefallen`, 'warn');
    renderLesson();
    renderMobBtn();
  }
  if (!mobKind()) return;
  const env = environment(simTime);
  mob.update(dt, { speed: env.windSpeed, from: env.windFrom }, env.current);
  if (drill.on) checkDrill(dt);
}
/** Übungsboje über Bord (Taste Z) – nicht in Lektionen; ein zweites Mal gibt sie auf */
function dropBuoy() {
  if (lesson) { showToast('In einer Lektion fällt Carla von selbst – die Übungsboje gibt es beim freien Fahren.', 'info'); return; }
  if (drill.on) { drill.on = false; mob.reset(); showToast('Übungsboje aufgegeben', 'info'); renderMobBtn(); return; }
  const side: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  mob.fall(sim, side);
  drill.on = true; drill.hold = 0; drill.warnT = 0;
  sound.splash();
  showToast(`Boje über Bord an ${side > 0 ? 'Backbord' : 'Steuerbord'}! Ring werfen (X), zurück und neben ihr aufstoppen.`, 'warn');
  renderMobBtn();
}
/** Übungsboje: geborgen, wenn sie neben dem Boot liegt und das Boot steht; Warnungen bei Schraube und Überfahren */
function checkDrill(dt: number) {
  const r = mob.rel(sim), L = st.boat.hull.loa, sog = Math.hypot(sim.u, sim.v);
  drill.warnT = Math.max(0, drill.warnT - dt);
  if (!drill.warnT && mob.st.since > 1.5) {
    if (r.gap < -0.1 && sog > 0.8 * KN) { showToast('Boje überfahren – mit einer Person wäre das gefährlich. Langsamer und neben ihr anhalten.', 'warn'); drill.warnT = 5; }
    else if (mob.propDist(sim) < 2.5 && Math.abs(input.throttle) > 0.05) { showToast('Schraube dreht neben der Boje! In ihrer Nähe immer auskuppeln.', 'warn'); drill.warnT = 5; }
  }
  const ok = r.gap > -0.2 && r.gap < 2 && Math.abs(r.bx) < L / 2 - 0.4 && sog < 0.5 * KN && Math.abs(input.throttle) < 0.05;
  drill.hold = ok ? drill.hold + dt : 0;
  if (drill.hold >= 2) {
    sound.chime();
    showToast(`Boje geborgen ✓ – nach ${fmtTime(mob.st.since)} im Wasser`, 'ok');
    drill.on = false;
    mob.reset();
    renderMobBtn();
  }
}
/** Rettungsring werfen (Taste X bzw. Knopf) */
function throwRing() {
  if (!mobKind() || !mob.st.inWater || (lesson && (ls.done || ls.fail))) return;
  const r = mob.throwRing(sim);
  if (!r) return;
  sound.splash();
  if (r === 'ok') showToast(mobKind() === 'buoy' ? 'Der Ring liegt bei der Boje ✓' : `Der Ring liegt bei ${MOB_NAME} – sie hält sich daran fest`, 'ok');
  else showToast('Zu spät – das Boot ist schon zu weit weg, der Ring fällt ins Leere. Schneller werfen!', 'warn');
  renderMobBtn();
  if (lesson) renderLesson();
}

/** Antwort auf die Frage des aktuellen Schritts */
function pickAnswer(i: number) {
  const stp = lesson?.steps[ls.step];
  if (!stp?.ask || ls.done || ls.fail) return;
  const o = stp.ask.options[i];
  if (!o) return;
  if (ls.picked !== null && stp.ask.options[ls.picked].ok) return;
  ls.picked = i; ls.pickedT = 0;
  if (!o.ok) { ls.wrong++; sound.bump(0.2); } else sound.creak();
  renderLesson();
}

/** Nachbesprechung: was gut lief und was nicht – mit Sternen (3 = sauber) */
function grade(): { stars: number; notes: string[] } {
  const notes: string[] = [];
  let stars = 3;
  const hard = maxBump / KN;
  if (bumps === 0) notes.push('✓ ohne Berührung');
  else { notes.push(`${bumps} Berührung${bumps > 1 ? 'en' : ''}, härteste ${fmt(hard)} kn${hard > 0.6 ? ' – zu schnell, unter 0,5 kn bleiben' : ''}`); if (hard > 0.6) stars--; }
  if (care.fouls) { notes.push(`${care.fouls}× Leine in der Schraube`); stars -= 2; }
  else if (care.wetGear > 0.5) { notes.push(`${fmt(care.wetGear, 0)} s eingekuppelt, während eine Leine im Wasser lag`); stars--; }
  else notes.push('✓ nie mit Leine im Wasser eingekuppelt');
  if (ls.wrong) { notes.push(`${ls.wrong} falsche Antwort${ls.wrong > 1 ? 'en' : ''}`); stars--; }
  if (groundings) { notes.push(`${groundings}× aufgelaufen`); stars--; }
  notes.push(`Zeit ${fmtTime(ls.t)}`);
  return { stars: Math.max(1, stars), notes };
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
  if (stp.ask) {
    // Vorführung: kurz nachdenken, dann die richtige Antwort mit Begründung zeigen
    ls.askT += dt;
    if (demo.on && ls.picked === null && ls.askT > 2.5) pickAnswer(stp.ask.options.findIndex((o) => o.ok));
    if (ls.picked !== null && stp.ask.options[ls.picked].ok && (ls.pickedT += dt) > (demo.on ? 6 : 2.5)) ls.hold = Infinity;
  } else if (stp.check(a)) ls.hold += dt; else ls.hold = 0;
  if (ls.hold >= (stp.hold ?? 0.4)) {
    ls.step++; ls.hold = 0; ls.picked = null; ls.pickedT = 0; ls.askT = 0;
    if (demo.on && demo.stops && ls.step < lesson.steps.length) demo.halted = true;
    if (ls.step >= lesson.steps.length) { ls.done = true; sound.chime(); if (!demo.on) zaehle(ls.exam ? 'pruefung-note' : 'lektion-note', `${lesson.id}:${grade().stars}`); showToast(lesson.setup.mob ? `${MOB_NAME} ist wieder da – nach ${fmtTime(mob.st.since)} im Wasser ✓` : `${lesson.title} ✓`, 'ok'); if (!demo.on) { markLessonDone(lesson.id); zaehle('lektion-geschafft', lesson.id, true); } if (lesson.tag === 'Anlegen' || (lesson.tag === 'Segeln' && lesson.setup.task !== 'frei')) { mooringView.cheers = true; mooring.gather = true; } }
    else showToast(`Schritt ${ls.step} ✓`, 'ok');
    renderLesson();
  }
}

/**
 * Start unter Segeln: Aus dem Stand in der Hafeneinfahrt kommt kein Segelboot zurecht. Also vom
 * Startpunkt rückwärts (gegen den Startkurs, meist aus dem Hafen hinaus) ins freie Wasser, Kurs mit
 * Wind von der Seite (60–130°) möglichst nahe am Startkurs, und mit Fahrt.
 */
/** Ablegen unter Segeln: Wind weht vom Land her (ablandig) und reicht zum Segeln */
function canSailOff() {
  if (st.windKn < 4) return false;
  const wf = rad(90 - st.windFromDeg), off = st.boat.hull.beam / 2 + 1.5;
  return [0, 1.5].some((d) => !isWater(sim.x + Math.cos(wf) * (off + d), sim.y + Math.sin(wf) * (off + d)));
}
function sailStart(start: ManeuverState): { sim: ManeuverState; sailable: boolean } {
  const L = st.boat.hull.loa, need = st.boat.hull.draft + 0.6;
  const b = harbor.bounds;
  const free = (x: number, y: number) => x > b.x0 + L && x < b.x1 - L && y > b.y0 + L && y < b.y1 - L && isWater(x, y)
    && (!harbor.depth || depthAt(harbor.depth, x, y) >= need);
  // Rumpf breit genug frei: Mitte und beide Seiten
  const clear = (x: number, y: number, psi: number) => {
    const ox = -Math.sin(psi) * st.boat.hull.beam, oy = Math.cos(psi) * st.boat.hull.beam;
    return free(x, y) && free(x + ox, y + oy) && free(x - ox, y - oy);
  };
  const bx = -Math.cos(start.psi), by = -Math.sin(start.psi);
  let back = 0;
  for (let d = 2; d <= 160; d += 2) { if (!clear(start.x + bx * d, start.y + by * d, start.psi)) break; back = d; }
  back = Math.max(0, Math.min(back - L, 120));
  const x = start.x + bx * back, y = start.y + by * back;
  const windFrom = rad(90 - st.windFromDeg);
  // Kurs: zum Hafen hin (höchstens 75° neben dem Einlaufkurs), segelbar (45–165° zum Wind) und mit
  // reichlich tiefem Wasser voraus – in einer Rinne sonst nach einer halben Minute im Flach.
  const runNeed = Math.max(8 * L, 60);
  for (let k = 0; k <= 30; k++) {
    const cand = start.psi + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * rad(5);
    const twa = Math.abs(Math.atan2(Math.sin(windFrom - cand), Math.cos(windFrom - cand)));
    if (twa < rad(45) || twa > rad(165)) continue;
    let run = 0;
    for (let d = 2; d <= runNeed; d += 2) { if (!clear(x + Math.cos(cand) * d, y + Math.sin(cand) * d, cand)) break; run = d; }
    if (run >= runNeed - 2) return { sim: { ...start, x, y, psi: cand, u: 3.5 * KN, v: 0, r: 0, heel: 0 }, sailable: true };
  }
  // Kein segelbarer Kurs zum Hafen (Gegenwind in der Einfahrt): unter Motor mit Fahrt auf dem Einlaufkurs
  return { sim: { ...start, x, y, u: 3 * KN, v: 0, r: 0, heel: 0, throttle: MOTOR_START }, sailable: false };
}
/** Gashebel beim Einlaufen unter Motor (kein segelbarer Kurs zum Hafen) */
const MOTOR_START = 0.4;

// Gegenverkehr (Lektion): ein Boot, das eine feste Linie fährt
let traffic: Traffic | null = null;
let trafficGroup: THREE.Group | null = null;
function setupTraffic() {
  if (trafficGroup) { stage.scene.remove(trafficGroup); disposeGroup(trafficGroup); trafficGroup = null; }
  const cfg = lesson?.setup.traffic;
  traffic = null;
  if (!cfg) return;
  const b = findBoat(cfg.boat) && cfg.boat !== st.boat.id ? findBoat(cfg.boat)! : findBoat('contessa32')!;
  traffic = new Traffic(b, cfg);
  trafficGroup = buildMooredBoat(b);
  stage.scene.add(trafficGroup);
  placeBoat(trafficGroup, traffic.x, traffic.y, traffic.psi);
}
/** Hindernisse für die Physik: der Hafen und ggf. das entgegenkommende Boot */
const obstacles = () => (traffic ? [...harbor.obstacles, traffic.obstacle] : harbor.obstacles);

function restart() {
  const lz = lesson?.setup.zone?.(harbor, st.boat);
  sim = lesson?.setup.start ? lesson.setup.start(harbor, st.boat) : { ...harbor.tasks[st.task].start };
  // Segelboote starten mit gesetzten Segeln vor dem Hafen in Fahrt – so bleibt Zeit, sie vor der Einfahrt
  // zu bergen. Ablegen beginnt am Kai: unter Segeln nur, wenn der Wind vom Land weht. Lektionen nach Thema.
  const task = harbor.tasks[st.task];
  const sailsUp = lesson ? !!lesson.setup.sails : !st.boat.motor && (!task.startLines || canSailOff());
  resetSails(sailsUp);
  applySails();
  let motorIn = false;
  if (mp.sails && !lesson && !task.startLines) {
    const ss = sailStart(sim);
    sim = ss.sim;
    if (!ss.sailable) { motorIn = true; resetSails(false); applySails(); showToast('Gegenwind in der Einfahrt: kein segelbarer Kurs zum Hafen. Die Segel sind geborgen, du läufst unter Motor ein.', 'info'); }
  }
  if (!lesson && !st.boat.motor && task.startLines && !sailsUp) showToast('Segel geborgen: Bei diesem Wind kommst du unter Segeln nicht vom Kai weg. Leg unter Motor ab und setz sie draußen – im Wind (H, O, J).', 'info');
  gybeLee = 0; gybeStats.clean = 0; gybeStats.crash = 0;
  mob.reset();
  drill.on = false;
  jibLatched = false;
  backBtn.classList.remove('latched');
  harborView.setZone(lesson ? (lz ?? harbor.tasks[st.task].zone ?? null) : (harbor.tasks[st.task].zone ?? null));
  Object.assign(ls, { step: 0, hold: 0, t: 0, turned: 0, lastPsi: sim.psi, done: false, fail: null, picked: null, pickedT: 0, askT: 0, wrong: 0 });
  demo.halted = false;
  demo.mem = { windFrom: rad(90 - st.windFromDeg) };
  mooring.reset(harbor.tasks[st.task], sim, st.crew);
  for (const f of lesson?.setup.fixed ?? []) mooring.fastNow(f.id, f.side, f.slip);
  setupTraffic();
  mooringView.rebuild(mooring, st.boat);
  buildMooringUI();
  crewWarned = false;
  input.throttle = 0; input.rudder = 0;
  simTime = 0; bumps = 0; maxBump = 0; doneTimer = 0; finished = false; aground = false; groundings = 0;
  engineDead = false; care.wetGear = 0; care.fouls = 0; care.warnT = 0; renderFoul();
  mooringView.cheers = false;
  track.reset();
  taskText.textContent = harbor.tasks[st.task].text;
  resultBox.hidden = true;
  helm.throttle.set(0); helm.rudder.set(0);
  if (lesson?.setup.throttle) { input.throttle = lesson.setup.throttle; helm.throttle.set(input.throttle); }
  if (motorIn) { input.throttle = MOTOR_START; helm.throttle.set(MOTOR_START); }
  snapCamera();
  if (lesson) renderLesson();
  renderBoatSummary();
  renderMobBtn();
}

function setBoat(b: BoatPreset) {
  st.boat = cloneBoat(b);
  st.steering = steeringOf(st.boat);
  steerSel.set(st.steering);
  buildRudderControl();
  mp = buildManeuverParams(st.boat);
  renderLessonList();
  applySails();
  rebuildHarbor();
  mooring = new Mooring(mp, harbor, st.crew);
  rebuildBoat();
  restart();
  renderBoatInfo();
  depthHint();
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
  const dg = harbor.depth;
  return { windSpeed: speed, windFrom: dir, current: [c * Math.cos(cTo), c * Math.sin(cTo)], depthAt: dg ? (x, y) => depthAt(dg, x, y) : undefined };
}

// ── Steuerung ─────────────────────────────────────────────────────────
const keys = new Set<string>();
let throttleDetent = false; // Hebel ist beim Durchfahren in Neutral eingerastet
// Fokus zurück an die Steuerung: nach einer Auswahl in Listen/Schiebern und bei jedem Klick in die Ansicht
// (die Kamerasteuerung fängt den Klick ab, sonst bliebe der Fokus in der Liste und die Tasten wirkten nicht)
function releaseFocus() {
  const a = document.activeElement as HTMLElement | null;
  if (a && a.matches('select, input[type=range], input[type=checkbox], button')) a.blur();
}
document.addEventListener('change', (e) => { if ((e.target as HTMLElement).matches('select, input[type=range], input[type=checkbox]')) (e.target as HTMLElement).blur(); });
stage.renderer.domElement.addEventListener('pointerdown', releaseFocus, { capture: true });
document.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b && e.detail > 0) b.blur(); }); // nur Mausklicks, Tastaturbedienung behält den Fokus
window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).closest('input:not([type=range]):not([type=checkbox]), select, textarea')) return;
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (e.repeat) { keys.add(k); return; }
  keys.add(k);
  if (k === ' ' || k === 'n') { input.throttle = 0; helm.throttle.set(0); }
  if (k === 'm') { input.rudder = 0; helm.rudder.set(0); }
  if (k === 'p') setPaused(!st.paused);
  if (k === 't') setSound(!sound.enabled);
  if (k === 'r') restart();
  if (k === 'x') throwRing();
  if (k === 'z') dropBuoy();
  if (k === 'c') cDown = performance.now();
  if (k === '1') setCam('oben');
  if (k === '2') setCam('achtern');
  if (k === '3') setCam('frei');
  // Wind: , / . schwächer/stärker, K / L Richtung 10° gegen/mit dem Uhrzeigersinn
  if (k === ',') setWindKn(st.windKn - 1);
  if (k === '.') setWindKn(st.windKn + 1);
  if (k === 'k') setWindFrom(st.windFromDeg - 10);
  if (k === 'l') setWindFrom(st.windFromDeg + 10);
  if (!st.boat.motor && k === 'h') toggleSail('main');
  if (!st.boat.motor && k === 'j') toggleSail('head');
  if (!st.boat.motor && k === 'o' && hasMizzen()) toggleSail('mizzen');
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys.delete(k);
  if (['arrowup', 'arrowdown', 'w', 's'].includes(k)) throttleDetent = false;
  // C kurz antippen: Fock back belegen bzw. wieder freigeben (gedrückt halten wie bisher)
  if (k === 'c' && mp.sails && performance.now() - cDown < 250) setJibLatch(!jibLatched);
});
window.addEventListener('blur', () => keys.clear());

let bowByKey = false;
function applyKeys(dt: number) {
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  if (demo.on) {
    if (up || down || ['arrowleft', 'arrowright', 'a', 'd', 'q', 'e'].some((k) => keys.has(k))) takeOver();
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
  // Bugstrahlruder: Q Bug nach Bb, E Bug nach Stb, solange gedrückt
  const kb = mp.bowThrust > 0 ? (keys.has('q') ? 1 : 0) - (keys.has('e') ? 1 : 0) : 0;
  if (kb || bowByKey) { input.bow = kb; bowByKey = kb !== 0; }
  // Schoten: G/B Groß dicht/fieren, F/V Fock dicht/fieren, C Fock back (gedrückt halten)
  if (mp.sails) {
    const dm = (keys.has('b') ? 1 : 0) - (keys.has('g') ? 1 : 0);
    const dh = (keys.has('v') ? 1 : 0) - (keys.has('f') ? 1 : 0);
    const dz = (keys.has('i') ? 1 : 0) - (keys.has('u') ? 1 : 0);
    if (dm || sheetHold.main) trimSheet('main', (dm || sheetHold.main) * SHEET_RATE * dt);
    if (dh || sheetHold.head) trimSheet('head', (dh || sheetHold.head) * SHEET_RATE * dt);
    if (dz || sheetHold.mizzen) trimSheet('mizzen', (dz || sheetHold.mizzen) * SHEET_RATE * dt);
    backHeld = keys.has('c') || backBtnHeld || jibLatched;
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
  // bei der Leinenarbeit (Klampe gewählt) näher heran, damit Klampen und Poller gut zu treffen sind
  if (st.cam === 'oben') return { pos: p.clone().add(new THREE.Vector3(0, deckSel ? Math.max(22, L * 2.4) : Math.max(55, L * 5.5), deckSel ? 3 : 6)), tgt: p };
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
// Auf dem Smartphone kurze Beschriftungen („Oben“ statt „Von oben“), siehe .lbl-long/.lbl-short
camSeg.root.querySelectorAll('button').forEach((b) => { const t = b.textContent ?? ''; b.replaceChildren(...longShort(t, t.replace(/^Von (\w)/, (_, c: string) => c.toUpperCase()))); });
const pauseBtn = el('button', { type: 'button', class: 'ghost' });
const helpBtn = el('a', { class: 'ghost applink only-mouse', href: `${LINKS.hilfe}#hafen`, target: '_blank', rel: 'noopener', title: 'Tastaturbelegung (neuer Tab)' }, '?');
pauseBtn.addEventListener('click', () => setPaused(!st.paused));
// Ton: Schalter in der Kopfleiste und Taste T, gespeichert im Browser
const sound = new HarborSound(localStorage.getItem('hafen.ton') !== 'aus');
const soundBtn = el('button', { type: 'button', class: 'ghost', title: 'Ton ein/aus (T)' });
function renderSoundBtn() { soundBtn.textContent = sound.enabled ? '🔊' : '🔇'; }
function setSound(on: boolean) { sound.setEnabled(on); sound.start(); localStorage.setItem('hafen.ton', on ? 'an' : 'aus'); renderSoundBtn(); }
renderSoundBtn();
soundBtn.addEventListener('click', () => setSound(!sound.enabled));
// Browser erlauben Ton erst nach einer Bedienung
for (const ev of ['pointerdown', 'keydown'] as const) window.addEventListener(ev, () => sound.start(), { capture: true });
function setPaused(p: boolean) { st.paused = p; pauseBtn.replaceChildren(p ? '▶' : '⏸', el('span', { class: 'tb-lbl' }, p ? ' Weiter' : ' Pause')); }
topbar.append(
  el('div', { class: 'brand' }, el('span', { class: 'logo' }, '⚓'), el('div', {}, el('b', {}, 'Hafenkino'), el('small', {}, 'An- und Ablegen, Manövrieren'))),
  camSeg.root, el('div', { class: 'grow' }), soundBtn, helpBtn, pauseBtn,
);
topbar.prepend(siteNav('hafen', () => st.boat.id));

// Linkes Panel: Boot, Aufgabe, Wind, Strom
const left = document.getElementById('left')!;
const body = el('div', { class: 'panel-body' });
left.append(body);
const boatSel = select('Boot', HARBOR_BOATS.map((b) => [b.id, b.name] as [string, string]), st.boat.id, (id) => setBoat(findBoat(id, HARBOR_BOATS)!));
const harborSel = select('Hafen', [['uebung', 'Übungshafen'], ...PLANS.map((p) => [p.id, `${p.name} (DK)`] as [string, string])], st.harbor, (id) => setHarbor(id));
function setHarbor(id: string) {
  st.harbor = id;
  zaehle('hafen', id);
  if (lesson) endLesson();
  rebuildHarbor();
  mooring.h = harbor;
  if (!harbor.available.includes(st.task)) st.task = harbor.available[0];
  syncTaskOptions();
  taskSel.set(st.task);
  harborView.setTask(harbor.tasks[st.task]);
  restart();
  depthHint();
  const u = new URL(location.href);
  if (id === 'uebung') u.searchParams.delete('hafen'); else u.searchParams.set('hafen', id);
  history.replaceState(null, '', u);
}
function syncTaskOptions() {
  for (const o of taskSel.root.querySelectorAll('option')) {
    // „Freies Fahren“ ist ein eigener Modus (Reiter oben), nicht in der Aufgabenliste
    const ok = harbor.available.includes(o.value as TaskId) && o.value !== 'frei';
    o.hidden = !ok; o.disabled = !ok;
  }
  attribution.hidden = !harbor.attribution;
  taskDemoBtn.hidden = !TASK_DEMO[st.task];
}
const attribution = el('p', { class: 'attribution' }, 'Kartendaten © ', el('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, 'OpenStreetMap-Mitwirkende'), ' (ODbL); Boxen und Nachbarboote erzeugt. Tiefen: ',
  el('a', { href: 'https://emodnet.ec.europa.eu/en/bathymetry', target: '_blank', rel: 'noopener' }, 'EMODnet Bathymetry'), ', im Hafen und in den Rinnen Richtwerte – nicht zur Navigation.');
/** Hinweis, wenn der Hafen für den Tiefgang knapp ist */
function depthHint() {
  const d = harbor.depth?.harbourDepth;
  if (d !== undefined && st.boat.hull.draft > d - 0.3) showToast(`${harbor.name}: nur etwa ${fmt(d)} m Wassertiefe – mit ${fmt(st.boat.hull.draft)} m Tiefgang wird es ${st.boat.hull.draft >= d ? 'nichts' : 'knapp'}.`, 'warn');
}
const taskSel = select<TaskId>('Aufgabe', [['laengsseits', 'Längsseits an den Kai'], ['box', 'In die Box'], ['paeckchen', 'Ins Päckchen'], ['boje', 'An die Mooringboje'], ['ablegen', 'Ablegen vom Kai'], ['frei', 'Freies Fahren']], st.task, (t) => {
  st.task = t;
  if (t !== 'frei') { lastTask = t; zaehle('aufgabe-start', t); }
  taskDemoBtn.hidden = !TASK_DEMO[t];
  if (lesson) endLesson();
  harborView.setTask(harbor.tasks[t]);
  restart();
});
const taskText = el('p', { class: 'task-text' });
const steerSel = select<Steering>('Steuerung', [['rad', 'Rad'], ['pinne', 'Pinne']], st.steering, (v) => {
  st.steering = v;
  buildRudderControl();
  rebuildBoat();
  renderBoatSummary();
});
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
// Boot und Hafen als eine Zeile, aufklappbar – man stellt sie selten um
const boatSummary = el('summary', {});
const boatBox = el('details', { class: 'boatbox' }, boatSummary,
  el('div', { class: 'boatbox-body' }, boatSel.root, steerSel.root, crewSel.root));
harborSel.root.classList.add('harbor-pick');
function renderBoatSummary() {
  const extra = [st.steering === 'rad' ? 'Rad' : 'Pinne', `${st.crew} Crew`];
  if (st.boat.hull.bowThruster) extra.push('Bugstrahlruder');
  boatSummary.replaceChildren(
    el('div', { class: 'bs-main' }, el('b', {}, st.boat.name), el('small', {}, extra.join(' · '))),
    el('span', { class: 'bs-edit' }, 'ändern'),
  );
}
// Lektionen: Liste links (nach Thema, einklappbar, mit Häkchen für geschafft), Karte mit Schritten oben in der Mitte
const DONE_KEY = 'hafen.lektionen.geschafft';
function lessonsDone(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]') as string[]); } catch { return new Set(); }
}
function markLessonDone(id: string) {
  const d = lessonsDone();
  if (d.has(id)) return;
  d.add(id);
  try { localStorage.setItem(DONE_KEY, JSON.stringify([...d])); } catch { /* privater Modus */ }
  renderLessonList();
}
const lessonList = el('div', { class: 'lesson-list' });
/** offene Gruppen merken, damit das Neuzeichnen nichts zuklappt */
const openTags = new Set<string>();
function renderLessonList() {
  const done = lessonsDone();
  if (lesson) openTags.add(lesson.tag);
  lessonList.replaceChildren(...LESSON_TAGS.map((tag) => {
    const ls = HARBOR_LESSONS.filter((x) => x.tag === tag);
    const n = ls.filter((x) => done.has(x.id)).length;
    const g = el('details', { class: 'lgroup' }, el('summary', {}, el('span', {}, tag), el('small', {}, `${n} / ${ls.length}`)));
    g.open = openTags.has(tag);
    g.addEventListener('toggle', () => { if (g.open) openTags.add(tag); else openTags.delete(tag); });
    for (const l of ls) {
      const blocked = !!(l.setup.sails && st.boat.motor);
      const go = el('button', { type: 'button', class: 'lgo', title: blocked ? 'Nur mit einem Segelboot' : 'Lektion starten und selbst fahren' },
        el('span', { class: 'mark' }, done.has(l.id) ? '✓' : ''), l.title);
      go.disabled = blocked;
      go.addEventListener('click', () => startLesson(l));
      const row = el('div', { class: `lesrow${lesson?.id === l.id ? ' on' : ''}${done.has(l.id) ? ' done' : ''}` }, go);
      if (PILOTS[l.id]) {
        const show = el('button', { type: 'button', class: 'ldemo', title: 'Vorführen: Das Boot fährt die Lektion selbst, mit Erklärung' }, '▶');
        show.disabled = blocked;
        show.addEventListener('click', () => startLesson(l, true));
        row.append(show);
      }
      g.append(row);
    }
    return g;
  }));
}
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
/** Lektionen mit einem Abschnitt „kurz erklärt“ auf der Hilfeseite */
const THEORY = new Set(['mittelklampe', 'kraeftedreieck', 'slip-ablegen', 'verholen', 'wenden-dalben', 'liegeplatz', 'leinen-reihenfolge', 'ankern', 'muring', 'gegenverkehr']);
/** Lektionskarte klein: nur Kopf und aktueller Schritt (gespeichert; auf dem Smartphone anfangs klein) */
let lessonMini = (localStorage.getItem('hafen.lektion.klein') ?? (window.innerWidth < 900 ? '1' : '0')) === '1';
function renderLesson() {
  if (!lesson) return;
  const a = lessonApi();
  const again = el('button', { type: 'button', class: 'ghost' }, '↺ Lektion neu');
  again.addEventListener('click', () => restart());
  const end = el('button', { type: 'button', class: 'ghost' }, 'Beenden');
  end.addEventListener('click', endLesson);
  const fold = el('button', { type: 'button', class: 'ghost fold', title: lessonMini ? 'Lektion ganz zeigen' : 'Nur den aktuellen Schritt zeigen – mehr Sicht' }, lessonMini ? '▾' : '▴');
  fold.addEventListener('click', () => { lessonMini = !lessonMini; localStorage.setItem('hafen.lektion.klein', lessonMini ? '1' : '0'); renderLesson(); });
  lessonCard.classList.toggle('mini', lessonMini);
  const head: Node[] = [el('span', { class: 'tag' }, lesson.tag), el('b', {}, lesson.title), el('div', { class: 'grow' }), fold];
  if (demo.on) {
    const speed = segmented<string>([['1', '1×'], ['2', '2×'], ['4', '4×']], String(demo.speed), (v) => { demo.speed = Number(v); }, 'demo-speed');
    const take = el('button', { type: 'button', class: 'ghost', title: 'Die Vorführung endet, du steuerst ab hier selbst weiter' }, 'Übernehmen');
    take.addEventListener('click', takeOver);
    head.splice(1, 0, el('span', { class: 'tag demo' }, 'Vorführung'));
    head.push(speed.root, take, end);
  } else {
    const show = el('button', { type: 'button', class: 'ghost', title: 'Das Boot fährt die Lektion selbst vor' }, '▶ Vorführen');
    show.addEventListener('click', () => startLesson(lesson!, true));
    const exam = el('button', { type: 'button', class: `ghost${ls.exam ? ' on' : ''}`, title: ls.exam ? 'Zurück zur Übung mit Anleitung' : 'Prüfung: ohne Anleitung, Wind etwas anders, mit Bewertung am Ende' }, ls.exam ? 'Übung' : '🎓 Prüfung');
    exam.addEventListener('click', () => startLesson(lesson!, false, !ls.exam));
    if (ls.exam) head.splice(1, 0, el('span', { class: 'tag exam' }, 'Prüfung'));
    head.push(...(PILOTS[lesson.id] ? [show] : []), exam, again, end);
  }
  // Prüfung: Schritte ohne Anleitung – nur Fragen und das, was schon geschafft ist
  const stepText = (st0: HarborLesson['steps'][number], i: number) => (ls.exam && i >= ls.step && !st0.ask ? `Schritt ${i + 1}` : st0.text(a));
  const steps = el('ol', { class: 'steps' }, ...lesson.steps.map((s0, i) => el('li', { class: i < ls.step ? 'done' : i === ls.step && !ls.done ? 'now' : '' }, stepText(s0, i))));
  const parts: Node[] = [
    el('div', { class: 'lesson-head' }, ...head),
    el('p', { class: 'intro' }, lesson.intro(a), ...(THEORY.has(lesson.id) ? [' ', el('a', { href: `${LINKS.hilfe}#lektion-${lesson.id}`, target: '_blank', rel: 'noopener', class: 'theory' }, 'Kurz erklärt ↗')] : [])),
    steps,
  ];
  // Frage im aktuellen Schritt: Antworten als Knöpfe, nach der Wahl die Begründung
  const cur = lesson.steps[ls.step];
  if (cur?.ask && !ls.done && !ls.fail) {
    const opts = el('div', { class: 'ask' }, ...cur.ask.options.map((o, i) => {
      const b = el('button', { type: 'button', class: `ghost askopt${ls.picked === i ? (o.ok ? ' right' : ' wrong') : ''}` }, o.text) as HTMLButtonElement;
      b.disabled = demo.on || (ls.picked !== null && cur.ask!.options[ls.picked].ok);
      b.addEventListener('click', () => pickAnswer(i));
      return b;
    }));
    parts.push(opts);
    if (ls.picked !== null) { const o = cur.ask.options[ls.picked]; parts.push(el('p', { class: o.ok ? 'outro' : 'fail' }, o.ok ? '✓ ' : '✗ ', o.why)); }
  }
  if (ls.fail) parts.push(el('p', { class: 'fail' }, ls.fail));
  if (ls.done) {
    parts.push(el('p', { class: 'outro' }, '✓ ', lesson.outro));
    if (!demo.on) {
      const g = grade();
      parts.push(el('div', { class: 'debrief' }, el('b', {}, `Nachbesprechung ${'★'.repeat(g.stars)}${'☆'.repeat(3 - g.stars)}`), el('ul', {}, ...g.notes.map((n) => el('li', {}, n)))));
    }
  }
  if (demo.on) {
    parts.push(demoLine);
    const stops = toggle('Nach jedem Schritt anhalten', demo.stops, (v) => { demo.stops = v; localStorage.setItem('hafen.vorfuehrung.halt', v ? 'an' : 'aus'); if (!v) demo.halted = false; });
    if (demo.halted && !ls.done && !ls.fail) {
      const go = el('button', { type: 'button', class: 'primary' }, '▶ weiter');
      go.addEventListener('click', () => { demo.halted = false; renderLesson(); });
      parts.push(el('div', { class: 'halt' }, el('span', {}, `Schritt ${ls.step} geschafft. Als Nächstes: `, el('b', {}, lesson.steps[ls.step].text(a))), go));
    }
    parts.push(stops.root);
    if (ls.done || ls.fail) {
      const now = el('button', { type: 'button', class: 'primary' }, '▶ Jetzt du');
      now.addEventListener('click', () => startLesson(lesson!, false));
      parts.push(el('div', { class: 'btnrow' }, now));
    }
  }
  lessonCard.replaceChildren(...parts);
}
// Mensch über Bord: ein Knopf im Bild (Boje über Bord / Ring werfen) und ein Schild, wo die Person treibt
const mobBtn = el('button', { type: 'button', id: 'mobbtn', class: 'primary' });
mobBtn.addEventListener('click', () => {
  if (mobKind() && mob.st.inWater && !mob.st.ring) throwRing();
  else dropBuoy();
});
document.getElementById('app')!.append(mobBtn);
function renderMobBtn() {
  const k = mobKind(), inWater = !!k && mob.st.inWater;
  let txt = '';
  if (inWater && !mob.st.ring && !(lesson && (ls.done || ls.fail))) txt = '🛟 Rettungsring werfen (X)';
  else if (!lesson) txt = drill.on ? '✕ Übungsboje aufgeben (Z)' : '🛟 Boje über Bord (Z)';
  mobBtn.hidden = !txt;
  mobBtn.textContent = txt;
  // ruhig, solange nichts drängt; auffällig, wenn der Ring geworfen werden muss
  mobBtn.classList.toggle('quiet', !inWater || !!mob.st.ring);
}
const mobTag = el('div', { id: 'mobtag' }, el('span', { class: 'arrow' }, '▼'), el('span', { class: 'txt' }));
mobTag.hidden = true;
document.getElementById('app')!.append(mobTag);
const tagV = new THREE.Vector3();
/** Schild über der Person (bzw. am Bildrand mit Pfeil, wenn sie außerhalb liegt): Name, Abstand, Uhrzeit-Peilung */
function updateMobTag() {
  const k = mobKind();
  if (!k || !mob.st.inWater) { mobTag.hidden = true; return; }
  mobTag.hidden = false;
  const m = mob.st, dx = m.x - sim.x, dy = m.y - sim.y, dist = Math.hypot(dx, dy);
  // Peilung wie an Bord: 12 Uhr voraus, 3 Uhr Steuerbord querab, 6 Uhr achteraus
  const rb = Math.atan2(Math.sin(Math.atan2(dy, dx) - sim.psi), Math.cos(Math.atan2(dy, dx) - sim.psi));
  const hour = ((Math.round(-deg(rb) / 30) % 12) + 12) % 12 || 12;
  (mobTag.lastChild as HTMLElement).textContent = `${mobLabel()} · ${Math.round(dist)} m · ${hour} Uhr`;
  const r = stage.renderer.domElement.getBoundingClientRect();
  tagV.set(m.x, 0.8, -m.y).project(stage.camera);
  const behind = tagV.z > 1;
  let sx = (tagV.x + 1) / 2 * r.width, sy = (1 - tagV.y) / 2 * r.height;
  if (behind) { sx = r.width - sx; sy = r.height * 2; }
  // freier Bereich: unter Kopfleiste und Anzeigen, über dem Steuer
  const compact = document.body.classList.contains('compact');
  const top = 120, bottom = r.height - (compact ? helmEl.offsetHeight + 70 : 130), left = 70, right = r.width - 70;
  const inside = !behind && sx > left && sx < right && sy > top && sy < bottom;
  const arrow = mobTag.firstChild as HTMLElement;
  if (inside) {
    mobTag.classList.remove('edge');
    mobTag.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;
    arrow.style.transform = '';
    return;
  }
  // außerhalb: vom Bildmittelpunkt in ihre Richtung bis an den Rand des freien Bereichs
  const cx = (left + right) / 2, cy = (top + bottom) / 2, ax = sx - cx, ay = sy - cy;
  const kx = ax ? ((ax > 0 ? right : left) - cx) / ax : Infinity, ky = ay ? ((ay > 0 ? bottom : top) - cy) / ay : Infinity;
  const f = Math.min(kx, ky);
  mobTag.classList.add('edge');
  mobTag.style.transform = `translate(${cx + ax * f}px, ${cy + ay * f}px) translate(-50%, -50%)`;
  arrow.style.transform = `rotate(${Math.atan2(ay, ax) - Math.PI / 2}rad)`;
}

// Modus oben: frei fahren, Aufgabe, Lektion – gezeigt wird nur, was dazugehört
type Mode = 'frei' | 'aufgabe' | 'lektion';
let mode: Mode = st.task === 'frei' ? 'frei' : 'aufgabe';
/** zuletzt gewählte Aufgabe (zum Zurückwechseln aus „Frei“) */
let lastTask: TaskId = st.task === 'frei' ? 'laengsseits' : st.task;
const modeTabs = tabs([['frei', 'Frei fahren'], ['aufgabe', 'Aufgabe'], ['lektion', 'Lektion']], (id) => switchMode(id as Mode), mode);
modeTabs.root.classList.add('modetabs');
left.prepend(modeTabs.root);
const freeSect = section('Frei fahren', el('p', { class: 'task-text' }, 'Ohne Aufgabe: Probier aus, wie das Boot auf Ruder, Gas und Wind reagiert – z. B. den Radeffekt achteraus oder wie weit es aufstoppt. Segelboote starten unter Segeln vor dem Hafen; Segel bergen, Motor und Bugstrahlruder gehen jederzeit.'),
  el('div', { class: 'btnrow' }, el('button', { type: 'button', class: 'primary' }, '↺ Neu starten')));
freeSect.querySelector('button')!.addEventListener('click', restart);
const taskSect = section('Aufgabe', taskSel.root, taskText, resultBox, el('div', { class: 'btnrow' }, restartBtn, taskDemoBtn));
const lessonSect = section('Lektionen', lessonList);
// Umwelt: Wind immer sichtbar, Böen und Strom eingeklappt; in einer Lektion legt die Lektion alles fest
const envNote = el('p', { class: 'env-note' });
const envMore = el('details', { class: 'more' }, el('summary', {}, 'Böen und Strom'),
  gustSl.root, curSl.root,
  slider({ label: 'Strom setzt nach', min: 0, max: 355, step: 5, value: st.currentToDeg, fmt: (v) => `${v}° ${compassName(v)}`, onInput: (v) => { st.currentToDeg = v; } }).root);
const envCtl = el('div', {}, windSl.root, dirSl.root, envMore);
const envSect = section('Wind und Strom', compassCanvas, envNote, envCtl);
function syncEnvLock() {
  const locked = !!lesson;
  envCtl.hidden = locked;
  envNote.hidden = !locked;
  if (lesson) {
    const w = lesson.setup.wind;
    envNote.textContent = w.kn ? `Wind ${w.kn} kn aus ${compassName(w.fromDeg)} – legt die Lektion fest.` : 'Kein Wind – legt die Lektion fest.';
  }
}
function setMode(m: Mode) {
  mode = m;
  modeTabs.set(m);
  freeSect.hidden = m !== 'frei';
  taskSect.hidden = m !== 'aufgabe';
  lessonSect.hidden = m !== 'lektion';
}
function switchMode(m: Mode) {
  if (m === mode) return;
  zaehle('modus', m);
  if (m !== 'lektion' && lesson) endLesson();
  if (m === 'frei') {
    if (st.task !== 'frei') lastTask = st.task;
    st.task = 'frei';
  } else if (m === 'aufgabe') {
    st.task = harbor.available.includes(lastTask) && lastTask !== 'frei' ? lastTask : (harbor.available.find((t) => t !== 'frei') ?? 'frei');
    zaehle('aufgabe-start', st.task);
  }
  setMode(m);
  if (m !== 'lektion') { taskSel.set(st.task); harborView.setTask(harbor.tasks[st.task]); restart(); }
  else renderLessonList();
}
body.append(boatBox, harborSel.root, freeSect, taskSect, lessonSect, envSect, attribution);
setMode(mode);
renderLessonList();
syncEnvLock();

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
    el('li', {}, el('b', {}, 'Wer'), ' und ', el('b', {}, 'Wohin'), ' (optional, vor „fest“): ', el('i', {}, 'auto'), ' nimmt, wer frei ist – oder du bestimmst die Person. „wählen“ markiert alle erreichbaren Dalben, Klampen, Poller und Bojen mit blauen Ringen; ein Klick auf einen Ring legt den Festpunkt fest (goldener Ring). Dann „fest“.'),
    el('li', {}, 'Ist die Leine fest: ', el('b', {}, '− dichtholen'), ' bzw. ', el('b', {}, '+ fieren'), ' gedrückt halten.'),
    el('li', {}, 'Was gerade passiert und warum etwas nicht geht, steht direkt unter der Leine.'),
    el('li', {}, el('b', {}, 'Mittelleine'), ' und ', el('b', {}, 'Bucht'), ' (Heck um den Poller zur Mittelklampe, „Kräftedreieck“) gehen von der Mittelklampe. Slip und Bucht laufen um den Festpunkt zurück an Bord.'),
    el('li', {}, 'Losgeworfene Leinen treiben im Wasser, bis jemand an Bord sie einholt. Wer vorher einkuppelt, riskiert eine Leine in der Schraube (Modell).'),
    el('li', {}, el('b', {}, 'umlegen'), ': Ist die Leine fest und jemand an Land, bringt diese Person sie zum gewählten Festpunkt („Wohin“) – so verholt man das Boot.'),
    el('li', {}, 'Direkt im Bild: Klampe am Boot antippen, dann den Festpunkt – kürzer geht es nicht. „Von oben“ zoomt dafür heran.'),
  ));
right.append(section('Leinen', crewHelp, linesBox), section('Crew', crewBox), section('Antrieb', boatInfo), section('Kräfte jetzt', toggle('Kraftpfeile im Bild', st.showForces, (v) => { st.showForces = v; }).root, forceBox), section('Gut zu wissen', el('p', { class: 'hint' },
  'Der Radeffekt ist achteraus am stärksten und verschwindet mit zunehmender Fahrt. Ruder wirkt ohne Fahrt durchs Wasser nur im Schraubenstrahl, also nur bei eingekuppeltem Gang voraus. Bei wenig Fahrt treibt der Bug zuerst ab: Der Windangriffspunkt liegt vor dem Lateraldruckpunkt. ',
  el('br'), el('br'),
  'Eindampfen in die Vorspring: Spring belegt, langsam voraus, Ruder zum Kai – das Heck schwenkt ab. In die Achterspring: langsam zurück, der Bug schwenkt ab. Leinen auf Slip (↺) lassen sich von Bord loswerfen.',
)));

// Leinen- und Crew-Bedienung: Zeilen einmal bauen, Texte laufend aktualisieren
let hauling: { id: LineId; dir: number } | null = null;
window.addEventListener('pointerup', () => { hauling = null; });
interface LineRow {
  root: HTMLElement; state: HTMLElement; btn: HTMLButtonElement;
  cfg: HTMLElement; whoBtns: HTMLButtonElement[]; target: HTMLButtonElement; clear: HTMLButtonElement;
  haul: HTMLElement; note: HTMLElement; noteUntil: number; shiftBtn: HTMLButtonElement;
}
const lineRows = new Map<LineId, LineRow>();
/** vom Skipper gewählt: wer die Leine bringt (null = wer frei ist) */
const lineWho = new Map<LineId, number | null>();
/** vom Skipper gewählt: Festpunkt (null = die Crew sucht selbst) */
const lineTarget = new Map<LineId, ShorePoint | null>();
/** Rückmeldung direkt an der Leine (bleibt ein paar Sekunden stehen) */
function lineNote(id: LineId, text: string, kind: 'warn' | 'ok' | 'info' = 'warn', ms = 5000) {
  const r = lineRows.get(id);
  if (!r) return;
  r.note.textContent = text; r.note.className = `lnote ${kind}`; r.noteUntil = performance.now() + ms;
}

// Festpunkt in der 3D-Ansicht wählen: alle erreichbaren Punkte bekommen einen Ring, der Klick nimmt den nächsten
let aiming: LineId | null = null;
let aimCands: ShorePoint[] = [];
const KIND_LABEL: Record<ShorePoint['kind'], string> = { dalbe: 'Dalben', klampe: 'Klampe', poller: 'Poller', boje: 'Boje', anker: 'Anker', muring: 'Muring' };
const aimMarker = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.12, 8, 28), new THREE.MeshBasicMaterial({ color: '#ffd23f', depthTest: false }));
aimMarker.rotation.x = -Math.PI / 2; aimMarker.renderOrder = 10; aimMarker.visible = false;
stage.scene.add(aimMarker);
const ringGeo = new THREE.TorusGeometry(0.5, 0.07, 6, 20);
let candRings: THREE.InstancedMesh | null = null;
/** gewählte Festpunkte: je Leine ein goldener Ring, solange sie nicht fest ist */
const targetRings = new Map<LineId, THREE.Mesh>();
function targetRing(id: LineId) {
  let m = targetRings.get(id);
  if (!m) {
    m = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.1, 8, 24), new THREE.MeshBasicMaterial({ color: '#ffd23f', depthTest: false, transparent: true, opacity: 0.85 }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = 9; stage.scene.add(m); targetRings.set(id, m);
  }
  return m;
}
function cleatWorld(id: LineId): [number, number] {
  return mooring.toWorld(...mooring.cleat(mooring.lines[id]));
}
function startAim(id: LineId) {
  if (aiming === id) { stopAim(); return; }
  stopAim();
  aiming = id;
  const [cx, cy] = cleatWorld(id);
  aimCands = harbor.points.filter((pt) => Math.hypot(pt.x - cx, pt.y - cy) < 120);
  candRings = new THREE.InstancedMesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#33e1ff', depthTest: false, transparent: true, opacity: 0.8 }), Math.max(1, aimCands.length));
  candRings.renderOrder = 8;
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  aimCands.forEach((pt, i) => candRings!.setMatrixAt(i, mtx.compose(new THREE.Vector3(pt.x, pt.z + 0.05, -pt.y), q, new THREE.Vector3(1, 1, 1))));
  candRings.count = aimCands.length;
  stage.scene.add(candRings);
  stage.renderer.domElement.style.cursor = 'crosshair';
  lineNote(id, aimCands.length ? 'Jetzt in der Ansicht auf einen der blauen Ringe klicken (Esc oder nochmal „wählen“ bricht ab)' : 'Kein Festpunkt in Reichweite', 'info', 1e9);
}
function stopAim() {
  if (aiming) { const r = lineRows.get(aiming); if (r) r.noteUntil = 0; }
  aiming = null; aimMarker.visible = false;
  stage.renderer.domElement.style.cursor = '';
  if (candRings) { stage.scene.remove(candRings); candRings.dispose(); candRings = null; }
}
/** nächster Kandidat zum Mauszeiger auf dem Bildschirm (höchstens 45 px daneben) */
function pointUnderMouse(e: MouseEvent): ShorePoint | null {
  const r = stage.renderer.domElement.getBoundingClientRect();
  const v = new THREE.Vector3();
  let best: ShorePoint | null = null, bd = touchTap ? 50 : 45;
  for (const pt of aimCands) {
    v.set(pt.x, pt.z, -pt.y).project(stage.camera);
    if (v.z > 1) continue;
    const d = Math.hypot(r.left + ((v.x + 1) / 2) * r.width - e.clientX, r.top + ((1 - v.y) / 2) * r.height - e.clientY);
    if (d < bd) { bd = d; best = pt; }
  }
  return best;
}
stage.renderer.domElement.addEventListener('pointermove', (e) => {
  if (!aiming) return;
  const pt = pointUnderMouse(e);
  aimMarker.visible = !!pt;
  if (pt) aimMarker.position.set(pt.x, pt.z + 0.08, -pt.y);
});
// Antippen im Bild: erst eine Klampe am Boot, dann einen Festpunkt. Ein Ziehen (Kamera drehen) zählt nicht.
let downAt: [number, number] | null = null, touchTap = false;
stage.renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; touchTap = e.pointerType !== 'mouse'; });
stage.renderer.domElement.addEventListener('click', (e) => {
  if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8) return;
  const cl = cleatUnderMouse(e);
  if (cl && !(aiming && pointUnderMouse(e))) { selectCleat(cl); return; }
  if (!aiming) { if (deckSel) { deckSel = null; deckActive = null; renderDeckPop(); } return; }
  const pt = pointUnderMouse(e);
  const id = aiming;
  if (!pt) {
    if (deckSel) { stopAim(); deckSel = null; deckActive = null; renderDeckPop(); return; }
    lineNote(id, 'Dort ist kein Festpunkt – direkt auf einen blauen Ring klicken (Esc bricht ab)', 'warn', 1e9); return;
  }
  stopAim();
  lineTarget.set(id, pt);
  const l = mooring.lines[id];
  if (deckSel) {
    // Klampe → Festpunkt: die Crew bringt die Leine dorthin; ist sie schon fest, wird sie umgelegt
    if (l.att && !l.slip && pt !== l.anchor) shiftLine(id);
    else if (!l.att && !l.busy && !l.queued) lineAction(id);
    showToast(`${l.def.label} → ${KIND_LABEL[pt.kind]}`, 'info');
    startAim(id);
    renderDeckPop();
    return;
  }
  lineNote(id, l.busy || l.queued || l.att ? `Ziel ${KIND_LABEL[pt.kind]} gemerkt – gilt beim nächsten „fest“` : `Ziel ${KIND_LABEL[pt.kind]} gewählt – jetzt „fest“ drücken`, 'ok');
});
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && aiming) stopAim(); });
const crewRows: { status: HTMLElement; btn: HTMLButtonElement }[] = [];
/** DOM nur anfassen, wenn sich etwas ändert: ein ersetzter Text mitten im Klick lässt manche Browser (Safari) den Klick verwerfen */
function setText(e: HTMLElement, t: string) { if (e.textContent !== t) e.textContent = t; }
function setFlag(e: HTMLElement, k: 'hidden' | 'disabled', v: boolean) { if ((e as HTMLButtonElement)[k] !== v) (e as HTMLButtonElement)[k] = v; }
function setAttr(e: HTMLElement, k: string, v: string) { if (e.getAttribute(k) !== v) e.setAttribute(k, v); }
/** kurzes Aufleuchten als Rückmeldung auf einen Klick */
function flash(b: HTMLElement) { b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); }
function holdBtn(label: string, title: string, id: LineId, dir: number) {
  const b = el('button', { type: 'button', class: 'mini hold', title }, label);
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); hauling = { id, dir }; });
  return b;
}
const LINE_BTN_TITLE = 'fest: Ein freies Crewmitglied nimmt die Leine, geht damit zur Bordwand auf der Landseite und steigt über, sobald sie höchstens 1 m vom Land ist und das Boot kaum Fahrt macht. Steht schon jemand an Land, wird die Leine zugeworfen; an Dalben und Bojen mit Lasso bzw. Bootshaken. Ist gerade niemand frei, wird die Leine vorgemerkt. – los: Leine loswerfen (auf Slip von Bord, sonst von jemandem an Land).';
function buildMooringUI() {
  linesBox.replaceChildren();
  lineRows.clear();
  stopAim();
  lineTarget.clear();
  for (const d of LINE_DEFS) {
    const state = el('div', { class: 'lstate' });
    const btn = el('button', { type: 'button', class: 'mini act go', title: LINE_BTN_TITLE }, 'fest') as HTMLButtonElement;
    btn.addEventListener('click', () => { flash(btn); lineAction(d.id); });
    // Wer: automatisch oder eine bestimmte Person
    const whoBtns = [null, ...mooring.crew.map((_, i) => i)].map((i) => {
      const b = el('button', { type: 'button', class: 'seg-mini', title: i == null ? 'Wer gerade frei ist' : `Nur ${mooring.crew[i].name} bringt diese Leine` },
        i == null ? 'auto' : mooring.crew[i].name) as HTMLButtonElement;
      if (i != null) b.style.setProperty('--pc', mooring.crew[i].color);
      b.addEventListener('click', () => {
        lineWho.set(d.id, i);
        const l = mooring.lines[d.id];
        if (l.busy || l.queued) lineNote(d.id, 'gilt beim nächsten Auftrag', 'info', 3000);
      });
      return b;
    });
    if ((lineWho.get(d.id) ?? -1) >= mooring.crew.length) lineWho.set(d.id, null);
    const target = el('button', { type: 'button', class: 'mini target', title: 'Festpunkt wählen: danach in der Ansicht auf einen der blau markierten Dalben, Klampen, Poller oder Bojen klicken' }, '') as HTMLButtonElement;
    target.addEventListener('click', () => startAim(d.id));
    const clear = el('button', { type: 'button', class: 'mini clear', title: 'Festpunkt wieder der Crew überlassen' }, '×') as HTMLButtonElement;
    clear.addEventListener('click', () => { lineTarget.set(d.id, null); lineNote(d.id, 'Festpunkt: sucht die Crew selbst', 'info', 2500); });
    const cfg = el('div', { class: 'lcfg' },
      el('span', { class: 'lbl' }, 'Wer'), el('div', { class: 'segs' }, ...whoBtns),
      el('span', { class: 'lbl' }, 'Wohin'), el('div', { class: 'tgt' }, target, clear));
    const haul = el('div', { class: 'lhaul' },
      holdBtn('− dichtholen', 'Leine dichtholen (gedrückt halten)', d.id, -1), holdBtn('+ fieren', 'Leine fieren (gedrückt halten)', d.id, 1));
    const shiftBtn = el('button', { type: 'button', class: 'mini', title: 'Verholen: Die Person an Land trägt die Leine zum gewählten Festpunkt (Wohin) und belegt sie dort neu' }, 'umlegen') as HTMLButtonElement;
    shiftBtn.addEventListener('click', () => shiftLine(d.id));
    haul.append(shiftBtn);
    const note = el('div', { class: 'lnote' });
    const root = el('div', { class: 'lrow' }, el('div', { class: 'lhead' }, el('span', { class: 'lname' }, d.label), btn), state, cfg, haul, note);
    linesBox.append(root);
    lineRows.set(d.id, { root, state, btn, cfg, whoBtns, target, clear, haul, note, noteUntil: 0, shiftBtn });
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
/** Leinenknopf: fest, los, stopp oder belegen – je nach Zustand */
function lineAction(id: LineId) {
  const l = mooring.lines[id];
  if (l.running) { mooring.belay(id); lineNote(id, 'wird belegt', 'ok', 2000); return; }
  if (l.busy || l.queued) { mooring.cancel(id); lineNote(id, 'Auftrag abgebrochen', 'info', 3000); return; }
  if (aiming === id) stopAim();
  const msg = mooring.isFast(id) ? mooring.command(id, 'los')
    : mooring.command(id, 'fest', { who: lineWho.get(id) ?? null, anchor: lineTarget.get(id) ?? null });
  const row = lineRows.get(id);
  if (row) row.noteUntil = 0;
  if (msg) { lineNote(id, msg, 'warn', 7000); if (deckSel || !row) showToast(msg, 'warn'); }
  else if (mooring.lines[id].queued) lineNote(id, 'vorgemerkt – sobald jemand frei ist, geht es los', 'info', 4000);
}
/** Verholen: Leine an den gewählten Festpunkt umlegen */
function shiftLine(id: LineId) {
  const to = lineTarget.get(id);
  if (!to) { lineNote(id, 'Erst bei „Wohin“ den neuen Festpunkt wählen', 'info', 4000); return; }
  const msg = mooring.shift(id, to);
  if (msg) { lineNote(id, msg, 'warn', 6000); showToast(msg, 'warn'); }
}
/** Anker und Muring nur zeigen, wo es sie gibt */
function lineRelevant(id: LineId) {
  const l = mooring.lines[id];
  if (!l.def.extra || l.att || l.wet || l.busy) return true;
  if (id === 'anker') return lesson?.id === 'ankern' || (!lesson && st.task === 'frei');
  return harbor.points.some((pt) => pt.kind === 'muring' && Math.hypot(pt.x - sim.x, pt.y - sim.y) < 3 * st.boat.hull.loa);
}

// ── Leinen im Bild: Klampe antippen, Festpunkt antippen; Kommandos ───
/** gewählte Klampe: die Leinen daran */
let deckSel: LineId[] | null = null;
/** davon die Leine, für die ein angetippter Festpunkt gilt */
let deckActive: LineId | null = null;
const deckPop = el('div', { class: 'deckpop panel' });
deckPop.hidden = true;
document.getElementById('app')!.append(deckPop);
/** Klampen an Deck mit den Leinen, die dort belegt werden (Springs an der Seitenklampe, Bucht an der Heckklampe) */
function cleatSpots(): { bx: number; by: number; lines: LineId[] }[] {
  const map = new Map<string, { bx: number; by: number; lines: LineId[] }>();
  for (const d of LINE_DEFS) {
    const bow0 = d.id === 'anker' || d.id === 'muring';
    for (const side of (d.side === 0 && !bow0 ? [1, -1] : [d.side === 0 ? 1 : d.side]) as (1 | -1)[]) {
      const [bx, by] = mooring.cleatAt(d.cleat, side);
      const key = `${d.cleat}:${bow0 ? 0 : side}`;
      const spot = map.get(key) ?? { bx, by: bow0 ? 0 : by, lines: [] };
      if (!spot.lines.includes(d.id)) spot.lines.push(d.id);
      map.set(key, spot);
    }
  }
  return [...map.values()];
}
const spotV = new THREE.Vector3();
function spotPos(bx: number, by: number) {
  const [x, y] = mooring.toWorld(bx, by);
  return spotV.set(x, deckHeight(st.boat, st.boat.hull.loa / 2 - bx) + 0.1, -y);
}
/** Klampe unter dem Zeiger (Finger: großzügiger) */
function cleatUnderMouse(e: MouseEvent): LineId[] | null {
  const r = stage.renderer.domElement.getBoundingClientRect();
  let best: LineId[] | null = null, bd = touchTap ? 34 : 24;
  for (const c of cleatSpots()) {
    const ids = c.lines.filter(lineRelevant);
    if (!ids.length) continue;
    const v = spotPos(c.bx, c.by).project(stage.camera);
    if (v.z > 1) continue;
    const d = Math.hypot(r.left + ((v.x + 1) / 2) * r.width - e.clientX, r.top + ((1 - v.y) / 2) * r.height - e.clientY);
    if (d < bd) { bd = d; best = ids; }
  }
  return best;
}
function selectCleat(ids: LineId[]) {
  deckSel = ids;
  deckActive = ids.find((id) => !mooring.lines[id].att) ?? ids[0];
  startAim(deckActive);
  renderDeckPop(true);
}
/** goldener Ring an der gewählten Klampe */
const selRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 8, 24), new THREE.MeshBasicMaterial({ color: '#ffd23f', depthTest: false }));
selRing.rotation.x = -Math.PI / 2; selRing.renderOrder = 10; selRing.visible = false;
stage.scene.add(selRing);
function updateSelRing() {
  const sp = deckSel && cleatSpots().find((c) => c.lines.includes(deckSel![0]));
  selRing.visible = !!sp;
  if (sp) selRing.position.copy(spotPos(sp.bx, sp.by));
}
/** Fenster an der gewählten Klampe: Leinen dort mit ihren Knöpfen */
function renderDeckPop(rebuild = false) {
  deckPop.hidden = !deckSel;
  if (deckPop.hidden || !deckSel) return;
  if (rebuild || deckPop.dataset.sel !== deckSel.join()) {
    deckPop.dataset.sel = deckSel.join();
    deckPop.replaceChildren(el('div', { class: 'dp-hint' }, 'Festpunkt im Bild antippen – die Crew bringt die gewählte Leine dorthin.'),
      ...deckSel.map((id) => {
        const name = el('button', { type: 'button', class: 'seg-mini dp-name', title: 'Für diese Leine einen Festpunkt antippen' }, mooring.lines[id].def.label);
        name.addEventListener('click', () => { deckActive = id; startAim(id); renderDeckPop(); });
        const act = el('button', { type: 'button', class: 'mini act go dp-act' }, '') as HTMLButtonElement;
        act.addEventListener('click', () => { lineAction(id); renderDeckPop(); });
        const row = el('div', { class: 'dp-row', 'data-id': id }, name, el('span', { class: 'dp-state' }), act,
          holdBtn('−', 'dichtholen (gedrückt halten)', id, -1), holdBtn('+', 'fieren (gedrückt halten)', id, 1));
        return row;
      }),
      (() => { const x = el('button', { type: 'button', class: 'ghost dp-close', title: 'schließen' }, '×'); x.addEventListener('click', () => { deckSel = null; deckActive = null; stopAim(); renderDeckPop(); }); return x; })());
  }
  for (const row of deckPop.querySelectorAll<HTMLElement>('.dp-row')) {
    const id = row.dataset.id as LineId, l = mooring.lines[id];
    const r = lineRows.get(id);
    setText(row.querySelector('.dp-state') as HTMLElement, r?.state.textContent ?? '');
    const act = row.querySelector('.dp-act') as HTMLButtonElement;
    setText(act, r?.btn.textContent ?? 'fest');
    act.disabled = !!r?.btn.disabled;
    row.querySelector('.dp-name')!.classList.toggle('on', deckActive === id);
    for (const b of row.querySelectorAll<HTMLElement>('.hold')) b.hidden = !l.att;
  }
}

// Kommandos an die Crew: die Leine zur Landseite (wie man es an Bord ruft)
interface Cmd { label: string; when?: () => boolean; run: () => string | null }
const landSide = () => mooring.landSide().side;
const sideLine = (base: 'vor' | 'mittel' | 'achter') => `${base}-${landSide() > 0 ? 'bb' : 'stb'}` as LineId;
const COMMANDS: Cmd[] = [
  { label: 'Vorleine über!', run: () => mooring.command(sideLine('vor'), 'fest') },
  { label: 'Mittelleine über!', run: () => mooring.command(sideLine('mittel'), 'fest') },
  { label: 'Achterleine über!', run: () => mooring.command(sideLine('achter'), 'fest') },
  { label: 'Vorspring über!', run: () => mooring.command('vorspring', 'fest') },
  { label: 'Achterspring über!', run: () => mooring.command('achterspring', 'fest') },
  { label: 'Bucht legen!', run: () => mooring.command('bucht', 'fest') },
  { label: 'Belegen!', when: () => Object.values(mooring.lines).some((l) => l.running), run: () => { for (const l of Object.values(mooring.lines)) if (l.running) mooring.belay(l.def.id); return null; } },
  { label: 'Anker fallen!', when: () => lineRelevant('anker') && !mooring.isFast('anker'), run: () => mooring.command('anker', 'fest') },
  { label: 'Anker auf!', when: () => mooring.isFast('anker'), run: () => mooring.command('anker', 'los') },
  { label: 'Muring aufnehmen!', when: () => lineRelevant('muring') && !mooring.isFast('muring'), run: () => mooring.command('muring', 'fest') },
  { label: 'Alle Leinen los!', when: () => mooring.anyFast(), run: () => { let m: string | null = null; for (const l of Object.values(mooring.lines)) if (l.att && !l.busy) m = mooring.command(l.def.id, 'los') ?? m; return m; } },
];
const cmdBar = el('div', { id: 'cmdbar' });
document.getElementById('app')!.append(cmdBar);
let cmdKey = '';
function renderCmdBar() {
  const show = !!deckSel || (!!lesson && (lesson.tag === 'Leinenarbeit' || lesson.tag === 'Planen' || lesson.tag === 'Besondere Lagen'));
  setFlag(cmdBar, 'hidden', !show);
  if (!show) return;
  const list = COMMANDS.filter((c) => !c.when || c.when());
  const key = list.map((c) => c.label).join('|');
  if (key === cmdKey) return;
  cmdKey = key;
  cmdBar.replaceChildren(...list.map((c) => {
    const b = el('button', { type: 'button', class: 'chip cmd' }, c.label);
    b.addEventListener('click', () => { takeOver(); flash(b); const msg = c.run(); showToast(msg ?? c.label, msg ? 'warn' : 'info'); });
    return b;
  }));
}

function renderMooringUI() {
  const now = performance.now();
  for (const d of LINE_DEFS) {
    const l = mooring.lines[d.id], row = lineRows.get(d.id)!;
    const worker = mooring.crew.find((c) => c.job && 'line' in c.job && c.job.line === d.id);
    let txt = 'an Bord, nicht ausgebracht';
    const chosen = lineWho.get(d.id) != null ? mooring.crew[lineWho.get(d.id)!] : null;
    if (l.queued === 'fest' && chosen) txt = `vorgemerkt – wartet auf ${chosen.name}${chosen.aboard ? ' (noch beschäftigt)' : ' – ist an Land: dort mit „an Bord“ zurückholen oder „auto“ wählen'}`;
    else if (l.queued) txt = l.queued === 'fest' ? 'vorgemerkt – wartet auf freie Crew' : 'loswerfen vorgemerkt – wartet auf freie Crew';
    else if (l.busy) txt = worker ? `${worker.name}: ${worker.status.replace(`${d.label}: `, '')}` : 'Crew ist dabei …';
    else if (l.att && l.running) txt = `${fmt(l.att.length)} m · läuft aus ↺ – „belegen“ drücken`;
    else if (l.att) txt = `fest an ${KIND_LABEL[l.anchor?.kind ?? 'poller']} · ${fmt(l.att.length)} m · ${l.att.tension < 50 ? 'lose' : fmt(l.att.tension / 1000) + ' kN'}${l.slip ? ' · auf Slip ↺' : ''}`;
    else if (l.fouled) txt = 'in der Schraube! – „Schraube klarieren“';
    else if (l.wet) txt = l.wet.sink !== undefined ? 'sinkt zum Grund – noch nicht einkuppeln' : `im Wasser · ${fmt(Math.max(0, l.wet.len))} m · wird eingeholt, sobald jemand an Bord frei ist`;
    else if (l.broken) txt = 'gerissen';
    if (d.id === 'anker' && l.att) txt = `${l.running ? 'Kette läuft aus' : 'Kette'} ${fmt(l.att.length, 0)} m bei ${fmt(mooring.depth)} m Tiefe (${fmt(l.att.length / Math.max(1, mooring.depth))} : 1)${mooring.dragging ? ' · slippt!' : ''}${l.running ? ' – „belegen“ drücken' : ''}`;
    setFlag(row.root, 'hidden', !lineRelevant(d.id));
    setFlag(row.shiftBtn, 'hidden', !(l.att && !l.slip && !l.busy && lineTarget.get(d.id) && lineTarget.get(d.id) !== l.anchor && mooring.crew.some((c) => !c.aboard)));
    const [tcx, tcy] = cleatWorld(d.id), tgt0 = lineTarget.get(d.id);
    if (tgt0 && !l.att && !l.busy) txt += ` · Ziel: ${KIND_LABEL[tgt0.kind]} in ${fmt(Math.hypot(tgt0.x - tcx, tgt0.y - tcy), 0)} m`;
    setText(row.state, txt);
    row.state.style.color = l.busy && worker ? worker.color : '';
    row.root.classList.toggle('fast', !!l.att);
    row.root.classList.toggle('busy', l.busy || !!l.queued);
    row.state.classList.toggle('load', !!l.att && l.att.tension > 6000);
    row.state.classList.toggle('running', l.running);
    const stop = (l.busy || !!l.queued) && mooring.cancelable(d.id);
    setText(row.btn, l.running ? 'belegen' : stop ? 'stopp' : l.att ? (d.id === 'anker' ? 'auf' : 'los') : d.id === 'anker' ? 'fallen' : 'fest');
    row.btn.classList.toggle('stop', stop && !l.running);
    row.btn.classList.toggle('loose', !!l.att && !l.running && !stop);
    setAttr(row.btn, 'title', stop ? 'Auftrag abbrechen – die Crew bleibt mit der Leine an Bord' : LINE_BTN_TITLE);
    setFlag(row.btn, 'disabled', l.busy && !stop);
    // Einstellungen nur, solange die Leine an Bord ist; dichtholen/fieren nur, wenn sie fest ist
    setFlag(row.cfg, 'hidden', !!l.att);
    row.cfg.classList.toggle('locked', l.busy || !!l.queued);
    setFlag(row.haul, 'hidden', !l.att);
    const w = lineWho.get(d.id) ?? null;
    row.whoBtns.forEach((b, i) => b.classList.toggle('on', (i === 0 ? null : i - 1) === w));
    const tg = lineTarget.get(d.id) ?? null;
    setText(row.target, aiming === d.id ? 'in der Ansicht klicken …' : tg ? `${KIND_LABEL[tg.kind]} – ändern` : 'automatisch – wählen');
    row.target.classList.toggle('on', aiming === d.id);
    row.target.classList.toggle('set', !!tg);
    setFlag(row.clear, 'hidden', !tg);
    const ring = tg && !l.att ? targetRing(d.id) : targetRings.get(d.id);
    if (ring) { ring.visible = !!tg && !l.att; if (tg) ring.position.set(tg.x, tg.z + 0.06, -tg.y); }
    const noteOn = now < row.noteUntil;
    setFlag(row.note, 'hidden', !noteOn);
  }
  mooring.crew.forEach((c, i) => {
    const r = crewRows[i];
    if (!r) return;
    setText(r.status, c.status);
    setText(r.btn, c.aboard ? 'an Land' : 'an Bord');
    setFlag(r.btn, 'disabled', !!c.job);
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
    kv('Bugstrahlruder', mp.bowThrust > 0 ? `${Math.round(mp.bowThrust / 9.81)} kp` : 'keins'),
  );
}

// Steuerstand unten: links die Segel, rechts Motor und Ruder – die Bildmitte bleibt frei
const helmEl = document.getElementById('helm')!;
const helm = {
  throttle: gashebel({ text: gearText, onInput: (v) => { takeOver(); input.throttle = v; } }),
  rudder: null as unknown as Regler,
};
// Regler = Stellung von Rad bzw. Pinne, rechts = nach Steuerbord. Ruderlage intern positiv = Bug nach Backbord:
// Rad nach Stb → Bug nach Stb (Ruderlage negativ), Pinne nach Stb → Bug nach Bb (Ruderlage positiv).
const steerSign = () => (st.steering === 'pinne' ? 1 : -1);
function setRudderFromSlider(v: number) { takeOver(); input.rudder = steerSign() * rad(v); }
function rudderSliderValue() { return steerSign() * deg(input.rudder); }
function steerText(v: number) {
  const name = st.steering === 'pinne' ? 'Pinne' : 'Rad';
  if (Math.abs(v) < 0.5) return `${name} mittschiffs`;
  const side = v > 0 ? 'Stb' : 'Bb', other = v > 0 ? 'Bb' : 'Stb';
  return st.steering === 'pinne' ? `Pinne ${Math.round(Math.abs(v))}° ${side} → Bug ${other}` : `Rad nach ${side} → Bug ${side}`;
}
// Bugstrahlruder: gedrückt halten
const bowBtn = (dir: 1 | -1, title: string) => {
  const b = el('button', { type: 'button', class: 'ghost bowbtn', title, 'aria-label': title }, bugZeichen(dir === 1 ? 'bb' : 'stb'));
  const on = (e: PointerEvent) => { e.preventDefault(); takeOver(); input.bow = dir; b.classList.add('on'); b.setPointerCapture(e.pointerId); };
  const off = () => { if (input.bow === dir) input.bow = 0; b.classList.remove('on'); };
  b.addEventListener('pointerdown', on);
  b.addEventListener('pointerup', off);
  b.addEventListener('pointercancel', off);
  b.addEventListener('lostpointercapture', off);
  return b;
};
const bowBox = el('div', { class: 'bowbox' },
  bowBtn(1, 'Bugstrahlruder: Bug nach Backbord (Taste Q, gedrückt halten)'), bowBtn(-1, 'Bugstrahlruder: Bug nach Steuerbord (Taste E, gedrückt halten)'));
const neutralBtn = el('button', { type: 'button', class: 'ghost zero neutral', title: 'Gashebel auf Neutral (N)', 'aria-label': 'Gashebel auf Neutral' }, 'N');
neutralBtn.addEventListener('click', () => { takeOver(); input.throttle = 0; helm.throttle.set(0); });
const midBtn = el('button', { type: 'button', class: 'ghost zero mid', title: 'Ruder mittschiffs (M)', 'aria-label': 'Ruder mittschiffs' }, ...longShort('Mittschiffs', 'M'));
midBtn.addEventListener('click', () => { takeOver(); input.rudder = 0; helm.rudder.set(0); });
const motorBox = el('section', { class: 'panel hs-motor', 'aria-label': 'Motor und Ruder' });
/** Rad oder Pinne, Bugstrahlruder nur wo eins an Bord ist – nach Bootswechsel und Wahl der Steuerung */
function buildRudderControl() {
  helm.rudder = ruder(st.steering, { text: steerText, max: 35, onInput: setRudderFromSlider });
  helm.rudder.set(rudderSliderValue());
  bowBox.hidden = !st.boat.hull.bowThruster;
  motorBox.replaceChildren(helm.rudder.root, midBtn, neutralBtn, helm.throttle.root, bowBox);
}
buildRudderControl();

// Schoten (nur unter Segeln): dichtholen/fieren gedrückt halten, „auto“ gibt sie an die Crew zurück
const SHEET_RATE = 14; // °/s
let backHeld = false, backBtnHeld = false, jibLatched = false, cDown = 0;
function trimSheet(g: SheetGroup, d: number) {
  takeOver();
  const cur = st.sheet[g] ?? lastForces?.sail?.[g]?.sheet ?? 25;
  setSheet(g, Math.max(0, cur) + d);
}
function setSheet(g: SheetGroup, v: number) { st.sheet[g] = Math.max(g === 'head' ? 4 : 0, Math.min(g === 'head' ? 90 : 88, v)); }
const sheetBtn = (label: string, title: string, on: () => void, off: () => void) => {
  const b = el('button', { type: 'button', class: 'ghost sheetbtn', title }, label);
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); takeOver(); on(); b.classList.add('on'); b.setPointerCapture(e.pointerId); });
  const up = () => { off(); b.classList.remove('on'); };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  return b;
};
const sheetHold: Record<SheetGroup, number> = { head: 0, main: 0, mizzen: 0 };
/** Segel, auf das „dicht“, „fieren“, „auto“ und „bergen“ wirken */
let sailSel: SheetGroup = 'main';
const releaseSheets = () => { sheetHold.head = sheetHold.main = sheetHold.mizzen = 0; };
function selectSail(g: SheetGroup) { if (g !== sailSel) { releaseSheets(); sailSel = g; renderSheets(); } }
function sailRow(g: SheetGroup, name: string) {
  const val = el('span', { class: 'sheetval' }, '–');
  const row = el('button', { type: 'button', class: 'ghost sailrow', 'aria-pressed': 'false' }, el('b', {}, name), val);
  row.addEventListener('click', () => selectSail(g));
  return { row, val, name };
}
// Halse: Der Wind geht übers Heck, Groß und Baum schlagen auf die andere Seite. Mit weit offener Schot
// (Patenthalse) fliegt der Baum über das ganze Boot – Ruck, Krängung, das Boot schießt in den Wind.
function checkGybe() {
  if (!mp.sails || !st.up.main || !lastForces?.sail?.main) { gybeLee = 0; return; }
  const env = environment(simTime);
  const rel = Math.atan2(Math.sin(env.windFrom - sim.psi), Math.cos(env.windFrom - sim.psi));
  const lee = rel <= 0 ? 1 : -1;
  if (gybeLee && lee !== gybeLee && Math.abs(rel) > rad(110) && env.windSpeed > 2 * KN) {
    const sheet = Math.max(0, lastForces.sail.main.sheet);
    const wild = Math.max(0, Math.min(1, (sheet - GYBE_SAFE) / 45)) * Math.min(1.5, env.windSpeed / (12 * KN));
    // Schoten bei der Crew: Sie holt das Groß zur Halse selbst dicht
    if (st.sheet.main === null) { gybeStats.clean++; showToast('Halse ✓ – die Crew hat das Groß dichtgeholt und wieder gefiert', 'ok'); }
    else if (wild > 0.15) {
      gybeStats.crash++;
      sound.bang();
      // Der Baum schlägt nach Lee (neue Seite) und reißt das Heck mit: Boot dreht in den Wind und krängt
      sim.r += -lee * rad(9) * wild;
      sim.heel = (sim.heel ?? 0) + lee * rad(14) * wild;
      showToast(`Patenthalse! Der Baum ist mit ${Math.round(sheet)}° offener Schot übergeschlagen. Vor der Halse das Groß dichtholen (G).`, 'warn');
    } else { gybeStats.clean++; showToast('Halse ✓ – Groß wieder fieren (B oder „auto“)', 'ok'); }
  }
  gybeLee = lee;
}
const GYBE_SAFE = 28; // ° Schotwinkel, bis zu dem eine Halse kontrolliert bleibt

function hasMizzen() { return !!st.boat.rig.mizzen && ['ketsch', 'yawl'].includes(st.boat.rig.rigType); }
/** Unter so wenig Wind lässt sich jedes Segel bergen (m/s, ≈ 5 kn) */
const DOUSE_CALM = 2.6;
/** Groß und Besan setzen: Bug so nah am scheinbaren Wind (°) */
const HOIST_AWA = 35;
/** scheinbarer Windwinkel am Bug (°, + = von Stb), aus wahrem Wind und Fahrt über Grund */
function apparentWindAngle(env: { windSpeed: number; windFrom: number; current: [number, number] }) {
  const c = Math.cos(sim.psi), sn = Math.sin(sim.psi);
  const vx = sim.u * c - sim.v * sn + env.current[0], vy = sim.u * sn + sim.v * c + env.current[1];
  // Luft relativ zum Boot strömt mit (w − v); der scheinbare Wind kommt aus der Gegenrichtung
  const ax = -env.windSpeed * Math.cos(env.windFrom) - vx, ay = -env.windSpeed * Math.sin(env.windFrom) - vy;
  const from = Math.atan2(-ay, -ax);
  return -deg(Math.atan2(Math.sin(from - sim.psi), Math.cos(from - sim.psi)));
}
function toggleSail(g: SheetGroup) {
  takeOver();
  // Groß und Besan kommen nur herunter, wenn sie keinen Druck haben: Das Tuch klemmt sonst in der
  // Mastnut bzw. an den Rutschern. Das Vorsegel ist eine Rollfock und lässt sich immer einrollen.
  // Gesetzt wird ebenso nur im Wind: Sonst legt sich das Tuch beim Hochziehen an Wanten und Lazy Jacks.
  if (g !== 'head') {
    const env = environment(simTime);
    const name = g === 'main' ? 'Das Groß' : 'Der Besan';
    if (st.up[g]) {
      const f = lastForces?.sail?.[g];
      if (f && f.luff <= 0.35 && f.sheet >= 0 && env.windSpeed > DOUSE_CALM) {
        showToast(`${name} steht unter Druck und kommt so nicht herunter. Erst in den Wind gehen oder die Schot ganz fieren (${g === 'main' ? 'B' : 'I'}), bis es killt.`, 'warn');
        return;
      }
    } else if (env.windSpeed > DOUSE_CALM && Math.abs(apparentWindAngle(env)) > HOIST_AWA) {
      showToast(`${name} lässt sich so nicht setzen – es füllt sich beim Hochziehen und klemmt. Erst in den Wind gehen (Bug höchstens ${HOIST_AWA}° vom scheinbaren Wind), dann setzen.`, 'warn');
      return;
    }
  }
  st.up[g] = !st.up[g];
  // eingerollte Fock steht nicht mehr back
  if (g === 'head' && !st.up.head && jibLatched) { jibLatched = false; backBtn.classList.remove('latched'); }
  applySails();
  showToast(`${g === 'main' ? 'Groß' : g === 'mizzen' ? 'Besan' : 'Vorsegel'} ${st.up[g] ? 'gesetzt' : 'geborgen'}`, 'info');
}
const sailRows = { main: sailRow('main', 'Groß'), mizzen: sailRow('mizzen', 'Besan'), head: sailRow('head', 'Fock') };
const SAIL_KEYS: Record<SheetGroup, [string, string, string]> = { main: ['G', 'B', 'H'], mizzen: ['U', 'I', 'O'], head: ['F', 'V', 'J'] };
const tightBtn = sheetBtn('dicht', '', () => { sheetHold[sailSel] = -1; }, releaseSheets);
const easeBtn = sheetBtn('fieren', '', () => { sheetHold[sailSel] = 1; }, releaseSheets);
const autoBtn = el('button', { type: 'button', class: 'ghost', title: 'Die Crew trimmt die Schot nach dem Wind' }, 'auto');
autoBtn.addEventListener('click', () => { takeOver(); st.sheet[sailSel] = null; });
const hoistBtn = el('button', { type: 'button', class: 'ghost hoist' }, 'bergen');
hoistBtn.addEventListener('click', () => toggleSail(sailSel));
const sailPic = segelbild({ waehle: selectSail, schot: (g, v) => { takeOver(); setSheet(g, v); } });
let backDown = 0;
const backBtn = sheetBtn('back', 'Fockschot nicht loswerfen: Die Fock bleibt auf ihrer Seite. In der Wende steht sie dann back und drückt den Bug herum. Gedrückt halten, oder kurz antippen, um sie back zu belegen (Taste C)',
  () => { backBtnHeld = true; backDown = performance.now(); },
  () => { backBtnHeld = false; if (performance.now() - backDown < 300) setJibLatch(!jibLatched); });
/** Fock back belegt (Beiliegen): bleibt, bis man „back“ oder C noch einmal antippt */
function setJibLatch(on: boolean) {
  if (on === jibLatched) return;
  jibLatched = on;
  backBtn.classList.toggle('latched', on);
  showToast(on ? 'Fock back belegt – sie bleibt auf ihrer Seite (noch einmal antippen zum Freigeben)' : 'Fock wieder frei', 'info');
}
const sailBox = el('section', { class: 'panel hs-sail', 'aria-label': 'Segel' });
sailBox.append(sailPic.root,
  el('div', { class: 'sailrows' }, sailRows.main.row, sailRows.mizzen.row, sailRows.head.row),
  el('div', { class: 'winsch' }, tightBtn, easeBtn),
  el('div', { class: 'sailacts' }, autoBtn, backBtn, hoistBtn));
helmEl.append(sailBox, motorBox);

/** Wie das Segel steht. Vor dem Wind reißt die Strömung immer ab – „zu dicht“ nur, solange sich die Schot noch fieren lässt */
function sailState(g: SheetGroup): Segelzustand {
  const f = lastForces?.sail?.[g];
  if (!st.up[g]) return 'unten';
  return !f ? 'steht' : f.sheet < 0 ? 'back' : f.luff > 0.35 ? 'killt' : f.sep > 0.3 && f.sheet < 75 ? 'dicht' : 'steht';
}
const STATE_TEXT: Record<Segelzustand, string> = { steht: 'steht', dicht: 'zu dicht', killt: 'killt', back: 'back', unten: 'geborgen' };
const setTitle = (e: HTMLElement, t: string) => { if (e.title !== t) { e.title = t; e.setAttribute('aria-label', t); } };
function renderSheets() {
  const on = !st.boat.motor;
  sailBox.hidden = !on;
  helmEl.classList.toggle('motor', !on);
  if (!on) return;
  if (sailSel === 'mizzen' && !hasMizzen()) sailSel = 'main';
  const short = document.body.classList.contains('compact');
  const lagen = {} as Record<SheetGroup, SegelLage>;
  for (const g of ['main', 'mizzen', 'head'] as const) {
    const { row, val, name } = sailRows[g], da = g !== 'mizzen' || hasMizzen();
    const zustand = sailState(g), winkel = lastForces?.sail?.[g]?.sheet ?? st.sheet[g] ?? 25;
    lagen[g] = { da, winkel, zustand };
    row.hidden = !da;
    const grad = `${Math.round(winkel)}°`;
    // Auf dem Smartphone ist nur Platz für die Gradzahl, den Zustand zeigen dort Farbe und Bild
    setText(val, zustand === 'unten' ? (short ? '–' : 'geborgen') : zustand === 'back' ? 'back' : short ? grad : `${grad} ${STATE_TEXT[zustand]}`);
    const cls = `sheetval z-${zustand}`;
    if (val.className !== cls) val.className = cls;
    setTitle(row, `${name}: ${zustand === 'unten' ? 'geborgen' : `${zustand === 'back' ? '' : `${grad}, `}${STATE_TEXT[zustand]}, ${st.sheet[g] === null ? 'die Crew trimmt' : 'Schot von Hand'}`}`);
    row.classList.toggle('on', g === sailSel);
    row.setAttribute('aria-pressed', String(g === sailSel));
  }
  sailPic.update(apparentWindAngle(environment(simTime)), lagen, sailSel);
  const isUp = st.up[sailSel], name = sailRows[sailSel].name, [kd, kf, kh] = SAIL_KEYS[sailSel];
  for (const b of [tightBtn, easeBtn, autoBtn, backBtn]) b.disabled = !isUp;
  setTitle(tightBtn, `${name} dichtholen (${kd}, gedrückt halten)`);
  setTitle(easeBtn, `${name} fieren (${kf}, gedrückt halten)`);
  autoBtn.classList.toggle('on', isUp && st.sheet[sailSel] === null);
  backBtn.hidden = sailSel !== 'head';
  setText(hoistBtn, isUp ? 'bergen' : 'setzen');
  setTitle(hoistBtn, `${name} ${isUp ? 'bergen' : 'setzen'} (${kh})`);
}

/** Beschriftung in zwei Längen: die kurze für das kompakte Layout (CSS blendet um) */
function longShort(long: string, short: string) { return [el('span', { class: 'lbl-long' }, long), el('span', { class: 'lbl-short' }, short)]; }
function gearText(v: number) {
  const short = document.body.classList.contains('compact');
  return Math.abs(v) < 0.04 ? 'Neutral' : `${v > 0 ? (short ? 'vor' : 'voraus') : 'zurück'} ${Math.round(Math.abs(v) * 100)} %`;
}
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
  gear: metric('Gang'), rudder: metric('Ruderlage'), depth: metric('Wassertiefe'), time: metric('Zeit'),
};
const depthMetric = hud.children[hud.children.length - 2] as HTMLElement;

const toast = document.getElementById('toast')!;
let toastTimer = 0;
function showToast(text: string, kind: 'warn' | 'ok' | 'info' = 'info') {
  toast.textContent = text;
  toast.className = 'on ' + kind;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toast.className = ''; }, 2600);
}

const KIND_NAME = { kai: 'Kaimauer', steg: 'Steg', dalbe: 'Dalben', boot: 'Nachbarboot', boje: 'Boje', grund: 'Grund' } as const;
let lastBumpT = -10;
function handleContacts(cs: Contact[]) {
  const g = cs.filter((c) => c.kind === 'grund');
  const nowAground = (lastForces?.ground ?? 0) > 0;
  if (nowAground && !aground) {
    groundings++;
    sound.scrape();
    const d = harbor.depth ? depthAt(harbor.depth, sim.x, sim.y) : 0;
    const v = g.length ? Math.max(...g.map((c) => c.speed)) / KN : 0;
    showToast(`Aufgelaufen${v > 0.3 ? ` mit ${fmt(v)} kn` : ''}! Wassertiefe ${fmt(d)} m, Tiefgang ${fmt(st.boat.hull.draft)} m`, 'warn');
  }
  aground = nowAground;
  cs = cs.filter((c) => c.kind !== 'grund');
  if (!cs.length) return;
  const worst = cs.reduce((a, b) => (b.speed > a.speed ? b : a));
  if (worst.speed < 0.12 || simTime - lastBumpT < 1.2) return;
  lastBumpT = simTime;
  bumps++;
  sound.bump(worst.speed / KN / 1.5);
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
  if (mode === 'aufgabe' && !demo.on) zaehle('aufgabe-geschafft', st.task, true);
  const grade = (bumps === 0 ? 'Sauber, ohne Berührung.' : `${bumps} Berührung${bumps > 1 ? 'en' : ''}, härteste ${fmt(maxBump / KN)} kn.`)
    + (groundings ? ` ${groundings}× aufgelaufen.` : '');
  resultBox.replaceChildren(el('b', {}, '✓ Geschafft'), el('span', {}, ` in ${fmtTime(simTime)}. ${grade}`));
  resultBox.hidden = false;
  sound.chime();
  showToast(st.task === 'ablegen' ? 'Hafen verlassen ✓' : 'Fest ✓ – Zeit für das Anlegebier 🍺', 'ok');
  if (st.task !== 'ablegen' && st.task !== 'frei') { mooringView.cheers = true; mooring.gather = true; }
}
function fmtTime(s: number) { return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }

// ── Leinen im Wasser und Schraube ─────────────────────────────────────
/** Leine in der Schraube: Motor steht, bis die Schraube klariert ist */
let engineDead = false;
/** fürs Debriefing: eingekuppelt mit Leine im Wasser (Sekunden), Leinen in der Schraube */
const care = { wetGear: 0, fouls: 0, warnT: 0 };
/** Wassertiefe am Bug: Tiefenkarte, sonst die Annahme der Lektion bzw. 4 m im Übungshafen (Modell) */
function waterDepth() {
  if (harbor.depth) { const [bx, by] = mooring.toWorld(st.boat.hull.loa / 2, 0); return Math.max(0.5, depthAt(harbor.depth, bx, by)); }
  return lesson?.setup.depth ?? 4;
}
function updateLineSafety(dt: number) {
  const turning = !engineDead && Math.abs(sim.throttle) > 0.08;
  const wet = mooring.wetCount();
  care.warnT = Math.max(0, care.warnT - dt);
  if (wet && turning) {
    care.wetGear += dt;
    if (!care.warnT) { showToast('Achtung: Leine im Wasser und die Schraube dreht! Erst einholen, dann einkuppeln.', 'warn'); care.warnT = 6; }
  }
  const fl = mooring.checkFoul(turning, dt);
  if (fl) {
    engineDead = true; care.fouls++;
    input.throttle = 0; helm.throttle.set(0);
    sound.bang();
    showToast(`${fl.def.label} in der Schraube! Der Motor ist abgewürgt. In echt: Taucher oder Leine kappen – hier „Schraube klarieren“.`, 'warn');
    renderFoul();
  }
}
const foulBtn = el('button', { type: 'button', class: 'primary foulbtn', title: 'Die Leine wird von der Schraube geschnitten (Taucher). Danach läuft der Motor wieder.' }, '🤿 Schraube klarieren');
foulBtn.hidden = true;
document.getElementById('app')!.append(foulBtn);
foulBtn.addEventListener('click', () => { mooring.clearFoul(); engineDead = false; renderFoul(); showToast('Schraube klar – der Motor läuft wieder', 'ok'); });
function renderFoul() { foulBtn.hidden = !engineDead; }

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
  // Echolot: Wassertiefe am Kiel; gelb unter 0,5 m Wasser unterm Kiel, rot bei Grundberührung
  if (harbor.depth) {
    const d = depthAt(harbor.depth, sim.x, sim.y);
    const under = d - st.boat.hull.draft;
    m.depth(fmt(d), under < 0.05 ? 'm · auf Grund' : `m · ${fmt(under)} unterm Kiel`);
    depthMetric.classList.toggle('warn', under < 0.5);
    depthMetric.classList.toggle('alarm', under < 0.05);
  } else m.depth('tief', '');
  m.time(fmtTime(simTime));
  const f = lastForces;
  if (f) {
    forceBox.replaceChildren(
      kv('Schub', `${Math.round(f.thrust)} N`),
      kv('Radeffekt (quer)', `${Math.round(Math.abs(f.walk))} N ${f.walk > 1 ? 'Bb' : f.walk < -1 ? 'Stb' : ''}`),
      kv('Ruder (quer)', `${Math.round(Math.abs(f.rudderY))} N`),
      ...(f.sail ? [
        kv('Segel (Vortrieb)', `${Math.round(f.sail.X)} N`),
        kv('Segel (quer)', `${Math.round(Math.abs(f.sail.Y))} N`),
        kv('Krängung', `${Math.round(Math.abs(deg(sim.heel ?? 0)))}° ${(sim.heel ?? 0) > 0.01 ? 'nach Bb' : (sim.heel ?? 0) < -0.01 ? 'nach Stb' : ''}`),
        ...(f.sail.luff > 0.3 ? [kv('Segel', 'killen – zu hoch am Wind')] : []),
      ] : [kv('Wind (quer)', `${Math.round(Math.abs(f.windY))} N`)]),
      kv('Wind am Boot', `${fmt(env.windSpeed / KN)} kn${shelter < 0.95 ? ` (abgedeckt, ${Math.round(shelter * 100)} %)` : ''}`),
    );
  }
  drawWindRose(env);
  drawWindGauge(env);
  renderSheets();
  renderMooringUI();
  renderCmdBar();
  renderDeckPop();
}

function drawWindGauge(env: Environment) {
  const size = 104, dpr = Math.min(2, devicePixelRatio || 1);
  if (gaugeCanvas.width !== size * dpr) { gaugeCanvas.width = gaugeCanvas.height = size * dpr; gaugeCanvas.style.width = gaugeCanvas.style.height = size + 'px'; }
  const c = gaugeCanvas.getContext('2d')!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, size, size);
  const R = size / 2 - 10;
  c.translate(size / 2, size / 2);
  // Bezugsrichtungen bootsfest: rel = 0 voraus, > 0 nach Backbord (links)
  const at = (rel: number, r: number): [number, number] => [-Math.sin(rel) * r, -Math.cos(rel) * r];
  c.strokeStyle = 'rgba(140,190,240,0.35)'; c.lineWidth = 1;
  c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.stroke();
  for (let k = 0; k < 12; k++) { const [x0, y0] = at((k * Math.PI) / 6, R - 3), [x1, y1] = at((k * Math.PI) / 6, R); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  // Bb rot / Stb grün an der Seite
  c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#ff6b6b'; c.fillText('Bb', -R + 10, 0);
  c.fillStyle = '#3dff8b'; c.fillText('Stb', R - 11, 0);
  const [nx, ny] = at(Math.PI / 2 - sim.psi, R + 1);
  c.fillStyle = '#8fa8c0'; c.font = 'bold 10px sans-serif'; c.fillText('N', nx, ny);
  // Boot, Bug oben
  c.fillStyle = '#e6f0fa';
  c.beginPath(); c.moveTo(0, -17); c.quadraticCurveTo(8, -3, 6, 14); c.lineTo(-6, 14); c.quadraticCurveTo(-8, -3, 0, -17); c.fill();
  const kn = env.windSpeed / KN;
  if (kn >= 0.5) {
    const rel = env.windFrom - sim.psi;
    const len = Math.min(R - 20, 10 + kn * 1.4);
    const [ax, ay] = at(rel, R - 1), [bx, by] = at(rel, R - 1 - len);
    c.strokeStyle = '#ffd23f'; c.fillStyle = '#ffd23f'; c.lineWidth = 3.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
    const [hx, hy] = at(rel, R - 1 - len - 9), [px, py] = [-(by - hy) * 0.6, (bx - hx) * 0.6];
    c.beginPath(); c.moveTo(hx, hy); c.lineTo(bx + px, by + py); c.lineTo(bx - px, by - py); c.fill();
  }
  // Text: Stärke, Seite und Einfallswinkel
  let side = '', sector = '';
  if (kn >= 0.5) {
    const rel = Math.atan2(Math.sin(env.windFrom - sim.psi), Math.cos(env.windFrom - sim.psi));
    const a = Math.abs(deg(rel));
    sector = a < 25 ? 'von vorn' : a < 65 ? 'vorlich' : a < 115 ? 'querab' : a < 155 ? 'achterlich' : 'von achtern';
    side = a < 25 || a > 155 ? '' : rel > 0 ? 'Bb ' : 'Stb ';
  }
  const fromDeg = ((90 - deg(env.windFrom)) % 360 + 360) % 360;
  gaugeText.replaceChildren(
    el('b', {}, kn < 0.5 ? 'kein Wind' : `${fmt(kn)} kn`),
    el('span', {}, kn < 0.5 ? '' : `${side}${sector} · aus ${compassName(Math.round(fromDeg))}`),
    ...(shelter < 0.9 ? [el('span', { class: 'wg-lee' }, `abgedeckt: ${Math.round(shelter * 100)} %`)] : []),
  );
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
/** Testhaken für Skripte: Regler je Rechenschritt (DT) und Zeitraffer – im normalen Betrieb leer */
const testHook = { ctl: null as null | ((dt: number) => void), warp: 1 };
stage.onFrame.push((t, dt) => {
  applyKeys(dt);
  if (!st.paused) {
    // Zeitraffer nur in der Vorführung
    const sdt = demo.on && demo.halted ? 0 : Math.min(dt, 0.1) * (demo.on ? demo.speed : testHook.warp);
    acc += sdt;
    const contacts: Contact[] = [];
    while (acc >= DT) {
      if (demo.on && lesson && !ls.done && !ls.fail) {
        const o = PILOTS[lesson.id](lessonApi(), ls.step, demo.mem, DT);
        input.throttle = o.throttle; input.rudder = o.rudder;
        if (o.ring) throwRing();
      }
      if (testHook.ctl && lesson && !ls.done && !ls.fail) testHook.ctl(DT);
      // Leine in der Schraube: Der Motor steht, bis sie klariert ist
      if (engineDead) input.throttle = 0;
      if (mp.sails) { sim.sheets = { ...st.sheet }; sim.jibHold = backHeld; }
      if (traffic) { traffic.update(DT); traffic.observe(sim.x, sim.y, sim.psi); }
      lastForces = step(mp, sim, input, environment(simTime), obstacles(), DT, contacts, mooring.attachments());
      checkGybe();
      simTime += DT;
      acc -= DT;
    }
    if (demo.on && lesson && (ls.done || ls.fail)) { input.throttle = 0; input.rudder = 0; }
    if (hauling) mooring.haul(hauling.id, hauling.dir, sdt);
    {
      // treibende Leinen wandern mit dem Strom und ein wenig mit dem Wind (Faustregel: ≈ 3 % der Windgeschwindigkeit)
      const env = environment(simTime);
      mooring.drift = [env.current[0] - 0.03 * env.windSpeed * Math.cos(env.windFrom), env.current[1] - 0.03 * env.windSpeed * Math.sin(env.windFrom)];
      mooring.depth = waterDepth();
    }
    mooring.update(sdt);
    updateLineSafety(sdt);
    for (const e of mooring.drain()) {
      if (e.includes('gerissen')) sound.bang(); else if (e.includes('✓')) sound.creak();
      showToast(e, e.includes('gerissen') || e.includes('zu weit') ? 'warn' : e.includes('✓') ? 'ok' : 'info');
    }
    handleContacts(contacts);
    checkTask(sdt);
    {
      const env = environment(simTime);
      const dirNow = env.windFrom, free = env.windSpeed / Math.max(0.05, shelter);
      windStreaks.update(sdt, sim.x, sim.y, dirNow, free, harbor.shelters.length ? (x, y) => shelterFactor(harbor.shelters, x, y, dirNow, mp.windH) : null, isWater);
    }
    updateLesson(sdt);
    updateMob(sdt);
    if (demo.on) { helm.throttle.set(input.throttle); helm.rudder.set(rudderSliderValue()); }
    track.add(sim.x, sim.y);
  }
  {
    const gear = Math.abs(input.throttle) < 0.02 ? 0 : Math.sign(input.throttle);
    if (gear !== lastGear && !st.paused) sound.clunk();
    lastGear = gear;
    const env = environment(simTime);
    const c = Math.cos(sim.psi), sn = Math.sin(sim.psi);
    const ax = -env.windSpeed * Math.cos(env.windFrom) - (sim.u * c - sim.v * sn + env.current[0]);
    const ay = -env.windSpeed * Math.sin(env.windFrom) - (sim.u * sn + sim.v * c + env.current[1]);
    const sf = lastForces?.sail;
    sound.update({
      throttle: input.throttle, engineOn: !!st.boat.motor || !mp.sails || input.throttle !== 0,
      speed: Math.hypot(sim.u, sim.v), aws: Math.hypot(ax, ay),
      flog: sf ? Math.max(0, (Math.max(sf.main?.luff ?? 0, sf.head?.luff ?? 0, sf.mizzen?.luff ?? 0) - 0.2) / 0.6) : 0,
      bow: st.boat.hull.bowThruster ? input.bow : 0, paused: st.paused,
    });
  }
  placeBoat(boatGroup, sim.x, sim.y, sim.psi);
  if (traffic && trafficGroup) placeBoat(trafficGroup, traffic.x, traffic.y, traffic.psi);
  updateSailView(t);
  // leichte Krängung durch Querwind und Drehung (nur Optik)
  // unter Segeln: gerechnete Krängung (sim.heel > 0 = nach Bb, Drehung um die Längsachse des Boots)
  const heel = mp.sails ? -(sim.heel ?? 0)
    : lastForces ? Math.max(-0.12, Math.min(0.12, -lastForces.windY / (st.boat.hull.displacement * 9.81) * 2.5)) : 0;
  boatGroup.rotation.order = 'YXZ';
  boatGroup.rotation.x = heel;
  boatGroup.position.y = 0.03 * Math.sin(t * 1.3);
  if (lastForces) {
    const f = lastForces;
    setArrow(arrows.thrust, mp.propX, -0.3, f.thrust, 0);
    setArrow(arrows.walk, mp.propX, -0.2, 0, f.walk);
    setArrow(arrows.rudder, mp.rudderX, 0.2, 0, f.rudderY);
    setArrow(arrows.wind, mp.windX, st.boat.hull.freeboard + 1.5, 0, f.windY);
    setArrow(arrows.bow, mp.bowX, -0.2, 0, f.bow);
  }
  mooringView.update(mooring, st.boat, sim, landZ);
  {
    // Carla steht vor dem Sturz im Cockpit an der Seite, nach der sie fällt
    const L = st.boat.hull.loa, bx = -0.22 * L, side = lesson?.setup.mob?.side ?? 1;
    mobView.update(mob.st, !!mobKind(), mobKind() ?? 'person', boatGroup, { x: bx, y: side * Math.max(0.2, mooring.halfBeamAt(bx) - 0.35), z: deckHeight(st.boat, L / 2 - bx) }, t);
  }
  helm3d?.update(sim.rudder);
  harborView.animate(t);
  updateCamera(dt);
  updateSelRing();
  updateLineArrows();
  updateMobTag();
  hudT += dt;
  if (hudT > 0.1) { hudT = 0; renderHud(); }
});

// ── Kompaktes Layout (Smartphone, Tablet hochkant) ────────────────────
// Wie im Segelplan: Tab-Leiste unten, Panels als Sheet. Das Steuer bleibt immer sichtbar,
// die Sheets öffnen über ihm – beim Anlegen braucht man Leinen und Steuer zugleich.
type HafenSheet = 'menu' | 'leinen';
const hafenSheets: Record<HafenSheet, HTMLElement> = { menu: left, leinen: right };
let openSheet: HafenSheet | null = null;
const tabbar = el('nav', { id: 'tabbar' });
document.getElementById('app')!.append(tabbar);
const sheetTabs = new Map<HafenSheet, HTMLButtonElement>();
for (const [id, icon, label] of [['menu', '☰', 'Boot und Aufgabe'], ['leinen', '⚓', 'Leinen und Crew']] as [HafenSheet, string, string][]) {
  const b = el('button', { type: 'button' }, el('i', {}, icon), el('span', {}, label));
  b.addEventListener('click', () => setHafenSheet(openSheet === id ? null : id));
  sheetTabs.set(id, b);
  tabbar.append(b);
}
function setHafenSheet(id: HafenSheet | null) {
  openSheet = id;
  for (const [k, e] of Object.entries(hafenSheets)) e.classList.toggle('sheet-open', k === id);
  for (const [k, b] of sheetTabs) b.classList.toggle('on', k === id);
}
// Lektion gestartet: Menü zu, damit man die Anleitung und das Boot sieht
const closeMenuSheet = () => { if (document.body.classList.contains('compact') && openSheet === 'menu') setHafenSheet(null); };
lessonList.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button.lgo, button.ldemo')) closeMenuSheet(); });
function applyHafenLayout() {
  const w = window.innerWidth, h = window.innerHeight;
  const c = w < 900 || h < 560;
  document.body.classList.toggle('compact', c);
  document.body.classList.toggle('side-sheet', c && w > h * 1.25);
  helm.rudder.set(rudderSliderValue()); helm.throttle.set(input.throttle);
  if (!c) setHafenSheet(null);
  focusView();
}
window.addEventListener('resize', applyHafenLayout);
applyHafenLayout();
// Höhe des Steuers als CSS-Variable: Instrumente und Sheets liegen darüber
new ResizeObserver(() => { document.body.style.setProperty('--helm-h', `${helmEl.offsetHeight}px`); focusView(); }).observe(helmEl);
/** Hochkant reicht der Steuerstand über die ganze Breite: Das Bild rückt in den freien Teil darüber, sonst liegt das Boot dahinter */
function focusView() {
  const b = document.body.classList;
  if (!b.contains('compact') || b.contains('side-sheet')) { stage.setFocus(null); return; }
  const vr = stage.renderer.domElement.getBoundingClientRect(), top = hud.getBoundingClientRect().bottom, bottom = helmEl.getBoundingClientRect().top;
  stage.setFocus({ x: 0, y: top - vr.top, w: vr.width, h: Math.max(100, bottom - top) });
}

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
  setTimeout(() => { intro.hidden = true; intro.classList.remove('leaving'); }, 450);
  setPaused(false);
}));

if (!intro) setPaused(false);

// Für Tests und Screenshots (scripts/shot.mjs): Zustand von außen lesen und steuern
(window as unknown as { __hafen: unknown }).__hafen = {
  get sim() { return sim; }, input, st, setPaused, restart, setCam,
  /** Bildschirmlage einer Klampe bzw. eines Weltpunkts (für Tests) */
  screenOf: (x: number, y: number, z = 0) => { const r = stage.renderer.domElement.getBoundingClientRect(); const v = new THREE.Vector3(x, z, -y).project(stage.camera); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; },
  cleatScreen: (id: LineId) => { const sp = cleatSpots().find((c) => c.lines.includes(id) && (mooring.lines[id].def.side === 0 || Math.sign(c.by) === mooring.lines[id].def.side))!; const r = stage.renderer.domElement.getBoundingClientRect(); const v = spotPos(sp.bx, sp.by).project(stage.camera); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; }, mooringView, stage, demo, get ls() { return ls; },
  setTask: (t: TaskId) => { st.task = t; taskSel.set(t); harborView.setTask(harbor.tasks[t]); restart(); },
  setBoat: (id: string) => { boatSel.set(id); setBoat(findBoat(id, HARBOR_BOATS)!); },
  depthAt: (x: number, y: number) => (harbor.depth ? depthAt(harbor.depth, x, y) : Infinity),
  isWater: (x: number, y: number) => isWater(x, y),
  lesson: (id: string, show = false) => startLesson(HARBOR_LESSONS.find((l) => l.id === id)!, show),
  get mob() { return mob.st; }, get lessonApi() { return lessonApi(); },
  test: testHook, throwRing, setJibLatch, toggleSail,
};
Object.defineProperty((window as unknown as { __hafen: object }).__hafen, 'mooring', { get: () => mooring });
