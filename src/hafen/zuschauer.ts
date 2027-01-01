import { Spruchbeutel } from './bier';
import { ZUGESTELLT } from './foerdeby';
import { hoeheAt, type Harbor } from './harbor';
import { pointIn } from './kai';

// „Hafenkino wörtlich genommen“: zwei alte Herren auf einer Bank, die das Anlegen kommentieren (für alle seit 2026-12-30). Hier stehen Platz,
// Sprüche und was sie am Boot bemerken (ohne DOM), das Bild rechnet src/view/zuschauerView.ts. Hinnerk und Fiete sind erfunden: zwei
// Rentner von der Küste, die auch im Urlaub am Hafen sitzen. Sie reden nie über Geld, Werft oder Ausbessern, das denkt der Skipper selbst (fluchen.ts).

export const NAMEN = ['Hinnerk', 'Fiete'] as const;
export type Anlass = 'fender' | 'rums' | 'krach' | 'nachbar' | 'leine' | 'gerissen' | 'schraube' | 'grund' | 'quer' | 'kreuz' | 'haengt' | 'schnell' | 'zoegerlich' | 'lob' | 'sauber' | 'teuer'
  | 'rasant' | 'lahm' | 'anlauf' | 'kreisen' | 'rueckwaerts' | 'nass' | 'flott' | 'segel' | 'segelrein' | 'nacht';
export type Regung = 'lachen' | 'klatschen' | 'zeigen' | 'schuetteln';
/** Wichtigeres unterbricht Unwichtigeres */
export const RANG: Record<Anlass, number> = { fender: 0, leine: 1, kreuz: 1, quer: 2, haengt: 4, schnell: 2, zoegerlich: 1, lob: 1, rums: 2, grund: 3, schraube: 3, gerissen: 3, nachbar: 4, krach: 4, sauber: 5, teuer: 5,
  rasant: 2, lahm: 1, anlauf: 2, kreisen: 1, rueckwaerts: 1, nass: 1, flott: 5, segel: 5, segelrein: 2, nacht: 5 };
