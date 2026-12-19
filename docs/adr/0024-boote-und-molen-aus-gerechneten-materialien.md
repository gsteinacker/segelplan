# 0024 – Hafenkino: Boote und Molen aus gerechneten Materialien

- Status: angenommen
- Datum: 2026-12-19

## Kontext

Das Hafenkino soll echter aussehen (Plan: `docs/plaene/fotorealismus.md`), der Segelplan bleibt, wie er ist. Beide
nutzten denselben Rumpf aus `src/view/hull.ts`. Es stand zur Wahl, Holz und Stein als Bilddateien auszuliefern.

## Entscheidung

- Das Hafenkino zeichnet seine Boote mit `src/view/schoenesBoot.ts`. Die Rumpfform kommt weiter aus `stations()` in
  `hull.ts`, denn mit ihr rechnet die Hydrodynamik. Der Segelplan benutzt unverändert `buildHull`.
- Holz (`src/view/holz.ts`) und Stein (`src/view/steinmole.ts`) werden gerechnet, nicht geladen.
- Ebenso Kaimauern, Pflaster, Fassaden und Dächer (`src/view/mauerwerk.ts`). Fenster und Türen sind erfunden; aus den Daten
  kommen nur Umriss und Höhe.
- Häfen mit `molen: 'holz'` in `src/hafen/plans/index.ts` (nach Fotos: Sønderborg, Birkholm) bekommen statt der
  Steinschüttung ein Holzbollwerk (`src/view/holzmole.ts`): Pfahlwand mit Gurtholz, schmal mit Bohlendeck, breit mit
  Findlingen dazwischen. Scheuerleisten sind an allen Booten aus Teak.
- Aussehen steht als `hull.optik` in den Bootsdaten und hat keinen Einfluss auf die Physik.
- Molen sind geschüttete Blöcke mit gelben Flechten. Die Böschung steigt vom Umriss nach innen an, der Umriss bleibt das
  Hindernis. Molen mit Pollern, an denen man anlegt, bleiben Mauern.
- Das Boot wiegt sich unter 1°, nur in der Darstellung; bei „Bewegung reduzieren“ gar nicht.
  Dasselbe gilt für Nachbarboote, Bojen, Tonnen und den Schaum an den Molen (`src/view/brandung.ts`).
- Das Folkeboot hat einen geneigten Spiegel mit angehängtem Ruder (bisher falsch als Spitzgatter geführt). Das ändert auch
  die Heckbreite in `maneuver.ts` und damit Klampen und Kollision dieses Boots.

## Alternativen

- Bilddateien (CC0): nachladen, Lizenzen pflegen, größeres Repo.
- Fertige Bootsmodelle (glTF): passen nicht zur Hydrodynamik.

## Konsequenzen

- Rumpfänderungen an zwei Stellen ansehen: `hull.ts` (Segelplan) und `schoenesBoot.ts` (Hafenkino).
- Aufbauten und Beschläge sind Faustregeln aus den Hauptmaßen, kein Nachbau nach Plan.
- Die Steine werden je 36-m-Abschnitt als `InstancedMesh` gezeichnet und ab 70 m gröber; neue große Häfen auf Bildrate prüfen.
