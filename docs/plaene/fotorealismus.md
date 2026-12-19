# Plan: Fotorealistischere Darstellung im Hafenkino

Stand: 19. Dezember 2026. Umgesetzt: Boote (Schritt 1) und Steinmolen (Teil von Schritt 5), ebenso Kai, Häuser und
Schwell fürs Bild; siehe ADR 0024. Dazu Darstellungsstufen (Schritt 0), Himmel und Licht (Schritt 2, ohne Sonnenstand
und CSM), Gerstner-Wasser (Schritt 3a), Nachbearbeitung (Schritt 4), Stege und Dalben; siehe ADR 0025.
Spiegelungen (3b) in Stufe „hoch“. Offen: Kontaktschaum über den Tiefenpuffer, Sonnenstand aus Uhrzeit, Segeltuch und Metall,
Schritte 6 und 7.

**Umfang: nur das Hafenkino.** Der Segelplan bleibt, wie er ist. Beide Seiten teilen sich aber `src/view/` (Bühne,
Rumpf, Rigg). Alles Neue ist darum eine Option, die nur `src/hafen/main.ts` einschaltet; ohne sie entsteht exakt das
heutige Bild. Teil des Plans sind auch die Boote selbst, mit Mahagoni und Teak (Schritt 1).

## Ziel und Grenze

„Fotorealistisch“ im strengen Sinn (nicht von einem Foto zu unterscheiden) ist im Browser in Echtzeit nicht
erreichbar. Ziel ist das Niveau eines guten Browserspiels: glaubwürdiges Licht, glaubwürdiges Wasser, Materialien
mit Oberflächenstruktur. Dabei gilt:

- Die Lehrfunktion hat Vorrang. Leinen, Festpunkt-Ringe, Kraftpfeile, Zielbereich und Kielwasserspur bleiben auf jedem
  Untergrund gut zu erkennen. Realismus ist eine **Darstellungsstufe**, kein Ersatz.
- Flüssig auf Mittelklasse-Smartphones (Richtwert: 60 fps Desktop, 30 fps Touch-Gerät).
- Keine Geodaten zur Laufzeit (ADR 0004), keine neuen Laufzeitabhängigkeiten außer Teilen von `three/addons`.
- Statische Auslieferung (ADR 0006): Assets (Texturen, Modelle) müssen klein bleiben.

## Befund: Was es heute gibt

Hafenkino und Segelplan nutzen dieselbe Bühne `src/view/scene.ts` (`createStage`) und denselben Rumpf.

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
| Aufbau, Deck, Cockpit | abgerundeter Kasten, ein Fensterband, schwarzer Quader als Plicht; einfarbig. Holzton nach Kieltyp: Jeder Langkieler bekommt braunes Deck und braunen Aufbau | `src/view/hull.ts` |
| Crew | Kapseln und Kugeln | `src/view/mooringView.ts` |

Ein Seegang aus der Physik wird im Hafenkino nur über `uWave` (0.04) angedeutet.

### Was am stärksten „nach Computer“ aussieht

1. **Wasser**: spiegelt nichts (weder Boot noch Kai noch Himmel), Wellen sind regelmäßig, Farbe ist überall gleich,
   kein Übergang zu Kaimauer und Rumpf (kein Schaum, keine Kontaktschatten).
2. **Flächen im Hafen**: einfarbig ohne Textur, harte Kanten, keine Abnutzung, kein Bewuchs an der Wasserlinie.
3. **Licht**: keine Umgebungsverdeckung (AO), daher „schwebende“ Objekte; Schattenkamera deckt große Häfen nicht ab.
4. **Himmel**: statischer Verlauf, Wolken als Sinusmuster.
5. **Boote**: einfarbige Flächen, keine Scheuerleiste, keine Reling, Wasserpass aus Vertexfarben mit zackigem Rand. Das
   eigene Boot ist fast immer groß im Bild, hier fällt es am meisten auf.
6. **Figuren und Kleinteile**: Primitive.

## Schritte

Die Schritte sind nach Verhältnis von Wirkung zu Aufwand geordnet. Jeder Schritt ist für sich auslieferbar.

### Schritt 0 – Darstellungsstufen einführen (Voraussetzung) – umgesetzt, ADR 0025

