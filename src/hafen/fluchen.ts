// Der Skipper flucht, wenn es kracht (Wunsch eines Nutzers). Nur Worte zur Meldung, ohne Einfluss auf Fahrt oder Bewertung.
// Harmlose Kraftausdrücke, niemand wird beschimpft außer Hafen, Heck und Wind.

const HECK = [
  'Kruzitürken, das Heck!', 'Himmel, ist dieses Heck lang!', 'Hinten sind wir auch noch nicht zu Ende!', 'Wer hat denn da hinten noch Boot drangebaut?!',
  'Vorn war doch alles frei! Vorn!', 'Das Heck! Immer dieses Heck!',
];
/** nach Wut: erst Brummen, dann Fluchen, dann der Anfall */
const WUT = [
  ['Zefix!', 'So ein Mist!', 'Himmel noch mal!', 'Na bravo.', 'Sakra!', 'Verflixt und zugenäht!'],
  ['Himmel, Arsch und Zwirn!', 'Kreuzbirnbaum und Hollerstauden!', 'Herrschaftszeiten!', 'Verdammte Hacke!', 'Himmelherrgott noch mal!', 'Donnerwetter, wer hat den Hafen so eng gebaut?!'],
  ['Mir reicht’s! Ich verkauf den Kahn!', 'Kruzifix, Sakrament, ich fahr nur noch Tretboot!', 'Alle still! Keiner sagt was! KEINER!', 'Morgen kauf ich einen Wohnwagen!', 'Ich geh jetzt unter Deck und komm nie wieder rauf!'],
];

/** Skipper mit Gedächtnis: Jeder Rums macht ihn wütender, kein Spruch kommt zweimal hintereinander */
export class Skipperlaune {
  private wut = 0;
  private letzter = '';
  constructor(private zufall: () => number = Math.random) {}
  neu() { this.wut = 0; this.letzter = ''; }
  /** kn = Fahrt beim Stoß, heck = hinten getroffen */
  rums(kn: number, heck: boolean): string {
    this.wut += kn > 1.5 ? 2 : 1;
    const liste = heck && this.wut < 4 ? HECK : WUT[this.wut < 2 ? 0 : this.wut < 4 ? 1 : 2], wahl = liste.filter((s) => s !== this.letzter);
    return (this.letzter = wahl[Math.min(wahl.length - 1, Math.floor(this.zufall() * wahl.length))]);
  }
}
