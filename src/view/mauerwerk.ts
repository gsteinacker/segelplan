import * as THREE from 'three';
import { mitSichtkegel } from './sichtkegel';

// Kai, Fassaden und Dächer im Hafenkino: Fugen, Steine, Fenster und Dachpfannen im Shader gerechnet, in Metern und
// Weltkoordinaten. Keine Bilddateien. Fenster und Türen sind erfunden, echt sind nur Umriss und Höhe der Gebäude.

type P = [number, number];

const RAUSCHEN = /* glsl */ `
  varying vec3 vOrt; varying vec3 vWeltN; varying vec4 vWand;
  float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1237)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
  float r2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float matt, nass;
  // Fuge eines Verbands mit versetzten Reihen: 1 = Fuge. Wird sie feiner als ein Bildpunkt, geht sie in den Mittelwert über
  float fuge(vec2 q, vec2 stein, float breit, out vec2 id) {
    vec2 s = q / stein; float reihe = floor(s.y);
    s.x += 0.5 * mod(reihe, 2.0);
    id = vec2(floor(s.x), reihe);
    vec2 f = fract(s), w = fwidth(q) + 1e-4, rand = min(f, 1.0 - f) * stein;
    vec2 l = 1.0 - smoothstep(vec2(breit * 0.5), vec2(breit * 0.5) + w, rand);
    vec2 mittel = vec2(breit) / stein, weg = smoothstep(0.25, 0.7, w / stein);
    l = mix(l, mittel, weg);
    return max(l.x, l.y);
  }
  float feld(vec2 p, vec2 a, vec2 b) { vec2 w = fwidth(p) + 1e-4; vec2 k = smoothstep(a - w, a + w, p) * (1.0 - smoothstep(b - w, b + w, p)); return k.x * k.y; }
  vec2 wandOrt() { vec2 t = normalize(vec2(-vWeltN.z, vWeltN.x) + 1e-5); return vec2(dot(vOrt.xz, t), vOrt.y); }
`;

const KAI = /* glsl */ `
  vec3 farbe = diffuseColor.rgb; vec2 id; matt = 0.94; nass = 0.0;
  if (vWeltN.y > 0.5) {
    // oben: Pflaster, dazwischen Flächen aus gegossenem Beton und Flicken
    float f = fuge(vOrt.xz, vec2(0.24, 0.12), 0.012, id);
    float stein = mix(h2(id), 0.5, smoothstep(0.06, 0.2, fwidth(vOrt.x) + fwidth(vOrt.z)));
    vec3 pflaster = farbe * (0.86 + 0.24 * stein) * (1.0 - 0.45 * f);
    vec2 id3; float g = fuge(vOrt.xz, vec2(3.0, 3.0), 0.03, id3);
    vec3 beton = farbe * vec3(1.02, 1.0, 0.96) * (0.94 + 0.12 * r2(vOrt.xz * 5.0)) * (1.0 - 0.4 * g);
    farbe = mix(pflaster, beton, smoothstep(0.5, 0.54, r2(vOrt.xz * 0.045 + 5.0)));
    farbe *= 0.8 + 0.3 * r2(vOrt.xz * 0.35) + 0.1 * r2(vOrt.xz * 1.9);   // Schmutz, ausgetretene Wege
  } else {
    // Kaimauer: Quader im Verband, oben ein Deckstein aus Beton
    vec2 q = wandOrt(); float f = fuge(q + vec2(0.0, 0.2), vec2(1.3, 0.5), 0.035, id);
    float ton = h2(id);
    farbe *= (0.72 + 0.36 * ton) * (0.85 + 0.3 * r2(q * 6.0)) * mix(vec3(1.0), vec3(1.07, 0.97, 0.88), h2(id + 9.0));
    farbe *= 1.0 - 0.6 * f;
    farbe = mix(farbe, vec3(0.5, 0.49, 0.46) * (0.9 + 0.2 * r2(q * 3.0)), smoothstep(1.04, 1.06, vOrt.y) * 0.9);
    farbe *= 1.0 - 0.3 * smoothstep(0.55, 0.85, r2(vec2(q.x * 2.2, q.y * 0.25)));  // Laufspuren
    // Wasserlinie: nass, dann grüner Bewuchs
    float rand = (r2(q * vec2(2.5, 1.5)) - 0.5) * 0.3;
    nass = 1.0 - smoothstep(0.3, 0.6, vOrt.y + rand);
    farbe *= mix(1.0, 0.5, nass);
    farbe = mix(farbe, vec3(0.045, 0.075, 0.025) * (0.6 + r2(q * 14.0)), (1.0 - smoothstep(0.08, 0.34, vOrt.y + rand)) * 0.85);
  }
  matt = mix(matt, 0.35, nass);
  diffuseColor.rgb = farbe;
`;

