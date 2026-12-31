# Livegang 2026-12-31 und schnellere Tests

Arbeitsstand zum Wiederaufnehmen nach einer Unterbrechung. Auftrag des Eigners vom 2026-12-31: beide Schalter an, live gehen,
Nachttest reparieren, alle vier Maßnahmen umsetzen, Laufzeiten verfolgen. In kleinen Commits; hier abhaken.

## Livegang

- [x] Pull-Requests 5, 6 und 7 sind in `main` enthalten (lokal, auf GitHub bis zum Push noch offen)
- [ ] `liegeplaetze` und `hafenkino-start` als Voreinstellung an, Einträge in `neues.ts`
- [ ] Nachttest (`scripts/test-browser.ts`): wählt erst einen Hafen auf der Startseite, dann „Leinen los“
- [ ] `hafenRevierkarte` scheitert mit der neuen Startseite: Ursache klären
- [ ] `npm run ausliefern`, danach Skill „posten“

## Tests beschleunigen

Gemessen am 2026-12-30: Selbsttests am Mac 3–3,5 min, Browser-Tests 10–11 min, CI 5–6 min, Webseite 1–2 min. Ziel 11–12 statt gut 20 min (geschätzt).

- [ ] 1. Testplan schärfen: Ein neuer Schalter löst nur die Apps aus, die ihn benutzen; Hilfsskripte lösen nichts aus.
      Die Kartentisch-Tests liefen bei 21 von 33 Pushes, geändert war er bei 5
- [ ] 2. Grüne Ergebnisse merken: `ausliefern` wiederholt nicht, was `pruefen` am selben Stand bestanden hat
- [ ] 3. Mac und CI gleichzeitig über einen Prüfzweig, mit eigenem ADR; ungeprüft geht weiterhin nichts live
- [ ] 4. Langsame Tests kürzen: `verlinkung` (135 s) und `hafenSzenen` (115 s) aufteilen, sechs statt vier Browser messen
- [ ] 5. Laufzeiten mitschreiben und melden, wenn ein Test deutlich langsamer wird
