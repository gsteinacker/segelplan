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
| Niederlande | Häuser vermessen (3DBAG); Wege, Hecken und Gräben im Entwurf `split-entwurf` |
| Adria | Karte gibt kaum Wege und Hecken her |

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

**Aussehen:** an einer Stelle gelöst (`src/view/baumbild.ts`), gilt für alle Häfen. Schirmpinie, Aleppokiefer, Zypresse und Macchia sind im Zweig
`split-entwurf` gebaut; Tempo dort noch messen.

**Standorte:** auch das lässt sich zentral lösen. Statt `baumdecke: true` je Hafen den Schalter umkehren (überall an, Ausnahmen mit Begründung) und die
Satellitenkarte einmal in einem Lauf für alle Häfen einlesen. Danach alle Häfen im Bild durchsehen: Watt, Deiche und Inseln wie Helgoland, Bäume auf Plätzen oder in
Höfen, Obergrenze der Baumzahl. Vorher und nachher Tempo und Größe der Hafendateien vergleichen.

### Büsche, Hecken, Wege, Gräben und Kleinteile

Kommen aus OpenStreetMap über den Schalter `details`, bisher in 10 von 63 Hafendateien (Dänische Südsee). Auch das geht zentral in einem Lauf: Schalter umkehren, Karte
einmal für alle abfragen, alle Häfen im Bild durchsehen. Rund 40 KB je Hafen, zusammen etwa 2 MB (jeder Hafen lädt nur seine eigene Datei). Anders als bei den Bäumen
ändert der Schalter auch Pflaster und Böden. Wo die Karte keine Hecken kennt (Adria, viele Inseln), hilft er nicht. Büsche: Am Mittelmeer steht Macchia nach Satellitenkarte
im Entwurf; im Norden gibt die Satellitenkarte keine her, dort bleiben Flächen aus OpenStreetMap und das Unterholz am Ufer.

### Bisher nicht eingeplant (Durchsicht vom 2026-12-27)

Was einzelne Häfen schon haben und anderswo fehlt, abgeglichen mit Commits, Hafeneinträgen und Plänen. „Lohnt“ ist eine Einschätzung, je Hafen vorher mit
Fotos prüfen.

| Verbesserung | Bisher | Fehlt, lohnt vor allem in |
|---|---|---|
| **Genauere Tiefen draußen** | alle 24 dänischen Häfen (DDM50), 15 niederländische (Rijkswaterstaat) | alle 7 deutschen, noch EMODnet: `scripts/easygsh.ts` schneidet die Ausschnitte (`npx tsx scripts/easygsh.ts`), sobald der Dienst der BAW antwortet; der Import nutzt sie noch nicht |
| **Richtige Dächer in der Deutschen Bucht** (`walmdach`) | 12 dänische Häfen, Niederlande vermessen, Adria | alle 7 deutschen; `walmdach` ist nur für Dänemark abgestimmt, Deutschland braucht eigene Werte |
| **Fähren und alte Holzschiffe am Kai** (`schiffe`) | Faaborg (beide), Split im Entwurf | Svendborg, Marstal, Ærøskøbing (Fähren, Holzschiffe); Enkhuizen, Hoorn (Plattbodenschiffe); Terschelling, Vlieland, Norderney (Fähren); Hvar, Rab |
| **Altstadtpflaster** (`pflaster`) | Faaborg (beide) | Ærøskøbing, Svendborg; Rovinj, Krk, Rab, Trogir, Hvar mit hellem Kalkstein statt Granit |
| **Fachwerk und Schornsteine** (`fachwerk`) | Faaborg (beide) | Ærøskøbing, Troense, Kerteminde |
| **Promenade mit Bäumen und Bänken** (`promenade`) | Sønderborg Stadthafen | Mali Lošinj, Split, Trogir, Hvar mit Palmen; Pula und Rovinj stehen schon in den [Ideen](hafenkino-ideen.md) |
| **Eigene Hausfarben nach Fotos** (`hausfarben`, `einzelhaus`) | ländliche dänische Häfen, einzelne Häuser in Dänemark und Deutschland | alle Häfen der Adria (dort fehlt auch die Palette für Häuserzeilen); Hafengebäude in Norderney, Hooksiel, Borkum, Helgoland |
| **Boote an Kanalufern bei „knallvoll“** (`kanaele`) | Lemmer (beide), Goes, Middelburg | Medemblik, Enkhuizen, Hoorn, Zierikzee, Workum, Stavoren: erst prüfen, wo man wirklich liegen darf |
| **Meeresgrund mit Seegras** | im Entwurf: Dänemark und Adria | Deutsche Bucht und Niederlande bewusst nicht |

**Noch prüfen:** Das Festmachen der Crew ist in allen Häfen durchgespielt, aber nur mit der HR 352.

Vorschlag: zuerst die Tiefen (Sicherheit der Darstellung, auf Grund laufen, wo keine Untiefe ist), dann die Dächer der Deutschen Bucht. Pflaster, Fachwerk,
Schiffe und Farben beim Ausbau des jeweiligen Hafens mitnehmen, nicht als eigene Runde. Jedes davon kostet Dreiecke: vorher und nachher messen.

### Überarbeitung nach Fotos und Beschreibungen

