// KVR im Bücherschapp: Lichter, Signalkörper und Schallsignale aller Fahrzeuge des Katalogs, dazu die Ausweichregeln
// in Kurzform. Zum Nachschlagen – die Aufgaben fragen dasselbe ab.

import { el } from '../../ui/controls';
import { FAHRZEUGE, koerperText, lichterText } from './fahrzeuge';
import { spiele } from './schall';

export function kvrBook(): HTMLElement {
  const rows = FAHRZEUGE.map((f) => {
    const play = el('button', { type: 'button', class: 'chip kvr-play', title: 'Schallsignal abspielen' }, '🔊');
    play.addEventListener('click', () => spiele(f.schall.folge));
    return el('tr', {}, el('td', { class: 'name' }, el('b', {}, f.name), el('div', { class: 'pos' }, f.regel)),
      el('td', {}, lichterText(f)), el('td', {}, koerperText(f)), el('td', {}, f.schall.folge.replace(/G+/g, (g) => g.length > 3 ? 'Läuten ' : '•'.repeat(g.length) + ' '), ' ', play));
  });
  const li = (t: string) => el('li', {}, t);
  return el('div', { class: 'book kvr-book' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, 'KVR – Lichter, Signalkörper, Schallsignale'),
      el('div', { class: 'book-sub' }, 'Kollisionsverhütungsregeln (COLREGs) · Auszug zum Üben')),
    el('div', { class: 'book-note' }, 'Vereinfachter Auszug für die Aufgaben am Kartentisch – maßgeblich sind KVR und Seeschifffahrtsstraßen-Ordnung im Wortlaut. Schallsignale zum Üben verkürzt (lang 2 s).'),
    el('table', { class: 'lights' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Fahrzeug'), el('th', {}, 'Nachts (Lichter)'), el('th', {}, 'Am Tag (Signalkörper)'), el('th', {}, 'Nebel (Schall)'))),
      el('tbody', {}, ...rows)),
    el('h4', { class: 'sb-h' }, 'Sektoren'),
    el('ul', { class: 'sb-rules' },
      li('Topplicht weiß, 225° nach vorn (bis 22,5° achterlicher als querab).'),
      li('Seitenlichter: grün an Steuerbord, rot an Backbord, je 112,5° – genau von vorn sieht man beide.'),
      li('Hecklicht weiß, 135° nach achtern. Rundumlichter 360°.')),
    el('h4', { class: 'sb-h' }, 'Wer weicht aus? (Regeln 12–18)'),
    el('ul', { class: 'sb-rules' },
      li('Regel 13 – Überholen: Wer überholt, weicht aus – immer, egal welches Fahrzeug.'),
      li('Regel 14 – Entgegenkommen: zwei Maschinenfahrzeuge auf Gegenkurs weichen beide nach Steuerbord aus.'),
      li('Regel 15 – Kreuzen: zwischen Maschinenfahrzeugen weicht aus, wer das andere an Steuerbord hat.'),
      li('Regel 12 – Segler untereinander: Wind von Backbord weicht dem mit Wind von Steuerbord; bei gleichem Bug weicht der Luvwärtige.'),
      li('Regel 18 – Rangfolge: Maschinenfahrzeug weicht Segler, Segler weicht Fischer, alle weichen dem manövrierbehinderten und manövrierunfähigen Fahrzeug; Tiefgangbehinderte nicht behindern.'),
      li('Regel 17 – Kurshalter: Kurs und Geschwindigkeit beibehalten; handeln, wenn der Ausweichpflichtige nicht reagiert.'),
      li('Regel 7 – Kollisionsgefahr: Steht die Peilung und nimmt der Abstand ab, besteht Gefahr.')),
  );
}