- In `createStage` eine Option `qualitaet: 'einfach' | 'normal' | 'hoch'` ergänzen; Voreinstellung aus
  `matchMedia('(pointer: coarse)')` und `renderer.capabilities` ableiten, vom Nutzer im Ansichtsmenü überschreibbar,
  in `localStorage` gespeichert.
- Einfache Bildratenmessung (gleitender Mittelwert); fällt sie dauerhaft unter den Richtwert, eine Stufe herunter
  und Hinweis anzeigen.

Abnahme: Umschalten wirkt ohne Neuladen; `einfach` sieht exakt wie heute aus.

### Schritt 1 – Boote: Mahagoni, Teak und Details

**Umgesetzt** in `src/view/schoenesBoot.ts` und `src/view/holz.ts`. Die Rumpfform bleibt die aus den Bootsdaten, denn mit
ihr rechnet die Hydrodynamik. Name und Heimathafen am Spiegel (erfunden), vergrautes Teak an jedem dritten Nachbarn,
Nachbarn ohne Fender und mit nur einem Relingsdurchzug.

**Holz als prozedurale Texturen** (Canvas beim Laden, Farbe + Normalen + Rauheit, kachelbar; keine Dateien, keine Lizenz):

- *Mahagoni, lackiert*: rotbraun, lange, leicht wellige Maserung mit dunklen Poren, Farbe je Planke etwas anders;
  Klarlack mit niedriger Rauheit, damit sich der Himmel spiegelt.
- *Teakdeck*: schmale Stäbe (Faustregel 4–5 cm) mit schwarzen Fugen, dem Deckrand folgend und in einen Leibholz-Rand
  auslaufend; matt, zur Mitte eines Stabs leicht heller. Zwei Töne: gepflegt (honigbraun) und vergraut.
- *Geklinkerte Planken*: Normalenkarte mit überlappenden Gängen längs des Rumpfs.
- Alle drei in Metern bemessen und über Bootskoordinaten aufgetragen, damit Stäbe auf jedem Boot gleich breit sind.
  Fugen brauchen Mipmaps und anisotrope Filterung, sonst flimmern sie „Von oben“.

**Welches Boot was bekommt** – als Angabe in den Bootsdaten (`hull.optik`), nicht mehr abgeleitet aus dem Kieltyp:

| Boot | Rumpf | Deck | Aufbau, Süll |
|---|---|---|---|
| Vindö 50 (Slup und Ketsch) | heller Kunststoff, Zierstreifen | Teak | Mahagoni; Kajütdach Teak im Mahagonirahmen |
| Folkeboot (geneigter Spiegel, angehängtes Ruder) | Holz, geklinkert, Mahagoni natur | Teak bzw. gemalt | Mahagoni |
| Schoner | dunkelgrün lackiert, Holz | Teak | Mahagoni |
| Hallberg-Rassy 352 | weiß, blauer Streifen | Teak | weiß, Mahagoni-Leisten |
| Contessa 32, Fellowship 28 | heutige Farbe | rutschfest, hell | weiß, Handläufe und Steckschott aus Teak |
| Fahrtenyachten, Performance 36 | heutige Farbe, glänzend | rutschfest; Plicht und Badeplattform Teak | weiß, dunkles Fensterband |
| Motorkreuzer | weiß | Achterdeck Teak (wie heute) | weiß |

Die Zuordnung vor der Umsetzung an Fotos der Werften prüfen; im Zweifel gilt das Foto, nicht die Tabelle.

**Details an allen Booten** (wenige, zusammengefasste Geometrien):

- Scheuerleiste und Fußreling entlang der Deckskante, Wasserpass und Zierstreifen mit sauberer Kante (im Shader über die
  Höhe statt Vertexfarbe).
- Aufbau mit Schräge vorn, einzelnen Fenstern mit Rahmen, Schiebeluk und Niedergang; Plicht mit Duchten, Boden und
  Süll statt schwarzem Quader; Vorluk.
- Reling mit Stützen, Bug- und Heckkorb, Winschen, Klampen an den Stellen, an denen `crew.ts` sie erwartet, Ankerbeschlag,
  Fender an der Landseite, Name und Heimathafen am Heck.
- Nachbarboote bekommen dieselben Materialien (geteilte Texturen), aber weniger Details und wechselnde Farben.

