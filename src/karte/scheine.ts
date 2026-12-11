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
  'kn-tor': ['sss', 'rya-ds', 'rya-cs'], 'kn-race': ['sss', 'rya-ds', 'rya-cs'], 'kn-schwelle': OHNE_SBF, 'kn-passage': ['sss', 'rya-cs'], 'kn-anker': OHNE_SBF,
  'gz-raute': OHNE_SBF,
  'strom-stunden': ['sss', 'rya-cs'], 'gegisst-gezeiten': ['sks', 'sss', 'rya-ds', 'rya-cs'], 'versegelung-strom': ['sss', 'rya-cs'],
  'as-leitlinie': ['sks', 'rya-ds', 'rya-cs'], 'as-abbiegen': ['rya-ds', 'rya-cs'], 'as-gefahr': ['rya-ds', 'rya-cs'],
  'kvr-licht': ALLE, 'kvr-tag': ALLE, 'kvr-schall': ALLE, 'kvr-wer': ALLE, 'kvr-peilung': ALLE, 'kvr-segler': ALLE, 'kvr-not': ALLE, 'sm-fahrwasser': ALLE, 'sm-anker': ALLE, 'sm-nebel': ALLE, 'sm-windstrom': ALLE, 'kvr-flagge': ALLE, 'ssso-fahrwasser': ['sbf', 'sks', 'sss'],
  'radar-peilung': ['sks', 'sss'], 'radar-ort': ['sks', 'sss', 'rya-cs'], radarplot: ['sss', 'rya-cs'],
  'gz-bezugsort': ['sks', 'sss'], 'gz-springnipp': ['sks', 'sss', 'rya-ds'],
  'gz-kurve': ['sss', 'rya-ds', 'rya-cs'], 'gz-fenster': ['sss', 'rya-ds', 'rya-cs'], 'gz-lot': ['sss', 'rya-ds', 'rya-cs'],
  'gz-stau': ['sss'], 'gz-anker': ['sss', 'rya-ds'], 'gz-durchfahrt': ['sss', 'rya-cs'],
  // Lücken im Stoff von SBF und SKS (Fragetypen der SBF-Navigationsaufgabe, SKS-Musteraufgaben)
  besteck: ['sbf', 'sks', 'sss'], gps: ['sbf', 'sks', 'rya-ds'], 'peil-abstand': ['sbf', 'sks', 'sss', 'rya-ds'],
  zeichen: ALLE, feuer: ['sbf', 'sks', 'sss', 'rya-ds'], kimm: ['sks', 'sss', 'rya-ds'],
  leitsektor: ['sks', 'rya-ds', 'rya-cs'], 'vtg-queren': ALLE,
};

export function scheineVon(id: string): Schein[] { return SCHEINE_JE_AUFGABE[id] ?? []; }

