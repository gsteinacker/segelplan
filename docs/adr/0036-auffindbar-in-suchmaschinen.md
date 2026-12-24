# 0036 – Auffindbar in Suchmaschinen

- Status: angenommen
- Datum: 2026-12-24

## Kontext

Drei der fünf Seiten sind Zeichenflächen, deren Text erst das Skript erzeugt. Beschreibung, Überschrift, Vorschaubild
und Sitemap fehlten, und die nachgebauten Häfen standen nirgends als lesbarer Text. `robots.txt` und `sitemap.xml` der
Domain gehören der Auguste-Webseite ([ADR 0006](0006-auslieferung-ueber-auguste-webseite.md)).

## Entscheidung

- Titel, Beschreibung, kanonische Adresse, Vorschaubild und strukturierte Daten stehen in einer Tabelle (`SEITEN` in
  `scripts/seo.ts`). Ein Vite-Plugin setzt sie an der Stelle `<!-- SEO -->` ein; fehlt der Platzhalter, bricht der Build ab.
- Adressen mit Suchparametern (`?hafen=`, `?boot=`) nennen die Seite ohne Parameter als kanonisch.
- Neue statische Seite `/hafenkino/haefen/`: alle Häfen je Revier mit Liegeplatz und Hinweis, jeder Name öffnet den Hafen.
  Sie entsteht beim Bauen aus `PLANS` und `reviere.json` (`scripts/haefenliste.ts`), ein neuer Hafen erscheint von selbst.
- Eigene Sitemap unter `/segelschule/sitemap.xml`.
- Hafenkino und Kartentisch bekommen eine Überschrift für Vorleseprogramme und einen Hinweis für Browser ohne Skript.

## Alternativen

- Eine Seite je Hafen: über 60 fast gleiche Seiten mit wenig Text. Erst sinnvoll, wenn es je Hafen mehr zu erzählen gibt.
- Angaben von Hand in jede HTML-Datei: laufen auseinander.

## Konsequenzen

- Neue Seite: Eintrag in `SEITEN`, Platzhalter im HTML und Eintrag in `vite.config.ts`.
- Suchmaschinen finden die Sitemap erst, wenn die `robots.txt` der Auguste-Webseite sie nennt (`Sitemap:
  https://auguste-von-orust.de/segelschule/sitemap.xml`) oder sie in der Search Console angemeldet ist.
- Ob und wie weit oben die Seiten erscheinen, entscheiden die Suchmaschinen; zugesichert ist damit nichts.
