# 0010 – Szenarien: Navigator plant, Steuermann fährt

- Status: angenommen
- Datum: 2026-12-10

## Kontext

Der Kartentisch hat zwei Lernformen:

- **Aufgaben** (`karte/lessons.ts`): einzelne Übungen (Kurs beschicken, Kreuzpeilung, Strom, Gezeiten …), jede
  mit eigener, zufälliger Situation und sofortiger Prüfung je Feld. Zusammenhang zwischen den Aufgaben gibt es nicht.
- **Törn** (`karte/toern.ts`): freie Simulation von Hafen zu Hafen. Man steuert selbst nach Kompass oder Sicht
  ([ADR 0008](0008-toern-nach-sicht-steuern.md)). Das ist wirklichkeitsnah, hat aber viel Leerlauf, und in engen
  Fahrwassern verbringt man die Zeit mit Steuern statt mit Navigation. Was gelernt wird, ist nicht gesteuert.

Es fehlt das Bindeglied: die Aufgaben in einer zusammenhängenden Fahrt, in der Fehler Folgen haben. An Bord trennt
man außerdem Navigator und Rudergänger sowie Planung und Durchführung – der Törn vermischt das.

## Entscheidung

Neuer Modus **Szenario** im Kartentisch, neben dem Törn. Der Törn bleibt im Verhalten unverändert.

### Ablauf in Phasen

1. **Planung** (zu Hause): Wegpunkte, je Strecke rwK, MgK, Distanz, ETA; Gefahrenstellen, Mindesttiefe bzw.
   Tidefenster, Ausweichhafen. Ergebnis ist ein **Kursplan**, den der Steuermann übernimmt.
2. **Vor dem Ablegen:** Wetterbericht und Gezeiten des Tages, Abfahrtszeit, Entscheidung „auslaufen?“.
3. **Unterwegs:** Das Boot fährt den Kursplan mit dem *wahren* Wind und Strom (abweichend von der Vorhersage, je
   Vorlage dosiert). Die Zeit läuft im Zeitraffer bis zum nächsten Ereignis. Ereignisse stellen dem Navigator
   Aufgaben: Ort bestätigen (Peilung im Rundumblick), Feuer identifizieren, Koppelort bei Nebel, Strom ermitteln,
   Wasser über der Barre, Entscheidung bei Wetteränderung. Der Steuermann meldet Auffälliges („Tonne 20° weiter an
   Steuerbord als erwartet“, „Echolot flacher als die Karte“) und verlangt Entscheidungen.
4. **Nachbesprechung:** gefahrener gegen geplanten Track, Ortsgenauigkeit über die Zeit, Entscheidungen und ihre
   Folgen. Bewertet wird das Ergebnis (Sicherheitsabstand, Ortsfehler, Ankunft), nicht nur jedes Feld.

### Prüfung der Planung: zwei Stufen

- **Übungsmodus** (Vorgabe): Die Planung wird wie in den Aufgaben je Feld geprüft, bevor es losgeht.
- **Ernstfall** (wählbar): Der Kursplan geht ungeprüft an den Steuermann. Fehler zeigen sich unterwegs in seinen
  Meldungen. Der Navigator kann daraufhin **die Planung korrigieren** (Strecke öffnen, Werte ändern, neuen Kurs
  freigeben); die Nachbesprechung zeigt, welcher Fehler wann aufgefallen ist und wie lange er gewirkt hat.
- Nur grobe Plausibilität wird immer geprüft (z. B. Kurs führt über Land), damit ein Tippfehler nicht die Fahrt
  beendet, bevor sie beginnt.

### Vorlagen

Szenarien sind **handgeschriebene Vorlagen** als TypeScript (wie die Bootsdaten in `model/boats.ts`), keine
Geodaten und daher kein Fall für ADR 0004. Eine Vorlage legt fest: Revier, Start, Ziel (Hafen oder Einstieg auf
See), Ausweichhafen, Tageszeit, Wetterverlauf (z. B. „Nebel ab 15 Uhr“), Abweichung von Wind und Strom,
Schwierigkeit und die vorgesehenen Ereignisse. Details (genaue Werte, Zeitpunkte innerhalb eines Fensters,
Boot) werden zufällig erzeugt.

### Aufbau im Code

