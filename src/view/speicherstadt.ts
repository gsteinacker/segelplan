import type * as THREE from 'three';
import type { Wahrzeichen } from '../hafen/harbor';
import { Bau, fassadenMaterial, type P3 } from './fassade';

// Speicherstadt, Hamburg: Zeilen aus rotem Backstein zwischen Straße und Fleet. Grundrisse, Gesamthöhen, Dachhöhen und Kupferdächer aus OpenStreetMap.
// Sechs bis sieben Geschosse, Windenachsen, Quergiebel und Pfeiler nach hamburg.de und dem ICOMOS-Heft zur Speicherstadt (docs/data.md), Aussehen nach Fotos auf
// Wikimedia Commons (nur als Vorlage). Lage und Zahl der Windenachsen und Giebel, Knick im Dach und Farbe je Haus sind geschätzt.
// Alles in einem Netz: rund 130 Dreiecke je Haus, Fenster und Luken malt der Shader.

const ZIEGEL = ['#93442f', '#8a3f2e', '#9d4d36', '#8f4a36'], KUPFER = ['#7b9a82', '#87a48b', '#718f79'], BRAUN = '#6b5243', RAND = '#6c8a75';
const WAND = 0, WINDE = 1, DACH = 2, GIEBEL = 3;

const MALEN = /* glsl */ `
  if (art == ${DACH}) {
    // Kupferbahnen mit Stehfalz, Grünspan in Schlieren
    float falz = linie(abs(fract(q.x / 0.62) - 0.5) * 0.62, 0.03, px.x, 0.1, 0.62);
    c *= (1.0 - 0.22 * falz) * (0.86 + 0.24 * rz(vec2(q.x * 0.9, q.y * 0.25))) * (0.92 + 0.16 * rz(vOrt.xz * 0.12)); matt = 0.72;
  } else {
    vec2 st = q / vec2(0.25, 0.077); st.x += 0.5 * mod(floor(st.y), 2.0);
    vec2 rd = min(fract(st), 1.0 - fract(st)) * vec2(0.25, 0.077); float weg = smoothstep(0.02, 0.06, px.y);
    float fuge = max(1.0 - smoothstep(0.006, 0.006 + px.x, rd.x), 1.0 - smoothstep(0.006, 0.006 + px.y, rd.y));
    c = mix(c * (0.78 + 0.44 * mix(hz(floor(st)), 0.5, weg)), vec3(0.3, 0.25, 0.21), mix(fuge, 0.2, weg) * 0.5);
    c *= 0.84 + 0.26 * rz(q * 0.35 + vArt.y * 7.0);
    c *= mix(0.62, 1.0, smoothstep(0.0, 4.0, q.y));                                     // unten dunkel vom Ruß und vom Wasser
    if (art == ${WAND}) {
      float traufe = fract(vArt.y) * 100.0, stock = (traufe - 1.6) / 6.0, n = max(1.0, floor(vLage.z / 2.9)), breit = vLage.z / n;
      float i = clamp(floor(q.x / breit), 0.0, n - 1.0), j = clamp(floor((q.y - 0.4) / stock), 0.0, 5.0); bool oben = q.y > traufe; // Giebelwand: auch unter dem Dach Fenster, soweit die Schräge Platz lässt
      vec2 l = vec2(q.x - (i + 0.5) * breit, q.y - 0.4 - j * stock), z = vec2(breit, stock);
      if (oben) j = min(5.0 + ceil((q.y - traufe) / stock), 7.0);
      if (oben) l.y = q.y - traufe - (j - 6.0) * stock;
      if (!oben || abs((i + 0.5) * breit - 0.5 * vLage.z) < vLage.z * (j < 6.5 ? 0.3 : 0.16)) {
        // helle Bänder unter dem ersten und dem obersten Geschoss, unter der Traufe ein Fries aus kleinen Konsolen
        float band = oben ? 0.0 : max(streifen(q.y, 0.3 + stock, 0.5 + stock, px.y), streifen(q.y, 0.3 + 5.0 * stock, 0.5 + 5.0 * stock, px.y));
        c = mix(c, vec3(0.52, 0.43, 0.31), 0.55 * band);
        float fries = streifen(q.y, traufe - 0.95, traufe - 0.4, px.y);
        c *= 1.0 - fries * 0.45 * mix(step(0.45, fract(q.x / 0.5)), 0.55, smoothstep(0.12, 0.4, px.x));
        c *= 1.0 - 0.3 * streifen(q.y, traufe - 0.4, traufe, px.y);
        // Fenster: im obersten Geschoss Rundbogen, sonst flacher Stichbogen; Leibung und dunkler Sturz
        float hoch = min(2.15, stock - 0.95) * (oben ? 0.75 : 1.0), bogen = j > 4.5 ? 0.62 : 0.16, r = l.x / 0.62;
        vec2 a = vec2(-0.62, 0.75), b = vec2(0.62, 0.75 + hoch - bogen * min(1.0, r * r));
        float leibung = feld(l, a - vec2(0.17, 0.1), b + vec2(0.17, 0.2), px, z), innen = feld(l, a, b, px, z);
        c = mix(c, c * 0.5, leibung);
        float sprosse = max(linie(abs(l.x), 0.045, px.x, 0.1, 0.8), linie(abs(fract((l.y - a.y) / 0.72) - 0.5) * 0.72, 0.03, px.y, 0.08, 0.72));
        vec3 glas = mix(vec3(0.018, 0.026, 0.032), vec3(0.13, 0.18, 0.21), 0.35 * hz(vec2(i, j) + floor(vArt.y)) + 0.5 * smoothstep(a.y, b.y, l.y));
        c = mix(c, mix(glas, vec3(0.06, 0.085, 0.075), sprosse), innen);
        matt = mix(0.92, 0.2, innen * (1.0 - sprosse));
        schein = vec3(1.0, 0.66, 0.34) * innen * (1.0 - sprosse) * step(0.78, hz(vec2(i + floor(vArt.y) * 5.0, j) + 21.0)) * 0.8;
        c = mix(c, vec3(0.3, 0.27, 0.23), 0.6 * (1.0 - smoothstep(0.5 - px.y, 0.5 + px.y, q.y)));
      }
    } else if (art == ${WINDE}) {
      // Windenachse: je Boden eine Luke mit zweiflügeligem Tor; nachts von unten angestrahlt
      float traufe = fract(vArt.y) * 100.0, stock = (traufe - 1.6) / 6.0, j = clamp(floor((q.y - 0.4) / stock), 0.0, 6.0);
      vec2 l = vec2(q.x - 0.5 * vLage.z, q.y - 0.4 - j * stock), z = vec2(vLage.z, stock);
      if (vLage.z > 2.0) {
        float r = l.x / 0.75; vec2 a = vec2(-0.75, 0.25), b = vec2(0.75, stock - 0.55 - 0.35 * r * r);
        c = mix(c, c * 0.5, feld(l, a - 0.16, b + 0.18, px, z));
        c = mix(c, vec3(0.035, 0.06, 0.05) * (1.0 - 0.5 * linie(abs(l.x), 0.03, px.x, 0.04, 1.5)), feld(l, a, b, px, z));
        c = mix(c, vec3(0.5, 0.42, 0.31), 0.5 * streifen(l.y, 0.02, 0.16, px.y));
      }
      schein = mix(c, vec3(0.3, 0.22, 0.12), 0.45) * vec3(1.0, 0.66, 0.32) * 1.1 * (0.35 + 0.65 * smoothstep(24.0, 1.0, q.y));
    } else if (art == ${GIEBEL}) {
      // Giebelfeld: ein Rundbogenfenster in der Mitte, darunter helles Band
      vec2 l = vec2(q.x - 0.5 * vLage.z, q.y - fract(vArt.y) * 100.0); float r = l.x / 0.7;
      vec2 a = vec2(-0.7, 1.0), b = vec2(0.7, 3.3 - 0.7 * min(1.0, r * r));
      float innen = streifen(l.x, a.x, b.x, px.x) * streifen(l.y, a.y, b.y, px.y);
      c = mix(c, c * 0.5, streifen(l.x, -0.9, 0.9, px.x) * streifen(l.y, 0.85, b.y + 0.22, px.y));
      c = mix(c, vec3(0.03, 0.045, 0.05), innen); matt = mix(0.92, 0.25, innen);
      c = mix(c, vec3(0.52, 0.43, 0.31), 0.5 * streifen(l.y, 0.1, 0.32, px.y));
    }
  }
`;
let material: THREE.Material | null = null;

