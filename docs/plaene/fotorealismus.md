# Plan: Fotorealistischere Darstellung in Segelplan und Hafenkino

Stand: Dezember 2026. Noch nicht umgesetzt; dieses Dokument sammelt Befund, Ziele und Schritte.

## Ziel und Grenze

„Fotorealistisch“ im strengen Sinn (nicht von einem Foto zu unterscheiden) ist im Browser in Echtzeit nicht
erreichbar. Ziel ist das Niveau eines guten Browserspiels: glaubwürdiges Licht, glaubwürdiges Wasser, Materialien
mit Oberflächenstruktur. Dabei gilt:

- Die Lehrfunktion hat Vorrang. Farbskalen, Strömungslinien, Kraftpfeile, Metergitter und durchsichtiges Wasser im
  Segelplan bleiben erhalten. Realismus wird eine **Darstellungsstufe**, kein Ersatz.
- Flüssig auf Mittelklasse-Smartphones (Richtwert: 60 fps Desktop, 30 fps Touch-Gerät).
- Keine Geodaten zur Laufzeit (ADR 0004), keine neuen Laufzeitabhängigkeiten außer Teilen von `three/addons`.
- Statische Auslieferung (ADR 0006): Assets (Texturen, Modelle) müssen klein bleiben.

## Befund: Was es heute gibt

Beide Apps nutzen dieselbe Bühne `src/view/scene.ts` (`createStage`).

| Bereich | Heute | Datei |
|---|---|---|
| Renderer | WebGL, ACES-Tonemapping, PCF-Schatten, Pixelratio auf Touch begrenzt | `src/view/scene.ts` |
| Himmel | eigener Verlaufs-Shader mit Sonnenscheibe und angedeuteten Schleierwolken; daraus per PMREM die Umgebungsbeleuchtung | `src/view/scene.ts` |
| Licht | Hemisphärenlicht + eine Sonne, Schattenkamera fest ±20 m um den Ursprung | `src/view/scene.ts` |
| Wasser | 600×600-m-Ebene, 240×240 Segmente, vier Sinuswellen im Vertex-Shader, Fresnel gegen eine **feste** Himmelsfarbe, Glanzpunkt, Rauschen als Schaum, Metergitter; transparent | `src/view/scene.ts` (`makeWater`) |
| Nachbearbeitung | `RenderPass` → `UnrealBloomPass` → `OutputPass` | `src/view/scene.ts` |
| Nebel | linearer `THREE.Fog` 140–520 m | `src/view/scene.ts` |
| Rumpf | prozedurale Geometrie, `MeshPhysicalMaterial` mit Klarlack, Vertexfarben (Wasserpass) | `src/view/hull.ts` |
| Segel | `MeshPhysicalMaterial` mit Sheen, Tuch-Textur aus Canvas oder Farbskala | `src/view/rigView.ts` |
| Hafen | Boxen und extrudierte OSM-Flächen, einfarbige Standardmaterialien ohne Texturen; Gebäude mit Flachdach | `src/view/harborView.ts` |
| Crew | Kapseln und Kugeln | `src/view/mooringView.ts` |

Ein Seegang aus der Physik wird bislang nur über `uWave` (Hafenkino 0.04) und `uFlow` (Segelplan, Fahrt durchs
Wasser) angedeutet.

### Was am stärksten „nach Computer“ aussieht

1. **Wasser**: spiegelt nichts (weder Boot noch Kai noch Himmel), Wellen sind regelmäßig, Farbe ist überall gleich,
   kein Übergang zu Kaimauer und Rumpf (kein Schaum, keine Kontaktschatten).
2. **Flächen im Hafen**: einfarbig ohne Textur, harte Kanten, keine Abnutzung, kein Bewuchs an der Wasserlinie.
3. **Licht**: keine Umgebungsverdeckung (AO), daher „schwebende“ Objekte; Schattenkamera deckt große Häfen nicht ab.
4. **Himmel**: statischer Verlauf, Wolken als Sinusmuster.
5. **Figuren und Kleinteile**: Primitive.

## Schritte

Die Schritte sind nach Verhältnis von Wirkung zu Aufwand geordnet. Jeder Schritt ist für sich auslieferbar.

### Schritt 0 – Darstellungsstufen einführen (Voraussetzung)

- In `createStage` eine Option `qualitaet: 'einfach' | 'normal' | 'hoch'` ergänzen; Voreinstellung aus
  `matchMedia('(pointer: coarse)')` und `renderer.capabilities` ableiten, vom Nutzer im Ansichtsmenü überschreibbar,
  in `localStorage` gespeichert.
