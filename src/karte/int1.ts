// Karte 1 (INT 1) im Bücherschapp: Auszug der Zeichen, die in dieser Übungskarte vorkommen –
// gezeichnet genau wie in der Karte, erklärt nach dem IALA-System Region A. Ein Klick auf ein Zeichen
// in der Karte schlägt die passende Stelle auf.
import { COL, markSymbol, s, sectorArcs, type Mark } from './chart';
import { el } from '../ui/controls';
import { revier } from './reviere';

interface Entry { key: string; title: string; text: string; samples: Partial<Mark>[]; pic?: () => SVGSVGElement }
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
    { key: 'colours', title: 'Farben und Lage', samples: [{ type: 'buoy_cardinal', cat: 'north', colour: 'black;yellow' }, { type: 'buoy_safe_water', colour: 'red;white', shape: 'pillar' }],
      text: 'Der kleine Kreis am Fuß ist die genaue Lage, das Zeichen steht schräg. Unter dem Zeichen stehen die Farben als Abkürzung: B schwarz, Y gelb, R rot, G grün, W weiß. Waagerechte Bänder werden von oben nach unten gelesen (BY = schwarz über gelb), bei senkrechten Streifen steht die dunklere Farbe zuerst (RW). In amtlichen Karten sind nur grüne und schwarze Zeichen ausgefüllt; diese Übungskarte malt alle Farben aus.' },
    { key: 'bake', title: 'Baken und Pricken', samples: [{ type: 'beacon_lateral', colour: 'red', topmark: 'cylinder' }, { type: 'beacon_lateral', colour: 'green', topmark: 'cone, point up' }, { type: 'beacon_special_purpose', colour: 'yellow' }],
      text: 'Feste Zeichen auf dem Grund – Farben und Toppzeichen wie bei den Tonnen. Toppzeichen stehen auf Baken aufrecht. Pricken (Stangen) begrenzen in der Dänischen Südsee schmale Fahrwasser über Flachs: an Backbord mit nach oben gebundenem Besen, an Steuerbord mit nach unten gebundenem. Bakenpaare mit Dreiecken (Spitze oben und unten) sind Richtbaken.' },
  ] },
  { letter: 'P', title: 'Leuchtfeuer', entries: [
    { key: 'light-major', title: 'Leuchtturm, Hauptfeuer', samples: [{ type: 'light_major', light: {} as Mark['light'] }],
      text: 'Stern mit Lichtschein; der Stern ist die Lage des Feuers. Kennung, Höhe und Tragweite stehen an der Karte und im Leuchtfeuerverzeichnis (L).' },
    { key: 'light-minor', title: 'Leuchtfeuer, kleines Feuer', samples: [{ type: 'light_minor', light: {} as Mark['light'] }],
      text: 'Auch kleine Feuer auf Bake, Dalben oder Mole sind ein Stern mit Lichtschein, nur kleiner. Die Kennung steht an der Karte; ein Klick auf das Feuer öffnet das Leuchtfeuerverzeichnis.' },
    { key: 'sector', title: 'Sektorenfeuer', samples: [], pic: sectorPic,
      text: 'Das Feuer zeigt je nach Richtung eine andere Farbe. In farbigen Karten: Sektorgrenzen als dünne Linien, die Farbe als Bogen mit Buchstabe (W, R, G; Weiß wird gelb gedruckt). In einfarbigen Karten sind Grenzen und Bogen gestrichelt. Die Grenzen sind rechtweisende Peilungen von See zum Feuer – so stehen sie auch im Leuchtfeuerverzeichnis. Meist führt der weiße Sektor durchs Fahrwasser, Rot und Grün zeigen, nach welcher Seite man abkommt.' },
    { key: 'leading', title: 'Richtfeuer (Unter- und Oberfeuer)', samples: [], pic: leadingPic,
      text: 'Zwei Feuer hintereinander, das hintere (Oberfeuer) höher. Stehen sie von See aus genau übereinander, ist man auf der Richtlinie; in der Karte ist sie durchgezogen, soweit sie befahren wird. Gut für Deckpeilungen und zum Bestimmen der Ablenkung.' },
    { key: 'flare', title: 'Befeuerte Tonne', samples: [{ type: 'buoy_lateral', colour: 'green', shape: 'conical', light: {} as Mark['light'] }],
      text: 'Der Lichtschein am Zeichen (magenta, in manchen Karten in der Feuerfarbe) bedeutet: Das Zeichen trägt ein Feuer. Nachts ist nur das Feuer zu sehen – unbeleuchtete Tonnen sieht niemand.' },
  ] },
  { letter: 'E', title: 'Landmarken', entries: [
    { key: 'church', title: 'Kirche', samples: [{ type: 'landmark' }],
      text: 'Ein Kreuz, in der Mitte ein kleiner Kreis: das ist die genaue Lage. Ist die Kirche von See auffällig, steht ihr Name in GROSSBUCHSTABEN. Kirchtürme sind in der Südsee weit zu sehen und gute Peilobjekte.' },
    { key: 'tower', title: 'Turm', samples: [{ type: 'landmark', cat: 'tower' }],
      text: 'Bildzeichen eines Turms; der kleine Kreis am Fuß ist die Lage. So sind alle Bildzeichen für Landmarken aufgebaut.' },
    { key: 'windmotor', title: 'Windrad', samples: [{ type: 'landmark', cat: 'windmotor' }],
      text: 'Windkraftanlage: Mast mit drei Flügeln, Lage am Fuß. Hoch und weit sichtbar, aber oft in Gruppen – genau hinsehen, welches gepeilt wird.' },
    { key: 'chimney', title: 'Schornstein', samples: [{ type: 'landmark', cat: 'chimney' }],
      text: 'Schornstein mit Rauchfahne, Lage am Fuß.' },
  ] },
  { letter: 'I', title: 'Tiefen', entries: [
    { key: 'depth', title: 'Lotungen, Tiefenlinien, Flächenfarben', samples: [], pic: depthPic,
      text: 'Tiefen in Metern bei Kartennull; die kleine Ziffer sind Dezimeter: 5₇ = 5,7 m. Tiefenlinien bei 2, 5, 10 und 20 m. Je flacher, desto kräftiger das Blau; tiefes Wasser bleibt ohne Farbe. Der Wasserstand kommt dazu oder geht ab.' },
  ] },
  // nur in Karten mit Stromrauten (Gezeitenreviere)
  ...(revier.meta.rauten?.length ? [{ letter: 'H', title: 'Gezeiten, Strom', entries: [
    { key: 'raute', title: 'Gezeitenstromangabe (Stromraute)', samples: [], pic: rautePic,
      text: 'Magentafarbene Raute mit Buchstabe: An dieser Stelle gelten die Werte der Gezeitenstromtabelle – Richtung und Stärke des Stroms für jede Stunde vor und nach HW am Bezugsort, für Spring- und Nippzeit. Im Bücherschapp: Gezeitenstromtabelle.' },
  ] }] : []),
  { letter: 'B', title: 'Richtungen und Kompass', entries: [
    { key: 'rose', title: 'Kompassrose', samples: [], pic: rosePic,
      text: 'Außen rechtweisend (der Stern zeigt geografisch Nord), innen missweisend (der Pfeil zeigt magnetisch Nord). In der Mitte die Missweisung für ein Jahr und ihre jährliche Änderung – für heute hochrechnen.' },
  ] },
  { letter: 'K', title: 'Felsen, Wracks, Hindernisse', entries: [
    { key: 'rock', title: 'Fels, Klippe', samples: [{ type: 'rock' }],
      text: 'Kreuz mit vier Punkten: Fels etwa in Höhe des Kartennulls – er kann bei Niedrigwasser gerade herausschauen. (Nur ein Kreuz: Unterwasserfels unbekannter Tiefe; Stern: fällt trocken.) In dieser Übungskarte stehen alle Felsen mit diesem Zeichen. Großzügig umfahren.' },
    { key: 'wreck-hull', title: 'Wrack, Rumpf sichtbar', samples: [{ type: 'wreck', cat: 'hull_showing' }],
      text: 'Teile von Rumpf oder Aufbauten ragen bei Kartennull heraus.' },
    { key: 'wreck-danger', title: 'Wrack, gefährlich', samples: [{ type: 'wreck', cat: 'dangerous' }],
      text: 'Gesunkenes Wrack, Tiefe unbekannt, gefährlich für die Schifffahrt: Wrackzeichen in einem gepunkteten Kreis.' },
    { key: 'wreck', title: 'Wrack, nicht gefährlich', samples: [{ type: 'wreck', cat: 'non-dangerous' }],
      text: 'Gesunkenes Wrack, für die Schifffahrt nicht gefährlich – aber nicht darüber ankern.' },
    { key: 'obstruction', title: 'Unreiner Grund', samples: [{ type: 'obstruction', cat: 'foul_ground' }],
      text: 'Zeichen #: unreiner Grund, z. B. Wrackreste oder Steine. Für die Durchfahrt ungefährlich, aber nicht ankern, nicht fischen. Ein gepunkteter Kreis ohne # wäre ein Hindernis unbekannter Tiefe.' },
  ] },
];

