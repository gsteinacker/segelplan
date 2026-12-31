# Architektur

Überblick über Aufbau, Datenfluss und Auslieferung des Segelplans. Begründungen für die wichtigen
Entscheidungen stehen in den [Architecture Decision Records](adr/README.md), Herkunft und Import der
Geodaten in [data.md](data.md).

## Ziel und Rahmen

- Lern- und Experimentierwerkzeug für Segler im Browser: Trimm verstehen, Hafenmanöver üben, Navigation
  auf der Papierseekarte üben.
- **Nicht zur Navigation.** Tiefen, Seezeichen und Hafenumrisse sind Übungsdaten (siehe [data.md](data.md)).
- Rein statische Website ohne Server und ohne Laufzeit-Abhängigkeit zu fremden Diensten; ausgeliefert als
  Unterpfad `/segelplan/` der Auguste-Webseite.
- Ein Entwickler, viele kleine Schritte direkt auf `main` (meist mit KI-Unterstützung) – die Architektur
  bevorzugt deshalb wenige Abhängigkeiten und nachvollziehbaren, selbst geschriebenen Code.

## Bausteine

Sechs Seiten in eigenen Verzeichnissen ([ADR 0012](adr/0012-eigene-verzeichnisse-und-segelschule.md)), ein Vite-Build
(`vite.config.ts`), gemeinsamer Code in geteilten Chunks; Adressen in `src/ui/links.ts`:

| Seite | Einstieg | Zweck |
|---|---|---|
| Segelschule | `segelschule/index.html` → `src/segelschule/main.ts` | Startseite mit Kacheln für alle Apps |
| Segelplan | `segelplan/index.html` → `src/segelplan/main.ts` | Windkanal und Trimm-Simulator in 3D |
| Hafenkino | `hafenkino/index.html` → `src/hafen/main.ts` | An-/Ablegen und Manövrieren unter Motor und Segel |
| Kartentisch | `kartentisch/index.html` → `src/karte/main.ts` | Kartenarbeit auf einer Papierseekarte (im Aufbau) |
| Hafenliste | `hafenkino/haefen/index.html` | alle Häfen als Text, beim Bauen gefüllt (`scripts/seo.ts`, [ADR 0036](adr/0036-auffindbar-in-suchmaschinen.md)) |
| Hilfe | `segelschule/hilfe/index.html`, `hafenkino/hilfe/`, `segelplan/hilfe/`, `kartentisch/hilfe/` | Übersicht und je App eine Seite: Tasten, Erklärungen, Quellenangaben (Aussehen `src/segelschule/hilfe.css`) |

Die alten Adressen `segelplan/hafen.html`, `segelplan/karte.html` und `segelplan/hilfe.html` leiten weiter.

```
src/
  model/     Boote (boats.ts), Typen, Riggeometrie            – reine Daten/Geometrie, kein DOM
  physics/   Aero (VLM), Hydro, VPP, Strömung, Manövriermodell,
             Windabdeckung, Kennmanöver, Gezeiten, Worker + Protokoll – rein rechnend, kein DOM, auch in Node lauffähig
  view/      three.js-Szene, Rumpf, Rigg, Kräfte, Strömung, Hafen; nur Hafenkino: Boote mit Holz (schoenesBoot, holz), Steinmolen (steinmole, brandung), Kai und Häuser (mauerwerk)
  ui/        DOM-Bausteine (controls.ts: el, slider, tabs …), Cockpit, Diagramme, Lektionen, Aufgaben, Seitennavigation
  segelplan/ Seite Segelplan
  hafen/     Seite Hafenkino: Hafenlogik, Steuerstand, Crew/Leinen, Autopiloten, Lektionen, Ton, MOB, Hafenpläne (plans/*.json, je Hafen erst bei Bedarf geladen, ADR 0030), gemessene Häuser (haeuser/*.json)
  karte/     Seite Kartentisch: Reviere, SVG-Kartenrenderer, Pläne, Zeichengeräte, Lektionen, Törn, Szenario, Rundumblick,
             Gezeitenbücher, Verkehrstrennungsgebiete, Karten (charts/*.json)
scripts/
  import-harbors.ts   OSM + EMODnet → src/hafen/plans/<id>.json
  import-haeuser.ts   3DBAG → src/hafen/haeuser/<id>.json (nur niederländische Häfen)
  import-chart.ts     OSM/OpenSeaMap + DDM50 bzw. EasyGSH-DB (+ EMODnet) → src/karte/charts/<id>.json
  test-physics.ts     Physik-Selbsttest (npm test)
  data/               eingecheckte Rohdaten-Ausschnitte (DDM50) mit Nutzungsbedingungen
```