Der Schritt, der am meisten ausmacht, und bisher nur in 12 von 64 Häfen getan: Birkholm, Bagenkop, Korshavn, Lindelse Nor, Lyø, Dyvig, Troense, Thurø Bund,
Ærøskøbing, Faaborg (beide), Sønderborg Stadthafen. In den übrigen 52 sind höchstens einzelne Bauten (Kirchen, Türme, Mühlen) nach Beschreibung gebaut, der
Rest kommt aus der Karte. Split, Trogir und Hvar (Entwurf) gehören noch dazu.

Je Hafen (Ablauf: [Einen Hafen ausbauen](../haefen-ausbauen.md)):

1. Fotos und Luftbilder suchen: Ansteuerung, Blick vom Liegeplatz, Hafenfront, Ort von oben; dazu Hafenhandbuch und Ortsbeschreibung. Nur als Vorlage, Quelle
   und Datum in `docs/data.md`.
2. Neben unsere Bilder aus denselben Blickrichtungen legen und die Unterschiede aufschreiben.
3. Zuerst, was man vom Boot aus sieht: Kaikante, Häuserzeile am Hafen, Hafengebäude, Molen und Stege, Uferbewuchs, Farbe des Wassers. Dann der Ort dahinter.
4. Vorher und nachher Tempo messen, neue Bilder vom Wasser aus ansehen, Ortskundige fragen, wo es sie gibt.

Reihenfolge nach Besuch und Wirkung (Einschätzung): Yachthafen Sønderborg, Marstal, Svendborg (beide); Rovinj, Mali Lošinj, Rab, Krk, Pula; Enkhuizen, Hoorn,
Medemblik, Veere, Zierikzee; Greetsiel, Helgoland, Norderney; danach die übrigen. Neue Häfen bekommen diesen Schritt gleich beim Anlegen.

### Reihenfolge

1. **Yachthafen Sønderborg:** Wege, Hecken, Dächer, Bäume nach Satellitenkarte, Hafengebäude nach Fotos. Die Einfahrt ist erledigt; ein Foto davon fehlt noch.
2. **Marstal und Svendborg:** viel besucht, Flachdächer, keine Wege. Seit 2026-12-28 liegen dort Schiffe und Fähren an ihren Anlegern, dazu Rotes und Gelbes Packhaus und Marstals Häuserblocks. Offen: Fotos der Hafenfront (Hallen und Schuppen sehen noch aus wie Wohnhäuser), Maße der „Bonavista“.
3. **Kleine Inselhäfen im Smålandsfahrwasser:** Nyord, Femø, Vejrø, Omø, Agersø. Ländlich, dort bringt die Karte am meisten.
4. **Greetsiel, Hooksiel**, danach die übrige Deutsche Bucht.
5. **Stavoren, Workum, Hindeloopen.**

### Häuserblocks mit Innenhof fehlen

Behoben in Faaborg, Sønderborg, Svendborg, Kerteminde, Vordingborg. Seit 2026-12-28 auch in den unten genannten Orten außer Helgoland (dort stecken Gebäudeteile ineinander, erst filtern). Anteil der fehlenden Gebäudefläche anderswo (Zahl der Blocks):
Nyord 8 % (2), Femø 7 % (1), Pula 5 % (4), Marstal 5 % (3), Helgoland 5 % (7), Troense 4 % (3), Dybvig und Vrsar 3 %, Mali Lošinj, Ærøskøbing und
Thurø Bund 2 %, Cuxhaven, Krk, Rab, Karrebæksminde, Greetsiel 1 %. Beheben mit `bloecke: true` und `--nur-bloecke`. Danach prüfen, ob ein Wahrzeichen
doppelt steht (dann `ohne`).

### Molen: Material aus der Karte

Seit 2026-12-27 liest der Import Holz und Breiten ab 50 cm. Bis zu einem neuen Import gilt das nur im Yachthafen Sønderborg. Nachsehen: Wyk (zwei Holz, eine
Beton), Svendborg (eine Beton), Rab (zwei Ziegel), Birkholm und Sønderborg Stadthafen (`molen: 'holz'` für alle Molen, ist das richtig?).

### Für alle

- **Pfahlwerk unter den Stegen** (gemeldet 2026-12-27 mit Bild; Stege gebaut am 2026-12-28 in `src/view/pfahlwerk.ts`, offen: Häuser über dem Wasser, Querbalken, Schwimmstege in Häfen ohne Tide über `schwimmstege` je Hafen nach Fotos): Stege und Häuser über dem Wasser liegen wie schwebende Platten, darunter fehlen die Pfähle.
  Feste Stege brauchen Pfahlreihen mit Querbalken, Schwimmstege Führungspfähle, die über das Deck ragen und mit der Tide nicht mitgehen, Häuser über dem Wasser
  einen Pfahlrost. Ob ein Steg fest ist oder schwimmt, nennt die Karte nur teilweise (`floating`), sonst je Hafen nach Fotos. Vorbild im Code: Pfahlwand in
  `src/view/holzmole.ts` (ein Netz für alle Pfähle). Nur Bild, keine neuen Hindernisse; Tempo vorher und nachher in den Häfen mit den meisten Stegen messen.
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
