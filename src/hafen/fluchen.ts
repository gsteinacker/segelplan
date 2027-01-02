// Der Skipper flucht, wenn etwas schiefgeht (Wunsch von Nutzern). Nur Worte und Ton, ohne Einfluss auf Fahrt oder Bewertung.
// Harmlose Kraftausdrücke, niemand wird beschimpft außer Hafen, Boot, Wind und Technik. Ohne DOM; Sprechblase in main.ts.
// Nach einem Rums denkt er manchmal schon an die Arbeit im Winterlager (statt einer Werftrechnung, Entscheidung vom 2026-12-30).

import type { Rumpfart } from './klangStoss';

export type Fluchgrund = 'kai' | 'steg' | 'dalbe' | 'boot' | 'boje' | 'heck' | 'grund' | 'schraube' | 'gerissen' | 'leine' | 'patenthalse' | 'klemmt' | 'haengt' | 'crew' | 'geschafft' | 'prost' | 'russ' | 'kratzer' | 'macke';

const SPRUECHE: Record<Exclude<Fluchgrund, 'kratzer' | 'macke'>, string[]> = {
  kai: ['Wer hat denn die Mauer da hingestellt?!', 'Beton! Warum muss das immer Beton sein!', 'Himmel, Arsch und Zwirn, die Mauer!', 'Der schöne Lack! Der war NEU!', 'Kreuzbirnbaum und Hollerstauden!', 'Ich hab doch gebremst! Ich HAB gebremst!',
    'Donnerwetter, wer hat den Hafen so eng gebaut?!'],
  steg: ['Der Steg ist mir vors Boot gelaufen!', 'Verflixt und zugenäht, der Steg!', 'So ein Mist! Steht der schon immer da?', 'Himmel noch mal, wer baut denn hier einen Steg hin!', 'Verdammte Hacke!', 'Das war Holz. Hoffentlich nur deren Holz.'],
  dalbe: ['Wieder so ein Pfahl! Das ist doch kein Wald hier!', 'Sakra, dieser Dalben!', 'Zwei Meter Platz, und ich treff den Pfahl!', 'Zefix, der stand eben noch woanders!', 'Slalom! Bin ich denn beim Skifahren?!', 'Die Dinger wachsen nachts nach, ich schwör’s!'],
  boot: ['Oh nein. Oh nein, oh nein, oh nein.', 'Himmelherrgott, ausgerechnet das teure!', 'Schnell weg. Nein, bleib! Nein, weg!', 'Das kriegt man rauspoliert. Oder?', 'Hat das jemand gesehen? Alle haben das gesehen!', 'Herrschaftszeiten, muss der genau hier liegen?!', 'Wo sind die Fender? Wo sind die verdammten FENDER?!'],
  boje: ['Eine Boje! Das ganze Meer ist frei, und ich treff die Boje!', 'Verflixtes Ding, geh aus dem Weg!', 'Die war doch eben noch weiter links!'],
  heck: ['Kruzitürken, das Heck!', 'Himmel, ist dieses Heck lang!', 'Hinten sind wir auch noch nicht zu Ende!', 'Wer hat denn da hinten noch Boot drangebaut?!', 'Vorn war doch alles frei! Vorn!', 'Das Heck! Immer dieses Heck!', 'Kann hinten mal jemand gucken? HINTEN!'],
  grund: ['Himmel, wo ist denn das Wasser hin?!', 'Das stand nicht in der Karte! … Doch. Stand es.', 'Na bravo. Jetzt sind wir eine Insel.', 'Sakrament, schon wieder Sand!', 'Keiner geht baden. Wir stehen hier nur kurz.', 'Zwei Meter! Mehr will ich ja gar nicht! Zwei Meter!'],
  schraube: ['Wer hat die Leine … Wer war das?! WER WAR DAS?!', 'Kruzifix, die Schraube!', 'Zefix! Und wer taucht jetzt? Ich nicht!', 'Leinen gehören aufs Boot! AUFS BOOT!', 'Motor aus. Laune auch.'],
  gerissen: ['Die war fast neu! Die ist erst von neunzehnhundertneunzig!', 'Himmelherrgott, die gute Leine!', 'Peng. Hundert Euro. Peng.', 'Verdammte Hacke, wer hat da so gezogen?! … Ja, gut.', 'Kopf runter! Und dann: Sakrament noch mal!'],
  leine: ['Werfen! Nicht streicheln, WERFEN!', 'So ein Mist, noch mal!', 'An Land damit, nicht ins Wasser!', 'Verflixt, ein Meter! Ein einziger Meter!', 'Himmel noch mal, der Poller ist doch groß genug!'],
  patenthalse: ['KOPF WEG! Himmel, Arsch und Zwirn!', 'Der Baum! Zefix, der Baum!', 'Donner und Doria! Leben noch alle?', 'Das war Absicht! … Nein, war es nicht.', 'Sakra, jetzt bin ich wach!'],
  klemmt: ['Jetzt klemmt das auch noch!', 'Komm schon, du störrisches Tuch!', 'Verflixt und zugenäht! Im wahrsten Sinne!', 'Ziehen! Fester! … Nein, aufhören!'],
  haengt: ['Wir hängen! Himmel, wir HÄNGEN!', 'Fieren! Fiiieren! Alles los!', 'Mein Kaffee! Mein KAFFEE!', 'Kruzitürken, wer hat die Leine belegt?!'],
  crew: ['Wo ist denn … Kruzifix, die stehen ja noch an Land!', 'Himmel, fehlt da nicht jemand?', 'Einsteigen! Das ist kein Ausflugsdampfer!'],
  geschafft: ['Na also. War doch ganz einfach.', 'Geht doch! Kein Wort zu niemandem.', 'Fest. Und wer fragt: Das war genau so geplant.', 'So. Und jetzt redet keiner mehr drüber.', 'Ich hab überhaupt nicht geschrien. Wer hat geschrien?'],
  // Der Dampfer zieht in Luv vorbei
  russ: ['Der Ruß! Der ganze Ruß auf mein Teakdeck!', 'Pfui Deibel! Unter Deck mit der Wäsche!', 'Himmel, Arsch und Kohlenkeller! Das Segel war WEISS!', 'Schönes Schiff. Aber muss der in Luv vorbei?!', 'Ich hab Kohle im Kaffee! KOHLE! Im KAFFEE!',
    'Neunzehnhundertacht! Da gab es noch keine Filter!', 'Luken dicht! Der heizt mit Briketts!', 'Kruzifix, wir sehen aus wie die Schornsteinfeger!', 'Fahr doch in Lee, du alter Kohlenkasten!'],
  // Trinksprüche beim Anlegebier: trocken, Rasmus und Neptun bekommen ihren Schluck
  prost: ['Skål!', 'Auf Rasmus!', 'Auf die Gesundheit!', 'Prost! Ein Schluck für Rasmus, der Rest für uns.', 'Auf Rasmus! Möge er morgen von achtern pusten.', 'Prost, Neptun! Danke, dass du uns zurückgegeben hast.', 'Nich lang schnacken, Kopp in’n Nacken!', 'Prost! Der Kai steht noch, wir auch.',
    'Auf die Crew! Keiner ging baden, das ist die halbe Miete.', 'Das beste Manöver des Tages: Flasche auf.', 'Rasmus kriegt den ersten Schluck. Einen kleinen. Er war heute frech.', 'Neptun hat zugesehen. Ich glaube, er hat genickt.', 'Prost! Ab jetzt wird jeder andere Anleger kommentiert.',
    'Skål! Auf eine Handbreit Wasser unterm Kiel und keine im Schiff.', 'Leinen fest, Motor aus, Flasche auf. In dieser Reihenfolge.', 'Prost! Und morgen erzählen wir, es waren sieben Windstärken.', 'Ein Boot ist ein Loch im Wasser. Dieses hier hat wenigstens Bier.', 'Auf uns! Und auf die Fender, die Helden des Alltags.',
    'Neptun, alter Freund, der hier geht auf dich. Also, der Schaum.', 'Prost! Schweigen, trinken, wichtig aufs Wasser gucken.', 'Rasmus, hier dein Anteil. Quittung brauche ich keine.'],
};
/** Selbstironisch an die Ausbesserung denken: kratzer nach einem leichten Rums, macke nach einem harten; je nach Rumpf */
const WERKSTATT: Record<Rumpfart, Record<'kratzer' | 'macke', string[]>> = {
  gfk: {
    kratzer: ['Na schön. Im Winterlager wird mir wenigstens nicht langweilig.', 'Polieren. Ich liebe Polieren. Ehrlich.', 'Das kommt mit Politur raus. Mit viel Politur. Und viel Winter.',
      'Prima, ein neues Projekt für die Halle.', 'Schleifpapier, Körnung achthundert. Ich weiß schon, was ich Weihnachten mache.', 'Gelcoat hab ich noch. Von letztem Jahr. Von genau dieser Stelle.',
      'Wieder ein Wochenende mit Spachtel und Kaffee. Ich freu mich schon.'],
    macke: ['Matte, Harz, Rolle. Das kann ich im Schlaf.', 'Gut, dass ich mit GFK-Schäden Übung hab. Viel Übung.', 'Epoxi hab ich zum Glück immer an Bord. Aus Gründen.',
      'Zwei Lagen Matte, einmal schleifen, einmal Gelcoat. Routine.', 'Ich sollte mir einen Laminierkurs als Dozent anrechnen lassen.', 'Das wird ein schöner Winter. Mit Atemschutzmaske.',
      'Laminieren ist wie Radfahren. Man verlernt es nicht, wenn man es dauernd macht.'],
  },
  holz: {
    kratzer: ['Schleifen, lackieren, schleifen, lackieren. Achtmal. Mein Winter ist gerettet.', 'Der Lack! Na gut, der wollte eh mal neu.', 'Da kommt Klarlack drauf, dann sieht das keiner. Außer mir. Jeden Tag.',
      'Ein Holzboot muss man eben pflegen. Dieses hier ganz besonders.', 'Pinsel und Schleifklotz liegen schon bereit. Seit letztem Mal.'],
    macke: ['Ausspänen. Ein schönes Wort für viel Arbeit.', 'Ein neues Stück Mahagoni, sauber eingepasst. Kann ich. Leider.', 'Holz ist geduldig. Ich auch. Den ganzen Winter.',
      'Die Planke kenne ich jetzt besser als meine Verwandtschaft.', 'Leim, Zwinge, Hobel. Das alte Lied.'],
  },
  metall: {
    kratzer: ['Aluminium. Das nimmt nicht übel. Der Lack schon.', 'Ein bisschen Farbe, und keiner merkt was.', 'Schleifen und streichen. Das kann man ja im Winter.'],
    macke: ['Ausbeulen. Klopfen, gucken, klopfen. Mein Hobby.', 'Da muss der Schweißer ran. Der kennt mich schon.', 'Spachtel auf Alu. Das wird ein langer Winter.'],
  },
};
/** Mit dem Schärenkreuzer denkt er beim ersten Rums jeder Fahrt an Erdmann Braschos (Segeljournalist, Eigner der Swede 55 Gamle Swede, Idee vom 2026-12-30).
 *  Nur freundlich: Was Erdmann sagen würde, steht nicht da */
