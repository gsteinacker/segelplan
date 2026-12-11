// KVR im Bücherschapp: die Regeln mit Skizzen erklärt, dazu Lichter, Signalkörper und Schallsignale aller Fahrzeuge
// des Katalogs und die Notzeichen. Aufgaben verlinken auf die Abschnitte (Anker id="kvr-…").

import { el } from '../../ui/controls';
import { s } from '../chart';
import { FAHRZEUGE, koerperText, lichterText } from './fahrzeuge';
import { spiele } from './schall';

const SEE = '#dcebf3', INK = '#1b1b1b', ROT = '#d0302a', GRUEN = '#1f9a45', BLAU = '#1d4f86', GELB = '#e0a800';
const svg = (h: number, ...kids: SVGElement[]) => { const v = s('svg', { viewBox: `0 0 220 ${h}`, class: 'as-skizze' }); v.append(s('rect', { x: 0, y: 0, width: 220, height: h, fill: SEE }), ...kids); return v; };
const txt = (x: number, y: number, t: string, col = INK, anchor = 'middle', size = 8) => s('text', { x, y, 'font-size': size, fill: col, 'text-anchor': anchor, 'font-family': 'Inter, system-ui, sans-serif' }, t);
/** Boot von oben: Bug zeigt in Richtung rot (Grad), Segel optional zur Seite (−1 Bb, 1 Stb) */
function boot(x: number, y: number, rot: number, col = '#fff', segel = 0) {
  const g = s('g', { transform: `translate(${x} ${y}) rotate(${rot})` });
  g.append(s('path', { d: 'M0 -14C6 -6 6 8 4 12H-4C-6 8 -6 -6 0 -14Z', fill: col, stroke: INK, 'stroke-width': 1 }));
  if (segel) g.append(s('path', { d: `M0 -4L${segel * 9} 9`, stroke: INK, 'stroke-width': 2 }));
  return g;
}
const pfeil = (x1: number, y1: number, x2: number, y2: number, col = BLAU) => {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 5;
  return s('path', { d: `M${x1} ${y1}L${x2} ${y2}M${x2} ${y2}L${x2 - h * Math.cos(a - 0.4)} ${y2 - h * Math.sin(a - 0.4)}M${x2} ${y2}L${x2 - h * Math.cos(a + 0.4)} ${y2 - h * Math.sin(a + 0.4)}`, stroke: col, 'stroke-width': 1.5, fill: 'none' });
};
const wind = (x: number, y: number, rot: number) => { const g = s('g', { transform: `translate(${x} ${y}) rotate(${rot})` }); g.append(pfeil(0, -16, 0, 10, '#555'), txt(0, -20, 'Wind', '#555')); return g; };
const sektor = (cx: number, cy: number, r: number, a0: number, a1: number, col: string) => {
  const p = (a: number) => [cx + Math.sin((a * Math.PI) / 180) * r, cy - Math.cos((a * Math.PI) / 180) * r];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return s('path', { d: `M${cx} ${cy}L${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}Z`, fill: col, 'fill-opacity': 0.35, stroke: col });
};

function abschnitt(id: string, titel: string, bild: SVGSVGElement | null, ...saetze: (string | HTMLElement)[]): HTMLElement {
  return el('section', { class: 'as-abschnitt', id }, el('h4', { class: 'sb-h' }, titel), ...(bild ? [bild] : []), ...saetze.map((x) => typeof x === 'string' ? el('p', {}, x) : x));
}

