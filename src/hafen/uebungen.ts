// Freie Aufgaben (Wind und Hafen wählt man selbst), ihr Name und das Thema, zu dem sie gehören.
import type { LessonTag } from './lessons';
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
  { id: 'ankerauf', name: 'Anker auf', tag: 'Besondere Lagen' },
  { id: 'fels', name: 'Mit dem Bug an den Fels', tag: 'Besondere Lagen' },
  { id: 'mob', name: 'Mensch über Bord', tag: 'Mensch über Bord' },
];
