# Plan: Ausbildung im Hafenkino – Leinenarbeit, Liegeplatz, Manöver mit Leine

Reihenfolge aller offenen Themen: [reihenfolge.md](reihenfolge.md)

- Stand: 2026-12-11
- Geltungsbereich: Hafenkino (`src/hafen`, `src/physics/maneuver.ts`, `src/view/harborView.ts`)
- Status: umgesetzt (Stufen 0–7, ADR 0019); offen sind nur die unten genannten Grenzen
- Weiter geht es mit: [Seegang](hafenkino-seegang.md), [Nacht](hafenkino-nacht.md), [offene Ideen](hafenkino-ideen.md)
- Prototyp der Leinenansicht: [`prototypen/leinenarbeit.html`](prototypen/leinenarbeit.html) (eigenständig, im
  Browser öffnen; nicht Teil des Builds)

## Ziel

Das Hafenkino bleibt spielerisch, bekommt aber mehr „Segelschule“: Man soll nicht nur fahren, sondern vorher
**entscheiden** (Liegeplatz, Leinenreihenfolge, Plan) und **mit Leinen arbeiten** (Bucht, Slip, Umlenken,
Verholen). Jede Lektion hat wie bisher einen optionalen Vorführmodus.

## Ausgangslage

- 23 Lektionen in `src/hafen/lessons.ts` (Radeffekt, Aufstoppen, Teller, Vor-/Achterspring, ablandig, Box,
  Boje, Päckchen, Segeln, MOB); Vorführung über Autopiloten (`pilots.ts`), „Steuer übernehmen“ möglich.
- Leinen (`LineAttach` in `maneuver.ts`): **gerade** Verbindung Klampe → Festpunkt mit Länge, Dehnsteifigkeit
  und Bruchlast. Leinen auf Slip gibt es als Zustand (von Bord loswerfbar), aber ohne Umlenkpunkt in der Physik.
- Klampen am Boot: Bug und Heck je Seite. **Eine Mittelklampe gibt es nicht.**
- Crew (`crew.ts`) bringt Leinen, steigt über, wirft, holt dicht und fiert.

## Ideen für Lektionen

### 1. Vor dem Manöver: entscheiden

| Lektion | Kern | Vorführung |
|---|---|---|
| Liegeplatz wählen | Mehrere freie Plätze, Wind/Strom/Boxbreite/Tiefe/Nachbarn; Platz antippen und Grund wählen, dann anfahren | Erklärt den besten Platz und warum die anderen schlechter sind |
| Manöverplan | Vor dem Anlegen: welche Leine zuerst, wer wo, Fenderseite, Plan B; die Crew handelt danach | Zeigt einen guten Plan und fährt ihn |
| Fender und Leinen klarmachen | Seite, Höhe, Leinen klar zum Überreichen; vergessener Fender = Schramme | Zeigt die Vorbereitung im Zeitraffer |

### 2. Festmachen

| Lektion | Kern |
|---|---|
| Reihenfolge der Leinen | Arbeitsleine je nach Wind/Strom (auflandig, ablandig, Strom von vorn/achtern); falsche Reihenfolge → Heck/Bug läuft weg |
| Kräftedreieck / Mittelklampe | Bucht Heckklampe → Poller → Mittelklampe, langsam voraus eindampfen, Boot legt sich parallel; Einhand-Technik. Kraftpfeile als Dreieck („Modell“) |
| Mittelklampe als erste Leine | Kurze Leine von der Mittelklampe auf den Poller, Boot liegt mit wenig Gas/Ruder an; dann Vor- und Achterleine in Ruhe |
| Eindampfen zum Festmachen | Bei ablandigem Wind in die Vorspring dampfen; Variante „so nicht“ mit falscher Ruderlage |
| Leinen auf Slip, Ablegen | Alle Leinen auf Slip, Reihenfolge loswerfen, keine Leine ins Wasser |

### 3. Mit Leinen manövrieren

| Lektion | Kern |
|---|---|
| Verholen | Boot ohne Motor zwei Plätze weiter bzw. um den Stegkopf ziehen; man steuert Crew und Leinen |
| Wenden auf engem Raum mit Leine | Boot dreht an einer Leine um Stegkopf oder Dalben (Bug- oder Heckleine am festen Punkt) |
| Rückwärts aus der Box mit Leinenführung | Luvachterleine bleibt bis zuletzt, über den Pfahl geführt |
| Ablegen von der Muring | Muring zuerst los, auf die Schraube achten |

### 4. Besondere Hafensituationen

