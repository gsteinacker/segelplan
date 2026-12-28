# 0027 – Wellen im Fahrmodell des Hafenkinos

- Status: angenommen
- Datum: 2026-12-20

## Kontext

Das Fahrmodell (ADR 0003) kannte nur glattes Wasser, Wellen gab es allein im Bild. Für die Lektionen „Schwell im Hafen“ und
„Einfahrt bei Seegang“ müssen Wellen Boot und Leinen bewegen. Ein Versuch
(`scripts/seegang-versuch.ts`) zeigte, dass ein einfaches Modell den Unterschied zwischen kurzen und langen Leinen am Kai
wiedergibt, aber nur, wenn sich das Boot auch hebt.

## Entscheidung

- `src/physics/seegang.ts` beschreibt Wellen als lineare Wellen in tiefem Wasser. Schiffe ziehen einen Kelvin-Keil; gerechnet
  werden nur seine Randwellen. Eine Kaimauer wirft sie als gespiegeltes Schiff zurück.
- Das Fahrmodell bleibt eben. Wellen wirken als Strömung und Beschleunigung des Wassers, gemittelt über den Rumpf. Heben und
  Neigen folgen der Wasserfläche ohne eigenes Nachschwingen und wirken nur über die Leinen zurück.
- Wellen sind eine Option (`Environment.wellen`). Ohne sie rechnet das Modell wie vorher.
- **Bild und Modell benutzen dieselben Wellen:** Der Shader (`src/view/water.ts`) rechnet dieselbe Formel mit denselben
  Festwerten. Der kleine Windseegang im Hafen bleibt reine Darstellung.
- Mit „Bewegung reduzieren“ bleibt das Bild ruhig, das Modell rechnet die Wellen trotzdem.

## Alternativen

- **Wellen nur im Bild:** lehrt nichts, die Leinen blieben unberührt.
- **Sechs Freiheitsgrade mit Nachschwingen:** bräuchte Werte je Boot, die wir nicht haben, und müsste alle Manöver neu abstimmen.
- **Gerstner-Wellen des Windseegangs auch im Modell:** sie sind für das Bild gewählt und im Hafen zu klein, um zu wirken.

## Konsequenzen

- Alles ist Faustregel und in der App als „Modell“ zu kennzeichnen. Mit Messungen ist nichts verglichen.
- Die Formel steht zweimal da (TypeScript und GLSL). Änderungen gehören in beide.
- Schwimmstege heben sich nicht mit; Lektionen mit Schwell gehören darum an den Kai.
- Wellen laufen in tiefem Wasser geradeaus. Flaches Wasser (höher, steiler, brechend) und Rückwurf an Steinmolen fehlen.
- Seegang vor dem Übungshafen besteht aus vier Wellen um 22 m Länge statt eines Spektrums; über
  1,2 m Höhe werden sie länger, damit sie nicht steiler werden (bis 2 m, Annahme). Hinter der Mole nimmt er nach einer
  Faustregel ab (`molenSchutz`), keine Beugungsrechnung. Das Ruder spürt das Wasser am Heck, nicht das Mittel am Rumpf.
- Die Lektion „Schwell im Hafen“ ist seit 2026-12-22 entfernt. Schiffswellen und ihre Tests bleiben, auch für den Verkehr im freien Fahren.

## Messwerte aus den Versuchen (2026-12-20, im Modell, nicht in Wirklichkeit)

- `scripts/seegang-versuch.ts`, HR 352 am Kai, Schiff mit 10 kn und 0,4 m Welle: Spitzenlast 7,9 kN an kurzen, 2,6 kN an langen Leinen mit Springs; am offenen Steg 4,1 gegen 3,2 kN.
  Höchstens 21 kN bei 32 kN Bruchlast: Leinen reißen nicht. Zu lose Leinen (1 m) tragen fast nichts, das Boot treibt bis 2 m ab.
- `scripts/einfahrt-versuch.ts`, HR 352, See 0,9 m schräg von achtern, 5 kn: Drehrate draußen 3,1 °/s, innen 0,4 °/s; bei 3 kn draußen 4,5 °/s. In der Beckenmitte bleibt gut ein Drittel der Wellenhöhe.
- Querschlagen in hoher See bildet das Modell nicht ab.
