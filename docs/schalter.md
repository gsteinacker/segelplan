# Schalter (Feature Toggles)

Neues ausgeschaltet live stellen, auf einzelnen Geräten ausprobieren, dann für alle umlegen – ohne neue Auslieferung.
Derzeit gibt es nur `fels`. `enno` (Segellehrer: Die Stelle zum Antippen leuchtet, nach einem Fehler ab dem letzten Schritt weiter), `bootreihe` (Startseite: Reihe „Dein Boot“) und `hafenzurueck` (Zurück-Taste führt aus dem Hafen zur Auswahl) sind seit dem 2027-01-02 fest eingebaut. `kais` (Aufgaben an allen Kais nebeneinander) ist seit dem 2027-01-01 fest eingebaut. `liegeplaetze` (ein Hafen, mehrere Liegeplätze) und `hafenkino-start` (neue Startseite des Hafenkinos) sind seit dem 2026-12-31 fest eingebaut. `wasser` (natürlicheres Wasser im Hafenkino) ist seit dem 2026-12-30 fest eingebaut. `schleuse-strom` (kräftiger Schleusenstrom und weitere Schleusenübungen) und `schleuse-foerdeby` ([ADR 0049](adr/0049-schleuse-mit-zwei-wasserstaenden.md)) sind seit dem 2026-12-30 fest eingebaut. `lehrer` (Segellehrer in Sprechblasen) wurde vor dem Ausliefern mit der neuen Übungsauswahl fest eingebaut. Der erste, das Steuerrad im Kreis, ist seit dem 2026-12-27 für alle an und ausgebaut, `bucht` (Leine als Bucht an beiden Seiten, auch vom Bug) `schwimmsteg` ([ADR 0045](adr/0045-schwimmstege-mit-auslegern.md)) und `verkehr` (passierende Schiffe beim freien Fahren) seit dem 2026-12-29, ebenso `reffen` ([ADR 0044](adr/0044-reffen-und-segelzeiten.md)).
Begründung: [ADR 0042](adr/0042-schalter.md). Code: `src/ui/schalter.ts`, Umlegen: `scripts/schalter.ts`.

## Wann ein Schalter, wann nicht

- **Ja:** geänderte Bedienung, Optik mit Risiko fürs Tempo, Prototypen, alles, was erst ein echtes Gerät zeigt.
- **Nein:** neue Häfen, Boote, Lektionen, Fehlerbehebungen, Texte, Umbauten ohne sichtbare Wirkung.
- Physik und Geodaten nicht schalten: Lektionen und Referenzläufe hängen daran.
- Höchstens drei zugleich. Jeder verdoppelt, was zu prüfen ist.

## Umlegen

| Für wen | Wie | Dauer |
|---|---|---|
| ein Gerät | Link mit `?probe=rad` öffnen (aus: `?probe=-rad`, alles vergessen: `?probe=aus`, mehrere mit Komma) | sofort, bleibt im Browser gemerkt |
| alle | `npm run schalter -- rad an` (oder `aus`), oder `segelschule/schalter.json` im Repository der Auguste-Webseite auf GitHub ändern | rund 2 Minuten, vereinzelt bis 10 |

Zum Testen gibt es die interne Seite `/segelschule/schalter/` (lokal `http://localhost:5173/segelschule/schalter/`): nicht verlinkt, nicht in
der Sitemap, `noindex`. Sie zeigt alle Schalter mit Stand auf dem Gerät, auf der Webseite und Voreinstellung, legt sie für dieses Gerät um
und springt an die Stelle (`ziel` am Schalter) oder in einen beliebigen Hafen mit Boot, Tageszeit und weiteren Angaben.

`npm run schalter` ohne Angaben zeigt den Stand auf der Webseite und wie alt jeder Schalter ist. Es gilt: Gerät vor Webseite vor Voreinstellung.

**KI-Assistenten:** Für alle umlegen wirkt sofort öffentlich, ist also wie Ausliefern: nur auf ausdrückliche Bitte. Während einer laufenden
Auslieferung weigert sich das Skript, denn der Neubau nähme den neuen Stand vor dem Ende der CI mit. `--trotzdem` nur nach Rückfrage.

## Einen Schalter anlegen

1. In `SCHALTER` (`src/ui/schalter.ts`) eintragen: Kennung, Name für Nutzer, `an: false`, `seit` mit dem Datum von heute und `ziel`,
   die Adresse, an der man ihn sieht (für die interne Schalterseite).
2. An der Stelle, an der sich der Weg gabelt, `an('kennung')` fragen, und zwar **bei der Benutzung**, nicht beim Laden: Die Datei kommt etwas
   später an. Nur an einer Stelle gabeln, der alte Weg bleibt unverändert. Module ohne DOM (`src/model`, `src/physics`) bekommen den Wert übergeben.
3. Die Seite muss beim Start einmal `ladeSchalter()` aufrufen (bisher nur das Hafenkino).
4. Browser-Test für **beide** Stellungen; im Test einschalten mit `?probe=kennung`.
5. Keinen Eintrag in `neues.ts` und keinen Text in der Hilfe, solange er für alle aus ist: Commit mit `Neues: nein`.
6. In `docs/plaene/reihenfolge.md` festhalten, wer worüber entscheidet, und in der Tabelle „Schalter zum Ausprobieren“ Links zum Ein- und Ausschalten eintragen (lokal, nach dem Ausliefern auch live).
7. Ausliefern mit `npm run ausliefern -- --schalter=kennung` (ADR 0043): vorher nur ein Kurztest, der Rest läuft nach dem Push hier im Hintergrund
   und meldet sich. Verweigert sich bei Physik, Booten, Häfen und Daten; dann ohne `--schalter`. Umlegen erst, wenn der Rest grün ist.
8. Nach dem Livegang den Probe-Link nennen, z. B. `https://auguste-von-orust.de/hafenkino/?probe=kennung`.

Die Datei braucht keinen Eintrag: Was dort fehlt, folgt der Voreinstellung. Das Skript trägt beim ersten Umlegen ein.

## Wieder ausbauen

Nach der Entscheidung, spätestens nach 30 Tagen (`npm run schalter` erinnert): den unterlegenen Weg, den Eintrag in `SCHALTER` und den Test der
alten Stellung löschen. Bleibt das Neue, jetzt Hilfe und `neues.ts` ergänzen. Den Eintrag in `schalter.json` erst entfernen, wenn das live ist;
unbekannte Einträge stören nicht.
