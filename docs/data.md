# Daten

Alle Geodaten sind Übungsdaten – **nicht zur Navigation**.

## Quellen

| Daten | Quelle | Lizenz / Bedingungen | verwendet in |
|---|---|---|---|
| Küste, Molen, Stege, Gebäude, Seezeichen, Orte | OpenStreetMap / OpenSeaMap (`seamark:*`) über Overpass | © OpenStreetMap-Mitwirkende, ODbL | Hafenkino, Kartentisch |
| Tiefen Kartentisch, alle dänischen Häfen | Danmarks Dybdemodel 50 m (DDM50), Geodatastyrelsen | frei mit Quellenangabe, siehe [`scripts/data/DDM50-VILKAAR.md`](../scripts/data/DDM50-VILKAAR.md) | Kartentisch, Hafenkino |
| Tiefen Deutsche Bucht, Ostfriesisches Watt | EasyGSH-DB Bathymetrie 2016, Bundesanstalt für Wasserbau (WCS, Höhen über NHN) | CC BY 4.0, „nicht tauglich für Navigation“ | Kartentisch |
| Tiefen in 15 niederländischen Häfen | Rijkswaterstaat, Bodenhöhen über NAP (WCS `geo.rijkswaterstaat.nl`): Fahrwasser 1 m, Küste und Vaklodingen 20 m, Raster aus der Inland-ENC Zeeland 10 m | CC0 (1 m, 20 m), „geen beperkingen“ (Zeeland-Raster); alle „niet geschikt voor navigatie“ | Hafenkino |
| Tiefen Kanalinseln | Shom, MNT bathymétrique de façade Atlantique (HOMONIM), 0,001°, Bezug PBMA | Licence Ouverte 2.0, Quellenangabe Shom | Kartentisch |
| Gezeiten, Gezeitenströme, Windstau | eigenes Modell (`src/physics/tide.ts`) je Gezeitengebiet, gerundete Richtwerte (Helgoland, St Helier) | – (nicht amtlich) | Kartentisch |
| Tiefen Fahrwasser Pula, Mali Lošinj | OpenSeaMap Water Depth | PDDL | Hafenkino |
| Tiefen Hafenkino, Landhöhen, Lücken | EMODnet Bathymetry (WCS) | frei mit Quellenangabe | Hafenkino, Kartentisch |
| Geländehöhen in Schweden (Käringön) | Lantmäteriet, Markhöjdmodell (Laserscan, 1 m, RH 2000), STAC `https://api.lantmateriet.se/stac-hojd/v1`, Sammlung `dtm-cog`; Anmeldung über `.lantmateriet` (nie committen), `scripts/lantmateriet.ts` | CC BY 4.0, „© Lantmäteriet“ | Hafenkino |
| Hafentiefen | Richtwerte nach Hafenhandbüchern (`HARBORS` in `import-harbors.ts`) | – | Hafenkino |
| Leuchtfeuer Hafenkino | OpenStreetMap / OpenSeaMap (`seamark:light:*`), verglichen mit Dansk Fyrliste 2022 (Søfartsstyrelsen) | © OpenStreetMap-Mitwirkende, ODbL | Hafenkino bei Nacht |
| Häuser der niederländischen Häfen (Form, Höhe, Baujahr) | 3DBAG, LoD 2.2 | © 3DBAG by tudelft3d and 3DGI, CC BY 4.0 (vereinfacht) | Hafenkino |
| Bootsdaten | auguste-von-orust.de, Keel Index, sonst Richtwerte | – | alle |

Die Quellenangaben stehen sichtbar im Kartenrand, in den Hafenplänen (`attribution`) und auf der Hilfeseite der jeweiligen App.
Wer neue Daten hinzufügt, muss die Angabe dort ergänzen.

## Revierkarten (`scripts/import-reviere.ts`)

Hafenwahl ([ADR 0034](adr/0034-hafenwahl-auf-revierkarten.md)): `src/hafen/reviere.json` enthält je Revier die stark vereinfachte Küste aus OpenStreetMap und die Lage der
Häfen. Nach jedem neuen Hafen das Skript laufen lassen, sonst schlägt `test-hafen` an. Reviere und Ausschnitte stehen in `REVIERE`; Seen, die
nicht zur Küste gehören (IJsselmeer, Oosterschelde), stehen dort mit ihrer Nummer.

## Hafenpläne (`scripts/import-harbors.ts`)

```sh
npx tsx scripts/import-harbors.ts [id …]
```

- Ausschnitte in `HARBORS` (bbox S, W, N, E und Hafentiefe).
- Rohdaten werden in `.cache/osm/` und `.cache/depth/` zwischengespeichert (nicht eingecheckt).
- Ausgabe `src/hafen/plans/<id>.json` in lokalen Metern (x Osten, y Norden, Ursprung Mitte des Ausschnitts):
  Land, Molen, Stege, Gebäude (nur nahe am Wasser), Seezeichen, Dalben, Tiefenraster 10 m.
- **Bestellte Felder** (`src/view/felder.ts`, nur dänische Häfen): Lage der Äcker aus OpenStreetMap (`landuse=farmland`), Frucht, Teilung großer Flächen
  und Saatreihen erfunden (Modell, Anfang Juni). Kühe behalten ihre Weide.
- `--nur-umgebung` trägt nur Bäume, Baumreihen und Flächen (Wald, Gebüsch, Gras, Acker, Strand) nach, allein fürs Bild. Stege,
  Boxen und Windschutz, auf die Tests abgestimmt sind, bleiben unverändert.
- Im Hafen – wo das grobe Raster nichts taugt – wird die Hafentiefe als Richtwert eingesetzt, mit Übergang nach außen.
- **Danmarks Dybdemodel** (`ddm` in `HARBORS`): alle 31 dänischen Häfen nehmen die Tiefen draußen daraus. Neun aus dem Ausschnitt des Kartentischs
  (`ddm50-suedsee.bin.gz`), die übrigen aus einem eigenen (`ddm50-<id>.bin.gz`). `--nur-tiefen` rechnet nur ihr Raster neu, ohne Netz. Für einen neuen Hafen `ddm: '<id>'` eintragen:
  Liegt die ganze Datei in `.cache/chart/ddm_50m.dybde.tiff` (134 MB, Anmeldung), schneidet der Import den Ausschnitt selbst. Danach Ankerlieger und Tonnenpaare
  prüfen (`test-hafen.ts`): Das Modell zeigt Flachs, die EMODnet verschmiert.
- **Rijkswaterstaat** (`rws` in `HARBORS`, `scripts/rws.ts`): Cadzand, Veere, Haringvreter, Brouwershaven, Vlissingen, Oudeschild, Vlieland, Terschelling, Enkhuizen, Medemblik, Lemmer, Stavoren, Hoorn, Hindeloopen und Workum nehmen die Tiefen draußen aus den Bodenhöhen von
  Rijkswaterstaat, je 10-m-Feld das feinste Raster mit einem Wert (1 m, dann 20 m, dann Zeeland-Raster). Ausschnitte eingecheckt (`scripts/data/rws-<id>.bin.gz`), `--nur-tiefen` rechnet
  ohne Netz neu; zum Aktualisieren die Datei löschen. Tiefe = Wasserstand der Karte − Höhe: Vlissingen −2,56 m und Cadzand −2,52 m NAP (LAT, binnenvaartkennis.nl/nap-taw-lat-omrekenen;
  waterkaart.net nennt für Vlissingen −2,53), Grevelingen −0,20 m (Peilbesluit 2013, Staatscourant 2013-2524), Veerse Meer −0,30 m (Winterstand, Staatscourant 2009-5629; im Sommer steht das
  Wasser höher), Oudeschild −1,17 m, Vlieland und West-Terschelling −1,48 m (LAT, dieselbe Tabelle), IJsselmeer und Markermeer −0,25 m (Wintermittel, Peilbesluit 2018; im Sommer
  −0,10 bis −0,30 m). Gepeilte Felder behalten ihren Wert auch neben Stegen und Molen. **Ausnahmen mit Richtwert** (`nurIm`): Hafenbecken Cadzand (das Raster mittelt dort Molen und Strand) und
  Vorhafen samt Becken Vlissingen (gepeilt nur 1 bis 2 m unter LAT, so käme ohne Tide niemand hinein), Hafenbecken Oudeschild, Vlieland und Terschelling
  (Landhöhen im Raster). Lücken in Kanälen und Becken bekommen höchstens den Richtwert des Hafens. Workum ist nur vor der Küste erfasst. **Nicht erfasst:** Goes, Middelburg, Zierikzee; dort bleibt alles angenommen.
- **Marstal, Søndre Løb:** Die südliche Rinne wird gebaggert (Kystdirektoratet, Genehmigung 2025-6085, ohne Tiefenangabe); das Dybdemodel zeigt zwischen den Tonnen nur 1 bis 2 m.
  Eingeprägt entlang der Tonnen, 30 m breit und 2,5 m tief: **geschätzt**, ohne Beleg für die Tiefe.
- **Birkholm, Rinne:** im Dybdemodel nicht enthalten, an ihrer Stelle zeigt es zwischen den Pricken nur 0,1 bis 1,2 m. Eingeprägt zwischen den Pricken (Lage aus OpenStreetMap) gut 10 m breit und 2,0 m tief bei Mittelwasser
  (birkholmbeboerforening.dk/havnen, gelesen 2026-12-25; dort auch: zeitweise versandet). Der Richtwert gilt nur im Becken (`nurIm`), nicht wie sonst bis 90 m um die Stege.
- **Feuer** (`feuer`): Ort, Höhe, Farbe, Kennung und Sektoren, auch knapp außerhalb des Ausschnitts. `--nur-feuer` trägt nur sie in
  die vorhandenen Pläne ein; ein voller Neuimport ändert Stege und Boxen, auf die Tests abgestimmt sind. Höhe ohne Angabe: 3,5 m.
  Laternen siehe „Licht bei Nacht“.