function pic(vb: string, w: number, h: number, ...kids: SVGElement[]) { const v = s('svg', { viewBox: vb, width: w, height: h, class: 'int1-sym' }); v.append(...kids); return v; }
function sectorPic() {
  const m = { lon: 0, lat: 0, type: 'light_minor', light: { char: 'Oc', colour: 'white;red;green', sectors: [
    { start: 300, end: 350, colour: 'red' }, { start: 350, end: 10, colour: 'white' }, { start: 10, end: 60, colour: 'green' }] } } as unknown as Mark;
  return pic('-14 -6 28 22', 120, 94, sectorArcs(m, 0, 0), markSymbol(m, 0, 0));
}
function leadingPic() {
  const a = { lon: 0, lat: 0, type: 'light_minor', light: {} } as unknown as Mark;
  return pic('-6 -9 12 18', 60, 90, s('path', { d: 'M0 3V-5', stroke: COL.ink, 'stroke-width': 0.15, 'stroke-dasharray': '0.8 0.5' }), s('path', { d: 'M0 1V9', stroke: COL.ink, 'stroke-width': 0.2 }), markSymbol(a, 0, 1), markSymbol(a, 0, -5));
}
function depthPic() {
  const tx = (x: number, y: number, a: string, b: string) => s('text', { x, y, 'font-size': 3, 'font-style': 'italic', fill: COL.ink }, a, s('tspan', { 'font-size': 2, dy: 0.9 }, b));
  return pic('0 0 30 20', 110, 74,
    s('rect', { x: 0, y: 0, width: 30, height: 20, fill: '#f6f1e3' }),
    s('path', { d: 'M0 9C8 6 14 14 30 8V20H0Z', fill: '#c9e2f0' }), s('path', { d: 'M0 14C8 12 16 18 30 14V20H0Z', fill: '#a9d1ea' }),
    s('path', { d: 'M0 9C8 6 14 14 30 8', fill: 'none', stroke: '#5b88a8', 'stroke-width': 0.3 }), s('path', { d: 'M0 14C8 12 16 18 30 14', fill: 'none', stroke: '#5b88a8', 'stroke-width': 0.3 }),
    tx(4, 5, '12', '3'), tx(18, 6, '10', '6'), tx(8, 13, '5', '7'), tx(20, 17.5, '1', '8'));
}
function rosePic() {
  const g = s('g', { fill: 'none', stroke: COL.ink, 'stroke-width': 0.25 });
  g.append(s('circle', { r: 9 }), s('circle', { r: 6.5 }), s('path', { d: 'M0 -9V-12M0 -12L-0.8 -10.6M0 -12L0.8 -10.6' }), s('path', { d: 'M0 0L0 -6.5', transform: 'rotate(3)', 'stroke-dasharray': '0.6 0.4' }),
    s('text', { y: 1, 'font-size': 1.8, 'text-anchor': 'middle', fill: COL.ink, stroke: 'none' }, '3°E 2025'));
  return pic('-13 -13 26 26', 86, 86, g);
}

