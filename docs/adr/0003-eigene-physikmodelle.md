# 0003 – Eigene Physikmodelle mit Selbsttest statt Bibliotheken

- Status: angenommen (nachträglich dokumentiert)
- Datum: 2026-12-06

## Kontext

Ziel ist ein im Browser interaktiv laufender, erklärbarer Simulator: Man soll sehen, *warum* ein Trimm wirkt.
Fertige CFD- oder Physik-Engines sind entweder zu schwer für den Browser oder kennen weder Segel noch
Rumpfhydrodynamik.

## Entscheidung

- Segel: Wirbelgitter-Verfahren (VLM) mit allen Segeln gemeinsam, Windgradient, Krängung, Spiegelung an der
  Wasseroberfläche.
- Gleichgewicht (VPP), Rumpfwiderstand nach ITTC-57 und Froude-Zahl, Kiel als Tragflügel.
- Hafen: eigenes Manövriermodell mit 3 Freiheitsgraden, hydrodynamischen Massen, Propeller, Radeffekt,
  Leinen und Fendern.
- Was physikalisch nicht modelliert ist (Ablösung, Killen, Wirkung einzelner Trimmleinen, Windabdeckung,
  Bugstrahlruder …), ist **Faustregel**: im Code mit Herkunft kommentiert und in der App als „Modell“ gekennzeichnet.
- `npm test` (`scripts/test-physics.ts`) prüft gegen Theorie (ebene Platte), gegen reale Daten (Polare der
  Vindö 50, Lateralplan der *Auguste* nach Törnberichten) und auf Plausibilität (Fahrt, Drehkreis, Radeffekt,
  Windversatz). Läuft in der CI.

## Konsequenzen

- Volle Kontrolle und Erklärbarkeit, geringe Rechenzeit.
- Änderungen an der Physik müssen `npm test` bestehen; ändern sich Referenzwerte, gehört die Begründung in den Commit.
- Unbekannte Bootsdaten (Motorleistung, Drehsinn) werden geschätzt; Korrekturfaktoren je Boot über `hull.manoeuvre`.
- Doppelruder (`hull.doppelruder`) stehen außerhalb des Schraubenstrahls und wirken nur mit Fahrt. Lektionen, die den Strahl
  brauchen, tragen `strahl: true` und sind mit solchen Booten gesperrt.
- Ist ein Riss bekannt, ersetzt die abgelesene Kiellänge (`hull.kielSehne`) die Faustregel je Kielart (HR 352: 3,7 m statt 2,2 m,
  Drehkreis 18 m statt 11 m); je länger der Kiel, desto stärker bremst er das Drehen auf der Stelle.
- Saildrive (`hull.saildrive`): halber Radeffekt und Propeller dicht hinter dem Kiel (Faustregel). Die Lektion „Radeffekt“ ist damit gesperrt.
