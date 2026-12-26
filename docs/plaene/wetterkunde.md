# Plan: Wetterkunde als eigene App

Reihenfolge aller offenen Themen: [reihenfolge.md](reihenfolge.md)

- Stand: 2026-12-13
- Status: Entwurf, Entscheidungen offen (unten)
- Löst ab: „Stufe 3 – Wetterkunde“ in [ausbildung-kartentisch.md](ausbildung-kartentisch.md). Inhalte und
  Prüfungsbezug von dort gelten weiter; geändert ist, **wo** das Wetter stattfindet und **wie** es aussieht.

## Wunsch des Nutzers (2026-12-13)

- Wetter **erkennen** können: Außenansichten so realistisch wie möglich, gern echte Fotos aus dem Netz.
- Wetter zunächst **getrennt** halten, nicht in Törn und Szenarien einarbeiten.
- Eigener Menüpunkt auf oberster Ebene; geprüft werden soll auch eine eigene App, die auf dem Smartphone läuft.
- Aufgaben, die eher zur Wetterkunde gehören, dorthin umziehen.

## Was sich gegenüber Stufe 3 ändert

| Stufe 3 (alt) | Neu |
|---|---|
| Himmel und Seegang im Rundumblick gezeichnet (Wolken als Schichten) | **Fotos** für Himmel und Seegang; gezeichnet wird nur, was Fotos nicht können (Bodendruckkarte, Wolkenfolge als Skizze) |
| Wetter vor der Abfahrt in Törn und Szenario (`wx-auslaufen`) | zurückgestellt; erst wenn der Wetterbereich steht |
| Aufgaben `wx-*` in der Aufgabenliste des Kartentischs | eigene App mit eigener Liste |
| Wettermodell sofort für den Fahrkern | Wettermodell zuerst nur, um Bericht, Karte und Barogramm stimmig zu erzeugen |

Begründung für Fotos: Ein in three.js oder SVG gezeichneter Himmel sieht nie aus wie ein echter. Wer
Altostratus von Cirrostratus unterscheiden lernen soll, braucht echte Bilder – und mehrere je Gattung, damit
man nicht ein Bild auswendig lernt, sondern das Merkmal.

## Bildquellen

Nur Bilder mit klarer, freier Lizenz; Herkunft je Bild prüfen und mit Urheber und Lizenz in einer
Quellenliste einchecken (wie die Geodaten, ADR 0004: nichts zur Laufzeit laden).

| Quelle | Inhalt | Lizenz | Bewertung |
|---|---|---|---|
| NOAA/NWS-Heft mit Seegangsfotos für Windschätzung an Bord (NOAA Repository noaa/56110, auch weather.gov SeaState.pdf) | Seegang Bft 0–12, je ein Foto | im Repository als CC0/Public Domain geführt | **erste Wahl für Seegang**; je Bild prüfen, ob es wirklich von NOAA stammt |
| Wikimedia Commons „Beaufort scale 0–12.jpg“ | dieselbe Fotoserie | PD-USGov (Arbeit des NWS) | gleiche Bilder, bequemer herunterzuladen; Herkunftsangabe prüfen |
| Wikimedia Commons, Kategorien je Wolkengattung, „Featured/Quality pictures of clouds“ | alle 10 Gattungen, viele Arten, auch über See | meist CC BY / CC BY-SA, teils PD | **erste Wahl für Wolken**; Namensnennung und Lizenz je Bild, CC BY-SA verlangt Weitergabe der Bilder unter gleicher Lizenz (für Bilder unproblematisch) |
| NOAA Photo Library, NWS-Wolkentafel (Sky Watcher Chart) | Wolken, Nebel, Gewitter | US-Regierungswerk meist gemeinfrei, **aber** einzelne Fotos fremder Urheber | nur Bilder mit NOAA/NWS/NASA-Urheber |
| WMO International Cloud Atlas | maßgebliche Referenz | © WMO und Fotografen | **nicht verwenden**, nur zum Abgleich der Bestimmung |
| DWD | Seewetterbericht (Text) | Text als Vorlage für den Stil, Bodendruckkarten: Nutzungsbedingungen prüfen | Bericht im DWD-Stil selbst erzeugen (wie geplant) |

