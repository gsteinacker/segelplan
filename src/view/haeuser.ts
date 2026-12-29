import * as THREE from 'three';
import { hoeheAt, imTurm, imWahrzeichen, type Haeuser3d, type Harbor, type Hausland } from '../hafen/harbor';
import { FENSTERLICHT, istHalle, satteldach } from './mauerwerk';
import { mitSichtkegel, nurAussen } from './sichtkegel';
import { gekappt, walmdach } from './walmdach';
import { baueHauszeilen, hinterZeile } from './hauszeile';
import { MUSTER } from './fassade';

// Landestypische Häuser in echten Häfen (ADR 0029). Echt sind Umriss und Lage, in den Niederlanden auch Dachform, Höhe und Baujahr (3DBAG).
// Farben, Fenster, Türen und Läden sind erfunden, nach Faustregeln für das Land. Geschosszahlen in Dänemark und Kroatien sind geschätzt und
// gelten nur im Bild: Windabdeckung und Kollision rechnen mit den Höhen aus dem Hafen weiter.
// Alle Häuser eines Hafens stecken in zwei Netzen (Wände, Dächer), der Stil steht an jeder Ecke: zwei Zeichenaufrufe statt vierzig.

type P = [number, number];
export type P3 = [number, number, number];

interface Stil {
  /** Ziegel oder Putz */
  ziegel: boolean;
  /** Fenster: Breite, Höhe, Achsabstand; Geschosshöhe (m) */
  fenster: [number, number, number, number];
  /** Anteil der Fenster mit Läden; Scheiben nebeneinander und übereinander */
  laeden: number; scheiben: [number, number];
  wand: string[]; dach: string[]; sockel: string; laden: string; tuer: [string, string]; rahmen: string;
}
const STILE = {
  // vor 1850: dunkler Backstein, hohe Schiebefenster mit vielen Scheiben, einzelne Läden
  nlAlt: { ziegel: true, fenster: [1.15, 1.95, 2.3, 3.1], laeden: 0.35, scheiben: [3, 4], wand: ['#7a4334', '#6b3a2e', '#87503c', '#74463a', '#8d5a43', '#e6e0d2'], dach: ['#a8563a', '#9c4a33', '#4a4b4d', '#b0603f'], sockel: '#4a4642', laden: '#1f4a35', tuer: ['#17402e', '#1c3550'], rahmen: '#e8e5da' },
  nlMitte: { ziegel: true, fenster: [1.1, 1.8, 2.5, 3.1], laeden: 0, scheiben: [2, 2], wand: ['#8a4a36', '#96553d', '#7d4a3c', '#a06a4c', '#8f5744'], dach: ['#a8563a', '#8f4731', '#505154'], sockel: '#55504a', laden: '#1f4a35', tuer: ['#17402e', '#3b2a22'], rahmen: '#e8e5da' },
  // ab 1945: hellerer Stein, breite Fenster
  nlNeu: { ziegel: true, fenster: [1.9, 1.5, 3.4, 2.8], laeden: 0, scheiben: [2, 1], wand: ['#a87a5a', '#b08a68', '#98654c', '#8a6a58'], dach: ['#5a4a44', '#8a4c38', '#4b4c4e'], sockel: '#6a645c', laden: '#444444', tuer: ['#2c4a5a', '#7d7a72'], rahmen: '#e8e5da' },
  // Dänemark: gekalkt oder verputzt, schwarzer Sockel, rote Pfannen, farbige Türen
  dk: { ziegel: false, fenster: [0.95, 1.2, 2.1, 2.6], laeden: 0, scheiben: [2, 3], wand: ['#d9a441', '#e3b75c', '#f1ece0', '#c9795a', '#efe6d2', '#d98f6a', '#b9c4c4', '#e8c987'], dach: ['#a94f33', '#b45a3a', '#9a4630'], sockel: '#23211f', laden: '#444444', tuer: ['#1f5a4a', '#24476b'], rahmen: '#eeece4' },
  // Istrien und Kvarner: verwitterter Putz, Läden, Fenster mit Steinrahmen, flach geneigte Ziegeldächer
  hr: { ziegel: false, fenster: [0.85, 1.45, 2.4, 2.9], laeden: 0.8, scheiben: [2, 2], wand: ['#e2bd84', '#d99f78', '#ead9b4', '#cf8f6c', '#e6cfa2', '#d8b58e', '#c9a58a', '#efe3c8'], dach: ['#b87850', '#a9643f', '#c08a62'], sockel: '#a89c86', laden: '#4a6654', tuer: ['#4a3626', '#3f5f4a'], rahmen: '#cbc0a8' },
  // dänische Kaufmannshäuser am Kai: höhere Geschosse und Fenster; Farben kommen aus der Hauszeile
  dkStadt: { ziegel: false, fenster: [1, 1.6, 2.15, 3], laeden: 0, scheiben: [2, 3], wand: ['#e8c987'], dach: ['#a94f33'], sockel: '#4a4845', laden: '#444444', tuer: ['#1f5a4a', '#24476b'], rahmen: '#f2f0ea' },
  dkZiegel: { ziegel: true, fenster: [1.1, 1.5, 2.3, 3], laeden: 0, scheiben: [2, 1], wand: ['#b0523a'], dach: ['#a94f33'], sockel: '#5a3a30', laden: '#444444', tuer: ['#3a3f42', '#5a3a30'], rahmen: '#f0eee8' },
  // Fachwerk nach Fotos aus Faaborg (Holkegade, Nygade; commons.wikimedia.org, gesehen 2026-12-27): dunkle Balken, Felder in Ocker, Orange und Weiß. Die Balken zeichnet der Shader, sie kosten kein Dreieck
  dkFach: { ziegel: false, fenster: [0.95, 1.2, 2.1, 2.6], laeden: 0, scheiben: [2, 3], wand: ['#e0ae4e', '#d9803f', '#efe8d6', '#e6bd68', '#cf6f3c', '#efe8d6'], dach: ['#a94f33', '#b45a3a', '#9a4630'], sockel: '#23211f', laden: '#444444', tuer: ['#1f5a4a', '#5a2a22'], rahmen: '#eeece4' },
  // Norddeutschland: roter Klinker oder heller Putz, weiße Sprossenfenster, rote und anthrazitfarbene Pfannen (sanier.de, fertighaus.de, gelesen 2026-12-28; Farbtöne und Verteilung geschätzt)
  de: { ziegel: true, fenster: [1.15, 1.35, 2.5, 2.8], laeden: 0, scheiben: [2, 2], wand: ['#96503c', '#8a4636', '#a5604a', '#efeae0', '#9c5a42', '#e8dfca', '#7f4538', '#dcd9d0'], dach: ['#a65a3c', '#4b4c4f', '#945039', '#b06545', '#55504e'], sockel: '#4d4843', laden: '#2f4d3c', tuer: ['#27493a', '#2b415c'], rahmen: '#f0eee8' },
  // große Häuser ab etwa 1950: breite Fenster, glatte Fassaden, Flachdach mit Attika
  deNeu: { ziegel: true, fenster: [1.9, 1.5, 3, 3], laeden: 0, scheiben: [2, 1], wand: ['#e4e1d9', '#a8674f', '#d3cfc4', '#8d5341', '#c9c4b6', '#eceae4'], dach: ['#6c6d6c', '#77766f'], sockel: '#6a6762', laden: '#444444', tuer: ['#3a4347', '#59605f'], rahmen: '#d9dbd9' },
  // Fachwerk an der Unterelbe: dunkle Balken, Felder aus Backstein oder hell gestrichen (Farben geschätzt)
  deFach: { ziegel: true, fenster: [0.95, 1.25, 2.1, 2.7], laeden: 0, scheiben: [2, 3], wand: ['#9a5540', '#efeae0', '#a86048', '#e9e0cc', '#8f4a38'], dach: ['#a65a3c', '#945039', '#b06545'], sockel: '#4d4843', laden: '#2f4d3c', tuer: ['#27493a', '#5a2a22'], rahmen: '#f0eee8' },
} satisfies Record<string, Stil>;
type StilName = keyof typeof STILE;
const NAMEN = Object.keys(STILE) as StilName[];
const nachJahr = (jahr: number): StilName => (jahr > 0 && jahr < 1850 ? 'nlAlt' : jahr > 0 && jahr < 1945 ? 'nlMitte' : 'nlNeu');

