# Plan: Seegang im Hafenkino – Schwell am Liegeplatz und Einfahrt bei Welle

Reihenfolge aller offenen Themen: [reihenfolge.md](reihenfolge.md)

- Stand: 2026-12-20
- Geltungsbereich: Hafenkino (`src/hafen`), `src/physics/maneuver.ts`, `src/view/water.ts`, `src/view/harborView.ts`
- Status: umgesetzt, Stufen 0 bis 5 (ADR 0027); die Lektion „Schwell im Hafen“ ist seit 2026-12-22 wieder entfernt, das Wellenmodell bleibt
- Bezug: ADR 0003 (eigene Physikmodelle), ADR 0019 (Leinen), ADR 0025 (Darstellungsstufen)

## Ziel

Wellen sollen etwas bewirken, nicht nur gut aussehen. Zwei Lektionen:

1. **Schwell im Hafen:** Ein Schiff fährt vorbei, seine Wellen kommen kurz darauf am Liegeplatz an. Das Boot ruckt an
   den Leinen. Zu kurze Leinen bekommen Lastspitzen, lange Leinen und Springs federn, Fender arbeiten.
2. **Einfahrt bei Seegang:** Das Boot läuft vor der See auf die Einfahrt zu, giert, das Ruder wird zeitweise weich.
   Hinter der Mole wird es ruhig. Man sieht, wozu die Mole da ist.

Beide brauchen dieselbe Grundlage: Wellen im Fahrmodell.

## Ausgangslage

- Das Fahrmodell ist eben (Längs, Quer, Drehung, dazu Krängung unter Segeln) und kennt keine Wellen. Das Boot wiegt sich
  nur im Bild, unter 1° (`src/hafen/main.ts`).
- Die Gerstner-Wellen stecken im Shader (`src/view/water.ts`) und hängen am Wind. Eine Rechnung auf der CPU gibt es nicht.
- Leinen dehnen sich, sind gedämpft und brechen (`LINE_EA`, `LINE_BREAK`), Fender federn. Beides passt als Grundlage.
- `src/hafen/traffic.ts` lässt ein Boot eine feste Linie abfahren. Es zieht keine Wellen.

## Modell

Neu `src/physics/seegang.ts`, ohne DOM und three.js. Alles ist **Faustregel** und in der App als „Modell“ gekennzeichnet.

- **Wellenfeld:** Summe weniger Wellen in tiefem Wasser (ω² = g·k). Abfrage an Ort und Zeit: Höhe, Neigung und
  Geschwindigkeit der Wasserteilchen.
- **Wirkung aufs Boot:** Die Teilchengeschwindigkeit kommt zur Strömung am Rumpf hinzu, dazu der Hangabtrieb aus der
  Neigung. Wellen, die kürzer als das Boot sind, mitteln sich über die Rumpflänge weitgehend heraus; darum an mehreren
  Punkten längs des Rumpfs auswerten.
- **Ruder:** Es spürt die Teilchengeschwindigkeit am Heck. Läuft die Welle von achtern unter dem Boot durch, sinkt die
  Anströmung, das Ruder wird weich. Das ergibt sich aus dem Modell und braucht keine Sonderregel.
- **Heben und Neigen:** nur Darstellung, aus demselben Wellenfeld. Die Leinenlänge folgt der Höhe der Klampe, weil sonst
  der Ruck nach oben fehlt.
- **Wellen eines Schiffs:** Der Wellenkeil öffnet sich auf jeder Seite um 19,5° (Kelvin). Abseits der Fahrlinie sind die
  Wellen an seinem Rand am höchsten. Sie laufen 35° zum Kurs: bei 8 kn rund 7 m lang und 2,2 s, bei 10 kn rund 11 m und
  2,7 s. 20 m neben der Fahrlinie kommen sie bei 8 kn rund 14 s nach dem Schiff an. Höhe mit Abstand^(−1/3).
- **Kaimauer:** wirft die Wellen zurück (gespiegeltes Schiff). Vor der Mauer hebt sich das Boot dadurch stärker.
- **Schutz durch Molen:** Faustregel wie beim Windschatten (`shelterFactor`): freie Sicht nach Luv = volle Höhe, dahinter
  Abnahme mit weichem Übergang an der Einfahrt. Keine Beugungsrechnung.

Ohne Seegang muss das Fahrmodell **genau** dieselben Werte liefern wie heute. Alle bisherigen Lektionen bleiben ohne Welle.

## Stufen

