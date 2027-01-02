import { belegungAusAdresse, belegungInAdresse, BELEGUNG_STANDARD, type Belegung } from './belegung';
import * as THREE from 'three';
import { bootsSchalter, cloneBoat, findBoat, HARBOR_BOATS } from '../model/boats';
import type { BoatPreset, SailRole } from '../model/types';
import { initialState, buildManeuverParams, KN, kraengungAmWind, RUDDER_MAX, scheinbarerWind, step, type Contact, type Environment, type Forces, type ManeuverParams, type ManeuverState } from '../physics/maneuver';
import { propDiameter } from '../physics/hydro';
import { buildSailModel, SCHOT_MAX, type SailModel } from '../physics/sailForces';
import { createStage } from '../view/scene';
import { alsZeit, ZEIT_VORGABE, type Zeit } from '../view/tageszeit';
import { Bildrate, geraet, merkeGesunken, merkeQualitaet, QUALITAETEN, startQualitaet, type Qualitaet } from '../view/quality';
import { flaggenOrt } from '../view/bootsfeld';
import { buildFlagge } from '../view/flagge';
import { bootsName, buildMooredBoat, eigenerName, HarborView, placeBoat, Track } from '../view/harborView';
import { disposeGroup, RigView } from '../view/rigView';
import { el, section, segmented, toggle } from '../ui/controls';
import { amFesten, ausDybdemodel, ausRws, buildHarbor, depthAt, ENTRANCE_Y, QUAY_Y, UEBUNG_MOLE, type Harbor, type LineId, type ShorePoint, type TaskId } from './harbor';
import { felsHoehe, felsTiefe } from './fels';
import { istAnker, LINE_DEFS, linesDone, mindestKette, Mooring, type LineState, zugWort } from './crew';
import { decksplan, type Landlage, type Leinenzustand, type PlanLeine, type PlanPerson } from './decksplan';
import { MooringView } from '../view/mooringView';
import { SICHT } from '../view/sichtkegel';
import { shelterFactor } from '../physics/shelter';
import { WindStreaks } from '../view/windStreaks';
import { Kielwasser } from '../view/kielwasser';
import { Aufzeichnung } from './aufzeichnung';
import { bewerte, type Bewertung } from './bewertung';
import { hafenplan } from './hafenplan';
import { rueckblick } from './rueckblick';
import { geladen } from '../ui/laden';
import { Nachtlichter } from '../view/nachtlichter';
import { Handlampe } from '../view/handlampe';
import { bugZeichen, gashebel, ruder, segelbild, type Regler, type SegelLage, type Segelzustand } from './steuerstand';
import { buildHelm, steeringOf, type Steering } from '../view/helmView';
import { ERFUNDEN, FRUEHER, planDa, ladePlan, PLANS, sichtbar } from './plans';
import { wechselbild } from './wechselbild';
import { buildPlanHarbor, schwojen } from './planHarbor';
import { PILOTS } from './pilots';
import { gehtNicht, HARBOR_LESSONS, lektionsWind, merkeLauf, SCHWELL_PENDEL, type HarborLesson, type Laufwerte, type LessonApi } from './lessons';
import { HarborSound } from './sound';
import { feedbackAngaben } from '../ui/feedback';
import { siteNav } from '../ui/siteNav';
import { ManOverboard, MOB_NAME, MobView } from './mob';
import { deckHeight } from '../model/rig';
import { LINKS } from '../ui/links';
import { starteZaehler, zaehle } from '../ui/zaehler';
import { Pendler, Traffic, type TrafficSetup } from './traffic';
import { ausruf } from './bekannte';
import { imRuss, Verkehr, type Fahrt } from './verkehr';
import { Verkehrsbild } from '../view/verkehrsschiffe';
import { drehzahl } from '../model/drehzahl';
import { Klappbruecke } from './klappbruecke';
import { Brueckenstau } from './brueckenstau';
import { Auslauf } from './auslauf';
import { belegeSchleuse, Kammerboote, wandAus } from './schleusenboote';
import { KlappbrueckeView } from '../view/klappbrueckeView';
import { ZweiklappenbrueckeView } from '../view/zweiklappenbruecke';
import { istSchleuse, Schleuse, SCHLEUSEN, uebungsschleuse } from './schleuse';
import { Schleusentore } from '../view/schleusentore';
import { tidenstrom, ueberMittel, wasserstand, type TideLage } from './tide';
import { rumpfWelle, schiffsWellen, schwellWerte, seegang, seeNach, seeWerte, ueberlagert, type Seegang, type WellenAn } from '../physics/seegang';
import { istWasser, pointIn, wehtVomKai } from './kai';
import { an, ladeSchalter, probeText } from '../ui/schalter';
import { aufgabenAuftrag, lehrer as baueLehrer, lesezeit } from './lehrer';
import { griffJetzt, type Griff } from './zeigen';
import { eingestellt, schalterzeile, zeile } from './einstellungen';
import { mitReff, reffText } from '../model/reff';
import { dauer as arbeitsdauer, Segelarbeit, type Arbeit, type Ereignis, type Lauf } from './segelarbeit';
import { buildRig, DEFAULT_TRIMS, sailArea } from '../model/rig';
import { ausAdresse, gemerkte, hindernis, inAdresse, kursAusPsi, psiAusKurs, saubererName, speichere, type Stelle } from './stelle';
import { stelleDialog } from './stelleDialog';
import { bankPlatz, Beobachter } from './zuschauer';
import { dauer, Skipperlaune, type Fluchgrund } from './fluchen';
import { rumpfVon } from './klangStoss';
import { antwort, sprueche } from './bier';
import { Scherze, type Buehne } from './scherze';
import { ZuschauerView } from '../view/zuschauerView';
import { reihenfolge, THEMEN, themaVon, verb } from './uebungsthemen';
import { hafenName } from './revierkarte';
import { lektionenGeschafft, merkeGeschafft, startleiste, type Modus, type Wahl } from './startleiste';
import { startbild as baueStartbild, type Startbild } from './startbild';

starteZaehler('hafenkino');

// Hafenkino: An- und Ablegen. Physik in festen Zeitschritten (1/120 s) im Hauptthread – das Modell ist klein.

const DT = 1 / 120;
const deg = (r: number) => (r * 180) / Math.PI;
const rad = (d: number) => (d * Math.PI) / 180;
const fmt = (v: number, d = 1) => v.toFixed(d).replace('.', ',');

type CamMode = 'oben' | 'achtern' | 'frei';

/** Crew außer dem Skipper; einzelne Lektionen legen eine andere Zahl fest */
const CREW = 2;

const params = new URLSearchParams(location.search);
if (FRUEHER[params.get('hafen') ?? '']) { params.set('hafen', FRUEHER[params.get('hafen')!]); history.replaceState(null, '', `?${params}${location.hash}`); }
/** Der Link hat Schalter dieses Geräts umgestellt (?probe=…) */
const probeNeu = ladeSchalter(() => bootsSchalter(an));
bootsSchalter(an);
/** Drehsinn des Propellers: in der Startleiste gewählt, gilt für jedes Boot */
let propeller: 'rechts' | 'links' = params.get('propeller') === 'links' ? 'links' : 'rechts';
const mitPropeller = (b: BoatPreset) => { const c = cloneBoat(b); c.hull.propHand = propeller; return c; };
const st = {
  boat: mitPropeller(findBoat(params.get('boot'), HARBOR_BOATS) ?? HARBOR_BOATS[0]),
  task: ((params.get('aufgabe') as TaskId) || 'frei') as TaskId,
  /** 'uebung' oder die id eines echten Hafenplans */
  belegung: belegungAusAdresse(params.get('belegung')),
  harbor: params.get('hafen')?.startsWith('schleuse') ? 'schleuse' : params.get('hafen') === 'schaere' && an('fels') ? 'schaere' : PLANS.some((p) => p.id === params.get('hafen') && sichtbar(p.id)) ? params.get('hafen')! : 'uebung',
  windKn: 8,
  windFromDeg: 270,   // nautisch: aus West
  gust: 0.2,
  currentKn: 0,
  currentToDeg: 90,
  /** Tide (Modell, ADR 0032), nur in Häfen mit Tide und nicht in Lektionen */
  tide: 'keine' as TideLage,
  /** Seegang vor der Mole (Hs in m, 0 = keiner) und Motorboot mit Schwell; nur Übungshafen, nicht in Lektionen */
  see: 0,
  schwell: false,
  /** auch aus dem Link, damit sich eine Stelle im Abendlicht teilen lässt */
  zeit: alsZeit(params.get('zeit')) ?? ZEIT_VORGABE,
  cam: 'achtern' as CamMode,
  showForces: true,
  paused: false,
  crew: CREW,
  /** Segelboote: Start mit gesetzten Segeln oder unter Maschine */
  antrieb: (params.get('hafen')?.startsWith('schleuse') ? 'motor' : 'segel') as 'segel' | 'motor',
  steering: 'rad' as Steering,
  /** Schoten: null = Autotrimm, sonst Schotwinkel (°) */
  sheet: { head: null, main: null, mizzen: null } as Record<SheetGroup, number | null>,
  /** einzeln gesetzt bzw. geborgen (Vorsegel samt Schonersegel) */
  up: { head: false, main: false, mizzen: false } as Record<SheetGroup, boolean>,
};
st.steering = steeringOf(st.boat);
/** gemerkte Stelle aus dem Link: Dort beginnt das freie Fahren in diesem Hafen, auch nach „Neu starten“ */
let stelle: Stelle | null = ausAdresse(params, st.harbor, st.boat.id);
/** warum dort gerade nicht gestartet werden kann */
let stelleBelegt: string | null = null;
if (stelle) { st.task = 'frei'; st.windKn = stelle.windKn; st.windFromDeg = stelle.windAus; st.antrieb = stelle.segel ? 'segel' : 'motor'; }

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
const arbeit = new Segelarbeit();
const segelKey = () => { const w = arbeit.wirkt(); return `${st.up.main ? `G${w.main}` : ''}${st.up.mizzen ? 'B' : ''}${st.up.head ? `F${w.head}` : ''}`; };
const sailModels = new Map<string, SailModel>();
let sailModelsFor: BoatPreset | null = null;
function applySails() {
  // Alle Segel geborgen: Motorfahrt mit der dafür abgestimmten Rechnung (Rumpf und Rigg im Wind)
  if (st.boat.motor || !anySailUp()) { mp.sails = null; return; }
  if (sailModelsFor !== st.boat) { sailModels.clear(); sailModelsFor = st.boat; }
  const key = segelKey();
  let m = sailModels.get(key);
  if (!m) {
    // geborgene Segel: wie im Segelplan ausgeblendet; Rigg und Rumpf bleiben im Wind
    const down: SailRole[] = [...(st.up.main ? [] : ['main'] as const), ...(st.up.mizzen ? [] : ['mizzen'] as const), ...(st.up.head ? [] : ['jib', 'jib2', 'foresail'] as const)];
    const b = mitReff(st.boat, arbeit.wirkt());
    m = buildSailModel({ ...b, rig: { ...b.rig, hidden: [...(b.rig.hidden ?? []), ...down] } });
    sailModels.set(key, m);
  }
  mp.sails = m;
}
/** je Hafen und Boot nur einmal gebaut: große Häfen kosten spürbar Zeit; am fertigen Hafen ändert niemand etwas */
const haefen = new Map<string, Harbor>();
function hafenFuer(id: string, bootId: string, belegung: Belegung = 'normal'): Harbor {
  const key = `${id}/${bootId}/${belegung}`, b = findBoat(bootId, HARBOR_BOATS)!, plan = PLANS.find((p) => p.id === id);
  if (!haefen.has(key)) haefen.set(key, plan ? buildPlanHarbor(b, plan, belegung) : istSchleuse(id) ? uebungsschleuse(b, SCHLEUSEN[id].ab, SCHLEUSEN[id].hub) : buildHarbor(b, id === 'schwimmsteg', id === 'schaere'));
  return haefen.get(key)!;
}
// nur der gewählte Hafen wird geladen (ADR 0030); klappt das nicht, geht es im Übungshafen los
await ladePlan(st.harbor).catch(() => { st.harbor = 'uebung'; });
const makeHarbor = () => hafenFuer(st.harbor, st.boat.id, st.belegung);
let harbor: Harbor = makeHarbor();
// Hafenplan (Taste 4): Skizze von oben, das Boot fährt mit
const rbKnopf = el('button', { type: 'button', class: 'ghost', title: 'Eigene Fahrt von oben ansehen (6)' }, '⏱ Rückblick');
const plan = hafenplan((an) => planBtn.classList.toggle('on', an), { kopf: rbKnopf });
/** Manöver-Rückblick (Taste 6): die Fahrt seit dem Start; das Spiel steht, solange er offen ist */
const aufzeichnung = new Aufzeichnung();
let rbPause = false;
const rueck = rueckblick(aufzeichnung, (an) => { if (an) { rbPause = st.paused; setPaused(true); } else setPaused(rbPause); });
function zeigeRueckblick() {
  if (aufzeichnung.proben.length < 2) { showToast('Noch nichts gefahren – der Rückblick beginnt mit der Fahrt', 'info'); return; }
  if (plan.offen) plan.umschalten(false);
  rueck.oeffne(harbor, st.boat, st.boat.hull.draft);
}
rbKnopf.addEventListener('click', zeigeRueckblick);
function rueckblickKnopf(cls = 'ghost') { const b = el('button', { type: 'button', class: cls, title: 'Eigene Fahrt von oben ansehen (6)' }, '⏱ Rückblick'); b.addEventListener('click', zeigeRueckblick); return b; }
plan.setHafen(harbor, st.boat.hull.draft);
document.getElementById('app')!.append(plan.root, rueck.root);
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
const stage = createStage(document.getElementById('viewport')!, { ohneMsaa: true });
stage.controls.maxDistance = 160;
stage.controls.maxPolarAngle = Math.PI * 0.48; // nicht unter Wasser
stage.scene.add(stage.sun.target);
const sc = stage.sun.shadow.camera as THREE.OrthographicCamera;
sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.updateProjectionMatrix();
stage.water.uniforms.uWave.value = 0.04; // Hafenbecken: kaum Seegang

const harborView = new HarborView();
/** Fördeby: Am Mast der Segelschule weht je Thema ein Wimpel, bunt, wenn alle seine Übungen geschafft sind */
const wimpel = () => { const d = lektionenGeschafft(); harborView.setzeWimpel(THEMEN.map((t) => t.uebungen.every(([id]) => d.has(id)))); };
wimpel();
// Darstellungsstufe (ADR 0025): „hoch“ mit größerem Schattenbereich, damit auch Kai und Nachbarn Schatten werfen
function setQualitaet(q: Qualitaet, merken = true) {
  stage.setAufloesung(1);
  stage.water.setWolken(true);
  stage.setQualitaet(q);
  const r = q === 'hoch' ? 60 : 30;
  sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.far = q === 'hoch' ? 260 : 200; sc.updateProjectionMatrix();
  harborView.setStufe(q);
  // Milchglas hinter den Tafeln rechnet der Browser in jedem Bild neu (hafen.css)
  document.body.classList.toggle('ohne-milchglas', q !== 'hoch');
  if (merken) merkeQualitaet(q);
  bildrate.neu();
  renderQualBtn();
}
const bildrate = new Bildrate((stark) => {
  const i = QUALITAETEN.findIndex(([q]) => q === stage.qualitaet);
  // Als Erstes ohne Wolken im Wasser: fällt kaum auf, spart in „normal“ rund ein Zehntel der Bildzeit
  if (stage.qualitaet === 'normal') stage.water.setWolken(false);
  // Dann die Auflösung senken (kaum sichtbar), dann eine Stufe einfacher; stockt es stark, sofort beides
  if (stage.aufloesung > 0.71 && (!stark || i <= 0)) { stage.setAufloesung(stage.aufloesung - 0.15); bildrate.neu(); return; }
  if (i <= 0) return;
  setQualitaet(QUALITAETEN[i - 1][0], false);
  if (stark) stage.setAufloesung(0.7);
  if (stage.qualitaet === 'normal') stage.water.setWolken(false);
  merkeGesunken(stage.qualitaet);
  qualBtn.title = `Bild ruckelte, darum eine Stufe einfacher. ${qualTitel}`;
});
stage.onRawFrame.push((dt) => bildrate.tick(dt));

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
// Hinnerk und Fiete auf der Bank am Liegeplatz; in Lektionen und Vorführungen sitzen sie nicht da, dort spricht der Lehrer
const zuschauer = new ZuschauerView(document.getElementById('app')!, (r) => { if (r === 'lachen') sound.lachen(); if (r === 'klatschen') sound.klatschen(); });
stage.scene.add(zuschauer.group);
const beobachter = new Beobachter();
/** Liegeplatz, auf den die beiden schauen; null: nichts anzulegen (ablegen, ankern, Mensch über Bord, Lektion) */
let zuschauerZiel: { x: number; y: number } | null = null;
/** so viele Leinen lagen zuletzt im Wasser */
let nassVor = 0;
/** Blessuren dieses Manövers: Stöße über die Fender hinaus, gerissene Leinen, Leine in der Schraube (für die Zuschauer) */
let blessuren = 0;
const laune = new Skipperlaune();
/** so lange (s) kommt die Crew schon nicht zum Festmachen, weil das Boot zu schnell oder zu weit weg ist */
let vergeblich = 0;
const windStreaks = new WindStreaks();
stage.scene.add(windStreaks.mesh);
const kielwasser = new Kielwasser();
stage.scene.add(kielwasser.group);
const nachtlichter = new Nachtlichter();
stage.scene.add(nachtlichter.group);
const lampe = new Handlampe(stage.water);
nachtlichter.group.add(lampe.licht, lampe.licht.target);
let zeitWechsel: ((z: Zeit) => void) | null = null;
/** Tageszeit nach der Startleiste bzw. nach der Lektion; Nacht nur, wo Feuer und Laternen bekannt sind */
function stelleZeit(z: Zeit = lesson ? (lesson.setup.nacht ? 'nacht' : 'tag') : st.zeit) {
  if (z === 'nacht' && !harbor.feuer) z = 'tag';
  const an = z === 'nacht', neu = z !== stage.zeit, dunkler = an !== stage.nacht;
  stage.setZeit(z);
  stage.setDunst(harbor.dunst);
  nachtlichter.setZeit(z, harbor, festTiefer);
  windStreaks.setZeit(z);
  (track.line.material as THREE.LineBasicMaterial).opacity = an ? 0.08 : 0.45;
  document.body.classList.toggle('nacht', an);
  quelleFeuer.textContent = !an || !harbor.attribution ? '' : harbor.feuer?.some((f) => !f.fern) ? ' · Feuer vielleicht unvollständig' : harbor.feuer?.length ? ' · Im Hafen ist kein Feuer verzeichnet, Feuer der Umgebung vielleicht unvollständig' : ' · Hier ist kein Feuer verzeichnet';
  setLampe(an && lampe.an);
  if (dunkler && st.cam !== 'frei') snapCamera();
  if (neu) zeitWechsel?.(z);
}
const isWater = (x: number, y: number) => istWasser(harbor, x, y);

// Windanzeige im Bild: bezogen aufs Boot (Bug oben) – woher der Wind kommt, wie stark, wie abgedeckt
const gaugeCanvas = el('canvas', {}) as HTMLCanvasElement;
const gaugeText = el('div', { class: 'wg-text' });
const windLess = el('button', { type: 'button', class: 'wg-btn', title: 'Wind schwächer (Taste ,)' }, '−');
const windMore = el('button', { type: 'button', class: 'wg-btn', title: 'Wind stärker (Taste .)' }, '+');
const windGauge = el('div', { id: 'windgauge', title: 'Wind am Boot, Bug zeigt nach oben. Gelber Pfeil: woher der Wind kommt; Länge = Stärke. N: Norden.\nAm Ring ziehen (Tasten K / L): Windrichtung. −/+, Mausrad (Tasten , / .): Windstärke.' },
  gaugeCanvas, gaugeText, el('div', { class: 'wg-row' }, windLess, windMore));
