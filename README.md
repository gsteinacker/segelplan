# Segelplan

Ein virtueller Windkanal und Trimm-Simulator für Segelboote im Browser: Rumpf, Rigg und Segel in 3D,
Druckverteilung und Strömung an den Segeln, Kräfte, Krängung, Abdrift und Ruderlage – und ein
„Trimm am Boot“, mit dem sich Schoten, Traveller, Kicker, Holepunkte, Fallen und Achterstag direkt
verstellen lassen.

Live: <https://auguste-von-orust.de/segelplan/>

## Entwickeln

```sh
npm install
npm run dev          # http://localhost:5173
npm run check        # TypeScript
npm test             # Physik-Selbsttest (Plattenvalidierung, Polare der Vindö 50)
npm run build        # Build nach dist/ (Root-Pfad)
npm run build:auguste  # Build für den Unterpfad /segelplan/
```

## Modell

- **Segel:** Wirbelgitter-Verfahren (VLM) mit allen Segeln gemeinsam, Windgradient, Krängung und
  Spiegelung an der Wasseroberfläche.
- **Gleichgewicht (VPP):** Fahrt aus Vortrieb = Widerstand, Krängung aus Momentengleichgewicht,
  Abdrift aus der Kiel-Querkraft, Ruderlage aus dem Giermoment.
- **Rumpf:** Reibung nach ITTC-57, Restwiderstand über Froude-Zahl, induzierter Kielwiderstand.
- Strömungsablösung, Killen, Raumschotkurse und die Wirkung der einzelnen Trimmleinen sind
  **Modellannahmen** (Faustregeln) und in der App als „Modell“ gekennzeichnet.

Bootsdaten: Die *Vindö 50 Ketsch* ist die *Auguste von Orust* (Vindö 50 SL Ketsch, 1979) nach den
[technischen Daten auf auguste-von-orust.de](https://auguste-von-orust.de/auguste-von-orust/),
Lateralplan an die Törnberichte kalibriert (`npm test` prüft das). Die *Vindö 50* (Slup) hat
denselben Rumpf (≈ 6,6 t) und das Rigg nach [Keel Index](https://www.keelindex.com/boat/vindo-50);
die übrigen Boote sind Richtwerte bzw. generische Beispiele.

Ein bestimmtes Boot lässt sich direkt verlinken: `/segelplan/?boot=vindo50ketch` (Kennungen siehe
`src/model/boats.ts`).

## Auslieferung

Der Build wird von der Action der Auguste-Webseite (`gsteinacker/auguste-von-orust`) nach dem
Jekyll-Build nach `_site/segelplan/` gebaut und mit der Seite zusammen auf GitHub Pages
ausgeliefert. Ein Push auf `main` stößt diesen Neubau per `repository_dispatch` an
(Secret `AUGUSTE_DISPATCH_TOKEN`, siehe `.github/workflows/ci.yml`).
