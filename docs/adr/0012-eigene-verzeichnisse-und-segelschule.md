# 0012 – Eigene Verzeichnisse je App und Startseite „Segelschule“

- Status: angenommen
- Datum: 2026-12-10

## Kontext

Bisher lagen alle Seiten unter `/segelplan/` (`index.html`, `hafen.html`, `karte.html`, `hilfe.html`). Hafenkino
und Kartentisch sind inzwischen eigenständige Apps; Adressen wie `/segelplan/karte.html` sind irreführend, und es
fehlt eine Seite, die alle Apps vorstellt.

## Entscheidung

- Jede App bekommt ein eigenes Verzeichnis direkt unter der Domain: `/segelplan/`, `/hafenkino/`, `/kartentisch/`.
- Neue Startseite `/segelschule/` mit je einer Kachel (Bild, kurzer Text) für die drei Apps und die Auguste-Webseite;
  die Tastenhilfe liegt unter `/segelschule/hilfe/` (seit 2026-12-26 nur noch Übersicht, die Hilfe steht je App unter `/<app>/hilfe/`).
- Der Build (`npm run build:auguste`, Vite-Modus `auguste`) erzeugt diese Verzeichnisse für die Wurzel der
  Auguste-Webseite. Skripte und Bilder liegen unter `segelschule/assets/`, weil `assets/` der Webseite gehört.
- Adressen stehen an einer Stelle: `src/ui/links.ts` (`LINKS`, `onAugusteSite()`).
- Die alten Adressen `segelplan/hafen.html`, `segelplan/karte.html` und `segelplan/hilfe.html` bleiben als
  Weiterleitungen erhalten und übernehmen Suchparameter (`?boot=`, `?karte=`) und Anker.
- Die Kachelbilder erzeugt `npm run screenshots` (`scripts/screenshots.ts`); `auguste.jpg` stammt von der Webseite.

## Alternativen

- Alles unter `/segelplan/` lassen: keine Arbeit an der Auslieferung, aber die Adressen passen nicht zu den Apps.
- Gemeinsames Oberverzeichnis `/segelschule/segelplan/` …: längere Adressen ohne Gewinn.

## Konsequenzen

- Die Action der Auguste-Webseite muss den Build in die Wurzel von `_site/` legen statt nach `_site/segelplan/`
  und darf dabei keine Seiten der Webseite überschreiben (Verzeichnisse `segelplan/`, `hafenkino/`,
  `kartentisch/`, `segelschule/` sind reserviert). Ergänzt [ADR 0006](0006-auslieferung-ueber-auguste-webseite.md).
- Links zwischen den Seiten sind absolut (`/kartentisch/`); neue Links immer über `LINKS`.
- Lokal öffnet `npm run dev` die Startseite `/segelschule/`.
- Die Weiterleitungen können entfallen, wenn keine alten Links mehr im Umlauf sind.
