import * as THREE from 'three';
import { mitSichtkegel } from './sichtkegel';

// Bäume als gemalte Bilder: Eine Tafel aus zwei Dreiecken dreht sich zur Kamera und zeigt eine Laubkrone mit Blättern, Lücken und Ästen. Vorher war jede
// Krone ein glatter Vielflächner. Das Bild entsteht beim Laden auf einer Zeichenfläche (Formen erfunden), das Licht rechnet der Shader wie auf einer Kugel.

const N = 4, G = 256;
const blaetter: Partial<Record<'laub' | 'sued', THREE.CanvasTexture>> = {};

/** Vier Kronen nebeneinander: Rot = Helligkeit des Laubs, Grün = Anteil Holz, Alpha = Umriss */
function kronen(sued: boolean): THREE.CanvasTexture {
  const art = sued ? 'sued' : 'laub', schon = blaetter[art]; if (schon) return schon;
  const cv = document.createElement('canvas'); cv.width = N * G; cv.height = G;
  const c = cv.getContext('2d')!; let samen = 7;
  const z = () => { samen = (samen * 16807) % 2147483647; return samen / 2147483647; };
  // Krone aus Ballen: [Lage quer, Höhe, Größe] in Anteilen des Bilds; rund, breit, hoch, Strauch
  // Mittelmeer: Schirmpinie, Aleppokiefer, Zypresse, Macchia (Formen erfunden)
  const FORMEN: [number, number, number][][] = sued ? [
    [[0.5, 0.2, 0.13], [0.33, 0.23, 0.12], [0.67, 0.22, 0.12], [0.19, 0.28, 0.1], [0.81, 0.27, 0.1], [0.42, 0.3, 0.1], [0.6, 0.31, 0.1]],
    [[0.52, 0.17, 0.14], [0.36, 0.29, 0.14], [0.68, 0.32, 0.15], [0.24, 0.43, 0.11], [0.5, 0.42, 0.14], [0.78, 0.47, 0.1], [0.37, 0.55, 0.1], [0.62, 0.6, 0.11], [0.45, 0.69, 0.09]], // Aleppokiefer: beastet bis weit hinunter, nach Foto
    [[0.5, 0.1, 0.07], [0.5, 0.22, 0.13], [0.49, 0.36, 0.19], [0.51, 0.5, 0.23], [0.5, 0.64, 0.24], [0.5, 0.77, 0.21], [0.5, 0.88, 0.13]],
    [[0.5, 0.66, 0.22], [0.28, 0.76, 0.18], [0.73, 0.74, 0.19], [0.5, 0.85, 0.17], [0.16, 0.88, 0.11], [0.85, 0.87, 0.12]],
  ] : [
    [[0.5, 0.36, 0.2], [0.34, 0.45, 0.17], [0.66, 0.44, 0.17], [0.42, 0.24, 0.15], [0.6, 0.25, 0.14], [0.5, 0.52, 0.17], [0.26, 0.55, 0.11], [0.74, 0.56, 0.11]],
    [[0.5, 0.42, 0.2], [0.28, 0.48, 0.16], [0.72, 0.47, 0.17], [0.38, 0.3, 0.15], [0.62, 0.32, 0.15], [0.19, 0.58, 0.1], [0.82, 0.57, 0.11], [0.5, 0.2, 0.1]],
    [[0.5, 0.2, 0.12], [0.45, 0.34, 0.16], [0.57, 0.36, 0.15], [0.4, 0.5, 0.16], [0.61, 0.52, 0.15], [0.5, 0.63, 0.15], [0.49, 0.1, 0.07]],
    [[0.5, 0.62, 0.26], [0.28, 0.72, 0.19], [0.73, 0.71, 0.2], [0.5, 0.82, 0.2], [0.17, 0.85, 0.13], [0.84, 0.85, 0.13]],
  ];
  FORMEN.forEach((ballen, n) => {
    const x0 = n * G;
    c.save(); c.beginPath(); c.rect(x0 + 1, 0, G - 2, G); c.clip();
    if (n < 3) {
      c.strokeStyle = 'rgb(70,255,0)'; c.lineCap = 'round';
      const ast = (x: number, y: number, bx: number, by: number, w: number) => { c.lineWidth = w; c.beginPath(); c.moveTo(x0 + x * G, y * G); c.quadraticCurveTo(x0 + (x * 0.7 + bx * 0.3) * G, ((y + by) / 2) * G, x0 + bx * G, by * G); c.stroke(); };
      ast(0.5, 1, 0.5, 0.45, 9); for (const [bx, by] of ballen) ast(0.5, 0.78, bx, by, 4);
    }
    // hinten dunkel, vorn hell; Blätter als kleine Ellipsen, am Rand lockerer
    for (const lage of [0, 1, 2]) for (const [bx, by, r] of ballen) for (let i = 0; i < 230; i++) {
      const w = z() * 6.283, d = Math.sqrt(z()) * (lage ? 1 : 1.08) * r, x = bx + Math.cos(w) * d * (lage === 2 ? 0.86 : 1), y = by + Math.sin(w) * d * 0.92 - (lage === 2 ? 0.02 : 0);
      const oben = (by - y) / r, hell = Math.round(255 * Math.max(0.16, Math.min(1, [0.3, 0.46, 0.62][lage] + 0.24 * oben - 0.1 * (y - 0.4) + (z() - 0.5) * 0.24)));
      c.fillStyle = `rgb(${hell},0,0)`; c.beginPath(); c.ellipse(x0 + x * G, y * G, 1.6 + z() * 2.6, 1.2 + z() * 1.6, z() * 3.14, 0, 6.283); c.fill();
    }
    c.restore();
  });
  // Farbe unter den durchsichtigen Stellen auffüllen, sonst bekommen die Kronen in der Ferne dunkle Säume
  const b = c.getImageData(0, 0, cv.width, cv.height); for (let i = 0; i < b.data.length; i += 4) if (b.data[i + 3] < 20) { b.data[i] = 110; b.data[i + 1] = 0; } c.putImageData(b, 0, 0);
  const blatt = new THREE.CanvasTexture(cv); blatt.colorSpace = THREE.NoColorSpace; blatt.anisotropy = 2;
  return (blaetter[art] = blatt);
}