/** Dachneigung gegenüber `satteldach` (gut 40°): Dänemark steiler, Mittelmeer flach (Faustregel) */
const NEIGUNG: Record<Hausland, number> = { dk: 1.15, nl: 1.1, hr: 0.5, de: 1.2 };
/** Verwinkelte und breite Häuser. Kroatien: verwinkelte und breite Häuser tragen flache Walmdächer, so geneigt wie die Satteldächer. Große Hallen und Hotels, oder wo der First
 *  zu hoch würde, bleiben flach (Faustregel). In Dänemark und Deutschland steiler,
 *  zu hohe oben abgeplattet. In den Niederlanden sind die Dächer vermessen */
const WALM: Partial<Record<Hausland, { neigung: number; grund: number; first: number; /** höchste Ecken; was höher würde als first, wird oben abgeplattet */ ecken?: number }>> = { hr: { neigung: 0.45, grund: 1200, first: 5 }, dk: { neigung: 0.85, grund: 2500, first: 5.5, ecken: 200 }, de: { neigung: 0.9, grund: 2500, first: 5.5, ecken: 200 } };
/** Großer Neubau mit echtem Flachdach (Deutschland): laut Karte (dach 0, scripts/import-dachform.ts), ohne Angabe als Faustregel ab 400 m² und vier Geschossen. Kein Mangel, siehe scripts/hafen-maengel.ts */
export const neubau = (land: Hausland | undefined, grund: number, hoch: number, dach?: number) => land === 'de' && (dach === undefined || (dach === 1 && hoch > 18) /* hohes Kontorhaus */ ? grund >= 400 && hoch >= 12 : dach === 0);
/** Bekommt ein verwinkeltes oder breites Haus ein geneigtes Dach? Auch für scripts/hafen-maengel.ts */
export function walmFuer(land: Hausland, p: [number, number][], grund: number, hoch: number, dach?: number): P3[][] | null {
  const wm = WALM[land]; if (!wm || grund > wm.grund || (wm.ecken && hoch > 18) || neubau(land, grund, hoch, dach)) return null;
  return walmdach(p, dach === 2 ? 1.25 : wm.neigung, 0.3, wm.ecken);
}
/** Höhe, die der Import ohne Angabe einträgt (scripts/import-harbors.ts): nur dann werden Geschosse geschätzt */
const OHNE_ANGABE = 6.5;

