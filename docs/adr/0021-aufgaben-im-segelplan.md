# 0021 – Aufgaben im Segelplan: bewertet relativ zum besten Trimm

- Status: angenommen
- Datum: 2026-12-11

## Kontext

Der Segelplan hatte nur Experimente (Lage laden, beobachten, Varianten vergleichen). Für die Ausbildung (Plan
`docs/plaene/ausbildung-segelplan.md`) soll man selbst trimmen und dafür bewertet werden. Feste Sollwerte
(„6,2 kn“) veralten bei jeder Änderung an der Physik und passen nur zu einem Boot.

## Entscheidung

- Eigener Reiter **„Aufgaben“** neben den Experimenten (`ui/aufgaben.ts` Daten und Bewertung ohne DOM,
  `ui/aufgabenPanel.ts` Oberfläche). Die Experimente bleiben unverändert.
- Die Lage ist deklarativ: Boot, Wind, Reff und Abweichungen vom Faustregel-Trimm. App und Test rechnen dieselbe
  Lage (`lageZustand`).
- **Bezugswert ist der beste Trimm** für diese Lage, zur Laufzeit im Worker berechnet (`bestTrim`, wie
  „Perfekter Trimm“), mit den Grenzen der Aufgabe: Krängung je Bootstyp, Ruder für alle gleich
  (`model/grenzen.ts`, Faustregel). Gehört Reffen zur Lösung, wird unter allen Reffstufen gesucht. Gehört der Kurs
  dazu (Kreuzen), wird unter einer Liste von Kursen gesucht; dann trimmt das Modell nach jedem Kurswechsel
  automatisch, und die VMG ist der Maßstab.
- Ziele: Telltales (unteres und mittleres Drittel), Fahrt in % des Bestwerts, Krängung, Ruder. Sterne: ★ alle Ziele,
  ★★ ≥ 95 %, ★★★ ≥ 98 % der Bestfahrt; jeder Hinweis kostet einen Stern, „Perfekter Trimm“ zählt wie alle Hinweise.
  Man gibt selbst ab; wer Boot, Wind oder Kurs verändert, kann nicht abgeben.
- Fortschritt lokal unter `segelschule.fortschritt.segelplan` (gemeinsames Schema für alle Seiten der
  Segelschule, `segelschule.fortschritt.<seite>`).
- `npm test` prüft jede Aufgabe: Der Start verfehlt das Ziel und ist kein Treibzustand, der beste Trimm erreicht
  drei Sterne.

## Alternativen

- **Feste Sollwerte je Aufgabe**: einfach, aber brüchig bei jeder Physikänderung.
- **Ziele direkt in den Experimenten**: vermischt Entdecken und Prüfen; die Experimente optimieren den Trimm
  ohnehin selbst.
- **Automatisch beenden, sobald die Ziele erfüllt sind**: verleitet zum Herumprobieren; Abgeben ist bewusster.

## Konsequenzen

- Bewertungen bleiben stimmig, wenn sich die Physik ändert; der Test meldet, wenn eine Aufgabe dadurch kaputt
  oder trivial wird.
- Der Bestwert kostet je Lage ein bis drei Optimierungen im Hintergrund (einige Sekunden); bis dahin zeigt das
  Fahrt-Ziel „wird berechnet“.
- Der Optimierer hält Grenzen nur über eine weiche Strafe ein; für den Bestwert wird deshalb mit etwas Abstand zur
  Grenze optimiert (`bestwertWind`).
