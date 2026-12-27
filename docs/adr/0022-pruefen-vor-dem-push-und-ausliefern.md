# 0022 – Prüfen vor dem Push, Ausliefern mit Rückmeldung, Browser nachts

- Status: angenommen
- Datum: 2026-12-13; Auswahl und Ablauf seit 2026-12-27 nach [ADR 0043](0043-tests-abgrenzen-und-verteilen.md)

## Kontext

Die CI (GitHub, Linux auf Intel, ohne Grafikkarte) brauchte 13–19 min und schlug über Tage fehl, ohne dass
der Code falsch war: Referenzläufe weichen je Prozessor in der letzten Stelle ab, das 3D-Bild ist dort zu langsam
für Bedienung im Bild. Weil die CI die Webseite anstößt (ADR 0006), blieb die Webseite derweil unbemerkt alt.
Getestet wurde zudem nur Chrome; viele nutzen Safari, auch auf dem iPhone.

## Entscheidung

- **Lokal vor dem Push** prüft `scripts/pruefen.ts`, was die Änderung braucht: TypeScript immer, dazu Node-Teile
  und Browser-Tests nach den geänderten Pfaden (`scripts/testplan.ts`; unbekannte Pfade → alles, nur Doku →
  nur TypeScript). Ein Git-Hook (`.githooks/pre-push`, eingerichtet per `npm install`) führt das bei jedem Push aus.
- **`npm run ausliefern`** verbindet Commit und Webseite: prüft, pusht und verfolgt im Hintergrund CI und
  Neubau der Webseite, bis `segelschule/version.json` dort den Commit nennt; meldet sich per Mitteilung (macOS).
- **CI** prüft weiter TypeScript, Build, `npm test` und die Browser-Tests ohne 3D-Bild und Referenzläufe;
  diese (`NUR_LOKAL` in `scripts/testplan.ts`) laufen nur lokal.
- **Nachts** (`browser-nacht.yml`, macOS) lädt `scripts/test-browser.ts` jede Seite im gebauten Stand in
  Chromium, Firefox, WebKit und WebKit als iPhone und prüft die ersten Klicks. Blockiert nichts, Fehler per Mail.

## Alternativen

- Alles in der CI lassen und dort Grafik nachrüsten (GPU-Runner, kostenpflichtig) oder Toleranzen überall:
  langsamer Zyklus, Ursache bleibt die fremde Umgebung.
- Andere Browser bei jedem Push: verlängert jeden Push um Minuten; Unterschiede zwischen Browsern entstehen
  selten durch einzelne Commits.
- Echtes Safari über `safaridriver` statt WebKit aus Playwright: näher am Original, aber nur auf macOS mit
  eingeschaltetem Treiber und eigener Steuerung; WebKit deckt die Engine ab. Kann später ergänzt werden.

## Konsequenzen

- Was die CI nicht mehr prüft, hängt am eigenen Rechner: `git push --no-verify` umgeht die Prüfung bewusst.
- Die Zuordnung nach Pfaden kann etwas übersehen; vor größeren Änderungen `npm run pruefen -- --alles`.
- Neue Browser-Tests in `scripts/test-e2e.ts` gehören in eine Gruppe in `scripts/testplan.ts`.
- Lokal für die Nacht-Tests einmal `npx playwright install` (Browser liegen außerhalb des Repositorys).
