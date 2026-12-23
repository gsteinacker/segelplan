# 0033 – Hafenkino: Schleusen mit beweglichem Bild statt beweglichem Wasser

- Status: angenommen
- Datum: 2026-12-23

## Kontext

Schleusen sind in den Niederlanden Alltag und brauchen, was der Hafen bisher nicht hatte: bewegliche Hindernisse, einen Wasserstand, der sich während
des Spiels ändert, Strömung in der Kammer und Leinen, die man bedienen muss.

## Entscheidung

- `src/hafen/schleuse.ts` (ohne DOM) führt Tore, Wasserstand, Lichter und Strömung. Der Wärter schleust **von selbst**, sobald ein Boot mit Vor-
  und Achterleine in der Kammer ruhig liegt; wartet eines draußen vor dem geschlossenen Tor, kommt die Schleuse ihm entgegen.
- Wie bei der Tide (ADR 0032) bleibt im Bild das Wasser stehen, und Mauern, Tore und Poller rücken. Jenseits des geschlossenen Tors sieht man das
  Wasser darum auf der Höhe der Kammer.
- Die Strömung folgt aus der Wassermenge (Anstieg mal Fläche durch Querschnitt), der Wirbel darüber ist geschätzt.
- Leinen zu Pollern an Land werden mit dem Höhenunterschied länger oder kürzer: Aufwärts muss man dichtholen, abwärts fieren.
- Die Schleusung dauert anderthalb Minuten statt fünf bis zehn (Modell).
- Geübt wird in einer erfundenen **Übungsschleuse** mit eigener Lektion; echte Schleusen bekommen ihre Maße aus OpenStreetMap.

## Alternativen

- Wasserfläche je Bereich auf eigener Höhe: betrifft Wellen, Spiegelung, Tiefenfärbung und Kamera.
- Schleusen auf Knopfdruck: einfacher zu bauen, aber das Warten auf Grün und das Festmachen vorher gehören zum Üben.

## Konsequenzen

- `obstacles()` liefert neben dem Gegenverkehr auch die Tore; neue bewegliche Hindernisse gehen denselben Weg.
- Andere Boote in der Kammer, Schleusengeld und Funk fehlen.
