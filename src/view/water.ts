import * as THREE from 'three';
import { HIMMEL_GLSL } from './sky';
import type { Zeit } from './tageszeit';
import { KEIL_FEST, SCHUTZ_RAND } from '../physics/seegang';
import { wellenBild } from './wellenbild';

export interface Water {
  /** Wasser bis weit hinaus statt nur 300 m ums Boot (Häfen mit weiter Sicht) */
  setWeite: (weit: boolean) => void;
  mesh: THREE.Mesh;
  uniforms: {
    uTime: { value: number };
    uFlow: { value: THREE.Vector2 };
    uOpacity: { value: number };
    uSun: { value: THREE.Vector3 };
    /** Handlampe bei Nacht: Ort und Helligkeit (0 = aus), Richtung */
    uLampe: { value: THREE.Vector4 };
    uLampeNach: { value: THREE.Vector3 };
    uWave: { value: number };
    /** Richtung, in die der Wind weht (Weltebene x/z); nur Stufe „normal“ und „hoch“ */
    uWind: { value: THREE.Vector2 };
    uDrift: { value: THREE.Vector2 };
    tSpiegel: { value: THREE.Texture | null };
    uSpiegelMat: { value: THREE.Matrix4 };
    /** Schiffswellen: Lage und Kurs, Wellenzahl/Breite/Höhe, Anfang/Ende der Fahrt und Kaimauer; z = −y (siehe setSchwell) */
    uSchiffLage: { value: THREE.Vector4[] };
    uSchiffMass: { value: THREE.Vector3[] };
    uSchiffStrecke: { value: THREE.Vector3[] };
    /** Seegang: je Welle kx, ky, Höhe, Phase; Mole (Außenkante, Einfahrt) und ihre Enden (siehe setSeegang) */
    uSee: { value: THREE.Vector4[] };
    uSeeMole: { value: THREE.Vector3 };
    uSeeEnden: { value: THREE.Vector2 };
    uStufe: { value: THREE.Vector4 };
    uStufeMass: { value: THREE.Vector2 };
    uStufeZeige: { value: THREE.Vector3 };
    /** kurze Wellen als Bild (Schalter „wasser“), erst beim Einschalten gerechnet */
    tWellen: { value: THREE.Texture | null };
  };
  /** Gerstner-Wellen und Himmelsspiegelung ein- oder ausschalten (Stufe „einfach“ = aus) */
  setFotoreal: (an: boolean) => void;
  /** Schalter „wasser“: kurze Wellen aus einem Bild statt im Netz; wirkt nur mit Gerstner-Wellen (Stufe „normal“ und „hoch“) */
  setWellenbild: (an: boolean) => void;
  setZeit: (z: Zeit) => void;
  /** Spiegelbild von Booten und Kai statt nur des Himmels (Stufe „hoch“) */
  /** Wolken im Spiegelbild des Himmels (Stufe „normal“); ohne sie rechnet das Wasser schneller */
  setWolken: (an: boolean) => void;
  setSpiegel: (tex: THREE.Texture | null, mat: THREE.Matrix4) => void;
  /** Wellen vorbeifahrender Schiffe (höchstens zwei: Schiff und sein Spiegelbild an der Kaimauer); leer = aus */
  setSchwell: (s: SchwellWerte[]) => void;
  /** Seegang von See her, hinter der Mole schwächer; null = aus */
  setSeegang: (s: SeeWerte | null) => void;
  /** Schleuse mit Wasser auf eigener Höhe je Bereich (unten, Kammer, oben); null = ein Wasserspiegel. Lage im Plan (x, y, psi), halbe Länge und Breite der Kammer */
  setStufen: (k: { x: number; y: number; psi: number; l: number; w: number } | null) => void;
  /** Höhe (m) des Wassers je Bereich über dem Hauptwasser: unten, Kammer, oben */
  setStufenHoehen: (d: [number, number, number]) => void;
  /** Beim Rendern vor dem Hauptwasser: zeigt nur die Bereiche auf seiner Höhe */
  vorHauptwasser: () => void;
}
/** Seegang, Maße wie seeWerte() in src/physics/seegang.ts */
export interface SeeWerte { wellen: number[][]; mole: number[]; enden: number[] }
/** Welle eines Schiffs, Maße wie schwellWerte() in src/physics/seegang.ts */
export interface SchwellWerte { lage: number[]; mass: number[]; strecke: number[] }