const zufall = (k: number) => { const v = Math.sin(k * 91.7 + 3.1) * 43758.5; return v - Math.floor(v); };
const wahl = <T,>(l: readonly T[], k: number) => l[Math.floor(zufall(k) * l.length)];

/** vWand: Lage auf der Wand, Wandlänge, Höhe über Boden, Traufhöhe (m); vStil: Stil, Zufallszahl des Hauses */
const WAND = /* glsl */ `
  vec3 c = diffuseColor.rgb; matt = 0.92;
  int id = int(vStil.x + 0.5); vec4 fe = FENSTER[id], ar = ART[id];
  vec2 q = vec2(vWand.x, vWand.z), px = fwidth(q) + 1e-4; float traufe = vWand.w;
  bool ziegel = ar.x > 0.5 && dot(c, vec3(0.33)) < 0.45; // helle Häuser in Holland sind geschlämmt
  if (ziegel) {
    vec2 st = q / vec2(0.23, 0.066); st.x += 0.5 * mod(floor(st.y), 2.0);
    vec2 rd = min(fract(st), 1.0 - fract(st)) * vec2(0.23, 0.066);
    float fuge = max(1.0 - smoothstep(0.005, 0.005 + px.x, rd.x), 1.0 - smoothstep(0.005, 0.005 + px.y, rd.y)), weg = smoothstep(0.02, 0.05, px.y);
    c = mix(c * (0.75 + 0.5 * mix(hz(floor(st)), 0.5, weg)), vec3(0.5, 0.47, 0.42), mix(fuge, 0.2, weg) * 0.6);
  } else {
    c *= 0.92 + 0.13 * rz(q * 1.3) - 0.05 * rz(q * 7.0);
    if (id == HR) c = mix(c, vec3(0.52, 0.47, 0.4), 0.4 * smoothstep(0.62, 0.8, rz(q * vec2(0.5, 0.8) + vStil.y * 40.0))); // abgeplatzt, ausgeblichen
  }
  // Zufallszahl des Hauses in festen Stufen: Rundungsfehler von Bildpunkt zu Bildpunkt ließen sonst einzelne Fenster in Strichen flimmern
  float saat = floor(vStil.y * 211.0) / 211.0;
  c *= 0.88 + 0.16 * rz(q * 0.6 + vStil.y * 9.0);
  c *= 1.0 - 0.22 * smoothstep(0.7, 0.0, traufe - q.y) * step(q.y, traufe);                       // Schatten unter der Traufe
  c = mix(c, SOCKEL[id], (1.0 - smoothstep(0.42 - px.y, 0.42 + px.y, q.y)) * 0.9);
  if (id <= NL_MITTE) c = mix(c, vec3(0.78, 0.76, 0.7), streifen(q.y, traufe - 0.28, traufe - 0.02, px.y)); // Holzgesims
  // Schmale Wände bekommen ein schmaleres Fenster statt keins; im Giebel über der Traufe sitzt eins in der Mitte, wo die Dachschräge Platz lässt
  bool giebel = q.y > traufe && vWand.y > (id == HR ? 8.0 : 5.2);
  float fb = min(fe.x, vWand.y - 0.45), achsen = giebel ? 1.0 : max(1.0, floor((vWand.y - fe.x - 0.35) / fe.z) + 1.0), reihen = max(1.0, floor((traufe + 0.1) / fe.w));
  if (vWand.y > 1.1 && traufe > 2.2 && (giebel || q.y < traufe)) {
    float breit = vWand.y / achsen, i = clamp(floor(q.x / breit), 0.0, achsen - 1.0), j = giebel ? reihen : clamp(floor(q.y / fe.w), 0.0, reihen - 1.0);
    vec2 l = vec2(q.x - (i + 0.5) * breit, q.y - (giebel ? traufe : j * fe.w)), zelle = vec2(breit, fe.w);
    float z = hz(vec2(i + floor(vWand.y * 7.0) + saat * 31.0, j)), hoch = fe.y * (j > 0.5 && id <= NL_MITTE ? 0.82 : 1.0), unten = min(0.85, fe.w - hoch - 0.35);
    if ((id == FACH || id == DE_FACH) && !giebel) {
      // Ständer neben den Fenstern und zwischen den Achsen, Riegel an Schwelle, Brüstung, Sturz und Geschoss
      float dx = min(abs(abs(l.x) - fe.x * 0.5 - 0.17), breit * 0.5 - abs(l.x)), dy = min(min(l.y, abs(fe.w - l.y)), min(abs(l.y - 0.72), abs(l.y - 0.98 - fe.y)));
      float holz = max(linie(dx, 0.075, px.x, 0.2, 1.0), linie(dy, 0.075, px.y, 0.25, 1.0));
      c = mix(c, (vStil.y > 0.82 ? vec3(0.2, 0.035, 0.025) : vec3(0.03, 0.024, 0.02)) * (0.8 + 0.4 * rz(q * vec2(9.0, 9.0))), holz * step(0.42, q.y));
    }
    bool tuer = !giebel && breit > 1.5 && j < 0.5 && (z < 0.22 || (achsen < 1.5 && z < 0.5));
    vec2 a = tuer ? vec2(-0.5, 0.05) : vec2(-fb * 0.5, unten), b = tuer ? vec2(0.5, min(2.3, traufe - 0.3)) : vec2(fb * 0.5, min(unten + hoch, traufe - j * fe.w - 0.3));
    if (giebel) { a = vec2(-0.4, 0.4); b = vec2(0.4, id == HR ? 1.05 : 1.4); }
    if (b.y - a.y > 0.5) { // jede Achse bekommt ein Fenster: einzelne blinde sahen wie Fehler aus
      float rahmen = feld(l, a - 0.1, b + 0.1, px, zelle), innen = feld(l, a, b, px, zelle);
      vec3 laden = LADEN[id] * (0.6 + 0.8 * vStil.y) * (0.7 + 0.3 * mix(step(0.35, fract(l.y * 11.0)), 0.65, smoothstep(0.02, 0.06, px.y)));
      if (!tuer && !giebel && z < ar.y) c = mix(c, laden, feld(vec2(abs(l.x), l.y), vec2(fe.x * 0.5 + 0.08, a.y), vec2(fe.x * 0.98 + 0.08, b.y), px, zelle) * step(fe.x * 1.96 + 0.2, breit));
      c = mix(c, RAHMEN[id], rahmen);
      if (tuer) c = mix(c, mix(TUER_A[id], TUER_B[id], step(0.5, vStil.y)) * (0.8 + 0.25 * step(0.5, fract(l.x * 3.0))), innen);
      else if (id == HR && hz(vec2(i * 3.0 + saat * 17.0, j + 5.0)) < 0.35) c = mix(c, laden, innen); // zugezogen gegen die Sonne
      else {
        vec2 g = (l - a) / (b - a) * ar.zw, gw = px / (b - a) * ar.zw, d = min(fract(g), 1.0 - fract(g));
        float sprosse = max(linie(d.x, 0.05, gw.x, 0.1, 1.0), linie(d.y, 0.05, gw.y, 0.1, 1.0));
        vec3 glas = mix(vec3(0.02, 0.03, 0.045), vec3(0.17, 0.23, 0.28), 0.4 * hz(vec2(i, j) + 3.0) + 0.5 * smoothstep(a.y, b.y, l.y));
        c = mix(c, mix(glas, RAHMEN[id], sprosse), innen);
        matt = mix(0.92, 0.14, innen * (1.0 - sprosse));
        // nachts brennt in gut jedem dritten Fenster Licht
        schein = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.78, 0.5), hz(vec2(i, j) + 31.0)) * innen * (1.0 - sprosse) * step(0.64, hz(vec2(i + floor(vWand.y * 3.0) + saat * 13.0, j) + 21.0));
      }
    }
  }
  diffuseColor.rgb = c;
`;

