// KVR im Bücherschapp: die Regeln mit Skizzen erklärt, dazu Lichter, Signalkörper und Schallsignale aller Fahrzeuge
// des Katalogs und die Notzeichen. Aufgaben verlinken auf die Abschnitte (Anker id="kvr-…").

import { el } from '../../ui/controls';
import { s } from '../chart';
import { FAHRZEUGE, koerperText, lichterText, type Fahrzeug, type Koerper } from './fahrzeuge';
import { spiele } from './schall';
import { FLAGGEN, flaggenBild } from './flaggen';

const SEE = '#dcebf3', INK = '#1b1b1b', ROT = '#d0302a', GRUEN = '#1f9a45', BLAU = '#1d4f86', GELB = '#e0a800';
const svg = (h: number, ...kids: SVGElement[]) => { const v = s('svg', { viewBox: `0 0 220 ${h}`, class: 'as-skizze' }); v.append(s('rect', { x: 0, y: 0, width: 220, height: h, fill: SEE }), ...kids); return v; };
const txt = (x: number, y: number, t: string, col = INK, anchor = 'middle', size = 8) => s('text', { x, y, 'font-size': size, fill: col, 'text-anchor': anchor, 'font-family': 'Inter, system-ui, sans-serif' }, t);
/** Boot von oben: Bug zeigt in Richtung rot (Grad), Segel optional zur Seite (−1 Bb, 1 Stb) */
function boot(x: number, y: number, rot: number, col = '#fff', segel = 0) {
  const g = s('g', { transform: `translate(${x} ${y}) rotate(${rot})` });
  g.append(s('path', { d: 'M0 -16C7 -7 7 9 5 14H-5C-7 9 -7 -7 0 -16Z', fill: col, stroke: INK, 'stroke-width': 1 }));
  // Großbaum vom Mast nach achtern, zur Leeseite ausgeschwenkt
  if (segel) g.append(s('circle', { cx: 0, cy: -4, r: 1.4, fill: INK }), s('path', { d: `M0 -4L${segel * 8} 10`, stroke: '#7a2e1f', 'stroke-width': 2.2, 'stroke-linecap': 'round' }));
  return g;
}
const pfeil = (x1: number, y1: number, x2: number, y2: number, col = BLAU) => {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 5;
  return s('path', { d: `M${x1} ${y1}L${x2} ${y2}M${x2} ${y2}L${x2 - h * Math.cos(a - 0.4)} ${y2 - h * Math.sin(a - 0.4)}M${x2} ${y2}L${x2 - h * Math.cos(a + 0.4)} ${y2 - h * Math.sin(a + 0.4)}`, stroke: col, 'stroke-width': 1.5, fill: 'none' });
};
/** Windpfeil: weht in Richtung rot (Grad, 180 = von oben nach unten); die Beschriftung bleibt waagerecht */
const wind = (x: number, y: number, rot: number) => { const g = s('g', {}), a = s('g', { transform: `translate(${x} ${y}) rotate(${rot + 180})` }); a.append(pfeil(0, -12, 0, 12, '#555')); g.append(a, txt(x + 16, y + 3, 'Wind', '#555', 'start')); return g; };
const sektor = (cx: number, cy: number, r: number, a0: number, a1: number, col: string) => {
  const p = (a: number) => [cx + Math.sin((a * Math.PI) / 180) * r, cy - Math.cos((a * Math.PI) / 180) * r];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return s('path', { d: `M${cx} ${cy}L${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}Z`, fill: col, 'fill-opacity': 0.35, stroke: col });
};