/** vWand: Lage auf der Wand (m), Wandlänge, Höhe über Boden, Wandhöhe */
const WAND = /* glsl */ `
  vec3 farbe = diffuseColor.rgb; vec2 id, q = vec2(vWand.x, vWand.z); matt = 0.92; nass = 0.0;
  if (uZiegel > 1.5) {
    // waagerechte Stülpschalung, jedes Brett wirft unten einen Schattenstreifen; helle Eckbretter
    float br = 0.16, y = q.y / br, weg = smoothstep(0.03, 0.1, fwidth(q.y));
    farbe *= mix((0.8 + 0.22 * smoothstep(0.0, 0.3, fract(y))) * (0.96 + 0.08 * h2(vec2(floor(q.x / 3.7), floor(y)))), 0.94, weg);
    farbe *= 0.95 + 0.08 * r2(vec2(q.x * 0.9, q.y * 14.0));
    float ecke = min(q.x, vWand.y - q.x), wx = fwidth(q.x) + 1e-4;
    farbe = mix(farbe, vec3(0.86, 0.85, 0.81), (1.0 - smoothstep(0.13, 0.13 + wx, ecke)) * step(0.5, vWand.y));
  } else if (uZiegel > 0.5) {
    float f = fuge(q, vec2(0.25, 0.077), 0.012, id);
    float ton = mix(h2(id), 0.5, smoothstep(0.04, 0.12, fwidth(q.y)));
    farbe = mix(farbe * (0.72 + 0.5 * ton), vec3(0.55, 0.52, 0.47), f * 0.75);
  } else if (uZiegel < -0.5) {
    // Kalkputz: leicht wolkig, unten etwas dunkler
    farbe *= 0.93 + 0.09 * r2(q * 1.7) + 0.04 * r2(q * 9.0);
  } else {
    // senkrechte Holzschalung mit Deckleisten, Farbe leicht verwittert
    vec2 b = vec2(q.x, 0.0); float f = fuge(vec2(q.x, 0.5), vec2(0.2, 1e3), 0.03, id);
    farbe *= (0.92 + 0.12 * mix(h2(vec2(floor(q.x / 0.2), 4.0)), 0.5, smoothstep(0.06, 0.2, fwidth(q.x)))) * (1.0 - 0.4 * f);
    farbe *= 0.92 + 0.12 * r2(vec2(q.x * 14.0, q.y * 0.8));
  }
  farbe *= 0.86 + 0.2 * r2(q * 0.7);
  farbe = mix(farbe, vec3(0.3, 0.29, 0.27), (1.0 - smoothstep(0.32, 0.36, q.y)) * 0.85);   // Sockel
  farbe *= 1.0 - 0.3 * smoothstep(0.6, 0.0, vWand.w - q.y);                                 // Schatten unter der Traufe
  float stock = 2.9, spalten = floor((vWand.y - 0.6) / 2.5), reihen = max(1.0, floor((vWand.w + 0.2) / stock));
  if (spalten >= 1.0 && vWand.w > 2.1) {
    float breit = vWand.y / spalten, sp = floor(q.x / breit), re = min(reihen - 1.0, floor(q.y / stock));
    vec2 l = vec2((fract(q.x / breit) - 0.5) * breit, q.y - re * stock);
    float z = h2(vec2(sp + floor(vWand.y * 7.0), re)), oben = min(2.15, vWand.w - re * stock - 0.2);
    bool tuer = re < 0.5 && z < 0.2;
    vec2 a = tuer ? vec2(-0.5, 0.05) : vec2(-0.55, 0.95), b = vec2(-a.x, oben);
    float rahmen = feld(l, a - 0.09, b + 0.09), innen = feld(l, a, b);
    if (tuer) {
      vec3 blatt = mix(vec3(0.09, 0.2, 0.16), vec3(0.28, 0.11, 0.07), step(0.1, z)) * (0.85 + 0.2 * step(0.5, fract(l.x * 4.0)));
      farbe = mix(farbe, vec3(0.8, 0.79, 0.75), rahmen); farbe = mix(farbe, blatt, innen);
    } else if (z < 0.9) {
      vec2 w = fwidth(l) + 1e-4;
      float sprosse = max(1.0 - smoothstep(0.025, 0.025 + w.x, abs(l.x)), 1.0 - smoothstep(0.02, 0.02 + w.y, abs(l.y - oben + 0.38)));
      vec3 glas = mix(vec3(0.02, 0.035, 0.05), vec3(0.16, 0.22, 0.28), 0.5 * h2(vec2(sp, re) + 3.0) + 0.5 * smoothstep(a.y, b.y, l.y));
      glas = mix(glas, vec3(0.55, 0.52, 0.46), step(0.72, h2(vec2(sp, re) + 8.0)) * smoothstep(0.3, 0.45, abs(l.x)) * 0.7);  // Gardine
      farbe = mix(farbe, vec3(0.82, 0.81, 0.78), rahmen);
      farbe = mix(farbe, mix(glas, vec3(0.82, 0.81, 0.78), sprosse), innen);
      matt = mix(matt, 0.12, innen * (1.0 - sprosse));
      // nachts brennt in gut jedem dritten Fenster Licht (erfunden wie die Fenster selbst)
      schein = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.78, 0.5), h2(vec2(sp, re) + 31.0)) * innen * (1.0 - sprosse) * step(0.64, h2(vec2(sp + floor(vWand.y * 3.0), re) + 21.0));
    }
  }
  diffuseColor.rgb = farbe;
`;