const DACH = /* glsl */ `
  vec3 c = diffuseColor.rgb; matt = 0.86; float steil = length(vNorm.xz); vec2 q = vOrt.xz;
  if (steil < 0.08) c = mix(c, vec3(0.2), 0.7);  // Flachdach: Dachbahnen
  else {
    vec2 t = normalize(vec2(-vNorm.z, vNorm.x) + 1e-5); q = vec2(dot(vOrt.xz, t), vOrt.y / max(0.2, steil));
    vec2 z = q / vec2(0.24, 0.34), f = fract(z); float weg = smoothstep(0.08, 0.25, fwidth(q.x) + fwidth(q.y));
    float pfanne = (0.72 + 0.4 * sin(f.x * 3.1416)) * mix(0.55, 1.0, smoothstep(0.0, 0.22, f.y)); // jede Reihe wirft Schatten auf die nächste
    c *= mix(pfanne, 0.9, weg) * (0.84 + 0.3 * mix(hz(floor(z)), 0.5, weg));
  }
  c *= 0.84 + 0.26 * rz(q * vec2(0.5, 1.3));
  c = mix(c, vec3(0.13, 0.13, 0.08), 0.25 * smoothstep(0.5, 0.9, rz(q * 0.45)));  // Moos
  diffuseColor.rgb = c;
`;

const rgb = (hex: string) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const tafel = (name: string, f: (s: Stil) => number[], art: 'vec3' | 'vec4') =>
  `const ${art} ${name}[${NAMEN.length}] = ${art}[${NAMEN.length}](${NAMEN.map((n) => `${art}(${f(STILE[n]).map((v) => v.toFixed(4)).join(', ')})`).join(', ')});`;
