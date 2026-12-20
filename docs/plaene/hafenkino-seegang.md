# Plan: Seegang im Hafenkino – Schwell am Liegeplatz und Einfahrt bei Welle

- Stand: 2026-12-20
- Geltungsbereich: Hafenkino (`src/hafen`), `src/physics/maneuver.ts`, `src/view/water.ts`, `src/view/harborView.ts`
- Status: offen, als Nächstes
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
- **Wellen eines Schiffs:** Querwellen laufen so schnell wie das Schiff, also λ = 2πV²/g: bei 8 kn rund 11 m und 2,6 s,
  bei 10 kn rund 17 m und 3,3 s. Der Wellenkeil öffnet sich auf jeder Seite um 19,5° (Kelvin). 20 m neben der Fahrlinie
  kommt er bei 8 kn rund 14 s nach dem Schiff an. Höhe und Abklingen mit dem Abstand: Faustregel, Quelle noch suchen.
- **Schutz durch Molen:** Faustregel wie beim Windschatten (`shelterFactor`): freie Sicht nach Luv = volle Höhe, dahinter
  Abnahme mit weichem Übergang an der Einfahrt. Keine Beugungsrechnung.

Ohne Seegang muss das Fahrmodell **genau** dieselben Werte liefern wie heute. Alle bisherigen Lektionen bleiben ohne Welle.

## Stufen

| Stufe | Inhalt | Fertig, wenn |
|---|---|---|
| 0 | **Machbarkeit:** `seegang.ts`, Anbindung an `maneuver.ts`, Versuch in Node: Boot längsseits, Schiffswelle, kurze und lange Leinen | die kurze Leine deutlich höhere Spitzen hat als die lange und nichts aufschwingt; sonst Modell überdenken, bevor Oberfläche entsteht |
| 1 | ADR „Wellen im Fahrmodell“; Bild und Modell nutzen dasselbe Wellenfeld, Boot hebt und neigt sich | die sichtbare Welle das Boot im passenden Moment trifft |
| 2 | Lektion **„Schwell im Hafen“** mit Vorführung | siehe unten |
| 3 | Seegang vor dem Übungshafen, Ruhe hinter der Mole | das Boot vor der Mole giert und dahinter ruhig läuft |
| 4 | Lektion **„Einfahrt bei Seegang“** mit Vorführung | siehe unten |
| 5 | Freies Fahren: Schwell und Seegang in „mehr“ der Startleiste wählbar | nur, wenn 2 und 4 überzeugen |

### Lektion „Schwell im Hafen“

1. Das Boot liegt längsseits an zu kurzen, dichten Leinen. Ein Schiff fährt vorbei: Die Leinen rucken, die Anzeige der
   Leinenkräfte schlägt aus.
2. Leinen fieren, Springs ausbringen, Fender prüfen.
3. Das Schiff kommt noch einmal. Nachbesprechung: höchste Last vorher und nachher.

Auch zu lange Leinen sind falsch: Das Boot wandert dann und stößt an. Es gibt also einen guten Bereich, kein „je länger,
desto besser“.

### Lektion „Einfahrt bei Seegang“

1. Draußen auf die Ansteuerung gehen, früh ausrichten.
2. Mit genug Fahrt einlaufen, damit das Ruder wirkt; Gieren früh und klein ausgleichen.
3. Hinter der Mole Fahrt wegnehmen.

Abbruchgrund: zu schräg in der Einfahrt oder Berührung der Mole. Hinweis in der Lektion: Bei brechender See läuft man
nicht ein, sondern bleibt draußen oder sucht einen anderen Hafen.

## Tests

- Node: Seegang aus → Werte unverändert; Energie wächst nicht an; kurze gegen lange Leine; Wellenhöhe hinter der Mole
  kleiner als davor; Vorführungen beider Lektionen bis zum letzten Schritt (HR 352, Contessa 32).
- Browser: beide Lektionen starten; mit „Bewegung reduzieren“ bleibt das Bild ruhig, das Modell rechnet trotzdem.
- Leistung auf dem Smartphone messen: Das Wellenfeld wird je Rechenschritt an mehreren Punkten ausgewertet.

## Offene Fragen

- Reicht ein ebenes Modell für glaubwürdige Leinenkräfte? Das klärt Stufe 0.
- In der Stufe „einfach“ zeichnet der Shader keine Gerstner-Wellen. Die Schiffswelle muss dort trotzdem zu sehen sein.
