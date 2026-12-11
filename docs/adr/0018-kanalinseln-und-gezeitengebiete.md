# 0018 – Kanalinseln: Tiefen aus SHOM HOMONIM, Gezeitengebiete im Modell

- Status: angenommen
- Datum: 2026-12-11

## Kontext

Für die Vorbereitung auf den Kanal (SSS, RYA) fehlt ein Revier mit großem Tidenhub und starkem Strom; die
Kanalinseln sind dafür das Lehrbuchbeispiel: Springhub um 10 m, Alderney Race um 7 kn, Marinas hinter Schwellen.
Das Gezeitenmodell (ADR 0009, 0015) war fest auf Helgoland gebaut. DDM50 und EasyGSH decken die Gegend nicht ab,
EMODnet ist für Felsplateaus wie die Minquiers zu grob.

## Entscheidung

- **Karte „Kanalinseln“** (Cap de la Hague bis St-Malo, 1 : 200 000, 100-m-Raster).
- **Tiefen aus SHOM „MNT bathymétrique de façade Atlantique (projet HOMONIM)“**, 0,001°, Bezug PBMA (≈ LAT,
  also schon Seekartennull), Licence Ouverte 2.0 (Quellenangabe Shom). Wie bei DDM50 liegt ein Ausschnitt
  eingecheckt unter `scripts/data/homonim-kanalinseln.bin.gz`; die ganze Datei (7z, 460 MB) braucht es nur für
  neue Ausschnitte. Trockenfallende Höhen bis 15 m (Versatz 150 dm).
- **Gezeitengebiete** in `physics/tide.ts`: Bezugsort mit Teiltiden, Anschlussorte, Stromgebiete, Windstau und
  Texte je Gebiet; `setzeGezeitengebiet` wählt eines (Revier: `tidegebiet`). Die bisherigen Namen
  (`helgoland`, `HUB_HELGOLAND`) bleiben als Schnittstelle und meinen jetzt den Bezugsort des Gebiets.
- **Kanalinseln im Modell**: Bezugsort St Helier, Teiltiden auf gerundete, allgemein zugängliche Eckwerte
  abgestimmt (Springhub um 9,6 m, Nipp um 4 m, Hochwasserintervall um 6 h 20 min), Anschlussorte mit gerundeten
  Unterschieden, Ströme als Faustwerte. Zeiten wie bisher in MEZ (wie die französischen Tafeln, UT + 1); die
  britische Ortszeit der Inseln ist im Kalender vermerkt.
- **Stromangaben auf HW Dover** wie in den britischen Stromatlanten (Nachtrag): Das Gebiet nennt einen
  Strombezugsort (`strom`, Dover = HW St Helier + 4 h 55 min im Modell); Stromatlas, Rauten und Stromaufgaben
  beziehen sich darauf, Dover steht im Gezeitenkalender. Spring oder Nipp liest man weiter am Hub in St Helier.
- **Anschlussorte nach Admiralty-Art** (Nachtrag, `skaliert`): Im Kanal skaliert der Hub am Anschlussort mit dem
  Hub am Bezugsort; die Tabelle nennt Höhenunterschiede zu MHWS, MHWN, MLWN und MLWS, dazwischen wird nach dem
  Tidenhub eingeschaltet. Die Deutsche Bucht rechnet weiter mit festen Unterschieden wie die BSH-Tafeln.
- **Drehströme** (Nachtrag): Jedes Stromgebiet ist eine Ellipse (`quer` = Querstrom im Verhältnis zum Hauptstrom,
  dreht im Uhrzeigersinn). In den Engstellen fast 0 (hin und her), im offenen Wasser 0,3–0,6 – der Strom dreht
  dort einmal herum und kentert nicht ganz. Deutsche Bucht unverändert (ohne `quer`).
- **Aufgabengruppe „Ankunft planen (großer Tidenhub)“**, nur in diesem Revier: Gezeitentor Alderney Race,
  Schwelle (Sill), Stromversatz über eine mehrstündige Überfahrt, Ankern mit Tiefe bei NW.

## Alternativen

- **Amtliche Tafeln oder Admiralty-Stromatlas abschreiben:** urheberrechtlich nicht zulässig (UKHO, SHOM).
- **SHOM MNT 20 m Golfe normand-breton:** feiner, deckt aber nur Minquiers bis Mont-Saint-Michel ab.

## Konsequenzen

- Neue Gezeitenreviere brauchen nur ein Gebiet in `tide.ts` und `tidegebiet` im Revier.
- Schwellenhöhen in den Aufgaben sind Richtwerte (Modell); vor Ort gelten Hafenhandbuch und Pegel am Tor.
- Im Fahrkern-Test darf der Rudergänger im Kanal 0,15 statt 0,1 sm von der Linie abweichen (Querstrom bis 7 kn).
