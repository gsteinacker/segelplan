// Auswahl „Üben“ über der Startleiste: alle Aufgaben und Lektionen nach Themen, je Eintrag zwei Zeilen.
// Aufgaben (Wind und Hafen frei) stehen als erster Eintrag ihres Themas, darunter die Lektionen (alles vorgegeben).
import { el } from '../ui/controls';
import type { BoatPreset } from '../model/types';
import { an } from '../ui/schalter';
import { gehtNicht, HARBOR_LESSONS, LESSON_TAGS, type LessonTag } from './lessons';
import type { TaskId } from './harbor';

export const AUFGABEN: { id: TaskId; name: string; tag: LessonTag }[] = [
  { id: 'ablegen', name: 'Ablegen vom Kai', tag: 'Ablegen' },
  { id: 'laengsseits', name: 'Längsseits an den Kai', tag: 'Anlegen' },
  { id: 'box', name: 'In die Box', tag: 'Anlegen' },
  { id: 'boje', name: 'An die Mooringboje', tag: 'Anlegen' },
  { id: 'paeckchen', name: 'Ins Päckchen', tag: 'Anlegen' },
  { id: 'quer', name: 'Quer vor die Dalben', tag: 'Besondere Lagen' },
  { id: 'traube', name: 'An die Traube am Stegkopf', tag: 'Besondere Lagen' },
  { id: 'ankern', name: 'Ankern in der Bucht', tag: 'Besondere Lagen' },
];
export const AUFGABE_KURZ = 'Freie Aufgabe, Wind und Hafen wählst du';

export interface UebungStand {
  /** Aufgaben, die es im gewählten Hafen gibt, und sein Name */
  verfuegbar: TaskId[]; hafen: string;
  /** Lektionen spielen nur im Übungshafen */
  uebungshafen: boolean;
  /** gewählter Hafen: Lektionen mit eigenem Hafen gehen auch dort */
  hafenId: string;
  /** echter Hafen; alle Plätze belegt */
  echt: boolean; knallvoll: boolean;
  boot: BoatPreset;
  geschafft: Set<string>;
  /** Auswahl: Aufgabe oder Lektion */
  aufgabe: TaskId | null; lektion: string | null;
}

export function uebungsKasten(o: { waehle: (w: { aufgabe: TaskId } | { lektion: string }) => void; zumUebungshafen: () => void; zu: () => void }) {
  const liste = el('div', { class: 'ue-liste' });
  const hinweis = el('p', { class: 'ue-hin' });
  const zu = el('button', { type: 'button', class: 'ghost ue-zu', 'aria-label': 'Auswahl schließen' }, '✕');
  zu.addEventListener('click', () => o.zu());
  const root = el('div', { class: 'panel', id: 'uebungen', role: 'dialog', 'aria-label': 'Übung wählen' },
    el('div', { class: 'ue-kopf' }, el('b', {}, 'Was willst du üben?'), zu), hinweis, liste);
  root.hidden = true;

  const eintrag = (titel: string, kurz: string, p: { an: boolean; fertig?: boolean; frei?: boolean; gesperrt?: string }, los: () => void) => {
    const b = el('button', { type: 'button', class: `ue${p.frei ? ' frei' : ''}${p.an ? ' an' : ''}`, 'aria-pressed': String(p.an) },
      el('span', { class: 'ue-titel' }, titel, ...(p.fertig ? [el('span', { class: 'ue-ok', 'aria-label': 'geschafft' }, ' ✓')] : [])),
      el('span', { class: 'ue-kurz' }, p.gesperrt ?? kurz)) as HTMLButtonElement;
    b.disabled = !!p.gesperrt;
    b.addEventListener('click', los);
    return b;
  };

  function zeichne(s: UebungStand, schmal: boolean) {
    hinweis.hidden = s.uebungshafen;
    if (!s.uebungshafen) {
      const wechsel = el('button', { type: 'button', class: 'ghost' }, 'Zum Übungshafen');
      wechsel.addEventListener('click', () => o.zumUebungshafen());
      hinweis.replaceChildren(`In ${s.hafen} gibt es nur die freien Aufgaben. Die Lektionen spielen im Übungshafen. `, wechsel);
    }
    liste.replaceChildren(...LESSON_TAGS.map((tag) => {
      const lektionen = HARBOR_LESSONS.filter((l) => l.tag === tag && (l.setup.hafen !== 'schwimmsteg' || an('schwimmsteg'))), aufgaben = AUFGABEN.filter((a) => a.tag === tag);
      const fertig = lektionen.filter((l) => s.geschafft.has(l.id)).length;
      const gewaehlt = lektionen.some((l) => l.id === s.lektion) || aufgaben.some((a) => a.id === s.aufgabe);
      // Smartphone: nur das Thema der Auswahl offen, sonst muss man an allem vorbeiwischen
      const gruppe = el('details', { class: 'ue-gruppe' },
        el('summary', {}, el('span', {}, tag), el('span', { class: 'ue-zahl' }, `${fertig} von ${lektionen.length}`)),
        ...aufgaben.map((a) => eintrag(a.name, AUFGABE_KURZ, { an: s.aufgabe === a.id, frei: true, gesperrt: s.verfuegbar.includes(a.id) ? undefined : (a.id === 'quer' || a.id === 'traube') && !s.knallvoll ? 'Nur in echten Häfen, wenn sie voll sind' : s.echt && s.knallvoll && ['box', 'laengsseits', 'ablegen'].includes(a.id) ? 'Alles belegt, der Hafen ist voll' : `Gibt es in ${s.hafen} nicht` }, () => o.waehle({ aufgabe: a.id }))),
        ...lektionen.map((l) => eintrag(l.title, l.kurz, { an: s.lektion === l.id, fertig: s.geschafft.has(l.id), gesperrt: !s.uebungshafen && !(l.setup.hafen === 'schleuse-auf' && s.hafenId === 'schleuse') ? 'Nur im Übungshafen' : gehtNicht(l, s.boot) ?? undefined }, () => o.waehle({ lektion: l.id }))));
      (gruppe as HTMLDetailsElement).open = !schmal || gewaehlt;
      return gruppe;
    }));
  }
  return { root, zeichne, fokus: () => (liste.querySelector<HTMLElement>('.ue.an') ?? zu).focus({ preventScroll: false }) };
}