- Im Segelplan zusätzlich ein Schalter „Lehrdarstellung / Naturalistisch“: Lehrdarstellung = heutiges Verhalten
  (Gitter, durchsichtiges Wasser, Farbskala). Naturalistisch blendet Hilfsmittel aus, die der Nutzer nicht
  ausdrücklich eingeschaltet hat.
- Einfache Bildratenmessung (gleitender Mittelwert); fällt sie dauerhaft unter den Richtwert, eine Stufe herunter
  und Hinweis anzeigen.

Abnahme: Umschalten wirkt ohne Neuladen; `einfach` sieht exakt wie heute aus.

### Schritt 1 – Himmel und Licht

- Eigenen Himmels-Shader durch `three/addons/objects/Sky.js` (physikalische Streuung nach Preetham) ersetzen oder
  den bestehenden Shader um Rayleigh/Mie-Anteil erweitern. Wichtig: Helligkeit so begrenzen, dass Bloom nicht
  den ganzen Himmel erfasst (heutiger Grund für den eigenen Shader, siehe Kommentar in `scene.ts`).
- Sonnenstand als Parameter (Höhe, Azimut). Später optional aus Uhrzeit und Revier berechnen; der Kartentisch kennt
  Ort und Zeit bereits.
- Umgebungskarte (`PMREMGenerator`) bei Sonnenwechsel neu erzeugen, nicht pro Frame.
- Wolken: zweidimensionales Rauschen (fBm) auf einer Kuppel, langsam driftend in Windrichtung.
- `THREE.Fog` durch `FogExp2` oder Höhennebel im Shader ersetzen; Nebelfarbe aus Horizontfarbe des Himmels.
- Schatten: Schattenkamera der Kamera nachführen (heute fest um den Ursprung). Für große Häfen
  `three/addons/csm/CSM.js` (Cascaded Shadow Maps) ab Stufe `hoch`.

Abnahme: Der Himmel spiegelt sich sichtbar und farblich passend im Klarlack des Rumpfs; im größten Hafen haben auch
entfernte Gebäude Schatten (Stufe `hoch`).

### Schritt 2 – Wasser (größte Wirkung)

Zwei Ausbaustufen, beide in `makeWater` bzw. einer neuen Datei `src/view/water.ts`:

**2a – Gerstner-Wellen statt Sinus** (`normal`)
- Summe aus 6–10 Gerstner-Wellen (Trochoiden), Richtungen um die Windrichtung gestreut, Wellenlänge und Höhe aus
  Windstärke abgeleitet. Faustregel mit Quelle kommentieren (z. B. Pierson-Moskowitz-Spektrum) und in der App als
  „Modell“ kennzeichnen.
- Normalen analytisch statt per Differenzen berechnen.
- Detail-Normalenkarte (kachelbar, z. B. 512², zwei Lagen gegenläufig verschoben) für kleine Kräuselwellen.
  Datei unter `public/` einchecken, Lizenz prüfen (CC0, z. B. aus three.js-Beispielen oder selbst erzeugt).
- Fresnel gegen die **Umgebungskarte** statt gegen die feste Farbe `sky` – dann passt das Wasser zum Himmel aus
  Schritt 1.
- Wasserfarbe abhängig von der Tiefe: In Häfen mit Tiefendaten (falls vorhanden) flaches Wasser heller/grüner;
  sonst über Abstand zum Ufer.
- Schaum: Kämme über die Jacobi-Determinante der Gerstner-Verschiebung; Kontaktschaum an Rumpf und Kaimauer über
  Tiefenpuffer (Differenz Wasser–Szene).

**2b – Spiegelungen** (`hoch`)
- Planare Spiegelung wie in `three/addons/objects/Water.js` (zweiter Render-Durchgang aus gespiegelter Kamera, mit
  Normalen verzerrt). Kosten: etwa doppelte Zeichenlast; Spiegeltextur in halber Auflösung.
- Alternative mit geringeren Kosten: Screen-Space-Reflections nur für das Wasser.
- Unterwasseransicht (`unterwasser`): Lichtbrechung, Kaustiken auf Rumpf und Kiel, blaugrüner Nebel unter Wasser.

