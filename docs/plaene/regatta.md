# Plan: Regatta – dritte Fahr-App für Wettfahrten unter Segeln

Reihenfolge aller offenen Themen: [reihenfolge.md](reihenfolge.md)

- Stand: 2026-12-12
- Geltungsbereich: neue Seite `regatta/` (`src/regatta`), Erweiterungen in `src/physics`, `src/model`, `src/view`
- Status: Idee/Spezifikation, nichts umgesetzt
- Arbeitstitel der App: **Regatta**; Name der Hochseeyacht: **Malefica**

## Ziel

Eine eigene App neben Segelplan, Hafenkino und Kartentisch, in der man **Regatten segelt**: aus dem Cockpit,
mit Trimm von Hand, gegen ein simuliertes Feld, auf bekannten Revieren, mit den Wettfahrtregeln als Lerninhalt.
Am Ende steht eine IMOCA-artige Hochseeyacht („Malefica“) mit Foils für Langstrecken.

Die Leitlinie bleibt dieselbe wie im übrigen Projekt: **nachvollziehbare Physik mit Kennzeichnung „Modell“ vor
Grafik.** Gute Optik ist ein Ziel, aber das letzte. Mit Spielestudios konkurriert die App nicht.

## Abgrenzung zu den anderen Apps

| App | Thema | Bedienung |
|---|---|---|
| Segelplan | Trimm verstehen (Gleichgewicht, Diagramme) | Regler, keine Zeit |
| Hafenkino | Manöver im Hafen | Motor, Ruder, Autotrimm der Segel, Leinen |
| Kartentisch | Navigation auf der Papierkarte | Zeichengeräte, Törn |
| **Regatta** | **Wettfahrt, Taktik, Regeln** | **Ruder und Trimm von Hand, kein Motor** |

Begründung für eine eigene App statt eines Modus im Hafenkino: andere Bedienung (Trimmleinen statt Gashebel),
andere Inhalte (Bahn, Feld, Regeln, Wertung) und ein für die Nutzer klar erkennbares Thema.

## Rahmenbedingungen (aus AGENTS.md und den ADRs)

- Neue Seite in eigenem Verzeichnis nach [ADR 0012](../adr/0012-eigene-verzeichnisse-und-segelschule.md):
  `regatta/index.html` → `src/regatta/main.ts`, Eintrag in `vite.config.ts`, `src/ui/links.ts`, Kachel auf der
  Startseite `segelschule/`, Abschnitt in der Hilfe.
- `src/regatta` importiert nicht aus `src/hafen`, `src/karte`, `src/segelplan`. Was gemeinsam gebraucht wird,
  wandert nach `src/physics`, `src/model`, `src/view` oder `src/ui`.
- `src/model` und `src/physics` ohne DOM und three.js; neue Physik bekommt Selbsttests in `npm test`.
- Geodaten der Reviere nur über `scripts/import-*.ts` erzeugen und einchecken
  ([ADR 0004](../adr/0004-geodaten-offline-importieren-und-einchecken.md)), keine Wetterdaten zur Laufzeit laden.
- Faustregeln mit Herkunft kommentieren und in der App als „Modell“ kennzeichnen; Quellenangaben sichtbar.
- Grundlegende Entscheidungen als ADR (Vorschläge unten).

## Ausgangslage im Code

- `src/physics/maneuver.ts`: Zeitschrittmodell mit drei Freiheitsgraden, Krängung, Kiel-Querkraft, Rumpf
  unter Krängung ([ADR 0020](../adr/0020-rumpf-unter-kraengung.md)), Windabdeckung, Grundberührung, Leinen. Der
  Motor ist fest eingebaut (`throttle`, `enginePower`, Radeffekt, Bugstrahlruder).
- `src/physics/sailForces.ts`: Segelkräfte mit `SheetSet` (Schotwinkel je Segelgruppe, `null` = Autotrimm,
  Vorsegel back). Weitere Trimmgrößen (Traveller, Achterstag, Holepunkt, Kicker, Fallen) gibt es bisher nur im
  Segelplan (Gleichgewicht, `vpp.ts`).
- `src/physics/tide.ts`: Gezeitenmodell mit Gezeitengebieten (Deutsche Bucht, Kanalinseln,
  [ADR 0009](../adr/0009-gezeitenreviere.md), [ADR 0015](../adr/0015-gezeitenbuecher-als-modell.md),
  [ADR 0018](../adr/0018-kanalinseln-und-gezeitengebiete.md)).
