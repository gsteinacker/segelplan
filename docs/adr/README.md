# Architecture Decision Records

Eine Datei je wesentlicher Entscheidung: Kontext, Entscheidung, Konsequenzen. Die ersten ADRs wurden am
2026-12-09 nachträglich aus Code und Commit-Historie erfasst.

Neue Entscheidung: nächste Nummer, Vorlage [`0000-vorlage.md`](0000-vorlage.md). Wird eine Entscheidung
geändert, wird die alte nicht überschrieben, sondern auf „Ersetzt durch NNNN“ gesetzt.

| Nr. | Entscheidung | Status |
|---|---|---|
| [0001](0001-statische-multi-page-app-ohne-framework.md) | Statische Multi-Page-App mit Vite, ohne UI-Framework | angenommen |
| [0002](0002-physik-im-web-worker.md) | Physik des Segelplans im Web Worker | angenommen |
| [0003](0003-eigene-physikmodelle.md) | Eigene Physikmodelle mit Selbsttest statt Bibliotheken | angenommen |
| [0004](0004-geodaten-offline-importieren-und-einchecken.md) | Geodaten offline importieren und einchecken | angenommen |
| [0005](0005-seekarte-als-eigener-svg-renderer.md) | Seekarte als eigener SVG-Renderer in Papier-Millimetern | angenommen |
| [0006](0006-auslieferung-ueber-auguste-webseite.md) | Auslieferung über die Auguste-Webseite | angenommen |
| [0007](0007-deutsch-als-projektsprache.md) | Deutsch als Projektsprache | angenommen |
| [0008](0008-toern-nach-sicht-steuern.md) | Törn: nach Sicht steuern, Nebel als eigene Wetterlage | angenommen |
| [0009](0009-gezeitenreviere.md) | Gezeitenreviere: Karten je Revier, Tiefen aus EasyGSH-DB, eigenes Gezeitenmodell | angenommen |
| [0010](0010-szenarien-mit-navigator-und-steuermann.md) | Szenarien: Navigator plant, Steuermann fährt | angenommen |
| [0011](0011-tests-node-und-browser.md) | Tests: Selbsttests in Node, Browser-Tests mit Referenzwerten | angenommen |
| [0012](0012-eigene-verzeichnisse-und-segelschule.md) | Eigene Verzeichnisse je App und Startseite „Segelschule“ | angenommen |
| [0013](0013-nutzungszaehlung-mit-goatcounter.md) | Nutzungszählung mit GoatCounter | angenommen |
| [0014](0014-pruefungsbezug-der-aufgaben.md) | Prüfungsbezug der Aufgaben (Kürzel und Filter nach Schein) | angenommen |
| [0015](0015-gezeitenbuecher-als-modell.md) | Gezeitenbücher als Modell: Bezugsorte, Tidenkurve, Stromrauten | angenommen |
| [0016](0016-pilotage-und-passage-plan.md) | Ansteuerung nach Sicht (Pilotage) und Passage Plan im Szenario | angenommen |
| [0017](0017-kvr-im-rundumblick.md) | KVR im Rundumblick: Fahrzeuge als Modell | angenommen |
| [0018](0018-kanalinseln-und-gezeitengebiete.md) | Kanalinseln: Tiefen aus SHOM HOMONIM, Gezeitengebiete im Modell | angenommen |
| [0019](0019-leinen-mit-umlenkung-und-im-wasser.md) | Hafenkino: Leinen mit Umlenkung, Leinen im Wasser, Leinenarbeit im Bild | angenommen |
| [0020](0020-rumpf-unter-kraengung.md) | Rumpf unter Krängung: Abdrift und Luvgierigkeit nach der Delfter Serie | angenommen |
| [0021](0021-aufgaben-im-segelplan.md) | Aufgaben im Segelplan: bewertet relativ zum besten Trimm | angenommen |
| [0022](0022-pruefen-vor-dem-push-und-ausliefern.md) | Prüfen vor dem Push, Ausliefern mit Rückmeldung, Browser nachts | angenommen |
| [0023](0023-ein-leinenkasten-mit-decksplan.md) | Hafenkino: ein Leinenkasten mit Decksplan | angenommen |
| [0024](0024-boote-und-molen-aus-gerechneten-materialien.md) | Hafenkino: Boote und Molen aus gerechneten Materialien | angenommen |
| [0025](0025-darstellungsstufen-im-hafenkino.md) | Hafenkino: Darstellungsstufen Einfach, Normal, Hoch | angenommen |
| [0026](0026-feedback-ueber-formulardienst.md) | Feedback über den Formulardienst Form.taxi | angenommen |
| [0027](0027-wellen-im-fahrmodell.md) | Hafenkino: Wellen im Fahrmodell | angenommen |
| [0028](0028-grosse-haefen-mit-stadt.md) | Hafenkino: große Häfen mit Stadt, Bootsfeld und Muringplätzen | angenommen |
| [0029](0029-landestypische-haeuser.md) | Hafenkino: landestypische Häuser, in den Niederlanden aus 3DBAG | angenommen |
| [0030](0030-hafenplaene-erst-bei-bedarf-laden.md) | Hafenkino: Hafenpläne erst bei Bedarf laden | angenommen |
| [0031](0031-bewertung-von-manoevern.md) | Hafenkino: Manöver nach festen Faustregeln bewerten | angenommen |
| [0032](0032-tide-und-querstrom.md) | Hafenkino: Tide und Querstrom als feste Lage | angenommen |
| [0033](0033-schleusen.md) | Hafenkino: Schleusen und Klappbrücken | angenommen, teilweise abgelöst durch 0049 |
| [0034](0034-hafenwahl-auf-revierkarten.md) | Hafenkino: Hafenwahl auf Revierkarten | angenommen |
| [0035](0035-hafenbelegung.md) | Hafenkino: Belegung in drei Stufen, der Weg bleibt frei | angenommen |
| [0036](0036-auffindbar-in-suchmaschinen.md) | Auffindbar in Suchmaschinen: Angaben je Seite, Hafenliste, Sitemap | angenommen |
| [0037](0037-ansage-des-skippers.md) | Hafenkino: Festpunkte nach der Endlage, goldene Ringe (Ansage des Skippers wieder entfernt) | angenommen |
| [0038](0038-knallvoll-in-kanal-und-schleuse.md) | Hafenkino: „Knallvoll“ auch in Kanälen und Schleusen | angenommen |
| [0039](0039-was-ist-neu.md) | „Was ist neu?“ auf der Startseite, Entscheidung je Commit | angenommen |
| [0040](0040-nachbarboote-in-drei-formen.md) | Hafenkino: Nachbarboote in drei Formen, unterwegs wird nichts gebaut | angenommen |
| [0041](0041-laubbaeume-als-bilder.md) | Hafenkino: Laubbäume als gemalte Bilder | angenommen |
| [0042](0042-schalter.md) | Schalter: Neues ausgeschaltet live stellen, ohne Auslieferung umlegen | angenommen |
| [0043](0043-tests-abgrenzen-und-verteilen.md) | Tests nach Importen auswählen, nebeneinander fahren, nachts alles | angenommen |
| [0044](0044-reffen-und-segelzeiten.md) | Hafenkino: Reffen, und Segel brauchen Zeit | angenommen |
| [0045](0045-schwimmstege-mit-auslegern.md) | Hafenkino: Ausleger an Schwimmstegen, die niemanden tragen | angenommen |
| [0046](0046-startbildschirm-mit-fotokacheln.md) | Hafenkino: Startbildschirm mit Fotokacheln | angenommen |
| [0047](0047-fernes-ufer-und-ferne-feuer.md) | Hafenkino: feines Gelände, das Ufer jenseits des Hafens und ferne Feuer | angenommen |
| [0048](0048-uebungen-nach-manoevern-mit-segellehrer.md) | Hafenkino: Übungen nach Manövern, mit Segellehrer in Sprechblasen | angenommen |
| [0049](0049-schleuse-mit-zwei-wasserstaenden.md) | Hafenkino: Schleuse in Fördeby mit zwei sichtbaren Wasserständen | angenommen |
| [0050](0050-mac-und-ci-gleichzeitig.md) | Prüfen auf Mac und CI gleichzeitig, Grünes merken, Laufzeiten verfolgen | angenommen |
| [0051](0051-bug-am-fels-mit-heckanker.md) | Hafenkino: mit dem Bug am Fels festmachen, Heckanker und Schärenhaken | vorgeschlagen |