| Stufe | Inhalt | Fertig, wenn |
|---|---|---|
| 0 ✓ | **Machbarkeit:** `seegang.ts`, Anbindung an `maneuver.ts`, Versuch in Node: Boot längsseits, Schiffswelle, kurze und lange Leinen | die kurze Leine deutlich höhere Spitzen hat als die lange und nichts aufschwingt; sonst Modell überdenken, bevor Oberfläche entsteht |
| 1 ✓ | ADR „Wellen im Fahrmodell“; Bild und Modell nutzen dasselbe Wellenfeld, Boot hebt und neigt sich | die sichtbare Welle das Boot im passenden Moment trifft |
| 2 ✓ | Lektion **„Schwell im Hafen“** mit Vorführung | siehe unten |
| 3 ✓ | Seegang vor dem Übungshafen, Ruhe hinter der Mole | das Boot vor der Mole giert und dahinter ruhig läuft |
| 4 ✓ | Lektion **„Einfahrt bei Seegang“** mit Vorführung | siehe unten |
| 5 ✓ | Freies Fahren: Schwell und Seegang in „mehr“ der Startleiste wählbar | nur, wenn 2 und 4 überzeugen |

### Ergebnis Stufe 0 (2026-12-20)

`npx tsx scripts/seegang-versuch.ts`: HR 352 und Contessa 32 längsseits, je Fall 18 Vorbeifahrten in 15 bis 32 m Abstand.
Mittlere Spitzenlast der HR 352 (alle Leinen dicht):

| Schiff, Welle | Kai: kurz | Kai: lang + Springs | offener Steg: kurz | offener Steg: lang + Springs |
|---|---|---|---|---|
| 8 kn, 0,3 m | 2,6 kN | 0,8 kN | 3,6 kN | 1,3 kN |
| 10 kn, 0,4 m | 7,9 kN | 2,6 kN | 4,1 kN | 3,2 kN |
| 12 kn, 0,6 m | 14,9 kN | 6,3 kN | 6,2 kN | 4,3 kN |

- **Am Kai** tragen kurze Leinen das 2,4- bis 4-Fache, am offenen Steg nur das 1,3- bis 2,8-Fache. Die Lektion gehört an den Kai.
- **Das Heben entscheidet:** Ohne das Auf und Ab verschwindet der Unterschied am Kai bei hoher Welle.
- **Leinen reißen nicht:** höchstens 21 kN bei 32 kN Bruchlast. Die Lektion zeigt also Last und Rucken, keinen Bruch.
- **Zu lose Leinen** (1 m) tragen fast nichts, aber das Boot treibt bis 2 m ab und giert bis 23°.
- Nichts schwingt auf, feinere Zeitschritte ändern unter 1 %. Ohne Wellen rechnet das Modell wie vorher.
- **Nicht geprüft:** Vergleich mit Messwerten. Boot und Wasser heben sich ohne Nachschwingen, die Länge der Wellengruppe
  ist eine Annahme. Ein Schwimmsteg hebt sich mit; das ist nicht abgebildet.

### Ergebnis Stufe 3 (2026-12-20)

`npx tsx scripts/einfahrt-versuch.ts`: vier Boote laufen mit Rudergänger vor der See ein, je Fall acht Zeitpunkte.

- **HR 352, See 0,9 m schräg von achtern (20°), 5 kn:** größte Drehrate draußen 3,1 °/s, innen 0,4 °/s; Ruder bis 10° gegen 1°.
- **Langsam giert es stärker:** bei 3 kn 4,5 °/s und Ruder bis 15°. Genug Fahrt ist also der Lehrpunkt der Lektion.
- **Ohne Rudergänger** läuft die HR 352 in der Einfahrt im Mittel 6 m neben der Mitte, bei 14 m bis zum Molenkopf.
- **Schutz:** in der Beckenmitte noch gut ein Drittel der Höhe, im Westbecken fast nichts, an der Kai-Lücke ein Viertel.
- **Nicht geprüft:** Vergleich mit Messwerten. Querschlagen (Broaching) in hoher See bildet das Modell nicht ab.

### Lektion „Schwell im Hafen“ (entfernt am 2026-12-22)

1. Das Boot liegt längsseits am Kai an zu kurzen, dichten Leinen. Ein Schiff fährt vorbei: Die Leinen rucken, die Anzeige der
   Leinenkräfte schlägt aus.
2. Leinen fieren, Springs ausbringen, Fender prüfen.
3. Das Schiff kommt noch einmal. Nachbesprechung: höchste Last vorher und nachher.

Auch zu viel Lose ist falsch: Das Boot wandert dann und stößt an. Es gibt also einen guten Bereich, kein „je länger,
desto besser“.

