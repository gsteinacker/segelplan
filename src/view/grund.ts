import type { Harbor } from '../hafen/harbor';

// Meeresgrund unter klarem Wasser: einmal beim Laden ins Bild der Flachwasser-Tönung gerechnet, kostet beim Fahren nichts.
// Ohne `grund` bleibt es bei der Tönung nach der Tiefe – in der Deutschen Bucht und in den Niederlanden ist das Wasser zu trüb für Flecken am Grund.
//   sund:  dänische Gewässer, Sandgrund mit Seegraswiesen (Zostera) bis in rund 6 m
//   karst: Adria, heller Sand und Fels, dunkle Wiesen aus Neptungras (Posidonia), draußen tiefes Blau
// Farben, Tiefengrenzen und Lage der Flecken sind geschätzt bzw. erfunden (Modell), keine Kartierung. Neptungras wächst vor Kroatien bis 24 bis 36 m
// (Botanica Marina 2020, doi 10.1515/bot-2019-0097); von oben zu sehen ist es hier bis rund 16 m.

export type Grund = 'sund' | 'karst';
type Farbe = [number, number, number, number]; // R, G, B, Deckung 0..1

/** Stützstellen: Tiefe (m) → Farbe */
const STUFEN: Record<Grund, [number, Farbe][]> = {
  sund: [[0, [218, 224, 190, 0.8]], [1, [206, 222, 192, 0.7]], [2, [178, 214, 200, 0.5]], [3.5, [150, 206, 202, 0.28]], [6, [120, 190, 195, 0]]],
  karst: [[0, [228, 236, 214, 0.85]], [1.5, [178, 232, 220, 0.75]], [4, [96, 208, 208, 0.6]], [8, [36, 150, 184, 0.45]], [16, [10, 84, 142, 0.42]], [30, [6, 48, 104, 0.45]]],
};
/** Wiesen: Farbe, sichtbare Tiefen (von, voll ab, voll bis, bis) und Schwelle des Rauschens (kleiner = mehr Fläche) */
const WIESE: Record<Grund, { farbe: [number, number, number]; tiefe: [number, number, number, number]; ab: number; stark: number }> = {
  sund: { farbe: [46, 66, 40], tiefe: [0.8, 1.6, 3.5, 6], ab: 0.5, stark: 0.36 },
  karst: { farbe: [14, 56, 62], tiefe: [1.5, 3.5, 9, 16], ab: 0.52, stark: 0.4 },
};

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function rauschen(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
const rampe = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function grundFarbe(art: Grund, tiefe: number, x: number, y: number, /** 0 im Hafen (Schlick, keine Wiesen) … 1 draußen */ frei = 1): Farbe {
  const st = STUFEN[art]; let i = 1;
  while (i < st.length - 1 && st[i][0] < tiefe) i++;
  const [d0, a] = st[i - 1], [d1, b] = st[i], t = Math.max(0, Math.min(1, (tiefe - d0) / (d1 - d0)));
  const f = a.map((q, k) => q + (b[k] - q) * t) as Farbe;
  const w = WIESE[art], [von, ab, bis, ende] = w.tiefe, da = frei * rampe(von, ab, tiefe) * (1 - rampe(bis, ende, tiefe));
  if (da > 0) {
    // große Wiesen von rund 45 m, Rand ausgefranst, darin helle Sandlöcher
    const n = 0.62 * rauschen(x / 45, y / 45) + 0.26 * rauschen(x / 14 + 7, y / 14) + 0.12 * rauschen(x / 5, y / 5 + 3), m = da * rampe(w.ab, w.ab + 0.14, n) * w.stark;
    if (m > 0) { const deck = m + f[3] * (1 - m); for (let k = 0; k < 3; k++) f[k] = (w.farbe[k] * m + f[k] * f[3] * (1 - m)) / deck; f[3] = deck; }
  }
  return f;
}

/** Mittel über die Nachbarzellen mit Wasser, zweimal: glättet den Sprung zwischen Hafentiefe und Karte; Land (0) bleibt Land */
function glatt(m: ArrayLike<number>, nx: number, ny: number, wasser: ArrayLike<number>, r = 3): Float32Array {
  let a = Float32Array.from(m);
  for (const [di, dj] of [[1, 0], [0, 1], [1, 0], [0, 1]]) {
    const b = new Float32Array(a.length);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i; if (wasser[k] <= 0) continue;
      let sum = 0, n = 0;
      for (let q = -r; q <= r; q++) { const x = i + q * di, y = j + q * dj; if (x < 0 || y < 0 || x >= nx || y >= ny || wasser[y * nx + x] <= 0) continue; sum += a[y * nx + x]; n++; }
      b[k] = sum / n;
    }
    a = b;
  }
  return a;
}

/** Bildpunkte je Rasterzelle der Tiefen: 10-m-Zellen reichen für Flecken nicht */
const FEIN = 3;

export function grundBild(h: Harbor, art: Grund): HTMLCanvasElement {
  const g = h.depth!, c = document.createElement('canvas'), nx = g.nx * FEIN, ny = g.ny * FEIN;
  c.width = nx; c.height = ny;
  const ctx = c.getContext('2d')!, img = ctx.createImageData(nx, ny), px = g.cell / FEIN;
  // Abstand zu Stegen und Molen in groben Zellen: Dort liegt Schlick, keine Wiese
  const nah = new Uint8Array(g.nx * g.ny), R = Math.ceil((h.wiesenAb ?? 60) / g.cell);
  for (const a of h.areas) if (a.kind !== 'land') for (const [x, y] of a.pts) { // Umrisspunkte genügen, Stege sind schmal
    const ci = Math.floor((x - g.x0) / g.cell), cj = Math.floor((y - g.y0) / g.cell);
    for (let j = Math.max(0, cj - R); j <= Math.min(g.ny - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(g.nx - 1, ci + R); i++) nah[j * g.nx + i] = 1;
  }
  // Farbe nach der geglätteten Tiefe; am Ufer zählt die echte, damit der helle Saum bleibt
  const w = glatt(g.m, g.nx, g.ny, g.m), m = g.m.map((d, k) => (d < 2 ? d : w[k])), hafen = glatt(nah, g.nx, g.ny, g.m);
  const tief = (i: number, j: number) => m[Math.max(0, Math.min(g.ny - 1, j)) * g.nx + Math.max(0, Math.min(g.nx - 1, i))];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const fx = (i + 0.5) / FEIN - 0.5, fy = (j + 0.5) / FEIN - 0.5, i0 = Math.floor(fx), j0 = Math.floor(fy), u = fx - i0, v = fy - j0;
    const d = (tief(i0, j0) * (1 - u) + tief(i0 + 1, j0) * u) * (1 - v) + (tief(i0, j0 + 1) * (1 - u) + tief(i0 + 1, j0 + 1) * u) * v;
    if (d <= 0) continue;
    const zelle = Math.floor(j / FEIN) * g.nx + Math.floor(i / FEIN), f = grundFarbe(art, d, g.x0 + (i + 0.5) * px, g.y0 + (j + 0.5) * px, 1 - hafen[zelle]);
    f[3] *= 1 - 0.45 * hafen[zelle]; // im Hafen ist das Wasser weniger klar
    const k = ((ny - 1 - j) * nx + i) * 4; // Zeile 0 oben = Norden
    img.data[k] = f[0]; img.data[k + 1] = f[1]; img.data[k + 2] = f[2]; img.data[k + 3] = f[3] * 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
