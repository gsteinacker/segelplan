// Jemand holt etwas zu essen: von selbst zu einer besonderen Bude, sonst auf Klick aufs Bier (speisen.ts)
import { Spruchbeutel } from '../bier';
import type { Scherz } from '../scherze';
import { landgang, wegAnLand } from './landgang';
import { merke } from './satt';
import { bitte, type Speise } from './speisen';

/** Bis hier (m) lohnt der Weg zur Bude (Van der Star in Oudeschild: 700); gelaufen wird nur, bis niemand mehr zu sehen ist */
const NAH = 800;

const KEIN_FISCH = new Spruchbeutel(['Für mich nicht! Ich HASSE Fisch!!!', 'Fisch? Bleibt mir weg damit! Ich fahre AUF dem Wasser, ich ess nicht DARAUS!', 'Für mich keinen Fisch! Nie! Bringt mir irgendwas, das Beine hatte!', 'Ich HASSE Fisch!!! Das wisst ihr seit Jahren!', 'Und dann stinkt wieder das ganze Boot! Für mich eine Wurst!']);

/** nach: so lange (s) nach dem Festmachen; sonst: auf Klick, was passiert, wenn niemand losgehen kann */
export function imbiss(hafen: string, nation: string, s: Speise, nach: number, sonst?: () => void): Scherz {
  const gross = s.essen[0].toUpperCase() + s.essen.slice(1), nah = (x: number, y: number) => !s.ort || Math.hypot(x - s.ort[0], y - s.ort[1]) < NAH;
  return landgang({
    speise: s, nach, sonst, unterwegs: () => merke(hafen),
    weg: (b) => (nah(b.x, b.y) ? wegAnLand(b.mooring.h, b.x, b.y, b.loa / 2 + 5, s.ort) : null),
    vonHier: (h, x, y) => wegAnLand(h, x, y, 3, s.ort),
    los: new Spruchbeutel(s.los ?? [`Ich lauf schnell ${s.wohin} und hol uns ${s.essen}!`]),
    da: new Spruchbeutel((s.da ?? [`${bitte(nation)} ${gross} für alle.`]).map((w) => `${w} Und dazu ${s.trinken}.${s.plop ? ' Plop!' : ''}${s.fisch ? ' Für den Skipper gibt’s Bockwurst.' : ''}`)),
    widerspruch: s.fisch ? KEIN_FISCH : s.nein && new Spruchbeutel(s.nein),
    fehlt: new Spruchbeutel([(n: string) => `Moment, ${n} holt noch ${s.essen}!`, (n: string) => `Ohne ${n} legen wir nicht ab. Und ohne ${s.essen} schon gar nicht!`, (n: string) => `Leinen los? ${n} steht noch in der Schlange!`]),
  });
}