- **Abgleich mit der Dansk Fyrliste 2022** (Test „Feuer echter Häfen“): 30 Feuer stimmen in Farbe, Art und Wiederkehr überein und
  liegen höchstens 32 m daneben. Abweichungen, so belassen wie in OpenStreetMap: In Ærøskøbing fehlt das feste grüne Unterfeuer
  (C1076, F.G auf 11 m), dort steht nur das Blitzfeuer am selben Mast. In Marstal endet der weiße Sektor bei 289,4° statt 290,4°.
  Birkholm hat in beiden Quellen kein Feuer. Befeuerte Tonnen stehen nicht in der Liste und sind nicht verglichen.
- **Ærøskøbing, Rinne zur Marina:** Das 50-m-Raster zeigt zwischen den Tonnen stellenweise nur 1,1 bis 2,5 m. Darum ist die Rinne eingeprägt,
  in der Lage nach den Tonnen aus OpenStreetMap. **Geschätzt:** ihre Tiefe (3,5 m); veröffentlicht fanden sich nur Hafentiefen
  (alter Hafen 3,5 bis 4,5 m, Marina 1,7 bis 2,5 m, boatview.io, gelesen 2026-12-23).
- **Seezeichen** (`marks`): Tonnen und Baken, auch bis 450 m außerhalb des Ausschnitts; `--nur-zeichen` trägt nur sie nach. Gezeichnet mit
  Farben und Toppzeichen nach IALA A, Größe und Bauform sind Darstellung (`src/view/seezeichen.ts`).
- **Dänische Häfen mit größerem Ausschnitt** (`ursprung` in `HARBORS`): Die ersten acht waren zu knapp geschnitten, Altstädte und Stadthäfen fehlten. Der Nullpunkt
  bleibt fest, damit Startpunkte und Plätze in `plans/index.ts` stimmen. Dort sortiert der Import auch Scheinuntiefen aus: Das 50-m-Raster mischt Molen mit
  Wasser und zeigt davor Flecken mit 0 bis 2 m (`ohneScheinuntiefen`, Faustregel; jede entfernte Stelle steht in der Ausgabe). Reste füllen `luecke`-Rinnen.
- **Steilküste** (`steil` in `HARBORS`, bisher Korshavn): Das Gelände steigt gleich hinter dem Ufer an statt erst nach 25 m, und die Höhen werden um einen Faktor
  angehoben, weil das grobe Raster Kuppen abflacht (Bæsbanke: rund 25 m). Leitfeuer und Dreieckstafel sind nach Fotos gebaut, Maße geschätzt; die Farben der
  Ferienhäuser (`ferienhaeuser`) sind den Fotos nachempfunden, ihre Verteilung ist erfunden.
- **Naturufer** (`naturufer` in `plans/index.ts`, `src/view/naturufer.ts`, Dänische Südsee): Sandstreifen, Schilf und Findlinge statt Steinkante. Der Verlauf folgt der Uferlinie, die
  Verteilung ist erfunden. Schmales Land gilt im Hafen als Mole und behält seine Kante. Nicht in Häfen mit Tide: Dort fiele der Streifen trocken.
- **Kartendetails** (für alle Häfen, `details: false` schaltet ab; nachtragen mit `--nur-details`): Hecken, Wege, Deiche, Gräben, Teiche, bewohnte Grundstücke, Bänke, Laternen, Fahnenmasten, Kräne
  aus OpenStreetMap (`umgebung.linien` usw.). Gezeichnet in `landschaft.ts` und `kleinteile.ts`, nur fürs Bild. Geschätzt: Breiten, Höhen (Deich 1,5 m), Bäume auf den Grundstücken.
  Farben der Häuser auf Birkholm nach Fotos (visitdenmark.com, gesehen 2026-12-26, nur als Vorlage), die Zuordnung ist erfunden; Hafenhäuschen nach Foto.
  Faaborg: Häuserblocks mit Innenhof sind in OpenStreetMap Relationen; `bloecke: true` holt sie (`--nur-bloecke`), im Bild werden daraus Zeilen schmaler Häuser; Krankenhäuser, Schulen, Rathäuser usw. (`grossbauten`) bleiben Einzelbauten. Ebenso in Sønderborg, Svendborg, Kerteminde und Vordingborg. Echt ist die
  Außenkante, Breiten, Höhen, Farben und Fachwerk sind erfunden nach Fotos (visitdenmark.com, commons.wikimedia.org, gesehen 2026-12-27). Fähren an den Anlegern der
  Fährlinien aus OpenStreetMap, Faaborg III 40 × 11 m (vesselfinder.com), die nach Søby geschätzt; Holzsegler am Yderhavn erfunden (`src/view/schiffe.ts`).
  Ærøskøbing: Badehäuschen am Vesterstrand einzeln aus OpenStreetMap (`badehuetten`; die nördlichen liegen außerhalb des Ausschnitts), Farben erfunden nach dem Vorbild von
  Fotos (visitdenmark.com, bolius.dk, gesehen 2026-12-27), Höhe geschätzt.
  Troense: Farben und Reetdächer nach Fotos (visitdenmark.com, lex.dk, gesehen 2026-12-27), Verteilung erfunden, Höhe des Hotels geschätzt. Thurø Bund: Aussehen der
  schwarzen Reethütten nach Foto (visitdenmark.com, gesehen 2026-12-27), ihre Zuordnung angenommen.
  Lyø Kirke: Grundriss aus OpenStreetMap, Aussehen nach Foto (ebenda), Höhen geschätzt. Breite Scheunen der Dörfer tragen flacher geneigte Dächer (Faustregel).
- **Split, Trogir, Hvar, Herkunft:** Küste, Stege, Häuser, Palmen, Tonnen und Feuer aus OpenStreetMap, Tiefen draußen aus EMODnet. **Geschätzt:** Hafentiefen, Fahrrinnen und
  ihre Breite, Höhen der meisten Bauten, Farben der Häuserzeilen, Lage und Größe der Fähren (nach „Tin Ujević“, 98 m). Trogir: Kamerlengo nach dem Umriss der Karte, Hauptturm 24 m nach Foto
  geschätzt (Quellen nennen 20,5 und 30 m); Brücken nach Čiovo und zum Festland von Hand eingetragen (`querung`); zwei grüne Baken tragen in der Karte rotes
  Licht, hier grün (`lichtFarbe`). Hvar: Ankerverbot in der Bucht nach cruiserswiki.org (Stand 2010, gelesen 2026-12-27).
- **Inseln vor Split, Herkunft** (Vis, Komiža, Milna, Korčula, Stari Grad, Vrboska, Bol, Maslinica und die Ankerbuchten Šešula, Vinogradišće, Stončica, Stiniva, Krknjaši,
  Lučice): Küste, Häuser, Stege und Feuer aus OpenStreetMap, Tiefen draußen aus EMODnet. Hafentiefen als vorsichtige Richtwerte, soweit gefunden nach cruiserswiki.org (gelesen
  2026-12-27); für Maslinica fand sich keine Angabe. **Geschätzt:** Fahrrinnen, Höhen der Kirchen und Türme, Ankerplätze und Lieger. Stiniva: Felswände bis ans Wasser
  (`steil`, Überhöhung 1,3 geschätzt), die Bojen fehlen.
- **Dubrovnik, Mljet, Lastovo, Herkunft** (Dubrovnik, Gruž, Komolac, Cavtat, Šipanska Luka, Lopud, Polače, Pomena, Okuklje, Skrivena Luka, Zaklopatica): Küste, Häuser, Stege, Feuer und Verlauf der
  Stadtmauer aus OpenStreetMap (Länderauszug von Geofabrik, Stand 2026-12-26), Tiefen draußen aus EMODnet. Hafentiefen als Richtwerte nach my-sea.com, CruisersWiki und SeaHelp (gelesen 2026-12-27);
  für Lopud und Okuklje fand sich keine Angabe. **Geschätzt:** Fahrrinnen, Höhen von Mauer, Türmen und Kirchen, Ankerplätze und Lieger. **Erfunden:** Zahl, Größe und Lage der Fähren in Gruž.
- **Elbe und Weser, Herkunft** (Hamburg, Wedel, Glückstadt, Stade, Bremerhaven, Vegesack, Fedderwardersiel): Lagen, Umrisse und viele Höhen aus OpenStreetMap; ADAC Skipper zum City-Sporthafen (Tidenhub, Strom, Einfahrt), hamburg.de zur
  Cap San Diego, yacht.de zur Rickmer Rickmers und zur Sperrung der Schleuse Neuer Hafen, bremerhaven.de zur Schleuse, boatview.io und en.wikipedia.org zu Stade (gelesen 2026-12-28). **Alle Tiefen sind Richtwerte:** EMODnet kennt die Flüsse nicht.
  Stade, Fedderwardersiel und Bremerhaven zeigen immer halbe Tide. Bremen fehlt, weil feste niedrige Brücken davor liegen; Vegesack vertritt es.
- **Speicherstadt** (`src/view/speicherstadt.ts`, Maße in `src/hafen/plans/index.ts`): Blöcke D, L, E, G, M und N mit Grundriss, Gesamthöhe (18 bis 28 m), meist auch Dachhöhe und Kupferdeckung aus OpenStreetMap, gelesen aus dem Länderauszug am 2026-12-28.
  Blöcke P, Q/R, U, V und X im Osten seit 2026-12-29 ebenso, dort ist die Dachhöhe geschätzt; das Wasserschloss hat nur den Grundriss aus der Karte.
