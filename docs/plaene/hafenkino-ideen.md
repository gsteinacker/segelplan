# Hafenkino: offene Ideen

Stand: 2026-12-23. Ideen ohne Termin, sortiert nach Nutzen fürs Lernen. Wird eine angegangen, bekommt sie einen eigenen Plan
und verschwindet hier. Umgesetzt: [Seegang](hafenkino-seegang.md), [Nacht](hafenkino-nacht.md), Crew-Figuren (`src/view/figur.ts`), Sichtkegel gegen
verdeckende Häuser und Bäume (`src/view/sichtkegel.ts`), Leinen auf Slip, Anlegebier-Knopf, Sunbeam 40, Drehzahl statt Prozent (`src/model/drehzahl.ts`), Manöver-Rückblick (`src/hafen/rueckblick.ts`; denkbar bleibt die Spur der Vorführung daneben).

| Idee | Nutzen | Aufwand | Anmerkung |
|---|---|---|---|
| Werftrechnung und Zuschauer | mittel | klein | Prototyp hinter `?zuschauer`, noch nicht entschieden |
| Schleusen, zuerst Lemmer | hoch | groß | Wunsch aus dem segeln-forum; kennt der Fragende aus keinem anderen Simulator |
| Belegung des Hafens: viel Platz, voll, knallvoll | hoch | umgesetzt (ADR 0035) | mit Päckchen, quer vor den Dalben und Traube am Stegkopf |
| Sønderborg: Strom im Sund, Signale am amtlichen Broreglement prüfen | gering | klein | Stadthafen mit Klappbrücke und Promenade ist umgesetzt |
| Promenade auch in anderen Häfen (Pula, Rovinj) | Stimmung | klein | Baustein `src/view/promenade.ts` vorhanden |
| „Knallvoll“ auch in Kanälen und Schleusen | hoch | mittel | Wunsch vom 2026-12-26, siehe „Belegung des Hafens“ |
| Mehr Boote vor den Klappbrücken | mittel | offen | heute höchstens zwei je Brücke (`src/hafen/brueckenstau.ts`), Anzahl später festlegen |
| Weitere Häfen: Binnenhäfen Seebruck am Chiemsee, Bodensee | mittel | mittel je Hafen | Wünsche von Nutzern; Zeeland, IJsselmeer, Deutsche Bucht, Kvarner und Smålandsfahrwasser sind umgesetzt. Gemessene Häuser (3DBAG) haben jetzt alle niederländischen Häfen |
| Leistung auf älteren Smartphones | hoch | klein | erst messen; dringend, sobald jemand Ruckeln meldet |
| Mann über Bord bei Welle | mittel | klein | braucht das Wellenfeld aus dem Seegang-Plan |
| Aufstoppen und Boje bei Welle | mittel | klein | ebenso |
| Schoner: zweites Vorsegel, richtige Segelnamen | mittel | mittel | Wunsch vom 2026-12-26, siehe unten |
| Kühe auf der Sandzunge der Dyvig | Stimmung | klein | Wunsch vom 2026-12-26, siehe unten |
| Kamera nicht unter Deck | mittel | klein | |
| Dämmerung als dritte Tageszeit | offen | offen | offene Frage aus dem Nacht-Plan |
| Kleinteile im Hafen, Segeltuch und Metall | gering | mittel | Fotorealismus, Schritte 5 und 6 |

## Kleine offene Punkte

- **Startleiste neu ordnen** (Entwurf vom 2026-12-24, zurückgestellt): oben nur Was, Hafen, Boot und Wind, darunter eine Zeile Klartext mit „Anpassen“ für Antrieb,
  Propeller, Tageszeit, Seegang, Tide und Belegung; Windrose und Regler öffnen sich in einem Feld. Rund 126 px statt 288 px hoch. Entwurf und Bilder liegen nur
  lokal in `.cache/entwuerfe/startleiste/` (Patch gegen `a1a00f3`). Offen: abgekürzter Hafenname im iPhone-Querformat, Browser-Tests, ob die letzte Wahl gemerkt wird.
