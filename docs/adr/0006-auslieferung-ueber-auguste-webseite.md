# 0006 – Auslieferung über die Auguste-Webseite

- Status: angenommen (nachträglich dokumentiert)
- Datum: 2026-12-06

## Kontext

Der Segelplan soll unter <https://auguste-von-orust.de/segelplan/> erscheinen, zusammen mit der Jekyll-Webseite
der *Auguste von Orust*, die auf GitHub Pages liegt. Eine Pages-Site kann nur aus einem Repository ausgeliefert werden.

## Entscheidung

- Dieses Repository baut und testet nur (`npm run build:auguste`, `npm test`; Pfade siehe [ADR 0012](0012-eigene-verzeichnisse-und-segelschule.md)).
- Ein Push auf `main` (oder ein manueller Lauf) stößt per `repository_dispatch` (`segelplan-updated`) die
  Action von `gsteinacker/auguste-von-orust` an; diese baut Jekyll und den Segelplan nach `_site/segelplan/`
  und veröffentlicht beides.
- Token: Secret `AUGUSTE_DISPATCH_TOKEN` (fine-grained, Contents read/write auf das Auguste-Repository).
  Fehlt es, wird der Anstoß übersprungen.

## Konsequenzen

- Eine Domain, eine Navigation (`src/ui/siteNav.ts`), kein zweites Hosting.
- Erst der Push auf `main` veröffentlicht; lokale Commits sind unkritisch. Was gepusht wird, ist kurz darauf
  live – der gepushte Stand von `main` muss immer auslieferbar sein (vorher `npm run check` und `npm test`).
- Pfade müssen unter dem Unterpfad funktionieren (relative URLs, `import.meta.env.BASE_URL`).
- Das Token läuft ab und muss erneuert werden; Fehler fallen nur in der CI auf.
- Ergänzt durch [ADR 0022](0022-pruefen-vor-dem-push-und-ausliefern.md): Prüfung vor dem Push, `npm run ausliefern`
  verfolgt den Stand bis auf die Webseite.
