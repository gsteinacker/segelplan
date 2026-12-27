# 0025 – Hafenkino: Darstellungsstufen Einfach, Normal, Hoch

- Status: angenommen
- Datum: 2026-12-19

## Kontext

Wellen, Wolken, Kantenglättung und Umgebungsverdeckung machen das Hafenkino echter (Plan: `docs/plaene/fotorealismus.md`),
kosten aber Rechenzeit. Mittelklasse-Smartphones sollen weiter flüssig laufen (Richtwert 30 fps), und der Segelplan teilt
sich die Bühne `src/view/scene.ts`, soll aber unverändert bleiben.

## Entscheidung

- `createStage` bekommt `setQualitaet('einfach' | 'normal' | 'hoch')`. Ohne Aufruf bleibt es bei „einfach“: Das ist das
  bisherige Bild, der Segelplan ruft es nie auf.
- Der Segelplan übernimmt nur, was der Lehre nicht im Weg ist: das Boot aus `schoenesBoot.ts` (ohne Fender),
  Kantenglättung und ziehende Wolken (`createStage(…, { kantenglaettung, wolken })`). Keine Wellen, keine Spiegelung:
  Unterwasseransicht und Strömungsbild bleiben frei.
- Die Bühne ist aufgeteilt: `sky.ts` (Himmel, Umgebungskarte), `water.ts`, `postprocessing.ts`, `quality.ts`.
- **Normal:** Gerstner-Wellen aus der Windrichtung, Wasser spiegelt den gerechneten Himmel (Schlick-Fresnel), Schaum auf
  den Kämmen, Haufenwolken ziehen mit dem Wind, Nebel in Horizontfarbe (exponentiell), SMAA, zurückhaltender Bloom.
- **Hoch:** dazu Spiegelbilder von Booten, Molen und Häusern im Wasser (zweites Bild aus gespiegelter Kamera in halber
  Auflösung, `spiegelung.ts`), Umgebungsverdeckung (GTAO, halbe Auflösung) und eine Schattenkarte mit 4096² über ±60 m.
- Normal und Hoch zeichnen höchstens 1,5-fach (Touch 1,25-fach) statt 2-fach; SMAA glättet die Kanten. Gemessen auf
  einem M4 Pro bei 3024 × 1800: vorher 39 / 23 / 12 fps (Einfach / Normal / Hoch), danach 59 / 71 / 52 fps.
- **Sparsam zeichnen (2026-12-20):** In „hoch“ wechseln sich Schattenkarte und Spiegelbild ab, jedes in jedem zweiten Bild.
  Vorher entstand die Schattenkarte sogar zweimal je Bild, weil die Umgebungsverdeckung die Szene noch einmal zeichnet.
  Der Himmel kommt nach Booten und Land, die Kräuselwellen rechnen ihre Steigung direkt statt aus acht Rauschwerten.
  Gemessen auf einem M4 Pro bei 2268 × 1350 im Hafen: 11,6 statt 13,6 ms je Bild; das Standbild ist nicht zu unterscheiden.
- Wellenlängen und -höhen sind Faustregeln für Windsee im Hafenbecken, im Code als Modell gekennzeichnet; die Physik
  kennt keine Wellen (ADR 0003).
- Voreinstellung: gespeicherte Wahl (`hafen.qualitaet`), sonst nach dem Gerät (`stufeFuer` in `quality.ts`). Knopf ✨ in der Kopfleiste schaltet
  reihum ohne Neuladen.
- **Schwache Rechner (2026-12-23):** Auf älteren Windows-Rechnern stockte das Bild. Die Texturgrenze taugt nicht als Maß, auch zehn Jahre alte
  Grafik meldet 16384 und begann in „hoch“. Jetzt zählt der Name der Grafikeinheit: ohne Grafikkarte und mit Intel HD Graphics „einfach“, Grafik im
  Prozessor, kleine Notebook-Karten und bis vier Kerne „normal“. Die Einteilung ist geschätzt, nicht je Gerät gemessen.
- Liegt die Bildrate 4 s am Stück unter 24 fps (die ersten 3 s nach einem Wechsel zählen nicht), sinkt zuerst die Auflösung in zwei Schritten
  auf 70 %, dann die Stufe (in „normal“ verschwinden mit dem ersten Schritt auch die Wolken aus dem Spiegelbild im Wasser: 5,9 statt 6,5 ms je Bild
  auf einem M4 Pro, die Wolken am Himmel bleiben); unter 12 fps nach 2 s beides zusammen. Der Knopf blinkt und nennt den Grund. Die gesunkene Stufe gilt zwei Wochen
  lang auch für den nächsten Start (`hafen.qualitaet.auto`), eine eigene Wahl geht vor. Gezählt werden Bilder je Sekunde; vorher blieben Rechner
  unter 4 fps unbemerkt, und Ruckler gingen im Mittelwert unter.
- „Normal“ und „einfach“ arbeiten in großen Häfen weniger Nachbarboote aus (`REICHWEITE` in `bootsfeld.ts`, ADR 0040) und verzichten auf Milchglas hinter
  den Tafeln. Für alle Stufen: Dalben und Poller je 80-m-Feld in einem Netz, feste Teile rechnen ihre Lage einmal, keine Kantenglättung am
  Bildschirmpuffer. Gemessen in Medemblik (874 Dalben), M4 Pro mit sechsfach gedrosseltem Prozessor, „normal“: 15 bis 18 statt 46 ms Rechenzeit je Bild,
  bis zum ersten Bild 4,2 statt 8,4 s. Auf einem echten alten Windows-Rechner ist nichts gemessen.
- Die Grenze lag am Desktop anfangs bei 45 fps. Im Stromsparmodus gibt Safari aber selbst einer leeren Seite nur 30 fps
  (gemessen 2026-12-20, MacBook auf Akku): Das Hafenkino fiel dort immer bis „einfach“, ohne dass es half. 30 fps genügen.
- Vor dem Bloom läuft immer ein Durchgang, der Farben auf 0 … 32 begrenzt und Alpha auf 1 setzt. Ohne ihn zeigte Safari
  einen großen dunklen Kasten (Alpha unter 1 bzw. negative Werte, vom Bloom verschmiert).

## Alternativen

- `three/addons/objects/Sky.js` (Preetham): zu hell, Bloom erfasst den ganzen Himmel. Der eigene Verlauf bleibt.
- `three/addons/objects/Water.js`: bringt eigenes Wasser mit, passt nicht zu den Gerstner-Wellen; die Spiegelung
  ist darum nachgebaut wie in `Reflector.js`.
- Feste Stufe je Gerät ohne Wahl: Geräte sind zu verschieden, die Messung ist billiger als Raten.

## Konsequenzen

- Nachts (Hafenkino bei Nacht) sind Sonnenschatten und Umgebungsverdeckung aus, weil man sie nicht sieht; das spart in „hoch“
  rund ein Viertel der Bildzeit. Das Spiegelbild bleibt (`sparen` in `scene.ts`).
- Neue Effekte gehören in eine Stufe; „einfach“ darf sich nicht ändern, sonst ändert sich auch der Segelplan.
- Shader-Änderungen in Safari (WebKit) prüfen, z. B. mit Playwright `webkit`; Chrome zeigt manche Fehler nicht.
