# 0042 – Schalter: Neues ausgeschaltet live stellen und ohne Auslieferung umlegen

- Status: angenommen
- Datum: 2026-12-27

## Kontext

Von der Änderung bis zur Webseite vergeht rund eine Stunde, fast ganz für die Tests vor und nach dem Push (ADR 0022). Manches zeigt sich erst auf
echten Geräten, etwa ob sich das Steuerrad am Tablet gut drehen lässt. Bisher hieß das: für alle ausliefern und bei Ärger eine Stunde bis zurück.

## Entscheidung

- Heikles bekommt einen Schalter (`src/ui/schalter.ts`) und geht ausgeschaltet live.
- **Je Gerät:** `?probe=<kennung>` merkt sich der Browser. Der Zusatz verschwindet aus der Adresse, damit er beim Teilen nicht mitwandert.
- **Für alle:** `segelschule/schalter.json` im Repository der Auguste-Webseite. Eine Änderung dort baut die Webseite in rund 2 Minuten neu, ohne
  unsere Tests. Die Seite lädt die Datei beim Start im Hintergrund und wartet nicht darauf.
- Fehlt die Datei oder ist sie unlesbar, gilt die Voreinstellung im Code. Unbekannte Namen und andere Werte als `true`/`false` zählen nicht.
- Schalter sind auf Zeit: Nach der Entscheidung, spätestens nach 30 Tagen, wird der unterlegene Weg ausgebaut. Ablauf: [Schalter](../schalter.md).

## Alternativen

- Fremder Dienst für Schalter: mehr Möglichkeiten (Anteil der Nutzer, Statistik), aber Anfragen an Dritte, Kosten und eine zweite Laufzeitabhängigkeit.
- Datei in diesem Repository: Jede Änderung liefe durch die ganze CI.
- Schnellspur ohne Tests: umgeht genau die Prüfung, die ADR 0022 eingeführt hat.

## Konsequenzen

- Beide Stellungen müssen getestet werden, solange der Schalter besteht.
- Der Neubau nimmt den neuesten Stand von `main` mit. Während einer Auslieferung ginge er vor dem Ende der CI live; `npm run schalter` weigert sich dann.
  Wer die Datei direkt auf GitHub ändert, muss selbst darauf achten.
- Umlegen für alle ist eine Veröffentlichung und braucht dieselbe Zustimmung.
- Die Regel „Geodaten nie zur Laufzeit laden“ bleibt: Die Datei enthält nur Schalter.
