// Prüfungsbezug der Aufgaben: welche Scheine den Stoff einer Aufgabe prüfen. Zuordnung nach den Originalen
// (ELWIS-Kataloge und -Musteraufgaben, Durchführungsrichtlinien; RYA nach Wiedergaben des Syllabus) –
// Begründung und Quellen in docs/plaene/ausbildung-kartentisch.md, ADR 0014.

export type Schein = 'sbf' | 'sks' | 'sss' | 'rya-ds' | 'rya-cs';

export const SCHEINE: { id: Schein; kurz: string; name: string }[] = [
  { id: 'sbf', kurz: 'SBF', name: 'Sportbootführerschein See' },
  { id: 'sks', kurz: 'SKS', name: 'Sportküstenschifferschein' },
  { id: 'sss', kurz: 'SSS', name: 'Sportseeschifferschein' },
  { id: 'rya-ds', kurz: 'RYA DS', name: 'RYA Day Skipper' },
  { id: 'rya-cs', kurz: 'RYA CS/YM', name: 'RYA Coastal Skipper / Yachtmaster Offshore' },
];

const ALLE: Schein[] = ['sbf', 'sks', 'sss', 'rya-ds', 'rya-cs'];
const OHNE_SBF: Schein[] = ['sks', 'sss', 'rya-ds', 'rya-cs'];

/** Aufgabe → Scheine. Jede Aufgabe braucht einen Eintrag (der Browser-Test prüft das). */
export const SCHEINE_JE_AUFGABE: Record<string, Schein[]> = {
  // Kursbeschickung: SBF ohne Wind und Strom
  kurs: ALLE, mw: ALLE, abl: ALLE, kompass: ALLE, karte: ALLE,
  wind: OHNE_SBF, alles: OHNE_SBF,
  // Strom: im SBF ausdrücklich nicht („kein Versatz durch Strom und Wind“)
  strom: OHNE_SBF, vorhalten: OHNE_SBF, stromweg: OHNE_SBF, stromalles: OHNE_SBF,
  peilung: ALLE, kreuz: ALLE, dreier: OHNE_SBF,
  koppeln: ALLE, gegisst: OHNE_SBF, stromermitteln: OHNE_SBF,
  versegelung: ['sks', 'sss', 'rya-cs'],
  deckpeilung: OHNE_SBF,
  flach: ['sks', 'rya-ds'],
  // Gezeiten: im SKS HW/NW und Strom, aber keine Höhe der Gezeit (Richtlinie SKS 1.6.1)
  'gz-zeit': OHNE_SBF,
  'gz-hoehe': ['sss', 'rya-ds', 'rya-cs'],
  'gz-barre': ['sss', 'rya-ds', 'rya-cs'],
  'gz-strom': OHNE_SBF,
};

export function scheineVon(id: string): Schein[] { return SCHEINE_JE_AUFGABE[id] ?? []; }
