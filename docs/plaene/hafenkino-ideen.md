# Hafenkino: offene Ideen

Reihenfolge aller offenen Themen: [reihenfolge.md](reihenfolge.md)

Stand: 2026-12-23. Ideen ohne Termin, sortiert nach Nutzen fürs Lernen. Wird eine angegangen, bekommt sie einen eigenen Plan
und verschwindet hier. Umgesetzt: Seegang ([ADR 0027](../adr/0027-wellen-im-fahrmodell.md)), Nacht, Crew-Figuren (`src/view/figur.ts`), Sichtkegel gegen
verdeckende Häuser und Bäume (`src/view/sichtkegel.ts`), Leinen auf Slip, Anlegebier-Knopf, Sunbeam 40, Drehzahl statt Prozent (`src/model/drehzahl.ts`), Manöver-Rückblick (`src/hafen/rueckblick.ts`; denkbar bleibt die Spur der Vorführung daneben).

| Idee | Nutzen | Aufwand | Anmerkung |
|---|---|---|---|
| Werftrechnung und Zuschauer | mittel | klein | Werftrechnung ausgebaut, Zuschauer für alle (beides 2026-12-30) |
| Schleusen, zuerst Lemmer | hoch | groß | Wunsch aus dem segeln-forum; kennt der Fragende aus keinem anderen Simulator |
| Belegung des Hafens: viel Platz, voll, knallvoll | hoch | umgesetzt (ADR 0035) | mit Päckchen, quer vor den Dalben und Traube am Stegkopf |
| Sønderborg: Strom im Sund, Signale am amtlichen Broreglement prüfen | gering | klein | Stadthafen mit Klappbrücke und Promenade ist umgesetzt |
| Promenade auch in anderen Häfen (Pula, Rovinj) | Stimmung | klein | Baustein `src/view/promenade.ts` vorhanden |
| „Knallvoll“ auch in Kanälen und Schleusen | hoch | umgesetzt (ADR 0038) | Boote laufen mit aus der Schleuse aus |
| Mehr Boote vor den Klappbrücken | mittel | offen | heute höchstens zwei je Brücke (`src/hafen/brueckenstau.ts`), Anzahl später festlegen |
| Weitere Häfen: Binnenhäfen Seebruck am Chiemsee, Bodensee | mittel | mittel je Hafen | Wünsche von Nutzern; Zeeland, IJsselmeer, Deutsche Bucht, Kvarner und Smålandsfahrwasser sind umgesetzt. Gemessene Häuser (3DBAG) haben jetzt alle niederländischen Häfen |
| Leistung auf älteren Smartphones | hoch | klein | erst messen; dringend, sobald jemand Ruckeln meldet |
| Mann über Bord bei Welle | mittel | klein | braucht das Wellenfeld aus dem Seegang-Plan |
| Aufstoppen und Boje bei Welle | mittel | klein | ebenso |
| Schoner: zweites Vorsegel, richtige Segelnamen | mittel | mittel | Wunsch vom 2026-12-26, siehe unten |
| Kamera nicht unter Deck | mittel | klein | |
| Dämmerung als dritte Tageszeit | fertig (2026-12-28) | „Abend“ | E15 in [reihenfolge.md](reihenfolge.md) |
| Kleinteile im Hafen, Segeltuch und Metall | gering | mittel | Fotorealismus, Schritte 5 und 6 |

## Kleine offene Punkte

