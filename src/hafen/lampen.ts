import { KAI, ortsHoeheIm, strassenlampenIm } from './foerdeby';
import type { Harbor, Schiff } from './harbor';
import { hoeheAt } from './harbor';
import { punktIn as pointIn } from '../model/umriss';

// Welche Lampen nachts brennen, als Liste von Lichtpunkten für src/view/nachtlichter.ts (ohne three.js, läuft auch im Test).
// Aus der Karte (scripts/import-laternen.ts): Straßenlaternen und beleuchtete Wege, Lokale am Wasser. Modell, also geschätzt: Höhe, Helligkeit, Farbe ohne Angabe, Abstand an
// beleuchteten Wegen, Kailaternen, wo die Karte schweigt, Leuchten auf Marinastegen, Lichterketten der Lokale, Lichter auf Schiffen und die Straßen kleiner Orte ohne Eintrag.
// Rot und Grün gibt es hier nicht: Die gehören Feuern, Seitenlichtern und Hinderniskennlichtern.

export type Lampenfarbe = 'warm' | 'natrium' | 'W' | 'led';
export interface Lampe {
  x: number; y: number; /** über Land bzw. Wasser im mittleren Stand (m) */ z: number; farbe: Lampenfarbe; hell: number; gross: number;
  /** auf Schiff oder Steg: bleibt mit dem Wasser auf seiner Höhe, wenn das Land mit der Tide fällt */ schwimmt?: true;
  /** Mast mit Fuß auf dieser Höhe */ fuss?: number;
  /** beleuchtet als eine der vier nächsten Kai und Boote wirklich, mit dieser Stärke */ strahlt?: number;
  /** steht nah genug am Wasser für ein Spiegelbild */ spiegelt?: true;
}
/** Ein Plan in laternen.json: x, y im Wechsel; g: x, y, Richtung zum Wasser (Grad) */
export interface Kartenlampen { w?: number[]; n?: number[]; l?: number[]; s?: number[]; g?: number[] }

const zufall = (k: number) => { const v = Math.sin(k * 91.7 + 3.1) * 43758.5; return v - Math.floor(v); };
const paare = (l: number[] = []): [number, number][] => Array.from({ length: l.length >> 1 }, (_, i) => [l[2 * i], l[2 * i + 1]]);

/** Ankerbucht ohne Kai und Steg: Dort brennen nur Ankerlichter und die Fenster der Häuser */
export const ohneKai = (h: Harbor) => h.neighbors.some((n) => n.anker) && h.areas.every((a) => a.kind === 'land') && !h.points.some((p) => p.kind === 'poller');