### Abhängigkeitsregeln

- `model` und `physics` kennen weder DOM noch three.js. Dadurch laufen sie im Web Worker und in Node
  (`npm test`) unverändert.
- `view` darf `model`/`physics` lesen, aber nicht umgekehrt.
- Die Seiten (`segelplan`, `hafen`, `karte`) verdrahten alles; untereinander importieren sie nicht.
  Geteilt wird nur über `model`, `physics`, `view`, `ui`.
- Einzige Laufzeitbibliothek ist `three`. Die Oberfläche ist DOM ohne Framework ([ADR 0001](adr/0001-statische-multi-page-app-ohne-framework.md)).

## Laufzeit

### Segelplan

Hauptthread (UI, three.js) ⇄ Pool von Web Workern (`src/physics/worker.ts`). Nachrichten sind in
`src/physics/protocol.ts` typisiert (`ToWorker`/`FromWorker`): `solve`, `optimize`, `polar`, `compare`,
`cancel`. Der Worker liefert „lite“-Ergebnisse ohne das schwere Strömungsfeld; Stromlinien kommen als eigene
Nachricht hinterher. Auf Touch-Geräten werden weniger Worker gestartet ([ADR 0002](adr/0002-physik-im-web-worker.md)).

Rechenkette: Boot + Trimm → Riggeometrie (`model/rig.ts`) → Segelkräfte per Wirbelgitter (`physics/aero.ts`,
`vlm.ts`) → Rumpf (`physics/hydro.ts`) → Gleichgewicht (`physics/vpp.ts`) → Anzeige.

Aufgaben (Reiter „Aufgaben“, [ADR 0021](adr/0021-aufgaben-im-segelplan.md)): `ui/aufgaben.ts` beschreibt Lage, Ziele und
Bewertung ohne DOM, `ui/aufgabenPanel.ts` die Oberfläche. Der Bestwert kommt aus `optimize` im Worker-Pool mit den
Grenzen aus `model/grenzen.ts`; Krängung und Ruder des Rumpfes unter Krängung nach [ADR 0020](adr/0020-rumpf-unter-kraengung.md).

### Hafenkino

Läuft im Hauptthread mit festem Zeitschritt (`DT = 1/120 s`): `physics/maneuver.ts#step` (3 Freiheitsgrade),
dazu Segelkräfte (`sailForces.ts`), Windabdeckung (`shelter.ts`), Leinen und Crew (`hafen/crew.ts`).
`hafen/startbild.ts` zeigt vor dem Start Überblick und Leiste (ADR 0046). Einstellungen (Aufgabe, Boot, Hafen, Antrieb, Drehsinn des Propellers, Wind, Strom),
ihre Regeln und Regler stehen nur in `hafen/startleiste.ts`; der Startbildschirm setzt sie ein. Aufgaben (`hafen/uebungen.ts`) und Lektionen (`lessons.ts`) bleiben im Code getrennt; für Nutzer heißt beides „Übung“, geordnet nach Manövern in `hafen/uebungsthemen.ts` (der Übungshafen ist der erfundene Ort Fördeby: Gelände, Straßen und Lampen in `hafen/foerdeby.ts`, Bild in `view/foerdeby.ts`, Kai und Liegeplätze weiter in `buildHarbor`), angesagt vom Segellehrer (`hafen/lehrer.ts`, ADR 0048). Die Startleiste
hält einen Entwurf (`Wahl`): Vor dem ersten Start zeigt das Bild ihn sofort, im Spiel gilt er erst mit „Neu starten“
(`uebernimm` in `main.ts`). Offen trägt `body` die Klasse `einstellen`, alles andere ist dann ausgeblendet und das Spiel
steht. Den Hafen wählt man auf Revierkarten (`hafen/revierkarte.ts`, ADR 0034). `hafen/kai.ts` bestimmt je Hafen, woher es ablandig weht – zum Auslosen des Winds und für das Absegeln vom Kai.
Autopiloten (`hafen/pilots.ts`) greifen in jedem Schritt ein und fahren Lektionen vor; ihre Wege bemessen sie
mit den Kennmanövern (`physics/trials.ts`).
Der Hafenplan (`hafen/hafenplan.ts`, Taste 4) zeichnet dieselben Daten wie die Simulation als 2D-Skizze: den
Hintergrund einmal je Hafen, Ziel oder Fenstergröße auf eine eigene Leinwand, je Bild nur das eigene Boot darüber und nur, solange er offen ist.

