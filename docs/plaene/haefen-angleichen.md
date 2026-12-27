# Häfen angleichen und Werkzeuge für Assistenten

Stand: 2026-12-27. Festgehalten, nicht begonnen. Ablauf je Hafen: [Einen Hafen ausbauen](../haefen-ausbauen.md).

## Häfen

### Ausbaustand

| Stand | Häfen |
|---|---|
| Ausgebaut (Wege, Hecken, Dächer) | Birkholm, Bagenkop, Korshavn, Lindelse Nor, Lyø; dazu Bäume nach Satellitenkarte: Dyvig, Troense, Thurø Bund, Ærøskøbing, Faaborg (beide) |
| Nur Dächer | Sønderborg Stadthafen |
| Dänemark, noch einfach | Sønderborg Yachthafen, Svendborg (beide), Marstal, Kerteminde, Vordingborg, Nyord, Stubbekøbing, Femø, Vejrø, Omø, Agersø, Dybvig, Karrebæksminde |
| Deutsche Bucht, noch einfach | Norderney, Hörnum, Hooksiel, Greetsiel, Cuxhaven, Borkum, Helgoland |
| Niederlande | Häuser vermessen (3DBAG); Wege, Hecken und Gräben fehlen, lohnt vor allem in Stavoren, Workum, Hindeloopen |
| Adria | Karte gibt kaum Wege und Hecken her; Kronen der Pinien sind noch Vielflächner |

### Bäume je Revier

Zwei verschiedene Dinge: wie ein Baum **aussieht** (gemalte Kronen, ADR 0041) und **wo** Bäume stehen (Satellitenkarte, `baumdecke: true`).

| Revier | Aussehen | Standorte |
|---|---|---|
| Dänische Südsee | gemalt | Satellitenkarte in Dyvig, Troense, Thurø Bund, Ærøskøbing, Faaborg (beide). **Offen:** Sønderborg Yachthafen, Svendborg, Marstal, Kerteminde; Birkholm, Bagenkop, Korshavn, Lindelse Nor und Lyø prüfen |
| Smålandsfahrwasser | gemalt | **offen:** nur eingetragene und erfundene Bäume |
| Deutsche Bucht | gemalt | **offen**, lohnt vor allem in Hooksiel und Greetsiel; auf den Inseln wächst wenig |
| Niederlande | gemalt | **offen**, lohnt in den Orten und an den Kanälen; Watt und Deiche sind kahl |
| Adria | **offen:** Pinien und Macchia sind noch eckige Netze | **offen:** Wald und Gebüsch aus OpenStreetMap, der Rest erfunden |
| Split und Inseln (Entwurf) | wie Adria; Palmen gebaut, Standorte aus OpenStreetMap | wie Adria |

Zuerst **Pinien, Zypressen und Macchia als Bilder** (`src/view/baumbild.ts`, bisher nur ohne `kueste`): Das hilft allen Häfen der Adria und dem neuen Revier
auf einmal. Schirmkrone und offener Stamm der Pinie brauchen eine eigene Vorlage; steil von oben wirken Tafeln flach, in den Buchten mit Hang prüfen.
Danach die Satellitenkarte je Hafen zusammen mit dem übrigen Ausbau (Reihenfolge unten). Vorher und nachher das Tempo messen.

### Reihenfolge

1. **Yachthafen Sønderborg:** Wege, Hecken, Dächer, Bäume nach Satellitenkarte, Hafengebäude nach Fotos. Die Einfahrt ist erledigt; ein Foto davon fehlt noch.
2. **Marstal und Svendborg:** viel besucht, Flachdächer, keine Wege.
3. **Kleine Inselhäfen im Smålandsfahrwasser:** Nyord, Femø, Vejrø, Omø, Agersø. Ländlich, dort bringt die Karte am meisten.
4. **Greetsiel, Hooksiel**, danach die übrige Deutsche Bucht.
5. **Stavoren, Workum, Hindeloopen.**

### Häuserblocks mit Innenhof fehlen

Behoben in Faaborg, Sønderborg, Svendborg, Kerteminde, Vordingborg. Anteil der fehlenden Gebäudefläche anderswo (Zahl der Blocks):
Nyord 8 % (2), Femø 7 % (1), Pula 5 % (4), Marstal 5 % (3), Helgoland 5 % (7), Troense 4 % (3), Dybvig und Vrsar 3 %, Mali Lošinj, Ærøskøbing und
Thurø Bund 2 %, Cuxhaven, Krk, Rab, Karrebæksminde, Greetsiel 1 %. Beheben mit `bloecke: true` und `--nur-bloecke`. Danach prüfen, ob ein Wahrzeichen
doppelt steht (dann `ohne`). In der Adria passen die dänischen Farben der Häuserzeilen nicht, dort braucht es erst eine eigene Palette.

### Molen: Material aus der Karte

Seit 2026-12-27 liest der Import Holz und Breiten ab 50 cm. Bis zu einem neuen Import gilt das nur im Yachthafen Sønderborg. Nachsehen: Wyk (zwei Holz, eine
Beton), Svendborg (eine Beton), Rab (zwei Ziegel), Birkholm und Sønderborg Stadthafen (`molen: 'holz'` für alle Molen, ist das richtig?).

### Für alle

- **Stelle merken und als Link teilen:** Hafen, Boot, Ort, Kurs, Fahrt, Wind und ein Name in der Adresse; das Boot startet dort. Liegt die Stelle an Land, gilt
  der normale Startpunkt, mit Hinweis.
- **Darstellungsstufen:** feiner abstufen, auch wieder aufwärts, Durchgänge der Nachbearbeitung zusammenlegen. Erst nach einer Messung auf einem M1 mit
  richtig umgeschalteter Stufe entscheiden; die Werte vom 2026-12-27 mittags taugen dafür nicht.

## Werkzeuge und Regeln für Assistenten

Aus der Arbeit im Dezember 2026, noch nicht eingebaut:

1. **Messstation aufnehmen** (`scripts/messstation.ts`): liefert den fertigen Bau im WLAN aus, fährt mit 5 kn in den Hafen, misst je Stufe mit frischem
   Laden und legt die Ergebnisse in `.cache/messungen` ab. Nur auf Zuruf starten, danach abschalten.
2. **Ruckelsuche aufnehmen:** Prozessor gebremst, dieselbe Fahrt; meldet jedes Bild, in dem Netze, Texturen oder Grafikprogramme neu entstehen.
3. **Regeln fürs Messen** in `docs/testing.md`: Stufe nur mit dem Knopf der App wechseln (`stage.setQualitaet` allein lässt Boote und Schatten stehen);
   realistisches Tempo; Gerät, Dreiecke und Bildzeit zusammen nennen; ein schneller Rechner sagt nichts über alte Geräte; keine Bilder oder
   Messungen neben einem vollen Testlauf.
4. **Ergänzung für `docs/haefen-ausbauen.md`:** vor dem Nachbauen prüfen, was der Import auslässt (Relationen, `material`, `width`), und jedes neue Bild
   auch vom Wasser aus ansehen.
5. **`scripts/pruefen.ts --help` startet einen vollen Testlauf.** Unbekannte Schalter sollten abgelehnt werden.
6. **Einheitliche Fehlerwörter:** `test-hafen.ts` meldet `ABWEICHUNG`, die Browser-Tests `FEHLER`. Eine Suche nach nur einem übersieht den anderen.