export function speicherstadt(w: Extract<Wahrzeichen, { art: 'speicher' }>): THREE.Mesh {
  const o = new Bau(), psi = (w.psiDeg * Math.PI) / 180, ou = w.x * Math.cos(psi) + w.y * Math.sin(psi), ov = -w.x * Math.sin(psi) + w.y * Math.cos(psi);
  w.haeuser.forEach(([ua, ub, vs, vl, vr, traufe, first, braun], k) => {
    const u0 = ua - ou, u1 = ub - ou, s = vs - ov, nl = vl - ov, nr = vr - ov, lang = u1 - u0, stein = ZIEGEL[k % 4], kupfer = braun ? BRAUN : KUPFER[k % 3], z = k + traufe / 100; // Höhe der Traufe steckt im Nachkommateil
    // Mansarde: unten steil, oben flach; die Nordseite folgt dem schrägen Umriss
    const steil = (first - traufe) * 0.78, ein = Math.min(5.2, (nl - s) * 0.3), knick = traufe + steil;
    const quer = (u: number, n: number): P3[] => [[u, s, -1], [u, n, -1], [u, n, traufe], [u, n - ein, knick], [u, (s + n) / 2, first], [u, s + ein, knick], [u, s, traufe]];
    o.flaeche([[u0, s, -1], [u1, s, -1], [u1, s, traufe], [u0, s, traufe]], stein, WAND, z);
    o.flaeche([[u1, nr, -1], [u0, nl, -1], [u0, nl, traufe], [u1, nr, traufe]], stein, WAND, z + 40);
    o.flaeche(quer(u1, nr), stein, WAND, z + 80); o.flaeche(quer(u0, nl).reverse(), stein, WAND, z + 120);
    const m0 = (s + nl) / 2, m1 = (s + nr) / 2, ue = 0.35;
    o.flaeche([[u0, s - ue, traufe - 0.25], [u1, s - ue, traufe - 0.25], [u1, s + ein, knick], [u0, s + ein, knick]], kupfer, DACH);
    o.flaeche([[u0, s + ein, knick], [u1, s + ein, knick], [u1, m1, first], [u0, m0, first]], kupfer, DACH);
    o.flaeche([[u1, nr + ue, traufe - 0.25], [u0, nl + ue, traufe - 0.25], [u0, nl - ein, knick], [u1, nr - ein, knick]], kupfer, DACH);
    o.flaeche([[u1, nr - ein, knick], [u0, nl - ein, knick], [u0, m0, first], [u1, m1, first]], kupfer, DACH);
    // Brandmauer am rechten Rand, gut einen halben Meter über dem Dach
    const kamm = (u: number): P3[] => quer(u, nr).slice(2).map(([x, y, h]) => [x, y, h + 0.6]), [ka, kb] = [kamm(u1 - 0.45), kamm(u1 + 0.04)];
    ka.slice(1).forEach((_, i) => o.flaeche([kb[i], ka[i], ka[i + 1], kb[i + 1]], '#7a4a3b', GIEBEL + 1));
    const unten = (r: P3[]): P3[] => r.map(([x, y, h]) => [x, y, h - 0.9]);
    ka.slice(1).forEach((_, i) => { const [ua0, ub0] = [unten(ka), unten(kb)]; o.flaeche([ka[i], ua0[i], ua0[i + 1], ka[i + 1]], stein, GIEBEL + 1); o.flaeche([ub0[i], kb[i], kb[i + 1], ub0[i + 1]], stein, GIEBEL + 1); });
    const n = (t: number) => nl + (nr - nl) * t;
    for (const sued of [true, false]) {
      // Punkt auf der Fassade: t längs (von außen gesehen nach rechts), a Abstand vor der Wand
      const vorn = (t: number, a: number, h: number): P3 => sued ? [u0 + t, s - a, h] : [u1 - t, n(1 - t / lang) + a, h];
      const kasten = (t0: number, t1: number, a: number, hu: number, ho: number, art: number, zz: number, farbe = stein) => {
        o.flaeche([vorn(t0, a, hu), vorn(t1, a, hu), vorn(t1, a, ho), vorn(t0, a, ho)], farbe, art, zz);
        o.flaeche([vorn(t1, a, hu), vorn(t1, 0, hu), vorn(t1, 0, ho), vorn(t1, a, ho)], farbe, art, zz); o.flaeche([vorn(t0, 0, hu), vorn(t0, a, hu), vorn(t0, a, ho), vorn(t0, 0, ho)], farbe, art, zz);
      };
      // Satteldächlein quer zur Zeile: Front bei a, läuft hinten ins Hauptdach
      const haube = (t0: number, t1: number, a: number, hu: number, ho: number, tief: number, farbe: string) => {
        const m = (t0 + t1) / 2;
        o.flaeche([vorn(t0, a, hu), vorn(m, a, ho), vorn(m, -tief, ho), vorn(t0, -tief, hu)].reverse(), farbe, DACH); o.flaeche([vorn(t1, a, hu), vorn(t1, -tief, hu), vorn(m, -tief, ho), vorn(m, a, ho)].reverse(), farbe, DACH);
      };
      const achsen = lang > 24 ? 2 : 1, giebel = lang > 22 && (k + +sued) % 2 === 0;
      for (let i = 0; i < achsen; i++) {
        const t = lang * (achsen === 2 ? (i ? 0.8 : 0.2) : giebel ? 0.18 : 0.5), auf = traufe + 2.6;
        kasten(t - 1.35, t + 1.35, 0.4, -1, auf, WINDE, z); // Pfeiler mit den Luken, reicht als Erker vor das Dach
        for (const [q, r] of [[1.35, 1], [-1.35, -1]]) { const p: P3[] = [vorn(t + q, 0, traufe - 0.3), vorn(t + q, -3, auf), vorn(t + q, 0, auf)]; o.flaeche(r > 0 ? p : p.reverse(), stein, GIEBEL + 1); }
        // Haube aus Kupfer, kragt mit dem Windenbalken über das Fleet
        o.flaeche([vorn(t - 1.7, 1.7, auf), vorn(t + 1.7, 1.7, auf), vorn(t, 1.7, auf + 2)], '#3c4a44', DACH);
        o.flaeche([vorn(t - 1.7, -0.2, auf), vorn(t + 1.7, -0.2, auf), vorn(t + 1.7, 1.7, auf), vorn(t - 1.7, 1.7, auf)], '#2f3a35', DACH);
        haube(t - 1.7, t + 1.7, 1.7, auf, auf + 2, 5, kupfer === BRAUN ? RAND : kupfer);
      }
      if (giebel) {
        // Quergiebel mit Staffeln und aufgesetzten Pfeilern
        const m = lang / 2, b = 4.2, unten0 = traufe - 1, hoch = first - traufe + 0.6, gz = traufe / 100 + k;
        o.flaeche([vorn(m - b, 0.3, unten0), vorn(m + b, 0.3, unten0), vorn(m + b, 0.3, traufe + 1.6), vorn(m + 1.1, 0.3, traufe + hoch), vorn(m - 1.1, 0.3, traufe + hoch), vorn(m - b, 0.3, traufe + 1.6)], stein, GIEBEL, gz);
        for (const q of [-b, b]) o.flaeche(q > 0 ? [vorn(m + q, 0.3, unten0), vorn(m + q, -2, unten0 + 1), vorn(m + q, -2, traufe + 1.6), vorn(m + q, 0.3, traufe + 1.6)] : [vorn(m + q, -2, unten0 + 1), vorn(m + q, 0.3, unten0), vorn(m + q, 0.3, traufe + 1.6), vorn(m + q, -2, traufe + 1.6)], stein, GIEBEL + 1);
        haube(m - b, m + b, 0.25, traufe + 1.4, traufe + hoch, (s - nl) / -2, kupfer);
        for (const [q, h, ab] of [[-b + 0.4, traufe + 3, traufe - 0.6], [b - 0.4, traufe + 3, traufe - 0.6], [0, traufe + hoch + 1.8, traufe + hoch - 1.6]]) {
          kasten(m + q - 0.55, m + q + 0.55, 0.45, ab, h, GIEBEL + 1, 0);
          o.flaeche([vorn(m + q + 0.55, 0, h), vorn(m + q - 0.55, 0, h), vorn(m + q - 0.55, 0, traufe), vorn(m + q + 0.55, 0, traufe)].reverse(), stein, GIEBEL + 1);
          o.flaeche([vorn(m + q - 0.6, 0.5, h), vorn(m + q + 0.6, 0.5, h), vorn(m + q + 0.6, -0.05, h), vorn(m + q - 0.6, -0.05, h)], '#4a3630', GIEBEL + 1);
        }
      }
    }
    // Schornstein an jeder zweiten Brandmauer
    if (k % 2) { const x = u1 - 0.6, y = m1 - 2, h = first + 2.4; o.waende([[x - 0.6, y - 0.9], [x + 0.6, y - 0.9], [x + 0.6, y + 0.9], [x - 0.6, y + 0.9]], first - 2, h, stein, GIEBEL + 1); o.deckel([[x - 0.6, y - 0.9], [x + 0.6, y - 0.9], [x + 0.6, y + 0.9], [x - 0.6, y + 0.9]], h, '#3a3330', GIEBEL + 1); }
  });
  return o.bauen((material ??= fassadenMaterial('speicher', MALEN)));
}

