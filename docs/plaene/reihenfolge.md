# Plan: offene Pakete und Erledigtes

Stand: 2026-12-29. Diese Datei ist die eine Stelle für den ganzen Plan. Oben steht, was **offen** ist, in Paketen mit einzelnen Punkten; unten, was **erledigt** ist.
Einzelheiten stehen in den verlinkten Plänen. Rückmeldungen von Nutzern gehen vor.

**So wird die Liste geführt:** Jeder Mangel und jeder Wunsch bekommt einen eigenen Punkt mit Kennung (A1, B3 …). Ein erledigter Punkt wird abgehakt, „live“ erst, wenn die Webseite
ihn ausliefert. Sind alle Punkte eines Pakets abgehakt, wandert es als eine Zeile nach unten. Was ein Paket nicht mehr schafft, zieht in ein anderes um, statt es offen zu halten.

## Überblick

| Paket | Thema | Offen | Warum jetzt |
|---|---|---|---|
| **A** | Häuser und Dächer | 0 | fertig (2026-12-28) |
| **B** | Stege, Brücken und Bauten im Wasser | 1 | B3 fertig (2026-12-31), offen B3a: zwei Stege ohne Beleg |
| **C** | Schiffe und Wahrzeichen | 7 | Feuerschiff, Schlepper, Plattboden und Fähren fertig (2026-12-28) |
| **D** | Startdialog, Hafen- und Bootswahl | 3 | seit 2026-12-28 für alle an; neue Idee D16: zum Nachbarhafen hinsegeln |
| **E** | Boden, Ufer und Landschaft | 3 | E9 bis E11, E14 und E15 fertig; E20 Nachtlichter gebaut, Reste offen |
| **F** | Häfen nach Fotos, Hafen für Hafen | 99 von 113 Häfen | nach A bis C, sonst doppelte Arbeit; [Fotoliste](fotos.md) |
| **G** | Tiefen und Strom | 5 | wartet auf den Kartendienst der BAW |
| **H** | Boote und Bedienung, Klang | 16 | |
| **I** | Üben: Lektionen und Vorführungen | 7 | |
| **J** | Tempo und ältere Geräte | 6 | begleitet alle anderen |
| **K** | Werkzeuge und Regeln | 7 | K8 zuerst: Selbsttests in der CI |
| **L** | Große Themen | 7 | einzeln entscheiden; neue Idee L7: Reviere aus der Luft |
| **M** | Wartet auf eine Antwort | 9 | M10, M11, M14 bis M16, M18, M20, M26 und M28 |
| **O** | Übungen großartig machen | 6 | O1 läuft nebenbei, der Rest als eigenes Paket |
| **P** | Wellen: Schwell in Einfahrten, Manöver bei Welle | 3 | P3 zuerst; P4 und P5 bauen darauf auf |
| **Q** | Neue Reviere: Solent, West Country, schwedische Schären, später Bornholm | 5 | Q1 Flaggen zuerst; Q2, Q3 und Q5 vor dem Einschalten der englischen Fassung |
| **N** | Englische Fassung | 7 | N1 geht sofort, der Rest nach der Entscheidung über den Startbildschirm |

**Festgelegte Folge (2026-12-28):** 1. **E** abschließen, 2. **D** ohne D16 (zum Nachbarhafen hinsegeln, später), 3. **A** Häuser und Dächer. Davor geht alles Fertige live, zusammen mit dem neuen Startbildschirm für alle.
Danach **B** und **C** (Ursachen einmal zentral beheben), dann **E20** Nachtlichter und die neuen Hafenfotos (D10), dann **F**. G, sobald der Dienst antwortet; **P** Wellen und D16 sind noch nicht eingeordnet.

## Vorgezogen: Rückmeldung eines Nutzers (2026-12-28)

- [x] **R1 Kleine Seekarte im Hafenkino zoomen:** Knöpfe + und −, Mausrad oder zwei Finger; ziehen verschiebt, ⌖ folgt wieder dem Boot. Ab dem Vergrößern werden auch die Tiefenzahlen dichter.
- [x] **R2 Zufahrt zur Dyvig:** An der ersten roten Tonne war es innerhalb des Tonnenstrichs nur 0,9 m tief, weil das 50-m-Raster die Rinne nicht kennt.
  Rinne jetzt 30 m breit und 3,5 m tief (Törnführer: rund 30 m, 3 bis 3,5 m), vorn bis an die rote Tonne. Offen: Falls es woanders war, die Stelle über 📍 teilen lassen.
- [x] **R3 Kartentisch:** Knöpfe zum Vergrößern unten links, auch im Hafenplan von Marstal (Plan D, 1 : 15 000). Vermutete Ursache: Windows mit vergrößerter Anzeige
  meldet krumme Mausradwerte, die Karte wurde dann verschoben statt vergrößert. Beim Nutzer nachfragen, ob es damit geht.

## Schalter zum Ausprobieren