- Muring-Liegeplatz (Mittelmeer): rückwärts an die Pier, Muring vorn aufnehmen.
- Anlegen mit Strom: gegen den Strom anlegen, Strom von vorn nutzen.
- Längsseits in eine Lücke zwischen zwei Booten (mit Spring).
- Gegenverkehr in der Gasse: Steuerbordseite, Aufstoppen.
- Schwell im Hafen: kurze gegen lange Leinen mit Springs (umgesetzt am 2026-12-20, am 2026-12-22 wieder entfernt, `hafenkino-seegang.md`).
- Ankern: Platz wählen, Kettenlänge 3–5 × Wassertiefe (Faustregel, als „Modell“ kennzeichnen), in den Anker
  eindampfen, Schwojkreis.

### 5. Didaktik (übergreifend)

- **Drei Stufen je Lektion:** Vorführen (Autopilot mit Erklärung), Geführt (Hinweise, Geisterspur),
  Prüfung (ohne Hilfen, Wind leicht zufällig, Bewertung in Graden statt nur „geschafft“).
- **Vorführung mit Haltepunkten:** pausiert an Schlüsselmomenten, Erklärung als Overlay, Schritt vor/zurück.
- **Bewertung wie ein Skipper:** Kontaktgeschwindigkeit, Schaltvorgänge, Leinen im Wasser, Kommandos;
  kurzes Debriefing („zu schnell in die Box: 1,2 kn statt unter 0,5 kn“).
- **Kommandos an die Crew** als Knöpfe („Vorleine über!“, „Spring dicht!“, „Los vorn!“) – übt Wortschatz
  und Reihenfolge.
- **Fehler zeigen:** Vorführung „so nicht“ neben „so geht's“.
- **Theorie:** je Lektion ein kurzer Abschnitt mit Skizze auf der Hilfeseite, verlinkt aus der Lektionskarte.

## Neu: Leinenmodell

Grundlage fast aller neuen Lektionen. Umgesetzt mit [ADR 0019](../adr/0019-leinenmodell-und-leinenansicht.md).

### Belegpunkte am Boot

- Neue **Mittelklampe** je Seite mittschiffs an der breitesten Stelle (Faustregel für alle Boote), in 3D an Deck
  gezeichnet (`mooringView.ts`).
- Belegpunkte am Boot damit: Bug, Mitte, Heck je Seite (6). Springs dürfen auch von der Mittelklampe gehen.

### Leinenführung

Eine Leine ist eine Folge von Punkten statt einer Strecke:

```
Belegpunkt am Boot → [Umlenkpunkte an Land oder an Bord] → Ende (belegt an Land | belegt an Bord | lose)
```

- **Fest an Land:** wie heute.
- **Auf Slip:** Boot → Poller → zurück an Bord. Zugkraft wirkt doppelt auf den Poller, an Bord an beiden
  Enden; von Bord loswerfbar (holt durch).
- **Bucht über Poller (Kräftedreieck):** Heckklampe → Poller → Mittelklampe. Die Leine gleitet um den Poller
  (Reibung vereinfacht), Zug in beiden Schenkeln gleich.
- **Länge** je Schenkel; um den Poller rutscht die Leine erst, wenn ein Schenkel mehr als e^(μ·π) ≈ 2,6-mal so
  stark zieht wie der andere (Seilreibung, `LINE_GRIP`). Ohne Reibung fällt beim Kräftedreieck der Bug ab
  (im Modell ausprobiert). Zug nach Dehnung wie bisher (`LINE_EA`, `LINE_BREAK`).
- Kräfte am Boot greifen an den jeweiligen Belegpunkten an, Richtung jeweils zum nächsten Punkt.

### Leinenzustände

`an Bord (aufgeschossen)` → `in der Hand` → `übergeben/geworfen` → `fest` (bzw. `auf Slip`, `Bucht`) →
`los` → **`im Wasser`** → (Gimmick) **`in der Schraube`**

- **Leine im Wasser:** nach „los“ ohne Einholen, oder Wurf daneben. Sie treibt als Kurve neben dem Boot und
  sinkt langsam; Crew kann sie einholen (dauert).
- **Leine in der Schraube (Gimmick):** Ist eine Leine im Wasser, nah am Heck, und wird eingekuppelt, besteht
  eine Wahrscheinlichkeit, dass sie sich wickelt: Ruck, Motor geht aus, Toast mit Erklärung. Abhilfe in der
  Lektion: Leine kappen bzw. „Taucher“ (Neustart), freies Fahren: Segel oder Schleppen. Als „Modell“
  gekennzeichnet; Risiko vereinfacht (Abstand zur Schraube, Schraube dreht).
