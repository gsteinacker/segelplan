# Plan: offene Pakete und Erledigtes

Stand: 2026-12-28. Diese Datei ist die eine Stelle für den ganzen Plan. Oben steht, was **offen** ist, in Paketen mit einzelnen Punkten; unten, was **erledigt** ist.
Einzelheiten stehen in den verlinkten Plänen. Rückmeldungen von Nutzern gehen vor.

**So wird die Liste geführt:** Jeder Mangel und jeder Wunsch bekommt einen eigenen Punkt mit Kennung (A1, B3 …). Ein erledigter Punkt wird abgehakt, „live“ erst, wenn die Webseite
ihn ausliefert. Sind alle Punkte eines Pakets abgehakt, wandert es als eine Zeile nach unten. Was ein Paket nicht mehr schafft, zieht in ein anderes um, statt es offen zu halten.

## Überblick

| Paket | Thema | Offen | Warum jetzt |
|---|---|---|---|
| **A** | Häuser und Dächer | 9 | größter sichtbarer Mangel: rund 10.000 falsche Flachdächer in 36 Einträgen |
| **B** | Stege, Brücken und Bauten im Wasser | 8 | gemeldet; eine Ursache im Import erklärt die meisten Fälle |
| **C** | Schiffe und Wahrzeichen | 6 | gemeldet: Feuerschiff Hamburg |
| **D** | Startdialog, Hafen- und Bootswahl | 9 | Entwurf D ist ausgewählt |
| **E** | Boden, Ufer und Landschaft | 8 | zusammen mit dem Ausbau nach Fotos |
| **F** | Häfen nach Fotos, Hafen für Hafen | 8 Gruppen | nach A bis C, sonst doppelte Arbeit |
| **G** | Tiefen und Strom | 5 | wartet auf den Kartendienst der BAW |
| **H** | Boote und Bedienung | 8 | |
| **I** | Üben: Lektionen und Vorführungen | 5 | |
| **J** | Tempo und ältere Geräte | 5 | begleitet alle anderen |
| **K** | Werkzeuge und Regeln | 5 | |
| **L** | Große Themen | 4 | einzeln entscheiden |
| **M** | Wartet auf eine Antwort | 13 | Entscheidung oder Ortskenntnis nötig |

Vorgeschlagene Folge: **A, B, C** (die Ursachen einmal zentral beheben), dann **D**, dann **F** mit **E**. G, sobald der Dienst antwortet.

# Offen

## A. Häuser und Dächer

