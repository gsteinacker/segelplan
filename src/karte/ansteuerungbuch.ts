// Spickzettel „Ansteuerung nach Sicht“ (engl. Pilotage) für den Bücherschapp: vier Skizzen mit je zwei Sätzen –
// Leitlinie, Rückmarke, Abbiegen, Gefahrenpeilung – und wie man einen Plan dafür macht.

import { el } from '../ui/controls';
import { s } from './chart';

const SEE = '#dcebf3', LAND = '#efd998', INK = '#1b1b1b', MAG = '#8a1f7a', GRUEN = '#1f7a3a', ROT = '#c0271d', BLAU = '#1d4f86';

/** kleine Skizze 200 × 130 mit See, optional Land und Flach */
function skizze(...kids: SVGElement[]): SVGSVGElement {
  const v = s('svg', { viewBox: '0 0 200 130', class: 'as-skizze' });
  v.append(s('rect', { x: 0, y: 0, width: 200, height: 130, fill: SEE }), ...kids);
  return v;
}
const boot = (x: number, y: number, rot: number) => s('path', { d: 'M0 -6L3 3L0 1.5L-3 3Z', transform: `translate(${x} ${y}) rotate(${rot})`, fill: INK });
const tonne = (x: number, y: number, col: string) => s('circle', { cx: x, cy: y, r: 3, fill: col, stroke: INK, 'stroke-width': 0.6 });
const turm = (x: number, y: number) => s('path', { d: `M${x - 2.5} ${y + 5}L${x - 1.5} ${y - 6}H${x + 1.5}L${x + 2.5} ${y + 5}Z`, fill: '#fff', stroke: INK, 'stroke-width': 0.8 });
const linie = (x1: number, y1: number, x2: number, y2: number, col: string, dash = '') => s('path', { d: `M${x1} ${y1}L${x2} ${y2}`, stroke: col, 'stroke-width': 1.2, fill: 'none', 'stroke-dasharray': dash });
const text = (x: number, y: number, t: string, col = INK, anchor = 'start') => s('text', { x, y, 'font-size': 8, fill: col, 'text-anchor': anchor, 'font-family': 'Inter, system-ui, sans-serif' }, t);
const flach = (cx: number, cy: number) => s('ellipse', { cx, cy, rx: 16, ry: 9, fill: '#a9d1ea', stroke: ROT, 'stroke-width': 1, 'stroke-dasharray': '2 1.5' });

function abschnitt(titel: string, bild: SVGSVGElement, ...saetze: string[]): HTMLElement {
  return el('div', { class: 'as-abschnitt' }, el('h4', { class: 'sb-h' }, titel), bild, ...saetze.map((x) => el('p', {}, x)));
}

export function ansteuerungBook(): HTMLElement {
  return el('div', { class: 'dev-book schema-book as-book' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, 'Ansteuerung nach Sicht – Spickzettel'),
      el('div', { class: 'book-sub' }, 'Navigation mit Marken, die man sieht (engl. Pilotage)')),
    el('p', {}, 'In engen Fahrwassern, zwischen Untiefen und in Hafeneinfahrten reicht ein Kompasskurs nicht: Strom und Abdrift versetzen das Boot schneller, als man koppeln kann. Dann fährt man nach Marken, die man sieht – Tonnen, Baken, Türme, Leuchtfeuer. Den Plan macht man vorher in der Karte, unterwegs vergleicht man nur noch Peilungen.'),
    abschnitt('1 · Leitlinie: Bug auf die Leitmarke',
      skizze(s('path', { d: 'M150 0H200V130H170Q150 80 160 40Z', fill: LAND }), turm(175, 30), linie(40, 115, 175, 30, GRUEN, '4 3'), boot(70, 96, 58), tonne(110, 70, '#3a9b46'), text(8, 125, 'Wegpunkt'), text(125, 20, 'Leitmarke', GRUEN)),
      'Eine Leitmarke liegt genau in Verlängerung der Strecke, möglichst weit dahinter. Der Rudergänger hält den Bug auf sie.',
      'Versetzt der Strom, wandert die Marke sofort zur Seite aus – man merkt es, bevor man vom Weg abkommt. Zwei Marken hintereinander (Deckpeilung) sind noch genauer.'),
    abschnitt('2 · Rückmarke: die Linie hinter dir',
      skizze(s('path', { d: 'M0 0H40Q55 50 30 130H0Z', fill: LAND }), turm(20, 95), linie(20, 95, 190, 20, GRUEN, '4 3'), boot(110, 55, 66), text(28, 110, 'Rückmarke', GRUEN), text(150, 16, 'Fahrtrichtung')),
      'Liegt voraus keine Marke, hilft eine achteraus: Die Peilung zu ihr bleibt gleich (Kurs + 180°), solange man auf der Linie ist.',
      'Ändert sie sich, ist man seitlich versetzt – dann zurück auf die Linie steuern.'),
    abschnitt('3 · Abbiegen bei einer Peilung querab',
      skizze(linie(20, 100, 120, 100, MAG), linie(120, 100, 180, 30, MAG), tonne(120, 50, '#c0392b'), linie(120, 100, 120, 50, BLAU, '2 2'), boot(95, 100, 90), text(124, 72, '000°', BLAU), text(124, 112, 'Wegpunkt'), text(100, 44, 'Abbiegemarke', BLAU)),
      'Den Wegpunkt erkennt man an einer Marke etwa querab: Am Wegpunkt peilt sie in einer vorher bestimmten Richtung – dann wird abgebogen.',
      'Querab, weil sich ihre Peilung dort am schnellsten ändert. Eine Marke voraus oder achteraus taugt dafür nicht.'),
    abschnitt('4 · Gefahrenpeilung: frei vom Flach',
      skizze(flach(120, 50), turm(180, 110), linie(180, 110, 40, 20, ROT, '5 2 1 2'), boot(60, 100, 60), text(96, 34, 'Flach', ROT), text(44, 16, 'NMT 303°', ROT), text(24, 120, 'sicher: Peilung kleiner')),
      'Von einer Marke zieht man eine Linie knapp am Flach vorbei. Ihre Richtung zur Marke ist die Grenzpeilung, z. B. „nicht mehr als 303°“ (engl. NMT – not more than) oder „nicht weniger als“ (NLT).',
      'Unterwegs peilt man die Marke immer wieder. Solange die Peilung auf der sicheren Seite bleibt, ist das Flach frei – ganz ohne Ort in der Karte.'),
    el('h4', { class: 'sb-h' }, 'Der Plan, Schritt für Schritt'),
    el('ol', { class: 'sb-rules' },
      el('li', {}, 'Route: Wegpunkte so setzen, dass jede Strecke auf eine gut sichtbare Marke zuläuft (oder von einer weg).'),
      el('li', {}, 'Je Strecke die Leitmarke anklicken und ihre Peilung vom Wegpunkt mit dem Kursdreieck abnehmen.'),
      el('li', {}, 'Je Wegpunkt eine Abbiegemarke querab anklicken und ihre Peilung vom Wegpunkt abnehmen.'),
      el('li', {}, 'Je Untiefe eine Gefahrenpeilung: Marke, Grenzpeilung, Seite.'),
      el('li', {}, 'Unterwegs: der Rudergänger hält die Leitlinie, du peilst die Abbiegemarke und sagst „Jetzt abbiegen“.')),
  );
}