- **Fieren/Dichtholen** wie heute, dazu **auf Zug halten** (Crew hält, Belegpunkt gibt nach bei Überlast).

### Crew-Kommandos

Statt nur „fest/los“ je Leine: Kommandoleiste mit Standardkommandos, die die Crew in Leinenaufträge übersetzt.
„Mittelleine über!“, „Vorleine über!“, „Achterleine über!“, „Spring über!“, „Dicht!“, „Fieren!“, „Auf Slip!“,
„Los vorn!“, „Los achtern!“, „Leine ein!“. Die bestehende Feinsteuerung (Wer/Wohin) bleibt für Fortgeschrittene.

## Neu: Darstellungsvariante „Leinenarbeit“ (Deck von oben)

Zusätzlich zur 3D-Ansicht: eine **schematische, aber realistische Draufsicht** auf Boot und Steg, maßstäblich,
bei der die Leinenarbeit im Mittelpunkt steht. Umschaltbar in der Kameraleiste („Leinen“) und mit Taste `4`
(`L` dreht schon den Wind).

> **Entschieden (2026-12-11): wieder entfernt.** Nach dem Ausprobieren ist die eigene Ansicht überflüssig:
> Klampe antippen, das Fenster an der Klampe, die Kommandos und die Leinenkräfte gibt es jetzt direkt im
> 3D-Bild („Von oben“ zoomt dabei heran). Begründung in ADR 0019. Der Abschnitt bleibt als Entwurf stehen.

Inhalt:

- Rumpf aus `outline` der Bootsdaten, Klampen (Bug/Mitte/Heck), Fender, Crew als Punkte mit Namen.
- Steg/Kai mit Pollern, Klampen, Dalben aus dem Hafenplan.
- Leinen als Kurven: durchhängend (lose), gerade (dicht), Farbe nach Zug (grün → gelb → rot nahe Bruchlast),
  Slip und Bucht mit Umlenkung am Poller, Leine im Wasser als treibende Kurve.
- Optional Kraftpfeile (Wind, Schub, Leinen, Resultierende) und das **Kräftedreieck** als Overlay.
- Bedienung direkt in der Ansicht: Belegpunkt antippen → Ziel antippen (Poller) → optional zweites Ziel
  (Bucht/Slip zurück an Bord). Kommandos zusätzlich als Knöpfe.

Technik: SVG wie im Kartentisch (ADR 0005), gerendert im Hauptthread aus dem Zustand, den der Worker ohnehin
liefert. Kein three.js nötig; läuft damit auch auf schwachen Smartphones besser als 3D.

### Smartphone

Auf dem Smartphone ist es eng: Ansicht, Steuer (Gas/Ruder) und Leinen gleichzeitig. Vorschlag (im Prototyp
umgesetzt):

- **Ansicht vollflächig**, Steuer als halbtransparente Bedienelemente am unteren Rand (Gashebel rechts, Ruder
  links, Daumenbereiche).
- **Kommandoleiste** als horizontal scrollende Chips direkt über dem Steuer – die häufigsten 4–5 Kommandos der
  aktuellen Lektion zuerst (Lektion legt Reihenfolge fest).
- **Direktbedienung** in der Leinenansicht: Klampe antippen → Poller antippen. Ziele groß (mindestens 44 px
  Trefferfläche, auch wenn klein gezeichnet).
- Leinenliste mit Details (Länge, Zug, Wer) nur im **Bottom-Sheet** (bestehendes Sheet „Leinen und Crew“).
- Lektionskarte eingeklappt als eine Zeile oben (gibt es schon, `lessonMini`).
- Querformat: Steuer links/rechts am Rand, Chips oben.

### Erkenntnisse aus dem Prototyp

- **Die Lektionskarte darf das Boot nicht verdecken:** Die Ansicht wird so verschoben, dass der Steg unter der
  Karte beginnt (Höhe der Karte in Metern vom oberen Rand der `viewBox` abziehen). Auf dem Smartphone ist die
  Karte eingeklappt, unten bleibt Wasser für Chips und Steuer frei.
- **Jede Leine einzeln bedienen:** In der Leinenliste hat jede Leine eigene Knöpfe: − dichtholen, + fieren
  (gedrückt halten, ≈ 0,3 m/s), los, ein (wenn sie im Wasser liegt). Dazu Zug und Länge. „Alle dicht“ und
  „Alle fieren“ sind nur Sammelkommandos. Im Bild öffnet ein Tipp auf eine belegte Klampe dieselben Knöpfe für
  diese Leine; auf dem Smartphone ist das der schnellste Weg.