Umgesetzt (2026-12-20): Motorboot mit 10 kn, Welle 0,6 m in 20 m Abstand, 36 m vor dem Kai. Es fährt beide Male von Ost
nach West und dazwischen mit 5 kn zurück. Von West nach Ost wäre der Vergleich ungleich: Dort ist der Anlauf im Becken zu
kurz, am Liegeplatz kommt nur ein Teil der Wellen an. Höchste Last in der Vorführung: HR 352 9,1 → 1,4 kN, Contessa 32
7,8 → 0,6 kN, Folkeboot 8,0 → 3,6 kN (der kleinste Gewinn). Die Lektion verlangt 25 bis 50 cm Lose: Ganz dicht rucken auch
lange Leinen, bei leichten Booten fast wie kurze, und das Ergebnis hängt dann am Zufall. „Fender prüfen“ steht nur im Schlusstext, nicht als Aufgabe.

### Lektion „Einfahrt bei Seegang“

1. Draußen auf die Ansteuerung gehen, früh ausrichten.
2. Mit genug Fahrt einlaufen, damit das Ruder wirkt; Gieren früh und klein ausgleichen.
3. Hinter der Mole Fahrt wegnehmen.

Abbruchgrund: zu schräg in der Einfahrt oder Berührung der Mole. Hinweis in der Lektion: Bei brechender See läuft man
nicht ein, sondern bleibt draußen oder sucht einen anderen Hafen.

Umgesetzt (2026-12-20): Lektion `einfahrt-seegang`, See 0,9 m schräg von achtern, Wind 14 kn. Start 28 m neben der Mitte und
gut 130 m vor der Mole. Die Vorführung gelingt mit allen elf Booten auf je sechs verschiedenen Wellenlagen ohne Berührung.
Falsche Fahrweisen in je sechs Versuchen (HR 352, Folkeboot, Cruiser 2022):

- **Nicht ausrichten:** Alle treffen die Mole.
- **Ruder loslassen:** Das Folkeboot scheitert in fünf von sechs Fällen, die HR 352 in einem.
- **Zu langsam (2,5 kn):** giert stärker (HR 352 4,6 statt 3,0 °/s), scheitert aber nur selten. Die Lektion bricht darum nicht
  ab, sondern weist darauf hin und nennt am Ende Fahrt und Drehrate.

Die Frage zur brechenden See steht am Schluss, weil das Boot während einer Frage draußen weitertreiben würde.

### Freies Fahren (2026-12-20)

Seegang direkt in der Startleiste, Motorboot im Feld hinter „Böen …“; für freies Fahren und Aufgaben, nicht in Lektionen:

- **Seegang vor der Mole:** keiner bis 2 m (über 1,2 m mit längeren Wellen). Er läuft mit dem Wind, höchstens 35° schräg zur Einfahrt; bei Wind
  vom Land oder längs der Mole ist es Dünung aus Süd. Die Richtung steht beim Start fest.
- **Schwell durch die Einfahrt** kommt ohne eigene Wahl aus Seegang und Windrichtung: bei Südwest an den Bojen, bei Südost in den
  Boxen und am Päckchenplatz, bei Süd auch in der Lücke am Kai.
- **Verkehr im Hafen** (seit 2026-12-22 vorerst nicht wählbar, das Modell bleibt): Ein Motorboot pendelt mit 10 kn durch den Hafen, in beide Richtungen mit Wellen, weil an der Lücke am Kai nur die
  Fahrt von Westen her ankommt. Es wartet, bis das eigene Boot aus der Bahn ist, und stoppt davor auf.
- **Nur im Übungshafen:** Für die echten Häfen fehlt dem Modell, wo die Molen die See abhalten.
- Im Stromsparmodus hält die Stufe „Hoch“ mit 1,2 m See 30 Bilder/s (MacBook M4 Pro, Safari-Engine). Auf einem Smartphone
  nicht gemessen.

## Tests

- Node: Seegang aus → Werte unverändert; Energie wächst nicht an; kurze gegen lange Leine; Wellenhöhe hinter der Mole
  kleiner als davor; Vorführungen beider Lektionen bis zum letzten Schritt (HR 352, Contessa 32).
- Browser: beide Lektionen starten; mit „Bewegung reduzieren“ bleibt das Bild ruhig, das Modell rechnet trotzdem.
- Leistung auf dem Smartphone messen: Das Wellenfeld wird je Rechenschritt an mehreren Punkten ausgewertet.

## Offene Fragen

- Welche Wellenhöhe ist im Hafen glaubwürdig? 0,6 m von einem Schiff mit 12 kn ist für einen Hafen viel.
- In der Stufe „einfach“ zeichnet der Shader keine Gerstner-Wellen. Die Schiffswelle muss dort trotzdem zu sehen sein.
