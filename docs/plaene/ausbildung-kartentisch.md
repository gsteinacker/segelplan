# Plan: Ausbildung am Kartentisch – Prüfungsbezug, Navigation, KVR, Wetter

Reihenfolge aller offenen Themen: [reihenfolge.md](reihenfolge.md)

- Stand: 2026-12-13
- Geltungsbereich: nur Kartentisch (Hafenkino und Segelplan später)
- Status: Stufen 0–2, Radar, Ansteuerung nach Sicht und Kanalinseln umgesetzt; offen sind Stufe 3 (Wetter) und
  die Reste unten

## Offen (Stand 2026-12-13)

1. **Stufe 3 – Wetterkunde** vollständig: Wettermodell `src/physics/wetter.ts`, Seewetterbericht, Bodendruckkarte,
   Aufgaben `wx-*`, Himmel und Seegang im Rundumblick, Wetter vor der Abfahrt in Törn und Szenario.
2. **Passage Plan (1e):** Wetterfenster, Wind gegen Strom und Feuer der Nacht – kommen mit Stufe 3.
3. **`gz-anschluss`** (Spring/Nipp-Unterschiede am Anschlussort): zurückgestellt, braucht Umbau des
   Gezeitenmodells (ADR 0015).
4. **Racon** im Radarbild: Kartendaten haben keine Racon-Angaben.
5. **KVR-Reste:** SeeSchStrO-Sonderzeichen und Sichtzeichen an Land; Flaggen als Aufgabe (im Buch vorhanden,
   siehe auch [trainer-erweitern.md](trainer-erweitern.md)); Peilen über die Zeit im Rundumblick selbst prüfen.
6. **Quellen klären:** siehe „Noch offen“ unter „Offene Punkte“.

## Ziel

Der Kartentisch soll den Navigationsstoff der üblichen Scheine abdecken und zeigen, wofür eine Aufgabe übt:
SBF See, SKS, SSS sowie RYA Day Skipper und Coastal Skipper/Yachtmaster. Neben Einzelaufgaben bleibt das
Besondere des Kartentischs erhalten: planen und dann fahren (Törn, Szenario) mit Rundumblick bei Tag, Nacht
und Nebel.

## Entscheidungen (geklärt am 2026-12-11)

| Frage | Entscheidung |
|---|---|
| Prüfungsbezug | Kürzel an jeder Aufgabe und Filter nach Schein in der Aufgabenliste |
| Gezeitenverfahren | Zwölferregel bleibt; dazu Tidenkurve (Admiralty-Art) und Interpolation Spring/Nipp |
| KVR | nur Erkennungs- und Entscheidungsaufgaben, kein laufender Verkehr in Törn und Szenario |
| Wetter | voller Umfang: Wissensaufgaben, Seewetterbericht, Bodendruckkarten, Wetter im Rundumblick, Wetter in der Planung |
| Fortgeschritten | Radarplot, Tidal Diamonds und Versegelungspeilung mit Strom kommen in den Plan |
| Pilotage | planen in der Karte und danach fahren, als neue Art von Szenario |
| Reihenfolge | Prüfungskürzel → Navigation, Gezeiten, Pilotage, Passage Plan → KVR → Wetter |
| Bezugsorte | Helgoland, Cuxhaven, Büsum, Norderney (wie im SKS-Begleitheft) |
| Wetter im Fahrkern | zuerst nur vor der Abfahrt; veränderliches Wetter unterwegs später |
| Fachbegriffe | deutsch, englisch in Klammern |

## Grundlage: Prüfungsstoff

Geprüft am 2026-12-11 an den Originalen, soweit frei verfügbar (ELWIS-Kataloge und -Musteraufgaben,
Durchführungsrichtlinien, DWD). Die RYA-Syllabi (Logbuch G158) sind nicht frei verfügbar; dort stützen wir uns
auf Wiedergaben von RYA-Schulen. **(?)** = nicht belegt.

| Schein | Navigation (belegt) | Karte, Hilfsmittel |
|---|---|---|
| SBF See | Navigationsaufgabe: 9 aus 15 Fragetypen (Aufgaben 286–300, Katalog seit 1.8.2023): rwK bestimmen und eintragen, MgK, Peilungen, Position entnehmen/eintragen, Distanz, Koppelort, Besteckversetzung, Zeit und Fahrt, Schifffahrtszeichen beschreiben (Farbe, Kennung, Toppzeichen, Nenntragweite, Feuerhöhe), Karteneintragung deuten. Typisch: Kreuzpeilung, Peilung und Abstand, GPS-Position prüfen, VTG rechtwinklig queren. **Kein Strom, keine Gezeitenrechnung** („kein Versatz durch Strom und Wind“, Fahrt über Grund); Stromraute und Gezeitentafel nur als Begriff | Übungskarte D 49 (INT 1463, Jade/Weser/Elbe), 8 feste Ausschnitte |
| SKS | Kartenaufgabe 90 min, 30 Punkte (ab 20 bestanden). Beschickungskette MgK → Abl → mwK → Mw → rwK → BW → KdW → BS → KüG nach DIN 13312; Stromdreieck (1 cm = 1 kn); Strom aus der **Gezeitenstromtabelle der Karte (Stromraute)** und aus dem Gezeitenstromatlas, bezogen auf HW Helgoland, Spring/Nipp; HW/NW am Bezugsort (Cuxhaven, Helgoland, Norderney, Büsum) und am Anschlussort mit Formblatt Gezeiten; Falldauer, Tidenstieg/-fall, Alter der Gezeit; Leuchtfeuer nach Karte und Leuchtfeuerverzeichnis, Leitsektor, Kimmabstand aus Tabelle; Ablenkung prüfen; Radar-Seitenpeilung (Head-up) → rwP, Racon; Kartenzeichen, Trockenfallen, VTG queren. Richtlinie: „Gebrauch der Gezeitentafeln **(ohne Berechnung der Höhe der Gezeit)**“ | Übungskarte 49 (INT 1463), Karte 1, Begleitheft (Ausgabe 2013: Gezeitentafeln, Gezeitenunterschiede, Stromatlas, Leuchtfeuer mit Tragweitentabelle, Steuertafel, Formblatt Gezeiten – Inhaltsverzeichnis ?), Taschenrechner |
| SSS | Navigation 120 min: Stromnavigation, Kompasskontrolle, Gezeitentafeln und Gezeitenstromatlanten, **Lotungsbeschickung, Passieren einer Barre, Trockenfallen**, GPS/Radar/AIS; Gezeiten nach **Admiralty Tide Tables** (Formular, Tidenkurven im Begleitheft). KVR mit **Radarplotten** | Üb INT 2656 (Ärmelkanal), INT 1, Begleitheft SSS; vorher Ü 36 (seit wann ?) |
| RYA Day Skipper | Chartwork (DR, EP mit Abdrift, Sichtpeilungen, GNSS, Course to Steer); Höhe im Standardhafen nach Admiralty-Methode, Nebenhäfen nur zum Kennenlernen; **Tidal Diamonds und Tidal Stream Atlas**; Pilotage (Deckpeilungen, Leitlinien, **Clearing Lines**, IALA, Pilotage-Pläne, Hafenansteuerung); Passage Planning für kurze Küstenfahrten mit Wetter und Wegpunkten mit Sichtkontrolle; IRPCS 5, 7–10, 12–19; Shipping Forecast, Beaufort, Hoch/Tief/Fronten | RYA-Ausbildungskarten |
| RYA Coastal Skipper / Yachtmaster Offshore | Standard- und Nebenhäfen vollständig, Kurs zu steuern über mehrere Stunden, Races; Pilotage mit Lotungen und Hafensignalen; Passage Planning mit Strategie und Wetter; Luftmassen, Fronten, Wetterfax/Satellitenbilder, Seenebel; IRPCS vollständig (ohne Anhang 1, 3) | dito |