document.getElementById('app')!.append(windGauge);
// Wind direkt an der Anzeige einstellen; die Startleiste übernimmt die Werte beim nächsten Öffnen
function setWindKn(kn: number) {
  st.windKn = Math.max(0, Math.min(30, Math.round(kn)));
}
function setWindFrom(fromDeg: number) {
  st.windFromDeg = ((Math.round(fromDeg / 5) * 5) % 360 + 360) % 360;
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
// Smartphone: klein nur Anzeige; Antippen klappt sie auf (Text, −/+, Ring ziehen), noch einmal oder daneben tippen klappt zu
const gaugeKlein = () => document.body.classList.contains('compact') && !windGauge.classList.contains('offen');
windGauge.addEventListener('click', (e) => {
  if (!document.body.classList.contains('compact') || (e.target as HTMLElement).closest('.wg-row')) return;
  // aufgeklappt gehört der Ring dem Ziehen; zu geht es über den Text oder daneben
  if (windGauge.classList.contains('offen') && e.target === gaugeCanvas) return;
  windGauge.classList.toggle('offen');
});
document.addEventListener('pointerdown', (e) => { if (!windGauge.contains(e.target as Node)) windGauge.classList.remove('offen'); }, { capture: true });
gaugeCanvas.addEventListener('pointerdown', (e) => { if (gaugeKlein()) return; gaugeDrag = true; gaugeCanvas.setPointerCapture(e.pointerId); gaugeAim(e); e.preventDefault(); });
gaugeCanvas.addEventListener('pointermove', (e) => { if (gaugeDrag) gaugeAim(e); });
const endGaugeDrag = () => { gaugeDrag = false; };
gaugeCanvas.addEventListener('pointerup', endGaugeDrag);
gaugeCanvas.addEventListener('pointercancel', endGaugeDrag);
/** Höhe des Lands an einer Stelle (Steg niedriger als Kai) */
function landZ(x: number, y: number) {
  for (const f of harbor.felsen ?? []) { const z = felsHoehe(f, x, y); if (z !== null && z > -0.2) return z + 0.03; }
  if (harbor.areas.length) {
    // Stege zuerst (liegen über dem Wasser, oft neben dem Land)
    const a = harbor.areas.find((ar) => ar.kind === 'steg' && pointIn(ar.pts, x, y)) ?? harbor.areas.find((ar) => pointIn(ar.pts, x, y));
    // auf dem Nachbarboot (Päckchen): Deckshöhe
    // Schären: Fels und Uferband wie gezeichnet
    if (a?.kind === 'land' && harborView.boden) return harborView.boden(x, y) + 0.03 - festTiefer;
    const wirt = a ? undefined : harbor.neighbors.find((n) => Math.hypot(x - n.x, y - n.y) < n.boat.hull.loa / 2);
    if (wirt) return wirt.boat.hull.freeboard + 0.05;
    return (a?.top ?? 1.3) + 0.06 - (a?.kind === 'steg' ? 0 : festTiefer);
  }
  const hoch = harbor.blocks.find((b) => b.hoch && x >= b.x0 - 0.3 && x <= b.x1 + 0.3 && y >= b.y0 && y <= b.y1)?.hoch;
  if (hoch) return hoch + 0.06 - festTiefer;
  const steg = harbor.blocks.find((b) => b.kind === 'steg' && x >= b.x0 - 0.3 && x <= b.x1 + 0.3 && y >= b.y0 && y <= b.y1);
  if (steg) return 0.51 + schwimmHoehe(x, y);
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
sailView.stofflich = true;
sailView.showLabels = false;
let sailShown = '', sailShownAt = 0;
function updateSailView(t: number) {
  const vis = mp.sails?.lastVisual() ?? null;
  const up = !!vis;
  sailView.group.visible = up;
  const fender = boatGroup.getObjectByName('fender');
  if (fender) fender.visible = !up; // unter Segeln sind die Fender an Deck
  boatGroup.traverse((o) => { if (o.userData.furled) o.visible = !mp.sails || !st.up[o.userData.furled as SheetGroup]; });
  if (!vis) return;
  // auch neu aufbauen, wenn ein Segel gesetzt oder geborgen wurde (anderes Modell, gleicher Windzustand)
  const key = vis.key + (vis.mirror ? 'B' : 'S') + segelKey();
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
  boatGroup = buildMooredBoat(st.boat, { name: eigenerName(st.boat) });
  if (st.boat.hull.optik?.hecktasche) { const f = buildFlagge('DE', 0.62); f.position.copy(flaggenOrt(st.boat)); boatGroup.add(f); }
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
  if (!harbor.available.includes(st.task)) st.task = harbor.available[0];
  quelleBild.hidden = !harbor.attribution;
  quelleHaeuser.hidden = !harbor.haeuser?.gemessen;
  quelleBaeume.hidden = !harbor.umgebung?.baumdecke;
  quelleHoehen.hidden = !harbor.fern;
  // Schweden: Gelände im Hafen von Lantmäteriet (CC BY 4.0), das ferne Ufer weiter aus GLO-30
  quelleHoehen.textContent = harbor.attribution?.includes('Lantmäteriet') ? ', Gelände © Lantmäteriet, fernes Ufer © DLR, Airbus DS, provided under COPERNICUS by the EU and ESA' : ', Gelände © DLR, Airbus DS, provided under COPERNICUS by the EU and ESA';
  const tische = harbor.gastro && harbor.nation === 'DE'; // andernorts sind die Tische angenommen
  quelleLuftbild.hidden = !tische && !harbor.abstellplatz && !harbor.platzLuftbild; luftbildWas.textContent = tische ? ', Tische am Kai' : harbor.abstellplatz ? ', Parkplätze' : ', Liegeplätze';
  quelleTiefen.replaceChildren(ausDybdemodel(harbor.depth) ? el('a', { href: DDM_BEDINGUNGEN, target: '_blank', rel: 'noopener' }, 'Danmarks Dybdemodel (Geodatastyrelsen)') : ausRws(harbor.depth) ? el('a', { href: RWS_DATEN, target: '_blank', rel: 'noopener' }, 'Rijkswaterstaat') : 'EMODnet');
  harborView.build(harbor);
  harborView.setTask(harbor.tasks[st.task]);
  plan.setHafen(harbor, st.boat.hull.draft);
}

// ── Lektionen ─────────────────────────────────────────────────────────
let lesson: HarborLesson | null = null;
const ls = { step: 0, hold: 0, t: 0, turned: 0, lastPsi: 0, done: false, fail: null as string | null,
  /** Antwort auf die Frage des aktuellen Schritts (Index der Möglichkeit) und wie lange sie schon steht */
  picked: null as number | null, pickedT: 0, askT: 0,
  /** falsche Antworten seit Beginn */
  wrong: 0,
  /** ab diesem Schritt (ab 1) neu begonnen, davor fuhr der Pilot; 0: von vorn gefahren */
  ab: 0,
  /** Prüfung: ohne Hilfen, Wind leicht verändert, Bewertung am Ende */
  exam: false,
  /** Gieren, Wellen und Fahrt je Schritt */
  lauf: [] as Laufwerte[] };

// Vorführung: Ein Autopilot fährt die Lektion vor, Hebel und Ruder bewegen sich mit
const demo = { on: false, speed: 1, mem: {} as Record<string, any>,
  /** Haltepunkte: Die Vorführung hält nach jedem Schritt an, bis man „weiter“ drückt */
  stops: localStorage.getItem('hafen.vorfuehrung.halt') !== 'aus', halted: false,
  /** im Zeitraffer bis zu diesem Schritt (Index), dann übernimmt man; null: normale Vorführung */
  bis: null as number | null };
/** welche Lektion eine Aufgabe vorführt */
const TASK_DEMO: Partial<Record<TaskId, string>> = { laengsseits: 'ablandig', box: 'box-seitenwind', paeckchen: 'paeckchen', traube: 'paeckchen', boje: 'boje', ablegen: 'vorspring', ankern: 'ankern', mob: 'mob-motor' };

/** vorschau: nur Boot, Hafen und Wind der Lektion zeigen (Startleiste), noch nicht zählen */
function startLesson(l: HarborLesson, showMe = false, exam = false, vorschau = false) {
  const nein = gehtNicht(l, st.boat);
  if (nein) { showToast(`${nein}. Wähle über „↺ Neu“ ein anderes Boot.`, 'warn'); return; }
  // Segel nach Lektion: gesetzt (Schoten bei der Crew) oder geborgen
  // Lektionen spielen im Übungshafen
  if (st.harbor !== (l.setup.hafen ?? 'uebung')) setHarbor(l.setup.hafen ?? 'uebung');
  demo.on = showMe && !!PILOTS[l.id];
  demo.halted = false; demo.bis = null;
  ls.exam = exam && !demo.on;
  if (!vorschau) zaehle(demo.on ? 'lektion-vorfuehrung' : ls.exam ? 'lektion-pruefung' : 'lektion-start', l.id);
  demo.speed = 1;
  lesson = l;
  mode = 'lektion';
  st.task = l.setup.task;
  // Prüfung: Wind etwas anders als in der Übung (± 20°, ± 25 %), damit man nicht nur auswendig fährt
  const jitter = ls.exam && l.setup.wind.kn > 0, kn = lektionsWind(l, st.boat);
  st.windKn = Math.round(kn * (jitter ? 0.75 + 0.5 * Math.random() : 1));
  st.windFromDeg = (l.setup.wind.fromDeg + (jitter ? Math.round((Math.random() * 40 - 20) / 5) * 5 : 0) + 360) % 360;
  st.gust = l.setup.wind.gust ?? st.gust;
  st.currentKn = l.setup.current?.kn ?? 0;
  if (l.setup.current) st.currentToDeg = l.setup.current.toDeg;
  st.crew = l.setup.crew ?? CREW;
  restart();
  lessonCard.hidden = false;
  lehrer.beginne();
  renderLesson();
}

/** Ab diesem Schritt neu beginnen: nur mit Pilot, nicht in Prüfung und Vorführung, und erst, wenn ein Schritt geschafft ist */
const abSchritt = () => (lesson && PILOTS[lesson.id] && !demo.on && !ls.exam && !ls.done && ls.step > 0 ? ls.step + 1 : null);
/** Der Pilot fährt die geschafften Schritte unsichtbar schnell noch einmal, dann übernimmt man an der Stelle, an der es hakte */
function abDiesemSchritt() {
  const n = abSchritt(), l = lesson;
  if (!n || !l) return;
  startLesson(l, true); lehrer.ohneAnsage();
  demo.bis = n - 1; raffT = 0;
}
/** Zeitraffer bis zum gewünschten Schritt, höchstens so viele ms je Bild, damit die Seite bedienbar bleibt (geschätzt) */
const RAFF_MS = 14, RAFF_DT = 1 / 30;
let raffT = 0;
/** länger braucht kein Pilot für eine ganze Übung (scripts/hafen-lektionen.ts), danach lieber von vorn */
const RAFF_MAX = 600;
function raffe() {
  const t0 = performance.now();
  while (demo.bis !== null && performance.now() - t0 < RAFF_MS) {
    const s = lesson?.steps[ls.step];
    if (!lesson || !demo.on) { demo.bis = null; return; }
    if (ls.step >= demo.bis) {
      const n = demo.bis + 1;
      demo.bis = null; demo.on = false; input.bow = 0;
      Object.assign(ls, { ab: n, picked: null, wrong: 0 }); bumps = 0; maxBump = 0; care.fouls = 0; care.wetGear = 0;
      renderLesson(); lehrer.uebergib(n);
      return;
    }
    if (ls.fail || raffT > RAFF_MAX) { const l = lesson; demo.bis = null; startLesson(l); showToast('Das hat nicht geklappt. Du beginnst von vorn.', 'info'); return; }
    // Fragen hat man schon beantwortet
    if (s?.ask) { ls.picked = s.ask.options.findIndex((o) => o.ok); ls.hold = Infinity; }
    simuliere(RAFF_DT); raffT += RAFF_DT;
  }
}

/** Steuer übernehmen: Vorführung endet, die Lektion läuft von hier aus weiter */
function takeOver() {
  if (!demo.on || demo.bis !== null) return;
  demo.on = false;
  input.bow = 0; // das Bugstrahlruder läuft nur, solange jemand drückt
  showToast('Du hast das Ruder', 'info');
  renderLesson();
}

function endLesson() {
  demo.on = false;
  input.bow = 0;
  ls.exam = false;
  lesson = null;
  mode = st.task === 'frei' ? 'frei' : 'aufgabe';
  freieWellen();
  stelleZeit();
  lessonCard.hidden = true; lehrer.ende();
  harborView.setTask(harbor.tasks[st.task]);
  mob.reset();
  renderMobBtn();
  renderAufgabe();
}

/** Wo man vor der Übung war: Hafen, Ort, Wind und Aufgabe. Übungen spielen im Übungshafen, danach geht es dorthin zurück */
let zuvor: { ort: Stelle; belegung: Belegung; task: TaskId; vorfuehrung: boolean; gust: number; currentKn: number; currentToDeg: number } | null = null;
let gefahren = false;
/** beim Wechsel vom Fahren in eine Übung; vorfuehrung: Sie zeigt nur, wie die laufende Aufgabe geht */
function merkeZuvor(vorfuehrung: boolean) {
  if (lesson || !gefahren) return;
  zuvor = { ort: stelleJetzt(), belegung: st.belegung, task: mode === 'aufgabe' ? st.task : 'frei', vorfuehrung, gust: st.gust, currentKn: st.currentKn, currentToDeg: st.currentToDeg };
}
/** Aufgabe zu Ende: genau hier frei weiterfahren, Leinen bleiben fest */
function freiWeiter() {
  lehrer.ende();
  mode = 'frei'; st.task = 'frei'; ergebnis = null; bewertung = null; finished = true;
  harborView.setTask(harbor.tasks.frei); harborView.setZone(null); plan.setZone(null);
  renderAufgabe();
}
/** Übung zu Ende: zurück in den gewählten Hafen, an den Ort von vorhin; im Übungshafen einfach weiterfahren */
async function verlasseLektion(aufgabe?: TaskId) {
  const z = zuvor, ziel = z?.ort.hafen ?? letzteWahl.hafen; zuvor = null;
  endLesson();
  if (ziel === st.harbor && !z?.vorfuehrung && !aufgabe) { freiWeiter(); return; }
  if (ziel !== st.harbor) try { await ladePlan(ziel); } catch { freiWeiter(); showToast('Der Hafen ließ sich nicht laden. Du fährst hier frei weiter.', 'warn'); return; }
  // inzwischen schon etwas anderes gewählt
  if (lesson || einstellen) return;
  if (z) { st.windKn = z.ort.windKn; st.windFromDeg = z.ort.windAus; st.gust = z.gust; st.currentKn = z.currentKn; st.currentToDeg = z.currentToDeg; } else setzeWind(letzteWahl);
  st.belegung = z?.belegung ?? letzteWahl.belegung; st.crew = CREW;
  st.task = aufgabe ?? (z?.vorfuehrung ? z.task : 'frei'); mode = st.task === 'frei' ? 'frei' : 'aufgabe';
  // für eine Übung an ihren Startplatz, sonst dorthin, wo man war
  const vorher = stelle; if (aufgabe) stelle = null; else if (z) stelle = { ...z.ort, name: 'von vorhin' };
  setHarbor(ziel);
  stelle = vorher; renderStelle(); schreibeAdresse();
  renderAufgabe();
  showToast(`Zurück: ${harbor.name}`);
}

function lessonApi(): LessonApi {
  const env = environment(simTime);
  const twa = -deg(Math.atan2(Math.sin(env.windFrom - sim.psi), Math.cos(env.windFrom - sim.psi)));
  return { sim, boat: st.boat, p: mp, harbor, mooring, steering: st.steering, turned: ls.turned, sog: Math.hypot(sim.u, sim.v), t: ls.t,
    twa, sheets: { ...st.sheet }, up: { ...st.up }, gybes: { ...gybeStats }, throttle: input.throttle, jibBack: backHeld, mob: mobApi(), schleuse,
    wet: mooring.wetCount(), fouls: care.fouls, engineDead, order: [...mooring.order], traffic, lauf: ls.lauf,
    lampe: { an: lampe.an, ort: [lampe.licht.target.position.x, -lampe.licht.target.position.z] } };
}
function mobApi(): LessonApi['mob'] {
  if (!lesson?.setup.mob) return null;
  const m = mob.st, r = mob.rel(sim);
  return { inWater: m.inWater, since: m.since, ring: !m.ring ? 'none' : m.ring.reached ? 'ok' : 'short', bx: r.bx, gap: r.gap, side: r.side, dist: r.dist, propDist: mob.propDist(sim), x: m.x, y: m.y, fell: lesson.setup.mob.side };
}
// Übungsboje in freier Fahrt: Z wirft sie über Bord, X den Rettungsring; geborgen, wenn das Boot neben ihr steht
const drill = { on: false, hold: 0, warnT: 0, fahrtT: 0, ueberfahren: 0, schraube: 0, ring: false, geborgen: false };
const mobAufgabe = () => !lesson && mode === 'aufgabe' && st.task === 'mob' && !finished;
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
  // Aufgabe „Mensch über Bord“: Die Boje fällt erst, wenn das Boot 4 s lang Fahrt macht, sonst läge sie gleich daneben
  if (mobAufgabe() && !drill.on && !drill.geborgen) { drill.fahrtT = Math.hypot(sim.u, sim.v) > 2.5 * KN ? drill.fahrtT + dt : 0; if (drill.fahrtT > 4) dropBuoy(); }
  if (!mobKind()) return;
  const env = environment(simTime);
  mob.update(dt, { speed: env.windSpeed, from: env.windFrom }, env.current);
  if (drill.on) checkDrill(dt);
}
/** Übungsboje über Bord (Taste Z) – nicht in Lektionen; ein zweites Mal gibt sie auf */
function dropBuoy() {
  if (lesson) { showToast('In einer Lektion fällt Carla von selbst – die Übungsboje gibt es beim freien Fahren.', 'info'); return; }
  if (drill.on && mobAufgabe()) return;
  if (drill.on) { drill.on = false; mob.reset(); showToast('Übungsboje aufgegeben', 'info'); renderMobBtn(); return; }
  const side: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  mob.fall(sim, side);
  Object.assign(drill, { on: true, hold: 0, warnT: 0, fahrtT: 0, ueberfahren: 0, schraube: 0, ring: false });
  sound.splash();
  showToast(`Boje über Bord an ${side > 0 ? 'Backbord' : 'Steuerbord'}! Ring werfen${taste('X')}, zurück und neben ihr aufstoppen.`, 'warn');
  renderMobBtn();
}
/** Übungsboje: geborgen, wenn sie neben dem Boot liegt und das Boot steht; Warnungen bei Schraube und Überfahren */
function checkDrill(dt: number) {
  const r = mob.rel(sim), L = st.boat.hull.loa, sog = Math.hypot(sim.u, sim.v);
  drill.warnT = Math.max(0, drill.warnT - dt);
  if (!drill.warnT && mob.st.since > 1.5) {
    if (r.gap < -0.1 && sog > 0.8 * KN) { showToast('Boje überfahren – mit einer Person wäre das gefährlich. Langsamer und neben ihr anhalten.', 'warn'); drill.warnT = 5; drill.ueberfahren++; }
    else if (mob.propDist(sim) < 2.5 && Math.abs(input.throttle) > 0.05) { showToast('Schraube dreht neben der Boje! In ihrer Nähe immer auskuppeln.', 'warn'); drill.warnT = 5; drill.schraube++; }
  }
  const ok = r.gap > -0.2 && r.gap < 2 && Math.abs(r.bx) < L / 2 - 0.4 && sog < 0.5 * KN && Math.abs(input.throttle) < 0.05;
  drill.hold = ok ? drill.hold + dt : 0;
  if (drill.hold >= 2) {
    sound.chime();
    showToast(`Boje geborgen ✓ – nach ${fmtTime(mob.st.since)} im Wasser`, 'ok');
    drill.on = false; drill.geborgen = true;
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
  drill.ring = r === 'ok';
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
  // Vorführung: selbst antworten geht auch, sie läuft dann weiter; nach einer falschen Antwort bleibt Zeit zum Lesen
  ls.askT = 0; demo.halted = false;
  if (!o.ok) { ls.wrong++; sound.bump(0.2); } else sound.creak();
  renderLesson();
}

/** Nachbesprechung: was gut lief und was nicht – mit Sternen (3 = sauber) */
function grade(): { stars: number; notes: string[] } {
  const notes: string[] = [];
  let stars = 3;
  const hard = maxBump / KN;
  if (bumps === 0) notes.push('✓ ohne Berührung');
  else if (lesson?.setup.traffic?.welle) { /* Der Schwell drückt das Boot in die Fender: nicht dem Skipper anrechnen */ }
  else { notes.push(`${bumps} Berührung${bumps > 1 ? 'en' : ''}, härteste ${fmt(hard)} kn${hard > 0.6 ? ' – zu schnell, unter 0,5 kn bleiben' : ''}`); if (hard > 0.6) stars--; }
  if (care.fouls) { notes.push(`${care.fouls}× Leine in der Schraube`); stars -= 2; }
  else if (care.wetGear > 0.5) { notes.push(`${fmt(care.wetGear, 0)} s eingekuppelt, während eine Leine im Wasser lag`); stars--; }
  else notes.push('✓ nie mit Leine im Wasser eingekuppelt');
  if (ls.wrong) { notes.push(`${ls.wrong} falsche Antwort${ls.wrong > 1 ? 'en' : ''}`); stars--; }
  if (groundings) { notes.push(`${groundings}× aufgelaufen`); stars--; }
  // Die Schritte davor fuhr der Pilot: höchstens zwei Sterne (Setzung)
  if (ls.ab) { notes.push(`ab Schritt ${ls.ab} gefahren`); stars = Math.min(stars, 2); }
  const werte = lesson?.werte?.(lessonApi());
  if (werte) notes.push(werte);
  notes.push(`Zeit ${fmtTime(ls.t)}`);
  return { stars: Math.max(1, stars), notes };
}

function updateLesson(dt: number) {
  if (!lesson || ls.done || ls.fail) return;
  ls.t += dt;
  ls.turned += Math.atan2(Math.sin(sim.psi - ls.lastPsi), Math.cos(sim.psi - ls.lastPsi));
  ls.lastPsi = sim.psi;
  merkeLauf(ls.lauf, ls.step, sim, wellenJetzt());
  const a = lessonApi();
  const why = lesson.fail?.(a) ?? null;
  if (why) { ls.fail = why; renderLesson(); return; }
  const stp = lesson.steps[ls.step];
  if (stp.ask) {
    // Vorführung: Zeit zum Selbstantworten lassen, dann die richtige Antwort mit Begründung zeigen
    ls.askT += dt;
    const richtig = ls.picked !== null && stp.ask.options[ls.picked].ok;
    if (demo.on && !richtig && ls.askT > 12) pickAnswer(stp.ask.options.findIndex((o) => o.ok));
    if (ls.picked !== null && stp.ask.options[ls.picked].ok && (ls.pickedT += dt) > (demo.on ? 6 : lesezeit(stp.ask.options[ls.picked].why))) ls.hold = Infinity;
  } else if (stp.check(a)) ls.hold += dt; else ls.hold = 0;
  if (ls.hold >= (stp.hold ?? 0.4)) {
    ls.step++; ls.hold = 0; ls.picked = null; ls.pickedT = 0; ls.askT = 0;
    const naechstes = lesson.steps[ls.step]?.traffic;
    if (naechstes) setupTraffic(naechstes);
    // vor einer Frage nicht anhalten: Sie wartet ohnehin auf eine Antwort
    if (demo.on && demo.bis === null && demo.stops && ls.step < lesson.steps.length && !lesson.steps[ls.step].ask) demo.halted = true;
    if (ls.step >= lesson.steps.length) { ls.done = true; sound.chime(); if (!demo.on) zaehle(ls.exam ? 'pruefung-note' : 'lektion-note', `${lesson.id}:${grade().stars}`); showToast(lesson.setup.mob ? `${MOB_NAME} ist wieder da – nach ${fmtTime(mob.st.since)} im Wasser ✓` : `${lesson.title} ✓`, 'ok'); if (!demo.on) { merkeGeschafft(lesson.id, grade().stars); wimpel(); zaehle('lektion-geschafft', lesson.id, true); } if (lesson.tag === 'Anlegen' || (lesson.tag === 'Segeln' && lesson.setup.task !== 'frei')) { setzeBier(true); } }
    renderLesson();
  }
}

/**
 * Start unter Segeln: Aus dem Stand in der Hafeneinfahrt kommt kein Segelboot zurecht. Also vom
 * Startpunkt rückwärts (gegen den Startkurs, meist aus dem Hafen hinaus) ins freie Wasser, Kurs mit
 * Wind von der Seite (60–130°) möglichst nahe am Startkurs, und mit Fahrt.
 */
/** Ablegen unter Segeln: Wind weht vom Land her (ablandig) und reicht zum Segeln */
const canSailOff = () => st.windKn >= 4 && wehtVomKai(harbor, st.boat, st.windFromDeg);
function sailStart(start: ManeuverState): { sim: ManeuverState; sailable: boolean } {
  const L = st.boat.hull.loa, need = st.boat.hull.draft + 0.6;
  const b = harbor.bounds;
  const free = (x: number, y: number) => x > b.x0 + L && x < b.x1 - L && y > b.y0 + L && y < b.y1 - L && isWater(x, y)
    && tiefeHier(x, y) >= need;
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
function setupTraffic(cfg: TrafficSetup | undefined = lesson?.setup.traffic) {
  if (trafficGroup) { stage.scene.remove(trafficGroup); disposeGroup(trafficGroup); trafficGroup = null; }
  traffic = null;
  if (!cfg) return;
  const b = findBoat(cfg.boat !== st.boat.id ? cfg.boat : 'contessa32', HARBOR_BOATS) ?? findBoat('contessa32')!;
  traffic = new Traffic(b, cfg);
  trafficGroup = buildMooredBoat(b, { nachbar: true, name: bootsName(5) });
  stage.scene.add(trafficGroup);
  placeBoat(trafficGroup, traffic.x, traffic.y, traffic.psi);
}
/** Seegang vor dem Übungshafen (Modell, ADR 0027); null = keiner */
let see: Seegang | null = null;
function setSee(s?: HarborLesson['setup']['see']) { see = s?.hoehe ? { hoehe: s.hoehe, nach: rad(90 - s.nachDeg), mole: UEBUNG_MOLE } : null; }
/** Motorboot, das im freien Fahren und in Aufgaben Schwell macht (Startleiste) */
let pendler: Pendler | null = null;
/** Seegang und Schwell nach der Startleiste, ohne Lektion; nur im Übungshafen, denn nur dort kennt das Modell die Mole */
function freieWellen() {
  const hier = st.harbor === 'uebung';
  pendler = hier && st.schwell ? new Pendler(...SCHWELL_PENDEL) : null;
  setupTraffic(pendler?.cfg);
  setSee(hier ? { hoehe: st.see, nachDeg: seeNach(st.windFromDeg) } : undefined);
}
/** Passierende Schiffe : nur beim freien Fahren in Häfen mit Fahrweg, nicht in Aufgaben, Lektionen, Vorführungen und Törns */
let verkehr: Verkehr | null = null;
let verkehrsbild: Verkehrsbild | null = null;
let imToern = false;
const ich = { x: 0, y: 0, psi: 0, loa: 0, beam: 0, vx: 0, vy: 0 };
const meinBoot = () => { ich.x = sim.x; ich.y = sim.y; ich.psi = sim.psi; ich.loa = st.boat.hull.loa; ich.beam = st.boat.hull.beam; ich.vx = sim.u * Math.cos(sim.psi) - sim.v * Math.sin(sim.psi); ich.vy = sim.u * Math.sin(sim.psi) + sim.v * Math.cos(sim.psi); return ich; };
function setzeVerkehr() {
  verkehrsbild?.entferne(); verkehr = null; verkehrsbild = null; russ = { nr: -1, seit: 0 };
  const faehrt = !!harbor.verkehr && !lesson && !demo.on && mode === 'frei' && !imToern && eingestellt('verkehr');
  laufeAus(faehrt);
  if (!harbor.verkehr || !faehrt) return;
  verkehr = new Verkehr(harbor.verkehr, harbor, meinBoot(), Math.random() * 4e9);
  verkehrsbild = new Verkehrsbild();
  stage.scene.add(verkehrsbild.group);
}
/** Schiffe, die im Verkehr mitfahren, liegen dann nicht zugleich am Kai: Bild, Hindernis, Windschatten und Lichter weg oder wieder da */
let vomKai: { obstacles: typeof harbor.obstacles; shelters: typeof harbor.shelters } | null = null;
function laufeAus(weg: boolean) {
  if (!harbor.schiffe?.some((s) => s.faehrt) || !!harbor.ausgelaufen === weg) return;
  harbor.ausgelaufen = weg;
  if (weg) {
    const orte = harbor.schiffe.filter((s) => s.faehrt), dort = (pts: [number, number][]) => orte.some((s) => pts.length === 8 && Math.hypot(pts.reduce((q, p) => q + p[0], 0) / 8 - s.x, pts.reduce((q, p) => q + p[1], 0) / 8 - s.y) < s.l * 0.1);
    vomKai = { obstacles: harbor.obstacles.filter((o) => o.kind === 'boot' && dort(o.pts)), shelters: harbor.shelters.filter((s) => s.pts && dort(s.pts as [number, number][])) };
    for (const o of vomKai.obstacles) harbor.obstacles.splice(harbor.obstacles.indexOf(o), 1);
    for (const s of vomKai.shelters) harbor.shelters.splice(harbor.shelters.indexOf(s), 1);
  } else if (vomKai) { harbor.obstacles.unshift(...vomKai.obstacles); harbor.shelters.unshift(...vomKai.shelters); vomKai = null; }
  if (harborView.ausflug) harborView.ausflug.visible = !weg;
  if (stage.nacht) nachtlichter.setZeit(stage.zeit, harbor, festTiefer);
}
/** Seit wann das Boot im Ruß des Dampfers liegt; je Vorbeifahrt flucht der Skipper einmal */
let russ = { nr: -1, seit: 0 };
function russPruefen() {
  const f = verkehr!.fahrten.find((q) => q.aktiv && q.typ === 'dampfer'); if (!f || russ.nr === f.nr) return;
  const w = rad(90 - st.windFromDeg), ms = st.windKn * KN;
  if (f.da < 0.5 || !imRuss(f, meinBoot(), -Math.cos(w) * ms, -Math.sin(w) * ms)) { russ.seit = simTime; return; }
  if (simTime - russ.seit > 1.5 && fluche('russ')) russ.nr = f.nr;
}
/** Ein Schiff kommt am eigenen Boot nicht vorbei: Warnsignal, und einmal sagen, was es heißt */
function warnsignal(f: Fahrt) {
  sound.horn(f.t.ton, Math.hypot(f.x - sim.x, f.y - sim.y));
  if (f.hornZahl <= 2) showToast(`${f.t.name}: fünf kurze Töne. Du liegst in seinem Fahrweg, mach Platz`, 'warn');
}
/** Wellen im Augenblick (Modell, ADR 0027): vorbeifahrendes Boot und Seegang; ohne beides keine */
function wellenJetzt(t = simTime): WellenAn | undefined {
  if (verkehr) return verkehr.feld;
  const w = (traffic?.wellen() ?? []).map((s) => schiffsWellen(s, 0));
  if (see) w.push(seegang(see, t));
  return w.length ? ueberlagert(w) : undefined;
}
/** Hindernisse für die Physik: der Hafen und ggf. das entgegenkommende Boot */
const obstacles = () => (verkehr?.nah.length ? [...festeHindernisse(), ...verkehr.nah] : festeHindernisse());
const festeHindernisse = () => (traffic ? [...harbor.obstacles, traffic.obstacle] : schleuse || klapp.length ? [...harbor.obstacles, ...(schleuse?.hindernisse() ?? []), ...klapp.flatMap((k) => k.b.hindernisse()), ...stau.flatMap((q) => q.s.boote.map((b) => b.obstacle)), ...(kammer?.a.boote.flatMap((b) => (b.fort ? [] : [b.obstacle])) ?? [])] : harbor.obstacles);

function restart() {
  setRaffer(false);
  const lz = lesson?.setup.zone?.(harbor, st.boat);
  sim = lesson?.setup.start ? lesson.setup.start(harbor, st.boat) : { ...harbor.tasks[st.task].start };
  // Segelboote starten mit gesetzten Segeln vor dem Hafen in Fahrt – so bleibt Zeit, sie vor der Einfahrt
  // zu bergen. Ablegen beginnt am Kai: unter Segeln nur, wenn der Wind vom Land weht. Lektionen nach Thema.
  const task = harbor.tasks[st.task];
  const amAnker = lesson ? undefined : task.vorAnker, draussen = lesson ? undefined : task.freiwasser;
  const ab = stelleGilt() && !amAnker && !draussen ? stelle : null;
  stelleBelegt = ab && hindernis(harbor, st.boat, ab, tiefeHier);
  const hier = ab && !stelleBelegt ? ab : null;
  if (hier) sim = { ...initialState(hier.x, hier.y, psiAusKurs(hier.kurs)), u: hier.kn * KN };
  if (ab) { renderStelle(); showToast(hier ? `Start an der Stelle ${stellenName(ab)}` : `Die Stelle ${stellenName(ab)} ${stelleBelegt}. Du startest am üblichen Ort.`, hier ? 'info' : 'warn'); }
  let ankerKette = 0, ankerTiefe = 0;
  if (amAnker) {
    // Kette 4 × Wassertiefe (Faustregel bei ruhigem Wetter), höchstens 30 m, damit das Aufholen nicht länger als anderthalb Minuten dauert
    const w = rad(90 - st.windFromDeg);
    ankerTiefe = Math.max(2.5, harbor.depth ? depthAt(harbor.depth, amAnker.x, amAnker.y) : 5); ankerKette = Math.max(ankerTiefe + 8, Math.min(4 * ankerTiefe, amAnker.r + 5, 30));
    const d = 0.97 * Math.sqrt(ankerKette ** 2 - (ankerTiefe + 1) ** 2) + st.boat.hull.loa / 2;
    sim = initialState(amAnker.x - Math.cos(w) * d, amAnker.y - Math.sin(w) * d, w);
  }
  if (draussen) {
    // mit halbem Wind durch die Mitte: So lässt sich jedes der Manöver fahren
    const w = rad(180 - st.windFromDeg), d = 0.35 * draussen.r;
    sim = initialState(draussen.x - Math.cos(w) * d, draussen.y - Math.sin(w) * d, w);
  }
  const sailsUp = draussen ? !st.boat.motor && st.antrieb === 'segel' : amAnker ? false : lesson ? !!lesson.setup.sails : hier ? !st.boat.motor && st.antrieb === 'segel' : !st.boat.motor && st.antrieb === 'segel' && !harbor.motorStart && (!task.startLines || canSailOff());
  resetSails(sailsUp);
  arbeit.neu();
  applySails();
  let motorIn = false;
  if (mp.sails && !lesson && !task.startLines && !hier && !amAnker && !draussen) {
    const ss = sailStart(sim);
    sim = ss.sim;
    if (!ss.sailable) { motorIn = true; resetSails(false); applySails(); showToast('Gegenwind in der Einfahrt: kein segelbarer Kurs zum Hafen. Die Segel sind geborgen, du läufst unter Motor ein.', 'info'); }
  }
  if (!lesson && !st.boat.motor && st.antrieb === 'segel' && task.startLines && !sailsUp) showToast('Segel geborgen: Bei diesem Wind kommst du unter Segeln nicht vom Kai weg. Leg unter Motor ab und setz sie draußen – im Wind (H, O, J).', 'info');
  if (draussen && sailsUp) sim.u = 3.5 * KN;
  if (!lesson && mp.sails) reffVorschlag();
  gybeLee = 0; gybeStats.clean = 0; gybeStats.crash = 0;
  mob.reset();
  Object.assign(drill, { on: false, fahrtT: 0, geborgen: false });
  jibLatched = false;
  const zone = lesson ? (lz ?? harbor.tasks[st.task].zone ?? null) : (harbor.tasks[st.task].zone ?? null);
  harborView.setZone(zone);
  plan.setZone(zone);
  Object.assign(ls, { step: 0, hold: 0, t: 0, turned: 0, lastPsi: sim.psi, done: false, fail: null, picked: null, pickedT: 0, askT: 0, wrong: 0, ab: 0, lauf: [] });
  demo.halted = false;
  demo.mem = { windFrom: rad(90 - st.windFromDeg) };
  if (schwojen(harbor, st.windFromDeg)) harborView.build(harbor);
  mooring.reset(harbor.tasks[st.task], sim, st.crew);
  if (amAnker) mooring.liegtVorAnker(amAnker.x, amAnker.y, ankerTiefe, ankerKette);
  if (!lesson && task.heckanker) mooring.liegtAmHeckanker(task.heckanker.x, task.heckanker.y, waterDepth());
  for (const f of lesson?.setup.fixed ?? []) mooring.fastNow(f.id, f.side, f.slip, f.kurz);
  if (lesson) { pendler = null; setupTraffic(); setSee(lesson.setup.see); } else freieWellen();
  stelleTide();
  stelleSchleuse();
  setzeVerkehr(); erkannt = false;
  stelleZeit();
  mooringView.rebuild(mooring, st.boat);
  buildMooringUI();
  crewWarned = false;
  input.throttle = 0; input.rudder = 0; input.bow = 0;
  simTime = 0; bumps = 0; laune.neu(); fluchWeg(); maxBump = 0; nachbarStoss = 0; doneTimer = 0; finished = false; aground = false; groundings = 0;
  engineDead = false; care.wetGear = 0; care.fouls = 0; care.warnT = 0; renderFoul();
  mooringView.cheers = false;
  scherze.neu(harbor.id, harbor.nation); schwenk = 0; bierVonHand = false;
  blessuren = 0; vergeblich = 0; haengt = haengtT = querT = kreuzT = liegtT = 0; gehangen = false;
  // Hinnerk und Fiete sitzen nur in Häfen: nicht am Fels und nicht in Buchten ohne Steg (dort wirkt die Bank albern)
  const ohneHafen = st.task === 'fels' || harbor.id === 'schaere' || (harbor.areas.length > 0 && !harbor.areas.some((a) => a.kind === 'steg'));
  const bank = lesson || ohneHafen ? null : bankPlatz(harbor, zone ?? (st.task === 'ablegen' ? harbor.tasks.ablegen.start : harbor.schleuse ?? null));
  // auf dem Fels der Schären steht sie auf dem gezeichneten Boden, nicht auf der ebenen Landfläche
  if (bank && harborView.boden) bank.z = landZ(bank.x, bank.y) - 0.03 + festTiefer;
  zuschauer.setze(bank, festTiefer);
  beobachter.neu(); nassVor = 0;
  zuschauerZiel = lesson || ohneHafen || harbor.schleuse || ['ablegen', 'ankerauf', 'ankern', 'mob'].includes(st.task) ? null : zone ?? Object.values(harbor.tasks).map((t) => t.zone).find((q) => q) ?? null;
  track.reset(); aufzeichnung.neu(); rueck.schliesse();
  ergebnis = null; bewertung = null;
  lehrer.vonVorn();
  renderAufgabe();
  helm.throttle.set(0); helm.rudder.set(0);
  if (lesson?.setup.throttle) { input.throttle = lesson.setup.throttle; helm.throttle.set(input.throttle); }
  if (motorIn) { input.throttle = MOTOR_START; helm.throttle.set(MOTOR_START); }
  snapCamera();
  if (lesson) renderLesson();
  renderMobBtn();
}

function setBoat(b: BoatPreset) {
  st.boat = mitPropeller(b);
  st.steering = steeringOf(st.boat);
  buildRudderControl();
  mp = buildManeuverParams(st.boat);
  applySails();
  rebuildHarbor();
  mooring = new Mooring(mp, harbor, st.crew);
  rebuildBoat();
  restart();
  renderBoatInfo();
  depthHint();
  schreibeAdresse();
}
/** Boot und Hafen in der Adresse, damit man sie verlinken kann */
function schreibeAdresse() {
  const u = new URL(location.href);
  u.searchParams.set('boot', st.boat.id);
  if (st.harbor === 'uebung') u.searchParams.delete('hafen'); else u.searchParams.set('hafen', st.harbor);
  const bel = belegungInAdresse(st.belegung);
  if (!bel || !harbor.attribution) u.searchParams.delete('belegung'); else u.searchParams.set('belegung', bel);
  if (propeller === 'rechts') u.searchParams.delete('propeller'); else u.searchParams.set('propeller', propeller);
  if (st.zeit === ZEIT_VORGABE) u.searchParams.delete('zeit'); else u.searchParams.set('zeit', st.zeit);
  inAdresse(u, stelleGilt() ? stelle : null);
  history.replaceState(null, '', u);
}

// ── Umwelt ────────────────────────────────────────────────────────────
let gustPhase = Math.random() * 100;
let shelter = 1;
/** Wassertiefe (m): Karte und Tide */
const tiefeHier = (x: number, y: number) => Math.min(harbor.depth ? depthAt(harbor.depth, x, y) + pegel : Infinity, ...(harbor.felsen ?? []).map((f) => felsTiefe(f, x, y)));
/** gibt es hier Tiefen: Tiefenkarte oder Felsufer */
const mitTiefen = () => !!harbor.depth || !!harbor.felsen?.length;
/** Wasser über Kartentiefe (m) und Strom vor der Einfahrt, aus der gewählten Tide */
let pegel = 0, tideStrom: ReturnType<typeof tidenstrom> = null;
function stelleTide() {
  const p = lesson ? undefined : harbor.tide, l = p ? st.tide : 'keine', ueber = p ? ueberMittel(p, l) : 0;
  pegel = p ? wasserstand(p, l) : 0;
  tideStrom = p ? tidenstrom(p, l) : null;
  harborView.setWasserstand(ueber); harborView.strom = tideStrom; festTiefer = ueber;
}
let festTiefer = 0;
/** um so viel (m) liegt das Wasser an einem Ort über dem unter dem Boot: nur in Fördeby mit Ober- und Unterwasser (ADR 0049) */
const schwimmHoehe = (x: number, y: number) => (schleuse && harbor.ortLage ? schleusenPegel(x, y) - festTiefer : 0);
/** Höhe eines Festpunkts im Bild: Festes sinkt mit dem Wasserstand unter dem Boot, Schwimmendes liegt auf dem Wasser seines Bereichs */
function bildHoehe(pt: ShorePoint): number {
  return amFesten(pt) ? pt.z - festTiefer : pt.z + schwimmHoehe(pt.x, pt.y);
}
mooringView.bildHoehe = bildHoehe;
mooringView.bodenUnter = (x, y) => (harborView.boden && harbor.areas.some((a) => a.kind === 'land' && pointIn(a.pts, x, y)) ? landZ(x, y) : null);
/** Schleusenkammer des Hafens (ADR 0033) und ihre Tore im Bild */
let schleuse: Schleuse | null = null, tore: Schleusentore | null = null;
/** Klappbrücken des Hafens mit ihrem Bild */
let klapp: { b: Klappbruecke; v: KlappbrueckeView | ZweiklappenbrueckeView }[] = [];
const wegDamit = (g: THREE.Group) => { stage.scene.remove(g); g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); };
/** wartende Boote vor den Klappbrücken: je Brücke keines bis zwei, bei jedem Start neu ausgelost (Modell) */
let stau: { s: Brueckenstau; bilder: THREE.Group[] }[] = [];
function stelleStau() {
  for (const q of stau) for (const g of q.bilder) { stage.scene.remove(g); disposeGroup(g); }
  const typen = ['contessa32', 'motorkreuzer34', 'folkeboot', 'hr352'].filter((id) => id !== st.boat.id).map((id) => findBoat(id, HARBOR_BOATS)!);
  stau = (harbor.stau ?? []).map((p, i) => {
    const s = new Brueckenstau(p, harbor.klapp!.find((k) => k.name === p.bruecke)!, typen.slice(i, i + Math.floor(Math.random() * 3)));
    return { s, bilder: s.boote.map((b, j) => { const g = buildMooredBoat(b.boot, { nachbar: true, name: bootsName(6 + 2 * i + j) }); placeBoat(g, b.x, b.y, b.psi); stage.scene.add(g); return g; }) };
  });
}
/** Boote, die in „knallvoll“ schon in der Schleuse liegen, bei jedem Start neu ausgelost (Modell, ADR 0038) */
let kammer: { b: Kammerboote; a: Auslauf; bilder: THREE.Group[] } | null = null;
function stelleKammer() {
  if (kammer) { kammer.b.weg(); for (const g of kammer.bilder) { stage.scene.remove(g); disposeGroup(g); } }
  kammer = null;
  if (!harbor.schleuse || st.belegung !== 'knallvoll' || lesson) return;
  const typen = ['contessa32', 'hr352', 'folkeboot', 'cruiser2005', 'fellowship28'].map((id) => findBoat(id, HARBOR_BOATS)!);
  // sie wollen dorthin, wo wir auch hinwollen
  const nach = new Schleuse(harbor.schleuse, sim).seite === 'oben' ? 'unten' : 'oben';
  const b = new Kammerboote(harbor, belegeSchleuse(harbor.schleuse, st.boat, typen, Math.random, wandAus(harbor), nach));
  kammer = { b, a: new Auslauf(harbor.schleuse, nach, b.belegung.boote), bilder: b.belegung.boote.map((q, i) => { const g = buildMooredBoat(q.boat, { nachbar: true, name: bootsName(20 + i) }); placeBoat(g, q.x, q.y, q.psi); stage.scene.add(g); return g; }) };
  if (b.belegung.boote.length) showToast(b.belegung.platz ? 'Die Schleuse ist voll, an der Wand ist noch ein Platz frei' : 'Die Schleuse ist voll: Geh längsseits an ein Boot', 'info');
}
function stelleSchleuse() {
  for (const k of klapp) wegDamit(k.v.group);
  klapp = (harbor.klapp ?? []).map((p) => { const b = new Klappbruecke(p, p.warte ?? (Math.random() < 0.4 ? 0 : 10 + Math.random() * 35)), v = p.art === 'zweiklappig' ? new ZweiklappenbrueckeView(b) : new KlappbrueckeView(b); stage.scene.add(v.group); return { b, v }; });
  stelleStau();
  stelleKammer();
  if (tore) wegDamit(tore.group);
  schleuse = harbor.schleuse ? new Schleuse(harbor.schleuse, sim) : null;
  tore = schleuse ? new Schleusentore(schleuse, (harbor.blocks[0]?.hoch ?? 1.3) + (harbor.schleuse!.bezug ?? 0)) : null;
  if (tore && !harbor.ortLage) tore.group.position.y = -schleuse!.stand;
  if (tore) stage.scene.add(tore.group);
  const k = harbor.ortLage ? harbor.schleuse : null;
  stage.water.setStufen(k ? { x: k.x, y: k.y, psi: k.psi, l: k.l / 2, w: k.w / 2 + 0.5 } : null);
  if (schleuse && harbor.ortLage) stelleSchleusenbild(); else { mooring.wasser = schleuse?.ueber ?? null; harborView.setSchwimmHoehe(null); }
}
/** Wasserstand unter dem Boot über dem Bezug der Höhen. In Fördeby liegen Ober- und Unterwasser sichtbar auf eigener Höhe (ADR 0049):
 *  Das Bild folgt dem Wasser unter dem Boot, sonst wie bisher dem in der Kammer (ADR 0033) */
function schleusenPegel(x = sim.x, y = sim.y): number {
  const s = schleuse!, k = s.k;
  if (!harbor.ortLage) return s.ueber;
  const a = (x - k.x) * Math.cos(k.psi) + (y - k.y) * Math.sin(k.psi);
  return (a > k.l / 2 ? k.hub : a < -k.l / 2 ? 0 : s.stand) - (k.bezug ?? 0);
}
function stelleSchleusenbild() {
  const s = schleuse!, p = schleusenPegel(), b = s.k.bezug ?? 0;
  mooring.wasser = festTiefer = p;
  harborView.setWasserstand(p); harborView.setSchwimmHoehe(schwimmHoehe); tore!.group.position.y = -(p + b); tore!.update();
  if (harbor.ortLage) stage.water.setStufenHoehen([0 - b - p, s.stand - b - p, s.k.hub - b - p]);
}
/** Krängung (rad, nur Bild), weil das Boot beim Absinken in den Leinen hängt; Zeiten für die Zuschauer */
let gehangen = false, liegtT = 0;
let haengt = 0, haengtT = 0, querT = 0, kreuzT = 0;
/** Sinkt das Wasser und niemand fiert, hebt die Leine das Boot an ihrer Seite an. Faustregel: aufrichtendes Moment = Gewicht × 1 m × Winkel, höchstens 16° */
function aufhaengen(dt: number) {
  const { kraft, moment } = mooring.hang(), ziel = Math.max(-0.28, Math.min(0.28, moment / (st.boat.hull.displacement * 9.81)));
  haengt += (ziel - haengt) * Math.min(1, dt / 1.5);
  haengtT = kraft > 0.03 * st.boat.hull.displacement * 9.81 ? haengtT + dt : Math.min(0, haengtT + dt);
  if (haengtT < 1.5) return;
  haengtT = -25; gehangen = true; sound.creak(); showToast('Das Boot hängt in den Leinen! Sofort fieren', 'warn'); fluche('haengt'); zuschauer.reagiere('haengt');
}
function updateSchleuse(dt: number) {
  if (!schleuse && !klapp.length) return;
  const c = Math.cos(sim.psi), s = Math.sin(sim.psi), umriss = mp.outline.map(([x, y]): [number, number] => [sim.x + x * c - y * s, sim.y + x * s + y * c]);
  for (const k of klapp) {
    const vor = k.b.auf, q = stau.find((x) => x.s.plan.bruecke === k.b.b.name)?.s, fahrt = Math.hypot(sim.u, sim.v);
    const hinter = !!kammer?.a.vor(k.b.b.x, k.b.b.y), wort = k.b.update(dt, umriss, fahrt, q?.wartet || hinter, q?.angestellt(sim.x, sim.y, fahrt) || hinter, schleuse);
    if (schleuse && k.b.b.haupt) schleuse.gesperrt = k.b.auf < 1 ? k.b.b.haupt : null;
    q?.update(dt, k.b.auf === 1, { x: sim.x, y: sim.y, loa: st.boat.hull.loa });
    if (wort) showToast(wort, 'info');
    if (wort || k.b.auf !== vor) { k.v.update(); if (k.b.b.haupt) tore?.update(); }
    k.v.group.position.y = -festTiefer;
  }
  if (!schleuse) return;
  if (kammer) {
    const { a, b, bilder } = kammer, war = a.boote.map((q) => q.los), anker = Object.values(mooring.lines).map((l) => l.anchor), hier = new Set(a.boote.flatMap((_, i) => (b.haelt(i, anker) ? [i] : [])));
    a.update(dt, schleuse.phase === 'offen' && schleuse.seite === a.nach, { x: sim.x, y: sim.y, pts: umriss }, hier, klapp.map((k) => ({ x: k.b.b.x, y: k.b.b.y, offen: k.b.auf === 1 })), stau.flatMap((q) => q.s.boote.map((s) => s.obstacle.pts as [number, number][])));
    a.boote.forEach((q, i) => { if (q.los && !war[i]) b.legtAb(i); if (q.fort) bilder[i].visible = false; });
    schleuse.besetzt = a.imTor;
  }
  const e = schleuse.update(dt, umriss, Math.hypot(sim.u, sim.v), mooring.anyFast());
  if (e) showToast(e, 'info');
  mooring.wasser = festTiefer = schleusenPegel();
  aufhaengen(dt);
  // glatt geschleust: vorsichtiges Lob
  if (e?.startsWith('Grün') && schleuse.drin(umriss) && maxBump < 0.8 * KN && !gehangen) zuschauer.reagiere('lob');
  const tempo = schleuse.einfahrt(dt, umriss, Math.hypot(sim.u, sim.v));
  if (tempo) zuschauer.reagiere(tempo);
  // Die Alten sehen, wer quer in der Kammer liegt oder die Leinen überkreuz hat
  if (schleuse.drin(umriss)) {
    querT = Math.abs(Math.sin(sim.psi - schleuse.k.psi)) > 0.42 ? querT + dt : Math.min(0, querT + dt);
    kreuzT = mooring.ueberKreuz() ? kreuzT + dt : Math.min(0, kreuzT + dt);
    if (querT > 2) { querT = -40; zuschauer.reagiere('quer'); } else if (kreuzT > 2) { kreuzT = -60; zuschauer.reagiere('kreuz'); }
  }
  // Bild nur bei Änderung nachstellen
  if (schleuse.phase !== 'offen' || e || harbor.ortLage) stelleSchleusenbild();
}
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
  return { windSpeed: speed, windFrom: dir, current: tideStrom ? tideStrom(sim.x, sim.y) : harbor.tide && st.tide !== 'keine' && !lesson ? [0, 0] : [c * Math.cos(cTo), c * Math.sin(cTo)], strom: schleuse?.strom ?? tideStrom ?? undefined, depthAt: mitTiefen() ? tiefeHier : undefined, wellen: wellenJetzt(t) };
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
document.addEventListener('change', (e) => { if (!einstellen && (e.target as HTMLElement).matches('select, input[type=range], input[type=checkbox]')) (e.target as HTMLElement).blur(); });
stage.renderer.domElement.addEventListener('pointerdown', releaseFocus, { capture: true });
document.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b && e.detail > 0) b.blur(); }); // nur Mausklicks, Tastaturbedienung behält den Fokus
/** Ziffern nach ihrer Lage auf der Tastatur: Mit Feststelltaste liefert Windows statt der 4 ein „$“, französische Tastaturen ohne Umschalten ein „'“ */
const tasteVon = (e: KeyboardEvent) => (/^Digit\d$/.test(e.code) && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey ? e.code[5] : e.key.toLowerCase());
window.addEventListener('keydown', (e) => {
  // Startleiste offen: keine Spieltasten; Eingabe startet, Esc schließt
  if (einstellen) {
    if (e.key === 'Escape') { if (!startbild.zurueck() && laeuft) schliesseLeiste(); }
    else if (e.key === 'Enter' && e.target === document.body && !startbild.offen) startbild.dock.querySelector<HTMLButtonElement>('.los')!.click();
    return;
  }
  if ((e.target as HTMLElement).closest('input:not([type=range]):not([type=checkbox]), select, textarea')) return;
  const k = tasteVon(e);
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (e.repeat) { keys.add(k); return; }
  keys.add(k);
  if (k === ' ' || k === 'n') { input.throttle = 0; helm.throttle.set(0); }
  if (k === 'm') { input.rudder = 0; helm.rudder.set(0); }
  if (k === 'p') setPaused(!st.paused);
  if (k === 't') setSound(!sound.enabled);
  if (k === 'r') restart();
  if (k === 'x') throwRing();
  if (k === '5') setRaffer(!raffer);
  if (k === 'z') dropBuoy();
  if (k === 'y' && stage.nacht) setLampe(!lampe.an);
  if (k === 'c') cDown = performance.now();
  if (k === '1') setCam('oben');
  if (k === '2') setCam('achtern');
  if (k === '3') setCam('frei');
  if (k === '4') { rueck.schliesse(); plan.umschalten(); }
  if (k === '6') { if (rueck.offen) rueck.schliesse(); else zeigeRueckblick(); }
  if (k === 'escape') rueck.schliesse();
  if (k === 'escape' && plan.offen) plan.umschalten(false);
  // Wind: , / . schwächer/stärker, K / L Richtung 10° gegen/mit dem Uhrzeigersinn
  if (k === ',') setWindKn(st.windKn - 1);
  if (k === '.') setWindKn(st.windKn + 1);
  if (k === 'k') setWindFrom(st.windFromDeg - 10);
  if (k === 'l') setWindFrom(st.windFromDeg + 10);
  if (!st.boat.motor && k === '8') reffe('main');
  if (!st.boat.motor && k === '9') reffe('head');
  if (!st.boat.motor && k === 'h') toggleSail('main');
  if (!st.boat.motor && k === 'j') toggleSail('head');
  if (!st.boat.motor && k === 'o' && hasMizzen()) toggleSail('mizzen');
});
window.addEventListener('keyup', (e) => {
  const k = tasteVon(e);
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
    backHeld = (keys.has('c') && !bierpause()) || jibLatched;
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
  if (st.cam === 'oben') return { pos: p.clone().add(new THREE.Vector3(0, nah ? Math.max(22, L * 2.4) : Math.max(55, L * 5.5), nah ? 3 : 6)), tgt: p };
  const fwd = new THREE.Vector3(Math.cos(sim.psi), 0, -Math.sin(sim.psi));
  // nachts flacher: Der Horizont mit Feuern und Lichtern gehört ins Bild
  if (stage.nacht) return { pos: p.clone().addScaledVector(fwd, -L * 2.6).add(new THREE.Vector3(0, L * 1.15, 0)), tgt: p.clone().addScaledVector(fwd, L * 2.4).setY(0) };
  return { pos: p.clone().addScaledVector(fwd, -L * 2.6).add(new THREE.Vector3(0, L * 1.5, 0)), tgt: p.clone().addScaledVector(fwd, L * 1.2).setY(0) };
}
function snapCamera() {
  const g = camGoal();
  stage.camera.position.copy(g.pos);
  stage.controls.target.copy(g.tgt);
  lastBoatPos.set(sim.x, 0, -sim.y);
}
function setCam(m: CamMode) {
  schwenk = 0;
  st.cam = m;
  camSeg.set(m);
  renderCamBtn();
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
  if (schwenk > 0) {
    // kurz schräg von vorn ins Cockpit schauen; in der freien Ansicht wieder zurück zum alten Blick
    if (schwenkNeu) vorSchwenk = { pos: stage.camera.position.clone().sub(boatPos), tgt: stage.controls.target.clone().sub(boatPos) };
    schwenkNeu = false; schwenk = Math.max(0, schwenk - dt);
    const L = st.boat.hull.loa, k = 1 - Math.exp(-dt * 3), fwd = new THREE.Vector3(Math.cos(sim.psi), 0, -Math.sin(sim.psi)), quer = new THREE.Vector3(fwd.z, 0, -fwd.x);
    let tgt = boatPos.clone().addScaledVector(fwd, -0.2 * L).setY(1.8), pos = tgt.clone().addScaledVector(fwd, -5).addScaledVector(quer, 3).setY(4.2);
    if (schwenkZiel === 'boot') {
      const seite = isWater(sim.x + 9 * Math.sin(sim.psi), sim.y - 9 * Math.cos(sim.psi)) ? 1 : -1;
      tgt = boatPos.clone().setY(1.2); pos = boatPos.clone().addScaledVector(fwd, -0.15 * L).addScaledVector(quer, -seite * (5 + 0.5 * L)).setY(4.2);
    } else if (schwenkZiel) {
      // neben dem eigenen Boot vorbei, damit Mast und Segel nicht davor stehen
      const hin = new THREE.Vector3(schwenkZiel[0], 0, -schwenkZiel[1]).sub(boatPos).normalize();
      pos = boatPos.clone().addScaledVector(hin, -1.3 * L).addScaledVector(new THREE.Vector3(-hin.z, 0, hin.x), 0.75 * L).setY(5.5);
      tgt = new THREE.Vector3(schwenkZiel[0], schwenkHoch, -schwenkZiel[1]);
      if (schwenkNah) pos = tgt.clone().addScaledVector(hin, -schwenkNah).setY(schwenkHoch + 0.12 * schwenkNah + 0.6);
    }
    stage.camera.position.lerp(pos, k);
    stage.controls.target.lerp(tgt, k);
    if (schwenk === 0 && st.cam === 'frei' && vorSchwenk) { stage.camera.position.copy(boatPos).add(vorSchwenk.pos); stage.controls.target.copy(boatPos).add(vorSchwenk.tgt); }
    return folgeBoot();
  }
  if (st.cam !== 'frei' && userOrbit > 2.5) {
    const g = camGoal();
    const k = 1 - Math.exp(-dt * 2.2);
    stage.camera.position.lerp(g.pos, k);
    stage.controls.target.lerp(g.tgt, k);
  }
  folgeBoot();
}
/** Blick vor dem Schwenk, vom Boot aus */
let vorSchwenk: { pos: THREE.Vector3; tgt: THREE.Vector3 } | null = null;
/** Schatten und Wasser folgen dem Boot */
function folgeBoot() {
  stage.sun.target.position.copy(boatPos);
  stage.sun.position.copy(boatPos).addScaledVector(stage.sonne, stage.zeit === 'abend' ? 90 : 50);
  stage.water.mesh.position.set(Math.round(sim.x / 5) * 5, 0, Math.round(-sim.y / 5) * 5);
}

// ── Oberfläche ────────────────────────────────────────────────────────
const topbar = document.getElementById('topbar')!;
const camSeg = segmented<CamMode>([['oben', 'Von oben'], ['achtern', 'Von achtern'], ['frei', 'Frei']], st.cam, (v) => setCam(v), 'viewbar');
// Smartphone: statt der drei Knöpfe einer, der die Ansicht nennt und beim Antippen weiterschaltet
const KAMERAS: [CamMode, string][] = [['achtern', 'Achtern'], ['oben', 'Oben'], ['frei', 'Frei']];
const camBtn = el('button', { type: 'button', class: 'ghost', id: 'cambtn' });
function renderCamBtn() {
  const i = KAMERAS.findIndex(([c]) => c === st.cam), name = KAMERAS[i][1], naechste = KAMERAS[(i + 1) % KAMERAS.length][1];
  camBtn.replaceChildren('🎥', el('span', {}, ` ${name}`));
  camBtn.setAttribute('aria-label', `Ansicht: ${name}. Antippen für ${naechste}`);
}
camBtn.addEventListener('click', () => setCam(KAMERAS[(KAMERAS.findIndex(([c]) => c === st.cam) + 1) % KAMERAS.length][0]));
renderCamBtn();
const planBtn = el('button', { type: 'button', class: 'ghost', id: 'planbtn', title: 'Hafenplan ein/aus (4)' }, '🗺', el('span', { class: 'tb-lbl' }, ' Plan'));
planBtn.addEventListener('click', () => plan.umschalten());
// Zeitraffer für lange Wege in großen Häfen: nur im freien Fahren, und nur mit Platz ringsum
const RAFFER = 4, RAFFER_PLATZ = 20, RAFFER_TIEFE = 0.8;
let raffer = false, rafferT = 0;
const rafferBtn = el('button', { type: 'button', class: 'ghost', id: 'rafferbtn', title: `Zeitraffer ${RAFFER}× ein/aus (5)`, 'aria-label': `Zeitraffer ${RAFFER}×`, 'aria-pressed': 'false' }, '⏩', el('span', { class: 'tb-lbl' }, ` ${RAFFER}×`));
rafferBtn.addEventListener('click', () => { setRaffer(!raffer); rafferBtn.blur(); });
const rafferGeht = () => mode === 'frei' && !lesson && !!harbor.attribution;
const rafferNein = () => (rafferGeht() ? rafferSperre() : !harbor.attribution ? 'im Übungshafen ist kein Platz' : 'nur im freien Fahren');
/** Warum es für den Zeitraffer zu eng ist (null: genug Platz) */
function rafferSperre(): string | null {
  if (mob.st.inWater) return 'Mensch über Bord';
  if (tiefeHier(sim.x, sim.y) < st.boat.hull.draft + RAFFER_TIEFE) return 'wenig Wasser unter dem Kiel';
  const grenze = RAFFER_PLATZ + st.boat.hull.loa / 2;
  for (const o of obstacles()) for (let i = 0; i + (o.closed ? 0 : 1) < o.pts.length; i++) {
    const [ax, ay] = o.pts[i], [bx, by] = o.pts[(i + 1) % o.pts.length], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((sim.x - ax) * dx + (sim.y - ay) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(ax + t * dx - sim.x, ay + t * dy - sim.y) < grenze) return 'es wird eng';
  }
  return null;
}
function setRaffer(an: boolean) {
  const warum = an ? rafferNein() : null;
  if (warum) showToast(`Zeitraffer geht hier nicht: ${warum}`, 'warn');
  raffer = an && !warum; rafferT = 0;
  rafferBtn.classList.toggle('on', raffer);
  rafferBtn.setAttribute('aria-pressed', String(raffer));
}
/** je Bild: Knopf nur zeigen, wo er wirkt; schaltet sich ab, bevor es eng wird */
function updateRaffer(dt: number) {
  const geht = rafferGeht();
  if (rafferBtn.hidden === geht) rafferBtn.hidden = !geht;
  if (!raffer) return;
  if (!geht) { setRaffer(false); return; }
  if ((rafferT += dt) < 0.2) return;
  rafferT = 0;
  const warum = rafferSperre();
  if (warum) { setRaffer(false); showToast(`Zeitraffer aus: ${warum}`, 'info'); }
}
const pauseBtn = el('button', { type: 'button', class: 'ghost' });
// Darstellungsstufe: Knopf schaltet reihum, gespeichert im Browser
const qualTitel = 'Bildqualität: Einfach, Normal (Wellen und Wolken als Modell, Kantenglättung) oder Hoch (dazu Spiegelbilder im Wasser, Schatten in Ecken und Kontakten, weiter reichende Schatten)';
const qualZeile = zeile('✨ Bildqualität', qualTitel, () => QUALITAETEN.find(([q]) => q === stage.qualitaet)![1], () => {
  const i = QUALITAETEN.findIndex(([q]) => q === stage.qualitaet);
  qualBtn.title = qualTitel;
  setQualitaet(QUALITAETEN[(i + 1) % QUALITAETEN.length][0]);
}, 'qualbtn'), qualBtn = qualZeile.knopf;
function renderQualBtn() { qualZeile.zeige(); }
setQualitaet(startQualitaet(geraet(stage.renderer.getContext(), stage.renderer.capabilities.maxTextureSize)), false);
pauseBtn.addEventListener('click', () => setPaused(!st.paused));
// Ton: Schalter im Menü ☰ und Taste T, gespeichert im Browser
const sound = new HarborSound(localStorage.getItem('hafen.ton') !== 'aus');
const tonZeile = zeile('🔊 Ton', 'Ton ein/aus (T)', () => (sound.enabled ? 'an' : 'aus'), () => setSound(!sound.enabled), 'tonbtn');
function setSound(on: boolean) { sound.trotzStumm(on); sound.setEnabled(on); sound.start(); localStorage.setItem('hafen.ton', on ? 'an' : 'aus'); tonZeile.zeige(); }
// Browser erlauben Ton erst nach einer Bedienung. Beim Finger zählt dafür erst das Loslassen (HTML: pointerup, touchend), das Berühren allein nicht
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const) window.addEventListener(ev, () => { sound.start(); }, { capture: true });
function setPaused(p: boolean) { st.paused = p; pauseBtn.replaceChildren(p ? '▶' : '⏸', el('span', { class: 'tb-lbl' }, p ? ' Weiter' : ' Pause')); }
// „↺ Neu“ holt die Startleiste zurück; beim Start fliegt sie dorthin, damit man den Knopf findet
const neuBtn = el('button', { type: 'button', class: 'ghost', id: 'neubtn', title: 'Neu starten oder anders einstellen (gleich noch einmal: R)' }, '↺ Neu');
neuBtn.addEventListener('click', () => oeffneLeiste());
const weiterBtn = el('button', { type: 'button', class: 'ghost', id: 'weiterbtn' }, 'Weiterfahren');
weiterBtn.addEventListener('click', () => schliesseLeiste());
const stelleBtn = el('button', { type: 'button', class: 'ghost', id: 'stellebtn', title: 'Stelle merken, als Link teilen oder eine gemerkte anfahren', 'aria-label': 'Stelle merken' }, '📍');
feedbackAngaben({
  app: 'Hafenkino',
  angaben: () => ({ Boot: st.boat.name, Hafen: harbor.name, Lektion: lesson?.title, Aufgabe: mode === 'aufgabe' ? st.task : null, Probe: probeText() }),
  // das Boot soll beim Schreiben nicht weiterfahren
  anhalten: () => { const vorher = st.paused; setPaused(true); return () => setPaused(vorher); },
});
// Klick aufs Logo: Startseite. Läuft ein Spiel, nur den Überblick darüber legen; „Zum Hafen ›“ führt zurück, nichts geht verloren
const marke = el('a', { class: 'brand', href: LINKS.hafen, title: 'Startseite des Hafenkinos' }, el('span', { class: 'logo' }, '⚓'), el('div', {}, el('b', {}, 'Hafenkino'), el('small', {}, 'An- und Ablegen, Manövrieren')));
marke.addEventListener('click', (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button || !startbild) return; e.preventDefault(); oeffneLeiste(); startbild.ueberblick(); });
topbar.append(
  marke,
  camSeg.root, camBtn, planBtn, rafferBtn, el('div', { class: 'grow' }), stelleBtn, neuBtn, pauseBtn, weiterBtn,
);
// Alles Einstellbare liegt im Menü ☰, nicht in der Leiste (Auswahl des Eigners, 2026-12-29)
topbar.append(siteNav('hafen', () => st.boat.id, [
  tonZeile.knopf, qualBtn,
  schalterzeile('segelzeit', '⛵ Segel setzen und reffen', 'Wie im echten Leben ein paar Sekunden warten, oder alles sofort (0 s)', ['dauert', 'sofort']),
  schalterzeile('verkehr', '🚢 Schiffsverkehr', 'Vorbeifahrende Schiffe beim freien Fahren', undefined, () => setzeVerkehr()),
  schalterzeile('scherze', '🎈 Überraschungen', 'Kleine Szenen und Geschichten in den Häfen'),
  schalterzeile('fluchen', '🤬 Skipper flucht', 'Wenn etwas schiefgeht'),
]));

