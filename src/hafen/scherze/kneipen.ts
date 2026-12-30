// Kneipen, an die sich der Skipper erinnert, sobald das Boot fest liegt (Wünsche und Foto des Eigners)
import foxandhounds from './foxandhounds.webp?url';
import { Spruchbeutel } from '../bier';
import type { Scherz } from '../scherze';
import { merke } from './satt';

const KNEIPEN = {
  foxandhounds: { foto: foxandhounds, worte: new Spruchbeutel([
    'Wisst ihr noch, das Fox & Hounds? Der Tisch am Fenster, und vor mir ein frisches Guinness …',
    'Im Fox & Hounds haben wir immer Schach gespielt. Nach dem dritten Guinness zogen die Springer, wie sie wollten.',
    'Fox & Hounds, der Tisch am Fenster, das Schachbrett dazwischen. Ich war am Zug. Bin ich eigentlich immer noch.',
  ]) },
  marina: { foto: undefined, worte: new Spruchbeutel([
    'Fest! Und jetzt ins Hafenbistro: ein Burger und ein Fuglsang Black Bird. Das Deck kann warten.',
    'Hafenbistro! Burger für alle, und für mich ein Black Bird. Vielleicht zwei, das sind ja nur kleine Vögel.',
  ]) },
  lyoe: { foto: undefined, worte: new Spruchbeutel([
    'Wer kommt mit hoch ins Dorf, zum Obmand? Da gibt es auch etwas zu trinken. Den Weg zurück findet das Boot allein.',
    'Leinen fest, Schuhe an: Beim Obmand oben im Dorf bekommt man auch ein Bier.',
  ]) },
  femoe: { foto: undefined, worte: new Spruchbeutel([
    'Femø Kro! Da sind wir mal so herrlich versackt. Heute gehen wir nur kurz hin. Ganz kurz.',
    'Morgen früh um sechs legen wir ab. Es sei denn, jemand sagt jetzt „Femø Kro“. … Mist.',
  ]), danach: 'Und Anfang August ist hier das Femø Jazz Festival! Dann swingt die ganze Insel, und ans Ablegen denkt sowieso keiner.' },
  // Vejrø: das feine Restaurant am Hafen ist dem Skipper zu vornehm (Wunsch des Eigners)
  vejroe: { foto: undefined, worte: new Spruchbeutel([
    'Oben im Restaurant gibt es Hummer. Hummer! Mein Troyer ist seit zwei Wochen ungewaschen, rasiert hab ich mich auch nicht. Wir kochen an Bord.',
    'Hummer mit Stoffserviette. Und ich mit Bart und einem Troyer, der von allein steht. Ich glaube, wir passen da nicht zusammen.',
    'Haben die da oben eine Kleiderordnung? Mein Troyer hat jedenfalls eine Meinung. Riecht man bis zum Steg.',
    'Hummer ist mir zu schnöselig. Ich nehme Nudeln mit Ketchup und sag, es sei Hummer.',
    'Weinkarte, Hummer, Kerzenlicht. Und dann ich, zwei Wochen ohne Dusche, mit Salz im Bart. Lieber nicht, die haben hier einen Ruf zu verlieren.',
    'Wer will, geht hoch zum Hummer. Ich bleib hier und bewache das Boot. Und die Ravioli-Dose.',
  ]), danach: 'Andererseits … wenn ich mich rasiere und den Troyer auf links drehe? Nee. Ravioli.' },
} satisfies Record<string, { foto?: string; worte: Spruchbeutel<string>; danach?: string }>;

export function neu(wo: keyof typeof KNEIPEN): Scherz {
  let t = 0, fertig = false; const k: { foto?: string; worte: Spruchbeutel<string>; danach?: string } = KNEIPEN[wo];
  return {
    schritt(b, dt) {
      if (fertig) return;
      if (t < 0) { t += dt; if (t >= 0) { fertig = true; b.skipperSagt(k.danach!); } return; }
      t = b.festeLeinen >= 2 && b.fahrt < 0.15 && !b.bier ? t + dt : 0;
      if (t > 5) { merke(`wort-${wo}`); b.skipperSagt(k.worte.zieh(), k.foto); if (k.danach) t = -9; else fertig = true; }
    },
  };
}