Folgerungen für den Kartentisch:

- Die Karte D 49 von SBF und SKS liegt in unserem Revier „Deutsche Bucht“. Dort sind Aufgaben nah an der
  deutschen Prüfung, ohne die amtliche Karte nachzubauen.
- **Stromrauten gehören auf die Karte der Deutschen Bucht** – sie sind SKS-Stoff auf D 49, nicht nur RYA.
- Die **Höhe der Gezeit** (Zwölferregel, Tidenkurve, Lotung, Barre) ist **SSS- und RYA-Stoff, nicht SKS**.
- Der SKS rechnet HW/NW an mehreren **Bezugsorten** (Cuxhaven, Helgoland, Norderney, Büsum); unser Modell kennt
  nur Helgoland als Bezugsort.
- Stoff von SBF und SKS, der noch fehlt: Besteckversetzung, GPS-Position prüfen, Peilung und Abstand,
  Schifffahrtszeichen vollständig beschreiben, Leitsektor, Kimmabstand aus Tabelle, Radar-Seitenpeilung,
  Alter der Gezeit, Falldauer/Tidenstieg.

Quellen:
[SBF-Katalog](https://www.elwis.de/DE/Sportschifffahrt/Sportbootfuehrerscheine/Fragenkatalog-See/Fragenkatalog-See-August-2023.pdf?__blob=publicationFile&v=11),
[SKS-Musteraufgaben](https://www.elwis.de/DE/Sportschifffahrt/Sportbootfuehrerscheine/Navigationsaufgaben-SKS.pdf?__blob=publicationFile&v=3),
[SKS-Katalog](https://www.elwis.de/DE/Sportschifffahrt/Sportbootfuehrerscheine/Fragenkatalog-SKS/Fragenkatalog-SKS.pdf?__blob=publicationFile&v=2),
[SKS-Richtlinien (Spiegel, Stand 2011)](https://www.ralfuka.de/images/pics/downloads/POSKS.pdf),
[SSS/SHS-Richtlinien](https://www.elwis.de/DE/Sportschifffahrt/Sportbootfuehrerscheine/SportSeeSchiffV/Richtlinien-SSS-SHS.pdf?__blob=publicationFile&v=2),
[PA Bremen SSS](https://www.pa-bremen.de/scheine/see/sportseeschifferschein.html),
[RYA Day Skipper Syllabus (Schule)](https://www.staffordcoastalcruising.org/wp-content/uploads/2024/12/Day-Skipper-Theory-Syllabus-Click-to-Download.pdf),
[RYA Coastal/Yachtmaster Syllabus (Schule)](https://www.endeavour-sailing.co.uk/training_information/rya-coastal-skipper-and-yachtmaster-offshore-theory-syllabus/),
[DWD Seewetterbericht](https://www.wettergefahren.de/wetter/seewetter/bericht_nord_ostsee.html).

## Stufe 0 – Prüfungskürzel und Filter (umgesetzt)

**Ziel:** Jede Aufgabe zeigt, für welche Scheine sie übt; die Liste lässt sich nach Schein filtern.

- **Umgesetzt** (ADR 0014): Zuordnung zentral in `src/karte/scheine.ts` (`SCHEINE_JE_AUFGABE`) statt als Feld
  an jeder Aufgabe. Kürzel in der Oberfläche: SBF, SKS, SSS, RYA DS, RYA CS/YM; voller Name als Tooltip.
- Filter als Auswahl über der Aufgabenliste („alle“, je Schein); gemerkt in `localStorage` (`karte.schein`),
  in der Datenschutzerklärung der Webseite nachtragen.
- Zuordnung der bestehenden Aufgaben nach den Originalen:

| Aufgabe | SBF | SKS | SSS | RYA DS | RYA CS/YM |
|---|---|---|---|---|---|
| kurs, mw, abl, kompass, karte | ✓ | ✓ | ✓ | ✓ | ✓ |
| wind, alles | | ✓ | ✓ | ✓ | ✓ |
| strom, vorhalten, stromweg, stromalles | | ✓ | ✓ | ✓ | ✓ |
| peilung, kreuz | ✓ | ✓ | ✓ | ✓ | ✓ |
| dreier | | ✓ | ✓ | ✓ | ✓ |
| koppeln | ✓ | ✓ | ✓ | ✓ | ✓ |
| gegisst, stromermitteln | | ✓ | ✓ | ✓ | ✓ |
| versegelung | | ✓ | ✓ | | ✓ |
| deckpeilung (Ablenkung prüfen) | | ✓ | ✓ | ✓ (Transit) | ✓ |
| flach | | ✓ | | ✓ | |
| gz-zeit | | ✓ | ✓ (ATT) | ✓ | ✓ |
| gz-hoehe, gz-barre | | | ✓ | ✓ | ✓ |
| gz-strom | | ✓ | ✓ | ✓ | ✓ |

- Törn und Szenario bekommen kein Kürzel; die Hilfe erklärt, wofür sie sind (Fahrtplanung, Pilotage).
- Tests: Browser-Test `scheine` prüft Kürzel an jeder Aufgabe, Filter und Merken (beide Reviere).
- Zählung: Filterwechsel als Ereignis `kartentisch/schein/<id>` (ADR 0013 nachtragen).

## Stufe 1 – Navigation, Gezeiten, Pilotage, Passage Plan (umgesetzt)

Stand 2026-12-11 – umgesetzt mit diesen Abweichungen vom Entwurf unten:

- **1a Gezeiten:** alle Aufgaben außer `gz-anschluss` (Spring/Nipp-Unterschiede der Anschlussorte): Das Modell hat
  konstante Höhenunterschiede, dafür müsste es umgebaut werden – zurückgestellt (ADR 0015). `gz-stauwasser` heißt
  `gz-stau`; `gz-springnipp` fragt zusätzlich Steigdauer und Tidenstieg wie das SKS-Formblatt. Neu: Gezeitenkalender
  mit Bezugsort-Auswahl, Buch „Tidenkurve“.
- **1b Strom und Ort:** wie geplant; die Stromraute heißt `gz-raute`, die Tabelle ist ein Buch (Klick auf die Raute).
- **1c SBF/SKS:** wie geplant; „Schifffahrtszeichen bestimmen“ (`zeichen`) und „Leuchtfeuer beschreiben“ (`feuer`)
  sind getrennte Aufgaben. Die Tragweitentabelle steht im Leuchtfeuerverzeichnis.
- **1d Pilotage:** Planen wie geplant; gefahren wird nach ADR 0010 vom Steuermann – er hält die Leitlinie und biegt
  bei der geplanten Peilung ab (ADR 0016). Untiefen sucht der Code selbst. Vorlagen: Marstal → Rudkøbing,
  Dovetief → Norderney.
- **1e Passage Plan:** Fluchthafen und Gezeitentor am Ziel in jedem Szenario (Hinweise, keine Sperre). Wetterfenster
  und Feuer der Nacht kommen mit Stufe 3.
- **Tests:** `aufgaben` löst jede Aufgabe in jedem Revier mit den richtigen Werten; `rauten`, `pilotage`.
- Alle Aufgaben der Tabellen 1a–1c sind umgesetzt außer `gz-anschluss`; die Tabellen unten sind der ursprüngliche
  Entwurf.

### 1a Gezeiten (Einzelaufgaben)

| Aufgabe | Inhalt | Scheine | Daten/Modell |
|---|---|---|---|
| `gz-fenster` Zeitfenster über die Barre | früheste Zeit mit steigendem, späteste mit fallendem Wasser | SSS, RYA DS | vorhanden (`twelfthsTime`), fallender Ast ergänzen |
| `gz-lot` Lotung beschicken | Echolot zeigt x m zur Uhrzeit t: Höhe der Gezeit abziehen → Kartentiefe; passt sie zum gegissten Ort, welche Tiefenlinie? | SSS, RYA DS | vorhanden; Ort mit Tiefenlinie aus der Karte wählen |
| `gz-kurve` Höhe mit der Tidenkurve | Höhe über die Tidenkurve des Bezugsorts statt Zwölferregel, Spring/Nipp-Kurve interpolieren | SSS, RYA DS/CS | **neu:** Buch „Tidenkurve Helgoland“ (Spring- und Nippkurve, Faktor aus dem Tidenhub) |
| `gz-anschluss` Anschlussort mit Spring/Nipp | Zeit- und Höhenunterschiede zwischen Spring- und Nippwerten interpolieren | SSS, RYA CS | Tabelle der Gezeitenunterschiede um Spring/Nipp-Spalten erweitern (Modell) |
| `gz-springnipp` Alter der Gezeit | Spring-, Mitt- oder Nippzeit aus Gezeitentafel und Mondphase; Falldauer, Tidenstieg und -fall; Vergleich mit mittlerem Springhochwasser (wie im SKS-Formblatt) | SKS, RYA DS | Mondphase im Gezeitenkalender ergänzen |
| `gz-stauwasser` Windstau | Vorhersage „+0,8 m“: Höhe und Zeitfenster korrigieren | SSS | `windSetup` vorhanden |
| `gz-anker` Trockenfallen und Ankern | wann sitzt man auf, wann schwimmt man auf; Kettenlänge bei HW | SSS, RYA DS | vorhanden |
| `gz-bezugsort` HW/NW an weiteren Bezugsorten | Gezeitenkalender für Cuxhaven, Büsum, Norderney neben Helgoland; Anschlussort wahlweise von dort | SKS | Bezugsorte im Gezeitenmodell ergänzen (Modell) |
| `gz-durchfahrt` Durchfahrtshöhe | Masthöhe unter Brücke oder Leitung, Höhe über einem höheren Bezug (MHWS/HAT) | RYA CS/YM | abstrakt (keine Brücke im Revier) oder Leitung aus OSM, falls vorhanden |

Tidenkurve: eigenes Modell aus dem vorhandenen Gezeitenmodell abgeleitet (Kurve für Spring und Nipp, in
Stunden zu HW), als „Modell“ gekennzeichnet; keine amtlichen Daten. Verfahren und Grenzen in ADR (siehe unten).

### 1b Strom und Ort (fortgeschritten)

| Aufgabe | Inhalt | Scheine |
|---|---|---|
| `strom-stunden` Kurs gegen Strom über mehrere Stunden | Stromvektoren je Stunde aus dem Atlas addieren, ein Kurs für die ganze Strecke | SSS, RYA CS |
| `gegisst-gezeiten` Gegisster Ort mit Gezeitenstrom | 2–3 Stunden koppeln, Strom je Stunde aus Atlas oder Stromraute | SKS, RYA DS |
| `versegelung-strom` Versegelungspeilung mit Strom (Running Fix) | Standlinie mit KüG und FüG versetzen statt mit KdW | SKS (?), SSS, RYA CS |
| `gz-raute` ✅ Strom aus der Stromraute (Tidal Diamond) | magentafarbene Raute mit Buchstabe in der Karte, Gezeitenstromtabelle je Stunde zu HW Helgoland, Spring/Nipp | SKS, SSS, RYA DS/CS |
| `radar-peilung` Radar-Seitenpeilung | Peilung im Radarbild (Head-up) in rwP umrechnen, Racon erkennen, Standort | SKS |
| `radarplot` Radarplot | zwei Peilungen und Abstände eines Ziels: relativer Kurs, CPA, TCPA, Kurs und Fahrt des Gegners | SSS, RYA CS/YM |

- **Stromrauten (umgesetzt):** acht Rauten in der Deutschen Bucht, drei im Ostfriesischen Watt; Gezeitenstromtabelle
  als Buch im Bücherschapp (Klick auf die Raute schlägt sie auf) statt als Feld am Kartenrand; Zeichen in Karte 1.
  Ursprünglicher Plan: magentafarbene Rauten mit Buchstaben (wie auf D 49; Nummer in INT 1 noch prüfen) an 6–10
  Punkten der Deutschen Bucht, Werte aus dem Stromfeld des Modells; Gezeitenstromtabelle als Feld am Kartenrand
  wie auf D 49. Neue Kartenzeichen im Renderer `chart.ts`.
- **Radarplot:** eigenes Werkzeug „Radarschirm“ mit Peilscheibe und Ringen im Navischapp; Aufgabe gibt Ziel-
  Peilungen und -Abstände, gezeichnet wird auf der Plotscheibe. Gehört inhaltlich auch zu KVR (Regel 7, 19).

### 1c Lücken im Stoff von SBF und SKS

| Aufgabe | Inhalt | Scheine |
|---|---|---|
| `besteck` Besteckversetzung | Koppelort gegen beobachteten Ort: Richtung und Betrag der Versetzung | SBF, SKS |
| `gps` GPS-Position prüfen | Position aus dem GPS eintragen und mit Peilung oder Tiefe abgleichen | SBF, SKS, RYA DS |
| `peil-abstand` Peilung und Abstand | Ort aus einer Peilung und dem Radar- oder Kimmabstand | SBF, SKS |
| `zeichen` Schifffahrtszeichen beschreiben | Tonne oder Feuer: Farbe, Form, Toppzeichen, Kennung, Nenntragweite, Feuerhöhe, Bedeutung – aus Karte und Leuchtfeuerverzeichnis | SBF, SKS, RYA DS |
| `kimm` Kimmabstand und Tragweite | Feuer aus der Kimm tauchen sehen: Abstand aus Tabelle im Leuchtfeuerverzeichnis (Feuer- und Augeshöhe) | SKS, RYA DS |
| `leitsektor` Im Leitsektor fahren | Kurs im weißen Sektor eines Leitfeuers, Farbe zeigt die Seite | SKS, RYA DS |
| `vtg-queren` VTG queren | rechtwinklig zur Verkehrsrichtung: Steuerkurs so, dass der rwK senkrecht steht (Regel 10) | SBF, SKS, SSS, RYA |

- Leuchtfeuerverzeichnis bekommt die **Tragweitentabelle** (Kimmabstand aus Feuer- und Augeshöhe), als Modell
  nach der bekannten Formel 2,075 · (√h + √a) sm, gekennzeichnet.

### 1d Pilotage (neue Szenario-Art)

Nach RYA Day Skipper: vorher einen Pilotage-Plan machen, dann ohne Kartenarbeit am Ruder nach Sicht fahren.

1. **Planen in der Karte** (Zeichenwerkzeuge vorhanden, neue Linientypen):
   - **Leitlinie / Deckpeilung (Transit, Leading Line):** zwei Objekte in Linie, Peilung notieren
   - **Gefahrenpeilung (Clearing Line):** „nicht mehr als 045° auf Feuer X“, Seite der Gefahr markieren
   - **Rückpeilung (Back Bearing)** beim Auslaufen
   - **Abbiegemarken:** Tonne oder Deckpeilung, an der der Kurs wechselt
   - **Tiefenlinie folgen** mit dem Echolot
   - Ergebnis: ein Pilotage-Plan als Liste (Strecke, Leitmarke, Peilung, Gefahrenpeilung, Abbiegemarke),
     wie die Skizze, die die RYA verlangt
2. **Prüfen vor der Fahrt** (Übungsmodus): Linien frei von Gefahren? Leitmarken im Rundumblick sichtbar
   (Höhe, Abstand, nachts befeuert)? Gefahrenpeilung auf der richtigen Seite?
3. **Fahren:** Steuern nach Sicht im Rundumblick, Peilkompass und Echolot; Strom versetzt. Der Steuermann
   meldet nichts von selbst – du sagst „Kurs auf …“, „Abbiegen an …“.
4. **Nachbesprechung:** wahrer Track neben dem Plan, Verletzungen der Gefahrenpeilungen, Grundberührungen,
   wie lange außerhalb der Leitlinie.

Reviere: Svendborgsund und Rudkøbing Løb (Pläne A und C, Dänische Südsee), Zufahrt Norderney/Dovetief
(Ostfriesisches Watt, mit Gezeiten). Bausteine aus Szenario und „auf Sicht“ (ADR 0008, 0010) wiederverwenden.

### 1e Passage Plan

Erweiterung des Szenarios um ein Planungsformular, wie es die RYA verlangt und die SKS-Fahrtplanung übt:

- Wegpunkte, Kurse, Distanzen, ETA (vorhanden)
- **Gezeitentor (Tidal Gate):** Engstelle, an der der Strom mitlaufen soll oder das Wasser reichen muss →
  Ablegezeit; vorhandene Gezeitenaufgaben dienen als Schritte
- **Fluchthäfen** mit Zufahrtsbedingungen (Tiefe, Tide, Wind)
- **Wetterfenster** aus dem Seewetterbericht (Stufe 3), Wind gegen Strom
- **Feuer der Nacht:** welche Feuer werden wann sichtbar (Leuchtfeuerverzeichnis, Tragweite)
- Prüfung im Übungsmodus wie bisher, Nachbesprechung vergleicht Plan und Fahrt

## Stufe 2 – KVR im Rundumblick (Erkennen und Entscheiden) – umgesetzt

Stand 2026-12-11 (ADR 0017): Aufgaben `kvr-licht`, `kvr-tag`, `kvr-schall`, `kvr-wer`, `kvr-peilung`; das Queren
eines VTG übt schon `vtg-queren` (Stufe 1). Buch „KVR“, Schallsignale mit Ton, Fahrzeuge im Rundumblick.
Noch offen: SeeSchStrO-Inhalte (Sonderzeichen, Fahrwasserregeln, Sichtzeichen an Land), Flaggensignale (Lotse „H“),
Peilen über die Zeit im Rundumblick selbst (heute: Peilungen im Text, Bild zur letzten).

Nachtrag: `kvr-segler` (Regel 12 a i–iii) und `kvr-not` (Anlage IV). Aufgabentexte nennen das Fahrzeug nicht mehr und
erklären keine Signale; „📖 Im Buch nachlesen“ schlägt den passenden Abschnitt auf, Erkennungsaufgaben beginnen
mit dem Fernglas. Neue Gruppe „Seemannschaft“: `sm-fahrwasser` (Regel 9, SeeSchStrO § 25, Regel 2), `sm-anker`,
`sm-nebel`, `sm-windstrom` als Auswahlfragen.


Kein laufender Verkehr: Jede Aufgabe stellt eine Lage fest und fragt nach Erkennen oder Entscheidung. Der
Rundumblick zeigt das andere Fahrzeug in Peilung und Abstand – bei Tag Rumpf, Aufbauten, Segel und
Signalkörper, bei Nacht nur die Lichter (mit richtigen Sektoren je nach Aspekt), im Nebel nur Schallsignale.

### Inhalte

| Bereich | Regeln | Scheine |
|---|---|---|
| Lichter von Fahrzeugen nach Typ, Länge und Aspekt | 20–31 | alle |
| Signalkörper am Tag (Ball, Kegel, Zylinder, Rhombus, Ball–Rhombus–Ball) | 20–31 | alle |
| Schallsignale: Manöver, Warnung, Überholen, verminderte Sicht | 32–37 | alle |
| Ausweichregeln: Segler untereinander, Überholen, Entgegenkommen, Kreuzen, Rangfolge | 12–18 | alle |
| Kollisionsgefahr: stehende Peilung bei abnehmendem Abstand | 7 | alle, Plot SSS/RYA CS |
| Verkehrstrennungsgebiete, enges Fahrwasser | 9, 10 | SKS, SSS, RYA |
| verminderte Sicht | 19 | SKS, SSS, RYA |
| SeeSchStrO (Fahrwasser, Vorfahrt der Berufsschifffahrt, Sonderzeichen, Sichtzeichen an Land) | SKS: §§ 1–35, 37, 41–53; SSS: §§ 1–35, 37; SBF: ohne Paragrafenliste | SBF, SKS, SSS |
| Radarplotten | 7, 19 | SSS (laut Richtlinie), RYA CS/YM; im SKS ausdrücklich nicht |

### Aufgabentypen

| Aufgabe | Ablauf | Antwort |
|---|---|---|
| `kvr-licht` Was ist das? (Nacht) | ein Fahrzeug in Peilung, Lichter blinken nicht, Nachtsicht wie heute | Typ (Auswahl), Aspekt (wir sehen es von Bb/Stb/vorn/achtern), ungefähre Länge (< / > 50 m) |
| `kvr-tag` Was ist das? (Tag) | Silhouette mit Signalkörpern, ggf. Flaggen | Typ, Zustand (manövrierbehindert, vor Anker, festgekommen …) |
| `kvr-schall` Was höre ich? (Nebel) | Ton in Folge, Peilung nur grob | Typ und Zustand |
| `kvr-wer` Wer weicht aus? | eigenes Boot und Fahrzeug mit Kurs, Wind; Rundumblick und Kartenskizze | Ausweichpflichtig/Kurshalter, Regel, richtiges Manöver (Auswahl) |
| `kvr-peilung` Kollisionsgefahr? | zwei bis drei Peilungen im Abstand von Minuten selbst nehmen (Peilkompass im Rundumblick) | steht die Peilung? Gefahr ja/nein, Maßnahme |
| `kvr-vtg` Verkehrstrennungsgebiet | Lage an einem VTG der Deutschen Bucht | Kurs zur Querung (rechtwinklig über Grund bzw. Steuerkurs), wo nicht fahren |

### Umsetzung

- **Fahrzeugkatalog** `src/karte/kvr/fahrzeuge.ts` (ohne DOM): Typ, Länge, Lichter (Farbe, Höhe, Sektor,
  Rundum), Signalkörper, Schallsignale, Silhouette als Vektor – mit Herkunft (KVR-Regel) im Kommentar.
- **Darstellung** im Rundumblick: neue Objektart „Fahrzeug“ in `panorama.ts`, sichtbar nach Aspekt;
  Lichter mit Tragweite nach Regel 22, Kimmabstand wie bei Feuern. Tag: einfache Silhouette, keine 3D-Modelle.
- **Ton** für Schallsignale (Web Audio, wie `hafen/sound.ts`, aber im Kartentisch neu).
- **Buch „KVR“** im Bücherschapp: Lichter, Signalkörper und Schallsignale zum Nachschlagen; von dort wie bei
  Karte 1 aus der Aufgabe aufschlagbar.
- **Begriffe** deutsch nach KVR, englischer Begriff in Klammern, wo die RYA ihn anders nennt.
- Tests: Selbsttest für Sichtbarkeit der Lichter je Aspekt (Sektorgrenzen, Regel 21); Browser-Test pro
  Aufgabentyp einmal mit fester Zufallszahl.

## Stufe 3 – Wetterkunde (offen)

### Inhalte

- Seewetterbericht des DWD: Hinweise auf Starkwind/Sturm, Wetterlage, Vorhersagen (je Gebiet Wind,
  Sicht/Wetter, Seegang), Aussichten, Stationsmeldungen; Gebiete Südwestliche Nordsee, Deutsche Bucht, Fischer,
  Skagerrak, Kattegat, Belte und Sund, Westliche, Südliche und Südöstliche Ostsee (weitere Gebiete ?);
  Starkwind 6–7 Bft, Sturm ab 8 Bft; kennzeichnende Wellenhöhe, Einzelwellen bis 1,5-fach; „diesig“ u. Ä.
- Shipping Forecast (RYA) zum Vergleich: Aufbau und Begriffe
- SSS zusätzlich: Wetterfax und Wetterkarten auswerten, regionale Winde
- Druckgebilde, Isobaren, Buys-Ballot, Windstärke aus dem Isobarenabstand, Winddrehung beim Frontdurchgang
- Fronten und Wolkenfolge, Barometertendenz
- Nebelarten (Strahlung, Advektion/Seenebel), Gewitter und Böenwalze, Land- und Seewind
- Beaufort und Seegang, Wind gegen Strom

### Aufgabentypen

| Aufgabe | Ablauf | Scheine |
|---|---|---|
| `wx-bericht` Seewetterbericht lesen | erzeugter Bericht im DWD-Stil, eigenes Gebiet heraussuchen | SKS, SSS, RYA DS |
| `wx-karte` Bodendruckkarte | Karte mit Isobaren und Fronten: Wind am Ort (Richtung, Stärke), was kommt in 12 h? | SSS, RYA CS/YM, SKS (Grundzüge) |
| `wx-himmel` Was zieht auf? | Himmel im Rundumblick (Wolkenfolge), Barometerverlauf im Logbuch | SKS, SSS, RYA |
| `wx-bft` Wie viel Wind? | Seegangsbild im Rundumblick (Schaumkronen, Gischt) | alle |
| `wx-nebel` Kommt Nebel? | Wassertemperatur, Taupunkt, Wind, Uhrzeit | SKS, SSS, RYA |
| `wx-auslaufen` Auslaufen? | Bericht und Karte vor dem Szenario: auslaufen, warten, anderer Hafen – Begründung | Passage Plan |

### Umsetzung

- **Wettermodell** `src/physics/wetter.ts` (ohne DOM): einfache Lagen (Tief zieht durch, Hochlage, Gewitter,
  Seenebel), daraus Wind, Druck, Sicht, Wolken je Ort und Stunde – deutlich als „Modell“ gekennzeichnet.
- **Seewetterbericht** als erzeugter Text im DWD-Stil, Bücherschapp oder eigene Funkdurchsage im Törn.
- **Bodendruckkarte** als SVG-Buch mit Isobaren und Frontsymbolen.
- **Rundumblick:** Himmel mit Wolkengattungen (Ci, Cs, As, Ns, Cu, Cb) als einfache Schichten,
  Seegang an der Kimm, Gischt; nachts nur Wetterleuchten bzw. keine Sterne bei Bedeckung.
- **Törn und Szenario:** zuerst Wetter vor der Abfahrt (Bericht, Karte, Entscheidung auslaufen/warten).
  Später: Wetter ändert sich unterwegs nach der Lage – größte Änderung am Fahrkern, eigener ADR.
- **Begriffe** wie im Seewetterbericht des DWD.

## Querschnitt

- **Neue ADRs:** Prüfungskürzel und Zuordnung (Stufe 0, kurz); Tidenkurve und Tidal Diamonds als eigenes
  Modell (Stufe 1); Pilotage-Szenario (Stufe 1); KVR-Darstellung im Rundumblick (Stufe 2); Wettermodell und
  Wetter im Fahrkern (Stufe 3).
- **Modell kennzeichnen:** Tidenkurve, Diamonds, Fahrzeuge, Wetter – überall Hinweis „Modell, nicht zur
  Navigation“; Quellenangaben in der Hilfe.
- **Hilfe** (`segelschule/hilfe/`): je Stufe Tasten und Bedienung nachtragen.
- **Zählung** (ADR 0013): neue Aufgaben zählen über ihre Kennung automatisch; neue Arten (Filter, Pilotage)
  nachtragen.
- **Tests:** je Stufe Selbsttests für das Modell (Node) und mindestens ein Browser-Test pro neuem Ablauf.

## Offene Punkte

Geklärt durch die Prüfung der Originale:

- ~~BSH-Verfahren im SKS?~~ Im SKS wird die Höhe der Gezeit nicht gerechnet; Höhenaufgaben sind SSS/RYA.
- ~~Stromrauten auf deutscher Karte?~~ Ja, D 49 hat Stromrauten mit Gezeitenstromtabelle – sie kommen in die
  Deutsche Bucht.
- Weitere Bezugsorte: ja, Cuxhaven, Büsum und Norderney neben Helgoland (`gz-bezugsort`).
- Wetter in Törn und Szenario: zuerst nur vor der Abfahrt (Bericht, Karte, Entscheidung); veränderliches
  Wetter unterwegs später.
- Englische Fachbegriffe: in Klammern, wo die RYA anders spricht; kein Schalter.
- ~~Umfang SeeSchStrO?~~ SKS §§ 1–35, 37, 41–53; SSS §§ 1–35, 37.

Noch offen:

1. SKS-Begleitheft (Ausgabe 2013): vollständiges Inhaltsverzeichnis, um unsere Bücher daran auszurichten.
2. SKS-Fragenkatalog auf ELWIS trägt „Stand 2006“, Richtlinien nur als Spiegel (2011) gesehen – neuere amtliche
   Fassungen suchen.
3. SSS: Verfahren der Höhenrechnung im Begleitheft (Admiralty-Tidenkurve vermutlich), Stromrauten oder Atlas,
   seit wann INT 2656.
4. RYA: Wortlaut des Syllabus (G158) nicht frei verfügbar – Zuordnung RYA DS/CS bleibt vorläufig.
5. Nummer der Stromraute in INT 1 (H 46?) am BSH-Original prüfen.
6. DWD: vollständige Liste der Seegebiete mit Gebietskarte.

## Überarbeitung: Ansteuerung nach Sicht (bisher „Pilotage“) – umgesetzt

Stand 2026-12-11, umgesetzt (ADR 0016). Abweichung: Die Beispiele laufen Søby → Ærøskøbing und Accumer Ee →
Langeoog (dort findet der Planer sicher einen gültigen Plan); das schwerere Watt-Szenario ist Neßmersiel → Norddeich.
Ursprüngliches Konzept: Anlass: Der Begriff ist in Deutschland kaum bekannt, der Dialog
ist überladen, die Marken in der Auswahlliste sind in der Karte oft nicht benannt, und die Aufgabe ist ohne
Vorwissen nicht zu verstehen.

### Entscheidungen

| Frage | Entscheidung |
|---|---|
| Name | „Ansteuerung nach Sicht“, einmal „(engl. Pilotage)“ in Erklärung und Hilfe |
| Marken wählen | Klick in die Karte statt Liste |
| Dialog | Schritte mit je einem Satz Anleitung und „?“ zur Erklärung |
| Erklärungen | Spickzettel mit Skizzen, geführtes Beispiel, eigene Demo, Einzelaufgaben vorab |

### Begriffe (Oberfläche)

| bisher | neu | Erklärung in einem Satz |
|---|---|---|
| Pilotage | Ansteuerung nach Sicht | Ohne Kompasskurs, nur mit Marken, die man sieht. |
| Leitmarke | Leitmarke (voraus) / Rückmarke (achteraus) | Die Marke, die genau in Verlängerung der Strecke liegt – der Bug zeigt auf sie bzw. das Heck. |
| Abbiegemarke | Abbiegemarke | Steht sie in der geplanten Peilung, ist der Wegpunkt erreicht. |
| Gefahrenpeilung | Gefahrenpeilung (bleibt) | Solange die Peilung zur Marke nicht größer (bzw. kleiner) wird, bleibt das Flach frei. |

### Ablauf der Planung (Schritte)

Oben eine Schrittleiste; immer nur ein Schritt offen, „Weiter“ erst, wenn er vollständig ist. Jeder Schritt hat
einen Satz Anleitung, ein „?“ (öffnet den Spickzettel an der passenden Stelle) und im Übungsmodus „Prüfen“.

1. **Route** – „Setze Wegpunkte so, dass jede Strecke auf eine gut sichtbare Marke zuläuft.“ Untiefen aus dem
   Briefing sind in der Karte rot markiert.
2. **Leitlinien** – je Strecke: „Klick die Marke an, die genau in Verlängerung liegt.“ Die gewählte Marke wird
   hervorgehoben und beschrieben (z. B. „grüne Spitztonne, Fl G 4s, 54°52,3′ N 010°33,1′ E“); die Linie Wegpunkt →
   Marke erscheint gestrichelt. Dann: „Peilung mit dem Kursdreieck abnehmen.“ Feld rwP.
3. **Abbiegen** – je Wegpunkt: „Klick eine Marke möglichst querab vom Wegpunkt an und miss ihre Peilung vom
   Wegpunkt.“
4. **Gefahren** – je Untiefe aus dem Briefing: „Wähle eine Marke, deren Peilung am Flach vorbeiführt, und miss die
   Grenzpeilung.“ Seite „nicht mehr als / nicht weniger als“ zeigt eine Skizze, welche Seite frei ist.
5. **Passage Plan** – Fluchthafen, im Gezeitenrevier das Gezeitentor.

Rechts neben jedem Schritt eine kleine Statuszeile (✓ / fehlt / ✗ mit Grund) statt langer Meldungstexte unten.

### Marken per Klick

- Wie „🎯 in der Karte“ beim Peilen: Klick nahe ein Zeichen wählt das nächste peilbare Objekt (Tonne, Bake,
  Feuer, Landmarke). Unbenannte Tonnen werden beschrieben: Art und Farbe aus Karte 1, Kennung, Lage.
- Die gewählte Marke bekommt in der Karte einen Ring mit Kürzel (L1, A1, G1 …), damit Plan und Karte zusammenpassen.
- Kein Vorrechnen der Peilung mehr in der Oberfläche (die bisherige Liste zeigte sie an – das nahm die Aufgabe weg).

### Erklärungen

- **Spickzettel „Ansteuerung nach Sicht“** im Bücherschapp: vier Skizzen mit je zwei Sätzen – Leitlinie voraus,
  Rückmarke achteraus, Abbiegen bei Peilung querab, Gefahrenpeilung (Flach rechts → „nicht mehr als“). Dazu ein
  kurzer Absatz, wozu man das braucht (enge Fahrwasser, Hafeneinfahrten, wenn der Kompasskurs nicht reicht) und dass
  RYA es „Pilotage“ nennt.
- **Einzelaufgaben vorab** (Gruppe „Ansteuerung nach Sicht“ in der Aufgabenliste):
  - `as-leitlinie`: Wegpunkt und Strecke gegeben – welche Marke liegt in Verlängerung, welche Peilung?
  - `as-abbiegen`: Wegpunkt gegeben – Peilung einer Marke querab bestimmen.
  - `as-gefahr`: Flach und Marke gegeben – Grenzpeilung und Seite.
  - Prüfungskürzel: RYA DS, RYA CS/YM; SKS für Leitlinie (Leitsektor, Deckpeilung).
- **Geführtes Beispiel:** neue Vorlage, kurze Strecke (2 Strecken, 1 Untiefe). Die erste Strecke ist vorgemacht
  (Marken gesetzt, Peilungen eingetragen, Erklärung daneben), die zweite macht man selbst.
- **Demo:** wie die Kartentisch-Demo, an der Vorlage des geführten Beispiels: plant alle Schritte mit Kursdreieck in
  der Karte und fährt bis zur Nachbesprechung (Szenario-Demo-Gerüst wiederverwenden).

### Briefing und Texte

- Briefing in drei Zeilen: Ziel, Untiefen (Verweis auf die rote Markierung), „Plane ohne Kompasskurse“ mit Link „Wie
  geht das?“ (Spickzettel). Wetter, Strom, Boot zugeklappt darunter.
- Hinweise wie „So plant man (RYA Pilotage): …“ und Toleranzen wandern in den Spickzettel.
- Meldungen bei der Prüfung je Schritt in der Statuszeile, nicht als langer Sammeltext.

### Technik

- `szenario/pilotage.ts` bleibt für Rechnung und Prüfung; neu `szenario/ansteuerung-ui.ts` für die Schritte, damit
  `szenario.ts` nicht weiter wächst.
- Markenbeschreibung aus `int1.ts`/`chart.ts` wiederverwenden (eine Funktion `beschreibe(m: Mark)`).
- Tests: Browser-Test klickt Marken in der Karte an (echte Mausklicks wie `maus`), führt das geführte Beispiel
  durch und prüft, dass jeder Schritt ohne vollständige Eingaben nicht weitergeht.

### Geklärt

1. **Abbiegen sagt der Navigator** (in allen Szenarien „Ansteuerung nach Sicht“, nicht nur im Beispiel): Der Steuermann
   hält die Leitlinie, der Navigator peilt die Abbiegemarke im Rundumblick und sagt „Jetzt abbiegen“. Das ist die
   eigentliche Fertigkeit – und so ist auch die Arbeitsteilung an Bord. Der Steuermann meldet sich nur, wenn die
   Abbiegemarke querab ist bzw. der Wegpunkt laut Karte 0,3 sm überschritten ist („Wollten wir nicht abbiegen?“).
   Die Nachbesprechung misst, wie weit vom Wegpunkt abgebogen wurde. ADR 0016 wird entsprechend ergänzt.
2. Geführtes Beispiel in der Dänischen Südsee **und** im Ostfriesischen Watt.
3. Neuer Eingabetyp „Marke“ im Aufgabengerüst (Klick in die Karte wie beim Ort).

## Radar an Bord (umgesetzt)

Stand 2026-12-11: umgesetzt wie unten (Fenster `karte/radar.ts`, Bild `karte/radarbild.ts`, Aufgaben `radar-peilung`,
`radar-ort`, `radarplot` mit Nachleuchten, Radar im Cockpit-Menü und Taste X). Racon fehlt noch – die Kartendaten
haben keine Racon-Angaben.

Anlass: Die Radar-Aufgaben (`radar-peilung`, `radarplot`) sind reine Textaufgaben. Im SKS gehört das Ablesen des
Radarbilds (Head-up, Seitenpeilung, Abstand, Racon) dazu, im SSS das Plotten.

### Vorschlag

- **Radargerät als eigenes Fenster** (wie Rundumblick, verschiebbar), nicht als Overlay in der Karte: Die Prüfung
  fragt nach dem, was man auf dem Schirm sieht – Ausrichtung Head-up, Ringe, Seitenpeilung –, und genau das
  unterscheidet sich vom Kartenbild. Ein Overlay würde die Aufgabe verraten.
- **Bild** aus den Kartendaten (Modell): Landechos (Küstenlinie im Radarhorizont, Abschattung hinter Land), Tonnen
  und Baken als Punktechos (mit Radarreflektor stärker), Racon als Morsestrich hinter dem Echo, Seegangsechos nahe
  dem Schiff; Bereich 0,75 / 1,5 / 3 / 6 / 12 sm, Ringe.
- **Bedienung:** Head-up / North-up, Bereich, elektronische Peillinie (EBL) und Messring (VRM) mit Anzeige – im
  SKS-Modus lässt sich die Anzeige ausblenden (dann Ringe schätzen).
- **Einsatz:**
  - Aufgaben `radar-peilung` und neue `radar-ort` (zwei Echos → Ort) zeigen das Radarbild statt der Zahlen im Text.
  - `radarplot`: andere Fahrzeuge als bewegte Echos (zwei Bilder im Abstand von 6 min, mit Nachleuchten); erst mit
    Stufe 2 (KVR) als Fahrzeugmodell vorhanden – bis dahin ein Punktziel.
  - Törn und Szenario: Radar im Cockpit-Menü, vor allem bei Nebel und Nacht nützlich; Peilung und Abstand ins
    Logbuch wie beim Peilkompass.
- **Technik:** Canvas-Fenster `karte/radar.ts`, Echo-Berechnung ohne DOM in `karte/radarbild.ts` (testbar in Node).
  Kennzeichnung „Modell“: keine Nebenkeulen, Mehrfachechos oder Regenechos.
- **Tests:** Node – Echo einer Tonne in richtiger Peilung und Entfernung, Abschattung hinter einer Insel; Browser –
  Aufgabe mit Radarbild lösen, EBL/VRM ablesen.

### Geklärt

1. ~~Reihenfolge Ansteuerung nach Sicht / Radar?~~ Beides umgesetzt.
2. ~~Andere Fahrzeuge auf dem Radar erst mit Stufe 2?~~ Ja; Stufe 2 ist umgesetzt, `radarplot` zeigt Echos mit
   Nachleuchten.

## Kanalinseln – Ankunft planen bei großem Tidenhub (umgesetzt, ADR 0018)

Karte „Kanalinseln“ (Cap de la Hague bis St-Malo), Gezeitenmodell mit Bezugsort St Helier, Stromrauten an den
Engstellen. Aufgaben `kn-tor` (Gezeitentor Alderney Race), `kn-schwelle` (Sill St Peter Port, St Helier, Gorey),
`kn-passage` (Stromversatz über mehrere Stunden), `kn-anker` (Tiefe bei NW). Nachtrag: Stromangaben auf HW Dover,
Pläne A–C (Alderney Race, Little Russel, St Helier), Anschlussorte nach Admiralty-Art (MHWS/MHWN/MLWN/MLWS), Drehströme im offenen Wasser, `kn-race`
(Strom und Fahrt über Grund in der Race, Wind gegen Strom, Entscheidung fahren/warten).
