# 0011 – Tests: Selbsttests in Node, Browser-Tests mit Referenzwerten

- Status: angenommen
- Datum: 2026-12-10

## Kontext

Bisher gab es nur den Physik-Selbsttest (`npm test`, ADR 0003). Der Kartentisch ist inzwischen groß geworden –
Fahrkern, Törn, Szenario mit Schema, Demo – und `main` geht nach dem Push live (ADR 0006). Umbauten wie das
Herauslösen des Fahrkerns (ADR 0010) wurden mit Wegwerf-Skripten im Browser abgesichert; dabei fiel ein echter
Fehler erst spät auf (die Logge verlor durch Rundung je Zeitschritt knapp 2 %).

## Entscheidung

- **Zwei Stufen**, beide in der CI vor der Auslieferung:
  - `npm test`: Selbsttests in Node – Physik und der Fahrkern je Revier mit der echten Seekarte, schnell (~35 s).
  - `npm run test:e2e`: Browser-Tests mit Puppeteer und Chrome; Vite startet der Test selbst.
- **Festes Datum und fester Zufall** in jedem Test, damit Läufe wiederholbar sind.
- **Referenzwerte** (`scripts/golden/`) für Abläufe, deren Ergebnis man nicht einzeln vorschreiben will (45 Törns,
  die Demo). Gewollte Änderungen schreibt man mit `--update` neu und begründet sie im Commit.
- **Gezielte Prüfungen** für Fachliches (Plausibilität der Fahrt, auf Sicht auf der Linie, Diagnose der
  Beschickung, Meldungen der Planprüfung) und für Bedienwege mit echter Maus.
- Bekannte Grenzen hält der Test als Liste fest, statt sie zu überspringen – ändert sich etwas, fällt es auf.
- Beschreibung und Bedienung: `docs/testing.md`.

## Alternativen

- **Vitest/Playwright als Testrahmen:** mehr Komfort, aber neue Abhängigkeiten; Puppeteer und tsx sind schon da,
  und ein kleines eigenes Prüfgerüst reicht (wie beim Physik-Test).
- **Bildvergleich (Screenshots):** empfindlich gegen Schriften und Grafiktreiber der CI; verglichen werden
  deshalb Text und SVG der Kartenebene.
- **Nur Node-Tests:** Szenario, Demo und Bedienung hängen am DOM; ohne Browser blieben sie ungeprüft.

## Konsequenzen

- Die CI dauert einige Minuten länger und braucht Chrome (auf den Ubuntu-Runnern vorhanden).
- Wer Texte im Törn oder in der Demo ändert, muss die Referenzen neu schreiben.
- `reviere.ts` liest beim Import Browser-Globals; Node-Tests stellen Attrappen bereit. Wer weitere Module mit
  solchen Zugriffen beim Import schreibt, macht sie in Node untestbar.
