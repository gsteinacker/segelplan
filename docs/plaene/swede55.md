# Swede 55 und Bohuslän live

Stand 2027-01-02, Entwurf zur Abstimmung. Gehört zu H23 und Q3b in [reihenfolge.md](reihenfolge.md), Schalter `fels` (ADR 0042, ADR 0051).

**Ziel:** Ein Schärenkreuzer als neues Fahrboot, so nah am Vorbild wie die elf Boote aus [boote-nach-fotos.md](boote-nach-fotos.md). Er geht zusammen mit den Schären live,
hinter demselben Schalter `fels`: mit ihm erst sichtbar, mit dem Ausbau des Schalters für alle. Dazu eine Törn-Kachel und Sprüche, wenn es scheppert.

## Abgleich mit den bisherigen Einträgen

| Eintrag | Stand | Was dieser Plan daraus macht |
|---|---|---|
| H23 Swede 55 (Idee 2026-12-30) | offen | wird hiermit geplant; Braschos-Sprüche beim Einsegeln und beim ersten Stoß wie dort notiert |
| H24 Fahrboote nach Fotos | 11 von 11 fertig | dasselbe Verfahren (Maße der Werft, Fotos, `hull.optik`, `form`), die Swede 55 ist Boot Nr. 12 |
| H25 Bug am Fels mit Heckanker | weitgehend fertig | die Swede 55 bekommt einen Heckanker wie alle Boote; die Fels-Aufgaben müssen mit ihr gehen (Tiefgang 1,96 m) |
| Q3b Bohuslän | Käringön, Gullholmen, Roparen hinter `fels` | Start des Törns dort; vor dem Livestellen Tiefen prüfen, siehe unten |
| Schalter `fels` | aus, seit 2027-01-01 | bekommt das Boot dazu; Name des Schalters anpassen („Schären und Swede 55“) |
| Neuigkeiten (ADR 0039) | – | ein gemeinsamer Eintrag „Schären in Bohuslän mit dem Schärenkreuzer“ erst beim Einschalten, nicht jetzt |

## Vorbild und Maße

