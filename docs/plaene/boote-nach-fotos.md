# Fahrboote nach Fotos

Stand 2027-01-01. Gebaut und committet: 11 von 11. Ausgeliefert wird auf Zuruf (Wunsch des Eigners). Gehört zu Paket H in [reihenfolge.md](reihenfolge.md).

**Ziel:** Alle 14 Boote, die man fahren kann, sollen ihrem Vorbild so ähnlich sehen wie die Auguste, die Sunbeam 40 und die Avenir. Diese drei waren zu Beginn fertig, **11 offen**.
**Regeln:** ein Boot nach dem anderen, auch bei der Fotosuche. Je Boot ein Commit. Eine gemeinsame Neuigkeit für alle am Ende.

## Was den drei fertigen Booten die Ähnlichkeit gibt

Alle Boote entstehen im selben Baukasten (`src/view/schoenesBoot.ts`), ihr Aussehen steht als `hull.optik` in `src/model/boats.ts`. Die fertigen haben dort nach Fotos gemessene
Angaben: Lage und Form der Kajüte, jedes Fenster, Plicht, Rad oder Pinne, Farben, Sprayhood, Besonderheiten am Heck. Bei den offenen greifen dafür Faustregeln,
deshalb sehen sie einander so ähnlich. Meist fehlen also gemessene Angaben und einzelne Bauteile, kein neuer Baukasten.

## Reihenfolge

Erst Boote, die vorhandene Teile nutzen, dann die modernen, die sich neue Teile teilen, zuletzt die beiden mit dem meisten Neubau.
„Zu prüfen“ ist eine Vermutung aus den heutigen Bildern und wird an den Fotos bestätigt oder gestrichen.

| Nr. | Boot | Vorbild | Zu prüfen | Umfang |
|---|---|---|---|---|
| 1 ✓ | Vindö 50 Slup → **Vindö 40** | Vindö 40, 1970 bis 1982 (Wunsch: eine kleinere Vindö) | fertig, siehe unten | mittel |
| 2 ✓ | Hallberg-Rassy 352 | HR 352, 1978 | feste Windschutzscheibe, Achterkajüte, Rumpffenster, blauer Streifen, Fußreling | mittel |
| 3 ✓ | Contessa 32 | Contessa 32, 1971 | flache lange Kajüte, eingezogenes Heck, kleine Plicht, Steuerung | mittel |
| 4 ✓ | Fellowship 28 | Fellowship 28, 1976 | Stufe und Fenster der Kajüte, Plicht, Farben | mittel |
| 5 ✓ | Folkeboot | Nordisches Folkeboot aus Holz | Klinkerplanken, kurze Kajüte, offene Plicht, Spiegel, Ruder, Holzmast | mittel |
| 6 ✓ | Sun Odyssey 349 | SO 349, 2014 | Steven, Kimmkante, offenes Heck mit Badeplattform, Fensterband, ein oder zwei Räder | groß |
| 7 ✓ | Fahrtenkreuzer 38 ft | Vorschlag: Hanse 388 | Steven, Deckslinie, flache Kajüte, Rumpffenster, zwei Räder; Teile von Nr. 6 | mittel |
| 8 ✓ | Serien-Fahrtenyacht 34 ft → **Hanse 342** | Hanse 342, 2005 (Wunsch: Hanse oder Bavaria) | Heck mit Durchgang, Kajüte, Fenster, Selbstwendefock | mittel |
| 9 ✓ | Performance-Yacht 36 ft → **X-35** | X-Yachts X-35, 2005 (Wunsch: eine X) | flaches Deck, niedrige Kajüte, offenes Heck, Steuerung | mittel |
| 10 ✓ | Schoner 40 ft | echter kleiner Gaffel- oder Stagsegelschoner, an den Fotos auszusuchen | Klüverbaum, Deckshaus, Schanzkleid, Spiegel, Takelage | groß |
| 11 ✓ | Motorkreuzer 34 ft | niederländischer Verdränger mit Flybridge, an den Fotos auszusuchen | Salon, Fenster, Flybridge, Heckplattform, Rumpflinie; heute das gröbste Modell | groß |

### Vindö 40 (fertig)

