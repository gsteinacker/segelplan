# 0039 – „Was ist neu?“ auf der Startseite

- Status: angenommen
- Datum: 2026-12-26

## Kontext

Die Apps ändern sich mehrmals am Tag, auf der Startseite war davon nichts zu sehen. Gewünscht ist eine Liste der größeren
Neuerungen mit Bildern, die ohne eigenes Drandenken aktuell bleibt. Aus den Commits lässt sie sich nicht erzeugen: Dort
stehen Fehlerbehebungen neben neuen Häfen, und eine Neuerung verteilt sich oft auf viele Commits.

## Entscheidung

- Die Einträge stehen von Hand geschrieben in `src/ui/neues.ts` (bis 2026-12-30 `src/segelschule/neues.ts`; verschoben, weil auch das Hafenkino sie zeigt und Seiten sich nicht gegenseitig importieren, ADR 0001), neueste zuerst, beginnend mit dem Nachtmodus
  (20.12.2026). `scripts/seo.ts` setzt sie beim Bauen als Abschnitt unter die Kacheln der Startseite. Falsche
  Reihenfolge, ungültiges Datum oder ein fehlendes Bild brechen den Build ab.
- Eine gemeinsame Liste mit Angabe der App statt einer je App: Seit dem Nachtmodus betrifft fast alles das Hafenkino.
- Bilder nimmt `npm run screenshots -- neues/<name>` auf, mit fester Lage von Boot und Kamera (`SZENEN`). Sie laden erst, wenn man zu ihnen kommt.
- Die drei neuesten Einträge mit `vorn: true` stehen offen über der Liste (seit 2026-12-27), darunter eine schmale Zeile mit dem Spenden-Knopf. Auf dem Handy hat nur der erste ein Bild.
- Darunter stehen alle übrigen offen, ohne Aufklappen (seit 2026-12-28); der Anker `#neues-alle` bleibt. Die drei vorderen erscheinen in der Liste nicht noch einmal.
- `scripts/neues-pruefen.ts` hält den Push auf, solange zu einem Commit an den Apps nicht entschieden ist, ob er in die Liste
  gehört: Eintrag in `neues.ts` oder Zeile `Neues: nein` in der Commit-Nachricht. Für schon gepushte Commits ohne Angabe
  gibt es `Neues: durchgesehen`.

## Alternativen

- Nur eine Regel in `AGENTS.md`: wird vergessen, und niemand merkt es.
- Liste aus Commit-Nachrichten erzeugen: zu viele, zu technische Einträge, keine Bilder.
- Prüfung in der CI: Sie hielte eine schon gepushte Fehlerbehebung wegen einer fehlenden Notiz von der Webseite fern.

## Konsequenzen

- Jeder Commit an den Apps braucht einen Eintrag oder eine Zeile in der Nachricht.
- Die Prüfung erkennt nur, dass entschieden wurde, nicht ob richtig. Ein Eintrag gilt auch für alle früheren Commits.
- Auf GitHub gemergte Pull Requests laufen nicht durch den Git-Hook; fehlt dort die Angabe, meldet sich erst der nächste Push.
