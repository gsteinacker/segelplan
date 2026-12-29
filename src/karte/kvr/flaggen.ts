// Flaggen des Internationalen Signalbuchs (Einflaggensignale), soweit sie für Sportboote wichtig sind.
// Muster nach dem Internationalen Signalbuch (Allgemeingut); Bedeutungen gekürzt nach dem Signalbuch.
import { s } from '../chart';

const B = '#1d4f86', R = '#d62718', G = '#f2c200', W = '#ffffff', K = '#1b1b1b';

export interface Flagge { id: string; bedeutung: string; /** Aussehen in Worten, ohne Buchstabe und Bedeutung */ muster: string }
/** Einflaggensignale mit gekürzter Bedeutung (Internationales Signalbuch) */
export const FLAGGEN: Flagge[] = [
  { id: 'A', bedeutung: 'Ich habe Taucher unten; halten Sie gut frei und fahren Sie langsam.', muster: 'weiß und blau senkrecht geteilt, Schwalbenschwanz' },
  { id: 'B', bedeutung: 'Ich lade, lösche oder befördere gefährliche Güter.', muster: 'ganz rot, Schwalbenschwanz' },
  { id: 'C', bedeutung: 'Ja (bejahend).', muster: 'waagerechte Streifen blau, weiß, rot, weiß, blau' },
  { id: 'G', bedeutung: 'Ich benötige einen Lotsen.', muster: 'sechs senkrechte Streifen, gelb und blau im Wechsel' },
  { id: 'H', bedeutung: 'Ich habe einen Lotsen an Bord.', muster: 'senkrecht geteilt, weiß am Stock, rot außen' },
  { id: 'N', bedeutung: 'Nein (verneinend).', muster: 'blau-weißes Schachbrett' },
  { id: 'O', bedeutung: 'Mensch über Bord.', muster: 'schräg geteilt, rot oben außen, gelb unten am Stock' },
  { id: 'Q', bedeutung: 'Mein Schiff ist gesund, ich bitte um freie Verkehrserlaubnis.', muster: 'ganz gelb' },
  { id: 'V', bedeutung: 'Ich benötige Hilfe.', muster: 'rotes schräges Kreuz auf weißem Grund' },
  { id: 'W', bedeutung: 'Ich benötige ärztliche Hilfe.', muster: 'blauer Rand, darin Weiß, in der Mitte Rot' },
];

/** Flagge als SVG-Gruppe, links oben bei x, y, Breite w (Seitenverhältnis 3 : 2) */
export function flagge(id: string, x: number, y: number, w: number): SVGGElement {
  const h = (w * 2) / 3, g = s('g', {}) as SVGGElement, r = (rx: number, ry: number, rw: number, rh: number, f: string) => g.append(s('rect', { x: x + rx * w, y: y + ry * h, width: rw * w, height: rh * h, fill: f }));
  const p = (d: [number, number][], f: string) => g.append(s('path', { d: d.map(([a, b], i) => `${i ? 'L' : 'M'}${(x + a * w).toFixed(1)} ${(y + b * h).toFixed(1)}`).join('') + 'Z', fill: f }));
  let rand = true;
  switch (id) {
    case 'A': p([[0, 0], [0.5, 0], [0.5, 1], [0, 1]], W); p([[0.5, 0], [1, 0], [0.75, 0.5], [1, 1], [0.5, 1]], B); rand = false; break;
    case 'B': p([[0, 0], [1, 0], [0.75, 0.5], [1, 1], [0, 1]], R); rand = false; break;
    case 'C': [B, W, R, W, B].forEach((f, i) => r(0, i / 5, 1, 0.2, f)); break;
    case 'G': for (let i = 0; i < 6; i++) r(i / 6, 0, 1 / 6, 1, i % 2 ? B : G); break;
    case 'H': r(0, 0, 0.5, 1, W); r(0.5, 0, 0.5, 1, R); break;
    case 'N': for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) r(i / 4, j / 4, 0.25, 0.25, (i + j) % 2 ? W : B); break;
    case 'O': p([[0, 0], [1, 0], [1, 1]], R); p([[0, 0], [1, 1], [0, 1]], G); break; // Rot oben außen, Gelb unten am Stock
    case 'Q': r(0, 0, 1, 1, G); break;
    case 'V': r(0, 0, 1, 1, W); p([[0, 0], [0.09, 0], [1, 0.865], [1, 1], [0.91, 1], [0, 0.135]], R); p([[1, 0], [1, 0.135], [0.09, 1], [0, 1], [0, 0.865], [0.91, 0]], R); break;
    case 'W': r(0, 0, 1, 1, B); r(1 / 6, 1 / 6, 2 / 3, 2 / 3, W); r(1 / 3, 1 / 3, 1 / 3, 1 / 3, R); break;
  }
  if (rand) g.append(s('rect', { x, y, width: w, height: h, fill: 'none', stroke: K, 'stroke-width': 0.6 }));
  else g.append(s('path', { d: id === 'A' || id === 'B' ? `M${x} ${y}H${x + w}L${x + 0.75 * w} ${y + h / 2}L${x + w} ${y + h}H${x}Z` : '', fill: 'none', stroke: K, 'stroke-width': 0.6 }));
  return g;
}

/** einzelne Flagge an einem Flaggenstock, als eigenes Bild */
export function flaggenBild(id: string, w = 120): SVGSVGElement {
  const v = s('svg', { viewBox: '0 0 120 90', width: String(w), height: String((w * 3) / 4), class: 'flaggen-bild' }) as SVGSVGElement;
  v.append(s('rect', { x: 0, y: 0, width: 120, height: 90, fill: '#eaf2f7', rx: 4 }), s('path', { d: 'M20 8V86', stroke: '#6b4a2a', 'stroke-width': 2.5 }), flagge(id, 21, 10, 78));
  return v;
}