- **Fahrkern herauslösen:** Fahrt und Umgebung aus der Klasse `Toern` werden in ein eigenes Modul
  (`karte/fahrt.ts`) verschoben: Router, Zeitschritt mit Abdrift und Strom (`run`), Steuern nach MgK und nach
  Sicht, Wassertiefe und Echolot, Ausguck bei Tag, Nacht und Nebel, Logbuch-Einträge. Der Törn nutzt danach
  diesen Kern; sein Verhalten ändert sich nicht.
- **Szenario:** eigenes Verzeichnis `karte/szenario/` (Phasen, Kursplan, Steuermann, Ereignisse, Vorlagen,
  Nachbesprechung) auf demselben Kern und demselben Rundumblick.
- **Aufgaben im Kontext:** Die Prüflogik aus `lessons.ts` (`check`) wird wiederverwendet. Damit Aufgaben eine
  gegebene Situation bekommen statt sie selbst zu würfeln, erhalten die betroffenen Aufgaben eine zweite
  Erzeugung aus Ort, Kurs und sichtbaren Objekten. Die freien Aufgaben bleiben, wie sie sind.

### Erste Ausbaustufe

Planung mit Kursplan (beide Prüfstufen), Zeitraffer, vier Ereignisse (Wegpunkt erreicht, Kontrollpeilung, Nebel
mit Koppelort, Stromabweichung mit Meldung des Steuermanns), Nachbesprechung, zwei bis drei Vorlagen in der
Dänischen Südsee. Gezeiten-Ereignisse und Entscheidungen zum Ausweichhafen folgen danach.

## Alternativen

- **Törn umbauen statt daneben:** würde den freien Törn verlieren, der für Fortgeschrittene als Sandkasten taugt.
- **Fahrkern duplizieren:** schneller am Anfang, aber zwei Kopien der Fahrphysik laufen auseinander.
- **Szenarien vollständig zufällig erzeugen:** wenig Aufwand pro Szenario, aber keine gezielte Didaktik und
  schwer zu sichern, dass die Ereignisse sinnvoll zusammenpassen.
- **Planung immer prüfen:** einfacher, aber dann haben Planungsfehler nie Folgen, was der eigentliche Gewinn ist.
- **Planung nie prüfen:** für Anfänger frustrierend, weil ein früher Fehler den Rest verdirbt.

## Konsequenzen

- Der Umbau von `toern.ts` ist eine reine Strukturänderung, bei der das Verhalten gleich bleiben muss. Ein
  automatischer Test der Fahrt (fester Zufall, gleicher Track) sollte davor entstehen.
- Änderungen am Fahrkern wirken auf Törn und Szenario zugleich.
- Ereignisse beruhen auf dem Unterschied zwischen wahrem und vermutetem Ort; beide müssen im Zustand getrennt
  geführt werden.
- Abweichungen von Wind und Strom sowie die Toleranzen der Meldungen des Steuermanns sind Faustregeln und
  werden wie üblich als „Modell“ gekennzeichnet.
- Neue Vorlagen kosten Handarbeit, sind dafür didaktisch gezielt.

## Nachtrag: erste Ausbaustufe

- Fahrkern in `karte/fahrt.ts` (Klasse `Fahrt`, Schnittstelle `Bord` für Logbuch und Sicht). Vor und nach dem Umbau
  wurde der Törn mit festem Zufall in 45 Läufen (drei Reviere, Tag, Nacht, Nebel) über die Oberfläche bedient;
  Panel-Text und Kartenebene waren byte-gleich. Ein dauerhafter Test der Fahrt in Node fehlt noch: `reviere.ts`
  liest beim Import `location` und `localStorage`.
- Szenario in `karte/szenario/` mit drei Vorlagen für die Dänische Südsee. Meldungen des Steuermanns: Wegpunkt nach
  Logge, Abweichung von der Linie (über 0,2 sm und eine Peilung um mindestens 8° daneben, Modell), Nebel mit
  Koppelort, Ortskontrolle nach einer festen Zeit, Echolot-Alarm, Ende des Plans ohne Ziel in Sicht.
- Noch offen: Gezeiten-Ereignisse, Entscheidung für den Ausweichhafen, Vorlagen für die Gezeitenreviere.

## Nachtrag: Schema, Hilfen und Strecken auf Sicht

- Je Strecke ein Beschickungsschema (KüG → KdW → BW → rwK → Mw → mwK → Abl → MgK). Im Übungsmodus wird jedes
  ausgefüllte Feld geprüft, ohne den richtigen Wert zu verraten. 📐 bei KdW und BW legt einen Schmierzettel
  (Millimeterpapier, eigener Maßstab) daneben, auf dem Stromdreieck bzw. Abdrift Schritt für Schritt entstehen; die
  Nachbesprechung nennt, wo diese Hilfe genutzt wurde.