function setHarbor(id: string) {
  st.harbor = id;
  if (lesson) endLesson();
  rebuildHarbor();
  mooring.h = harbor;
  restart();
  depthHint();
  schreibeAdresse();
}
const RWS_DATEN = 'https://data.overheid.nl/en/dataset/61446-bathymetrie-nederland---kust-en-vaklodingen-20-mtr';
const DDM_BEDINGUNGEN = 'https://cms.dataforsyningen.dk/api/terms/file/Vilk%C3%A5r%20og%20betingelser%20for%20brug%20af%20marine%20data%20indeholdt%20i%20Danmarks%20Dybdemodel%2050%20m%20opl%C3%B8sning.pdf?prefix=dataforsyningen';
/** Eine Zeile, aufklappbar: Ausgeschrieben schob der Text auf dem Smartphone die Startleiste über den ganzen Bildschirm */
const attribution = el('details', { class: 'attribution' }, el('summary', {}, '© OpenStreetMap-Mitwirkende (ODbL) und weitere Quellen – nicht zur Navigation'), el('p', {}, 'Kartendaten © ', el('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, 'OpenStreetMap-Mitwirkende'), ' (ODbL); Liegeplätze, Nachbarboote, Flaggen, Stadtlichter sowie Farben und Fenster der Häuser erfunden, Werftkräne und Ausdehnung einzelner Untiefen geschätzt. Tiefen: ',
  el('a', { href: 'https://emodnet.ec.europa.eu/en/bathymetry', target: '_blank', rel: 'noopener' }, 'EMODnet Bathymetry'), ', im Hafen und in den Rinnen Richtwerte (Pula, Mali Lošinj: Echolot-Spuren aus ', el('a', { href: 'https://www.openseamap.org/', target: '_blank', rel: 'noopener' }, 'OpenSeaMap'), '). Häfen in Dänemark: Contains data from the Danish Geodata Agency, Denmark\'s Depth Model, 50 m resolution, 2026-12-09. Model and data are not suitable for navigation. (', el('a', { href: DDM_BEDINGUNGEN, target: '_blank', rel: 'noopener' }, 'Bedingungen'), '). Niederlande außer Goes, Middelburg und Zierikzee: ', el('a', { href: RWS_DATEN, target: '_blank', rel: 'noopener' }, 'Bodenhöhen von Rijkswaterstaat'), ' (CC0, umgerechnet auf den Wasserstand der Karte). Häuser in den Niederlanden: © ', el('a', { href: 'https://docs.3dbag.nl/en/copyright/', target: '_blank', rel: 'noopener' }, '3DBAG by tudelft3d and 3DGI'), ' (CC BY 4.0, vereinfacht). Standorte der Bäume: ', el('a', { href: 'https://esa-worldcover.org/', target: '_blank', rel: 'noopener' }, '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium'), ' (CC BY 4.0, ausgedünnt). Gelände in Schweden: © ', el('a', { href: 'https://www.lantmateriet.se/', target: '_blank', rel: 'noopener' }, 'Lantmäteriet'), ', Markhöjdmodell (CC BY 4.0, auf 6 m vergröbert). Gelände und fernes Ufer in Deutschland, Dänemark, den Niederlanden, Kroatien und Schweden: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30. – nicht zur Navigation.'));
const quelleFeuer = el('span', {});
/** kurze Quellenangabe im Bild, solange ein echter Hafen zu sehen ist */
const quelleHaeuser = el('span', {}, ', Häuser © ', el('a', { href: 'https://docs.3dbag.nl/en/copyright/', target: '_blank', rel: 'noopener' }, '3DBAG by tudelft3d and 3DGI'), ' (', el('a', { href: 'https://creativecommons.org/licenses/by/4.0/deed.de', target: '_blank', rel: 'noopener' }, 'CC BY 4.0'), ', vereinfacht)');
const quelleBaeume = el('span', {}, ', Bäume © ', el('a', { href: 'https://esa-worldcover.org/', target: '_blank', rel: 'noopener' }, 'ESA WorldCover 2021'), ' (', el('a', { href: 'https://creativecommons.org/licenses/by/4.0/deed.de', target: '_blank', rel: 'noopener' }, 'CC BY 4.0'), ')');
const quelleHoehen = el('span', {}, ', Gelände © DLR, Airbus DS, provided under COPERNICUS by the EU and ESA');
const luftbildWas = el('span', {}), quelleLuftbild = el('span', {}, luftbildWas, ' nach Luftbild © ', el('a', { href: 'https://geodaten.schleswig-holstein.de/', target: '_blank', rel: 'noopener' }, 'GeoBasis-DE/LVermGeo SH'), ' (', el('a', { href: 'https://creativecommons.org/licenses/by/4.0/deed.de', target: '_blank', rel: 'noopener' }, 'CC BY 4.0'), ')');
/** EMODnet, Danmarks Dybdemodel oder Rijkswaterstaat, je Hafen (rebuildHarbor) */
const quelleTiefen = el('span', {}, 'EMODnet');
const quelleBild = el('p', { id: 'quelle' }, '© ', el('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, 'OpenStreetMap-Mitwirkende'), ' (ODbL)', el('span', { class: 'q-lang' }, ', Tiefen ', quelleTiefen, quelleHaeuser, quelleBaeume, quelleHoehen, quelleLuftbild), ' – nicht zur Navigation', el('span', { class: 'q-lang' }, quelleFeuer),
  // schmale Anzeige: Die Zeile fasst nicht alles, der Rest steht einen Tipp entfernt
  el('a', { class: 'q-mehr', href: '/hafenkino/hilfe/#quellen', target: '_blank', rel: 'noopener' }, 'alle Quellen'));
document.getElementById('app')!.append(quelleBild);
/** Hinweis, wenn der Hafen für den Tiefgang knapp ist */
function depthHint() {
  const d = harbor.depth?.harbourDepth;
  if (d !== undefined && st.boat.hull.draft > d - 0.3) showToast(`${harbor.name}: nur etwa ${fmt(d)} m Wassertiefe – mit ${fmt(st.boat.hull.draft)} m Tiefgang wird es ${st.boat.hull.draft >= d ? 'nichts' : 'knapp'}.`, 'warn');
}

// Was gefahren wird: frei, eine Aufgabe oder eine Lektion (gewählt in der Startleiste)
let mode: Modus = st.task === 'frei' ? 'frei' : 'aufgabe';
// Aufgabenkarte oben in der Mitte (an der Stelle der Lektionskarte): Text, einklappbar, am Ende das Ergebnis
const aufgabeCard = el('section', { id: 'aufgabe', class: 'panel' });
document.getElementById('app')!.append(aufgabeCard);
/** Ergebnis der geschafften Aufgabe */
let ergebnis: string | null = null;
/** Bewertung der geschafften Aufgabe (Modell, ADR 0031) und härteste Berührung eines Nachbarboots (kn) */
let bewertung: Bewertung | null = null, nachbarStoss = 0;
function bewertungsText(b: Bewertung) {
  return [el('div', { class: 'bw-kopf', title: 'Faustregeln, kein amtlicher Maßstab' }, el('span', { role: 'img', 'aria-label': `${b.sterne} von 3 Sternen` }, '★'.repeat(b.sterne) + '☆'.repeat(3 - b.sterne)), ` ${b.wort}`),
    el('ul', { class: 'bw-liste' }, ...b.urteile.map((u) => el('li', { class: `bw-${u.punkte}` }, el('b', {}, `${u.name}: `), u.text)))];
}
/** die nächste andere Aufgabe in diesem Hafen, reihum */
function naechsteAufgabe(): TaskId | null {
  const l: TaskId[] = harbor.available.filter((t) => t !== 'frei'), i = l.indexOf(st.task);
  return l.length > 1 ? l[(i + 1) % l.length] : null;
}
/** gleich im selben Hafen weiter, mit demselben Boot und Wind */
function starteAufgabe(t: TaskId) { lehrer.ende(); st.task = t; mode = 'aufgabe'; harborView.setTask(harbor.tasks[t]); zaehle('aufgabe-start', t); restart(); }
/** Vorführung im Übungshafen, die zur Aufgabe im gewählten Hafen passt */
const vorbild = () => HARBOR_LESSONS.find((l) => l.id === (st.task === 'ablegen' && st.boat.hull.doppelruder ? 'achterspring' : TASK_DEMO[st.task]) && !gehtNicht(l, st.boat));
function renderAufgabe() {
  // Der Segellehrer nennt die Aufgabe wie eine Übung; die Karte geht hinter ⋯ auf. Beim freien Fahren schweigt er
  aufgabeCard.hidden = !!lesson || mode === 'frei';
  if (aufgabeCard.hidden) return;
  if (!einstellen) {
    if (!lehrer.da) lehrer.beginne();
    const t = harbor.tasks[st.task], n = ergebnis ? naechsteAufgabe() : null;
    lehrer.setze({ id: `aufgabe-${st.task}`, art: 'aufgabe', schritt: 0, von: 1, auftrag: aufgabenAuftrag(st.task, t.title), titel: t.title, zeigen: vorbild() ? 'Im Übungshafen zeigen' : null, text: t.text, frage: null, fehler: null, haelt: false,
      fertig: ergebnis ? { text: `Geschafft, ${ergebnis}`, sterne: bewertung?.sterne ?? null, notizen: bewertung?.urteile.map((u) => `${u.name}: ${u.text}`) ?? [], naechste: n && { id: n, titel: harbor.tasks[n].title } } : null });
  }
  const knopf = (text: string, tu: () => void, cls = 'ghost', title = '') => { const b = el('button', { type: 'button', class: cls, title }, text); b.addEventListener('click', tu); return b; };
  const vor = vorbild();
  aufgabeCard.replaceChildren(
    el('div', { class: 'lesson-head' }, el('span', { class: 'tag' }, 'Übung'), el('b', {}, harbor.tasks[st.task].title),
      ...(vor ? [knopf('▶ Im Übungshafen zeigen', () => { merkeZuvor(true); startLesson(vor, true); }, 'ghost', 'Das Boot fährt die Übung einmal selbst vor, mit Erklärung zum Nachmachen')] : []),
      knopf('✕', freiWeiter, 'ghost fold', 'Übung beenden, von hier aus frei weiterfahren')),
    el('p', { class: 'intro' }, harbor.tasks[st.task].text),
    ...(ergebnis ? [el('div', { class: 'result' }, el('b', {}, '✓ Geschafft'), ` ${ergebnis}`, ...(bewertung ? bewertungsText(bewertung) : [])), el('div', { class: 'btnrow' }, knopf('Frei weiterfahren', freiWeiter, 'primary', 'Übung beenden und von hier aus fahren, wohin du willst'), knopf('↺ Nochmal', restart), rueckblickKnopf(), knopf('Anders einstellen', () => oeffneLeiste()))] : []),
  );
}

// ── Startleiste: vor dem ersten Start und über „↺ Neu“ ────────────────
/** Startleiste offen: Das Spiel steht, Steuerstand und Leinen sind ausgeblendet */
let einstellen = true;
/** schon einmal gestartet: Änderungen gelten dann erst mit „Neu starten“, sonst zeigt das Bild sie sofort */
let laeuft = false;
let letzteWahl: Wahl = {
  modus: mode, aufgabe: st.task === 'frei' ? 'laengsseits' : st.task, lektion: null, boot: st.boat.id, hafen: st.harbor, belegung: st.belegung, antrieb: st.antrieb, propeller,
  // Windrichtung ausgelost: Mit festem Westwind wehte es an vielen Kais immer ablandig
  windKn: st.windKn, windFromDeg: st.windFromDeg, lage: stelle ? 'eigen' : 'zufall', gust: st.gust, currentKn: st.currentKn, currentToDeg: st.currentToDeg, tide: st.tide, see: st.see, schwell: st.schwell, zeit: st.zeit, toern: false,
};
/** Startbildschirm (ADR 0046): entsteht weiter unten, vor dem ersten Aufteilen des Bilds */
let startbild: Startbild;
const wechsel = wechselbild(() => stage.vorbereiten());
document.getElementById('viewport')!.after(wechsel.root);
const leiste = startleiste(letzteWahl, {
  wechsel,
  hafen: hafenFuer, quelle: attribution, quelleNoetig: () => laeuft && !!harbor.attribution,
  geaendert: (w, fertig) => { if (laeuft) return; const zeit = st.zeit; setzeWind(w); if (zeit !== st.zeit) schreibeAdresse(); if (fertig) uebernimm(w, true); if (zeit !== st.zeit && !blenden) void blende(st.zeit, () => {}, false); },
  los: (w) => { startbild.gestartet(w); schliesseLeiste(w); },
});
/** Tageszeit mit Blende wechseln (Bild in hafen.css): zudecken, umstellen, im Hintergrund übersetzen, aufblenden */
const blendeEl = el('div', { id: 'tagblende', 'aria-hidden': 'true' }, el('i'), el('b'));
document.getElementById('viewport')!.after(blendeEl);
let blenden = 0;
async function blende(z: Zeit, stelleUm: () => void, weich = true) {
  blenden++;
  blendeEl.className = `an ${z}`;
  const satt = new Promise((r) => setTimeout(r, 1350)); // so lange läuft das Bild
  try {
    await new Promise((r) => setTimeout(r, weich ? 300 : 0)); // Zudecken, Dauer in hafen.css
    stelleUm();
    await stage.vorbereiten();
    await satt;
  } finally { if (!--blenden) blendeEl.classList.remove('an'); }
}
// ── Stelle merken und als Link teilen ─────────────────────────────────
const stelleGilt = () => !!stelle && !lesson && st.task === 'frei' && st.harbor === stelle.hafen;
const stellenName = (s: Stelle) => (s.name ? `„${s.name}“` : 'aus dem Link');
const stelleText = el('span', {}), stelleWeg = el('button', { type: 'button', class: 'ghost' }, 'Normaler Start'), stelleZeile = el('div', { class: 'sl-stelle' }, stelleText, stelleWeg);
stelleWeg.addEventListener('click', () => { stelle = null; schreibeAdresse(); renderStelle(); if (!laeuft) restart(); });
function renderStelle() {
  stelleZeile.hidden = !stelleGilt();
  if (stelle) stelleText.textContent = stelleBelegt ? `📍 ${stellenName(stelle)} ${stelleBelegt}, Start wie üblich` : `📍 Start: ${stellenName(stelle)}`;
}
/** wo das Boot gerade ist */
const stelleJetzt = (): Stelle => ({ name: '', hafen: st.harbor, boot: st.boat.id, x: sim.x, y: sim.y, kurs: kursAusPsi(sim.psi), kn: sim.u / KN, windKn: st.windKn, windAus: st.windFromDeg, segel: anySailUp(), zeit: st.zeit === ZEIT_VORGABE ? undefined : st.zeit, belegung: belegungInAdresse(st.belegung) ?? undefined });
function stellenLink(s: Stelle): string {
  const u = new URL(location.pathname, location.href);
  u.searchParams.set('boot', s.boot);
  if (s.hafen !== 'uebung') u.searchParams.set('hafen', s.hafen);
  if (s.belegung) u.searchParams.set('belegung', s.belegung);
  if (s.zeit) u.searchParams.set('zeit', s.zeit);
  if (propeller === 'links') u.searchParams.set('propeller', 'links');
  inAdresse(u, s);
  return u.href;
}
const oeffneStellen = stelleDialog({
  jetzt: stelleJetzt, link: stellenLink, liste: gemerkte, speichere, name: saubererName,
  hafenName: (id) => PLANS.find((p) => p.id === id)?.name ?? (istSchleuse(id) ? 'Fördeby – Schleuse' : 'Fördeby (Übungshafen)'),
  anhalten: () => { const vorher = st.paused; setPaused(true); keys.clear(); return () => setPaused(vorher); },
  gemerkt: () => zaehle('stelle', 'gemerkt'), geteilt: () => zaehle('stelle', 'geteilt'),
});
stelleBtn.addEventListener('click', () => oeffneStellen(!lesson && !einstellen));
function setzeWind(w: Wahl) { st.windKn = w.windKn; st.windFromDeg = w.windFromDeg; st.gust = w.gust; st.currentKn = w.currentKn; st.currentToDeg = w.currentToDeg; st.tide = w.tide; st.see = w.see; st.schwell = w.schwell; st.zeit = w.zeit; }
/** Wahl der Startleiste ins Spiel übernehmen und an den Start setzen */
function uebernimm(w: Wahl, vorschau: boolean) {
  const l = w.modus === 'lektion' ? HARBOR_LESSONS.find((x) => x.id === w.lektion) : undefined;
  if (l && !vorschau) merkeZuvor(false);
  if (!l) zuvor = null;
  if (lesson) endLesson();
  mode = w.modus === 'lektion' ? 'frei' : w.modus;
  imToern = !!w.toern;
  setzeWind(w);
  st.antrieb = w.antrieb;
  st.crew = CREW;
  st.task = l ? l.setup.task : w.modus === 'aufgabe' ? w.aufgabe : 'frei';
  const hafenId = l ? l.setup.hafen ?? 'uebung' : w.hafen, neuerHafen = hafenId !== st.harbor || (!l && w.belegung !== st.belegung);
  st.belegung = l ? 'normal' : w.belegung;
  if (stelle && !l && hafenId !== stelle.hafen) stelle = null;
  if (w.boot !== st.boat.id || w.propeller !== propeller) { propeller = w.propeller; st.harbor = hafenId; setBoat(findBoat(w.boot, HARBOR_BOATS)!); }
  else if (neuerHafen) setHarbor(hafenId);
  else if (!l) { harborView.setTask(harbor.tasks[st.task]); restart(); }
  // Beim bloßen Öffnen bleibt die Adresse, wie sie ist
  if (stelle || location.search.includes('stelle=')) schreibeAdresse();
  renderStelle();
  if (l) startLesson(l, false, false, vorschau);
  // Das Spiel steht: ein Rechenschritt auf einer Kopie, damit die Segel im Bild schon zum Wind stehen
  if (vorschau) { step(mp, { ...sim }, input, environment(simTime), obstacles(), DT); return; }
  letzteWahl = w;
  if (!l) gefahren = true;
  zaehle('modus', w.modus);
  if (!l) zaehle('hafen', hafenId);
  if (!l && w.belegung !== BELEGUNG_STANDARD) zaehle('belegung', w.belegung);
  if (w.modus === 'aufgabe') zaehle('aufgabe-start', w.aufgabe);
}
/** Was gerade gefahren wird, als Entwurf für die Startleiste */
function wahlAusSpiel(): Wahl {
  const w: Wahl = { ...letzteWahl, boot: st.boat.id, modus: lesson ? 'lektion' : mode, lektion: lesson?.id ?? letzteWahl.lektion };
  if (lesson) return w;
  // Lektionen laufen im leeren Hafen; danach gilt wieder, was vorher gewählt war
  w.hafen = st.harbor; if (!lesson) w.belegung = st.belegung;
  if (st.task !== 'frei') w.aufgabe = st.task;
  // Wind im Spiel verstellt: diesen behalten
  if (w.windFromDeg !== st.windFromDeg) w.lage = 'eigen';
  return { ...w, windKn: st.windKn, windFromDeg: st.windFromDeg, gust: st.gust, currentKn: st.currentKn, currentToDeg: st.currentToDeg };
}
let flug: Animation | null = null;
const ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Leiste zwischen ihrem Platz und dem Knopf „↺ Neu“ fliegen lassen */
function fliege(knopf: DOMRect, zurueck: boolean, fertig: () => void) {
  flug?.cancel();
  flug = null;
  if (ruhig()) { fertig(); return; }
  document.body.classList.add('leiste-fliegt');
  const a = startbild.dock.getBoundingClientRect();
  const ziel = `translate(${knopf.left - a.left}px, ${knopf.top - a.top}px) scale(${knopf.width / a.width}, ${knopf.height / a.height})`;
  flug = startbild.dock.animate([{ transform: 'none', opacity: 1 }, { opacity: 0.95, offset: 0.75 }, { transform: ziel, opacity: 0.3 }],
    { duration: zurueck ? 320 : 750, easing: 'cubic-bezier(.5, 0, .3, 1)', direction: zurueck ? 'reverse' : 'normal' });
  flug.onfinish = () => { flug = null; document.body.classList.remove('leiste-fliegt'); fertig(); };
}
function oeffneLeiste() {
  if (einstellen) return;
  const knopf = neuBtn.getBoundingClientRect();
  keys.clear(); waehleLeine(null); setInfo(false);
  neuBtn.classList.remove('da');
  einstellen = true;
  document.body.classList.add('einstellen');
  setPaused(true);
  leiste.setze(wahlAusSpiel(), true);
  startbild.imHafen();
  focusView(true);
  fliege(knopf, true, () => { if (einstellen) leiste.fokus(); });
}
/** mit Wahl: neu starten; ohne: weiterfahren, der Entwurf verfällt */
function schliesseLeiste(w?: Wahl) {
  einstellen = false;
  laeuft = true;
  document.body.classList.add('laeuft');
  document.body.classList.remove('einstellen');
  (document.activeElement as HTMLElement | null)?.blur();
  if (w) {
    lehrer.ende();
    uebernimm(w, false);
  }
  setPaused(false);
  if (probeNeu) showToast(probeText() ? `Probe auf diesem Gerät – ${probeText()}` : 'Probe beendet: alles wie bei allen');
  focusView(true);
  fliege(neuBtn.getBoundingClientRect(), false, () => { neuBtn.classList.remove('da'); void neuBtn.offsetWidth; neuBtn.classList.add('da'); });
}
document.body.classList.add('einstellen');

// Lektionskarte mit den Schritten, oben links neben der Windanzeige: Die Mitte bleibt frei, dorthin fährt man
const lessonCard = el('section', { id: 'lesson', class: 'panel' });
lessonCard.hidden = true;
document.getElementById('app')!.append(lessonCard);
/** Segellehrer in Sprechblasen. Die Karte bleibt und geht hinter ⋯ auf */
const lehrer = baueLehrer({
  ruht: () => einstellen,
  antworte: pickAnswer, weiter: () => { demo.halted = false; renderLesson(); }, nochmal: () => restart(), ab: abDiesemSchritt, jetztDu: () => startLesson(lesson!, false),
  zeigen: () => { const l = lesson ?? vorbild(); if (!l) return; if (!lesson) merkeZuvor(true); startLesson(l, true); lehrer.ohneAnsage(); },
  starte: (id) => { if (lesson) startLesson(HARBOR_LESSONS.find((l) => l.id === id)!); else starteAufgabe(id as TaskId); }, beende: () => { if (lesson) void verlasseLektion(); else freiWeiter(); },
  hier: () => { const h = lesson && imGewaehltenHafen(lesson); if (h) { zaehle('aufgabe-start', h.aufgabe); void verlasseLektion(h.aufgabe); } },
  rueckblick: () => rueckblickKnopf(), verschoben: () => setzeBlasen(),
});
document.getElementById('app')!.append(lehrer.leiste, lehrer.blase);
/** Vorschlag nach einer Übung: die nächste noch nicht geschaffte, die mit diesem Boot geht, erst dahinter, dann von vorn. Die Liste steigert sich innerhalb eines Themas */
function naechsteUebung(l: HarborLesson): HarborLesson | null {
  const alle = reihenfolge().map((id) => HARBOR_LESSONS.find((x) => x.id === id)!), i = alle.indexOf(l), fertig = lektionenGeschafft(), rest = [...alle.slice(i + 1), ...alle.slice(0, i)].filter((x) => !gehtNicht(x, st.boat));
  return rest.find((x) => !fertig.has(x.id)) ?? rest[0] ?? null;
}
/** dasselbe Manöver im gewählten Hafen, wenn es dort Platz dafür gibt; im Übungshafen selbst nicht */
function imGewaehltenHafen(l: HarborLesson): { aufgabe: TaskId; text: string } | null {
  const id = zuvor?.ort.hafen ?? letzteWahl.hafen;
  if (ERFUNDEN.some(([x]) => x === id) || !planDa(id)) return null;
  const h = hafenFuer(id, st.boat.id, zuvor?.belegung ?? letzteWahl.belegung), da = (themaVon(l.id)?.aufgaben ?? []).filter((t) => h.available.includes(t)), t = da.find((x) => x === l.setup.task || x === l.id) ?? da[0];
  return t ? { aufgabe: t, text: `${t === 'mob' ? 'vor' : 'in'} ${hafenName(id).replace(/ \(.*/, '')} ${verb(t, h.tasks[t].title)}` } : null;
}
function zeigeLehrer(a: LessonApi) {
  if (!lesson || !lehrer.da) return;
  const s = lesson.steps[ls.step], g = ls.done && !demo.on ? grade() : null;
  lehrer.setze({
    id: lesson.id, art: demo.on ? 'vorfuehrung' : ls.exam ? 'pruefung' : 'uebung', schritt: ls.step, von: lesson.steps.length, zeigen: !demo.on && !ls.exam && PILOTS[lesson.id] ? 'Erst zeigen' : null,
    text: !s || (ls.exam && !s.ask) ? null : s.text(a), frage: s?.ask && !ls.done && !ls.fail ? { text: s.ask.q, optionen: s.ask.options, gewaehlt: ls.picked } : null,
    fehler: ls.fail, haelt: demo.on && demo.halted, abSchritt: ls.fail ? abSchritt() : null,
    fertig: ls.done ? { text: typeof lesson.outro === 'string' ? lesson.outro : lesson.outro(a), sterne: g?.stars ?? null, notizen: g?.notes ?? [], naechste: (({ id, title } = naechsteUebung(lesson) ?? { id: '', title: '' }) => (id ? { id, titel: title } : null))(), hier: demo.on ? null : imGewaehltenHafen(lesson)?.text ?? null } : null,
  });
}
/** Vorführung: was gerade am Steuer passiert, laufend aktualisiert */
const demoLine = el('p', { class: 'demo-line' });
/** Text des aktuellen Schritts nachführen: Manche nennen laufende Werte (Leinenlast, was noch fehlt) */
function updateLessonLine() {
  if (!lesson || ls.done || ls.fail || ls.exam) return;
  const li = lessonCard.querySelector('.steps li.now'), txt = lesson.steps[ls.step].text(lessonApi());
  if (li && li.textContent !== txt) li.textContent = txt;
  if (lehrer.da) lehrer.text(txt);
}
function updateDemoLine() {
  if (!demo.on) return;
  // Ruderlage als Stellung des Ruderblatts (Bb/Stb); bei der Pinne zeigt die Pinne zur anderen Seite
  const rd = deg(input.rudder);
  const steer = `Ruder ${rudderText(rd)}${st.steering === 'pinne' && Math.abs(rd) >= 0.5 ? ` (Pinne nach ${rd > 0 ? 'Stb' : 'Bb'})` : ''}`;
  if (!ls.done && lesson?.steps[ls.step]?.ask) { demoLine.textContent = 'Antworte selbst, oder warte: Die Vorführung löst gleich auf.'; return; }
  demoLine.textContent = ls.done ? 'Fertig – jetzt fahr es selbst nach.' : `Am Steuer: Gashebel ${gearText(input.throttle)} · ${steer} · ${fmt(Math.hypot(sim.u, sim.v) / KN)} kn`;
}
/** Lektionen mit einem Abschnitt „kurz erklärt“ auf der Hilfeseite */
const THEORY = new Set(['einlaufen-nacht', 'mittelklampe', 'kraeftedreieck', 'slip-ablegen', 'verholen', 'wenden-dalben', 'liegeplatz', 'leinen-reihenfolge', 'ankern', 'muring', 'gegenverkehr', 'einfahrt-seegang', 'schleuse']);
/** Lektionskarte klein: nur Kopf und aktueller Schritt (gespeichert; auf dem Smartphone anfangs klein) */
let lessonMini = (localStorage.getItem('hafen.lektion.klein') ?? (window.innerWidth < 900 ? '1' : '0')) === '1';
function renderLesson() {
  if (!lesson) return;
  const a = lessonApi();
  const again = el('button', { type: 'button', class: 'ghost' }, '↺ Lektion neu');
  again.addEventListener('click', () => restart());
  const end = el('button', { type: 'button', class: 'ghost' }, 'Beenden');
  end.addEventListener('click', () => void verlasseLektion());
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
    const n = abSchritt(), ab = n ? [el('button', { type: 'button', class: 'ghost', title: 'Das Boot fährt die Schritte davor selbst, dann übernimmst du' }, `↺ Ab Schritt ${n}`)] : [];
    ab[0]?.addEventListener('click', abDiesemSchritt);
    head.push(...(PILOTS[lesson.id] ? [show] : []), exam, ...ab, again, end);
  }
  // Prüfung: Schritte ohne Anleitung – nur Fragen und das, was schon geschafft ist
  const stepText = (st0: HarborLesson['steps'][number], i: number) => (ls.exam && i >= ls.step && !st0.ask ? `Schritt ${i + 1}` : st0.text(a));
  const steps = el('ol', { class: 'steps' }, ...lesson.steps.map((s0, i) => el('li', { class: i < ls.step ? 'done' : i === ls.step && !ls.done ? 'now' : '' }, stepText(s0, i))));
  const parts: Node[] = [
    el('div', { class: 'lesson-head' }, ...head),
    el('p', { class: 'intro' }, lesson.intro(a), ...(THEORY.has(lesson.id) ? [' ', el('a', { href: `${LINKS.hilfeHafen}#lektion-${lesson.id}`, target: '_blank', rel: 'noopener', class: 'theory' }, 'Kurz erklärt ↗')] : [])),
    steps,
  ];
  // Frage im aktuellen Schritt: Antworten als Knöpfe, nach der Wahl die Begründung
  const cur = lesson.steps[ls.step];
  if (cur?.ask && !ls.done && !ls.fail) {
    const opts = el('div', { class: 'ask' }, ...cur.ask.options.map((o, i) => {
      const b = el('button', { type: 'button', class: `ghost askopt${ls.picked === i ? (o.ok ? ' right' : ' wrong') : ''}` }, o.text) as HTMLButtonElement;
      b.disabled = ls.picked !== null && cur.ask!.options[ls.picked].ok;
      b.addEventListener('click', () => pickAnswer(i));
      return b;
    }));
    parts.push(opts);
    if (ls.picked !== null) { const o = cur.ask.options[ls.picked]; parts.push(el('p', { class: o.ok ? 'outro' : 'fail' }, o.ok ? '✓ ' : '✗ ', o.why)); }
  }
  if (ls.fail) parts.push(el('p', { class: 'fail' }, ls.fail));
  if (ls.done) {
    parts.push(el('p', { class: 'outro' }, '✓ ', typeof lesson.outro === 'string' ? lesson.outro : lesson.outro(lessonApi())));
    if (!demo.on) {
      const g = grade();
      parts.push(el('div', { class: 'debrief' }, el('b', {}, `Nachbesprechung ${'★'.repeat(g.stars)}${'☆'.repeat(3 - g.stars)}`), el('ul', {}, ...g.notes.map((n) => el('li', {}, n)))));
    }
  }
  if ((ls.done || ls.fail) && !demo.on) parts.push(el('div', { class: 'btnrow' }, rueckblickKnopf()));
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
  zeigeLehrer(a);
  // passt nicht alles in die Karte, dann wenigstens das, worum es gerade geht
  if (lessonCard.scrollHeight > lessonCard.clientHeight) [...lessonCard.querySelectorAll('.steps li.now, .ask, .fail, .outro, .halt')].at(-1)?.scrollIntoView({ block: 'nearest' });
}
// Mensch über Bord: ein Knopf im Bild (Boje über Bord / Ring werfen) und ein Schild, wo die Person treibt
const mobBtn = el('button', { type: 'button', id: 'mobbtn', class: 'primary' });
mobBtn.addEventListener('click', () => {
  if (mobKind() && mob.st.inWater && !mob.st.ring) throwRing();
  else dropBuoy();
});
document.getElementById('app')!.append(mobBtn);
// Handlampe: nur nachts. Mit der Maus folgt das Licht dem Zeiger, auf dem Smartphone bleibt es, wo man hintippt
const lampBtn = el('button', { type: 'button', id: 'lampbtn', hidden: '', title: 'Handlampe: leuchtet dorthin, wo der Zeiger steht oder du hintippst (Y)' });
lampBtn.addEventListener('click', () => setLampe(!lampe.an));
document.getElementById('app')!.append(lampBtn);
function setLampe(an: boolean) {
  if (an && !lampe.an) lampe.voraus();
  lampe.an = an;
  if (!an) lampe.licht.intensity = 0;
  lampBtn.hidden = !stage.nacht;
  lampBtn.textContent = an ? '🔦 Lampe aus (Y)' : '🔦 Handlampe (Y)';
  lampBtn.classList.toggle('an', an);
  lampBtn.setAttribute('aria-pressed', String(an));
}
/** Zeiger im Bild von −1 bis 1 */
function zeigerImBild(e: MouseEvent): [number, number] {
  const r = stage.renderer.domElement.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2];
}
/** Tasten nur nennen, wo es wohl eine Tastatur gibt */
const taste = (t: string) => (matchMedia('(hover: none) and (pointer: coarse)').matches ? '' : ` (${t})`);
function renderMobBtn() {
  const k = mobKind(), inWater = !!k && mob.st.inWater;
  let txt = '';
  if (inWater && !mob.st.ring && !(lesson && (ls.done || ls.fail))) txt = `🛟 Rettungsring werfen${taste('X')}`;
  else if (!lesson) txt = drill.on ? `✕ Übungsboje aufgeben${taste('Z')}` : `🛟 Boje über Bord${taste('Z')}`;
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

// Info-Kasten hinter „ⓘ“: Antrieb, Kräfte und Erklärungen; am Desktop an der Stelle des Leinenkastens
const right = document.getElementById('right')!;
const boatInfo = el('div');
const forceBox = el('div');
const crewHelp = el('details', { class: 'crew-help' }, el('summary', {}, 'So arbeitet die Crew'),
  el('ul', {},
    el('li', {}, el('b', {}, 'ausbringen'), ' schickt die nächste freie Person mit der Leine los. Sie geht zur Bordwand auf der Landseite und steigt über, sobald dort höchstens 1 m bis zum Land ist und das Boot fast steht (unter 0,9 kn). Dann belegt sie die Leine am Poller.'),
    el('li', {}, 'Steht schon jemand an Land, wirft die Person an Bord die Leine zu. Ist niemand mehr an Bord frei, wirft der Skipper.'),
    el('li', {}, 'Dalben: Lasso im Vorbeifahren (höchstens 3 m, langsam). Die Leine läuft aus, bis du ', el('b', {}, 'belegen'), ' drückst. Boje: mit dem Bootshaken, höchstens 2 m vom Bug, fast ohne Fahrt.'),
    el('li', {}, 'Vor- und Achterleinen gibt es für jede Seite: Nimm die Seite, an der das Land liegt. Die Springs gehen automatisch zur Landseite.'),
    el('li', {}, 'Ist gerade niemand frei, wird die Leine ', el('i', {}, 'vorgemerkt'), '. ', el('b', {}, 'stopp'), ' bricht einen Auftrag ab, solange die Leine noch an Bord ist.'),
    el('li', {}, el('b', {}, 'los'), ': Leinen auf Slip ↺ (um Dalben oder Poller und zurück) holt die Crew von Bord ein. An Land belegte Leinen muss jemand an Land loswerfen. Danach mit ', el('b', {}, 'an Bord'), ' zurückholen, solange das Boot noch am Kai liegt.'),
    el('li', {}, el('b', {}, 'Wer'), ': Es geht, wer frei ist. Tippst du vorher eine Person an, bringt sie die nächste Leine.'),
    el('li', {}, el('b', {}, 'Wohin'), ': „ausbringen“ nimmt den passenden Festpunkt. Oder du tippst im Bild einen der blauen Ringe an – dann geht die gewählte Leine genau dorthin.'),
    el('li', {}, 'Ist die Leine fest: ', el('b', {}, 'dicht'), ' bzw. ', el('b', {}, 'fieren'), ' gedrückt halten.'),
    el('li', {}, el('b', {}, 'Mittelleine'), ' und ', el('b', {}, 'Bucht'), ' (Heck um den Poller zur Mittelklampe, „Kräftedreieck“) gehen von der Mittelklampe. Slip und Bucht laufen um den Festpunkt zurück an Bord.'),
    el('li', {}, 'Losgeworfene Leinen treiben im Wasser, bis jemand an Bord sie einholt. Wer vorher einkuppelt, riskiert eine Leine in der Schraube (Modell).'),
    el('li', {}, el('b', {}, 'Umlegen'), ': Ist die Leine fest und jemand an Land, trägt diese Person sie zum angetippten blauen Ring – so verholt man das Boot.'),
    el('li', {}, 'Statt im Decksplan kannst du auch die Klampe am Boot antippen. „Von oben“ zoomt dafür heran.'),
  ));
const infoZu = el('button', { type: 'button', class: 'ghost info-zu', title: 'schließen', 'aria-label': 'Info schließen' }, '×');
infoZu.addEventListener('click', () => setInfo(false));
right.append(infoZu, section('Leinen und Crew', crewHelp), section('Antrieb', boatInfo), section('Kräfte jetzt', toggle('Kraftpfeile im Bild', st.showForces, (v) => { st.showForces = v; }).root, forceBox), section('Gut zu wissen', el('p', { class: 'hint' },
  'Der Radeffekt ist achteraus am stärksten und verschwindet mit zunehmender Fahrt. Mit Saildrive ist er nur etwa halb so stark wie mit Welle (Modell). Ruder wirkt ohne Fahrt durchs Wasser nur im Schraubenstrahl, also nur bei eingekuppeltem Gang voraus. Unter etwa 1 kn greift es kaum, ab 2 kn gut (Modell); rückwärts steuert es schlechter als vorwärts. Bei Doppelrudern läuft der Strahl zwischen den Blättern durch: Sie wirken erst mit Fahrt. Bei wenig Fahrt treibt der Bug zuerst ab: Der Windangriffspunkt liegt vor dem Lateraldruckpunkt. ',
  el('br'), el('br'),
  'Eindampfen in die Vorspring: Spring belegt, langsam voraus, Ruder zum Kai – das Heck schwenkt ab. In die Achterspring: langsam zurück, der Bug schwenkt ab. Leinen auf Slip (↺) lassen sich von Bord loswerfen.',
)));

// Leinen und Crew: eine gewählte Leine, gleich ob im Decksplan oder an der Klampe im Bild angetippt
let hauling: { id: LineId; dir: number } | null = null;
let leine: LineId | null = null;
/** an der Klampe im Bild gewählt: „Von oben“ zoomt heran (im Decksplan gewählt bleibt die Kamera, wo sie ist) */
let nah = false;
/** vom Skipper gewählt: wer die nächste Leine bringt (null = wer frei ist) */
let wer: number | null = null;
/** „auf Slip“ gedrückt: Die gewählte Leine kommt auf Slip aus, egal ob mit Ring im Bild oder mit „ausbringen“ */
let slipVor = false;
/** Rückmeldung unter der Leine (bleibt ein paar Sekunden stehen); Warnungen sagt auch die Crew im Bild, auf dem Smartphone fehlt die Zeile */
let notiz: { id: LineId; text: string; kind: 'warn' | 'ok' | 'info'; bis: number } | null = null;
function lineNote(id: LineId, text: string, kind: 'warn' | 'ok' | 'info' = 'warn', ms = 5000) {
  notiz = { id, text, kind, bis: performance.now() + ms };
  if (kind === 'warn') crewSagt(mooring.sprecher(id), text);
}
const istBucht = (id: LineId | null) => !!id && !!mooring.lines[id].def.back;
/** Knopf „Bucht“: Ende und Seite kommen von der gewählten Leine (Vorleine Bb: Bug–Mitte an Backbord), ohne Wahl achtern */
function buchtZurWahl(): LineId {
  const l = leine && mooring.lines[leine];
  if (!l || l.def.extra) return 'bucht';
  const b = mooring.lines[l.def.cleat.startsWith('bug') ? 'buchtvorn' : 'bucht'];
  return leinenSeite(b) === leinenSeite(l) ? b.def.id : mooring.partner(b)!.def.id;
}
function waehleLeine(id: LineId | null, ausDemBild = false) {
  if (id !== leine) { hauling = null; slipVor = false; }
  // Springs: die angetippte Seite gilt, auch wenn sich inzwischen die Landseite ändert
  const l = id && mooring.lines[id], p = l && mooring.partner(l);
  // Bucht ohne vorher gewählte Leine oder Klampe: Die Crew nimmt die Landseite, auch wenn sie erst beim Anlaufen feststeht
  if (l?.def.back && p && !leine && !ausDemBild && !mooring.inGebrauch(l)) l.fix = null;
  else if (l && p && !mooring.inGebrauch(l)) {
    l.fix = l.side = leinenSeite(l);
    if (!mooring.inGebrauch(p)) p.fix = p.side = -l.side as 1 | -1;
  }
  leine = id;
  nah = !!id && (ausDemBild || nah);
  if (id) setAnsicht('leinen');
  renderMooringUI();
}

// Festpunkt in der 3D-Ansicht wählen: alle erreichbaren Punkte bekommen einen Ring, der Klick nimmt den nächsten
let aiming: LineId | null = null;
let aimCands: ShorePoint[] = [];
const KIND_LABEL: Record<ShorePoint['kind'], string> = { dalbe: 'Dalben', klampe: 'Klampe', poller: 'Poller', boje: 'Boje', buegel: 'Ausleger', anker: 'Anker', muring: 'Muring', haken: 'Schärenhaken' };
const aimMarker = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.12, 8, 28), new THREE.MeshBasicMaterial({ color: '#ffd23f', depthTest: false }));
aimMarker.rotation.x = -Math.PI / 2; aimMarker.renderOrder = 10; aimMarker.visible = false;
stage.scene.add(aimMarker);
const ringGeo = new THREE.TorusGeometry(0.5, 0.07, 6, 20);
let candRings: THREE.InstancedMesh | null = null;
/** vorgegebene Festpunkte: je Leine ein goldener Ring, bis sie fest ist */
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
  stopAim();
  aiming = id;
  const [cx, cy] = cleatWorld(id);
  aimCands = harbor.points.filter((pt) => Math.hypot(pt.x - cx, pt.y - cy) < 120);
  candRings = new THREE.InstancedMesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#33e1ff', depthTest: false, transparent: true, opacity: 0.8 }), Math.max(1, aimCands.length));
  candRings.renderOrder = 8;
  setzeKandidaten();
  candRings.count = aimCands.length;
  stage.scene.add(candRings);
}
/** Ringe auf die Festpunkte setzen, auch wenn sich das Wasser (Schleuse, Tide) bewegt */
function setzeKandidaten() {
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  aimCands.forEach((pt, i) => candRings!.setMatrixAt(i, mtx.compose(new THREE.Vector3(pt.x, bildHoehe(pt) + 0.05, -pt.y), q, new THREE.Vector3(1, 1, 1))));
  candRings!.instanceMatrix.needsUpdate = true;
}
function stopAim() {
  aiming = null; aimMarker.visible = false;
  stage.renderer.domElement.style.cursor = '';
  if (candRings) { stage.scene.remove(candRings); candRings.dispose(); candRings = null; }
}
/** Abstand eines Weltpunkts vom Zeiger auf dem Bildschirm (px) */
function abstandVomZeiger(v: THREE.Vector3, e: MouseEvent): number {
  const r = stage.renderer.domElement.getBoundingClientRect();
  v.project(stage.camera);
  return v.z > 1 ? Infinity : Math.hypot(r.left + ((v.x + 1) / 2) * r.width - e.clientX, r.top + ((1 - v.y) / 2) * r.height - e.clientY);
}
/** nächster Festpunkt zum Zeiger (höchstens 45 px daneben) */
function pointUnderMouse(e: MouseEvent): { pt: ShorePoint; d: number } | null {
  const v = new THREE.Vector3();
  let best: ShorePoint | null = null, bd = touchTap ? 50 : 45;
  for (const pt of aiming ? aimCands : []) {
    const d = abstandVomZeiger(v.set(pt.x, bildHoehe(pt), -pt.y), e);
    if (d < bd) { bd = d; best = pt; }
  }
  return best && { pt: best, d: bd };
}
stage.renderer.domElement.addEventListener('pointermove', (e) => {
  if (lampe.an && e.pointerType === 'mouse') lampe.folge(...zeigerImBild(e));
  if (!aiming) return;
  const pt = pointUnderMouse(e)?.pt;
  aimMarker.visible = !!pt;
  stage.renderer.domElement.style.cursor = pt ? 'crosshair' : '';
  if (pt) aimMarker.position.set(pt.x, bildHoehe(pt) + 0.08, -pt.y);
});
// Antippen im Bild: erst eine Klampe am Boot, dann einen Festpunkt. Ein Ziehen (Kamera drehen) zählt nicht.
let downAt: [number, number] | null = null, touchTap = false;
stage.renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; touchTap = e.pointerType !== 'mouse'; });
stage.renderer.domElement.addEventListener('click', (e) => {
  if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8) return;
  if (lampe.an && touchTap) lampe.tippe(...zeigerImBild(e), stage.camera, harborView.group);
  const cl = cleatUnderMouse(e), ziel = pointUnderMouse(e);
  // liegen Klampe und Festpunkt dicht beieinander, gilt, was näher am Finger ist
  if (cl && !(ziel && ziel.d < cl.d)) { selectCleat(cl.ids); return; }
  if (!ziel) { waehleLeine(null); return; }
  bringeZu(aiming!, ziel.pt);
});
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && leine) waehleLeine(null); });
/** DOM nur anfassen, wenn sich etwas ändert: ein ersetzter Text mitten im Klick lässt manche Browser (Safari) den Klick verwerfen */
function setText(e: HTMLElement, t: string) { if (e.textContent !== t) e.textContent = t; }
function setFlag(e: HTMLElement, k: 'hidden' | 'disabled', v: boolean) { if ((e as HTMLButtonElement)[k] !== v) (e as HTMLButtonElement)[k] = v; }
function setAttr(e: HTMLElement, k: string, v: string) { if (e.getAttribute(k) !== v) e.setAttribute(k, v); }
/** kurzes Aufleuchten als Rückmeldung auf einen Klick */
const LINE_BTN_TITLE = 'ausbringen: Ein freies Crewmitglied nimmt die Leine, geht damit zur Bordwand auf der Landseite und steigt über, sobald sie höchstens 1 m vom Land ist und das Boot kaum Fahrt macht. Steht schon jemand an Land, wird die Leine zugeworfen; an Dalben und Bojen mit Lasso bzw. Bootshaken. Ist gerade niemand frei, wird die Leine vorgemerkt. – los: Leine loswerfen (auf Slip von Bord, sonst von jemandem an Land).';
/** Leinenknopf: fest, los, stopp oder belegen – je nach Zustand */
function lineAction(id: LineId, anchor: ShorePoint | null = null, slip = false) {
  // in der Schraube: Hier hilft nur Klarieren (Taucher, Leine kappen) – derselbe Weg wie der Knopf im Bild
  if (mooring.lines[id].fouled) { klariereSchraube(); return; }
  takeOver();
  const l = mooring.lines[id];
  // Eine auslaufende Kette oder Leine belegt sie auch mit der Flasche in der Hand
  if (l.running) { mooring.belay(id); lineNote(id, 'wird belegt', 'ok', 2000); return; }
  if (l.busy || l.queued) { mooring.cancel(id); lineNote(id, 'Auftrag abgebrochen', 'info', 3000); return; }
  if (bierpause() || (l.att && hotdogsFehlen())) return;
  notiz = null;
  // Wer schon an Land ist, kann keine Leine bringen, nur annehmen – dann geht, wer frei ist
  const fest = !!l.att, who = wer !== null && mooring.crew[wer]?.aboard ? wer : null;
  const msg = fest ? mooring.command(id, 'los') : mooring.command(id, 'fest', { who, anchor, side: l.def.back ? l.fix ?? undefined : leinenSeite(l), slip });
  if (msg) lineNote(id, msg, 'warn', 7000);
  else {
    slipVor = false;
    if (!fest && who !== null) wer = null; // die Wahl gilt für eine Leine
    if (mooring.lines[id].queued) lineNote(id, 'vorgemerkt – sobald jemand frei ist, geht es los', 'info', 4000);
  }
}
/** Festpunkt im Bild angetippt: Leine dorthin bringen; ist sie schon fest, trägt sie jemand an Land um (Verholen) */
function bringeZu(id: LineId, pt: ShorePoint) {
  const l = mooring.lines[id];
  if (l.busy || l.queued || pt === l.anchor) return;
  if (l.att) {
    takeOver();
    if (bierpause() || hotdogsFehlen()) return;
    const msg = mooring.shift(id, pt);
    if (msg) { lineNote(id, msg, 'warn', 6000); return; }
  } else {
    lineAction(id, pt, slipVor);
    if (!l.busy && !l.queued) return;
  }
  showToast(`${leinenName(l)} → ${KIND_LABEL[pt.kind]}`, 'info');
  renderMooringUI();
}
/** Anker und Muring nur zeigen, wo es sie gibt */
function lineRelevant(id: LineId) {
  const l = mooring.lines[id];
  if (!l.def.extra || l.att || l.wet || l.busy) return true;
  if (id === 'anker') return lesson?.id === 'ankern' || (!lesson && (st.task === 'frei' || st.task === 'ankern' || st.task === 'ankerauf'));
  if (id === 'heckanker') return an('fels') && !lesson && (st.task === 'frei' || st.task === 'ankern' || st.task === 'fels');
  return harbor.points.some((pt) => pt.kind === 'muring' && Math.hypot(pt.x - sim.x, pt.y - sim.y) < 3 * st.boat.hull.loa);
}