const TAFELN = [
  tafel('FENSTER', (s) => s.fenster, 'vec4'), tafel('ART', (s) => [+s.ziegel, s.laeden, ...s.scheiben], 'vec4'),
  tafel('SOCKEL', (s) => rgb(s.sockel), 'vec3'), tafel('LADEN', (s) => rgb(s.laden), 'vec3'), tafel('RAHMEN', (s) => rgb(s.rahmen), 'vec3'),
  tafel('TUER_A', (s) => rgb(s.tuer[0]), 'vec3'), tafel('TUER_B', (s) => rgb(s.tuer[1]), 'vec3'),
  `const int HR = ${NAMEN.indexOf('hr')}; const int NL_MITTE = ${NAMEN.indexOf('nlMitte')}; const int FACH = ${NAMEN.indexOf('dkFach')}; const int DE_FACH = ${NAMEN.indexOf('deFach')};`,
].join('\n');

function material(art: 'wand' | 'dach'): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), wand = art === 'wand';
  m.onBeforeCompile = (s) => {
    s.uniforms.uNacht = FENSTERLICHT;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vOrt; varying vec3 vNorm; ${wand ? 'attribute vec4 aWand; attribute vec2 aStil; varying vec4 vWand; varying vec2 vStil;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvOrt = position; vNorm = normal; ${wand ? 'vWand = aWand; vStil = aStil;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOrt; varying vec3 vNorm; uniform float uNacht; vec3 schein = vec3(0.0); ${wand ? `varying vec4 vWand; varying vec2 vStil;\n${TAFELN}` : ''}\n${MUSTER}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${wand ? WAND : DACH}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += schein * uNacht;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = matt;');
  };
  m.customProgramCacheKey = () => `haeuser-${art}`;
  return mitSichtkegel(m); // Häuser dürfen das eigene Boot nicht verdecken
}

/** Sammelt Wände und Dächer; Koordinaten der Simulation (x Ost, y Nord, Höhe) */
export class Netz {
  private w = { p: [] as number[], n: [] as number[], c: [] as number[], wand: [] as number[], stil: [] as number[] };
  private d = { p: [] as number[], n: [] as number[], c: [] as number[] };
  private farbe = new THREE.Color();

  /** senkrechtes Vieleck, von außen gegen den Uhrzeigersinn; k: Nummer des Hauses für den Zufall */
  wand(poly: P3[], boden: number, traufe: number, stil: StilName, k: number, farbe?: string) {
    let nx = 0, ny = 0;
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] + b[2]) * (b[0] - a[0]); });
    const l = Math.hypot(nx, ny); if (l < 1e-3) return;
    nx /= l; ny /= l;
    const u = poly.map((v) => -v[0] * ny + v[1] * nx), u0 = Math.min(...u), lang = (Math.round((Math.max(...u) - u0) * 7 - 0.5) + 0.5) / 7 /* auf halbe Stufen, sonst springt floor(lang * 7) im Shader */, kontur = poly.map((v, i) => new THREE.Vector2(u[i] - u0, v[2]));
    this.farbe.set(farbe ?? wahl(STILE[stil].wand, k));
    const { r, g, b } = this.farbe, id = NAMEN.indexOf(stil), z = zufall(k + 7);
    for (const [i0, i1, i2] of THREE.ShapeUtils.triangulateShape(kontur, [])) {
      const [a, e, f] = [kontur[i0], kontur[i1], kontur[i2]], links = (e.x - a.x) * (f.y - a.y) - (e.y - a.y) * (f.x - a.x) > 0;
      for (const i of links ? [i0, i1, i2] : [i0, i2, i1]) {
        const v = poly[i];
        this.w.p.push(v[0], v[2], -v[1]); this.w.n.push(nx, 0, -ny); this.w.c.push(r, g, b);
        this.w.wand.push(u[i] - u0, lang, v[2] - boden, traufe - boden); this.w.stil.push(id, z);
      }
    }
  }

  /** Dachfläche: im Grundriss zerlegt, Dächer stehen nie ganz senkrecht. Eine Neigung für die ganze Fläche, sonst springen die Pfannen an den Dreiecken */
  dach(poly: P3[], farbe: string) {
    const { r, g, b } = this.farbe.set(farbe), n = new THREE.Vector3();
    poly.forEach((a, i) => { const e = poly[(i + 1) % poly.length]; n.x += (a[1] - e[1]) * (a[2] + e[2]); n.z -= (a[2] - e[2]) * (a[0] + e[0]); n.y += (a[0] - e[0]) * (a[1] + e[1]); });
    if (n.lengthSq() < 1e-6) return;
    n.normalize(); if (n.y < 0) n.negate();
    for (const t of poly.length === 3 ? [[0, 1, 2]] : THREE.ShapeUtils.triangulateShape(poly.map((v) => new THREE.Vector2(v[0], v[1])), [])) {
      const [a, e, f] = t.map((i) => poly[i]), links = (e[0] - a[0]) * (f[1] - a[1]) - (e[1] - a[1]) * (f[0] - a[0]) > 0;
      for (const v of links ? [a, e, f] : [a, f, e]) { this.d.p.push(v[0], v[2], -v[1]); this.d.n.push(n.x, n.y, n.z); this.d.c.push(r, g, b); }
    }
  }

  bauen(gruppe: THREE.Group) {
    const netz = (o: { p: number[]; n: number[]; c: number[] }, art: 'wand' | 'dach') => {
      if (!o.p.length) return;
      const g = new THREE.BufferGeometry(), f = (name: string, werte: number[], k: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(werte, k));
      f('position', o.p, 3); f('normal', o.n, 3); f('color', o.c, 3);
      if (art === 'wand') { f('aWand', this.w.wand, 4); f('aStil', this.w.stil, 2); }
      const m = new THREE.Mesh(g, material(art));
      m.castShadow = m.receiveShadow = true; nurAussen(m);
      gruppe.add(m);
    };
    netz(this.w, 'wand'); netz(this.d, 'dach');
  }
}

