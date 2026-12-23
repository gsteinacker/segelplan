# 0029 – Hafenkino: landestypische Häuser, in den Niederlanden aus 3DBAG

- Status: angenommen
- Datum: 2026-12-23

## Kontext

Alle Häuser sahen gleich aus: sechs Farben nach Zufall, in Dänemark wie in Holland. OpenStreetMap kennt kaum Dachformen, Farben oder Geschosse
(unter 3 % der Häuser). Gewünscht waren Orte, die man wiedererkennt, ohne lange Ladezeiten.

## Entscheidung

- **Stile je Land** im Shader (`src/view/haeuser.ts`), ohne Bilddateien: Dänemark, Kroatien, Niederlande nach Baujahr (vor 1850, bis 1945, danach).
  Der Übungshafen behält die Häuser aus `mauerwerk.ts`.
- Alle Häuser eines Hafens stecken in **zwei Netzen** (Wände, Dächer); Stil und Farbe stehen an den Ecken.
- **3DBAG** (TU Delft, 3DGI; CC BY 4.0) als neue Datenquelle für niederländische Häfen: gemessene Formen, Höhen und Baujahre. Import nach
  ADR 0004 mit `scripts/import-haeuser.ts`; die Datei wird erst beim Öffnen des Hafens geladen. Fehlt sie, stehen dort Häuser aus den Umrissen.
- **Nur Bild:** Kollision und Windabdeckung rechnen weiter mit Umriss und Höhe aus OpenStreetMap. Geschätzte Geschosse ändern das Fahren nicht.

## Alternativen

- Fotos echter Fassaden: viel Handarbeit, große Dateien, Personen im Bild; Google verbietet die Ableitung, Mapillary verlangt Weitergabe
  unter gleicher Lizenz.
- Kachelbare Fotos von Ziegel und Pfannen (Poly Haven, CC0): rund 230 KB, hilft nur aus der Nähe. Zurückgestellt.
- Höhen aus 3DBAG auch für die Windabdeckung: genauer, ändert aber das Fahrverhalten und die abgestimmten Lektionen. Zurückgestellt.

## Konsequenzen

- Bild und Windabdeckung können bei einzelnen Häusern voneinander abweichen.
- Ein neuer niederländischer Hafen braucht nach `import-harbors` auch `import-haeuser` und `gemessen` in `plans/index.ts`; ein neues Land einen Stil
  und einen Eintrag in `BAUWEISE` (`planHarbor.ts`).
- Die Quellenangabe zu 3DBAG steht in diesen Häfen im Bild und muss sichtbar bleiben.
- Farben und Fenster sind Faustregeln. Auf Smartphones ist die Bildrate nicht gemessen.