// Gerstner-Wellen (Trochoiden): acht Wellen, um die Windrichtung gestreut, Tiefwasser-Dispersion ω² = g·k.
// Modell: Längen und Höhen sind Faustregeln für kurzen Windseegang im Hafen, kein Spektrum aus Messdaten;
// Steilheit nach dem Pierson-Moskowitz-Gedanken mit der Wellenlänge abnehmend.
/** Maschenweite des Wassernetzes (m) */
const NETZ = 600, TEILE = 240, MASCHE = NETZ / TEILE;
/** So viel einer Welle trägt das Netz: ab vier Maschen Länge ganz, unter zwei gar nicht, sonst entsteht ein falsches Karomuster
 *  (Abtasttheorem; Regel aus GPU Gems, Kap. 1) */
const imNetz = (laenge: number) => Math.max(0, Math.min(1, (laenge / MASCHE - 2) / 2));
const LANGE = [[13.7, 0.12, 0.8], [9.1, -0.41, 0.62], [7.3, 0.63, 0.5], [6.1, -0.17, 0.42]];
const LANGE_GLSL = `const int NW = ${LANGE.length};
    const float LAENGE[NW] = float[NW](${LANGE.map(([l]) => l.toFixed(2))});
    const float WINKEL[NW] = float[NW](${LANGE.map(([, w]) => w.toFixed(2))});
    const float ANTEIL[NW] = float[NW](${LANGE.map(([l, , a]) => (a * imNetz(l)).toFixed(3))});`;
const GERSTNER_GLSL = /* glsl */ `
  #ifdef WELLENBILD
    ${LANGE_GLSL}
  #else
  const int NW = 8;
  const float LAENGE[NW] = float[NW](9.0, 6.3, 4.6, 3.4, 2.5, 1.9, 1.4, 1.05);
  const float WINKEL[NW] = float[NW](0.0, 0.45, -0.38, 0.8, -0.7, 0.2, -1.0, 1.1);
  const float ANTEIL[NW] = float[NW](1.0, 0.75, 0.62, 0.48, 0.36, 0.27, 0.2, 0.15);
  #endif
  vec3 gerstner(vec2 p, float t, vec2 wind, float amp, out vec3 nrm, out float jac) {
    vec3 v = vec3(0.0);
    vec3 dx = vec3(1.0, 0.0, 0.0), dz = vec3(0.0, 0.0, 1.0);
    float wa = atan(wind.y, wind.x);
    for (int i = 0; i < NW; i++) {
      float a = wa + WINKEL[i];
      vec2 d = vec2(cos(a), sin(a));
      float k = 6.2831853 / LAENGE[i];
      float w = sqrt(9.81 * k);
      float A = amp * ANTEIL[i];
      float Q = min(0.55, 0.35 / max(k * A * float(NW), 1e-4)) ;
      float f = k * dot(d, p) - w * t + float(i) * 1.7;
      float c = cos(f), s = sin(f);
      v += vec3(Q * A * d.x * c, A * s, Q * A * d.y * c);
      float wa2 = k * A;
      dx += vec3(-Q * d.x * d.x * wa2 * s, d.x * wa2 * c, -Q * d.x * d.y * wa2 * s);
      dz += vec3(-Q * d.x * d.y * wa2 * s, d.y * wa2 * c, -Q * d.y * d.y * wa2 * s);
    }
    nrm = normalize(cross(dz, dx));
    jac = dx.x * dz.z - dx.z * dz.x;
    return v;
  }
`;

