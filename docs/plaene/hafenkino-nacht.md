# Plan: Hafenkino bei Nacht

Reihenfolge aller offenen Themen: [reihenfolge.md](reihenfolge.md)

- Stand: 2026-12-20
- Geltungsbereich: Hafenkino (`src/hafen`), `src/view`, `scripts/import-harbors.ts`
- Status: Stufen 0 bis 4 umgesetzt
- Bezug: ADR 0004 (Geodaten), ADR 0017 (Lichterführung im Kartentisch), ADR 0025 (Darstellungsstufen)

## Ziel

Nachts einlaufen und anlegen. Geübt wird, was nachts anders ist:

- **Molenfeuer finden:** rot an Backbord, grün an Steuerbord beim Einlaufen, vor den Lichtern der Stadt.
- **Entfernungen schätzen:** Ein Licht verrät nicht, wie weit es weg ist. Man kommt schneller an, als man denkt.
- **Unbeleuchtetes sehen:** Dalben, Stegköpfe und Leinen erst im Schein der Handlampe.
- **Langsam fahren**, weil man nur so weit schauen kann, wie die Lampe reicht.

## Ausgangslage

- Der Himmel hat feste Tagfarben (`src/view/sky.ts`), auch das Wasser spiegelt sie. Sonne und Himmelslicht stehen fest in
  `src/view/scene.ts`. Der Sonnenstand als Parameter ist im [Fotorealismus-Plan](fotorealismus.md) noch offen.
- Die Hafenpläne kennen Tonnen und Baken mit Farbe, aber **keine Feuer**: `scripts/import-harbors.ts` übernimmt die
  Lichtangaben aus OpenStreetMap nicht. Wie vollständig sie dort sind, ist noch nicht geprüft.
- Der Kartentisch spielt Kennungen schon ab (`lightSequence` in `src/karte/kennung.ts`). Seiten dürfen sich nicht
  gegenseitig importieren, der gemeinsame Teil muss also nach `src/model`.

## Umsetzung

| Stufe | Inhalt | Fertig, wenn |
|---|---|---|
| 0 ✓ | **Nachtbild:** Himmel, Wasser, Licht und Nebel mit Tag und Nacht als Parameter, vom Übungshafen aus | der Tag genau aussieht wie bisher und man nachts Wasser, Kai und Boot gerade noch unterscheidet |
| 1 ✓ | **Lichter:** Molenfeuer mit Kennung im Übungshafen, Laternen am Kai, einige Fenster, eigene Laternen; Spiegelung im Wasser | Rot und Grün aus 150 m sicher zu erkennen sind, auch in „einfach“ und auf dem Smartphone |
| 2 ✓ | **Handlampe:** zeigt dorthin, wo man hinschaut oder tippt | Dalben und Klampen im Lichtkegel auftauchen |
| 3 ✓ | Lektion **„Einlaufen bei Nacht“** mit Vorführung | siehe unten |
| 4 ✓ | **Echte Häfen:** Feuer aus OpenStreetMap ergänzen, Nacht in der Startleiste wählbar | die Feuer je Hafen mit einer zweiten Quelle verglichen sind |

**Lichter sparsam zeichnen:** Punkte mit Schein statt echter Lichtquellen, sonst wird es auf dem Smartphone zu langsam.
Echte Lichtquellen nur für Handlampe und wenige Laternen in der Nähe.

**Feuer nachtragen:** nur die Lichtangaben in die vorhandenen Pläne ergänzen. Ein voller Neuimport würde auch Stege und
Boxen ändern, auf die Lektionen und Tests abgestimmt sind. Herkunft in `docs/data.md`; der Hinweis auf OpenStreetMap bleibt
sichtbar. Fehlt ein Feuer in den Daten, wird keines erfunden; stattdessen „Feuer unvollständig, nicht zur Navigation“.

### Stand nach Stufe 0 und 1 (2026-12-20)

- **Wählbar** direkt in der Startleiste neben dem Seegang (seit Stufe 4 in allen Häfen). In Lektionen legt sie die Lektion fest.
- **Schalter statt Überblendung:** `NACHT` ist ein `#define` in Himmel und Wasser. Der Tag-Shader bleibt, wie er war; im
  Bildvergleich sind „Einfach“ und „Normal“ am Tag Punkt für Punkt gleich.