Leinen (ADR 0019): Eine Leine kann um den Festpunkt zurück an Bord laufen (Slip, Bucht), jeder Schenkel mit
eigener Länge und Seilreibung am Poller. Losgeworfene Leinen treiben im Wasser, bis die Crew sie einholt, und
können sich in die Schraube wickeln. Anker, Muring und Verholen (`Mooring.shift`) stecken ebenfalls in
`hafen/crew.ts`. Gegenverkehr fährt kinematisch (`hafen/traffic.ts`), ebenso passierende Schiffe auf festen Fahrwegen (`hafen/verkehr.ts`, Bild in `view/verkehrsschiffe.ts`). Bedient werden sie
in einem Kasten (ADR 0023): `hafen/decksplan.ts` zeichnet das Schema, `renderMooringUI` in `main.ts` füllt es. Es gibt
eine gewählte Leine (`leine`), gleich ob im Plan oder an der Klampe im 3D-Bild angetippt; ein angetippter Festpunkt gilt ihr.
`scripts/hafen-lektionen.ts` fährt jede Lektion in Node mit ihrer Vorführung (Selbsttest `scripts/test-hafen.ts`).

### Kartentisch

`karte/main.ts` lädt zuerst die Karte des gewählten Reviers (`karte/reviere.ts`, dynamischer Import, je Karte ein
Chunk) und dann die Seite (`karte/app.ts`). Ein Revierwechsel lädt die Seite neu – nie zwei Karten im Speicher
([ADR 0009](adr/0009-gezeitenreviere.md)). In Gezeitenrevieren rechnen Törn, Aufgaben und Bücherschapp mit dem
Gezeitenmodell `physics/tide.ts` (Tide, Gezeitenstrom, Windstau).

Die Seekarte ist ein SVG in **Millimetern auf dem Kartenblatt** (Mercator, `karte/chart.ts#renderChart`).
Karte, Pläne (`karte/plan.ts`) und Zeichengeräte (`karte/tools.ts`) teilen sich diese Einheit und zoomen
gemeinsam ([ADR 0005](adr/0005-seekarte-als-eigener-svg-renderer.md)). Törn (`karte/toern.ts`) und Rundumblick
(`karte/panorama.ts`) arbeiten auf denselben Kartendaten; gesteuert wird nach Kompass oder nach Sicht auf ein Objekt im
Rundumblick, bei Tag, Nacht oder Nebel ([ADR 0008](adr/0008-toern-nach-sicht-steuern.md)). Wegsuche, Anlage der Fahrt,
verdeckte Fahrt mit Abdrift und Strom, Echolot und Ausguck stecken ohne DOM im Fahrkern `karte/fahrt.ts`; der Törn
ist die Oberfläche dazu. Szenarien (`karte/szenario/`, Vorlagen in `vorlagen.ts`) bauen auf demselben Kern auf: Der
Navigator plant, der Steuermann fährt den Plan und meldet sich unterwegs ([ADR 0010](adr/0010-szenarien-mit-navigator-und-steuermann.md)). Das Willkommensfenster
(`karte/willkommen.ts`) bietet eine Demo (`karte/szenario/demo.ts`) an: ein eigenes Beispielszenario mit festem Zufall,
das sich selbst vorspielt, samt Kursdreieck, Zirkel und Peilkompass. Der Trainer (`karte/trainer.ts`) fragt ohne Karte Kennungen der Feuer des Reviers und Tonnen nach Karte 1
ab, dazu Flaggen, Lichter, Signalkörper und Schallsignale (Karten mit erlaubten Ablenkern in `karte/kvr/fragen.ts`, ohne DOM); auf dem Smartphone ist er neben „Trotzdem ansehen“ das Angebot im Hinweis „Der Kartentisch braucht Platz“.

