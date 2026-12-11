# 0020 – Rumpf unter Krängung: Abdrift und Luvgierigkeit nach der Delfter Serie

- Status: angenommen
- Datum: 2026-12-11

## Kontext

Für die Aufgaben im Segelplan soll der Ruderdruck (Luvgierigkeit) eine Grenze sein. Die Nachrechnung zeigte: Die
Ruderlage kam nur aus dem Giermoment der Segel. Der krängende Rumpf trug nichts bei, deshalb blieb das Ruder auch
bei 25–30° Krängung meist unter 4–6°. Das passt nicht zur Erfahrung („hart an der Pinne, das Boot schießt in den
Wind“). Auch die Annahme „breite moderne Rümpfe werden luvgieriger“ ließ sich so weder bestätigen noch widerlegen.

## Entscheidung

`physics/hydro.ts` (`heelHull`) übernimmt drei Effekte aus Keuning & Verwerft, „A new Method for the Prediction of
the Side Force on Keel and Rudder of a Sailing Yacht based on the Results of the Delft Systematic Yacht Hull
Series“, 19. Chesapeake Sailing Yacht Symposium 2009:

1. **Wirkungsverlust von Kiel und Ruder**: cHeel = 1 − 0,382·φ (φ im Bogenmaß). Die Abdrift und die nötige
   Ruderlage steigen entsprechend.
2. **Null-Auftriebs-Driftwinkel** des asymmetrischen, krängenden Rumpfes: β₀ = (0,405 · Bwl/Tc · φ)² in Grad.
   Die Einheit steht in der Arbeit nicht eindeutig; nachgeprüft an deren Abb. 4 (B/T 3, 5,3 und 11 bei 30°).
   Er kommt zur Abdrift hinzu – breite, flache Rümpfe treiben deutlich mehr ab.
3. **Giermoment nach Luv** durch die Krängung. Abgelesen aus den gemessenen Giermomenten (Abb. 9/10, volle Größe,
   Lwl ≈ 10 m) als Zuwachs gegenüber aufrecht, ΔM/(q·Lwl) ≈ 0,15·φ m². Das gilt für den schmalen
   (SYSSER 27) und den breiten Rumpf (SYSSER 33) ähnlich. Übertragen auf andere Längen mit Lwl³.

Alle drei wirken nur in `resistance()` (Abdrift, Ruderlage, Ruderwiderstand) und sind im Modell-Reiter genannt.
Das Hafenkino nutzt `resistance()` nicht und ist nicht betroffen.

## Alternativen

- **Faustregel je Bootstyp** (moderne Rümpfe luvgieriger): keine belastbare Quelle; die Messungen zeigen den
  Zuwachs bei Krängung für schmale und breite Rümpfe ähnlich.
- **Vollständiges Keuning-Verfahren** (Munk-Moment über die Länge, Abwind des Kiels am Ruder): braucht
  Linienriss und Anhänge, die die Bootsdaten nicht haben.
- **Nichts ändern**: Die Ruderlage wäre als Lerngrenze unbrauchbar.

## Konsequenzen

- Ruderlage bei 25° Krängung jetzt etwa 6–10° statt 2–6°; Abdrift 1–4° mehr (breite Rümpfe am meisten).
  Fahrt und Polaren praktisch unverändert (höchstens ±0,2 kn), alle Selbsttests bestehen. Die *Auguste* krängt in
  der Bö 31° statt 29° (Törnbericht 25–30°) – innerhalb der Toleranz des Tests.
- „Was passiert gerade?“ meldet häufiger „luvgierig“ – gewollt.
- Ergebnis zur Ausgangsfrage: Am luvgierigsten sind im Modell die klassischen Boote (HR 352, Fellowship 28),
  nicht die modernen breiten. Die Rudergrenze der Aufgaben ist deshalb für alle Bootstypen gleich
  (`model/grenzen.ts`), nur die Krängungsgrenze hängt vom Typ ab.
- Der Optimierer kennt eine Rudergrenze `WindState.maxHelm` (Strafe ab der Grenze). Sie wird nur von Aufgaben
  gesetzt, „Perfekter Trimm“ und Experimente rechnen wie bisher.