export const REGUNG: Record<Anlass, [Regung, Regung]> = {
  fender: ['schuetteln', 'schuetteln'], leine: ['zeigen', 'lachen'], rums: ['lachen', 'lachen'], krach: ['lachen', 'lachen'], nachbar: ['zeigen', 'lachen'],
  schnell: ['zeigen', 'schuetteln'], zoegerlich: ['schuetteln', 'lachen'], quer: ['zeigen', 'lachen'], kreuz: ['schuetteln', 'lachen'], haengt: ['lachen', 'klatschen'], lob: ['schuetteln', 'klatschen'],
  gerissen: ['lachen', 'schuetteln'], schraube: ['zeigen', 'lachen'], grund: ['lachen', 'schuetteln'], sauber: ['klatschen', 'klatschen'], teuer: ['schuetteln', 'lachen'],
  rasant: ['zeigen', 'schuetteln'], lahm: ['schuetteln', 'lachen'], anlauf: ['zeigen', 'lachen'], kreisen: ['zeigen', 'schuetteln'], rueckwaerts: ['zeigen', 'schuetteln'],
  nass: ['zeigen', 'lachen'], flott: ['schuetteln', 'klatschen'], segel: ['klatschen', 'klatschen'], segelrein: ['zeigen', 'schuetteln'], nacht: ['schuetteln', 'klatschen'],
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
    ['Hat’s ihn?', 'Nee. Den Kai hat’s.'],
    ['Zugabe!', 'Bloß nicht, die Bank wackelt schon.'],
    ['Bremsen wird überschätzt.', 'Der Kai macht das schon.'],
    ['Hält der Kaffee?', 'Meiner ja. Seiner nicht.'],
  ],
  nachbar: [
    ['Der begrüßt seinen Nachbarn.', 'Mit Handschlag!'],
    ['Wem gehört das Boot?', 'Dem, der gleich angerannt kommt.'],
    ['Jetzt kennen sie sich.', 'Heut Abend trinken sie zusammen. Müssen sie.'],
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
  rasant: [
    ['Der hat’s eilig.', 'Sein Bier wird warm.'],
    ['Junge, Junge. Fiete, zieh die Füße ein.', 'Hab ich schon. Und den Kopf.'],
    ['Kommt der rein oder will der durch?', 'Durch. Hinten raus.'],
    ['Wo brennt’s denn?', 'Beim Hafenmeister. Gleich.'],
    ['So schnell war ich nicht mal mit Zwanzig.', 'Du warst nie Zwanzig.'],
    ['Weißt du noch, wie man bremst?', 'Rückwärts. Er weiß das noch nicht.'],
    ['Der fährt nach Fahrplan.', 'Und der Kai nach Grundbuch.'],
  ],
  lahm: [
    ['Fiete, hol mal ’n Kaffee.', 'Lohnt sich. Das dauert.'],
    ['Bewegt der sich?', 'Doch. Ich hab ihn an der Tonne gemessen.'],
    ['Kommt der heute noch?', 'Wenn er sich beeilt, zum Abendbrot.'],
    ['Der schleicht ja.', 'Vorsicht ist die Mutter der Porzellankiste.'],
    ['Wie lange sitzen wir schon?', 'Seit er rein ist. Ewig.'],
    ['Ich glaub, der Wind schiebt ihn.', 'Dann ist er gleich da. Nächste Woche.'],
    ['Schlaf nicht ein.', 'Weck mich, wenn er fest ist.'],
  ],
  anlauf: [
    ['Schon wieder da.', 'Er wollte nur mal gucken, ob’s noch passt.'],
    ['Zweiter Versuch.', 'Der erste war nur zum Üben.'],
    ['Kennst du den?', 'Inzwischen ja. Ganz gut sogar.'],
    ['Noch ’ne Runde?', 'Ehrenrunde. Steht ihm zu.'],
    ['Aller guten Dinge sind drei.', 'Pass auf, der schafft auch vier.'],
    ['Einmal geht noch.', 'Hat ja keiner Eile. Außer dem Bier.'],
  ],
  kreisen: [
    ['Will der anlegen?', 'Das weiß er selbst noch nicht.'],
    ['Macht der ’ne Hafenrundfahrt?', 'Ohne Ansage. Und ohne Fischbrötchen.'],
    ['Der guckt sich die Liegeplätze an.', 'Wie beim Wohnungskauf. Alles besichtigen, nichts nehmen.'],
    ['Der dreht ja Kreise.', 'Damit er nicht schwindelig wird, immer schön andersrum.'],
    ['Hin, her, hin.', 'Wie ’n Hund, bevor er sich hinlegt.'],
    ['Sucht der was?', 'Den Mut, Fiete. Den Mut.'],
  ],
  rueckwaerts: [
    ['Der kommt ja rückwärts.', 'So sieht er wenigstens, wo er herkommt.'],
    ['Rückwärts! Respekt.', 'Wart’s ab. Noch ist das Heck vorn.'],
    ['Wo will der Bug hin?', 'Der Bug macht Urlaub. Der hat frei.'],
    ['Rückwärts einparken.', 'Konnte meine Frau auch. Nur beim Auto nicht.'],
  ],
  nass: [
    ['Leine ist baden.', 'Die hatte es nötig.'],
    ['Die schwimmt ja.', 'Aber nicht lange. Gleich hat die Schraube sie.'],
    ['Plumps.', 'Holt der die raus oder angelt der?'],
    ['Die Leine wollte zum Fisch.', 'Der Fisch will sie aber nicht.'],
  ],
  flott: [
    ['Rein, fest, fertig.', 'Da kommt man ja gar nicht zum Gucken.'],
    ['Das ging fix.', 'Ich hatte noch nicht mal den Deckel vom Kaffee ab.'],
    ['Zack, fest.', 'Der hat bestimmt was vor.'],
    ['Was war das denn?', 'Ein Anleger. So sieht der aus, wenn’s klappt.'],
  ],
  segel: [
    ['Ohne Maschine!', 'Unter Segel rein. Wie früher.'],
    ['Hast du den Motor gehört?', 'Nee. Der hat keinen gebraucht.'],
    ['Das macht ihm keiner nach.', 'Wir auch nicht. Wir sitzen hier.'],
    ['Der segelt bis an den Kai.', 'Hut ab. Meine Mütze bleibt aber auf.'],
    ['Das erinnert mich an die Jungs und Mädels in Sønderborg, die segeln mit ihren J/80 auch immer in den Hafen.', 'Ja, aber die können das auch.'],
  ],
  /** unter Segeln in der Nähe des Liegeplatzes, noch nicht fest */
  segelrein: [
    ['Das erinnert mich an die Jungs und Mädels in Sønderborg, die segeln mit ihren J/80 auch immer in den Hafen.', 'Ja, aber die können das auch.'],
    ['Kommt der unter Segeln rein?', 'Sieht so aus. Ob er das auch weiß?'],
    ['Der hat den Motor vergessen.', 'Oder der Motor ihn.'],
    ['Segel im Hafen. Mutig.', 'Oder er hat keinen Diesel mehr.'],
  ],
  nacht: [
    ['Im Dunkeln. Sauber.', 'Der sieht mehr als wir.'],
    ['Und das bei Nacht.', 'Wir sitzen nur noch hier, weil’s spannend war.'],
    ['Nicht mal mit der Lampe rumgefuchtelt.', 'Hat er wohl im Gefühl.'],
  ],
  teuer: [
    ['Er ist fest.', 'Mit Anlauf, aber fest.'],
    ['Angekommen ist er ja.', 'Das meiste von ihm.'],
    ['Fest ist fest.', 'Und laut war’s auch.'],
    ['Na, da ist er ja.', 'Man hat ihn kommen hören.'],
    ['Hat er’s geschafft?', 'Er und der Kai. Zusammen.'],
  ],
};

