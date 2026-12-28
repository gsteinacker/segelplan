import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OHNE_VERDECKUNG } from './berge';
import { mitSichtkegel } from './sichtkegel';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { Qualitaet } from './quality';

// Safari/WebKit: Durchsichtiges Wasser, Bloom und Umgebungsverdeckung hinterlassen im Bild Alpha unter 1, dazu negative
// Werte oder NaN; Safari zeigt dort den Seitenhintergrund (großer dunkler Kasten). Vor dem Bloom darum Farbe auf
// 0 … 32 begrenzen und Alpha auf 1 setzen.
const SAUBER = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  // NaN und Unendlich über die Bits erkennen: Exponent ganz gesetzt. Vergleiche wie c != c optimiert Metal (Safari) weg.
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    bool kaputt(float x) { return (floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u; }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      gl_FragColor = kaputt(c.r) || kaputt(c.g) || kaputt(c.b) || kaputt(c.a) ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(clamp(c.rgb, 0.0, 32.0), 1.0);
    }`,
};

export interface Nachbearbeitung {
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  setQualitaet: (q: Qualitaet) => void;
  setSize: (w: number, h: number) => void;
  /** Umgebungsverdeckung aus (nachts sieht man sie nicht) */
  ohneVerdeckung: (aus: boolean) => void;
}

/** einfach: Bild → Bloom → Ausgabe (wie bisher). normal: + Kantenglättung. hoch: + Umgebungsverdeckung. */
export function makeNachbearbeitung(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera,
  w: number, h: number, smaaImmer = false): Nachbearbeitung {
  const composer = new EffectComposer(renderer);
  const render = new RenderPass(scene, camera);
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.6, 0.45, 0.92);
  const output = new OutputPass();
  const sauber = new ShaderPass(SAUBER);
  let smaa: SMAAPass | null = null;
  let gtao: GTAOPass | null = null;
  let size = { w, h }, keineVerdeckung = false;

  const setQualitaet = (q: Qualitaet) => {
    for (const p of [...composer.passes]) composer.removePass(p);
    composer.addPass(render);
    if (q === 'hoch') {
      if (!gtao) {
        gtao = new GTAOPass(scene, camera, size.w, size.h);
        gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 8 });
        // Rümpfe und Segel sind zweiseitig: Sonst sähe die Verdeckung durch die Bordwand auf die Plicht und malte dort einen Fleck
        gtao.normalMaterial.side = THREE.DoubleSide;
        // Was der Sichtkegel vor dem eigenen Boot auflöst, darf auch keinen Schatten werfen: Sonst steht die Ecke eines unsichtbaren Hauses als Streifen im Bild
        mitSichtkegel(gtao.normalMaterial);
        const zeichne = gtao.render.bind(gtao);
        gtao.render = (...a) => { OHNE_VERDECKUNG.forEach((o) => { o.visible = false; }); zeichne(...a); OHNE_VERDECKUNG.forEach((o) => { o.visible = true; }); };
        // Verdeckung ist weich: halbe Auflösung genügt und spart drei Viertel der Arbeit
        const voll = gtao.setSize.bind(gtao);
        gtao.setSize = (w2, h2) => voll(Math.max(1, Math.round(w2 / 2)), Math.max(1, Math.round(h2 / 2)));
      }
      gtao.blendIntensity = 0.85;
      gtao.enabled = !keineVerdeckung;
      composer.addPass(gtao);
    }
    // Fotostufen: Bloom nur für Glanzlichter auf dem Wasser und Laternen
    bloom.strength = q === 'einfach' ? 0.6 : 0.35;
    bloom.threshold = q === 'einfach' ? 0.92 : 0.96;
    composer.addPass(sauber);
    composer.addPass(bloom);
    // Der EffectComposer rendert in ein Ziel ohne MSAA; antialias am Renderer greift hier nicht
    if (q !== 'einfach' || smaaImmer) { smaa ??= new SMAAPass(); composer.addPass(smaa); }
    composer.addPass(output);
    composer.setSize(size.w, size.h);
  };
  const setSize = (nw: number, nh: number) => { size = { w: nw, h: nh }; composer.setSize(nw, nh); };
  setQualitaet('einfach');
  const ohneVerdeckung = (aus: boolean) => { keineVerdeckung = aus; if (gtao) gtao.enabled = !aus; };
  return { composer, bloom, setQualitaet, setSize, ohneVerdeckung };
}
