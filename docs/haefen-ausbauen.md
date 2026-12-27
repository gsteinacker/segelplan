# Einen Hafen ausbauen

So wurden Birkholm, Bagenkop, Korshavn, Lindelse Nor und Lyø nach Karte und Fotos ausgestaltet (Dezember 2026). Ziel: Wer den Ort
kennt, erkennt ihn vom Wasser aus wieder, und es ruckelt nicht. Woher welche Daten kommen und was geschätzt ist: `docs/data.md`.

## Lohnt es sich?

- **Ja:** kleine, ländliche Häfen und Ankerbuchten. Dort prägen Wege, Hecken, Teiche und einzelne Höfe das Bild.
- **Kaum:** die Adria (in der Karte ist fast nichts davon eingetragen) und größere Städte (kostet Tempo, vom Wasser aus kaum zu sehen).
- Als Nächstes sinnvoll: Stavoren, Workum und Hindeloopen (Gräben, Teiche).

## Ablauf

1. **Kartendetails holen.** In `scripts/import-harbors.ts` beim Hafen `details: true` setzen, dann
   `npx tsx scripts/import-harbors.ts --nur-details <hafen>`. Das trägt nur Hecken, Wege, Teiche und Kleinteile nach; Stege und Boxen,
   auf die Tests abgestimmt sind, bleiben.
   Sind die Ufer auf Fotos bewaldet, bei uns aber kahl: zusätzlich `baumdecke: true` (Satellitenkarte ESA WorldCover). Dann die Quelle in
   `main.ts` (`attribution`) und in der Hilfe um den Hafen ergänzen; im Bild erscheint sie von selbst.
2. **Fotos suchen.** Fremdenverkehrsseiten, Hafenseiten, Luftbilder. Sie dienen nur als Vorlage und kommen nicht in die App. Quelle und
   Lesedatum in den Kommentar am Hafen in `src/hafen/plans/index.ts`.
3. **Prägendes nachbauen**, alles in `plans/index.ts`: `wahrzeichen` (Kirche, Mühle, Turm; Lage und Grundriss aus der Karte),
   `hausfarben`, `einzelhaus` für Gebäude am Wasser, `geschosse`. Geschätzte Höhen und erfundene Farben im Kommentar so nennen.
   Fehlt mitten in einer Altstadt ein ganzes Viertel, sind es Blocks mit Innenhof (Relationen in OpenStreetMap): `bloecke: true` und `--nur-bloecke`. `pflaster` legt Asphalt
   und Pflaster in ein Hafenviertel, sonst wächst dort Gras; `fachwerk` gibt kleinen Häusern Balken und Schornsteine; `schiffe` legt Fähren und alte Segler an den Kai.
4. **Dächer prüfen.** `npx tsx scripts/hafen-daecher.ts <hafen>` zählt, was flach bliebe. `walmdach: true` gibt gewinkelten und breiten Häusern
   ein Dach; mit `geschosse: [1, 1]` (Dorf) bekommen breite Scheunen ein flacher geneigtes statt einer Plattform.
5. **Ansehen.** `npx tsx scripts/hafen-bilder.ts <hafen> "x,y,h>x,y,h" …` macht Bilder von festen Standpunkten nach `.cache/hafenbilder/`.
   Mindestens: Ansteuerung in Augenhöhe, Blick vom Liegeplatz, Ortsmitte von oben. Neben die Fotos legen.
6. **Tempo vergleichen.** `npx tsx scripts/hafen-tempo.ts <hafen>` misst gegen `origin/main`, auf ruhigem Rechner. Tempo geht vor Hübschheit.
7. **Absichern.** Prüfung in `scripts/test-hafen.ts` („Landschaft aus der Karte“), `docs/data.md` ergänzen, Eintrag in
   `src/segelschule/neues.ts` (ADR 0039), dann `npm run pruefen`.

## Richtwerte und Fallen

- Alle fünf Häfen blieben im Dezember 2026 unter 1 Mio. Dreiecken und im Mittel bei 2 bis 3,5 ms je Bild (Mac, Qualität „Schön“). Schwächere
  Rechner sind nicht gemessen; wächst die Zahl der Dreiecke deutlich, erst sparen.
- Teuer sind fein geformte Kronen und Halme, nicht Häuser. Deshalb einfache Kronen ab 900 Bäumen und Halme nur im Umkreis des Hafens
  (`src/view/landschaft.ts`).
- Das Gelände fasst gleichmäßige Flächen zu großen Feldern zusammen (`landschaft.ts`); große Ausschnitte kosten sonst Hunderttausende Dreiecke.
- Häfen mit `ferienhaeuser` zeichnen ihre Häuser in `harborView.ts`, alle anderen in `haeuser.ts`. Eine Änderung an Dächern oder Wänden muss
  meist an beide Stellen.
- Kommt ein Boot irgendwo nicht hin: Fahrwege und Tiefen prüfen, nicht Boot oder Physik anpassen.
- Bilder und Zeitmessung nicht neben einem Testlauf: Beides bremst sich gegenseitig.