Swede 55, Entwurf Knud Reimers 1975, gebaut bei Fisksätra Varv (Västervik), 35 Boote bis 1985. Vorbild ist **Gamle Swede** (G 27), das Boot von Erdmann Braschos,
der auf [swedesail.de](https://swedesail.de/en/swede-55-boat-data/) alle Maße aus Prospekten und eigenen Messungen an Bord veröffentlicht (gelesen 2027-01-02). Weitere Quellen:
[sailboatdata](https://sailboatdata.com/sailboat/swede-55/), [Stephens Waring (Vortex)](https://stephenswaring.com/news/swede-55-vortex/).

| Maß | Wert (swedesail.de, Gamle Swede) | Anmerkung |
|---|---|---|
| Länge über alles | 16,0 m | lange Überhänge vorn und achtern |
| Wasserlinie | 12,96 m gemessen, 11,89 m laut Entwurf | |
| Breite | 2,97 m, in der Wasserlinie 2,65 m | Länge zu Breite 5,3 |
| Freibord | Bug 1,10 m, Mitte 0,82 m, Plicht 0,78 m, Heck 0,79 m | starker Sprung |
| Tiefgang | 2,05 m laut Entwurf, Gamle Swede rund 2,17 m | Flossenkiel, Ruder am Skeg |
| Verdrängung | 8,2 t, davon 3,4 t Blei | |
| Rigg | 7/8-Slup, Backstagen | P 15,2 m, E 4,85 m, I 13,0 m, J 4,4 m, Durchfahrtshöhe 18,1 m |
| Segelfläche | 55 m² Nennfläche, Groß 44 m², Fock 30 m² | daher der Name |
| Maschine | Volvo Penta MD11C, 27 PS, Saildrive 110 S | |

Aussehen nach den Fotos auf swedesail.de: Rumpf cremeweiß mit dunkelblauem Zierstreifen unter dem Deck, am Bug gestrichelt auslaufend; Deck hell mit Antirutsch,
niedrige lange Kajüte mit kleinen rechteckigen Fenstern, Mittelcockpit mit Sprayhood, Bugkorb mit Positionslaterne, schlanker Alumast, Persenning am Baum beige.
Der Name steht am Bug.

Noch offen: Pinne oder Rad (an den Fotos der Plicht klären).

## Schritte, je Schritt ein Commit

1. **Fotos und Riss sammeln** (swedesail.de, Skippo, Bootsbörsen, Vortex): je Bild Quelle und Lesedatum in einem Abschnitt „Swede 55“ in `boote-nach-fotos.md`. Nur Vorlage, nichts davon kommt in die App.
2. **Boot anlegen** in `src/model/boats.ts`: Maße wie oben, Rigg mit Backstagen, Fahrwerte aus Verdrängung und Lateralfläche wie bei den anderen (Faustregeln im Code
   als Modell kennzeichnen). Nur im Hafenkino; in den Segelplan erst später, weil dort Trimm-Referenzwerte und Lektionen an jedem Boot hängen.
3. **Boot hinter dem Schalter:** neues Feld `schalter` am Boot wie an den Häfen; ohne Schalter fehlt es in Bootsauswahl, Reihe „Dein Boot“, Suche und Adresse (`?boot=swede55`
   führt dann zur Auguste). Browser-Test für beide Stellungen.
4. **Aussehen** in `hull.optik` und `form` nach den Fotos: langer Bug- und Heckübergang, niedriges Freibord, flache lange Kajüte, Mittelcockpit, Fenster, Holzdeck, schlanker
   hoher Mast. Neue Bausteine nur, wenn die vorhandenen nicht reichen (etwa Mittelcockpit). Bilder von der Seite, von achtern und schräg von oben neben die Fotos legen.
5. **Fahren und Manöver prüfen:** alle Lektionen und Vorführungen mit dem Boot durchfahren (16 m Länge, schmal, wendet langsam: wie bei der Vindö 40 eventuell eigene
   Fahrwege in `src/hafen/pilots.ts`). Passt es in die Boxen der Häfen? Wo nicht, fällt die Aufgabe für dieses Boot weg (`gehtNicht`), wie bei anderen großen Booten.
6. **Tiefen in Bohuslän:** Mit 2,05 m Tiefgang nach den Richtwerten prüfen: Käringön 4 m passt, Gullholmen 1,5 bis 3,5 m (gerechnet 2,8 m) ist knapp, Roparen 5 m passt.
   Felsstellen mit weniger als 3 m davor für dieses Boot auslassen oder die Aufgabe dort erst ab einer passenden Stelle anbieten.
7. **Törn-Kachel** in `src/hafen/toerns.ts`: „Mit dem Schärenkreuzer nach Bohuslän“ (Käringön, `boot: 'swede55'`, Aufgabe Bug am Fels), dazu zwei, drei weitere
   („Mit dem Schärenkreuzer zwischen die Schären“ nach Roparen, „Gästehafen Gullholmen“). Törns zu Häfen oder Booten hinter einem Schalter nur zeigen, wenn er an ist
   (heute prüft die Auswahl das nicht).
8. **Sprüche** (siehe unten) in `src/hafen/fluchen.ts` und für das Einsegeln bei den Gesprächen in `src/hafen/scherze/`.
9. **Kachelbild des Boots** (Reihe „Dein Boot“) und Bild fürs Bootsfeld der Nachbarn; ob die Swede 55 auch als Gastboot in Bohuslän liegen soll, entscheiden wir an den Bildern.
10. **Abnahme:** `npm run pruefen`, Bilder der Häfen mit der Swede 55 am Fels. Einschalten und Neuigkeit nur auf Zuruf.

## Sprüche mit Erdmann Braschos

Erdmann Braschos ist ein echter Segeljournalist, der viel über Schärenkreuzer schreibt. Die Sprüche sollen ihn freundlich erwähnen, ohne ihm etwas in den Mund zu legen.
Nur mit der Swede 55 und nur einmal je Fahrt, damit es nicht nervt.

- **Harter Stoß** (`macke`, über 0,6 kn): „Wenn das der Erdmann Braschos gesehen hätte …“, „Gut, dass Erdmann das nicht gesehen hat.“, „Das schreibt Erdmann zum Glück nicht in seine Kolumne.“
- **Leichter Stoß** (`kratzer`): „Pst. Nicht dem Erdmann erzählen.“, „Ein Schärenkreuzer verzeiht viel. Erdmann eher nicht.“
- **Beim Einsegeln in einen Schärenhafen** (H23): „Ein Schärenkreuzer in den Schären. Erdmann Braschos hätte seine Freude.“
- Am Fels mit dem Bug (Fels-Stoß über 0,3 kn): „Granit gegen Mahagoni … ach nein, GFK. Trotzdem: Erdmann darf das nie erfahren.“

## Was ich bewusst nicht mache

- Keinen Segelplan-Auftritt, bis die Segelmodelle geprüft sind.
- Keine eigene Physik für Backstagen; sie sind nur Bild und Gewohnheit.
- Keine Fotos in der App.

## Stand 2027-01-02

Gebaut: Boot mit Maßen von Gamle Swede und Aussehen nach Einrichtungsplan und Fotos, hinter `fels` (Feld `schalter` am Boot, `bootsSchalter` in `src/model/boats.ts`),
drei Törns (Käringön, Gullholmen, Roparen am Fels; Törns zu ausgeschalteten Häfen oder Booten zieht `mischer` nicht), Erdmann-Sprüche beim ersten Rums jeder Fahrt,
Kachelbild. Nachtrag: Decksprung nach Messung (`form.sprung`: Bug 1,10 m, Heck 0,79 m), Gastboot in den Schären (in die Boxen passt sie selten, liegt vor allem vor Anker),
eigene Fahrwege für „Rückwärts in die Box“ (kein Vorhalt voraus, die Kaimauer ist zu nah) und „Wenden zwischen Dalben“ (Start frei von der Südmauer); alle Lektionen gehen.
Gestrichen: Spruch beim Einsegeln.

## Neuigkeit beim Einschalten (Entwurf)

```ts
{
  datum: '<Tag des Einschaltens>', app: 'Hafenkino', titel: 'Mit dem Schärenkreuzer in die Schären', vorn: true,
  text: 'Neues Revier Bohuslän: Käringön, Gullholmen und der Naturhafen Roparen zwischen Granitfelsen. Dort macht man mit dem Bug am Fels fest, mit Heckanker und Schärenhaken. Neu dabei ist die Swede 55, ein 16 m langer Schärenkreuzer von Knud Reimers.',
  bild: { name: 'bohuslaen', alt: 'Ein schlanker weißer Schärenkreuzer liegt mit dem Bug am Granitfels, ein Crewmitglied steht mit der Vorleine auf dem Fels, dahinter Büsche und Schären im Abendlicht' },
  link: { href: '/hafenkino/?boot=swede55&hafen=roparen', text: 'Mit der Swede 55 nach Roparen' },
},
```
