# Einen Hafen anlegen oder ausbauen

Anleitung für neue und bestehende Häfen, Stand 2026-12-27. Zuerst wurden Birkholm, Bagenkop, Korshavn, Lindelse Nor und Lyø so nach Karte und Fotos ausgestaltet. Ziel: Wer den Ort
kennt, erkennt ihn vom Wasser aus wieder, und es ruckelt nicht. Woher welche Daten kommen und was geschätzt ist: `docs/data.md`.

## Was von selbst kommt, was je Hafen zu tun ist

**An einer Stelle gelöst, gilt sofort für jeden Hafen:** Nachbarboote in drei Formen ab 14 Booten (`src/view/bootsfeld.ts`, ADR 0040), gemalte Bäume
(`src/view/baumbild.ts`, ADR 0041; mit `kueste` Pinien, Zypressen, Macchia), Farbe des Meeresgrunds je Land (`src/view/grund.ts`), Sparen beim Gelände.

**Holt der Import für jeden Hafen,** abschaltbar nur mit Begründung im Eintrag (`details: false`, `baumdecke: false`):

| Was | Quelle | Nur diesen Teil neu holen |
|---|---|---|
| Hecken, Wege, Gräben, Deiche, Teiche, Bänke, Laternen | OpenStreetMap | `--nur-details` |
| Standorte der Bäume, an der Adria auch Macchia | ESA WorldCover | `--nur-baeume` |
| Einzelbäume, Wald, Gebüsch, Äcker, Strände, Palmen | OpenStreetMap | `--nur-umgebung` |
| Tonnen und Baken, Feuer | OpenStreetMap | `--nur-zeichen`, `--nur-feuer` |

Die Teilläufe lassen Stege und Boxen unberührt, auf die Tests abgestimmt sind. Ohne Hafennamen laufen sie über alle Häfen. Nach einer Änderung für alle
Häfen: Dateien vorher und nachher vergleichen (nur der gewünschte Teil darf sich ändern) und **jeden** Hafen im Bild ansehen.

**Je Hafen von Hand:** Tiefenquelle, Fahrwege, Liegeplätze, Wahrzeichen, Dächer, Häuserblocks, Farben, Kaimauern, Schiffe, Vergleich mit Fotos.

## Neuen Hafen anlegen

1. **Eintrag in `scripts/import-harbors.ts`:** `id`, `bbox`, `harbourDepth`; je nach Ort `stadt`, `felskueste`, `bloecke`. Tiefen: `ddm` (Dänische Südsee),
   `rws` (Niederlande), sonst EMODnet. Dann `npx tsx scripts/import-harbors.ts <hafen>`. Bei mehr als zwei, drei Häfen aus dem
   Länderauszug (`--auszug=`, siehe `docs/data.md`), sonst sperrt der Kartenserver.
2. **Prüfen, was die Karte auslässt oder falsch angibt:** Brücken, die nur Straßen sind (`querung`), Lichtfarben, die dem Zeichen widersprechen (`lichtFarbe`),
   Bauwerke als Relation, Festungen ohne Umriss.
3. **Eintrag in `src/hafen/plans/index.ts`:** `start`, `fairways`, `startAufgabe`, `box`, `quay`, `hinweis`, `flaggen`, `wahrzeichen`. Ein ähnlicher Hafen derselben
   Küste ist die beste Vorlage. Am Mittelmeer `kueste` und `liegen: 'muring'`; gemauerte Ufer mit `kaimauer`, sonst liegen dort Felsblöcke.
4. **Revier:** Der Hafen muss in genau einem Revier liegen. `npx tsx scripts/import-reviere.ts` neu laufen lassen, sonst bricht schon die Hafenliste ab.
5. **Rechnerisch prüfen:** überall in den Fahrwegen genug Tiefe und kein Hindernis, Liegeplätze für ein kleines, ein mittleres und ein tief gehendes Boot.
6. **Tests:** Feuer in `scripts/test-hafen.ts`, Hafen in der Liste in `scripts/test-e2e.ts`.
7. Weiter mit dem Ausbau unten, **bevor** der Hafen veröffentlicht wird.

## Bestehenden Hafen ausbauen

1. **Karte auffrischen,** wenn die Daten alt sind: Dateien des Hafens in `.cache/osm` löschen und den passenden Teillauf starten.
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

- Die ersten fünf Häfen blieben im Dezember 2026 unter 1 Mio. Dreiecken und im Mittel bei 2 bis 3,5 ms je Bild (Mac, Qualität „Schön“). Schwächere
  Rechner sind nicht gemessen; wächst die Zahl der Dreiecke deutlich, erst sparen.
- Bäume kosten je zwei Dreiecke, teuer sind Halme und feine Einzelbauten. Halme wachsen nur im Umkreis des Hafens (`src/view/landschaft.ts`).
- Das Gelände fasst gleichmäßige Flächen zu großen Feldern zusammen (`landschaft.ts`); große Ausschnitte kosten sonst Hunderttausende Dreiecke.
- Häfen mit `ferienhaeuser` zeichnen ihre Häuser in `harborView.ts`, alle anderen in `haeuser.ts`. Eine Änderung an Dächern oder Wänden muss
  meist an beide Stellen.
- Kommt ein Boot irgendwo nicht hin: Fahrwege und Tiefen prüfen, nicht Boot oder Physik anpassen.
- Bilder und Zeitmessung nicht neben einem Testlauf: Beides bremst sich gegenseitig.
- Angaben der Karte können fehlen: Code, der Wege, Hecken oder Bäume liest, muss auch ohne sie laufen (sonst bleibt der Hafen schwarz).
- Vorlagen für ein Land passen nicht überall: Häuserzeilen, Dächer und Farben je Land prüfen, sonst stehen dänische Ziegelhäuser in Dalmatien.
- Aussagen über Tempo nur mit Messung und Angabe des Rechners.

## Ostseehäfen in Deutschland, Windräder, Ausleger

- `ostsee: true` gibt deutschen Häfen Wasser, Seegras und Felder wie in Dänemark.
- `windraeder`: Standorte aus dem Länderauszug (`power=generator`, `generator:source=wind`), bis rund 5 km um den Hafen. Gebaut in `src/view/windrad.ts`; rotes Licht nachts erst ab 100 m Gesamthöhe.
- `ausleger: true`: schmale Ausleger statt Dalben, sichtbar nur mit dem Schalter `schwimmsteg` (ADR 0045). Beide Stellungen im Browser-Test `hafenAusleger`.
- Liegt ein Hafen an einer Grenze, enthält ein Länderauszug nur die eigene Küste. Für die Revierkarte beide Auszüge zusammenführen.
- Häfen an Flüssen: `binnen: true` und die Flussflächen in `auchWasser` (Kennungen aus dem Auszug), `seeTiefe` für den Fluss, `beckentiefe` für die Hafenbecken; EMODnet kennt Flüsse nicht.
- Vor dem Bau prüfen, ob eine Segelyacht mit stehendem Mast überhaupt hinkommt (feste Brücken).