**Kopplung an die Physik**: Das Boot schwimmt heute auf `y = 0`. Für sichtbaren Seegang Höhe und Neigung des Wassers
an Bug, Heck und Seiten auf der CPU mit derselben Gerstner-Formel auswerten und das Boot **nur in der Darstellung**
heben und neigen. Die Physik bleibt unverändert (ADR 0003), es sei denn, ein späterer ADR entscheidet anders.
Hafenkino: Seegang klein halten (Hafenbecken).

Abnahme: Wellen laufen sichtbar aus Windrichtung; Boot und Kaimauer spiegeln sich (Stufe `hoch`); Lehrdarstellung im
Segelplan ist unverändert (durchsichtig, Gitter).

### Schritt 3 – Nachbearbeitung

- `three/addons/postprocessing/GTAOPass.js` (Umgebungsverdeckung) ab `normal` – macht Kontakte (Boot/Steg,
  Poller/Kai, Gebäude/Boden) glaubwürdig.
- `SMAAPass` oder MSAA-Renderziel, da `antialias: true` beim `EffectComposer` nicht greift.
- Bloom zurückhaltender, nur für Glanzlichter auf Wasser und Positionslaternen.
- Optional (`hoch`): leichte Tiefenunschärfe (`BokehPass`) nur in festen Ansichten, leichte Vignette, Farbkorrektur
  per LUT (`LUTPass`) für eine einheitliche Stimmung (z. B. „Ostsee, Sommernachmittag“).
- `OutputPass` bleibt letzter Durchgang.

Abnahme: Sichtbar weniger Treppenstufen an Wanten und Kanten; Boote „sitzen“ im Wasser.

### Schritt 4 – Materialien und Texturen

- Kleiner Satz kachelbarer PBR-Texturen (Farbe, Normalen, Rauheit; je 512² oder 1024², KTX2/Basis komprimiert über
  `KTX2Loader`): Beton/Stein (Kai, Mole), Holzplanken (Steg), Teak (Deck), Antifouling (Unterwasserschiff),
  Asphalt/Pflaster (Land), Dachpappe/Ziegel.
  Quellen nur mit offener Lizenz (z. B. ambientCG, Poly Haven – beide CC0); Herkunft in `docs/data.md` festhalten.
- Weltraum-UV (triplanare Projektion) für extrudierte OSM-Flächen in `harborView.ts`, da diese keine sinnvollen UVs
  haben.
- Wasserlinie: dunkler Bewuchs- und Nässestreifen an Kaimauern und Pfählen (im Shader über Welthöhe `y` um 0).
- Rumpf: leichte Normalenstörung und Rauheitsvariation im Klarlack, Wasserpass als Textur statt Vertexfarbe.
- Segel: Tuch-Normalenkarte (Webstruktur, Nähte, Lieken) zusätzlich zur Canvas-Textur; Transluzenz über
  `transmission`/`thickness` oder einfache Rückseitenaufhellung im Gegenlicht.
- Metall (Beschläge, Reling): Umgebungskarte genügt, Rauheit leicht variieren.

Abnahme: Gesamtgröße zusätzlicher Assets unter ca. 5 MB; Ladezeit der Seiten im Mobilnetz nicht spürbar schlechter
(Texturen nachladen, erst ohne, dann mit Textur darstellen).

### Schritt 5 – Hafenumgebung

- Gebäude: Satteldächer, wo OSM `roof:shape` liefert (Import-Skript erweitern, JSON neu erzeugen – nicht von Hand),
  Fensterreihen per Shader statt Geometrie.
- Bewuchs: Bäume und Büsche als instanzierte, einfache Modelle (`InstancedMesh`) aus OSM-Flächen
  (`natural=tree`, `landuse=grass`) – ebenfalls über `scripts/import-*.ts`.
- Kleinteile: Laternen, Bänke, Rettungsringe, Leitern – instanziert, wenige Modelle.
- Andere Boote an den Liegeplätzen: zwei bis drei Varianten des eigenen Rumpfgenerators mit zufälliger Farbe statt
  Platzhalter.

### Schritt 6 – Boots- und Figurenmodelle (optional, größter Aufwand)

- Crew als einfach geriggte glTF-Figuren (Draco/Meshopt komprimiert) statt Kapseln, mit wenigen Animationen
  (stehen, Leine werfen, an Land springen). Zusammenspiel mit `src/hafen/crew.ts` prüfen.
- Detaillierte Bootsmodelle als glTF würden den prozeduralen Rumpf (`hull.ts`) ersetzen, der aus den Bootsdaten
  erzeugt wird und mit der Hydrodynamik übereinstimmt. **Nicht empfohlen**; besser den prozeduralen Rumpf
  verfeinern (Scheuerleiste, Relingsfüße, Klampen, Winschen als instanzierte Teile).

