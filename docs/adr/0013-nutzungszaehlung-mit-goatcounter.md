# 0013 – Nutzungszählung mit GoatCounter

- Status: angenommen
- Datum: 2026-12-11

## Kontext

Wir wollen wissen, welche Apps, Lektionen und Funktionen genutzt werden. Die Auguste-Webseite zählt ihre
Seitenaufrufe bereits mit GoatCounter (`auguste.goatcounter.com`): ohne Cookies, ohne personenbezogene Daten,
in der Datenschutzerklärung beschrieben.

## Entscheidung

- Dieselbe GoatCounter-Seite wie die Webseite; Code in `src/ui/zaehler.ts` (`starteZaehler`, `zaehle`, `zaehleKlick`).
- Nur im Build für die Auguste-Webseite (Modus `auguste`). Lokal, im Dev-Server und in den Tests wird nichts
  geladen und nichts gesendet.
- Seitenaufruf je Seite (Pfad ohne Suchparameter). Ereignisse als Pfad `<app>/<art>/<detail>`:
  - `lektion-start`, `lektion-vorfuehrung`, `lektion-geschafft` (Segelplan, Hafenkino), `aufgabe-start`,
    `aufgabe-geschafft` (Hafenkino, Kartentisch), `toern-start`/`toern-ende`, `szenario-start`/`szenario-ende`,
    `demo`, `revier` (Kartentisch), `schein` (Filter der Aufgabenliste, Kartentisch)
  - `modus` (Segelplan: pro, einfach, kino; Hafenkino: frei, aufgabe, lektion), `hafen` (Hafenkino)
  - `dauer`: sichtbare Zeit der Seite bis zum ersten Verlassen (Tab im Hintergrund oder geschlossen) in Stufen
    (`unter-1-min` … `ueber-60-min`). GoatCounter kennt keine Sitzungen; das ist der nächstbeste Wert.
  - `absturz/<Art>/<Skript:Zeile>` und `absturz/grafik-verloren`, mit eingeschalteten Schaltern als `mit-<Kennung>` (ergänzt 2026-12-27): je Fehler
    einmal, höchstens drei je Seitenaufruf, nur aus eigenen Skripten. Der Fehlertext wird nicht gesendet, er könnte Persönliches enthalten.
  - `klick/menue/<ziel>` und `klick/kachel/<ziel>` für Menü ☰ und Kacheln der Startseite.
- „Geschafft“ zählt je Seitenaufruf höchstens einmal je Lektion bzw. Aufgabe; Vorführungen und die Demo des
  Kartentischs zählen nicht als Szenario.

## Alternativen

- Eigenes Tracking oder ein großer Analysedienst: mehr Daten, aber Cookies, Einwilligung und mehr Pflege.
- Nur Seitenaufrufe: zu wenig, um Lektionen und Funktionen zu bewerten.

## Konsequenzen

- Neue Lektionen, Aufgaben und Modi zählen automatisch über ihre Kennung; neue Ereignisarten über `zaehle()`
  und hier eintragen. Kennungen nicht leichtfertig umbenennen, sonst brechen die Reihen im Dashboard ab.
- Die Datenschutzerklärung der Webseite beschreibt die Zählung; neue Arten von Ereignissen dort nachtragen.
- Die Dauer ist grob: Wer kurz den Tab wechselt, wird mit der Zeit bis dahin gezählt.
