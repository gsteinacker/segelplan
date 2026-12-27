# 0035 – Hafenkino: Belegung des Hafens in drei Stufen, der Weg bleibt frei

- Status: angenommen
- Datum: 2026-12-24

## Kontext

In echten Häfen ist im Sommer oft alles belegt. Dann helfen nur kreative Plätze: ins Päckchen, quer vor die Dalben, an die Traube am
Stegkopf. Echte Belegungsdaten gibt es nicht, und kein Hafen darf durch zusätzliche Boote unbefahrbar werden.

## Entscheidung

- Auswahl „Belegung“ in der Startleiste (nur echte Häfen, dort statt des Seegangs, den es nur im Übungshafen gibt): „viel Platz“ (wie bisher), „voll“, „knallvoll“; in der Adresse als `belegung=voll|knallvoll`.
  Nachtrag 2026-12-27: In der App heißen die Stufen jetzt „leer“, „normal“ und „voll“. Kennungen in Code und Adresse sind geblieben, damit geteilte Links stimmen.
  Voreingestellt ist „normal“ (Kennung `voll`); „leer“ steht als `belegung=leer` in der Adresse. Lektionen laufen weiter im leeren Hafen.
- Reihenfolge beim Bau (`src/hafen/belegung.ts`): Zuerst wird vom Start zu jedem Liegeplatz ein Weg mit möglichst viel Abstand gesucht und
  freigehalten, dann kommen die Boote dazu. Klappbrücken, Schleuse und die Bahnen wartender Boote bleiben ebenfalls frei.
- „Voll“ lässt Box, Kailücke und einzelne Plätze frei. „Knallvoll“ belegt sie; statt Box, Längsseits und Ablegen gibt es „Ins Päckchen“,
  „Quer vor die Dalben“ und „An die Traube am Stegkopf“, je nachdem, was der Hafen hergibt, mindestens eine.
- Höchstens 90 bzw. 200 Boote zusätzlich außerhalb der Boxen, die nächsten am Liegeplatz zuerst (Bildrate).
- Alles ist erfunden und in der App als Modell gekennzeichnet. Lektionen und Übungshafen bleiben unverändert.

## Alternativen

- Boote von Hand setzen: genauer, aber bei über 30 Häfen nicht zu pflegen.
- Boote zufällig streuen und danach prüfen: führt bei engen Häfen zu vielen Fehlversuchen und keiner Garantie.

## Konsequenzen

- Neue Häfen bekommen die Belegung ohne Zutun; `scripts/test-belegung.ts` prüft Wege, Überschneidungen und Aufgaben in jedem Hafen.
- Der Bau eines knallvollen Hafens dauert länger (bis rund 1 s), das Bild zeigt mehr Boote.