export interface Bildbaum { x: number; y: number; z: number; hoch: number; breit: number; t: number; strauch: boolean; /** Vorlage 0 bis 3, sonst nach `t` */ form?: number; farbe: THREE.Color }

/** In Feldern von 160 m, damit nur gezeichnet wird, was im Bild ist; in der Ferne (fernufer.ts) größer, sonst werden es zu viele */
export function baueBildbaeume(liste: Bildbaum[], sued = false, feld = 160): THREE.Group {
  const gruppe = new THREE.Group(), felder = new Map<string, Bildbaum[]>(); gruppe.name = 'bildbaeume';
  for (const b of liste) { const k = `${Math.floor(b.x / feld)},${Math.floor(b.y / feld)}`; (felder.get(k) ?? felder.set(k, []).get(k)!).push(b); }
  const stoff = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  stoff.onBeforeCompile = (s) => {
    s.uniforms.uBlatt = { value: kronen(sued) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aBaum; attribute vec3 aFarbe; varying vec2 vBild; varying vec2 vTafel; varying vec3 vLaub; varying vec3 vRechts; varying vec3 vVorn;')
      .replace('#include <begin_vertex>', `vec3 fuss = instanceMatrix[3].xyz, zur = cameraPosition - fuss;
        vec3 vorn = normalize(vec3(zur.x, 0.0, zur.z) + vec3(1e-4, 0.0, 0.0)), rechts = vec3(vorn.z, 0.0, -vorn.x);
        // von oben gesehen kippt die Tafel mit, sonst sähe man nur eine Kante
        float steil = clamp(zur.y / max(1.0, length(zur)), 0.0, 1.0); vec3 hoch = normalize(vec3(0.0, 1.0, 0.0) - vorn * steil * 0.9);
        vec3 transformed = rechts * position.x * aBaum.x + hoch * position.y * aBaum.y; vTafel = position.xy; vRechts = rechts; vVorn = vorn;
        vBild = vec2((aBaum.z + 0.5 + position.x * aBaum.w) / ${N}.0, position.y); vLaub = aFarbe;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uBlatt; varying vec2 vBild; varying vec2 vTafel; varying vec3 vLaub; varying vec3 vRechts; varying vec3 vVorn;')
      .replace('#include <color_fragment>', `vec4 b = texture2D(uBlatt, vBild);
        // In der Ferne mittelt die Textur auch die Lücken; dort zählt schon weniger Deckung, sonst würden die Kronen dünner
        float stufe = max(0.0, 0.5 * log2(max(dot(dFdx(vBild * ${N * G}.0), dFdx(vBild * ${N * G}.0)), 1e-6)));
        if (b.a * (1.0 + stufe * 0.3) < 0.5) discard;
        diffuseColor.rgb = mix(vLaub * (0.28 + 1.25 * b.r), vec3(0.075, 0.055, 0.04), b.g);`)
      .replace('#include <normal_fragment_begin>', `vec2 kugel = vec2(vTafel.x * 1.7, (vTafel.y - 0.55) * 1.7); vec3 welt = normalize(vRechts * kugel.x + vec3(0.0, 1.0, 0.0) * (kugel.y + 0.35) + vVorn * sqrt(max(0.08, 1.0 - dot(kugel, kugel))));
        vec3 normal = normalize((viewMatrix * vec4(welt, 0.0)).xyz); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;`);
  };
  stoff.customProgramCacheKey = () => 'bildbaum';
  mitSichtkegel(stoff);
  // Schatten: Die Tafel dreht sich dafür zur Sonne statt zur Kamera
  const tiefe = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  tiefe.onBeforeCompile = (s) => {
    s.uniforms.uBlatt = { value: kronen(sued) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aBaum; varying vec2 vBild;')
      .replace('#include <begin_vertex>', `vec3 transformed = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]) + vec3(1e-4, 0.0, 0.0)) * position.x * aBaum.x + vec3(0.0, position.y * aBaum.y, 0.0);
        vBild = vec2((aBaum.z + 0.5 + position.x * aBaum.w) / ${N}.0, position.y);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uBlatt; varying vec2 vBild;')
      .replace('#include <map_fragment>', 'if (texture2D(uBlatt, vBild).a < 0.5) discard;');
  };
  tiefe.customProgramCacheKey = () => 'bildbaum-schatten';
  const m4 = new THREE.Matrix4();
  for (const f of felder.values()) {
    const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), a = new Float32Array(f.length * 4), c = new Float32Array(f.length * 3), m = new THREE.InstancedMesh(g, stoff, f.length);
    f.forEach((b, i) => {
      m.setMatrixAt(i, m4.makeTranslation(b.x, b.z, -b.y));
      a.set([b.breit, b.hoch, b.form ?? (b.strauch ? 3 : Math.floor(b.t * 2.999)), (b.t * 7) % 1 > 0.5 ? -1 : 1], i * 4); c.set([b.farbe.r, b.farbe.g, b.farbe.b], i * 3);
    });
    g.setAttribute('aBaum', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aFarbe', new THREE.InstancedBufferAttribute(c, 3));
    m.computeBoundingSphere(); m.boundingSphere!.radius += 14; m.name = 'bildbaum'; m.castShadow = true; m.customDepthMaterial = tiefe;
    gruppe.add(m);
  }
  return gruppe;
}