// ── Leinen im Bild: Klampe antippen, dann den Festpunkt ───
/** Klampen an Deck mit den Leinen, die dort belegt werden (Springs an der Seitenklampe, Bucht an der Heckklampe) */
function cleatSpots(): { bx: number; by: number; lines: LineId[] }[] {
  const map = new Map<string, { bx: number; by: number; lines: LineId[] }>();
  for (const d of LINE_DEFS) {
    const bow0 = d.id === 'anker' || d.id === 'muring' || d.id === 'heckanker';
    if (d.id.endsWith('2')) continue; // zweite Spring: gleiche Klampen, die Seite entscheidet (selectCleat)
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
function cleatUnderMouse(e: MouseEvent): { ids: LineId[]; d: number } | null {
  let best: LineId[] | null = null, bd = touchTap ? 34 : 24;
  for (const c of cleatSpots()) {
    const ids = c.lines.filter(lineRelevant).map((id) => {
      const p = mooring.partner(mooring.lines[id]);
      return p && leinenSeite(p) === Math.sign(c.by) ? p.def.id : id;
    });
    if (!ids.length) continue;
    const d = abstandVomZeiger(spotPos(c.bx, c.by), e);
    if (d < bd) { bd = d; best = ids; }
  }
  return best && { ids: best, d: bd };
}
/** Klampe gewählt: zuerst eine Leine, die noch an Bord ist; nochmal antippen nimmt die nächste daran. Die Bucht nie zuerst: Sonst verdrängt sie die feste Vorleine, die man fieren will */
function selectCleat(ids: LineId[]) {
  const i = leine ? ids.indexOf(leine) : -1;
  waehleLeine(i >= 0 ? ids[(i + 1) % ids.length] : ids.find((id) => !mooring.lines[id].att && !istBucht(id)) ?? ids[0], true);
}
/** goldener Ring an der gewählten Klampe */
const selRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 8, 24), new THREE.MeshBasicMaterial({ color: '#ffd23f', depthTest: false }));
selRing.rotation.x = -Math.PI / 2; selRing.renderOrder = 10; selRing.visible = false;
stage.scene.add(selRing);
function updateSelRing() {
  const l = leine && mooring.lines[leine], seite = l && leinenSeite(l);
  const sp = l && (cleatSpots().find((c) => c.lines.includes(leine!.replace('2', '') as LineId) && Math.sign(c.by) === seite) ?? cleatSpots().find((c) => c.lines.includes(leine!)));
  selRing.visible = !!sp;
  if (sp) selRing.position.copy(spotPos(sp.bx, sp.by));
}
/** Wo liegt das Land? Danach zeigt der Decksplan den Kai längsseits oder den Steg vor Bug oder Heck */
let landLage: Landlage | null = null, landT = 0;
const LAND_SICHT = 15; // m – weiter reicht keine Leine
function findeLand() {
  const L = st.boat.hull.loa / 2, b = st.boat.hull.beam / 2;
  const weg = (x: number, y: number) => mooring.nearestLand(...mooring.toWorld(x, y)).d;
  const d: Record<Landlage, number> = { bb: Math.min(weg(L / 2, b), weg(-L / 2, b)), stb: Math.min(weg(L / 2, -b), weg(-L / 2, -b)), bug: weg(L, 0), heck: weg(-L, 0) };
  const best = (Object.keys(d) as Landlage[]).reduce((a, k) => (d[k] < d[a] ? k : a));
  // nicht flackern: erst wechseln, wenn die neue Seite deutlich näher liegt
  if (landLage && d[landLage] < LAND_SICHT && d[landLage] < d[best] + 1) return;
  landLage = d[best] < LAND_SICHT ? best : null;
}
/** Seite, auf der eine Leine liegt; Springs und Bucht gehen zur Landseite */
function leinenSeite(l: LineState): 1 | -1 {
  if (l.def.side) return l.def.side;
  if (mooring.inGebrauch(l)) return l.side;
  const p = mooring.partner(l);
  if (p && mooring.inGebrauch(p)) return -p.side as 1 | -1;
  if (p && l.fix) return l.fix;
  if (p && l.def.id.endsWith('2')) return -leinenSeite(p) as 1 | -1;
  if (landLage !== 'bb' && landLage !== 'stb') return l.side;
  return landLage === 'bb' ? 1 : -1;
}
/** Name mit Seite: Springs gibt es an Backbord und an Steuerbord */
const leinenName = (l: LineState) => (mooring.partner(l) ? `${l.def.label} ${leinenSeite(l) > 0 ? 'Bb' : 'Stb'}` : l.def.label);
const WARN_ZUG = 6000; // N
function leinenZustand(l: LineState): Leinenzustand {
  if (l.fouled) return 'schraube';
  if (l.queued) return 'vorgemerkt';
  if (l.busy) return 'arbeit';
  if (l.running) return 'laeuft';
  if (l.att) return l.att.tension > WARN_ZUG ? 'zug' : 'fest';
  return l.wet ? 'wasser' : 'bord';
}
/** Zustand in Kurzform (neben dem Namen) und ausführlich (Zeile darunter, nur am Desktop) */
function leinenText(l: LineState): [string, string] {
  const id = l.def.id, m = (v: number, n = 1) => `${fmt(v, n)} m`;
  const helfer = mooring.crew.find((c) => c.job && 'line' in c.job && c.job.line === id);
  const soll = l.who !== null ? mooring.crew[l.who] : null;
  if (l.fouled) return ['in der Schraube!', 'Der Motor steht. „Schraube klarieren“: Ein Taucher schneidet sie frei.'];
  if (l.queued) return [`wartet auf ${soll && l.queued === 'fest' ? soll.name : 'Crew'}`, l.queued === 'los' ? 'Loswerfen ist vorgemerkt.' : soll && !soll.aboard ? `${soll.name} ist an Land – mit „an Bord“ zurückholen oder „stopp“.` : 'Vorgemerkt, sobald jemand frei ist.'];
  if (l.busy) return [helfer ? `${helfer.name} ist dabei` : 'Crew ist dabei', helfer ? helfer.status.replace(`${l.def.label}: `, '') : ''];
  if (id === 'heckanker' && l.att) { const t = l.anchor ? -l.anchor.z : mooring.depth; return [`${m(l.att.length, 0)} · ${fmt(l.att.length / Math.max(1, t))} : 1`, mooring.dragging ? 'Ein Anker slippt!' : l.running ? 'Leine läuft aus – am Fels „belegen“ und dichtholen.' : `Leine bei ${m(t)} Wassertiefe am Anker.`]; }
  if (id === 'anker' && l.att) return [`${m(l.att.length, 0)} · ${fmt(l.att.length / Math.max(1, mooring.depth))} : 1`, mooring.dragging ? 'Der Anker slippt!' : l.running ? 'Kette läuft aus – bei 3–5 × Wassertiefe „belegen“.' : `Kette bei ${m(mooring.depth)} Wassertiefe.`];
  if (l.att && l.running) return [`${m(l.att.length)} · läuft aus`, 'Auf Slip – „belegen“, sobald sie halten soll.'];
  if (l.att) return [`${m(l.att.length)} · ${l.att.tension < 50 ? (l.att.length - mooring.pathLength(l.att) > 0.5 ? `${m(l.att.length - mooring.pathLength(l.att))} lose` : 'lose') : zugWort(l.att.tension)}`,
    l.slip ? `Auf Slip ↺ um ${l.anchor ? KIND_LABEL[l.anchor.kind] : 'den Festpunkt'} – von Bord zu lösen.` : `Fest an ${KIND_LABEL[l.anchor?.kind ?? 'poller']}. Blauer Ring im Bild: umlegen.`];
  if (l.wet) return l.wet.sink !== undefined ? ['sinkt', 'Noch nicht einkuppeln.'] : [`${m(Math.max(0, l.wet.len))} im Wasser`, 'Wird eingeholt – noch nicht einkuppeln.'];
  if (id === 'anker') return ['an Bord', 'Aufstoppen, dann „fallen“.'];
  if (id === 'heckanker') return ['an Bord', 'Ein bis zwei Bootslängen vor dem Fels langsam „fallen“, dann weiter auf den Fels zu.'];
  if (slipVor && id === leine) return ['auf Slip ↺', 'Blauen Ring im Bild antippen – oder „ausbringen“, dann wählt die Crew.'];
  return [l.broken ? 'gerissen' : 'an Bord', id === 'muring' ? '„aufnehmen“: Die Crew nimmt sie an der Pier auf.' : l.def.back ? '„ausbringen“ – oder blauen Ring im Bild antippen.' : '„ausbringen“, „auf Slip“ – oder blauen Ring im Bild antippen.'];
}