- `src/hafen/crew.ts`, `src/hafen/pilots.ts`, `src/hafen/lessons.ts`: Crew, Autopiloten und Lektionen mit
  Vorführung. Vorbild für Manöverabläufe, Gegner und Regel-Lektionen (nicht direkt importierbar).
- `src/karte/kvr/fahrzeuge.ts`: Fahrzeuge mit Ausweichregeln als Modell
  ([ADR 0017](../adr/0017-kvr-im-rundumblick.md)). Vorbild für die Regel-Engine.
- `scripts/import-harbors.ts`, `scripts/import-chart.ts`: Import von Küstenlinie, Seezeichen und Tiefen.
- Boote in `src/model/boats.ts`: Folkeboot, Contessa 32, Fellowship 28, HR 352, Vindö 50, Performance 36 u. a.

## Stufen

Jede Stufe endet mit etwas Spielbarem. Reihenfolge so gewählt, dass zuerst die vorhandene Verdränger-Physik
genutzt wird und das Schwierigste (Foils, Hochsee) zum Schluss kommt.

### Stufe 0 – Umbau: Fahrmodell ohne Motor

- `maneuver.ts` so aufteilen, dass Antrieb (Motor, Radeffekt, Bugstrahlruder) ein optionaler Baustein ist. Ohne
  Antrieb: kein `throttle`, Propellerwiderstand nach Bootsdaten (fest, Faltpropeller oder keiner).
- Hafenkino nutzt weiter Antrieb plus Segel, die Regatta nur Segel. Verhalten des Hafenkinos bleibt unverändert
  (bestehende Selbsttests müssen grün bleiben).

**Fertig, wenn:** `npm test` grün; ein Boot ohne Antrieb fährt im Selbsttest unter Segeln dieselbe Fahrt wie
bisher mit Maschine aus.

### Stufe 1 – Grundgerüst und freies Segeln

- Seite `regatta/` mit Szene (Wasser, Boot, Rigg, Wind), Bootsauswahl aus den vorhandenen Segelbooten.
- Offenes Seegebiet ohne Küste, konstanter Wind mit einfachen Böen und Drehern (Modell, mit Startwert
  reproduzierbar).
- Steuern mit Pinne oder Rad wie im Hafenkino, Instrumente: Logge, Kompass, scheinbarer/wahrer Wind, Krängung.
- Zeitraffer (1×, 2×, 4×) und Pause.

**Fertig, wenn:** jedes Segelboot lässt sich im freien Wasser segeln, wenden und halsen; die erreichte Fahrt
liegt im Selbsttest nahe der Polare aus dem Segelplan (Toleranz festlegen, z. B. ±10 %).

### Stufe 2 – Trimm von Hand aus dem Cockpit

- Trimmgrößen aus dem Segelplan in das Zeitschrittmodell übernehmen: Groß- und Vorschot, Traveller,
  Achterstag, Holepunkt, Kicker, Fallen/Cunningham, soweit das Boot sie hat. Dazu Reffen.
- Segelwahl je Boot (Fock/Genua, Spinnaker oder Gennaker, wo vorhanden) als Bootsdaten.
- Manöver mit Dauer: Wende (Schot los, Seite wechseln, dicht holen), Halse, Spinnaker setzen, halsen, bergen.
  Crew als Ablauf wie in `crew.ts`, aber für Regatta.
- Rückmeldung wie an Bord: Windfäden am Vorsegel und am Achterliek, Segelform, Krängung, Fahrt.
  Keine Diagramme; optional Einblendung „Modell“ mit dem Trimmvorschlag.
- Hilfen schaltbar: Autotrimm Vorsegel, Autotrimm alle Segel, Manöver automatisch.
- Tastatur und Touch; Belegung in der Hilfe.

**Fertig, wenn:** falscher Trimm kostet messbar Fahrt bzw. Höhe (Selbsttest gegen den besten Trimm aus
`optimize`); alle Manöver sind ohne Autotrimm fahrbar.

### Stufe 3 – Kurzregatta mit Feld, Wettfahrtregeln als Lektionen

**Bahn und Ablauf**

- Up-and-down-Kurs (Luv- und Leetonne, optional Gate), Dreieckskurs; Startlinie mit Startschiff und Pinend.
- Startablauf 5-4-1-0 mit Flaggen und Schallsignalen, Frühstart (Einzelrückruf, Rückkehr über die Linie).
- Zieldurchgang, Ergebnisliste.

**Gegnerfeld**

- 5–10 Gegner. Physik vereinfacht: Fahrt aus der Polare des jeweiligen Bootes mit Trägheit beim Beschleunigen,
  Verlust bei Manövern, Windabdeckung durch andere Boote (Abwindkegel, Modell).