const flaeche = (p: P[]) => p.reduce((s, [ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; return s + ax * by - bx * ay; }, 0) / 2;
function innen(p: P[], x: number, y: number) {
  let r = false;
  p.forEach(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) r = !r; });
  return r;
}

/** Bildhöhe eines Hauses über Boden: Angabe aus der Karte, sonst Geschosse nach Land und Grundfläche geschätzt */
function bildhoehe(h: number, grund: number, land: Hausland, geschosse: [number, number], k: number): number {
  if (Math.abs(h - OHNE_ANGABE) > 0.05 || grund > 600) return h;   // Hallen bleiben, wie sie sind
  if (grund < 25) return 3;                                         // Schuppen, Garagen
  const n = geschosse[0] + Math.floor(zufall(k + 50) * (geschosse[1] - geschosse[0] + 1)), stock = STILE[land === 'nl' ? 'nlMitte' : land].fenster[3];
  return (grund < 50 ? Math.min(n, 2) : n) * stock + (land === 'hr' ? 1 : 2.4);
}

/** In Dörfern (ein Geschoss) sind breite Häuser Scheunen und Ställe: flacher geneigtes Dach mit First statt einer Plattform (Faustregel); sehr breite Hallen bleiben oben flach */
const dorfdach = (dach: P3[][], hoch: number, first: number): P3[][] => hoch <= 2 * first ? dach.map((t) => t.map(([x, y, z]): P3 => [x, y, (z * first) / hoch])) : gekappt(dach, first);

/** Gewinkeltes oder breites Haus eines Dorfs mit eigenen Farben (harborView.ts): Dachflächen über der Traufe, Punkte in Kartenrichtung; null, wo es flach bleibt */
export function dorfWalm(umriss: [number, number][]): THREE.BufferGeometry[] | null {
  const wm = WALM.dk!, f = flaeche(umriss), w = Math.abs(f) > wm.grund ? null : walmdach(f > 0 ? umriss : [...umriss].reverse(), wm.neigung, 0.3, wm.ecken);
  if (!w) return null;
  const hoch = Math.max(...w.flat().map((v) => v[2]));
  return (hoch <= wm.first ? w : dorfdach(w, hoch, wm.first)).map((t) => {
    const g = new THREE.BufferGeometry(), dreiecke = THREE.ShapeUtils.triangulateShape(t.map(([x, y]) => new THREE.Vector2(x, y)), []);
    g.setAttribute('position', new THREE.Float32BufferAttribute(dreiecke.flatMap((d) => d.flatMap((i) => [t[i][0], t[i][2], -t[i][1]])), 3));
    g.computeVertexNormals();
    return g;
  });
}

/** Häuser aus den Umrissen der Karte */
/** Werkhalle statt Wohnhaus (Faustregel): über 4000 m², höchstens 10 m hoch und so tief, dass innen kein Tageslicht ankäme (Werften in Lemwerder).
 *  Nicht in Kroatien, dort sind solche Umrisse Hotels. Farben der Blechwände erfunden */
const HALLENWAND = ['#dad6ca', '#d2cbbb', '#c9c8bf', '#c3bdae'];
const werkhalle = (p: P[], hoch: number, land: Hausland) => land !== 'hr' && hoch <= 10 && Math.abs(flaeche(p)) > 4000 && (2 * Math.abs(flaeche(p))) / p.reduce((u, [x, y], i) => u + Math.hypot(p[(i + 1) % p.length][0] - x, p[(i + 1) % p.length][1] - y), 0) >= 26;