/** Lichter auf einem Schiff am Kai: x nach vorn, y hoch, z nach Steuerbord. Lage zu den Formen in src/view/schiffe.ts, Zahl geschätzt */
export function schiffslichter(s: Schiff): [x: number, y: number, z: number, farbe: Lampenfarbe, hell: number, gross: number][] {
  const L = s.l, B = s.b, beidseits = <T,>(f: (z: 1 | -1) => T[]) => [...f(1), ...f(-1)], reihe = (n: number, von: number, bis: number) => Array.from({ length: n }, (_, i) => L * (von + ((bis - von) * i) / Math.max(1, n - 1)));
  if (s.form === 'feuerschiff') return [[...(s.masten === 3 ? [-L * 0.005 - 0.3, 13.7] : [-L * 0.02, 11.8]), 0, 'W', 0.9, 0.9] as never, [L * 0.3, 5.2, 0, 'warm', 0.5, 0.4], [-L * 0.36, 5, 0, 'warm', 0.5, 0.4]];
  if (s.form === 'katamaran') { const k = L > 55 ? 1.45 : 1; return [...beidseits((z) => reihe(L > 55 ? 7 : 4, -0.4, 0.2).map((x): any => [x, 4.7 * k, z * B * 0.49, 'led', 0.6, 0.42])), [-L * 0.47, 5.2 * k, 0, 'led', 0.8, 0.55]]; }
  if (s.form === 'haffkahn') return [[-L * 0.37, 2.9, 0, 'warm', 0.45, 0.35]];
  if (s.form === 'uboot') return [[L * 0.03 + 5.6, 3.6, 0, 'warm', 0.45, 0.35]];
  if (s.form === 'frachtschiff') return beidseits((z) => [[-L * 0.32, 6.4 * (B / 14), z * B * 0.36, 'warm', 0.5, 0.42] as any]);
  if (s.form === 'plattboden') return [[-L * 0.33, 2.8, 0, 'warm', 0.45, 0.35]];
  if (s.form === 'schlepper') return [[-L * 0.14, 5.4 * Math.min(1.25, Math.max(0.5, L / 45)), B * 0.3, 'warm', 0.5, 0.42], ...(L > 25 ? [[L * 0.18, 5.6, 0, 'warm', 0.5, 0.42] as any] : [])];
  // Autofähre: Lampen unter dem Salondeck, Flutlicht über beiden Klappen
  if (s.art === 'faehre') return [...beidseits((z) => reihe(Math.max(4, Math.round(L / 9)), -0.3, 0.26).map((x): any => [x, 4.75, z * B * 0.5, 'led', 0.65, 0.45])), [L * 0.44, 7.4, 0, 'led', 1, 0.75], [-L * 0.44, 7.4, 0, 'led', 1, 0.75], [L * 0.09, 9.7, 0, 'led', 0.6, 0.4]];
  // Museumsfrachter: Decklampen an den Pfostenmasten, Lampen an den Aufbauten
  if (s.art === 'frachter') return [...[[0.305, 16], [0.19, 18.5], [0.075, 16], [-0.36, 15]].map(([x, h]): any => [L * x, 6.9 + h, 0, 'W', 0.6, 0.5]), ...beidseits((z) => reihe(5, -0.22, 0).map((x): any => [x, 11.9, z * B * 0.45, 'warm', 0.6, 0.45]))];
  if (s.art === 'rahsegler') return beidseits((z) => reihe(4, -0.36, 0.36).map((x): any => [x, 6.6, z * B * 0.28, 'warm', 0.5, 0.42]));
  if (s.art === 'dampfer') return beidseits((z) => reihe(4, -0.3, 0.2).map((x): any => [x, 3.9, z * B * 0.44, 'warm', 0.5, 0.38]));
  return [[-L * 0.3, 1.5 + L * 0.028 + 2.2, 0, 'warm', 0.45, 0.35]]; // alter Holzsegler: eine Lampe über dem Niedergang
}

/** Seeschiffe am Horizont: Flutlicht über Deck und am Deckshaus, Maße wie in src/view/seehafen.ts */
function seeschiff(q: NonNullable<Harbor['seehafen']>['schiffe'][number]): [number, number, number, Lampenfarbe, number, number][] {
  const { l, b } = q;
  if (q.art === 'container') { const d = b * 0.3, h = b * 0.42, haus = l > 320 ? l * 0.2 : -l * 0.3; return [...[-0.44, -0.16, 0.06, 0.34].map((u): any => [l * u, d + h + 5, 0, 'led', 0.7, 0.6]), ...[1, -1].flatMap((s): any => [[haus, d + h + 11, s * b * 0.46, 'led', 0.9, 0.65], [l * -0.02, d + 2, s * b * 0.5, 'natrium', 0.6, 0.5]])]; }
  if (q.art === 'autos') return [[l * 0.34, 36, 0, 'led', 0.7, 0.55], [-l * 0.46, 24, 0, 'led', 0.9, 0.65]];
  return [-0.4, -0.26, -0.12, 0.02, 0.16, 0.28].flatMap((u): any => [1, -1].map((s) => [l * u, 43, s * b * 0.36, 'warm', 0.8, 0.55]));
}

