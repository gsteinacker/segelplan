import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import type { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { makeSky, himmelsUmgebung, HORIZONT, HORIZONT_ABEND, HORIZONT_NACHT } from './sky';
import { zurSonne, type Zeit } from './tageszeit';
import { makeWater, type Water } from './water';
import { makeNachbearbeitung } from './postprocessing';
import type { Qualitaet } from './quality';
import { Spiegelung } from './spiegelung';

export type { Water } from './water';

export interface Stage {
  renderer: THREE.WebGLRenderer;
  labels: CSS2DRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  water: Water;
  sun: THREE.DirectionalLight;
  onFrame: ((t: number, dt: number) => void)[];
  /** solange die Funktion true liefert, steht das Bild und kostet keine Rechenzeit (es ist ganz verdeckt) */
  setRuhe: (f: () => boolean) => void;
  setView: (name: ViewName, size: number) => void;
  setFocus: (r: { x: number; y: number; w: number; h: number } | null) => void;
  /** Darstellungsstufe ohne Neuladen wechseln; ohne Aufruf bleibt es bei „einfach“ (Segelplan) */
  setQualitaet: (q: Qualitaet) => void;
  readonly qualitaet: Qualitaet;
  /** Nachtsparen neu anwenden (Messung) */
  sparen: () => void;
  /** Tageszeit: Sonnenstand, Himmel, Wasser, Licht und Nebel (nur Hafenkino; der Segelplan kennt keine Himmelsrichtung und behält sein Licht) */
  setZeit: (z: Zeit) => void;
  /** Richtung zur Sonne (Einheitsvektor) */
  readonly sonne: THREE.Vector3;
  readonly zeit: Zeit;
  /** Alle Oberflächen für die jetzige Beleuchtung im Hintergrund übersetzen; solange steht das Bild. Der erste Wechsel auf Nacht
   *  hielte sonst alles bis zu 5 s an, weil sich mit den Laternen die Zahl der Lichter in jedem Shader ändert */
  vorbereiten: () => Promise<void>;
  /** Dunst in der Ferne (Dichte je m); ohne Angabe wie bisher */
  setDunst: (dichte?: number) => void;
  readonly nacht: boolean;
  /** Anteil der vollen Auflösung (1 = Stufe voll); erste Stellschraube, wenn das Bild ruckelt */
  setAufloesung: (f: number) => void;
  readonly aufloesung: number;
  /** Wind in der Weltebene (x, z), wohin er weht, in m/s: Wolken ziehen damit (Stufe „normal“ und „hoch“) */
  wind: THREE.Vector2;
  /** Zeit zwischen zwei Bildern ohne Begrenzung, für die Bildratenmessung */
  onRawFrame: ((dt: number) => void)[];
}

export type ViewName = 'perspektive' | 'seite' | 'vorn' | 'achtern' | 'oben' | 'lee' | 'unterwasser';

export interface StageOptionen {
  /** Kantenglättung (SMAA) auch in Stufe „einfach“: dünne Leinen und Windfäden flimmern sonst */
  kantenglaettung?: boolean;
  /** Die Bühne zeichnet immer über Zwischenbilder; Kantenglättung am Bildschirmpuffer kostet dann nur Speicher und Zeit */
  ohneMsaa?: boolean;
  /** Haufenwolken, die mit `stage.wind` ziehen, auch in Stufe „einfach“ */
  wolken?: boolean;
}

export function createStage(container: HTMLElement, opt: StageOptionen = {}): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: !opt.ohneMsaa, powerPreference: 'high-performance' });
  // Fehlertexte der Zeichenprogramme nur beim Entwickeln und in den Tests: Die Abfrage wartet je Programm auf den Grafiktreiber (E19)
  renderer.debug.checkShaderErrors = !!import.meta.env?.DEV;
  // Touch-Geräte: etwas geringere Auflösung und kleinere Schattenkarte schonen Akku und GPU
  const touch = matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, touch ? 1.5 : 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);

  const labels = new CSS2DRenderer();
  labels.setSize(container.clientWidth, container.clientHeight);
  labels.domElement.className = 'labels-layer';
  container.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  // Lagen einmal je Bild rechnen (in der Schleife), nicht vor jedem Durchgang; die ruhende Wurzel zwingt Festes nicht zum Neurechnen
  scene.matrixWorldAutoUpdate = scene.matrixAutoUpdate = false;
  const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.1, 2000);
  camera.position.set(16, 9, 18);

  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(58), THREE.MathUtils.degToRad(140));
  const sky = makeSky(sunDir);
  if (opt.wolken) sky.material.defines.FOTOREAL = '';
  scene.add(sky.mesh);
  scene.environment = himmelsUmgebung(renderer, sky.material);
  scene.environmentIntensity = 0.8;

  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x0b2233, 0.6);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2dd, 2.4);
  sun.position.copy(sunDir).multiplyScalar(60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
  const sc = sun.shadow.camera as THREE.OrthographicCamera;
  sc.left = -20; sc.right = 20; sc.top = 25; sc.bottom = -10; sc.far = 200;
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  const water = makeWater();
  water.uniforms.uSun.value.copy(sunDir);
  scene.add(water.mesh);
  // Exponentiell in Horizontfarbe: Ferne geht in den Himmel über statt an einer Kante zu enden. Mit vierter statt zweiter Potenz:
  // Bis rund 800 m bleiben Felder und Bäume kräftig, erst dahinter nimmt der Dunst rasch zu (nach Augenschein eingestellt)
  THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );', 'float fogWeg = fogDensity * vFogDepth; fogWeg *= fogWeg; float fogFactor = 1.0 - exp( - fogWeg * fogWeg );');
  // Lichter der Stärke 0 überspringen: Laternen, Handlampe und Sonnenschatten gehören bei jeder Tageszeit zum Programm (sonst übersetzt der
  // erste Wechsel auf Nacht über 40 Programme neu, auf langsamen Geräten viele Sekunden), sollen aber nur kosten, wenn sie leuchten
  if (!THREE.ShaderChunk.lights_fragment_begin.includes('/* nur wenn hell */')) {
    const [vorher, ...rest] = THREE.ShaderChunk.lights_fragment_begin.split('RE_Direct( directLight,');
    THREE.ShaderChunk.lights_fragment_begin = [vorher, ...rest].reduce((a, b, i) => `${a}${i <= 2 ? '/* nur wenn hell */ if ( directLight.visible ) ' : ''}RE_Direct( directLight,${b}`)
      .replace('( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap', '( directLight.visible && receiveShadow && directionalLightShadow.shadowIntensity > 0.0 ) ? getShadow( directionalShadowMap');
  }
  const nebelFoto = new THREE.FogExp2(HORIZONT.getHex(), 0.0022);
  // „einfach“ am Tag: dichter Dunst, ab rund 500 m ist alles verdeckt. Gleiche Bauart wie die übrigen, sonst übersetzt der Wechsel der Tageszeit alles neu
  const nebelEinfach = new THREE.FogExp2(0xb8ccd8, 0.00278);
  scene.fog = nebelEinfach;

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.target.set(0, 5, 0);
  controls.maxDistance = 220;
  controls.minDistance = 2;

  const post = makeNachbearbeitung(renderer, scene, camera, container.clientWidth, container.clientHeight, opt.kantenglaettung);
  const { composer, bloom } = post;

  let qualitaet: Qualitaet = 'einfach';
  let aufloesung = 1;
  const spiegel = new Spiegelung();
  water.mesh.onBeforeRender = (r, _s, c) => { water.vorHauptwasser(); spiegel.zeichne(r, scene, c, water.mesh); };
  // Die Fotostufen kosten je Bildpunkt viel; auf Retina-Bildschirmen reicht 1,5-fach mit Kantenglättung (SMAA)
  const pixelRatio = () => Math.min(window.devicePixelRatio, qualitaet === 'einfach' ? (touch ? 1.5 : 2) : (touch ? 1.25 : 1.5)) * aufloesung;
  const applyPixelRatio = () => {
    const pr = pixelRatio();
    if (renderer.getPixelRatio() !== pr) { renderer.setPixelRatio(pr); post.composer.setPixelRatio(pr); }
    const v = renderer.getDrawingBufferSize(new THREE.Vector2());
    spiegel.setSize(v.x, v.y);
  };
  const setAufloesung = (f: number) => { aufloesung = f; applyPixelRatio(); };
  let nacht = false, zeit: Zeit | null = null;
  const nebelAbend = new THREE.FogExp2(HORIZONT_ABEND.getHex(), 0.0022);
  const nebelNacht = new THREE.FogExp2(HORIZONT_NACHT.getHex(), 0.0022);
  /** Umgebungslicht und Nebel nach Stufe und Tageszeit */
  const stelleLicht = () => {
    scene.environment?.dispose();
    scene.environment = himmelsUmgebung(renderer, sky.material);
    scene.fog = nacht ? nebelNacht : zeit === 'abend' ? nebelAbend : qualitaet !== 'einfach' ? nebelFoto : nebelEinfach;
  };
  /** Nachts aus, weil man es im Dunkeln nicht sieht: Sonnenschatten (1) und Umgebungsverdeckung (4); spart in „hoch“ rund ein
   *  Viertel der Bildzeit. Das Spiegelbild (2) bleibt: Ohne fehlen die Spiegelungen der Fenster und Laternen, es brächte nur
   *  6 bis 12 %. Zum Messen: window.__nachtSpar = Bitmaske, dann stage.sparen() */
  const sparen = () => {
    const m = nacht ? ((globalThis as any).__nachtSpar ?? 5) : 0;
    // Die Lichter bleiben immer dieselben, nur ihre Stärke ändert sich: Fiele der Schatten ganz weg, übersetzte die Grafikkarte jedes Programm neu
    const schatten = !(m & 1);
    if (sun.shadow.autoUpdate !== schatten) { sun.shadow.autoUpdate = schatten; sun.shadow.intensity = schatten ? 1 : 0; sun.shadow.needsUpdate = true; }
    spiegel.an = qualitaet === 'hoch' && !(m & 2);
    water.setSpiegel(spiegel.an ? spiegel.ziel.texture : null, spiegel.texturMatrix);
    post.ohneVerdeckung(!!(m & 4));
  };
  const setDunst = (d = 0.0022) => {
    nebelFoto.density = nebelNacht.density = nebelAbend.density = d;
    nebelEinfach.density = (0.00278 * d) / 0.0022;
    water.setWeite(d < 0.0022);
  };
  const setZeit = (z: Zeit) => {
    if (z === zeit) return;
    zeit = z; nacht = z === 'nacht';
    const abend = z === 'abend';
    sunDir.set(...zurSonne(z));
    sky.uniforms.uSun.value.copy(sunDir); water.uniforms.uSun.value.copy(sunDir);
    sparen();
    delete sky.material.defines.NACHT; delete sky.material.defines.ABEND;
    if (z !== 'tag') sky.material.defines[nacht ? 'NACHT' : 'ABEND'] = '';
    sky.material.needsUpdate = true;
    water.setZeit(z);
    hemi.color.set(abend ? 0xc9b4d8 : 0xcfe8ff);
    hemi.intensity = nacht ? 0.15 : 0.6;
    sun.color.set(nacht ? 0x9fb8e6 : abend ? 0xffa860 : 0xfff2dd);
    sun.intensity = nacht ? 0.14 : abend ? 3.6 : 2.4;
    stelleLicht();
  };
  const setQualitaet = (q: Qualitaet) => {
    if (q === qualitaet) return;
    qualitaet = q;
    applyPixelRatio();
    const foto = q !== 'einfach';
    water.setFotoreal(foto);
    if (foto || opt.wolken) sky.material.defines.FOTOREAL = ''; else delete sky.material.defines.FOTOREAL;
    sky.material.needsUpdate = true;
    stelleLicht();
    const m = q === 'hoch' && !touch ? 4096 : touch ? 1024 : 2048;
    if (sun.shadow.mapSize.x !== m) { sun.shadow.mapSize.set(m, m); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    post.setQualitaet(q);
    sparen();
  };
  const wind = new THREE.Vector2();
  const onRawFrame: Stage['onRawFrame'] = [];

  const onFrame: Stage['onFrame'] = [];
  let focus: { x: number; y: number; w: number; h: number } | null = null;
  const applyFocus = () => {
    const W = container.clientWidth, H = container.clientHeight;
    // Hochkant (Smartphone) ist das Bild schmal: weiter herauszoomen, damit Boot und Rigg in die Breite passen.
    const a = focus ? focus.w / Math.max(1, focus.h) : W / Math.max(1, H);
    camera.zoom = a < 1.1 ? Math.pow(a / 1.1, 0.85) : 1;
    camera.updateProjectionMatrix();
    if (!focus) { camera.clearViewOffset(); return; }
    // Virtuelle Vollansicht so skalieren, dass das Sichtfeld genau die freie Fläche füllt,
    // und ihr Zentrum in die Mitte der freien Fläche legen.
    const s = Math.max(0.3, Math.min(1, focus.h / H, focus.w / W));
    const fw = W * s, fh = H * s;
    const cx = focus.x + focus.w / 2, cy = focus.y + focus.h / 2;
    camera.setViewOffset(fw, fh, fw / 2 - cx, fh / 2 - cy, W, H);
  };
  const setFocus = (r: typeof focus) => { focus = r; applyFocus(); };
  const resize = () => {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h);
    labels.setSize(w, h);
    post.setSize(w, h);
    applyPixelRatio();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    applyFocus();
  };
  window.addEventListener('resize', resize);
  new ResizeObserver(resize).observe(container);

  let camTween: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; t: number } | null = null;
  const setView = (name: ViewName, size: number) => {
    const d = size * 1.7;
    const tgt = new THREE.Vector3(0, size * 0.4, 0);
    const pos = new THREE.Vector3();
    switch (name) {
      case 'perspektive': pos.set(d * 0.75, d * 0.35, d * 0.85); break;
      case 'seite': pos.set(0, size * 0.45, -d * 1.05); break; // von Lee (Backbord)
      case 'lee': pos.set(-d * 0.45, size * 0.3, -d * 0.8); break;
      case 'vorn': pos.set(d * 1.1, size * 0.5, 0.01); break;
      case 'achtern': pos.set(-d * 1.0, size * 0.55, 0.01); break;
      case 'oben': pos.set(-0.01, d * 1.35, 0); tgt.set(0, 0, 0); break;
      case 'unterwasser': pos.set(size * 0.4, -size * 0.25, -d * 0.6); tgt.set(0, -size * 0.08, 0); break;
    }
    camTween = { from: camera.position.clone(), to: pos, tFrom: controls.target.clone(), tTo: tgt, t: 0 };
  };

  let bildNr = 0, ruhe = () => false, uebersetzt = 0;
  const vorbereiten = async () => {
    uebersetzt++;
    try {
      // wie im Betrieb in ein Zwischenbild gezeichnet: Farbraum und Tonwerte gehören zum Programm
      const vorher = renderer.getRenderTarget();
      renderer.setRenderTarget(composer.readBuffer);
      scene.updateMatrixWorld();
      const fertig = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(vorher);
      await Promise.race([fertig, new Promise((r) => setTimeout(r, 10000))]);
    } finally { uebersetzt--; }
  };
  const clock = new THREE.Timer();
  const loop = () => {
    clock.update();
    const raw = clock.getDelta();
    if (uebersetzt || ruhe()) { requestAnimationFrame(loop); return; }
    for (const f of onRawFrame) f(raw);
    const dt = Math.min(0.1, raw); // bis herab zu 10 Bildern/s in Echtzeit, darunter Zeitlupe statt Sprüngen
    const t = clock.getElapsed();
    if (camTween) {
      camTween.t = Math.min(1, camTween.t + dt * 1.6);
      const k = 1 - Math.pow(1 - camTween.t, 3);
      camera.position.lerpVectors(camTween.from, camTween.to, k);
      controls.target.lerpVectors(camTween.tFrom, camTween.tTo, k);
      if (camTween.t >= 1) camTween = null;
    }
    controls.update();
    water.uniforms.uTime.value = t;
    if (qualitaet !== 'einfach' || opt.wolken) {
      // Wolken in rund 1 km Höhe: in der Ebene der Wolkenschicht (Maßstab 0,9 je Einheit) ziehen sie langsam
      sky.uniforms.uDrift.value.addScaledVector(wind, -dt * 0.0009);
      water.uniforms.uDrift.value.copy(sky.uniforms.uDrift.value);
    }
    for (const f of onFrame) f(t, dt);
    // Wasser von unten: Kamera unter Wasser → durchsichtiger
    const under = camera.position.y < 0;
    (water.mesh.material as THREE.ShaderMaterial).side = under ? THREE.BackSide : THREE.FrontSide;
    // „hoch“ zeichnet die Szene je Bild mehrfach. Schatten und Spiegelbild wechseln sich darum ab, jedes in jedem zweiten Bild;
    // ohne autoUpdate rechnet auch die Umgebungsverdeckung die Schattenkarte nicht noch einmal (ADR 0025)
    const hoch = qualitaet === 'hoch', gerade = bildNr++ % 2 === 0;
    renderer.shadowMap.autoUpdate = !hoch;
    if (!hoch || gerade) renderer.shadowMap.needsUpdate = true;
    if (!hoch || !gerade || !spiegel.bild) spiegel.bild++;
    scene.updateMatrixWorld();
    composer.render();
    labels.render(scene, camera);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  return {
    renderer, labels, scene, camera, controls, composer, bloom, water, sun, onFrame, setView, setFocus, setQualitaet,
    get qualitaet() { return qualitaet; }, setZeit, sonne: sunDir, get zeit() { return zeit ?? 'tag'; }, vorbereiten, setDunst, sparen, setRuhe: (f: () => boolean) => { ruhe = f; }, get nacht() { return nacht; }, setAufloesung, get aufloesung() { return aufloesung; }, wind, onRawFrame,
  };
}