/** Wasserschloss (HHLA: 1905 bis 1907) auf der Spitze zwischen zwei Fleeten. Grundriss 33 × 12 m aus OpenStreetMap; Höhen, Giebel, Zahl und Lage der Türme geschätzt (Modell) */
export function wasserschloss(): THREE.Mesh {
  const o = new Bau(), stein = ZIEGEL[0], L = 15.5, B = 6, T = 11, F = 18, G = GIEBEL + 1, gruen = KUPFER[0];
  o.waende([[-L, -B], [L, -B], [L, B], [-L, B]], -1, T, stein, WAND, 0.11);
  for (const s of [1, -1]) o.flaeche(s > 0 ? [[L + 0.4, -B - 0.4, T - 0.3], [L + 0.4, 0, F], [-L - 0.4, 0, F], [-L - 0.4, -B - 0.4, T - 0.3]].reverse() as P3[] : [[L + 0.4, B + 0.4, T - 0.3], [L + 0.4, 0, F], [-L - 0.4, 0, F], [-L - 0.4, B + 0.4, T - 0.3]] as P3[], gruen, DACH);
  // Staffelgiebel an beiden Stirnseiten und je ein Quergiebel zum Fleet
  for (const s of [1, -1]) for (let k = 0; k < 4; k++) { const b = B - k * 1.5, z = T + k * 2; o.waende([[s * L - 0.35, -b], [s * L + 0.35, -b], [s * L + 0.35, b], [s * L - 0.35, b]], z, z + 2, stein, G); o.deckel([[s * L - 0.35, -b], [s * L + 0.35, -b], [s * L + 0.35, b], [s * L - 0.35, b]], z + 2, '#4a3630', G); }
  for (const s of [1, -1]) for (let k = 0; k < 3; k++) { const b = 3.4 - k * 1.1, z = T - 0.5 + k * 1.9, y = s * (B - 1.2); o.waende([[-b, y - 1.4], [b, y - 1.4], [b, y + 1.4], [-b, y + 1.4]], z, z + 1.9, stein, G); o.deckel([[-b, y - 1.4], [b, y - 1.4], [b, y + 1.4], [-b, y + 1.4]], z + 1.9, '#4a3630', G); }
  // Ecktürme mit spitzen Kupferhelmen, der eine höher
  for (const [x, y, r, h, helm] of [[-L, -B, 2.6, 17, 11], [-L, B, 2, 13.5, 8], [L, -B, 2, 13.5, 8]]) {
    const ring = (q: number): [number, number][] => Array.from({ length: 8 }, (_, i) => [x + q * Math.cos((i * Math.PI) / 4 + 0.39), y + q * Math.sin((i * Math.PI) / 4 + 0.39)]);
    o.waende(ring(r), -1, h, stein, G); const e = ring(r + 0.35); o.deckel(e, h, '#4a3630', G, true);
    e.forEach((a, i) => { const b = e[(i + 1) % 8]; o.flaeche([[...a, h], [...b, h], [x, y, h + helm]], gruen, DACH); });
  }
  return o.bauen((material ??= fassadenMaterial('speicher', MALEN)));
}
