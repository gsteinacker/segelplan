# 0014 – Prüfungsbezug der Aufgaben

- Status: angenommen
- Datum: 2026-12-11

## Kontext

Wer für einen Schein lernt, will wissen, welche Aufgaben am Kartentisch dafür üben. Die Scheine prüfen
unterschiedlich viel: Der SBF See rechnet ohne Strom, der SKS ohne Höhe der Gezeit, SSS und RYA mit
Admiralty-Gezeiten. Plan und Quellen: `docs/plaene/ausbildung-kartentisch.md`.

## Entscheidung

- Fünf Kürzel: SBF, SKS, SSS, RYA DS (Day Skipper), RYA CS/YM (Coastal Skipper / Yachtmaster Offshore).
- Zuordnung zentral in `src/karte/scheine.ts` (`SCHEINE_JE_AUFGABE`), nicht verstreut in den Aufgaben – so lässt
  sie sich in einem Blick gegen die Prüfungsunterlagen prüfen. Kommentare nennen den Grund, wo eine Zuordnung
  nicht offensichtlich ist.
- In der Aufgabenliste: Kürzel an jeder Aufgabe, Filter „Alle / SBF / SKS / …“ darüber, gemerkt im Browser
  (`karte.schein`). Die offene Aufgabe zeigt ihre Kürzel unter der Auswahl.
- Grundlage sind die amtlichen Unterlagen (ELWIS-Kataloge und -Musteraufgaben, Durchführungsrichtlinien). Für die
  RYA gibt es den Syllabus nicht frei; dort gilt die Zuordnung als vorläufig.

## Alternativen

- Feld `scheine` an jeder Aufgabe: näher am Code der Aufgabe, aber schwer im Ganzen zu prüfen.
- Lernpfade je Schein mit eigener Reihenfolge: mehr Führung, aber viel Pflege; später möglich.

## Konsequenzen

- Jede neue Aufgabe braucht einen Eintrag in `SCHEINE_JE_AUFGABE`; der Browser-Test `scheine` schlägt sonst fehl.
- Ändern sich Prüfungsordnungen, wird nur `scheine.ts` angepasst.
- Die Kürzel sind ein Hinweis, keine Zusage, dass eine Aufgabe dem Prüfungsformat genau entspricht.
