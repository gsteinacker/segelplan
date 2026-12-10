# Hinweise für KI-Assistenten

Segelplan: statische Vite/TypeScript-App mit fünf Seiten in eigenen Verzeichnissen (Startseite `segelschule/`,
Segelplan `segelplan/`, Hafenkino `hafenkino/`, Kartentisch `kartentisch/`, Hilfe `segelschule/hilfe/`; Adressen in
`src/ui/links.ts`, ADR 0012). Einzige Laufzeitabhängigkeit `three`, kein UI-Framework.

## Erst lesen, wenn relevant

- Aufbau, Modulgrenzen, Datenfluss: `docs/architecture.md`
- Geodaten, Import-Skripte, Lizenzen: `docs/data.md`
- Tests: `docs/testing.md`
- Begründete Entscheidungen: `docs/adr/README.md` (Index) – vor Änderungen an Physik, Kartenrenderer,
  Datenimport oder Auslieferung den passenden ADR lesen

## Regeln

- `src/model` und `src/physics` ohne DOM und ohne three.js (laufen im Web Worker und in Node).
- Seiten (`src/segelplan`, `src/hafen`, `src/karte`) importieren sich nicht gegenseitig.
- Geodaten nie zur Laufzeit laden; nur über `scripts/import-*.ts` erzeugen und die JSON einchecken.
  `src/**/plans/*.json` und `src/karte/charts/*.json` sind generiert und sehr groß – nicht lesen, nicht von Hand ändern.
- Faustregeln im Code mit Herkunft kommentieren und in der App als „Modell“ kennzeichnen.
- Quellenangaben (OSM/ODbL, DDM50 und EasyGSH-DB/BAW mit „nicht zur Navigation“) müssen sichtbar bleiben.
- Deutsch in Oberfläche, Kommentaren, Commits und Doku.
- Neue grundlegende Entscheidung → neuer ADR nach `docs/adr/0000-vorlage.md`.

## Vor dem Übergeben

```sh
npm run check      # TypeScript
npm test           # Selbsttests in Node: Physik, Fahrkern je Revier
npm run test:e2e   # Browser-Tests (Chrome) – bei Änderungen am Kartentisch
```

Wie getestet wird, Referenzwerte und bekannte Grenzen: `docs/testing.md`.

Ein Push auf `main` ist kurz darauf live (siehe ADR 0006); Committen ist unkritisch, vor dem Push müssen beide Prüfungen grün sein.