const ERDMANN = {
  leicht: ['Pst. Nicht dem Erdmann erzählen.', 'Gut, dass Erdmann das nicht gesehen hat.', 'Ein Schärenkreuzer verzeiht viel. Erdmann eher nicht.'],
  hart: ['Wenn das der Erdmann Braschos gesehen hätte …', 'Das schreibt Erdmann zum Glück nicht in seinen nächsten Artikel.', 'Hoffentlich hat Erdmann gerade nicht hergeschaut.', 'Sechzehn Meter Reimers, und ich fahr sie gegen die Wand. Erdmann darf das nie erfahren.'],
};
const ANSTOSS: Fluchgrund[] = ['kai', 'steg', 'dalbe', 'boot', 'heck', 'kratzer', 'macke'];
/** ab der vierten Panne platzt ihm bei jeder zweiten Gelegenheit der Kragen */
const ANFALL = [
  'Mir reicht’s! Ich verkauf den Kahn!', 'Kruzifix, Sakrament, ich fahr nur noch Tretboot!', 'Alle still! Keiner sagt was! KEINER!', 'Morgen kauf ich einen Wohnwagen!', 'Ich geh jetzt unter Deck und komm nie wieder rauf!',
  'Golf! Andere Leute spielen GOLF!', 'Wessen Idee war das? Meine? Dann war es eine blöde Idee!', 'Nächstes Jahr Berge! Da gibt es keine Stege!', 'Himmel, Arsch, Zwirn und das ganze Nähkästchen!',
];
/** Wichtigeres fällt dem Skipper selbst ins Wort */
const RANG: Record<Fluchgrund, number> = { leine: 0, klemmt: 0, russ: 0, crew: 1, boje: 1, geschafft: 1, prost: 2, dalbe: 2, steg: 2, kai: 2, heck: 2, haengt: 3, boot: 3, grund: 3, patenthalse: 3, gerissen: 3, schraube: 4, kratzer: 2, macke: 3 };
/** So lange (s) wiederholt er sich beim selben Anlass nicht: Eine Leine geht oft daneben */
const PAUSE: Partial<Record<Fluchgrund, number>> = { leine: 25, klemmt: 15, crew: 20, haengt: 20, kratzer: 40, macke: 40 };

