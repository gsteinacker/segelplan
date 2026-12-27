# 0037 – Hafenkino: Ansage des Skippers, Festpunkte nach der Endlage

- Status: angenommen
- Datum: 2026-12-26; Ansage als Auswahl entfernt 2026-12-27, siehe unten

## Kontext

Die Crew suchte den Festpunkt nach der Lage des Bootes in dem Moment aus, in dem sie überstieg. Im Anlauf liegt es dann noch
schräg und einige Meter zu weit hinten: Die Vorleine landete mittschiffs. Ob Kai, Nachbarboot oder Dalben gemeint war, musste
sie raten. Ein Prüfstand über alle Häfen zeigte beim ersten Versuch an vier Häfen 26 von 60 Lagen richtig.

## Entscheidung

- **Ansage** (`Mooring.ansage`): längsseits an Kai oder Steg, ins Päckchen, an die Dalben, in die Box. Sie bestimmt, was als
  Land zählt und welche Festpunkte in Frage kommen. Aufgaben setzen sie selbst, beim freien Fahren steht sie als Auswahl im
  Leinenkasten. Ohne Ansage entscheidet die Crew; ein Päckchen erkennt sie daran, dass der Nachbar neben dem Boot liegt.
- **Endlage** (`Mooring.endlage`): Festpunkte werden für die Lage gesucht, in der das Boot gleich liegen wird. Mit Aufgabe ist
  das der markierte Platz, sonst längsseits an der nächsten Kante, um den Auslauf weiter voraus (Faustregel, Modell).
  Wer schon an Land geht, sieht bis zum Festpunkt zweimal je Sekunde nach, ob ein anderer besser passt.
- **Goldene Ringe** zeigen das Vorhaben, bevor belegt ist. Ein angetippter blauer Ring geht immer vor.
- Die Crew geht an der Kante entlang statt übers Wasser und lässt eine Leine nicht mehr liegen, weil das Boot im Vorbeifahren
  an der anderen Seite Land passiert.

## Alternativen

- Liegeplatz im Bild antippen: genauer, aber auf dem Smartphone ein weiterer Modus neben den Ringen. Die Endlage reicht.
- Ansage Pflicht: hielte auf, wenn die Lage eindeutig ist.

## Konsequenzen

- Neue Aufgaben mit Liegeplatz brauchen einen Eintrag in `AUFGABE_WORAN` (`src/hafen/crew.ts`).
- `scripts/test-leinen.ts` prüft jede Lage in jedem Hafen; neue Häfen laufen automatisch mit.
- Ohne Ansage bleibt manche Lage mehrdeutig, etwa eine Box dicht neben dem Kai.

## Nachtrag 2026-12-27: keine Ansage mehr

Die Auswahl im Leinenkasten half nicht und stand im Weg: Mit „Ins Päckchen“ ließ sich keine Leine mehr zum Steg geben, weil die Ansage alles andere
ausschloss. Sie ist entfernt, `Mooring.ansage` und `sagAn()` ebenso. Es bleibt:

- Aufgaben kennen ihren Liegeplatz weiterhin (`AUFGABE_WORAN`, intern). Beim freien Fahren erkennt die Crew die Lage selbst, Endlage und goldene Ringe gelten unverändert.
- Ein angetippter Festpunkt gilt wirklich immer: Die Crew steigt dorthin über, wo er liegt, egal was sonst als Land zählt (`Mooring.ufer`).
- Längsseits an Dalben ohne Aufgabe tippt man die Pfähle an; die Crew bittet darum, wenn sie daneben wartet.

Falls es wieder eine Ansage braucht, neu denken: Sie darf bevorzugen, aber nichts ausschließen.
