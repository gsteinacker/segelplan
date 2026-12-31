# Hafenkino-Startseite: Feinschliff (fest eingebaut seit 2026-12-31, früher Schalter `hafenkino-start`)

Rückmeldung des Eigners vom 2026-12-31 zum Prototyp D. Stand der Seite: Leiste „Segelschule Auguste“, „Neu im Hafenkino“,
Reihe „Übungen“, Reihe „Törns“, Reviere, „Zum Üben“. Alles bleibt hinter dem Schalter, bis er entschieden ist.

## 1. Doppelt hohe erste Kachel in „Übungen“

**Befund:** Gibt es eine letzte Fahrt, steht „Weiter“ als große Kachel (206 px) vorn in der Reihe, alle anderen sind 132 px hoch.
Die Reihe wird dadurch doppelt hoch und unten leer.

**Vorschlag:** „Weiter“ ist so hoch wie die anderen Kacheln, aber breiter (etwa anderthalb Kacheln) und bekommt die runde
Abspieltaste. Damit fällt sie auf, ohne die Reihe zu sprengen. Auf dem Telefon bleibt sie die erste Kachel der Reihe.

## 2. Übungen: Enno und Häfen sind zwei Paar Schuhe

**Befund:** In der Reihe stehen „Erste Fahrt“ und Aufgaben in echten Häfen (Anlegen in Korčula, Ankern vor Korshavn).
„Alle ›“ führt aber zu „Was üben wir?“ mit den Übungen von Segellehrer Enno im Übungshafen.

**Variante A – eine gemischte Reihe „Üben“:** wie „Törns“ mit „Neu mischen“. Gemischt werden Enno-Übungen (Skizze statt Foto,
Marke „Mit Enno“) und Aufgaben in Häfen (Foto, Marke „Im Hafen“). Vorn steht immer die nächste noch nicht geschaffte
Enno-Übung. Vorteil: eine Reihe weniger. Nachteil: zwei Arten Kacheln durcheinander, der Fortschritt ist schwer zu sehen.

**Variante B – zwei Reihen (empfohlen):**
- **„Lernen mit Enno“:** Enno stellt sich in einem Satz vor („Dein Segellehrer zeigt dir jedes Manöver Schritt für Schritt
  im Übungshafen“). Danach kommen die Übungen in der Reihenfolge der Themen, die nächste ungeschaffte zuerst, mit
  Sternen und dem Stand „7 von 45 geschafft“. „Alle ›“ führt zu „Was üben wir?“.
- **„Üben in echten Häfen“:** die Aufgaben aus dem Vorrat (Anlegen, Box, Ankern, Muring …) mit „Neu mischen“ wie
  bei den Törns.

„Erste Fahrt im Übungshafen“ steht vorn in „Lernen mit Enno“ und fällt weg, sobald eine Übung geschafft ist.

## 3. „Zum Üben“ unten ist doppelt

**Vorschlag:** Den Abschnitt streichen. Fördeby und die Schleuse erreicht man über „Lernen mit Enno“ und „Was üben wir?“,
„Alle Übungen“ steht schon in der Überschrift der Reihe. Fördeby kommt außerdem als eigene Kachel „Fördeby (erfunden)“
ans Ende der Reviere, damit man dort weiterhin frei fahren kann.

## 4. „Was üben wir?“: Enno erklären, Häfen dazunehmen

**Befund:** Die Themen führen nur zu Enno-Übungen, ohne dass gesagt wird, wer Enno ist.

**Vorschlag:**
- Oben ein Satz mit Enno (Figur wie auf der Themenseite): „Segellehrer Enno zeigt dir jedes Manöver Schritt für Schritt
  im Übungshafen Fördeby. Danach probierst du es in einem echten Hafen.“
- Auf jeder Themenkachel zusätzlich zur Zahl der Enno-Übungen die Zahl der passenden Häfen („4 mit Enno · 12 Häfen“).
- Auf der Themenseite unter Ennos Übungen ein Block **„In echten Häfen“** mit Kacheln aus dem Vorrat, deren Aufgabe
  zum Thema gehört (In die Box → Boxen in Lemmer, Svendborg …). Für „Schleusen“ die Törns durch echte Schleusen: Lemmer
  (Lemstersluis), Enkhuizen (Naviduct), Vlissingen; später weitere. Dafür bekommt `uebungsthemen.ts` je Thema eine
  Liste der Törns oder eine Regel, die sie aus `toerns.ts` findet (Aufgabe oder Hafen mit Schleuse).

## 5. Neuigkeiten: wohin, und wie zurück?

**Befund:** Auf dem Telefon öffnet die Kachel ein Blatt, „Alle Neuigkeiten“ springt in die Segelschule, und von dort
findet man schlecht zurück. Auf dem Rechner ebenso.

**Groß (in `reihenfolge.md`, D7):** Die Liste wird eine eigene Seite `/neues/`, filterbar nach App (`?app=hafenkino`).
Die Segelschule, das Hafenkino, der Kartentisch und der Segelplan verlinken gefiltert darauf. Die Seite merkt sich, woher
man kam, und zeigt oben „‹ Zurück zum Hafenkino“. Bei der Gelegenheit bekommt auch die Segelschule eine Überarbeitung.