Namensnennung (Pflicht, in Deutschland wird bei fehlender oder falscher Angabe abgemahnt):

- Jedes CC-BY/CC-BY-SA-Foto zeigt **unter dem Bild** Urheber, Lizenz (mit Link auf den Lizenztext) und Link zur
  Bildseite; dazu eine vollständige Quellenliste in der App. Gemeinfreie Bilder (PD/CC0) nennen die Herkunft
  trotzdem.
- Die Angaben werden **beim Herunterladen** je Bild in eine eingecheckte Liste geschrieben (Skript
  `scripts/import-wetterfotos.ts`), nie von Hand nachgetragen. Ein Test prüft, dass jedes ausgelieferte Bild einen
  vollständigen Eintrag hat.
- CC BY-SA: zugeschnittene oder verkleinerte Fassungen stehen unter derselben Lizenz; das steht in der
  Quellenliste. Für den Code der App gilt das nicht.
- Eigene Fotos des Nutzers: Urheber und Lizenz ebenso eintragen.

Grenzen der Fotos:

- Fotos zeigen einen Augenblick. Abläufe (Wolkenfolge einer Warmfront, Böenwalze zieht auf) brauchen eine
  **Fotoreihe** oder eine Skizze – Reihen aus Commons zusammenstellen ist mühsam, die Skizze ist ehrlicher.
- Fotos „über See“ sind seltener als über Land. Für Wolken ist das egal, für Seegang nicht – dort nur die
  NOAA-Serie und ausgesuchte Commons-Bilder von See.
- Bildgröße: je Bild ~150–250 KB (WebP, lange Kante 1600 px). 60–80 Bilder ≈ 10–15 MB – das verträgt die
  statische Auslieferung (ADR 0006), sollte aber erst beim Aufrufen der App geladen werden.

## Eigene App oder Teil des Kartentischs? (geprüft 2026-12-13)

| | Eigene App `wetter/` | Teil des Kartentischs |
|---|---|---|
| Smartphone | gut machbar: Foto, Auswahl, Erklärung – eine Spalte, große Knöpfe; Hauptziel neben dem Tablet | der Kartentisch ist bewusst nicht fürs Smartphone (Werkzeuge, Seekarte); der Wetterteil erbte den Hinweis „besser am Rechner“ |
| Ladegröße | nur Fotos und kleiner Code; keine Seekarte, kein three.js | Seekarten-JSON und `lessons.ts` (~3500 Zeilen) werden mitgeladen, obwohl Wetter sie nicht braucht |
| Aufgabenoberfläche | neu, aber klein: Foto oder Text, Auswahl, Prüfen, Erklärung; die Aufgaben des Kartentischs hängen fast alle an Karte und Revier (`Ctx`), ihr Gerüst taugt kaum zum Herauslösen | vorhanden (Auswahl, Scheinfilter, Zählung) |
| Getrennt halten (Wunsch) | ergibt sich von selbst | braucht Disziplin; Törn und Szenario liegen daneben |
| Später Wetter im Törn | Wettermodell in `src/physics/wetter.ts` und Buch „Wetter“ in einem gemeinsamen Modul (`src/wetter-kern/` o. Ä., ohne Seitenbezug) – der Kartentisch nutzt es ebenso | direkt |
| Aufwand einmalig | sechste Seite nach ADR 0012: Verzeichnis, Vite-Eingang, `LINKS`, Menü ☰, Kachel auf der Startseite, Hilfe, Zähler, Testgruppe in `scripts/testplan.ts`; neuer ADR | gering |
| Prüfungsbezug | entfällt (Entscheidung 2026-12-13): Wetter gehört zu allen Scheinen, ein Filter trennt nichts | vorhanden |

