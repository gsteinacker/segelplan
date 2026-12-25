# Hafenkino: offene Ideen

Stand: 2026-12-23. Ideen ohne Termin, sortiert nach Nutzen fürs Lernen. Wird eine angegangen, bekommt sie einen eigenen Plan
und verschwindet hier. Umgesetzt: [Seegang](hafenkino-seegang.md), [Nacht](hafenkino-nacht.md), Crew-Figuren (`src/view/figur.ts`), Sichtkegel gegen
verdeckende Häuser und Bäume (`src/view/sichtkegel.ts`), Leinen auf Slip, Anlegebier-Knopf, Sunbeam 40, Drehzahl statt Prozent (`src/model/drehzahl.ts`), Manöver-Rückblick (`src/hafen/rueckblick.ts`; denkbar bleibt die Spur der Vorführung daneben).

| Idee | Nutzen | Aufwand | Anmerkung |
|---|---|---|---|
| Werftrechnung und Zuschauer | mittel | klein | Prototyp hinter `?zuschauer`, noch nicht entschieden |
| Schleusen, zuerst Lemmer | hoch | groß | Wunsch aus dem segeln-forum; kennt der Fragende aus keinem anderen Simulator |
| Belegung des Hafens: viel Platz, voll, knallvoll | hoch | umgesetzt (ADR 0035) | mit Päckchen, quer vor den Dalben und Traube am Stegkopf |
| Mehr Boote vor den Klappbrücken | mittel | offen | heute höchstens zwei je Brücke (`src/hafen/brueckenstau.ts`), Anzahl später festlegen |
| Weitere Häfen: Binnenhäfen Seebruck am Chiemsee, Bodensee | mittel | mittel je Hafen | Wünsche von Nutzern; Zeeland, IJsselmeer, Deutsche Bucht, Kvarner und Smålandsfahrwasser sind umgesetzt. Offen: gemessene Häuser (3DBAG) für Zeeland, Hoorn, Hindeloopen und Middelburg |
| Leistung auf älteren Smartphones | hoch | klein | erst messen; dringend, sobald jemand Ruckeln meldet |
| Mann über Bord bei Welle | mittel | klein | braucht das Wellenfeld aus dem Seegang-Plan |
| Aufstoppen und Boje bei Welle | mittel | klein | ebenso |
| Kamera nicht unter Deck | mittel | klein | |
| Dämmerung als dritte Tageszeit | offen | offen | offene Frage aus dem Nacht-Plan |
| Kleinteile im Hafen, Segeltuch und Metall | gering | mittel | Fotorealismus, Schritte 5 und 6 |

## Kleine offene Punkte

- **Startleiste neu ordnen** (Entwurf vom 2026-12-24, zurückgestellt): oben nur Was, Hafen, Boot und Wind, darunter eine Zeile Klartext mit „Anpassen“ für Antrieb,
  Propeller, Tageszeit, Seegang, Tide und Belegung; Windrose und Regler öffnen sich in einem Feld. Rund 126 px statt 288 px hoch. Entwurf und Bilder liegen nur
  lokal in `.cache/entwuerfe/startleiste/` (Patch gegen `a1a00f3`). Offen: abgekürzter Hafenname im iPhone-Querformat, Browser-Tests, ob die letzte Wahl gemerkt wird.
- **iPhone:** Startleiste, Hafenplan und Ladeanzeige sind nur im verkleinerten Browserfenster geprüft, nicht auf einem echten Gerät.
- **Radeffekt der *Auguste*:** Bisher ein Schätzwert. Nach Erfahrung einstellen: Wie weit wandert das Heck beim Rückwärtsgang?
- **Bug, Vindö 50 Ketsch:** Die Vorführung „An die Mooringboje“ (`boje`) bleibt bei Schritt 1 von 3 hängen (2026-12-25): nach 300 s nicht geschafft,
  3 Berührungen, am Ende fährt das Boot mit 1,9 kn weiter. Die HR 352 schafft sie in 173 s. Ursache nicht untersucht. Nachstellen:
  `npx tsx scripts/hafen-lektionen.ts boje vindo50ketch --trace`. `npm test` merkt es nicht, weil die Ketsch nicht zu den Testbooten der Lektionen
  gehört; nach der Reparatur dort aufnehmen. „Kräftedreieck“ und „Muringleine“ schafft sie wieder.
- **Sunbeam 40:** Rigg aus Segelflächen und Durchfahrtshöhe abgeleitet; Sprayhood, Bimini und Heckbügel kann das Modell
  noch nicht zeigen, der Wasserpass ist schmaler als auf dem Foto.
- **Kiel unter Motor und unter Segeln** in einem Modell zusammenführen (`OFFEN` in `src/physics/maneuver.ts`). Verändert alle
  Boote und Vorführungen, darum erst, wenn etwas auffällt.

## Werftrechnung und Zuschauer

Die Bewertung der Manöver ist umgesetzt (ADR 0031). Offen ist, was aus dem Prototyp wird.

**Prototyp (2026-12-23), nur mit `?zuschauer` in der Adresse:**