export function haeuserAusUmriss(h: Harbor, land: Hausland, geschosse: [number, number]): THREE.Group {
  const gruppe = new THREE.Group(), netz = new Netz();
  gruppe.name = 'haeuser';
  [...h.buildings, ...(h.stadt ?? [])].forEach((b, k) => {
    if (!b.pts || b.pts.length < 3) return;
    const mx = b.pts.reduce((q, v) => q + v[0], 0) / b.pts.length, my = b.pts.reduce((q, v) => q + v[1], 0) / b.pts.length;
    if (h.wahrzeichen?.some((w) => imWahrzeichen(w, mx, my))) return; // dort steht das eigens gebaute Wahrzeichen
    const f = flaeche(b.pts), p = f > 0 ? b.pts : [...b.pts].reverse(), boden = b.boden ?? 1.3;
    const eigen = !!b.halle, halle = eigen || (b.halle !== false && (werkhalle(p, b.h - boden, land) || ((land === 'de' || land === 'dk') && b.h - boden <= 9 && istHalle(p)))), top = boden + (hinterZeile(h, (x, y) => innen(p, x, y)) ? 5.5 : bildhoehe(b.h - boden, Math.abs(f), land, geschosse, k)), stil: StilName = halle ? 'dkStadt' : land === 'nl' ? wahl(['nlAlt', 'nlMitte', 'nlNeu'] as const, k + 90) : neubau(land, Math.abs(f), top - boden, b.dach) ? 'deNeu' : (land === 'de' ? top - boden < 11 : land === 'dk' && !b.fest) && Math.abs(f) < 260 && Math.abs(f) > 30 && zufall(k + 130) < (h.fachwerk ?? 0) ? (land === 'de' ? 'deFach' : 'dkFach') : land;
    const wm = WALM[land], flach = h.umgebung?.flach.some(([x, y]) => innen(p, x, y)), kirche = b.dach === 2 && !eigen, s = flach || b.zelt || eigen || kirche || (b.dach === 0 && land === 'de') ? null : satteldach(p, top);
    const w0 = s || flach || eigen ? null : walmFuer(land, p, Math.abs(f), top - boden, b.dach), hoch = w0 ? Math.max(...w0.flat().map((v) => v[2])) : 0,
      walm = !wm || hoch <= (kirche ? 16 : wm.first) ? w0 : !wm.ecken ? null : geschosse[1] === 1 ? dorfdach(w0!, hoch, wm.first) : gekappt(w0!, kirche ? 16 : wm.first);
    const traufe = s ? s.traufe : top - (walm ? 1 : 0.25), dach = halle && !eigen ? '#6d7476' : b.fest && stil !== 'deNeu' ? b.roof : wahl(STILE[stil].dach, k + 500), wand = kirche ? '#93503c' : halle && !eigen ? wahl(HALLENWAND, k + 300) : b.fest && stil !== 'deFach' ? b.color : undefined, fuss = boden - 0.05;
    p.forEach(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; if (Math.hypot(bx - ax, by - ay) > 0.05) netz.wand([[ax, ay, fuss], [bx, by, fuss], [bx, by, traufe], [ax, ay, traufe]], boden, halle || kirche ? boden : traufe /* ohne Fenster */, stil, k, wand); });
    // Kirche: schmale hohe Fenster, alle rund 5 m (Faustregel)
    if (kirche) p.forEach(([ax, ay], i) => {
      const [bx, by] = p[(i + 1) % p.length], l = Math.hypot(bx - ax, by - ay), n = Math.floor(l / 5), tx = (bx - ax) / l, ty = (by - ay) / l, u = boden + 0.22 * (traufe - boden), o = boden + 0.86 * (traufe - boden);
      for (let j = 0; j < n; j++) { const m = (l * (j + 0.5)) / n, q = (d: number, z: number): P3 => [ax + tx * (m + d) + ty * 0.06, ay + ty * (m + d) - tx * 0.06, z]; netz.wand([q(-0.75, u), q(0.75, u), q(0.75, o), q(-0.75, o)], boden, boden, stil, k, '#30363c'); }
    });
    // Schornstein am First: vier Wände und ein Deckel je Haus (Dänemark; Lage erfunden)
    const schlot = (x: number, y: number, first: number) => {
      const e = 0.34, o = first + 0.75, q: P[] = [[x - e, y - e], [x + e, y - e], [x + e, y + e], [x - e, y + e]], ton = zufall(k + 140) < 0.3 ? '#e9e5da' : '#9a4a38';
      q.forEach(([ax, ay], i) => { const [bx, by] = q[(i + 1) % 4]; netz.wand([[ax, ay, first - 1.2], [bx, by, first - 1.2], [bx, by, o], [ax, ay, o]], boden, o + 1, 'dkZiegel', k, ton); });
      netz.dach(q.map(([ax, ay]): P3 => [ax, ay, o]), '#3a3735');
    };
    const mitSchlot = h.fachwerk && land === 'dk' && !b.fest && Math.abs(f) > 45 && Math.abs(f) < 500;
    if (walm && mitSchlot) { const s0 = walm.flat().reduce((p0, v) => (v[2] > p0[2] ? v : p0)); schlot(s0[0], s0[1], traufe + s0[2]); }
    if (walm) { for (const t of walm) netz.dach(t.map(([x, y, z]) => [x, y, traufe + z]), dach); return; }
    if (!s) {
      // Neubau: Dachfläche hinter der Attika, darauf ein Aufbau für Aufzug und Lüftung, wo der Schwerpunkt im Umriss liegt
      const neu = stil === 'deNeu', oben = neu ? traufe - 0.6 : traufe; netz.dach(p.map(([x, y]) => [x, y, oben]), dach);
      if (neu && [[-3, -3], [3, -3], [3, 3], [-3, 3]].every(([u, v]) => innen(p, mx + u, my + v))) {
        const q: P[] = [[mx - 2.6, my - 2], [mx + 2.6, my - 2], [mx + 2.6, my + 2], [mx - 2.6, my + 2]];
        q.forEach(([ax, ay], i) => { const [bx, by] = q[(i + 1) % 4]; netz.wand([[ax, ay, oben], [bx, by, oben], [bx, by, oben + 2.6], [ax, ay, oben + 2.6]], oben, oben, 'deNeu', k, '#b9bbb8'); });
        netz.dach(q.map(([x, y]): P3 => [x, y, oben + 2.6]), dach);
      }
      return;
    }
    const g = s.g.getAttribute('position'), ecke = (i: number): P3 => [g.getX(i), -g.getZ(i), traufe + (g.getY(i) - traufe) * NEIGUNG[land]];
    // satteldach: erst vier Dreiecke Dach, dann die beiden Giebel
    for (let i = 0; i < g.count; i += 3) { const t = [ecke(i), ecke(i + 1), ecke(i + 2)]; if (i < 12) netz.dach(t, dach); else netz.wand(t, boden, traufe, stil, k, wand); }
    if (mitSchlot) {
      let oben = ecke(0), auch = ecke(0); for (let i = 0; i < 12; i++) { const v = ecke(i); if (v[2] > oben[2] + 0.01) oben = v; }
      for (let i = 0; i < 12; i++) { const v = ecke(i); if (v[2] > oben[2] - 0.02 && Math.hypot(v[0] - oben[0], v[1] - oben[1]) > Math.hypot(auch[0] - oben[0], auch[1] - oben[1]) * +(auch[2] > oben[2] - 0.02)) auch = v; }
      const t = 0.2 + 0.6 * zufall(k + 150); schlot(oben[0] + (auch[0] - oben[0]) * t, oben[1] + (auch[1] - oben[1]) * t, oben[2]);
    }
    s.g.dispose();
  });
  baueHauszeilen(h, netz, gruppe);
  netz.bauen(gruppe);
  return gruppe;
}