- **Leinen brauchen Dämpfung:** Polyamid mit `LINE_EA` ohne Dämpfung schwingt, der Zug springt zwischen 0 und
  Spitzen. Im Prototyp wird die Dämpfung mit ≈ 0,7 der kritischen Dämpfung gerechnet; vor Stufe 1 in
  `maneuver.ts` prüfen.
- **Kräftedreieck:** Der Poller muss zwischen Heck- und Mittelklampe liegen. Liegt er voraus, kann die Bucht
  den Schub voraus nicht aufnehmen. Ein Bug, der wegdreht, wird mit Ruder zum Steg ausgeglichen. Das gehört in
  den Erklärtext der Lektion.
- **Mittelleine allein:** Der Poller liegt etwas achteraus der Mittelklampe, die Leine wirkt wie eine Spring.
- **Reichweite der Crew:** Gemessen wird vom nächsten Belegpunkt am Boot zum Poller (≈ 4 m), nicht von der
  Klampe, an der die Leine beginnt. Sonst ließen sich Springs und Buchten nie legen.

## Stufen

| Stufe | Inhalt | Stand |
|---|---|---|
| 0 | ADR Leinenmodell; Mittelklampe in Physik und 3D | umgesetzt (ADR 0019) |
| 1 | Leinenführung mit Umlenkung (Slip, Bucht mit Seilreibung), Selbsttests (Kräftedreieck, Slip-Kraft) | umgesetzt |
| 2 | Leinenarbeit im 3D-Bild (Klampe antippen, Festpunkt antippen, Fenster, Kommandos, Leinenkräfte), Smartphone | umgesetzt (statt eigener Leinenansicht) |
| 3 | Leine im Wasser, Leine in der Schraube („Schraube klarieren“) | umgesetzt |
| 4 | Lektionen Leinenarbeit: Mittelleine zuerst, Kräftedreieck, Slip-Ablegen, Verholen, Wenden am Dalben | umgesetzt |
| 5 | Lektionen Planen: Liegeplatz wählen, Fender und Leinen klarmachen, Manöverplan, Reihenfolge (Strom) | umgesetzt |
| 6 | Didaktik: Vorführen/Üben/Prüfung, Haltepunkte in der Vorführung, Nachbesprechung, Kommandos, „kurz erklärt“ | umgesetzt |
| 7 | Besondere Lagen: Ankern, Muring an und ab, Gegenverkehr; Ablegen: „So nicht“, rückwärts aus der Box | umgesetzt |

Nicht umgesetzt (bewusst): „Schritt zurück“ in der Vorführung (dafür müsste der ganze Zustand mit Crew und
Leinen gesichert werden – die Vorführung hält stattdessen nach jedem Schritt an); eigene Lektion „Lücke
längsseits“ (deckt „Längsseits bei ablandigem Wind“ ab). Grenzen der Vorführungen: Bei sehr langen Langkielern
(Vindö 50) gelingen Kräftedreieck und Muring nicht immer; der Selbsttest fährt alle Lektionen mit HR 352 und
Contessa 32.
Tests: neue Selbsttests in Node (Gleichgewicht im Kräftedreieck: Boot liegt bei Schub X parallel; Slip-Leine
verdoppelt Pollerlast; Leine in der Schraube stoppt den Motor), E2E für Umschalten der Ansicht und
Direktbedienung auf schmalem Viewport.

## ADR (Entwurf, umgesetzt als ADR 0019)

> **Leinen als Folge von Punkten mit Umlenkung.** Bisher ist eine Leine eine gerade Strecke Klampe → Festpunkt.
> Für Slip, Bucht (Kräftedreieck), Verholen und Wenden mit Leine muss eine Leine über Umlenkpunkte laufen und an
> zwei Enden am Boot belegt sein können. Wir modellieren eine Leine als Polylinie mit gleicher Zugkraft in allen
> Schenkeln (reibungsfreie Umlenkung, Faustregel) und führen eine Mittelklampe je Seite ein. Alternativen:
> Seil als Massenpunktkette (zu teuer im Worker, kein Mehrwert für die Lektionen); Bucht als zwei unabhängige
> Leinen (falsche Kräfte, keine gleitende Leine).

## Geklärte Fragen

- Reibung am Poller: modelliert (Eytelwein, halbe Umschlingung) – ohne sie funktioniert das Kräftedreieck nicht.
- Lage der Mittelklampe: Faustregel mittschiffs für alle Boote.
- „Leine in der Schraube“: überall, auch beim freien Fahren und in Aufgaben; „Schraube klarieren“ löst sie.
- Leinenansicht: entfernt, die Bedienung liegt im 3D-Bild.