/** Skipper mit Gedächtnis: Jede Panne macht ihn wütender, jeder Spruch kommt erst wieder, wenn die anderen seiner Liste dran waren */
export class Skipperlaune {
  private wut = 0;
  private gesagt: string[] = [];
  private erdmannDran = true;
  private zuletzt: Partial<Record<Fluchgrund, number>> = {};
  /** bis dahin (s) redet er noch, mit diesem Rang */
  private redet = { bis: -1, rang: 0 };
  constructor(private zufall: () => number = Math.random) {}
  neu() { this.wut = 0; this.gesagt = this.gesagt.filter((s) => SPRUECHE.prost.includes(s)); /* Trinksprüche wechseln auch von Anleger zu Anleger ab */ this.zuletzt = {}; this.redet = { bis: -1, rang: 0 }; this.erdmannDran = true; }
  /** Beim Anstoßen fällt er sich selbst ins Wort: Zu jedem Bier gehört ein Trinkspruch */
  verstumme() { this.redet = { bis: -1, rang: 0 }; }
  /** t = Uhr in s; heftig zählt doppelt. null: Er schweigt, weil er noch redet, sich gerade erst aufgeregt hat oder nichts zu meckern hatte */
  sagt(grund: Fluchgrund, t: number, heftig = false, rumpf: Rumpfart = 'gfk', schaerenkreuzer = false): string | null {
    if (t < this.redet.bis && RANG[grund] <= this.redet.rang) return null;
    if (t - (this.zuletzt[grund] ?? -1e9) < (PAUSE[grund] ?? 0)) return null;
    if (schaerenkreuzer && this.erdmannDran && ANSTOSS.includes(grund)) {
      this.erdmannDran = false; this.wut += heftig ? 2 : 1;
      const liste = ERDMANN[heftig || grund === 'macke' ? 'hart' : 'leicht'], wort = liste[Math.min(liste.length - 1, Math.floor(this.zufall() * liste.length))];
      this.zuletzt[grund] = t; this.redet = { bis: t + dauer(wort), rang: RANG[grund] };
      return wort;
    }
    if (grund === 'geschafft') { if (this.wut < 2) return null; this.wut = 0; } else if (grund !== 'prost' && grund !== 'russ') this.wut += heftig ? 2 : 1;
    const liste = grund !== 'geschafft' && grund !== 'prost' && grund !== 'russ' && this.wut >= 4 && this.zufall() < 0.5 ? ANFALL
      : grund === 'kratzer' || grund === 'macke' ? WERKSTATT[rumpf][grund] : SPRUECHE[grund];
    let frei = liste.filter((s) => !this.gesagt.includes(s));
    if (!frei.length) { const letzter = this.gesagt[this.gesagt.length - 1]; this.gesagt = this.gesagt.filter((s) => !liste.includes(s)); this.gesagt.push(letzter); frei = liste.filter((s) => s !== letzter); }
    const wort = frei[Math.min(frei.length - 1, Math.floor(this.zufall() * frei.length))];
    this.gesagt.push(wort); this.zuletzt[grund] = t; this.redet = { bis: t + dauer(wort), rang: RANG[grund] };
    return wort;
  }
}
/** So lange (s) steht ein Fluch im Bild: in Ruhe lesbar, auch während man steuert (Faustregel) */
export const dauer = (wort: string) => Math.min(10, 5.5 + wort.length * 0.06);
