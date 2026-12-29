# Plan: Trainer erweitern – weitere Abfragen für das Smartphone

Reihenfolge aller offenen Themen: [reihenfolge.md](reihenfolge.md)

- Stand: 2026-12-13
- Geltungsbereich: Kartentisch, Trainer (`src/karte/trainer.ts`, `src/karte/kvr/`, `src/karte/karte.css`)
- Status: Stufe 1 gebaut (2026-12-29), Stufen 2 und 3 offen

## Ziel

Der Trainer ist auf dem Smartphone das Angebot im Hinweis „Der Kartentisch braucht Platz“. Bisher fragt er nur
Kennungen der Feuer und Tonnen nach Karte 1 ab. Er soll weitere prüfungsrelevante Themen (SBF, SKS) abfragen, die
**ohne Karte** auskommen – ohne größere Umbauten, mit Inhalten, die es im Kartentisch schon gibt.

## Ausgangslage

- Vor Stufe 1: `Trainer` kennt `Modus = 'kennung' | 'zeichen'`, je Modus ein Tab. Eine Frage ist
  `{ bild, richtig, optionen, erklaerung, stopp? }` mit vier Antworten; neue Fragetypen brauchen nur einen Tab und
  eine Funktion `xyFrage(): Frage`.
- Das KVR-Buch (`src/karte/kvr/buch.ts`) hat fertige Bilder und Texte, die meisten Bildfunktionen sind aber privat.
- Zähler: `zaehle('trainer', modus, true)` – neue Modi zählen automatisch mit.

## Stufe 1 – gebaut am 2026-12-29

37 Karten in `src/karte/kvr/fragen.ts`: 10 Flaggen, 13 Lichterbilder, 8 Signalkörper, 6 Schallsignale. Jede kommt einmal
dran, bevor sich eine wiederholt. Abweichend vom Plan unten:

- Ablenker, die auch zutreffen könnten, sind je Karte ausgeschlossen, mit Regel im Kommentar. Beispiel: Das zweite Topplicht darf
  auch ein Fahrzeug unter 50 m führen (Regel 23 a ii). Der Selbsttest prüft alle Karten.
- Keine eigene Lichterkarte haben der Segler unter Motor und das Maschinenfahrzeug ohne Fahrt durchs Wasser: Sie sehen aus wie jedes Maschinenfahrzeug.
- Nicht dabei, weil nicht im Katalog: Gong ab 100 m Länge, geschleppte Fahrzeuge, Minenräumer.
- Schall geht auch ohne Ton, als Bildfolge.
- Berichtigt, auch im KVR-Buch: Flagge O (Rot oben außen, Gelb unten am Stock), Topplicht des Trawlers über dem grünen Licht.
- Die Texte in `kartentisch/index.html` und `willkommen.ts` sind unverändert (Punkt I12).

Ursprünglicher Plan:

| Modus | Frage | Quelle | Nötige Änderung |
|---|---|---|---|
| 🚩 Flaggen | Flagge → Bedeutung | `FLAGGEN`, `flaggenBild()` in `kvr/flaggen.ts` | keine, alles exportiert |
| 🚢 Lichter | Lichterbild → Fahrzeug | `FAHRZEUGE` in `kvr/fahrzeuge.ts`, `lichterBild()` in `kvr/buch.ts` | `lichterBild` exportieren |
| ⚫ Signalkörper | Signalkörper am Tag → Fahrzeug | `koerperBild()` in `kvr/buch.ts`, nur Fahrzeuge mit `koerper.length` | `koerperBild` exportieren |
| 🔊 Schall | Tonfolge abspielen → Fahrzeug/Lage | `spiele()` in `kvr/schall.ts`, `schall.text` | Abspielknopf im Bild (Audio auf dem Handy erst nach Tippen); `stopp` für laufenden Ton bedenken |

Hinweise:

- Ablenker sinnvoll wählen: Bei Lichtern zuerst Fahrzeuge mit ähnlichen Farben, bei Schall Fahrzeuge mit gleicher
  Folge ausschließen (mehrere Fahrzeuge teilen „lang – kurz – kurz“; dann nach der Lage fragen statt nach dem
  Fahrzeug, oder gleiche Folgen als eine Antwort zusammenfassen).
- `lichterBild` zeigt nur die Ansicht querab von Stb – für Stufe 1 genügt das.
- Erklärung aus `lichterText()`, `koerperText()`, `schall.text`, ergänzt um `regel`.

## Stufe 2 – mittlerer Aufwand

- **🆘 Notzeichen:** Die 15 Einträge aus `notzeichenTafel()` als exportierte Liste herausziehen (Buchstabe, Bild,
  Text); das Buch baut daraus weiter seine Tafel. Frage: Bild → Bedeutung, oder „Notzeichen ja/nein?“ mit
  Ablenkern, die keine sind.
- **📣 Manöversignale (Regel 34):** kleine Liste anlegen (· Stb, ·· Bb, ··· rückwärts, ····· Zweifel, Überholen im
  engen Fahrwasser, Krümmung); Abspielen mit `spiele()`.

## Stufe 3 – mehr Aufwand, später prüfen

- **Ausweichregeln (Regeln 12–18):** 10–15 handgeschriebene Lagen („Wer weicht aus?“). Skizzenbausteine `boot`,
  `wind`, `svg`, `pfeil` aus `kvr/buch.ts` dafür exportieren oder in ein eigenes Modul `kvr/skizze.ts` verschieben.
- **Lichter nach Aspekt:** dasselbe Fahrzeug von vorn, Bb, Stb, achtern („Was sehe ich, wohin fährt es?“). Logik
  vorhanden (`aspekt()`, `sichtbar()`, `ASPEKT_TEXT` in `kvr/fahrzeuge.ts`); `lichterBild` braucht dafür einen
  Parameter für die Blickrichtung.
- **Beschickung:** rwK ⇄ MgK mit zufälliger Missweisung und `DEVIATION`; Ablenker aus typischen Vorzeichenfehlern.
  Passt nur bedingt zum Antippen von vier Antworten.

## Nicht für das Smartphone

Kartenaufgaben (`lessons.ts`), Tidenrechnung mit den Gezeitenbüchern und Rundumblick brauchen Karte, Platz oder
Rechenleistung – dafür wäre ein echter Umbau nötig.

## Querschnitt

- **Tabs:** Bei mehr als vier Tabs passt `.tr-tabs` nicht mehr in 390 px – umbrechen oder waagerecht scrollen
  (`karte.css`). Alternativ Tabs gruppieren („Seezeichen“ / „KVR“).
- **Quellenhinweis** unten im Trainer je Modus: Karte 1 (IALA Region A) bzw. „nach KVR, Auszug zum Üben“; „nicht
  zur Navigation“ bleibt sichtbar.
- **Texte** mitziehen: `kartentisch/index.html` (Hinweis „braucht Platz“), `willkommen.ts` (Untertitel des
  Trainer-Knopfs), `docs/architecture.md`.

## Tests

- Browser-Test `trainer` in `scripts/test-e2e.ts` je neuem Tab erweitern: vier Antworten, genau eine richtig
  markiert, Breite ≤ 390 px, keine Fehler. Beim Schall-Modus nur prüfen, dass der Knopf da ist (kein Audio im
  Headless-Chrome nötig).
- Beschreibung der Gruppe in `docs/testing.md` anpassen; Gruppe in `scripts/testplan.ts` ist schon vorhanden.

## Abnahme

- Jeder neue Modus ist auf dem Smartphone (390 × 844) ohne waagerechtes Scrollen bedienbar.
- Antworten und Erklärungen stimmen mit dem KVR-Buch überein (gleiche Datenquelle, keine Kopie von Texten).
- `npm run pruefen` grün.