const QUELLE = 'https://www.gesetze-im-internet.de/seestro_1972/';
/** amtlicher Wortlaut (KVR, Anlage zur KVR-Verordnung; amtliches Werk, § 5 UrhG) zum Aufklappen */
function wortlaut(regel: string, datei: string, ...absaetze: string[]): HTMLElement {
  return el('details', { class: 'kvr-wortlaut' }, el('summary', {}, `Wortlaut ${regel}`),
    el('blockquote', {}, ...absaetze.map((x) => el('p', {}, x))),
    el('a', { href: datei.startsWith('http') ? datei : `${QUELLE}${datei}.html`, target: '_blank', rel: 'noopener' }, `Quelle: gesetze-im-internet.de, ${regel}`));
}
const LICHT: Record<string, string> = { W: '#fff7d6', R: '#ff3b30', G: '#2ee66b', Y: '#ffcc00' };
/** Lichterbild von der Steuerbordseite gesehen (Bug rechts): Rumpf, Mast, alle von dort sichtbaren Lichter */
function lichterBild(f: Fahrzeug): SVGSVGElement {
  const W = 120, H = 64, w = 50, L = f.laenge, maxH = Math.max(8, ...f.lichter.map((l) => l.h));
  const X = (x: number) => 60 + x * 90, Y = (h: number) => w - (h / maxH) * (w - 8);
  const v = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'kvr-bild', width: '120', height: '64' });
  v.append(s('rect', { x: 0, y: 0, width: W, height: H, fill: '#0d1824', rx: 4 }), s('path', { d: `M${X(-0.5)} ${w}L${X(0.5) + 4} ${w - 4}L${X(0.5)} ${w + 5}H${X(-0.5) + 2}Z`, fill: '#3a4654' }));
  void L;
  // senkrechte Rundumlichter mit festem Abstand übereinander, damit man sie unterscheidet (im Bild nicht maßstäblich)
  const senk = f.lichter.filter((l) => l.s === 'rund' && Math.abs(l.x) < 0.3).sort((a, b) => b.h - a.h);
  for (const l of f.lichter) {
    if (l.s === 'bb' || l.s === 'heck' || l.s === 'schlepp') continue; // querab von Steuerbord nicht zu sehen
    const k = senk.indexOf(l), x = X(l.x), y = k >= 0 ? 8 + k * 9 : Math.max(8 + senk.length * 9, Y(l.h));
    v.append(s('path', { d: `M${x} ${w}V${y}`, stroke: '#3a4654', 'stroke-width': 1 }), s('circle', { cx: x, cy: y, r: 6, fill: LICHT[l.f], opacity: 0.25 }), s('circle', { cx: x, cy: y, r: 2.6, fill: LICHT[l.f] }));
  }
  v.append(s('text', { x: 4, y: H - 4, 'font-size': 7, fill: '#9fb3c8', 'font-family': 'Inter, system-ui, sans-serif' }, 'querab von Stb · Bug rechts'));
  return v;
}
/** Signalkörper am Mast, von oben nach unten */
function koerperBild(f: Fahrzeug): SVGSVGElement | string {
  if (!f.koerper.length) return '';
  const n = f.koerper.length, H = 16 + n * 22, v = s('svg', { viewBox: `0 0 44 ${H}`, class: 'kvr-bild', width: '44', height: String(H) });
  v.append(s('path', { d: `M22 2V${H}`, stroke: '#555', 'stroke-width': 1.4 }));
  f.koerper.forEach((k, i) => v.append(koerperForm(k, 22, 15 + i * 22, 17)));
  return v;
}
function koerperForm(k: Koerper, x: number, y: number, d: number): SVGElement {
  const r = d / 2;
  if (k === 'ball') return s('circle', { cx: x, cy: y, r, fill: INK });
  if (k === 'kegel-oben') return s('path', { d: `M${x} ${y - r}L${x + r} ${y + r}H${x - r}Z`, fill: INK });
  if (k === 'kegel-unten') return s('path', { d: `M${x} ${y + r}L${x + r} ${y - r}H${x - r}Z`, fill: INK });
  if (k === 'zylinder') return s('rect', { x: x - r * 0.7, y: y - r, width: r * 1.4, height: d, fill: INK });
  return s('path', { d: `M${x} ${y - r}L${x + r * 0.7} ${y}L${x} ${y + r}L${x - r * 0.7} ${y}Z`, fill: INK });
}
/** Notzeichen der Anlage IV als Bildtafel, je Zeichen eine kleine Zeichnung mit Buchstabe der Anlage */
function notzeichenTafel(): HTMLElement {
  const K = (...kids: SVGElement[]) => { const v = s('svg', { viewBox: '0 0 80 60', class: 'kvr-not-bild' }); v.append(s('rect', { x: 0, y: 0, width: 80, height: 60, fill: '#eaf2f7', rx: 4 }), ...kids); return v; };
  const t = (x: number, y: number, z: string, size = 8, col = INK) => txt(x, y, z, col, 'middle', size);
  const flaggeN = (x: number, y: number, w: number) => { const g = s('g', {}), c = w / 4; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.append(s('rect', { x: x + i * c, y: y + j * c * 0.66, width: c, height: c * 0.66, fill: (i + j) % 2 ? '#fff' : '#1d4f86' })); g.append(s('rect', { x, y, width: w, height: w * 0.66, fill: 'none', stroke: INK, 'stroke-width': 0.5 })); return g; };
  const flaggeC = (x: number, y: number, w: number) => { const g = s('g', {}), h = (w * 0.66) / 5; ['#1d4f86', '#fff', ROT, '#fff', '#1d4f86'].forEach((f, i) => g.append(s('rect', { x, y: y + i * h, width: w, height: h, fill: f }))); g.append(s('rect', { x, y, width: w, height: w * 0.66, fill: 'none', stroke: INK, 'stroke-width': 0.5 })); return g; };
  const stern = (x: number, y: number, r: number, col: string) => s('path', { d: Array.from({ length: 10 }, (_, k) => { const a = (k * Math.PI) / 5, rr = k % 2 ? r * 0.45 : r; return `${k ? 'L' : 'M'}${(x + Math.sin(a) * rr).toFixed(1)} ${(y - Math.cos(a) * rr).toFixed(1)}`; }).join('') + 'Z', fill: col });
  const z: [string, SVGSVGElement, string][] = [
    ['a', K(stern(40, 26, 14, '#ffb300'), t(40, 30, 'BUMM', 8), t(40, 54, 'etwa jede Minute', 7)), 'Knallsignale in Abständen von etwa einer Minute'],
    ['b', K(s('path', { d: 'M14 24h8l12-8v28l-12-8h-8z', fill: INK }), s('path', { d: 'M40 30h30', stroke: INK, 'stroke-width': 5, 'stroke-linecap': 'round' }), t(40, 54, 'Dauerton', 7)), 'anhaltendes Ertönen eines Nebelsignalgeräts'],
    ['c', K(s('path', { d: 'M20 56Q30 30 40 12', stroke: '#888', 'stroke-width': 1.5, fill: 'none', 'stroke-dasharray': '2 2' }), stern(46, 12, 5, ROT), stern(56, 20, 4, ROT), stern(36, 8, 4, ROT)), 'Raketen oder Leuchtkugeln mit roten Sternen, einzeln in kurzen Abständen'],
    ['d', K(t(40, 30, '···  –––  ···', 12), t(40, 48, 'SOS', 9)), 'Morsesignal SOS (· · · – – – · · ·), mit Licht, Schall oder Funk'],
    ['e', K(s('rect', { x: 22, y: 14, width: 14, height: 34, rx: 3, fill: '#333' }), s('path', { d: 'M29 14V6', stroke: '#333', 'stroke-width': 2 }), t(58, 32, 'MAYDAY', 9, ROT)), 'Sprechfunk: „Mayday“'],
    ['f', K(flaggeN(24, 6, 32), flaggeC(24, 30, 32), t(14, 18, 'N', 9), t(14, 42, 'C', 9)), 'Flaggensignal NC des Internationalen Signalbuchs'],
    ['g', K(s('path', { d: 'M30 4V58', stroke: INK }), s('rect', { x: 31, y: 8, width: 26, height: 18, fill: '#1d4f86' }), s('circle', { cx: 30, cy: 38, r: 8, fill: INK })), 'viereckige Flagge, darüber oder darunter ein Ball'],
    ['h', K(s('path', { d: 'M10 48h60l-6 8H16z', fill: '#6b4a2a' }), s('path', { d: 'M32 48c-6-8 2-14 4-22 4 8 10 12 6 22zM44 48c-4-6 2-10 3-16 3 6 7 10 4 16z', fill: '#ff6a00' })), 'Flammensignale auf dem Fahrzeug (z. B. brennende Teer- oder Öltonne)'],
    ['i', K(s('path', { d: 'M28 56l6-22h8l-2 22z', fill: '#c9a27a' }), s('rect', { x: 34, y: 20, width: 6, height: 16, fill: '#b71c1c' }), s('circle', { cx: 37, cy: 16, r: 7, fill: ROT, opacity: 0.85 }), s('circle', { cx: 37, cy: 16, r: 3, fill: '#fff6c2' }), s('path', { d: 'M60 52V20', stroke: '#888', 'stroke-dasharray': '2 2' }), stern(60, 14, 5, ROT)), 'rote Fallschirm-Leuchtrakete oder rote Handfackel'],
    ['j', K(s('rect', { x: 34, y: 40, width: 10, height: 16, fill: '#333' }), s('path', { d: 'M39 40c-10-6-4-14 4-16 0-8 14-10 16-2 8 0 10 10 2 14-6 6-18 6-22 4z', fill: '#ff8a1e' })), 'Rauchsignal mit orangefarbenem Rauch'],
    ['k', K(s('circle', { cx: 40, cy: 12, r: 5, fill: INK }), s('path', { d: 'M40 17V40M40 40L33 56M40 40L47 56', stroke: INK, 'stroke-width': 3, fill: 'none' }), s('path', { d: 'M40 22L16 14M40 22L64 14', stroke: INK, 'stroke-width': 3 }), s('path', { d: 'M40 22L16 32M40 22L64 32', stroke: INK, 'stroke-width': 1.5, 'stroke-dasharray': '2 2' }), s('path', { d: 'M12 10Q7 22 12 34M68 10Q73 22 68 34', stroke: ROT, fill: 'none' })), 'langsames, wiederholtes Heben und Senken der seitlich ausgestreckten Arme'],
    ['l', K(s('rect', { x: 18, y: 14, width: 44, height: 30, rx: 4, fill: '#333' }), s('rect', { x: 24, y: 19, width: 20, height: 10, fill: '#9fd49f' }), s('circle', { cx: 52, cy: 34, r: 6, fill: ROT }), t(40, 54, 'DSC · Kanal 70', 7)), 'Notalarm über DSC (UKW-Kanal 70 bzw. Grenz-/Kurzwelle)'],
    ['m', K(s('path', { d: 'M20 40a20 20 0 0 1 30-26', stroke: '#555', 'stroke-width': 3, fill: 'none' }), s('path', { d: 'M30 44L36 30', stroke: '#555', 'stroke-width': 2 }), s('rect', { x: 52, y: 6, width: 14, height: 8, fill: '#777' }), s('path', { d: 'M46 10h26', stroke: '#1d4f86', 'stroke-width': 2 }), t(40, 56, 'Satellit', 7)), 'Notalarm Schiff–Land über Satellit (Inmarsat u. a.)'],
    ['n', K(s('path', { d: 'M30 50h20l-4-30h-12z', fill: '#ffcc00', stroke: INK, 'stroke-width': 0.6 }), s('path', { d: 'M40 20V4', stroke: INK, 'stroke-width': 1.5 }), s('path', { d: 'M48 8a10 10 0 0 1 0 12M52 4a16 16 0 0 1 0 20', stroke: ROT, fill: 'none' }), t(40, 58, 'EPIRB', 7)), 'Funksignale einer Seenotfunkbake (EPIRB)'],
    ['o', K(s('circle', { cx: 40, cy: 30, r: 24, fill: '#0b1a12' }), ...Array.from({ length: 6 }, (_, k) => s('circle', { cx: 40, cy: 26 - k * 3.2, r: 1.4, fill: '#9fff9f' })), t(40, 58, 'SART', 7)), 'Signale über Funksysteme von Überlebensfahrzeugen, z. B. Radartransponder (SART)'],
  ];
  return el('div', { class: 'kvr-not-tafel' }, ...z.map(([b, bild, text]) => el('figure', { class: 'kvr-fig' }, bild, el('figcaption', {}, el('b', {}, `${b}) `), text))));
}
/** Schallsignal als Zeichen: langer Ton als Balken, kurzer als Punkt, Glockenschläge einzeln, rasches Läuten als Band */
function schallZeichen(folge: string): HTMLElement {
  const out = el('span', { class: 'kvr-schall' });
  for (const teil of folge.match(/–|·|G+|_+/g) ?? []) {
    if (teil === '–') out.append(el('span', { class: 'kvr-lang', title: 'langer Ton (4–6 s)' }));
    else if (teil === '·') out.append(el('span', { class: 'kvr-kurz', title: 'kurzer Ton (etwa 1 s)' }));
    else if (teil.startsWith('G')) out.append(teil.length > 3 ? el('span', { class: 'kvr-laeuten', title: 'Glocke rasch läuten (etwa 5 s)' }, '🔔 läuten') : el('span', { class: 'kvr-glocke', title: 'Glockenschlag' }, '🔔'));
  }
  return out;
}
function figur(titel: string, bild: SVGSVGElement, text: string): HTMLElement {
  return el('figure', { class: 'kvr-fig' }, bild, el('figcaption', {}, el('b', {}, titel), el('br'), text));
}
function abschnitt(id: string, titel: string, bild: SVGSVGElement | null, ...saetze: (string | HTMLElement)[]): HTMLElement {
  return el('section', { class: 'as-abschnitt', id }, el('h4', { class: 'sb-h' }, titel), ...(bild ? [bild] : []), ...saetze.map((x) => typeof x === 'string' ? el('p', {}, x) : x));
}

