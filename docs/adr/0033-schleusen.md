# 0033 – Hafenkino: Schleusen und Klappbrücken

- Status: angenommen; teilweise abgelöst durch [0049](0049-schleuse-mit-zwei-wasserstaenden.md): Die Übungsschleuse liegt in Fördeby statt in einem eigenen Kasten. Strom beim Schleusen seit 2026-12-30 kräftiger (Schützstrahl, Ausstrom; `Schleuse.strom`), Rot über Grün erst kurz vor dem Öffnen
- Datum: 2026-12-23

## Kontext

Schleusen sind in den Niederlanden Alltag und brauchen, was der Hafen bisher nicht hatte: bewegliche Hindernisse, einen Wasserstand, der sich während
des Spiels ändert, Strömung in der Kammer und Leinen, die man bedienen muss.

## Entscheidung

- `src/hafen/schleuse.ts` (ohne DOM) führt Tore, Wasserstand, Lichter und Strömung. Der Wärter schleust **von selbst**, sobald ein Boot mit Vor-
  oder Achterleine in der Kammer ruhig liegt (mit einer Leine kann man sich eindampfen). Er ist nicht geduldig: nach 30 s mahnt er, nach 45 s
  schließt er auch ohne feste Leine (Modell); wartet eines draußen vor dem geschlossenen Tor, kommt die Schleuse ihm entgegen.
- Wie bei der Tide (ADR 0032) bleibt im Bild das Wasser stehen, und Mauern, Tore und Poller rücken. Jenseits des geschlossenen Tors sieht man das
  Wasser darum auf der Höhe der Kammer.
- Die Strömung folgt aus der Wassermenge (Anstieg mal Fläche durch Querschnitt), der Wirbel darüber ist geschätzt.
- Leinen zu Pollern an Land werden mit dem Höhenunterschied länger oder kürzer: Aufwärts muss man dichtholen, abwärts fieren.
- Abwärts hängt sich auf, wer nicht fiert: Das Boot krängt (Bild, Faustregel aus Gewicht mal 1 m), und bei Überlast reißt die Leine. Weil das bei
  einem Meter Hub kaum passiert, hat die Übungsschleuse 2,5 m. Wählbar ist sie nur abwärts; aufwärts mit einem Meter fährt die Lektion.
- Die Schleusung dauert anderthalb Minuten statt fünf bis zehn (Modell).
- Geübt wird in einer erfundenen **Übungsschleuse** mit eigener Lektion; echte Schleusen bekommen ihre Maße aus OpenStreetMap.
- Erste echte Schleuse ist die **Lemstersluis** im Ort Lemmer samt Zijlroede (nicht die große Prinses Margrietsluis). Den Höhenunterschied von
  0,3 m haben wir gerundet; im Winter und bei Sturm ist er anders.
- **Stavoren** (Johan Frisosluis, 2026-12-28): Eine Klappbrücke liegt über der Kammer (`haupt` im Brückenplan). Sie geht mit dem Untertor auf, bleibt sonst unten, und das Tor
  wird erst grün, wenn sie offen ist (`gesperrt`). Nutzbar ist die Nordkammer; die gebogene Südkammer mit einzelnen Toren steht geschlossen im Bild.
- **Klappbrücken** (`src/hafen/klappbruecke.ts`) öffnen von selbst für ein langsames Boot davor, oft erst nach bis zu 45 s, und schließen dahinter.
  Manchmal warten schon ein oder zwei Boote (`src/hafen/brueckenstau.ts`, ausgelost): Sie fahren zuerst durch und machen auf erfundenen Plätzen fest. Höhe und Breite stammen
  aus OpenStreetMap, das Aussehen (Portal mit Waagebalken) ist für die niederländischen gleich und erfunden.
  In Sønderborg steht eine große Brücke mit zwei Klappen (`src/view/zweiklappenbruecke.ts`): Sie öffnet immer wenige Sekunden nach Ankunft und zeigt dänische Signale. Zu ist die Brücke immer ein Hindernis, auch für
  Boote ohne Mast.

## Alternativen

- Wasserfläche je Bereich auf eigener Höhe: betrifft Wellen, Spiegelung, Tiefenfärbung und Kamera.
- Schleusen auf Knopfdruck: einfacher zu bauen, aber das Warten auf Grün und das Festmachen vorher gehören zum Üben.

## Konsequenzen

- `obstacles()` liefert neben dem Gegenverkehr auch die Tore; neue bewegliche Hindernisse gehen denselben Weg.
- Lemmer steht zweimal in der Auswahl, als Hafen und als Ort hinter der Schleuse (`lemmer-ort`), weil der Weg von See zur Schleuse weit ist.
- Andere Boote in der Kammer, Schleusengeld und Funk fehlen.