Aufgaben stehen in `karte/lessons.ts`, ihr Prüfungsbezug (SBF, SKS, SSS, RYA) zentral in `karte/scheine.ts`
([ADR 0014](adr/0014-pruefungsbezug-der-aufgaben.md)). Die Gezeitenbücher (`karte/gezeitenbuch.ts`: Kalender je
Bezugsort, Tidenkurve, Stromatlas, Gezeitenstromtabelle der Stromrauten aus `karte/stromrauten.ts`) rechnen mit
demselben Modell wie die Aufgaben ([ADR 0015](adr/0015-gezeitenbuecher-als-modell.md)). Ansteuerung nach Sicht und Passage Plan
im Szenario: `karte/szenario/pilotage.ts`, `ansteuerung-ui.ts` ([ADR 0016](adr/0016-pilotage-und-passage-plan.md)). Radar: Fenster
`karte/radar.ts`, Bild aus Küste und Seezeichen `karte/radarbild.ts` (ohne DOM, Modell). KVR: Fahrzeugkatalog
`karte/kvr/fahrzeuge.ts`, im Rundumblick gezeichnet ([ADR 0017](adr/0017-kvr-im-rundumblick.md)).

## Daten

Geodaten werden **offline** von Skripten erzeugt und als JSON eingecheckt; die App lädt zur Laufzeit nichts
nach ([ADR 0004](adr/0004-geodaten-offline-importieren-und-einchecken.md)). Bootsdaten stehen als Code in
`src/model/boats.ts`. Details: [data.md](data.md).

## Qualitätssicherung

Ausführlich in [testing.md](testing.md), Begründung in [ADR 0011](adr/0011-tests-node-und-browser.md).

- `npm run check` – TypeScript.
- `npm test` – Selbsttests in Node: Physik (Plattenvalidierung des VLM, Polare der Vindö 50, Fahrt, Drehkreis,
  Radeffekt, Windversatz, Gezeitenmodell; [ADR 0003](adr/0003-eigene-physikmodelle.md)) und der Fahrkern je Revier.
- `npm run test:e2e` – Browser-Tests mit Chrome: Törn und Demo gegen Referenzwerte, Szenario, Planprüfung,
  Willkommensfenster, Bedienung mit der Maus.
- CI (`.github/workflows/ci.yml`) baut mit Unterpfad und führt beide Testläufe aus.

## Auslieferung

Push auf `main` → CI → `repository_dispatch` an `gsteinacker/auguste-von-orust` → deren Action baut Jekyll
und die Seiten nach `_site/` (`segelplan/`, `hafenkino/`, `kartentisch/`, `segelschule/`) → GitHub Pages
([ADR 0006](adr/0006-auslieferung-ueber-auguste-webseite.md), [ADR 0012](adr/0012-eigene-verzeichnisse-und-segelschule.md)).

## Verlinkung

Jede App hat in der Kopfleiste links ihr Logo und ganz rechts das Menü ☰ (`ui/siteNav.ts`): oben die Startseite der Segelschule mit Segelplan, Hafenkino und Kartentisch, dann „Was ist neu?“ (`/segelschule/#neues`), Hilfe, Feedback und Unterstützen,
unten die Auguste-Webseite und die Pflichtangaben. Auf der Auguste-Webseite (Build im Modus `auguste`) stehen dort die einzelnen Seiten der Webseite. Die Karten des Kartentischs stehen nicht im Menü, man wählt sie in dessen Kopfleiste.
Startfenster, Willkommensfenster und Hilfeseite verweisen ebenfalls auf die anderen Apps und Karten.

## Querschnittliches

- **Nutzungszählung:** GoatCounter, nur im Auguste-Build (`ui/zaehler.ts`,
  [ADR 0013](adr/0013-nutzungszaehlung-mit-goatcounter.md)).
- **Feedback:** Knopf 💬 in jeder Kopfleiste, im Menü ☰, auf Startseite und Hilfe (`ui/feedback.ts`). Der Dialog sendet an ein
  Formular bei Form.taxi. Adressen in `ui/links.ts`
  ([ADR 0026](adr/0026-feedback-ueber-formulardienst.md)).
- **Sprache:** Oberfläche, Kommentare, Commits und Doku auf Deutsch, Fachbegriffe der Seemannschaft
  ([ADR 0007](adr/0007-deutsch-als-projektsprache.md)).
- **Modellannahmen kennzeichnen:** Faustregeln sind im Code kommentiert und in der App als „Modell“ markiert.
- **Mobil:** Alle Seiten haben eine Smartphone-Ansicht; rechenintensive Teile werden dort reduziert.
- **Direktlinks:** `?boot=<id>` wählt ein Boot (Kennungen in `src/model/boats.ts`), `/kartentisch/?karte=<id>` ein
  Revier des Kartentischs (`suedsee`, `deutsche-bucht`, `ostfriesland`).
