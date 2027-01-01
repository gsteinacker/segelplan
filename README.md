# Segelplan

Ein virtueller Windkanal und Trimm-Simulator für Segelboote im Browser: Rumpf, Rigg und Segel in 3D,
Druckverteilung und Strömung an den Segeln, Kräfte, Krängung, Abdrift und Ruderlage – und ein
„Trimm am Boot“, mit dem sich Schoten, Traveller, Kicker, Holepunkte, Fallen und Achterstag direkt
verstellen lassen.

Live: <https://auguste-von-orust.de/segelplan/> – alle Apps auf der Startseite <https://auguste-von-orust.de/segelschule/>

Dazu gehört **Hafenkino** (`/hafenkino/`): An- und Ablegen und Manövrieren unter Motor mit denselben
Booten – längsseits an den Kai, in die Box zwischen Dalben, ins Päckchen, an die Mooringboje,
Ablegen aus einer Lücke, freies Fahren. Vor dem Start stellt man in einer Leiste unter dem Bild Aufgabe, Boot, Hafen,
Wind, Strom und „unter Segeln“ oder „unter Maschine“ ein; „↺ Neu“ holt sie im Spiel zurück. Gebäude und Mauern decken den Wind ab, gesteuert wird mit
Pinne oder Rad. Neben den Segelbooten gibt es einen Motorkreuzer (34 ft, Verdränger mit offenem Ruderstand), und jedes
Boot kann ein Bugstrahlruder bekommen (Q/E). Zehn Lektionen führen Schritt für Schritt durch typische Manöver (Radeffekt,
Aufstoppen, Wenden auf engem Raum, Eindampfen in die Spring, ablandiger Wind, Box bei Seitenwind,
rückwärts in die Box, Mooringboje, Päckchen). Jede Lektion und jede Aufgabe lässt sich auch
vorführen: Ein Autopilot fährt das Manöver mit Erklärung vor (wahlweise im Zeitraffer), danach
fährt man es selbst nach. Die Crew bringt die Leinen an Land (übersteigen, zuwerfen, Lasso an den
Dalben, Bootshaken an der Boje); was sie gerade tut, steht bei den Leinen. Wer welche Leine bringt
und an welchen Dalben, Poller oder welche Klampe, lässt sich auch selbst vorgeben. Neben dem
Übungshafen gibt es echte Häfen aus der dänischen Südsee: Ærøskøbing, Marstal, Faaborg,
Sønderborg, Bagenkop, Birkholm, Svendborg und Lyø, dazu Pula und Rovinj in Istrien und Mali Lošinj in der Kvarner-Bucht mit Muringplätzen und die niederländischen Häfen Oudeschild auf Texel, Vlieland, Terschelling sowie Enkhuizen und Medemblik am IJsselmeer. Die Umrisse von Kai, Molen, Stegen und Gebäuden
sowie die Seezeichen stammen aus OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL). Boxen mit
Dalben, Nachbarboote und die Lücke am Kai werden dazu erzeugt. Die Wassertiefen kommen aus EMODnet
Bathymetry, in neun Häfen und Buchten der Dänischen Südsee aus Danmarks Dybdemodel (50-m-Raster), in 15 niederländischen Häfen aus Peilungen von Rijkswaterstaat; im Hafen und in den gebaggerten Rinnen, die das Raster nicht auflöst, sind
es Richtwerte – nicht zur Navigation. Wird es flacher als der Tiefgang, läuft das Boot auf: langsam
angetastet kommt es rückwärts wieder frei, mit Fahrt sitzt es fest. Weitere Häfen:
`npx tsx scripts/import-harbors.ts` (Ausschnitt und Hafentiefe in `HARBORS` eintragen) und in
`src/hafen/plans/index.ts` Startpunkt, Box, Kai und ggf. Fahrwasser festlegen.

Im Aufbau ist der **Kartentisch** (`/kartentisch/`): Navigation und Kartenarbeit auf einer Papierseekarte.
Bisher gibt es eine Übungskarte der Dänischen Südsee (Mercator, 1 : 60 000, Gradnetz mit Randskalen,
Kompassrosen mit Missweisung, Tiefenstufen und Tiefenlinien, Lotungen, Seezeichen und Feuer mit Sektoren),
dazu Kursdreieck, Stechzirkel, Bleistift, Radierer und ein Leuchtfeuerverzeichnis, das aus denselben Daten
erzeugt wird. Küste und Seezeichen stammen aus OpenStreetMap/OpenSeaMap, die Tiefen aus EMODnet –
nicht zur Navigation. Weitere Reviere: `npx tsx scripts/import-chart.ts` (Ausschnitt in `CHARTS` eintragen).

## Entwickeln

