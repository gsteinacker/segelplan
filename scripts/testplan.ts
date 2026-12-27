// Welche Tests braucht eine Änderung? Aus den geänderten Dateien die Testgruppen ableiten (ADR 0022).
// Genutzt von `npm run pruefen`, dem Git-Hook vor dem Push und `npm run ausliefern`.
// Im Zweifel lieber zu viel: unbekannte Pfade lösen alles aus.

/** Teile von `npm test` (Node) – Name wie in scripts/test.ts, Fahrkern je Revier */
export type NodeTeil = 'physik' | 'hafen' | 'belegung' | 'leinen' | 'aufgaben' | 'fahrt';

/** Browser-Tests aus scripts/test-e2e.ts, nach Seite gruppiert */
export const E2E = {
  karte: ['toern', 'demo', 'demoReviere', 'demoNavigation', 'willkommen', 'trainer', 'aufgaben', 'rauten', 'scheine', 'buecher', 'planpruefung', 'szenarien', 'zurueck', 'radar', 'ansteuerung', 'frei', 'maus'],
  seiten: ['neues', 'verlinkung', 'feedback', 'ladeanzeige'],
  hafen: ['hafenStart', 'hafenLeinen', 'hafenCrew', 'hafenDecksplan', 'hafenBoote', 'hafenStufen', 'hafenHaeuser', 'hafenLaden', 'hafenRueckblick', 'hafenTide', 'hafenSchleuse', 'hafenKlappbruecke', 'hafenRevierkarte', 'hafenStelle', 'hafenRad', 'hafenSchalter', 'hafenKuehe', 'hafenAnsage', 'hafenBelegung', 'hafenNeue', 'hafenAnkern', 'hafenAufhaengen', 'hafenSteuerstand', 'hafenSchwell', 'hafenSeegang', 'hafenEinfahrtLektion', 'hafenFreieWellen', 'hafenNacht', 'hafenLampe', 'hafenNachtLektion', 'hafenPlan', 'hafenPula', 'hafenGross', 'hafenBootsfeld'],
  segelplan: ['segelplanAufgaben'],
} as const;
const ALLE_E2E = Object.values(E2E).flat();

/** Browser-Tests, die nur auf dem eigenen Rechner laufen, nicht in der CI: 3D-Bild (dort ohne Grafikkarte zu
 *  langsam und unzuverlässig) und Referenzläufe, deren Kartenebene je Prozessor in der letzten Stelle abweicht */
export const NUR_LOKAL = ['toern', 'hafenStart', 'hafenLeinen', 'hafenCrew', 'hafenDecksplan', 'hafenBoote', 'hafenStufen', 'hafenHaeuser', 'hafenLaden', 'hafenRueckblick', 'hafenTide', 'hafenSchleuse', 'hafenKlappbruecke', 'hafenRevierkarte', 'hafenStelle', 'hafenRad', 'hafenSchalter', 'hafenKuehe', 'hafenAnsage', 'hafenBelegung', 'hafenNeue', 'hafenAnkern', 'hafenAufhaengen', 'hafenSteuerstand', 'hafenSchwell', 'hafenSeegang', 'hafenEinfahrtLektion', 'hafenFreieWellen', 'hafenNacht', 'hafenLampe', 'hafenNachtLektion', 'hafenPlan', 'hafenPula', 'hafenGross', 'hafenBootsfeld', 'segelplanAufgaben'];

export interface Plan { node: Set<NodeTeil>; e2e: Set<string>; grund: string[] }

/** Regeln: erster passender Ausdruck je Datei gilt */
const REGELN: [RegExp, NodeTeil[] | 'alles', string[]][] = [
  [/^(docs\/|README\.md$|AGENTS\.md$|.*\.md$)/, [], []],
  [/^scripts\/schalter\.ts$/, [], []], // Umlegen auf der Webseite (docs/schalter.md), hängt nicht an der App
  [/^scripts\/hafen-(bilder|chrome|daecher|tempo)\.ts$/, [], []], // Handwerkszeug (docs/haefen-ausbauen.md), kein Test hängt daran
  [/^src\/karte\//, ['fahrt'], [...E2E.karte]],
  [/^src\/hafen\//, ['hafen', 'belegung', 'leinen'], [...E2E.hafen, 'verlinkung']], // verlinkung: prüft auch die Hafenliste
  [/^src\/segelplan\//, ['aufgaben'], [...E2E.segelplan]],
  [/^(src\/segelschule\/|segelschule\/|kartentisch\/|hafenkino\/|segelplan\/)/, [], [...E2E.seiten, 'willkommen']],
  // Physik und Modell rechnen für alle Seiten; gemeinsame Oberfläche, Bau, Tests und Werkzeuge betreffen alles
  [/./, 'alles', []],
];

export function plane(dateien: string[]): Plan {
  const plan: Plan = { node: new Set(), e2e: new Set(), grund: [] };
  for (const f of dateien) {
    const [re, node, e2e] = REGELN.find(([r]) => r.test(f))!;
    if (node === 'alles') { plan.grund.push(`${f} → alles`); return alles(plan.grund); }
    node.forEach((n) => plan.node.add(n));
    e2e.forEach((t) => plan.e2e.add(t));
    if (node.length || e2e.length) plan.grund.push(`${f} → ${[...node, ...(e2e.length ? [`${e2e.length} Browser-Tests`] : [])].join(', ')}`);
    void re;
  }
  return plan;
}

export function alles(grund: string[] = ['alles verlangt']): Plan {
  return { node: new Set<NodeTeil>(['physik', 'hafen', 'belegung', 'leinen', 'aufgaben', 'fahrt']), e2e: new Set(ALLE_E2E), grund };
}