export function hafenLampen(h: Harbor, karte?: Kartenlampen): Lampe[] {
  const aus: Lampe[] = [], stege = h.areas.filter((a) => a.kind === 'steg'), fest = h.areas.filter((a) => a.kind !== 'steg'), boden = (x: number, y: number) => 1.3 + hoeheAt(h.hoehen, x, y);
  const aufSteg = (x: number, y: number) => stege.find((a) => pointIn(a.pts, x, y));
  const amWasser = (x: number, y: number) => { for (let k = 0; k < 8; k++) { const u = x + 40 * Math.cos((k * Math.PI) / 4), v = y + 40 * Math.sin((k * Math.PI) / 4); if (u > h.bounds.x0 && u < h.bounds.x1 && v > h.bounds.y0 && v < h.bounds.y1 && !fest.some((a) => pointIn(a.pts, u, v))) return true; } return false; };
  const bucht = ohneKai(h), k = bucht ? undefined : karte, strassen: [number, number][] = [];
  // Straßenlaternen der Karte: am Wasser mit Mast und Spiegelbild, weiter oben nur als Punkt
  for (const [art, liste] of [['w', k?.w], ['n', k?.n], ['l', k?.l]] as const) paare(liste).forEach(([x, y], i) => {
    const nah = amWasser(x, y), z = boden(x, y); strassen.push([x, y]);
    // ohne Angabe überwiegt das warme Licht; das Verhältnis ist geschätzt
    const farbe: Lampenfarbe = art === 'n' ? 'natrium' : art === 'l' ? 'led' : zufall(Math.round(x / 60) * 7 + Math.round(y / 60) * 13) < 0.65 ? 'warm' : 'W';
    aus.push({ x, y, z: z + 4.6, farbe, hell: (nah ? 0.6 : 0.4) + 0.12 * zufall(i), gross: nah ? 0.68 : 0.5, ...(nah ? { spiegelt: true as const, fuss: z - 0.3, strahlt: 14 } : {}) });
  });
  for (const [x, y] of paare(k?.s)) { const top = aufSteg(x, y)?.top ?? 1; strassen.push([x, y]); aus.push({ x, y, z: top + 3.2, farbe: 'warm', hell: 0.55, gross: 0.55, schwimmt: true, spiegelt: true, fuss: top, strahlt: 9 }); }
  // Fördeby: Laternen an den erfundenen Straßen, dazu eine Lampe über dem Schild der Segelschule
  if (h.ort) { const oh = ortsHoeheIm(h.ortLage), dx = h.ortLage?.dx ?? 0; strassenlampenIm(h.ortLage).forEach(([x, y], i) => aus.push({ x, y, z: oh(x, y) + 4.6, farbe: i % 5 === 3 ? 'W' : 'warm', hell: 0.45, gross: 0.5, fuss: oh(x, y) - 0.2 })); for (const x of [-7, -1]) aus.push({ x: x + dx, y: 34.4 + (h.ortLage?.dy ?? 0), z: KAI + 6.2, farbe: 'warm', hell: 0.6, gross: 0.5, spiegelt: true, strahlt: 10 }); }
  const frei = (x: number, y: number, r: number) => strassen.every(([u, v]) => Math.hypot(u - x, v - y) > r);
  // Kailaternen, wo die Karte keine nennt
  for (const [x, y] of h.laternen ?? []) if (frei(x, y, 26)) { const s = aufSteg(x, y); aus.push({ x, y, z: s ? s.top + 4.4 : 5.7, farbe: 'warm', hell: 0.75, gross: 0.9, spiegelt: true, fuss: s ? s.top : h.areas.length ? 0.8 : 1.3, strahlt: 14, ...(s ? { schwimmt: true as const } : {}) }); }
  // Stromsäulen auf den Stegen der Marinas
  for (const [x, y, z] of h.stegleuchten ?? []) if (frei(x, y, 8)) aus.push({ x, y, z: z + 0.95, farbe: 'W', hell: 0.5, gross: 0.4, schwimmt: true, spiegelt: true, fuss: z, strahlt: 4 });
  // Lokale: sechs Birnen quer vor der Front, zum Wasser hin; wo der Plan sie selbst zeichnet (gastro.ts), nicht noch einmal
  for (let i = 0; i < (k?.g?.length ?? 0); i += 3) {
    const [x, y, grad] = k!.g!.slice(i, i + 3), w = (grad * Math.PI) / 180, s = aufSteg(x, y), z = s ? s.top : boden(x, y);
    if (h.gastro?.some((g) => { const [u, v] = 'x' in g ? [g.x, g.y] : 'p' in g ? g.p : 'line' in g ? g.line[0] : 'pts' in g ? g.pts[0] : g.orte[0]; return Math.hypot(u - x, v - y) < 40; })) continue;
    for (let j = 0; j < 6; j++) { const q = (j - 2.5) * 1.5, tief = 0.35 * (1 - ((j - 2.5) / 2.5) ** 2); aus.push({ x: x + 1.6 * Math.cos(w) - q * Math.sin(w), y: y + 1.6 * Math.sin(w) + q * Math.cos(w), z: z + 3 - tief, farbe: 'warm', hell: 0.55, gross: 0.36, spiegelt: true, ...(s ? { schwimmt: true as const } : {}) }); }
  }
  const schiff = (s: { x: number; y: number; psiDeg: number }, liste: ReturnType<typeof schiffslichter>, spiegelt: boolean) => { const c = Math.cos((s.psiDeg * Math.PI) / 180), q = Math.sin((s.psiDeg * Math.PI) / 180); for (const [a, z, b, farbe, hell, gross] of liste) aus.push({ x: s.x + a * c + b * q, y: s.y + a * q - b * c, z, farbe, hell, gross, schwimmt: true, ...(spiegelt ? { spiegelt: true as const } : {}) }); };
  for (const s of h.schiffe ?? []) if (!(s.faehrt && h.ausgelaufen)) schiff(s, schiffslichter(s), true);
  for (const s of h.seehafen?.schiffe ?? []) schiff(s, seeschiff(s), false);
  // Schwimmdock: Flutlicht auf den vier Ecken der Seitenkästen
  for (const w of h.wahrzeichen ?? []) if (w.art === 'dock') schiff(w, [[-0.45, 0.45], [0.45, 0.45], [-0.45, -0.45], [0.45, -0.45]].map(([a, b]) => [w.l * a, w.h + 2.5, w.b * b, 'natrium', 0.7, 0.6]), true);
  if (!h.areas.length || bucht) return aus;
  // Nennt die Karte kaum Laternen, stehen erfundene an den Häusern: nur warm und weiß, damit niemand sie für ein Feuer hält
  if (strassen.length < 40) h.buildings.map((b, i) => ({ b, r: zufall(i) })).sort((a, b) => a.r - b.r).slice(0, 60).forEach(({ b }, i) => {
    const [x, y] = b.pts?.[0] ?? [b.x0, b.y0], mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2, d = Math.hypot(x - mx, y - my) || 1, u = x + ((x - mx) / d) * 2, v = y + ((y - my) / d) * 2;
    if (frei(u, v, 20)) aus.push({ x: u, y: v, z: (b.boden ?? 1.3) + 4.2, farbe: zufall(i + 300) < 0.6 ? 'warm' : 'W', hell: 0.3 + 0.25 * zufall(i + 400), gross: 0.5, spiegelt: true });
  });
  // Lichter der Stadt am Hang: vor ihnen muss man die Feuer finden. Stehen die Straßen aus der Karte schon da, genügen weniger
  (h.stadt ?? []).map((b, i) => ({ b, r: zufall(i + 1000) * (b.h > 12 ? 0.6 : 1) })).sort((a, b) => a.r - b.r).slice(0, strassen.length < 40 ? 480 : 260)
    .forEach(({ b }, i) => aus.push({ x: b.x0, y: b.y0, z: (b.boden ?? 1.3) + 5 + 4 * zufall(i + 1300), farbe: zufall(i + 1100) < 0.65 ? 'warm' : 'W', hell: 0.8 + 0.8 * zufall(i + 1200), gross: 0.75 }));
  return aus;
}