```sh
npm install
npm run dev          # http://localhost:5173/segelschule/
npm run check        # TypeScript
npm test             # Physik-Selbsttest (Plattenvalidierung, Polare der Vindö 50)
npm run build        # Build nach dist/ (Root-Pfad)
npm run build:auguste  # Build für die Wurzel der Auguste-Webseite (ADR 0012)
npm run screenshots    # Kachelbilder der Startseite neu aufnehmen
```

## Dokumentation

- [Architektur](docs/architecture.md) – Aufbau, Modulgrenzen, Datenfluss, Auslieferung
- [Daten](docs/data.md) – Quellen, Lizenzen, Import der Häfen und Seekarten
- [Entscheidungen (ADRs)](docs/adr/README.md) – warum es so gebaut ist
- [Offene Themen](docs/plaene/reihenfolge.md) – empfohlene Reihenfolge, mit Links zu den Plänen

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

### Hafenkino (Manövriermodell, `src/physics/maneuver.ts`)

- Ebene Bewegung mit drei Freiheitsgraden (Längs-, Querfahrt, Gieren) in festen Zeitschritten,
  mit mitbewegtem Wasser (hydrodynamische Massen) und Munk-Moment.
- Längswiderstand aus dem Rumpfmodell des Segelplans; Querströmung am Rumpf streifenweise,
  Kiel in Abschnitten über seine Länge (ein Langkiel dämpft das Gieren stärker).
- Propeller: Pfahlzug nach Impulstheorie aus Motorleistung und Durchmesser, Schub fällt mit der
  Fahrt; achteraus je nach Propellertyp schwächer. **Radeffekt** am Heck, achteraus stark,
  verschwindet mit Fahrt. Ruder teils im **Schraubenstrahl** (Impulsgrenze der Strahlumlenkung).
  Beim **Langkiel** hängt das Ruder als Klappe am Kiel: geringerer Auftriebsanstieg, Nachstrom hinter
  dem Kiel, nur teilweise Umlenkung des Strahls aus dem Propellerausschnitt und zusätzliche
  Gierdämpfung bei wenig Fahrt. Er dreht weit und lässt sich gegen den Radeffekt kaum auf der Stelle wenden.
- **Motorboot**: flacher Kiel, Spatenruder hinter dem Propeller, Windangriff aus Steuerhaus und Bimini
  statt Rigg (`boat.motor`); nur im Hafen (`HARBOR_BOATS`), nicht im Segelplan.
- **Bugstrahlruder** (`hull.bowThruster`): Querkraft am Bug nach Herstellerfaustregel (≈ 0,35·LüA² kp,
  Motorboote 0,45·LüA²), läuft in ¼ s an und verliert mit Fahrt schnell an Wirkung (bei 4 kn ≈ 12 %).
- **Windversatz** aus Windangriffsflächen von Rumpf, Aufbau, Masten und Rollfock.
- Fender als weiche Feder mit Dämpfung an Kai, Steg, Dalben und Nachbarbooten.
- **Leinen** (`src/hafen/crew.ts`): elastische Polyamid-Festmacher (Dehnsteifigkeit, Dämpfung,
  Bruchlast), Vor-/Achterleinen und Springs, auf Slip oder an Land belegt, auslaufend beim Lasso.
- **Crew**: geht an Deck zur Klampe, steigt über (≤ 1 m Abstand, ≤ 0,9 kn), wirft Leinen zu oder
  legt sie mit dem Lasso über Dalben (≤ 2,5 m); muss beim Ablegen wieder an Bord.
- **Kennmanöver** (`src/physics/trials.ts`): Höchstfahrt, Stoppweg, Drehkreis, Radeffekt, Treibfahrt.
  Die Autopiloten bemessen damit ihre Wege. Korrekturfaktoren je Boot lassen sich in den Bootsdaten
  setzen (`hull.manoeuvre`: Schub, Schub achteraus, Ruder, Radeffekt, Windangriff).
- Motorleistung (`hull.enginePower`, kW) und Drehsinn (`hull.propHand`) sind, wo nicht angegeben,
  **geschätzt** (Faustregel nach Verdrängung, rechtsgängig). `npm test` prüft Fahrt, Drehkreis,
  Radeffekt-Richtung und Windversatz auf Plausibilität.

Ein bestimmtes Boot lässt sich direkt verlinken: `/segelplan/?boot=vindo50ketch` bzw. `/hafenkino/?boot=vindo50ketch` (Kennungen siehe
`src/model/boats.ts`).

## Auslieferung

Der Build wird von der Action der Auguste-Webseite (`gsteinacker/auguste-von-orust`) nach dem
Jekyll-Build in die Wurzel von `_site/` gebaut (`segelplan/`, `hafenkino/`, `kartentisch/`, `segelschule/`) und mit der Seite zusammen auf GitHub Pages
ausgeliefert. Ein Push auf `main` stößt diesen Neubau per `repository_dispatch` an
(Secret `AUGUSTE_DISPATCH_TOKEN`, siehe `.github/workflows/ci.yml`).