function renderMooringUI() {
  const now = performance.now();
  if (now > landT) { landT = now + 400; findeLand(); }
  if (leine && !lineRelevant(leine)) leine = null;
  if (!leine) nah = false;
  const plan = {} as Record<LineId, PlanLeine>;
  for (const d of LINE_DEFS) {
    const l = mooring.lines[d.id], [kurz] = leinenText(l);
    plan[d.id] = { da: lineRelevant(d.id), seite: leinenSeite(l), zustand: leinenZustand(l), lose: !!l.att && l.att.tension < 50, titel: `${leinenName(l)}: ${kurz}` };
    // vorgegeben oder von der Crew ausgesucht: Der goldene Ring zeigt, wo sie festmachen will
    const wo = !l.att && (l.busy || l.queued) ? l.target ?? l.vorhaben : null, ring = wo ? targetRing(d.id) : targetRings.get(d.id);
    if (ring) { ring.visible = !!wo; if (wo) ring.position.set(wo.x, bildHoehe(wo) + 0.06, -wo.y); }
  }
  const loa = st.boat.hull.loa;
  leinenUI.plan.update(plan, leine, landLage, mooring.crew.map((c, i): PlanPerson => {
    const heim = mooring.home(i);
    const [x, y] = c.aboard ? [c.x, c.side] : mooring.toBoat(c.wx, c.wy);
    return { farbe: c.color, x: x / loa, y: y / loa, ort: !c.aboard ? 'land' : !c.job && Math.abs(c.x - heim.x) < 0.05 ? 'cockpit' : 'deck' };
  }));
  // Ringe an den Festpunkten, solange ein Antippen etwas bewirkt
  const w = leine ? mooring.lines[leine] : null;
  const zielen = w && !w.busy && !w.queued && !w.slip && !w.wet && !w.fouled && leine !== 'anker' && leine !== 'heckanker' && leine !== 'muring' ? leine : null;
  if (zielen !== aiming) { if (zielen) startAim(zielen); else stopAim(); } else if (candRings && schleuse) setzeKandidaten();

  const u = leinenUI;
  u.root.classList.toggle('wahl', !!w);
  setFlag(u.leer, 'hidden', !!w);
  for (const e of [u.name, u.kurz]) setFlag(e, 'hidden', !w);
  if (w) {
    const id = w.def.id, [kurz, lang] = leinenText(w), zustand = leinenZustand(w);
    setText(u.name, leinenName(w)); setText(u.kurz, kurz);
    setAttr(u.kurz, 'class', `ln-kurz z-${zustand}`);
    const n = notiz && notiz.id === id && now < notiz.bis ? notiz : null;
    setText(u.notiz, n ? n.text : lang); setAttr(u.notiz, 'class', `ln-notiz ${n ? n.kind : ''}`);
    const stop = (w.busy || !!w.queued) && mooring.cancelable(id);
    setText(u.tat, w.fouled ? 'Schraube klarieren' : w.running ? 'belegen' : stop ? 'stopp' : w.att ? (istAnker(id) ? 'auf' : 'los') : w.busy ? '…' : istAnker(id) ? 'fallen' : id === 'muring' ? 'aufnehmen' : slipVor ? 'ausbringen ↺' : 'ausbringen');
    u.tat.classList.toggle('los', !w.running && (stop || !!w.att));
    setAttr(u.tat, 'title', w.fouled ? 'Die Leine wird von der Schraube geschnitten (Taucher). Danach läuft der Motor wieder.' : stop ? 'Auftrag abbrechen – die Crew bleibt mit der Leine an Bord' : LINE_BTN_TITLE);
    setFlag(u.tat, 'disabled', w.busy && !stop);
    for (const b of u.winsch) setFlag(b, 'hidden', !w.att || w.busy);
    setFlag(u.slip, 'hidden', !!w.att || w.busy || !!w.queued || !!w.wet || w.fouled || istAnker(id) || id === 'muring' || !!w.def.back);
    u.slip.classList.toggle('on', slipVor); setAttr(u.slip, 'aria-pressed', String(slipVor));
  } else { setText(u.notiz, ''); setAttr(u.notiz, 'class', 'ln-notiz'); setFlag(u.slip, 'hidden', true); }
  for (const b of u.bucht) { b.classList.toggle('on', istBucht(leine)); setAttr(b, 'aria-pressed', String(istBucht(leine))); }
  // Smartphone: der Knopf „Bucht“ steht bei den Leinen, von deren Klampe sie ausgeht
  u.root.classList.toggle('heck', !!w && (w.def.cleat === 'heck' || (w.def.cleat === 'bug' && !w.def.extra)));
  setFlag(u.alleLos, 'disabled', !mooring.anyFast());
  u.bier.classList.toggle('on', mooringView.cheers);
  setAttr(u.bier, 'aria-pressed', String(mooringView.cheers));
  mooring.crew.forEach((c, i) => {
    const b = u.crewBtns[i];
    b.classList.toggle('on', wer === i);
    setAttr(b, 'aria-pressed', String(wer === i));
    setAttr(b, 'title', `${c.name}: ${c.status} – antippen: bringt die nächste Leine`);
  });
  const p = wer !== null ? mooring.crew[wer] : null;
  setFlag(u.wechsel, 'hidden', !p);
  if (p) { setText(u.wechsel, p.aboard ? 'an Land' : 'an Bord'); setFlag(u.wechsel, 'disabled', !!p.job); }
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
  const hand = h.propHand === 'links' ? 'linksdrehend' : 'rechtsdrehend', vorbild = findBoat(st.boat.id, HARBOR_BOATS)?.hull.propHand;
  boatInfo.replaceChildren(
    kv('Motor', `${fmt(mp.enginePower / 1000, 0)} kW${est ? ' (geschätzt)' : ''}`, est ? 'Keine Angabe in den Bootsdaten: Faustregel nach Verdrängung' : ''),
    kv('Propeller', `${PROP_NAME[mp.propType]}, ${Math.round(propDiameter(h) / 0.0254)}″`),
    kv('Drehsinn', `${hand}${vorbild === h.propHand ? '' : h.propHand === 'links' ? ' (gewählt)' : ' (angenommen)'}`),
    ...(h.doppelruder ? [kv('Ruder', 'zwei, neben dem Schraubenstrahl', 'Ein Gasstoß dreht das Boot kaum, es braucht erst Fahrt')] : []),
    kv('Pfahlzug voraus', `${fmt(mp.bollard / 1000, 2)} kN`),
    kv('Schub achteraus', `${Math.round(mp.asternEff * 100)} %`),
    kv('Antrieb', h.saildrive ? 'Saildrive' : 'Welle'),
    kv('Radeffekt achteraus', `Heck nach ${(mp.hand > 0) ? 'Backbord' : 'Steuerbord'}${h.saildrive ? ', schwach' : ''}`),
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
let backHeld = false, jibLatched = false, cDown = 0;
function trimSheet(g: SheetGroup, d: number) {
  takeOver();
  if (bierpause()) return;
  const cur = st.sheet[g] ?? lastForces?.sail?.[g]?.sheet ?? 25;
  setSheet(g, Math.max(0, cur) + d);
}
function setSheet(g: SheetGroup, v: number) { st.sheet[g] = Math.max(g === 'head' ? 4 : 0, Math.min(g === 'head' ? SCHOT_MAX.vorn : SCHOT_MAX.achtern, v)); }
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
      fluche('patenthalse', true);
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
function toggleSail(g: SheetGroup) {
  takeOver();
  if (segelBesetzt(g)) return;
  // Groß und Besan kommen nur herunter, wenn sie keinen Druck haben: Das Tuch klemmt sonst in der
  // Mastnut bzw. an den Rutschern. Das Vorsegel ist eine Rollfock und lässt sich immer einrollen.
  // Gesetzt wird ebenso nur im Wind: Sonst legt sich das Tuch beim Hochziehen an Wanten und Lazy Jacks.
  if (g !== 'head') {
    const env = environment(simTime);
    const name = g === 'main' ? 'Das Groß' : 'Der Besan';
    if (st.up[g]) {
      const f = lastForces?.sail?.[g];
      if (f && f.luff <= 0.35 && f.sheet >= 0 && env.windSpeed > DOUSE_CALM) {
        crewSagt(mooring.sprecher(), `${name} steht unter Druck und kommt so nicht herunter. Erst in den Wind gehen oder die Schot ganz fieren (${g === 'main' ? 'B' : 'I'}), bis es killt.`); fluche('klemmt');
        return;
      }
    } else if (env.windSpeed > DOUSE_CALM && Math.abs(deg(scheinbarerWind(sim, env).winkel)) > HOIST_AWA) {
      crewSagt(mooring.sprecher(), `${name} lässt sich so nicht setzen – es füllt sich beim Hochziehen und klemmt. Erst in den Wind gehen (Bug höchstens ${HOIST_AWA}° vom scheinbaren Wind), dann setzen.`); fluche('klemmt');
      return;
    }
  }
  if (mitZeit()) { beginneArbeit(st.up[g] ? 'bergen' : 'setzen', g); return; }
  setzeSegel(g, !st.up[g]);
}
/** Segel steht bzw. ist weg */
function setzeSegel(g: SheetGroup, oben: boolean) {
  st.up[g] = oben;
  // eingerollte Fock steht nicht mehr back
  if (g === 'head' && !st.up.head && jibLatched) jibLatched = false;
  applySails();
  showToast(`${g === 'main' ? 'Groß' : g === 'mizzen' ? 'Besan' : 'Vorsegel'} ${st.up[g] ? 'gesetzt' : 'geborgen'}`, 'info');
}
// Reffen und Segelzeiten (ADR 0044): In Lektionen und Vorführungen bleibt alles wie bisher, ihre Zeiten sind darauf abgestimmt
function mitZeit() { return !lesson && !demo.on; }
const SEGELNAME: Record<SheetGroup, string> = { main: 'Groß', mizzen: 'Besan', head: 'Vorsegel' };
function rolle() { return st.boat.rig.handling === 'rollfock'; }
/** Die Rollfock bedient der Skipper aus dem Cockpit: Bier, Leinen und Arbeit am Groß halten ihn nicht auf */
const allein = (g: SheetGroup) => g === 'head' && rolle();
function segelBesetzt(g: SheetGroup): boolean {
  if (!allein(g) && bierpause()) return true;
  const l = arbeit.imWeg(g, allein(g), rolle()); if (!l) return false;
  if (allein(g)) showToast('Die Rollfock läuft noch, einen Moment.', 'info'); else besetzt(l.g);
  return true;
}
const besetzt = (g: SheetGroup) => crewSagt(mooring.sprecher(), `Die Crew ist noch am ${SEGELNAME[g]}: erst fertig machen${raffer || rafferNein() ? '' : ', der Zeitraffer hilft (Taste 5 oder ⏩)'}.`);
/** Schot, wie sie vor der Arbeit stand: Dafür wirft die Crew sie los, damit das Tuch keinen Druck hat */
let schotVorher: number | null = null;
function beginneArbeit(was: Arbeit, g: SheetGroup, ziel = 0) {
  if (!eingestellt('segelzeit')) { // „sofort“ in den Einstellungen
    if (was !== 'reffen') { setzeSegel(g, was === 'setzen'); return; }
    if (g !== 'mizzen') { arbeit.reff[g] = ziel as 0 | 1 | 2; applySails(); showToast(`${SEGELNAME[g]}: ${reffText(g, ziel, rolle())}`, 'ok'); }
    return;
  }
  const lauf = arbeit.beginne(was, g, arbeitsdauer(g, rolle()), ziel);
  if (g !== 'head') { schotVorher = st.sheet[g]; if (was !== 'setzen') st.sheet[g] = SCHOT_MAX.achtern; }
  const text = was === 'setzen' ? 'wird gesetzt' : was === 'bergen' ? 'wird geborgen' : ziel ? 'wird gerefft' : 'wird ausgerefft';
  showToast(`${SEGELNAME[g]} ${text}: rund ${Math.round(lauf.dauer)} s${g === 'head' ? '' : '. So lange nicht abfallen, sonst bekommt es Druck'}.`, 'info');
}
/** Hat das Segel an Mast und Rutschern Druck? Beim Setzen zählt der Winkel zum Wind, sonst, ob es mit offener Schot auswehen kann */
function hatDruck(g: SheetGroup): boolean {
  if (g === 'head') return false;
  const env = environment(simTime), awa = Math.abs(deg(scheinbarerWind(sim, env).winkel));
  return env.windSpeed > DOUSE_CALM && awa > (arbeit.am(g)?.was === 'setzen' ? HOIST_AWA + 15 : 95);
}
function segelSchritt(dt: number) {
  for (const [l, was] of arbeit.schritt(dt, (q) => hatDruck(q.g))) segelEreignis(l, was);
}
function segelEreignis(l: Lauf, was: Ereignis) {
  if (was === 'klemmt') { crewSagt(mooring.sprecher(), `${SEGELNAME[l.g]} klemmt: Es hat Druck. Luv an, dann geht es weiter.`); fluche('klemmt'); return; }
  if (was === 'halb') { if (l.was === 'setzen') st.up[l.g] = true; applySails(); return; }
  if (l.g !== 'head') st.sheet[l.g] = l.was === 'reffen' ? schotVorher : null;
  if (l.was !== 'reffen') { setzeSegel(l.g, l.was === 'setzen'); return; }
  applySails();
  showToast(`${SEGELNAME[l.g]}: ${reffText(l.g as 'head' | 'main', l.ziel, rolle())}`, 'ok');
}
/** nächste Stufe: voll → 1 → 2 → wieder voll */
const naechstesReff = (g: 'head' | 'main') => (arbeit.reff[g] + 1) % 3;
function reffe(g: 'head' | 'main') {
  if (!mitZeit()) return;
  takeOver();
  if (segelBesetzt(g)) return;
  // Geborgen: Das Reff lässt sich in Ruhe vorbereiten und gilt beim nächsten Setzen
  if (!st.up[g]) { arbeit.reff[g] = naechstesReff(g) as 0 | 1 | 2; showToast(`${SEGELNAME[g]} vorbereitet: ${reffText(g, arbeit.reff[g], rolle())}`, 'info'); return; }
  if (g === 'main' && hatDruck(g)) { crewSagt(mooring.sprecher(), 'Das Groß steht unter Druck und lässt sich so nicht reffen. Erst anluven, bis der Wind von der Seite oder von vorn kommt.'); fluche('klemmt'); return; }
  beginneArbeit('reffen', g, naechstesReff(g));
}
/** Mehr Krängung hoch am Wind soll es zum Start nicht sein (°, Faustregel: Ab 20 bis 25° laufen Fahrtenyachten gerefft besser) */
const REFF_AB = 25;
/** Start bei viel Wind: so weit gerefft, dass das Boot am Wind höchstens REFF_AB krängt */
function reffVorschlag() {
  if (!mitZeit()) return;
  const wind = st.windKn * KN;
  for (const n of [0, 1, 2] as const) {
    arbeit.neu({ head: n, main: n }); applySails();
    if (n === 2 || kraengungAmWind(mp, wind) <= REFF_AB) break;
  }
  if (arbeit.reff.main) showToast(`Bei ${st.windKn} kn startest du gerefft: Groß im ${arbeit.reff.main}. Reff, Vorsegel ${reffText('head', arbeit.reff.head, rolle())}. Ausreffen im Segelkasten oder mit 8 und 9.`, 'info');
}
const sailRows = { main: sailRow('main', 'Groß'), mizzen: sailRow('mizzen', 'Besan'), head: sailRow('head', 'Fock') };
const SAIL_KEYS: Record<SheetGroup, [string, string, string]> = { main: ['G', 'B', 'H'], mizzen: ['U', 'I', 'O'], head: ['F', 'V', 'J'] };
const tightBtn = sheetBtn('dicht', '', () => { sheetHold[sailSel] = -1; }, releaseSheets);
const easeBtn = sheetBtn('fieren', '', () => { sheetHold[sailSel] = 1; }, releaseSheets);
const autoBtn = el('button', { type: 'button', class: 'ghost', title: 'Die Crew trimmt die Schot nach dem Wind' }, 'auto');
autoBtn.addEventListener('click', () => { takeOver(); if (!bierpause()) st.sheet[sailSel] = null; });
const hoistBtn = el('button', { type: 'button', class: 'ghost hoist' }, 'bergen');
hoistBtn.addEventListener('click', () => toggleSail(sailSel));
const reffBtn = el('button', { type: 'button', class: 'ghost reffbtn' }, 'reffen');
reffBtn.addEventListener('click', () => { if (sailSel !== 'mizzen') reffe(sailSel); });
const sailPic = segelbild({ waehle: selectSail, schot: (g, v) => { takeOver(); if (!bierpause()) setSheet(g, v); } });
/** Schaltet um: einmal tippen – Fock bleibt auf ihrer Seite (back), noch einmal – Fock über. Nicht gedrückt halten müssen,
 *  damit die Finger für Ruder und Schoten frei sind; auch bei gewähltem Groß oder Besan zu sehen */
const backBtn = el('button', { type: 'button', class: 'ghost backbtn', 'aria-pressed': 'false' }, 'Fock back');
// schon beim Berühren: Ein „click“ bleibt auf dem Smartphone aus, wenn ein anderer Finger etwas hält
backBtn.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); takeOver(); setJibLatch(!jibLatched); });
backBtn.addEventListener('click', (e) => { if (e.detail === 0) { takeOver(); setJibLatch(!jibLatched); } });
/** Fock back belegt (Wende, Beiliegen): bleibt, bis man „Fock über“ oder C antippt */
function setJibLatch(on: boolean) {
  if (on === jibLatched || bierpause()) return;
  jibLatched = on;
  showToast(on ? 'Fock bleibt back, bis du „Fock über“ antippst' : 'Fock geht über', 'info');
}
const sailBox = el('section', { class: 'panel hs-sail', 'aria-label': 'Segel' });
sailBox.append(sailPic.root,
  el('div', { class: 'sailrows' }, sailRows.main.row, sailRows.mizzen.row, sailRows.head.row),
  el('div', { class: 'winsch' }, tightBtn, easeBtn),
  el('div', { class: 'sailacts' }, autoBtn, backBtn, reffBtn, hoistBtn));

