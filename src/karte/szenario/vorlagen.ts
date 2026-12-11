// Vorlagen für Szenarien: von Hand geschrieben (ADR 0010). Eine Vorlage legt Revier, Strecke, Wetterverlauf und die
// Abweichungen von der Vorhersage fest; die Werte im Einzelnen (Wind, Strom, Boot, Zeitpunkte) würfelt die Fahrt.

export interface Vorlage {
  id: string;
  /** Revier (RevierDef.id) */
  revier: string;
  titel: string;
  /** worum es geht – steht im Briefing */
  text: string;
  von: string; nach: string;
  /** Hafen für den Fall, dass das Ziel nicht zu erreichen ist (nur Briefing und Nachbesprechung) */
  ausweich?: string;
  /** Leichtigkeit: 1 leicht … 3 schwer */
  stufe: 1 | 2 | 3;
  /** Strom am Tag gegen die Vorhersage: Richtung (°, ±) und Stärke (Faktor, von … bis) */
  strom: { set: number; rate: [number, number] };
  /** Wind am Tag gegen die Vorhersage bei der Planung (Drehung in °, Änderung in Bft) – Meldung vor dem Ablegen */
  windAmTag?: { dreht: number; bft: number };
  /** Nebel zieht auf: Minuten nach dem Ablegen (von … bis) und Sichtweite (m) */
  nebel?: { ab: [number, number]; sicht: number };
  /** der Steuermann fragt nach dem Ort, wenn so viele Minuten keiner eingetragen ist (bei Sicht) */
  kontrolle: number;
  /** Pilotage (RYA): Leitlinien, Abbiegepeilungen und Gefahrenpeilungen statt Kompasskursen */
  pilotage?: boolean;
}

export const VORLAGEN: Vorlage[] = [
  {
    id: 'aeroeskoebing-faaborg', revier: 'suedsee', titel: 'Ærøskøbing → Faaborg: Strom stärker als angesagt',
    text: 'Von Ærøskøbing nach Faaborg. Der Strom setzt heute stärker und in anderer Richtung als vorhergesagt – achte auf die Meldungen des Steuermanns und bestätige den Ort an den Wegpunkten.',
    von: 'Ærøskøbing', nach: 'Faaborg', ausweich: 'Ærøskøbing', stufe: 1,
    strom: { set: 20, rate: [1.5, 2] }, kontrolle: 30,
  },
  {
    id: 'marstal-rudkoebing', revier: 'suedsee', titel: 'Marstal → Rudkøbing: enge Rinne und Querstrom',
    text: 'Von Marstal um Ærøs Ostspitze und durch das Rudkøbing Løb nach Rudkøbing. Gleich hinter Marstal wird das Fahrwasser eng, und der Strom setzt quer – hier zählt jede Kursänderung. Kurze Stücke im Tonnenstrich fährt man auf Sicht.',
    von: 'Marstal', nach: 'Rudkøbing', ausweich: 'Marstal', stufe: 3,
    strom: { set: 30, rate: [1.4, 1.8] }, kontrolle: 25,
  },
  {
    id: 'faaborg-aeroeskoebing', revier: 'suedsee', titel: 'Faaborg → Ærøskøbing: Nebel unterwegs',
    text: 'Von Faaborg zwischen den Inseln hindurch nach Ærøskøbing. Der Seewetterbericht warnt vor Nebelfeldern am Nachmittag. Wenn die Sicht wegbleibt, zählt dein letzter sicherer Ort – trage unterwegs regelmäßig Orte ein.',
    von: 'Faaborg', nach: 'Ærøskøbing', ausweich: 'Faaborg', stufe: 2,
    strom: { set: 10, rate: [0.9, 1.3] }, nebel: { ab: [40, 70], sicht: 200 }, kontrolle: 30,
  },
  {
    id: 'soeby-svendborg', revier: 'suedsee', titel: 'Søby → Svendborg: Winddreher über Nacht',
    text: 'Von Søby an Ærøs Nordküste entlang in den Svendborgsund. Geplant wird am Vorabend nach dem Wetterbericht – am Morgen sieht der Wind anders aus. Prüfe vor dem Ablegen, ob deine Kurse noch stimmen.',
    von: 'Søby', nach: 'Svendborg', ausweich: 'Ærøskøbing', stufe: 2,
    strom: { set: 15, rate: [1.1, 1.5] }, windAmTag: { dreht: 90, bft: 1 }, kontrolle: 40,
  },
  {
    id: 'pilot-marstal-rudkoebing', revier: 'suedsee', titel: 'Pilotage: Marstal → Rudkøbing durch die Rinne', pilotage: true,
    text: 'Pilotage ohne Kompasskurse: Lege für jede Strecke eine Leitmarke fest, auf die der Steuermann zuhält (voraus oder achteraus), dazu die Peilung, bei der er abbiegt. Gefahrenpeilungen halten dich von den Untiefen frei, die im Briefing stehen. Der Strom versetzt – auf der Leitlinie bleibt das Boot trotzdem.',
    von: 'Marstal', nach: 'Rudkøbing', ausweich: 'Marstal', stufe: 3,
    strom: { set: 10, rate: [1, 1.3] }, kontrolle: 60,
  },
  {
    id: 'pilot-dovetief-norderney', revier: 'ostfriesland', titel: 'Pilotage: durchs Dovetief nach Norderney', pilotage: true,
    text: 'Von See durch das Seegat nach Norderney – nach Sicht mit Leitmarken, Abbiegepeilungen und Gefahrenpeilungen. Die Sände wandern; was die Karte zeigt, ist ein Anhalt. Mit der Tide einlaufen.',
    von: 'Ansteuerung Dovetief', nach: 'Norderney', ausweich: 'Norderney', stufe: 2,
    strom: { set: 10, rate: [1, 1.2] }, kontrolle: 60,
  },
];

/** Nur für die Demo im Willkommensfenster – nicht in der Auswahl der Szenarien */
export const DEMO: Vorlage = {
  id: 'demo', revier: 'suedsee', titel: 'Demo: Ærøskøbing → Søby',
  text: 'Eine kurze Strecke an Ærøs Nordküste entlang, bei gutem Wetter. Der Strom setzt etwas anders als vorhergesagt.',
  von: 'Ærøskøbing', nach: 'Søby', ausweich: 'Ærøskøbing', stufe: 1,
  strom: { set: 25, rate: [1.6, 1.8] }, kontrolle: 25,
};