/** Wer gerade an der Reihe ist: Jeder Dialog kommt erst wieder, wenn die anderen zum selben Anlass dran waren */
export class Gerede {
  private beutel = new Map<Anlass, Spruchbeutel<[string, string]>>();
  constructor(private zufall: () => number = Math.random) {}
  zieh(a: Anlass): [string, string] {
    let b = this.beutel.get(a);
    if (!b) this.beutel.set(a, (b = new Spruchbeutel(SPRUECHE[a], this.zufall)));
    return b.zieh();
  }
}

/** Was die beiden vom Boot sehen, je Schritt. abstand: m bis zum Liegeplatz, fahrt: kn über Grund, psi: Kurs (rad), segel: Segel stehen und die Maschine ist aus */
export interface Blick { t: number; dt: number; abstand: number; fahrt: number; psi: number; rueck: boolean; fest: boolean; segel: boolean }
/** ab hier (m) ist er „in der Nähe“, ab hier wieder weg; Faustregeln für den Blick von der Bank (Modell) */
const NAH = 30, WEG = 45;

/** Beobachtet das Anlegen und meldet, worüber es sich zu reden lohnt: zu schnell, quälend langsam, kreisen, mehrere Anläufe, rückwärts.
 *  Faustregeln (Modell): zu schnell über 2,5 kn auf den letzten 20 m; langsam, wenn er nach 2,5 Minuten in der Nähe noch nicht fest ist;
 *  unentschlossen, wenn er in 40 s mehr als eine Dreivierteldrehung macht und kaum näher kommt */
