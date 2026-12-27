# 0040 – Hafenkino: Nachbarboote in drei Formen, unterwegs wird nichts gebaut

- Status: angenommen
- Datum: 2026-12-27

## Kontext

Das Bootsfeld (ADR 0028) kannte zwei Formen: einfach oder voll ausgearbeitet. Ein volles Boot besteht aus rund 20 Netzen mit 20 000 Dreiecken und
entstand erst, wenn man sich näherte. Auf dem Weg an den Kai von Faaborg traf jedes kurze Haken genau mit einem neu gebauten Boot zusammen (20 bis
50 ms bei dreifach gebremstem Prozessor auf einem M4; auf einem M1 mit Safari gab es dort Bilder von über 0,5 s). Boote weiter weg blieben lange grob.

## Entscheidung

- **Fern** wie bisher, unter 1000 Dreiecke. **Mittel** (`src/view/mittelform.ts`): das volle Boot, gröber geteilt und zu einem Netz zusammengelegt;
  Farbe, Rauheit und Metall stehen je Ecke. Ein Bootstyp ist ein Zeichenaufruf, 3500 bis 7500 Dreiecke je Boot. **Voll**: ein Muster je Typ und
  Zustand des Teaks, jedes Boot ist eine Kopie, eigen ist nur der Name.
- **Alle Muster entstehen gleich nach dem Laden**, eins je Bild, und werden einmal winzig gezeichnet, damit auch die Grafikkarte sie schon kennt.
- **Auswahl** nach Entfernung zur Kamera und Bootslänge, nur im Sichtbereich. Reichweiten und Höchstzahlen je Stufe in `REICHWEITE` (`bootsfeld.ts`);
  „einfach“ zeigt keine vollen Boote.

## Alternativen

- **Nur Muster kopieren, ohne Mittelform:** Das Haken wäre weg, aber je Boot blieben 20 Zeichenaufrufe, und weiter weg bliebe es grob.
- **Boote als Bild:** Aus der Nähe und beim Vorbeifahren sieht man, dass sie flach sind.

## Konsequenzen

- Die Mittelform zeigt weder Namen noch Wanten und statt Holzmaserung deren mittlere Farbe.
- Neue Teile am Boot erscheinen von selbst in der Mittelform, wenn sie undurchsichtige Netze sind. Feine Rundungen dort mit `grob` sparen.
- Wer die Stufe in Messungen wechselt, muss den Knopf der App benutzen: `stage.setQualitaet` allein stellt Boote und Schatten nicht um.