- Taktik einfach: Layline, Dreher ausnutzen, freier Wind. Stärke einstellbar.
- Die Gegner halten die Wettfahrtregeln ein und weichen im Zweifel früh aus.

**Regel-Engine (in `src/physics` oder eigenem DOM-freien Modul, mit Selbsttests)**

- Erkennt Bug, Überlappung (klar voraus, klar achteraus), Luv/Lee, Zone (drei Bootslängen), Wende in der Nähe
  anderer Boote, Kollision.
- Bestimmt das ausweichpflichtige Boot und meldet Verstöße mit Regelnummer.
- Strafe: Strafkringel (Ein- oder Zweidrehungen nach Ausschreibung) oder Disqualifikation.

**Lektionen** (Aufbau wie im Hafenkino: Erklärung, Vorführung durch den Autopiloten, selbst fahren)

1. Startablauf: Signale, Zeit, Frühstart
2. Backbord- und Steuerbordbug (Regel 10)
3. Luv und Lee, Überlappung (Regel 11), klar voraus und klar achteraus (Regel 12)
4. Wenden in der Nähe anderer Boote (Regel 13)
5. Kollision vermeiden (Regel 14)
6. Bahnmarke und Zone, Raum an der Bahnmarke (Regel 18)
7. Raum an einem Hindernis (Regel 19)
8. Strafkringel, Protest
9. Taktik: Linienvorteil, Layline, freier Wind, Dreher

Rechtlich: Das Regelwerk gehört World Sailing, die deutsche Fassung dem DSV. Die Regeln werden **in eigenen
Worten** erklärt und nur mit Regelnummer zitiert, nicht im Wortlaut übernommen.

**Fertig, wenn:** eine Wettfahrt mit Feld lässt sich vom Start bis ins Ziel segeln; die Regel-Engine entscheidet
eine Sammlung von Standardsituationen im Selbsttest richtig; jede Lektion hat eine Vorführung.

### Stufe 4 – Klassiker und erstes Revier: Flensburger Förde

- Neue Boote: 12mR, 8mR (Verdränger, passen zur vorhandenen Physik). Daten aus öffentlichen Quellen, als
  Richtwerte gekennzeichnet.
- Wertung: Einheitsklasse ohne Vergütung; für gemischte Felder vereinfachte Vergütung (Yardstick oder
  ORC-ähnlich, Modell).
- Revier Flensburger Förde mit Küstenlinie und Tiefen über einen Import wie `import-chart.ts`/`import-harbors.ts`.
- Wind über Land: Abdeckung und Drehung an der Küste (Weiterentwicklung von `shelter.ts`, Modell).
- Bahnen mit festen Tonnen bzw. ausgelegten Bahnmarken in der Förde.

**Fertig, wenn:** 12er-Wettfahrt in der Förde ist spielbar; Grundberührung wirkt wie im Hafenkino.

### Stufe 5 – Strömung und Langstrecke: Rund Fünen

- Großes Revier um Fünen mit Lillebælt, Storebælt und Svendborgsund.
- Strömung in den Belten als Modell (die Ostsee hat kaum Gezeiten; Strom aus Wasserstand und Wind, Modell).
- Langstrecke mit Zeitraffer, Tag und Nacht, Lichter der Boote und Seezeichen.
- Wetter über die Zeit (Winddrehung, Frontdurchgang) als vorbereitete Wetterlagen.
- Gemischtes Feld mit Vergütung.

**Fertig, wenn:** Rund Fünen ist im Zeitraffer in vertretbarer Zeit (z. B. 30–60 Minuten) segelbar.

### Stufe 6 – Gezeiten: Solent (Regattawoche nach Art der Cowes Week)

- Revier Solent mit vielen Bahnmarken und großem Feld.
- Gezeiten als entscheidendes Taktikelement: neues Gezeitengebiet in `tide.ts` mit Strömen (vorhandenes Modell
  erweitern, Quellen wie bei ADR 0018 prüfen und als ADR festhalten).
- Gegner berücksichtigen Strom (Gegenstrom unter Land meiden usw.).

**Fertig, wenn:** dieselbe Bahn zu verschiedenen Tidenzeiten führt zu deutlich verschiedenen Taktiken und Zeiten.

### Stufe 7 – Malefica: IMOCA-artige Hochseeyacht und Hochsee

**Boot**

- Neues Bootsmodell mit Foils: Auftrieb und Widerstand der Foils, teilweises Abheben, Krängung und Stampfen
  dynamisch. Dafür mehr Freiheitsgrade als im heutigen Fahrmodell (Höhe, Stampfen) – eigener ADR.