- **iPhone:** Startleiste, Hafenplan und Ladeanzeige sind nur im verkleinerten Browserfenster geprüft, nicht auf einem echten Gerät.
- **Radeffekt der *Auguste*:** Bisher ein Schätzwert. Nach Erfahrung einstellen: Wie weit wandert das Heck beim Rückwärtsgang?
- **Vindö 50 Ketsch:** Die Vorführungen „Kräftedreieck“ und „Muringleine“ schafften es zuletzt nicht; nach der Änderung am
  Ruder bei wenig Fahrt (ADR 0003) nicht neu geprüft. Die Ketsch gehört nicht zu den Testbooten der Lektionen.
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

## Schoner: zweites Vorsegel und richtige Namen

Wunsch vom 2026-12-26: Der Schoner soll eine zweite Fock bekommen, und die Steuerung soll alle Segel nennen. Noch nicht umgesetzt.

**So heißen die Segel** eines Zweimastschoners, von vorn nach achtern (Wikipedia: [Schoner](https://de.wikipedia.org/wiki/Schoner), [Vorsegel](https://de.wikipedia.org/wiki/Vorsegel)):

| Segel | Wo | Im Modell heute |
|---|---|---|
| Flieger oder Jager, Außenklüver | ganz vorn am Klüverbaum, nur auf größeren Schonern | fehlt, für 40 ft nicht nötig |
| **Klüver** | Stag vom Klüverbaum zum Fockmast | `jib`, heißt aber „Fock“ |
| **Fock** (Stagfock, Vorstagsegel) | Stag vom Vorsteven zum Fockmast, innen | fehlt: das gewünschte zweite Vorsegel (`jib2`) |
| **Schonersegel** | hinter dem Fockmast, dem vorderen und kürzeren Mast | `foresail`, im Hafenkino ohne eigene Zeile |
| Fischermann (Fischermannstagsegel) | oben zwischen den Masten, bei leichtem Wind | fehlt, nur Zugabe; muss bei jeder Wende herunter |
| **Großsegel** | hinter dem Großmast, dem achteren Mast | `main` |

Die „zweite Fock“ ist also die Fock, und das heutige Vorsegel wird zum Klüver. Das englische „foresail“ ist das Schonersegel, nicht die Fock.

**Anzupassen:**

1. **Rigg** (`src/model/rig.ts`, `boats.ts`): Schoner bekommt `jib2` am Innenstag. Der Zweig `kutterstag` passt nicht unverändert: Sein Kopf liegt auf `I * 0.76` (9,5 m), der
   Klüver des Schoners endet am Fockmast aber schon auf rund 8,6 m (`fractional` 0,8). Klüver und Fock parallel führen, Bezeichnungen „Klüver“ und „Fock“, Starttrimm für `jib2`.
2. **Steuerung im Hafenkino** (`src/hafen/main.ts`, `steuerstand.ts`): `SheetGroup` kennt nur Vorsegel, Groß und Besan; das Schonersegel wird mit dem Vorsegel gesetzt und geschotet.
   Eigene Gruppe mit Zeile „Schonersegel“. Die Tasten U, I und O des Besans sind beim Schoner frei. Klüver und Fock können an einer Zeile „Vorsegel“ bleiben
   oder getrennt werden (zu entscheiden; getrennt braucht zwei weitere Tasten). Segelbild mit zwei Masten zeichnen.
3. **Setzen und Bergen:** Das Schonersegel fährt am Mast und kommt wie Groß und Besan nur im Wind herunter, heute rollt es mit dem Vorsegel weg. Der Schoner hat Stagreiter
   (`handling: 'stagreiter'`), der Kommentar „Das Vorsegel ist eine Rollfock“ stimmt für ihn nicht.
4. **Texte:** „Fock back“, Meldungen und Lektionen je Boot benennen; back gehalten werden die Vorsegel.
5. **Physik** (`sailForces.ts`, `vpp.ts`, `maneuver.ts`): mehr Segelfläche vorn verschiebt den Druckpunkt; Luvgierigkeit, Trimm, Wende und Beidrehen neu prüfen. Die Besan-Hebel im
   Manövermodell auf das Schonersegel übertragen.
6. **Segelplan:** Bezeichnungen in `src/ui/cockpit.ts` und `src/ui/aufgaben.ts` angleichen („Zweite Fock“, „Vorsegel“).
7. **Offen:** Gaffeln sind als Hochsegel vereinfacht. Echte Gaffelsegel wären ein eigener Schritt.

## Kühe auf der Sandzunge der Dyvig

Beobachtung vom 2026-12-26: Im Gras auf der Sandzunge an der Einfahrt liegt oft eine Gruppe Kühe. Eine steht, zwei liegen und käuen wieder.

- **Ort:** Grasfläche der Landzunge an der betonnten Durchfahrt, vom Start aus voraus. Es ist die Spitze an Backbord beim Einlaufen, bei den roten Tonnen (bestätigt; im Plan etwa x −450, y −440).
- **Szene:** drei Kühe, eine steht, zwei liegen im Gras und schauen zum Wasser. Wiederkäuen als langsame Kieferbewegung, dazu ab und zu Schwanz und Ohren; eine hebt den Kopf, wenn das Boot
  vorbeifährt. Bei „Bewegung reduzieren“ stehen sie still. Fell schwarzbunt (bestätigt).
- **Bau:** eigene Datei in `src/view/`, Ort und Haltung in `plans/index.ts`, damit auch andere Weiden Kühe bekommen können. Nur Bild, kein Hindernis. Boden aus der Geländehöhe, sonst versinken sie.
- **Leistung:** wenige hundert Dreiecke je Kuh, ein gemeinsames Material; bewegt nur bis etwa 150 m Abstand, Schatten nur nah.
- **Prüfen:** Bild von der Rinne aus, kein Schilf davor, Tiere stehen auf Gras.

## Belegung des Hafens

Idee (2026-12-23): Man wählt, wie voll der Hafen ist.

- **Leer:** so wie heute.
- **Voll:** gut gefüllt, aber es gibt noch freie Plätze jeder Art, Boxen wie Längsseitsplätze.
- **Knallvoll:** Es bleiben nur noch kreative Anlegemöglichkeiten. Boote liegen sogar schon quer vor den Dalben und in Trauben um den
  Stegkopf herum. Man kommt gerade noch durch den Hafen.

Aus den kreativen Varianten könnten danach ein paar Übungen werden, etwa quer vor den Dalben festmachen oder sich an die Traube am
Stegkopf legen. Das Päckchen am Kai gibt es im Übungshafen schon als Aufgabe („Ins Päckchen“, `src/hafen/harbor.ts`).

**Noch offen: „Knallvoll“ in Kanälen und Schleusen** (Wunsch vom 2026-12-26, nur notiert)

- Ist „knallvoll“ gewählt, liegen zum Beispiel in Lemmer die Kanäle voller Boote, an beiden Ufern und wo Platz ist auch im Päckchen. Eine Fahrgasse bleibt frei.
- In der Schleuse ist nur noch ein Platz offen. Welcher das ist, wechselt von Mal zu Mal: Backbord oder Steuerbord, vorn oder hinten, an der Wand oder längsseits an einem Boot.
- Gilt für alle Häfen mit Kanal, Schleuse oder Klappbrücke; passt zu „Mehr Boote vor den Klappbrücken“.
- Zu klären: Der freie Platz muss für das gewählte Boot reichen (Lemstersluis: Kammer 66 m, Tore 7,9 m breit). Laufen die Boote mit aus der Schleuse aus, und in welcher
  Reihenfolge? Was kosten so viele Boote an Bildrate?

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
