import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';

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
  /** 3D-Bild aussetzen (eine andere Ansicht liegt darüber, z. B. die Leinenansicht im Hafenkino) – spart Rechenzeit */
  hidden: boolean;
  setView: (name: ViewName, size: number) => void;
  setFocus: (r: { x: number; y: number; w: number; h: number } | null) => void;
}

export type ViewName = 'perspektive' | 'seite' | 'vorn' | 'achtern' | 'oben' | 'lee' | 'unterwasser';

export interface Water {
  mesh: THREE.Mesh;
  uniforms: {
    uTime: { value: number };
    uFlow: { value: THREE.Vector2 };
    uOpacity: { value: number };
    uSun: { value: THREE.Vector3 };
    uWave: { value: number };
  };
}

function makeWater(): Water {
  const geo = new THREE.PlaneGeometry(600, 600, 240, 240);
  geo.rotateX(-Math.PI / 2);
  const uniforms = {
    uTime: { value: 0 },
    uFlow: { value: new THREE.Vector2(0, 0) },
    uOpacity: { value: 0.72 },
    uSun: { value: new THREE.Vector3(0.4, 0.6, 0.3).normalize() },
    uWave: { value: 0.12 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform vec2 uFlow; uniform float uWave;
      varying vec3 vWorld; varying vec3 vNormal; varying float vDist;
      float h(vec2 p) {
        float t = uTime;
        float s = 0.0;
        s += sin(dot(p, vec2(0.21, 0.13)) * 1.0 + t * 1.1) * 0.55;
        s += sin(dot(p, vec2(-0.17, 0.27)) * 1.3 + t * 1.4) * 0.35;
        s += sin(dot(p, vec2(0.43, -0.31)) * 1.7 + t * 2.1) * 0.18;
        s += sin(dot(p, vec2(0.9, 0.7)) * 2.3 + t * 2.9) * 0.08;
        return s * uWave;
      }
      void main() {
        vec3 p = position;
        vec2 q = p.xz + uFlow;
        float fade = 1.0 - smoothstep(60.0, 260.0, length(p.xz));
        p.y = h(q) * fade;
        float e = 0.15;
        float hx = h(q + vec2(e, 0.0)) - h(q - vec2(e, 0.0));
        float hz = h(q + vec2(0.0, e)) - h(q - vec2(0.0, e));
        vNormal = normalize(vec3(-hx * fade, 2.0 * e, -hz * fade));
        vec4 w = modelMatrix * vec4(p, 1.0);
        vWorld = w.xyz;
        vDist = length(p.xz);
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun; uniform float uOpacity; uniform float uTime; uniform vec2 uFlow;
      varying vec3 vWorld; varying vec3 vNormal; varying float vDist;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), d = hash(i + vec2(1, 1));
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }
      void main() {
        vec3 V = normalize(cameraPosition - vWorld);
        vec2 q = vWorld.xz + uFlow;
        vec3 n = normalize(vNormal + vec3(noise(q * 1.7 + uTime * 0.4) - 0.5, 0.0, noise(q * 1.9 - uTime * 0.3) - 0.5) * 0.18);
        float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0);
        vec3 deep = vec3(0.01, 0.09, 0.16);
        vec3 shallow = vec3(0.04, 0.32, 0.42);
        vec3 sky = vec3(0.62, 0.78, 0.92);
        vec3 col = mix(shallow, deep, clamp(fres * 1.2, 0.0, 1.0));
        col = mix(col, sky, fres * 0.85);
        vec3 H = normalize(uSun + V);
        float spec = pow(max(dot(n, H), 0.0), 220.0);
        col += vec3(1.0, 0.95, 0.85) * spec * 2.5;
        // feine Gischtlinien
        float foam = smoothstep(0.78, 0.95, noise(q * 0.6 + vec2(uTime * 0.2, 0.0))) * 0.12;
        col += foam;
        // Gitter für Maßstab (Meter) dezent
        vec2 g = abs(fract(vWorld.xz / 5.0) - 0.5);
        float grid = (1.0 - smoothstep(0.0, 0.02, min(g.x, g.y))) * 0.06 * (1.0 - smoothstep(10.0, 40.0, vDist));
        col += grid;
        float alpha = mix(uOpacity, 0.97, fres);
        alpha *= 1.0 - smoothstep(200.0, 290.0, vDist);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  return { mesh, uniforms };
}

export function createStage(container: HTMLElement): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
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
  const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.1, 2000);
  camera.position.set(16, 9, 18);

  // Himmel: eigener Verlaufs-Shader (begrenzte Helligkeit, damit Bloom nur Leuchtendes erfasst)
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(58), THREE.MathUtils.degToRad(140));
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: sunDir.clone() } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
      uniform vec3 uSun; varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 zenith = vec3(0.06, 0.22, 0.48);
        vec3 mid = vec3(0.26, 0.52, 0.78);
        vec3 horizon = vec3(0.72, 0.82, 0.88);
        vec3 below = vec3(0.05, 0.16, 0.24);
        vec3 col = h > 0.0 ? mix(horizon, mid, smoothstep(0.0, 0.25, h)) : mix(horizon, below, smoothstep(0.0, 0.12, -h));
        col = h > 0.25 ? mix(mid, zenith, smoothstep(0.25, 0.9, h)) : col;
        float sd = max(dot(normalize(vDir), normalize(uSun)), 0.0);
        col += vec3(1.0, 0.85, 0.6) * pow(sd, 400.0) * 0.9;
        col += vec3(1.0, 0.8, 0.55) * pow(sd, 12.0) * 0.18;
        // leichte Schleierwolken
        float c = sin(vDir.x * 9.0 + vDir.z * 4.0) * sin(vDir.z * 7.0 - vDir.x * 3.0);
        col = mix(col, vec3(0.92, 0.95, 0.98), smoothstep(0.55, 1.0, c) * smoothstep(0.05, 0.35, h) * 0.25);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), skyMat);
  sky.renderOrder = -1;
  // Himmel wandert mit der Kamera: sonst fährt man in großen Häfen (Ausschnitt über 1,8 km) aus der Kugel heraus
  sky.onBeforeRender = (_r, _s, cam) => { sky.position.copy(cam.position); sky.updateMatrixWorld(); };
  sky.frustumCulled = false;
  scene.add(sky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat));
  scene.environment = pmrem.fromScene(envScene).texture;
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
  scene.fog = new THREE.Fog(0xb8ccd8, 140, 520);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.target.set(0, 5, 0);
  controls.maxDistance = 220;
  controls.minDistance = 2;

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(container.clientWidth, container.clientHeight), 0.6, 0.45, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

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
    composer.setSize(w, h);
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

  const clock = new THREE.Timer();
  const loop = () => {
    clock.update();
    const dt = Math.min(0.05, clock.getDelta());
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
    for (const f of onFrame) f(t, dt);
    // Wasser von unten: Kamera unter Wasser → durchsichtiger
    const under = camera.position.y < 0;
    (water.mesh.material as THREE.ShaderMaterial).side = under ? THREE.BackSide : THREE.FrontSide;
    if (!stage.hidden) {
      composer.render();
      labels.render(scene, camera);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  const stage: Stage = { renderer, labels, scene, camera, controls, composer, bloom, water, sun, onFrame, setView, setFocus, hidden: false };
  return stage;
}
