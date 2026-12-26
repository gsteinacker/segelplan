# Plan: Törn ablösen – Funktionen ins Szenario überführen

Reihenfolge aller offenen Themen: [reihenfolge.md](reihenfolge.md)

- Stand: 2026-12-12
- Geltungsbereich: Kartentisch (`src/karte/toern.ts`, `src/karte/szenario/`, `src/karte/fahrt.ts`, `src/karte/app.ts`)
- Status: offen
- Bezug: ADR 0008 (Törn nach Sicht steuern), ADR 0010 (Szenarien mit Navigator und Steuermann), ADR 0016 (Pilotage)

## Ziel

Der Törn-Modus (`⛵ Törn`, Taste T) soll entfallen. Das Szenario ist der eine Modus zum Fahren. Vorher wandert alles
ins Szenario, was es nur im Törn gibt, damit keine Funktion verloren geht.

## Ausgangslage

Beide Modi nutzen den Fahrkern `fahrt.ts` (Trip, `run`, Peilen, Ausguck, Echolot, Diagnose der Beschickung). Der
Törn ist eine freie Fahrt mit Logbuch: Man legt selbst einen MgK an oder hält auf ein Objekt zu und lässt die Zeit
vergehen. Das Szenario hat Phasen (Planung, Ablegen, Fahrt, Nachbesprechung) und einen Steuermann, der sich meldet.

### Im Szenario schon gleichwertig oder besser (nichts zu tun)

- Briefing mit Boot, Wind, Strom, Wasserstand und Gezeiten
- Logbuch, Lotung, Echolot mit Verlauf und Alarm
- Peilung in der Karte (`peilKarte`) und mit dem Peilkompass im Rundumblick, Fernglas
- Orte nach Art (KO, GO, Ob) mit Symbol
- Beschickung: Das Szenario hat das volle Schema. Es ersetzt das Feld „aus der Karte“ im Törn (KüG, KdW oder rwK)
- Nebel, der unterwegs aufzieht (über die Vorlage)
- Nachbesprechung mit wahrem Track, Stundenmarken, Fehlervektoren und Grundberührung samt Gezeitenrechnung
- Radar folgt der Lage des Boots (`fahrtLage()` in `app.ts`)
- Freies Szenario mit eigenem Start und Ziel, auch von See (nur nicht von See nach See)

## Lücken: gibt es nur im Törn

### 1. Sicht bei Tag, Nacht oder Nebel ab Start (Priorität hoch)

**Heute im Törn:** Die Umschaltung `☀️ Tag / 🌙 Nacht / 🌫️ Nebel` in der Kopfleiste (`dayNight`, `toern.setWeather`).
`Fahrt.create(boot, sicht)` setzt `T.night` bzw. `T.fog`. Bei Nacht:

- schaltet der Kartentisch auf Rotlicht (`host.setNight`)
- liefert der Rundumblick `night: () => !!trip.night`; die Feuer blinken dort im Takt ihrer Kennung
- meldet der Ausguck nur Feuer mit Farbe und Seitenpeilung, ohne Namen (`Fahrt.lookoutNight`). Die Feuer heißen
  L1, L2 … (`T.lights`, `T.sighted`)
- gibt es eine Schnellpeilung je Feuer über die Knöpfe „🔭 L1 …“ (`bearLight`, missweisend mit ±1° Streuung)
- funktioniert „🎯 Peilen“ in der Karte nicht (Hinweis: erst ins Cockpit)
- zeichnet die Karte gepeilte Objekte erst in der Nachbesprechung (`blind`)
- listet die Nachbesprechung „Gesichtete Feuer“ mit Namen und Position (Auflösung von L1 …)
- erklärt das Briefing die Nachtfahrt

**Im Szenario:** `szenario.ts` setzt den Rundumblick fest auf `night: () => false`, und `f.create` wird immer mit
`'tag'` aufgerufen. Nebel gibt es nur unterwegs (`fogAt`).

**Anforderungen**

- `Vorlage` bekommt das optionale Feld `sicht?: 'tag' | 'nacht' | 'nebel'` (Standard: `'tag'`). Das freie Szenario
  bekommt dafür eine Auswahl
- `begin()` reicht die Sicht an `f.create` durch. Bei Nacht oder Nebel ab Start wirkt der Nebel aus der Vorlage
  (`nebel.ab`) nicht zusätzlich
