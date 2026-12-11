# 0016 – Ansteuerung nach Sicht (Pilotage) und Passage Plan im Szenario

- Status: angenommen
- Datum: 2026-12-11

## Kontext

Die RYA prüft Pilotage (Leitlinien, Deckpeilungen, Gefahrenpeilungen, Abbiegemarken) und Passage Planning
(Fluchthäfen, Gezeitentore, Wetter). Das Szenario (ADR 0010) kennt bisher nur Kompasskurse und Strecken „auf Sicht“
im Tonnenstrich.

## Entscheidung

- **Pilotage** ist eine Eigenschaft der Vorlage (`pilotage: true`), Code in `szenario/pilotage.ts`:
  - Planung je Strecke: Leitmarke (voraus oder achteraus) mit rwP, Abbiegemarke mit rwP am Wegpunkt; dazu
    Gefahrenpeilungen „nicht mehr als“ / „nicht weniger als“.
  - Untiefen nahe der Route werden beim Beginn aus der Karte gesucht (flacher als Tiefgang, im Watt mehr als 0,5 m
    trockenfallend) und im Briefing genannt; jede braucht eine Gefahrenpeilung.
  - Fahrt: Der Steuermann hält die Leitlinie (wie im Tonnenstrich, mit Strom) und meldet verletzte
    Gefahrenpeilungen. **Abbiegen sagt der Navigator** („Jetzt abbiegen“, nachdem er die Abbiegemarke gepeilt hat);
    der Steuermann fragt erst nach, wenn der Wegpunkt laut Karte 0,3 sm überschritten ist (Ergänzung 2026-12-11).
  - Oberfläche (Ergänzung 2026-12-11): „Ansteuerung nach Sicht“ statt „Pilotage“; Planung in fünf Schritten
    (`szenario/ansteuerung-ui.ts`), Marken per Klick in die Karte (`karte/marken.ts` beschreibt auch unbenannte),
    Spickzettel mit Skizzen, geführte Beispiele (erste Strecke vorgemacht, Plan von `autoPlan` entlang der Wegsuche),
    Vorführung.
  - Nachbesprechung: Plan, Abbiegepunkte, nächster Abstand zu jeder Untiefe, Verletzungen.
- **Passage Plan** in jedem Szenario: Fluchthafen (muss nahe der Route liegen) und im Gezeitenrevier das
  Gezeitentor am Ziel (Kartentiefe + Höhe der Gezeit ≥ Tiefgang + 0,5 m) mit Prüfung der geplanten Ankunft.
  Fehler sind Hinweise und halten die Übergabe nicht auf; die Nachbesprechung führt sie auf.
- Wetterfenster und Feuer der Nacht folgen mit der Wetterkunde (Stufe 3 des Plans).

## Alternativen

- Pilotage als Einzelaufgaben ohne Fahrt: weniger Aufwand, aber ohne die Rückmeldung, wohin ein falscher Plan führt.
- Der Navigator steuert selbst im Rundumblick: näher an der Praxis, aber gegen die Rollenteilung von ADR 0010.

## Konsequenzen

- Neue Pilotage-Vorlagen brauchen nur `pilotage: true`; Untiefen und Marken findet der Code selbst.
- Die Suche nach Untiefen ist eine Heuristik (0,15–0,5 sm quer ab der Wegsuche-Route); sie kann eine Stelle
  übersehen oder eine harmlose nennen.