- Kurz nacheinander passierte Tonnen (innerhalb von 3 min, höchstens 6) meldet der Ausguck in einer Zeile – im
  Fahrkern, also auch im Törn.
- Kurze Strecken (bis 2 sm, Modell) können „auf Sicht“ geplant werden: Der Steuermann folgt dem Tonnenstrich. Im
  Fahrkern ist das eine dritte Steuerart (`steer.line`): Der Kurs über Grund wird auf der Linie gehalten, gegen den
  wahren Strom vorgehalten und mit der Abdrift beschickt – wer die Tonnen sieht, korrigiert laufend. Im Nebel geht
  das nicht: Der Steuermann verlangt einen Kompasskurs, und die Nachbesprechung wertet die Strecke als Planungsfehler.

## Nachtrag: ETA

- Das Schema geht nach dem MgK weiter: FüG (aus dem Stromdreieck), Fahrzeit = Distanz ÷ FüG, ETA = ETA davor
  (bzw. Abfahrt) + Fahrzeit. Geprüft wird gegen die eigenen Werte; ist eine ETA falsch, wird die nächste nicht
  davon aus geprüft. 🧮 rechnet die Fahrzeit mit der 6-Minuten-Regel vor; das zählt nicht als Hilfe, an Bord rechnet
  man auch mit Rechenscheibe oder Taschenrechner.
- Unterwegs vergleicht der Steuermann am Wegpunkt (nach Logge) die Uhr mit der ETA. Die Nachbesprechung stellt
  jeder ETA die wahre Ankunft gegenüber. Weicht beides ab, setzt der Strom anders als vorhergesagt – die Logge misst
  durchs Wasser.
- Pfeilspitzen der Vektoren stehen am Ende der Linie (Skizze und Lösungszeichnungen der Aufgaben).

## Nachtrag: Willkommen und Demo

- Beim Öffnen des Kartentischs erscheint ein Willkommensfenster (abwählbar, ein Klick auf „Kartentisch“ holt es
  zurück). Es bietet eine Demo an: ein eigenes Beispiel (Ærøskøbing → Søby, nicht in der Auswahl), das sich mit festem
  Zufall selbst vorspielt – Kurs und Distanz mit Kursdreieck und Zirkel messen, Schema, Schmierzettel, ETA, Übergabe,
  Meldungen des Steuermanns, Kreuzpeilung im Rundumblick, Nachbesprechung. Erklärungen lassen sich vor- und
  zurückblättern; die Lesezeit richtet sich nach der Textlänge.
- Die Demo bedient das Szenario über eine schmale Schnittstelle (`Szenario.demo`), die Zeichengeräte über
  `DemoTools` aus der Seite. Ändert sich der Ablauf des Szenarios, muss die Demo mitgezogen werden; der feste Zufall
  (seed) ist so gewählt, dass Abweichungen gemeldet werden und das Boot ankommt.

## Nachtrag: freies Szenario, Wegsuche

- Freies Szenario: Start und Ziel aus Häfen und Einstiegen oder per Klick in die Karte (`Fahrt.pointNear` rastet
  auf freies Wasser ein: 3 m Kartentiefe, im Gezeitenrevier 2 m unter SKN). Dazu Abweichung des Stroms (gering,
  mittel, stark), Nebel und Winddreher. Geht in jedem Revier, auch ohne vorbereitete Vorlagen; im Gezeitenrevier
  wirkt die Abweichung auf den Gezeitenstrom.
- Wegsuche: betonnte Fahrwasser zählen als befahrbar wie beim Fahren (`FAIRWAY_DEPTH`, nur ohne Gezeiten). Gibt es
  mit engen Stellen nur nahe Start und Ziel keinen Weg, sind sie überall erlaubt (weiter fünffach teuer). Damit ist
  Rudkøbing von allen Häfen der Südsee erreichbar; neue Vorlage Marstal → Rudkøbing.
- Planprüfung im Gezeitenrevier: Flachs werden mit der vorausberechneten Höhe der Gezeit und dem angesagten
  Windstau zur ungefähren Uhrzeit an der Stelle geprüft.
- Auf Strecken auf Sicht meldet der Steuermann abnehmende Tiefe nur noch („ich bleibe im Tonnenstrich“), statt
  einen Kompasskurs zu verlangen.