- Im Hafenkino ersetzt sie die Vindö 50 Slup; alte Links `?boot=vindo50` führen zu ihr. Im Segelplan bleibt die Slup, weil Lektionen und Referenzwerte auf ihr beruhen, die Vindö 40 kommt dort dazu.
- Maße: [Keel Index](https://www.keelindex.com/boat/vindo-40); Risse: [YACHT](https://www.yacht.de/en/yachts/cruising-yachts/comparison-long-keel-versus-short-keel-which-yacht-is-more-sea-friendly/), [listingsport](https://www.listingsport.com/de/sailboats/vindo/40); Fotos zweier Boote: YACHT und [scanboat](https://www.scanboat.com/en/boat-market/boats/sailingboat-vindo-40-17523645) (alle 2027-01-01).
- Neue Bausteine in `optik`: `suell` (hohes Süll rund um die Plicht), `holzrad`, `mast` (Mastfarbe).
- Ohne Bugstrahlruder und mit 22 m Drehkreis brauchten die Vorführungen eigene Fahrwege (`klein` in `src/hafen/pilots.ts`). Bei jedem Boot mit neuen Maßen alle Lektionen durchfahren.

### Hallberg-Rassy 352 (fertig)

- Nur Aussehen, Maße und Fahrwerte unverändert. Quellen (1. Januar 2027): [Werft mit Segelriss und Fotos](https://www.hallberg-rassy.com/yachts/previous-models/hallberg-rassy-352), [Yachtsnet](https://www.yachtsnet.co.uk/archives/hr-352/hallberg-rassy-352.htm), De Valk [813021](https://www.devalk.nl/en/yachtbrokerage/813021/HALLBERG-RASSY-352.html) und [802281](https://www.devalk.nl/en/yachtbrokerage/802281/HALLBERG-RASSY-352-SCANDINAVIA.html).
- Neue Bausteine: `scheuerleiste`, `radsaeule` (weiße Säule mit Kompass), klare Windschutzscheibe.

### Bug und Heck

- Wunsch des Eigners: Steven, Überhänge, Zulauf und Spiegel sollen stimmen. Neuer Baustein `form` in `optik`, nur für die Darstellung; Physik, Klampen und Kollisionsumriss bleiben (ADR 0024).
- Werte aus Segelrissen (Vindö 40, HR 352, Contessa 32, Hanse 388, X-35) abgegriffen, sonst nach Seitenfotos geschätzt.

### Contessa 32 (fertig)

- Nur Aussehen. Quellen (1. Januar 2027): [Yachtsnet mit Riss und Fotos](https://www.yachtsnet.co.uk/archives/contessa-32/contessa-32.htm), [Jeremy Rogers](https://www.jeremyrogers.co.uk/contessa-32/).

### Fellowship 28 (fertig)

- Nur Aussehen, nach Fotos dreier Boote bei boatauction.com (1. Januar 2027): [3962](https://boatauction.com/nl/boat-selling/3962/sailboat/fellowship/28), [3272](https://boatauction.com/nl/boat-selling/3272/sailboat/fellowship/28), [6488](https://boatauction.com/nl/boat-selling/6488/sailboat/fellowship/28). Kein Riss gefunden.
- Neu: Fensterhöhe in `kajuete.fenster`.

### Folkeboot (fertig)

- Nur Aussehen, nach Fotos mehrerer Holzboote bei [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Nordic_Folkboat) (1. Januar 2027). Neu: `holzton`, `persenning`, ovale Bullaugen.

### Sun Odyssey 349 (fertig)

- Nur Aussehen, nach Fotos bei [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Sun_Odyssey_349) (1. Januar 2027). Neu: `teakreling`, `schwarzrad`, `tisch`, Rumpffenster mit eigenen Maßen.

### Fahrtenkreuzer 38 nach der Hanse 388 (fertig)

- Nur Aussehen, Name bleibt allgemein. Quellen (1. Januar 2027): [Hanse Yachts UK mit Riss](https://www.hanseyachts.co.uk/range/hanse-388), De Valk [810815](https://www.devalk.nl/en/yachtbrokerage/810815/HANSE-388.html) und [811438](https://www.devalk.nl/en/yachtbrokerage/811438/HANSE-388.html). Neu: `zweiRaeder`, `suellhoch`.

### Hanse 342 (fertig)

- Maße und Rigg aus dem [Werftblatt von 2006](https://www.hinelson.com/blog/wp-content/uploads/2019/07/Standardspec-hanse-342-1.pdf), Fotos: [Commons](https://commons.wikimedia.org/wiki/File:Hanse_342_reaching_copy.jpg), [De Valk 812041](https://www.devalk.nl/en/yachtbrokerage/812041/HANSE-342.html) (1. Januar 2027).
- Mit ihren echten 15,3 kW kommt sie in der Lektion „Achterspring“ bei 10 kn auflandigem Wind nicht sauber los. Yachten mit Saildrive und unter 3,5 kW je Tonne fahren diese Lektion deshalb wie Boote mit Doppelruder bei 7 kn (`lektionsWind`).

### X-35 (fertig)

- Maße aus dem [Prospekt von 2006](https://www.x-yachts.com/wp-content/uploads/2016/12/X-35_Brochure_Sep2006.pdf), Masthöhe und Segelmaße aus dem Riss darin abgegriffen; Fotos: [X-Yachts](https://www.x-yachts.com/en/brokerage/x-35-40379/) (1. Januar 2027). Neu: `radgross`, `wasserlinien`.
- Vereinfacht: Das Heck ist geschlossen, am Vorbild ist es offen.

### Schoner (fertig)

- Nur Aussehen, nach Fotos der [„Coaster II“](https://commons.wikimedia.org/wiki/Category:Coaster_II_(ship,_1933)) (Murray Peterson, 1933; 1. Januar 2027). Neu: `masttop`, Bäume aus Holz.
- Gaffelsegel an beiden Masten, auch in der Segelrechnung: `gaffel` im Rigg (Länge, Winkel), `piek` am Segel. Längen und Winkel am Foto unter Segeln abgegriffen. Bei 12 kn gerechnet: am Wind (50°) 4,6 kn wie mit den Hochsegeln, halber Wind 6,4 statt 6,1 kn, raumschots (140°) 5,8 statt 5,1 kn. Ein Reff nimmt denselben Anteil der Fläche weg wie beim Hochsegel.
- Toppsegel (`gaffel.topp`, 8 m²) nur über dem Großsegel und nur ungerefft: Der Fockmast hat auf den Fotos keine Stenge. Es fährt an der Gaffel mit und hat keinen eigenen Trimm.

### Motorkreuzer (fertig)

- Nur Aussehen, Aufbau ganz neu nach einer [Pedro 34](https://boatauction.com/nl/boat-selling/2809/motorboat/pedro/34) (10,50 m, 1987) und verwandten Stahlkreuzern ([Pedro 1080](https://boatauction.com/nl/boat-selling/5931/motorboat/pedro/1080-ak), [Aquanaut 1050](https://boatauction.com/nl/boat-selling/1956/motorboat/aquanaut/1050-ak); 1. Januar 2027).
- Statt der Flybridge hat er einen offenen Ruderstand auf der Achterkajüte. Die Crew steht auf dem Gangbord, nicht mehr in der Kajütwand. Der Windangriff rechnet unverändert.

### Hanse 342 und X-35

Beide ersetzen ein allgemeines Boot und bekommen Namen und Maße des echten. Gewählt, weil sie den heutigen Fahrwerten am nächsten kommen (Websuche vom 2027-01-01, Quellen weichen teils voneinander ab):

| | Länge | Wasserlinie | Breite | Tiefgang | Verdrängung | Ballast |
|---|---|---|---|---|---|---|
| heute „34 ft“ | 10,40 | 9,10 | 3,42 | 1,95 | 5,3 t | 1,55 t |
| **Hanse 342** ([Werftblatt](https://www.hinelson.com/blog/wp-content/uploads/2019/07/Standardspec-hanse-342-1.pdf), [Makler](https://www.devalk.nl/en/brochure_full/202025/HANSE-342.html)) | 10,35 | 9,20 | 3,40 | 1,85 bis 1,98 | 5,1 bis 5,4 t | 1,6 t |
| Bavaria 34 Cruiser, ab 2008 ([Makler](https://www.devalk.nl/en/brochure_full/203653/BAVARIA-34-CRUISER.html)) | 10,45 | 9,20 | 3,60 | 1,90 | 5,7 t | 1,5 t |
| heute „36 ft“ | 10,90 | 9,90 | 3,50 | 2,20 | 4,4 t | 1,7 t |
| **X-35** ([X-Yachts](https://www.x-yachts.com/en/brokerage/x-35-40379/)) | 10,61 | 9,12 | 3,27 | 2,15 | 4,3 t | 1,7 t |
| X-362 Sport, 1993 bis 2003 ([X-Yachts](https://www.x-yachts.com/en/brokerage/x-362-sport-4309/)) | 10,7 bis 11,0 | 9,27 | 3,48 | 2,05 bis 2,25 | 4,9 t | 2,15 t |

- Mit den Maßen ändert sich das Fahrverhalten ein wenig, im Hafen und im Segelplan. Darum hier zusätzlich Belegung, Leinen und Referenzwerte prüfen.
- Kennungen (`cruiser2005`, `performance36`) bleiben, damit alte Links gehen. Masten und Segelmaße sind noch offen: Klassenregeln der X-35, Werftprospekt der Hanse.
- Die Hanse hat eine Selbstwendefock, das heutige Boot eine Genua: Damit ändert sich auch das Segeln.

**Nr. 7** ist ein Vorschlag nach Länge und Breite ([Hanse 388](https://www.yachtingmonthly.com/reviews/yacht-reviews/hanse-388), seit 2017: 11,4 × 3,9 m). Nr. 7, 10 und 11 behalten ihren allgemeinen Namen und ihre
Fahrwerte; das Vorbild steht in der Quellenangabe als „Aussehen nach Art der …“.

## Ablauf je Boot

1. **Fotos suchen,** nur für dieses Boot: Seitenansicht, schräg von vorn, Heck, Deck und Plicht, möglichst auch an Land. Dazu Werftriss oder Datenblatt. Mindestens zwei verschiedene Boote ansehen,
   damit Umbauten eines Eigners nicht als Serie gelten. Fotos sind nur Vorlage: nicht in die App und nicht ins Repository, hier stehen nur Links mit Datum.
2. **Messen:** Lage von Kajüte, Fenstern, Plicht, Rad und Mast aus der Seitenansicht als Anteil der Länge. Was geschätzt bleibt, steht so bei `source`.
3. **Bauen:** zuerst Angaben in `optik`. Fehlt ein Teil, kommt es als allgemeiner Baustein dazu, im Commit des ersten Boots, das es braucht.
4. **Ansehen:** von beiden Seiten, von achtern, von oben und aus der Steuerposition, neben dem Foto. Dazu einmal als Nachbarboot, denn dieselben Modelle liegen auch in den Häfen (ADR 0040).
5. **Prüfen:** `npm run pruefen`; andere Boote dürfen sich nicht verändern. Dreiecke und Bildrate vorher und nachher vergleichen.
6. **Bild der Bootsauswahl** neu aufnehmen und ansehen. `scripts/startbilder.ts boote` nimmt heute alle 14 auf; zuerst die Auswahl eines einzelnen Boots ergänzen.
7. **Commit** mit `Neues: nein`, hier abhaken: Fotolinks, was gemessen und was geschätzt ist, was offen bleibt.

**Fertig ist ein Boot,** wenn man es auf dem Bild ohne Namen vom nächstähnlichen unterscheidet und die Merkmale aus Schritt 1 an der richtigen Stelle sitzen.

## Grenzen und Risiken

- **Fahrverhalten bleibt gleich,** außer bei Hanse 342 und X-35. `optik` wirkt nicht auf die Physik (ADR 0024). Die Rumpfform (`stations()` in `hull.ts`) und Maße wie Länge, Freibord oder Mastlage dagegen schon: Mit ihnen rechnen
  Hydrodynamik, Kollision und Klampen, auch im Segelplan. Ein steilerer Steven oder ein offenes Heck (Nr. 6 bis 9, 11) wird deshalb zuerst nur in der Darstellung gelöst. Reicht das nicht, wird erst gefragt.
- **Plicht, Rad und Kajüte** bestimmen, wo Figuren stehen und was man beim Steuern sieht. Nach jedem Boot die Kamera am Ruder prüfen.
- **Tempo:** Ein volles Boot hat heute rund 20 000 Dreiecke. Bleibt ein Boot nicht ungefähr dabei, wird vereinfacht.
- **Schriftzüge:** keine Werftlogos und keine Namen fremder Boote, die auf Fotos zu sehen sind.

## Neuigkeit und Ausliefern

Die elf Commits werden gesammelt und zusammen ausgeliefert. Dann passen Neuigkeit und Webseite zusammen. Der Eintrag kommt in einem letzten, eigenen Commit mit Bild:

> Siehe „Elf Boote nach Fotos neu gebaut“ in `src/ui/neues.ts`.

## Stand

- [x] 1 Vindö 40 (bisher Vindö 50 Slup)
- [x] 2 Hallberg-Rassy 352
- [x] 3 Contessa 32
- [x] 4 Fellowship 28
- [x] 5 Folkeboot
- [x] 6 Sun Odyssey 349
- [x] 7 Fahrtenkreuzer 38 ft
- [x] 8 Hanse 342 (bisher Serien-Fahrtenyacht 34 ft)
- [x] 9 X-35 (bisher Performance-Yacht 36 ft)
- [x] 10 Schoner 40 ft
- [x] 11 Motorkreuzer 34 ft
- [x] Neuigkeit mit Bild
- [x] zusammen ausgeliefert am 2027-01-01
- [x] Schoner mit Gaffelsegeln