export function kvrBook(): HTMLElement {
  const rows = FAHRZEUGE.map((f) => {
    const play = el('button', { type: 'button', class: 'chip kvr-play', title: 'Schallsignal abspielen' }, '🔊');
    play.addEventListener('click', () => spiele(f.schall.folge));
    return el('tr', {}, el('td', { class: 'name' }, el('b', {}, f.name), el('div', { class: 'pos' }, f.regel)),
      el('td', {}, lichterText(f)), el('td', {}, koerperText(f)), el('td', {}, f.schall.folge.replace(/G+/g, (g) => (g.length > 3 ? 'Läuten ' : '•'.repeat(g.length) + ' ')), ' ', play));
  });
  const li = (t: string) => el('li', {}, t);
  return el('div', { class: 'book kvr-book as-book' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, 'KVR – Kollisionsverhütungsregeln'),
      el('div', { class: 'book-sub' }, 'Regeln mit Skizzen · Lichter, Signalkörper, Schallsignale · Notzeichen')),
    el('div', { class: 'book-note' }, 'Auszug zum Üben. Maßgeblich sind KVR (COLREGs) und Seeschifffahrtsstraßen-Ordnung im Wortlaut. Schallsignale verkürzt (lang 2 s).'),
    el('nav', { class: 'kvr-inhalt' }, ...[['kvr-aufbau', 'Aufbau'], ['kvr-r2', 'Verantwortlichkeit'], ['kvr-r3', 'Begriffe'], ['kvr-r5', 'Ausguck, Fahrt, Manöver'], ['kvr-r7', 'Kollisionsgefahr'], ['kvr-r9', 'Enges Fahrwasser'], ['kvr-r10', 'VTG'], ['kvr-r12', 'Segler'], ['kvr-r13', 'Überholen'], ['kvr-r14', 'Entgegenkommen'], ['kvr-r15', 'Kreuzen'], ['kvr-r16', 'Ausweichen/Kurshalten'], ['kvr-r18', 'Rangfolge'], ['kvr-r19', 'Nebel'], ['kvr-r34', 'Manöversignale'], ['kvr-lichter', 'Lichter'], ['kvr-tabelle', 'Fahrzeuge'], ['kvr-not', 'Notzeichen']].map(([a, t]) => el('a', { href: `#${a}` }, t))),
    abschnitt('kvr-aufbau', 'Aufbau der KVR', null,
      el('ul', { class: 'sb-rules' },
        li('Teil A (Regeln 1–3): Anwendung, Verantwortlichkeit, Begriffe.'),
        li('Teil B (Regeln 4–19): Ausweich- und Fahrregeln – bei jeder Sicht (4–10), bei Sicht (11–18), bei verminderter Sicht (19).'),
        li('Teil C (Regeln 20–31): Lichter und Signalkörper.'),
        li('Teil D (Regeln 32–37): Schall- und Lichtsignale, Notzeichen.'),
        li('Teil E (Regel 38): Befreiungen; Anhänge I–IV: technische Anforderungen, Zusatzsignale für Fischer, Notzeichen.')),
      'Für Sportbootfahrer zählen vor allem 2, 3, 5–10, 12–19, die Lichter und Signalkörper, 32–35 und die Notzeichen. Regeln 1, 4, 11 und 38 sowie die technischen Anhänge regeln nur, wann was gilt – sie kommen in den Prüfungen selten vor.'),
    abschnitt('kvr-r2', 'Regel 2 · Verantwortlichkeit', null,
      'Keine Regel entbindet von den Folgen, wenn man versäumt, was seemännische Praxis (gute Seemannschaft) oder die besonderen Umstände verlangen – notfalls muss man auch von den Regeln abweichen, um eine unmittelbare Gefahr abzuwenden. Ein Segler, der „Vorfahrt“ hätte, quert trotzdem nicht vor einem Frachter, der im engen Fahrwasser weder ausweichen noch rechtzeitig stoppen kann.'),
    abschnitt('kvr-r3', 'Regel 3 · Begriffe (Auswahl)', null,
      el('ul', { class: 'sb-rules' },
        li('Maschinenfahrzeug: jedes Fahrzeug mit Maschinenantrieb – auch eine Segelyacht unter Motor.'),
        li('Segelfahrzeug: unter Segel, Maschine nicht in Gebrauch.'),
        li('In Fahrt: nicht vor Anker, nicht festgemacht, nicht auf Grund – auch ohne Fahrt durchs Wasser.'),
        li('Manövrierunfähig: kann wegen außergewöhnlicher Umstände nicht ausweichen (z. B. Ruderschaden). Manövrierbehindert: kann wegen seiner Arbeit nicht ausweichen (z. B. Baggern, Kabellegen).'),
        li('Tiefgangbehindert: Maschinenfahrzeug, das wegen seines Tiefgangs im Verhältnis zur Wassertiefe kaum vom Kurs abweichen kann.'))),
    abschnitt('kvr-r5', 'Regeln 5, 6, 8 · Ausguck, sichere Geschwindigkeit, Manöver', null,
      el('ul', { class: 'sb-rules' },
        li('Regel 5: jederzeit gehörigen Ausguck halten – durch Sehen, Hören und alle verfügbaren Mittel (auch Radar).'),
        li('Regel 6: sichere Geschwindigkeit – so, dass man wirksam ausweichen und auf angemessene Entfernung stoppen kann (Sicht, Verkehr, Manövrierfähigkeit, Wind, Seegang, Strom, Wassertiefe).'),
        li('Regel 8: Manöver rechtzeitig, deutlich und so groß, dass der andere sie erkennt – eine Folge kleiner Kursänderungen vermeiden. Fahrt verringern oder stoppen ist auch ein Manöver.'))),
    abschnitt('kvr-r7', 'Regel 7 · Kollisionsgefahr', svg(110, boot(50, 90, 45), boot(170, 30, 225, '#ddd'), s('path', { d: 'M50 90L170 30', stroke: ROT, 'stroke-dasharray': '4 3' }), txt(110, 54, 'Peilung steht', ROT), txt(110, 104, 'Abstand nimmt ab → Gefahr')),
      'Ein Fahrzeug mehrmals im Abstand von Minuten peilen. Steht die Peilung und nimmt der Abstand ab, besteht Kollisionsgefahr. Bei großen Schiffen und auf kurze Entfernung auch dann, wenn die Peilung sich etwas ändert. Im Zweifel: Gefahr annehmen.'),
    abschnitt('kvr-r9', 'Regel 9 · Enges Fahrwasser', svg(120, s('rect', { x: 80, y: 0, width: 60, height: 120, fill: '#b9d6e8' }), boot(110, 70, 0, '#aaa'), txt(110, 100, 'Frachter'), boot(40, 50, 90, '#fff', -1), pfeil(55, 50, 75, 50, ROT), txt(40, 30, 'Segler wartet', ROT)),
      'Fahrzeuge unter 20 m und Segler dürfen die Durchfahrt eines Fahrzeugs, das nur im Fahrwasser sicher fahren kann, nicht behindern. Fahrwasser nicht queren, wenn das ein solches Fahrzeug behindert. Auf deutschen Seeschifffahrtsstraßen hat die Schifffahrt im Fahrwasser ausdrücklich Vorfahrt (SeeSchStrO § 25).'),
    abschnitt('kvr-r10', 'Regel 10 · Verkehrstrennungsgebiet', svg(110, s('rect', { x: 0, y: 20, width: 220, height: 28, fill: '#cfe2ee' }), s('rect', { x: 0, y: 48, width: 220, height: 12, fill: '#e9c3dc' }), s('rect', { x: 0, y: 60, width: 220, height: 28, fill: '#cfe2ee' }), pfeil(40, 34, 90, 34), pfeil(180, 74, 130, 74), boot(150, 100, 0), pfeil(150, 86, 150, 12, ROT), txt(180, 104, 'rechtwinklig queren', ROT)),
      'Einbahnwege in Verkehrsrichtung benutzen; Sportboote nehmen meist die Küstenverkehrszone. Queren: mit dem Steuerkurs möglichst rechtwinklig zur Verkehrsrichtung. Die Trennzone nicht befahren.'),
    abschnitt('kvr-r12', 'Regel 12 · Segler untereinander', svg(130, wind(110, 22, 180), boot(60, 85, 300, '#fff', 1), txt(60, 115, 'Wind von Bb → weicht'), boot(160, 85, 60, '#fff', -1), txt(160, 115, 'Wind von Stb')),
      el('ol', { class: 'sb-rules' },
        li('Verschiedene Seiten: Wer den Wind von Backbord hat, weicht dem aus, der ihn von Steuerbord hat (12 a i).'),
        li('Gleiche Seite: Der luvwärtige weicht dem leewärtigen aus – „Lee vor Luv“ (12 a ii). Luv ist die Seite, von der der Wind kommt.'),
        li('Wind von Backbord und man kann nicht erkennen, von welcher Seite der andere den Wind hat (Luvfahrzeug, z. B. vor dem Wind): ausweichen (12 a iii).'),
        li('Die Windseite ist die Seite gegenüber dem Großbaum (vor dem Wind: gegenüber dem größten Schratsegel).'))),
    abschnitt('kvr-r13', 'Regel 13 · Überholen', svg(120, boot(110, 50, 0, '#ddd'), sektor(110, 62, 50, 112.5, 247.5, BLAU), boot(130, 105, 0), txt(170, 108, 'Überholer weicht aus', BLAU)),
      'Überholer ist, wer von mehr als 22,5° achterlicher als querab aufkommt (nachts: sieht nur das Hecklicht). Er weicht aus – immer, egal ob Segler, Motor oder Fischer. Im Zweifel gilt man als Überholer.'),
    abschnitt('kvr-r14', 'Regel 14 · Entgegenkommen', svg(110, boot(110, 85, 0), boot(110, 25, 180, '#ddd'), pfeil(110, 70, 128, 50, ROT), pfeil(110, 40, 92, 60, ROT), txt(165, 60, 'beide nach Stb', ROT)),
      'Zwei Maschinenfahrzeuge auf (fast) entgegengesetztem Kurs: Beide ändern den Kurs nach Steuerbord und passieren Backbord an Backbord. Nachts sieht man beide Seitenlichter und die Topplichter in Linie.'),
    abschnitt('kvr-r15', 'Regel 15 · Kreuzende Kurse', svg(120, boot(70, 85, 0), boot(150, 45, 270, '#ddd'), txt(70, 112, 'hat das andere an Stb → weicht'), txt(160, 72, 'Kurshalter')),
      'Kreuzen sich die Kurse zweier Maschinenfahrzeuge, weicht aus, wer das andere an Steuerbord hat – möglichst hinter dessen Heck. Der andere hält Kurs und Geschwindigkeit (Regel 17).'),
    abschnitt('kvr-r16', 'Regeln 16 und 17 · Ausweichpflichtiger und Kurshalter', null,
      'Wer ausweichen muss, handelt früh und durchgreifend und hält gut klar (Regel 16). Der andere, der Kurshalter, behält Kurs und Geschwindigkeit bei (Regel 17); er darf selbst handeln, sobald klar ist, dass der Ausweichpflichtige nicht reagiert, und muss es, wenn ein Zusammenstoß anders nicht mehr zu vermeiden ist – dann möglichst nicht nach Backbord gegenüber einem Fahrzeug an Backbord.'),
    abschnitt('kvr-r18', 'Regel 18 · Rangfolge', null,
      el('ol', { class: 'sb-rules' },
        li('Manövrierunfähig (NUC) und manövrierbehindert (RAM) – allen ausweichen.'),
        li('Fischende Fahrzeuge (mit Fanggerät) – Segler und Maschinenfahrzeuge weichen aus.'),
        li('Segelfahrzeuge – Maschinenfahrzeuge weichen aus.'),
        li('Maschinenfahrzeuge.'),
        li('Tiefgangbehinderte dürfen nicht behindert werden (wer kann, gibt ihnen Raum).')),
      'Überholen (Regel 13) und enges Fahrwasser (Regel 9) gehen dieser Rangfolge vor.'),
    abschnitt('kvr-r19', 'Regel 19 · Verminderte Sicht', null,
      'Sichere Geschwindigkeit, so dass man in halber Sichtweite stoppen kann; Maschine bereithalten; Schallsignale geben (Regel 35) und hören; Radar nutzen; Ausguck verstärken. Hört man ein Signal scheinbar vorlicher als querab: Fahrt auf das Mindeste verringern, notfalls stoppen.'),
    abschnitt('kvr-r34', 'Regeln 32–34 · Manöver- und Warnsignale', null,
      el('ul', { class: 'sb-rules' },
        li('· ein kurzer Ton: ich ändere meinen Kurs nach Steuerbord'),
        li('· · zwei kurze: ich ändere meinen Kurs nach Backbord'),
        li('· · · drei kurze: meine Maschine geht rückwärts'),
        li('· · · · · mindestens fünf kurze: Zweifel – ich verstehe nicht, was Sie vorhaben (Warnsignal)'),
        li('Im engen Fahrwasser überholen: – – · (an Ihrer Stb-Seite) bzw. – – · · (an Ihrer Bb-Seite); Zustimmung – · – ·'),
        li('Vor einer unübersichtlichen Krümmung im Fahrwasser: ein langer Ton.')),
      'Kurz: etwa 1 s, lang: 4–6 s. Die Signale gelten zwischen Maschinenfahrzeugen, die einander sehen.'),
    abschnitt('kvr-lichter', 'Lichter und ihre Sektoren', svg(150, boot(110, 85, 0), sektor(110, 85, 60, -112.5, 112.5, '#e6e6e6'), sektor(110, 85, 52, 0, 112.5, GRUEN), sektor(110, 85, 52, -112.5, 0, ROT), sektor(110, 85, 44, 112.5, 247.5, '#f4f4f4'), txt(110, 16, 'Topplicht 225°'), txt(176, 80, 'grün 112,5°', GRUEN), txt(44, 80, 'rot 112,5°', ROT), txt(110, 146, 'Hecklicht 135°')),
      'Topplicht weiß 225° nach vorn, Seitenlichter grün (Steuerbord) und rot (Backbord) je 112,5°, Hecklicht weiß 135° nach achtern. Rundumlichter (360°) zeigen, was das Fahrzeug tut. Schlepplicht gelb über dem Hecklicht.'),
    abschnitt('kvr-tabelle', 'Fahrzeuge: Lichter, Signalkörper, Schall', null,
      el('table', { class: 'lights' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Fahrzeug'), el('th', {}, 'Nachts (Lichter)'), el('th', {}, 'Am Tag (Signalkörper)'), el('th', {}, 'Nebel (Schall)'))),
        el('tbody', {}, ...rows))),
    abschnitt('kvr-not', 'Notzeichen (Anhang IV)', svg(80, s('path', { d: 'M40 70L40 20', stroke: '#777' }), s('circle', { cx: 40, cy: 16, r: 6, fill: ROT }), txt(40, 78, 'rote Fackel'), s('rect', { x: 92, y: 30, width: 34, height: 26, fill: '#ff8a1e' }), txt(110, 78, 'orange Rauch'), s('path', { d: 'M180 60L170 30M180 60L190 30', stroke: INK, 'stroke-width': 3 }), txt(180, 78, 'Arme heben, senken'), s('circle', { cx: 210, cy: 14, r: 2, fill: GELB })),
      el('ul', { class: 'sb-rules' },
        li('rote Fallschirmleuchtrakete oder rote Handfackel; orangefarbener Rauch'),
        li('SOS (· · · – – – · · ·) mit Licht oder Schall; „Mayday“ über Funk; DSC-Alarm'),
        li('langsames Heben und Senken der seitlich ausgestreckten Arme'),
        li('Flaggensignal NC; ein Ball über oder unter einer viereckigen Flagge'),
        li('Dauerton mit einem Nebelsignalgerät; Knall- oder Leuchtsignale in kurzen Abständen'),
        li('Kein Notzeichen: ein einzelnes weißes Licht, gelbe Blitze (Sonderzeichen), ein grünes Licht.'))),
  );
}
