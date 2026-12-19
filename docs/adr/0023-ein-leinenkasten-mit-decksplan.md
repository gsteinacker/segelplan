# 0023 – Hafenkino: ein Leinenkasten mit Decksplan

- Status: angenommen
- Datum: 2026-12-19

## Kontext

Leinen ließen sich an drei Stellen bedienen: in der Liste im rechten Panel, im Fenster an der angetippten Klampe und
über die Kommandoleiste („Vorleine über!“). Alle drei konnten zugleich offen sein, auf dem Smartphone lagen sie
übereinander. Je Leine gab es „Wer“, „Wohin“ und „umlegen“, für elf Leinen untereinander.

## Entscheidung

- **Ein Kasten** im Steuerstand (`.hs-leinen`): Decksplan, gewählte Leine mit dicht / fieren / los, Crew, „Alle los“.
  Er ersetzt Liste, Klampenfenster und Kommandoleiste. Gewählt ist immer höchstens eine Leine, gleich ob im Plan oder
  an der Klampe im 3D-Bild angetippt; die blauen Ringe an den Festpunkten gehören zu ihr.
- **Decksplan** (`src/hafen/decksplan.ts`) ist ein Schema, kein Abbild des Hafens: Boot von oben, jede Leine mit
  festem Platz und lehrbuchmäßigem Verlauf. Nur die Landseite (Kai an Bb/Stb, Steg vor Bug oder Heck) und der Zustand
  der Leinen und der Crew kommen aus dem Spiel. Wohin eine Leine wirklich geht, zeigt das 3D-Bild.
- **Wohin** = blauen Ring antippen; bei fester Leine heißt das umlegen. **Wer** = Person antippen, gilt für die
  nächste Leine. Ohne Wahl entscheidet die Crew wie bisher.
- **Smartphone:** Segel und Leinen teilen sich einen Platz (Umschalter). Die Tab-Leiste unten entfällt.
- Antrieb, Kräfte und Erklärungen liegen hinter „ⓘ“ (`#right`).

## Alternativen

- Bedienung schwebend an der Klampe: viel freie Sicht, aber auf dem Smartphone liegen die Bugklampen zu eng.
- Kurzliste mit aufklappender Zeile: höher, auf dem Smartphone nur mit seitlichem Wischen.
- Maßstäbliche Draufsicht: in ADR 0019 verworfen, weil sie bei jeder Änderung am Hafen mitgepflegt werden müsste.
  Das gilt für den Decksplan nicht, er kennt den Hafen nicht.

## Konsequenzen

- Neue Leinen brauchen neben `LINE_DEFS` einen Platz in `LAGE` (`decksplan.ts`).
- Vor- und Achterspring gibt es je Seite einmal (`vorspring`/`vorspring2`, `achterspring`/`achterspring2`), immer einander
  gegenüber. Lektionen und Vorführungen nennen nur die erste; als fest zählt jede der beiden (`Mooring.isFast`).
- Lektionstexte nennen „Leine wählen“ und „blauer Ring“ statt „Wohin“ und „umlegen“.
- Kommandos als Wortlaut („Vorleine über!“) stehen nicht mehr auf Knöpfen.
