# Flensburger Förde

Beauftragt am 2026-12-28 als letzter Schritt, in derselben Nacht vorgezogen und gebaut: eigenes Revier mit elf neuen Einträgen (Flensburg Hafenspitze und Museumshafen, Glücksburg, Bockholmwik,
Langballigau, Gelting-Mole, Wackerballig, Ochseninseln, Egernsund, Marina Minde, Høruphav), dazu Sønderborg aus der Südsee. Windräder (`src/view/windrad.ts`), Raps, Fernkulisse, Dampfer Alexandra.

Offen: Tiefen auf der deutschen Seite nur aus EMODnet (rund 115 m Raster), Kirchtürme und Schiffsfarben geschätzt, Windräder schauen immer nach Westen, Gråsten, Schleimünde und Maasholm fehlen.
Ausleger gibt es in Bockholmwik nur mit dem Schalter `schwimmsteg`. Die Liste unten ist der ursprüngliche Plan.

## Orte

Genannt:

- **Flensburg** mit Hafenspitze und Museumshafen (Museumssteg, historische Segler, Dampfer)
- **Ochseninseln** (Okseøerne): Ankern oder Steg vor Annies Kiosk, zu prüfen
- **Egernsund** mit Klappbrücke, dahinter das Nybøl Nor
- **Marina Minde**
- **Bockholmwik** mit seinen Schwimmstegen
- **Gelting** (Gelting-Mole, Wackerballig)

Vorschläge für „ein paar mehr“, vor dem Bau prüfen: Langballigau, Glücksburg (Quellental), Gråsten, Höruphav, Schleimünde, Maasholm. Sønderborg gibt es schon.

## Landschaft

- **Raps** und Getreide auf beiden Ufern, wie in Dänemark (`felder.ts`, Mischung geschätzt)
- **Windräder**: neues Bauteil, Standorte und Nabenhöhen aus OpenStreetMap (`power=generator`, `generator:source=wind`); Rotor dreht mit dem Wind, nachts rotes Licht.
  Danach auch in den anderen Häfen, in denen welche in Sicht stehen
- **Hügel** aus den Geländehöhen, Steilufer und Wald bis ans Wasser

## Voraussetzungen

- Schwimmstege mit Auslegern (Schritt 17), zuerst für Bockholmwik
- Tiefen: Danmarks Dybdemodel reicht evtl. nur bis zur Grenze; für das deutsche Ufer Abdeckung prüfen, sonst EMODnet
- Klappbrücke Egernsund: Bauteil und Signale wie in Sønderborg