const DACH = /* glsl */ `
  vec3 farbe = diffuseColor.rgb; vec2 id; matt = 0.85; nass = 0.0;
  float steil = length(vWeltN.xz);
  if (steil > 0.97) { // Giebel: Bretter
    vec2 q = wandOrt(); farbe *= 0.9 * (1.0 - 0.4 * fuge(vec2(q.x, 0.5), vec2(0.2, 1e3), 0.03, id));
  } else if (steil > 0.08) { // Pfannen, jede Reihe wirft einen Schatten auf die nächste
    vec2 q = wandOrt(); q.y /= steil;
    float weg = smoothstep(0.08, 0.25, fwidth(q.x) + fwidth(q.y));
    vec2 f = fract(q / vec2(0.24, 0.34));
    float pfanne = (0.72 + 0.4 * sin(f.x * 3.1416)) * mix(0.55, 1.0, smoothstep(0.0, 0.22, f.y));
    farbe *= mix(pfanne, 0.9, weg) * (0.86 + 0.28 * mix(h2(floor(q / vec2(0.24, 0.34))), 0.5, weg));
    // rote Pfannen sind gebrannter Ton, kein Signalrot; Wetter und Moos nur als feiner Schleier
    farbe = mix(farbe, vec3(dot(farbe, vec3(0.4, 0.5, 0.1))) * vec3(2.3, 1.15, 0.8) + vec3(0.05, 0.03, 0.02), step(farbe.g * 1.8, farbe.r) * 0.6);
    farbe *= 0.86 + 0.22 * r2(vec2(q.x * 0.5, q.y * 1.7));
    farbe = mix(farbe, vec3(0.17, 0.18, 0.11), 0.22 * smoothstep(0.45, 0.95, r2(q * 2.3) * 0.6 + r2(q * 0.4) * 0.5));
  } else { // flach: Dachbahnen mit Stößen, helle Wasserränder
    farbe = mix(farbe, vec3(0.2, 0.2, 0.2), 0.45) * (0.8 + 0.35 * r2(vOrt.xz * 0.6)) * (1.0 - 0.3 * fuge(vOrt.xz, vec2(8.0, 1.0), 0.04, id));
  }
  diffuseColor.rgb = farbe;
`;

/** Steg: verwitterte Bohlen längs x, 14 cm breit mit 1 cm Spalt (übliche Maße, Faustregel), Schraubenreihen */
const STEG = /* glsl */ `
  vec3 farbe = diffuseColor.rgb; vec2 id; matt = 0.9; nass = 0.0;
  if (vWeltN.y > 0.5) {
    float f = fuge(vec2(vOrt.x, -vOrt.z), vec2(2.4, 0.15), 0.012, id);
    float weg = smoothstep(0.05, 0.15, fwidth(vOrt.z));
    float ton = mix(h2(id), 0.5, weg);
    // grau verwittert, einzelne neuere Bohlen bräunlicher
    farbe = mix(farbe, vec3(0.42, 0.4, 0.37), 0.45 + 0.3 * ton) * (0.85 + 0.25 * ton);
    farbe = mix(farbe, diffuseColor.rgb * 1.1, step(0.88, h2(id + 4.0)) * (1.0 - weg));
    farbe *= 0.9 + 0.16 * r2(vec2(vOrt.x * 0.7, -vOrt.z * 30.0));                      // Faser
    farbe *= 1.0 - 0.75 * f;
    vec2 sc = vec2(fract(vOrt.x / 0.6) - 0.5, fract(-vOrt.z / 0.15) - 0.5) * vec2(0.6, 0.15);
    farbe *= 1.0 - 0.6 * (1.0 - smoothstep(0.006, 0.012, length(sc - vec2(0.0, 0.035)))) * (1.0 - weg);  // Schrauben
  } else {
    farbe *= 0.55 * (0.9 + 0.2 * r2(vOrt.xz * 3.0 + vOrt.y));
    nass = 1.0 - smoothstep(0.2, 0.35, vOrt.y);
  }
  matt = mix(matt, 0.4, nass);
  diffuseColor.rgb = farbe;
`;

