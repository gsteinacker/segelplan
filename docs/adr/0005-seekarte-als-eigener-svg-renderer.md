# 0005 – Seekarte als eigener SVG-Renderer in Papier-Millimetern

- Status: angenommen (nachträglich dokumentiert)
- Datum: 2026-12-08

## Kontext

Der Kartentisch soll Kartenarbeit wie an Bord üben: Kursdreieck, Stechzirkel, Bleistift auf einer Papierkarte
in festem Maßstab mit Gradnetz, Randskalen, Kompassrosen und Kartenzeichen nach INT 1. Web-Kartenbibliotheken
(Leaflet, MapLibre) denken in Kacheln und Zoomstufen, nicht in einem Blatt mit Maßstab.

## Entscheidung

- Eigener Renderer (`src/karte/chart.ts#renderChart`), Mercator, Ausgabe als SVG in **Millimetern auf dem
  Kartenblatt**. Karte und Zeichengeräte teilen diese Einheit und zoomen gemeinsam.
- Kartenzeichen nach INT 1 (abgeglichen mit der INT-Spalte der U.S. Chart No. 1); „Karte 1“ in der App
  wird aus denselben Zeichenfunktionen erzeugt, das Leuchtfeuerverzeichnis aus denselben Daten.
- Pläne in größerem Maßstab (`src/karte/plan.ts`, 1 : 15 000) nutzen denselben Renderer; Zeichen und Schrift
  bleiben gleich groß, die Rinne wird breiter. Zeichengeräte arbeiten nur im Kartenmaßstab.
- Tiefenlinien werden nach dem Glätten mit Douglas-Peucker (0,04 mm) ausgedünnt; ohne das hatte die Karte
  200 000 Pfadpunkte und Zoomen ruckelte.
- Beschriftungen weichen Zeichen aus; unter Zeichen und Beschriftungen entfallen Lotungen.

## Konsequenzen

- Volle Kontrolle über Kartografie und Werkzeuge, keine Abhängigkeit.
- Kartografische Regeln (Freistellung, Zeichenbibliothek, Generalisierung) müssen selbst gepflegt werden.
- SVG-Komplexität ist die Leistungsgrenze: Neue Ebenen auf Punktzahl prüfen.