// Leinenkasten: Decksplan, gewählte Leine, Crew. Am Desktop über dem Motor, auf dem Smartphone im Wechsel mit den Segeln
const BUCHT_TITEL = 'Bucht: um den Poller zurück zur Mittelklampe – vom Heck, bei gewählter Vorleine vom Bug, auf der Seite der gewählten Leine';
function baueLeinenkasten() {
  const knopf = (text: string, title: string, klick: () => void, cls = '') => {
    const b = el('button', { type: 'button', class: `ghost ${cls}`, title }, text) as HTMLButtonElement;
    b.addEventListener('click', klick);
    return b;
  };
  const plan = decksplan(LINE_DEFS.map((d) => d.id), (id) => waehleLeine(id === leine ? null : id));
  const zieh = (text: string, title: string, dir: number) => sheetBtn(text, title, () => { if (leine && !bierpause()) hauling = { id: leine, dir }; }, () => { hauling = null; });
  const winsch = [zieh('dicht', 'Leine dichtholen (gedrückt halten)', -1), zieh('fieren', 'Leine fieren (gedrückt halten)', 1)];
  const tat = knopf('ausbringen', LINE_BTN_TITLE, () => { if (leine) { lineAction(leine, null, slipVor); renderMooringUI(); } }, 'tat');
  // nur solange die Leine an Bord ist (dann sind „dicht“ und „fieren“ ausgeblendet, der Platz ist frei)
  const slip = knopf('auf Slip', 'Auf Slip ein/aus: Die Leine läuft an Land um Poller oder Klampe und zurück an Bord, so lässt sie sich zum Ablegen von Bord lösen. Danach blauen Ring im Bild antippen oder „ausbringen“', () => { slipVor = !slipVor; renderMooringUI(); }, 'slip');
  // Bier: etwas versteckt in der unteren Zeile. Fest gemacht ist es das Anlegebier, unterwegs der Manöverschluck
  const bier = knopf('🍺', 'Anlegebier oder Manöverschluck: Die Crew kommt ins Cockpit und stößt an. So lange nimmt sie keine Kommandos an; noch einmal tippen beendet die Pause', () => anlegebier(), 'bier');
  bier.setAttribute('aria-label', 'Anlegebier oder Manöverschluck');
  const buchtKnopf = () => knopf('Bucht', BUCHT_TITEL, () => waehleLeine(istBucht(leine) ? null : buchtZurWahl()), 'bucht');
  const bucht = [buchtKnopf(), buchtKnopf()];
  const alleLos = knopf('Alle los', 'Alle Leinen loswerfen', () => {
    takeOver();
    if (bierpause() || hotdogsFehlen()) return;
    let msg: string | null = null;
    for (const l of Object.values(mooring.lines)) if (l.att && !l.busy) msg = mooring.command(l.def.id, 'los') ?? msg;
    if (msg) crewSagt(mooring.sprecher(), msg); else showToast('Alle Leinen los!', 'info');
  }, 'alle');
  const name = el('b', { class: 'ln-name' }), kurz = el('span', { class: 'ln-kurz' }), notizZeile = el('p', { class: 'ln-notiz', 'aria-live': 'polite' });
  const leer = el('span', { class: 'ln-leer' }, ...longShort('Leine im Plan oder Klampe am Boot antippen', 'Leine antippen'));
  const crewZeile = el('div', { class: 'ln-crew' });
  const wechsel = knopf('an Land', 'Ohne Leine an Land steigen (dort kann sie Leinen annehmen) bzw. wieder an Bord kommen', () => {
    if (wer === null) return;
    takeOver();
    if (bierpause()) return;
    const msg = mooring.crewCommand(wer);
    if (msg) crewSagt(mooring.crew[wer].name, msg);
    renderMooringUI();
  });
  const infoBtn = () => { const b = knopf('ⓘ', 'Antrieb, Kräfte und wie die Crew arbeitet', () => setInfo(true), 'infobtn'); b.setAttribute('aria-label', 'Info'); return b; };
  const root = el('section', { class: 'panel hs-leinen', 'aria-label': 'Leinen und Crew' }, plan.root,
    el('div', { class: 'ln-kopf' }, el('div', { class: 'ln-titel' }, name, kurz, leer), bucht[0]), notizZeile,
    el('div', { class: 'ln-tat' }, ...winsch, slip, tat), crewZeile, el('div', { class: 'ln-mehr' }, bucht[1], alleLos, bier, infoBtn()));
  const reiter = { segel: knopf('Segel', 'Segel bedienen', () => setAnsicht('segel')), leinen: knopf('Leinen', 'Leinen und Crew bedienen', () => setAnsicht('leinen')) };
  const wahl = el('div', { class: 'hs-um' }, reiter.segel, reiter.leinen, infoBtn());
  return { root, wahl, reiter, plan, winsch, tat, slip, bier, bucht, alleLos, name, kurz, notiz: notizZeile, leer, crewZeile, crewBtns: [] as HTMLButtonElement[], wechsel };
}
const leinenUI = baueLeinenkasten();
/** nach Neustart oder Bootswechsel: andere Crew, anderes Boot */
function buildMooringUI() {
  stopAim();
  leine = null; nah = false; wer = null; notiz = null; landLage = null; landT = 0;
  leinenUI.plan.boot({ motor: !!st.boat.motor, pinne: st.steering === 'pinne', besan: hasMizzen() });
  leinenUI.crewBtns = mooring.crew.map((c, i) => {
    const b = el('button', { type: 'button', class: 'ghost person' }, el('i', { style: `background:${c.color}` }), c.name) as HTMLButtonElement;
    b.style.setProperty('--pc', c.color);
    b.addEventListener('click', () => { wer = wer === i ? null : i; renderMooringUI(); });
    return b;
  });
  leinenUI.crewZeile.replaceChildren(...leinenUI.crewBtns, leinenUI.wechsel);
  // Sind die Segel unten, geht es meist ums An- oder Ablegen
  setAnsicht(anySailUp() && !mooring.anyFast() ? 'segel' : 'leinen');
}
/** Smartphone: Segel und Leinen teilen sich einen Platz */
function setAnsicht(a: 'segel' | 'leinen') {
  helmEl.classList.toggle('zeig-leinen', a === 'leinen');
  for (const [k, b] of Object.entries(leinenUI.reiter)) { b.classList.toggle('on', k === a); setAttr(b, 'aria-pressed', String(k === a)); }
}
helmEl.append(sailBox, leinenUI.root, leinenUI.wahl, motorBox);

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
    const l = arbeit.am(g);
    // Fortschritt: Der Knopf füllt sich von links nach rechts, für eine Prozentzahl ist kein Platz
    const dran = !!l;
    row.classList.toggle('arbeit', dran); row.classList.toggle('klemmt', dran && l.klemmt);
    if (dran) row.style.setProperty('--anteil', `${(arbeit.anteil(g) * 100).toFixed(1)}%`);
    if (dran) setText(val, l.klemmt ? 'klemmt' : short ? '…' : l.was === 'reffen' && !l.ziel ? 'ausreffen' : l.was);
    else if (g !== 'mizzen' && arbeit.reff[g] && !short) setText(val, `${zustand === 'unten' ? 'geborgen' : grad} · ${arbeit.reff[g]}. Reff`);
    const cls = `sheetval z-${zustand}`;
    if (val.className !== cls) val.className = cls;
    setTitle(row, `${name}: ${zustand === 'unten' ? 'geborgen' : `${zustand === 'back' ? '' : `${grad}, `}${STATE_TEXT[zustand]}, ${st.sheet[g] === null ? 'die Crew trimmt' : 'Schot von Hand'}`}`);
    row.classList.toggle('on', g === sailSel);
    row.setAttribute('aria-pressed', String(g === sailSel));
  }
  sailPic.update(deg(scheinbarerWind(sim, environment(simTime)).winkel), lagen, sailSel);
  const isUp = st.up[sailSel], name = sailRows[sailSel].name, [kd, kf, kh] = SAIL_KEYS[sailSel];
  for (const b of [tightBtn, easeBtn, autoBtn]) b.disabled = !isUp;
  setTitle(tightBtn, `${name} dichtholen (${kd}, gedrückt halten)`);
  setTitle(easeBtn, `${name} fieren (${kf}, gedrückt halten)`);
  autoBtn.classList.toggle('on', isUp && st.sheet[sailSel] === null);
  backBtn.hidden = !st.up.head;
  setText(backBtn, jibLatched ? 'Fock über' : 'Fock back');
  backBtn.classList.toggle('latched', jibLatched);
  backBtn.setAttribute('aria-pressed', String(jibLatched));
  setTitle(backBtn, jibLatched ? 'Fockschot loswerfen: Die Fock geht auf die neue Leeseite (C antippen)' : 'Fockschot nicht loswerfen: Die Fock bleibt auf ihrer Seite. In der Wende steht sie dann back und drückt den Bug herum (C antippen oder gedrückt halten)');
  reffBtn.hidden = !mitZeit() || sailSel === 'mizzen';
  reffBtn.parentElement!.classList.toggle('mitreff', !reffBtn.hidden);
  if (!reffBtn.hidden && sailSel !== 'mizzen') { const n = naechstesReff(sailSel); setText(reffBtn, `Reff ${n}`); reffBtn.disabled = !!arbeit.imWeg(sailSel, allein(sailSel), rolle()); setTitle(reffBtn, `${name}: ${reffText(sailSel, n, rolle())} (${sailSel === 'main' ? '8' : '9'})`); }
  setText(hoistBtn, isUp ? 'bergen' : 'setzen');
  setTitle(hoistBtn, `${name} ${isUp ? 'bergen' : 'setzen'} (${kh})`);
}

