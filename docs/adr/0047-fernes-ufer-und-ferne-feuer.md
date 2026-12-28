# 0047 – Hafenkino: feines Gelände, das Ufer jenseits des Hafens und ferne Feuer

- Status: angenommen; gilt an der ganzen Flensburger Förde, weitere Reviere folgen
- Datum: 2026-12-28

## Kontext

Die Geländehöhen kamen aus EMODnet: Blöcke von rund 115 m, am Ufer zusätzlich abgeflacht. Store Okseø war 7 statt 18 m hoch. Jenseits des Hafenausschnitts
lag ein glatter, blassgrüner Streifen, und nachts leuchteten nur Feuer aus dem Ausschnitt, an den Ochseninseln keines.

## Entscheidung

- **Höhen aus Copernicus GLO-30** (rund 30 m, `scripts/gelaende.ts`), je Hafen mit `fein` im Import. Es ist ein Oberflächenmodell: Unter Wald ziehen wir 4 m ab
  (geschätzt), bekannte Höhen begrenzen das Ergebnis (`hoechst`). Neben großen Gebäuden und Großbauten fällt weg, was schmaler als 150 m aufragt (`ohneGebaeude`):
  Speicher und Hochhäuser standen sonst als Hügel im Gelände, in Hamburg bis 43 statt 26 m.
  Lagen über 64 m (Hafen) und 127 m (Fernufer) brauchen ein zweites Byte (`h`); vorher endeten die Berge der Adria als Plateau. `klippe` gleicht aus, dass das 30-m-Raster Felswände verschleift (Stiniva).
- **Fernufer** (`fern` im Plan, `src/view/fernufer.ts`): 60-m-Raster bis 7 km mit Höhe und Art (Wald, Feld, Ort) aus ESA WorldCover, nur was man vom Wasser aus sieht.
  Fruchtfolge, einzelne Bäume und Häuser sind erfunden.
- **Eigener Dunst und gestauchte Tiefe:** Der Nebel des Hafens verschluckt alles hinter 2 km, und die Kamera sieht nur so weit. Das Fernufer rechnet beides selbst, statt die
  Einstellungen für die ganze Szene zu ändern.
- **Ferne Feuer** (`fern: true` an einem Feuer) aus `scripts/data/feuer-foerde.json` (OpenStreetMap): Kennung, Sektoren und Tragweite; Land und Wald verdecken sie.
  Ohne Angabe gelten 3 sm (geschätzt). Sie sind nur Licht, kein Hindernis, und fehlen auf der Hafenkarte.

## Folgen

- Ochseninseln: 517.000 → 692.000 Dreiecke, 2,3 → 2,6 ms je Bild, Datei gepackt 43 → 64 KB (gemessen 2026-12-28).
  Flensburg und Marina Minde: höchstens 0,2 ms mehr je Bild.
- Der Quellenvermerk für das Höhenmodell ist Pflicht und steht im Bild und in den Kartendaten.
- Nachtragen ohne Stege und Boxen zu berühren: `npx tsx scripts/import-harbors.ts --nur-hoehen <hafen>`.
