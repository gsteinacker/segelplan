import { hoeheAt, type Harbor } from './harbor';
import { pointIn } from './kai';

// Prototyp „Hafenkino wörtlich genommen“: zwei alte Herren auf einer Bank, die das Manöver kommentieren. Hier stehen Platz und
// Sprüche (ohne DOM), das Bild rechnet src/view/zuschauerView.ts. Hinnerk und Fiete sind erfunden.

export const NAMEN = ['Hinnerk', 'Fiete'] as const;
export type Anlass = 'fender' | 'rums' | 'krach' | 'nachbar' | 'leine' | 'gerissen' | 'schraube' | 'grund' | 'sauber' | 'teuer';
export type Regung = 'lachen' | 'klatschen' | 'zeigen' | 'schuetteln';
/** Wichtigeres unterbricht Unwichtigeres */
export const RANG: Record<Anlass, number> = { fender: 0, leine: 1, rums: 2, grund: 3, schraube: 3, gerissen: 3, nachbar: 4, krach: 4, sauber: 5, teuer: 5 };
export const REGUNG: Record<Anlass, [Regung, Regung]> = {
  fender: ['schuetteln', 'schuetteln'], leine: ['zeigen', 'lachen'], rums: ['lachen', 'lachen'], krach: ['lachen', 'lachen'], nachbar: ['zeigen', 'lachen'],
  gerissen: ['lachen', 'schuetteln'], schraube: ['zeigen', 'lachen'], grund: ['lachen', 'schuetteln'], sauber: ['klatschen', 'klatschen'], teuer: ['schuetteln', 'lachen'],
};
/** Rede und Gegenrede */
export const SPRUECHE: Record<Anlass, [string, string][]> = {
  fender: [['Sachte.', 'Schade.'], ['War das schon alles?', 'Abwarten. Die Leinen kommen ja noch.']],
  rums: [['Hast du das gehört?', 'Gehört? Ich hab’s gespürt!'], ['Der parkt nach Gehör.', 'Dann ist er gleich fertig.'], ['Der Kai war gestern auch schon da.', 'Aber nicht so weit vorn!']],
  krach: [['Jetzt ist die Mauer kaputt!', 'Nee. Die Mauer nicht.'], ['Das wird teuer.', 'Für uns ist es umsonst!'], ['Zugabe!', 'Bloß nicht, so viel Gelcoat gibt’s gar nicht.']],
  nachbar: [['Der begrüßt seinen Nachbarn.', 'Mit Handschlag!'], ['Wem gehört das Boot?', 'Dem, der gleich angerannt kommt.']],
  leine: [['Die Leine ist zu kurz.', 'Oder der Hafen zu breit.'], ['Wirft er noch oder winkt er?', 'Er winkt. Wink zurück!'], ['Wollen wir ihm helfen?', 'Und dann? Dann ist es ja vorbei.']],
  gerissen: [['Da hat was geknallt.', 'Das war die gute Leine.']],
  schraube: [['Jetzt ist es still.', 'Ja. Die Leine ist in der Schraube.']],
  grund: [['Warum fährt der nicht weiter?', 'Der ist schon da. Unten.']],
  sauber: [['Hm. Der konnte das.', 'Dafür sitzen wir hier seit heute früh?'], ['Kein Kratzer.', 'Morgen setzen wir uns woanders hin.'], ['Nicht schlecht.', 'Nicht schlecht? Das war langweilig!']],
  teuer: [['Er ist fest.', 'Die Werft freut sich auch.'], ['Angekommen ist er ja.', 'Das meiste von ihm.']],
};

export interface Platz { x: number; y: number; psi: number; z: number }

/** Platz für die Bank: ebenes Land mit freiem Blick auf den Liegeplatz, am liebsten rund 9 m weit weg; null = keiner.
 *  ziel: Liegeplatz der Aufgabe oder Lektion; ohne (frei fahren) der erste im Hafen */
export function bankPlatz(h: Harbor, ziel?: { x: number; y: number } | null): Platz | null {
  const z = ziel ?? Object.values(h.tasks).map((t) => t.zone).find((q) => q) ?? h.tasks.ablegen.start;
  return bankPlatzBei(h, z.x, z.y);
}
function bankPlatzBei(h: Harbor, zx: number, zy: number): Platz | null {
  const land = h.areas.length ? h.areas.filter((a) => a.kind === 'land') : h.blocks.filter((b) => b.kind === 'kai' && !b.mole)
    .map((b) => ({ kind: 'land' as const, top: (b.hoch ?? 1.3) + 0.12 /* Deckplatte */, pts: [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]] as [number, number][] }));
  const rand = 1, haeuser = [...h.buildings, ...(h.stadt ?? [])].filter((b) => b.x0 < zx + 105 && b.x1 > zx - 105 && b.y0 < zy + 105 && b.y1 > zy - 105);
  const imHaus = (x: number, y: number) => haeuser.some((b) => x > b.x0 - rand && x < b.x1 + rand && y > b.y0 - rand && y < b.y1 + rand
    // schräge oder verwinkelte Häuser: der Umriss zählt, nicht das Rechteck darum
    && (!b.pts || [[0, 0], [rand, 0], [-rand, 0], [0, rand], [0, -rand]].some(([u, v]) => pointIn(b.pts!, x + u, y + v))));
  const baeume = h.umgebung?.baeume ?? [];
  let best: Platz | null = null, kosten = Infinity;
  for (let r = 4; r <= 100; r += 1) for (let k = 0; k < 36; k++) {
    const w = (k * Math.PI) / 18, x = zx + r * Math.cos(w), y = zy + r * Math.sin(w), c = Math.abs(r - 9);
    if (c >= kosten) continue;
    const psi = w + Math.PI, co = Math.cos(psi), si = Math.sin(psi);
    // Stellfläche mit Platz für die Füße: 2,4 m breit, 1,8 m tief
    const a = land.find((q) => pointIn(q.pts, x, y));
    if (!a || [[1, 1.2], [1, -1.2], [-0.8, 1.2], [-0.8, -1.2]].some(([v, s]) => !pointIn(a.pts, x + v * co - s * si, y + v * si + s * co))) continue;
    if (imHaus(x, y) || h.points.some((p) => Math.hypot(p.x - x, p.y - y) < 1.6) || baeume.some(([bx, by]) => Math.hypot(bx - x, by - y) < 2)) continue;
    let frei = true;
    for (let d = 1; d < r && frei; d += 1) frei = !imHaus(x + d * co, y + d * si);
    if (!frei) continue;
    best = { x, y, psi, z: a.top + hoeheAt(h.hoehen, x, y) }; kosten = c;
  }
  return best;
}
