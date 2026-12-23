# 0030 – Hafenkino: Hafenpläne erst bei Bedarf laden

- Status: angenommen
- Datum: 2026-12-23

## Kontext

Alle Hafenpläne steckten im Skript des Hafenkinos. Mit jedem neuen Hafen wuchs es, zuletzt auf 2.137 KB (620 KB gepackt), obwohl man
immer nur in einem Hafen fährt. Auf langsamen Rechnern und im Mobilnetz verlängert das jeden Start.

## Entscheidung

- `src/hafen/plans/index.ts` bindet die JSON-Dateien über `laden: () => import('./x.json')` ein. Vite macht daraus je Hafen eine eigene Datei
  auf derselben Seite; ADR 0004 (keine Geodaten von fremden Servern zur Laufzeit) gilt weiter.
- Namen, Startpunkte und alles von Hand Eingetragene bleiben im Skript: Die Auswahlliste ist sofort vollständig.
- Beim Aufruf wird nur der eingestellte Hafen geholt. Wer in der Startleiste einen anderen wählt, sieht kurz „Hafen lädt …“; gemessene Häuser
  (ADR 0029) werden gleich mit angefordert.
- Kommt ein Plan nicht an, bleibt der bisherige Hafen stehen und die Startleiste sagt es; beim Aufruf startet dann der Übungshafen.
- `PLANS[id].data` wirft einen Fehler, wenn der Plan noch nicht geladen ist: `ladePlan(id)` vorher abwarten.

Wirkung (Build): Skript 373 KB (140 KB gepackt); ein Hafen dazu, z. B. Pula 49 KB gepackt.

## Alternativen

- Alle Pläne im Hintergrund nachladen: kostet im Mobilnetz Datenvolumen für Häfen, die niemand öffnet.
- Pläne als `fetch` aus `public/`: ohne Prüfsumme im Dateinamen, nach einer Veröffentlichung passen alte Dateien nicht zum neuen Skript.

## Konsequenzen

- Neue Häfen verlängern den Start nicht mehr.
- Skripte und Tests, die Häfen direkt bauen, rufen vorher `ladeAllePlaene()` auf.
- Ist die Seite offen, während eine neue Fassung veröffentlicht wird, kann ein alter Plan fehlen; dann hilft Neuladen.