- Nacht: Rotlicht an, solange das Szenario offen ist und die Fahrt läuft; aus bei `hide()`, bei der
  Nachbesprechung (nach Wahl) und beim Zurücksetzen. `SzenarioHost` bekommt `setNight(on)`
- Der Rundumblick bekommt `night: () => !!this.T?.night`
- Der Ausguck meldet bei Nacht Feuer wie im Törn, mit den Knöpfen „🔭 L…“ für die Schnellpeilung. „🎯 Peilen“ in der
  Karte ist bei Nacht gesperrt
- Meldungen des Steuermanns bei Nacht: Bei der Abweichung und bei „auf Sicht dem Tonnenstrich“ gelten nur Feuer.
  Unbeleuchtete Tonnen sieht er nicht. Wer bei Nacht eine Strecke „auf Sicht“ plant, wird wie im Nebel nach einem
  Kompasskurs gefragt, außer der Tonnenstrich ist befeuert
- In der Planungsprüfung (Übungsmodus) gibt es einen Hinweis, wenn bei Nacht eine Leitmarke oder Abbiegemarke
  der Pilotage kein Feuer hat
- Die Nachbesprechung listet „Gesichtete Feuer“ (Code aus `toern.finish` übernehmen)
- Briefing-Texte für Nacht und Nebel aus `toern.renderBrief` übernehmen
- Neue Vorlagen: mindestens eine Nachtfahrt je Revier mit guter Befeuerung und eine Nebelfahrt ab Start
- Die Kopfleisten-Umschaltung Tag/Nacht/Nebel entfällt oder setzt nur noch die Sicht für das freie Szenario. Zu
  entscheiden: Die Sicht ist Teil des Szenarios, deshalb ist die Auswahl im Panel klarer

**Akzeptanzkriterien**

- Eine Nachtvorlage startet mit Rotlicht. Im Rundumblick blinken die Feuer, der Ausguck meldet L1 …, und L1 lässt
  sich peilen
- Die Nachbesprechung einer Nachtfahrt zeigt, welches Feuer L1 … war
- Eine Nebelvorlage ab Start: Der Ausguck meldet nur, was innerhalb der Sichtweite liegt
- Szenarien bei Tag verhalten sich wie bisher (Selbsttests und E2E unverändert grün)

### 2. Ausguck-Meldungen bei Tag als Standlinien (Priorität hoch)

**Heute im Törn:** Beim Öffnen des Cockpits meldet der Ausguck die Tonnen in Sicht (bis etwa 1 sm, im Nebel bis zur
Sichtweite), jeweils mit Seitenpeilung vom Bug und geschätztem Abstand (`Fahrt.lookoutDay`). Ins Logbuch kommt ein
Eintrag mit `seen` und `lines`. Die Karte zeigt die gemeldeten Tonnen als T1, T2 … und für die letzte Meldung je
Objekt eine Standlinie: Gegenpeilung gestrichelt plus Abstandsbogen und Beschriftung „rw · kbl“ (`sightLine`). Zwei
Objekte ergeben eine Kreuzpeilung.

**Im Szenario:** Es gibt einen Rundumblick, aber keine Meldung des Ausgucks und keine Standlinien.

**Anforderungen**

- Beim Öffnen des Rundumblicks (Knopf „👀 Rundumblick“, Taste C) meldet der Ausguck wie im Törn. Optional gibt es
  einen eigenen Knopf „Ausguck fragen“, damit der Rundumblick nicht jedes Mal ins Logbuch schreibt
- `sightLine` und das Zeichnen von T1 … aus `toern.draw` ins Szenario übernehmen. Besser: als gemeinsame
  Zeichenhilfe nach `fahrt.ts` oder in eine neue Datei `src/karte/standlinie.ts` legen (DOM/SVG gehört nicht in
  `src/model`)
- Standlinien nur während der Fahrt zeigen, in der Nachbesprechung nicht
- Bei Nacht gilt stattdessen Punkt 1

**Akzeptanzkriterien**

- Mit zwei Tonnen in Sicht entstehen zwei Standlinien mit Abstandsbogen. Ein Ort, der dort eingetragen wird,
  liegt in der Nachbesprechung nahe am wahren Ort

### 3. „Darauf zuhalten“ (Priorität mittel)