Abnahme: Vindö, Folkeboot und HR 352 sind auf den ersten Blick zu unterscheiden; Teakstäbe flimmern „Von oben“ nicht;
Klampen im Bild und im Modell liegen an derselben Stelle; Segelplan unverändert (Vergleichsbild); Bildrate im vollsten
Hafen hält den Richtwert.

### Schritt 2 – Himmel und Licht – teilweise umgesetzt

Umgesetzt: Wolken (fBm) ziehen mit dem Wind, Nebel exponentiell in Horizontfarbe, Umgebungskarte nur bei Stufenwechsel,
Schattenbereich in „hoch“ ±60 m mit 4096². Offen: Sonnenstand als Parameter, CSM.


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

### Schritt 3 – Wasser (größte Wirkung auf das Gesamtbild)

Zwei Ausbaustufen, beide in `makeWater` bzw. einer neuen Datei `src/view/water.ts`:

**3a – Gerstner-Wellen statt Sinus** (`normal`) – umgesetzt in `src/view/water.ts`, Kräuselwellen gerechnet statt aus
einer Normalenkarte; offen: Farbe nach Tiefe, Kontaktschaum über den Tiefenpuffer
- Summe aus 6–10 Gerstner-Wellen (Trochoiden), Richtungen um die Windrichtung gestreut, Wellenlänge und Höhe aus
  Windstärke abgeleitet. Faustregel mit Quelle kommentieren (z. B. Pierson-Moskowitz-Spektrum) und in der App als
  „Modell“ kennzeichnen.
- Normalen analytisch statt per Differenzen berechnen.
- Detail-Normalenkarte (kachelbar, z. B. 512², zwei Lagen gegenläufig verschoben) für kleine Kräuselwellen.
  Datei unter `public/` einchecken, Lizenz prüfen (CC0, z. B. aus three.js-Beispielen oder selbst erzeugt).
- Fresnel gegen die **Umgebungskarte** statt gegen die feste Farbe `sky` – dann passt das Wasser zum Himmel aus
  Schritt 2.
- Wasserfarbe abhängig von der Tiefe: In Häfen mit Tiefendaten (falls vorhanden) flaches Wasser heller/grüner;
  sonst über Abstand zum Ufer.
- Schaum: Kämme über die Jacobi-Determinante der Gerstner-Verschiebung; Kontaktschaum an Rumpf und Kaimauer über
  Tiefenpuffer (Differenz Wasser–Szene).

**3b – Spiegelungen** (`hoch`)
- Planare Spiegelung wie in `three/addons/objects/Water.js` (zweiter Render-Durchgang aus gespiegelter Kamera, mit
  Normalen verzerrt). Kosten: etwa doppelte Zeichenlast; Spiegeltextur in halber Auflösung.
- Alternative mit geringeren Kosten: Screen-Space-Reflections nur für das Wasser.

**Kopplung an die Physik**: Das Boot schwimmt heute auf `y = 0`. Für sichtbaren Seegang Höhe und Neigung des Wassers
an Bug, Heck und Seiten auf der CPU mit derselben Gerstner-Formel auswerten und das Boot **nur in der Darstellung**
heben und neigen. Die Physik bleibt unverändert (ADR 0003), es sei denn, ein späterer ADR entscheidet anders.
Hafenkino: Seegang klein halten (Hafenbecken).

Abnahme: Wellen laufen sichtbar aus Windrichtung; Boot und Kaimauer spiegeln sich (Stufe `hoch`);
Leinen im Wasser bleiben gut zu sehen.

### Schritt 4 – Nachbearbeitung – umgesetzt (GTAO in „hoch“, SMAA ab „normal“, Bloom schwächer); offen: LUT, Vignette

- `three/addons/postprocessing/GTAOPass.js` (Umgebungsverdeckung) ab `normal` – macht Kontakte (Boot/Steg,
  Poller/Kai, Gebäude/Boden) glaubwürdig.
- `SMAAPass` oder MSAA-Renderziel, da `antialias: true` beim `EffectComposer` nicht greift.
- Bloom zurückhaltender, nur für Glanzlichter auf Wasser und Positionslaternen.
- Optional (`hoch`): leichte Tiefenunschärfe (`BokehPass`) nur in festen Ansichten, leichte Vignette, Farbkorrektur
  per LUT (`LUTPass`) für eine einheitliche Stimmung (z. B. „Ostsee, Sommernachmittag“).