Gemeldet am 2026-12-28 an Stade und Hamburg, davor schon in Middelburg, Bagenkop, Sønderborg. Geprüft wurden alle 113 Einträge (`npx tsx scripts/hafen-maengel.ts`). Kroatien und die Niederlande
sind in Ordnung, betroffen sind **17 deutsche und 19 dänische** Einträge. Ursache: Gewinkelte und breite Häuser werden nur geneigt gedeckt, wenn ein Hafen `walmdach` trägt, und für
Deutschland gibt es keine eigene Bauweise. [Welcher Eintrag wo wirkt](../haefen-ausbauen.md#dächer-welcher-eintrag-wirkt-wo)

- [ ] **A1 Bauweise Deutschland** in `src/view/haeuser.ts`: Backstein und Putz, steile Dächer, Fachwerk, eigene Fenster. Heute leihen sich 11 Häfen die niederländische, die übrigen haben keine.
- [ ] **A2 Walmdach als Voreinstellung** statt Eintrag je Hafen; Ausnahmen nur mit Begründung (wie bei Bäumen und Hecken). Danach Dreiecke und Tempo messen.
- [ ] **A3 Deutsche Häfen durchsehen** (Anteil flach): Hamburg 59 %, Borkum 41, Stade 37, Bremerhaven 36, Vegesack 35, Cuxhaven 33, Quellental 33, Gelting und Wackerballig 29, Langballigau 28, Norderney 27, Bockholmwik 24, Wedel 22, Glückstadt 21, Greetsiel 18, Hörnum 18, Fedderwardersiel 11.
- [ ] **A4 Dänische Häfen durchsehen:** Marstal 67 %, Egernsund 64, Høruphav 64, Vordingborg 60, Sønderborg Yachthafen 57, Stubbekøbing 55, Femø 55, Svendborg (beide) 54, Dybvig 54, Karrebæksminde 51, Middelfart Marina 51, Kerteminde 48, Marina Minde 46, Ochseninseln 46, Vejrø 41, Nyord 34, Omø 32, Agersø 30.
- [ ] **A5 Fachwerk in Stade** wirkt nicht (`fachwerk` gilt nur für Dänemark). Mit A1 beheben.
- [ ] **A6 Hallen, Schuppen, Silos** sehen aus wie Wohnhäuser: Fensterreihen auf Lagerhallen (Stade Ostufer, Frederiksø in Svendborg, Marstaler Kai, Vegesack, Norderney). Eigene Wand und flach geneigtes Blechdach.
- [ ] **A7 Große moderne Häuser** in Hamburg und Bremerhaven: echte Flachdächer erkennen und als solche zeigen (Kante, Aufbauten), damit A2 sie nicht in Walmdächer verwandelt.
- [ ] **A8 Speicherstadt** als Backsteinzeile, Atlantic Hotel und Columbus-Center in Bremerhaven.
- [ ] **A9 Häuserblocks auf Helgoland:** Dort stecken Gebäudeteile ineinander, erst filtern, dann `--nur-bloecke`.

## B. Stege, Brücken und Bauten im Wasser

149 Stege oder Steggruppen in 37 Häfen erreichen kein Land, 31 Häuser in 18 Häfen stehen hoch im Wasser. Ein Teil davon ist richtig (Pontons, Dalbenstege), das klärt B3.

- [ ] **B1 Zugangsbrücken importieren** (`man_made=bridge`, `bridge=yes` auf Fußwegen): In der Karte vorhanden, vom Import ausgelassen. Hamburg 53 von 62, Gruž 6 von 6, Svendborg 4 von 5, dazu Bremerhaven, Vegesack, Glückstadt, Helgoland je 1. Mit Tide neigt sich die Brücke.
- [ ] **B2 Kleine Lücken schließen** (1,5 bis 4 m, vom Vereinfachen der Umrisse): Vlieland, Lošinj, Split, Oudeschild, Norderney, Okuklje, Šipan, Sønderborg Yachthafen, Nyord, Gelting, Teile von Thurø Bund. Im Import bis ans Ufer verlängern.
- [ ] **B3 Übrige lose Stege am Foto prüfen:** Thurø Bund 13, Middelburg 7, Rab 5, Egernsund, Troense, Terschelling, Haringvreter, Goes, Sønderborg Stadthafen je 3, Trogir, Vlissingen, Cuxhaven je 2, einzelne in Zierikzee, Enkhuizen, Medemblik, Lemmer, Pula, Krk, Vordingborg, Stade. Wer wirklich frei liegt, kommt mit `grund` in `scripts/data/hafen-maengel.json`.
- [ ] **B4 Hochhaus auf dem Ponton in Hamburg** (bei -50, -244, 245 m²): Ohne Höhe in der Karte gibt ihm `geschosse: [4, 6]` vier bis sechs Stockwerke. Häuser im Wasser ohne Höhe überall auf ein Geschoss begrenzen, im Bild und nicht nur im Import.
- [ ] **B5 Die übrigen 30 Häuser im Wasser:** Flensburg 4, Sønderborg Yachthafen 3, Quellental 3, Svendborg, Stade, Sønderborg Stadthafen, Troense, Norderney, Langballigau je 2, dazu Borkum, Cuxhaven, Wedel, Gelting, Thurø Bund, Karrebæksminde, Krk, Dubrovnik. Meist Hafenmeister, Kassenhäuschen, Badehäuser: niedrig zeigen.
- [ ] **B6 Häuser über dem Wasser** auf Pfahlrost statt schwebend.
- [ ] **B7 Schwimmstege ohne Tide** je Hafen nach Fotos (`schwimmstege`), sonst stehen sie auf festen Pfählen.
- [ ] **B8 Molen aus Holz:** [Material prüfen](haefen-angleichen.md#molen-material-aus-der-karte) in Wyk, Svendborg, Rab, Birkholm, Sønderborg Stadthafen.

## C. Schiffe und Wahrzeichen

- [ ] **C1 Feuerschiff im City-Sporthafen Hamburg:** Dort liegt nur ein roter Dampfer mit Schornstein als Platzhalter. Eigene Schiffsform mit Laternenmast, nach Fotos.
- [ ] **C2 Prägendes je Hafen abhaken** (Schritt 3 der [Abnahme](../haefen-ausbauen.md#abnahme-pflicht-für-jeden-hafen)), zuerst in den neuen Revieren Elbe und Weser und Flensburger Förde.
- [ ] **C3 Platzhalter ersetzen:** Schlepper und Museumsschiffe in Bremerhaven, Segler im Museumshafen Flensburg, „Bonavista“ in Marstal (Maße fehlen).
- [ ] **C4 Plattbodenschiffe** in Enkhuizen und Hoorn; Fähren in Terschelling, Vlieland, Norderney, Hvar, Rab, Ærøskøbing.
- [ ] **C5 Kirchtürme und Höhen** in der Förde, in Middelfart und an der Elbe sind geschätzt: nach Fotos prüfen.
- [ ] **C6 Große Schiffe in Fahrt** auf Elbe und Weser mit Schwell.

## D. Startdialog, Hafen- und Bootswahl

Entwurf D ist am 2026-12-28 ausgewählt („gefällt mir sehr gut“): [Beschreibung](hafenkino-ideen.md#startdialog-und-hafenauswahl-neu-denken). Umsetzung hinter einem ausgeschalteten Schalter.

- [ ] **D1 Bootsauswahl** freigeben: Entwurf liegt als Bild vor, Antwort steht aus.
- [ ] **D2 Startseite des Hafenkinos** mit Fotokacheln: letzte Fahrt, Törns und Aufgaben, alle Reviere.
- [ ] **D3 Törns und Aufgaben:** großer Vorrat, gezeigt werden immer nur wenige, „Neu mischen“ zieht andere. Keine lange Liste zum Durchscrollen. Lektionen einreihen.
- [ ] **D4 Revier geöffnet:** Karte oben, Fotokacheln der Häfen darunter, Filter Altstadt, Ankern, Marina.
- [ ] **D5 Fotos aller Häfen** aus dem Spiel aufnehmen (rund 20 von 113 sind da), klein und erst beim Öffnen des Reviers geladen. Erst nach A und B, sonst zeigen sie die Mängel.
- [ ] **D6 Leiste im Hafen:** Ort, Boot, Wind, Tag, Aufgabe; Seltenes (Böen, Strom, Antrieb, Propeller, Belegung) in den passenden Fenstern.
- [ ] **D7 Suche** auch ohne Sonderzeichen („Korcula“ findet Korčula).
- [ ] **D8 Querformat und Tablet** entwerfen.
- [ ] **D9 Auf echtem iPhone prüfen,** nicht nur im kleinen Browserfenster.

## E. Boden, Ufer und Landschaft

- [ ] **E1 Gras bis an den Stadtkai:** Vorsetzen in Hamburg, Bremerhaven, Stade, Cuxhaven, Vegesack. `pflaster` setzen oder aus der Karte ableiten.
- [ ] **E2 Übergroßes Schilf an der Kaimauer** in Vegesack: `naturufer` darf an gemauerten Ufern nichts pflanzen.
- [ ] **E3 Altstadtpflaster** in Ærøskøbing und Svendborg; heller Kalkstein in Rovinj, Krk, Rab, Trogir, Hvar.
- [ ] **E4 Promenaden** in Pula, Rovinj, Mali Lošinj, Split, Trogir, Hvar (`src/view/promenade.ts`).
- [ ] **E5 Hausfarben der Adria** nach Fotos, auch für Häuserzeilen; Hafengebäude auf Norderney, Hooksiel, Borkum, Helgoland.
- [ ] **E6 Windräder in den Niederlanden** (Länderauszug fehlt); Größe meist geschätzt; Räder nach dem Wind drehen.
- [ ] **E7 Boote an Kanalufern** bei „voll“ in Medemblik, Enkhuizen, Hoorn, Zierikzee, Workum, Stavoren: erst prüfen, wo man liegen darf. Mehr Boote vor Klappbrücken, Middelburg voller.
- [ ] **E8 Dämmerung, Kleinteile, Segeltuch und Metall:** [Nacht](hafenkino-nacht.md#offene-fragen), [Fotorealismus](fotorealismus.md).

## F. Häfen nach Fotos, Hafen für Hafen

Ablauf: [Nach Fotos überarbeiten](haefen-angleichen.md#überarbeitung-nach-fotos-und-beschreibungen). Fertig sind Birkholm, Bagenkop, Korshavn, Lindelse Nor, Lyø, Dyvig, Troense, Thurø Bund, Ærøskøbing, Faaborg (beide), Sønderborg Stadthafen.

- [ ] **F1 Yachthafen Sønderborg:** Hafenbüro, Café, Hallen (Fotos fehlen, siehe M).
- [ ] **F2 Marstal und Svendborg:** Schiffe und Packhäuser stehen; offen die Hafenfront.
- [ ] **F3 Smålandsinseln:** Nyord, Femø, Vejrø, Omø, Agersø.
- [ ] **F4 Elbe und Weser:** Hamburg, Stade, Bremerhaven, Glückstadt, Vegesack, Cuxhaven, Wedel, Fedderwardersiel.
- [ ] **F5 Adria:** Rovinj, Mali Lošinj, Rab, Krk, Pula, danach Split, Trogir, Hvar und die Inseln.
- [ ] **F6 Niederlande:** Enkhuizen, Hoorn, Medemblik, Veere, Zierikzee, danach Stavoren, Workum, Hindeloopen.
- [ ] **F7 Deutsche Bucht:** Greetsiel, Helgoland, Norderney, danach die übrigen.
- [ ] **F8 Flensburger Förde:** Flensburg, Egernsund, Marina Minde, Gelting, Langballigau. Orte, die fehlen: Gråsten, Schleimünde, Maasholm.

## G. Tiefen und Strom

- [ ] **G1 Deutsche Bucht:** `scripts/easygsh.ts` holt die Ausschnitte, sobald der Dienst der BAW antwortet (zuletzt am 2026-12-28 nicht); der Import nutzt sie noch nicht.
- [ ] **G2 Elbe und Weser:** alle Tiefen sind Richtwerte, ebenso die deutsche Seite der Förde.
- [ ] **G3 Strom, der dem Fluss folgt,** statt überall gleich zu setzen.
- [ ] **G4 Sønderborg:** Strom im Sund, amtliche Signale der Brücke.
- [ ] **G5 Middelfart:** Strom im Belt belegen, heute nur ein Hinweis.

## H. Boote und Bedienung

- [ ] **H1 Schoner:** [zweites Vorsegel, richtige Namen](hafenkino-ideen.md#schoner-zweites-vorsegel-und-richtige-namen).
- [ ] **H2 Reffen** nach der Entscheidung (M2) einschalten und den Schalter ausbauen ([ADR 0044](../adr/0044-reffen-und-segelzeiten.md)).
- [ ] **H3 Schmale Ausleger** ebenso (M3), danach in echten Häfen ([ADR 0045](../adr/0045-schwimmstege-mit-auslegern.md)).
- [ ] **H4 Kamera** [nicht unter Deck](hafenkino-ideen.md#kamera-nicht-unter-deck).
- [ ] **H5 Hinnerk und Fiete** [für alle, mit Schalter](hafenkino-ideen.md#werftrechnung-und-zuschauer).
- [ ] **H6 Boje in Stiniva,** Bojenfelder in den Ankerbuchten.
- [ ] **H7 Festmachen** ist nur mit der HR 352 in allen Häfen durchgespielt: auch mit einem kleinen und einem großen Boot.
- [ ] **H8 Ansage des Skippers** bei Bedarf neu denken: darf bevorzugen, nichts ausschließen ([ADR 0037](../adr/0037-ansage-des-skippers.md)).

## I. Üben: Lektionen und Vorführungen

- [ ] **I1 [Vorführung „Kräftedreieck“](hafenkino-ideen.md#vorführung-kräftedreieck-mit-motorkreuzer-und-linksdrehender-vindö-50)** hängt mit Motorkreuzer 34 und linksdrehender Vindö 50. Fahrweise prüfen, nicht das Boot.
- [ ] **I2 Mann über Bord bei Welle** ([Idee](hafenkino-ideen.md#mann-über-bord-bei-welle)).
- [ ] **I3 Aufstoppen und Boje bei Welle** ([Idee](hafenkino-ideen.md#aufstoppen-und-boje-bei-welle)).
- [ ] **I4 Revieraufgaben der Adria:** Hvar bei Jugo verlassen, Komiža bei Westwind, enge Marina Korčula.
- [ ] **I5 Fehlerübung** „Crew springt auf den Schwimmer“ (mit H3).

## J. Tempo und ältere Geräte

- [ ] **J1 Messen auf älteren Geräten** ([Leistung](hafenkino-ideen.md#leistung-auf-älteren-smartphones)).
- [ ] **J2 Kleine Hänger** von 50 bis 100 ms auf dem M1.
- [ ] **J3 Ladezeit** von rund 14 s auf dem M1.
- [ ] **J4 Darstellungsstufen** feiner abstufen, auch wieder aufwärts, erst nach J1.
- [ ] **J5 Ruckeln auf dem Laptop** eines Sunbeam-Eigners (2026-12-26): nach Browser und Grafik fragen.

## K. Werkzeuge und Regeln

- [x] **K1 Hafenmängel prüfen:** `scripts/hafen-maengel.ts`, Teil von `npm test`; Abnahme in der Anleitung. Noch nicht live.
- [ ] **K2 Messstation** aufnehmen (`scripts/messstation.ts`), nur auf Zuruf starten.
- [ ] **K3 Ruckelsuche** aufnehmen, dazu [Regeln fürs Messen](haefen-angleichen.md#werkzeuge-und-regeln-für-assistenten).
- [ ] **K4 `scripts/pruefen.ts --help`** startet einen vollen Testlauf: unbekannte Schalter ablehnen.
- [ ] **K5 Einheitliche Fehlerwörter:** heute `ABWEICHUNG` und `FEHLER`.
- [ ] **K6 Prüfung erweitern:** Schiffe in Stegen, Hallen mit Wohnhausfenstern, Gras am Stadtkai, zu hohe Pflanzen an Mauern.

## L. Große Themen, einzeln entscheiden

- [ ] **L1 Wetterkunde** als eigene App ([Plan](wetterkunde.md), [eigene Fotos](wetterkunde-eigene-fotos.md))
- [ ] **L2 Binnenreviere:** Bodensee oder Chiemsee ([Weitere Häfen](hafenkino-ideen.md#weitere-häfen))
- [ ] **L3 Regatta,** erst auf Zuruf ([Plan](regatta.md))
- [ ] **L4 Ausbildung, Törn, Trainer:** [Hafenkino](ausbildung-hafenkino.md), [Kartentisch](ausbildung-kartentisch.md), [Segelplan](ausbildung-segelplan.md), [Häuser](hafenkino-haeuser.md), [Törn ablösen](toern-abloesen.md), [Trainer erweitern](trainer-erweitern.md)

## M. Wartet auf eine Antwort

Entscheiden:

- [ ] **M1 Bootsauswahl** im neuen Startdialog: Entwurf so umsetzen?
- [ ] **M2 Reffen einschalten?** `https://auguste-von-orust.de/hafenkino/?probe=reffen`. Passt die Dauer? Bei Starkwind schon gerefft starten? Soll die Crew beim Setzen und Bergen an Leinen und Fendern fehlen?
- [ ] **M3 Übungssteg mit schmalen Auslegern einschalten?** `?probe=schwimmsteg`, dazu Bockholmwik mit `?hafen=bockholmwik&probe=schwimmsteg`. Wie weich ist der Anschlag, darf die Crew danebentreten?

Ansehen, mit Ortskenntnis:

- [ ] **M4 Flensburger Förde:** Fehlt ein Ort? Der Ankerplatz an den Ochseninseln ist ohne Beleg gewählt, die Brücke in Egernsund öffnet sofort.
- [ ] **M5 Elbe und Weser:** Strom geschätzt; Stade, Fedderwardersiel und Bremerhaven zeigen immer halbe Tide. Die Schleuse zum Neuen Hafen ist in Wirklichkeit bis zur Saison 2027 gesperrt. In Wedel bleiben die westlichen Gassen leer. Vegesack statt Bremen, weil vor der Schlachte feste Brücken stehen.
- [ ] **M6 Svendborg und Marstal:** Welche Segler dort liegen, ist erfunden. **Middelfart:** Kirchturm und Kulturhaus geschätzt.
- [ ] **M7 Dubrovnik und Inseln:** Mauerhöhen geschätzt, Fähren in Gruž erfunden, Lopud und Okuklje ohne Quelle.
- [ ] **M8 Dänische Tiefen:** Ankerlieger in der Dyvig und vor Korshavn liegen neu; bei Sønderborg ist eine Untiefe entfernt, die nur im groben Raster stand.
- [ ] **M9 Dunst und Farben:** Leuchtet der Raps kräftig genug?

Es fehlt:

- [ ] **M10 Fotos:** Yachthafen Sønderborg (Hafenbüro, Café, Hallen, Einfahrt).
- [ ] **M11 Adria:** Muring in Korčula im Ost- oder Westhafen? Nachtansteuerung Trogir mit Bakenlicht? Sind die Steinblöcke der Molen zu groß?
- [ ] **M12 Auguste:** Großmast versetzen? Ankern am Haringvreter erlaubt?
- [ ] **M13 Klang** der Fluch-Stimme in Ordnung?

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
| Revier Elbe und Weser, acht Orte ([Plan](elbe-und-weser.md)); Mängel daraus in A bis E | 2026-12-28 |
| Revier Flensburger Förde, 13 Orte ([Plan](flensburger-foerde.md)); Mängel daraus in A, B und F | 2026-12-28 |
| Reffen, Zeiten zum Setzen und Bergen (ausgeschaltet, Schalter `reffen`) | 2026-12-28 |
| Übungssteg mit schmalen Auslegern samt Lektion (ausgeschaltet, Schalter `schwimmsteg`) | 2026-12-28 |

Früher Erledigtes steht in `src/segelschule/neues.ts` und in den [Entscheidungen](../adr/README.md).