**Heute im Törn:** Im Rundumblick mit dem Peilkompass ein Objekt anvisieren, dann „Darauf zuhalten“
(`Panorama.onSteer` → `steerTo`). `T.steer = { p, m, label }`: Der Rudergänger korrigiert laufend, nur der Strom
versetzt noch. Angehalten wird, wenn das Objekt erreicht ist oder außer Sicht gerät; dann übernimmt er den zuletzt
anliegenden Kurs als MgK. Die Statuszeile zeigt „Kurs auf … (liegt an …)“. Die Nachbesprechung zählt Zeit nach Kompass
(`mgkMin`) getrennt von Zeit nach Sicht.

**Im Szenario:** Es gibt Kompasskurs, „auf Sicht“ im Tonnenstrich und Leitlinien (Pilotage, `T.steer.line`), aber
kein Zuhalten auf ein frei gewähltes Objekt während der Fahrt.

**Anforderungen**

- Im Rundumblick des Szenarios `onSteer` anbieten. Der Steuermann bestätigt: „Halte auf … zu.“ Das ist eine neue
  Antwort auf eine offene Meldung oder eine eigene Anweisung
- Ist das Ziel erreicht oder außer Sicht, meldet sich der Steuermann (neue `AufgabeArt`, z. B. `'zuhalten'`) und
  fragt nach dem nächsten Kurs
- Mit Pilotage verträglich: Zuhalten ersetzt eine aktive Leitlinie, „↩ Leitlinie wieder aufnehmen“ bleibt möglich
- Bei Nacht nur auf Feuer, im Nebel nur innerhalb der Sichtweite (das liefert `pano.sees` bereits)

**Akzeptanzkriterien**

- Zuhalten auf eine Tonne bei Querstrom führt auf einem gekrümmten Track (Hundekurve) zur Tonne. Danach meldet sich
  der Steuermann

### 4. Bootswahl (Priorität mittel)

**Heute im Törn:** Eine Auswahl `BOATS` (Name, Tiefgang) im Panel. Ein frischer Törn beginnt gleich mit dem neuen
Boot, ein laufender bleibt.

**Im Szenario:** `f.create('mittel', …)` ist fest verdrahtet.

**Anforderungen**

- Bootsauswahl in der Vorlagenwahl (Phase `wahl`), gemerkt für das nächste Szenario
- Optional `Vorlage.boot?: BoatId`, um ein Boot vorzugeben (z. B. Tiefgang als Kern der Aufgabe). Ist ein Boot
  vorgegeben, ist die Auswahl gesperrt und das Briefing nennt es
- Die Prüfung auf Flachs (`findGefahren`, Prüfung der Strecken) nutzt bereits `T.draft`, das gilt es aber zu
  kontrollieren
- `zaehle('szenario-start', …)` um das Boot ergänzen, wenn sinnvoll

### 5. Prüfung des Verkehrstrennungsgebiets in der Nachbesprechung (Priorität mittel)

**Heute im Törn:** `checkTss(data.tss, proj, track)` aus `vtg.ts` liefert Hinweise (Queren nicht rechtwinklig, in
Gegenrichtung gefahren …), die in der Nachbesprechung stehen.

**Im Szenario:** Diese Prüfung fehlt.

**Anforderungen**

- In der Nachbesprechung des Szenarios `checkTss` auf `T.track` anwenden, wenn `data.tss` vorhanden ist
- Wünschenswert: dieselbe Prüfung im Übungsmodus schon auf die geplante Route (Wegpunkte) vor dem Ablegen

### 6. Hilfe: gepeiltes Objekt zeigen (Priorität niedrig)

**Heute im Törn:** Ein Shift-Klick auf eine Peilung im Logbuch oder `onReveal` im Rundumblick zeigt das Objekt in
der Karte: Ring, Name und eine gestrichelte Linie vom Boot (`reveal`, `revealed` in `draw`).

**Anforderungen**

- Im Szenario dasselbe für Peilungs-Einträge und im Rundumblick
- Im Ernstfall-Modus abgeschaltet oder in der Nachbesprechung als „Hilfe genutzt“ vermerkt, wie die Skizzen

## Teilweise vorhanden – abgleichen

### 7. Zufälliges Szenario (Priorität niedrig)

**Heute im Törn:** „Neuer Törn“ würfelt eine fahrbare Strecke im Revier zwischen zwei Ansteuerungen (auch von See),
deren Länge in `revier.toernNm` liegt (`Fahrt.create` ohne `from` und `to`).

**Anforderungen**