- **Schleuse Hooksiel** (`hooksiel-aussen` in `src/hafen/plans/index.ts`): Kammer 70 × 7,9 m, Drempel NN −3,5 m, binnen NN −0,2 m, mittleres Hoch- und Niedrigwasser NN +1,5 und −1,9 m nach der [Benutzungsordnung](https://www.wangerland.de/fileadmin/Mediendatenbank/PDF_Dokumente/Benutzerordnung_Schleuse_Hooksiel.pdf) (gelesen 2026-12-29); Lage der Tore und der Brücke aus OpenStreetMap, Brückenhöhe geschätzt.
- **Schleuse Vlissingen** (`vlissingen-sluis`): kleine Kammer 64,8 × 8 m, größter Tiefgang 5,5 m, Lage der Tore aus OpenStreetMap; Kanal- und Außenwasserstand angenommen. Tiefen im Buitenhaven aus den Bodenhöhen von Rijkswaterstaat, Dächer aus 3DBAG.
- **Naviduct Enkhuizen** (`enkhuizen-naviduct`): für Schiffe bis 125 × 12,5 m und 4,5 m Tiefgang ([Berichten aan Zeevarenden 2021](https://english.defensie.nl/binaries/defensie/verzamelingen/berichten-aan-zeevarenden/2021/09/blck_hp1_y2021_baz082.pdf), gelesen 2026-12-29), Lage der Tore und Kammern aus OpenStreetMap; der Hub von 10 cm ist angenommen.
- **Stegzugänge nach Luftbild** (nur als Vorlage, gesehen 2026-12-31): Esri World Imagery; größere Lücken zwischen Steg und Ufer schließt `scripts/import-bruecken.ts` nur mit Beleg in `scripts/data/stegzugaenge.json`.
- **Bauten nach Fotos** (nur als Vorlage, gelesen 2026-12-29): [Kompagnietor](https://commons.wikimedia.org/wiki/File:Kompagnietor_Flensburg2007.jpg), [Wiebke-Kruse-Turm](https://commons.wikimedia.org/wiki/File:Wiebeke-Kruse-Turm.jpg),
  [Molenfeuer Glückstadt](https://commons.wikimedia.org/wiki/File:Gl%C3%BCckstadt_Nordmole_Leitfeuer_Leuchtturm.jpg) (9 m, weiß: [Lighthouse Directory](https://ibiblio.org/lighthouse/dewhol.htm)), [Naviduct](https://commons.wikimedia.org/wiki/File:Krabbersgat_naviduct,_Enkhuizen,_Netherlands.jpg),
  [Haffkahn „Emma“](https://www.dsm.museum/en/museum/exhibits/oder-haffkahn-emma). Lage und Grundrisse aus OpenStreetMap, Höhen geschätzt.
- **Dänische Häfen nach Fotos** (Paket F0, nur als Vorlage, gesehen 2026-12-31; Fundstellen je Hafen in `.cache/fotos/<hafen>/web/quellen.md`):
  - Sønderborg Yachthafen: Hafenbüro und Café blau gestrichenes Holz ([Galerie des Hafens](https://soenderborg-lystbaadehavn.dk/galleri)); Zuordnung der Umrisse und Höhen geschätzt.
  - Marstal: Werfthalle an der Einfahrt beige mit grünem Dach ([Foto vom Boot](https://commons.wikimedia.org/wiki/File:Marstal_Hafen_052.JPG)), Höhe geschätzt.
  - Svendborg: gelbe Speicher hinter der Sejlskibsbro und rote Halle daneben ([Fotos vom Sund](https://commons.wikimedia.org/wiki/Category:Svendborg_Havn), Drohnenbild auf [svendborghavn.dk](https://www.svendborghavn.dk)); Zuordnung der Umrisse und Höhen geschätzt.
  - Nyord: rote Schuppen mit schwarzen Dächern und weißes Toilettenhaus am Hafen ([marinaguide.dk](https://marinaguide.dk/nyord-havn/nyord-havn), [nyord.nu](https://nyord.nu/foreninger/nyord-havn/)); welches Haus das weiße ist, geschätzt.
  - Femø: lange Halle am Nordkai rotbraun mit grauem Dach ([Luftbild bei havneguide.dk](https://www.havneguide.dk/havn/femoe-havn)), Höhe geschätzt. Das Fährbecken ist in OpenStreetMap Land, darum fehlt die Fähre.
  - Vejrø: Leuchtturm weiß mit heller Laterne ([Foto](https://commons.wikimedia.org/wiki/File:Vejr%C3%B8_Fyr.jpg)), Lage des Feuers aus OpenStreetMap, Höhe geschätzt.
  - Omø: Backsteinhäuser mit grauen Wellplatten und Kutter im Fischerhafen ([Foto](https://commons.wikimedia.org/wiki/File:Om%C3%B8_Havn_-_panoramio.jpg)); Zahl, Lage und Farben der Kutter geschätzt.
  - Agersø: rote Holzschuppen mit dunklen Dächern am Becken ([Luftbild bei havneguide.dk](https://www.havneguide.dk/havn/agersoe-lystbaadehavn)), schwarz geschindelte Mühle ([Foto](https://commons.wikimedia.org/wiki/File:Agers%C3%B8_M%C3%B8lle.jpg)); Zuordnung geschätzt.
  - Middelfart Gammel Havn und Nyhavn: schwarze Jollehuse auf der Mole, Turm von Sankt Nicolai mit Treppengiebeln ([marinaguide.dk](https://marinaguide.dk/middelfart-gammel-havn/om-havnen), [marina.middelfart.dk](https://marina.middelfart.dk/havne-og-havnekontor/gammel-havn)); weiße Wohnblöcke mit Flachdach an der Promenade ([nyhavn2middelfart.dk](https://nyhavn2middelfart.dk/), [nyhavn1.dk](https://www.nyhavn1.dk/)). Höhen geschätzt.
- **Häfen nach Fotos, Deutschland** (Paket F, nur als Vorlage, gesehen 2026-12-31; Fundstellen in `.cache/fotos/<hafen>/web/quellen.md`):
  - Hamburg: Hanseatic Trade Center und Columbus-Turm nach [City Sporthafen mit LV13](https://commons.wikimedia.org/wiki/File:City_Sporthafen_Hamburg_mit_LV13_Feuerschiff.jpg), Höhen aus den Gebäudeteilen in OpenStreetMap; Hausfarben nach diesem Foto, [Landungsbrücken 2025](https://commons.wikimedia.org/wiki/File:Hamburg,_Hafen,_Landungsbr%C3%BCcken_--_2025_--_2811.jpg) und [Hafenstraße 2015](https://commons.wikimedia.org/wiki/File:Hafenstra%C3%9Fe_street_in_St._Pauli,_Hamburg,_Germany,_2015.jpg), Zuordnung erfunden.
  - Glückstadt: Hausfarben (weißer und gelber Putz, rote Pfannen) nach [holstein-tourismus.de](https://www.holstein-tourismus.de/glueckstaedter-hafen) und [Glückstadt Hafen](https://commons.wikimedia.org/wiki/File:Gl%C3%BCckstadt_Hafen.jpg), dort auch das weiße und das gelbe Haus Am Rethövel; Zuordnung zu den Umrissen geschätzt.
  - Stade: Hausfarben (Klinker, rote Pfannen) nach [Häuser am Hansehafen](https://commons.wikimedia.org/wiki/File:H%C3%A4user_am_Hansehafen_Stade.jpg) und [Fachwerkhäuser mit Ewer Willi](https://commons.wikimedia.org/wiki/File:Stade_-_Fachwerkh%C3%A4user_am_Hansehafen,_Schiff_Willi.jpg), Zuordnung erfunden.
  - Vegesack: zwei Traditionssegler im Museumshaven nach dem Foto „Atlantic“ auf [esys.org](https://www.esys.org/rev_info/Deutschland/Vegesack_(Weser).html), Plätze, Maße und Farben geschätzt.
- **Schleimünde und Maasholm**: Ufer, Stege und Molen aus OpenStreetMap (Auszug von Geofabrik), die Schlei ist dort eine eigene Wasserfläche (Relation 2340930). Leuchtturm: 14,3 m, grün-weiß ([Wikipedia](https://de.wikipedia.org/wiki/Leuchtturm_Schleim%C3%BCnde), gelesen 2026-12-29). Tiefen geschätzt.
- **Harriersand**: Weser bei Brake aus OpenStreetMap; EMODnet kennt dort keine Tiefen, gerechnet mit 9 m in der Mitte (geschätzt), Tide wie bei Vegesack (geschätzt). Ankerplätze erfunden.
- **Kongebro**: Tiefen draußen aus Danmarks Dybdemodel, im Becken 2,4 m ([VisitDenmark](https://www.visitdenmark.com/denmark/plan-your-trip/kongebro-havn-gdk614483) nennt 2,0 m, [Seame](https://seame.com/en/poi/2750/kongebro) 2,4 m, gelesen 2026-12-29). **Palmižana**: Marina 3 bis 10 m je nach Quelle ([Cruisers Wiki](https://www.cruiserswiki.org/wiki/Marina_Palmi%C5%BEana), gelesen 2026-12-29), hier Richtwert 5 m.
- **Gråsten**: Tiefen aus Danmarks Dybdemodel 50 m, im Stadthafen nach [VisitDenmark](https://www.visitdenmark.com/denmark/plan-your-trip/grasten-harbour-gdk963971) (5 m) und in der [Marina Fiskenæs](https://www.visitdenmark.com/denmark/plan-your-trip/enjoy-resorts-marina-fiskenaes-yacht-harbour-gdk611184) (1,2 bis 2,5 m), gelesen 2026-12-29; gerechnet mit 4,5 und 2,5 m.
- **Klimahaus Bremerhaven** (`src/view/bremerhaven.ts`): Umriss und 30 m Höhe aus OpenStreetMap, Kern 125 × 82 × 23 m und Glashülle nach [baunetzwissen.de](https://www.baunetzwissen.de/gebaeudetechnik/objekte/kultur-bildung/klimahaus-in-bremerhaven-71724) und heinze.de (gelesen 2026-12-29), Wölbung geschätzt.
  Sechs bis sieben Geschosse, roter Backstein, Windenachsen und Quergiebel nach [ICOMOS](https://journals.ub.uni-heidelberg.de/index.php/icomoshefte/article/view/20558/14346) und [hamburg.de](https://www.hamburg.de/politik-und-verwaltung/behoerden/behoerde-fuer-stadtentwicklung-und-wohnen/themen/stadtentwicklung/denkmalschutz-und-stadtgestalt/speicherstadt-189046); Aussehen nach Fotos auf Wikimedia Commons (nur als Vorlage).
  **Geschätzt:** Knick im Dach, fehlende Dachhöhen, Lage und Zahl von Winden, Giebeln und Schornsteinen, welches Dach braun ist, Anstrahlung bei Nacht. Block H bleibt ein einfaches Haus, die Blöcke östlich der Karte fehlen.
- **Sail City und Columbus-Center** in Bremerhaven (`src/view/bremerhaven.ts`): Grundrisse der Gebäudeteile aus OpenStreetMap. Hotel 86 m, mit Mast 147 m ([Wikipedia](https://en.wikipedia.org/wiki/Atlantic_Hotel_Sail_City)); Türme 88, 78 und 58 m
  ([Wikipedia](https://en.wikipedia.org/wiki/List_of_tallest_buildings_in_Bremen)), den Türmen nach den Geschosszahlen der Karte zugeordnet. Aussehen nach Fotos auf Wikimedia Commons (nur als Vorlage).
  **Geschätzt:** Rundung des Segels, Gerüst, Mast, Fensterteilung, Höhe des Sockels (13 m), Stufen und Aufbauten der Türme. Wind: Der Windschutz rechnet weiter mit den Höhen aus der Karte.
- **Häuserblocks:** Relationen vom Typ `building` fassen ein Haus und seine Teile zusammen. Der Import nimmt nur ihren Umriss, lässt Dächer ohne Wände (`building=roof`) weg und überspringt Blocks, die zu mehr als 30 % unter vorhandenen Häusern liegen.
  Auf Helgoland blieb so von zehn Relationen eine übrig, die Schule auf dem Oberland.
- **Terrasse auf dem Wasser und Floß in Flensburg, Lastkahn vor Wackerballig** (`offenesDeck`, `floss`, `prahm` in `src/hafen/plans/index.ts`): Lage und Umriss aus dem Luftbild DOP20 und OpenStreetMap, Aufbauten, Rumpffarben und Gäste geschätzt oder erfunden; © GeoBasis-DE/LVermGeo SH/CC BY 4.0
- **Parkplätze, Boote an Land und Bootskran** (`src/view/parkplatz.ts`) sowie Tische in Flensburg, Quellental und Wackerballig: Reihen und Richtungen aus dem Luftbild DOP20 (© GeoBasis-DE/LVermGeo SH/CC BY 4.0, gelesen 2026-12-29); Farben und Belegung erfunden
- **Gastronomie in Langballigau** (`src/view/gastro.ts`, Lage in `src/hafen/plans/index.ts`): Tische, Glasvorbau, Strandkörbe und Aufteilung der Häuser aus dem Luftbild DOP20 von 2024 abgelesen, © GeoBasis-DE/LVermGeo SH/CC BY 4.0
  (geladen über Wikimedia Commons, 2026-12-28), auf wenige Meter genau. Farben nach zwei Fotos auf Commons (2003, 2017; nur als Vorlage). **Geschätzt:** Höhen. **Erfunden:** Gäste, Schirme, Lichterketten, Aufschriften; echte Betriebe sind nicht benannt.
- **Liegeplätze in Bockholmwik** (`ohneBoxen`, `freihalten` in `src/hafen/plans/index.ts`): Welche Stegseiten Boxen haben und was frei bleibt, aus dem Luftbild DOP20 abgelesen, © GeoBasis-DE/LVermGeo SH/CC BY 4.0 (Kartendienst des Landes, 2026-12-29).
- **Flensburger Förde und Middelfart, Herkunft:** Lagen aus OpenStreetMap, Tiefen auf der dänischen Seite aus Danmarks Dybdemodel, auf der deutschen nur aus EMODnet, in den Becken Richtwerte. **Geschätzt:** Kirchtürme, Kulturhaus und Schiffsfarben.
  Strom im Belt ist nicht belegt und darum nur im Hinweis erwähnt.
- **Weinberge, Olivenhaine, Lavendel** (`src/view/felder.ts`): Weinberge (`landuse=vineyard`) und Haine (`orchard`) liegen an der Adria wie in OpenStreetMap; Abstand der Reihen geschätzt. Große
  Ackerflächen werden in Schläge geteilt, was darauf wächst, ist erfunden, auch der Lavendel auf Hvar. An der Nordsee Weizen, Kartoffeln, Rüben und wenig Raps (Mischung geschätzt).
- **Teiche:** `natural=water` der Karte ist oft Hafenbecken oder Kanal; `teicheAnLand` in `planHarbor.ts` zeichnet nur, was an Land liegt.
- **Länderauszug statt Overpass:** Beim Anlegen vieler Häfen sperrte overpass-api.de die Adresse (2026-12-27). Für Mengen den Auszug des Landes von https://download.geofabrik.de holen und
  `npx tsx scripts/import-harbors.ts --auszug=<datei.osm.pbf> <hafen …>` nutzen, ebenso `import-reviere.ts`. Vergleich an Cavtat und Hvar: alle 4631 Objekte gleich. Liegt ein Hafen an einer Landesgrenze, mehrere Auszüge mit Komma angeben (Vegesack: Bremen und Niedersachsen); was in beiden steht, zählt einmal.
- **Muringplätze am Stadtkai** (`muringkai` in `src/hafen/plans/index.ts`; Hvar, Vis, Komiža, Korčula, Stari Grad, Bol, Maslinica): Lage, Zahl und Belegung angenommen, ebenso die
  Fahrgassen und Tiefen davor. Den Osthafen von Korčula nutzen laut my-sea.com in Wirklichkeit nur Fahrgastschiffe (gelesen 2026-12-27); im Spiel liegen im kleinen Hafen Yachten.
- **Dachform großer Häuser** (`src/hafen/dachform.json`, nur Deutschland, ab 300 m²): flach, geneigt oder Kirche aus `roof:shape` und `building` in OpenStreetMap, `npx tsx scripts/import-dachform.ts --auszug=<Länderauszug>` je Land. Ohne Angabe gilt in dichter Altstadt „geneigt“ (Faustregel: 14 Häuser im Umkreis von 60 m), sonst die Regel in `neubau()`.
- **Zugänge zu Stegen** (`src/hafen/bruecken.json`): Fußgängerbrücken aus OpenStreetMap für Stege, die im Plan kein Land erreichen. Erst je Land `npx tsx scripts/import-bruecken.ts --auszug=<Länderauszug>` (Zwischenstand in `.cache`), dann ohne `--auszug` rechnen.
  Lücken bis 4 m aus dem Vereinfachen der Umrisse schließt dasselbe Skript mit einem 1,8 m breiten Stück (geschätzt). Wege von Ufer zu Ufer über mehr als 12 m Wasser zählen nicht: Das sind Brücken über der Durchfahrt.
- **Windräder am Horizont** (`src/hafen/windraeder.json`): Standorte bis 5 km um den Hafen aus OpenStreetMap, `npx tsx scripts/import-windraeder.ts --auszug=<Länderauszug>`; Nabenhöhe und Rotor meist geschätzt. Orte an Förde, Elbe und Weser haben eigene Angaben im Plan. In den Niederlanden stehen Räder um 14 Orte (2026-12-28).
- **Schwimmstege** (`src/hafen/schwimmstege.json`): Stege mit `floating=yes` aus OpenStreetMap für Häfen ohne Tide, `npx tsx scripts/import-schwimmstege.ts --auszug=<Länderauszug>`.
- **Licht bei Nacht** (`src/hafen/laternen.json`, nur nachts geladen): Straßenlaternen (`highway=street_lamp`), beleuchtete Wege und Stege (`lit=yes`) und Lokale bis 40 m vom Wasser aus OpenStreetMap.
  Erst je Land `npx tsx scripts/import-laternen.ts --auszug=<Länderauszug>` (Zwischenstand in `.cache`), dann ohne `--auszug` auswählen: höchstens 460 Laternen je Hafen, die am Wasser zuerst, und 30 Lokale. Für 108 von 113 Häfen (2026-12-28).
  **Modell, also geschätzt** (`src/hafen/lampen.ts`): Abstand an beleuchteten Wegen, Höhe, Helligkeit, Farbe ohne Angabe, Leuchten auf Marinastegen (alle 14 m), Lichterketten vor den Lokalen, Lichter auf Schiffen, Kailaternen und Straßenlicht, wo die Karte schweigt.
  Holzstege kleiner Häfen bleiben dunkel; Šešula, Stončica, Stiniva, Krivica und Balvanida haben nur Ankerlichter und erleuchtete Fenster.
- **Angestrahlte Wahrzeichen** (`src/hafen/angestrahlt.ts`): nur mit Beleg, alle anderen bleiben nachts dunkel. Helligkeit und Lichtkegel erfunden. Quellen, gelesen 2026-12-28:
  Stadtmauer Dubrovnik (hrcak.srce.hr/file/82714, Beleuchtungsplan der Mauern, Studie von 2007; tportal.hr vom 2019-03-30), Arena Pula (placesofjuma.com/pula-arena-amphitheater, dieselbe Meldung auf tportal.hr),
  Kräne in Pula (dezeen.com vom 2014-05-31; in Wirklichkeit nur abends, je Stunde 15 Minuten), Speicherstadt (hhla.de), Lange Jan in Middelburg („Masterplan licht Middelburg“, 2008; außerhalb der Saison nur am Wochenende).
  **Schwächer belegt:** Glockenturm und Südfront des Diokletianpalasts in Split, nur aus Suchtreffern zur Earth Hour (dnevnik.hr, Seite selbst nicht lesbar) und der Erwähnung eines Beleuchtungsprojekts im Aufsatz auf hrcak.srce.hr.
  Kein Beleg gefunden: Rovinj, Trogir, Hvar, Enkhuizen, Hoorn, Zierikzee, Flensburg, Dänemark, Hamburger Michel, Lichterketten über die Toppen der Museumsschiffe.
- **Seehafen am Horizont** (`src/hafen/seehafen.json`, bisher Bremerhaven): Containerbrücken, Kajenkante, Hafenflächen und Hallen ab 5000 m² aus OpenStreetMap, `npx tsx scripts/import-seehafen.ts --auszug=<Länderauszug>`. Geschätzt: Maße und Farben der Brücken, Containerstapel, Höhe der Kaje; die Schiffe sind erfunden, mit üblichen Maßen.
  Für den eigenen Ort „Stromkaje“ (`seehafenVon: 'bremerhaven'`) rechnet `planHarbor.ts` dieselben Daten auf dessen Nullpunkt um. Rumpfform, Staubild, Fender, Lichtmasten und Hubwagen sind geschätzt (`src/view/seehafenNah.ts`), der Strom vor der Kaje ebenso.
- **Berge am Horizont** (`src/hafen/berge.json`, alle Häfen in Dalmatien, dazu alle Orte des Reviers Dubrovnik): Silhouette aus den Geländehöhen von EMODnet, `npx tsx scripts/import-berge.ts [hafen …]`; einzeln und mit
  Pausen, sonst weist der Dienst ab. Farben, Dunst und feine Zacken erfunden.
- **Meeresgrund** (`src/view/grund.ts`): heller Kalk und Seegras in Dalmatien und Dänemark, Verteilung erfunden (Modell), nur fürs Bild.
- **Feines Gelände und fernes Ufer** (`fein` im Import, bisher Flensburger Förde; nachtragen mit `--nur-hoehen`, ADR 0047): Copernicus DEM GLO-30 (`scripts/gelaende.ts`, Kacheln ohne Anmeldung), Pflichtangabe: „produced
  using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved“, dazu der Haftungssatz (Wortlaut
  nach einer Websuche vom 2026-12-28, nicht am Lizenztext selbst geprüft). Ferne Feuer: `scripts/data/feuer-foerde.json`, `feuer-suedsee.json` (520 Seezeichen), `feuer-daenemark.json` (861, übriges Dänemark), `feuer-nordsee.json` (1752, Elbe, Weser, Deutsche Bucht) , `feuer-adria.json` (849, Kroatien) und `feuer-niederlande.json` (4543, Zeeland bis Wattenmeer), OpenStreetMap, ODbL. In ebenen Städten rechnet `flach: true` auch kleine Häuser aus dem Gelände (Niederlande ohne Cadzand, Terschelling und Vlieland, wo Dünen im Ort stehen).
- **Haushöhen:** Rund 90 % der Häuser haben in der Karte keine. Dann schätzt `hoeheNachGrundriss` (`src/hafen/planHarbor.ts`) nach der Grundfläche: Hütte, kleines Haus, Haus mit zwei Geschossen (Faustregel).
- **Gehölze nach Satellitenkarte** (für alle Häfen, `baumdecke: false` schaltet ab; nachtragen mit `--nur-baeume`): Baumflächen, am Mittelmeer auch Buschland, aus ESA WorldCover 2021 v200 (10 m, Sentinel-1/-2,
  CC BY 4.0, `scripts/worldcover.ts`), wo OpenStreetMap Ufer- und Feldgehölze nicht kennt. Vorgeschriebene Angabe: „© ESA WorldCover project 2021 / Contains modified
  Copernicus Sentinel data (2021) processed by ESA WorldCover consortium“. Am Ufer dicht, dahinter ausgedünnt; Höhe und Art der Bäume geschätzt. Mit den Fotos auf
  harbourmaps.com verglichen (gesehen 2026-12-27).
- **Dyvig, Thurø Bund, Lindelse Nor:** größerer Ausschnitt mit Geländehöhen (EMODnet), fester Nullpunkt. In Lindelse Nor sind die Höhen mit 1,6 angehoben, weil das Raster die Hügelinseln
  abflacht (geschätzt). Farben der Dorfhäuser (`ferienhaeuser: 'dorf'`) sind erfunden. Die Kühe an der Dyvig (`src/view/kuehe.ts`) folgen der
  Beobachtung eines Seglers, Maße nach Faustwerten; ringsum stehen kein Schilf und keine erfundenen Bäume. Badehotel Dyvig: Umriss aus OpenStreetMap, Fronten, Farben und Höhen nach Fotos (nur als
  Vorlage) nachgebaut (`src/view/badehotel.ts`). Der Waldhang dahinter steht, wo OpenStreetMap Wald zeigt
  (`dichterWald`); Baumhöhen geschätzt.
- **Sønderborg (Stadthafen):** Ufer, Häuser, Brückenfeuer, Lage und Breite der Klappe aus OpenStreetMap, 4,5 m Höhe unter der Klappe und Öffnungszeiten von der Kommune. Form von
  Brücke, Signalmast und Promenade nach Fotos (Wikimedia Commons, nur als Vorlage), Maße geschätzt; Laternen, Bänke, Bäume und Cafés sind erfunden. Die Karte kennt am Stadtkai nur ganze
  Blöcke: Die Zeile schmaler Häuser davor (`hauszeilen`) folgt in Reihenfolge, Breite, Farbe und Giebeln Fotos, Höhen geschätzt. Hotel Alsik: Umriss und 70 m aus OpenStreetMap,
  Stufen und Fassade nach Foto. Bedeutung der roten Lichter
  nach boatview.io, nicht am amtlichen Broreglement geprüft. Die Feuer der Alssundbroen im Norden (außerhalb des
  Ausschnitts) sind in OpenStreetMap fest, laut Fyrliste 2022 aber Fl.3s und Iso.4s. Die Brücke öffnet anders als in Wirklichkeit immer kurz nach Ankunft; die Felder unter Bogen und Zufahrt sind gesperrt.
- **Kirchen, Mühlen und Schloss der Südsee** (`wahrzeichen`): Lage und Umrisse aus OpenStreetMap. Backstein und Kupferlaterne (St. Nikolai, Svendborg), Backstein (Kerteminde, St. Marien
  in Sønderborg) und Laternenspitze (Ærøskøbing) nach Beschreibungen, alle Höhen und die übrigen Farben angenommen. Schloss Sønderborg ist die OSM-Relation 2415351; der Import liest nur
  einfache Umrisse, keine Gebäude mit Innenhof, darum steht es als Wahrzeichen in `plans/index.ts`.
- **Kirchen und Mühle im Smålandsfahrwasser**: Lage und Umrisse aus OpenStreetMap. Nach Beschreibungen auf lex.dk: Nyord (Achteck von 1846, gelber Backstein, dunkles Dach, Laterne mit Zink),
  Stubbekøbing (Backsteinturm mit Treppengiebeln), Omø und Femø (weiß gekalkt, rote Dächer). Agersø (Backstein) nach einem Reiseportal, Vor Frue in Vordingborg ohne Beschreibung. Alle Höhen angenommen.
- **Dorfhäuser** (`ferienhaeuser: 'dorf'`): helle Wände mit Kalkputz statt Holzschalung; welches Haus welche Farbe hat, ist erfunden.
- **Deutsche Bucht**: Cuxhaven, Borkum und Helgoland mit den Häusern hinter dem Hafen (`stadt`), Cuxhaven bis zur Innenstadt. Türme in Cuxhaven (Hamburger Leuchtturm 23 m, Radarturm 34 m, Wasserturm 48 m),
  Norderney (Wasserturm 42 m) und Helgoland (Kirchturm 22 m, Abgasturm 85 m): Lage und Höhe aus OpenStreetMap, Bauform vereinfacht. Glockenturm Greetsiel (dreigeschossig, Backstein, Zeltdach) und
  St. Thomas in Hörnum (weiß, segelförmig) nach Beschreibungen, Höhen angenommen; ebenso Windsemaphor, St. Petri und die Mühle auf Norderney.
- **Helgoländer Oberland**: Häuser und Türme innerhalb des Felsumrisses stehen auf dessen Oberkante (`felsHoehe`); das grobe Höhenraster ist dort abgeschaltet (`eben`).
- **Wahrzeichen am IJsselmeer und im Watt** (`wahrzeichen`): Lage und Umrisse aus OpenStreetMap. Molenfeuer von Stavoren (7 m, Feuer auf 8 m, gebändert) und der goldfarbene Gitterturm in Lemmer (19 m, Nachbau
  von 1993) nach dem Leuchtturmverzeichnis von R. Rowlett (ibiblio.org/lighthouse). Zuiderkerk Enkhuizen rund 75 m, Bonifaciuskerk Medemblik rund 63 m und Grote Kerk Hoorn rund 60 m nach veröffentlichten, teils
  schwach belegten Angaben. Alle anderen Höhen, die Aufteilung der Türme und die Kuppel der Koepelkerk sind geschätzt. Naturufer dort ohne Findlinge; Schilf in Lemmer, Stavoren und Hindeloopen (Verteilung erfunden).
- **Niederländische Häfen nach Fotos** (Wikimedia Commons und Hafenseiten, nur als Vorlage, gesehen 2026-12-31; Fundstellen im Kommentar am Hafen). Die Häuser kommen aus 3DBAG, ihre Farben nach Baujahr; nachgebaut sind nur Wahrzeichen, Schiffe und Molen.
  Hoorn: Hoofdtoren aus Backstein mit hellem Glockentürmchen (Höhe geschätzt).
  Medemblik (beide Einträge): Ecktürme von Kasteel Radboud, Lage aus OpenStreetMap, Höhen geschätzt; das Dach dazwischen bleibt rot statt Schiefer.
  Zierikzee: Zweimaster der Braunen Flotte und ein blauer Kutter am Schwimmsteg der Nieuwe Haven, ein kleines Plattbodenschiff vor der Zuidhavenpoort; Zahl, Maße und Farben geschätzt.
  Stavoren: drei Schiffe der Braunen Flotte am Südkai der Oude Haven; Zahl, Maße und Farben geschätzt.
  Hindeloopen: weißes Feuertürmchen auf dem Kopf der Westmole, Lage am grünen Feuer aus OpenStreetMap, Maße geschätzt.
  Lemmer (vor der Schleuse): zwei große Plattbodenschiffe am Westkai der Landzunge mit dem Leuchtturm; Zahl, Maße und Farben geschätzt.
  Oudeschild: zwei Kutter am Westkai des Werkhafens (Luftbild auf havenoudeschild.nl); Zahl, Maße und Farben geschätzt.
- **Naturufer an der Tide**: Sand, darunter Schlick bis unter Niedrigwasser, ohne Schilf und Findlinge (Modell); Gefälle und Breite geschätzt.
- **Hallen** (`istHalle`, Faustregel): Rechtecke über 700 m² und ab 16 m Breite bekommen keine Fensterreihen.
- **Städte am Hang** (`stadt` in `HARBORS`, bisher Pula, Rovinj und Mali Lošinj): Häuser im ganzen Ausschnitt und Geländehöhen aus EMODnet (15-m-Raster, am
  Ufer auslaufend), nur fürs Bild, ohne Windschutz. `holen` vergrößert den Ausschnitt der Rohdaten für ferne Feuer.
- **Pula, Herkunft:** Küste, Stege, Häuser, Feuer und die vier unbefeuerten Kardinalzeichen aus OpenStreetMap. Tiefen des Fahrwassers nach
  Echolot-Spuren aus OpenSeaMap (Upload-Lizenz PDDL; WMS `https://depth.openseamap.org/geoserver/openseamap/wms`, Layer
  `tracks_10m`, `GetFeatureInfo`; unkorrigiert, eine Yacht, nur entlang ihrer Spur). Arena nach veröffentlichten Maßen. **Geschätzt:** Lage und
  Höhe der acht Werftkräne, Ausdehnung und Tiefe der Untiefe vor der Marina. **Erfunden:** Liegeplätze, Boote, Flaggen, Stadtlichter.
  Amtliche kroatische Tiefen sind nicht frei verfügbar.
- Feuer von Pula: Rt Kumpar und Rt Kristo stimmen mit dem Führer der ACI-Marinas überein, die übrigen sind nicht unabhängig geprüft.
- **Rovinj, Herkunft:** Küste, Stege, Häuser, Feuer, Seezeichen und Glockenturm (Lage, Höhe 61 m) aus OpenStreetMap. Die Marina-Stege sind dort zwei
  verzweigte Umrisse; ihre Mittellinien stehen in `HARBORS` (`mitten`), denn Liegeplätze entstehen nur an Linien. Echolot-Spuren gibt es keine.
  **Geschätzt:** Tiefe und Breite der Rinnen, Ausdehnung der Untiefe am Ost-Kardinalzeichen, Höhe des Kirchenschiffs. Feuer nicht unabhängig geprüft.
- **Mali Lošinj, Herkunft:** Küste, Stege, Häuser, Feuer und Schwimmdock aus OpenStreetMap. EMODnet hat mitten in der Bucht eine Lücke (Tiefe 0);
  sie ist mit Werten aus 34 Echolot-Punkten (OpenSeaMap, PDDL) gefüllt, zum Ufer hin geschätzt. Die Durchfahrt Privlaka mit ihrer Brücke ist
  nicht nachgebildet, die Höhe des Schwimmdocks geschätzt. Feuer nicht unabhängig geprüft.
- **Kvarner (Cres, Rab, Krk, Ilovik, Krivica, Balvanida), Herkunft:** Küste, Stege, Häuser, Feuer und Türme aus OpenStreetMap, dort auch die Höhen der
  vier Glockentürme von Rab. EMODnet hat an diesen Steilufern leere 80-m-Blöcke (0 bis 2 m); `felskueste` in `HARBORS` behandelt sie als unbekannt und füllt sie
  aus dem Wasser ringsum, zum Ufer hin mit angenommener Neigung. **Geschätzt:** diese Tiefen, Rinnen und Hafentiefen (ACI-Marina Cres: mindestens 4 m, Kanal
  von Ilovik 5 bis 10 m, veröffentlicht), Turmhöhen in Cres und Krk. **Erfunden:** Uferfelsen und Pinien (`kueste` in `plans/index.ts`), Liegeplätze, Boote. Die
  gebührenpflichtigen Bojenfelder fehlen, die Riffe vor Rt Kovačine liegen außerhalb. Feuer nicht unabhängig geprüft.
- **Zeeland (Veere, Haringvreter, Zierikzee, Goes, Vlissingen, Brouwershaven), Herkunft:** Umrisse, Stege, Häuser, Tonnen und Feuer aus OpenStreetMap. Zierikzee und
  Goes liegen an Kanälen ohne Küstenlinie im Ausschnitt: `binnen` in `HARBORS` nimmt den Ausschnitt als Land und schneidet die Wasserflächen heraus. **Angenommen:**
  Wo am Veerse Meer und Grevelingen eine Peilung fehlt, setzt `seeTiefe` einen Wert für die Mitte und lässt ihn zum Ufer hin abnehmen. Der Ankerplatz am Haringvreter liegt nach
  Tiefen und Tonnen, nicht nach einem Vorbild. **Geschätzt:** Hafentiefen, Fahrrinnen im Hafen, Tide in Vlissingen. **Nicht nachgebildet:** Brücken und
  Schwelle in Vlissingen, Brücken und Schleuse in Goes, der Tidenhub in Zierikzee.
- **Zeeland, Wahrzeichen und Ufer:** Lage und Grundrisse aus OpenStreetMap, Kirchen auf Rechtecke vereinfacht (`kirche`). **Veröffentlicht:** Lange Jan in Middelburg
  90,4 m (OpenStreetMap), Oostkerk Middelburg 50 m und Rathausturm Veere 53 m (skyscraperpage.com, dort als unbestätigt bzw. nach hoog500.nl), Sint-Lievensmonstertoren
  62 m und Aussichtsturm Vlissingen 65 m (OpenStreetMap), rotes Molenfeuer Vlissingen 11 m, Feuer 15 m über Wasser (im Modell 10,5 m, weil die Mole dort niedriger liegt; ibiblio Lighthouse Directory, Zeeland).
  **Gemessen (3DBAG):** Platz der Rathaustürme in Middelburg und Veere und der Kuppel in Hoorn, Firsthöhen der Kirchen in Veere, Brouwershaven, Goes und Middelburg (Abtei),
  Höhe der Campveerse Toren, des Gevangentoren und des Wasserturms in Vlissingen, der Zuidhavenpoort und je einer Mühle in Brouwershaven und Middelburg, alles gerundet.
  **Geschätzt:** alle übrigen Höhen, Turmhelme, Farben und die Form der Stadttore von Zierikzee. **Erfunden:** Schilf und
  Uferbewuchs (`naturufer`).
- **Norderney, Hörnum, Hooksiel, Herkunft:** wie oben. Hafentiefe von Norderney bei Niedrigwasser nach der Hafenbroschüre des Betreibers (2,38 m), alle anderen Hafentiefen
  und die Tide geschätzt. In Hörnum ist in OpenStreetMap nur ein Steg eingetragen. Hooksiel zeigt das Binnentief hinter der Schleuse. Spiekeroog und Wyk auf Föhr
  sind nicht dabei: Bei Niedrigwasser stehen dort nur 1,2 bis 1,5 m, zu wenig für mehrere Boote der Auswahl.
- **Workum:** Umrisse, Stege, Tonnen, Feuer und Lage der Wahrzeichen aus OpenStreetMap, Höhe von Gertrudiskerk, Turm und Mühle nach 3DBAG gerundet. **Geschätzt:** Hafentiefe 2,5 m,
  Rinne und Kanal 2,8 m, Höhe des weißen Leuchttürmchens (vierkant, Backstein; Form nach Beschreibung). **Nicht nachgebildet:** Die Zeesluis bleibt geschlossen, der Kanal endet davor.
- **Smålandsfahrwasser (Omø, Agersø, Vejrø, Femø, Dybvig, Karrebæksminde, Vordingborg, Stubbekøbing, Nyord), Troense, Kerteminde, Hoorn, Hindeloopen, Middelburg,
  Greetsiel, Vrsar, Veli Lošinj, Herkunft:** Umrisse, Stege, Häuser, Tonnen und Feuer aus OpenStreetMap, Wassertiefen draußen aus EMODnet. **Geschätzt:** Hafentiefen und
  Fahrrinnen, Höhe und Bauform der Türme und Mühlen. **Angenommen:** die Tiefen in Hoorn, Middelburg und Greetsiel (`seeTiefe`); in Hindeloopen fehlt der Seefläche ein
  Punkt am Hafenmund, `naht` ergänzt ihn. **Nicht nachgebildet:** Brücken in Karrebæksminde und Middelburg, der Strom im Kanal nach Næstved, Schwell bei Bora.
  Carolinensiel ist nicht dabei: keine belegte Hafentiefe, und die Schleuse Harlesiel ist nach yacht.de bis März 2027 gesperrt.
- **Oudeschild, Herkunft:** Küste, Becken, Stege, Häuser, Feuer und Tonnen aus OpenStreetMap. Die Küstenlinie läuft dort außen am Hafen vorbei; `becken`
  schneidet die Hafenbecken (`natural=water`, `water=harbour`) aus dem Land. Notlichter (`category=emergency`) werden weggelassen, Richtfeuer sind
  nur ± 5° um ihre Peilung zu sehen (Annahme). **Geschätzt:** Tiefen im Hafen und in der Rinne. **Vereinfacht:** fester Wasserstand, kein Strom.
- **Vlieland, Herkunft:** alles aus OpenStreetMap; Tiefen im Hafen und in der Einfahrt sind Richtwerte (geschätzt). Fester Wasserstand, kein Strom.
- **Terschelling, Herkunft:** alles aus OpenStreetMap, auch Lage, Höhe und Feuer des Brandaris (B 0904; er ist dort als Gebäude eingetragen, nicht als Punkt).
  Geschätzt sind die Tiefen im Hafen, die Höhe der Dämme und die Bauform des Turms. Fester Wasserstand, kein Strom.
- **Johan Frisosluis in Stavoren** (gelesen 2026-12-28): Kammern, Kanal, Tore und beide Brücken aus OpenStreetMap (Länderauszug von Geofabrik). Maße, Wasserstände und Rolle aus nl.wikipedia.org „Johan Frisosluis“, dort nach
  vaarweginformatie.nl: Nordkammer von 1966 mit 9 m Breite, 76,4 m Kammerlänge, 73 m nutzbar (63 m bei geschlossener Brücke), Stemmtore, Drempel 3,2 m unter Kanalpeil; Südkammer von 2014 mit 65 × 7 m und einzelnen Toren, für Boote bis
  15 × 4,5 × 2,1 m (auch Provinz Fryslân, lokaleregelgeving.overheid.nl, CVDR726131). Berufs- und Sportschifffahrt, UKW 18. IJsselmeer im Sommer NAP −0,1 m, Kanal −0,52 m: Hub 0,4 m gerundet, im Winter fast null. Lichter wie in Lemmer
  nach dem Binnenvaartpolitiereglement, für diese Schleuse nicht eigens belegt. **Geschätzt (Modell):** Fahrbahnbreite, Höhe und Aussehen der Klappbrücken, Tiefe von Vorhafen und Kanal, Dauer und Verhalten des Wärters; die Südkammer bleibt geschlossen.
- **Enkhuizen, Herkunft:** Das IJsselmeer hat in OpenStreetMap keine Küstenlinie, sondern ist eine Seefläche (Relation 945096); ihr Rand dient beim
  Import als Küste (`see` in `scripts/import-harbors.ts`). Tiefen draußen aus EMODnet, im Hafen Richtwerte. Drommedaris: Lage, Grundriss und Höhe aus
  OpenStreetMap, Bauform vereinfacht. Windstau ist nicht nachgebildet.
- **Medemblik, Herkunft:** alles aus OpenStreetMap, See wie Enkhuizen. Ein Plan für zwei Einträge: Stadthafen (Oosterhaven, Middenhaven) und Marina
  (Regatta Center). Der Westerhaven ist als Kanal eingetragen (`auchWasser`); die Kwikkelsbrug davor (`bruecken`, 1,7 m) bleibt geschlossen und ist
  ein festes Hindernis. Tiefen im Hafen sind Richtwerte (geschätzt).
- Von Hand in `src/hafen/plans/index.ts`: Startpunkt, Box, Kai-Lücke, ggf. Fahrwasser.

## Häuser der niederländischen Häfen (`scripts/import-haeuser.ts`)

```sh
npx tsx scripts/import-haeuser.ts [id …]   # nach import-harbors; Rohdaten in .cache/3dbag
```

- Quelle ist die Schnittstelle von [3DBAG](https://docs.3dbag.nl/en/) (TU Delft, 3DGI): gemessene Wände und Dachflächen, Baujahr. Ergebnis:
  `src/hafen/haeuser/<id>.json`, je Hafen 9 bis 776 KB gepackt (Middelburg), geladen erst beim Öffnen des Hafens ([ADR 0029](adr/0029-landestypische-haeuser.md)).
- Vereinfacht: ganze Dezimeter, Zwischenpunkte, Wände unter 0,5 m Höhe und Trennwände in Häuserzeilen weggelassen, weiter als 150 m vom Ufer nur
  Häuser ab 80 m², ab 300 m nur ab 150 m² (Workum überall ab 45 m², der Ort liegt weit vom Ufer). Zeeland, Hoorn und Hindeloopen stammen vom Stand `v20250903`, auf den die Schnittstelle umleitet.
- Wo ein Wahrzeichen eigens gebaut ist, entfällt das gemessene Haus (`imWahrzeichen`) oder nur sein Turm (`imTurm`, beide in `src/hafen/harbor.ts`).
- Umrechnung aus dem niederländischen Gitter (EPSG:28992) mit Näherungspolynomen; `npm run test:hafen` prüft, dass die Häuser auf den Umrissen
  aus OpenStreetMap stehen.
- Farben, Fenster, Türen und Läden sind erfunden (`STILE` in `src/view/haeuser.ts`), ebenso die Geschosszahl in Dänemark und Kroatien.
- **Dächer in Kroatien:** OpenStreetMap kennt dort kaum Dachformen, gemessene Häuser gibt es nicht. Schmale Rechtecke tragen Satteldächer, alle übrigen Umrisse bis
  1200 m² flache Walmdächer aus dem geraden Skelett des Umrisses (`src/view/walmdach.ts`). Faustregel, kein Abbild der echten Dächer.
  Deutschland: roter Klinker oder heller Putz mit weißen Sprossenfenstern nach allgemeinen Beschreibungen (sanier.de, fertighaus.de, gelesen 2026-12-28); Farbtöne, Neigung, Verteilung, Neubauten und Fachwerk sind geschätzt.
- **Wahrzeichen der Adria** (Kirchen, Kastell und Augustustempel in Pula): Lage und Grundriss aus OpenStreetMap, auf Rechtecke vereinfacht. Höhen und Farben geschätzt, außer
  Sv. Eufemija in Rovinj, den Türmen von Rab und Sv. Martin in Vrsar. Angenommen ist die Lage des Kirchturms in Mali Lošinj. Der trockene Boden mit Kalkflecken ist erfunden.
- **Adria, Häuser nach Fotos** (nur als Vorlage, gesehen 2026-12-31; welches Haus welche Farbe trägt, ist erfunden):
  Hvar: Kalkstein, Putz und Ziegel nach Wikimedia Commons („Into the Port of Hvar Town“, „Hvar-harbour-panorama-1“).
  Vis: graue und cremefarbene Steinhäuser, rotes Hrvatski Dom (Wikimedia Commons „Vis Harbour, Croatia“, skipperguide.de „Vis“).
  Korčula: grauer bis beiger Kalkstein, verblichene Ziegel (Wikimedia Commons „Korcula-from-sea-001“, „X02.28 Korčula, MFS Dubrovnik am Westanleger“, skipperguide.de).
  Dubrovnik: Kalkstein, helle Putzhäuser, leuchtend orange Ziegel (Wikimedia Commons „Old Port and historical center of Dubrovnik … from the south“, „Old harbour, Dubrovnik 01“).
  Stari Grad: Kalkstein und Putz, einzelne ocker und rot, orange Ziegel (Wikimedia Commons „Stari Grad na Hvaru“, secret-adriatic.com „Hvar sailing guide“).
  Vrboska: Bruchstein und heller Putz, einzelne blassrosa (secret-adriatic.com „Hvar sailing guide“, aci-marinas.com „ACI Vrboska“).
  Stončica: Häuser aus Bruchstein und weißem Putz, bis zwei Geschosse (Wikimedia Commons „Stoncica beach bay on Vis island, Croatia“).
  Komiža: Bruchstein und Putz, einzelne gelb und blassrosa (Wikimedia Commons „Hafen Komiza auf der Insel Vis in Kroatien“, secret-adriatic.com „Vis sailing guide“).
  Dubrovnik-Gruž: heller Putz und Bruchstein am Hang von Lapad (my-sea.com „Marina Frapa Dubrovnik“).
  Komolac: fast nur weiß verputzte neuere Häuser (Wikimedia Commons „Komolac.jpg“).
  Cavtat: Bruchstein und heller Putz (Wikimedia Commons „4.1.17 4 Cavtat 01“).
  Šipan: Bruchstein und heller Putz (Wikimedia Commons „Šipanska Luka, pogled s morske strane“).
  Lopud: graue Bruchsteinzeile am Ufer (Wikimedia Commons „Lopud Island (44399696484)“).
  Polače: weiß und cremefarben verputzte Häuserzeile (Wikimedia Commons „Blick auf den Hafen Polace auf Mljet, Kroatien“).
  Pomena: weiß und cremefarben verputzt (Wikimedia Commons „Luftbild des Hafens Pomena auf Mljet …“).
- **Adria, Hausfarben nach Fotos** (`hausfarben`, nur als Vorlage; Anteile geschätzt, welches Haus welche Farbe trägt, ist erfunden):
  Mali Lošinj nach Tageslichtfotos der Hafenfront (Wikimedia Commons „J32 226/227“, gesehen 2026-12-31).
  Rab nach Fotos der Riva und des Hafens (Wikimedia Commons, Kategorie „Harbour of Rab (town)“, gesehen 2026-12-31).
  Krk ergänzt nach „J32 175 Krk-Stadt“ (Wikimedia Commons, gesehen 2026-12-31): Kalkstein und Sandbeige an der Riva.
  Pula nach einem Luftbild der Riva (aci-marinas.com/marina/aci-pula, gesehen 2026-12-31).
  Cres nach Fotos des Mandrač (my-sea.com, Hafen-Galerie Cres, gesehen 2026-12-31).
  Veli Lošinj und Rovenska nach Fotos der Hafenbuchten (Wikimedia Commons „J32 199/219/276“, gesehen 2026-12-31).
  Split nach Fotos der Riva vom Wasser und vom Glockenturm (Wikimedia Commons; aci-marinas.com/marina/aci-split, gesehen 2026-12-31).
  Milna nach Drohnen- und Stegfotos (aci-marinas.com/marina/aci-milna, gesehen 2026-12-31).
  Bol nach Fotos vom Stadtkai (Wikimedia Commons, Category:Bol, Brač, gesehen 2026-12-31).
  Trogir ergänzt nach Fotos der Riva vom Kanal (Wikimedia Commons; skipperguide.de/wiki/Trogir, gesehen 2026-12-31): graubeiger Kalkstein.

## Seekarte (`scripts/import-chart.ts`)

```sh
npx tsx scripts/import-chart.ts [id …]
npx tsx scripts/import-chart.ts --nur-emodnet   # bewusst grobe Tiefen, nur zum Testen
```

- Ausschnitte in `CHARTS`; Rohdaten in `.cache/chart/`.
- Ausgabe `src/karte/charts/<id>.json` in geografischen Koordinaten (projiziert wird erst in der App):
  Land, Tiefenraster (dm, Uint16 base64), Seezeichen mit Feuern, Orte.
- **Tiefen aus DDM50:** Der benötigte Ausschnitt liegt eingecheckt in `scripts/data/ddm50-<id>.bin.gz`
  (Format im Kopf von `DDM50-VILKAAR.md`). Die vollständige Datei (134 MB, Anmeldung nötig) braucht es nur für
  neue oder größere Ausschnitte: als `.cache/chart/ddm_50m.dybde.tiff` ablegen. Mit und ohne große Datei
  entsteht eine byte-gleiche Karte.
- Fehlt DDM50, bricht der Import ab, statt still auf EMODnet zurückzufallen ([ADR 0004](adr/0004-geodaten-offline-importieren-und-einchecken.md)).
- Das GeoTIFF (EPSG:3034, Lambert) wird ohne Zusatzbibliothek gelesen und umgerechnet.
- **Tiefen aus EasyGSH-DB** (`depth: 'easygsh'` in `CHARTS`, Deutsche Bucht und Ostfriesisches Watt): Der WCS der
  BAW liefert das 10-m-Modell in der Rasterweite der Karte (`cell`), in Kacheln, zwischengespeichert in
  `.cache/chart/<id>-egsh2016-*.txt`. Umgerechnet wird von UTM 32N und NHN auf geografische Koordinaten und
  Seekartennull: Tiefe unter SKN = −Höhe(NHN) − Mittelwasser des Gezeitenmodells (`z0At`). Negative Tiefen sind
  trockenfallende Flächen; gespeichert wird mit Versatz `depth.off` (dm). Außerhalb der Abdeckung: EMODnet.
- **Tiefen aus HOMONIM** (`depth: 'homonim'`, Kanalinseln): Ausschnitt eingecheckt in
  `scripts/data/homonim-<id>.bin.gz` (Höhe über PBMA in cm, Int16). Für neue Ausschnitte die 7z-Datei des Shom
  laden (Adresse in `import-chart.ts`) und in `.cache/chart/` mit `bsdtar -xf` entpacken. PBMA ≈ LAT = SKN,
  keine Umrechnung.
- Übersichtskarten (`overview: true`) übernehmen nur befeuerte Zeichen, Ansteuerungs-, Kardinal- und
  Einzelgefahrenzeichen, Landmarken (ohne unbefeuerte Windräder) und größere Orte.
- Verkehrstrennungsgebiete (`tss`) kommen aus OpenSeaMap (`seamark:type=separation_*`); Einbahnwege ohne
  Richtungsangabe zeigen in Zeichenrichtung der Mittellinie.

Revierangaben, die nicht aus den Rohdaten kommen (Maßstab, Missweisung, Lage der Kompassrosen, Pläne, Häfen,
Einstiege von See), stehen je Revier in `REVIERE` (`src/karte/reviere.ts`).

## Schiffe

Große Schiffe am Kai stehen von Hand in `src/hafen/plans/index.ts` (`…_SCHIFFE`), gezeichnet in `src/view/schiffe.ts` und `src/view/schiffsformen.ts`. Fotos (Wikimedia Commons,
gesehen am 2026-12-28) dienten nur als Vorlage und liegen nicht im Projekt. Anleger und die Umrisse der Museumsschiffe kommen aus OpenStreetMap (ODbL). Höhen, Aufbauten und Takelage sind immer geschätzt.

Museumsschiffe (gelesen 2026-12-29): [Greundiek](https://www.hamburg.de/tourismus/hamburger-hafen/maritimes-erbe/historische-schiffe/greundiek-357466) 46,55 × 7,60 m; [Elbe 1](https://nds.museum-digital.de/pdf/object/86645.pdf?lang=de) 49,00 m zwischen den Loten, 9,50 m breit; Wilhelm Bauer: Umriss über Wasser aus OpenStreetMap, 76,7 m Länge ist das bekannte Maß des Typs XXI, ohne nachgesehene Quelle.
Wassertürme in Glückstadt und Vegesack, Nordertor, Hafenkräne in Stade und Flensburg, Bockwindmühle in Stade: Lage und Grundriss aus OpenStreetMap, Höhen und Gliederung geschätzt.

Passierende Schiffe stehen mit Maßen, Fahrt und Tiefgang in `src/hafen/verkehr.ts`: Seenotretter 27,90 × 6,20 m, 1,95 m Tiefgang (Datenblatt der 28-Meter-Klasse, seenotretter.de), Hafenfähre 30 × 8 m, 2 m Tiefgang
(electrive.net, neue Hamburger Fähren), beide gelesen am 2026-12-28; alles andere sind übliche Größen, geschätzt. Fahrwege sind von Hand in die Tiefenkarte gelegt, kein amtliches Fahrwasser; welche Schiffe wann kommen, ist erfunden.

| Schiff | Maße (m) | Quelle der Maße (gelesen 2026-12-28) | Geschätzt oder erfunden |
|---|---|---|---|
| Feuerschiff LV 13, Hamburg | 41,9 × 7,6 | Schwesterschiff LV 15, nationalhistoricships.org.uk | Maße übertragen; Bug nach Westen nach Umriss und Foto |
| Seefalke, Bremerhaven | 57 × 9 | dsm.museum: 58,50 × 9,00; Umriss in OpenStreetMap 56,4 | |
| Eisbrecher Wal | 49 × 12 | bremerhaven.de: 49,96 × 12,34 | Farben, Richtung des Bugs |
| Rau IX, Welle, Elbe 3, Helmut | 44,7 × 7,7; 36 × 5,8; 37 × 7,1; 17,9 × 4,2 | Umriss in OpenStreetMap | Farben der Welle, Richtung ihres Bugs |
| Segler im Museumshafen Flensburg | 11 bis 22 lang | Haikutter Dagmar Aaen 18 × 4,80 (dewiki.de) als Anhalt | Maße; Reihenfolge und Farben nach einem Luftbild, die Belegung wechselt |
| Bonavista, Marstal | 27 × 6,8 | keine gefunden | Maße nach rund 92 BRT, drei Masten angenommen; Liegeplatz nicht belegt |
| Plattbodenschiffe, Enkhuizen und Hoorn | 24 bis 36,6 lang | Klipper aus Enkhuizen: 36,60 × 6,05 (Verkaufsanzeige), 25,42 × 5,03 (hollandsail.nl) | Zahl, Lage und Farben erfunden |
| Doeksen-Katamaran, Terschelling | 70,6 × 17 | bairdmaritime.com (Willem Barentsz) | Farben |
| Frisia III, Norderney | 74,3 × 13,4 | Wikipedia, Liste der Fähren der Ostfriesischen Inseln | Bauform vereinfacht |
| Katamarane in Hvar und Rab | 41,6 × 11 | Wikipedia (Judita, Novalja) | Farben; welches Schiff dort fährt |
| Fähre in Ærøskøbing | 49,9 × 13 | maritimeoptima.com (rund 50 × 13) | Farben |

Vlieland hat keine Fähre: Ihr Anleger liegt rund 270 m westlich des Kartenausschnitts, dort gibt es im Modell weder Kai noch Land.

## Neues Revier oder neuen Hafen hinzufügen

1. Ausschnitt in `HARBORS` bzw. `CHARTS` eintragen.
2. Import ausführen, Ergebnis-JSON prüfen und einchecken (bei DDM50 auch den neuen `ddm50-<id>.bin.gz`).
3. Hafen: Konfiguration in `src/hafen/plans/index.ts`. Karte: Eintrag in `REVIERE` (`src/karte/reviere.ts`) mit
   `ChartMeta`, Häfen, ggf. Plänen und Einstiegen; Gezeitenreviere mit `gezeiten: true` (ADR 0009).
4. Quellenangabe und Hilfeseite ergänzen.

## Schweden (Bohuslän)

- **Käringön, Herkunft:** Küste, Stege, Häuser und Feuer aus OpenStreetMap, Geländehöhen aus der Markhöjdmodell von Lantmäteriet (auf 6 m vergröbert, ohne Abzug für Wald und Häuser,
  weil es ein Bodenmodell ist), außerhalb des Blatts GLO-30. **Tiefen:** EMODnet, im Hafen Richtwert 3,5 m; die Daten von Sjöfartsverket sind geschützt und kostenpflichtig
  (geprüft 2027-01-01). Zwei Stege, die in der Karte kurz vor dem Ufer enden, sind mit `anschluss` verbunden. Sichtbar nur mit dem Schalter `fels`.
- **Gullholmen, Herkunft:** wie Käringön. Gästehafen 1,5 bis 3,5 m (orust.se, svalla.se, gelesen 2027-01-02), gerechnet mit 2,8 m.
- **Roparen (Naturhafen an Härmanö), Herkunft:** Küste und Feuer aus OpenStreetMap, Geländehöhen von Lantmäteriet. Bolzen im Fels an Roparen, Slipestenen und Härmanö,
  Boje der SXK und Ankern auf Gras nach Seglerberichten auf svenskhamnguide.se (gelesen 2027-01-02). EMODnet zeigt in der Bucht nur 2 bis 4 m (Raster zu grob);
  gerechnet mit 5 m als Richtwert (`fairways`). Felsstelle an der Westseite von Slipestenen, Lieger und Ankerplatz geschätzt.
- **Felsstellen in Bohuslän** (`felsstellen` in `HARBORS`, `scripts/felsstellen.ts`, Teillauf `--nur-felsstellen`): entlang der Uferlinie alle 5 m bewertet nach Faustregeln, keine
  Seglerangaben: Anstieg auf den ersten 4 m an Land mindestens 1,2 m (Lantmäteriet), dort kein Wald, Acker oder Haus (WorldCover), 30 m Abstand zu Häusern, Stegen und Molen,
  30 m freies Wasser achteraus, 15 m vor dem Fels mindestens 3 m tief (Tiefenraster), Schutz vor West bis Südwest nach der offenen Strecke in 16 Richtungen. Je Ort die vier besten,
  60 m auseinander. In der Karte (Hafenplan) mit Anker und Pfeil eingezeichnet. Von Hand eingetragene Stellen (`felsplatz`) gehen vor.
