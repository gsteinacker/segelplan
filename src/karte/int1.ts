// Karte 1 (INT 1) im Bücherschapp: Auszug der Zeichen, die in dieser Übungskarte vorkommen –
// gezeichnet genau wie in der Karte, erklärt nach dem IALA-System Region A. Ein Klick auf ein Zeichen
// in der Karte schlägt die passende Stelle auf.
import { markSymbol, s, type Mark } from './chart';
import { el } from '../ui/controls';

interface Entry { key: string; title: string; text: string; samples: Partial<Mark>[] }
interface Section { letter: string; title: string; entries: Entry[] }

const SECTIONS: Section[] = [
  { letter: 'Q', title: 'Tonnen und Baken', entries: [
    { key: 'lat-bb', title: 'Lateralzeichen Backbord', samples: [{ type: 'buoy_lateral', colour: 'red', shape: 'can' }, { type: 'buoy_lateral', colour: 'red', shape: 'spar' }],
      text: 'Rot; Stumpftonne, Spiere oder Spierentonne. Toppzeichen roter Zylinder, Feuer rot. In Fahrwasserrichtung (von See kommend) an Backbord lassen.' },
    { key: 'lat-sb', title: 'Lateralzeichen Steuerbord', samples: [{ type: 'buoy_lateral', colour: 'green', shape: 'conical' }, { type: 'buoy_lateral', colour: 'green', shape: 'spar' }],
      text: 'Grün; Spitztonne, Spiere oder Spierentonne. Toppzeichen grüner Kegel, Spitze oben, Feuer grün. In Fahrwasserrichtung an Steuerbord lassen.' },
    { key: 'card-north', title: 'Kardinalzeichen Nord', samples: [{ type: 'buoy_cardinal', cat: 'north', colour: 'black;yellow' }],
      text: 'Schwarz über gelb. Toppzeichen zwei Kegel, Spitzen oben. Feuer weiß, Funkel (Q oder VQ) ununterbrochen. Die Gefahr liegt südlich – nördlich vorbeifahren.' },
    { key: 'card-east', title: 'Kardinalzeichen Ost', samples: [{ type: 'buoy_cardinal', cat: 'east', colour: 'black;yellow;black' }],
      text: 'Schwarz mit gelbem Band. Toppzeichen zwei Kegel, Grund an Grund. Feuer weiß, Q(3) oder VQ(3). Östlich vorbeifahren.' },
    { key: 'card-south', title: 'Kardinalzeichen Süd', samples: [{ type: 'buoy_cardinal', cat: 'south', colour: 'yellow;black' }],
      text: 'Gelb über schwarz. Toppzeichen zwei Kegel, Spitzen unten. Feuer weiß, Q(6)+LFl oder VQ(6)+LFl. Südlich vorbeifahren.' },
    { key: 'card-west', title: 'Kardinalzeichen West', samples: [{ type: 'buoy_cardinal', cat: 'west', colour: 'yellow;black;yellow' }],
      text: 'Gelb mit schwarzem Band. Toppzeichen zwei Kegel, Spitze an Spitze. Feuer weiß, Q(9) oder VQ(9). Westlich vorbeifahren.' },
    { key: 'isol', title: 'Einzelgefahrenzeichen', samples: [{ type: 'buoy_isolated_danger', colour: 'black;red' }],
      text: 'Schwarz mit rotem Band, Toppzeichen zwei schwarze Bälle. Feuer weiß, Fl(2). Steht auf einer kleinen Gefahr mit befahrbarem Wasser rundherum.' },
    { key: 'safe', title: 'Ansteuerungs- und Mittefahrwasserzeichen', samples: [{ type: 'buoy_safe_water', colour: 'red;white', shape: 'spherical' }],
      text: 'Rot-weiß senkrecht gestreift, Toppzeichen roter Ball. Feuer weiß: Gleichtakt (Iso), unterbrochen (Oc), langer Blitz (LFl 10s) oder Mo(A). Rundherum befahrbares Wasser.' },
    { key: 'spec', title: 'Sonderzeichen', samples: [{ type: 'buoy_special_purpose', colour: 'yellow', shape: 'spar' }],
      text: 'Gelb, Toppzeichen gelbes liegendes Kreuz, Feuer gelb. Kein Fahrwasserzeichen: kennzeichnet Gebiete oder Anlagen, z. B. Fischerei, Sperr-, Bade- oder Regattagebiete, Leitungen.' },
    { key: 'bake', title: 'Baken und Pricken', samples: [{ type: 'beacon_lateral', colour: 'red', topmark: 'cylinder' }, { type: 'beacon_lateral', colour: 'green', topmark: 'cone, point up' }, { type: 'beacon_special_purpose', colour: 'yellow' }],
      text: 'Feste Zeichen auf dem Grund – Farben und Toppzeichen wie bei den Tonnen. In der Dänischen Südsee begrenzen Pricken (Stangen, oft mit Besen) schmale Fahrwasser über Flachs.' },
  ] },
  { letter: 'P', title: 'Leuchtfeuer', entries: [
    { key: 'light-major', title: 'Leuchtturm, Hauptfeuer', samples: [{ type: 'light_major', light: {} as Mark['light'] }],
      text: 'Feuerstern mit Lichtschein. Kennung, Höhe und Tragweite stehen an der Karte und im Leuchtfeuerverzeichnis (L).' },
    { key: 'light-minor', title: 'Leuchtfeuer, kleines Feuer', samples: [{ type: 'light_minor', light: {} as Mark['light'] }],
      text: 'Feuer auf Bake, Dalben oder Mole. Die Kennung steht an der Karte; ein Klick auf das Feuer öffnet das Leuchtfeuerverzeichnis.' },
    { key: 'flare', title: 'Befeuerte Tonne', samples: [{ type: 'buoy_lateral', colour: 'green', shape: 'conical', light: {} as Mark['light'] }],
      text: 'Der magentafarbene Lichtschein am Zeichen bedeutet: Das Zeichen trägt ein Feuer. Nachts ist nur das Feuer zu sehen – unbeleuchtete Tonnen sieht niemand.' },
  ] },
  { letter: 'E', title: 'Landmarken', entries: [
    { key: 'church', title: 'Kirche, Turm, auffälliges Bauwerk', samples: [{ type: 'landmark' }],
      text: 'Kreis mit Punkt: der Punkt ist die genaue Lage. Auffällige Landmarken eignen sich gut zum Peilen – Kirchtürme sind in der Südsee weit zu sehen.' },
    { key: 'windmotor', title: 'Windrad', samples: [{ type: 'landmark', cat: 'windmotor' }],
      text: 'Windkraftanlage; in dieser Übungskarte wie andere Landmarken gezeichnet. Hoch und weit sichtbar, aber oft in Gruppen – genau hinsehen, welches gepeilt wird.' },
    { key: 'chimney', title: 'Schornstein', samples: [{ type: 'landmark', cat: 'chimney' }],
      text: 'Hoher Schornstein, Landmarke.' },
  ] },
  { letter: 'K', title: 'Felsen, Wracks, Hindernisse', entries: [
    { key: 'rock', title: 'Fels, Klippe', samples: [{ type: 'rock' }],
      text: 'Einzelner Fels als Gefahr für die Schifffahrt. Großzügig umfahren – die genaue Lage ist oft unsicher.' },
    { key: 'wreck', title: 'Wrack', samples: [{ type: 'wreck' }],
      text: 'Wrack. In dieser Übungskarte ein Zeichen für alle Wracks; ob gefährlich oder mit sichtbarem Rumpf, steht im Text darunter.' },
    { key: 'obstruction', title: 'Unreiner Grund, Hindernis', samples: [{ type: 'obstruction' }],
      text: 'Gestrichelte Umrandung: Hindernis oder unreiner Grund (Steine, Reste). Nicht ankern, nicht darüber fahren, wenn es flach ist.' },
  ] },
];