**Klein (jetzt):**
- „Alle Neuigkeiten ›“ hängt `?von=hafenkino` an. Die Segelschule zeigt dann über der Liste „‹ Zurück zum Hafenkino“
  und springt gleich zur Liste.
- Auf dem Telefon führt die Kachel gleich zur Liste, wenn es nur eine Neuigkeit gibt. Sonst bleibt das Blatt mit
  fünf Neuigkeiten, weil es ohne Seitenwechsel auskommt.

## 6. Mittelgroße Bildschirme: Leiste schiebt sich ineinander

**Befund:** Zwischen etwa 760 und 1150 px stehen Name, drei Apps mit Unterzeile und die Spende nebeneinander. Texte
überlappen die Nachbarkacheln (Bild des Eigners, rund 750 px breite Leiste).

**Vorschlag:** Drei Stufen statt zwei.
- **Breit (über 1150 px):** wie heute.
- **Mittel (760 bis 1150 px):** Apps ohne Unterzeile, nur Bild und Name, Spende ohne Unterzeile („☕ Unterstützen“).
  Der Name „Segelschule Auguste“ steht ohne „Alle Apps“.
- **Schmal (unter 760 px):** wie heute auf dem Telefon.

Dazu bekommen die Texte `min-width: 0` und Auslassungspunkte, damit nichts mehr über den Rand läuft.

## 7. Farben: stimmiger

**Befund:**
- Die Segelschule, der Segelplan und der Kartentisch sind dunkles Marineblau mit Neon-Cyan (`#33e1ff`).
- Die Startseite des Hafenkinos ist bei Tag hell (Himmelblau bis Sand), mit Petrol für Links (`#07607a`) und einem
  dunklen Block für die Leiste.
- Die Marken haben vier Farben: Gold (Neu), Cyan (Übung), Grün (Erste Fahrt), Dunkel (Törn). Dazu kommt das
  PayPal-Gelb der Spende und Pink für die Häfen auf den Karten.
- Gold, PayPal-Gelb und Neu-Gold liegen nah beieinander, meinen aber Verschiedenes.

**Variante A – „Alles Nacht-Marine“:** Die Startseite des Hafenkinos wird auch bei Tag dunkel wie die Segelschule. Am
stimmigsten mit den anderen Apps, aber das helle, freundliche Tagbild geht verloren, und die Kartenkacheln
werden dunkel.

**Variante B – „Hell und maritim, wenige Farben“:** Die Startseite bleibt bei Tag hell. Es gibt nur zwei Akzente:
**Petrol** für alles Anklickbare (Links, Knöpfe, „Übung“, „Mit Enno“) und **Gold** nur für „Neu“ und „Du bist hier“.
- „Törn“ wird Marine, „Erste Fahrt“ Petrol.
- Die Spende wird ein heller Knopf mit Gold-Rand statt eines PayPal-gelben Blocks.
- Die Leiste der Segelschule wird eine helle Karte mit Marine-Schrift statt eines dunklen Blocks.

**Variante C – „Rahmen aus der Segelschule“ (empfohlen):** Die gemeinsamen Farben stehen in einer Datei
(`src/ui/farben.css`: Marine, Petrol, Cyan, Gold, Sand) und gelten auf allen Seiten.
- **Rahmen:** Kopf und Leiste in Marine mit Gold-Akzent, also das Erkennungszeichen der Segelschule auf allen Seiten.
- **Inhalt:** Das Hafenkino bleibt bei Tag hell. Die Marken folgen Variante B: Petrol für Übung, Marine für Törn,
  Gold für Neu.
- **Spende:** gleiche Form wie in der Segelschule (Knopf mit ☕), dort schon so.
- **Kartenpunkte:** Petrol statt Pink.
- **Ergebnis:** Die Apps sehen nach einer Familie aus, ohne dass das Hafenkino dunkel werden muss.

Zur Entscheidung gibt es von A, B und C je ein Bild in drei Breiten (Tag), von C zusätzlich bei Nacht.

## Stand 2026-12-31

Umgesetzt hinter dem Schalter: 1 (Weiter so hoch wie die Reihe, auf dem Rechner doppelt breit), 2 als Variante B,
3 (statt „Zum Üben“ steht „Segelschule Auguste / Fördeby“ mit Übungshafen und Schleuse am Ende der Reviere), 4 (Enno
oben in „Was üben wir?“, Themen zählen Häfen, Block „In echten Häfen“, bei Schleusen jeder Hafen mit Schleusenkammer),
die kleine Lösung zu 5 (`?von=hafenkino`, Rückweg über der Liste) und 6. Farben: **Variante B „für’s Erste“** bei Tag,
nur auf der neuen Startseite; die Nacht bleibt dunkel wie bisher. Offen: Variante C noch einmal prüfen, wenn die
Segelschule im Zuge von D18 überarbeitet wird.

## Reihenfolge

1. Punkte 6 und 1 (Fehler im Aufbau), danach 3.
2. Punkt 2 als Variante B, mit `?probe=hafenkino-start`. Variante A nur, wenn B nicht überzeugt.
3. Punkt 4.
4. Kleine Lösung zu Punkt 5; die große kommt als D7 in `reihenfolge.md`.
5. Punkt 7: Bilder der drei Varianten, dann die gewählte umsetzen.