// Schiffswellen: dieselbe Formel wie schiffsWellen() in src/physics/seegang.ts – bei Änderungen beide anpassen.
// Die Festwerte kommen von dort. Ergebnis: Höhe und Steigung in Weltkoordinaten x und y (y = −z).
const F = (n: number) => n.toFixed(6);
const SCHWELL_GLSL = /* glsl */ `
  uniform vec4 uSchiffLage[2]; uniform vec3 uSchiffMass[2]; uniform vec3 uSchiffStrecke[2];
  vec3 schwell(vec2 p) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      vec4 l = uSchiffLage[i]; vec3 m = uSchiffMass[i];
      if (m.z <= 0.0 || p.y > uSchiffStrecke[i].z) continue;
      vec2 r = p - l.xy;
      float laengs = dot(r, l.zw), quer = dot(r, vec2(-l.w, l.z));
      float d = abs(quer), seite = quer < 0.0 ? -1.0 : 1.0;
      float e = (-laengs - d * ${F(KEIL_FEST.jeAbstand)}) / m.y;
      if (abs(e) > 4.0) continue;
      float her = laengs - d * ${F(KEIL_FEST.herkunft)};
      float aktiv = smoothstep(0.0, ${F(KEIL_FEST.rand)}, her - uSchiffStrecke[i].x) * smoothstep(0.0, ${F(KEIL_FEST.rand)}, uSchiffStrecke[i].y - her);
      float a = aktiv * m.z * pow(20.0 / max(5.0, d), 0.333333) * exp(-0.5 * e * e);
      vec2 dir = ${F(KEIL_FEST.laengs)} * l.zw + seite * ${F(KEIL_FEST.quer)} * vec2(-l.w, l.z);
      float ph = m.x * dot(dir, r);
      sum += vec3(a * cos(ph), -a * m.x * sin(ph) * dir);
    }
    return sum;
  }
`;

// Seegang mit Schutz durch die Mole: dieselbe Formel wie seegang() und molenSchutz() in src/physics/seegang.ts –
// bei Änderungen beide anpassen. Ergebnis wie schwell(): Höhe und Steigung in x und y.
const SEE_GLSL = /* glsl */ `
  uniform vec4 uSee[4]; uniform vec3 uSeeMole; uniform vec2 uSeeEnden;
  float molenSchutz(vec2 p, vec4 w) {
    float weg = p.y - uSeeMole.x;
    if (weg <= 0.0) return 1.0;
    bool innen = p.x > uSeeEnden.x && p.x < uSeeEnden.y;
    vec2 tor = innen ? uSeeMole.yz : uSeeEnden;
    float x0 = p.x - w.x / w.y * weg, b = ${F(SCHUTZ_RAND)} + sqrt(2.0 * weg / w.y);
    float durch = 0.5 * (tanh((x0 - tor.x) / b) - tanh((x0 - tor.y) / b));
    return innen ? durch : 1.0 - durch;
  }
  vec3 seegang(vec2 p) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      vec4 w = uSee[i];
      float a = w.z * molenSchutz(p, w);
      float ph = dot(w.xy, p) + w.w;
      sum += vec3(a * cos(ph), -a * sin(ph) * w.xy);
    }
    return sum;
  }
`;