/** Beschriftung in zwei Längen: die kurze für das kompakte Layout (CSS blendet um) */
function longShort(long: string, short: string) { return [el('span', { class: 'lbl-long' }, long), el('span', { class: 'lbl-short' }, short)]; }
function gearText(v: number) {
  return Math.abs(v) < 0.04 ? 'Neutral' : `${v > 0 ? 'voraus' : 'zurück'} ${drehzahl(st.boat, v)} U/min`;
}
function rudderText(v: number) { return Math.abs(v) < 0.5 ? 'mittschiffs' : `${Math.abs(Math.round(v))}° ${v > 0 ? 'Bb' : 'Stb'}`; }

// HUD
const hud = document.getElementById('hud')!;
/** kurz: Beschriftung, `name` steht ausgeschrieben im Hinweis; `gross`: nur auf großen Bildschirmen. Ruder und Maschine zeigen Rad und Gashebel selbst */
const schmal = matchMedia('(max-width: 640px)');
function metric(kurz: string, name: string, gross = false) {
  const b = el('b', {}, '–'), u = el('span', { class: 'mu' }), box = el('div', { class: gross ? 'metric nur-gross' : 'metric', title: name }, el('span', { class: 'ml', 'aria-label': name }, kurz), b, u);
  hud.append(box);
  return Object.assign((v: string, unit = '') => { b.textContent = v; u.textContent = unit; }, { box });
}
const m = {
  sog: metric('FüG', 'Fahrt über Grund'), stw: metric('FdW', 'Fahrt durchs Wasser'), hdg: metric('rwK', 'rechtweisender Kurs'), rot: metric('Dreh', 'Drehrate', true),
  depth: metric('Tiefe', 'Wassertiefe'),
};
const depthMetric = m.depth.box;

const toast = document.getElementById('toast')!;
let toastTimer = 0;
function showToast(text: string, kind: 'warn' | 'ok' | 'info' = 'info') {
  if (demo.bis !== null) return; // im Zeitraffer zum Schritt
  if (einstellen) return; // steht dann schon in der Startleiste
  toast.textContent = text;
  toast.className = 'on ' + kind;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toast.className = ''; }, 2600);
  if (blase.className === 'on' || worte.firstChild || lehrer.offen) setzeBlasen();
}

// Der Skipper flucht in einer eigenen Sprechblase unter der Meldung: Sie bleibt lange stehen, die nächste Meldung löscht sie nicht
const blase = el('div', { id: 'fluch', role: 'status' });
toast.after(blase);
let blaseTimer = 0;
function fluchWeg() { clearTimeout(blaseTimer); blase.className = ''; worte.replaceChildren(); }
// Die Crew sagt selbst, was nicht geht (Wunsch des Eigners): höchstens zwei Sprechblasen, unter der des Skippers
const worte = el('div', { id: 'crewworte', role: 'status' });
blase.after(worte);
function setzeBlasen() {
  toast.style.top = lehrer.offen ? `${lehrer.blase.offsetTop + lehrer.blase.offsetHeight + 8}px` : '';
  const oben = toast.offsetTop + (toast.classList.contains('on') ? toast.offsetHeight + 8 : 0);
  blase.style.top = `${oben}px`;
  worte.style.top = `${oben + (blase.className === 'on' ? blase.offsetHeight + 8 : 0)}px`;
}
function crewSagt(wer: string, text: string) {
  if (einstellen || (wer === MOB_NAME && mob.st.inWater && mobKind() !== 'buoy')) return;
  const wort = el('div', { class: 'sprechblase' }, el('b', { style: `--farbe:${mooring.crew.find((c) => c.name === wer)?.color ?? '#8a4b12'}` }, wer), ` „${text}“`);
  // dasselbe noch einmal: nicht doppelt zeigen, nur länger
  for (const alt of [...worte.children]) if (alt.textContent === wort.textContent) alt.remove();
  while (worte.children.length > 1) worte.firstChild!.remove();
  worte.append(wort);
  setzeBlasen();
  window.setTimeout(() => wort.remove(), dauer(text) * 1000);
}
/** Bei Mensch über Bord bleibt er ernst */
function fluche(grund: Fluchgrund, heftig = false): boolean {
  if (!eingestellt('fluchen') || einstellen || (mob.st.inWater && mobKind() !== 'buoy')) return false;
  const wort = laune.sagt(grund, performance.now() / 1000, heftig, rumpfVon(st.boat), st.boat.id === 'swede55');
  if (!wort) return false;
  skipperSagt(wort);
  return true;
}
/** Foto in der Sprechblase; erst mit ihm steht ihre Höhe fest */
function erinnerung(src: string) { const i = el('img', { src, alt: '' }); i.addEventListener('load', setzeBlasen); return i; }
function skipperSagt(wort: string, bild?: string) {
  blase.replaceChildren(el('b', {}, 'Skipper'), ` „${wort}“`, ...(bild ? [erinnerung(bild)] : []));
  blase.className = 'on';
  setzeBlasen();
  clearTimeout(blaseTimer);
  blaseTimer = window.setTimeout(() => { blase.className = ''; setzeBlasen(); }, dauer(wort) * 1000);
}
/** Bekanntes Boot in der Nähe: einmal je Fahrt, und nur wenn er gerade nichts anderes sagt */
let erkannt = false;
function halteAusschau() {
  if (erkannt || lesson || demo.on || einstellen || blase.className === 'on' || mob.st.inWater) return;
  const wort = ausruf(harbor.neighbors, sim);
  if (wort) { erkannt = true; skipperSagt(wort); }
}

/** bis zu dieser Fahrt (kn) fangen die Fender den Stoß ab; dieselbe Grenze wie bei der Meldung „Rums!“ */
const FENDER_KN = 0.6;
const KIND_NAME = { kai: 'Kaimauer', steg: 'Steg', dalbe: 'Dalben', boot: 'Nachbarboot', boje: 'Boje', grund: 'Grund' } as const;
let lastBumpT = -10;
/** Am Fels hängt kein Fender: Der Bug berührt den Granit. Bis 0,3 kn bleibt es beim Schrecken, darüber gibt es Kratzer im Gelcoat
 *  (Grenze geschätzt, halb so viel wie am Fender; Modell) */
const FELS_KN = 0.3;
function felsStoss(c: Contact, kn: number) {
  const schaden = kn > FELS_KN;
  aufzeichnung.merke(simTime, 'stoss', `Fels ${fmt(kn)} kn`, c, schaden);
  if (schaden) { blessuren++; fluche(kn > 1 ? 'macke' : 'kratzer', kn > 1); }
  zuschauer.reagiere(!schaden ? 'fender' : kn > 1.5 ? 'krach' : 'rums');
  showToast(schaden ? `Rums! Bug mit ${fmt(kn)} kn am Fels – Kratzer im Gelcoat` : `Bug berührt den Fels (${fmt(kn)} kn)`, schaden ? 'warn' : 'info');
}
function handleContacts(cs: Contact[]) {
  const g = cs.filter((c) => c.kind === 'grund');
  const nowAground = (lastForces?.ground ?? 0) > 0;
  if (nowAground && !aground) {
    groundings++;
    aufzeichnung.merke(simTime, 'grund', 'aufgelaufen', sim, true);
    sound.scrape();
    const d = mitTiefen() ? Math.min(tiefeHier(sim.x, sim.y), 99) : 0;
    const v = g.length ? Math.max(...g.map((c) => c.speed)) / KN : 0;
    showToast(`Aufgelaufen${v > 0.3 ? ` mit ${fmt(v)} kn` : ''}! Wassertiefe ${fmt(d)} m, Tiefgang ${fmt(st.boat.hull.draft)} m`, 'warn');
    fluche('grund', v > 1.5);
    if (v > FENDER_KN) blessuren++;
    zuschauer.reagiere('grund');
  }
  aground = nowAground;
  cs = cs.filter((c) => c.kind !== 'grund');
  if (!cs.length) return;
  const worst = cs.reduce((a, b) => (b.speed > a.speed ? b : a));
  if (worst.speed < 0.12 || simTime - lastBumpT < 1.2) return;
  lastBumpT = simTime;
  bumps++;
  sound.krach(worst.kind, worst.speed / KN);
  maxBump = Math.max(maxBump, worst.speed);
  const kn = worst.speed / KN;
  if (worst.fels || harbor.felsstellen?.some((f) => Math.hypot(worst.x - f.x, worst.y - f.y) < f.r)) { felsStoss(worst, kn); return; }
  if (worst.kind === 'boot') nachbarStoss = Math.max(nachbarStoss, kn);
  aufzeichnung.merke(simTime, 'stoss', `${KIND_NAME[worst.kind]} ${fmt(kn)} kn`, worst, kn > 0.6 || (worst.kind === 'boot' && kn > 0.3));
  // Schwell drückt das Boot in die Fender: wie in der Nachbesprechung nicht dem Skipper anrechnen
  const schaden = kn > FENDER_KN && !lesson?.setup.traffic?.welle;
  if (schaden) blessuren++;
  zuschauer.reagiere(!schaden ? 'fender' : worst.kind === 'boot' ? 'nachbar' : kn > 1.5 ? 'krach' : 'rums');
  // hinten getroffen: Lage der Berührung in Fahrtrichtung, hinteres Viertel
  const laengs = (worst.x - sim.x) * Math.cos(sim.psi) + (worst.y - sim.y) * Math.sin(sim.psi);
  const flucht = (kn > 0.6 || (worst.kind === 'boot' && kn > 0.3)) && !lesson?.setup.traffic?.welle;
  if (kn > 0.6 || worst.kind === 'boot') showToast(`Rums! ${KIND_NAME[worst.kind]} mit ${fmt(kn)} kn berührt`, 'warn');
  else showToast(`Fender an ${KIND_NAME[worst.kind]} (${fmt(kn)} kn)`, 'info');
  // manchmal denkt er gleich ans Winterlager; schweigt er dazu (Pause), flucht er über das Hindernis
  if (flucht && worst.kind !== 'grund' && !(Math.random() < 0.4 && fluche(kn > 1.5 ? 'macke' : 'kratzer', kn > 1.5))) fluche(worst.kind !== 'boot' && laengs < -0.25 * mp.loa ? 'heck' : worst.kind, kn > 1.5);
}

function checkTask(dt: number) {
  if (finished) return;
  const t = harbor.tasks[st.task];
  if (st.task === 'mob' ? !drill.geborgen : !t.done(sim)) { doneTimer = 0; return; }
  if (st.task === 'ankerauf' && (mooring.lines.anker.att || mooring.lines.anker.busy)) { doneTimer = 0; return; }
  if (st.task === 'ablegen') {
    if (mooring.anyFast()) { doneTimer = 0; return; }
    if (!mooring.allAboard()) {
      if (!crewWarned) { crewWarned = true; showToast('Crew noch an Land! Zurück und an Bord holen', 'warn'); fluche('crew'); }
      doneTimer = 0; return;
    }
  }
  if (!linesDone(mooring, t).ok) { doneTimer = 0; return; }
  // Anker: genug Kette, belegt, eingefahren und er hält
  if (st.task === 'ankern') { const l = mooring.lines.anker; if (l.running || !l.att || l.att.length < mindestKette(harbor, mooring.depth) || mooring.dragging || Math.abs(sim.throttle) > 0.04) { doneTimer = 0; return; } }
  // Bug am Fels: Heckanker belegt und hält, der Bug liegt frei vor dem Fels, alle wieder an Bord
  if (st.task === 'fels') { const l = mooring.lines.heckanker; if (l.running || !l.att || mooring.dragging || !mooring.allAboard() || Math.abs(sim.throttle) > 0.04) { doneTimer = 0; return; } const b = bugAmFels(); if (b < 0.2 || b > 1.6) { doneTimer = 0; return; } }
  const sog = Math.hypot(sim.u, sim.v);
  // am Anker schwojt das Boot immer ein wenig (Faustregel: bis 0,6 kn und 4°/s gelten als liegend)
  const ruhig = st.task === 'ankern' ? [0.3, rad(4)] : [0.12, rad(1.5)];
  if (t.stop && (sog > ruhig[0] || Math.abs(sim.r) > ruhig[1])) { doneTimer = 0; return; }
  doneTimer += dt;
  if (doneTimer < (t.stop ? 2.5 : 0)) return;
  finished = true;
  if (mode === 'aufgabe' && !demo.on) zaehle('aufgabe-geschafft', st.task, true);
  const zone = st.task === 'ablegen' ? null : harbor.tasks[st.task].zone ?? null;
  bewertung = bewerte(aufzeichnung, {
    ...(st.task === 'mob' ? { boje: { ueberfahren: drill.ueberfahren, schraube: drill.schraube, ring: drill.ring } } : {}),
    ...(st.task === 'fels' ? { fels: { bug: bugAmFels(), anker: heckankerAbstand() } } : {}),
    aufgabe: st.task, beruehrungen: bumps, haerteste: maxBump / KN, nachbar: nachbarStoss > 0.3, aufgelaufen: groundings, zone,
    schraube: care.fouls, gerissen: aufzeichnung.marken.filter((m) => m.art === 'leine' && m.schlimm).length, nasseLeine: care.wetGear,
  });
  ergebnis = `in ${fmtTime(simTime)}.`;
  zuschauer.reagiere(beobachter.ende(simTime, blessuren, stage.nacht));
  aufzeichnung.merke(simTime, 'ziel', st.task === 'ablegen' ? 'Hafen verlassen' : st.task === 'mob' ? 'geborgen' : st.task === 'ankerauf' ? 'unterwegs' : 'fest', sim);
  renderAufgabe();
  sound.chime();
  if (st.task !== 'mob') showToast(st.task === 'ablegen' ? 'Hafen verlassen ✓' : st.task === 'ankerauf' ? 'Anker auf und klar von den anderen ✓' : 'Fest ✓ – Zeit für das Anlegebier 🍺', 'ok');
  fluche('geschafft');
  if (!['ablegen', 'ankerauf', 'mob', 'frei'].includes(st.task)) { setzeBier(true); }
}
/** Abstand (m) vom Bug zum Fels */
function bugAmFels() { return mooring.nearestLand(...mooring.toWorld(st.boat.hull.loa / 2, 0)).d; }
/** so viele Bootslängen vor dem Fels fiel der Heckanker */
function heckankerAbstand() { const a = mooring.lines.heckanker.anchor; return a ? mooring.nearestLand(a.x, a.y).d / st.boat.hull.loa : 0; }
function fmtTime(s: number) { return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }

// ── Leinen im Wasser und Schraube ─────────────────────────────────────
/** Leine in der Schraube: Motor steht, bis die Schraube klariert ist */
let engineDead = false;
/** fürs Debriefing: eingekuppelt mit Leine im Wasser (Sekunden), Leinen in der Schraube */
const care = { wetGear: 0, fouls: 0, warnT: 0 };
/** Wassertiefe am Bug: Tiefenkarte, sonst die Annahme der Lektion bzw. 4 m im Übungshafen (Modell) */
function waterDepth() {
  if (harbor.depth) { const [bx, by] = mooring.toWorld(st.boat.hull.loa / 2, 0); return Math.max(0.5, tiefeHier(bx, by)); }
  if (harbor.felsen?.length) { const [bx, by] = mooring.toWorld(st.boat.hull.loa / 2, 0); return Math.max(0.5, Math.min(lesson?.setup.depth ?? 4, tiefeHier(bx, by))); }
  return lesson?.setup.depth ?? 4;
}
function updateLineSafety(dt: number) {
  const turning = !engineDead && Math.abs(sim.throttle) > 0.08;
  const wet = mooring.wetCount();
  if (wet > nassVor) zuschauer.reagiere('nass');
  nassVor = wet;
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
    fluche('schraube', true);
    renderFoul();
  }
}
const foulBtn = el('button', { type: 'button', class: 'primary foulbtn', title: 'Die Leine wird von der Schraube geschnitten (Taucher). Danach läuft der Motor wieder.' }, '🤿 Schraube klarieren');
foulBtn.hidden = true;
document.getElementById('app')!.append(foulBtn);
// ── Bier und Scherze ──────────────────────────────────────────────────
mooringView.beimProst = () => {
  sound.anstossen(); laune.verstumme(); fluche('prost');
  if (mooring.crew.length) window.setTimeout(() => { if (mooringView.cheers) crewSagt(mooring.sprecher(), antwort(harbor.id)); }, 1600);
};
/** Der Knopf 🍺 ist gedrückt: Die Crew nimmt keine Kommandos an. Das Bier nach einer Aufgabe oder zu den Hot Dogs hält niemanden auf */
let bierVonHand = false;
let verweigertUm = -1e9;
/** s nach dem Anstoßen: So lange dauert ein Manöverschluck, danach geht es von selbst weiter */
const SCHLUCK = 20;
const festeLeinen = () => Object.values(mooring.lines).filter((l) => l.att && !l.running && !l.busy).length;
function setzeBier(an: boolean, vonHand = false) { mooringView.cheers = an; mooring.gather = an; bierVonHand = an && vonHand; renderMooringUI(); }
/** Vor jedem Kommando an die Crew fragen. true: Sie trinkt und sagt, warum nichts passiert */
function bierpause(): boolean {
  if (!mooringView.cheers || demo.on || !mooring.crew.length) return false;
  if (!bierVonHand) { setzeBier(false); return false; }
  // Wer eine Taste hält, fragt in jedem Bild; geantwortet wird alle paar Sekunden
  const jetzt = performance.now() / 1000;
  if (jetzt - verweigertUm > 2.5) {
    crewSagt(mooring.sprecher(), sprueche.weigert.zieh());
    showToast('Bierpause: 🍺 noch einmal antippen, dann packt die Crew wieder an', 'info');
    verweigertUm = jetzt;
  }
  return true;
}
const scherze = new Scherze(params.get('scherz'));
const buehne = (): Buehne => ({
  mooring, x: sim.x, y: sim.y, loa: st.boat.hull.loa, fahrt: Math.hypot(sim.u, sim.v), festeLeinen: festeLeinen(), bier: mooringView.cheers, crewSagt, skipperSagt,
  vx: sim.u * Math.cos(sim.psi) - sim.v * Math.sin(sim.psi), ankert: !!mooring.lines.anker.att && !mooring.lines.anker.running, windKn: st.windKn, windNach: rad(90 - st.windFromDeg) + Math.PI, nacht: stage.nacht, szene: stage.scene,
  schiff: { name: eigenerName(st.boat)[0], typ: st.boat.name, hafen: eigenerName(st.boat)[1], laenge: st.boat.hull.loa, tonnen: st.boat.hull.displacement / 1000, motor: !!st.boat.motor },
  schau: (x, y, dauer, hoch, abstand) => schwenke(dauer, [x, y], hoch, abstand),
  nahe: (dauer) => schwenke(dauer, 'boot'),
  psi: sim.psi, windAus: st.windFromDeg, wasser: boatGroup.position.y, breite: st.boat.hull.beam,
  land: landZ, uferplatz, crew: (text) => { if (mooring.crew.length) crewSagt(mooring.sprecher(), text); else skipperSagt(text); },
  traegt: (speise) => { mooringView.speise = speise; },
  hotdogs: () => { if (mooringView.speise.plop) sound.plop(mooring.crew.length); setzeBier(true, bierVonHand); mooringView.hotdogs = true; schwenke(SCHWENK); },
});
/** Leinen los, während jemand für alle Hot Dogs holt? */
const hotdogsFehlen = () => st.task === 'frei' && scherze.haeltFest(buehne);
/** Kameraschwenk auf Crew und Hot Dogs: verbleibende s */
let schwenk = 0, schwenkNeu = false;
/** Wohin: ein Ort an Land, über das eigene Boot hinweg gesehen; null: ins Cockpit */
let schwenkZiel: [number, number] | 'boot' | null = null, schwenkHoch = 5, schwenkNah = 0;
const SCHWENK = 6;
/** freier Platz an Land oder Steg, von dem aus jemand herüberschaut */
function uferplatz(von: number, bis: number): [number, number] | null {
  for (let r = von; r <= bis; r += 2) for (let i = 0; i < 24; i++) {
    const w = sim.psi + (i / 12) * Math.PI, x = sim.x + r * Math.cos(w), y = sim.y + r * Math.sin(w);
    if ([[0, 0], [2.6, 0], [-2.6, 0], [0, 2.6], [0, -2.6]].every(([a, b]) => harbor.areas.some((q) => pointIn(q.pts, x + a, y + b)) && !harbor.buildings.some((q) => q.pts && pointIn(q.pts, x + a, y + b)))) return [x, y];
  }
  return null;
}
function schwenke(dauer: number, ziel: typeof schwenkZiel = null, hoch = 5, abstand = 0) { schwenkNah = abstand; schwenkHoch = hoch; schwenk = dauer; schwenkNeu = true; schwenkZiel = ziel; }
stage.controls.addEventListener('start', () => { schwenk = 0; });
function bierUndScherze(dt: number) {
  if (mob.st.inWater && mooringView.cheers) setzeBier(false);
  if (bierVonHand && mooringView.seitProst > SCHLUCK && festeLeinen() < 2) { setzeBier(false); crewSagt(mooring.sprecher(), sprueche.weiter.zieh()); }
  if ((eingestellt('scherze') || params.get('scherz')) && !lesson && !demo.on && !einstellen && st.task === 'frei') scherze.schritt(buehne, sim.x, sim.y, dt);
}
/** Bier von Hand (sonst nach geschaffter Aufgabe und zu den Hot Dogs): alle ins Cockpit, anstoßen; noch einmal tippen beendet es */
function anlegebier() {
  const an = !mooringView.cheers, unterwegs = festeLeinen() < 2;
  if (an && hotdogsFehlen()) return;
  if (an && !unterwegs && !lesson && !demo.on && st.task === 'frei' && mooring.crew.length && scherze.holt(harbor.id ?? '', harbor.nation ?? '', () => { if (!mooringView.cheers) setzeBier(true, true); })) return;
  setzeBier(an, true);
  if (an) showToast(`${unterwegs ? 'Manöverschluck' : 'Anlegebier'} 🍺 – die Crew kommt ins Cockpit`, 'ok');
}
function klariereSchraube() { mooring.clearFoul(); engineDead = false; renderFoul(); showToast('Schraube klar – der Motor läuft wieder', 'ok'); }
foulBtn.addEventListener('click', klariereSchraube);
function renderFoul() { foulBtn.hidden = !engineDead; }

/** Rundet auf Stellen und macht aus −0 eine 0 */
const ohneMinus = (v: number, stellen: number) => Math.round(v * 10 ** stellen) / 10 ** stellen || 0;
function renderHud() {
  updateDemoLine();
  updateLessonLine();
  const cp = Math.cos(sim.psi), sp = Math.sin(sim.psi);
  const env = environment(simTime);
  const cu = env.current[0] * cp + env.current[1] * sp;
  m.sog(fmt(Math.hypot(sim.u, sim.v) / KN), 'kn');
  m.stw(fmt(ohneMinus((sim.u - cu) / KN, 1)), 'kn');
  m.hdg(String(Math.round(((90 - deg(sim.psi)) % 360 + 360) % 360) % 360).padStart(3, '0'), '°');
  m.rot(fmt(ohneMinus(deg(sim.r) * 60, 0), 0), '°/min');
  // Echolot: Wassertiefe am Kiel; gelb unter 0,5 m Wasser unterm Kiel, rot bei Grundberührung
  if (harbor.depth) {
    const d = tiefeHier(sim.x, sim.y);
    const under = d - st.boat.hull.draft;
    m.depth(fmt(d), schmal.matches ? 'm' : under < 0.05 ? 'm · auf Grund' : `m · ${fmt(under)} unterm Kiel`);
    depthMetric.classList.toggle('warn', under < 0.5);
    depthMetric.classList.toggle('alarm', under < 0.05);
  } else m.depth('tief', '');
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
  drawWindGauge(env);
  renderSheets();
  renderMooringUI();
}

function drawWindGauge(env: Environment) {
  const klein = gaugeKlein(), size = klein ? 66 : 104, dpr = Math.min(2, devicePixelRatio || 1);
  if (gaugeCanvas.width !== size * dpr) { gaugeCanvas.width = gaugeCanvas.height = size * dpr; gaugeCanvas.style.width = gaugeCanvas.style.height = size + 'px'; }
  const c = gaugeCanvas.getContext('2d')!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, size, size);
  // klein: dieselbe Zeichnung, nur ohne Beschriftung der Seiten und mit kräftigerem Ring
  const k = klein ? 0.72 : 1, R = (size / 2 - (klein ? 5 : 10)) / k;
  c.translate(size / 2, size / 2);
  c.scale(k, k);
  // Bezugsrichtungen bootsfest: rel = 0 voraus, > 0 nach Backbord (links)
  const at = (rel: number, r: number): [number, number] => [-Math.sin(rel) * r, -Math.cos(rel) * r];
  c.strokeStyle = 'rgba(140,190,240,0.35)'; c.lineWidth = 1;
  c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.stroke();
  for (let k = 0; k < 12; k++) { const [x0, y0] = at((k * Math.PI) / 6, R - 3), [x1, y1] = at((k * Math.PI) / 6, R); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  // Bb rot / Stb grün an der Seite
  if (klein) {
    c.lineWidth = 3;
    c.strokeStyle = '#ff6b6b'; c.beginPath(); c.arc(0, 0, R, Math.PI - 0.45, Math.PI + 0.45); c.stroke();
    c.strokeStyle = '#3dff8b'; c.beginPath(); c.arc(0, 0, R, -0.45, 0.45); c.stroke();
  }
  c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (!klein) { c.fillStyle = '#ff6b6b'; c.fillText('Bb', -R + 10, 0); c.fillStyle = '#3dff8b'; c.fillText('Stb', R - 11, 0); }
  const [nx, ny] = at(Math.PI / 2 - sim.psi, klein ? R - 5 : R + 1);
  c.fillStyle = '#8fa8c0'; c.font = `bold ${klein ? 12 : 10}px sans-serif`; c.fillText('N', nx, ny);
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
  gaugeText.replaceChildren(
    el('b', {}, kn < 0.5 ? 'kein Wind' : `${fmt(kn)} kn`),
    ...(shelter < 0.9 ? [el('span', { class: 'wg-lee' }, `abgedeckt: ${Math.round(shelter * 100)} %`)] : []),
  );
}

