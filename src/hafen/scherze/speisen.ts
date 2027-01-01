// Was jemand zu essen und zu trinken holt. Von selbst nur dort, wo es eine besondere Bude gibt (BUDEN); sonst auf Klick aufs Bier: in Dänemark Hot Dogs, in Deutschland Fischbrötchen.
// Das Bier ist das ortsübliche. * am 2026-12-29 nachgelesen, sonst aus dem Gedächtnis; weitere Speisen auf Vorrat: docs/plaene/scherze.md
import type { Becher, Essen } from '../../view/essen';

export interface Speise {
  /** ohne Artikel, wie in „Ich hol uns …“ */
  essen: string; form: Essen;
  /** mit Artikel, wie in „und dazu …“ */
  trinken: string; becher: Becher;
  /** Bude, wie in „Ich lauf schnell …“; ort: dorthin geht es, wenn das Boot nah genug liegt */
  wohin?: string; ort?: [number, number];
  /** ein eigener Spruch beim Losgehen oder beim Bringen, reihum mit den üblichen */
  los?: string[]; da?: string[];
  /** Der Skipper mag keinen Fisch */
  fisch?: true;
  /** Bügelflasche: Plop! */
  plop?: true;
  /** Der Skipper hält nichts davon (gleich nach dem Losgehen) */
  nein?: string[];
}

const BITTE: Record<string, string> = { DK: 'Værsgo!', NL: 'Alsjeblieft!', SE: 'Varsågod!' };
export const bitte = (nation: string) => BITTE[nation] ?? 'So, bitte!';

