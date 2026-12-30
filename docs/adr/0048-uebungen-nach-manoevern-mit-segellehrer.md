# 0048 – Hafenkino: Übungen nach Manövern, mit Segellehrer in Sprechblasen

- Status: angenommen
- Datum: 2026-12-30

## Kontext

Es gab zwei Arten zu üben: Aufgaben im gewählten Hafen und 42 Lektionen im Übungshafen, an verschiedenen Stellen der Auswahl. Beide erklärte eine Karte,
die auf kleinen Geräten einen großen Teil des Bilds verdeckte. Rückmeldung des Eigners: gefällt nicht, vor allem auf dem Telefon.

## Entscheidung

- Für Nutzer heißt beides „Übung“. Die Auswahl fragt erst nach dem Manöver (`hafen/uebungsthemen.ts`), dann: hier im gewählten Hafen oder Schritt für Schritt mit Enno. Danach beginnt die Übung gleich, ohne Leiste und „Leinen los“: Enno nennt die Aufgabe, das Boot wartet, und in der Blase stehen „Selbst fahren“ und „Erst zeigen“. Frei fahren und die Hafenauswahl stehen abgesetzt unter den Manövern.
  Jede Übung hat eine Skizze von oben (`hafen/aufgabenskizzen.ts`).
- Der Segellehrer Enno (`hafen/lehrer.ts`) spricht in einer Blase über den Instrumenten. Er nennt zuerst nur die Aufgabe, solange steht die Welt. Die Blase
  bleibt offen, bis man das Boot bedient, frühestens nach einer Sekunde. Alle Schritte stehen weiter in der Karte hinter ⋯.
- Nach einer Übung schlägt er zuerst dasselbe Manöver im gewählten Hafen vor, dann die nächste Übung. Bei nur einem Stern zuerst: noch einmal.
- Die beste Bewertung je Übung bleibt im Browser (`hafen.lektionen.sterne`), neben der alten Liste `hafen.lektionen.geschafft`.

## Alternativen

- Knappere Karte unten im Bild: verdeckt die Instrumente nicht, bleibt aber eine Karte neben dem Geschehen.
- Vorführen auch in echten Häfen: Die Fahrten sind auf den Übungshafen abgestimmt und würden anderswo anstoßen.
- Hinter dem Schalter `lehrer` ausliefern: war so begonnen, mit der neuen Auswahl aber zu groß für zwei Wege nebeneinander (Entscheidung des Eigners).

## Konsequenzen

- Eine neue Übung braucht einen Eintrag in `lessons.ts`, einen Auftrag in `lehrer.ts`, ein Thema mit Kurznamen und eine Skizze; `scripts/test-hafen.ts` prüft das.
- `__hafen.lesson()` und `__hafen.setTask()` überspringen in Tests die Ansage, sonst stünde die Welt.
