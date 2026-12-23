# 0031 – Hafenkino: Manöver nach festen Faustregeln bewerten

- Status: angenommen
- Datum: 2026-12-23

## Kontext

Gewünscht war eine Bewertung nach dem An- oder Ablegen. Bisher stand dort nur die Zahl der Berührungen. Offen war der Maßstab: absolut, im
Vergleich zur Vorführung (wie im Segelplan, ADR 0021) oder nur in Worten.

## Entscheidung

- Nach jeder geschafften Aufgabe stehen ein bis drei Sterne, ein Satz und je Punkt eine Zeile mit dem gemessenen Wert (`src/hafen/bewertung.ts`):
  Berührungen, Fahrt auf den letzten 15 m, Lage am Platz, Gangwechsel, Leinen und Schraube, gegebenenfalls Grundberührung.
- **Feste Faustregeln** statt eines Vergleichs: unter 1,5 kn vor dem Platz, Berührung bis 0,3 kn sanft, über 0,6 kn zu hart. Sie sind geschätzt und
  als Modell gekennzeichnet.
- Ein grober Fehler (harter Stoß, aufgelaufen, Leine gerissen oder in der Schraube) lässt höchstens einen Stern zu.
- Die **Zeit** wird genannt, aber nicht bewertet: Wer sich Zeit lässt, macht es richtig.
- Grundlage ist die Aufzeichnung des Rückblicks (`src/hafen/aufzeichnung.ts`). Die Lektionen behalten ihre Nachbesprechung.

## Alternativen

- Vergleich mit der Vorführung: Vorführungen gibt es nur im Übungshafen und nicht für jede Aufgabe.
- Punkte von 0 bis 100: täuschen eine Genauigkeit vor, die Faustregeln nicht haben.
- Zeit bewerten: belohnt Eile.

## Konsequenzen

- Schwierige Bedingungen (viel Wind, enger Hafen) zählen nicht als Entschuldigung; drei Sterne sind dort schwerer.
- Neue Maßstäbe kommen als weitere Zeile dazu; `npm run test:hafen` prüft ein sauberes und ein missglücktes Manöver.
