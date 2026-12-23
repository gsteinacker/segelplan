# Hafenkino: offene Ideen

Stand: 2026-12-23. Ideen ohne Termin, sortiert nach Nutzen fürs Lernen. Wird eine angegangen, bekommt sie einen eigenen Plan
und verschwindet hier. Umgesetzt: [Seegang](hafenkino-seegang.md), [Nacht](hafenkino-nacht.md), Crew-Figuren (`src/view/figur.ts`), Sichtkegel gegen
verdeckende Häuser und Bäume (`src/view/sichtkegel.ts`), Leinen auf Slip, Anlegebier-Knopf, Sunbeam 40.

| Idee | Nutzen | Aufwand | Anmerkung |
|---|---|---|---|
| Manöver-Rückblick | hoch | mittel | empfohlen als Nächstes |
| Bewertung von Manövern | hoch | mittel | Nutzerwunsch vom 2026-12-23; baut auf den Aufzeichnungen des Rückblicks auf |
| Leistung auf älteren Smartphones | hoch | klein | erst messen; dringend, sobald jemand Ruckeln meldet |
| Mann über Bord bei Welle | mittel | klein | braucht das Wellenfeld aus dem Seegang-Plan |
| Aufstoppen und Boje bei Welle | mittel | klein | ebenso |
| Kamera nicht unter Deck | mittel | klein | |
| Dämmerung als dritte Tageszeit | offen | offen | offene Frage aus dem Nacht-Plan |
| Kleinteile im Hafen, Segeltuch und Metall | gering | mittel | Fotorealismus, Schritte 5 und 6 |

## Kleine offene Punkte

- **Drehzahl statt Prozent** (Nutzerwunsch vom 2026-12-23): Die Anzeige „Gang voraus 100 %“ ist unschiffig, an Bord liest man die
  Drehzahl ab. Besser etwa „Voraus, 2200 U/min“ mit Leerlaufdrehzahl im Neutral. Braucht je Boot Leerlauf- und Höchstdrehzahl (Datenblatt oder als
  „Modell“ gekennzeichnet) und sollte dem Hebel träge folgen wie der Schub. Betrifft die Anzeige (`src/hafen/main.ts`) und die Prozentangaben in den
  Lektionen („≈ 30 %“, `src/hafen/lessons.ts`), damit beides zusammenpasst.
- **Startleiste** bei rund 1300 px Breite: Die Windstärke bricht um, „Böen“ ist abgeschnitten.
- **iPhone:** Startleiste, Hafenplan und Ladeanzeige sind nur im verkleinerten Browserfenster geprüft, nicht auf einem echten Gerät.
- **Radeffekt der *Auguste*:** Bisher ein Schätzwert. Nach Erfahrung einstellen: Wie weit wandert das Heck beim Rückwärtsgang?
- **Vindö 50 Ketsch:** Die Vorführungen „Kräftedreieck“ und „Muringleine“ schafften es zuletzt nicht; nach der Änderung am
  Ruder bei wenig Fahrt (ADR 0003) nicht neu geprüft. Die Ketsch gehört nicht zu den Testbooten der Lektionen.
- **Sunbeam 40:** Rigg aus Segelflächen und Durchfahrtshöhe abgeleitet; Sprayhood, Bimini und Heckbügel kann das Modell
  noch nicht zeigen, der Wasserpass ist schmaler als auf dem Foto.
- **Kiel unter Motor und unter Segeln** in einem Modell zusammenführen (`OFFEN` in `src/physics/maneuver.ts`). Verändert alle
  Boote und Vorführungen, darum erst, wenn etwas auffällt.

## Manöver-Rückblick

Nach dem Manöver die eigene Fahrt von oben: Spur mit Bootsumrissen alle paar Sekunden, dazu Gas, Ruder und Fahrt, Berührungen
und Leinen als Marken. Man zieht an einer Zeitleiste und sieht, wo es schiefging. Ergänzt die Nachbesprechung, braucht keine
neue Physik. Später denkbar: die Spur der Vorführung zum Vergleich daneben.

## Bewertung von Manövern

Wunsch aus einer Rückmeldung (2026-12-23): Nach dem Anlegen oder Ablegen eine Bewertung des Manövers. Noch nicht ausgearbeitet. Denkbare
Maßstäbe: Berührungen und Aufprallfahrt, Abstand zu Nachbarn, Zahl der Gas- und Ruderstöße, Zeit, Lage am Platz, Reihenfolge der
Leinen. Offen: Punkte, Sterne oder nur Worte, und ob der Maßstab wie im Segelplan (ADR 0021) relativ ist, etwa zur Vorführung.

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
