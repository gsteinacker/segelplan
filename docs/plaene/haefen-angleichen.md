# Häfen angleichen und Werkzeuge für Assistenten

Stand: 2026-12-28. Einzelheiten zu den Paketen B, F und K in [reihenfolge.md](reihenfolge.md); dort steht auch, was offen und was erledigt ist.
Ablauf je Hafen: [Einen Hafen ausbauen](../haefen-ausbauen.md).

## Häfen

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

Reihenfolge: Paket F in [reihenfolge.md](reihenfolge.md). Neue Häfen bekommen diesen Schritt gleich beim Anlegen.

### Molen: Material aus der Karte

Seit 2026-12-27 liest der Import Holz und Breiten ab 50 cm. Bis zu einem neuen Import gilt das nur im Yachthafen Sønderborg. Nachsehen: Wyk (zwei Holz, eine
Beton), Svendborg (eine Beton), Rab (zwei Ziegel), Birkholm und Sønderborg Stadthafen (`molen: 'holz'` für alle Molen, ist das richtig?).

### Für alle

- **Pfahlwerk unter den Stegen** steht seit 2026-12-28 (`src/view/pfahlwerk.ts`, ein Netz für alle Pfähle). Offen: Häuser über dem Wasser auf Pfahlrost, Querbalken, Schwimmstege in Häfen
  ohne Tide über `schwimmstege` je Hafen nach Fotos. Ob ein Steg fest ist oder schwimmt, nennt die Karte nur teilweise (`floating`).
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
