# 0045 – Hafenkino: Ausleger an Schwimmstegen, die niemanden tragen

- Status: angenommen; die Lektion dazu steckt hinter dem Schalter `schwimmsteg`, für alle aus
- Datum: 2026-12-28

## Kontext

Boxen haben bisher Dalben oder Muring. An vielen Schwimmstegen liegen stattdessen Ausleger zwischen den Booten, oft so schmal, dass man nicht darauf gehen kann.
Bisher galt jeder Steg als begehbar: Die Crew stieg überall über, wo Land näher als ein Meter war. Ein solcher Ausleger wäre damit falsch dargestellt.

## Entscheidung

- **Der Ausleger ist ein Hindernis, aber kein Land.** Er steht in `obstacles`, nicht in `land`. Damit steigt die Crew nie auf ihn, ohne dass die Übersteige-Logik ihn kennen muss.
  Ein begehbarer Fingersteg bleibt ein gewöhnlicher Steg.
- **Festpunkt an der Spitze: der Bügel** (`kind: 'buegel'`). Er wird wie eine Mooringboje vom Boot aus aufgenommen (Bootshaken, 2 m, höchstens 0,7 kn) und liegt auf Slip.
  Die Crew geht dafür an der Bordwand entlang zur nächsten Stelle, denn der Bügel liegt meist neben der Mitte des Boots.
- **Welche Leine wohin:** Mittelleine, Springs und die Leine vom Ende, das vom Steg weg zeigt, gehen zum Bügel. Am anderen Ende steigt die Crew auf den Hauptsteg.
- **Er gibt nach:** `weich` an einem Hindernis lässt nur 30 % der Federkraft eines Kais wirken (geschätzt, Modell). Der Ausleger bewegt sich im Bild nicht.
- **Maße:** 62 % der Bootslänge, mindestens 5 m, ein halber Meter breit, je zwei Boote zwischen zwei Auslegern (Richtwerte).
- **Eigener Übungssteg** statt Umbau des Übungshafens: Lektionen und Vorführungen dort sind auf die Dalben abgestimmt.

## Folgen

- Lektion „Box mit schmalem Ausleger“: eine Leine auf den Bügel, eindampfen, dann über den Bug. Der Wind drückt vom Ausleger weg.
- Echte Häfen können `ausleger` und `buegel` nutzen; ihre Lage kommt aus Fotos und Hafenplänen, OpenStreetMap nennt die Tragfähigkeit nicht.

- Erster echter Hafen: Bockholmwik (`ausleger: true`), hinter demselben Schalter; ausgeschaltet liegen dort Dalben.

## Offen

- Darf die Crew auch danebentreten (nasse Füße als Spaß)? Bisher weigert sie sich nur.
- Rückwärts in die Box mit Ausleger und ein Ausleger auf der falschen Seite als weitere Übungen.
