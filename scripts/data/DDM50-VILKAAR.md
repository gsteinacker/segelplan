# Danmarks Dybdemodel, 50 m – Nutzungsbedingungen

`ddm50-*.bin.gz` sind Ausschnitte aus **Danmarks Dybdemodel, 50 m opløsning** (DDM50) der Geodatastyrelsen
(Danish Geodata Agency), heruntergeladen am 2026-12-09 von <https://dataforsyningen.dk/data/danmarks-dybdemodel>.

Format: gzip; 4 Byte Länge (LE) + JSON-Kopf (Lage im Raster EPSG:3034, Zellgröße, Datum) + Tiefen in cm als
Uint16 (LE), zeilenweise von Nord nach Süd, 65535 = keine Angabe (Land). Erzeugt von `scripts/import-chart.ts`.

## Bedingungen (Vilkår og betingelser, Stand Mai 2024)

Volltext: [Vilkår og betingelser for brug af marine data indeholdt i Danmarks Dybdemodel 50 m opløsning](https://cms.dataforsyningen.dk/api/terms/file/Vilk%C3%A5r%20og%20betingelser%20for%20brug%20af%20marine%20data%20indeholdt%20i%20Danmarks%20Dybdemodel%2050%20m%20opl%C3%B8sning.pdf?prefix=dataforsyningen)

Kurzfassung (maßgeblich ist der dänische Volltext):

- Weltweites, kostenloses, nicht ausschließliches Nutzungsrecht: Die Daten dürfen kopiert, verbreitet und
  veröffentlicht, mit anderen Daten zusammengeführt sowie kommerziell und nichtkommerziell genutzt werden.
- **Nicht zur Navigation** oder für navigatorische Zwecke.
- Kein Anschein, die Geodatastyrelsen billige oder empfehle Nutzer, Produkte oder Dienste.
- Dritten ist eine Kopie dieser Bedingungen (oder ein Link darauf) zugänglich zu machen; sie gelten auch für sie.
- Quellenangabe an sichtbarer Stelle:
  1. „Indeholder data fra Geodatastyrelsen, Danmarks Dybdemodel, 50 m opløsning“
     (englisch: „Contains data from the Danish Geodata Agency, Denmark's Depth Model, 50 m resolution“)
  2. Datum des Bezugs
  3. „Model og data er ikke egnet til navigation“ („Model and data are not suitable for navigation“)

Im Kartentisch steht die Quellenangabe im Kartenrand und auf der Hilfeseite (Abschnitt „Quellen der Übungskarte“).
