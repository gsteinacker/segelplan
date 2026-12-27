# 0043 – Tests nach Importen auswählen, nebeneinander fahren, nachts alles

- Status: angenommen
- Datum: 2026-12-27

## Kontext

Vom Start der Auslieferung bis auf die Webseite dauerte es 50 bis 60 Minuten: am Mac rund 11 min Selbsttests und 19 min Browser-Tests, danach in der CI
17 bis 32 min, fast alles nacheinander. Die Auswahl nach Pfaden (ADR 0022) half nicht: Bei sechs Auslieferungen in Folge löste jedes Mal eine
Nebendatei alles aus (ein Importskript, eine Zeile in `package.json`, ein geänderter Test), und die CI prüfte ohnehin immer alles.

## Entscheidung

- **Auswahl nach Importen** (`scripts/testplan.ts`): Ein Test läuft, wenn seine Seite oder er selbst die geänderte Datei direkt oder über andere
  benutzt. Werkzeuge und Doku lösen nichts aus. In `package.json` zählen die `scripts` nicht, in `test-e2e.ts` nur die geänderten Tests, solange
  das Gerüst gleich bleibt. Was an keiner Seite und keinem Test hängt, bleibt unbekannt und löst alles aus.
- **Nebeneinander:** `npm test` teilt lange Tests in Abschnitte (`scripts/teilen.ts`) auf bis zu acht Prozesse auf. Browser-Tests laufen in vier Prozessen (CI: zwei)
  (`scripts/nebeneinander.ts`), jeder mit eigenem Vite und Chrome. Was Zeit oder Bilder je Sekunde misst (`E2E_ALLEIN`), läuft danach einzeln. Wer
  nebenher scheitert, wird allein wiederholt; es zählt das Ergebnis ohne Nachbarn, und der Fall wird genannt.
- **CI auf mehreren Rechnern:** Bau, Selbsttests und Browser-Tests gleichzeitig, mit derselben Auswahl (`scripts/ci-plan.ts`). Verglichen wird mit dem
  letzten Stand auf `main`, dessen CI **grün** war. Die Webseite baut erst, wenn alles grün oder nicht nötig ist.
- **Jede Nacht alles**, was in der CI laufen kann, unabhängig von Änderungen.
- **Hinter einem Schalter** (ADR 0042): `npm run ausliefern -- --schalter=rad` fährt vorher nur einen Kurztest und holt den Rest nach dem Push auf dem
  eigenen Rechner nach (`scripts/nachpruefen.ts`). Das geht nur, wenn der Schalter für alle aus ist und weder Physik, Boote, Häfen noch Daten geändert sind.

## Alternativen

- Webseite schon bauen, wenn der eigene Rechner grün ist, und die CI nur hinterher prüfen: spart weitere Minuten, ein Fehler nur auf Linux wäre aber
  kurz online. Vorerst nicht.
- Je Hafen nur diesen Hafen prüfen: Nebeneinander dauern alle zusammen keine zwei Minuten, und ein neuer Hafen ändert immer auch die gemeinsame Liste.
- Mehrere Seiten in einem Browser statt mehrerer Prozesse: Die Tests teilen sich Zähler und Browser, das hätte jeden einzelnen betroffen.

## Konsequenzen

- Die Auswahl sieht nur Importe. Hängt eine Datei anders an einer Seite (beim Bau eingesetzt, zur Laufzeit geladen), braucht sie eine Regel in `REGELN`.
- Die 3D-Bild-Tests (`NUR_LOKAL`) kann die CI auch nachts nicht fahren. Vor größeren Änderungen darum `npm run pruefen -- --alles`.
- Neue unabhängige Abschnitte in `test-physics.ts` und `test-hafen.ts` mit `if (dran()) {` beginnen, sonst rechnet sie jeder Teil.
- Ein Test, der wiederholt nur nebenher scheitert, gehört nach `E2E_ALLEIN`.
