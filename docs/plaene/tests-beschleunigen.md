# Livegang 2026-12-31 und schnellere Tests

Arbeitsstand zum Wiederaufnehmen nach einer Unterbrechung. Auftrag des Eigners vom 2026-12-31: beide Schalter an, live gehen,
Nachttest reparieren, alle vier Maßnahmen umsetzen, Laufzeiten verfolgen. In kleinen Commits; hier abhaken.

## Livegang

- [x] Pull-Requests 5, 6 und 7 sind in `main` enthalten (lokal, auf GitHub bis zum Push noch offen)
- [x] `liegeplaetze` und `hafenkino-start` als Voreinstellung an, Einträge in `neues.ts`
- [x] Nachttest (`scripts/test-browser.ts`): wählt erst einen Hafen auf der Startseite, dann „Leinen los“
- [x] `hafenRevierkarte` und `hafenStartbild`: Tests erwarteten die frühere Startseite und Lemmer als zwei Punkte, angepasst
- [x] Bilder der Neuigkeiten und der App-Leiste fehlten im Bau (404, nur der Nachttest sieht das): über `src/hafen/hafenbild.ts` eingebunden
- [ ] `npm run ausliefern`, danach Skill „posten“

## Tests beschleunigen

Gemessen am 2026-12-30: Selbsttests am Mac 3–3,5 min, Browser-Tests 10–11 min, CI 5–6 min, Webseite 1–2 min. Ziel 11–12 statt gut 20 min (geschätzt).

- [ ] 1. Testplan schärfen: Ein neuer Schalter löst nur die Apps aus, die ihn benutzen; Hilfsskripte lösen nichts aus.
      Die Kartentisch-Tests liefen bei 21 von 33 Pushes, geändert war er bei 5
- [ ] 2. Grüne Ergebnisse merken: `ausliefern` wiederholt nicht, was `pruefen` am selben Stand bestanden hat
- [ ] 3. Mac und CI gleichzeitig über einen Prüfzweig, mit eigenem ADR; ungeprüft geht weiterhin nichts live
- [ ] 4. Langsame Tests kürzen: `verlinkung` (135 s) und `hafenSzenen` (115 s) aufteilen, sechs statt vier Browser messen
- [ ] 5. Laufzeiten mitschreiben und melden, wenn ein Test deutlich langsamer wird

## Screenshots erneuern

Gesichtet am 2026-12-31. Bilder unter „Was ist neu?“ zeigen den Stand ihres Tages und dürfen bleiben; erneuert wird, was es so nicht mehr gibt
oder was für die App als Ganzes steht. Aufnehmen mit `npm run screenshots -- <name>` bzw. `scripts/startbilder.ts`, jedes Bild ansehen.

- [ ] `hafenkino.webp` (Kachel auf der Startseite, 2026-12-23): älter als das neue Wasser, Enno und die neue Leiste. **Zuerst**
- [ ] `segelplan.webp` (Kachel, 2026-12-23): älter als Diagnose und Aufgaben, mit dem heutigen Stand vergleichen
- [ ] `neues/revierkarte.webp` (2026-12-26): zeigt die alte Liste mit Karte, heute Revierkarte im Überblick
- [ ] `neues/startbild.webp` (2026-12-28): frühere Startseite; mit dem Ausbau von `hafenkino-start` Eintrag und Bild überdenken
- [ ] Fotos der Häfen und Boote (`haefen/`, `vorschau/`, `boote/`): Stichprobe gegen das neue Wasser, erst dann entscheiden, ob alle neu
- `kartentisch.webp`: in Ordnung