/** Dalbe: senkrecht gemasertes Holz, oben grau, an der Wasserlinie nass mit Bewuchs und Seepocken */
const DALBE = /* glsl */ `
  vec3 farbe = diffuseColor.rgb; matt = 0.9; nass = 0.0;
  float um = atan(vWeltN.z, vWeltN.x) * 0.19;
  farbe *= 0.82 + 0.3 * r2(vec2(um * 40.0, vOrt.y * 1.2)) + 0.08 * r2(vec2(um * 120.0, vOrt.y * 6.0));
  farbe = mix(farbe, vec3(0.45, 0.44, 0.41), smoothstep(1.0, 3.0, vOrt.y) * 0.5);
  float rand = (r2(vec2(um * 30.0, vOrt.y)) - 0.5) * 0.25;
  nass = 1.0 - smoothstep(0.35, 0.7, vOrt.y + rand);
  farbe *= mix(1.0, 0.45, nass);
  float bewuchs = 1.0 - smoothstep(0.05, 0.3, vOrt.y + rand);
  farbe = mix(farbe, vec3(0.05, 0.08, 0.03) * (0.6 + r2(vec2(um * 60.0, vOrt.y * 20.0))), bewuchs * 0.85);
  float pocken = step(0.7, r2(vec2(um * 90.0, vOrt.y * 30.0))) * (1.0 - smoothstep(-0.1, 0.25, vOrt.y)) * smoothstep(-1.5, -0.5, vOrt.y);
  farbe = mix(farbe, vec3(0.62, 0.6, 0.55), pocken * 0.7);
  matt = mix(matt, 0.35, nass * (1.0 - bewuchs));
  diffuseColor.rgb = farbe;
`;


