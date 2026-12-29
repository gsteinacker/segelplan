// Annies Kiosk auf dem Festland vor den Ochseninseln: Liegt das Boot an einem der drei Stege fest, holt jemand Hot Dogs. Einmal je Besuch
import { Spruchbeutel } from '../bier';
import type { Scherz } from '../scherze';
import { landgang, type P } from './landgang';
import { merke, warSchon } from './satt';

const LOS = [
  'Riecht ihr das? Das ist Annies Kiosk! Ich hol uns Hot Dogs!', 'Annies Kiosk! Ich lauf schnell rüber und hol uns Hot Dogs.', 'Hot Dogs von Annies Kiosk für alle? Bin gleich wieder da!',
  'Da drüben ist Annies Kiosk, da gibt es die besten Hot Dogs der Förde. Bin schon weg!',
];
const DA = ['Hot Dogs! Mit allem, und Remoulade bis zum Ellbogen.', 'Bitte sehr: mit Röstzwiebeln und Gurke!', 'Einer für jeden. Und keiner kleckert aufs Teak!'];
const FEHLT = [(n: string) => `Moment, ${n} holt noch die Hot Dogs!`, (n: string) => `Ohne ${n} legen wir nicht ab. Und ohne Hot Dogs schon gar nicht!`, (n: string) => `Leinen los? ${n} steht noch am Kiosk!`];
const los = new Spruchbeutel(LOS), da = new Spruchbeutel(DA), fehlt = new Spruchbeutel(FEHLT);

/** Kiosk mit seinen Stegen: je Steg das Ende am Wasser und das am Land */
export interface Kiosk { ort: P; stege: [P, P][] }

const abstand = ([ax, ay]: P, [bx, by]: P, x: number, y: number) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return { d: Math.hypot(ax + dx * t - x, ay + dy * t - y), p: [ax + dx * t, ay + dy * t] as P }; };
/** Steg, an dem das Boot liegt; -1, wenn an keinem */
export function stegAm(k: Kiosk, x: number, y: number, loa: number): number {
  let best = -1, bd = loa / 2 + 5;
  k.stege.forEach(([a, b], i) => { const { d } = abstand(a, b, x, y); if (d < bd) { bd = d; best = i; } });
  return best;
}
/** Weg vom Boot über den Steg an Land und zum Kiosk */
export function wegZumKiosk(k: Kiosk, steg: number, x: number, y: number): P[] { const [a, b] = k.stege[steg]; return [abstand(a, b, x, y).p, b, k.ort]; }
/** Die drei Stege nach OpenStreetMap; welcher es ist, ist egal */
export const ANNIE: Kiosk = { ort: [-433, 235], stege: [[[-439, 180], [-451, 198]], [[-382, 196], [-397, 228]], [[-296, 220], [-306, 262]]] };

export const neu = (sofort = false): Scherz => warSchon('ochseninseln') && !sofort ? { schritt() {} } : landgang({
  speise: { form: 'hotdog', becher: 'flasche' }, nach: 3, los, da, fehlt, unterwegs: () => merke('ochseninseln'),
  weg: (b) => { const steg = stegAm(ANNIE, b.x, b.y, b.loa); return steg < 0 ? null : wegZumKiosk(ANNIE, steg, b.x, b.y); },
});
