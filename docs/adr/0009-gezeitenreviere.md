# 0009 – Gezeitenreviere: Karten je Revier, Tiefen aus EasyGSH-DB, eigenes Gezeitenmodell

- Status: angenommen
- Datum: 2026-12-10

## Kontext

Der Kartentisch soll neben der Dänischen Südsee die Deutsche Bucht abdecken – mit Törns, Aufgaben zur
Gezeitennavigation und Tidenkalendern im Bücherschapp. Dafür fehlten:

- Tiefen: DDM50 (ADR 0004) deckt nur dänische Gewässer ab. EMODnet ist zu grob für Watt und Seegats.
- Kartennull: In der Deutschen Bucht gelten Tiefen unter Seekartennull (SKN ≈ LAT), trockenfallende Flächen
  haben Höhen über SKN. Das Tiefenraster kannte nur Wasser ≥ 0.
- Gezeiten: Die amtlichen Gezeitentafeln, Gezeitenunterschiede und der Gezeitenstromatlas des BSH sind
  urheberrechtlich geschützt; freie harmonische Konstanten für die deutschen Pegel gibt es nicht.
- Größe: Mit einer zweiten und dritten Karte (je 3–5 MB JSON) dürfen nicht alle Karten im Browser landen.
- Maßstab: Eine Übersicht 1 : 300 000 braucht ein grobes Raster (200 m); Priele und Wattfahrwasser (50–200 m)
  verschwinden darin. Pläne nutzen dasselbe Raster wie die Karte und helfen dort nicht.

## Entscheidung

- **Reviere** (`src/karte/reviere.ts`): je Revier Karte, Revierangaben, Häfen, Einstiege von See und
  Törnlänge. Die Karte wird per dynamischem `import()` geladen (eigener Chunk); ein Revierwechsel lädt die
  Seite neu (`?karte=<id>`). So ist immer nur eine Karte im Speicher.
- **Seezeichen je Maßstab** (`markScale`): in der Übersicht halb, im Watt drei Viertel so groß wie in der
  Südsee, damit sie Küste und Häfen nicht verdecken.
- **Zwei Karten für die Deutsche Bucht:** Übersicht „Deutsche Bucht“ 1 : 300 000 (200-m-Raster, nur befeuerte
  und wichtige Seezeichen) und Spezialkarte „Ostfriesisches Wattenmeer“ 1 : 50 000 (40-m-Raster, alle Zeichen
  einschließlich Pricken).
- **Tiefen aus EasyGSH-DB Bathymetrie 2016** (Bundesanstalt für Wasserbau, CC BY 4.0) über den WCS in der
  Rasterweite der Karte. Höhen über NHN werden mit dem Mittelwasser des Gezeitenmodells auf SKN umgerechnet
  (Modell). Weil die Daten frei abrufbar sind, wird – anders als bei DDM50 – kein Rohausschnitt eingecheckt;
  der Cache liegt in `.cache/chart/`.
- **Tiefenraster mit Versatz:** `depth.off` (dm) erlaubt negative Tiefen = trockenfallende Höhen. Karten ohne
  `off` (Südsee) bleiben unverändert und byte-gleich.
- **Gezeitenmodell** (`src/physics/tide.ts`, ohne DOM): Helgoland als Bezugsort aus sieben Teiltiden mit
  astronomischen Argumenten, abgestimmt auf das veröffentlichte Hochwasserintervall (10 h 35 min); Anschlussorte
  über Zeit- und Höhenunterschiede wie in den Gezeitentafeln, so dass die Tabellenrechnung der Schüler und das
  Modell dieselben Scheitel ergeben; räumlich gewichtet für jeden Ort im Revier. Gezeitenströme aus
  Stromgebieten mit Flutrichtung, Springstärke und Lage des Maximums zum örtlichen HW. Windstau als Faustregel.
  Alles als „Modell, nicht amtlich“ gekennzeichnet und im Selbsttest geprüft.
- **Törns** dürfen auf See beginnen oder enden (Einstiege, z. B. aus dem Kanal kommend in der
  Küstenverkehrszone südlich des Verkehrstrennungsgebiets – Sportboote meiden die Einbahnwege). Im Gezeitenrevier gelten Tide, Strom nach Ort und Zeit und Windstau; Trockenfallen ist eine
  Grundberührung. Die Nachbesprechung prüft Regel 10 KVR am wahren Track.

## Alternativen

- **Nur EMODnet:** kein brauchbares Watt, Seegats verschmiert.
- **Amtliche BSH-Werte abschreiben:** urheberrechtlich nicht zulässig; eine Lizenz wäre eine Anfrage beim BSH.
- **Globale Gezeitenmodelle (FES, TPXO):** Lizenz bzw. Registrierung nötig, im Wattenmeer ungenau, und die
  Rechnung mit Bezugsort und Unterschieden – das, was geübt werden soll – entstünde nicht.
- **Eine Karte mit Plänen fürs Watt:** Pläne zeichnen dasselbe Raster wie die Karte; bei 200 m sind Priele Klötzchen.
- **Alle Karten statisch importieren:** jede Seite lüde alle Karten.

## Konsequenzen

- Neue Reviere: Eintrag in `CHARTS` (Import) und `REVIERE` (App). Gezeitenreviere setzen `gezeiten: true`.
- Gezeitenwerte sind Richtwerte. Wer sie anpasst, ändert auch die Umrechnung NHN → SKN der Karten und muss den
  Import neu laufen lassen.
- Die Bathymetrie ist von 2016; Priele verlagern sich. Für die Übung unerheblich, im Kartenrand vermerkt.
- Trockenfallen als Manöver ist noch nicht vorgesehen; die Grundberührung wäre die Stelle, an der es ansetzt.