/** Gemessene Häuser (Niederlande); Wahrzeichen, die eigens gebaut sind, werden ausgespart */
export function haeuserGemessen(h: Harbor, daten: Haeuser3d): THREE.Group {
  const gruppe = new THREE.Group(), netz = new Netz();
  gruppe.name = 'haeuser';
  const eigene = (h.wahrzeichen ?? []).filter((w) => w.art === 'leuchtturm' || w.art === 'stadttor');
  daten.haeuser.forEach(([jahr, x, y, e, waende, daecher], k) => {
    const lese = (a: number[]) => a.map((i): P3 => [(x + e[3 * i]) / 10, (y + e[3 * i + 1]) / 10, e[3 * i + 2] / 10]);
    const dach = daecher.map(lese), alle = dach.flat(), mx = alle.reduce((s, v) => s + v[0], 0) / alle.length, my = alle.reduce((s, v) => s + v[1], 0) / alle.length;
    if (!alle.length || eigene.some((w) => Math.hypot(w.x - mx, w.y - my) < w.b * 0.7) || h.wahrzeichen?.some((w) => imWahrzeichen(w, mx, my))) return;
    const boden = 1.3 + Math.min(...alle.map((v) => hoeheAt(h.hoehen, v[0], v[1]))), hebe = (v: P3): P3 => [v[0], v[1], v[2] + boden], tief = Math.min(...alle.map((v) => v[2])), stil = nachJahr(jahr);
    const nah = (h.wahrzeichen ?? []).filter((w) => alle.some((v) => Math.hypot(v[0] - w.x, v[1] - w.y) < 60));
    const frei = (p: P3[]) => {
      if (!nah.length) return true;
      const x = p.map((v) => v[0]), y = p.map((v) => v[1]), breite = Math.hypot(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)) * 0.8;
      return !nah.some((w) => imTurm(w, x.reduce((s, v) => s + v, 0) / p.length, y.reduce((s, v) => s + v, 0) / p.length, breite, Math.max(...p.map((v) => v[2]))));
    };
    for (const a of waende) {
      const w = lese(a); if (!frei(w)) continue;
      const z = w.map((v) => v[2]).sort((p, q) => q - p);
      // Giebel: Fenster nur bis zur Traufe, also bis zur zweithöchsten Ecke, höchstens 3 m über dem tiefsten Dachrand; Neubauten (Wohnblocks) bis oben, Hochhäuser auch unter schrägem Dach
      netz.wand(w.map(hebe), boden, boden + (jahr >= 1960 && (z[0] - z[1] < 0.3 || z[1] > 12) ? z[1] : Math.max(2.4, Math.min(z[1], tief + 3))), stil, k);
    }
    for (const d of dach) if (frei(d)) netz.dach(d.map(hebe), wahl(STILE[stil].dach, k + 500));
  });
  netz.bauen(gruppe);
  return gruppe;
}
