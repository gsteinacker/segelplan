# 0001 – Statische Multi-Page-App mit Vite, ohne UI-Framework

- Status: angenommen (nachträglich dokumentiert)
- Datum: 2026-12-06

## Kontext

Die Anwendung wird als Unterseite einer statischen Jekyll-Webseite auf GitHub Pages ausgeliefert. Es gibt keinen
Server. Segelplan, Hafenkino und Kartentisch sind eigenständige Werkzeuge mit unterschiedlicher Oberfläche,
teilen aber Boote, Physik und 3D-Darstellung.

## Entscheidung

- Vite mit vier HTML-Einstiegen (`index`, `hafen`, `karte`, `hilfe`); gemeinsamer Code landet automatisch in
  geteilten Chunks.
- TypeScript, einzige Laufzeitabhängigkeit `three`.
- Oberfläche direkt im DOM mit kleinen eigenen Helfern (`src/ui/controls.ts`: `el`, `slider`, `tabs` …),
  kein React/Vue o. Ä.
- Zustand je Seite in `main.ts`; Seiten importieren sich nicht gegenseitig.

## Alternativen

- **Single-Page-App mit Router:** gemeinsamer Zustand wäre leichter, aber jede Seite würde den Code der
  anderen mitladen oder bräuchte Code-Splitting; die Werkzeuge teilen kaum Zustand.
- **UI-Framework:** komfortabler bei komplexen Formularen, aber zusätzliche Abhängigkeit, und die Hauptlast
  liegt ohnehin in three.js, SVG und Rechnung, nicht in der Oberfläche.

## Konsequenzen

- Kleine Bundles, wenig Pflegeaufwand für Abhängigkeiten, läuft überall als statische Dateien.
- Die `main.ts`-Dateien sind groß (Hafenkino ≈ 1 800 Zeilen). Wächst eine Seite weiter, sollte sie in
  Module aufgeteilt werden (wie beim Kartentisch: `tools`, `toern`, `panorama` …).
- Neue Seite: HTML-Datei anlegen und in `vite.config.ts` eintragen, Navigation in `src/ui/siteNav.ts`.
