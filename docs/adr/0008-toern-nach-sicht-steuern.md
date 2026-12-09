# 0008 – Törn: nach Sicht steuern, Nebel als eigene Wetterlage

- Status: angenommen
- Datum: 2026-12-09

## Kontext

Im Törn konnte man nur einen Kompasskurs (MgK) anlegen und die Zeit in Schritten von 10 min bis 1 h vergehen
lassen. Das Boot fuhr dabei verdeckt mit Abdrift und Strom. Für offene Strecken ist das ein gutes Koppel-Training.
In engen Revieren wie dem Svendborgsund ist es aber unbrauchbar: In 10 min fährt man fast eine Seemeile. Es ist
auch nicht wirklichkeitsnah, denn bei Sicht hält man tags auf die Tonnen zu und nachts auf die Feuer. Koppeln ist
vor allem bei Nebel nötig. Das Echolot war nur eine Zahl in der Statuszeile.

## Entscheidung

- Zweite Steuerart „Darauf zuhalten“: Im Rundumblick wird ein Objekt mit dem Peilkompass anvisiert (Tonne, Bake,
  Leuchtfeuer, Landmarke; nachts nur ein Feuer). Das geht nur dort, nicht per Klick in die Karte, denn man muss das
  Ziel sehen. Der Bug zeigt in jedem Zeitschritt auf das Objekt. Abdrift und Strom wirken weiter, deshalb entsteht
  bei Querstrom ein Bogen. Angehalten wird am Objekt (etwa 50 m) oder wenn es außer Sicht gerät (minütlich
  geprüft: Nebel, Kimm, Land davor, Feuersektor). Danach bleibt der zuletzt anliegende Kompasskurs stehen.
- Feinere Zeitschritte (1, 3, 10, 30 min) und „bis Meldung“: höchstens 1 h, Halt bei einer passierten Tonne, am Ziel,
  wenn das Objekt außer Sicht gerät, oder bei Echolot-Alarm.
- Dritte Wetterlage „Nebel“ neben Tag und Nacht. Die Sichtweite liegt zwischen 150 und 400 m (Modell). Sie begrenzt
  den Rundumblick, den Ausguck und das schnelle Peilen in der Karte.
- Das Echolot steht nur im Cockpit (Rundumblick): Tiefe, Verlauf der letzten Viertelstunde, Alarmschwelle, Knopf
  „Lotung“ für das Logbuch.
- Die Nachbesprechung gibt Koppel-Hinweise (Ort stündlich, Peilungen) nur, wenn mindestens 30 min nach Kompass
  gesteuert wurde.

## Alternativen

- Zuhalten per Klick in die Karte: schneller, aber man könnte auf Objekte zuhalten, die man gar nicht sieht.
- Den Strom beim Zuhalten herausrechnen: einfacher, aber man lernt dann nicht, dass man bei Querstrom neben der
  Linie fährt.

## Konsequenzen

Die Sichtbarkeit (`Panorama.sees`) entscheidet jetzt auch darüber, wie gefahren wird. Ändert sich das
Sichtmodell, ändert sich das Fahrverhalten mit. Der Zustand des Törns kennt mit `steer` neben `mgk` eine zweite
Kursquelle. Wer die wahre Kursrichtung braucht, nimmt `trueHead()`.

## Nachtrag: Meldungen des Ausgucks als Standlinien

Meldet der Ausguck bei Tag oder im Nebel Tonnen (Seitenpeilung und geschätzter Abstand) oder eine passierte
Tonne (querab), zeigt die Karte die letzte Meldung als Standlinie: vom Objekt aus die Gegenpeilung, dazu ein
Bogen beim geschätzten Abstand. Zwei Objekte ergeben eine Kreuzpeilung. Gezeichnet werden die gemeldeten Werte
(Seitenpeilung auf 10° gerundet, Abstand geschätzt), nicht die wahren. Nachts gibt es keine Linien, weil man das
Feuer erst selbst bestimmen muss.