- **Startleiste:** wird zusammen mit der Hafenauswahl ganz neu gedacht, siehe [Startdialog und Hafenauswahl](#startdialog-und-hafenauswahl-neu-denken).
- **iPhone:** Startleiste, Hafenplan und Ladeanzeige sind nur im verkleinerten Browserfenster geprüft, nicht auf einem echten Gerät.
- **Sunbeam 40:** Maße, Segel und Heck nach dem Werftzertifikat und Fotos; der Freibord ist aus der Bughöhe geschätzt, das
  Bugstrahlruder aus der Leistung (4 kW).
- **Kiel unter Motor und unter Segeln** in einem Modell zusammenführen (`OFFEN` in `src/physics/maneuver.ts`). Verändert alle
  Boote und Vorführungen, darum erst, wenn etwas auffällt.

## Werftrechnung und Zuschauer

Die Bewertung der Manöver ist umgesetzt (ADR 0031). Der Prototyp vom 2026-12-23 ist entschieden: **Hinnerk und Fiete sitzen seit 2026-12-30 für alle auf der Bank**
(ohne Schalter, nicht in Lektionen und Vorführungen), die Werftrechnung ist ausgebaut.

- **Werftrechnung**: **ausgebaut 2026-12-30.** Entscheidung des Eigners: „Die Werftrechnung bauen wir aus, das Feedback des Skippers reicht.“
  Statt Stunden und Euro denkt der Skipper nach einem Rums laut ans Winterlager (`kratzer` und `macke` in `src/hafen/fluchen.ts`):
  polieren, Gelcoat, laminieren; beim Holzboot lackieren und ausspänen, beim Alurumpf ausbeulen. Ohne Zahlen.
- **Zuschauer** (`src/hafen/zuschauer.ts`, `src/view/zuschauerView.ts`): Hinnerk und Fiete, zwei alte Herren auf der Bank am Liegeplatz. Sie lachen,
  wenn es rummst oder die Leine nicht hinkommt, und klatschen, wenn alles sauber ist. Eigene, erfundene Figuren.

Idee (2026-12-23): Wenn die beiden etwas sagen, erscheinen sie groß eingeblendet, sitzend auf der Bank oder in einem Cockpit, mit Pfeife und
Bier in der Hand. So sieht man sie auch, wenn die Bank weit weg oder verdeckt ist. Die Bierflasche hat die Figur schon
(`src/view/figur.ts`), die Pfeife fehlt.

Offen: in den Boxen am Steg sitzen sie weit weg (Bank nur an Land); Sprüche je Land; Schalter zum Abstellen.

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

## Belegung des Hafens

Idee (2026-12-23): Man wählt, wie voll der Hafen ist.

- **Leer:** so wie heute.
- **Voll:** gut gefüllt, aber es gibt noch freie Plätze jeder Art, Boxen wie Längsseitsplätze.
- **Knallvoll:** Es bleiben nur noch kreative Anlegemöglichkeiten. Boote liegen sogar schon quer vor den Dalben und in Trauben um den
  Stegkopf herum. Man kommt gerade noch durch den Hafen.

Aus den kreativen Varianten könnten danach ein paar Übungen werden, etwa quer vor den Dalben festmachen oder sich an die Traube am
Stegkopf legen. Das Päckchen am Kai gibt es im Übungshafen schon als Aufgabe („Ins Päckchen“, `src/hafen/harbor.ts`).

**„Knallvoll“ in Kanälen und Schleusen** (Wunsch vom 2026-12-26): umgesetzt, ADR 0038. Die Boote laufen auch mit aus der Schleuse aus. Offen:

- Mehr als zwei wartende Boote vor den Klappbrücken.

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

## Reffen im Hafenkino

Rückmeldung vom 2026-12-27: Bei Starkwind sind die Boote mit vollen Segeln nicht zu halten, reffen kann man aber nicht.

- **Vorhanden:** Im Segelplan gibt es zwei Reffs im Groß (`rig.mainReef`) und das Einrollen der Rollfock (`rig.furl`, bis 60 %); Segelfläche und Kräfte rechnen
  damit. Das Hafenkino setzt beides nirgends, dort sind die Segel immer ganz offen oder weg.
- **Bedienung:** je Segel eine Stufe in der Segeltafel, Groß „voll, 1. Reff, 2. Reff“, Vorsegel „voll, etwas, halb eingerollt“; bei Stagreitern kleinere Fock statt
  Rollen. Auf Ketsch und Schoner zusätzlich „Groß weg, Besan und Fock“.
- **Ablauf:** Reffen dauert und braucht die Crew: anluven, Schot auf, Fall fieren, durchsetzen. Unterwegs einzubinden ist langsamer als vor dem Start.
- **Vor dem Start** nach Wind vorschlagen, der Skipper entscheidet. Schwelle über die Krängung des Boots aus dem Modell, nicht über eine feste Windstärke.
- **Bild:** Das gereffte Groß und das eingerollte Vorsegel müssen zu sehen sein (`rigView.ts`).
- **Prüfen:** Bei 6 Bft muss jedes Boot gerefft ohne Sonnenschuss am Wind und raumschots steuerbar sein; ohne Reff darf es schwierig bleiben.

## Segel setzen und bergen: Zeiten und Hände

Rückmeldung vom 2026-12-27: Bergen geht viel zu schnell. **Ergebnisoffen prüfen**, nicht gleich bauen. Gehört zum [Reffen](#reffen-im-hafenkino), am besten zusammen ansehen.

- Wie lange dauert es wirklich, je nach Boot, Segel und Wind? Rollfock, Stagreiter, Groß mit und ohne Lazyjacks, Besan. Quellen suchen, erfahrene Segler fragen.
- Sollen Anna und Ben dafür gebraucht werden? Dann fehlen sie an Leinen und Fendern, und die Reihenfolge vor der Einfahrt wird zur eigentlichen Aufgabe.
- Groß nur im Wind: Muss das Boot dafür in den Wind, und was passiert sonst?
- Abschaltbar oder Voreinstellung? Für Anfänger darf das Anlegen nicht an der Wartezeit scheitern; der Zeitraffer 4× hilft vielleicht schon.
- Ergebnis kann auch sein: nur längere Zeiten, keine Crew.

## Typische Bepflanzung je Region

Frage vom 2026-12-27, nach den Raps- und Getreidefeldern in Dänemark (`src/view/felder.ts`). Beauftragt am 2026-12-27. Pflanzen und Blütezeit aus
Allgemeinwissen, vor dem Bau an Fotos je Ort prüfen. Die Jahreszeit im Hafenkino ist Anfang Juni.

| Region | Was typisch ist | Daten | Aufwand |
|---|---|---|---|
| Zeeland, Ostfriesland | Weizen, Kartoffeln, Zuckerrüben, Raps; große gerade Schläge | Äcker schon da (Brouwershaven, Haringvreter, Greetsiel, Hooksiel, Zierikzee, Cadzand) | klein: Felder für das Land einschalten, eigene Mischung |
| Dalmatien | Weinberge in Reihen, Olivenhaine mit Trockenmauern, Lavendel auf Hvar | `landuse=vineyard` und `orchard` neu abfragen; Haine sind bisher nur Gebüsch | mittel |
| Adria, Orte | Oleander, Bougainvillea und Agaven an Promenaden und Mauern | keine, erfunden | mittel |
| Friesland, IJsselmeer | Weiden mit Gräben, schwarzbunte Kühe; Schafe auf den Deichen | Deiche und Gräben da | klein bis mittel: Kühe gibt es, Schafe nicht |
| Nordseeinseln | Strandhafer, Heide, blühende Kartoffelrosen in den Dünen | Dünen und Heide teils in der Karte | mittel |
| Medemblik, Enkhuizen | Tulpenfelder | Äcker prüfen | klein, aber Blüte schon im April und Mai, passt nicht zum Juni |

## Schwimmstege, Ausleger und Schwimmer, die nicht tragen

Gewünscht am 2026-12-27, nicht begonnen. Boxen haben bisher Dalben oder Muring. Es fehlen Boxen an Schwimmstegen mit Auslegern, vor allem die schmalen, auf denen
man **nicht gehen kann**: ein Holm auf einem Schwimmkörper am Ende, oft als V oder Y, mit Öse oder Bügel zum Belegen.

**Drei Arten:** begehbarer Fingersteg; schmaler Ausleger, der wippt (nur im Notfall ein Schritt); reiner Schwimmer oder Holm, nicht betretbar.

**Was dafür nötig ist:**
- Je Steg und Ausleger ein Merkmal „begehbar“. Die Crew steigt nur dort über, wo es trägt, sonst sagt sie warum. Heute gilt vermutlich jeder Steg als begehbar, prüfen.
- Festpunkt am äußeren Ende: vom Boot aus mit Bootshaken oder Leine durch den Bügel, auf Slip zurück an Bord.
- Schwimmer geben nach: weicher Anschlag, wenig Kraft, seitlich ausweichen. Kein harter Stoß wie am Kai, aber Schrammen bei Schräglage.
- Bei Tide gehen Steg und Ausleger mit dem Wasser, die Führungspfähle nicht (siehe [Pfahlwerk](haefen-angleichen.md#für-alle)).
- Kurze Ausleger reichen oft nur bis mittschiffs: Die Achterspring ist dann die entscheidende Leine.

**Übung „Box mit Ausleger“:** vorwärts hinein, mittschiffs die Leine auf den Ausleger, darin eindampfen, bis das Boot ruhig liegt, dann über den Bug auf den Hauptsteg
und die übrigen Leinen. Steigerungen: Seitenwind, der vom Ausleger wegdrückt; Ausleger nicht betretbar; Ausleger auf der falschen Seite. Fehler, den die
Übung zeigt: Crew springt auf den Schwimmer. Klären: Wie viel darf dabei schiefgehen (Crew weigert sich, oder nasse Füße als Spaß)?

**Wo:** zuerst im Übungshafen, dann in echten Häfen nach Fotos und Hafenplan. Ob ein Steg schwimmt, nennt OpenStreetMap nur teilweise (`floating`), Ausleger
sind dort oft als eigene kurze Stege eingetragen, die Tragfähigkeit fehlt. Berührt Physik und Leinen: vorher einen ADR schreiben.

## Vorführung „Kräftedreieck“ mit Motorkreuzer und linksdrehender Vindö 50

Gefunden am 2026-12-27: Mit dem Motorkreuzer 34 bleibt die Vorführung im zweiten Schritt hängen und legt mit gut 1,1 kn hart an. Der Test deckt das Boot dort nicht ab.
Fahrweise der Vorführung (`alongsidePilot` in `src/hafen/pilots.ts`) prüfen, nicht Boot oder Physik.
Ebenso mit der Vindö 50 (Slup), wenn der Propeller auf linksdrehend gestellt ist. Mit allen anderen Booten klappt sie in beiden Drehsinnen.

## Startdialog und Hafenauswahl neu denken

Wunsch des Eigners vom 2026-12-27: Die Auswahl des Hafens ist für die jetzige Umsetzung zu groß geworden, vor allem auf dem Smartphone. **Nur Vorschläge erarbeiten
und verfeinern, noch nicht umsetzen.** Mit den Inseln vor Split sind es über 80 Orte, Dubrovnik und Middelfart kommen dazu.

Der Entwurf vom 2026-12-24 (schlanke Leiste, „Wind“ und „Anpassen“ als Felder) hat dem Eigner nicht gefallen und ist **verworfen**, nicht nur zurückgestellt.
Nicht darauf aufbauen und keine Abwandlung davon zeigen: Der ganze Einstieg wird neu gedacht, von „Was will ich tun?“ bis zum Losfahren, nicht nur die Liste der Häfen.

Vorgehen:

1. Bestand ansehen: Wege zur Auswahl (Startleiste, Revierkarte, Hafenliste, Link), auf Smartphone hoch und quer, Tablet und Rechner; mit Bildern festhalten, wo es hakt.
2. Zwei bis drei Entwürfe als Bilder, zuerst für das Smartphone. Sie sollen sich im Grundgedanken unterscheiden, nicht nur in der Anordnung.
3. Gemeinsam auswählen und verfeinern, erst danach über die Umsetzung entscheiden.

**Ausgewählt am 2026-12-28: Entwurf D** („gefällt mir sehr gut“). Er entstand aus drei Vorläufern: Kacheln und knappe Leiste aus C, vollständige Revierübersicht aus B in den Farben der App statt in Braun;
A (ein Satz statt Formular) entfällt. Bilder und Bauskripte liegen in `.cache/entwuerfe/start-und-hafenauswahl/` (nicht im Git). Umgesetzt hinter dem Schalter `startbild` ([ADR 0046](../adr/0046-startbildschirm-mit-fotokacheln.md)); Offenes: Paket D in [reihenfolge.md](reihenfolge.md).

- **Start:** letzte Fahrt als große Fotokachel, darunter vier Törns oder Aufgaben mit Foto, darunter alle Reviere als Kartenkacheln mit einem Punkt je Hafen. Am Rechner auf einer Seite.
- **Törns und Aufgaben:** Der Vorrat darf sehr lang sein, angeboten werden immer nur wenige. „Neu mischen“ zieht andere. Ausdrücklich **keine** durchscrollbare Liste.
- **Revier geöffnet:** Karte oben, darunter jeder Hafen als Fotokachel, Filter Altstadt, Ankern, Marina.
- **Im Hafen:** Leiste mit Ort, Boot, Wind, Tag, Aufgabe; jede Taste öffnet ein kleines Fenster. Böen und Strom beim Wind, Antrieb und Propeller beim Boot, Belegung beim Ort.
- **Boote:** erst die zuletzt gefahrenen, dann alle 14 mit Bild im selben Abstand, nach Bauart geordnet; je Boot drei Maße und Balken für Drehen, Rückwärtsfahrt und
  Seitenwind. Die Balken sind im Fahrmodell gerechnet.

Frühere Fragen und Ansätze:

- In zwei Schritten wählen: erst Revier, dann Hafen, mit Bild und einem Satz je Ort.
- Suche nach Namen, auch ohne Sonderzeichen („Korcula“ findet Korčula).
- Zuletzt gefahrene und gemerkte Häfen zuerst.
- Filter nach dem, was man üben will: Box, Längsseits, Muring, Ankern, Schleuse, Tide; dazu leicht oder eng.
- Revierkarte zum Antippen: Wie groß müssen die Punkte am Smartphone sein, was passiert bei dicht liegenden Häfen?
- Vorschlag statt Auswahl: „Überrasch mich“ oder ein Hafen passend zum Boot.

- Ganz ohne Leiste: Die App startet sofort im zuletzt gefahrenen Hafen, geändert wird unterwegs.
- Was braucht man vor dem Losfahren wirklich, was kann warten (Antrieb, Propeller, Böen, Tide, Belegung, Nacht)?