// ── Enno zeigt, wo man tippt (Schalter „enno“) ─────────────────────────
let gezeigt: Element[] = [];
function griffKnoepfe(g: Griff): (Element | null)[] {
  if (g === 'neutral') return [neutralBtn];
  if (g === 'ring') return [mobBtn];
  if (g === 'lampe') return [lampBtn];
  if (g === 'fockback') return [backBtn, leinenUI.reiter.segel];
  if (g === 'crew') return [...(wer === null ? leinenUI.crewBtns : [leinenUI.wechsel]), leinenUI.reiter.leinen];
  // erst die Leine im Decksplan, dann ihr Knopf; die Bucht wählt man über einen eigenen
  const erst = g.leine.startsWith('bucht') ? leinenUI.bucht : [leinenUI.plan.root.querySelector(`[data-leine="${g.leine}"]`)];
  return [...(leine !== g.leine ? erst : [g.was === 'tat' ? leinenUI.tat : leinenUI.winsch[g.was === 'dicht' ? 0 : 1]]), leinenUI.reiter.leinen];
}
function zeigeGriff() {
  const g = lesson && !demo.on && !ls.exam && !ls.done && !ls.fail && !einstellen && !lehrer.wartet ? griffJetzt(lesson.id, ls.step, lessonApi()) : null;
  // der Reiter leuchtet nur, solange die andere Tafel offen ist
  const neu = (g ? griffKnoepfe(g) : []).filter((e): e is Element => !!e && !(Object.values(leinenUI.reiter).includes(e as HTMLButtonElement) && e.classList.contains('on')));
  if (neu.length === gezeigt.length && neu.every((e, i) => e === gezeigt[i])) return;
  for (const e of gezeigt) if (!neu.includes(e)) e.removeAttribute('data-zeig');
  for (const e of neu) e.setAttribute('data-zeig', '');
  gezeigt = neu;
}

// ── Schleife ──────────────────────────────────────────────────────────
let acc = 0;
let hudT = 0;
/** Testhaken für Skripte: Regler je Rechenschritt (DT) und Zeitraffer – im normalen Betrieb leer */
const testHook = { ctl: null as null | ((dt: number) => void), warp: 1 };
// erstes Bild steht: Ladeanzeige weg
let ersterRahmen = true;
stage.onFrame.push(() => { if (ersterRahmen) { ersterRahmen = false; geladen(); } plan.zeichne(st.boat, sim); });
/** die Welt um sdt Sekunden weiterrechnen; im Bild einmal, im Zeitraffer zu einem Schritt viele Male */
function simuliere(sdt: number) {
  acc += sdt;
  const contacts: Contact[] = [];
  while (acc >= DT) {
    if (demo.on && lesson && !ls.done && !ls.fail) {
      const o = PILOTS[lesson.id](lessonApi(), ls.step, demo.mem, DT);
      input.throttle = o.throttle; input.rudder = o.rudder; input.bow = o.bow ?? 0;
      if (o.ring) throwRing();
      if (o.lampe) { if (!lampe.an) setLampe(true); lampe.zeige(new THREE.Vector3(o.lampe[0], 1, -o.lampe[1])); if (demo.bis !== null) lampe.licht.target.position.set(o.lampe[0], 1, -o.lampe[1]); /* im Zeitraffer folgt das Licht sofort, nicht erst im nächsten Bild */ }
    }
    if (testHook.ctl && lesson && !ls.done && !ls.fail) testHook.ctl(DT);
    // Leine in der Schraube: Der Motor steht, bis sie klariert ist
    if (engineDead) input.throttle = 0;
    if (mp.sails) { sim.sheets = { ...st.sheet }; sim.jibHold = backHeld; }
    if (pendler && traffic) {
      const neu = pendler.update(DT, traffic, { x: sim.x, y: sim.y, vy: sim.u * Math.sin(sim.psi) + sim.v * Math.cos(sim.psi), loa: st.boat.hull.loa });
      if (neu) setupTraffic(neu);
    }
    if (traffic && (!pendler || pendler.faehrt)) { traffic.update(DT); traffic.observe(sim.x, sim.y, sim.psi); }
    verkehr?.update(DT, meinBoot(), warnsignal);
    lastForces = step(mp, sim, input, environment(simTime), obstacles(), DT, contacts, mooring.attachments());
    checkGybe();
    segelSchritt(DT);
    simTime += DT;
    acc -= DT;
  }
  if (demo.on && lesson && (ls.done || ls.fail)) { input.throttle = 0; input.rudder = 0; input.bow = 0; }
  if (hauling) mooring.haul(hauling.id, hauling.dir, sdt);
  {
    // treibende Leinen wandern mit dem Strom und ein wenig mit dem Wind (Faustregel: ≈ 3 % der Windgeschwindigkeit)
    const env = environment(simTime);
    mooring.drift = [env.current[0] - 0.03 * env.windSpeed * Math.cos(env.windFrom), env.current[1] - 0.03 * env.windSpeed * Math.sin(env.windFrom)];
    mooring.depth = waterDepth();
    mooring.tiefeAn = (x, y) => (harbor.depth ? Math.max(0.5, tiefeHier(x, y)) : harbor.felsen?.length ? Math.max(0.5, Math.min(4, tiefeHier(x, y))) : waterDepth());
  }
  updateSchleuse(sdt);
  mooring.update(sdt);
  updateLineSafety(sdt);
  bierUndScherze(sdt);
  {
    const ziel = zuschauerZiel, a = ziel && !demo.on && !finished ? beobachter.sieh({ t: simTime, dt: sdt, abstand: Math.hypot(sim.x - ziel.x, sim.y - ziel.y), fahrt: Math.hypot(sim.u, sim.v) / KN, psi: sim.psi, rueck: sim.u < 0, fest: mooring.anyFast(), segel: !!mp.sails && input.throttle === 0 }) : null;
    if (a) zuschauer.reagiere(a);
    vergeblich = mooring.crew.some((c) => /zu viel Fahrt|reicht nicht|zu schnell/.test(c.status)) ? vergeblich + sdt : Math.min(0, vergeblich + sdt);
    if (vergeblich > 4) { vergeblich = -25; zuschauer.reagiere('leine'); }
  }
  // frei gefahren und ohne Rums festgemacht: einmal vorsichtig loben
  if (st.task === 'frei' && !lesson && !schleuse && liegtT >= 0) {
    const f = (x: 'vor' | 'achter') => mooring.isFast(`${x}-bb`) || mooring.isFast(`${x}-stb`);
    liegtT = f('vor') && f('achter') && Math.hypot(sim.u, sim.v) < 0.12 ? liegtT + sdt : 0;
    if (liegtT > 3) { liegtT = -1; if (maxBump < 0.8 * KN) zuschauer.reagiere('lob'); }
  }
  // In der Vorführung fährt der Autopilot, da klagt niemand
  const klagen = mooring.drainKlagen(), gesagt = new Set(demo.on ? [] : klagen.map((k) => k.zu));
  if (!demo.on) for (const k of klagen) crewSagt(k.wer, k.text);
  for (const e of mooring.drain()) {
    aufzeichnung.merke(simTime, e.includes('in der Schraube') ? 'schraube' : 'leine', e.replace(/ ✓.*| – .*|!.*/, ''), sim, /gerissen|in der Schraube/.test(e));
    if (e.includes('gerissen')) { blessuren++; zuschauer.reagiere('gerissen'); }
    else if (e.includes('in der Schraube')) { blessuren++; zuschauer.reagiere('schraube'); }
    else if (/zu weit|kein Festpunkt|verloren|ausgerauscht/.test(e)) zuschauer.reagiere('leine');
    if (e.includes('gerissen')) sound.bang(); else if (e.includes('✓')) sound.creak();
    if (!gesagt.has(e)) showToast(e, e.includes('gerissen') || e.includes('zu weit') ? 'warn' : e.includes('✓') ? 'ok' : 'info');
    if (e.includes('gerissen')) fluche('gerissen', true); else if (/zu weit|verloren|ausgerauscht/.test(e)) fluche('leine');
  }
  aufzeichnung.nimm(simTime, sim);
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
stage.onFrame.push((t, dt) => {
  applyKeys(dt);
  zeigeGriff();
  updateRaffer(dt);
  if (!st.paused) {
    // Zeitraffer nur in der Vorführung
    // der Segellehrer nennt noch die Aufgabe: Erst loslegen, dann läuft die Zeit
    const sdt = (demo.on && demo.halted) || lehrer.wartet ? 0 : Math.min(dt, 0.1) * (demo.on ? demo.speed : testHook.warp * (raffer ? RAFFER : 1));
    if (demo.bis !== null) raffe(); else simuliere(sdt);
  }
  {
    const gear = Math.abs(input.throttle) < 0.02 ? 0 : Math.sign(input.throttle);
    if (gear !== lastGear && !st.paused) sound.clunk();
    lastGear = gear;
    const env = environment(simTime);
    const sf = lastForces?.sail;
    sound.update({
      boot: st.boat,
      throttle: input.throttle, engineOn: !!st.boat.motor || !mp.sails || input.throttle !== 0,
      speed: Math.hypot(sim.u, sim.v), aws: scheinbarerWind(sim, env).speed,
      flog: sf ? Math.max(0, (Math.max(sf.main?.luff ?? 0, sf.head?.luff ?? 0, sf.mizzen?.luff ?? 0) - 0.2) / 0.6) : 0,
      bow: st.boat.hull.bowThruster ? input.bow : 0, paused: st.paused,
      // voller Andruck, wenn die Kante den Rumpf mit einem Zwanzigstel seines Gewichts drückt (geschätzt)
      schaben: lastForces?.schleif ? { kn: lastForces.schleif.fahrt / KN, druck: Math.min(1, lastForces.schleif.druck / (0.5 * mp.mass)), woran: lastForces.schleif.kind } : null,
    });
  }
  harborView.bewege(t, { kn: st.windKn, from: rad(90 - st.windFromDeg) }, ruhig(), wellenJetzt());
  harborView.kuehe?.bewege(t, sim.x, sim.y, ruhig());
  // Bewegung reduzieren: Das Bild bleibt ruhig, das Fahrmodell rechnet die Wellen trotzdem
  stage.water.setSchwell(ruhig() ? [] : verkehr ? verkehr.schwell() : (traffic?.wellen() ?? []).map(schwellWerte));
  stage.water.setSeegang(see && !ruhig() ? seeWerte(see, simTime) : null);
  // Wohin der Wind weht, in der Weltebene (x, z = −y): Wolken ziehen und Wellen laufen damit.
  // Modell: Wellenhöhe im Hafenbecken als Faustregel aus dem Wind (kurzer Anlauf, kaum Seegang), nicht gemessen.
  const wf = rad(90 - st.windFromDeg), ms = st.windKn * 0.5144;
  stage.wind.set(-Math.cos(wf) * ms, Math.sin(wf) * ms);
  // Kräuseln treibt mit dem Strom am Ort des Boots
  if (!st.paused) { const [cx, cy] = environment(simTime).current; stage.water.uniforms.uFlow.value.x -= cx * dt; stage.water.uniforms.uFlow.value.y += cy * dt; }
  stage.water.uniforms.uWind.value.set(-Math.cos(wf), Math.sin(wf));
  stage.water.uniforms.uWave.value = stage.qualitaet === 'einfach' ? 0.04 : ruhig() ? 0.01 : Math.min(0.09, 0.012 + st.windKn * 0.0025);
  placeBoat(boatGroup, sim.x, sim.y, sim.psi);
  halteAusschau();
  if (verkehr) { verkehrsbild!.bewege(verkehr, wf, st.windKn, simTime, stage.nacht ? 0.16 : stage.zeit === 'abend' ? 0.6 : 1); russPruefen(); }
  if (traffic && trafficGroup) placeBoat(trafficGroup, traffic.x, traffic.y, traffic.psi);
  for (const q of stau) q.s.boote.forEach((b, i) => placeBoat(q.bilder[i], b.x, b.y, b.psi));
  kammer?.a.boote.forEach((b, i) => { if (b.los) placeBoat(kammer!.bilder[i], b.x, b.y, b.psi); });
  kielwasser.setHell(stage.nacht ? 0.16 : stage.zeit === 'abend' ? 0.6 : 1);
  kielwasser.bewege([
    { key: boatGroup, x: sim.x, y: sim.y, psi: sim.psi, L: st.boat.hull.loa, B: st.boat.hull.beam },
    ...(traffic && trafficGroup ? [{ key: trafficGroup, x: traffic.x, y: traffic.y, psi: traffic.psi, L: traffic.boat.hull.loa, B: traffic.boat.hull.beam }] : []),
    ...stau.flatMap((q) => q.s.boote.map((b, i) => ({ key: q.bilder[i], x: b.x, y: b.y, psi: b.psi, L: b.boot.hull.loa, B: b.boot.hull.beam }))),
    ...(kammer?.a.boote.flatMap((b, i) => (b.los && !b.fort ? [{ key: kammer!.bilder[i], x: b.x, y: b.y, psi: b.psi, L: b.boot.hull.loa, B: b.boot.hull.beam }] : [])) ?? []),
  ], simTime);
  updateSailView(t);
  if (stage.nacht) {
    const maschine = !!st.boat.motor || !mp.sails || input.throttle !== 0;
    nachtlichter.bewege(simTime, stage.camera, stage.renderer.getPixelRatio(), [
      { boot: st.boat, group: boatGroup, maschine },
      ...(traffic && trafficGroup ? [{ boot: traffic.boat, group: trafficGroup, maschine: true }] : []),
      ...(verkehrsbild?.fahrzeuge ?? []),
      ...stau.flatMap((q) => q.s.boote.map((b, i) => ({ boot: b.boot, group: q.bilder[i], maschine: true }))),
      ...(kammer?.a.boote.flatMap((b, i) => (b.los && !b.fort ? [{ boot: b.boot, group: kammer!.bilder[i], maschine: true }] : [])) ?? []),
    ]);
    lampe.bewege(dt, stage.camera, harborView.group, boatGroup, st.boat.hull.loa * 0.3, st.boat.hull.freeboard + 1.4);
  }
  // leichte Krängung durch Querwind und Drehung (nur Optik)
  // unter Segeln: gerechnete Krängung (sim.heel > 0 = nach Bb, Drehung um die Längsachse des Boots)
  const heel = mp.sails ? -(sim.heel ?? 0)
    : lastForces ? Math.max(-0.12, Math.min(0.12, -lastForces.windY / (st.boat.hull.displacement * 9.81) * 2.5)) : 0;
  boatGroup.rotation.order = 'YXZ';
  // Wiegen im kleinen Hafenseegang nur fürs Auge, unter 1°; dazu kommen die Wellen vorbeifahrender Schiffe aus dem Fahrmodell
  const wiegt = ruhig() ? 0 : 1;
  boatGroup.rotation.x = heel + haengt + wiegt * rad(0.5) * (Math.sin(t * 1.05) + 0.5 * Math.sin(t * 1.63 + 1));
  boatGroup.rotation.z = wiegt * rad(0.2) * Math.sin(t * 0.87 + 2);
  boatGroup.position.y = wiegt * 0.03 * Math.sin(t * 1.3);
  const wellen = wiegt ? wellenJetzt() : undefined;
  if (wellen) {
    const w = rumpfWelle(wellen, sim, mp.lwl, mp.beam, 0);
    boatGroup.rotation.x += w.quer; boatGroup.rotation.z += w.laengs; boatGroup.position.y += w.h;
  }
  if (lastForces) {
    const f = lastForces;
    setArrow(arrows.thrust, mp.propX, -0.3, f.thrust, 0);
    setArrow(arrows.walk, mp.propX, -0.2, 0, f.walk);
    setArrow(arrows.rudder, mp.rudderX, 0.2, 0, f.rudderY);
    setArrow(arrows.wind, mp.windX, st.boat.hull.freeboard + 1.5, 0, f.windY);
    setArrow(arrows.bow, mp.bowX, -0.2, 0, f.bow);
  }
  mooringView.update(mooring, st.boat, sim, landZ, stage.qualitaet !== 'einfach');
  {
    // Carla steht vor dem Sturz im Cockpit an der Seite, nach der sie fällt
    const L = st.boat.hull.loa, bx = -0.22 * L, side = lesson?.setup.mob?.side ?? 1;
    mobView.update(mob.st, !!mobKind(), mobKind() ?? 'person', boatGroup, { x: bx, y: side * Math.max(0.2, mooring.halfBeamAt(bx) - 0.35), z: deckHeight(st.boat, L / 2 - bx) }, t);
  }
  helm3d?.update(sim.rudder);
  harborView.animate(t);
  updateCamera(dt);
  // Sichtkegel: Häuser und Bäume vor dem Boot lösen sich auf (nur das Bild)
  SICHT.uSichtAn.value = (window as unknown as { __hafen?: { sichtAus?: boolean } }).__hafen?.sichtAus ? 0 : 1;
  SICHT.uSichtKamera.value.copy(stage.camera.position);
  harborView.setKamera(stage.camera);
  SICHT.uSichtZiel.value.set(sim.x, st.boat.hull.freeboard + 0.8, -sim.y);
  SICHT.uSichtRadius.value = 0.55 * st.boat.hull.loa + 2;
  updateSelRing();
  updateLineArrows();
  updateMobTag();
  if (zuschauer) {
    zuschauer.tiefer = festTiefer;
    const r = stage.renderer.domElement.getBoundingClientRect(), klein = document.body.classList.contains('compact');
    // unter der Aufgaben- bzw. Lektionskarte bleiben, höchstens bis zur Bildmitte ausweichen
    const karte = Math.max(0, ...['aufgabe', 'lesson'].map((id) => document.getElementById(id)?.getBoundingClientRect().bottom ?? 0)), oben = Math.min(r.height * 0.45, Math.max(120, karte - r.top + 8));
    // Blasen von Skipper, Crew und Lehrer und die Meldung nicht verdecken (Wunsch des Eigners)
    const kasten = (e: HTMLElement, da: boolean) => { if (!da) return null; const q = e.getBoundingClientRect(); return { l: q.left - r.left, r: q.right - r.left, o: q.top - r.top, u: q.bottom - r.top }; };
    zuschauer.update(t, st.paused ? 0 : dt, stage.camera, { w: r.width, h: r.height }, klein ? { l: 0, r: r.width, o: oben, u: r.height - helmEl.offsetHeight - 70 } : { l: 290, r: r.width - 290, o: oben, u: r.height - 130 },
      () => [kasten(toast, toast.classList.contains('on')), kasten(blase, blase.className === 'on'), kasten(worte, !!worte.firstChild), kasten(lehrer.blase, lehrer.offen)]);
  }
  hudT += dt;
  if (hudT > 0.1) { hudT = 0; renderHud(); }
});

// ── Startbildschirm ───────────────────────────────────────────────────
// Wer mit einem Link zu Hafen, Aufgabe oder Stelle kommt, landet gleich dort
startbild = baueStartbild({ leiste, stelle: stelleZeile, ueberblick: !['hafen', 'aufgabe', 'stelle'].some((k) => params.has(k)), nachDemWechsel: () => { if (einstellen) focusView(); }, adresse: schreibeAdresse, zumUeberblick: () => oeffneLeiste(), blende });
// auch wenn ein Törn oder „Weiter in …“ die Nacht mitbringt
zeitWechsel = (z) => { if (!blenden) void blende(z, () => {}, false); };
document.getElementById('app')!.append(startbild.dock, startbild.root);
new ResizeObserver(() => { if (einstellen) focusView(); }).observe(startbild.dock);
stage.setRuhe(() => !ersterRahmen && startbild.offen);

// ── Kompaktes Layout (Smartphone, Tablet hochkant) ────────────────────
// Das Steuer bleibt immer sichtbar; der Info-Kasten öffnet als Sheet darüber.
function setInfo(an: boolean) {
  right.classList.toggle('offen', an);
  right.classList.toggle('sheet-open', an && document.body.classList.contains('compact'));
}
/** Bildausschnitt, in dem das Boot liegt (null: ganzes Bild), siehe focusView */
type Feld = { x: number; y: number; w: number; h: number };
let feld: Feld | null = null, feldLauf = 0;
function applyHafenLayout() {
  const w = window.innerWidth, h = window.innerHeight;
  const c = w < 900 || h < 560;
  document.body.classList.toggle('compact', c);
  document.body.classList.toggle('side-sheet', c && w > h * 1.25);
  helm.rudder.set(rudderSliderValue()); helm.throttle.set(input.throttle);
  right.classList.toggle('sheet-open', c && right.classList.contains('offen'));
  focusView();
}
window.addEventListener('resize', applyHafenLayout);
applyHafenLayout();
// Höhe des Steuers als CSS-Variable: Instrumente und Sheets liegen darüber
new ResizeObserver(() => { document.body.style.setProperty('--helm-h', `${helmEl.offsetHeight}px`); focusView(); }).observe(helmEl);
/** Das Bild rückt in den freien Teil: über die Startleiste bzw. hochkant über den Steuerstand, der dort die ganze
 *  Breite einnimmt – sonst liegt das Boot dahinter. weich: gleitend beim Öffnen und Schließen der Startleiste */
function focusView(weich = false) {
  const b = document.body.classList, vr = stage.renderer.domElement.getBoundingClientRect();
  const ganz: Feld = { x: 0, y: 0, w: vr.width, h: vr.height };
  let ziel: Feld | null = null;
  if (einstellen || (b.contains('compact') && !b.contains('side-sheet'))) {
    const top = (einstellen ? topbar : hud).getBoundingClientRect().bottom;
    const bottom = einstellen ? window.innerHeight - startbild.dock.offsetHeight : helmEl.getBoundingClientRect().top;
    ziel = { x: 0, y: top - vr.top, w: vr.width, h: Math.max(100, bottom - top) };
  }
  const von = feld ?? ganz, nach = ziel ?? ganz, lauf = ++feldLauf, t0 = performance.now();
  feld = ziel;
  if (!weich || ruhig()) { stage.setFocus(ziel); return; }
  const schritt = () => {
    if (lauf !== feldLauf) return;
    const p = Math.min(1, (performance.now() - t0) / 600), q = p * p * (3 - 2 * p), m = (k: keyof Feld) => von[k] + (nach[k] - von[k]) * q;
    stage.setFocus(p < 1 ? { x: m('x'), y: m('y'), w: m('w'), h: m('h') } : ziel);
    if (p < 1) requestAnimationFrame(schritt);
  };
  schritt();
}

// Start
rebuildHarbor();
mooring = new Mooring(mp, harbor, st.crew);
rebuildBoat();
restart();
renderBoatInfo();
setPaused(true);
uebernimm(leiste.wahl, true);
// Der Überblick braucht die 3D-Szene nicht: gleich zeigen. Die Zeichenprogramme übersetzt der Browser derweil nebeneinander; beim ersten Bild
// geschähe es nacheinander und hielte die Seite an (E19)
if (startbild.offen) geladen();
void stage.vorbereiten().then(() => startbild.vorladen());

// Für Tests und Screenshots (scripts/shot.mjs): Zustand von außen lesen und steuern
(window as unknown as { __hafen: unknown }).__hafen = {
  get sim() { return sim; }, input, st, setPaused, restart, setCam,
  /** Bildschirmlage einer Klampe bzw. eines Weltpunkts (für Tests) */
  screenOf: (x: number, y: number, z = 0) => { const r = stage.renderer.domElement.getBoundingClientRect(); const v = new THREE.Vector3(x, z, -y).project(stage.camera); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; },
  cleatScreen: (id: LineId) => { const sp = cleatSpots().find((c) => c.lines.includes(id) && (mooring.lines[id].def.side === 0 || Math.sign(c.by) === mooring.lines[id].def.side))!; const r = stage.renderer.domElement.getBoundingClientRect(); const v = spotPos(sp.bx, sp.by).project(stage.camera); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; }, mooringView, stage, demo, get ls() { return ls; },
  setTask: (t: TaskId) => { st.task = t; mode = t === 'frei' ? 'frei' : 'aufgabe'; harborView.setTask(harbor.tasks[t]); restart(); lehrer.ohneAnsage(); },
  /** Hafen in der Startleiste wählen, ohne die Karte zu öffnen (Browser-Test) */
  waehleHafen: (id: string) => leiste.waehleHafen(id),
  /** Entwurf vor dem Start und seine Regler (Browser-Test) */
  leiste,
  setBoat: (id: string) => { setBoat(findBoat(id, HARBOR_BOATS)!); },
  depthAt: (x: number, y: number) => tiefeHier(x, y),
  isWater: (x: number, y: number) => isWater(x, y),
  lektionen: HARBOR_LESSONS.map((l) => l.id),
  /** Übung als geschafft zeigen (Test, Bilder) */
  aufgabeGeschafft: () => { ergebnis = 'in 2:30.'; finished = true; renderAufgabe(); },
  /** wie „↺ Ab Schritt n“, auch ohne vorher so weit gefahren zu sein */
  abSchritt: (n: number) => { ls.step = n - 1; abDiesemSchritt(); },
  uebungFehler: (grund: string) => { ls.fail = grund; renderLesson(); },
  uebungGeschafft: () => { if (!lesson) return; ls.step = lesson.steps.length; ls.done = true; renderLesson(); },
  lesson: (id: string, show = false, ansage = false) => { startLesson(HARBOR_LESSONS.find((l) => l.id === id)!, show); if (!ansage) lehrer.ohneAnsage(); },
  /** Skipper etwas sagen lassen (Bilder, Test) */
  sagt: (g: Fluchgrund) => fluche(g),
  /** Liegeplatz der laufenden Aufgabe (Bilder) */
  get platz() { return harbor.tasks[st.task].zone; },
  get mob() { return mob.st; }, get lessonApi() { return lessonApi(); },
  get boot() { return boatGroup; }, get nachbarNeigung() { return harborView.nachbarNeigung; }, get segelOben() { return sailView.group.visible; },
  /** Boot vorbeifahren lassen, das Wellen zieht (Browser-Test) */
  schwell: (c: TrafficSetup) => setupTraffic(c),
  /** Seegang vor dem Übungshafen: Höhe (m) und Laufrichtung (° nach), 0 = aus (Browser-Test) */
  get raffer() { return raffer; },
  nacht: (an: boolean) => stelleZeit(an ? 'nacht' : 'tag'), stelleZeit, lichter: nachtlichter, lampe,
  seegang: (hoehe: number, nachDeg = 20) => setSee({ hoehe, nachDeg }), get wellen() { return wellenJetzt(); }, get zeit() { return simTime; },
  /** Figuren der Crew (Browser-Test) */
  crewBild: () => mooringView.figuren(),
  /** Bild des Hafens und Umwelt am Boot (Browser-Test) */
  harborView, get harbor() { return harbor; }, get verkehr() { return verkehr; }, get verkehrsbild() { return verkehrsbild; }, environment: () => environment(simTime), get schleuse() { return schleuse; }, get klapp() { return klapp.map((k) => k.b); }, get stau() { return stau.map((q) => q.s); }, get kammer() { return kammer?.b ?? null; }, get auslauf() { return kammer?.a ?? null; },
  skipperSagt, crewSagt,
  zuschauer, blessuren: () => blessuren, waehleLeine,
  /** blaue Ringe beim Zielen: Festpunkt und Höhe des Rings im Bild (Browser-Test) */
  get zielRinge() { const m = new THREE.Matrix4(), v = new THREE.Vector3(); return candRings ? aimCands.map((pt, i) => { candRings!.getMatrixAt(i, m); return { pt, y: v.setFromMatrixPosition(m).y }; }) : []; },
  aufzeichnung, test: testHook, throwRing, setJibLatch, toggleSail, arbeit,
};
Object.defineProperty((window as unknown as { __hafen: object }).__hafen, 'mooring', { get: () => mooring });

/** ?scherz=kennung: diesen einen Scherz an Ort und Stelle vorführen (scherze/vorfuehren.ts) */
async function fuehreVor(id: string) {
  const v = (await import('./scherze/vorfuehren')).VORFUEHRUNG[id], land = id === 'imbiss';
  if (!v && !land) return;
  while (document.getElementById('laden') || !startbild.dock.querySelector('.los')) await new Promise((r) => setTimeout(r, 100));
  leiste.aendere({ antrieb: 'motor' });
  startbild.dock.querySelector<HTMLButtonElement>('.los')!.click();
  st.task = 'frei'; mode = 'frei'; harborView.setTask(harbor.tasks.frei); restart();
  st.windKn = 4; st.gust = 0;
  const lage = v?.lage ?? 'kai', t = harbor.tasks.ablegen;
  if (lage === 'kai') {
    Object.assign(sim, t.start, { u: 0, v: 0, r: 0 });
    for (const l of t.startLines ?? []) mooring.fastNow(l.id, l.side);
  } else if (lage !== 'anker') {
    Object.assign(sim, { x: lage[0], y: lage[1], psi: rad(lage[2]), u: lage[3], v: 0, r: 0 });
    if (id === 'kiosk') { sim.x -= 2.9 * Math.sin(sim.psi); sim.y += 2.9 * Math.cos(sim.psi); for (const l of ['vor-stb', 'achter-stb'] as const) mooring.fastNow(l, -1); }
  }
  if (lage === 'anker') { if (id === 'okseoe') Object.assign(sim, { x: 215, y: 60, psi: 1.5, u: 0, v: 0, r: 0 }); mooring.command('anker', 'fest'); setTimeout(() => mooring.belay('anker'), 1500); }
  setPaused(false);
}
if (params.get('scherz')) void fuehreVor(params.get('scherz')!);
