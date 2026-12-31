# Livegang 2026-12-31 und schnellere Tests

Arbeitsstand zum Wiederaufnehmen nach einer Unterbrechung. Auftrag des Eigners vom 2026-12-31: beide Schalter an, live gehen,
Nachttest reparieren, alle vier Maßnahmen umsetzen, Laufzeiten verfolgen. In kleinen Commits; hier abhaken.

## Livegang

- [x] Pull-Requests 5, 6 und 7 sind in `main` enthalten (lokal, auf GitHub bis zum Push noch offen)
- [x] `liegeplaetze` und `hafenkino-start` als Voreinstellung an, Einträge in `neues.ts`
- [x] Nachttest (`scripts/test-browser.ts`): wählt erst einen Hafen auf der Startseite, dann „Leinen los“
- [x] `hafenRevierkarte` und `hafenStartbild`: Tests erwarteten die frühere Startseite und Lemmer als zwei Punkte, angepasst
- [x] Bilder der Neuigkeiten und der App-Leiste fehlten im Bau (404, nur der Nachttest sieht das): über `src/hafen/hafenbild.ts` eingebunden
- [x] `npm run ausliefern`, danach Skill „posten“: live seit 2026-12-31, 12:59 Uhr (`33e8dd3`); „posten“ schlägt nichts vor, solange die Gruppen offen sind

## Tests beschleunigen

Gemessen am 2026-12-30: Selbsttests am Mac 3–3,5 min, Browser-Tests 10–11 min, CI 5–6 min, Webseite 1–2 min. Ziel 11–12 statt gut 20 min (geschätzt).

- [x] 1. Testplan schärfen: Ein neuer Schalter löst nur die Apps aus, die ihn benutzen; Hilfsskripte lösen nichts aus.
      Die Kartentisch-Tests liefen bei 21 von 33 Pushes, geändert war er bei 5
- [x] 2. Grüne Ergebnisse merken: `ausliefern` wiederholt nicht, was `pruefen` am selben Stand bestanden hat
- [x] 3. Mac und CI gleichzeitig über einen Prüfzweig, mit eigenem ADR; ungeprüft geht weiterhin nichts live
- [x] 4. Langsame Tests kürzen: `verlinkung` (135 s) und `hafenSzenen` (115 s) aufteilen, sechs statt vier Browser messen
- [x] 5. Laufzeiten mitschreiben und melden, wenn ein Test deutlich langsamer wird
- [x] 6. **Den Bau vor jedem Livegang prüfen.** Die Browser-Tests laufen auf dem Entwicklungsserver, der jede Datei im Projektordner findet; live geht
      der Bau mit nur den eingebundenen Dateien. Darum fielen am 2026-12-31 die Bilder der neuen Startseite beinahe live aus, gesehen hat es nur
      der Nachttest. Vorgesehen: `scripts/test-browser.ts chromium` als fester Teil von `pruefe()` (`scripts/pruefen.ts`), sobald eine Datei
      betroffen ist, die in eine Seite eingeht, auch bei `--schalter`. Gemessen: rund 30 s plus Bauzeit. Läuft mit dem Prüfzweig neben der CI.
      Abnahme: Mit der früheren festen Bildadresse in `startbild.ts` muss er rot werden. Safari und Firefox bleiben beim Nachttest

Stand 2026-12-31: 1, 2, 3, 5 und 6 sind live und erprobt (ADR 0050). Von Start bis Push 7,5 min mit 52 Tests am Mac und dem Rest in der CI, bis live 10 min.
Von 4 ist `verlinkung` (141 → 40 s) und `hafenSzenen` (114 s → 30 und 86 s) erledigt. Als Nächstes über 60 s: `toern`, `hafenNeue`, `demoReviere`,
`hafenLehrer`, `hafenEssen`, `hafenAufhaengen` (`npm run testzeiten`).

Sechs statt vier Browser, je ein Lauf mit denselben 52 Tests: 320 statt 407 s, aber `hafenWasser` scheiterte nebenher (allein grün). Es bleibt bei vier;
ausprobieren mit `E2E_PLAETZE=6`.

- [x] `hafenBootsfeld` schwankte: Hinnerk und Fiete mit ihrer Bank (rund 35 Netze) geraten je nach Zufall ins Bild. Der Test nimmt sie aus der Szene und
      schaltet vorbeifahrende Schiffe ab; die Grenze von 40 bleibt
- [ ] Offen: Kommen die beiden das erste Mal ins Bild, entstehen die Netze in zwei Bildern. Messen, ob das auf älteren Tablets ruckelt; dann vorab laden
- [x] **Nachts alles testen:** `alles-nacht.yml` lässt die Tests aus `NUR_LOKAL` auf fünf Macs von GitHub laufen (3:50 Uhr, nur bei neuen Commits). Erster Lauf am
      2026-12-31: 52 von 58 auf Anhieb grün, 15 min. `hafenLehrer` fehlte ein Ordner (behoben)
- [ ] Zweiter Lauf am 2026-12-31: 52 von 53 grün; `hafenPula` (Zeitraffer an der Untiefe) schwankt dort und ist nun auch ausgenommen. Sechs Tests sind nachts ausgenommen (`NACHTS_NICHT` in `testplan.ts`): Sie warten feste Zeiten statt auf das Ergebnis. Einzeln umstellen und wieder aufnehmen
- [ ] Bremse beim Ausliefern ist jetzt die CI mit den Selbsttests (5–8 min, wenn Physik oder Häfen betroffen sind): Verteilung in `ci-plan.ts` prüfen
- [x] `toern` je Revier geteilt (141 s → 38 s nebeneinander, Referenzwerte unverändert aufgeteilt), `hafenNeue` halbiert (128 → 72 s)
- [ ] Offen über 60 s: `demoReviere`, `hafenLehrer`, `hafenEssen`, `hafenAufhaengen`, `hafenNeue`. Teilen hilft, wenn wenige Tests laufen; laufen alle, zählt nur
      weniger Rechenzeit

## Screenshots erneuern

Gesichtet am 2026-12-31. Bilder unter „Was ist neu?“ zeigen den Stand ihres Tages und dürfen bleiben; erneuert wird, was es so nicht mehr gibt
oder was für die App als Ganzes steht. Aufnehmen mit `npm run screenshots -- <name>` bzw. `scripts/startbilder.ts`, jedes Bild ansehen.

- [x] `hafenkino.webp` (Kachel auf der Startseite, 2026-12-23): älter als das neue Wasser, Enno und die neue Leiste. **Zuerst**
- [x] `segelplan.webp` (Kachel, 2026-12-23): älter als Diagnose und Aufgaben, mit dem heutigen Stand vergleichen
- [x] `neues/revierkarte.webp` (2026-12-26): zeigt die alte Liste mit Karte, heute Revierkarte im Überblick
- [ ] `neues/startbild.webp` (2026-12-28): frühere Startseite; mit dem Ausbau von `hafenkino-start` Eintrag und Bild überdenken
- [x] Fotos der Häfen und Boote: Stichprobe Marstal, im Abendlicht weiterhin gut. Nicht alle neu, nur bei Änderungen am Hafen (`startbilder.ts veraltet`)
- `kartentisch.webp`: in Ordnung