/** Kennungen: Takt eines Feuers als Licht/Dunkel-Folge (Sekunden) – so steht es auch in Karte 1, Abschnitt P */
const CHARS: { k: string; name: string; text: string; seq: number[]; light?: Light }[] = [
  { k: 'F', name: 'Festfeuer', text: 'ununterbrochen gleichmäßiges Licht', seq: [10] },
  { k: 'Oc 5s', name: 'Unterbrochen', text: 'Licht länger als die Dunkelpausen', seq: [4, 1, 4, 1] },
  { k: 'Oc(2) 8s', name: 'Unterbrochen, Gruppe', text: 'zwei kurze Dunkelpausen, dann langes Licht', seq: [5, 1, 1, 1] },
  { k: 'Iso 4s', name: 'Gleichtakt', text: 'Licht und Dunkel gleich lang', seq: [2, 2, 2, 2, 2] },
  { k: 'Fl 5s', name: 'Blitz', text: 'Licht kürzer als Dunkel, Blitz unter 2 s', seq: [0.5, 4.5, 0.5, 4.5] },
  { k: 'Fl(2) 6s', name: 'Gruppenblitz', text: 'zwei Blitze, dann Pause; 6 s = Wiederkehr der ganzen Gruppe', seq: [0.5, 1, 0.5, 4] },
  { k: 'Fl(3) 10s', name: 'Gruppenblitz', text: 'drei Blitze, dann Pause', seq: [0.5, 1, 0.5, 1, 0.5, 6.5] },
  { k: 'LFl 10s', name: 'Langer Blitz', text: 'Blitz von mindestens 2 s', seq: [2, 8] },
  { k: 'Q', name: 'Funkel', text: '50–79 Blitze je Minute, meist 60 (Kardinal Nord)', seq: [0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6] },
  { k: 'VQ', name: 'Schnelles Funkel', text: '80–159 je Minute, meist 120', seq: Array.from({ length: 40 }, (_, i) => (i % 2 ? 0.3 : 0.2)) },
  { k: 'Q(6)+LFl 15s', name: 'Funkelgruppe + langer Blitz', text: 'Kardinal Süd; Ost Q(3), West Q(9)', seq: [0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 0.4, 0.6, 2, 7] },
  { k: 'Mo(A) 8s', name: 'Morsefeuer', text: 'Buchstabe A = · – (Ansteuerung)', seq: [0.5, 0.5, 1.5, 5.5] },
];
function rhythm(seq: number[]) {
  const W = 220, T = 10, sc = W / T, out = s('svg', { viewBox: `0 0 ${W} 14`, width: W, height: 14, class: 'int1-rhythm' });
  out.append(s('rect', { x: 0, y: 5, width: W, height: 4, fill: '#2b2b2b' }));
  let t = 0, on = true;
  while (t < T) for (const d of seq) { if (t >= T) break; if (on) out.append(s('rect', { x: t * sc, y: 2, width: Math.min(d, T - t) * sc, height: 10, rx: 1, fill: '#f2c200', stroke: '#8a6d00', 'stroke-width': 0.6 })); t += d; on = !on; }
  return out;
}
type Light = NonNullable<Mark['light']>;
/** Beispielfeuer zu einer Zeile, z. B. „Fl(2) 6s“ → { char: 'Fl', group: '2', period: 6 } */
function sampleLight(k: string): Light {
  const m = k.match(/^([A-Za-z+()0-9]+?)(?:\((\w+)\))?(?:\s+(\d+)s)?$/);
  const head = m?.[1] ?? 'F';
  if (head.startsWith('Q(6)+LFl')) return { char: 'Q+LFl', group: '6', period: 15 } as Light;
  return { char: head, group: m?.[2], period: m?.[3] ? Number(m[3]) : undefined } as Light;
}
const charRows = new Map<string, HTMLElement>();
let playChar: ((l: Light, label: string, text: string) => void) | null = null;
function charSection() {
  return el('section', { class: 'int1-sec', id: 'int1-kennungen' },
    el('h3', {}, el('span', { class: 'int1-letter' }, 'P'), 'Kennungen der Feuer'),
    el('p', { class: 'int1-intro' }, 'An jedem Feuer steht eine Kurzform, z. B. ', el('b', {}, 'Oc(3).WRG.15s20m11-8M'), ':'),
    el('ul', { class: 'int1-anat' },
      el('li', {}, el('b', {}, 'Oc(3)'), ' – Kennung: unterbrochen, Gruppe von 3'),
      el('li', {}, el('b', {}, 'WRG'), ' – Farben: weiß, rot, grün (mehrere Farben = Sektorenfeuer); ohne Angabe weiß'),
      el('li', {}, el('b', {}, '15s'), ' – Wiederkehr: so lange dauert ein ganzer Takt'),
      el('li', {}, el('b', {}, '20m'), ' – Feuerhöhe über dem Wasserstand'),
      el('li', {}, el('b', {}, '11-8M'), ' – Tragweite in Seemeilen, je Farbe; die schwächere Farbe reicht weniger weit')),
    el('p', { class: 'int1-intro' }, 'Der Takt über 10 Sekunden – gelb ist Licht:'),
    ...CHARS.map((c) => {
      const play = el('button', { type: 'button', class: 'int1-play', title: 'Bei Nacht abspielen' }, '▶');
      play.addEventListener('click', () => playChar?.(c.light ?? sampleLight(c.k), c.k, `${c.name} – ${c.text}`));
      const row = el('div', { class: 'int1-char' }, el('div', { class: 'int1-ck' }, play, el('b', {}, c.k)), rhythm(c.seq), el('div', {}, el('i', {}, c.name), ' – ', c.text));
      charRows.set(c.k.split(' ')[0], row);
      return row;
    }),
    el('p', { class: 'int1-intro' }, 'Farben: W weiß, R rot, G grün, Y gelb. Nachts erkennt man ein Feuer an Farbe und Takt: mit der Uhr die Wiederkehr stoppen und mit dem Leuchtfeuerverzeichnis (L) vergleichen.'));
}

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
  if (t === 'landmark') return m.cat === 'windmotor' ? 'windmotor' : m.cat === 'chimney' ? 'chimney' : m.cat === 'tower' ? 'tower' : 'church';
  if (t === 'wreck') return m.cat === 'hull_showing' ? 'wreck-hull' : m.cat === 'non-dangerous' ? 'wreck' : 'wreck-danger';
  if (t === 'rock' || t === 'obstruction') return t;
  return null;
}