- `OutputPass` bleibt letzter Durchgang.

Abnahme: Sichtbar weniger Treppenstufen an Wanten und Kanten; Boote „sitzen“ im Wasser.

### Schritt 5 – Materialien im Hafen

- Kleiner Satz kachelbarer PBR-Texturen (Farbe, Normalen, Rauheit; je 512² oder 1024², KTX2/Basis komprimiert über
  `KTX2Loader`): Beton/Stein (Kai, Mole), Holzplanken (Steg), Asphalt/Pflaster (Land),
  Dachpappe/Ziegel. Bevorzugt prozedural wie beim Holz in Schritt 1; Bilddateien nur, wo das nicht reicht.
  Quellen nur mit offener Lizenz (z. B. ambientCG, Poly Haven – beide CC0); Herkunft in `docs/data.md` festhalten.
- Weltraum-UV (triplanare Projektion) für extrudierte OSM-Flächen in `harborView.ts`, da diese keine sinnvollen UVs
  haben.
- **Umgesetzt:** Steinmolen mit gelben Flechten in allen Häfen (`src/view/steinmole.ts`); Molen mit Anlegeplatz bleiben Mauern.
- **Umgesetzt:** Kaimauer, Pflaster, Ziegel- und Holzfassaden mit Fenstern, Dächer, verwitterte Stegbohlen, Dalben mit
  Bewuchs und Seepocken an der Wasserlinie (`src/view/mauerwerk.ts`).
- Wasserlinie: dunkler Bewuchs- und Nässestreifen an Kaimauern und Pfählen (im Shader über Welthöhe `y` um 0).
- Segel und Persenning: Tuch-Normalenkarte (Webstruktur, Nähte, Lieken) zusätzlich zur Canvas-Textur; Transluzenz über
  `transmission`/`thickness` oder einfache Rückseitenaufhellung im Gegenlicht.
- Metall (Beschläge, Reling): Umgebungskarte genügt, Rauheit leicht variieren.

Abnahme: Gesamtgröße zusätzlicher Assets unter ca. 5 MB; Ladezeit der Seiten im Mobilnetz nicht spürbar schlechter
(Texturen nachladen, erst ohne, dann mit Textur darstellen).

### Schritt 6 – Hafenumgebung – teilweise umgesetzt

Umgesetzt ohne neue Daten (`src/view/landschaft.ts`, erfunden aus Ufer, Häusern, Stegen und Pollern): Pflaster nur
um Häuser und am Hafen, sonst Gras, am Ufer Sand und Strandgras mit Böschung statt Kaimauer, flache Hügel landeinwärts,
Baumgruppen. Offen: echte Bäume, Wiesen und Satteldächer aus OSM über die Import-Skripte; Bäume als Windschutz.


- Gebäude: Satteldächer, wo OSM `roof:shape` liefert (Import-Skript erweitern, JSON neu erzeugen – nicht von Hand),
  Fensterreihen per Shader statt Geometrie.
- Bewuchs: Bäume und Büsche als instanzierte, einfache Modelle (`InstancedMesh`) aus OSM-Flächen
  (`natural=tree`, `landuse=grass`) – ebenfalls über `scripts/import-*.ts`.
- Kleinteile: Laternen, Bänke, Rettungsringe, Leitern – instanziert, wenige Modelle.

### Schritt 7 – Figuren (optional)

- Crew als einfach geriggte glTF-Figuren (Draco/Meshopt komprimiert) statt Kapseln, mit wenigen Animationen
  (stehen, Leine werfen, an Land springen). Zusammenspiel mit `src/hafen/crew.ts` prüfen.
- Fertige Bootsmodelle als glTF kommen **nicht** in Frage: Der Rumpf entsteht aus den Bootsdaten und muss zur
  Hydrodynamik passen. Boote werden über Schritt 1 schöner.

### Später: Kamera nicht unter Deck

Beim Heranzoomen darf die Kamera nicht in den Rumpf und nicht unter Deck geraten (heute begrenzt nur `minDistance`). Lösung:
je Bild die Kameralage bootsfest umrechnen und aus einer Hülle um Rumpf und Aufbau nach außen schieben, auch bei
Nachbarbooten, Kai und Molen.

