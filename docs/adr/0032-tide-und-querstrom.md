# 0032 – Hafenkino: Tide und Querstrom als feste Lage

- Status: angenommen
- Datum: 2026-12-23

## Kontext

In Oudeschild, Vlieland und Terschelling bestimmen Tide und Querstrom vor der Einfahrt das Anlegen. Bisher stand das Wasser. Amtliche
Tiden- und Stromwerte der Häfen ließen sich nicht frei nutzbar abrufen.

## Entscheidung

- `src/hafen/tide.ts`: Je Hafen gibt es einen Hub, eine Stromstärke, eine Richtung und ein Polygon mit stehendem Wasser. Alle Werte sind
  **geschätzt**, gerundet und als Modell gekennzeichnet.
- Zur Wahl stehen ohne, Flut, Hochwasser, Ebbe und Niedrigwasser. Die Lage bleibt **während des Spiels fest**: Ein Manöver dauert Minuten.
  Vorgabe ist „ohne“, dann ist alles wie bisher.
- Der Strom wächst am Rand des stillen Wassers auf 30 m an. Er wirkt an Bug, Mitte und Heck getrennt (`stromAmRumpf`): Im Mittel versetzt
  er, der Unterschied zwischen Bug und Heck dreht das Boot.
- Der Wasserstand zählt zur Kartentiefe. **Im Bild bleibt das Wasser auf null**, und alles Feste rückt nach unten oder oben. Schwimmstege, Boote
  und Tonnen bleiben, wo sie sind.
- Kaimauern schauen bei Hochwasser noch 0,6 m heraus; bei Niedrigwasser ragen sie um den Hub höher auf.

## Alternativen

- Laufende Tide: In einer Übung nicht zu bemerken, macht aber Tiefe, Leinen und Bild veränderlich.
- Wasserfläche heben: betrifft Wellen, Spiegelung, Kamera und alle schwimmenden Teile.
- Strom als Rechenfeld aus der Hafenform: täuscht eine Genauigkeit vor, für die die Daten fehlen.

## Konsequenzen

- Neue Tidenhäfen brauchen nur einen Eintrag `tide`; `npm run test:hafen` prüft, dass an Liegeplätzen kein Strom setzt.
- Neerströme, Kentern des Stroms und Windstau fehlen. Trockengefallene Flächen zeigt nur die Wassertiefe, nicht das Bild.
- Leinen spüren den Wasserstand hier nicht, weil er fest ist.
