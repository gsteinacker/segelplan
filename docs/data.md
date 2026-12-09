# Daten

Alle Geodaten sind Übungsdaten – **nicht zur Navigation**.

## Quellen

| Daten | Quelle | Lizenz / Bedingungen | verwendet in |
|---|---|---|---|
| Küste, Molen, Stege, Gebäude, Seezeichen, Orte | OpenStreetMap / OpenSeaMap (`seamark:*`) über Overpass | © OpenStreetMap-Mitwirkende, ODbL | Hafenkino, Kartentisch |
| Tiefen Kartentisch | Danmarks Dybdemodel 50 m (DDM50), Geodatastyrelsen | frei mit Quellenangabe, siehe [`scripts/data/DDM50-VILKAAR.md`](../scripts/data/DDM50-VILKAAR.md) | Kartentisch |
| Tiefen Hafenkino, Landhöhen, Lücken | EMODnet Bathymetry (WCS) | frei mit Quellenangabe | Hafenkino, Kartentisch |
| Hafentiefen | Richtwerte nach Hafenhandbüchern (`HARBORS` in `import-harbors.ts`) | – | Hafenkino |
| Bootsdaten | auguste-von-orust.de, Keel Index, sonst Richtwerte | – | alle |

Die Quellenangaben stehen sichtbar im Kartenrand, in den Hafenplänen (`attribution`) und auf der Hilfeseite.
Wer neue Daten hinzufügt, muss die Angabe dort ergänzen.

## Hafenpläne (`scripts/import-harbors.ts`)

```sh
npx tsx scripts/import-harbors.ts [id …]
```

- Ausschnitte in `HARBORS` (bbox S, W, N, E und Hafentiefe).
- Rohdaten werden in `.cache/osm/` und `.cache/depth/` zwischengespeichert (nicht eingecheckt).
- Ausgabe `src/hafen/plans/<id>.json` in lokalen Metern (x Osten, y Norden, Ursprung Mitte des Ausschnitts):
  Land, Molen, Stege, Gebäude (nur nahe am Wasser), Seezeichen, Dalben, Tiefenraster 10 m.
- Im Hafen – wo das grobe Raster nichts taugt – wird die Hafentiefe als Richtwert eingesetzt, mit Übergang nach außen.
- Von Hand in `src/hafen/plans/index.ts`: Startpunkt, Box, Kai-Lücke, ggf. Fahrwasser.

## Seekarte (`scripts/import-chart.ts`)

```sh
npx tsx scripts/import-chart.ts [id …]
npx tsx scripts/import-chart.ts --nur-emodnet   # bewusst grobe Tiefen, nur zum Testen
```

- Ausschnitte in `CHARTS`; Rohdaten in `.cache/chart/`.
- Ausgabe `src/karte/charts/<id>.json` in geografischen Koordinaten (projiziert wird erst in der App):
  Land, Tiefenraster (dm, Uint16 base64), Seezeichen mit Feuern, Orte.
- **Tiefen aus DDM50:** Der benötigte Ausschnitt liegt eingecheckt in `scripts/data/ddm50-<id>.bin.gz`
  (Format im Kopf von `DDM50-VILKAAR.md`). Die vollständige Datei (134 MB, Anmeldung nötig) braucht es nur für
  neue oder größere Ausschnitte: als `.cache/chart/ddm_50m.dybde.tiff` ablegen. Mit und ohne große Datei
  entsteht eine byte-gleiche Karte.
- Fehlt DDM50, bricht der Import ab, statt still auf EMODnet zurückzufallen ([ADR 0004](adr/0004-geodaten-offline-importieren-und-einchecken.md)).
- Das GeoTIFF (EPSG:3034, Lambert) wird ohne Zusatzbibliothek gelesen und umgerechnet.

Revierangaben, die nicht aus den Rohdaten kommen (Maßstab, Missweisung, Lage der Kompassrosen, Pläne), stehen
als `ChartMeta` bzw. `PLANS` im Code (`src/karte/chart.ts`, `src/karte/plan.ts`).

## Neues Revier oder neuen Hafen hinzufügen

1. Ausschnitt in `HARBORS` bzw. `CHARTS` eintragen.
2. Import ausführen, Ergebnis-JSON prüfen und einchecken (bei DDM50 auch den neuen `ddm50-<id>.bin.gz`).
3. Hafen: Konfiguration in `src/hafen/plans/index.ts`. Karte: `ChartMeta`, ggf. Pläne.
4. Quellenangabe und Hilfeseite ergänzen.