### Schritt 7 – Ausblick, nicht in diesem Plan

- **Orthofotos** als Bodentextur der Häfen: erst wenn eine Quelle mit offener Lizenz (z. B. Digitale Orthophotos
  der Länder unter Datenlizenz Deutschland 2.0) gefunden ist. Import per Skript, Kacheln eingecheckt. Braucht einen
  eigenen ADR (Datenmenge, Lizenz, Sichtbarkeit der Quellenangabe).
- **Photogrammetrische 3D-Kacheln** (Google, Cesium, Länder-3D-Daten): widerspricht ADR 0004 (Laufzeitabruf) und
  ist lizenzrechtlich meist nicht passend. Nicht verfolgen.
- **WebGPU** (`three/webgpu`, TSL-Shader): ermöglicht FFT-Ozean und bessere Beleuchtung. Erst sinnvoll, wenn die
  Shader ohnehin neu geschrieben werden; WebGL als Rückfall bleibt nötig.
- **Pfadverfolgung** (`three-gpu-pathtracer`) für Standbilder („Foto machen“-Knopf): neue Abhängigkeit, nur
  bei echtem Bedarf.

## Technische Hinweise

- Alles bleibt in `src/view/`; `src/model` und `src/physics` bekommen keine Abhängigkeit zu three.js. Die
  Gerstner-Auswertung für das Boot liegt in `src/view/`, weil sie reine Darstellung ist.
- `scene.ts` ist heute eine Datei für alles. Vor Schritt 1 aufteilen: `sky.ts`, `water.ts`, `postprocessing.ts`,
  `quality.ts`; `createStage` setzt sie zusammen.
- Shader in eigene `.glsl`-Strings oder Module auslagern, damit sie lesbar bleiben.
- Der Kartentisch-Rundumblick (`src/karte/panorama.ts`) ist nicht Teil dieses Plans, könnte aber Himmel und Wasser
  später mitbenutzen. Seiten importieren sich nicht gegenseitig – gemeinsame Teile daher nur über `src/view/`.

## Tests und Prüfung

- `npm run check` und `npm test` wie immer; Physik ist nicht betroffen, solange die Bootslage auf Seegang nur
  dargestellt wird.
- Browser-Tests (`npm run test:e2e`) um einen Rauchtest je Qualitätsstufe ergänzen: Seite lädt, WebGL-Kontext
  vorhanden, keine Shader-Kompilierfehler in der Konsole.
- Vergleichsbilder (Screenshots) je Ansicht und Stufe für die manuelle Durchsicht; keine pixelgenauen
  Vergleiche, da GPU-abhängig.
- Leistung manuell auf einem älteren Smartphone und einem Laptop mit integrierter Grafik prüfen; Ergebnis in
  `docs/testing.md` vermerken.

## Entscheidungen, die vorher fallen müssen

1. Darf die Darstellung im Segelplan standardmäßig naturalistisch sein, oder bleibt die Lehrdarstellung der Standard?
2. Sollen Texturen als Assets eingecheckt werden (Größe des Repos), oder nur prozedural im Shader erzeugt werden?
3. Soll das Boot sich auf Seegang sichtbar bewegen, obwohl die Physik ihn nicht kennt? (Gefahr: Darstellung und
   Modell widersprechen sich.)

Nach Klärung einen ADR „Realistische Darstellung mit Qualitätsstufen“ nach `docs/adr/0000-vorlage.md` anlegen
(Inhalt: Qualitätsstufen, Lehrdarstellung hat Vorrang, Assets und Lizenzen, Wasser nur als Darstellung).

## Grobe Aufwandsschätzung

| Schritt | Aufwand |
|---|---|
| 0 Darstellungsstufen | 1 Tag |
| 1 Himmel und Licht | 2–3 Tage |
| 2a Gerstner-Wasser | 3–4 Tage |
| 2b Spiegelungen, Unterwasser | 3–5 Tage |
| 3 Nachbearbeitung | 1–2 Tage |
| 4 Materialien und Texturen | 3–5 Tage |
| 5 Hafenumgebung | 4–6 Tage (inkl. Import-Skripte) |
| 6 Modelle | offen |

Empfohlene Reihenfolge für eine erste sichtbare Verbesserung: 0 → 1 → 2a → 3.