- **Sternklar ohne Mond,** heller als in Wirklichkeit, sonst wäre am Bildschirm nichts zu unterscheiden.
- **Molenfeuer:** Oc.R.4s und Oc(2)G.6s, erfunden. Verschiedene Kennungen, damit man sie auch ohne Farbe trennen kann. Die Türme
  erscheinen nur bei Nacht, damit das Tagbild bleibt.
- **Positionslaternen** nach KVR mit Sektoren; Topplicht nur unter Maschine. Nachbarboote sind unbeleuchtet.
- Code: `src/view/nachtlichter.ts`, Kennung jetzt in `src/model/kennung.ts` (auch für den Kartentisch).
- Auf einem echten Smartphone noch nicht angesehen.

### Handlampe (2026-12-20)

- Knopf „Handlampe“ oder Y. Mit der Maus folgt das Licht dem Zeiger, auf dem Smartphone bleibt es, wo man hintippt; vorher
  zeigt es voraus.
- Eine einzige gerichtete Lichtquelle vom Vorschiff, ohne Schatten: Das Licht geht durch Segel und Boote hindurch. Reichweite
  rund 50 m und Helligkeit sind Darstellung.
- Wasser hat einen eigenen Shader und bekommt den Lichtfleck dort.
- Blendung ist nicht nachgebildet; in der Lektion wird sie erklärt.

### Lektion „Einlaufen bei Nacht“ (umgesetzt 2026-12-20)

Angelegt wird längsseits am Kai; der unbeleuchtete Dalben im Westbecken ist die Suchaufgabe für die Lampe. Das Blenden ist eine
Frage, kein Modell. Nachts steht die Kamera „Von achtern“ flacher, damit Horizont und Feuer im Bild sind.

1. Molenfeuer zwischen den Lichtern an Land suchen: Welches ist welches? (Frage)
2. Zwischen Rot und Grün einlaufen, höchstens 3 kn.
3. Entfernung zum Kai schätzen, dann zeigen, wie weit es wirklich ist.
4. Mit der Handlampe Dalben und Platz suchen, anlegen. Nicht ins Gesicht der Crew leuchten, die Augen brauchen lange, bis
   sie sich wieder an die Dunkelheit gewöhnt haben.

### Echte Häfen (2026-12-20)

- Nacht ist in allen acht Häfen wählbar. Feuer aus OpenStreetMap mit Kennung und Sektoren, verglichen mit der Dansk Fyrliste 2022;
  Ergebnis und Abweichungen in [`docs/data.md`](../data.md).
- Im Bild steht „Feuer vielleicht unvollständig, Laternen erfunden“, in Birkholm „Hier ist kein Feuer verzeichnet“.
- Straßenlaternen an Häusern sind nur warm und weiß, damit niemand sie für ein Feuer hält. Tragweiten werden nicht gerechnet.

## Bedienung

Die Schrift bleibt gut lesbar, die Flächen werden dunkler. Kein Rotlicht wie im Kartentisch: Rot und Grün müssen im Bild
unterscheidbar bleiben. Zielbereich und Festpunkt-Ringe bleiben in der Übung sichtbar, in der Prüfung nicht.

## Tests

- Node: Kennung nach dem Umzug unverändert; Rot und Grün liegen auf der richtigen Seite (Einlaufen, IALA-Region A).
- Browser: Tag unverändert, Nacht startet in allen drei Darstellungsstufen, Lektion läuft in der Vorführung durch.
- Von Hand: Smartphone bei Tageslicht und im Dunkeln, Rot und Grün auch bei Farbfehlsichtigkeit (Kennung und Beschriftung
  beim Antippen helfen).

## Offene Fragen

- Dämmerung als dritte Stufe? Erst entscheiden, wenn das Nachtbild steht.
- ~~Braucht es einen ADR?~~ Nein; dass nachts Schatten und Umgebungsverdeckung aus sind, steht als Konsequenz in ADR 0025.