/** Land: Pflaster nur am Hafen (Maske Rot), sonst Gras, am Wasser Sand und Strandgras (Maske Grün); Böschung statt Mauer */
const LAND = /* glsl */ `
  vec3 farbe = diffuseColor.rgb; vec2 id; matt = 0.94; nass = 0.0;
  vec4 mk = texture2D(tMaske, (vec2(vOrt.x, -vOrt.z) - uMaske.xy) / uMaske.zw);
  float hafen = mk.r, sand = mk.g;
  float fl = r2(vOrt.xz * 0.11), fein = r2(vOrt.xz * 2.7), grob = r2(vOrt.xz * 0.023 + 3.0);
  // Gras: Flecken in Grün und Gelbgrün, Strandgras zum Sand hin trocken und heller
  vec3 gras = mix(vec3(0.16, 0.27, 0.09), vec3(0.30, 0.38, 0.13), fl) * (0.82 + 0.3 * fein) * mix(0.9, 1.1, grob);
  gras = mix(gras, vec3(0.50, 0.48, 0.28) * (0.85 + 0.3 * fein), smoothstep(0.15, 0.7, sand + (fl - 0.5) * 0.4) * 0.8);
  // Adria: Macchia und trockenes Gras zwischen hellem Kalkstein statt Weide (Faustregel, kein Bodenplan)
  vec3 karst = mix(vec3(0.17, 0.26, 0.08), vec3(0.40, 0.42, 0.20), fl) * (0.82 + 0.3 * fein) * mix(0.88, 1.1, grob);
  karst = mix(karst, vec3(0.60, 0.57, 0.50) * (0.85 + 0.25 * fein), smoothstep(0.5, 1.0, r2(vOrt.xz * 0.27 + 9.0) * 0.8 + fein * 0.25) * 0.5);
  gras = mix(gras, karst, uKarst);
  vec3 sandF = vec3(0.74, 0.67, 0.52) * (0.9 + 0.12 * fein) * (0.95 + 0.1 * sin(vOrt.x * 2.1 + vOrt.z * 1.3 + fl * 6.0));
  // Acker: Winterstoppeln in Reihen; die Richtung wechselt nicht je Feld (Faustregel)
  float reihe = 0.5 + 0.5 * sin((vOrt.x * 0.8 + vOrt.z * 0.6) * 5.2);
  vec3 feldF = mix(vec3(0.46, 0.41, 0.22), vec3(0.36, 0.38, 0.16), fl) * (0.86 + 0.14 * fein) * (1.0 - 0.18 * reihe * (1.0 - smoothstep(0.2, 0.9, fwidth(vOrt.x) + fwidth(vOrt.z))));
  if (uFeld > 0.5 && mk.b > 0.05) {
    // Bestellte Felder (felder.ts): Frucht im Rotkanal, Reihenrichtung im Grünkanal
    vec4 fd = texture2D(tFeld, (vec2(vOrt.x, -vOrt.z) - uMaske.xy) / uMaske.zw);
    float frucht = floor(fd.r * 10.2 + 0.5), w = fd.g * 3.14159, quer = vOrt.x * sin(w) + vOrt.z * cos(w);
    float nah = 1.0 - smoothstep(0.12, 0.6, fwidth(quer)), weit = 1.0 - smoothstep(0.8, 3.0, fwidth(quer));
    vec3 korn = frucht < 1.5 ? mix(vec3(0.80, 0.66, 0.03), vec3(0.95, 0.83, 0.10), fl) * mix(1.0, 0.72 + 0.5 * fein, nah)
      : frucht < 2.5 ? mix(vec3(0.17, 0.36, 0.13), vec3(0.28, 0.45, 0.18), fl)
      : frucht < 3.5 ? mix(vec3(0.74, 0.52, 0.13), vec3(0.62, 0.52, 0.17), fl) : mix(vec3(0.38, 0.32, 0.21), vec3(0.24, 0.36, 0.14), mix(0.55, smoothstep(0.3, 0.6, 0.5 + 0.5 * sin(quer * 8.4)), nah)); // Rüben und Mais: junge Reihen auf braunem Boden
    if (frucht > 4.5) {
      float zeile = 0.5 + 0.5 * sin(quer * 2.41661); // 2,6 m, wie die Rebstöcke
      vec3 erde = mix(vec3(0.52, 0.36, 0.23), vec3(0.60, 0.48, 0.33), fl);
      if (frucht < 5.5) korn = mix(erde, vec3(0.20, 0.36, 0.10), mix(0.55, smoothstep(0.35, 0.6, zeile), weit));
      else if (frucht < 6.5) korn = mix(erde, vec3(0.42, 0.42, 0.24), 0.35 + 0.4 * fl); // Hain: Erde mit trockenem Gras
      else korn = mix(vec3(0.42, 0.38, 0.27), mix(vec3(0.36, 0.25, 0.56), vec3(0.47, 0.34, 0.66), fl), mix(0.7, smoothstep(0.3, 0.55, 0.5 + 0.5 * sin(quer * 4.2)), weit));
    }
    korn *= (0.88 + 0.2 * fein) * mix(0.93, 1.07, grob) * (1.0 - 0.14 * nah * (0.5 + 0.5 * sin(quer * 12.0)));
    // Fahrgassen: zwei Spuren alle 24 m
    float gasse = abs(abs(mod(quer, 24.0) - 12.0) - 0.9);
    korn = mix(korn, vec3(0.30, 0.31, 0.15), (1.0 - smoothstep(0.15, 0.4, gasse)) * 0.7 * weit * step(frucht, 3.5));
    feldF = korn;
  }
  gras = mix(gras, feldF, smoothstep(0.35, 0.65, mk.b));
  vec3 boden = mix(gras, sandF, smoothstep(0.55, 0.85, sand + (fein - 0.5) * 0.2));
  // Steilhang im Gelände: abgebrochener Lehm und Sand, in Bändern, oben von Gras durchsetzt
  float hang = smoothstep(0.93, 0.84, vWeltN.y + (r2(vOrt.xz * 0.12) - 0.5) * 0.12) * smoothstep(1.7, 2.6, vOrt.y);
  vec3 lehm = mix(vec3(0.72, 0.50, 0.27), vec3(0.90, 0.72, 0.44), r2(vec2(vOrt.y * 1.6, (vOrt.x + vOrt.z) * 0.08))) * (0.85 + 0.25 * fein);
  lehm = mix(lehm, mix(mix(vec3(0.36, 0.34, 0.27), vec3(0.52, 0.49, 0.41), fl), vec3(0.27, 0.30, 0.15), smoothstep(0.35, 0.7, r2(vOrt.xz * 0.16 + 5.0))) * (0.8 + 0.3 * fein), uKarst); // Fels grau, dazwischen Macchia und Gras
  boden = mix(boden, lehm, hang);
  // Schären (Bohuslän): blanker, rötlich grauer Granit, vom Eis rund geschliffen; Gras, Heide und Flechten nur in Mulden und Flecken (nach Fotos, Anteile geschätzt)
  if (uGranit > 0.5) {
    // Granit der Schären (nach Fotos aus Bohuslän): runde Buckel und Blöcke mit dunklen Fugen, jeder etwas anders getönt; graue Flechten,
    // nahe am Wasser das schwarze Band, darüber gelb-orange Flechten in Flecken. Höhen der Bänder geschätzt
    vec2 gp = vOrt.xz / 4.5 + vec2(r2(vOrt.xz * 0.08), r2(vOrt.xz * 0.08 + 7.0)) * 1.2, gi = floor(gp), gf = fract(gp);
    float d1 = 9.0, d2 = 9.0; vec2 zelle = vec2(0.0);
    for (int v = -1; v <= 1; v++) for (int u = -1; u <= 1; u++) {
      vec2 o = vec2(float(u), float(v)), m = o + vec2(h2(gi + o), h2(gi + o + 19.0)) - gf; float d = dot(m, m);
      if (d < d1) { d2 = d1; d1 = d; zelle = gi + o; } else if (d < d2) d2 = d;
    }
    float fernG = smoothstep(0.08, 0.5, fwidth(vOrt.x) + fwidth(vOrt.z));
    float fugeG = (1.0 - smoothstep(0.01, 0.05, sqrt(d2) - sqrt(d1))) * (1.0 - fernG * 0.8) * smoothstep(0.3, 0.6, r2(vOrt.xz * 0.15 + 5.0)), rund = smoothstep(0.0, 0.5, sqrt(d1));
    float korn = r2(vOrt.xz * 6.0), ton = h2(zelle + 3.0);
    vec3 granit = mix(vec3(0.55, 0.45, 0.41), vec3(0.62, 0.47, 0.40), ton) * mix(vec3(1.0), vec3(0.82, 0.84, 0.86), smoothstep(0.6, 0.9, h2(zelle + 8.0)));
    granit *= (0.84 + 0.26 * korn) * mix(0.92, 1.06, grob) * (1.0 - 0.12 * rund) * (1.0 - 0.4 * fugeG);
    granit = mix(granit, vec3(0.40, 0.42, 0.39), smoothstep(0.55, 0.8, r2(vOrt.xz * 0.6 + 4.0)) * 0.5); // graue Flechten
    float hoch = vOrt.y + (r2(vOrt.xz * 0.5) - 0.5) * 0.35;
    granit = mix(granit, vec3(0.74, 0.50, 0.20) * (0.85 + 0.3 * korn), smoothstep(0.24, 0.34, hoch) * (1.0 - smoothstep(0.8, 1.25, hoch)) * smoothstep(0.4, 0.7, r2(vOrt.xz * 1.3 + 2.0)) * 0.75);
    granit = mix(granit, vec3(0.15, 0.14, 0.13), 1.0 - smoothstep(0.16, 0.26, hoch));
    vec3 heide = mix(vec3(0.24, 0.27, 0.12), vec3(0.36, 0.30, 0.20), r2(vOrt.xz * 0.4)) * (0.8 + 0.3 * fein);
    // Gras und Heide in Mulden und in den Fugen zwischen den Blöcken
    float mulde = smoothstep(0.55, 0.75, fl * 0.7 + grob * 0.5 + (vWeltN.y - 0.97) * 4.0 + fugeG * 0.25) * smoothstep(1.2, 1.6, hoch);
    boden = mix(granit, heide, mulde * (1.0 - smoothstep(0.35, 0.6, sand)));
  }
  if (vWeltN.y > 0.5 || hang > 0.5) {
    float f = fuge(vOrt.xz, mix(vec2(0.24, 0.12), vec2(0.8, 0.45), uKarst), 0.012, id);
    float stein = mix(h2(id), 0.5, smoothstep(0.06, 0.2, fwidth(vOrt.x) + fwidth(vOrt.z)));
    f = mix(f, 0.14, smoothstep(0.05, 0.16, fwidth(vOrt.x) + fwidth(vOrt.z))); // von weitem nur der mittlere Ton, sonst flimmert das Muster
    vec3 pflaster = diffuseColor.rgb * (0.86 + 0.24 * stein) * (1.0 - 0.45 * f);
    pflaster *= 0.8 + 0.3 * r2(vOrt.xz * 0.35) + 0.1 * r2(vOrt.xz * 1.9);
    // Gassen (im Sandkanal unter Pflaster): im Norden Granit in Reihen, an der Adria große, blank getretene Kalksteinplatten (Faustregel, keine Beläge aus der Karte)
    float gasse = smoothstep(0.35, 0.65, sand + (fein - 0.5) * 0.12) * smoothstep(0.6, 0.85, hafen);
    if (gasse > 0.0) {
      float weit = smoothstep(0.06, 0.25, fwidth(vOrt.x) + fwidth(vOrt.z)); vec2 gid;
      float gf = fuge(vOrt.xz, mix(vec2(0.18, 0.13), vec2(0.9, 0.5), uKarst), mix(0.014, 0.01, uKarst), gid);
      vec3 stein2 = mix(mix(vec3(0.25, 0.23, 0.20), vec3(0.35, 0.28, 0.22), h2(gid + 3.0)), vec3(0.66, 0.62, 0.53), uKarst);
      stein2 = mix(stein2, mix(vec3(0.30, 0.255, 0.21), vec3(0.66, 0.62, 0.53), uKarst), weit) * (0.88 + 0.2 * mix(h2(gid), 0.5, weit)) * (1.0 - mix(0.4, 0.22, uKarst) * mix(gf, 0.15, weit));
      stein2 *= 0.88 + 0.2 * r2(vOrt.xz * 0.5);
      pflaster = mix(pflaster, stein2, gasse); matt = mix(matt, mix(0.9, 0.5, uKarst), gasse * hafen);
    }
    // Rand des Pflasters ausgefranst: Gras wächst in die Fugen
    farbe = mix(boden, pflaster, smoothstep(0.35, 0.65, hafen + (fl - 0.5) * 0.3));
  } else {
    // Uferböschung aus Erde und Steinen, wo kein Hafen ist; sonst Kaimauer
    vec2 q = wandOrt(); float f = fuge(q + vec2(0.0, 0.2), vec2(1.3, 0.5), 0.035, id);
    vec3 mauer = diffuseColor.rgb * (0.72 + 0.36 * h2(id)) * (0.85 + 0.3 * r2(q * 6.0)) * (1.0 - 0.6 * f);
    vec3 erde = mix(vec3(0.33, 0.28, 0.2), vec3(0.5, 0.48, 0.44), step(0.55, r2(q * 3.5))) * (0.75 + 0.4 * r2(q * 9.0));
    erde = mix(erde, vec3(0.50, 0.43, 0.40) * (0.8 + 0.3 * r2(q * 6.0)), uGranit);
    erde = mix(erde, boden, smoothstep(0.8, 1.25, vOrt.y));
    farbe = mix(erde, mauer, smoothstep(0.3, 0.6, hafen));
    float rand = (r2(q * vec2(2.5, 1.5)) - 0.5) * 0.3;
    nass = 1.0 - smoothstep(0.3, 0.6, vOrt.y + rand);
    farbe *= mix(1.0, 0.5, nass);
    farbe = mix(farbe, vec3(0.045, 0.075, 0.025) * (0.6 + r2(q * 14.0)), (1.0 - smoothstep(0.08, 0.34, vOrt.y + rand)) * 0.85);
  }
  matt = mix(matt, 0.35, nass);
  diffuseColor.rgb = farbe;
`;

