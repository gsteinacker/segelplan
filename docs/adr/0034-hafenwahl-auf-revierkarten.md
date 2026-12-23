# 0034 – Hafenkino: Hafenwahl auf Revierkarten

- Status: angenommen
- Datum: 2026-12-24

## Kontext

Die Auswahlliste der Häfen wurde mit fast 30 Einträgen aus vier Ländern unübersichtlich, und weitere Häfen sind geplant. Die Liste zeigte auch
nicht, wo ein Hafen liegt.

## Entscheidung

- Der Hafen wird auf einer Karte seines Reviers gewählt (`src/hafen/revierkarte.ts`): je Revier ein Reiter, eine Karte mit Punkten und daneben
  dieselben Häfen als kurze Liste. Die Liste dient auch der Tastatur und Namen, für die auf der Karte kein Platz ist.
- Gegliedert wird nach Revieren, nicht nach Ländern: So passt ein Ausschnitt auf den Bildschirm. Übungshafen und Übungsschleuse stehen davor.
- Die Küste stammt aus OpenStreetMap, stark vereinfacht und eingecheckt (`src/hafen/reviere.json`, `scripts/import-reviere.ts`). Sie wird erst
  beim Öffnen der Auswahl geladen. Quelle und „Nicht zur Navigation“ stehen unter der Karte.

## Alternativen

- Liste nach Ländern gruppiert: einfacher, wird aber mit jedem Hafen länger.
- Eine Karte für ganz Europa zum Zoomen: Die Häfen liegen in kleinen Haufen weit auseinander, man müsste immer zoomen.
- Kartendienst mit Kacheln: lädt Geodaten zur Laufzeit, das schließen unsere Regeln aus.

## Konsequenzen

- Nach jedem neuen Hafen `npx tsx scripts/import-reviere.ts` laufen lassen, sonst fehlt er in der Auswahl; `test-hafen` prüft das.
- Ein Hafen außerhalb der Ausschnitte braucht ein neues Revier in `REVIERE`.