- Schwenkkiel (Canting Keel), Wasserballast, Segelgarderobe (Groß mit Reffs, J2, J3, Code 0, Gennaker),
  Segelwechsel als Ablauf mit Dauer.
- Einhand: Autopilot ist Teil des Boots, nicht nur Hilfe.
- Daten aus öffentlichen Quellen; Ergebnis gegen veröffentlichte Etmale und Geschwindigkeiten plausibilisieren.

**Hochsee**

- Strecken wie „Rund um die Welt“ oder Transatlantik mit Wegpunkten und Sperrgebieten (Eisgrenze).
- Wetter aus vorbereiteten, eingecheckten Wetterlagen (z. B. vergröberte historische GRIB-Daten, Lizenz prüfen;
  kein Laden zur Laufzeit).
- Starker Zeitraffer, Routing-Hilfe als Lerninhalt (Isochronen, Polare).
- Gegner fahren nach Polare und einfachem Routing.

**Fertig, wenn:** die Malefica erreicht im Selbsttest Fahrten in der Größenordnung veröffentlichter IMOCA-Werte;
eine Hochseeetappe ist im Zeitraffer spielbar.

### Stufe 8 – Optik

Laufend, aber mit Vorrang erst nach Stufe 3:

- Ozean mit Seegang passend zur Windstärke, Gischt, Kielwasser.
- Segel mit Form aus dem Modell, Killen sichtbar.
- Cockpit-Ansicht mit Instrumenten, Winschen und Leinen; Kamera frei, Verfolger und Cockpit.
- Tag und Nacht, Wetter (Regen, Sicht).
- Nur `three`, keine weitere Laufzeitbibliothek ([ADR 0001](../adr/0001-statische-multi-page-app-ohne-framework.md));
  Leistung auf Tablets beachten.

## Namen und Recht

- **Malizia**, **Team Malizia** und **Boris Herrmann** werden nicht als Name, in Werbung oder in der Oberfläche
  verwendet. Die Yacht heißt **Malefica**; Design, Rumpfgrafik, Logos und Sponsorenschriftzüge des Originals
  nicht nachbilden.
- Veranstaltungsnamen sind Marken: neutral benennen, z. B. „Regattawoche im Solent“, „Rund Fünen“,
  „Klassiker auf der Flensburger Förde“, „Rund um die Welt“. Sachlicher Bezug im Hilfetext ist möglich.
- Wettfahrtregeln in eigenen Worten (siehe Stufe 3).
- Geodaten mit Quellenangaben wie bisher (OSM/ODbL, Tiefen, „nicht zur Navigation“).

## Vorgeschlagene ADRs

| Thema | Stufe |
|---|---|
| Regatta als eigene App, Abgrenzung zu Hafenkino | 1 |
| Antrieb als optionaler Baustein im Fahrmodell | 0 |
| Trimm von Hand im Zeitschrittmodell (welche Größen, wie aus dem Segelplan übernommen) | 2 |
| Gegner mit Polare statt voller Physik | 3 |
| Regel-Engine als Modell (Umfang, bewusste Vereinfachungen) | 3 |
| Vergütung (Yardstick/ORC-ähnlich) als Modell | 4 |
| Strömung in den Belten | 5 |
| Gezeitengebiet Solent | 6 |
| Foil-Modell und zusätzliche Freiheitsgrade | 7 |
| Wetterdaten für die Hochsee (Quelle, Lizenz, Vergröberung) | 7 |

## Tests

Nach [docs/testing.md](../testing.md) und [ADR 0011](../adr/0011-tests-node-und-browser.md):

- Node-Selbsttests: Fahrt ohne Antrieb gegen Polare, Trimmverlust gegen `optimize`, Regel-Engine mit
  Standardsituationen, Gegner erreichen das Ziel, Strömung und Gezeiten im Revier, Malefica gegen Referenzwerte.
- Browser-Tests für Startablauf, Lektionen und Ergebnisliste.

## Offene Fragen

- Name der App: „Regatta“, „Regattabahn“ oder etwas anderes?
- Echtzeit oder Zeitraffer als Standard bei Kurzregatten?
- Mehrspieler (gleiches Feld, gleiche Wetterlage, Ergebnisse vergleichen ohne Server, z. B. per Code)?
- Welche Vergütung, und wie genau soll sie sein?
- Welche Quelle für Wetterdaten der Hochsee ist lizenzrechtlich nutzbar?
- Wie werden die Lektionen in die Prüfungskürzel ([ADR 0014](../adr/0014-pruefungsbezug-der-aufgaben.md))
  eingeordnet – oder gilt die Regatta als außerhalb der Scheine?