**Ergebnis: eigene App.** Ausschlaggebend sind das Smartphone und der Inhalt: Wetterkunde braucht keine
Seekarte, sondern Bilder und kurze Fragen – genau das, was auf dem Telefon gut geht und auf dem Kartentisch
stört. Die Aufgabenoberfläche des Kartentischs mitzunehmen lohnt nicht; sie ist an Karte und Messwerkzeuge
gebunden. Der Mehraufwand ist einmalig und bekannt (Muster: Kartentisch als dritte App).

Folgen:

- **Mobil zuerst** gestalten: eine Spalte, Foto in voller Breite, Wischen zum nächsten Bild, Tippziele ≥ 44 px;
  am Rechner zweispaltig (Foto links, Fragen rechts). Bilder in zwei Größen (`srcset` 800/1600 px).
- **Start ohne Auswahlzwang:** „Wolke bestimmen“ und „Wind schätzen“ als große Kacheln, Liste der Themen darunter.
- Die Startseite der Segelschule wirbt mit „auf dem Rechner oder Tablet“ – für die Wetter-App „auch auf dem
  Telefon“.
- `sm-windstrom` zieht mit Kennung um; die Zählung (ADR 0013) läuft über die Kennung weiter.
- Kartentisch bleibt unverändert, bis Wetter im Törn dran ist; dann nutzt er das gemeinsame Modell.
- Neuer ADR „Wetter-App mit Fotos“: eigene Seite, Bildquellen und Lizenzen, Bilder eingecheckt statt geladen.

## Aufbau der App

1. **Himmel** – Wolken bestimmen: Foto, Gattung wählen (Ci, Cc, Cs, Ac, As, Ns, Sc, St, Cu, Cb), danach
   Erklärung mit Merkmal („Halo → Cs“, „Sonne wie durch Milchglas → As“). Dazu „Was bedeutet das?“ (Cs nach Ci:
   Warmfront in 12–24 h – Modell, Lehrbuchregel).
2. **Seegang** – Windstärke schätzen: Foto, Bft wählen; ±1 Bft gilt als richtig, die Erklärung nennt die
   Merkmale (Schaumkronen vereinzelt/überall, Gischt, Schaumstreifen).
3. **Wetterlage** – Bodendruckkarte (SVG, erzeugt aus dem Wettermodell): Wind am Ort nach Richtung und Stärke,
   Buys-Ballot, was kommt in 12 h; Fronten und Wolkenfolge als Skizze mit Fotos der Gattungen.
4. **Seewetterbericht** – erzeugter Bericht im DWD-Stil zur selben Lage; eigenes Gebiet heraussuchen,
   Starkwind/Sturm, Sicht, Seegang. Shipping Forecast zum Vergleich.
5. **Nebel, Gewitter, Lokalwind** – Wissensaufgaben mit Fotos (Seenebel, Strahlungsnebel, Böenwalze),
   Taupunkt-Aufgabe `wx-nebel`.
6. **Buch „Wetter“** zum Nachschlagen (Beaufort-Tafel mit Fotos, Wolkentafel, Frontenschema, Begriffe des
   Seewetterberichts).

Barogramm (`wx-himmel` alt: Himmel + Barometerverlauf) bleibt als Aufgabe, aber mit Foto statt gezeichnetem
Himmel.

## Aufgaben, die umziehen

| Aufgabe heute | Gruppe heute | Vorschlag |
|---|---|---|
| `sm-windstrom` Wind gegen Strom | Seemannschaft | **umziehen** nach Seegang – ist Seegangskunde |
| `sm-nebel` Nebel zieht auf | Seemannschaft | **bleibt** (Verhalten nach KVR 19/35); Entstehung und Vorhersage von Nebel neu als `wx-nebel` im Wetterbereich, mit Verweis hin und her |
| `gz-stau` Windstau | Gezeiten | **bleibt** (Rechnung mit Gezeitentafel); im Wetterbereich nur als Verweis |
| `flach` Wasserstand durch Wind | Kompass und Flachwasser | **bleibt** (Rechnung); ein Wissensteil „Wind macht Wasserstand in der Ostsee“ kann in den Wetterbereich |
| Ankerplatz bei drehendem Wind (Frage in `sm-anker`) | Seemannschaft | bleibt |

