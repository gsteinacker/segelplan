---
name: posten
description: Schlägt vor, was gerade in welcher Segelgruppe veröffentlicht werden könnte, mit fertigem Text, Link in den Hafen und Bild. Anwenden bei „posten“, „was kann ich veröffentlichen?“, nach einem Livegang mit neuem Eintrag in neues.ts und bei „gepostet“ (trägt den Beitrag ins Protokoll ein).
---

# Posten

Schlägt höchstens zwei Beiträge für Segelgruppen vor. **Nie selbst veröffentlichen**, auch nicht über Browser oder Schnittstellen: Das macht der Mensch.

## Daten (privat)

`marketing/` steht in `.gitignore`. Nichts daraus committen, in Commits, Doku oder den Code schreiben oder an andere Dienste schicken.

- `marketing/gruppen.md`: je Gruppe Name, Link, Thema/Revier, Regeln zur Eigenwerbung, Mindestabstand (Voreinstellung 6 Wochen), Tonfall
- `marketing/protokoll.md`: Datum, Gruppe, Thema, Link, Reaktion

Fehlt eine Datei oder stehen keine Gruppen darin: zuerst nach den Gruppen und den letzten Beiträgen fragen und beides ausfüllen. Unbekanntes als „unbekannt“ eintragen, nichts raten.

## Ablauf

1. **Lesen:** `src/segelschule/neues.ts`, `marketing/protokoll.md`, `marketing/gruppen.md`.
2. **Nur, was live ist:** `curl -s https://auguste-von-orust.de/segelschule/version.json` nennt den Commit. Es zählen die Einträge aus
   `git show <commit>:src/segelschule/neues.ts`, nicht die aus dem Arbeitsordner. Ist der Commit lokal unbekannt oder die Seite nicht erreichbar, das sagen und nichts vorschlagen.
3. **Auswählen:** höchstens zwei Vorschläge, und nur wenn alles zutrifft:
   - Thema und Gruppe passen wirklich zusammen (Revier, Boot, Können), nicht nur „Segeln allgemein“
   - Seit dem letzten Beitrag in dieser Gruppe ist der Mindestabstand vorbei, egal zu welchem Thema
   - Das Thema stand dort noch nicht
   - Die Regeln der Gruppe erlauben Eigenwerbung. „Unbekannt“ heißt: erst die Regeln nachsehen lassen, noch nichts vorschlagen
   - Dasselbe Thema geht nie am selben Tag in mehrere Gruppen, auch nicht umformuliert
4. **Passt nichts:** „Gerade nichts posten“ und der nächste sinnvolle Termin: das früheste Datum, an dem in einer thematisch passenden Gruppe der Mindestabstand um ist.

## Je Vorschlag

- **Gruppe**
- **Warum jetzt** (ein Satz)
- **Text**, fertig zum Kopieren
- **Link** direkt in den Hafen, etwa `https://auguste-von-orust.de/hafenkino/?hafen=vlieland&zeit=tag`; die Kennung muss es in `src/hafen/plans/index.ts` geben
- **Bild:** eine vorhandene Datei mit vollem Pfad, vorher ansehen: `segelschule/bilder/neues/<name>.webp` oder `segelschule/bilder/vorschau/<hafen>.webp`.
  Quellenangabe dazuschreiben („Kartendaten © OpenStreetMap-Mitwirkende“)

## Text

- Kurz (höchstens etwa 80 Wörter), persönlich, in Ich-Form, im Tonfall der Gruppe
- Lieber eine echte Frage an die Gruppe als eine Ankündigung, am besten eine, deren Antwort den Hafen verbessert („Liegt ihr dort eher am Kopf oder längsseits?“)
- Offen sagen, dass es das eigene, kostenlose Projekt ist
- Keine Werbesprache, keine Ausrufezeichen-Ketten, kein „endlich“, „einzigartig“, „revolutionär“
- Nichts behaupten, was die App nicht kann; im Zweifel im Code nachsehen. Nie als Hilfe zur Navigation darstellen
- Keine erfundenen Erlebnisse („Letzten Sommer lag ich …“). Persönliches nur, wenn es erzählt wurde

## „Gepostet“

Zeile in `marketing/protokoll.md` ergänzen: heutiges Datum, Gruppe, Thema, Link; Reaktion leer lassen. Bei mehreren offenen Vorschlägen nachfragen, welcher gemeint ist.
Berichtet jemand später von Reaktionen, die Spalte nachtragen und bei der nächsten Auswahl berücksichtigen.

## Nach einem Livegang

Ergebnis in höchstens drei Zeilen ans Ende der Antwort: Gruppe, Thema, warum. Den vollen Text erst auf Nachfrage. Bei reinen Fehlerbehebungen (kein neuer Eintrag in `neues.ts`) nichts vorschlagen und nichts erwähnen.
