# 0019 – Leinen mit Umlenkung, Leinen im Wasser und eine Leinenansicht im Hafenkino

- Status: angenommen
- Datum: 2026-12-11

## Kontext

Das Hafenkino soll mehr „Segelschule“ bieten: Leinenarbeit (Mittelklampe, Kräftedreieck, Slip, Verholen,
Wenden an der Leine), Entscheidungen vor dem Manöver und besondere Lagen (Anker, Muring, Strom,
Gegenverkehr), siehe [Plan](../plaene/ausbildung-hafenkino.md). Bisher war eine Leine eine gerade Strecke
Klampe → Festpunkt; „auf Slip“ war nur ein Zustand für die Crew, ohne Folgen in der Physik. Eine Mittelklampe
gab es nicht. Losgeworfene Leinen verschwanden sofort. In 3D ist die Leinenarbeit schwer zu erkennen,
und auf dem Smartphone ist neben Steuer und Leinenliste wenig Platz.

## Entscheidung

- **Leine mit Umlenkung:** `LineAttach` bekommt ein zweites Ende an Bord (`b2`). Slip läuft um den Festpunkt
  zurück zur selben Klampe, die Bucht des Kräftedreiecks zur Mittelklampe. Jeder Schenkel hat seine eigene
  Länge; um den Poller rutscht die Leine erst, wenn ein Schenkel mehr als e^(μ·π) ≈ 2,6-mal so stark zieht wie
  der andere (Seilreibung nach Eytelwein, μ ≈ 0,3 – Faustregel, in der App als Modell genannt). Ohne Reibung
  rutscht die Bucht so lange, bis Heck und Mitte am Poller liegen und der Bug abfällt – das Kräftedreieck
  funktioniert erst mit Reibung.
- **Mittelklampe** je Seite mittschiffs (auf allen Booten, Lage als Faustregel), mit eigener Mittelleine.
- **Leinen im Wasser:** Eine losgeworfene oder gerissene Leine treibt als Kette mit fester Gliedlänge ab der
  Klampe, bis die Crew sie eingeholt hat. Liegt sie dicht an der drehenden Schraube, wickelt sie sich mit einer
  geschätzten Wahrscheinlichkeit je Sekunde (Modell); dann steht der Motor, bis „Schraube klarieren“.
- **Anker und Muring** als besondere Leinen: Die Ankerkette läuft mit kleiner fester Zugkraft aus, bis sie
  belegt wird; der Anker hält bis zu einer Kraft, die mit dem Verhältnis Kette zu Wassertiefe wächst
  (3 : 1 schwach, 5 : 1 gut – Faustregel). Die Muringleine nimmt die Crew an der Pier auf; losgeworfen sinkt sie
  einige Sekunden lang.
- **Verholen:** Jemand an Land trägt eine belegte Leine zu einem anderen Festpunkt (`Mooring.shift`).
- **Leinenansicht:** eine zweite Darstellung neben 3D (Kameraleiste „Leinen“, Taste 4): Draufsicht als SVG,
  Norden oben, das Boot in der Mitte des freien Bereichs. Bedient wird direkt: Klampe antippen, dann einen
  Festpunkt. Das 3D-Bild wird dabei nicht gerechnet (`Stage.hidden`). Dazu Kommandos an die Crew als Leiste
  über dem Steuer („Vorleine über!“) – auf dem Smartphone seitlich wischbar.
- **Lektionen** bekommen Fragen (`ask`), eine Prüfung ohne Anleitung mit verändertem Wind, eine
  Nachbesprechung mit Sternen und Haltepunkte in der Vorführung. Ein entgegenkommendes Boot fährt kinematisch
  (`traffic.ts`), ohne eigenes Physikmodell.
- **Test:** `scripts/test-hafen.ts` prüft Slip, Kräftedreieck, Schraube und Anker und fährt jede Lektion unter
  Motor mit ihrer Vorführung bis zum Ende (`scripts/hafen-lektionen.ts`, auch einzeln aufrufbar).

## Alternativen

- Leine als Kette von Massenpunkten: zu teuer bei 120 Rechenschritten je Sekunde, ohne Gewinn für die Lektionen.
- Bucht als zwei unabhängige Leinen: Dann rutscht nichts um den Poller, und das Ablegen (ein Ende lösen,
  durchholen) ließe sich nicht abbilden.
- Bucht ohne Reibung: physikalisch zu einfach, das Boot dreht mit dem Bug vom Kai weg (siehe oben).
- Leinenansicht in three.js (orthografische Kamera von oben): Die Leinen wären auch dort schlecht zu treffen,
  und auf schwachen Smartphones bliebe die 3D-Last. SVG wie im Kartentisch (ADR 0005) ist leicht und scharf.

## Konsequenzen

- Neue Leinen kommen über `LINE_DEFS` in `crew.ts`; Anker und Muring stehen dort mit `extra` und erscheinen nur,
  wo sie gebraucht werden.
- Leinen auf Slip ziehen jetzt doppelt an der Klampe – die bestehenden Lektionen sind damit nachgeprüft.
- Die Vorführungen (`pilots.ts`) müssen Leinen im Wasser abwarten, bevor sie einkuppeln.
- Faustregeln (Mittelklampe, Seilreibung, Haltekraft des Ankers, Wahrscheinlichkeit der Schraube) stehen mit
  Herkunft im Code und sind als Modell gekennzeichnet.
