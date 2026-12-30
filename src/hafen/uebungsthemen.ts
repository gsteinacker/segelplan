// Was man üben kann, nach Manövern geordnet (Wunsch des Eigners, 2026-12-30): Eine Auswahl für beides, das Manöver im gewählten Hafen
// (TaskId) und die Übungen Schritt für Schritt mit Enno (HARBOR_LESSONS). Die Reihenfolge ist auch die, in der er weitere vorschlägt.
import type { TaskId } from './harbor';
import { LEINEN_BILD, skizze, uebungsskizze } from './aufgabenskizzen';
import { an } from '../ui/schalter';

export interface Thema {
  id: string; name: string; bild: string;
  /** dasselbe Manöver im echten Hafen, soweit es dort Platz gibt */
  aufgaben: TaskId[];
  /** Kennung der Übung und kurzer Name für die Kachel; der volle steht in lessons.ts */
  uebungen: [string, string][];
}
export const THEMEN: Thema[] = [
  { id: 'erste', name: 'Erste Schritte', bild: uebungsskizze('teller'), aufgaben: [], uebungen: [['radeffekt', 'Radeffekt'], ['aufstoppen', 'Aufstoppen'], ['teller', 'Auf engem Raum wenden']] },
  { id: 'ablegen', name: 'Ablegen', bild: skizze('ablegen'), aufgaben: ['ablegen'], uebungen: [['slip-ablegen', 'Erst Leinen, dann Gang'], ['vorspring', 'Mit der Vorspring'], ['achterspring', 'Mit der Achterspring'], ['eindampfen-fehler', 'So nicht!'], ['box-raus', 'Aus der Box'], ['muring-ab', 'Von der Muring']] },
  { id: 'laengsseits', name: 'Längsseits', bild: skizze('laengsseits'), aufgaben: ['laengsseits', 'quer'], uebungen: [['klarmachen', 'Fender und Leinen'], ['ablandig', 'Wind vom Kai'], ['mittelklampe', 'Mittelleine zuerst'], ['manoeverplan', 'Manöverplan'], ['leinen-reihenfolge', 'Strom von vorn']] },
  { id: 'box', name: 'In die Box', bild: skizze('box'), aufgaben: ['box'], uebungen: [['liegeplatz', 'Liegeplatz wählen'], ['box-seitenwind', 'Mit Seitenwind'], ['box-rueckwaerts', 'Rückwärts hinein'], ['box-ausleger', 'Schmaler Ausleger'], ['muring', 'An die Muring']] },
  { id: 'boje', name: 'Boje und Anker', bild: skizze('boje'), aufgaben: ['boje', 'ankern', 'ankerauf'], uebungen: [['boje', 'An die Boje'], ['boje-segel', 'Boje unter Segeln'], ['ankern', 'Ankern']] },
  { id: 'paeckchen', name: 'Päckchen', bild: skizze('paeckchen'), aufgaben: ['paeckchen', 'traube'], uebungen: [['paeckchen', 'Ins Päckchen']] },
  { id: 'leinen', name: 'Leinen', bild: LEINEN_BILD, aufgaben: [], uebungen: [['kraeftedreieck', 'Kräftedreieck'], ['verholen', 'Verholen'], ['wenden-dalben', 'Wenden am Dalben']] },
  { id: 'segeln', name: 'Segeln', bild: uebungsskizze('wende'), aufgaben: [], uebungen: [['kurse', 'Kurse zum Wind'], ['wende', 'Wende'], ['halse', 'Halse'], ['aufschiesser', 'Aufschießer']] },
  { id: 'mob', name: 'Mensch über Bord', bild: uebungsskizze('mob-quickstop'), aufgaben: ['mob'], uebungen: [['mob-motor', 'Unter Motor'], ['mob-williamson', 'Williamson-Turn'], ['mob-q-wende', 'Q-Wende'], ['mob-rya', 'RYA'], ['mob-quickstop', 'Quick-Stop'], ['mob-halbwind', 'Halbwind'], ['mob-hamburger', 'Hamburger Manöver'], ['mob-muenchner', 'Münchner Manöver']] },
  { id: 'lagen', name: 'Besondere Lagen', bild: uebungsskizze('schleuse'), aufgaben: [],
    // Schleusen mit kräftigem Strom erst, wenn der Schalter an ist; darum bei jedem Lesen gefragt
    get uebungen(): [string, string][] {
      return [['schleuse', 'Schleuse'], ...(an('schleuse-strom') ? [['schleuse-auf-strom', 'Aufwärts, viel Hub'], ['schleuse-ab-strom', 'Abwärts'], ['schleuse-ab-wenig', 'Abwärts, wenig Hub']] as [string, string][] : []),
        ['gegenverkehr', 'Gegenverkehr'], ['einfahrt-seegang', 'Einfahrt bei Seegang'], ['einlaufen-nacht', 'Einlaufen bei Nacht']];
    } },
];
export const themaVon = (uebung: string) => THEMEN.find((t) => t.uebungen.some(([id]) => id === uebung)) ?? null;
/** alle Übungen in der Reihenfolge der Auswahl */
export const reihenfolge = () => THEMEN.flatMap((t) => t.uebungen.map(([id]) => id));

/** „Hier in Marstal …“ und „Jetzt in Marstal …“ */
const VERB: Record<TaskId, string> = { frei: 'frei fahren', ablegen: 'ablegen', laengsseits: 'längsseits anlegen', box: 'in die Box fahren', boje: 'an die Boje gehen', paeckchen: 'ins Päckchen gehen', quer: 'vor die Dalben legen', traube: 'an die Traube gehen', ankern: 'ankern', ankerauf: 'ankerauf gehen', mob: 'Mensch über Bord üben' };
export const verb = (t: TaskId, titel: string) => (/Muring/.test(titel) ? 'an die Muring legen' : VERB[t]);
