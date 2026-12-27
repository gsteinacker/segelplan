# 0041 – Hafenkino: Laubbäume als gemalte Bilder

- Status: angenommen
- Datum: 2026-12-27

## Kontext

Jeder Baum war ein Vielflächner mit Stamm: aus der Nähe eine eckige Kugel, und bei bis zu 4500 Bäumen ein großer Teil aller Dreiecke, auch hinter der Kamera.

## Entscheidung

Laubbäume und Sträucher sind Tafeln aus zwei Dreiecken, die sich zur Kamera drehen (`src/view/baumbild.ts`). Darauf liegt eine von vier Kronen, die beim
Laden auf eine Zeichenfläche gemalt werden (Formen erfunden). Licht wie auf einer Kugel, Schatten zur Sonne gedreht, in Feldern von 160 m, damit nur
gezeichnet wird, was im Bild ist. Am Mittelmeer (`kueste`) gelten eigene Vorlagen: Schirmpinie,
Aleppokiefer, Zypresse und Macchia (seit 2026-12-27, vorher Netze).

## Alternativen

- **Fotografierte Bäume:** Rechte klären und mitliefern, größere Dateien.
- **Bilder aus vielen Blickrichtungen:** schöner von oben, braucht aber viel mehr Grafikspeicher; vom Boot aus sieht man Bäume fast immer von der Seite.

## Konsequenzen

- Dyvig 1,31 Mio. → 0,85 Mio. Dreiecke, 4,2 → 3,2 ms je Bild (M4 Pro); Korshavn 2,8 → 2,5 ms.
- Steil von oben wirken die Bäume flach.
