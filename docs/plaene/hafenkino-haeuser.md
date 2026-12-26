# Vorschlag: landestypische Häuser im Hafenkino

Reihenfolge aller offenen Themen: [reihenfolge.md](reihenfolge.md)

Stand: 2026-12-23. Schritt 1 und 2 sind umgesetzt ([ADR 0029](../adr/0029-landestypische-haeuser.md)); Schritt 3 (Foto-Texturen) ist offen.

## Befund

- Heute wählt der Zufall eine von sechs Farben; Dänemark und Holland sehen gleich aus. Fenster, Ziegel und Pfannen rechnet der Shader
  (`src/view/mauerwerk.ts`), Bilddateien gibt es nicht.
- OpenStreetMap kennt kaum Dachformen, Farben oder Geschosse (meist unter 3 % der Häuser). In den untersuchten niederländischen Häfen
  steht aber bei 98 bis 99 % der Häuser das Baujahr.
- **3DBAG** (TU Delft, 3DGI; CC BY 4.0) liefert für die Niederlande gemessene Haus- und Dachformen über eine Schnittstelle.
  Für Dänemark und Kroatien ist nichts Vergleichbares gefunden.

## Was Fotos bringen

| Weg | Urteil |
|---|---|
| Fotos echter Fassaden je Haus | nein: viel Handarbeit, große Dateien, Personen und Kennzeichen im Bild. Google verbietet die Ableitung, Mapillary (CC BY-SA) verlangt Weitergabe unter gleicher Lizenz |
| Kachelbare Fotos von Ziegel, Putz, Pfannen (Poly Haven, CC0) | möglich: drei Bilder mit 512 px, zusammen 230 KB, rund 4 MB Grafikspeicher. Hilft beim Ziegel aus der Nähe, sonst wenig |
| Landestypische Stile im Shader | größte Wirkung, keine Bilddateien |

## Messung am Prototyp (Mac, 1200 × 560, nur Häuser, Boden und Wasser)

| | Häuser | Zeichenaufrufe heute → neu | Dreiecke heute → neu | ms je Bild |
|---|---|---|---|---|
| Ærøskøbing | 129 | 39 → 7 | 7.000 → 4.700 | rund 1 |
| Rovinj | 1756 | 39 → 7 | 73.000 → 55.000 | rund 1 |
| Enkhuizen | 1283 → 557 (Ausschnitt) | 41 → 9 | nicht vergleichbar | rund 1 |

Die Bildzeiten schwanken stärker, als sich die Stufen unterscheiden. Die 557 Häuser aus 3DBAG sind gepackt rund 160 KB groß.
Auf Smartphones ist nichts gemessen.

## Vorschlag

1. **Stile je Land** im Shader, alle Häuser in einem Netz: Dänemark (Kalkfarben, rote Pfannen, schwarzer Sockel, niedrig), Niederlande nach
   Baujahr (vor 1850, bis 1945, danach), Kroatien (Putz, Fensterläden, flache Ziegeldächer, höher).
2. **3DBAG** für die niederländischen Häfen über `scripts/import-harbors.ts`, mit Quellenangabe in der App; ältere Häfen unverändert.
3. **Foto-Texturen** nur für Ziegel und nur in der Stufe „Hoch“ (ADR 0025), nachgeladen; erst entscheiden, wenn 1 und 2 stehen.

Vor Schritt 1 klären: Messung auf einem älteren Smartphone; Stile an Fotos der Orte prüfen (die jetzigen sind Faustregeln). Höhere Häuser
ändern in der App auch die Windabdeckung, darum Bildhöhe und Rechenhöhe getrennt halten oder die Tests neu abstimmen. Schritt 2 braucht
einen ADR (neue Datenquelle, ADR 0004).

## Bekannte Mängel des Prototyps

Feine weiße Striche an Fensterachsen, einzelne Fassaden ohne Fenster, geschätzte Geschosszahlen in Dänemark und Kroatien, kein Nachtbild.