const flasche = (trinken: string) => ({ trinken: `ein ${trinken}`, becher: 'flasche' as const, ...(trinken === 'Flens' ? { plop: true as const } : {}) });
const LAND: Record<string, Speise> = {
  DK: { essen: 'Hot Dogs', form: 'hotdog', ...flasche('Tuborg'), los: ['Bier ohne Hot Dogs? In Dänemark? Bin gleich wieder da!', 'Dänemark! Das heißt: Pølser. Ich hol uns Hot Dogs dazu.'], da: ['Hot Dogs! Rød pølse mit allem, und Remoulade bis zum Ellbogen.', 'Hot Dogs mit Röstzwiebeln und Gurke. Und keiner kleckert aufs Teak!'] },
  DE: { essen: 'Fischbrötchen', form: 'broetchen', fisch: true, ...flasche('kühles Pils'), los: ['Zum Bier gehört ein Fischbrötchen. Bin gleich wieder da!'], da: ['Fischbrötchen! Bismarck, Matjes, Lachs. Wer zuerst greift, hat die Wahl.', 'Fischbrötchen für alle! Zwiebeln sind drauf, heute küsst hier keiner mehr.'] },
};
/** Bier der Gegend: Fuglsang aus Haderslev*, Albani aus Odense, Flens, Astra, Beck’s, Jever */
const BIER: [string, string[]][] = [
  ['Fuglsang', ['soenderborg', 'soenderborg-stadt', 'dyvig', 'hoeruphav', 'egernsund', 'graasten', 'marinaminde']],
  ['Albani', ['faaborg', 'faaborg-stadt', 'svendborg', 'svendborg-stadt', 'troense', 'thuroebund', 'kerteminde', 'middelfart', 'middelfart-nyhavn', 'middelfart-marina', 'kongebro', 'korshavn']],
  ['Flens', ['flensburg', 'flensburg-museum', 'langballigau', 'quellental', 'bockholmwik', 'gelting', 'schleimuende', 'maasholm']],
  ['Angeliter Dunkel', ['gelting']],
  ['Astra', ['hamburg', 'wedel', 'stade']],
  ['Beck’s', ['vegesack', 'bremerhaven']],
  ['Jever', ['greetsiel', 'norderney', 'borkum', 'hooksiel', 'fedderwardersiel', 'cuxhaven', 'hoernum', 'helgoland']],
];
/** Besondere Buden, zu denen von selbst jemand losläuft, einmal je Hafen. Lage aus OpenStreetMap */
const BUDEN: Record<string, Speise & { wohin: string; ort: [number, number] }> = {
  langballigau: { essen: 'Fischbrötchen', form: 'broetchen', fisch: true, ...flasche('Flens'), wohin: 'zum Odinfischer', ort: [82.5, 19.5], da: ['Fischbrötchen vom Odinfischer! Schnell essen, die Möwe guckt schon.'] },
  'flensburg-museum': { essen: 'Fischbrötchen', form: 'broetchen', fisch: true, ...flasche('Flens'), wohin: 'zu Bens Fischhütte', ort: [-134, 129], da: ['Fischbrötchen aus Bens Fischhütte! Ben behauptet immer noch, die gehört ihm.'] },
  // Wunsch des Eigners; genaue Lage der Bude am Hafen geschätzt
  maasholm: { essen: 'Currywurst', form: 'teller', ...flasche('Flens'), wohin: 'zur Bude am Hafen', ort: [31, -223], los: ['Hier gibt’s die beste Currywurst der Welt! Bin gleich wieder da.'], da: ['Currywurst! Mit der Spezialsoße. Was da drin ist, verraten sie nicht.'] },
  aeroeskoebing: { essen: 'geräucherte Makrele', form: 'teller', fisch: true, ...flasche('Bier von der Insel'), wohin: 'zur Røgeri', ort: [31, -194], da: ['Makrele aus dem Rauch, noch warm! Der Geruch bleibt eine Woche im Cockpit.'] },
  'faaborg-stadt': { essen: 'Räucherlachs', form: 'broetchen', fisch: true, ...flasche('Albani'), wohin: 'zur Røgeri', ort: [195, -45] },
  hoernum: { essen: 'Fischbrötchen', form: 'broetchen', fisch: true, ...flasche('Jever'), wohin: 'zu Fisch Matthiesen', ort: [-50, -232] },
  // * Räucherei Van der Star, Skuumkoppe aus der Brauerei im Ort
  oudeschild: { essen: 'Räucheraal', form: 'broetchen', fisch: true, ...flasche('Skuumkoppe'), wohin: 'zu Van der Star', ort: [-571, -310], da: ['Räucheraal von Van der Star! Und ein Skuumkoppe, gebraut hier im Ort.'] },
};
/** Statt des Üblichen auf Klick aufs Bier, ohne dass jemand von selbst losläuft */
const STATT: Record<string, Speise> = {
  // Wunsch des Eigners: Auf Vejrø schlägt die Crew das Restaurant vor, dem Skipper ist das zu fein
  vejroe: { essen: 'Pølser', form: 'hotdog', ...flasche('Tuborg'),
    los: ['Oben im Restaurant gibt’s Hummer! Ich frag mal nach einem Tisch.', 'Oben im Restaurant gibt’s Hummer. Immer nur Hot Dogs – heute nicht! Ich geh mal hoch.', 'Oben im Restaurant gibt’s Hummer. Ich reservier uns was, keine Widerrede!'],
    nein: ['Oben im Restaurant gibt es Hummer. Hummer! Mein Troyer ist seit zwei Wochen ungewaschen, rasiert hab ich mich auch nicht. Wir kochen an Bord.',
      'Hummer mit Stoffserviette. Und ich mit Bart und einem Troyer, der von allein steht. Ich glaube, wir passen da nicht zusammen.',
      'Haben die da oben eine Kleiderordnung? Mein Troyer hat jedenfalls eine Meinung. Riecht man bis zum Steg.',
      'Hummer ist mir zu schnöselig. Ich nehme Nudeln mit Ketchup und sag, es sei Hummer.',
      'Weinkarte, Hummer, Kerzenlicht. Und dann ich, zwei Wochen ohne Dusche, mit Salz im Bart. Lieber nicht, die haben hier einen Ruf zu verlieren.',
      'Wer will, geht hoch zum Hummer. Ich bleib hier und bewache das Boot. Und die Ravioli-Dose.'],
    da: ['Der Oberkellner hat nur auf deinen Troyer geguckt. Also Pølser, wie immer.', 'Kein Tisch frei. Für uns jedenfalls nicht. Dafür Pølser, mit allem.', 'Hummer gibt’s nur mit Jackett. Pølser gibt’s auch so!'] },
};
export const bude = (hafen: string): Speise | undefined => BUDEN[hafen];
/** Auf Klick aufs Bier; undefined: Hier gibt es nur Bier. Vor den Ochseninseln ist Annie zuständig */
export function zumBier(hafen: string, nation: string): Speise | undefined {
  if (STATT[hafen]) return STATT[hafen];
  const s = BUDEN[hafen] ?? LAND[nation], bier = BIER.find(([, h]) => h.includes(hafen))?.[0];
  return hafen === 'ochseninseln' || !s ? undefined : BUDEN[hafen] || !bier ? s : { ...s, ...flasche(bier) };
}