- **Werftrechnung** (`src/hafen/werft.ts`): Was kostet es, die Blötschen auszubessern, in Arbeitsstunden und Euro? Bis 0,6 kn reicht der
  Fender, darüber wächst die Arbeit mit der Stoßenergie. Geschätzte Werte, als „Modell“ gekennzeichnet.
- **Zuschauer** (`src/hafen/zuschauer.ts`, `src/view/zuschauerView.ts`): Hinnerk und Fiete, zwei alte Herren auf der Bank am Liegeplatz. Sie lachen,
  wenn es rummst oder die Leine nicht hinkommt, und klatschen, wenn alles sauber ist. Eigene, erfundene Figuren.

Idee (2026-12-23): Wenn die beiden etwas sagen, erscheinen sie groß eingeblendet, sitzend auf der Bank oder in einem Cockpit, mit Pfeife und
Bier in der Hand. So sieht man sie auch, wenn die Bank weit weg oder verdeckt ist. Die Bierflasche hat die Figur schon
(`src/view/figur.ts`), die Pfeife fehlt.

Offen: in den Boxen am Steg sitzen sie weit weg (Bank nur an Land); weitere Sprüche, auch je Land; Schalter zum Abstellen; nachts;
Werftrechnung in der Nachbesprechung der Lektionen; Test in `scripts/test-hafen.ts`.

## Schleusen

Wunsch aus dem segeln-forum (2026-12-23), als erste Lemmer mit den alten Herren auf der Bank an der Schleuse. Üben ließe sich: warten vor
der Einfahrt, auf Lichtsignale achten, langsam einlaufen, Leinen um Poller oder Stangen legen und beim Heben oder Senken fieren und
dichtholen, Schraubenwasser des Vordermanns, ausfahren. Neu dafür: ein Wasserstand, der sich in der Kammer ändert (heute fest je
Hafen), Tore als bewegliche Hindernisse, Strömung beim Füllen, Leinen mit wechselnder Höhe. Schritte: erst eine erfundene Kammer im
Übungshafen, dann Lemmer.

## Belegung des Hafens

Idee (2026-12-23): Man wählt, wie voll der Hafen ist.

- **Leer:** so wie heute.
- **Voll:** gut gefüllt, aber es gibt noch freie Plätze jeder Art, Boxen wie Längsseitsplätze.
- **Knallvoll:** Es bleiben nur noch kreative Anlegemöglichkeiten. Boote liegen sogar schon quer vor den Dalben und in Trauben um den
  Stegkopf herum. Man kommt gerade noch durch den Hafen.

Aus den kreativen Varianten könnten danach ein paar Übungen werden, etwa quer vor den Dalben festmachen oder sich an die Traube am
Stegkopf legen. Das Päckchen am Kai gibt es im Übungshafen schon als Aufgabe („Ins Päckchen“, `src/hafen/harbor.ts`).

## Weitere Häfen

Wunsch aus dem segeln-forum (2026-12-23): Cadzand (Zeeland, Revier des Fragenden), Häfen am IJsselmeer, dazu Cuxhaven, Helgoland und
Borkum. Die letzten Meter ähneln sich überall, aber als gedankliche Einstimmung auf einen neuen Hafen ist es gut. Vor jedem Hafen
Datenlage und Lizenzen prüfen (`docs/data.md`); an der Nordsee stellt sich die Frage nach Wasserstand und Strom.

**Binnenhäfen** (2026-12-23): Ein Nutzer wünscht sich den Hafen in Seebruck am Chiemsee. Auch der Bodensee könnte interessant sein,
dort ist noch kein Hafen ausgesucht.

## Leistung auf älteren Smartphones

Bildrate auf einem älteren Gerät messen (Richtwert 30 Bilder je Sekunde) und bei Bedarf früher auf „einfach“ schalten. Vor
Seegang und Nacht einmal messen, damit man weiß, wie viel Luft ist.

## Mann über Bord bei Welle

Die Person verschwindet immer wieder im Wellental. Jemand von der Crew muss den Ausguck halten und zeigen.

## Aufstoppen und Boje bei Welle

Das Boot verliert gegen die See schneller Fahrt, die Boje tanzt, der Bug steigt.

## Kamera nicht unter Deck

Beim Heranzoomen darf die Kamera nicht in den Rumpf geraten (heute begrenzt nur `minDistance`). Lösung: je Bild die Kameralage
bootsfest umrechnen und aus einer Hülle um Rumpf und Aufbau nach außen schieben, auch bei Nachbarbooten, Kai und Molen.

## Umgebung und Materialien

Beschrieben im [Fotorealismus-Plan](fotorealismus.md), Schritte 5 und 6. Echte Bäume, Flächen und Satteldächer sind umgesetzt;
offen sind Kleinteile (Laternen, Bänke, Leitern), Bäume als Windschutz sowie Segeltuch und Metall.

## Geprüft und verworfen

- **Scheinbarer Wind als eigene Lektion oder zweiter Pfeil in der Windanzeige** (2026-12-20): Bei Hafenmanövern liegen beide
  Winde nah beieinander, die Crew trimmt selbst, und der Segelplan zeigt beide schon. Stattdessen ist der Pfeil im Segelbild
  beschriftet.
- **Eigene Leinenansicht** (2026-12-11): siehe ADR 0019.