/** passender Eintrag zu einem Zeichen der Karte */
export function int1Key(m: Mark): string | null {
  const t = m.type, cols = m.colour ?? '';
  if (t === 'buoy_lateral') return cols.startsWith('green') || /starboard/.test(m.cat ?? '') ? 'lat-sb' : 'lat-bb';
  if (t === 'buoy_cardinal' || t === 'beacon_cardinal') return `card-${m.cat ?? 'north'}`;
  if (t === 'buoy_isolated_danger') return 'isol';
  if (t === 'buoy_safe_water') return 'safe';
  if (t === 'buoy_special_purpose') return 'spec';
  if (t.startsWith('beacon')) return 'bake';
  if (t === 'light_major') return 'light-major';
  if (t.startsWith('light_minor')) return 'light-minor';
  if (t === 'landmark') return m.cat === 'windmotor' ? 'windmotor' : m.cat === 'chimney' ? 'chimney' : 'church';
  if (t === 'rock' || t === 'wreck' || t === 'obstruction') return t;
  return null;
}

const WRECK: Record<string, string> = { 'non-dangerous': 'nicht gefährlich', dangerous: 'gefährlich', hull_showing: 'Rumpf sichtbar' };

export function int1Book(): { root: HTMLElement; highlight: (m: Mark) => void } {
  const rows = new Map<string, HTMLElement>();
  const note = new Map<string, HTMLElement>();
  const symbol = (m: Partial<Mark>) => {
    const svg = s('svg', { viewBox: '-3.2 -6.2 6.4 7.6', width: 44, height: 52, class: 'int1-sym' });
    svg.append(markSymbol({ lon: 0, lat: 0, ...m } as Mark, 0, 0));
    return svg;
  };
  const root = el('div', { class: 'book int1' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, 'Karte 1 (INT 1)'),
      el('div', { class: 'book-sub' }, 'Zeichen und Abkürzungen · Auszug für diese Übungskarte')),
    el('div', { class: 'book-note' }, 'Nur die Zeichen, die in dieser Karte vorkommen – so gezeichnet wie hier, erklärt nach dem Betonnungssystem IALA Region A. Die Buchstaben sind die Abschnitte der Karte 1. Nicht amtlich, nicht zur Navigation. Ein Klick auf ein Zeichen in der Seekarte schlägt die Stelle hier auf.'),
    ...SECTIONS.map((sec) => el('section', { class: 'int1-sec' },
      el('h3', {}, el('span', { class: 'int1-letter' }, sec.letter), sec.title),
      ...sec.entries.map((e) => {
        const extra = el('div', { class: 'int1-extra' });
        const row = el('div', { class: 'int1-row' },
          el('div', { class: 'int1-syms' }, ...e.samples.map(symbol)),
          el('div', {}, el('b', {}, e.title), el('p', {}, e.text), extra));
        rows.set(e.key, row); note.set(e.key, extra);
        return row;
      }))),
  );
  const highlight = (m: Mark) => {
    for (const r of rows.values()) r.classList.remove('hl');
    for (const n of note.values()) n.textContent = '';
    const key = int1Key(m), r = key ? rows.get(key) : null;
    if (!r) return;
    const bits = [m.name, m.type === 'wreck' && m.cat ? WRECK[m.cat] ?? m.cat : null, m.light ? 'mit Feuer – Kennung im Leuchtfeuerverzeichnis' : null].filter(Boolean);
    if (bits.length) note.get(key!)!.textContent = `Angeklickt: ${bits.join(' · ')}`;
    r.classList.add('hl'); r.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  return { root, highlight };
}