export class Beobachter {
  private nah = false; private seit = -1; private anlaeufe = 0; private rueckT = 0; private rueckGesagt = false; private ohneMotor = true;
  private segelGesagt = false; private rasantT = -1e9; private lahmT = -1e9; private kreisT = -1e9;
  private fenster: { t: number; psi: number; abstand: number }[] = [];
  neu() { Object.assign(this, new Beobachter()); }
  sieh(b: Blick): Anlass | null {
    if (b.fest) return null;
    if (!this.nah && b.abstand < NAH) {
      this.nah = true; this.anlaeufe++;
      if (this.seit < 0) this.seit = b.t;
      this.fenster = [];
      if (this.anlaeufe >= 2) return 'anlauf';
    }
    if (this.nah && b.abstand > WEG) this.nah = false;
    if (!this.nah) return null;
    if (!b.segel) this.ohneMotor = false;
    else if (!this.segelGesagt && b.abstand < 25) { this.segelGesagt = true; return 'segelrein'; }
    if (b.abstand < 20 && b.fahrt > 2.5 && b.t - this.rasantT > 60) { this.rasantT = b.t; return 'rasant'; }
    this.rueckT = b.rueck && b.fahrt > 0.4 ? this.rueckT + b.dt : 0;
    if (this.rueckT > 4 && !this.rueckGesagt) { this.rueckGesagt = true; return 'rueckwaerts'; }
    this.fenster.push({ t: b.t, psi: b.psi, abstand: b.abstand });
    while (this.fenster.length > 2 && b.t - this.fenster[0].t > 40) this.fenster.shift();
    const f = this.fenster;
    if (f.length > 2 && b.t - f[0].t > 30 && b.t - this.kreisT > 90) {
      let dreh = 0;
      for (let i = 1; i < f.length; i++) dreh += Math.abs(Math.atan2(Math.sin(f[i].psi - f[i - 1].psi), Math.cos(f[i].psi - f[i - 1].psi)));
      if (dreh > 1.5 * Math.PI && f[0].abstand - b.abstand < 5) { this.kreisT = b.t; return 'kreisen'; }
    }
    if (b.t - this.seit > 150 && b.t - this.lahmT > 120 && b.t - this.kreisT > 30) { this.lahmT = b.t; return 'lahm'; }
    return null;
  }
  /** Schlusswort, wenn er fest ist: Rums vor allem anderen, dann unter Segel, nachts, flott und sonst sauber */
  ende(t: number, blessuren: number, nacht: boolean): Anlass {
    if (blessuren) return 'teuer';
    if (this.ohneMotor && this.anlaeufe > 0) return 'segel';
    if (nacht) return 'nacht';
    return this.seit >= 0 && t - this.seit < 45 ? 'flott' : 'sauber';
  }
}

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

export interface Kasten { l: number; r: number; o: number; u: number }
/** Platz für die beiden Sprechblasen (b × h, Lage der linken oberen Ecke), der keine andere Blase verdeckt: so nah wie möglich an der gewünschten Stelle.
 *  Ist nirgends Platz, der mit der kleinsten Überdeckung */
export function weicheAus(x: number, y: number, b: number, h: number, feld: Kasten, meiden: Kasten[], luft = 8): [number, number] {
  const grenze = (p: number, von: number, bis: number) => Math.max(von, Math.min(Math.max(von, bis), p));
  const xs = [x, ...meiden.flatMap((m) => [m.l - luft - b, m.r + luft])].map((p) => grenze(p, feld.l, feld.r - b)), ys = [y, ...meiden.flatMap((m) => [m.u + luft, m.o - luft - h])].map((p) => grenze(p, feld.o, feld.u - h));
  let best: [number, number] = [xs[0], ys[0]], wert = Infinity;
  for (const p of xs) for (const q of ys) {
    const deckt = meiden.reduce((s, m) => s + Math.max(0, Math.min(p + b, m.r) - Math.max(p, m.l)) * Math.max(0, Math.min(q + h, m.u) - Math.max(q, m.o)), 0), w = deckt * 1e4 + Math.hypot(p - xs[0], q - ys[0]);
    if (w < wert) { wert = w; best = [p, q]; }
  }
  return best;
}