export function kvrBook(): HTMLElement {
  const rows = FAHRZEUGE.map((f) => {
    const play = el('button', { type: 'button', class: 'chip kvr-play', title: 'Schallsignal abspielen' }, '🔊');
    play.addEventListener('click', () => spiele(f.schall.folge));
    return el('tr', {}, el('td', { class: 'name' }, el('b', {}, f.name), el('div', { class: 'pos' }, f.regel)),
      el('td', { class: 'kvr-zelle' }, lichterBild(f), el('div', {}, lichterText(f))), el('td', { class: 'kvr-zelle' }, koerperBild(f), el('div', {}, koerperText(f))), el('td', {}, schallZeichen(f.schall.folge), play));
  });
  const li = (t: string) => el('li', {}, t);
  return el('div', { class: 'book kvr-book as-book' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, 'KVR – Kollisionsverhütungsregeln'),
      el('div', { class: 'book-sub' }, 'Regeln mit Skizzen · Lichter, Signalkörper, Schallsignale · Notzeichen')),
    el('div', { class: 'book-note' }, 'Auszug zum Üben. Maßgeblich sind KVR (COLREGs) und Seeschifffahrtsstraßen-Ordnung im Wortlaut. Ein kurzer Ton dauert etwa 1 Sekunde, ein langer 4 bis 6 Sekunden (Regel 32).'),
    el('nav', { class: 'kvr-inhalt' }, ...[['kvr-aufbau', 'Aufbau'], ['kvr-r2', 'Verantwortlichkeit'], ['kvr-r3', 'Begriffe'], ['kvr-r5', 'Ausguck, Fahrt, Manöver'], ['kvr-r7', 'Kollisionsgefahr'], ['kvr-r9', 'Enges Fahrwasser'], ['kvr-r10', 'VTG'], ['kvr-r12', 'Segler'], ['kvr-r13', 'Überholen'], ['kvr-r14', 'Entgegenkommen'], ['kvr-r15', 'Kreuzen'], ['kvr-r16', 'Ausweichen/Kurshalten'], ['kvr-r18', 'Rangfolge'], ['kvr-r19', 'Nebel'], ['kvr-r34', 'Manöversignale'], ['kvr-lichter', 'Lichter'], ['kvr-tabelle', 'Fahrzeuge'], ['kvr-not', 'Notzeichen'], ['kvr-flaggen', 'Flaggen'], ['kvr-ssso', 'SeeSchStrO']].map(([a, t]) => el('a', { href: `#${a}` }, t))),
    abschnitt('kvr-aufbau', 'Aufbau der KVR', null,
      el('ul', { class: 'sb-rules' },
        li('Teil A (Regeln 1–3): Anwendung, Verantwortlichkeit, Begriffe.'),
        li('Teil B (Regeln 4–19): Ausweich- und Fahrregeln – bei jeder Sicht (4–10), bei Sicht (11–18), bei verminderter Sicht (19).'),
        li('Teil C (Regeln 20–31): Lichter und Signalkörper.'),
        li('Teil D (Regeln 32–37): Schall- und Lichtsignale, Notzeichen.'),
        li('Teil E (Regel 38): Befreiungen; Anhänge I–IV: technische Anforderungen, Zusatzsignale für Fischer, Notzeichen.')),
      'Für Sportbootfahrer zählen vor allem 2, 3, 5–10, 12–19, die Lichter und Signalkörper, 32–35 und die Notzeichen. Regeln 1, 4, 11 und 38 sowie die technischen Anhänge regeln nur, wann was gilt – sie kommen in den Prüfungen selten vor.'),
    abschnitt('kvr-r2', 'Regel 2 · Verantwortlichkeit', null,
      'Keine Regel entbindet von den Folgen, wenn man versäumt, was seemännische Praxis (gute Seemannschaft) oder die besonderen Umstände verlangen – notfalls muss man auch von den Regeln abweichen, um eine unmittelbare Gefahr abzuwenden. Ein Segler, der „Vorfahrt“ hätte, quert trotzdem nicht vor einem Frachter, der im engen Fahrwasser weder ausweichen noch rechtzeitig stoppen kann.',
      wortlaut('Regel 2', 'regel_2', 'a) Diese Regeln befreien ein Fahrzeug, dessen Eigentümer, Kapitän oder Besatzung nicht von den Folgen, die durch unzureichende Einhaltung dieser Regeln oder unzureichende sonstige Vorsichtsmaßnahmen entstehen, welche allgemeine seemännische Praxis oder besondere Umstände des Falles erfordern.', 'b) Bei der Auslegung und Befolgung dieser Regeln sind stets alle Gefahren der Schiffahrt und des Zusammenstoßes sowie alle besonderen Umstände einschließlich Behinderungen der betroffenen Fahrzeuge gebührend zu berücksichtigen, die zum Abwenden unmittelbarer Gefahr ein Abweichen von diesen Regeln erfordern.')),
    abschnitt('kvr-r3', 'Regel 3 · Begriffe (Auswahl)', null,
      el('ul', { class: 'sb-rules' },
        li('Maschinenfahrzeug: jedes Fahrzeug mit Maschinenantrieb – auch eine Segelyacht unter Motor.'),
        li('Segelfahrzeug: unter Segel, Maschine nicht in Gebrauch.'),
        li('In Fahrt: nicht vor Anker, nicht festgemacht, nicht auf Grund – auch ohne Fahrt durchs Wasser.'),
        li('Manövrierunfähig: kann wegen außergewöhnlicher Umstände nicht ausweichen (z. B. Ruderschaden). Manövrierbehindert: kann wegen seiner Arbeit nicht ausweichen (z. B. Baggern, Kabellegen).'),
        li('Tiefgangbehindert: Maschinenfahrzeug, das wegen seines Tiefgangs im Verhältnis zur Wassertiefe kaum vom Kurs abweichen kann.')),
      wortlaut('Regel 3 (Auszug)', 'regel_3', 'b) Der Ausdruck "Maschinenfahrzeug" bezeichnet ein Fahrzeug mit Maschinenantrieb.', 'c) Der Ausdruck "Segelfahrzeug" bezeichnet ein Fahrzeug unter Segel, dessen Maschinenantrieb, falls vorhanden, nicht benutzt wird.', 'f) Der Ausdruck "manövrierunfähiges Fahrzeug" bezeichnet ein Fahrzeug, das wegen außergewöhnlicher Umstände nicht so manövrieren kann, wie es diese Regeln vorschreiben, und daher einem anderen Fahrzeug nicht ausweichen kann.', 'g) Der Ausdruck "manövrierbehindertes Fahrzeug" bezeichnet ein Fahrzeug, das durch die Art seines Einsatzes behindert ist, so zu manövrieren, wie es diese Regeln vorschreiben, und daher einem anderen Fahrzeug nicht ausweichen kann. …', 'h) Der Ausdruck "tiefgangbehindertes Fahrzeug" bezeichnet ein Maschinenfahrzeug, das durch seinen Tiefgang im Verhältnis zu der vorhandenen Tiefe und Breite des befahrbaren Gewässers erheblich behindert ist, von seinem zu verfolgenden Kurs abzuweichen.', 'i) Der Ausdruck "in Fahrt" bedeutet, daß ein Fahrzeug weder vor Anker liegt noch an Land festgemacht ist noch auf Grund sitzt.')),
    abschnitt('kvr-r5', 'Regeln 5, 6, 8 · Ausguck, sichere Geschwindigkeit, Manöver', null,
      el('ul', { class: 'sb-rules' },
        li('Regel 5: jederzeit gehörigen Ausguck halten – durch Sehen, Hören und alle verfügbaren Mittel (auch Radar).'),
        li('Regel 6: sichere Geschwindigkeit – so, dass man wirksam ausweichen und auf angemessene Entfernung stoppen kann (Sicht, Verkehr, Manövrierfähigkeit, Wind, Seegang, Strom, Wassertiefe).'),
        li('Regel 8: Manöver rechtzeitig, deutlich und so groß, dass der andere sie erkennt – eine Folge kleiner Kursänderungen vermeiden. Fahrt verringern oder stoppen ist auch ein Manöver.')),
      wortlaut('Regeln 5, 6 und 8 (Auszug)', 'regel_5', 'Regel 5: Jedes Fahrzeug muß jederzeit durch Sehen und Hören sowie durch jedes andere verfügbare Mittel, das den gegebenen Umständen und Bedingungen entspricht, gehörigen Ausguck halten, der einen vollständigen Überblick über die Lage und die Möglichkeit der Gefahr eines Zusammenstoßes gibt.', 'Regel 6: Jedes Fahrzeug muß jederzeit mit einer sicheren Geschwindigkeit fahren, so daß es geeignete und wirksame Maßnahmen treffen kann, um einen Zusammenstoß zu vermeiden, und innerhalb einer Entfernung zum Stehen gebracht werden kann, die den gegebenen Umständen und Bedingungen entspricht. …', 'Regel 8 b): Jede Änderung des Kurses und/oder der Geschwindigkeit zur Vermeidung eines Zusammenstoßes muß, wenn es die Umstände zulassen, so groß sein, daß ein anderes Fahrzeug optisch oder durch Radar sie schnell erkennen kann; aufeinanderfolgende kleine Änderungen des Kurses und/oder der Geschwindigkeit sollen vermieden werden.', 'Regel 8 e): Um einen Zusammenstoß zu vermeiden oder mehr Zeit zur Beurteilung der Lage zu gewinnen, muß ein Fahrzeug erforderlichenfalls seine Fahrt mindern oder durch Stoppen oder Rückwärtsgehen jegliche Fahrt wegnehmen.')),
    abschnitt('kvr-r7', 'Regel 7 · Kollisionsgefahr', svg(110, boot(50, 90, 45), boot(170, 30, 225, '#ddd'), s('path', { d: 'M50 90L170 30', stroke: ROT, 'stroke-dasharray': '4 3' }), txt(110, 54, 'Peilung steht', ROT), txt(110, 104, 'Abstand nimmt ab → Gefahr')),
      'Ein Fahrzeug mehrmals im Abstand von Minuten peilen. Steht die Peilung und nimmt der Abstand ab, besteht Kollisionsgefahr. Bei großen Schiffen und auf kurze Entfernung auch dann, wenn die Peilung sich etwas ändert. Im Zweifel: Gefahr annehmen.',
      wortlaut('Regel 7 (Auszug)', 'regel_7', 'a) Jedes Fahrzeug muß mit allen verfügbaren Mitteln entsprechend den gegebenen Umständen und Bedingungen feststellen, ob die Möglichkeit der Gefahr eines Zusammenstoßes besteht. Im Zweifelsfall ist diese Möglichkeit anzunehmen.', 'd) … i) Eine solche Möglichkeit ist anzunehmen, wenn die Kompaßpeilung eines sich nähernden Fahrzeugs sich nicht merklich ändert; ii) eine solche Möglichkeit kann manchmal auch bestehen, wenn die Peilung sich merklich ändert, insbesondere bei der Annäherung an ein sehr großes Fahrzeug, an einen Schleppzug oder an ein Fahrzeug nahebei.')),
    abschnitt('kvr-r9', 'Regel 9 · Enges Fahrwasser', svg(120, s('rect', { x: 80, y: 0, width: 60, height: 120, fill: '#b9d6e8' }), boot(110, 70, 0, '#aaa'), txt(110, 100, 'Frachter'), boot(40, 50, 90, '#fff', -1), pfeil(55, 50, 75, 50, ROT), txt(40, 30, 'Segler wartet', ROT)),
      'Fahrzeuge unter 20 m und Segler dürfen die Durchfahrt eines Fahrzeugs, das nur im Fahrwasser sicher fahren kann, nicht behindern. Fahrwasser nicht queren, wenn das ein solches Fahrzeug behindert. Auf deutschen Seeschifffahrtsstraßen hat die Schifffahrt im Fahrwasser ausdrücklich Vorfahrt (SeeSchStrO § 25).',
      wortlaut('Regel 9 (Auszug)', 'regel_9', 'b) Ein Fahrzeug von weniger als 20 Meter Länge oder ein Segelfahrzeug darf nicht die Durchfahrt eines Fahrzeugs behindern, das nur innerhalb eines engen Fahrwassers oder einer Fahrrinne sicher fahren kann.', 'd) Ein Fahrzeug darf ein enges Fahrwasser oder eine Fahrrinne nicht queren, wenn dadurch die Durchfahrt eines Fahrzeugs behindert wird, das nur innerhalb eines solchen Fahrwassers oder einer solchen Fahrrinne sicher fahren kann. …')),
    abschnitt('kvr-r10', 'Regel 10 · Verkehrstrennungsgebiet', svg(110, s('rect', { x: 0, y: 20, width: 220, height: 28, fill: '#cfe2ee' }), s('rect', { x: 0, y: 48, width: 220, height: 12, fill: '#e9c3dc' }), s('rect', { x: 0, y: 60, width: 220, height: 28, fill: '#cfe2ee' }), pfeil(40, 34, 90, 34), pfeil(180, 74, 130, 74), boot(150, 100, 0), pfeil(150, 86, 150, 12, ROT), txt(180, 104, 'rechtwinklig queren', ROT)),
      'Einbahnwege in Verkehrsrichtung benutzen; Sportboote nehmen meist die Küstenverkehrszone. Queren: mit dem Steuerkurs möglichst rechtwinklig zur Verkehrsrichtung. Die Trennzone nicht befahren.',
      wortlaut('Regel 10 (Auszug)', 'regel_10', 'c) Ein Fahrzeug muß soweit wie möglich das Queren von Einbahnwegen vermeiden; ist es jedoch zum Queren gezwungen, so muß dies möglichst mit der Kielrichtung im rechten Winkel zur allgemeinen Verkehrsrichtung erfolgen.', 'j) Ein Fahrzeug von weniger als 20 Meter Länge oder ein Segelfahrzeug darf die sichere Durchfahrt eines Maschinenfahrzeugs auf dem Einbahnweg nicht behindern.')),
    abschnitt('kvr-r12', 'Regel 12 · Segler untereinander', null,
      'Wind kommt in allen Skizzen von oben. Der Großbaum liegt immer auf der Seite, die dem Wind abgewandt ist.',
      el('div', { class: 'kvr-r12' },
        figur('1 · Wind von verschiedenen Seiten', svg(120, wind(110, 18, 180), boot(70, 85, 45, '#fff', 1), boot(150, 85, 315, '#fff', -1), txt(70, 112, 'Wind von Bb – weicht aus', ROT), txt(150, 112, 'Wind von Stb')),
          'Wer den Wind von Backbord hat, weicht dem aus, der ihn von Steuerbord hat (12 a i).'),
        figur('2 · Wind von derselben Seite: Lee vor Luv', svg(120, wind(30, 18, 180), boot(120, 45, 300, '#fff', -1), boot(140, 95, 300, '#fff', -1), txt(102, 42, 'Luv – weicht aus', ROT, 'end'), txt(122, 98, 'Lee', INK, 'end')),
          'Haben beide den Wind von derselben Seite, weicht der luvwärtige dem leewärtigen aus (12 a ii). Luv ist die Seite, von der der Wind kommt.'),
        figur('3 · Windseite des anderen nicht erkennbar', svg(120, wind(30, 18, 180), boot(150, 36, 180, '#ddd', 0), txt(150, 64, 'vor dem Wind –'), txt(150, 73, 'Windseite unklar'), boot(80, 95, 45, '#fff', 1), txt(80, 116, 'Wind von Bb – weicht aus', ROT)),
          'Wer den Wind von Backbord hat und ein Fahrzeug in Luv nicht sicher zuordnen kann (z. B. vor dem Wind), weicht aus (12 a iii).'),
        figur('4 · Was „Wind von Backbord“ heißt', svg(120, wind(30, 18, 180), boot(110, 70, 45, '#fff', 1), txt(128, 92, 'Großbaum an Stb', INK, 'start'), txt(110, 116, '→ der Wind kommt von Bb')),
          'Als Luvseite gilt die Seite, die dem gesetzten Großsegel gegenüberliegt – bei Rahseglern dem größten Schratsegel (12 b).')),
      wortlaut('Regel 12', 'regel_12', 'a) Wenn zwei Segelfahrzeuge sich einander so nähern, daß die Möglichkeit der Gefahr eines Zusammenstoßes besteht, muß das eine dem anderen wie folgt ausweichen: i) Wenn sie den Wind nicht von derselben Seite haben, muß das Fahrzeug, das den Wind von Backbord hat, dem anderen ausweichen; ii) wenn sie den Wind von derselben Seite haben, muß das luvwärtige Fahrzeug dem leewärtigen ausweichen; iii) wenn ein Fahrzeug mit Wind von Backbord ein Fahrzeug in Luv sichtet und nicht mit Sicherheit feststellen kann, ob das andere Fahrzeug den Wind von Backbord oder von Steuerbord hat, muß es dem anderen ausweichen.', 'b) Im Sinne dieser Regel ist die Luvseite diejenige Seite, die dem gesetzten Großsegel gegenüber liegt, auf Rahseglern diejenige Seite, die dem größten gesetzten Schratsegel gegenüberliegt.')),
    abschnitt('kvr-r13', 'Regel 13 · Überholen', svg(120, boot(110, 50, 0, '#ddd'), sektor(110, 62, 50, 112.5, 247.5, BLAU), boot(130, 105, 0), txt(170, 108, 'Überholer weicht aus', BLAU)),
      'Überholer ist, wer von mehr als 22,5° achterlicher als querab aufkommt (nachts: sieht nur das Hecklicht). Er weicht aus – immer, egal ob Segler, Motor oder Fischer. Im Zweifel gilt man als Überholer.',
      wortlaut('Regel 13 (Auszug)', 'regel_13', 'a) Ungeachtet der Regeln des Teiles B Abschnitte I und II muß jedes Fahrzeug beim Überholen dem anderen ausweichen.', 'b) Ein Fahrzeug gilt als überholendes Fahrzeug, wenn es sich einem anderen aus einer Richtung von mehr als 22,5 Grad achterlicher als querab nähert und daher gegenüber dem zu überholenden Fahrzeug so steht, daß es bei Nacht nur dessen Hecklicht, aber keines der Seitenlichter sehen könnte.', 'c) Kann ein Fahrzeug nicht sicher erkennen, ob es ein anderes überholt, so muß es dies annehmen und entsprechend handeln.')),
    abschnitt('kvr-r14', 'Regel 14 · Entgegenkommen', svg(110, boot(110, 85, 0), boot(110, 25, 180, '#ddd'), pfeil(110, 70, 128, 50, ROT), pfeil(110, 40, 92, 60, ROT), txt(165, 60, 'beide nach Stb', ROT)),
      'Zwei Maschinenfahrzeuge auf (fast) entgegengesetztem Kurs: Beide ändern den Kurs nach Steuerbord und passieren Backbord an Backbord. Nachts sieht man beide Seitenlichter und die Topplichter in Linie.',
      wortlaut('Regel 14 (Auszug)', 'regel_14', 'a) Wenn zwei Maschinenfahrzeuge auf entgegengesetzten oder fast entgegengesetzten Kursen sich einander so nähern, daß die Möglichkeit der Gefahr eines Zusammenstoßes besteht, muß jedes seinen Kurs nach Steuerbord so ändern, daß sie einander an Backbordseite passieren.', 'b) Eine solche Lage muß angenommen werden, wenn ein Fahrzeug das andere recht voraus oder fast recht voraus sieht, bei Nacht die Topplichter des anderen in Linie oder fast in Linie und/oder beide Seitenlichter sieht und am Tage das andere Fahrzeug dementsprechend ausmacht.')),
    abschnitt('kvr-r15', 'Regel 15 · Kreuzende Kurse', svg(120, boot(70, 85, 0), boot(150, 45, 270, '#ddd'), txt(70, 112, 'hat das andere an Stb → weicht'), txt(160, 72, 'Kurshalter')),
      'Kreuzen sich die Kurse zweier Maschinenfahrzeuge, weicht aus, wer das andere an Steuerbord hat – möglichst hinter dessen Heck. Der andere hält Kurs und Geschwindigkeit (Regel 17).',
      wortlaut('Regel 15', 'regel_15', 'Wenn die Kurse zweier Maschinenfahrzeuge einander so kreuzen, daß die Möglichkeit der Gefahr eines Zusammenstoßes besteht, muß dasjenige ausweichen, welches das andere an seiner Steuerbordseite hat; wenn die Umstände es zulassen, muß es vermeiden, den Bug des anderen Fahrzeugs zu kreuzen.')),
    abschnitt('kvr-r16', 'Regeln 16 und 17 · Ausweichpflichtiger und Kurshalter', null,
      'Wer ausweichen muss, handelt früh und durchgreifend und hält gut klar (Regel 16). Der andere, der Kurshalter, behält Kurs und Geschwindigkeit bei (Regel 17); er darf selbst handeln, sobald klar ist, dass der Ausweichpflichtige nicht reagiert, und muss es, wenn ein Zusammenstoß anders nicht mehr zu vermeiden ist – dann möglichst nicht nach Backbord gegenüber einem Fahrzeug an Backbord.',
      wortlaut('Regeln 16 und 17 (Auszug)', 'regel_17', 'Regel 16: Jedes ausweichpflichtige Fahrzeug muß möglichst frühzeitig und durchgreifend handeln, um sich gut klar zu halten.', 'Regel 17 a) i) Muß von zwei Fahrzeugen eines ausweichen, so muß das andere Kurs und Geschwindigkeit beibehalten (Kurshalter). ii) Der Kurshalter darf jedoch zur Abwendung eines Zusammenstoßes selbst manövrieren, sobald klar wird, daß der Ausweichpflichtige nicht angemessen nach diesen Regeln handelt.', 'b) Ist der Kurshalter dem Ausweichpflichtigen aus irgendeinem Grund so nahe gekommen, daß ein Zusammenstoß durch Manöver des letzteren allein nicht vermieden werden kann, so muß der Kurshalter so manövrieren, wie es zur Vermeidung eines Zusammenstoßes am dienlichsten ist.')),
    abschnitt('kvr-r18', 'Regel 18 · Rangfolge', null,
      el('ol', { class: 'sb-rules' },
        li('Manövrierunfähig (NUC) und manövrierbehindert (RAM) – allen ausweichen.'),
        li('Fischende Fahrzeuge (mit Fanggerät) – Segler und Maschinenfahrzeuge weichen aus.'),
        li('Segelfahrzeuge – Maschinenfahrzeuge weichen aus.'),
        li('Maschinenfahrzeuge.'),
        li('Tiefgangbehinderte dürfen nicht behindert werden (wer kann, gibt ihnen Raum).')),
      'Enges Fahrwasser (Regel 9), Verkehrstrennungsgebiete (Regel 10) und Überholen (Regel 13) gehen dieser Rangfolge vor.',
      wortlaut('Regel 18 (Auszug)', 'regel_18', 'Sofern in den Regeln 9, 10 und 13 nicht etwas anderes bestimmt ist, gilt folgendes:', 'a) Ein Maschinenfahrzeug in Fahrt muß ausweichen i) einem manövrierunfähigen Fahrzeug; ii) einem manövrierbehinderten Fahrzeug; iii) einem fischenden Fahrzeug; iv) einem Segelfahrzeug.', 'b) Ein Segelfahrzeug in Fahrt muß ausweichen i) einem manövrierunfähigen Fahrzeug; ii) einem manövrierbehinderten Fahrzeug; iii) einem fischenden Fahrzeug.', 'c) Ein fischendes Fahrzeug in Fahrt muß, soweit möglich, ausweichen i) einem manövrierunfähigen Fahrzeug; ii) einem manövrierbehinderten Fahrzeug.', 'd) i) Jedes Fahrzeug mit Ausnahme eines manövrierunfähigen oder manövrierbehinderten muß, sofern die Umstände es zulassen, vermeiden, die sichere Durchfahrt eines tiefgangbehinderten Fahrzeugs zu behindern, das Signale nach Regel 28 zeigt. …')),
    abschnitt('kvr-r19', 'Regel 19 · Verminderte Sicht', null,
      'Sichere Geschwindigkeit (Faustregel: innerhalb der halben Sichtweite stoppen können); Maschine bereithalten; Schallsignale geben (Regel 35) und hören; Radar nutzen; Ausguck verstärken. Hört man ein Signal scheinbar vorlicher als querab: Fahrt auf das Mindeste verringern, notfalls stoppen.',
      wortlaut('Regel 19 (Auszug)', 'regel_19', 'b) Jedes Fahrzeug muß mit sicherer Geschwindigkeit fahren, die den gegebenen Umständen und Bedingungen der verminderten Sicht angepaßt ist. Ein Maschinenfahrzeug muß seine Maschinen für ein sofortiges Manöver bereithalten.', 'e) Außer nach einer Feststellung, daß keine Möglichkeit der Gefahr eines Zusammenstoßes besteht, muß jedes Fahrzeug, das anscheinend vorlicher als querab das Nebelsignal eines anderen Fahrzeugs hört oder das eine Nahbereichslage mit einem anderen Fahrzeug vorlicher als querab nicht vermeiden kann, seine Fahrt auf das für die Erhaltung der Steuerfähigkeit geringstmögliche Maß verringern. Erforderlichenfalls muß es jegliche Fahrt wegnehmen und in jedem Fall mit äußerster Vorsicht manövrieren, bis die Gefahr eines Zusammenstoßes vorüber ist.')),
    abschnitt('kvr-r34', 'Regeln 32–34 · Manöver- und Warnsignale', null,
      el('ul', { class: 'sb-rules' },
        li('· ein kurzer Ton: ich ändere meinen Kurs nach Steuerbord'),
        li('· · zwei kurze: ich ändere meinen Kurs nach Backbord'),
        li('· · · drei kurze: meine Maschine geht rückwärts'),
        li('· · · · · mindestens fünf kurze: Zweifel – ich verstehe nicht, was Sie vorhaben (Warnsignal)'),
        li('Im engen Fahrwasser überholen: – – · (an Ihrer Stb-Seite) bzw. – – · · (an Ihrer Bb-Seite); Zustimmung – · – ·'),
        li('Vor einer unübersichtlichen Krümmung im Fahrwasser: ein langer Ton.')),
      'Ein kurzer Ton dauert etwa 1 Sekunde, ein langer 4 bis 6 Sekunden (Regel 32). Die Manöversignale geben Maschinenfahrzeuge, die einander sehen.',
      wortlaut('Regeln 32 und 34 (Auszug)', 'regel_34', 'Regel 32 b) Der Ausdruck "kurzer Ton" bezeichnet einen Ton von etwa einer Sekunde Dauer. c) Der Ausdruck "langer Ton" bezeichnet einen Ton von vier bis sechs Sekunden Dauer.', 'Regel 34 a) Haben Fahrzeuge einander in Sicht, so muß ein Maschinenfahrzeug in Fahrt beim Manövrieren nach diesen Regeln das Manöver durch folgende Pfeifensignale anzeigen: – ein kurzer Ton mit der Bedeutung "Ich ändere meinen Kurs nach Steuerbord"; – zwei kurze Töne mit der Bedeutung "Ich ändere meinen Kurs nach Backbord"; – drei kurze Töne mit der Bedeutung "Ich arbeite rückwärts".', 'd) Wenn Fahrzeuge in Sicht sich einander nähern und eines aus irgendeinem Grund die Absicht oder die Maßnahmen des anderen nicht versteht oder zweifelt, ob das andere zur Vermeidung eines Zusammenstoßes ausreichend manövriert, muß es dies sofort durch mindestens fünf kurze, rasch aufeinanderfolgende Pfeifentöne anzeigen. …')),
    abschnitt('kvr-lichter', 'Lichter und ihre Sektoren', svg(150, boot(110, 85, 0), sektor(110, 85, 60, -112.5, 112.5, '#e6e6e6'), sektor(110, 85, 52, 0, 112.5, GRUEN), sektor(110, 85, 52, -112.5, 0, ROT), sektor(110, 85, 44, 112.5, 247.5, '#f4f4f4'), txt(110, 16, 'Topplicht 225°'), txt(176, 80, 'grün 112,5°', GRUEN), txt(44, 80, 'rot 112,5°', ROT), txt(110, 146, 'Hecklicht 135°')),
      'Topplicht weiß 225° nach vorn, Seitenlichter grün (Steuerbord) und rot (Backbord) je 112,5°, Hecklicht weiß 135° nach achtern. Rundumlichter (360°) zeigen, was das Fahrzeug tut. Schlepplicht gelb über dem Hecklicht.',
      wortlaut('Regel 21 (Auszug)', 'regel_21', 'a) "Topplicht" bedeutet ein weißes Licht über der Längsachse des Fahrzeugs, das unbehindert über einen Horizontbogen von 225 Grad scheint, und zwar von recht voraus bis 22,5 Grad achterlicher als querab nach jeder Seite.', 'b) "Seitenlichter" bedeutet ein grünes Licht an der Steuerbordseite und ein rotes Licht an der Backbordseite, die jeweils unbehindert über einen Horizontbogen von 112,5 Grad scheinen, und zwar nach der betreffenden Seite von recht voraus bis 22,5 Grad achterlicher als querab. …', 'c) "Hecklicht" bedeutet ein weißes Licht, das so nahe wie möglich am Heck angebracht ist und das unbehindert über einen Horizontbogen von 135 Grad scheint, und zwar von recht achteraus 67,5 Grad nach jeder Seite.')),
    abschnitt('kvr-tabelle', 'Fahrzeuge: Lichter, Signalkörper, Schall', null,
      el('table', { class: 'lights' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Fahrzeug'), el('th', {}, 'Nachts (Lichter)'), el('th', {}, 'Am Tag (Signalkörper)'), el('th', {}, 'Nebel (Schall)'))),
        el('tbody', {}, ...rows)),
      wortlaut('Regel 35 (Auszug)', 'regel_35', 'a) Ein Maschinenfahrzeug, das Fahrt durchs Wasser macht, muß mindestens alle 2 Minuten einen langen Ton geben.', 'b) Ein Maschinenfahrzeug in Fahrt, das seine Maschine gestoppt hat und keine Fahrt durchs Wasser macht, muß mindestens alle 2 Minuten zwei aufeinanderfolgende lange Töne mit einem Zwischenraum von etwa 2 Sekunden geben.', 'c) Ein manövrierunfähiges Fahrzeug, ein manövrierbehindertes Fahrzeug, ein tiefgangbehindertes Fahrzeug, ein Segelfahrzeug, ein fischendes Fahrzeug und ein Fahrzeug, das ein anderes Fahrzeug schleppt oder schiebt, muß an Stelle der unter Buchstabe a oder b vorgeschriebenen Signale mindestens alle 2 Minuten drei aufeinanderfolgende Töne – lang, kurz, kurz – geben.', 'g) Ein Fahrzeug vor Anker muß mindestens jede Minute etwa 5 Sekunden lang die Glocke rasch läuten. …', 'h) Ein Fahrzeug auf Grund muß das Glockensignal … geben, sowie zusätzlich unmittelbar vor und nach dem raschen Glockenläuten drei scharf voneinander getrennte Glockenschläge. …')),
    abschnitt('kvr-flaggen', 'Flaggensignale (Internationales Signalbuch)', null,
      'Einflaggensignale, die man auf See und im Hafen sieht – Bedeutung gekürzt nach dem Internationalen Signalbuch. Lotsenschiffe führen zusätzlich die Lichter bzw. Flagge nach Regel 29 KVR.',
      el('div', { class: 'kvr-not-tafel' }, ...FLAGGEN.map((f) => el('figure', { class: 'kvr-fig' }, flaggenBild(f.id), el('figcaption', {}, el('b', {}, `${f.id}: `), f.bedeutung))))),
    abschnitt('kvr-ssso', 'Seeschifffahrtsstraßen-Ordnung: Fahrwasser', null,
      'Auf den deutschen Seeschifffahrtsstraßen gilt neben den KVR die Seeschifffahrtsstraßen-Ordnung (SeeSchStrO). Im Fahrwasser geht sie den Ausweichregeln teilweise vor.',
      el('ul', {},
        el('li', {}, '§ 22: im Fahrwasser rechts fahren (Regel 9 a KVR); außerhalb so fahren, dass klar erkennbar ist, dass man das Fahrwasser nicht benutzt.'),
        el('li', {}, '§ 23: grundsätzlich links überholen. § 24: Begegnen – nach Steuerbord ausweichen.'),
        el('li', {}, '§ 25: Wer dem Fahrwasser folgt, hat Vorfahrt vor Fahrzeugen, die einlaufen, queren, drehen oder vom Anker- bzw. Liegeplatz ablegen. Segler, die nicht deutlich dem Fahrwasser folgen, weichen untereinander nach KVR aus, ohne Vorfahrtberechtigte zu behindern. An Engstellen im Tidegewässer hat Vorfahrt, wer mit dem Strom fährt.'),
        el('li', {}, '§ 26: sichere Geschwindigkeit; vor Badestellen außerhalb des Fahrwassers innerhalb 500 m höchstens 8 km/h.'),
        el('li', {}, '§ 32: Ankern im Fahrwasser verboten (außer auf Reeden).')),
      wortlaut('§ 25 SeeSchStrO (Auszug)', 'https://www.gesetze-im-internet.de/seeschstro_1971/__25.html', '(2) Im Fahrwasser haben dem Fahrwasserverlauf folgende Fahrzeuge unabhängig davon, ob sie nur innerhalb des Fahrwassers sicher fahren können, Vorfahrt gegenüber Fahrzeugen, die 1. in das Fahrwasser einlaufen, 2. das Fahrwasser queren, 3. im Fahrwasser drehen, 4. ihre Anker- oder Liegeplätze verlassen.', '(3) Sofern Segelfahrzeuge nicht deutlich der Richtung eines Fahrwassers folgen, haben sie sich untereinander nach den Kollisionsverhütungsregeln zu verhalten, wenn sie dadurch vorfahrtberechtigte Fahrzeuge nicht gefährden oder behindern.', '(6) Ein Fahrzeug, das die Vorfahrt zu gewähren hat, muß rechtzeitig durch sein Fahrverhalten erkennen lassen, daß es warten wird. Es darf nur weiterfahren, wenn es übersehen kann, daß die Schiffahrt nicht beeinträchtigt wird.')),
    abschnitt('kvr-not', 'Notzeichen (Anlage IV)', null,
      'Jedes dieser Signale – allein oder zusammen – bedeutet: Not, Hilfe nötig. Sie dürfen nur dann gegeben werden; Signale, die mit ihnen verwechselt werden können, sind verboten.',
      notzeichenTafel(),
      el('p', { class: 'kvr-quelle' }, 'Zeichnungen: eigene Darstellung nach Anlage IV der KVR; Vorlage für die Auswahl war die gemeinfreie Bildtafel „Distress Signals“ der US Navy (Wikimedia Commons). Signalflaggen N und C nach dem Internationalen Signalbuch.'),
      wortlaut('Anlage IV Nr. 1 (Auszug)', 'anlage_iv', 'Die folgenden Signale, die zusammen oder einzeln verwendet oder gezeigt werden, bedeuten Not und die Notwendigkeit der Hilfe: a) Kanonenschüsse oder andere Knallsignale in Zwischenräumen von ungefähr einer Minute; b) anhaltendes Ertönen eines Nebelsignalgeräts; c) Raketen oder Leuchtkugeln mit roten Sternen einzeln in kurzen Zwischenräumen; d) das durch eine beliebige Signalart gegebene Morsesignal ...---... (SOS); e) das Sprechfunksignal aus dem gesprochenen Wort "Mayday"; f) das Notzeichen NC des Internationalen Signalbuchs; g) ein Signal aus einer viereckigen Flagge, darüber oder darunter ein Ball oder etwas, das einem Ball ähnlich sieht; h) Flammensignale auf dem Fahrzeug …; i) eine rote Fallschirm-Leuchtrakete oder eine rote Handfackel; j) ein Rauchsignal mit orangefarbenem Rauch; k) langsames und wiederholtes Heben und Senken der nach beiden Seiten ausgestreckten Arme; l) ein Notalarm über das Digitale Selektivrufsystem (DSC) … UKW-Kanal 70 …; … n) von einer Seenotfunkboje ausgestrahlte Funksignale …')),
  );
}
