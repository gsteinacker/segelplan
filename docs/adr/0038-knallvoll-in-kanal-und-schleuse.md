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
- Die Mitte der Kammer bleibt offen: Man fährt daran vorbei hinein und als Erster wieder hinaus. Die anderen Boote bleiben liegen.
- **Budget:** höchstens 160 Boote zusätzlich je Hafen im Kanal. Sie laufen über das Bootsfeld (ADR 0028), ausgearbeitet werden nur die nahen.
- Alles ist erfunden (Modell).

## Alternativen

- Kanäle an der Breite selbst erkennen: legte Boote auch an Fähranleger und in Einfahrten, die frei bleiben müssen.
- Die anderen Boote laufen mit aus: echter, braucht aber Bahnen durch den Ort und hinter der Schleuse und eine Reihenfolge mit dem
  eigenen Boot. Zurückgestellt.

## Konsequenzen

- Ein neuer Hafen mit Kanal braucht eine Zeile `kanaele`; `scripts/test-belegung.ts` prüft Gasse, Kammer und Festmachen.