### Später: Was Wellen im Hafenkino leisten könnten

Wellen nur als Bild ändern nichts an der Übung. Interessant werden sie mit Wirkung im Modell (eigener ADR, da die Physik
heute keine Wellen kennt). Nach Nutzen fürs Lernen:

1. **Schwell am Liegeplatz:** Das Boot ruckt an den Leinen. Zu kurze Leinen bekommen Lastspitzen, lange Leinen und Springs
   federn; Fender arbeiten. Passt direkt zum Leinenmodell.
2. **Welle eines vorbeifahrenden Schiffs:** kommt nach der Durchfahrt als Wellengruppe an; Leinen und Fender vorher richten.
3. **Einfahrt bei Seegang:** von achtern anlaufen, Boot giert, Ruder wird weich, vor der Mole steht kabbelige See; dahinter
   wird es ruhig. Macht sichtbar, wozu die Mole da ist.
4. **Aufstoppen und Boje bei Welle:** Das Boot verliert Fahrt gegen die See, die Boje tanzt, der Bug steigt.
5. **Mann über Bord:** Die Person verschwindet im Wellental; Ausguck halten.

**Umgesetzt** (nur fürs Bild): Schaum an den Steinmolen, je nach Wind und freiem Wasser davor; Nachbarboote, Bojen und
Tonnen wiegen sich.

Nummer 1 bis 5 sind für später festgehalten. Vorschlag: mit 1 und 2 als einer Lektion „Schwell im Hafen“ anfangen.

### Ausblick, nicht in diesem Plan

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
- `scene.ts` ist heute eine Datei für alles. Vor Schritt 2 aufteilen: `sky.ts`, `water.ts`, `postprocessing.ts`,
  `quality.ts`; `createStage` setzt sie zusammen.
- Shader in eigene `.glsl`-Strings oder Module auslagern, damit sie lesbar bleiben.
- Der Kartentisch-Rundumblick (`src/karte/panorama.ts`) ist nicht Teil dieses Plans, könnte aber Himmel und Wasser
  später mitbenutzen. Seiten importieren sich nicht gegenseitig – gemeinsame Teile daher nur über `src/view/`.

## Tests und Prüfung

- `npm run pruefen` wie immer; Physik ist nicht betroffen, solange die Bootslage auf Seegang nur
  dargestellt wird.
- **Umgesetzt:** Rauchtest je Darstellungsstufe (`hafenStufen`, siehe `docs/testing.md`).
- Vergleichsbilder (Screenshots) je Ansicht und Stufe für die manuelle Durchsicht; keine pixelgenauen
  Vergleiche, da GPU-abhängig.
- Leistung manuell auf einem älteren Smartphone und einem Laptop mit integrierter Grafik prüfen; Ergebnis in
  `docs/testing.md` vermerken.

## Entscheidungen

Entschieden:

- Nur das Hafenkino wird umgebaut (19.12.2026). Eine Lehrdarstellung als Umschalter im Segelplan entfällt damit.
- Die Boote gehören dazu: Mahagoni und Teak für die Vindö, wiederverwendet bei anderen Booten.

- Texturen werden gerechnet, nicht geladen.
- Das Boot wiegt sich nur kaum merklich (unter 1°), weil das Fahrmodell keine Wellen kennt.
- Folkeboot in Mahagoni natur.

Darstellungsstufen: ADR 0025.

## Reihenfolge

| Schritt | Umfang | Wirkung |
|---|---|---|
| 0 Darstellungsstufen | erledigt | Voraussetzung für alles, was Leistung kostet |
| 1 Boote | erledigt | groß, das eigene Boot ist immer im Bild |
| 2 Himmel und Licht | größtenteils erledigt | mittel, Grundlage für Lack und Wasser |
| 3 Wasser (3a und 3b erledigt) | erledigt | am größten |
| 4 Nachbearbeitung | erledigt | mittel |
| 5 Materialien im Hafen | mittel | mittel |
| 6 Hafenumgebung | groß (Import-Skripte) | mittel |
| 7 Figuren | offen | gering |

Als Nächstes empfohlen: Leistung auf einem älteren Smartphone messen; Holzmolen an Hafeneinfahrten (Birkholm, Sønderborg).
