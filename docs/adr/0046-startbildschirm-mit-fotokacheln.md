# 0046 – Hafenkino: Startbildschirm mit Fotokacheln statt Formular

- Status: vorgeschlagen; hinter dem Schalter `startbild`, für alle aus
- Datum: 2026-12-28

## Kontext

Die Startleiste war für einen Übungshafen und eine Handvoll Boote gemacht. Mit 113 Orten, 14 Booten, Tide, Belegung und 42 Lektionen ist sie ein Formular, das auf dem Telefon den halben Schirm füllt.
Aus vier Entwürfen hat Entwurf D überzeugt: Fotokacheln, alle Reviere auf einen Blick, im Hafen nur eine knappe Leiste.

## Entscheidung

- **Zwei Ebenen.** Der Überblick (`#startbild`) liegt über dem ganzen Bild: letzte Fahrt, Vorschläge, alle Reviere, Suche. Im Hafen steht nur eine Leiste (`#startdock`) mit Ort, Boot, Wind, Tag und Aufgabe.
- **Ein Entwurf, zwei Oberflächen.** Regeln und Regler bleiben in `startleiste.ts`; `startbild.ts` setzt über `aendere` dieselbe `Wahl` und zeigt dieselben Regler an anderer Stelle. So gelten Sperren, Warnungen und
  das Laden der Häfen für beide, und der alte Weg bleibt unverändert, bis der Schalter ausgebaut wird.
- **Wenige Vorschläge aus großem Vorrat.** `toerns.ts` enthält über 100 Törns und Aufgaben, dazu kommen alle Lektionen. Gezeigt werden vier (Telefon) oder sechs; „Neu mischen“ zieht andere und wiederholt erst,
  wenn alles dran war. Eine lange Liste gibt es ausdrücklich nicht. Der Hafentest prüft, dass es jeden Törn gibt.
- **Bilder aus dem Spiel,** aufgenommen mit `scripts/startbilder.ts`, geladen erst, wenn eine Kachel sichtbar wird. Sie sind Fotos des Modells, keine echten; so stimmt das Versprechen mit dem, was man bekommt.
- **Balken der Boote gerechnet,** nicht geschätzt: drei kurze Fahrten im Manövriermodell (`bootsnoten.ts`), als „Modell“ gekennzeichnet.
- **Verdecktes Bild ruht:** Solange der Überblick offen ist, zeichnet die 3D-Szene nicht (`setRuhe`).
- **Zurück führt dorthin, wo man herkam:** Boote, Lektionen und Revier, aus der Leiste geöffnet, schließen in den Hafen, nicht in den Überblick.
- **Tag und Nacht ist eine Taste, kein Fenster.** Beim ersten Wechsel müssen alle Oberflächen neu übersetzt werden, weil sich die Zahl der Lichter ändert (gemessen 4,8 s Stillstand). `stage.vorbereiten`
  erledigt das im Hintergrund, eine Blende mit Mond oder Sonne deckt es ab. Die Tide steht darum im Fenster „Ort“. Erst bei „Leinen los“ umzuschalten hätte die Wartezeit nur verschoben.
- **Links behalten Vorrang:** Wer mit Hafen, Aufgabe oder Stelle in der Adresse kommt, landet direkt dort.

## Folgen

- Letzte Fahrt und zuletzt gefahrene Boote merkt sich der Browser (`hafen.letzte`, `hafen.boote`).
- Ändert sich ein Hafen sichtbar, muss sein Bild neu aufgenommen werden.
- Rund 3,5 MB Bilder mehr in der Auslieferung, je Besuch davon nur die gezeigten.

## Offen

- Datenschutzseite um die beiden Einträge ergänzen, bevor der Schalter für alle umgelegt wird.
- Die Zurück-Taste des Browsers verlässt die Seite, statt eine Ebene zurückzugehen.
