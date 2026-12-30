import { ZUGESTELLT } from './foerdeby';
import { hoeheAt, type Harbor } from './harbor';
import { pointIn } from './kai';

// Prototyp „Hafenkino wörtlich genommen“: zwei alte Herren auf einer Bank, die das Manöver kommentieren. Hier stehen Platz und
// Sprüche (ohne DOM), das Bild rechnet src/view/zuschauerView.ts. Hinnerk und Fiete sind erfunden.

export const NAMEN = ['Hinnerk', 'Fiete'] as const;
export type Anlass = 'fender' | 'rums' | 'krach' | 'nachbar' | 'leine' | 'gerissen' | 'schraube' | 'grund' | 'quer' | 'kreuz' | 'haengt' | 'schnell' | 'zoegerlich' | 'lob' | 'sauber' | 'teuer';
export type Regung = 'lachen' | 'klatschen' | 'zeigen' | 'schuetteln';
/** Wichtigeres unterbricht Unwichtigeres */
export const RANG: Record<Anlass, number> = { fender: 0, leine: 1, kreuz: 1, quer: 2, haengt: 4, schnell: 2, zoegerlich: 1, lob: 1, rums: 2, grund: 3, schraube: 3, gerissen: 3, nachbar: 4, krach: 4, sauber: 5, teuer: 5 };
export const REGUNG: Record<Anlass, [Regung, Regung]> = {
  fender: ['schuetteln', 'schuetteln'], leine: ['zeigen', 'lachen'], rums: ['lachen', 'lachen'], krach: ['lachen', 'lachen'], nachbar: ['zeigen', 'lachen'],
  schnell: ['zeigen', 'schuetteln'], zoegerlich: ['schuetteln', 'lachen'], quer: ['zeigen', 'lachen'], kreuz: ['schuetteln', 'lachen'], haengt: ['lachen', 'klatschen'], lob: ['schuetteln', 'klatschen'],
  gerissen: ['lachen', 'schuetteln'], schraube: ['zeigen', 'lachen'], grund: ['lachen', 'schuetteln'], sauber: ['klatschen', 'klatschen'], teuer: ['schuetteln', 'lachen'],
};
/** Rede und Gegenrede */
export const SPRUECHE: Record<Anlass, [string, string][]> = {
  fender: [
    ['Sachte.', 'Schade.'],
    ['War das schon alles?', 'Abwarten. Die Leinen kommen ja noch.'],
    ['Dafür hat er die Dinger ja.', 'Sonst wären sie auch nur Deko.'],
    ['Quietscht.', 'Der Fender lebt noch.'],
  ],
  rums: [
    ['Hast du das gehört?', 'Gehört? Ich hab’s gespürt!'],
    ['Der parkt nach Gehör.', 'Dann ist er gleich fertig.'],
    ['Der Kai war gestern auch schon da.', 'Aber nicht so weit vorn!'],
    ['Einmal klopfen heißt herein.', 'Er klopft bestimmt noch mal.'],
    ['Jetzt weiß er, wo die Mauer ist.', 'Die Mauer weiß es auch.'],
  ],
  krach: [
    ['Jetzt ist die Mauer kaputt!', 'Nee. Die Mauer nicht.'],
    ['Das wird teuer.', 'Für uns ist es umsonst!'],
    ['Zugabe!', 'Bloß nicht, so viel Gelcoat gibt’s gar nicht.'],
    ['Bremsen wird überschätzt.', 'Der Kai macht das schon.'],
    ['Hält der Kaffee?', 'Meiner ja. Seiner nicht.'],
  ],
  nachbar: [
    ['Der begrüßt seinen Nachbarn.', 'Mit Handschlag!'],
    ['Wem gehört das Boot?', 'Dem, der gleich angerannt kommt.'],
    ['Jetzt kennen sie sich.', 'Die Versicherungen auch bald.'],
    ['So findet man Freunde.', 'Oder einen Anwalt.'],
  ],
  leine: [
    ['Die Leine ist zu kurz.', 'Oder der Hafen zu breit.'],
    ['Wirft er noch oder winkt er?', 'Er winkt. Wink zurück!'],
    ['Wollen wir ihm helfen?', 'Und dann? Dann ist es ja vorbei.'],
    ['Schöner Wurf.', 'Schade, dass da kein Poller steht.'],
    ['Früher sind wir gesprungen.', 'Und wie oft waren wir nass?'],
  ],
  schnell: [
    ['Der hat es aber eilig.', 'Das hintere Tor ist zu. Weiß er das?'],
    ['Bremst der noch?', 'Das Tor bremst.'],
    ['Will der durch?', 'Durch schon. Nur nicht so.'],
    ['Halt deine Mütze fest!', 'Und den Kaffee!'],
    ['Früher gab’s hier Tempo sechs.', 'Für die Radfahrer.'],
  ],
  zoegerlich: [
    ['Kommt der noch?', 'Der kommt. Diese Woche.'],
    ['Will er rein oder guckt er nur?', 'Er guckt, ob er rein will.'],
    ['Ist der Motor an?', 'Doch, doch. Man hört ihn zweifeln.'],
    ['Als er losfuhr, war ich noch jung.', 'Da warst du auch schon alt.'],
    ['Die Schleuse beißt nicht.', 'Sag das nicht. Sie macht zu.'],
  ],
  quer: [
    ['Will der parken oder wenden?', 'Der sperrt ab. Falls noch einer kommt.'],
    ['Die Schleuse ist länger als breit.', 'Das merkt er gleich.'],
    ['Passt der quer?', 'Nein. Aber er probiert es!'],
    ['Der liegt ja wie ein Korken.', 'Fehlt nur noch der Wein.'],
  ],
  kreuz: [
    ['Strickt der was?', 'Zwei links, zwei rechts.'],
    ['Vorn ist hinten fest.', 'Und hinten vorn. Hebt sich auf.'],
    ['Ist das ein Knoten?', 'Das ist ein ganzes Paket.'],
    ['Und wie kriegt er das wieder auf?', 'Mit dem Messer. Wie alle.'],
  ],
  haengt: [
    ['Er hängt! Er hängt!', 'Hähähä! Darauf warten wir seit heute früh!'],
    ['Guck, ein Boot am Haken.', 'Hähähä! Wie beim Räuchern!'],
    ['Müsste er nicht fieren?', 'Pscht! Sag’s ihm nicht! Hähähä!'],
    ['Das Wasser geht, er bleibt.', 'Hähähä! Treue Seele!'],
    ['Jetzt sieht man das Unterwasserschiff.', 'Hähähä! Müsste er mal streichen!'],
  ],
  gerissen: [
    ['Da hat was geknallt.', 'Das war die gute Leine.'],
    ['Jetzt hat er zwei Leinen.', 'Zwei kurze.'],
    ['War die neu?', 'Jetzt braucht er eine neue.'],
  ],
  schraube: [
    ['Jetzt ist es still.', 'Ja. Die Leine ist in der Schraube.'],
    ['Aufgewickelt hat er sie ordentlich.', 'Nur am falschen Ende.'],
  ],
  grund: [
    ['Warum fährt der nicht weiter?', 'Der ist schon da. Unten.'],
    ['Da steht doch eine Tonne.', 'Die steht da schon seit Jahren.'],
    ['Der misst die Tiefe von Hand.', 'Mit dem Kiel. Ganz genau.'],
  ],
  lob: [
    ['War das schon alles?', 'Der kann das ja …'],
    ['Na denn.', 'Auf den Skipper!'],
    ['Da kann man nicht meckern.', 'Ich hab’s versucht.'],
    ['Glück gehabt.', 'Sah aber geübt aus.'],
    ['Hast du was gehört?', 'Nee. Das ist es ja.'],
    ['Ging so.', 'Von dir ist das ein Heiratsantrag.'],
    ['Der hat das schon mal gemacht.', 'Mindestens zweimal.'],
    ['Kann man so machen.', 'Muss man sogar.'],
  ],
  sauber: [
    ['Hm. Der konnte das.', 'Dafür sitzen wir hier seit heute früh?'],
    ['Kein Kratzer.', 'Morgen setzen wir uns woanders hin.'],
    ['Nicht schlecht.', 'Nicht schlecht? Das war langweilig!'],
    ['Und nu?', 'Nu nix. Der ist fest.'],
    ['Ich hätt’s genauso gemacht.', 'Du hast noch nie so angelegt.'],
    ['Hat der überhaupt geschrien?', 'Keinen Ton. Unheimlich.'],
    ['Die Crew redet noch miteinander.', 'Das hält keine Ehe aus.'],
    ['Dafür hab ich den Kaffee kalt werden lassen.', 'Trink aus. Auf den Skipper!'],
    ['Der nimmt uns die Arbeit weg.', 'Welche Arbeit?'],
    ['Ist der von hier?', 'Muss wohl.'],
    ['Den Namen merken wir uns.', 'Warum? Über den gibt’s nichts zu erzählen.'],
    ['Zeig ihm bloß nicht, dass du klatschst.', 'Mir war kalt an den Händen.'],
  ],
  teuer: [
    ['Er ist fest.', 'Die Werft freut sich auch.'],
    ['Angekommen ist er ja.', 'Das meiste von ihm.'],
    ['Fest ist fest.', 'Der Rest ist Spachtelmasse.'],
  ],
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
  const imHaus = (x: number, y: number) => (!!h.ort && ZUGESTELLT.some(([a, b, c, d]) => { const u = x - (h.ortLage?.dx ?? 0), v = y - (h.ortLage?.dy ?? 0); return u > a - rand && u < c + rand && v > b - rand && v < d + rand; })) || haeuser.some((b) => x > b.x0 - rand && x < b.x1 + rand && y > b.y0 - rand && y < b.y1 + rand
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
