# Hinweise für KI-Assistenten

Segelplan: statische Vite/TypeScript-App mit sechs Seiten in eigenen Verzeichnissen (Startseite `segelschule/`,
Segelplan `segelplan/`, Hafenkino `hafenkino/`, Hafenliste `hafenkino/haefen/`, Kartentisch `kartentisch/`, Hilfe `segelschule/hilfe/` und je App `<app>/hilfe/`; Adressen in
`src/ui/links.ts`, ADR 0012). Einzige Laufzeitabhängigkeit `three`, kein UI-Framework.

## Erst lesen, wenn relevant

- Aufbau, Modulgrenzen, Datenfluss: `docs/architecture.md`
- Geodaten, Import-Skripte, Lizenzen: `docs/data.md`
- Tests: `docs/testing.md`
- Einen neuen Hafen anlegen, einen bestehenden ausbauen oder alle auf einmal ändern (Ablauf, Werkzeuge, **Abnahme**): `docs/haefen-ausbauen.md`
- Neue Bedienung, riskante Optik oder Prototyp hinter einem Schalter live stellen, umlegen, wieder ausbauen: `docs/schalter.md`
- Begründete Entscheidungen: `docs/adr/README.md` (Index) – vor Änderungen an Physik, Kartenrenderer,
  Datenimport oder Auslieferung den passenden ADR lesen

## Regeln

- `src/model` und `src/physics` ohne DOM und ohne three.js (laufen im Web Worker und in Node).
- Seiten (`src/segelplan`, `src/hafen`, `src/karte`, `src/segelschule`) importieren sich nicht gegenseitig.
- Geodaten nie zur Laufzeit laden; nur über `scripts/import-*.ts` erzeugen und die JSON einchecken.
  `src/**/plans/*.json`, `src/hafen/haeuser/*.json` und `src/karte/charts/*.json` sind generiert und sehr groß – nicht lesen, nicht von Hand ändern.
- Faustregeln im Code mit Herkunft kommentieren und in der App als „Modell“ kennzeichnen: in Hilfe, Info und Hinweisen, nicht in Meldungen und Sprechblasen während der Fahrt (Wunsch des Eigners).
- Quellenangaben (OSM/ODbL, DDM50 und EasyGSH-DB/BAW mit „nicht zur Navigation“) müssen sichtbar bleiben.
- Ein neuer oder geänderter Hafen ist erst fertig, wenn `npx tsx scripts/hafen-maengel.ts <hafen>` nichts meldet (flache Dächer, Stege ohne Land, Hochhäuser im Wasser)
  und zwei Bilder angesehen sind. Offenes kommt als einzelner Punkt nach `docs/plaene/reihenfolge.md`, nicht nur in die Antwort.
- Deutsch in Oberfläche, Kommentaren, Commits und Doku.
- Neue grundlegende Entscheidung → neuer ADR nach `docs/adr/0000-vorlage.md`.

## „Was ist neu?“ aktuell halten (ADR 0039)

Bei jedem Commit an den Apps entscheiden, sonst hält der Git-Hook den Push auf:

- Größere Neuerung (Hafen, Boot, Funktion, Lektion, deutlich andere Optik): Eintrag oben in `src/segelschule/neues.ts`, aus Sicht
  der Nutzer geschrieben. Zusammengehöriges in einen Eintrag, auch in einen vorhandenen vom selben Tag. Sehenswertes mit Bild:
  Szene in `scripts/screenshots.ts`, dann `npm run screenshots -- neues/<name>` und das Bild ansehen.
- Alles andere (Fehlerbehebung, Feinarbeit, Umbau): Zeile `Neues: nein` in die Commit-Nachricht.

Nach jedem Livegang mit neuem Eintrag in `neues.ts` den Skill „posten“ anwenden (`.claude/skills/posten/SKILL.md`) und das Ergebnis in höchstens drei
Zeilen ans Ende der Antwort setzen. Bei reinen Fehlerbehebungen nichts vorschlagen. `marketing/` ist privat: nie committen.

## Schalter (Feature Toggles, ADR 0042)

Geänderte Bedienung, Optik mit Tempo-Risiko und Prototypen gehen **ausgeschaltet** live, nicht direkt für alle. Ablauf in `docs/schalter.md`; kurz:

- Eintrag in `SCHALTER` (`src/ui/schalter.ts`), `an('kennung')` bei der Benutzung fragen, Browser-Test für beide Stellungen, `Neues: nein`.
- Ausprobieren auf einem Gerät: `?probe=kennung`. Stand für alle ansehen: `npm run schalter`.
- `npm run schalter -- kennung an|aus` wirkt nach rund 2 Minuten für alle Nutzer: nur auf ausdrückliche Bitte, wie Ausliefern.
- Nach der Entscheidung ausbauen, spätestens nach 30 Tagen.

## Vor dem Übergeben

```sh
npm run pruefen    # TypeScript und die Tests, die zu den Änderungen gehören (scripts/testplan.ts)
npm run ausliefern # nur auf ausdrückliche Bitte: prüfen, pushen und im Hintergrund verfolgen, bis es live ist
```

Wie getestet wird, Referenzwerte und bekannte Grenzen: `docs/testing.md`.

Ein Push auf `main` ist kurz darauf live (ADR 0006, 0022). Der Git-Hook prüft vor jedem Push; manche Tests (3D-Bild,
Törn-Referenzläufe) laufen nur dort, nicht in der CI – darum nicht mit `--no-verify` pushen. Neue Browser-Tests einer
Gruppe in `scripts/testplan.ts` zuordnen. Welche Tests laufen, folgt aus den Importen (ADR 0043); steckt alles Neue hinter einem ausgeschalteten
Schalter, genügt `npm run ausliefern -- --schalter=kennung`.