/** Licht in den Fenstern: 0 am Tag */
export const FENSTERLICHT = { value: 0 };

function material(art: 'kai' | 'wand' | 'dach' | 'steg' | 'dalbe' | 'land', farbe: string, /** 2 Stülpschalung, 1 Ziegel, 0 Holz, -1 Putz */ ziegel: boolean | -1 | 0 | 1 | 2 = false,
  extra: Record<string, THREE.IUniform> = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.9 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uZiegel = { value: +ziegel };
    s.uniforms.uNacht = FENSTERLICHT;
    Object.assign(s.uniforms, extra);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vOrt; varying vec3 vWeltN; varying vec4 vWand; ${art === 'wand' ? 'attribute vec4 aWand;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vOrt = (modelMatrix * vec4(transformed, 1.0)).xyz; vWeltN = normalize(mat3(modelMatrix) * objectNormal);
        vWand = ${art === 'wand' ? 'aWand' : 'vec4(0.0)'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uZiegel; uniform float uNacht; vec3 schein = vec3(0.0);\n${art === 'land' ? 'uniform sampler2D tMaske; uniform vec4 uMaske; uniform float uKarst; uniform float uGranit; uniform sampler2D tFeld; uniform float uFeld;' : ''}\n${RAUSCHEN}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${{ kai: KAI, wand: WAND, dach: DACH, steg: STEG, dalbe: DALBE, land: LAND }[art]}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += schein * uNacht;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = matt;');
  };
  m.customProgramCacheKey = () => `mauerwerk-${art}`;
  // Häuser dürfen das eigene Boot nicht verdecken
  return art === 'wand' || art === 'dach' ? mitSichtkegel(m) : m;
}
export const kaiMaterial = (farbe: string) => material('kai', farbe);
/** Land mit Maske (Rot: Hafenpflaster, Grün: Sand, Blau: Acker) über das Rechteck uMaske = (x0, y0, Breite, Höhe) in m; karst: trockener Boden der Adria */
export const landMaterial = (farbe: string, maske: THREE.Texture, rechteck: THREE.Vector4, karst = false, /** Frucht und Reihenrichtung, siehe felder.ts */ felder?: THREE.Texture, /** Schären: Granit statt Gras */ granit = false) =>
  material('land', farbe, false, { tMaske: { value: maske }, uMaske: { value: rechteck }, uKarst: { value: +karst }, uGranit: { value: +granit }, tFeld: { value: felder ?? null }, uFeld: { value: felder ? 1 : 0 } });
export const dachMaterial = (farbe: string) => material('dach', farbe);
export const stegMaterial = (farbe: string) => material('steg', farbe);
export const dalbenMaterial = (farbe: string) => material('dalbe', farbe);
/** Rote und braune Häuser aus Ziegeln, helle und blaue mit Holzschalung oder (Bauerndörfer) Kalkputz;
 *  Schweden: alle Häuser mit waagerechter Stülpschalung, auch die falunroten */
export function wandMaterial(farbe: string, art: 'putz' | 'stuelp' | false = false): THREE.MeshStandardMaterial {
  if (art === 'stuelp') return material('wand', farbe, 2);
  const c = new THREE.Color(farbe);
  return material('wand', farbe, c.r > 2.2 * c.b && c.r > 1.6 * c.g ? 1 : art === 'putz' ? -1 : 0);
}

/** Satteldach über einem annähernd rechteckigen Umriss: Traufhöhe und Geometrie samt Giebeln; null, wenn der Umriss zu verwinkelt oder zu
 *  breit ist (dann Flachdach). Dachformen stehen kaum in OpenStreetMap; Faustregel: schmale Häuser tragen Satteldächer mit gut 40°. */
export function satteldach(pts: P[], top: number): { traufe: number; g: THREE.BufferGeometry } | null {
  let f = 0, best = { flaeche: Infinity, c: 1, s: 0, u0: 0, u1: 0, v0: 0, v1: 0 };
  pts.forEach(([ax, ay], i) => {
    const [bx, by] = pts[(i + 1) % pts.length], l = Math.hypot(bx - ax, by - ay);
    f += (ax * by - bx * ay) / 2;
    if (l < 1) return;
    const c = (bx - ax) / l, s = (by - ay) / l, u = pts.map(([x, y]) => x * c + y * s), v = pts.map(([x, y]) => -x * s + y * c);
    const [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)], fl = (u1 - u0) * (v1 - v0);
    if (fl < best.flaeche) best = { flaeche: fl, c, s, u0, u1, v0, v1 };
  });
  if (!isFinite(best.flaeche) || Math.abs(f) < 0.86 * best.flaeche) return null;
  if (best.u1 - best.u0 < best.v1 - best.v0) best = { ...best, c: -best.s, s: best.c, u0: best.v0, u1: best.v1, v0: -best.u1, v1: -best.u0 };
  const { c, s, u0, u1, v0, v1 } = best, breit = v1 - v0;
  if (breit > 13 || breit < 2.5) return null;
  // Die Windabdeckung rechnet mit der Haushöhe top: First etwas darüber, Traufe darunter
  const h = Math.min(0.45 * breit, 0.55 * (top - 1.3)), first = top + 0.35 * h, traufe = first - h, uu = 0.35, vm = (v0 + v1) / 2, tief = (uu * h) / (breit / 2);
  const o = (u: number, v: number, z: number) => [u * c - v * s, z, -(u * s + v * c)], pos: number[] = [];
  const dreieck = (...p: number[][]) => p.forEach((q) => pos.push(...q));
  for (const [v, vz] of [[v0, -1], [v1, 1]] as const) {
    const a = o(u0 - uu, v + vz * uu, traufe - tief), b = o(u1 + uu, v + vz * uu, traufe - tief), d = o(u0 - uu, vm, first), e = o(u1 + uu, vm, first);
    if (vz < 0) dreieck(a, b, e, a, e, d); else dreieck(b, a, d, b, d, e);
  }
  dreieck(o(u0, v1, traufe), o(u0, v0, traufe), o(u0, vm, first - 0.03));
  dreieck(o(u1, v0, traufe), o(u1, v1, traufe), o(u1, vm, first - 0.03));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return { traufe, g };
}