- In der Vorlagenwahl einen Eintrag „🎲 Zufällig“: zufälliges Paar wie im Törn, Strom zufällig gering bis mittel,
  Sicht nach Auswahl
- Damit bleibt `toernNm` in `RevierDef` (eventuell umbenennen in `zufallNm`)

### 8. Hinweise in der Nachbesprechung (Priorität mittel)

Diese Hinweise aus `toern.finish` mit denen des Szenarios abgleichen und übernehmen, was fehlt:

- Kein Ort im Logbuch oder die längste Zeit ohne Ort über 65 min (nur bei überwiegend Kompasskurs; `T.mgkMin >= 30`)
- Kein Ort trotz Fahrt nach Sicht über 30 min: Ein Ort bei Sicht ist der Startpunkt fürs Koppeln, falls Nebel aufzieht
- Keine Peilung genommen
- Im Nebel: Lotung mit der Karte vergleichen oder einer Tiefenlinie folgen
- Grundberührung ohne Gezeiten bei niedrigem Wasserstand: Mindest-Kartentiefe = Tiefgang + Sicherheitsabstand −
  Wasserstand
- Größte Abweichung mit Uhrzeit; Lob, wenn alle Orte innerhalb von 0,3 sm lagen
- Kennzahlen: Fahrzeit, Logge, Anzahl Orte und Peilungen, Zeit nach Kompass, mittlere und größte Abweichung

### 9. Routenvorschlag in der Nachbesprechung (Priorität niedrig)

**Heute im Törn:** Die Nachbesprechung zeigt grün gestrichelt `T.route` als sichere Route (überall mindestens
`T.minDepth` Kartentiefe).

**Im Szenario:** `T.route` dient nur zur Gefahrensuche und zur Vorführung. Gezeichnet wird er nicht.

**Anforderung:** Wahlweise in der Nachbesprechung einblenden, mit Legende. Im Szenario ist er weniger wichtig, weil
die eigene Planung im Mittelpunkt steht.

## Entfernen des Törns (nach Punkt 1 bis 5)

- `src/karte/toern.ts` löschen
- `src/karte/app.ts`: `Toern`, `setToern`, `toernToggle`, `syncToern` und Taste T entfernen. Cockpit-Menü (Ausguck,
  Fernglas, Peilkompass, Tasten C, G, P) und die Umschaltung Tag/Nacht/Nebel ans Szenario binden oder streichen.
  `fahrtLage()` vereinfachen. Tastenhilfe und Tooltips anpassen
- `src/karte/willkommen.ts`: Eintrag und Knopf „Törn“ entfernen; Text „planst ganze Törns“ anpassen
- `src/karte/karte.css`: Abschnitt „Törn“ (`.toern-panel`) entfernen bzw. gemeinsame Klassen `t-*` behalten, die das
  Szenario nutzt (`t-log`, `t-status`, `t-tips`, `t-stats` …)
- `src/karte/fahrt.ts`: Kommentare „Törn“ anpassen; Zufallsauswahl nur behalten, wenn Punkt 7 umgesetzt ist
- Zählung: `toern-start` und `toern-ende` entfallen (GoatCounter, ADR 0013)
- Tests: Selbsttests des Fahrkerns je Revier bleiben; E2E-Tests für den Törn entfernen bzw. auf das Szenario
  umstellen (`docs/testing.md`)
- Hilfe-Seite (`segelschule/hilfe/`) und `docs/architecture.md` anpassen
- Neuer ADR „Törn im Szenario aufgegangen“; er ersetzt ADR 0008 teilweise (das Steuern nach Sicht lebt im Szenario
  weiter). In ADR 0008 den Status anpassen

## Reihenfolge

1. Sicht Tag/Nacht/Nebel in Vorlagen und im freien Szenario (Punkt 1), dazu Nacht- und Nebelvorlagen
2. Ausguck-Meldungen mit Standlinien (Punkt 2)
3. Prüfung des Verkehrstrennungsgebiets und die fehlenden Hinweise der Nachbesprechung (Punkte 5 und 8)
4. Bootswahl (Punkt 4)
5. Darauf zuhalten (Punkt 3)
6. Hilfe, zufälliges Szenario und Routenvorschlag (Punkte 6, 7 und 9) – optional
7. Törn entfernen

Vor jeder Übergabe: `npm run check`, `npm test`, `npm run test:e2e`.