/** kurze Erklärung, wo die Zuordnung nicht offensichtlich ist */
export const HINWEIS_JE_AUFGABE: Record<string, string> = {
  kurs: 'Grundaufgabe aller Kartenprüfungen.',
  wind: 'Im SBF wird ohne Wind und Strom gerechnet.',
  alles: 'Volle Beschickungskette wie in der SKS-Kartenaufgabe.',
  strom: 'Im SBF ausdrücklich ohne Strom; ab SKS Stromdreieck.',
  vorhalten: 'Im SBF ausdrücklich ohne Strom; ab SKS Stromdreieck.',
  stromweg: 'Im SBF ausdrücklich ohne Strom.',
  stromalles: 'Wie die SKS-Kartenaufgabe: Wind und Strom zusammen.',
  koppeln: 'Koppelort ist auch im SBF gefragt – dort ohne Strom.',
  versegelung: 'Im SKS und SSS gefragt; bei der RYA erst ab Coastal Skipper (Running Fix).',
  deckpeilung: 'Ablenkung prüfen gehört zur SKS-Kartenaufgabe; die RYA übt Deckpeilungen (Transits) bei der Ansteuerung nach Sicht.',
  'gz-zeit': 'SKS: HW und NW mit Gezeitentafeln; SSS und RYA mit Admiralty-Tafeln.',
  'gz-hoehe': 'Der SKS rechnet keine Höhe der Gezeit – erst SSS und RYA.',
  'gz-barre': 'Der SKS rechnet keine Höhe der Gezeit – erst SSS und RYA.',
  'gz-strom': 'SKS: Gezeitenstromatlas bezogen auf HW des Bezugsorts.',
  'kn-tor': 'RYA Day Skipper/Coastal Skipper, SSS: tidal gates – Abfahrt nach dem Strom planen.',
  'kn-race': 'RYA, SSS: Strom und Wind gegen Strom im Gezeitentor – Fahrt über Grund und Entscheidung.',
  'kn-schwelle': 'SKS, SSS, RYA: Höhe der Gezeit über einer Schwelle, Zeitfenster.',
  'kn-passage': 'SSS und RYA Coastal Skipper: Stromversatz über eine mehrstündige Überfahrt.',
  'kn-anker': 'SKS, SSS, RYA: Ankern im Gezeitenrevier, Tiefe bei Niedrigwasser.',
  besteck: 'Fragetyp „Besteckversetzung“ der SBF-Navigationsaufgabe.',
  gps: 'SBF: „GPS-Position prüfen“; RYA: Fix by GNSS mit Plausibilitätsprüfung.',
  'peil-abstand': 'SBF: Ort aus Peilung und Abstand; SKS auch mit Radar.',
  feuer: 'SBF: Kennung, Nenntragweite, Feuerhöhe beschreiben; SKS mit Leuchtfeuerverzeichnis.',
  kimm: 'SKS: Kimmabstand aus der Tabelle im Leuchtfeuerverzeichnis.',
  leitsektor: 'SKS-Musteraufgaben: Leitsektor nutzen; RYA: Ansteuerung nach Sicht mit Sektorenfeuern.',
  'vtg-queren': 'Regel 10 KVR: rechtwinklig queren – in allen Prüfungen.',
  'strom-stunden': 'SSS und RYA Coastal Skipper: course to steer über mehrere Stunden.',
  'gegisst-gezeiten': 'SKS: Koppelort mit Strom aus Atlas oder Raute; RYA: EP with tidal streams.',
  'versegelung-strom': 'SSS und RYA Coastal Skipper: running fix mit Strom.',
  'as-leitlinie': 'RYA (Pilotage): leading line; im SKS verwandt mit Leitsektor und Deckpeilung.',
  'as-abbiegen': 'RYA (Pilotage): Abbiegen bei einer Peilung querab.',
  'as-gefahr': 'RYA (Pilotage): clearing line.',
  'kvr-licht': 'KVR Regeln 20–31: Lichterbilder kommen in allen Fragenkatalogen vor.',
  'kvr-tag': 'KVR Regeln 20–31: Signalkörper („Welches Fahrzeug führt diese Signalkörper?“).',
  'kvr-schall': 'KVR Regel 35: Schallsignale bei verminderter Sicht.',
  'kvr-wer': 'KVR Regeln 12–18: Ausweichregeln.',
  'kvr-peilung': 'KVR Regel 7: Kollisionsgefahr an der stehenden Peilung erkennen.',
  'kvr-segler': 'KVR Regel 12: Ausweichregeln für Segelfahrzeuge untereinander.',
  'kvr-not': 'KVR Anlage IV: Notzeichen.',
  'sm-fahrwasser': 'KVR Regel 9, SeeSchStrO § 25: Fahrwasser queren, Großschifffahrt nicht behindern.',
  'sm-anker': 'Seemannschaft: Ankerplatz wählen, Kettenlänge, Anker einfahren.',
  'sm-nebel': 'Seemannschaft, KVR Regeln 19 und 35: Verhalten bei Nebel.',
  'sm-windstrom': 'Seemannschaft: Wind gegen Strom.',
  'kvr-flagge': 'Flaggensignale des Internationalen Signalbuchs (z. B. A, H, N über C).',
  'ssso-fahrwasser': 'SeeSchStrO §§ 22–26, 32: Fahrwasserregeln (SBF, SKS, SSS).',
  'radar-peilung': 'SKS-Musteraufgaben: Radar-Seitenpeilung (Head-up) in rwP umrechnen.',
  'radar-ort': 'SKS (Radar: Ortsbestimmung), SSS; RYA Yachtmaster.',
  radarplot: 'SSS (KVR mit Radarplotten) und RYA Yachtmaster; im SKS ausdrücklich nicht.',
  'gz-bezugsort': 'SKS: HW/NW für Bezugsorte wie Cuxhaven oder Norderney aus dem Begleitheft.',
  'gz-springnipp': 'SKS-Formblatt Gezeiten: Steigdauer, Tidenstieg, Alter der Gezeit.',
  'gz-kurve': 'SSS und RYA: Höhe nach dem Admiralty-Verfahren mit Tidenkurve; im SKS nicht gefragt.',
  'gz-fenster': 'SSS: Passieren einer Barre; RYA: tidal window.',
  'gz-lot': 'SSS: Lotungsbeschickung; RYA: Lotung zur Ortsprüfung.',
  'gz-stau': 'SSS: Abweichungen durch Wind; in der Praxis immer wichtig.',
  'gz-anker': 'SSS: Trockenfallen; RYA: Ankerplatz und Kettenlänge.',
  'gz-durchfahrt': 'RYA Coastal Skipper/Yachtmaster: clearance under bridges; SSS (Brücken in Fahrwassern).',
  'gz-raute': 'SKS: Gezeitenstromangabe der Karte D 49; RYA: Tidal Diamonds. Im SBF nur als Kartenzeichen.',
};

/** Text für das (i) an einer Aufgabe */
export function scheinInfo(id: string): string {
  const namen = scheineVon(id).map((s) => SCHEINE.find((x) => x.id === s)!.name);
  return `Prüfungsstoff: ${namen.join(', ')}.${HINWEIS_JE_AUFGABE[id] ? ` ${HINWEIS_JE_AUFGABE[id]}` : ''}`;
}
