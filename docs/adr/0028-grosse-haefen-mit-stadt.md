# 0028 – Hafenkino: große Häfen mit Stadt, Bootsfeld und Muringplätzen

- Status: angenommen
- Datum: 2026-12-22

## Kontext

Pula ist der erste Hafen außerhalb Dänemarks: Bucht von 2,6 × 1,8 km, Stadt am Hang, Hunderte Boote, Mittelmeer-Liegeplätze. Der Aufbau der
dänischen Häfen trug das nicht: 411 einzeln gezeichnete Boote brauchten über 30 s bis zum ersten Bild, der Dunst verschluckte die
Stadt nach 700 m, und Boxen mit Dalben gibt es dort nicht.

## Entscheidung

- **Bootsfeld** (`src/view/bootsfeld.ts`) ab 40 Nachbarbooten: alle als einfache Form, je Bootstyp ein Zeichenaufruf; ausgearbeitet nur
  bis 60 m um die Kamera, höchstens 40, je Bild eines neu. (Ausarbeitung seit 2026-12-27 nach ADR 0040.)
- **Stadt** nur fürs Bild: Häuser und Geländehöhen im Plan, ohne Windschutz und Hindernisse. Dunst und Wasserweite je Hafen (`dunst`).
- **Muringplätze** (`liegen: 'muring'`): keine Dalben, Boote mit Heck oder Bug zum Steg, Aufgabe „Rückwärts an die Muring“.
- Wahrzeichen, Flaggen, Untiefen und Bauart stehen in `plans/index.ts`, jeweils mit Herkunft oder dem Vermerk „geschätzt“.

## Alternativen

- Weniger Boote: einfach, aber die Marina wirkte leer.
- Fertige 3D-Modelle für Arena und Kräne: Lizenz und Ladezeit; vereinfachte eigene Formen genügen aus der Ferne.

## Konsequenzen

- Weitere große Häfen brauchen vor allem Daten und einen Eintrag in `plans/index.ts`.
- Ferne Boote wiegen sich nicht; der Wechsel zur ausgearbeiteten Form ist bei 60 m kurz zu sehen.
- Die Schwelle lag zuerst bei 200, dann bei 120. Gemessen brauchten Rovinj (190 Boote) über 30 s, Svendborg und Vlieland (rund 100) über 20 s bis
  zum ersten Bild; mit Bootsfeld sind es 2 bis 4 s. Darum 40. Damit gilt es in fast allen echten Häfen, Boote bis 60 m bleiben ausgearbeitet.