Ein Link stellt den Schalter nur auf diesem Gerät um, der Browser merkt es sich. Alles zurück: [lokal](http://localhost:5173/hafenkino/?probe=aus), [live](https://auguste-von-orust.de/hafenkino/?probe=aus).

| Schalter | Was | Ein | Aus | Entscheidet |
|---|---|---|---|---|
| `enno` (aus, seit 2027-01-01) | In den Übungen leuchtet die Stelle zum Antippen (Leine, „aufnehmen“, Neutral, Rettungsring). Nach einem Fehler oder über ⋯ geht es ab dem letzten Schritt weiter: Das Boot fährt die Schritte davor im Zeitraffer, dann übernimmt man (O3, O14). Gut zu sehen in „An die Muring“ | [lokal](http://localhost:5173/hafenkino/?probe=enno), [live](https://auguste-von-orust.de/hafenkino/?probe=enno) | [lokal](http://localhost:5173/hafenkino/?probe=-enno), [live](https://auguste-von-orust.de/hafenkino/?probe=-enno) | Eigner, spätestens 2027-01-31 |
| `bootreihe` (aus, seit 2027-01-01) | Startseite: Reihe „Dein Boot“ nach „Lernen mit Enno“. Antippen wählt das Boot, man bleibt auf der Startseite | [lokal](http://localhost:5173/hafenkino/?probe=bootreihe), [live](https://auguste-von-orust.de/hafenkino/?probe=bootreihe) | [lokal](http://localhost:5173/hafenkino/?probe=-bootreihe), [live](https://auguste-von-orust.de/hafenkino/?probe=-bootreihe) | Eigner |

Die lokalen Links brauchen den laufenden Entwicklungsserver (`npm run dev`). Hafennamen in den Punkten führen zum Hafen auf der Webseite.

# Offen

## A. Häuser und Dächer

Gemeldet am 2026-12-28 an Stade und Hamburg, davor schon in Middelburg, Bagenkop, Sønderborg. Geprüft wurden alle 113 Einträge (`npx tsx scripts/hafen-maengel.ts`). Kroatien und die Niederlande
sind in Ordnung, betroffen sind **17 deutsche und 19 dänische** Einträge. Ursache: Gewinkelte und breite Häuser werden nur geneigt gedeckt, wenn ein Hafen `walmdach` trägt, und für
Deutschland gibt es keine eigene Bauweise. [Welcher Eintrag wo wirkt](../haefen-ausbauen.md#dächer-welcher-eintrag-wirkt-wo)

- [x] **A1 Bauweise Deutschland** in `src/view/haeuser.ts`: Backstein und Putz, steile Dächer, Fachwerk, eigene Fenster. Heute leihen sich 11 Häfen die niederländische, die übrigen haben keine. **Fertig 2026-12-28 für alle 21 deutschen Einträge; Farbtöne geschätzt.**
- [x] **A10 Höhe nach Grundfläche** (gemeldet 2026-12-28 an der Seebrücke [Langballigau][langballigau]): Hütte, kleines Haus, Haus mit mehreren Geschossen statt pauschal 6,5 m, gilt für alle Häfen ohne vermessene Häuser.
- [x] **A2 Walmdach als Voreinstellung** statt Eintrag je Hafen; Ausnahmen nur mit Begründung (wie bei Bäumen und Hecken). Danach Dreiecke und Tempo messen. **Fertig 2026-12-28: rund ein Drittel mehr Dreiecke, bis 27 ms mehr Aufbau.**
- [x] **A3 Deutsche Häfen durchsehen** (Anteil flach): [Hamburg][hamburg] 59 %, [Borkum][borkum] 41, [Stade][stade] 37, [Bremerhaven][bremerhaven] 36, [Vegesack][vegesack] 35, [Cuxhaven][cuxhaven] 33, [Norderney][norderney] 27, [Wedel][wedel] 22, [Glückstadt][glueckstadt] 21, [Greetsiel][greetsiel] 18, [Hörnum][hoernum] 18, [Fedderwardersiel][fedderwardersiel] 11. **Fertig 2026-12-28: höchstens 1 % flach, Hamburg 7 %.**
- [x] **A4 Dänische Häfen durchsehen:** [Marstal][marstal] 67 %, [Vordingborg][vordingborg] 60, [Sønderborg Yachthafen][soenderborg] 57, [Stubbekøbing][stubbekoebing] 55, [Femø][femoe] 55, [Svendborg][svendborg-stadt] (beide) 54, [Dybvig][dybvig] 54, [Karrebæksminde][karrebaeksminde] 51, [Middelfart Marina][middelfart-marina] 51, [Kerteminde][kerteminde] 48, [Vejrø][vejroe] 41, [Nyord][nyord] 34, [Omø][omoe] 32, [Agersø][agersoe] 30. **Fertig 2026-12-28: höchstens 1 % flach.**
- [x] **A5 Fachwerk in [Stade][stade]** wirkt nicht (`fachwerk` gilt nur für Dänemark). Mit A1 beheben. **Fertig 2026-12-28.**
- [x] **A6 Hallen, Schuppen, Silos** sehen aus wie Wohnhäuser: Fensterreihen auf Lagerhallen ([Stade][stade] Ostufer, Frederiksø in [Svendborg][svendborg-stadt], Marstaler Kai, [Vegesack][vegesack], [Norderney][norderney]). Eigene Wand und flach geneigtes Blechdach. **Fertig 2026-12-28 nach der Form (über 700 m², 16 m breit, höchstens 9 m hoch); die Nutzung kennt der Import nicht.**
- [x] **A7 Große moderne Häuser** in [Hamburg][hamburg] und [Bremerhaven][bremerhaven]: echte Flachdächer erkennen und als solche zeigen (Kante, Aufbauten), damit A2 sie nicht in Walmdächer verwandelt. **Fertig 2026-12-28 als Faustregel: ab 400 m² und 12 m Höhe.**
- [x] **A8 Speicherstadt** als Backsteinzeile, Atlantic Hotel und Columbus-Center in [Bremerhaven][bremerhaven]. **Fertig 2026-12-28:** 29 Speicherhäuser mit Kupferdächern und Winden, Sail City (86 m) und Columbus-Center. Einzelheiten geschätzt, siehe `docs/data.md`; Rest in M23.
- [x] **A9 Häuserblocks auf [Helgoland][helgoland]:** Dort stecken Gebäudeteile ineinander, erst filtern, dann `--nur-bloecke`. **Fertig 2026-12-28:** Der Import überspringt Gebäudeteile, die unter vorhandenen Häusern liegen. Auf Helgoland blieb danach nur die Schule übrig, sie wird noch nicht gezeichnet (M23).
- [x] **A11 Häuser verfeinern:** feine weiße Striche an Fensterachsen, Fassaden ohne Fenster; Ziegel aus Fotos nur in der Stufe „Hoch“, erst nach A1. **Fertig 2026-12-28:** Fenster verschwimmen in der Ferne richtig statt weiß zu werden, jede Achse hat ein Fenster. Ziegel aus Fotos nicht umgesetzt.
- [x] **A12 Große Häuser und Kirchen in Deutschland** (gemeldet am 2026-12-28 in [Stade][stade]): Kirchenschiffe und große Altstadthäuser standen als weiße Neubauten mit Flachdach da. **Fertig:** Dachform aus der Karte (`src/hafen/dachform.json`), Kirchen mit Backsteinschiff und steilem Dach.

## B. Stege, Brücken und Bauten im Wasser

149 Stege oder Steggruppen in 37 Häfen erreichen kein Land, 31 Häuser in 18 Häfen stehen hoch im Wasser. Ein Teil davon ist richtig (Pontons, Dalbenstege), das klärt B3.

- [x] **B1 Zugangsbrücken importieren** (`man_made=bridge`, `bridge=yes` auf Fußwegen): In der Karte vorhanden, vom Import ausgelassen. [Hamburg][hamburg] 53 von 62, [Gruž][gruz] 6 von 6, [Svendborg][svendborg-stadt] 4 von 5, dazu [Bremerhaven][bremerhaven], [Vegesack][vegesack], [Glückstadt][glueckstadt], [Helgoland][helgoland] je 1. Mit Tide neigt sich die Brücke. **Fertig 2026-12-28:** `scripts/import-bruecken.ts` sammelt die Wege aus den Länderauszügen und schreibt `src/hafen/bruecken.json`; Hamburg 62 → 12 lose Stege, Gruž 6 → 0. Brücken von Ufer zu Ufer bleiben weg, sie lägen auf Steghöhe quer in der Durchfahrt. Die Neigung mit der Tide fehlt noch.
- [x] **B2 Kleine Lücken schließen** (1,5 bis 4 m, vom Vereinfachen der Umrisse): [Vlieland][vlieland], [Lošinj][losinj], [Split][split], [Oudeschild][oudeschild], [Norderney][norderney], [Okuklje][okuklje], [Šipan][sipan], [Sønderborg Yachthafen][soenderborg], [Nyord][nyord], [Gelting][gelting], Teile von [Thurø Bund][thuroebund]. Im Import bis ans Ufer verlängern. **Fertig 2026-12-28** mit demselben Skript: Lücken bis 4 m bekommen ein kurzes Stück Steg.
- [x] **B3 Übrige lose Stege am Foto prüfen:** [Thurø Bund][thuroebund] 13, [Middelburg][middelburg] 7, [Rab][rab] 5, [Egernsund][egernsund], [Troense][troense], [Terschelling][terschelling], [Haringvreter][haringvreter], [Goes][goes], [Sønderborg Stadthafen][soenderborg-stadt] je 3, [Trogir][trogir], [Vlissingen][vlissingen], [Cuxhaven][cuxhaven] je 2, einzelne in [Gelting][gelting] (66, -158, 14 m lang, 15 m bis Land; gesehen 2026-12-30 beim Zusammenlegen mit Wackerballig), [Zierikzee][zierikzee], [Enkhuizen][enkhuizen], [Medemblik][medemblik], [Lemmer][lemmer-ort], [Pula][pula], [Krk][krk], [Vordingborg][vordingborg], [Stade][stade]. Wer wirklich frei liegt, kommt mit `grund` in `scripts/data/hafen-maengel.json`. **Stand 2026-12-28:** Nach B1 und B2 bleiben 24 Häfen mit wenigen losen Stegen (Liste: `npx tsx scripts/hafen-maengel.ts`); wartet auf Fotos (M20). **Fertig 2026-12-31** nach Luftbildern (Esri World Imagery) und den Fotos aus F0: Die meisten hatten sich durch Neuimporte erledigt; Zugänge in Hamburg (City-Sporthafen, Zollkanal, Elbe), Middelburg, Stade, Terschelling, Zierikzee und Cuxhaven über `scripts/data/stegzugaenge.json` (größere Lücken nur mit Beleg). Frei laut Luftbild, mit `grund`: zwei Dalbenstege in Middelburg, Wartestelle Enkhuizen, Passantensteg Haringvreter. Offen als B3a.
- [ ] **B3a Zwei lose Stege ohne Beleg:** [Trogir][trogir] (-610, 152: T-Ponton mit Booten mitten in der Bucht von Čiovo, im Luftbild nicht zu sehen) und vor der [Gelting][gelting]-Mole (66, -158: rundes Bauwerk, im Luftbild nicht zu sehen). Gibt es sie? Sonst aus dem Plan nehmen.
- [x] **B4 Hochhaus auf dem Ponton in [Hamburg][hamburg]** (bei -50, -244, 245 m²): Ohne Höhe in der Karte gibt ihm `geschosse: [4, 6]` vier bis sechs Stockwerke. Häuser im Wasser ohne Höhe überall auf ein Geschoss begrenzen, im Bild und nicht nur im Import. **Fertig 2026-12-28.**
- [x] **B5 Die übrigen 30 Häuser im Wasser:** [Flensburg][flensburg] 4, [Sønderborg Yachthafen][soenderborg] 3, [Svendborg][svendborg-stadt], [Stade][stade], [Sønderborg Stadthafen][soenderborg-stadt], [Troense][troense], [Norderney][norderney], [Langballigau][langballigau] je 2, dazu [Borkum][borkum], [Cuxhaven][cuxhaven], [Wedel][wedel], [Gelting][gelting], [Thurø Bund][thuroebund], [Karrebæksminde][karrebaeksminde], [Krk][krk], [Dubrovnik][dubrovnik]. Meist Hafenmeister, Kassenhäuschen, Badehäuser: niedrig zeigen. **Fertig 2026-12-28:** ohne Höhe in der Karte ein Geschoss (3,4 m).
- [x] **B6 Häuser über dem Wasser** auf Pfahlrost statt schwebend. **Fertig 2026-12-28:** Pfähle alle 2,5 m unter jeder Wand über Wasser (`hausPfaehle`).
- [x] **B7 Schwimmstege ohne Tide** je Hafen nach Fotos (`schwimmstege`), sonst stehen sie auf festen Pfählen. **Stand 2026-12-28:** Karte ausgewertet; Zaklopatica und Vinogradišće schwimmen. Gemischte Häfen (Vrsar 12 von 25, [Gruž][gruz] 8 von 95, Quellental 8 von 29) brauchen die Angabe je Steg statt je Hafen. **Fertig 2026-12-28:** je Steg aus `floating=yes` (`scripts/import-schwimmstege.ts`), einzelne Schwimmstege in 25 Häfen. Wo die Karte schweigt, bleiben feste Pfähle, bis ein Foto etwas anderes zeigt.
- [x] **B8 Molen aus Holz:** [Material prüfen](haefen-angleichen.md#molen-material-aus-der-karte) in Wyk, [Svendborg][svendborg-stadt], [Rab][rab], [Birkholm][birkholm], [Sønderborg Stadthafen][soenderborg-stadt]. **Stand 2026-12-28:** Svendborg 14 Molen aus Stein und Rab Mauerwerk laut Karte, passt so. Zu [Birkholm][birkholm] und [Sønderborg Stadthafen][soenderborg-stadt] schweigt die Karte (M20). **Erledigt laut Rückmeldung vom 2026-12-29.**

## C. Schiffe und Wahrzeichen

- [x] **C1 Feuerschiff im City-Sporthafen [Hamburg][hamburg]:** Dort liegt nur ein roter Dampfer mit Schornstein als Platzhalter. Eigene Schiffsform mit Laternenmast, nach Fotos. **Fertig 2026-12-28:** LV 13 mit Laternenturm.
- [ ] **C2 Prägendes je Hafen abhaken** (Schritt 3 der [Abnahme](../haefen-ausbauen.md#abnahme-pflicht-für-jeden-hafen)), zuerst in den neuen Revieren Elbe und Weser und Flensburger Förde.
  Erledigt am 2026-12-29: Greundiek, Tretkran und Bockwindmühle in Stade, Elbe 1 in Cuxhaven, U-Boot in Bremerhaven, Wassertürme in Glückstadt und Vegesack, Nordertor und Hafenkran in Flensburg.
  **Dazu (2026-12-29), nach Fotos:** Kompagnietor in Flensburg, Molenfeuer und Wiebke-Kruse-Turm in Glückstadt, Oder-Haffkahn „Emma“ in Bremerhaven (Dreimaster, kein Betonschiff, wie hier früher stand), Leitstand am Naviduct.
  Offen: Höhen und Farben der übrigen Bauten nach Fotos (geschätzt), die rot-weißen Richtfeuer der Fähre nördlich von Glückstadt (21 und 33 m, außerhalb des Ausschnitts), danach die übrigen Reviere.
- [x] **C3 Platzhalter ersetzen:** Schlepper und Museumsschiffe in [Bremerhaven][bremerhaven], Segler im [Museumshafen Flensburg][flensburg-museum], „Bonavista“ in [Marstal][marstal] (Maße fehlen). **Fertig 2026-12-28:** Schlepper Wal, Rau IX, Welle, Seefalke, Feuerschiff Elbe 3; sieben Boote in Flensburg; Bonavista mit geschätzten Maßen (M24). Nicht gebaut: U-Boot Wilhelm Bauer und vier kleinere.
- [x] **C4 Plattbodenschiffe** in [Enkhuizen][enkhuizen] und [Hoorn][hoorn]; Fähren in [Terschelling][terschelling], [Vlieland][vlieland], [Norderney][norderney], [Hvar][hvar], [Rab][rab], [Ærøskøbing][aeroeskoebing]. **Stand 2026-12-28:** 14 Plattbodenschiffe und die Fähren sind da, seit 2026-12-29 auch in Vlieland (F20).
- [ ] **C4a Weserfähre Vegesack–Lemwerder**: pendelt in [Vegesack][vegesack], wartet am Anleger, bis der Weg frei ist. Offen: Anleger in Lemwerder, Maße und Farben sind geschätzt; ein Foto der Fähre würde helfen.
- [x] **C4b Werft und Liegeplätze in [Svendborg][svendborg-stadt]** (gemeldet 2026-12-28): Auf Frederiksø fehlen die Werften (Ring-Andersen mit Helling, Dock und alten Holzschiffen; Petersen & Sørensen mit Schwimmdocks), und an den Stegen macht man in Wirklichkeit anders fest als bei uns.
  Baustein `werft` steht (`src/view/werft.ts`). Quellen zum Auswerten: [Lageplan mit Docks](https://www.trafikstyrelsen.dk/Media/638839287488300097/Bilag%207%20-%20Situationsplan%20med%20positionsnumre%20og%20udvidelse%20af%20dokke%20-%201-750.PDF), [Hafenkarte 2021 mit Kais für Sportboote](https://www.trafikstyrelsen.dk/media/18515/svendborghavn_kort_sommer2021.pdf). Festmachen (Dalben, Bojen, Ausleger, längsseits) ist noch nicht belegt. **Fertig 2026-12-28** nach dem Hafenplan „Sommer 2021“, dem Lageplan der Werft und Fotos: zwei große Schwimmdocks mit Kränen, Betondalben, das kleine Dock und alte Segler bei Ring-Andersen, Hallen ohne Fenster, gepflasterter Werfthof;
  am langen Steg liegt man längsseits, Boxen mit Dalben nur vor der Altstadt, in der Nordwestecke und an den Querstegen. Dazu geneigte Dächer: 17 statt 959 falsche Flachdächer. Offen: das dritte, 2025 genehmigte Dock (180 m), Dächer in den übrigen Häfen (A2).
- [x] **C8 Seehafen am Horizont** (Wunsch vom 2026-12-28): [Bremerhaven][bremerhaven] mit Stromkaje (44 Containerbrücken), Stapeln, Hallen, Containerschiffen, Kreuzfahrtschiff und Autotransporter, 1 bis 7 km entfernt (`src/view/seehafen.ts`). **Fertig 2026-12-28.** Danach möglich: Waltershof in [Hamburg][hamburg].
- [x] **C9 Startplatz vor der Stromkaje** (entschieden 2026-12-29, früher M25): eigener Ort [Stromkaje](https://auguste-von-orust.de/hafenkino/?hafen=stromkaje) nur zum freien Fahren. Kaje, Container, Brücken, Fender und Hubwagen aus der Nähe gebaut (`src/view/seehafenNah.ts`), Schiffe sind Hindernisse und nehmen den Wind weg. **Fertig 2026-12-29.** Offen: Tempo auf einem Smartphone (mit C7b).
- [ ] **C4c Weitere Schleusen** (Frage vom 2026-12-28; bisher Lemmer, Bremerhaven, die Übungsschleuse und seit 2026-12-28 [Stavoren][stavoren], Nordkammer der Johan Frisosluis). In Stavoren offen: die gebogene Südkammer von 2014 (einzelne Tore, andere Bauart), die alte Seeschleuse, Aussehen von Brücken und Schleusenhaus nach Fotos. Schon im Bild unserer Häfen laut OpenStreetMap: [Vlissingen][vlissingen], [Workum][workum], [Medemblik][medemblik] (Westerhavensluis),
  [Hindeloopen][hindeloopen], [Middelburg][middelburg], [Glückstadt][glueckstadt]; Rolle für Sportboote jeweils prüfen. Ebenso [Lemmer][lemmer-ort] (Riensluis), [Enkhuizen][enkhuizen] (zwei ohne Namen in der Karte), Stade (Holzhafen), Cuxhaven (Seeschleuse am Fischereihafen).
  Knapp außerhalb: Enkhuizen (Naviduct und Krabbersgatsluis), Veere (Grote und Kleine Sluis, Kanal nach Middelburg), Lemmer (Prinses Margrietsluis), Vlissingen (große und kleine Seeschleuse), Workum (Zeesluis), Medemblik (Overlekersluis), Hooksiel,
  Vegesack (Lesumsperrwerk), Bremerhaven (Kaiser-, Nord- und Fischereihafenschleuse).
  Neue Orte, Niederlande: Kornwerderzand, Den Oever. Jade und Ostfriesland: Harlesiel, Wilhelmshaven, Mariensiel, Emden (Große Seeschleuse, Nesserlander, Borssumer und Kesselschleuse), Oldersum, Leysiel/Greetsiel. Ems und Leda: Leer, Weener, Papenburg.
  Weser und Hunte: Elsfleth, Oldenburg, Bremen (Oslebshausen, Hemelingen). Elbe und Nord-Ostsee-Kanal: Brunsbüttel, Otterndorf (Hadelner Kanal), Gieselau, Kasenort (Stör). Eider und Husum: Friedrichstadt, Nordfeld, Lexfähre, Husum (Sperrwerk).
  **Hooksiel fertig (2026-12-29):** eigener Ort [Außenhafen](https://auguste-von-orust.de/hafenkino/?hafen=hooksiel-aussen) mit Vorhafen, Seeschleuse, Brücke der Bäderstraße, Hooksmeer und Werft. Offen: Brücke, Schleusenhaus und Schwimmstege in der Kammer nach Fotos, Tide im Vorhafen.
  **Vlissingen fertig (2026-12-29):** eigener Ort [Schleuse](https://auguste-von-orust.de/hafenkino/?hafen=vlissingen-sluis) mit Buitenhaven, kleiner Kammer, Kanal und Yachthafen Schelde. Offen: große Kammer mit Berufsschifffahrt, Laufstege auf den Toren, Fähre nach Breskens, Tide im Buitenhaven, Wasserstände belegen.
  **Enkhuizen fertig (2026-12-29):** eigener Ort [Naviduct](https://auguste-von-orust.de/hafenkino/?hafen=enkhuizen-naviduct) mit Westkammer, Krabbersgat, Krabbershaven und Buyshaven. Offen: die Straße N307 im Einschnitt unter der Schleuse (das Kennzeichen des Bauwerks, noch nicht zu sehen), Ostkammer. Die Wartestege stehen laut Luftbild wirklich frei im Wasser.
  Tore in Hoorn und Zierikzee sind Sperrtore und stehen meist offen.
- [ ] **C5 Kirchtürme und Höhen** in der Förde, in [Middelfart][middelfart] und an der Elbe sind geschätzt: nach Fotos prüfen.
  **Stand 2026-12-29:** an OpenStreetMap, Wikipedia und Tourismusseiten geprüft. Belegt und richtig: Hamburg (Michel, St. Petri, St. Katharinen), St. Nikolai Flensburg, St. Cosmae Stade, Glückstadt, Ritzebüttel, Wasser- und Radarturm Cuxhaven. Neu: Rathausturm (112 m), Ruine St. Nikolai (147 m) und St. Jacobi (125 m) in Hamburg, Wasserturm Mürwik (37,5 m).
  Weiter geschätzt, weil keine Quelle eine Höhe nennt: St. Marien und St. Jürgen Flensburg, St. Wilhadi Stade, Sankt Marie Sønderborg, Sankt Nicolai Middelfart, Windsemaphor Cuxhaven (Zeiger in rund 10 m, bei uns 18 m hoch). Ein Foto mit Nachbarhaus genügt.
  Stand 2026-12-28 (C2/C5): Große Kirche Bremerhaven (86 m), Stadtkirche Glückstadt (53 m), Hapag-Turm Cuxhaven (37 m), Radarturm Vegesack (40 m), Schiffertorsmühle Stade, Seenotrettungskreuzer und Löschboot in Vegesack.
  Es fehlen: Gaffelschoner Hermine in Cuxhaven (ihr Liegeplatz ist in der Karte Land), Greundiek in Stade (liegt genau am Liegeplatz der Aufgabe „am Westkai“, der müsste umziehen), Feuerschiff Elbe 1 in Cuxhaven (Lage am Kai und Maße), U-Boot Wilhelm Bauer (eigene Form), Tretkran und Bockwindmühle Stade (eigene Form),
  Wassertürme Glückstadt und Vegesack (Höhe nicht gefunden), Nordertor und Hafenkran Flensburg; die Adria ist durchgesehen (22 Häfen, 2026-12-29), dort kamen das Leuchtturm-Denkmal in Split und der Uhrturm in Hvar dazu, es fehlt nur der Glockenturm der Kreuzkirche in Gruž. Dänemark und Holland sind durchgesehen (13 Häfen, 2026-12-29), dort fehlen nur Wasserturm Marstal und Den Blå Kirke in Svendborg. Für beide und für die Kreuzkirche in Gruž war weder Foto noch Höhe zu finden (gesucht 2026-12-29), sie warten auf ein Foto. Die Oosterpoort in Hoorn steht durch die vermessenen Häuser schon in passender Form da und ist vom Hafen aus nicht zu sehen.
- [x] **C6 Große Schiffe in Fahrt** auf Elbe und Weser mit Schwell: für alle an, Schalter `verkehr` ausgebaut (entschieden 2026-12-29).
- [x] **C7 Passierende Schiffe** beim freien Fahren, höchstens zwei zugleich (`src/hafen/verkehr.ts`, Fahrwege in `VERKEHR` in `src/hafen/plans/index.ts`): für alle an (2026-12-29).
- [x] **C7a Weitere Häfen mit Verkehr** (2026-12-29): 33 Häfen dazu, darunter Middelfart, Kerteminde, Helgoland, Borkum, Hörnum, Terschelling, Stavoren, Hoorn, Rovinj, Hvar, Dubrovnik. Ohne Verkehr bleiben Ankerbuchten und Häfen, vor denen kein tiefes, freies Wasser durchs Bild läuft; dazu Sønderborg Stadthafen (die Schiffe führen durch die geschlossene Klappbrücke), Trogir (feste Brücke), Pula (Bucht ohne Ausgang) und Gelting (zu flach).
- [ ] **C7b Bildzeit mit Verkehr auf einem Telefon messen** (Hinweistexte, Hilfe und „Was ist neu?“ sind seit 2026-12-29 angepasst).
- [x] **C7c Verkehr auch in Aufgaben?** Entschieden am 2026-12-29: erstmal nicht, die Übung bleibt gleich.
- [x] **D1 Bootsauswahl** mit Bildern, Bootsseite mit gemessenen Balken
- [x] **D2 Startseite** mit Fotokacheln: letzte Fahrt, Törns und Aufgaben, alle Reviere
- [x] **D3 Törns und Aufgaben:** Vorrat über 100 plus alle Lektionen, „Neu mischen“
- [x] **D4 Revier geöffnet:** Karte, Fotokacheln, Filter Altstadt, Ankern, Marina
- [x] **D5 Fotos aller Häfen** aus dem Spiel (`scripts/startbilder.ts`)
- [x] **D6 Leiste im Hafen:** Ort, Boot, Wind, Tag, Aufgabe
- [x] **D7 Suche** ohne Sonderzeichen
- [x] **D8 Querformat und Rechner**
- [ ] **D9 Auf echtem iPhone und Tablet prüfen.** Ton auf dem iPhone vom Nutzer bestätigt am 2026-12-29. Vorstufe steht seit 2026-12-28: `npx tsx scripts/safari-simulator.ts` öffnet die App in echtem Safari im Simulator, macht Bilder und meldet, was herausragt oder abgeschnitten ist (`--geraet="iPad …"`).
  Neue Startseite auf dem iPhone vom Eigner abgenommen am 2026-12-31. Offen: Tablet und Querformat auf dem echten Gerät, alle Fenster (N1) und Vorführungen (O1). Tempo, Wärme und Speichergrenzen zeigt nur das echte Gerät.
- [x] **D15 Kartentisch auf dem Smartphone** (2026-12-28): Das Feedback-Zeichen liegt nicht mehr über „Aufgaben“, die Leiste rollt und läuft rechts weich aus. Auf Touchgeräten nennen „Boje über Bord“ und „Rettungsring werfen“ keine Tasten mehr.
- [x] **D10 Bilder neu aufnehmen** (2026-12-29, alle 115; das Boot steht nicht mehr in Stegen oder Steinen), sobald Dächer (A) und Stege (B) stimmen.
- [x] **D19 Kopfleiste** (Wunsch vom 2026-12-31): in allen drei Apps das Logo ganz links, das Menü ☰ ganz rechts; auf dem Smartphone im Hafenkino ist das Logo wieder da.
- [x] **D11 Zurück-Taste des Browsers** geht eine Ebene zurück, statt die Seite zu verlassen (2026-12-28).
- [x] **D12 Datenschutzseite** nennt seit 2026-12-28 alles, was die Apps im Browser speichern.
- [x] **D17 Kopfleiste bei mittlerer Breite:** Bei 900 px liegt der Schriftzug „Hafenkino“ unter dem Knopf „Von oben“ (gesehen 2026-12-28). **Behoben 2026-12-28:** Bis 1020 px bleibt nur der Anker stehen.
- [ ] **D16 Zum Nachbarhafen hinsegeln** (Idee vom 2026-12-28): Vor Flensburg liegen rechter Hand gleich mehrere Häfen. Über dem Ufer steht dort ein kleines Schild mit Name und Entfernung; ein Klick, und das Boot segelt in wenigen Sekunden hin.
  - Peilung und Entfernung folgen aus dem Bezugspunkt jedes Hafenplans (`origin`), also ohne neue Daten. Häfen mit gemeinsamem Plan (Flensburg Hafenspitze und Museumshafen) wechseln ohne Laden.
  - Fahrt im Zeitraffer: Boot dreht auf den Kurs, Ufer zieht vorbei, der neue Hafen lädt währenddessen, Ankunft vor der Einfahrt mit gleichem Boot, Wind und Licht. Dauert das Laden länger, fährt man einfach weiter statt zu ruckeln.
  - Weg über Wasser statt quer über Land: einfache Wegpunkte je Nachbarpaar, sonst Überblendung wie bei der Tageszeit. Nur Bild, keine Physik.
  - Klären: höchstens drei Schilder, nur in Blickrichtung und nur beim freien Fahren; ausblendbar; auf dem Smartphone groß genug zum Tippen; Rückfrage nur, wenn Leinen fest sind oder eine Aufgabe läuft; „Bewegung reduzieren“ überblendet nur. Zurück-Taste führt in den vorigen Hafen.
  - Erst als Prototyp hinter einem Schalter in der Flensburger Förde, dann Dänische Südsee.
- [x] **D13 Einordnung Altstadt oder Marina** durchgesehen (2026-12-28): Egernsund, Milna, Maslinica, Oudeschild, Vlieland, Terschelling, Norderney und Hooksiel kamen zu „Marina“.
- [x] **D14 Revierkacheln heller** (Wunsch vom 2026-12-28, Auswahl offen): Heute dunkle Karte auf dunkler Fläche mit dunklem Grund. Drei Entwürfe als Bild zeigen, dann einen bauen, alles hinter dem Schalter `startbild`: **Entwürfe gezeigt 2026-12-28** (breit und iPhone-Größe), Empfehlung nach den Bildern jetzt C; gewählt am selben Tag: **B**. Eingebaut hinter `startbild`; nachts bleibt alles dunkel. Offen: Safaris Leiste am unteren Rand bleibt auch am Tag dunkel.
- [ ] **D18 Neuigkeiten als eigene Seite** (Wunsch vom 2026-12-31, [Plan](hafenkino-start.md#5-neuigkeiten-wohin-und-wie-zurück)): Liste aus der Segelschule herauslösen nach `/neues/`, filterbar nach App (`?app=hafenkino`), aus Segelschule, Hafenkino, Kartentisch und Segelplan gefiltert verlinkt, mit „‹ Zurück zu …“ dorthin, woher man kam. Dabei die Segelschule überarbeiten. Bis dahin die kleine Lösung (Rücklink per `?von=`).
  - **A Foto mit kleiner Karte:** das schönste Hafenbild des Reviers in voller Farbe, oben rechts eine helle Seekarte als Medaillon, Name auf einem schmalen hellen Band statt auf dunklem Verlauf.
  - **B Helle Seekarte:** Kacheln wie eine Papierseekarte (Land sandgelb, Flachwasser hellblau, Tiefwasser fast weiß, Häfen als Punkte in Magenta), dunkle Schrift.
  - **C Gezeichnete Postkarte:** je Revier ein Motiv in kräftigen Farben, z. B. Steilküste und Leuchtturm, Wattpriel, Kirchturm und Zypressen.
  - Dazu bei allen dreien den Grund der Seite prüfen: tags hell (Himmel, Sand), nachts dunkel wie bisher.

## E. Boden, Ufer und Landschaft

- [x] **E1 Pflaster am Stadtkai** (2026-12-28): Wo `stadtkai` Poller setzt, liegt von selbst ein rund 12 m breiter Pflasterstreifen; [Hamburg][hamburg] und [Bremerhaven][bremerhaven] haben ganze Viertel in `pflaster`.
- [x] **E2 Übergroßes Schilf an der Kaimauer** in [Vegesack][vegesack]: `naturufer` darf an gemauerten Ufern nichts pflanzen. Auch an den Steinkanten in Femø, Karrebæksminde, Kerteminde, Nyord, Bagenkop, Marstal, Svendborg, Goes, Lemmer und Veere (Kachelbilder vom 2026-12-28). **Fertig 2026-12-28:** Es war das hohe Gras der Feldwege; es hält jetzt 30 m Abstand zu Häusern, Stegen und Pollern. Übrig sind einzelne Halme auf der Außenmole von Bagenkop.
- [x] **E3 Altstadtpflaster** (2026-12-28: Straßen in dichter Bebauung gepflastert statt Kies, im Norden Granit, an der Adria Kalksteinplatten; Beläge nach Faustregel, nicht aus der Karte) in [Ærøskøbing][aeroeskoebing] und [Svendborg][svendborg-stadt]; heller Kalkstein in [Rovinj][rovinj], [Krk][krk], [Rab][rab], [Trogir][trogir], [Hvar][hvar].
- [x] **E4 Promenaden** in [Pula][pula], [Rovinj][rovinj], [Mali Lošinj][losinj], [Split][split], [Trogir][trogir], [Hvar][hvar] (2026-12-28, `src/view/promenade.ts`, an der Adria aus hellem Kalkstein).
- [ ] **E5 Hausfarben der Adria** (Stand 2026-12-28: Rovinj, Krk und Trogir nach Fotos; für die übrigen Orte fehlen Tageslichtfotos, die Bildersuche war überlastet) nach Fotos, auch für Häuserzeilen; Hafengebäude auf [Norderney][norderney], [Hooksiel][hooksiel], [Borkum][borkum], [Helgoland][helgoland].
- [x] **E6 Windräder** drehen sich nach dem Wind und stehen bei Flaute (2026-12-28). Größe meist geschätzt.
- [x] **E7 Boote an Kanalufern** (2026-12-28: vor den Klappbrücken in Egernsund und im Stadthafen Sønderborg warten bis zu zwei Boote, fahren mit durch und machen dahinter fest, wie schon in Lemmer; Medemblik Oosterhaven und Hoorn Binnenhaven belegt; Zierikzee ist schon voll, Enkhuizens Stadthäfen liegen über 700 m vom Liegeplatz, für Workum und Stavoren keine Liegeerlaubnis gefunden; Middelburg bleibt: Binnenhafen ist voll, an der Loskade liegen Sportboote nur ab 15 m und vorübergehend) bei „voll“ in [Medemblik][medemblik], [Enkhuizen][enkhuizen], [Hoorn][hoorn], [Zierikzee][zierikzee], [Workum][workum], [Stavoren][stavoren]: erst prüfen, wo man liegen darf. Mehr Boote vor Klappbrücken, [Middelburg][middelburg] voller.
- [x] **E8 Kleinteile, Segeltuch und Metall** (2026-12-28: Segel scheinen gegen die Sonne durch und haben Nähte und Falten, Mast und Baum sind matter, Rettungsringe und Leitern an Kaimauern in 77 von 113 Einträgen, `rettung` in `src/view/kleinteile.ts`, Orte erfunden); Dämmerung siehe E15; [Fotorealismus](fotorealismus.md).
- [x] **E9 Gelände nach feinen Höhen** (gemeldet 2026-12-28 für die [Ochseninseln][ochseninseln]): Die Höhen kommen aus einem Meeresboden-Raster mit rund 115 m groben Blöcken, dazu flacht der Import die ersten 25 bis 100 m am Ufer ab.
  Folge: Store Okseø ist 7 statt 18 m hoch, Steilufer fehlen, am Festland stehen Treppenstufen. Lösung: Copernicus GLO-30 (30 m, frei). Erst Ochseninseln, dann die übrige Förde, danach alle Häfen mit `stadt` oder `steil`.
  **Stand 2026-12-28:** Flensburger Förde, alle dänischen Häfen, Elbe, Weser, deutsche Nordsee und Adria fertig; es fehlen die Niederlande (Länderauszug), als Nächstes die anderen Reviere ([ADR 0047](../adr/0047-fernes-ufer-und-ferne-feuer.md)).
- [x] **E10 Ufer und Hintergrund, wo man nicht hinfährt** (Wunsch vom 2026-12-28): mehr Struktur, Wald, Felder, Häuser statt glatter Flächen. Erst an der Förde, dann alle Häfen durchsehen. **Stand 2026-12-28:** Flensburger Förde, alle dänischen Häfen, Elbe, Weser, deutsche Nordsee, Adria und Niederlande fertig, damit alle Häfen.
- [x] **E11 Echte Feuer im Umkreis bei Nacht** (Wunsch vom 2026-12-28): Bisher kommen nur Feuer aus dem Hafenausschnitt mit, an den [Ochseninseln][ochseninseln] keines. In der Karte stehen allein für die Förde 72:
  Richtfeuer Rinkenæs, Skodsbøl, Lågemade, Egernsund und Gråsten, Holnis, Kegnæs, Kielseng und die Leuchttonnen. Erst die Förde, dann die anderen Reviere. Für Kalkgrund fehlt in der Karte die Kennung. **Stand 2026-12-28:** Flensburger Förde, alle dänischen Häfen, Elbe, Weser, deutsche Nordsee, Adria und Niederlande fertig, damit alle Häfen.
- [x] **E13 Vegesack: Häuser und Werften in Lemwerder** am anderen Weserufer fehlen. Der Länderauszug für Bremen endet am Fluss, der Auszug für Niedersachsen muss dazu. **Fertig 2026-12-28:** Import aus zwei Auszügen, 382 Häuser und 4 Stege mehr; große Werkhallen ohne Fenster (`werkhalle` in `src/view/haeuser.ts`), auch in anderen Häfen außerhalb Kroatiens. Die Stege drüben sind leer, weil dort im Modell der Strom setzt.
- [x] **E14 Fehler: Die Sonne steht im Nordosten** (gemeldet 2026-12-28), 32° hoch, fest in `src/view/scene.ts` (`sunDir`). Dort steht sie bei uns nie so hoch. Richtig wäre Süden bis Südwesten, etwa 210° und 35 bis 40° hoch.
  Betrifft Schatten, Glitzern auf dem Wasser, Himmel und Wolken; danach alle Kachelbilder und Bildschirmfotos neu. Der Segelplan nutzt dieselbe Szene, dort ebenso prüfen. Passt zu E15 (Abend): Sonnenstand gleich je Tageszeit einstellbar machen. **Fertig 2026-12-28:** 210°, 40° hoch (`src/view/tageszeit.ts`), auch die Schatten. Der Segelplan kennt keine Himmelsrichtung und behält sein Licht.
- [x] **E15 Tageszeit „Abend“** (Idee vom 2026-12-28) neben Tag und Nacht: tiefstehende Sonne im Westen, Abendrot, warmes Licht auf Häusern und Segeln, lange Schatten, Glitzerbahn auf dem Wasser, erste Lichter in den Fenstern.
  Nach E14, denn beides braucht einen einstellbaren Sonnenstand. Auch als Link teilbar; gute Vorlage für Werbebilder. Tempo auf älteren Geräten messen. **Fertig 2026-12-28:** 250°, 10° hoch, seit demselben Tag Voreinstellung beim freien Fahren (`ZEIT_VORGABE`); andere Zeiten stehen als `&zeit=tag` oder `&zeit=nacht` im Link.
- [ ] **E20 Nachts mit realistischen Lichtern, in allen Häfen** (Wunsch vom 2026-12-28). **Gebaut 2026-12-28:** Laternen, beleuchtete Wege und Lokale aus OpenStreetMap in 108 Häfen, wo die Karte schweigt geschätzt; Leuchten auf den Stegen der Marinas,
  Holzstege und fünf Ankerbuchten dunkel; Decklichter und erleuchtete Fenster auf Schiffen am Kai, Laterne auf Feuerschiffen, Licht auf Containerschiffen und Kreuzfahrtschiff in [Bremerhaven][bremerhaven]; Wahrzeichen nur angestrahlt, wo belegt
  (Quellen in `docs/data.md`). Höchstens 1090 Lampen je Hafen, in einem Punktnetz. Rot und Grün bleiben Feuern, Seitenlichtern und Hinderniskennlichtern vorbehalten. **Offen:**
  1. 16 Häfen haben kein eigenes Feuer im Ausschnitt; gegen das Leuchtfeuerverzeichnis prüfen. Auch in der Umgebung keins: [Greetsiel][greetsiel], [Hooksiel][hooksiel], [Stade][stade], [Goes][goes], [Middelburg][middelburg], [Lopud][lopud], Polače, Vinogradišće.
     Nur ferne: Brouwershaven, [Birkholm][birkholm], Ochseninseln, Lindelse Nor, [Stiniva][stiniva], Lučice, Krivica, Balvanida.
  2. Split: bessere Quelle für die Anstrahlung von Turm und Palast. Weitere Kirchen und Museumsschiffe mit Lichterkette, sobald ein Nachtfoto sie belegt.
  3. Der Hinweis zu den Feuern in der App nennt die Laternen noch erfunden (`quelleFeuer` in `src/hafen/main.ts`).

  Fahrende Schiffe siehe C7.
- [ ] **E16 Tempo je Tageszeit prüfen** (gewünscht 2026-12-28): Tag, Abend und Nacht nacheinander in denselben Häfen messen (Bildzeit, langsamste 5 %, Ladezeit, Dauer des Umschaltens), in allen drei Stufen,
  dazu iPhone-Simulator und möglichst ein älteres Tablet. `scripts/hafen-tempo.ts` bekommt dafür `--zeit=`. Vorab gemessen, nur Stufe des Skripts und nur am Mac: Abend jetzt gegen Tag vorher in Dubrovnik und
  Sønderborg ohne Unterschied (3,9 bis 4,1 gegen 3,9 bis 4,8 ms, 2,5 gegen 2,5 bis 2,6 ms je Bild).
  **Mac gemessen 2026-12-28** (`hafen-tempo.ts --zeiten`, Dubrovnik und Terschelling, drei Stufen): Abend wie Tag oder schneller, Nacht meist schneller (Stufe Hoch: Tag 3,8 bis 4,7, Abend 3,3 bis 4,0, Nacht 2,4 bis 3,2 ms je Bild).
  Das erste Umschalten auf Nacht braucht einmalig 0,2 bis 2,2 s; das verdeckt die Überblendung. **Safari im iPhone-Simulator** (`safari-simulator.ts --tempo=`): in allen Stufen und Zeiten 60 Bilder je Sekunde, Rechenzeit 1,4 bis 4,6 ms je Bild. Das allererste Umschalten auf Nacht dauerte dort bis 13,7 s (Dubrovnik, Stufe Einfach), danach 0,2 bis 1,6 s.
  **Behoben 2026-12-28** (auch auf anderen Geräten gemeldet): Mit den Laternen, dem Schatten und auf „Einfach“ mit dem Dunst änderte sich der Aufbau aller Zeichenprogramme, 43 bis 48 wurden neu übersetzt. Jetzt bleiben Lichter und Dunst gleich gebaut, es sind noch 9 bis 11; im Simulator Nacht 0,03 statt 13,7 s.
  Netz und Umfang gemessen: 0,6 bis 1 MB je Hafen, rund 60 Programme und 0,6 bis 1 Mio. Dreiecke. Offen: ein echtes älteres Tablet; weniger Programme beim Laden (E19).
- [x] **E19 Weniger Zeichenprogramme beim Laden** (aus E16): rund 60 je Hafen bei 130 bis 200 Materialien; ähnliche zusammenlegen, dann startet ein Hafen auf langsamen Geräten schneller.
  **Stand 2026-12-28:** Zusammenlegen bringt wenig, die Paare unterscheiden sich in Nötigem (Durchsicht, Eckfarben, Rauheit). Stattdessen: Programme werden nebeneinander übersetzt, der Überblick wartet nicht mehr auf das erste 3D-Bild
  (auf vierfach gebremstem Mac rund 25 % früher da; längster Halt beim ersten Bild in Trogir 960 → 340 ms), Belegung rechnet in 55 % der Zeit bei gleichem Ergebnis, beim Hafenwechsel steht sofort das Foto des Hafens (Wunsch).
  Im Überblick kommen Daten und Foto des letzten Hafens still vorab. Ihn dort schon aufzubauen ist verworfen: Der Aufbau hielte auf langsamen Geräten den Überblick sekundenlang an.
  Gelände vorberechnen ist verworfen: Es braucht rund 0,26 von 0,7 s Aufbau in Trogir (Mac), die das Vorschaufoto verdeckt; die Daten je Hafen würden dafür größer. **Fertig 2026-12-28.**
- [x] **E12 Typische Pflanzen je Region** (2026-12-28, `src/view/kuestenleben.ts`): Oleander und Agaven an der Adria, Kartoffelrosen an Strand und Dünen der Nordsee, Schafe auf den Deichen; Strandhafer gab es schon ([Tabelle](hafenkino-ideen.md#typische-bepflanzung-je-region)).

## F. Häfen nach Fotos, Hafen für Hafen

Ablauf: [Nach Fotos überarbeiten](haefen-angleichen.md#überarbeitung-nach-fotos-und-beschreibungen). **Stand 2026-12-28:** 14 von 113 Häfen fertig: Birkholm, Bagenkop, Korshavn, Lindelse Nor, Lyø, Dyvig, Troense,
Thurø Bund, Ærøskøbing, Faaborg (beide), Sønderborg Stadthafen, Ochseninseln, Langballigau. Für die übrigen 99 sind Fotos nützlich: [Fotoliste](fotos.md) mit den Motiven, die am meisten helfen.

A bis C haben in allen Häfen schon erledigt: landestypische Dächer und Farben, Zugänge zu den Stegen, Pfähle, Museumsschiffe und Fähren. In F bleibt je Hafen: Häuserzeile am Wasser, Kaikante, Hafengebäude, das eine Besondere.
Wo eigene Fotos fehlen, sucht der Durchgang frei zugängliche Bilder; ohne brauchbare Vorlage bleibt der Punkt offen, statt etwas zu erfinden.

### F0 Abhakliste: Häfen nach den gesammelten Fotos

**Fotos gesammelt 2026-12-31** für alle offenen Häfen, nur als Vorlage: `.cache/fotos/<id>/web/` (Hafen-, Vereins- und Tourismusseiten, havneguide.dk, Revierführer, Commons)
und `.cache/fotos/<id>/commons/`, je Ordner `quellen.md` mit Fundstelle, Blickrichtung und **Fakten** (Stegart, Molen, Liegeplätze, Farben). `.cache` ist nicht in git:
Geht der Ordner verloren, die Suche je Hafen neu anstoßen (Auftrag: vier Bilder nach [fotos.md](fotos.md), Fakten, nur im eigenen Ordner schreiben).

Je Hafen: Fotos und `quellen.md` lesen, neben unsere Bilder aus denselben Blickrichtungen legen, Unterschiede bauen (Ablauf oben), `npx tsx scripts/hafen-maengel.ts <id>`,
zwei Bilder ansehen, Quelle und Datum in `docs/data.md`, abhaken, den Hafen in [fotos.md](fotos.md) nach „Fertig nach Fotos“ verschieben. Ein Hafen je Commit.
In Klammern: Zahl der Bilder (web + commons) und was laut Suche fehlt.

**Fortsetzen (Stand 2027-01-01):** ✓ = übernommen. Ein Helfer je Region in eigenem Worktree (`../segelplan-fotos-<region>`, Branch `fotos-<region>`), Auftrag wie am 2026-12-31: je Hafen ein Commit mit `Neues: nein`, danach einzeln per Cherry-pick nach main und hier abhaken.
Halbfertig und ungeprüft, nicht übernommen: `segelplan-fotos-dk` (nächster Hafen nach Middelfart) und `segelplan-fotos-de` (nächster nach Vegesack) haben Änderungen in `plans/index.ts` ohne Commit. Ansehen oder verwerfen. Ausgelassen wegen zu dünner Fotos: Vinogradišće, Stiniva, Okuklje (Foto neu holen: Commons „Okuklje1.JPG“), Skrivena Luka, Zaklopatica.

**Zuerst, mit beantworteter Frage**
- [x] ✓ [Sønderborg Yachthafen][soenderborg] (6) – Hafenbüro, Café, Stege nah; fehlt Einfahrt vom Wasser, Hallen nur im Luftbild (F1)
- [x] ✓ [Marstal][marstal] (5) – Bonavista von der Seite, Werfthalle, Steinmole mit Holzkopf, feste Pfahlstege laut Text (F2)
- [x] ✓ [Svendborg Stadthafen][svendborg-stadt] (7) – Festmachen an Pfählen mit grünem Schild oder längsseits an Pollern, Kai gepflastert (F2)
- [x] ✓ [Hamburg][hamburg] (5) – Ponton schwimmt, Fingerstege, Häuserzeile Hafenstraße vom Wasser (F4)
- [x] ✓ [Stade][stade] (4) – Klinker rot-orange, Fachwerk grau/dunkelbraun/hellblau, rote Pfannen, weiße Fenster, Holzkran (F4)
- [ ] [Bremerhaven][bremerhaven] (8) – Klimahaus, Schleuse 50 × 14 m, Schwimmsteg mit Fingern, Containerbrücken (F4)
- [ ] [Norderney][norderney] (6) – Schwimmstege mit Holzbelag und Fingern an Pfählen, Fähranleger (F7)
- [ ] [Flensburg][flensburg] (7) – Westufer an der Schiffbrücke vom Wasser, Bohlwerk nur vom Steg
- [ ] [Helgoland][helgoland] (5) – Drohnenbild Südhafen, Päckchenliegen; fehlt Schule, Einfahrt (F7)
- [x] ✓ [Hvar][hvar] (5), ✓ [Vis][vis] (6), ✓ [Mali Lošinj][losinj] (4), ✓ [Dubrovnik][dubrovnik] (4) – Hafenfront bei Tag für die Hausfarben (E5, M15)
- [x] ✓ [Korčula][korcula] (8) – Westhafen ohne Muring, eigener Anker, Heck zum Kai; Osthafen (ACI, Stadtkai Ost) mit Muring
- [x] ✓ [Rab][rab] (4) – Marina Schwimmstege, Stadthafen fester Steinkai mit Muring
- [x] ✓ [Trogir][trogir] (9) – Riva ist Kaimauer ohne Mole, Quader rund 0,5–1 m, Kai 0,6–0,8 m hoch (geschätzt); fehlt Einfahrt bei Nacht
- [ ] [Vlieland][vlieland] (7) – Weg Fähranleger–Yachthafen rund 800 m mit Treppe; fehlt Foto Fähranleger

**Dänemark**
- [ ] ✓ [Middelfart Gammel Havn][middelfart] (12), ✓ [Nyhavn][middelfart-nyhavn] (8), [Marina][middelfart-marina] (9) – Einfahrt fehlt
- [ ] [Egernsund][egernsund] (13), [Marina Minde][marinaminde] (6), [Høruphav][hoeruphav] (7)
- [ ] [Svendborg Bogenmole][svendborg] (2, nur Luftbilder) – Steg und Einfahrt fehlen
- [x] Smålandsinseln (F3): ✓ [Nyord][nyord] (9), ✓ [Femø][femoe] (6), ✓ [Vejrø][vejroe] (7), ✓ [Omø][omoe] (9), ✓ [Agersø][agersoe] (8)
- [ ] [Dybvig][dybvig] (2), [Karrebæksminde][karrebaeksminde] (7), [Vordingborg][vordingborg] (3), [Stubbekøbing][stubbekoebing] (12), [Kerteminde][kerteminde] (4)

**Deutschland**
- [ ] Elbe und Weser (F4): ✓ [Glückstadt][glueckstadt] (3), ✓ [Vegesack][vegesack] (5), [Cuxhaven][cuxhaven] (5), [Wedel][wedel] (4), [Fedderwardersiel][fedderwardersiel] (5, Kutterhafen fehlt)
- [ ] Deutsche Bucht (F7): [Greetsiel][greetsiel] (5), [Hooksiel][hooksiel] (5), [Hörnum][hoernum] (5), [Borkum][borkum] (5, teils evtl. Nachbarhafen)
- [ ] Förde: [Flensburg Museumshafen][flensburg-museum] (5), [Quellental][quellental] (5), [Bockholmwik][bockholmwik] (4), [Gelting][gelting] (5), [Wackerballig][wackerballig] (5; Zugangsbrücke seit 2021 Beton)

**Niederlande (F6)**
- [ ] [Enkhuizen][enkhuizen] (4), ✓ [Hoorn][hoorn] (4), ✓ [Medemblik][medemblik] (6), [Medemblik Marina][medemblik-marina] (4), [Veere][veere] (4), ✓ [Zierikzee][zierikzee] (8)
- [ ] ✓ [Stavoren][stavoren] (5), [Workum][workum] (6), ✓ [Hindeloopen][hindeloopen] (4), ✓ [Lemmer][lemmer] (4), [Lemmer im Ort][lemmer-ort] (4)
- [ ] ✓ [Oudeschild][oudeschild] (7), [Terschelling][terschelling] (9), [Cadzand][cadzand] (5), [Brouwershaven][brouwershaven] (4), [Vlissingen][vlissingen] (11), [Haringvreter][haringvreter] (3)
- [ ] [Middelburg][middelburg] (5), [Goes][goes] (5) – Stege vom Land erreichbar (M20)

**Kroatien (F5)**
- [ ] Istrien und Kvarner: [Rovinj][rovinj] (4), ✓ [Pula][pula] (4), [Vrsar][vrsar] (4), ✓ [Krk][krk] (4), ✓ [Cres][cres] (offen), ✓ [Veli Lošinj][velilosinj] (5), [Ilovik][ilovik] (4), [Krivica][krivica] (2), [Balvanida][balvanida] (2)
- [ ] Mitteldalmatien: ✓ [Split][split] (6), ✓ [Milna][milna] (5), [Maslinica][maslinica] (4), [Šešula][sesula] (4), ✓ [Bol][bol] (5), [Lučice][lucice] (2), [Krknjaši][krknjasi] (4)
- [ ] Hvar und Vis: ✓ [Stari Grad][starigrad] (3), ✓ [Vrboska][vrboska] (5), [Vinogradišće][vinogradisce] (2), ✓ [Komiža][komiza] (5), ✓ [Stončica][stoncica] (4), [Stiniva][stiniva] (2)
- [ ] Süddalmatien: ✓ [Gruž][gruz] (offen), ✓ [Komolac][komolac] (4), ✓ [Cavtat][cavtat] (4), ✓ [Šipan][sipan] (4), ✓ [Lopud][lopud] (4), ✓ [Polače][polace] (4), ✓ [Pomena][pomena] (4), [Okuklje][okuklje] (1), [Skrivena Luka][skrivenaluka] (4), [Zaklopatica][zaklopatica] (4)

- [ ] **F1 [Yachthafen Sønderborg][soenderborg]:** Hafenbüro, Café, Hallen (Fotos fehlen, siehe M).
- [ ] **F2 [Marstal][marstal] und [Svendborg][svendborg-stadt]:** Schiffe, Packhäuser und Werften stehen; offen die Hafenfront.
- [ ] **F3 Smålandsinseln:** [Nyord][nyord], [Femø][femoe], [Vejrø][vejroe], [Omø][omoe], [Agersø][agersoe].
- [ ] **F4 Elbe und Weser:** [Hamburg][hamburg], [Stade][stade], [Bremerhaven][bremerhaven], [Glückstadt][glueckstadt], [Vegesack][vegesack], [Cuxhaven][cuxhaven], [Wedel][wedel], [Fedderwardersiel][fedderwardersiel]. Speicherstadt, Dächer, Museumsschiffe und Containerhafen stehen seit 2026-12-28.
- [ ] **F5 Adria:** [Rovinj][rovinj], [Mali Lošinj][losinj], [Rab][rab], [Krk][krk], [Pula][pula], danach [Split][split], [Trogir][trogir], [Hvar][hvar] und die Inseln.
- [ ] **F6 Niederlande:** [Enkhuizen][enkhuizen], [Hoorn][hoorn], [Medemblik][medemblik], [Veere][veere], [Zierikzee][zierikzee], danach [Stavoren][stavoren], [Workum][workum], [Hindeloopen][hindeloopen].
- [ ] **F7 Deutsche Bucht:** [Greetsiel][greetsiel], [Helgoland][helgoland], [Norderney][norderney], danach die übrigen.
- [x] **F8 Flensburger Förde:** [Flensburg][flensburg], [Egernsund][egernsund], [Marina Minde][marinaminde], [Gelting][gelting]. Orte, die fehlen: Gråsten, Schleimünde mit der "Giftbude" (Spruch vom Skipper: leider geschlossen, war immer nett hier), Maasholm (Currywurst mit Spezialsoße, Flensburger mit Plop, siehe [Ideenliste](scherze.md)).
  **Gebaut 2026-12-29:** [Schleimünde](https://auguste-von-orust.de/hafenkino/?hafen=schleimuende) mit Leuchtturm und Giftbuden-Gespräch, [Maasholm](https://auguste-von-orust.de/hafenkino/?hafen=maasholm) mit Currywurst und Seenotretter, [Gråsten](https://auguste-von-orust.de/hafenkino/?hafen=graasten) mit Stadtkai und Marina Fiskenæs. Offen: Schloss Gråsten (weiß, Uhrturm von 1842; braucht ein Foto); Strömung in der Schleimündung; Lage der Currywurstbude (geschätzt) und welches Haus die Giftbude war; Tiefen in beiden Häfen (geschätzt).
- [x] **F10 [Ochseninseln][ochseninseln] nach Fotos** (gemeldet 2026-12-28): beide Inseln dicht bewaldete Kuppen mit hohen Laubbäumen, schmaler heller Strand, sandfarbener Abbruch im Osten, flaches Vorland mit Steg im Nordwesten; am Ufer Annies Kiosk (gelb, weiße Türen, rotes Band).
- [x] **F11 Hot Dogs von Annies Kiosk** (2026-12-29): An jedem der drei Stege vor dem Kiosk holt jemand Hot Dogs, rund 33 s; so lange legt niemand ab. Danach Bier dazu und ein kurzer Kameraschwenk.
  Trinksprüche zu jedem Bier. Mit 🍺 gibt es auch unterwegs einen Manöverschluck; so lange verweigert die Crew Kommandos und sagt, warum. Erster Scherz, der nur vor Ort geladen wird (`src/hafen/scherze.ts`).
- [x] **F17 Weitere Scherze** (2026-12-29): die ganze [Ideenliste](scherze.md) ist gebaut, je Szene ein Link über `?scherz=`; was bleibt, entscheidet M30.
- [ ] **F21 Der Skipper trinkt Rum** (Idee vom 2026-12-30): Wenn die Crew anstößt, gibt es für ihn statt Bier einen Rum.
- [ ] **F22 Holland: Bitterballen und Frikandeln** (Idee vom 2026-12-30): In den Niederlanden holt die Crew zum Bier Bitterballen mit Senf, dazu vielleicht Frikandeln (üblich „speciaal“: Mayonnaise, Curryketchup, Zwiebeln). Der Skipper liebt Bitterballen!
- [x] **F19 Bauten aus M23** (fertig 2026-12-29): Klimahaus in [Bremerhaven][bremerhaven] als gewölbte Glashülle, Schule auf [Helgoland][helgoland] (große Einzelbauten werden jetzt auch ohne Häuserblocks gezeichnet, davon profitieren Mali Lošinj, Bol und Vrsar), [Hamburg][hamburg] bis zum Wasserschloss mit den Speicherblöcken P bis X. Die Hafendaten Hamburgs wachsen von 757 auf 894 KB (ungepackt). Türme und Giebel des Wasserschlosses sind geschätzt; Block H, S und T sind gewöhnliche Häuser.
- [x] **F20 Schiffe aus M24** (fertig 2026-12-29): [Vlieland][vlieland] reicht bis zum Fähranleger, dort liegt die Fähre „Vlieland“ (68 × 17 m). Elektrofähre in [Ærøskøbing][aeroeskoebing]: keine Belege; die „Ellen“ fährt Søby–Fynshav, darum bleibt die heutige Fähre. „Bonavista“ bleibt mit geschätzten Maßen.
- [x] **F18 Steinwall am Kartenrand** (fertig 2026-12-29, `offen` im Import): offen sind Wedel, Glückstadt, Hamburg, Vegesack, Bremerhaven, Lemmer, Greetsiel, Stade, Stavoren, Veere, Zierikzee. In Goes und Middelburg bleibt der Rand zu: Dort ist kein Umland gerechnet, der Kanal mündete sonst ins offene Meer.
- [x] **F12 Gastronomie in [Langballigau][langballigau]:** gebaut am 2026-12-28 nach dem Luftbild des Landes: Buden, Tische mit Gästen, Glasvorbau, Eisgarten, Strandkörbe, nachts Lichterketten. Kein eigener Punkt mehr.
- [x] **F14 Luftbilder des Landes Schleswig-Holstein auswerten:** DOP20 (CC BY 4.0) zeigt Tische, Autos, Dächer und Wege mit 20 cm je Bildpunkt. Damit Flensburg, Gelting, Bockholmwik und Quellental ausstatten; Baustein `src/view/gastro.ts` ist da. **Begonnen 2026-12-29:** Baustein `src/view/parkplatz.ts` (Autos, Boote an Land, Bootskran); Flensburg (Hafermarkt, Kiosk am Ostufer), Gelting (Winterlager, Kran) und Quellental (Parkplätze, Terrasse) nach dem Luftbild. Dazu die Terrasse auf dem Wasser und das Floß am Museumshafen in Flensburg, Parkplätze und Boote an Land in Bockholmwik, der alte Lastkahn und die Terrasse in Wackerballig. Fertig; offen bleiben nur Kleinboote am Floß.
- [x] **F15 Alexandra unter Dampf** (Wunsch vom 2026-12-29): Sie fährt beim freien Fahren in Flensburg mit Rauchfahne (`src/view/rauch.ts`), ihr Platz am Kai ist dann leer. Zieht der Rauch über das eigene Boot, flucht der Skipper.
- [x] **F16 „Guck mal, die Lille Svea!“** (Wunsch vom 2026-12-29): Fellowship 28 am Ostufer, der Skipper erkennt sie im Vorbeifahren (`src/hafen/bekannte.ts`).
- [x] **F13 Noch fehlende Orte:** Ankern an einer Flussinsel (Neuwerk, Pagensand oder Harriersand), Kongebro bei [Middelfart][middelfart], Palmižana auf den Pakleni-Inseln.
  **Gebaut 2026-12-29:** [Kongebro](https://auguste-von-orust.de/hafenkino/?hafen=kongebro) und [Palmižana](https://auguste-von-orust.de/hafenkino/?hafen=palmizana), [Harriersand](https://auguste-von-orust.de/hafenkino/?hafen=harriersand) als Flussinsel (Pagensand nicht: Naturschutzgebiet, Nebenelbe verschlickt). Offen: Ausflugslokal am Strand (Aussehen unbekannt), echte Tiefen der Weser, Strom am Ankerplatz (Ankerlieger schwojen im Modell nur nach dem Wind).
- [x] **F9 Häfen in [Flensburg][flensburg] zusammenlegen?** (Frage vom 2026-12-28) Hafenspitze und [Museumshafen][flensburg-museum] lassen sich kaum trennen: Prüfen, ob ein Eintrag mit mehreren Liegeplätzen besser ist als zwei. Dabei auch die übrigen Doppel ansehen: [Faaborg][faaborg-stadt], [Middelfart][middelfart], [Svendborg][svendborg-stadt], Sønderborg, [Medemblik][medemblik], [Lemmer][lemmer-ort]. Alte Links müssen weiter führen.
  **Fertig 2026-12-31:** Schalter `liegeplaetze` für alle an: Flensburg, Svendborg, Faaborg, Medemblik, Middelfart, Lemmer und Bremerhaven je ein Hafen mit wählbarem Liegeplatz, alte Links führen auf den Liegeplatz. Gelting-Mole und Wackerballig fest zusammengelegt. Sønderborg bleibt zwei Häfen (eigene Szenen). Rumregatta nur noch am Bohlwerk, Zählung der Orte ohne doppelte Liegeplätze.
- [x] **F9a Schalter `liegeplaetze` ausbauen.** **Fertig 2026-12-31**, alter Weg und Test der alten Stellung sind weg. Dabei behoben: Die Ortssuche der neuen Startseite nannte Häfen mit mehreren Liegeplätzen doppelt (Flensburg).
- [x] **F9b Flensburg: beide Kais als Aufgaben** (Wunsch vom 2026-12-31: „am liebsten beide, unterschiedliche Aufgaben, unterschiedliche Kais“). **Seit 2027-01-01 für alle, Schalter `kais` ausgebaut, Weg B:** Die beiden Einträge bleiben intern, die Wahl des Liegeplatzes verschwindet; unter „Üben“ stehen Längsseits und Ablegen an der Schiffbrücke und am Bohlwerk nebeneinander, die Box am Ostufer und alle übrigen Aufgaben einmal (vom Haupteintrag). Test `hafenKais`. Am 2027-01-01 auf Svendborg, Faaborg, Middelfart und Medemblik ausgeweitet (Test `hafenKaisMehr`), mit allen Boxen. Lemmer und Bremerhaven behalten die Wahl: Die Schleuse im Ort und die Stromkaje erreicht man nur darüber.
- [ ] **F9c Ein Hafeneintrag mit mehreren Kais (Weg A, später):** Statt eines zweiten Eintrags je Liegeplatz hat ein Hafen eine Liste von Kais und Boxen, jede mit eigener Aufgabe. Vorteile gegenüber Weg B:
  - Ein Hafen hat eine Kennung: keine doppelten Einträge in `plans/index.ts`, Startbildern, Dachformen, Schwimmstegen, Revierkarte und Tests, die jede Änderung zweimal brauchen.
  - Scherze, Lokale und Törns hängen am Ort statt an einer Kennung (heute die Rumregatta doppelt eingetragen, um am Bohlwerk beider Liegeplätze zu gelten).
  - Auch Häfen mit nur einem Eintrag könnten mehrere Kais bekommen, ohne einen künstlichen zweiten Liegeplatz.
  - Kein Umschalten der Kennung beim Wählen einer Aufgabe: kein Neuaufbau der Szene, Adresse und gespeicherte Wahl bleiben gleich.
  Aufwand: Heute gibt es je Aufgabenart genau eine Aufgabe (`tasks.laengsseits`, `TaskId` in `src/hafen/harbor.ts`); mehrere Kais betreffen Aufgaben, Übungen, Vorführungen, Piloten, Törns, Startleiste, gespeicherte Wahl und viele Browser-Tests. Alte Kennungen wie `flensburg-museum` müssen als Kai weiterleiten. Erst angehen, wenn Weg B (F9b) entschieden ist und der Umbau der Tests fertig ist; dann mit einem ADR.

## G. Tiefen und Strom

- [ ] **G1 Deutsche Bucht:** `scripts/easygsh.ts` holt die Ausschnitte, sobald der Dienst der BAW antwortet (zuletzt am 2026-12-28 nicht); der Import nutzt sie noch nicht.
- [ ] **G2 Elbe und Weser:** alle Tiefen sind Richtwerte, ebenso die deutsche Seite der Förde.
- [ ] **G3 Strom, der dem Fluss folgt,** statt überall gleich zu setzen.
- [ ] **G4 Sønderborg:** Strom im Sund, amtliche Signale der Brücke.
- [ ] **G5 [Middelfart][middelfart]:** Strom im Belt belegen, heute nur ein Hinweis.

## H. Boote und Bedienung

- [ ] **H1 Schoner:** [zweites Vorsegel, richtige Namen](hafenkino-ideen.md#schoner-zweites-vorsegel-und-richtige-namen).
- [x] **H2 [Reffen](https://auguste-von-orust.de/hafenkino/?probe=reffen)** nach der Entscheidung (M2) einschalten und den Schalter ausbauen ([ADR 0044](../adr/0044-reffen-und-segelzeiten.md)).
- [x] **H3 Schmale Ausleger** (2026-12-29): Lektion „Box mit schmalem Ausleger“ und [Bockholmwik][bockholmwik] für alle, Schalter ausgebaut ([ADR 0045](../adr/0045-schwimmstege-mit-auslegern.md)). In Bockholmwik liegen die Boote jetzt wie auf dem Luftbild: Einfahrt, Durchgang und der Steg zum Land frei, außen nur längsseits. Weitere Häfen mit Auslegern bei F.
- [ ] **H4 Kamera** [nicht unter Deck](hafenkino-ideen.md#kamera-nicht-unter-deck).
- [x] **H5 Hinnerk und Fiete** (2026-12-30) [für alle, ohne Schalter](hafenkino-ideen.md#werftrechnung-und-zuschauer), nicht in Lektionen und Vorführungen; mit Bart und Gehstock, neue Anlässe (zu schnell, zu langsam, Kreisen, zweiter Anlauf, rückwärts, Leine im Wasser, unter Segeln, flott, nachts). Die Werftrechnung ist ausgebaut: Der Skipper denkt nach einem Rums selbst ans Winterlager (Polieren, Laminieren, beim Holzboot Lack und Ausspänen).
- [ ] **H6 Boje in [Stiniva][stiniva],** Bojenfelder in den Ankerbuchten.
- [x] **H7 Festmachen** mit kleinem und großem Boot: `test-belegung.ts` spielt jetzt vier Boote in allen Häfen durch (HR 352, Contessa 32, Sunbeam 40, Folkeboot). Behoben: Nachbarboote an Land oder ineinander (Split, Trogir), versperrte Gasse in Veere, Leinen quer vor den Dalben mit breiten Booten, eingeklemmter Kaiplatz in Vegesack. Bleibt so: Birkholm, Nyord, Dybvig und Vordingborg sind für Boote ab etwa 2 m Tiefgang zu flach oder knapp, die App warnt davor; in Goes gibt es bei „knallvoll“ für breite Boote nur freies Fahren.
- [ ] **H8 Ansage des Skippers** bei Bedarf neu denken: darf bevorzugen, nichts ausschließen ([ADR 0037](../adr/0037-ansage-des-skippers.md)).
- [ ] **H9 Fahrten-Katamaran** (Wunsch vom 2026-12-28): breit, zwei Maschinen, dreht auf dem Teller, viel Windfläche. Das Fahrmodell kennt bisher nur einen Rumpf mit einem Propeller; nötig sind zwei Rümpfe, zwei Gashebel, eigene Leinenpunkte und breitere Liegeplätze.
- [ ] **H10 Schneller Trimaran** (Wunsch vom 2026-12-28): leicht, schnell, mit Schwimmern links und rechts. Nach dem Katamaran, denn Rümpfe, Breite und Liegeplätze sind dann vorbereitet; offen ist, ob die Ausleger im Hafen geklappt werden.
- [ ] **H11 Foto knipsen und teilen** (Wunsch vom 2026-12-28). Stufe 1, ohne Server: Auslöser im Spiel, Bild ohne Bedienfelder, auf Wunsch mit Ort, Boot und Wind am Rand; dann Teilen-Menü des Geräts oder herunterladen,
  dazu der Link zur Stelle (gibt es schon). Die Quellenangabe muss mit ins Bild. Stufe 2: Fotos hinterlegen, siehe M14.
- [x] **H12 Motorgeräusch lebendiger** (Wunsch vom 2026-12-28): Heute zwei feste Töne mit gleichmäßigem Tuckern (`src/hafen/sound.ts`), nur die Drehzahl ändert die Höhe. Besser: einzelne Zündungen mit kleinen
  Unregelmäßigkeiten, unrunder Leerlauf, tiefer und rauer unter Last, Kühlwasser, das am Auspuff plätschert, Anlasser und Nachlaufen, Schraubenwasser achteraus. Je Motor anders: alter Einzylinder, moderner Diesel, großer Motor im Schoner. **Umgesetzt 2026-12-28** (`src/hafen/klangMotor.ts`): sieben Motorarten mit einzelnen Zündungen, Anlasser, Nachlaufen, Kühl- und Schraubenwasser. Klang abgenommen 2026-12-28.
- [x] **H13 Aufprall kräftiger** (Wunsch vom 2026-12-28): nach Gegenüber und Rumpf unterscheiden (GFK kracht, Holz ächzt, Alu dröhnt), je Stoß etwas anders, mit Nachklang im Rigg, Geschirr unter Deck und quietschenden Fendern beim sanften Anlegen. **Umgesetzt 2026-12-28** (`src/hafen/klangStoss.ts`): Rumpf, Gegenüber, Rigg, Geschirr und Fender je Stoß neu gemischt. Klang abgenommen 2026-12-28. **Nachgestellt 2026-12-28** auf Rückmeldung: kein Klirren mehr (Geschirr ausgebaut, Mast pocht nur), Kunststoff bricht trocken und faserig; neu ist das Schaben, wenn der Rumpf an Mauer, Steg oder Boot entlangrutscht.
- [ ] **H14 Entlangschrammen hinterlässt Spuren** (Wunsch vom 2026-12-28): Heute zählt nur der Stoß quer zur Kante (`contacts` in `src/physics/maneuver.ts`); wer mit 2 kn sanft am Kai entlangrutscht, zahlt nichts. Neu: Fahrt längs der Kante messen, solange der Rumpf anliegt.
  Schaden nach Länge der Schramme, Druck und Kante: Stein schlimm, Holz milder, Fender schützen, solange sie dazwischen sind. Dazu anhaltendes Knirschen oder Quietschen, eine sichtbare Schramme am Rumpf, ein Hinweis in der Nachbesprechung
  („3 m Schramme an Steuerbord“) und ein passender Fluch (die Werftrechnung ist seit 2026-12-30 ausgebaut). Nur Messung und Bewertung, das Fahrverhalten bleibt, wie es ist.
- [ ] **H15 Eine schöne, ältere Swan** (Wunsch vom 2026-12-28): klassische Nautor-Swan nach einem Riss von Sparkman & Stephens, und zwar die **Swan 38** (entschieden am 2026-12-28). Flaches Deck mit keilförmigem Aufbau, Teakdeck, schlankes Heck, Skeg vor dem Ruder;
  Maße aus Register oder Werftunterlagen, Aussehen nach Fotos, Anspruch wie bei Auguste und Avenir.
  Eckdaten nach einer Websuche (Riss 2167, 1974 bis 1979, 116 Boote): Länge 11,66 m, Wasserlinie 8,8 m, Breite 3,5 m, Tiefgang 1,9 m, 8,3 t. Quellen weichen voneinander ab, es gibt auch eine Eintonner-Fassung; Segelmaße fehlen noch.
- [ ] **H16 Plattbodenschiff für Holland und Zeeland** (Wunsch vom 2026-12-28): Vorschlag **Zeeschouw um 10 m**, die kleine Yachtform. Beispiele aus Anzeigen: 9,90 × 3,64 m, Tiefgang 0,85 m, 9 t, Stahl. Knickspant, breiter flacher Steven, Seitenschwerter, Gaffel mit gebogenem Spiere, lose Fock.
  Für Zeeland als Lieger am Kai der **Hoogaars**, das alte Fischerschiff dort (Beispiel 9,7 × 3,4 × 0,65 m). Neu im Fahrmodell: Seitenschwerter; ohne sie treibt das Schiff stark ab. Dafür darf es, wo andere aufsitzen, und kann im Watt trockenfallen.
- [ ] **H17 Concordia-Yawl** (Auswahl vom 2026-12-28): amerikanischer Holzklassiker, 1938 bis 1966, 103 Boote. 12,1 × 3,12 m, Wasserlinie 8,7 m, Tiefgang 1,73 m, 8,2 t. Lange Überhänge, kleiner Treiber ganz achtern. Schön als Fahrboot, der Treiber lehrt Beidrehen und Balance.
- [ ] **H18 Drachen** (Auswahl vom 2026-12-28): Riss Johan Anker, 1929, 8,9 m lang, Tiefgang 1,2 m, übrige Maße aus den Klassenregeln holen. Kein Motor: Anlegen nur unter Segel, eine eigene Herausforderung. Auch als Lieger und Regattafeld auf der Förde.
- [ ] **H19 Gaffelkutter nach Art von William Fife** (Auswahl vom 2026-12-28): Vorbilder wie „Moonbeam III“ (1903) und „Mariquita“ (1911) sind zum Anlegen viel zu groß. Erst als Lieger oder unter Segeln in der Ferne, später ein kleiner Kutter um 12 m zum Selbstfahren.
- [x] **H20 Leine als „Bucht“** (2026-12-29): an beiden Seiten, achtern und vorn, mit „dicht“, „fieren“ und „los“; Schalter ausgebaut. Dazu sagt die Crew in Sprechblasen, was nicht geht (Zug über 1,5 kN, zu viel Fahrt, zu weit weg, Leine zu kurz, Segel unter Druck, alle an Land).
- [ ] **H21 Dalben statt Nachbar:** Liegt an der Traube ein Dalben neben der Klampe, legt die Crew beim freien Fahren die Leine dorthin statt auf das Nachbarboot (Hindeloopen, Medemblik, Veere, Vlissingen, Langballigau; mit Aufgabe richtig). Liste `BEKANNT` in `scripts/test-leinen.ts`.
- [ ] **H22 Leinen nachträglich auf Slip legen** (Idee vom 2026-12-30): Eine schon belegte Leine (Vor-, Achterleine, Spring) per Tipp auf Slip umlegen, damit man vor dem Ablegen von Bord aus loswerfen kann, ohne dass jemand an Land muss.
- [ ] **H23 Swede 55** (Idee vom 2026-12-30): schlanker Klassiker von Knud Reimers in der Linie der Schärenkreuzer. Der Skipper erwähnt Erdmann Braschos (Segeljournalist, schreibt viel und gern über Schärenkreuzer), wenn er einsegelt, und beim ersten Blötschen: „Wenn das der Erdmann gesehen hätte …“
- [ ] **H24 Fahrboote nach Fotos** (Wunsch vom 2027-01-01): alle 11 übrigen Boote so nah am Vorbild wie Auguste und Sunbeam 40, Boot für Boot ([Plan und Stand](boote-nach-fotos.md)). Fertig: Vindö 40.
- [ ] **H25 Bug am Fels mit Heckanker** (für Q3b, [ADR 0051](../adr/0051-bug-am-fels-mit-heckanker.md)): Heckanker, Felsufer, Schärenhaken, Crew steigt über den Bug und sucht die Stellen selbst.
  Zuerst Übungsbucht in Fördeby hinter einem Schalter, Aufgaben „Am Fels festmachen“ und „Vom Fels ablegen“.
  Fertig (Schalter `fels`): Heckanker (40 m Leine, 60 % Haltekraft, Tiefe am Wurfort); Felsufer (`Obstacle.fels`, Höhe aus `src/hafen/fels.ts`),
  Schärenhaken von der Crew gesucht (3,5 m voraus, 2,5 m außen, gut 1 m hinter der Kante), Überstieg über den Bug hin und zurück,
  Übungsschäre `?hafen=schaere&probe=fels` südlich von Fördeby. Fertig auch: Granit mit Flechtenbändern, Tiefe am Fels, Stoß am Fels ohne Fender, Kiefern und Bootshaus. Offen: erster echter Ort (Q3b).
- [ ] **H26 Längsseits an senkrechter Felswand** (später, nach H25): Haken oder Ringe in der Wand, Tiefe bis an den Fels.

## I. Üben: Lektionen und Vorführungen

- [ ] **I1 [Vorführung „Kräftedreieck“](hafenkino-ideen.md#vorführung-kräftedreieck-mit-motorkreuzer-und-linksdrehender-vindö-50)** hängt mit Motorkreuzer 34 und linksdrehender Vindö 50. Fahrweise prüfen, nicht das Boot.
- [ ] **I4 Revieraufgaben der Adria:** [Hvar][hvar] bei Jugo verlassen, [Komiža][komiza] bei Westwind, enge Marina [Korčula][korcula].
- [ ] **I5 Fehlerübung** „Crew springt auf den Schwimmer“ (mit H3).
- [x] **I7 Segelplan: „Was stimmt nicht?“** Das Boot segelt mit einem Trimmfehler, die Regler sind verdeckt: Ursache finden, dann beheben. Vier Aufgaben ([Fehlerdiagnose](ausbildung-segelplan.md#3-fehlerdiagnose)). Noch nicht live.
- [ ] **I13 Segelplan: mehr Diagnosen.** Zu viel Twist, zu bauchig bei Starkwind, Holepunkt falsch, zu viel Reff bei Leichtwind, Kurs zu hoch; danach zwei Fehler zugleich ([Fehlerdiagnose](ausbildung-segelplan.md#3-fehlerdiagnose)).
- [ ] **I14 Segelplan, „Pro“ auf dem Smartphone:** Bei 390 px liegt der Umschalter „Segeln / Windkanal“ in der Kopfleiste über dem Namen (gesehen am 2026-12-29).
- [ ] **I8 Segelplan: Bö, Winddreher, auffrischender Wind** als kurze Abläufe mit Uhr, danach eine Abschlussfahrt ([Szenario](ausbildung-segelplan.md#2-szenario-mit-verlauf)); Wissensfragen an der Szene. Dazu eine Übung im Hafenkino: Der Wind frischt auf, rechtzeitig reffen oder bergen.
- [x] **I9 Trainer fürs Smartphone:** Flaggen, Lichter, Signalkörper und Schallsignale abfragen ([Stufe 1](trainer-erweitern.md)). Noch nicht live.
- [ ] **I11 Trainer, Stufe 2:** Notzeichen und Manöversignale nach Regel 34 ([Plan](trainer-erweitern.md#stufe-2--mittlerer-aufwand)).
- [ ] **I12 Trainer, Texte im Umfeld:** Der Hinweis „Der Kartentisch braucht Platz“ und der Trainer-Knopf im Willkommensfenster nennen nur Feuer und Tonnen. Um Flaggen, Lichter und Schall ergänzen.
- [ ] **I15 Schleuse in Fördeby: Strand ohne Grenze.** Zwischen Ostmole des Übungshafens und Leitwerk der Schleuse kann man auf den Strand fahren (kein Hindernis); wie im Übungshafen selbst.
- [x] **I16 Schleuse in Fördeby: Name in der Auswahl.** Heißt jetzt überall „Fördeby – Schleuse“, auch in `ERFUNDEN`.
- [ ] **I17 Schleuse in Fördeby: `hafen-maengel.ts` kennt nur Kartenhäfen.** Erfundene Häfen (uebung, schleuse) prüft es nicht; Stege und Häuser hier nur im Bild abgenommen.
- [ ] **I18 Schleuse in Fördeby: Kammerboote bei „knallvoll“.** Seit zwei Wasserständen (ADR 0049) liegen sie auf dem Wasser unter dem eigenen Boot; ist das in einem anderen Bereich, stimmt ihre Höhe nicht.
- [x] **I19 Schleusenlichter: Rot und Grün zu früh.** Rot über Grün zeigt das Zieltor jetzt erst in den letzten rund 12 s des Ausgleichs und solange es aufgeht, Grün erst bei offenem Tor (`Schleuse.signal`, § 6.28a); gilt für alle Schleusen.
- [ ] **I10 Törn ablösen:** doppelte Funktion im Kartentisch, fünf Lücken schließen, dann entfernen ([Plan](toern-abloesen.md)). Vor der englischen Fassung, sonst wird er umsonst übersetzt.

## J. Tempo und ältere Geräte

- [ ] **J1 Messen auf älteren Geräten** ([Leistung](hafenkino-ideen.md#leistung-auf-älteren-smartphones)).
- [ ] **J2 Kleine Hänger** von 50 bis 100 ms auf dem M1.
- [ ] **J3 Ladezeit** von rund 14 s auf dem M1.
- [ ] **J4 Darstellungsstufen** feiner abstufen, auch wieder aufwärts, erst nach J1.
- [ ] **J5 Ruckeln auf dem Laptop** eines Sunbeam-Eigners (2026-12-26): nach Browser und Grafik fragen.
- [ ] **J6 Ladezeit: Hafendaten verkleinern.** Gemessen am 2026-12-28: Code ist schon minifiziert und gepackt (rund 0,55 MB), weiteres Kürzen bringt höchstens 2 %. Schwer sind die Daten: Middelburg 1,1 MB, Hoorn 0,5 MB, am Kartentisch Kanalinseln 1,9 MB. Binär und als Differenzen ablegen, Fernes nachladen.

## K. Werkzeuge und Regeln

- [x] **K1 Hafenmängel prüfen:** `scripts/hafen-maengel.ts`, Teil von `npm test`; Abnahme in der Anleitung. Noch nicht live.
- [ ] **K2 Messstation** aufnehmen (`scripts/messstation.ts`), nur auf Zuruf starten.
- [ ] **K3 Ruckelsuche** aufnehmen, dazu [Regeln fürs Messen](haefen-angleichen.md#werkzeuge-und-regeln-für-assistenten).
- [x] **K4 `scripts/pruefen.ts --help`** startet keinen Testlauf mehr, unbekannte Schalter werden abgelehnt; `--plan` zeigt nur, was laufen würde (2026-12-29).
- [x] **K5 Einheitliche Fehlerwörter:** überall `FEHLER` (2026-12-29).
- [ ] **K6 Prüfung erweitern:** Schiffe in Stegen, Hallen mit Wohnhausfenstern, Gras am Stadtkai, zu hohe Pflanzen an Mauern.
- [x] **K7 Schneller prüfen und ausliefern** (2026-12-31, live): Mac und CI gleichzeitig, Grünes wird gemerkt, Bau vor dem Livegang geprüft, Nachttest für alles, `npm run testzeiten`
  ([ADR 0050](../adr/0050-mac-und-ci-gleichzeitig.md)). Verlauf und Messwerte: [tests-beschleunigen.md](tests-beschleunigen.md).
- [ ] **K8 Selbsttests in der CI beschleunigen** (als Nächstes, bringt am meisten): bis zu 8 min, wenn Physik oder Häfen betroffen sind; Verteilung in `scripts/ci-plan.ts` prüfen.
- [ ] **K9 Sechs Tests nachts wieder aufnehmen** (`NACHTS_NICHT` in `scripts/testplan.ts`): auf das Ergebnis warten statt feste Zeiten.
- [ ] **K10 Browser-Tests über 60 s kürzen:** `demoReviere`, `hafenLehrer`, `hafenEssen`, `hafenAufhaengen`, `hafenNeue`.
- [ ] **K11 Ruckelt es, wenn Hinnerk und Fiete das erste Mal ins Bild kommen?** Rund 35 Netze entstehen in zwei Bildern; auf einem älteren Tablet messen, dann vorab laden (gehört zu J).
- [x] **K12 Schalter `hafenkino-start` ausbauen.** **Fertig 2026-12-31**, auf dem iPhone vom Eigner abgenommen („top“). Der ältere Eintrag „Neuer Startbildschirm“ bleibt mit Bild in der Liste, steht aber nicht mehr vorn. Dabei behoben: Auf dem Tablet hochkant und dem Telefon quer waren die Namen der Apps in der Leiste abgeschnitten.
- [x] **K13 Fahrkern Ostfriesland rot.** **Behoben 2027-01-01.** Der Test rechnet mit dem heutigen Datum; seit dem Jahreswechsel lagen in einem Fall drei Fehler (Missweisung verdreht, Ablenkung verdreht, Abdrift vergessen) höchstens 2° auseinander. Der Kartentisch nannte nur einen davon, als stünde er fest; jetzt nennt er alle, die gleich gut passen.
- [ ] **K14 Kommt das Boot auf Sicht vom Tonnenstrich ab?** Die Uhr im Fahrkern-Test steht seit 2027-01-01 fest (1. Juli 2026), vorher hing er am Jahr. Dabei aufgefallen und noch zu klären: `npx tsx scripts/test-fahrt.ts kanalinseln --jahr=2029` meldet 1,08 sm neben der Linie (erlaubt 0,15), und mit dem Jahr 2027 endete Norderney → Helgoland (Seed 105) in der CI mit „alarm“, auf dem Mac nicht.

## L. Große Themen, einzeln entscheiden

- [ ] **L1 Wetterkunde** als eigene App ([Plan](wetterkunde.md), [eigene Fotos](wetterkunde-eigene-fotos.md))
- [ ] **L2 Binnenreviere:** Bodensee oder Chiemsee ([Weitere Häfen](hafenkino-ideen.md#weitere-häfen))
- [ ] **L3 Regatta,** erst auf Zuruf ([Plan](regatta.md))
- [ ] **L4 Ausbildung, Törn, Trainer:** [Kartentisch](ausbildung-kartentisch.md), [Segelplan](ausbildung-segelplan.md), [Törn ablösen](toern-abloesen.md), [Trainer erweitern](trainer-erweitern.md)
- [ ] **L5 Englische Fassung,** siehe Paket N.
- [ ] **L7 Reviere aus der Luft** (Idee vom 2026-12-28): eigene App, in der man mit dem Flugzeug über die Reviere fliegt; Luftbilder von Häfen und Orten, Lieblingsorte, möglichst auch von jedermann ([Plan](flugsimulation.md))
- [ ] **L8 Revier Ionisches Meer, Griechenland** (Idee vom 2026-12-30): Lefkas, Shipwreck Bay (Navagio, Zakynthos), Lakka (Paxos) und weitere; im Hafen römisch-katholisch mit Buganker (O15).
- [ ] **L6 Newsletter der Segelschule** (Idee vom 2026-12-28): Neuigkeiten aus „Was ist neu?“ per E-Mail und als RSS-Feed, mit denselben Funktionen wie beim Blog der Auguste
  (kurze Mail mit Bild, Titel, Anriss und Link, Bestätigungsmail, Abmeldelink, kein Tracking). **Beide sind getrennt abonnierbar und getrennt abzumelden, werden aber an einer Stelle verwaltet.**
  - Vorbild im Blog-Repo: Buttondown, `scripts/send-newsletter.rb`, Versand nach dem Deploy, Abo-Seite `/abonnieren/`. Dort gemeinsam beide Abos anbieten, je mit eigenem Häkchen.
  - Quelle: `src/ui/neues.ts`. Besser gesammelt (etwa monatlich oder auf Knopfdruck) als je Eintrag, sonst kommen an manchen Tagen mehrere Mails.
  - Erst klären: ein Konto mit Kennzeichen je Liste oder zwei Newsletter unter einem Konto? Kosten, und ob man sich von einer Liste allein abmelden kann. Der heutige Versand geht an alle Abonnenten und müsste vorher auf
    den Blog beschränkt werden. Wer heute den Blog liest, bekommt die Segelschule nur nach eigener Anmeldung.
  - Datenschutzerklärung ergänzen (Zweck je Liste); Versand immer erst als Entwurf.

## M. Wartet auf eine Antwort

Entscheiden:

- [x] **M1 Neuer Startbildschirm** so einschalten, oder was fehlt? **Antwort 2026-12-28:** eingeschaltet für alle.
- [x] **M2 Reffen einschalten?** Ja (2026-12-29), je 15 s, abstellbar. [Live ausprobieren](https://auguste-von-orust.de/hafenkino/?probe=reffen). Passt die Dauer (Bergen am 2026-12-29 auf rund 10 s gekürzt, der Knopf füllt sich dabei)? Bei Starkwind schon gerefft starten? Soll die Crew beim Setzen und Bergen an Leinen und Fendern fehlen?
- [x] **M3 Schmale Ausleger:** entschieden am 2026-12-29: für alle an, Schalter weg.

Ansehen, mit Ortskenntnis:

- [x] **M4 Flensburger Förde:** Fehlt ein Ort? Der Ankerplatz an den [Ochseninseln][ochseninseln] ist ohne Beleg gewählt, die Brücke in [Egernsund][egernsund] öffnet sofort. **Antwort 2026-12-28:** reicht erstmal, kein Ort fehlt.
- [x] **M5 Elbe und Weser:** Strom geschätzt; [Stade][stade], [Fedderwardersiel][fedderwardersiel] und [Bremerhaven][bremerhaven] zeigen immer halbe Tide. Die Schleuse zum Neuen Hafen ist in Wirklichkeit bis zur Saison 2027 gesperrt. In [Wedel][wedel] bleiben die westlichen Gassen leer. [Vegesack][vegesack] statt Bremen, weil vor der Schlachte feste Brücken stehen. **Antwort 2026-12-28:** reicht erstmal.
- [x] **M6 [Svendborg][svendborg-stadt] und [Marstal][marstal]:** Welche Segler dort liegen, ist erfunden. **[Middelfart][middelfart]:** Kirchturm und Kulturhaus geschätzt. **Antwort 2026-12-28:** in Ordnung.
- [x] **M7 [Dubrovnik][dubrovnik] und Inseln:** Mauerhöhen geschätzt, Fähren in [Gruž][gruz] erfunden, [Lopud][lopud] und [Okuklje][okuklje] ohne Quelle. **Antwort 2026-12-28:** passt.
- [x] **M8 Dänische Tiefen:** Ankerlieger in der [Dyvig][dyvig] und vor [Korshavn][korshavn] liegen neu; bei Sønderborg ist eine Untiefe entfernt, die nur im groben Raster stand. **Antwort 2026-12-28:** in Ordnung.
- [x] **M9 Dunst und Farben:** Leuchtet der Raps kräftig genug? **Antwort 2026-12-28:** passt.

Es fehlt:

- [ ] **M10 Fotos:** nützlich für 99 Häfen, die [Fotoliste](fotos.md) nennt Motive und beginnt mit den 24 dringendsten. Als Erstes [Yachthafen Sønderborg][soenderborg] (Hafenbüro, Café, Hallen, Einfahrt). **2026-12-31:** frei zugängliche Fotos für alle offenen Häfen gesammelt, Abhakliste F0; eigene Fotos helfen weiter bei den dort genannten Lücken.
- [ ] **M11 Adria:** Muring in [Korčula][korcula] im Ost- oder Westhafen? Nachtansteuerung [Trogir][trogir] mit Bakenlicht? Sind die Steinblöcke der Molen zu groß?
- [x] **M12 Auguste:** Großmast versetzen? Ankern am [Haringvreter][haringvreter] erlaubt? **Antwort 2026-12-28:** passt.
- [ ] **M15 Fotos bei Tageslicht** für die Hausfarben (E5): [Hvar][hvar], [Korčula][korcula], Vis, [Rab][rab], [Mali Lošinj][losinj], [Dubrovnik][dubrovnik]. **2026-12-31:** Tageslichtfotos für alle sechs gefunden (F0).
- [x] **M30 Scherze:** Beantwortet am 2026-12-29 ([Stand](scherze.md)); offen nur die Stelle auf Store Okseø. Welche bleiben, werden anders oder kommen weg? ([Liste](scherze.md)) Wo auf Store Okseø standen Haus und Werft? Angenommen: hinter dem Anleger im Nordwesten.
- [x] **M31 Einstellungen und Menü:** B gewählt und gebaut (2026-12-29). Ton, Grafik, Verkehr, Scherze, Flüche und Schalter an einem Ort, gemerkt auf dem Gerät. Drei Entwürfe: (A) Zahnrad in der Leiste, (B) alles im Menü ☰, (C) im Pausenbild. Empfohlen: B.
- [x] **M29 Steg C in Flensburg:** Der dritte von der Hafenspitze aus stimmt (Antwort 2026-12-29).
- [ ] **M16 Kurzer Test auf echtem iPhone und Tablet** (D9), auch Tempo auf einem älteren Tablet (E16).
- [x] **M17 Englische Fassung:** Freiwillige lesen gegen, oder der Eigner; sonst langsam live stellen, hinter einem Schalter (Antwort 2026-12-29, für N).
- [ ] **M14 Wo sollen geteilte Fotos liegen?** Nur auf dem Gerät und im Teilen-Menü (kein Server nötig), oder eine öffentliche Galerie auf der Webseite? Die braucht Speicherplatz, eine Prüfung vor dem Veröffentlichen und einen Abschnitt im Datenschutz.
- [ ] **M18 Reviere aus der Luft (L7):** Luftbilder aus der App oder echte Fotos? Orte von jedermann: Reicht es am Anfang, eigene Orte per Link zu teilen? ([Plan](flugsimulation.md))
- [x] **M19 Häuser in Deutschland (A1):** Farben und Mischung passen (Antwort 2026-12-29).
- [x] **M20 Stege (B3):** Liegen in [Middelburg][middelburg], [Goes][goes], [Rab][rab], [Troense][troense] und [Thurø Bund][thuroebund] einzelne Stege wirklich ohne Zugang im Wasser? Fotos oder Erinnerung genügen.
  **Nach Fotos und Hafenseiten (2026-12-31, F0):** Nein, überall Zugang vom Land: Goes und Middelburg Längsstege an der Kade mit Fingern auf Holzpfählen, Rab Marina mit vier Schwimmstegen, Troense und Thurø alle Stege vom Ufer. Damit kann B3 die losen Stege anbinden; B3 fertig 2026-12-31.
- [x] **M21 Klang (H12, H13):** Klingen Motor und Aufprall gut? Unter Segeln heißt Hebel auf null „Motor aus“: Er läuft 2,5 s nach, beim nächsten Gasgeben hört man den Anlasser, Schub gibt es sofort; recht so? Welche Motoren haben Folkeboot, Contessa 32, Avenir und Vindö (heute nach Alter und Größe zugeordnet)? Soll die Drehzahlanzeige von Schoner und Motorkreuzer niedriger werden, passend zum Ton (450 bis 1500 und 650 bis 2600 U/min)? **Rückmeldung 2026-12-28:** Motor zu hell, mehr Bass, tiefer; umgesetzt (`TIEFER` in `klangMotor.ts`), noch einmal anhören. Aufprall: kein Glas, brechender Kunststoff, Schaben an der Mauer; umgesetzt. **Klang abgenommen 2026-12-28.** Offen nur noch Motoren je Boot, Anlasser und Drehzahlanzeige. **Abgenommen am 2026-12-29.**
- [x] **M22 Bucht (H20):** entschieden am 2026-12-29: für alle an, Schalter weg, die Crew meldet, was nicht geht.
- [x] **M23 Bauten (A8, A9):** dreimal ja (2026-12-29), siehe F19.
- [x] **M24 Schiffe (C3, C4):** nach eigenem Ermessen, Fotos gibt es keine (2026-12-29), siehe F20.
- [x] **M25 Containerhafen (C8):** entschieden am 2026-12-29: eigener Startplatz auf der Weser vor der Stromkaje, siehe C9.
- [ ] **M26 Schleusen (C4c):** Hooksiel, Vlissingen und Enkhuizen sind gebaut. Weitere? Soll in Stavoren auch die gebogene Südkammer befahrbar werden (neue Torart)? Gibt es Fotos von Schleuse, Brücken und Schleusenhaus?
- [x] **M27 Nachtlichter (E20):** Hinweis „Laternen erfunden“ entfernt, Split bleibt angestrahlt (2026-12-29).
- [ ] **M28 Fahrende Schiffe:** (In Aufgaben erstmal nicht, entschieden 2026-12-29.) Foto der Weserfähre und des Anlegers Lemwerder?
- [ ] **M31 Trainer (I9):** Soll er sich den Lernstand dauerhaft merken? Dürfen der Hinweis „Der Kartentisch braucht Platz“ und der Trainer-Knopf auch Flaggen, Lichter und Schall nennen (I12)?
- [ ] **M32 „Was stimmt nicht?“ (I7):** Aufgabe 8 zeigt das Vorsegel zu weit offen, weil „zu dicht“ schon geübt wird; die Titel nennen das Symptom statt des Segels. Beim Reffen erfüllt im Modell auch ein weit offenes, ungerefftes Groß fast die Ziele. So lassen?

## O. Übungen großartig machen

Wunsch vom 2026-12-28: Wer lieber übt als frei fährt, soll genauso viel Freude haben. Ausführlich im [Plan](uebungen.md). Einzelne Lektionen stehen weiter in Paket I.

- [ ] **O1 Alle Vorführungen in Safari auf dem Tablet abspielen,** automatisch im Simulator, Mängel beheben. Läuft nebenbei, sobald D9 steht. Stand 2026-12-30, alle Motor-Vorführungen mit allen Booten in Node gerechnet: Beim Eindampfen wurde eingekuppelt, während die Achterspring noch im Wasser lag; behoben und im Selbsttest. Offen: „Eindampfen in die Achterspring“ mit der Sunbeam 40 bleibt bei rund 16° stehen, „Rückwärts in die Box“ mit dem Folkeboot kommt nicht an, „Rückwärts aus der Box“ mit dem Folkeboot berührt zweimal und kuppelt 0,7 s zu früh ein.
- [ ] **O2 Alle Übungen von Hand durchspielen,** Befunde als Tabelle.
- [ ] **O3 Bedienung:** noch einmal ab der entscheidenden Stelle, Vorführung anhalten und selbst übernehmen, kürzere Texte. Rückmeldung vom 2026-12-29: Die Übungen gefallen noch nicht, vor allem auf kleinen Geräten. Drei Entwürfe gezeichnet: A schmale Leiste oben, B Sprechblase des Skippers, C Anweisung direkt über den Bedienfeldern. Entscheidung vom 2026-12-30: B, als Segellehrer mit Namen. Gebaut (`src/hafen/lehrer.ts`): Er nennt zuerst nur die Aufgabe, die Welt wartet, bis man loslegt; dann je Schritt eine Blase über den Instrumenten, die offen bleibt, bis man wieder aktiv wird, frühestens nach einer Sekunde. Am Ende schlägt er die nächste Übung oder freies Fahren vor. Er heißt Enno. Am 2027-01-01: kürzere Texte in allen Übungen; hinter dem Schalter `enno` (aus) leuchtet die Stelle zum Antippen (`src/hafen/zeigen.ts`), und nach einem Fehler geht es ab dem letzten Schritt weiter (Test `hafenEnno`). Offen: ansehen und entscheiden.
- [ ] **O4 Revierübungen:** erst Marstal, City-Sporthafen und Hvar, dann eine je Revier (mit I4).
- [x] **O7 Aufgaben und Übungen zusammenlegen** (Idee des Eigners, 2026-12-30): eine Auswahl mit elf Kacheln und einer Skizze je Übung, erst das Manöver, dann „hier im Hafen“ oder „mit Enno lernen“; danach dasselbe Manöver im gewählten Hafen. Sterne werden gemerkt. Ohne Schalter fest eingebaut, `lehrer` ist ausgebaut ([ADR 0048](../adr/0048-uebungen-nach-manoevern-mit-segellehrer.md)).
- [x] **O8 Übungshafen als Fördeby mit der „Segelschule Auguste“** (Ideen des Eigners, 2026-12-30): erfundener Nachbarort von Glücksburg an der Flensburger Förde. Schulhaus mit Schild, Terrasse und Enno davor, Optis und Yachten an Land, Kiosk, Häuser am Kai auf den alten Grundrissen, dahinter das Dorf mit Kirche, Straßen und Laternen; je Thema ein Wimpel am Mast, bunt, wenn alle seine Übungen geschafft sind. Kaikanten, Dalben, Liegeplätze und Windschutz unverändert. Name, Zeichen und Gebäude der echten Yachtschule in Glücksburg werden nicht verwendet.
- [ ] **O11 Merkpunkte in den Texten der Übungen:** Enno nennt statt Gradzahlen, worauf man in Fördeby zuhält (Kirchturm, rotes Haus, blaue Schule); dabei die Texte kürzen.
- [ ] **O9 Hinweise zur Lage und Vorführen im echten Hafen:** Enno leitet aus Wind, Liegeplatz und Boot einen Rat ab. Versuch: Ablegen im gewählten Hafen vorführen, aber nur anbieten, wenn eine Rechnung im Hintergrund ohne Berührung durchläuft.
- [x] **O10 In jedem Hafen mindestens drei Übungen** (Wunsch des Eigners, 2026-12-30): „Mensch über Bord“ mit der Übungsboje (`mob`), auf freiem Wasser mit mindestens 70 m Halbmesser (`freiwasser.ts`); in Goes, Stade, Lemmer Ort, Zierikzee, Vordingborg, Middelburg und Fedderwardersiel ist dafür kein Platz, „Anker auf“ in jeder der 21 Buchten (`ankerauf`). Nur an der Stromkaje bleibt es bei einer, dort legen Containerschiffe an. `scripts/test-hafen.ts` prüft die Zahl je Ort.
- [ ] **O12 Weitere Übungen im echten Hafen:** Festmacheboje aufnehmen, wo OpenStreetMap Bojen kennt; Ankern mit Landleine in engen kroatischen Buchten.
- [x] **O13 Übungsschleuse wird „Fördeby Schleuse“** (Wunsch des Eigners, 2026-12-30): erledigt am 2026-12-30, liegt am Ostrand von Fördeby mit Kanal und Binnensee (ADR 0049).
- [ ] **O14 Muring verständlicher** (2026-12-30): Beim Aufnehmen der Muringleine zeigt Enno, wo man tippen muss („aufnehmen“ in der Leinentafel); mit O3. Gebaut 2027-01-01 hinter dem Schalter `enno`, offen ist nur die Entscheidung.
- [ ] **O15 Römisch-katholisch anlegen** (Idee vom 2026-12-30, wie in Griechenland): Buganker fallen lassen und rückwärts an die Pier, genug Kette stecken; Ablegen am Anker heraus, gekreuzte Ankerketten der Nachbarn. Gut mit einem Revier Ionisches Meer (L8).
- [ ] **O16 Ankertraining** (Idee vom 2026-12-30): Ankern unter mehreren Liegern, vor allem römisch-katholisch an der Pier: den Anker so legen, dass die eigene Kette nicht über die der Nachbarn läuft (gerade zurücksetzen, Ankerplatz vor dem eigenen Liegeplatz wählen). Liegt sie doch darüber, gibt es beim Ankerauf Ärger mit dem Nachbarn.
- [ ] **O5 Nachbesprechung und Bewertung:** eigene Spur neben der Vorführung, die zwei Momente, auf die es ankam.
- [ ] **O6 Dranbleiben:** Lernpfade, kleine Fahrten, Aufgabe des Tages, passende Übung nach einem missglückten Anlegen.

## P. Wellen

Seegang gibt es bisher nur im Übungshafen. Schwell großer Schiffe steht bei C6. Einstellbar neben dem Wind und im Link teilbar.

- [ ] **P3 Schwell in bekannten Einfahrten** (Wunsch vom 2026-12-28, verkleinert am 2026-12-29): nur dort, wo er das Boot beim Manöver spürbar versetzt, nicht als reine Optik und nicht in jedem Hafen. Heute gibt es Seegang nur im Übungshafen, weil das Wellenmodell nur dessen Mole kennt (`molenSchutz` in `src/physics/seegang.ts`).
  Nötig: Schutz hinter Molen und Land aus dem Hafenplan je Wellenrichtung, für Physik und Wasserbild gleich. Neue Entscheidung (ADR), denn es berührt die Physik. Dabei klären: In der Stufe „einfach“ zeigt das Wasser keine Schiffswelle, und 0,6 m Schwell im Hafen ist viel.
- [ ] **P4 Mann über Bord bei Welle** ([Idee](hafenkino-ideen.md#mann-über-bord-bei-welle)).
- [ ] **P5 Aufstoppen und Boje bei Welle** ([Idee](hafenkino-ideen.md#aufstoppen-und-boje-bei-welle)).

## Q. Neue Reviere für englischsprachige Gäste

Wunsch vom 2026-12-28, gehört zur englischen Fassung (N). Die Orte sind Vorschläge. Je Revier mindestens sechs Häfen und Ankerbuchten, Ablauf in [haefen-ausbauen.md](../haefen-ausbauen.md). Vor jedem Revier klären: Quelle und Lizenz für Tiefen und Höhen, Fotos als Vorlage.

- [ ] **Q1 Flaggen** Schweden, Norwegen, Großbritannien an Gastbooten; Flagge und Heimathafen des eigenen Boots wählbar.
- [ ] **Q2 Solent und Isle of Wight:** Kern in dieser Folge: Cowes, Yarmouth, Lymington, Hamble, Island Harbour (River Medina); danach Portsmouth (Gunwharf Quays) und Bembridge (Barre, nur bei Hochwasser),
  später Beaulieu River, Newtown Creek, Wootton Creek, Poole. Neu: großer Tidenhub, Strom quer zur Box, Fingerstege, Boje und Pfahl im Strom, viel Verkehr mit Fähren, Backstein, Fachwerk und Kreideküste.
- [ ] **Q5 West Country (South Devon und Cornwall),** Vorschlag eines Nutzers vom 2026-12-29: Kern in dieser Folge: Dartmouth (mit Kingswear und Castle), Salcombe (Barre, verzweigt),
  Fowey, Falmouth, St Mawes, Mevagissey (enges Fischerbecken); später Brixham, Plymouth Sutton Harbour, Charlestown, River Yealm, Weymouth. Neu: Flussmündungen mit enger Einfahrt,
  Bojenfelder statt Marina, Schiefer und Granit, Steilküste. Für Q2 und Q5 gilt: Gezeiten und Strom gehören zum Revier (Einfahrt bei Niedrigwasser prüfen), Tiefen aus amtlicher Quelle
  (UKHO/Admiralty, Lizenz klären), OSM nur für Geometrie; je Hafen zwei bis drei Fotos (Luft, vom Wasser, Ort) mit Urheber und Lizenz; lieber wenige Häfen gut als viele dünn.
- [ ] **Q3 Schwedische Schären,** Vorschlag eines Nutzers vom 2026-12-29, als drei eigene Gebiete statt einer Küste:
  - **Entschieden 2027-01-01:** Bohuslän (Q3b) zuerst, davor H25.
  - **Quellen geprüft 2027-01-01:** Tiefen von Sjöfartsverket sind geschützt (Freigabe über die Försvarsmakten), kostenpflichtig und urheberrechtlich geschützt: nicht verwendbar.
    Tiefen darum wie in Dalmatien aus EMODnet, dazu Echolotspuren aus OpenSeaMap (PDDL) und Richtwerte aus Hafenführern, klar als Richtwerte gekennzeichnet.
    Höhen: Lantmäteriet Markhöjdmodell 1 m (STAC-API, gebührenfrei, Bedingungen für hochwertige Datensätze, Konto auf Geotorget und Antrag nötig);
    ersatzweise EMODnet-Geländehöhen wie bisher. Konto und Zugang da (2027-01-01), Lizenz der Markhöjdmodell CC BY 4.0.
  - **Käringön** angelegt (Schalter `fels`): Import, Feuer, Mängelprüfung sauber. Fertig: Granit statt Gras, Felsplatten am Ufer, Kiefern, eine Felsstelle (Schäre östlich des Gästehafens) mit Aufgabe „Mit dem Bug an den Fels“.
    Fertig auch: Kirche (Westturm mit Laterne und Kupferspitze), Hausfarben nach Fotos, Hafentiefe 4 m, Kachelbild.
  - **Gullholmen** (Gästehafen) und **Roparen** (Naturhafen zwischen Härmanö, Roparen und Slipestenen, Ankern und Bug am Fels) angelegt, Schalter `fels`.
    Felsstellen werden im Import gesucht (je Ort vier) und im Hafenplan gezeigt; offen: mit echten Plätzen aus Hafenführern abgleichen, Zeichen auch im 3D-Bild.
    Offen für beide: Fotos als Vorlage und Prägendes (Gullholmen: Häuser dicht am Sund; Kirche ist da), Tiefen im Naturhafen nur Richtwert.
    Offen: Felsplatte an der Felsstelle wirkt wie eine Rampe neben einer Kante, in Augenhöhe aus der Nähe goldbraune senkrechte Flächen an der Wasserlinie (vermutlich die Spiegelung, Einschätzung des Eigners; Bild `hafen-bilder.ts roparen "25,-95,3>58,-80,1"`), Statue „Käringen“ im Hafen, Bootshäuser (Sjöbodar) am Wasser, Heckboje im Gästehafen.
  - **Q3a Stockholmer Schärengarten:** Sandhamn (KSSS), Vaxholm (Festung), Möja Kyrkviken, Grinda Hemviken, Utö Gruvbryggan, Finnhamn.
  - **Q3b Bohuslän:** Marstrand (Carlsten), Smögen (Smögenbryggan), Fjällbacka (Vetteberget), Käringön, Grundsund; später Mollösund, Hamburgsund, Dyrön, Skärhamn.
  - **Q3c Sankt Anna und Gryt** (nach Q3a und Q3b): zuerst Harstena, später Tyrislöt, Arkösund, Fyrudden, Stegeborg.
  - Neu: runde Granitfelsen, rote und weiße Holzhäuser und Bootsschuppen, Wald- gegen kahle Felsinseln, Steine knapp unter Wasser, Heckboje, Päckchen,
    Naturhafen ohne Steg, Ankern in der Bucht und **Festmachen mit dem Bug am Felsen und Heckanker** (eigene Erweiterung der Simulation, als eigener Punkt unter H einplanen, wenn Q3 ansteht).
  - Tiefen und Steine aus Sjöfartsverket-Seekarten (Lizenz klären), OSM nur für Geometrie; je Hafen bis zu vier Fotos (Luft mit Inseln, Einfahrt, vom Wasser, bei Naturhäfen die Felsstelle), Urheber und Lizenz je Bild.
- [ ] **Q4 Bornholm und Erbseninseln** (später): Rønne, Hammerhavn, Allinge, Gudhjem, Svaneke, Nexø, Christiansø mit Frederiksø. Neu: enge Felshäfen, Räuchereien, Festung.

## N. Englische Fassung

Wunsch vom 2026-12-28. **Entschieden: nur britisches Englisch.** Umfang, Ton, Beispiele für Flüche und bekannte Fallen im [Plan](englisch.md).

- [ ] **N1 Passen die Texte?** Prüfung aller Fenster und Knöpfe auf iPhone, Tablet und Rechner, zuerst auf Deutsch. Stand 2026-12-29: `scripts/textpruefung.ts` prüft Seiten, Startauswahl und alle 42 Übungen samt Vorführung in vier Bildgrößen; Kacheln der Reviere und Kopfleiste des Kartentischs behoben. Offen: Die Übungskarte muss man hochkant bei 24, quer bei 32 von 84 Ansichten rollen (Umbau mit O3). Geprüft sind auch Menüs, Feedback, Hafenplan, „Stelle merken“, die Einstellungen vor dem Start und die Blätter im Segelplan: auf Deutsch passt dort alles. Vor der englischen Fassung zu lösen (`--laenger`, Texte 30 % länger, Telefon): Namen der Aufgaben vor dem Start, lange Bootsnamen, „Unterliekspannung“ im Segelplan, Kopfleiste des Kartentischs quer. Nicht geprüft: Fenster des Kartentischs (Törn, Szenario, Bücher, Trainer).
- [ ] **N2 ADR** zu Ablage der Texte, Adressen und Spracherkennung.
- [ ] **N3 Begriffsliste** und Tonbeispiele zum Abnicken.
- [ ] **N4 Umschalter** im Menü ☰, Browsersprache, Zahlen und Einheiten.
- [ ] **N5 Hafenkino** samt Flüchen, Hilfe, Startseite und Hafenliste; Gegenlesen; einschalten.
- [ ] **N6 Segelplan**
- [ ] **N7 Kartentisch** mit den Scheinen der RYA.

# Erledigt

| Thema | Live seit |
|---|---|
| Faaborg, Nachbarboote, gemalte Bäume, Einfahrt Sønderborg, Tiefen Niederlande | 2026-12-27 |
| Auguste nach Fotos, mit Achterkajüte; neues Boot Avenir | 2026-12-27 |
| Revier Split und Inseln mit Pinien, Zypressen, Macchia; Muringplätze an den Stadtkais | 2026-12-27 |
| Bäume nach Satellitenkarte, Hecken, Wege und Gräben für alle Häfen | 2026-12-27 |
| Stelle merken und als Link teilen; Steuerrad kreisförmig drehen | 2026-12-27 |
| Revier Dubrovnik, Mljet und Lastovo; Weinberge, Olivenhaine, Lavendel, Felder | 2026-12-27 |
| Leine an den Steg trotz „Ins Päckchen“, Auswahl „Ansage“ entfernt | 2026-12-27 |
| Genauere Tiefen in allen dänischen Häfen | 2026-12-28 |
| Pfahlwerk unter allen Stegen, Führungspfähle in Häfen mit Tide | 2026-12-28 |
| Häuserblocks mit Innenhof in 14 weiteren Orten | 2026-12-28 |
| Alte Segler, Fähren und Packhäuser in Svendborg und Marstal | 2026-12-28 |
| Windräder in Dänemark und Deutschland | 2026-12-28 |
| Middelfart: Gammel Havn, Nyhavn, Marina | 2026-12-28 |
| Revier Elbe und Weser, acht Orte; Mängel daraus in A bis E | 2026-12-28 |
| Revier Flensburger Förde, 13 Orte; Mängel daraus in A, B und F | 2026-12-28 |
| Reffen, Zeiten zum Setzen und Bergen (seit 2026-12-29 für alle) | 2026-12-28 |
| Übungssteg mit schmalen Auslegern samt Lektion (seit 2026-12-29 für alle) | 2026-12-28 |

Früher Erledigtes steht in `src/ui/neues.ts` und in den [Entscheidungen](../adr/README.md).

[aeroeskoebing]: https://auguste-von-orust.de/hafenkino/?hafen=aeroeskoebing
[agersoe]: https://auguste-von-orust.de/hafenkino/?hafen=agersoe
[birkholm]: https://auguste-von-orust.de/hafenkino/?hafen=birkholm
[bockholmwik]: https://auguste-von-orust.de/hafenkino/?hafen=bockholmwik
[borkum]: https://auguste-von-orust.de/hafenkino/?hafen=borkum
[bremerhaven]: https://auguste-von-orust.de/hafenkino/?hafen=bremerhaven
[cuxhaven]: https://auguste-von-orust.de/hafenkino/?hafen=cuxhaven
[dubrovnik]: https://auguste-von-orust.de/hafenkino/?hafen=dubrovnik
[dybvig]: https://auguste-von-orust.de/hafenkino/?hafen=dybvig
[dyvig]: https://auguste-von-orust.de/hafenkino/?hafen=dyvig
[egernsund]: https://auguste-von-orust.de/hafenkino/?hafen=egernsund
[enkhuizen]: https://auguste-von-orust.de/hafenkino/?hafen=enkhuizen
[faaborg-stadt]: https://auguste-von-orust.de/hafenkino/?hafen=faaborg-stadt
[fedderwardersiel]: https://auguste-von-orust.de/hafenkino/?hafen=fedderwardersiel
[femoe]: https://auguste-von-orust.de/hafenkino/?hafen=femoe
[flensburg]: https://auguste-von-orust.de/hafenkino/?hafen=flensburg
[flensburg-museum]: https://auguste-von-orust.de/hafenkino/?hafen=flensburg-museum
[gelting]: https://auguste-von-orust.de/hafenkino/?hafen=gelting
[glueckstadt]: https://auguste-von-orust.de/hafenkino/?hafen=glueckstadt
[goes]: https://auguste-von-orust.de/hafenkino/?hafen=goes
[greetsiel]: https://auguste-von-orust.de/hafenkino/?hafen=greetsiel
[gruz]: https://auguste-von-orust.de/hafenkino/?hafen=gruz
[hamburg]: https://auguste-von-orust.de/hafenkino/?hafen=hamburg
[haringvreter]: https://auguste-von-orust.de/hafenkino/?hafen=haringvreter
[helgoland]: https://auguste-von-orust.de/hafenkino/?hafen=helgoland
[hindeloopen]: https://auguste-von-orust.de/hafenkino/?hafen=hindeloopen
[hoernum]: https://auguste-von-orust.de/hafenkino/?hafen=hoernum
[hoeruphav]: https://auguste-von-orust.de/hafenkino/?hafen=hoeruphav
[hooksiel]: https://auguste-von-orust.de/hafenkino/?hafen=hooksiel
[hoorn]: https://auguste-von-orust.de/hafenkino/?hafen=hoorn
[hvar]: https://auguste-von-orust.de/hafenkino/?hafen=hvar
[karrebaeksminde]: https://auguste-von-orust.de/hafenkino/?hafen=karrebaeksminde
[kerteminde]: https://auguste-von-orust.de/hafenkino/?hafen=kerteminde
[komiza]: https://auguste-von-orust.de/hafenkino/?hafen=komiza
[korcula]: https://auguste-von-orust.de/hafenkino/?hafen=korcula
[korshavn]: https://auguste-von-orust.de/hafenkino/?hafen=korshavn
[krk]: https://auguste-von-orust.de/hafenkino/?hafen=krk
[langballigau]: https://auguste-von-orust.de/hafenkino/?hafen=langballigau
[lemmer-ort]: https://auguste-von-orust.de/hafenkino/?hafen=lemmer-ort
[lopud]: https://auguste-von-orust.de/hafenkino/?hafen=lopud
[losinj]: https://auguste-von-orust.de/hafenkino/?hafen=losinj
[marinaminde]: https://auguste-von-orust.de/hafenkino/?hafen=marinaminde
[marstal]: https://auguste-von-orust.de/hafenkino/?hafen=marstal
[medemblik]: https://auguste-von-orust.de/hafenkino/?hafen=medemblik
[middelburg]: https://auguste-von-orust.de/hafenkino/?hafen=middelburg
[middelfart]: https://auguste-von-orust.de/hafenkino/?hafen=middelfart
[middelfart-marina]: https://auguste-von-orust.de/hafenkino/?hafen=middelfart-marina
[norderney]: https://auguste-von-orust.de/hafenkino/?hafen=norderney
[nyord]: https://auguste-von-orust.de/hafenkino/?hafen=nyord
[ochseninseln]: https://auguste-von-orust.de/hafenkino/?hafen=ochseninseln
[okuklje]: https://auguste-von-orust.de/hafenkino/?hafen=okuklje
[omoe]: https://auguste-von-orust.de/hafenkino/?hafen=omoe
[oudeschild]: https://auguste-von-orust.de/hafenkino/?hafen=oudeschild
[pula]: https://auguste-von-orust.de/hafenkino/?hafen=pula
[quellental]: https://auguste-von-orust.de/hafenkino/?hafen=quellental
[rab]: https://auguste-von-orust.de/hafenkino/?hafen=rab
[rovinj]: https://auguste-von-orust.de/hafenkino/?hafen=rovinj
[sipan]: https://auguste-von-orust.de/hafenkino/?hafen=sipan
[soenderborg]: https://auguste-von-orust.de/hafenkino/?hafen=soenderborg
[soenderborg-stadt]: https://auguste-von-orust.de/hafenkino/?hafen=soenderborg-stadt
[split]: https://auguste-von-orust.de/hafenkino/?hafen=split
[stade]: https://auguste-von-orust.de/hafenkino/?hafen=stade
[stavoren]: https://auguste-von-orust.de/hafenkino/?hafen=stavoren
[stiniva]: https://auguste-von-orust.de/hafenkino/?hafen=stiniva
[stubbekoebing]: https://auguste-von-orust.de/hafenkino/?hafen=stubbekoebing
[svendborg-stadt]: https://auguste-von-orust.de/hafenkino/?hafen=svendborg-stadt
[terschelling]: https://auguste-von-orust.de/hafenkino/?hafen=terschelling
[thuroebund]: https://auguste-von-orust.de/hafenkino/?hafen=thuroebund
[troense]: https://auguste-von-orust.de/hafenkino/?hafen=troense
[trogir]: https://auguste-von-orust.de/hafenkino/?hafen=trogir
[veere]: https://auguste-von-orust.de/hafenkino/?hafen=veere
[vegesack]: https://auguste-von-orust.de/hafenkino/?hafen=vegesack
[vejroe]: https://auguste-von-orust.de/hafenkino/?hafen=vejroe
[vlieland]: https://auguste-von-orust.de/hafenkino/?hafen=vlieland
[vlissingen]: https://auguste-von-orust.de/hafenkino/?hafen=vlissingen
[vordingborg]: https://auguste-von-orust.de/hafenkino/?hafen=vordingborg
[wackerballig]: https://auguste-von-orust.de/hafenkino/?hafen=gelting
[wedel]: https://auguste-von-orust.de/hafenkino/?hafen=wedel
[workum]: https://auguste-von-orust.de/hafenkino/?hafen=workum
[zierikzee]: https://auguste-von-orust.de/hafenkino/?hafen=zierikzee
[balvanida]: https://auguste-von-orust.de/hafenkino/?hafen=balvanida
[bol]: https://auguste-von-orust.de/hafenkino/?hafen=bol
[brouwershaven]: https://auguste-von-orust.de/hafenkino/?hafen=brouwershaven
[cadzand]: https://auguste-von-orust.de/hafenkino/?hafen=cadzand
[cavtat]: https://auguste-von-orust.de/hafenkino/?hafen=cavtat
[cres]: https://auguste-von-orust.de/hafenkino/?hafen=cres
[ilovik]: https://auguste-von-orust.de/hafenkino/?hafen=ilovik
[komolac]: https://auguste-von-orust.de/hafenkino/?hafen=komolac
[krivica]: https://auguste-von-orust.de/hafenkino/?hafen=krivica
[krknjasi]: https://auguste-von-orust.de/hafenkino/?hafen=krknjasi
[lemmer]: https://auguste-von-orust.de/hafenkino/?hafen=lemmer
[lucice]: https://auguste-von-orust.de/hafenkino/?hafen=lucice
[maslinica]: https://auguste-von-orust.de/hafenkino/?hafen=maslinica
[medemblik-marina]: https://auguste-von-orust.de/hafenkino/?hafen=medemblik-marina
[middelfart-nyhavn]: https://auguste-von-orust.de/hafenkino/?hafen=middelfart-nyhavn
[milna]: https://auguste-von-orust.de/hafenkino/?hafen=milna
[polace]: https://auguste-von-orust.de/hafenkino/?hafen=polace
[pomena]: https://auguste-von-orust.de/hafenkino/?hafen=pomena
[sesula]: https://auguste-von-orust.de/hafenkino/?hafen=sesula
[skrivenaluka]: https://auguste-von-orust.de/hafenkino/?hafen=skrivenaluka
[starigrad]: https://auguste-von-orust.de/hafenkino/?hafen=starigrad
[stoncica]: https://auguste-von-orust.de/hafenkino/?hafen=stoncica
[svendborg]: https://auguste-von-orust.de/hafenkino/?hafen=svendborg
[velilosinj]: https://auguste-von-orust.de/hafenkino/?hafen=velilosinj
[vinogradisce]: https://auguste-von-orust.de/hafenkino/?hafen=vinogradisce
[vis]: https://auguste-von-orust.de/hafenkino/?hafen=vis
[vrboska]: https://auguste-von-orust.de/hafenkino/?hafen=vrboska
[vrsar]: https://auguste-von-orust.de/hafenkino/?hafen=vrsar
[zaklopatica]: https://auguste-von-orust.de/hafenkino/?hafen=zaklopatica
