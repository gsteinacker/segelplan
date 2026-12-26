# 0038 – Hafenkino: „Knallvoll“ auch in Kanälen und Schleusen

- Status: angenommen
- Datum: 2026-12-26

## Kontext

In „knallvoll“ (ADR 0035) blieben Kanäle und Schleusen leer: Boote kamen nur im Umkreis von 260 m um den Liegeplatz dazu, und rund um
wartende Boote war die ganze Kanalbreite gesperrt. In der Zijlroede in Lemmer lagen auf 1,4 km höchstens drei Boote. In
Wirklichkeit liegen dort im Sommer beide Ufer voll, und in der Schleuse ist froh, wer noch einen Platz findet.

## Entscheidung

- **Kanäle** stehen als Mittellinie im Hafenplan (`kanaele`; Lemmer, Middelburg, Goes). Dort liegen an beiden Ufern Boote, auch zu zweit
  nebeneinander. Jede Seite belegt höchstens die halbe Kanalbreite ohne Fahrgasse (mindestens 10 m), so bleibt die Gasse immer
  frei. Frei bleiben auch die Klappbrücken, die Zufahrten der Schleuse und die Bahnen der wartenden Boote.
- **Schleuse:** Beide Wände sind belegt, bei jedem Start neu ausgelost (`src/hafen/schleusenboote.ts`). In rund zwei von drei Fällen
  bleibt ein Platz an der Wand, mal links, mal rechts, mal vorn, mal hinten; sonst geht es nur längsseits an ein Boot. Die Boote folgen
  der Wand aus der Karte, die in Lemmer rund 4° gegen die Achse der Tore gedreht ist.
- Die Mitte der Kammer bleibt offen, daran vorbei fährt man hinein.
- **Auslaufen** (`src/hafen/auslauf.ts`): Ist das Tor offen, legen die Boote nacheinander ab, die vordersten zuerst. Sie fahren eine feste
  Bahn in die Mitte, durch das Tor und weiter auf der Linie im Hafenplan (`schleuse.aus`), und halten vor allem an, was im Weg ist.
  Wer hinter dem eigenen Boot liegt, lässt ihm 45 s den Vortritt; wer mit ihm vertäut ist, wartet, bis die Leinen los sind. Vor den
  Klappbrücken stellen sie sich an, und die Brücke öffnet auch für sie. Über 300 m entfernt verschwinden sie.
- **Budget:** höchstens 160 Boote zusätzlich je Hafen im Kanal. Sie laufen über das Bootsfeld (ADR 0028), ausgearbeitet werden nur die nahen.
- Alles ist erfunden (Modell).

## Alternativen

- Kanäle an der Breite selbst erkennen: legte Boote auch an Fähranleger und in Einfahrten, die frei bleiben müssen.
- Die anderen Boote mit eigenem Physikmodell steuern: teurer und schwer zu prüfen, eine feste Bahn sieht genauso aus.

## Konsequenzen

- Ein neuer Hafen mit Kanal braucht eine Zeile `kanaele`; `scripts/test-belegung.ts` prüft Gasse, Kammer, Festmachen und dass beim Auslaufen niemand
  etwas berührt. Eine neue Schleuse braucht zusätzlich `aus`.
