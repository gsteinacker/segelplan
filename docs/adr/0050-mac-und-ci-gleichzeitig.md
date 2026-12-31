# 0050 – Prüfen auf Mac und CI gleichzeitig, Grünes merken, Laufzeiten verfolgen

- Status: angenommen
- Datum: 2026-12-31

## Kontext

Ein Livegang dauerte gut 20 Minuten: Selbsttests und Browser-Tests am Mac, danach dieselben Selbsttests noch einmal in der CI, dann die Webseite.
Scheiterte ein Test, lief danach alles von vorn. Und mit jedem neuen Test wird es unbemerkt langsamer.

## Entscheidung

1. **Prüfzweig:** `npm run ausliefern` schiebt den Commit zuerst auf `pruef/<commit>`. Die CI prüft dort alles, was bei ihr laufen kann, der Mac
   gleichzeitig nur `NUR_LOKAL` (3D-Bild, Referenzläufe). Sind beide grün, geht genau dieser Commit auf `main`. Die CI erkennt ihn dort als geprüft
   (`schonGruen` in `scripts/ci-plan.ts`) und stößt nur noch die Webseite an. Der Prüfzweig wird gelöscht. `--hier` prüft wie früher alles am Mac.
2. **Grünes merken:** `scripts/testlauf.ts` schreibt zu jedem Test Ergebnis, Dauer und Stand (Git-Baum samt ungespeicherter Dateien) nach
   `.git/tests/laeufe.jsonl`. Übersprungen wird ein Test nur, wenn er zuletzt grün war, höchstens 3 Tage alt, mit derselben Node-Version, und
   `testplan.ts` ihn für die Änderungen seitdem nicht auswählt. `--neu` und `--alles` überspringen nichts.
3. **Testplan schärfer:** Ein neuer oder umgelegter Schalter betrifft nur Seiten, deren Code seine Kennung nennt; Hilfsskripte, die weder ein
   Test noch der Bau benutzt, betreffen nichts.
4. **Laufzeiten:** `npm run testzeiten` zeigt die langsamsten Tests. Nach jedem Prüfen meldet sich, wer über 60 s braucht oder gegenüber früher
   mehr als 30 % und 5 s langsamer geworden ist. Nur ein Hinweis, kein Abbruch: Die Dauer hängt auch davon ab, was der Rechner sonst tut.
5. **Bau prüfen:** Betrifft eine Änderung eine Seite, baut `pruefe()` die Seiten und öffnet sie in Chromium (`scripts/test-browser.ts`), auch hinter
   einem Schalter. Die übrigen Browser-Tests laufen auf dem Entwicklungsserver und merken nicht, wenn im Bau eine Datei fehlt.

## Alternativen

- Erst live, dann testen: am schnellsten, aber Fehler wären kurz online. Gibt es nur hinter einem Schalter (ADR 0043).
- Auswahl je Hafen: lohnt kaum, fast immer ist auch gemeinsamer Code geändert.
- Zeitgrenze, die den Push verhindert: zu launisch.

## Konsequenzen

Ungeprüft geht weiterhin nichts live. Ohne erreichbares GitHub hilft `--hier`. Die Auswahl in `testplan.ts` trägt jetzt mehr: Fehlt dort eine
Abhängigkeit, bleibt ein Fehler bis zur nächtlichen CI unbemerkt; 3D-Tests laufen dort nicht, darum ab und zu `npm run pruefen -- --alles`.
