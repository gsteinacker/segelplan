# Plan: englische Fassung

Reihenfolge aller offenen Themen: [reihenfolge.md](reihenfolge.md), Paket N

- Stand: 2026-12-28 (Wunsch vom selben Tag)
- Geltungsbereich: alle drei Apps, Startseite und Hilfe; Beginn mit dem Hafenkino
- Status: geplant, nichts umgesetzt

## Umfang

Grob gezählt am 2026-12-28 (Texte im Code, ohne Kommentare):

| Teil | Wörter | größte Brocken |
|---|---|---|
| Hafenkino | 19.000 | Lektionen 7.700, Hafentexte 3.900, Oberfläche 2.300, Zuschauer 700 |
| Kartentisch | 30.500 | Lektionen 15.600, KVR-Buch 3.400, Szenarien 2.900 |
| Segelplan mit gemeinsamer Oberfläche und Booten | 5.800 | Lektionen 1.200, Aufgaben 700, Boote 700 |
| Seiten und Hilfe (HTML) | 8.000 | Hilfe Hafenkino 2.700, Startseite 1.600, Hilfe Kartentisch 1.500 |

## Gewünscht

- Sprache des Browsers erkennen, Umschalter im Menü ☰; die Wahl gilt für alle Apps und bleibt gemerkt.
- Hafenkino zuerst, danach Segelplan und Kartentisch.
- Jede Textausgabe auf richtige Seemannssprache prüfen, mit Feinheiten und Slang.
- Flüche nicht übersetzen, sondern neu schreiben.
- Prüfen, ob alle Texte in Fenster und Knöpfe passen, auch im Deutschen.

## Ton

- **Britisches Englisch** (entschieden): Die RYA prägt die Ausbildung, und der Kartentisch nennt ihre Scheine schon. Also „mooring warps“, „pontoon“, „springs“, „fenders“, nicht „dock lines“ und „slip“.
- **Der Skipper flucht wie ein Gentleman:** leise, ironisch, untertrieben. Je Anlass eigene Sprüche, keine Übersetzung. Beispiele:
  - Kai: „Ah. The quay. Right where they left it.“
  - Fremdes Boot: „I do hope they weren't fond of that side.“
  - Grund: „We appear to have arrived. Somewhat early.“
  - Leine in der Schraube: „Splendid. Who fancies a swim?“
  - Vierte Panne: „I believe I shall take up golf.“
  - Geschafft: „There. One would almost think we meant it.“
  - Steigerung: nicht lauter, sondern höflicher und kürzer.
- **Hinnerk und Fiete** brauchen eigene Gegenstücke, zwei alte Herren vor dem Pub, keine übersetzte Mundart.
- **Kommandos** so, wie sie an Bord gerufen werden: „Ease!“, „Make fast!“, „Let go aft!“, „Fend off!“

## Begriffsliste zuerst

Eine Liste Deutsch, Englisch, Anmerkung (`docs/begriffe.md`), gegen RYA-Material und Reeds geprüft, danach erst übersetzen. Fallen, die wir kennen:

| Deutsch | Englisch | Achtung |
|---|---|---|
| in die Vorspring eindampfen | motoring ahead against the fore spring | „fore spring“ und „bow spring“ sind je nach Quelle verschieden benannt |
| auf Slip | on a slip, doubled back | „slip“ ist in den USA ein Liegeplatz |
| Dalben | pile | „dolphin“ ist die große Pfahlgruppe |
| Päckchen | raft, rafting up | |
| Muring | lazy line, Mediterranean mooring | „mooring“ allein ist die Boje |
| Radeffekt | prop walk | |
| Patenthalse | accidental gybe | „jibe“ ist amerikanisch |
| killen | flogging, lifting | je nach Stärke |
| Huk, Tonne, Bake | headland, buoy, beacon | |
| rwK, MgK, KüG | true course, compass course, COG | Kürzel im Kartentisch wechseln mit |
| Kompass O | E | „O“ für Ost darf nirgends stehen bleiben |

## Was in der Wunschliste noch fehlte