/** Tonnen aus Abschnitt Q als Fragen für den Trainer: je Eintrag ein Zeichen, Name und Erklärung */
export function zeichenProben(): { key: string; title: string; text: string; sample: Partial<Mark> }[] {
  return SECTIONS[0].entries.filter((e) => e.samples.length && e.key !== 'colours' && e.key !== 'bake')
    .map((e) => ({ key: e.key, title: e.title, text: e.text, sample: e.samples[0] }));
}
/** Zeichen groß gezeichnet, wie in der Karte */
export function zeichenBild(m: Partial<Mark>, w = 96): SVGSVGElement {
  const svg = s('svg', { viewBox: '-4.5 -7 9 10', width: w, height: Math.round(w * 10 / 9), class: 'int1-sym' });
  svg.append(markSymbol({ lon: 0, lat: 0, ...m } as Mark, 0, 0));
  return svg;
}

const WRECK: Record<string, string> = { 'non-dangerous': 'nicht gefährlich', dangerous: 'gefährlich', hull_showing: 'Rumpf sichtbar' };

export interface Int1Book { root: HTMLElement; highlight: (m: Mark) => void; showChar: (key: string, clicked?: { light: Light; label: string; text: string }) => void; text: (key: string) => string }
export function int1Book(onPlay?: (l: Light, label: string, text: string) => void): Int1Book {
  playChar = onPlay ?? null;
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
    el('div', { class: 'book-note' }, 'Nur die Zeichen, die in dieser Karte vorkommen, abgeglichen mit der INT-Spalte der Karte 1 (U.S. Chart No. 1, 13. Ausgabe); Betonnung nach IALA Region A. Die Buchstaben sind die Abschnitte der Karte 1. Nicht amtlich, nicht zur Navigation. Ein Klick auf ein Zeichen in der Seekarte schlägt die Stelle hier auf.'),
    ...SECTIONS.flatMap((sec) => [el('section', { class: 'int1-sec' },
      el('h3', {}, el('span', { class: 'int1-letter' }, sec.letter), sec.title),
      ...sec.entries.map((e) => {
        const extra = el('div', { class: 'int1-extra' });
        const row = el('div', { class: 'int1-row' },
          el('div', { class: 'int1-syms' }, ...(e.pic ? [e.pic()] : e.samples.map(symbol))),
          el('div', {}, el('b', {}, e.title), el('p', {}, e.text), extra));
        rows.set(e.key, row); note.set(e.key, extra);
        return row;
      })), ...(sec.letter === 'P' ? [charSection()] : [])]),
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
  /** Zeile zu einer Kennung aufschlagen (Schlüssel wie charKey: 'Fl(2)', 'Iso' …) */
  const showChar: Int1Book['showChar'] = (key, clicked) => {
    for (const r of rows.values()) r.classList.remove('hl');
    for (const n of note.values()) n.textContent = '';
    for (const r of charRows.values()) r.classList.remove('hl');
    root.querySelectorAll('.int1-clicked').forEach((x) => x.remove());
    const r = charRows.get(key) ?? root.querySelector<HTMLElement>('#int1-kennungen');
    // das angeklickte Feuer selbst – mit eigenem ▶, damit genau sein Takt läuft
    if (r && clicked) {
      const play = el('button', { type: 'button', class: 'int1-play', title: 'Dieses Feuer bei Nacht abspielen' }, '▶');
      play.addEventListener('click', () => playChar?.(clicked.light, clicked.label, clicked.text));
      r.append(el('div', { class: 'int1-clicked' }, play, el('span', {}, 'Angeklickt: ', el('b', {}, clicked.label), ' – ', clicked.text)));
    }
    r?.classList.add('hl'); r?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  const text = (key: string) => { const c = CHARS.find((x) => x.k.split(' ')[0] === key); return c ? `${c.name} – ${c.text}` : ''; };
  return { root, highlight, showChar, text };
}

function rautePic(): SVGSVGElement {
  return pic('0 0 30 30', 46, 46,
    s('path', { d: 'M15 3L24 15L15 27L6 15Z', fill: COL.paper, stroke: COL.magenta, 'stroke-width': 1.4 }),
    s('text', { x: 15, y: 19.5, 'font-size': 12, 'font-weight': 700, 'text-anchor': 'middle', fill: COL.magenta }, 'C'));
}