Umziehen heißt: Kennung bleibt gleich (ADR 0013 zählt über die Kennung), Fortschritt im `localStorage` muss
mitkommen – bei Variante A unter neuem Schlüssel, also Übernahme beim ersten Aufruf.

## Beaufort-Serie (Vorrang, Wunsch des Nutzers 2026-12-13)

- **Entschieden 2026-12-13: keine Fotos aus dem NOAA-Heft** „Guide to Sea State, Wind, and Clouds“ und keine
  Commons-Kopien davon („Beaufort scale 0–12.jpg“). Das Heft nennt keine Fotografen; ob die Bilder NOAA gehören,
  ist nicht belegt.
- Fotos aus der NOAA Photo Library mit NOAA-Mitarbeiter als Fotograf sind dagegen gemeinfrei und erlaubt.
- Commons-Kategorien „Oceanic whitecaps“, „Ocean surface waves“, „Sea spray“ zeigten fast nur Brandung –
  vom Nutzer abgewählt. Gesucht sind Fotos **von Bord auf offener See**.
- Quellen für den Seegang: gezielte Commons-Suche (Schiff, schwere See, Beaufort in der Beschreibung),
  NOAA Photo Library, eigene Fotos des Nutzers (Bft 0–5), dazu die gezeichneten Bildchen als Modell der Skala.
- Bft-Angabe je Foto: aus der Beschreibung, sonst geschätzt und als „geschätzt“ markiert; in Aufgaben gilt ±1 Bft
  als richtig.

## Merkblätter (in der App, zum Ausdrucken)

- Teil der App (Wunsch des Nutzers 2026-12-13): eigener Menüpunkt „Merkblätter“; jedes Blatt als Seite der App,
  am Telefon lesbar (Tabelle stapelt sich), mit Knopf „Drucken“ und Druck-CSS für genau eine A4-Seite.
- Inhalt aus denselben Daten wie die Aufgaben (Gattungen, Beaufort-Stufen), damit Blatt und Erklärungen nicht
  auseinanderlaufen.
- Entwürfe, beide auf eine A4-Seite geprüft (Chrome, Druck als PDF):
  - Beaufort-Skala: `docs/plaene/prototypen/beaufort-merkblatt.html`
  - Wolken erkennen (zehn Gattungen, Stockwerke, Warm- und Kaltfront, Bestimmen in drei Fragen):
    `docs/plaene/prototypen/wolken-merkblatt.html`
- Später: Seewetterbericht lesen.

## Wettermodell

Wie in Stufe 3: `src/physics/wetter.ts` ohne DOM, wenige vorbereitete Lagen (Tief zieht durch, Hochlage,
Gewitterlage, Seenebellage). Neu: das Modell liefert zu jeder Lage und Stunde auch, **welche Fotos passen**
(Gattung, Bft, Sicht) – so zeigen Bericht, Karte und Foto dasselbe Wetter. Kennzeichnung „Modell, nicht zur
Navigation“.

## Später (nicht jetzt)

- Wetter in Törn und Szenario (Wetter vor der Abfahrt, Wetterfenster im Passage Plan).
- Himmel im Rundumblick des Kartentischs nach dem Wettermodell – dann gezeichnet, die Fotos dienen als Vorbild.
- Veränderliches Wetter unterwegs (eigener ADR).

## Offene Entscheidungen

1. ~~Eigene Seite oder Menüpunkt im Kartentisch?~~ Eigene App (bestätigt 2026-12-13).
2. ~~Name?~~ „Wetterkunde“.
3. Reihenfolge: Vorschlag Himmel und Seegang zuerst (Fotos, ohne Wettermodell lieferbar), dann Wetterlage und
   Bericht mit Modell.
4. ~~Bilder?~~ (Eigene Fotos bestimmt: [wetterkunde-eigene-fotos.md](wetterkunde-eigene-fotos.md).) Vorschlagsliste zum Abnicken, „je mehr, desto besser“; dazu eigene Fotos des Nutzers, Wolken darin
   bestimmt Claude.
5. Keine Zuordnung zu Scheinen.