export function makeWater(): Water {
  const geo = new THREE.PlaneGeometry(NETZ, NETZ, TEILE, TEILE);
  geo.rotateX(-Math.PI / 2);
  const ort = geo.getAttribute('position') as THREE.BufferAttribute, netz = Float32Array.from(ort.array);
  // äußerste Reihe des Netzes nach außen ziehen: Dort ist das Wasser ohnehin glatt, es reicht dann bis in den Dunst
  const setWeite = (weit: boolean) => {
    for (let i = 0; i < netz.length; i++) (ort.array as Float32Array)[i] = netz[i] * (weit && i % 3 !== 1 && Math.abs(netz[i]) > 299 ? 7 : 1);
    ort.needsUpdate = true; geo.computeBoundingSphere();
  };
  const uniforms: Water['uniforms'] = {
    uTime: { value: 0 },
    uFlow: { value: new THREE.Vector2(0, 0) },
    uOpacity: { value: 0.72 },
    uSun: { value: new THREE.Vector3(0.4, 0.6, 0.3).normalize() },
    uLampe: { value: new THREE.Vector4() },
    uLampeNach: { value: new THREE.Vector3(1, 0, 0) },
    uWave: { value: 0.12 },
    uWind: { value: new THREE.Vector2(1, 0) },
    uDrift: { value: new THREE.Vector2() },
    tSpiegel: { value: null },
    uSpiegelMat: { value: new THREE.Matrix4() },
    uSchiffLage: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uSchiffMass: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uSchiffStrecke: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uSee: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 1, 0, 0)) },
    uSeeMole: { value: new THREE.Vector3() },
    uSeeEnden: { value: new THREE.Vector2() },
    uStufe: { value: new THREE.Vector4() },
    uStufeMass: { value: new THREE.Vector2() },
    uStufeZeige: { value: new THREE.Vector3(1, 1, 1) },
    tWellen: { value: null },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform vec2 uFlow; uniform float uWave; uniform vec2 uWind;
      varying vec3 vWorld; varying vec3 vNormal; varying float vDist; varying float vJac;
      #ifdef FOTOREAL
        ${GERSTNER_GLSL}
      #endif
      #ifdef SCHWELL
        ${SCHWELL_GLSL}
      #endif
      #ifdef SEEGANG
        ${SEE_GLSL}
      #endif
      #ifdef WELLENBILD
        varying float vBoe;
        /** Böen (0 … 1), großflächig mal rauer, mal glatter; ziehen mit dem Wind. Weich genug fürs Netz, kostet darum je Bildpunkt nichts */
        float boeen(vec2 p, vec2 wind) {
          p -= wind * uTime * 2.5;
          vec2 b = p + 14.0 * vec2(sin(p.y * 0.031), sin(p.x * 0.027 + 1.0)); // verbogen, sonst läge ein Gitter auf dem Wasser
          float s = sin(dot(b, vec2(0.071, 0.034))) + sin(dot(b, vec2(-0.043, 0.088)) + 2.1) + 0.8 * sin(dot(b, vec2(0.121, -0.077)) + 4.0) + 0.6 * sin(dot(b, vec2(0.052, 0.171)) + 0.7);
          return smoothstep(-1.6, 1.6, s);
        }
      #endif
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
        vJac = 1.0;
        #ifdef FOTOREAL
          vec3 n; float jac;
          vec2 wq = (modelMatrix * vec4(p, 1.0)).xz + uFlow;
          #ifdef SEEGANG
            // auch die kleinen Windwellen sind hinter der Mole flacher (nur Darstellung)
            vec4 wm = modelMatrix * vec4(p, 1.0);
            fade *= 0.3 + 0.7 * molenSchutz(vec2(wm.x, -wm.z), uSee[1]);
          #endif
          #ifdef WELLENBILD
            vBoe = boeen(wq, normalize(uWind));
          #endif
          vec3 g = gerstner(wq, uTime, normalize(uWind), uWave * 2.2, n, jac);
          p += g * fade;
          vNormal = normalize(mix(vec3(0.0, 1.0, 0.0), n, fade));
          vJac = mix(1.0, jac, fade);
        #else
          p.y = h(q) * fade;
          float e = 0.15;
          float hx = h(q + vec2(e, 0.0)) - h(q - vec2(e, 0.0));
          float hz = h(q + vec2(0.0, e)) - h(q - vec2(0.0, e));
          vNormal = normalize(vec3(-hx * fade, 2.0 * e, -hz * fade));
        #endif
        vec4 w = modelMatrix * vec4(p, 1.0);
        #ifdef SCHWELL
          w.y += schwell(vec2(w.x, -w.z)).x;
        #endif
        #ifdef SEEGANG
          w.y += seegang(vec2(w.x, -w.z)).x;
        #endif
        vWorld = w.xyz;
        vDist = length(position.xz);
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun; uniform vec4 uLampe; uniform vec3 uLampeNach; uniform float uOpacity; uniform float uTime; uniform vec2 uFlow; uniform vec2 uWind; uniform vec2 uDrift;
      varying vec3 vWorld; varying vec3 vNormal; varying float vDist; varying float vJac;
      #ifdef SCHWELL
        ${SCHWELL_GLSL}
      #endif
      #ifdef SEEGANG
        ${SEE_GLSL}
      #endif
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), d = hash(i + vec2(1, 1));
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }
      // Nacht: Wasser und Schaum leuchten nicht selbst, nur der dunkle Himmel spiegelt sich
      #ifdef NACHT
        #define TAGLICHT 0.035
        #define SONNE vec3(0.0)
        #define BAHN 0.08
      #elif defined(ABEND)
        #define TAGLICHT vec3(0.62, 0.46, 0.42)
        #define SONNE vec3(1.0, 0.62, 0.34)
        // tiefe Sonne: breite Glitzerbahn
        #define BAHN 0.35
      #else
        #define TAGLICHT 1.0
        #define SONNE vec3(1.0)
        #define BAHN 0.08
      #endif
      #ifdef FOTOREAL
        // im Wasser genügen drei Lagen Wolkenrauschen: das Spiegelbild ist ohnehin verzerrt
        #define HIMMEL_OKTAVEN 3
        ${HIMMEL_GLSL}
        #ifdef SPIEGEL
          uniform sampler2D tSpiegel; uniform mat4 uSpiegelMat;
        #endif
        // Kräuselwellen: Steigung aus Rauschen, zwei Lagen gegenläufig
        /** Steigung des Rauschens, exakt abgeleitet: eine Auswertung statt vier */
        vec2 noiseGrad(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), d = hash(i + vec2(1, 1));
          vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
          return du * vec2(mix(b - a, d - c, u.y), mix(c - a, d - b, u.x));
        }
        vec2 kraeusel(vec2 q) {
          vec2 w = normalize(uWind);
          vec2 a = q * 2.3 + w * uTime * 0.9, b = q * 3.7 - vec2(-w.y, w.x) * uTime * 0.6;
          return (noiseGrad(a) * 2.3 + noiseGrad(b) * 3.7 * 0.6) * 0.035;
        }
        #ifdef WELLENBILD
          uniform sampler2D tWellen; uniform float uWave; varying float vBoe;
          /** eine Lage kurzer Wellen: um w gegen die Windrichtung dir gedreht, Kachel (m), Tempo (m/s). xy: Steigung, z: was davon
           *  der Bildpunkt nicht mehr auflöst (Streuung) */
          vec3 wellenLage(vec2 p, vec2 dir, float w, float kachel, float tempo) {
            float c = cos(w), s = sin(w);
            vec2 d = vec2(c * dir.x - s * dir.y, s * dir.x + c * dir.y), e = vec2(-d.y, d.x);
            vec3 t = texture2D(tWellen, vec2(dot(p, d) - tempo * uTime, dot(p, e)) / kachel).xyz;
            vec2 g = (t.xy - 0.5) * 6.0;
            return vec3(g.x * d + g.y * e, max(t.z * 9.0 - dot(g, g), 0.0));
          }
        #endif
      #endif
      #ifdef STUFEN
        uniform vec4 uStufe; uniform vec2 uStufeMass; uniform vec3 uStufeZeige;
      #endif
      void main() {
        #ifdef STUFEN
          // Schleuse: unten, Kammer, oben; dieses Netz zeichnet nur die Bereiche auf seiner Höhe
          vec2 stP = vec2(vWorld.x, -vWorld.z) - uStufe.xy; float sa = dot(stP, uStufe.zw), sq = dot(stP, vec2(-uStufe.w, uStufe.z));
          float zeige = sa > uStufeMass.x ? uStufeZeige.z : sa > -uStufeMass.x && abs(sq) < uStufeMass.y ? uStufeZeige.y : uStufeZeige.x;
          if (zeige < 0.5) discard;
        #endif
        vec3 V = normalize(cameraPosition - vWorld);
        vec2 q = vWorld.xz + uFlow;
        vec3 nw = vNormal;
        #ifdef SCHWELL
          // je Bildpunkt, weil das Wassernetz (2,5 m) für die kurzen Wellen zu grob ist
          vec3 sw = schwell(vec2(vWorld.x, -vWorld.z));
          nw = normalize(nw + vec3(-sw.y, 0.0, sw.z));
        #endif
        #ifdef SEEGANG
          vec3 sg = seegang(vec2(vWorld.x, -vWorld.z));
          nw = normalize(nw + vec3(-sg.y, 0.0, sg.z));
        #endif
      #ifdef FOTOREAL
        #ifdef WELLENBILD
          // Drei Lagen kurzer Wellen, dazu Böen. Zwei ähnlich große, gegeneinander gedrehte: Eine allein zeigt von oben ihre Kacheln.
          // Längen, Tempo und Stärke nach Augenschein (Darstellung)
          vec2 wr = normalize(uWind);
          float staerke = (0.035 + uWave) * (0.55 + 0.75 * vBoe);
          #ifdef SEEGANG
            staerke *= 0.3 + 0.7 * molenSchutz(vec2(vWorld.x, -vWorld.z), uSee[1]);
          #endif
          vec3 grob = (wellenLage(q, wr, 0.31, 31.0, 2.0) + wellenLage(q + 7.7, wr, -0.42, 18.7, 1.6)) * 0.7071, fein = vec3(0.0, 0.0, 1.0);
          // Die feine Lage ist in der Ferne ohnehin ganz geglättet: weich auslaufen lassen und nicht mehr lesen
          float nah = 1.0 - smoothstep(90.0, 130.0, length(cameraPosition - vWorld));
          if (nah > 0.0) fein = mix(fein, wellenLage(q + 2.3, wr, -0.47, 6.1, 1.15), nah);
          vec2 k = (grob.xy * 0.9 + fein.xy * 0.95) * staerke;
          float rau = (grob.z * 0.7071 * 0.81 + fein.z * 0.9) * staerke * staerke;
          vec3 n = normalize(nw + vec3(-k.x, 0.0, -k.y));
          // Geglättetes Wasser spiegelte in der Ferne wie Glas: Die nicht aufgelöste Steigung zählt beim Blickwinkel mit
          float ndv = min(sqrt(pow(max(dot(n, V), 0.0), 2.0) + rau * 0.9), 1.0);
        #else
        float nah = 1.0 - smoothstep(30.0, 140.0, length(cameraPosition - vWorld));
        vec2 k = nah > 0.0 ? kraeusel(q) * nah : vec2(0.0);
        vec3 n = normalize(nw + vec3(-k.x, 0.0, -k.y));
        float ndv = max(dot(n, V), 0.0);
        #endif
        // Schlick mit F0 = 0,02 (Wasser)
        float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
        vec3 R = reflect(-V, n); R.y = abs(R.y);
        #ifdef SPIEGEL
          // Spiegelbild der Szene, mit den Wellennormalen verzerrt; je weiter weg, desto ruhiger
          vec4 sp = uSpiegelMat * vec4(vWorld.x, 0.0, vWorld.z, 1.0);
          sp.xy += n.xz * 0.06 * sp.w;
          vec3 spiegel = texture2DProj(tSpiegel, sp).rgb;
        #else
          vec3 spiegel = himmel(normalize(R), normalize(uSun), uDrift);
        #endif
        vec3 deep = vec3(0.012, 0.075, 0.12);
        vec3 shallow = vec3(0.035, 0.24, 0.30);
        // Streulicht im Wasser: Wellenkämme, die Licht durchlassen, schimmern grünlich
        float sss = pow(max(dot(V, -normalize(uSun + vec3(0.0, -0.4, 0.0))), 0.0), 3.0) * max(vWorld.y, 0.0) * 6.0;
        vec3 col = mix(shallow, deep, clamp(1.0 - ndv, 0.0, 1.0)) + vec3(0.05, 0.2, 0.17) * sss;
        col *= TAGLICHT;
        col = mix(col, spiegel, clamp(fres * 1.15, 0.0, 1.0));
        vec3 H = normalize(uSun + V);
        #ifdef WELLENBILD
          // Glanzlicht wird mit der Rauheit breiter und schwächer, statt zu flimmern
          float breit = 1.0 + 300.0 * rau;
          col += vec3(1.0, 0.95, 0.85) * pow(max(dot(n, H), 0.0), 600.0 / breit) * 4.0 / breit * SONNE;
        #else
        col += vec3(1.0, 0.95, 0.85) * pow(max(dot(n, H), 0.0), 600.0) * 4.0 * SONNE;
        #endif
        col += vec3(1.0, 0.95, 0.85) * pow(max(dot(n, H), 0.0), 60.0) * BAHN * SONNE;
        #ifdef WELLENBILD
          // Schaum nur bei Wind, auf steilen Vorderseiten und in Böen
          float foam = smoothstep(0.05, 0.09, uWave) * smoothstep(1.5, 2.6, -dot(grob.xy + fein.xy * 0.6, wr) + vBoe - 0.5) * 0.55;
        #else
        // Schaumkämme, wo die Welle sich zusammenschiebt (Jacobi-Determinante), dazu feiner Schaum im Rauschen
        float kamm = smoothstep(0.92, 0.6, vJac) * (0.6 + 0.4 * noise(q * 3.0 + uTime));
        float foam = smoothstep(0.8, 0.96, noise(q * 0.6 + vec2(uTime * 0.2, 0.0))) * 0.06 + kamm * 0.5;
        #endif
        col = mix(col, vec3(0.9, 0.94, 0.96) * TAGLICHT, clamp(foam, 0.0, 0.8));
      #else
        vec3 n = normalize(nw + vec3(noise(q * 1.7 + uTime * 0.4) - 0.5, 0.0, noise(q * 1.9 - uTime * 0.3) - 0.5) * 0.18);
        float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0);
        vec3 deep = vec3(0.01, 0.09, 0.16);
        vec3 shallow = vec3(0.04, 0.32, 0.42);
        #ifdef ABEND
          vec3 sky = vec3(0.80, 0.47, 0.40);
        #else
          vec3 sky = vec3(0.62, 0.78, 0.92) * TAGLICHT;
        #endif
        vec3 col = mix(shallow, deep, clamp(fres * 1.2, 0.0, 1.0));
        col *= TAGLICHT;
        col = mix(col, sky, fres * 0.85);
        vec3 H = normalize(uSun + V);
        float spec = pow(max(dot(n, H), 0.0), 220.0);
        col += vec3(1.0, 0.95, 0.85) * spec * 2.5 * SONNE;
        // feine Gischtlinien
        float foam = smoothstep(0.78, 0.95, noise(q * 0.6 + vec2(uTime * 0.2, 0.0))) * 0.12;
        col += foam * TAGLICHT;
      #endif
        #ifdef SCHWELL
          // Flanke zur Sonne heller, abgewandte dunkler: Von oben sind die flachen Wellen sonst kaum zu sehen (nur Darstellung)
          col *= 1.0 + clamp(dot(vec2(-sw.y, sw.z), normalize(uSun.xz)) * 3.0, -0.4, 0.5);
        #endif
        #ifdef SEEGANG
          col *= 1.0 + clamp(dot(vec2(-sg.y, sg.z), normalize(uSun.xz)) * 3.0, -0.4, 0.45);
          // Schaumkämme auf den höchsten Wellen (nur Darstellung)
          float spitze = smoothstep(1.3, 2.1, sg.x / max(uSee[1].z, 0.01)) * smoothstep(0.35, 0.75, noise(q * vec2(0.9, 1.3)) * 0.6 + noise(q * 4.0) * 0.4);
          col = mix(col, vec3(0.9, 0.94, 0.96) * TAGLICHT, spitze * 0.75);
        #endif
        #ifdef NACHT
          // Lichtfleck der Handlampe: Das meiste spiegelt Wasser weg, ein wenig streut es zurück, dazu Glitzern
          if (uLampe.w > 0.0) {
            vec3 zur = vWorld - uLampe.xyz; float ld = length(zur); zur /= ld;
            float kegel = smoothstep(0.9885, 0.9965, dot(zur, uLampeNach)) * (1.0 - smoothstep(35.0, 55.0, ld)) / (1.0 + ld * 0.09);
            float glitzer = pow(max(dot(n, normalize(V - zur)), 0.0), 90.0);
            col += kegel * (vec3(0.05, 0.13, 0.13) * (0.75 + 0.5 * noise(q * 2.5 + uTime * 0.3)) + vec3(0.9, 0.95, 1.0) * glitzer * 1.5);
          }
        #endif
        // Gitter für Maßstab (Meter) dezent
        vec2 g = abs(fract(vWorld.xz / 5.0) - 0.5);
        float grid = (1.0 - smoothstep(0.0, 0.02, min(g.x, g.y))) * 0.06 * (1.0 - smoothstep(10.0, 40.0, vDist));
        col += grid * TAGLICHT;
        float alpha = mix(uOpacity, 0.97, fres);
        alpha *= 1.0 - smoothstep(200.0, 290.0, vDist);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  const setFotoreal = (an: boolean) => {
    if (('FOTOREAL' in mat.defines) === an) return;
    if (an) mat.defines.FOTOREAL = ''; else delete mat.defines.FOTOREAL;
    mat.needsUpdate = true;
  };
  const setWellenbild = (an: boolean) => {
    if (('WELLENBILD' in mat.defines) === an) return;
    if (an) { uniforms.tWellen.value ??= wellenBild(); mat.defines.WELLENBILD = ''; } else delete mat.defines.WELLENBILD;
    mat.needsUpdate = true;
  };
  const setWolken = (an: boolean) => {
    if (('OHNE_WOLKEN' in mat.defines) === !an) return;
    if (an) delete mat.defines.OHNE_WOLKEN; else mat.defines.OHNE_WOLKEN = '';
    mat.needsUpdate = true;
  };
  const setZeit = (z: Zeit) => {
    delete mat.defines.NACHT; delete mat.defines.ABEND;
    if (z !== 'tag') mat.defines[z === 'nacht' ? 'NACHT' : 'ABEND'] = '';
    mat.needsUpdate = true;
  };
  const setSpiegel = (tex: THREE.Texture | null, m: THREE.Matrix4) => {
    uniforms.tSpiegel.value = tex;
    uniforms.uSpiegelMat.value = m;
    if (('SPIEGEL' in mat.defines) === !!tex) return;
    if (tex) mat.defines.SPIEGEL = ''; else delete mat.defines.SPIEGEL;
    mat.needsUpdate = true;
  };
  const setSchwell = (s: SchwellWerte[]) => {
    for (let i = 0; i < 2; i++) {
      if (!s[i]) { uniforms.uSchiffMass.value[i].set(0, 0, 0); continue; }
      uniforms.uSchiffLage.value[i].fromArray(s[i].lage);
      uniforms.uSchiffMass.value[i].fromArray(s[i].mass);
      uniforms.uSchiffStrecke.value[i].fromArray(s[i].strecke);
    }
    if (('SCHWELL' in mat.defines) === s.length > 0) return;
    if (s.length) mat.defines.SCHWELL = ''; else delete mat.defines.SCHWELL;
    mat.needsUpdate = true;
  };
  const setSeegang = (s: SeeWerte | null) => {
    s?.wellen.forEach((w, i) => uniforms.uSee.value[i].fromArray(w));
    if (s) { uniforms.uSeeMole.value.fromArray(s.mole); uniforms.uSeeEnden.value.fromArray(s.enden); }
    if (('SEEGANG' in mat.defines) === !!s) return;
    if (s) mat.defines.SEEGANG = ''; else delete mat.defines.SEEGANG;
    mat.needsUpdate = true;
  };
  // Wasser der anderen Bereiche einer Schleuse auf eigener Höhe: dasselbe Netz und Material, je Bereich ein Kind des Hauptwassers
  const hoehen: [number, number, number] = [0, 0, 0], zusatz = [0, 1, 2].map((i) => {
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 2; m.visible = false; m.frustumCulled = false;
    m.onBeforeRender = () => { uniforms.uStufeZeige.value.set(+(i === 0), +(i === 1), +(i === 2)); mat.uniformsNeedUpdate = true; };
    mesh.add(m); return m;
  });
  const gleich = (i: number) => Math.abs(hoehen[i]) < 1e-3;
  const vorHauptwasser = () => { if (!('STUFEN' in mat.defines)) return; uniforms.uStufeZeige.value.set(+gleich(0), +gleich(1), +gleich(2)); mat.uniformsNeedUpdate = true; };
  const setStufenHoehen = (d: [number, number, number]) => {
    d.forEach((v, i) => { hoehen[i] = v; zusatz[i].position.y = v; zusatz[i].visible = 'STUFEN' in mat.defines && !gleich(i); });
  };
  const setStufen = (k: { x: number; y: number; psi: number; l: number; w: number } | null) => {
    if (k) { uniforms.uStufe.value.set(k.x, k.y, Math.cos(k.psi), Math.sin(k.psi)); uniforms.uStufeMass.value.set(k.l, k.w); }
    if (('STUFEN' in mat.defines) !== !!k) { if (k) mat.defines.STUFEN = ''; else delete mat.defines.STUFEN; mat.needsUpdate = true; }
    setStufenHoehen([0, 0, 0]);
  };
  return { mesh, uniforms, setFotoreal, setWellenbild, setZeit, setWolken, setSpiegel, setSchwell, setSeegang, setWeite, setStufen, setStufenHoehen, vorHauptwasser };
}
