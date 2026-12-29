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
| mit `fein`: feine Höhen, fernes Ufer, ferne Feuer (ADR 0047) | Copernicus GLO-30, WorldCover, OpenStreetMap | `--nur-hoehen` |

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
5. **Rechnerisch prüfen:** [Abnahme](#abnahme-pflicht-für-jeden-hafen) unten; überall in den Fahrwegen genug Tiefe und kein Hindernis, Liegeplätze für ein kleines, ein mittleres und ein tief gehendes Boot.
6. **Tests:** Feuer in `scripts/test-hafen.ts`, Hafen in der Liste in `scripts/test-e2e.ts`.
7. Weiter mit dem Ausbau unten, **bevor** der Hafen veröffentlicht wird.

Liegt am Hafen eine besondere Fischbude, dann `BUDEN`, und das Bier der Gegend in `BIER` (`src/hafen/scherze/speisen.ts`, Regeln in `docs/plaene/scherze.md`).

## Bestehenden Hafen ausbauen

1. **Karte auffrischen,** wenn die Daten alt sind: Dateien des Hafens in `.cache/osm` löschen und den passenden Teillauf starten.
2. **Fotos suchen.** Fremdenverkehrsseiten, Hafenseiten, Luftbilder. Sie dienen nur als Vorlage und kommen nicht in die App. Quelle und
   Lesedatum in den Kommentar am Hafen in `src/hafen/plans/index.ts`.
3. **Prägendes nachbauen**, alles in `plans/index.ts`: `wahrzeichen` (Kirche, Mühle, Turm; Lage und Grundriss aus der Karte),
   `hausfarben`, `einzelhaus` für Gebäude am Wasser, `geschosse`. Geschätzte Höhen und erfundene Farben im Kommentar so nennen.
   Fehlt mitten in einer Altstadt ein ganzes Viertel, sind es Blocks mit Innenhof (Relationen in OpenStreetMap): `bloecke: true` und `--nur-bloecke`. `pflaster` legt Asphalt
   und Pflaster in ein Hafenviertel, sonst wächst dort Gras; `fachwerk` gibt kleinen Häusern Balken und Schornsteine; `schiffe` legt Fähren und alte Segler an den Kai.
4. **Dächer, Stege und Häuser im Wasser prüfen,** siehe [Abnahme](#abnahme-pflicht-für-jeden-hafen). Welcher Eintrag wo wirkt, steht unter
   [Dächer](#dächer-welcher-eintrag-wirkt-wo).
5. **Ansehen.** `npx tsx scripts/hafen-bilder.ts <hafen> "x,y,h>x,y,h" …` macht Bilder von festen Standpunkten nach `.cache/hafenbilder/`.
   Mindestens: Ansteuerung in Augenhöhe, Blick vom Liegeplatz, Ortsmitte von oben. Neben die Fotos legen.
6. **Tempo vergleichen.** `npx tsx scripts/hafen-tempo.ts <hafen>` misst gegen `origin/main`, auf ruhigem Rechner. Tempo geht vor Hübschheit. Mit `--zeiten` misst es Tag, Abend und Nacht in allen drei Grafikstufen.
7. **Absichern.** Prüfung in `scripts/test-hafen.ts` („Landschaft aus der Karte“), `docs/data.md` ergänzen, Eintrag in
   `src/segelschule/neues.ts` (ADR 0039), dann `npm run pruefen`.

## Abnahme: Pflicht für jeden Hafen

Flache Dächer, Stege ohne Land und Hochhäuser auf Pontons sind mehrfach live gegangen, weil sie nur in dieser Anleitung standen. Darum prüft sie jetzt ein Test.
**Ein Hafen ist erst fertig, wenn alle Punkte erfüllt sind:**

1. `npx tsx scripts/hafen-maengel.ts <hafen>` nennt keinen Mangel. Für neue Häfen gilt: höchstens 10 % flache Dächer (30 bis 1200 m², ohne eingetragene Flachdächer),
   kein Steg ohne Verbindung zum Land, kein Haus über 6 m im Wasser oder auf einem Steg, kein Eintrag ohne Wirkung. Mit `--streng` läuft das in `npm test` und hält den Push auf.
2. **Zwei Bilder ansehen,** nicht nur die Zahlen: schräg von oben über den Ort (rund 100 m hoch) und in Augenhöhe vom Startplatz (`scripts/hafen-bilder.ts`). Fragen dabei:
   Sehen die Dächer aus wie auf dem Foto? Haben Hallen Wohnhausfenster? Wächst Gras bis an einen Stadtkai? Steht Schilf an einer Mauer? Erkennt man die Schiffe, die den Hafen ausmachen?
3. **Prägendes abhaken:** drei bis fünf Dinge aufschreiben, an denen Ortskundige den Hafen erkennen (Schiff, Turm, Kran, Häuserzeile), und jedes im Bild wiederfinden.
   Ein Platzhalter, etwa ein roter Dampfer statt des Feuerschiffs, zählt nicht und gehört als offener Punkt in `docs/plaene/reihenfolge.md`.

**Altlasten:** Was am 2026-12-28 schon schlecht war, steht in `scripts/data/hafen-maengel.json`. Die Werte dürfen nur sinken: nach einer Verbesserung mit `--merken` nachziehen.
Einen neuen Hafen dort nie eintragen, um die Prüfung zu umgehen. Einzige Ausnahme sind Stege, die laut Foto wirklich frei liegen; dann von Hand mit `grund`.

Danach das Kachelbild für den Startbildschirm neu aufnehmen: `npx tsx scripts/startbilder.ts <hafen>` (oder `veraltet`: findet geänderte Häfen selbst). Dasselbe Foto steht groß (`segelschule/bilder/vorschau/`) beim Hafenwechsel, bis die 3D-Szene fertig ist. Der Standpunkt wird gesucht; schaut er am Ort vorbei, in `scripts/data/startbilder.json` ein `ziel` angeben (etwa die Altstadt). Neue Häfen in `ALTSTADT` oder `MARINA` (`src/hafen/startbild.ts`) einordnen.

## Dächer: welcher Eintrag wirkt wo

Rechteckige Häuser bis 13 m Breite bekommen immer ein Satteldach. Alle anderen (gewinkelt oder breiter) decken `walmFuer` und `neubau` in `src/view/haeuser.ts`, ohne Eintrag je Hafen:

| Häuser gezeichnet nach | gilt für | gewinkelte und breite Häuser |
|---|---|---|
| Kroatien (`hr`) | `land: 'HR'` | flaches Walmdach bis 1200 m² |
| Dänemark (`dk`) | `land: 'DK'` oder ohne Angabe, ohne `ferienhaeuser` | Walmdach bis 2500 m² und 18 m Höhe, oben abgeplattet |
| Deutschland (`de`) | `land: 'DE'`, ohne `ferienhaeuser` | wie Dänemark; ab 400 m² und 12 m Höhe Neubau mit echtem Flachdach und Attika |
| Farben von Hand (`harborView.ts`) | Häfen mit `ferienhaeuser` | Walmdach bis 2500 m² |
| Niederlande (`nl`) | `land: 'NL'` mit `gemessen` | Dachform aus 3DBAG |

- Nennt die Karte ein Flachdach (`umgebung.flach`), bleibt es flach.
- `fachwerk` ist der Anteil der kleinen Häuser (30 bis 260 m²) mit Balken, in Dänemark und Deutschland. Mit `hausfarben` wirkt es nur in Deutschland.
- `geschosse` gilt für **jedes** Haus bis 600 m² ohne Höhe in der Karte, auch auf Pontons: Mit `[4, 6]` wird aus einem Kassenhäuschen ein Hochhaus (Hamburg).
- Niedrige, breite Hallen (`istHalle`, über 700 m² und 16 m breit) bekommen in Deutschland und Dänemark Wände ohne Fenster und ein graues Blechdach.

## Stege und Brücken

- Der Import liest nur `man_made=pier`. **Zugangsbrücken** (`man_made=bridge`, `bridge=yes` auf Fußwegen) fehlen, darum schwimmen Pontons ohne Verbindung im Wasser. Bis
  der Import sie kennt: mit `querung` von Hand eintragen, Lage aus der Karte.
- Lücken von 1,5 bis 4 m zwischen Steg und Ufer kommen vom Vereinfachen der Umrisse. Auch sie meldet die Prüfung.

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