1. **Zahlen und Einheiten:** Dezimalpunkt statt Komma, „nm“ statt „sm“, „F6“ statt „6 Bft“, Datum, Uhrzeit. Heute an rund 60 Stellen im Code von Hand geschrieben.
2. **Zusammengesetzte Sätze:** Texte mit Zahlen und Bootsnamen brauchen je Sprache einen ganzen Satz, nicht Wort für Wort eingesetzte Teile. Mehrzahl beachten.
3. **Text auf Karten und Bildern:** Beschriftung im Hafenplan, Seekarten, Skizzen, Merkblätter, Vorschaubilder.
4. **Vorlesen für Blinde und Bildbeschreibungen** (`aria-label`, `alt`, `title`), dazu das Sprachkennzeichen der Seite.
5. **Suchmaschinen:** eigene Adressen für die englische Startseite, Hilfe und Hafenliste mit gegenseitigem Verweis, sonst findet sie niemand. Nicht automatisch dorthin umleiten.
6. **Geteilte Links** und gemerkte Stellen dürfen die Sprache des Empfängers nicht überschreiben.
7. **Scheine:** SBF und SKS gibt es nur auf Deutsch. Auf Englisch nach RYA ordnen; Aufgaben nur zum deutschen Recht (SeeSchStrO) kennzeichnen oder weglassen.
8. **Ortsnamen:** Eigennamen bleiben, übliche englische Formen gelten (Copenhagen, Zeeland, North Sea).
9. **Rechtliches:** Quellenangaben, „not to be used for navigation“, Datenschutz und Impressum, Spendenbitte, Feedback-Formular samt Antwort. Der Datenschutz liegt auf der Auguste-Webseite.
10. **Neues dauerhaft zweisprachig:** Prüfung vor dem Push, die fehlende Übersetzungen meldet; „Was ist neu?“ in beiden Sprachen; Regel in `AGENTS.md`.
11. **Ladezeit:** nur die gewählte Sprache laden.
12. **Gegenlesen:** Ein englischer Muttersprachler, der segelt, sollte Lektionen und Flüche lesen, bevor es für alle sichtbar wird.
13. **Tests:** Viele Browser-Tests suchen nach deutschem Text. Sie laufen auf Deutsch weiter, dazu je App ein Durchgang auf Englisch.

## Passt der Text?

Englisch ist meist kürzer. Der Test zahlt sich darum zuerst im Deutschen aus: Ein Skript öffnet jedes Fenster und jede Lektion auf iPhone, Tablet und Rechner und meldet abgeschnittenen, überlappenden
oder herausragenden Text. Ergänzend mit künstlich um 30 % verlängerten Texten. Das geht sofort und unabhängig von der Übersetzung.

## Schritte

Bis zur Freigabe hinter einem Schalter ([ADR 0042](../adr/0042-schalter.md)); vorher muss einer der drei belegten Plätze frei werden.

| # | Schritt | Ergebnis |
|---|---|---|
| 1 | Textprüfung für das Deutsche | Skript, gefundene Stellen behoben |
| 2 | ADR: Ablage der Texte, Adressen, Erkennung, Fehlendes fällt auf Deutsch zurück | entschieden, ohne neue Abhängigkeit |
| 3 | Begriffsliste und Tonbeispiele | von dir abgenickt |
| 4 | Technik mit Umschalter im Menü, Zahlen und Einheiten | an einem Fenster des Hafenkinos gezeigt |
| 5 | Hafenkino: Oberfläche, dann Lektionen und Kommandos, dann Hafentexte, zuletzt Flüche und Zuschauer | hinter dem Schalter spielbar |
| 6 | Hilfe zum Hafenkino, Startseite, Hafenliste, Suchmaschinen | |
| 7 | Gegenlesen, Schalter umlegen | Hafenkino auf Englisch für alle |
| 8 | Segelplan | |
| 9 | Kartentisch mit den Scheinen der RYA | größter Brocken, zuletzt |

Sinnvoller Zeitpunkt: nach der Entscheidung über den neuen Startbildschirm, sonst wird die alte Startleiste umsonst übersetzt. Schritt 1 geht vorher.

## Entschieden am 2026-12-28

- **Nur britisches Englisch.** Keine dänische, schwedische oder norwegische Fassung: Fast alle Segler dort verstehen Englisch.
- **Neue Reviere für die neuen Gäste** (Paket Q in [reihenfolge.md](reihenfolge.md)): südenglische Küste und schwedische Schären, später Bornholm und die Erbseninseln.

## Vorher, damit es überzeugt

| Für | Vorher nötig |
|---|---|
| alle | Dächer und Häuser (Block A), Flaggen SE, NO, GB an Gastbooten, Heimathafen und Flagge des eigenen Boots wählbar |
| Dänen | dänische Häfen durchsehen (A4), Ortsnamen und Schreibweisen prüfen |
| Schweden und Norweger | schwedische Schären: Felsufer, Heckboje, mit dem Bug am Felsen und Heckanker |
| Briten | südenglische Küste: Tidenhub und Strom, Fingerstege, Boje im Strom |

## Zu entscheiden

- Wer liest gegen?
- Kartentisch: nur das übertragen, was auch zur RYA passt, oder alles?