/** Halle statt Wohnhaus (Faustregel): Rechteck über 700 m² und mindestens 16 m breit. Solche Wände bekommen keine Fensterreihen */
export function istHalle(pts: P[]): boolean {
  let f = 0, best = Infinity, breit = 0;
  pts.forEach(([ax, ay], i) => {
    const [bx, by] = pts[(i + 1) % pts.length], l = Math.hypot(bx - ax, by - ay); f += (ax * by - bx * ay) / 2;
    if (l < 1) return;
    const c = (bx - ax) / l, s = (by - ay) / l, u = pts.map(([x, y]) => x * c + y * s), v = pts.map(([x, y]) => -x * s + y * c);
    const a = Math.max(...u) - Math.min(...u), b = Math.max(...v) - Math.min(...v); if (a * b < best) { best = a * b; breit = Math.min(a, b); }
  });
  return Math.abs(f) > 700 && breit >= 16 && Math.abs(f) > 0.8 * best;
}

/** Außenwände eines Umrisses von bottom bis top; aWand für Fenster und Türen: Lage, Wandlänge, Höhe, Wandhöhe */
export function wandGeometrie(pts: P[], bottom: number, top: number, fenster = true): THREE.BufferGeometry {
  let f = 0;
  pts.forEach(([ax, ay], i) => { const [bx, by] = pts[(i + 1) % pts.length]; f += ax * by - bx * ay; });
  const p = f > 0 ? pts : [...pts].reverse(), pos: number[] = [], nrm: number[] = [], wand: number[] = [], idx: number[] = [], h = top - bottom;
  p.forEach(([ax, ay], i) => {
    const [bx, by] = p[(i + 1) % p.length], l = Math.hypot(bx - ax, by - ay);
    if (l < 0.01) return;
    const k = pos.length / 3;
    for (const [x, y, u] of [[ax, ay, 0], [bx, by, l]]) for (const z of [0, h]) {
      pos.push(x, bottom + z, -y); nrm.push((by - ay) / l, 0, (bx - ax) / l); wand.push(u, fenster ? l : 0, z, h);
    }
    idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aWand', new THREE.Float32BufferAttribute(wand, 4));
  g.setIndex(idx);
  return g;
}
