# Tests

Drei Stufen – Begründung in [ADR 0011](adr/0011-tests-node-und-browser.md) und
[ADR 0022](adr/0022-pruefen-vor-dem-push-und-ausliefern.md), Auswahl und Verteilung in [ADR 0043](adr/0043-tests-abgrenzen-und-verteilen.md):

| Wo | Was | Wann |
|---|---|---|
| eigener Rechner | `npm run pruefen`: TypeScript, dazu Node-Teile und Browser-Tests die an den geänderten Dateien hängen (`scripts/testplan.ts`), nebeneinander | vor jedem Push (Git-Hook `.githooks/pre-push`) und in `npm run ausliefern` |
| CI (`ci.yml`) | TypeScript, Build, dazu `npm test` und Browser-Tests mit Chrome ohne 3D-Bild und Referenzläufe, soweit die Änderung sie braucht, auf mehreren Rechnern | bei jedem Push; grün → Neubau der Webseite (ADR 0006). Nachts um 1:10 UTC alles |
| nachts (`browser-nacht.yml`) | `npm run test:browser`: jede Seite in Chromium, Firefox, WebKit (Safari) und als iPhone | 2:30 UTC, nur nach neuen Commits; Fehler per Mail |

```sh
npm run ausliefern          # prüfen, pushen, im Hintergrund bis live verfolgen (Mitteilung am Mac)
npm run ausliefern -- --schalter=rad  # Neues steckt hinter dem Schalter: Kurztest, pushen, Rest danach hier im Hintergrund
npm run pruefen             # nur prüfen, was die Änderungen gegenüber origin/main brauchen
npm run pruefen -- --alles  # alles
npx tsx scripts/neues-pruefen.ts  # läuft in pruefen mit: gehört zu jedem Commit eine Entscheidung zu „Was ist neu?“ (ADR 0039)
npm run check               # TypeScript (nur src/)
npm test                    # Selbsttests in Node, 2 bis 3 min; einzeln: npm test -- physik hafen belegung aufgaben fahrt
npm run test:e2e            # Browser-Tests mit Chrome, vier nebeneinander (--plaetze=1: nacheinander); einzeln: npm run test:e2e -- --only=toernSuedsee,demo
npm run test:browser        # andere Browser (einmalig: npx playwright install); einzeln: -- webkit iphone
```

Nur lokal (nicht in der CI, `NUR_LOKAL` in `scripts/testplan.ts`; nachts laufen sie auf Macs von GitHub, `.github/workflows/alles-nacht.yml`): `toern…` (Referenzläufe, je Prozessor in der
letzten Stelle verschieden), `hafenStart`, `hafenLeinen`, `hafenDecksplan`, `hafenBoote`, `hafenStufen`, `hafenHaeuser`, `hafenLaden`, `hafenKuehe`, `hafenVerkehr`, `hafenVorhaben`, `hafenSteuerstand`, `hafenBootsfeld`, `hafenSchwell`, `hafenSeegang`, `hafenEinfahrtLektion`, `hafenFreieWellen`, `hafenAbend`, `hafenNacht`, `hafenLampe`, `hafenNachtLektion`, `hafenPlan`, `hafenRueckblick`, `hafenTide`, `hafenSchleuse`, `hafenKlappbruecke`, `hafenAufhaengen`, `hafenPula`, `hafenGross` und `segelplanAufgaben` (3D-Bild; ohne Grafikkarte zu langsam).
Ein Lauf je Rechner: `pruefen` (auch im Git-Hook und in `ausliefern`) nimmt eine Sperre im temporären Verzeichnis (`segelplan-pruefen.lock`); ein zweiter Lauf aus einer anderen Session wartet und sagt, auf wen. Die Sperre eines beendeten Prozesses wird übernommen.

Ein neuer Browser-Test gehört in eine Gruppe in `scripts/testplan.ts`, sonst bricht `npm run pruefen` ab. Misst er Zeit oder Bilder je Sekunde, auch nach `E2E_ALLEIN`: Dann läuft er ohne Nachbarn.
Wer nebenher scheitert, wird allein wiederholt; „Nur nebenher gescheitert“ am Ende des Laufs ist ein Hinweis, kein Fehler.
`git push --no-verify` überspringt die Prüfung – nur im Notfall.

## Selbsttests in Node (`npm test`)

`scripts/test.ts` startet jeden Teil in einem eigenen Prozess (das Revier steht beim Import fest), bis zu acht nebeneinander. Lange Dateien laufen in
Abschnitten (`--teil=i/n`, `scripts/teilen.ts`): Ein neuer unabhängiger Abschnitt beginnt mit `if (dran()) {`.

| Teil | Datei | prüft |
|---|---|---|
| Physik | `scripts/test-physics.ts` | Wirbelgitter gegen die Plattentheorie, Polare der Vindö 50, Plausibilität von Fahrt, Drehkreis, Radeffekt, Windversatz, Gezeitenmodell; Tunnelöffnungen des Bugstrahlruders liegen auf der Rumpfhaut |
| Hafenkino | `scripts/test-hafen.ts` | Vorführungen aller Motor-Lektionen mit HR 352 (rechts- und linksdrehend), Contessa 32, Fellowship 28, dem 38-Fuß-Fahrtenkreuzer (Saildrive) und Sun Odyssey 349 (Doppelruder), jeweils ohne die dort gesperrten; Doppelruder: Gasstoß ohne Fahrt dreht kaum; Sun Odyssey 349 treibt zügig mit dem Heck in den Wind; Leinenmodell (Slip doppelt so stark, Kräftedreieck liegt parallel am Kai, Leine in der Schraube nur dicht an der drehenden Schraube, Anker hält bei 5 : 1 und slippt bei 2 : 1); Windlage zum Kai in jedem Hafen (ablandig, auflandig, längs, Zufall); jede Lektion unter Motor mit ihrer Vorführung bis zum letzten Schritt, ohne Leine in der Schraube (HR 352 und Contessa 32) |
| Hafenbelegung | `scripts/test-belegung.ts` | jeder echte Hafen voll und knallvoll, mit vier Booten vom Folkeboot bis zur Sunbeam 40: Weg vom Start zu jedem Liegeplatz (eigene Suche in `scripts/wegsuche.ts`), Kaiplatz nicht eingeklemmt, Boote nicht ineinander oder an Land, immer mindestens eine Aufgabe; Boote in Schleuse und Kanal (ADR 0038): Fahrgasse frei, nicht in der Mauer, Leinen am freien Platz und am Nachbarn fest |
| Hafenmängel | `scripts/hafen-maengel.ts --streng` | jeder echte Hafen: Anteil flacher Dächer, Stege ohne Land, hohe Häuser im Wasser, Einträge ohne Wirkung; Altlasten in `scripts/data/hafen-maengel.json` dürfen nur sinken |
| Leinen im Anlauf | `scripts/test-leinen.ts` | jeder echte Hafen und der Übungshafen (HR 352, normal und knallvoll): Boot läuft ein, Vor- und Achterleinen sind vorher befohlen. Längsseits in der Lücke, Box vorwärts und rückwärts, quer vor den Dalben, Päckchen, Traube; je mit Aufgabe und beim freien Fahren. Sollwerte: Kai, Nachbar oder Dalben, Vorleine nach vorn, Achterleine nach achtern, niemand läuft übers Wasser. Die Anfahrt ist vorgegeben (keine Fahrphysik). Mit Aufgabe oder Ansage muss alles stimmen; ohne Ansage sind zehn Lagen als mehrdeutig bekannt (namentlich im Test), neue dürfen höchstens 1 % ausmachen. In vier Teilen; einzeln: `npx tsx scripts/test-leinen.ts lyoe,marstal --alles` |
| Aufgaben Segelplan | `scripts/test-aufgaben.ts` | jede Aufgabe: Startlage verfehlt die Ziele und ist kein Treibzustand, der beste Trimm (mit den Grenzen der Aufgabe, ggf. über alle Reffstufen und Kurse; bester Kurs nicht am Rand der Suchliste) erfüllt sie mit drei Sternen, Hinweise kosten Sterne; Diagnosen: der Fehler wirkt wie beschrieben (auch an drei anderen Booten in dieselbe Richtung), genau eine Antwort ist richtig, mit der gemeinten Leine oder dem Reff allein von Hand lösbar; Fortschritt lesen/schreiben |
| Fahrkern je Revier | `scripts/test-fahrt.ts <revier>` | Stromrauten (im Wasser, Tabelle plausibel, Flut und Ebbe gegenläufig), Radarbild (Echo in Peilung und Entfernung, Schatten hinter Land), KVR-Lichter je Aspekt und alle Karten des Trainers: eine richtige Antwort, keine zweite unter den Ablenkern, mit Beleg (Südsee), Anlage einer Fahrt (Route, Törnlänge, Wasser am Start, Nebel), Wiederholbarkeit mit festem Zufall, Zeitschritt (Logge, Track ohne Sprünge), auf Sicht im Tonnenstrich bis zum Ziel (höchstens 0,1 sm neben der Linie, auch bei stark abweichendem Strom), zusammengefasste Meldungen des Ausgucks, Beschickungs-Diagnose und Vorzeichen der Abdrift, Wegsuche zwischen allen Häfen |

Einzeln: `npm run test:physik`, `npm run test:hafen`, `npm run test:aufgaben`, `npm run test:fahrt -- deutsche-bucht`. Eine Lektion
mit Protokoll: `npx tsx scripts/hafen-lektionen.ts kraeftedreieck hr352 --trace`.

Skripte starten Chrome immer über `starteChrome` (`scripts/chrome.ts`). Ein Wächter beendet den Browser auch dann, wenn das
Skript hart abgebrochen wird; sonst bleibt er unsichtbar übrig und bremst tagelang die Grafikkarte.

Der Fahrkern läuft in Node mit der echten Seekarte. `reviere.ts` liest beim Import `location` und `localStorage`;
der Test stellt dafür Attrappen bereit. Die Landmaske ist im Test die Tiefe (≤ 0 m), nicht die gezeichnete Küste.

## Browser-Tests (`npm run test:e2e`)

`scripts/test-e2e.ts` startet Vite selbst (freier Port, auch neben einem laufenden `npm run dev`) und Chrome über
Puppeteer. Chrome: `CHROME_PATH`, sonst die übliche Installation unter macOS oder Linux.

Jede Seite bekommt vor dem Laden ein **festes Datum** (1. Juli 2026, 10:00 UTC) und – wo nötig – einen **festen
Zufall** (mulberry32 mit Seed). Damit ist jeder Lauf gleich.

| Test | prüft |
|---|---|
| `toernSuedsee`, `toernDeutscheBucht`, `toernOstfriesland`, `toernKanalinseln` | je 15 Törns (Tag/Nacht/Nebel × 5 Seeds) mit fester Bedienfolge; Panel-Text und Kartenebene gegen die Referenz `scripts/golden/toern-<revier>.json` |
| `demo` | Willkommensfenster erscheint; die Demo spielt sich bis zur Ankunft durch, misst Kurs und Distanz, zeigt eine Kreuzpeilung, nennt nur vorhandene Knöpfe; die Meldungen des Steuermanns gegen `scripts/golden/demo.json` |
| `trainer` | Smartphone: Hinweis „braucht Platz“ statt Willkommensfenster, „Zum Trainer“ öffnet den Trainer; jedes der sechs Themen mit vier Antworten, eine richtig markiert, alles in der Breite; Bildbeschreibung ohne Lösung, Schall erst nach Tippen und als Bildfolge, Bedienung mit der Tastatur |
| `demoNavigation` | ◀ hält an und blättert zurück, ▶ kehrt zur aktuellen Erklärung zurück und läuft weiter |
| `willkommen` | abwählbar, über „Kartentisch“ zurück, Esc schließt |
| `planpruefung` | Übungsmodus: ein richtig ausgefüllter Plan (Schema mit ETA) geht durch; verdrehte Vorzeichen, fehlendes Vorzeichen, falsche FüG und ETA werden benannt; eine falsche ETA zieht keinen Folgefehler nach sich |
| `szenarien` | alle Vorlagen in Übung und Ernstfall (mit `E2E_LOG=<vorlage>` das Logbuch dazu ausgeben): ein Navigator-Bot plant (kurze Strecken auf Sicht) und fährt bis zur Nachbesprechung; „auf Sicht im Nebel“ steht genau dann in der Nachbesprechung, wenn es vorkam |
| `frei` | freies Szenario: Start aus der Liste, Ziel per Mausklick (rastet auf freies Wasser ein), mit Nebel bis zur Nachbesprechung; im Gezeitenrevier Cuxhaven → Helgoland |
| `ladeanzeige` | Hafenkino und Kartentisch: Ladeanzeige steht samt Stil im HTML und verschwindet nach dem Aufbau, ohne Fehler |
| `neues` | „Was ist neu?“ auf der Startseite (ADR 0039), Desktop und Smartphone: alle Einträge offen, die untersten Bilder laden erst beim Scrollen, Neueste zuerst, verlinkte Häfen gibt es |
| `verlinkung` | jede App hat das Menü ☰ mit allen Apps, „Was ist neu?“ und der Hilfe in fester Reihenfolge; Startfenster und Hilfe verweisen auf die anderen Apps und Karten; jeder Link lädt; jede Seite hat Beschreibung, kanonische Adresse und eine Überschrift, die Hafenliste nennt alle Häfen; über das Menü vom Hafenkino zu „Was ist neu?“, gleich aufgeklappt |
| `feedback` | Knopf 💬 auf jeder Seite im Bild (Desktop und Smartphone), Dialog sendet an ein nachgestelltes Formular (Erfolg, Ablehnung, falsche Adresse), Angaben abwählbar, Tasten im Dialog erreichen die App nicht; in der CI ohne Segelplan und Hafenkino (3D-Bild) |
| `aufgaben` | jede Aufgabe in jedem Revier sechsmal mit den richtigen Werten gelöst – Lösung und Prüfung passen zueinander |
| `scheine` | Prüfungskürzel an jeder Aufgabe, Filter nach Schein, Filter bleibt gemerkt |
| `rauten` | Stromrauten in der Karte, Klick schlägt die Gezeitenstromtabelle auf; Aufgabe mit richtigen und gegenläufigen Werten |
| `radar` | Radaraufgabe zeigt das Bild, Klick aufs Echo liefert Seitenpeilung und Abstand, Radar im Törn mit X |
| `ansteuerung` | Ansteuerung nach Sicht: Beispiel mit vorgemachter Strecke, Marke per Mausklick, Vorführung biegt an jedem Wegpunkt selbst ab |
| `buecher` | mehrere Bücher gleichzeitig, nach vorn holen, einzeln und alle schließen |
| `maus` | echte Mausklicks: Wegpunkte setzen, im Törn per Klick in die Karte peilen, im Rundumblick auf ein Objekt zuhalten, nachts ein gemeldetes Feuer peilen |
| `hafenStart` | Hafenkino auf Desktop, Smartphone hoch und quer: Leiste mit Vorgaben (frei fahren, unter Segeln), jedes ihrer Fenster ganz im Bild, Bild zeigt Hafen und Antrieb sofort, auflandig kein Absegeln, nur Aufgaben, die es im Hafen gibt, Escape schließt nur das Fenster, alle Übungen wählbar, „Leinen los“ lässt die Leiste zu „↺ Neu“ verschwinden, Quelle im Bild, Windanzeige frei, im Spiel gilt der Entwurf erst mit „Neu starten“, Lektion mit eigener Crew; Smartphone: Kopfleiste ab 360 px ganz im Bild, fünf Instrumente ohne Wischen, Ansicht-Knopf schaltet reihum, Windanzeige klein und aufklappbar; „Frei fahren“ verschwindet von selbst; Drehsinn des Propellers wählbar |
| `hafenLeinen` | Hafenkino auf Desktop und Smartphone, im 3D-Bild: Klampe antippen wählt die Leine daran, Poller antippen lässt die Crew die Vorleine dorthin umlegen; eine Frage in einer Lektion: falsche Antwort mit Begründung, richtige schaltet weiter |
| `hafenBoote` | Hafenkino: jedes Boot wird ohne Shader- und Skriptfehler gezeichnet, Fender nur ohne Segel, Wiegen unter 1° (auch Nachbarboote), Marstal mit Steinmolen |
| `hafenStufen` | Hafenkino in jeder Darstellungsstufe (ADR 0025), Marstal und Birkholm auf dem Desktop, Marstal auf dem Smartphone: keine Shader- und GL-Fehler, Bild weder schwarz noch überstrahlt noch leer, Spiegelbild nur in „hoch“; Knopf ✨ schaltet reihum und merkt sich die Wahl; bei vorgespielten 18 Bildern/s sinkt erst die Auflösung, dann die Stufe, bei 5 beides zusammen; die gesunkene Stufe ist getrennt von der eigenen Wahl gemerkt. Misst nicht, wie flüssig das Bild wirklich ist (`E2E_LOG=1` zeigt die Bildwerte) |
| `hafenHaeuser` | Hafenkino: landestypische Häuser in Dänemark, Kroatien und den Niederlanden (ADR 0029) ohne Shaderfehler, Quelle 3DBAG sichtbar, Ersatz aus den Umrissen, wenn die gemessenen Formen nicht laden |
| `hafenDecksplan` | Hafenkino auf Desktop, flachem Fenster, Smartphone hoch und quer: Leine im Decksplan wählen, dicht/fieren (gedrückt halten), Person bestimmen, fest/stopp, an Land, Bucht, „Alle los“, Info-Kasten, Umschalter Segel/Leinen; Kai an Bb und Stb, Pinne, Motorboot, nichts ragt aus den Rahmen |
| `hafenBucht` | Desktop und Smartphone: Leine als Bucht nach Ende und Seite der gewählten Leine, über den Punkt im Plan wieder wählbar, fieren, dichtholen, los; bei zu viel Zug sagt die Crew es in einer Sprechblase |
| `hafenSteuerstand` | Hafenkino auf Desktop, Smartphone hoch und quer: Gashebel (oben voraus), Rad und Pinne mit richtigem Drehsinn, Segel wählen, fieren/auto/bergen, Schot im Bild ziehen (nur Maus), Motorboot ohne Segelrahmen, nichts ragt aus den Rahmen; „Fock back“ / „Fock über“ je ein Tipp, auch bei gewähltem Groß |
| `hafenSchwell` | Hafenkino: Wellen eines vorbeifahrenden Boots bewegen Boot, Nachbarn und Leinen, je Darstellungsstufe; „Bewegung reduzieren“ hält nur das Bild ruhig |
| `hafenVerkehr` | Hafenkino, freies Fahren: Schiffe fahren, nachts mit den richtigen Lichtern und Sektoren, hupen und halten vor dem eigenen Boot; keins in Aufgabe, Lektion und Törn |
| `hafenEinfahrtLektion` | Hafenkino: Vorführung „Einfahrt bei Seegang“ im Zeitraffer bis zum Ende; danach kein Seegang mehr |
| `hafenFreieWellen` | Hafenkino: Seegang und Schwell aus der Startleiste wirken im freien Fahren, nicht in Lektionen und nur im Übungshafen; das Feld passt auf Desktop und Smartphone |
| `hafenLaden` | Beim Aufruf kommt nur der eingestellte Hafenplan, ein anderer erst bei der Wahl; ohne Netz bleibt der bisherige Hafen mit Hinweis |
| `hafenAbend` | Hafenkino am Abend, der Voreinstellung, in allen drei Darstellungsstufen: tiefe Sonne im Westen mit Schatten, tags Südwesten, Adresse folgt der Auswahl, Lektionen bei Tag |
| `hafenNacht` | Hafenkino bei Nacht in allen drei Darstellungsstufen: wählbar auch in echten Häfen (Marstal mit Feuern und Hinweis, Birkholm ohne Feuer), Seegang dort gesperrt, Sonnenschatten nur bei Tag, Lektionen bei Tag, Positionslaternen nur in ihrem Sektor |
| `hafenRueckblick` | Rückblick nach einer kurzen Fahrt: Taste 6 hält das Spiel an, Marke und Zeitleiste ändern Bild und Werte, Abspielen läuft, Schließen fährt weiter; nach geschafftem Manöver Bewertung und Knopf; Smartphone nichts außerhalb |
| `hafenTide` | Tide in Vlieland: Auswahl nur in Tidenhäfen, bei Flut setzt das Boot vor der Einfahrt quer, bei Niedrigwasser liegt der Kai höher und weniger Wasser unter dem Kiel, Schwimmstege bleiben auf dem Wasser |
| `hafenSchleuse` | Übungsschleuse: fest in der Kammer schließt das Tor, das Wasser steigt (Mauer im Bild sinkt, Schwimmsteg nicht), Leinen werden lose, Obertor geht auf und bleibt offen; Stavoren: hinunter in den Kanal, die Klappbrücke über der Kammer öffnet mit dem Untertor, vorher kein Grün |
| `hafenNeue` | Häfen ohne eigenen Test (Liste im Test ergänzen): lädt ohne Fehler, Zeichenaufrufe im Rahmen, erste Aufgabe startet |
| `hafenBelegung` | Belegung in der Startleiste wählen (breit und Smartphone): mehr Boote, andere Aufgaben, Eintrag in der Adresse; im Übungshafen keine Auswahl |
| `hafenRad` | Steuerrad im Kreis drehen und seitlich ziehen, bis zum Anschlag, an vier Bildschirmgrößen |
| `hafenSchalter` | Schalter (ADR 0042), derzeit keiner: alte Probe-Links, alte Einstellungen und eine kaputte Datei stören nicht |
| `hafenStelle` | Stelle merken: Start am Ort aus dem Link, Hinweis bei Land, unsinnige Werte schaden nicht, Dialog am Rechner und auf dem Handy |
| `hafenStartbild` | Startbildschirm vom ersten Bild an: Kacheln, „Neu mischen“, Suche, Revier, Bootsseite, Leiste, Zurück-Taste, Tageszeit; Aufgabe und Übung beenden |
| `hafenRevierkarte` | Revierkarte: Hafen auf der Karte wählen (breit und Smartphone); Lemmer im Ort, wartende Boote fahren durch die Brücke |
| `hafenVorhaben` | Leinenkasten ohne Auswahl der Ansage (ADR 0037); goldene Ringe zeigen das Vorhaben der Crew vor dem Belegen, am Smartphone und am Rechner |
| `hafenKuehe` | Dyvig: drei Kühe käuen wieder, die stehende hebt den Kopf vor dem Boot; bei „Bewegung reduzieren“ still |
| `hafenKlappbruecke` | Lemmer: Oude Sluisbrug öffnet für das wartende Boot, die anderen Brücken bleiben zu, Poller an beiden Kammerwänden; Sønderborg: Brücke öffnet kurz nach Ankunft, Promenade steht |
| `hafenAufhaengen` | Übungsschleuse (abwärts): Der Wärter schließt schon bei einer festen Leine; wer nicht fiert, hängt in den Leinen und krängt; die Zuschauer kommentieren Aufhängen und Querliegen |
| `hafenAnkern` | Dyvig: Aufgabe „Ankern in der Bucht“, mit zu wenig Kette nicht geschafft, mit genug schon; Ankerlieger da |\n| `hafenPlan` | Hafenplan: Taste 4 und Knopf öffnen ihn, Esc schließt; eigenes Boot zu sehen und fährt mit; Smartphone über die ganze Breite |
| `hafenPula` | Pula in „einfach“ und „normal“: Land am Hafennamen, Quellen und Geschätztes genannt, 9 Feuer bei Nacht, Tonnen und Feuerträger bei Tag und Nacht zu sehen, Zahl der Zeichenaufrufe am Start und in der Marina begrenzt, keine Shaderfehler; Zeitraffer: nur in echten Häfen beim freien Fahren, viermal so schnell, geht an der Untiefe und in der Marina von selbst aus; Kopfleiste bei 360 px ganz im Bild |
| `hafenGross` | Rovinj, Mali Lošinj, Oudeschild, Vlieland, Terschelling, Enkhuizen und Medemblik in „einfach“ und „normal“: Zahl der Feuer, Seezeichen und Feuerträger bei Tag und Nacht, Zeichenaufrufe am Start und in der Marina begrenzt, keine Shaderfehler |
| `hafenBootsfeld` | Faaborg: Auf dem Weg an den Kai werden Boote ausgearbeitet, ohne dass unterwegs Netze entstehen; „einfach“ ohne volle Boote, „hoch“ höchstens fünf (ADR 0040) |
| `hafenLampe` | Handlampe: nur nachts, trifft mit Maus und Finger den angezeigten Dalben, bleibt nach dem Antippen darauf, wenn das Boot sich bewegt, und macht ihn sichtbar heller |
| `hafenNachtLektion` | Vorführung „Einlaufen bei Nacht“ im Zeitraffer: dunkel, Fragen, Lampe findet den Dalben, Anlegen; danach wieder Tag |
| `hafenSeegang` | Hafenkino: Seegang vor dem Übungshafen, je Darstellungsstufe; draußen hoch, hinter der Mole flach; „Bewegung reduzieren“ hält nur das Bild ruhig |
| `segelplanAufgaben` | Segelplan, Reiter „Aufgaben“: Lage lädt (auch während die Optimierung vom Seitenstart noch läuft), Zielleiste und Segelnamen wie am Boot, Ziele live, Abgabe ohne Trimmen ohne Sterne, „Perfekter Trimm“ höchstens ein Stern, Fortschritt gespeichert, nach verändertem Kurs keine Abgabe; Kreuzen: Kurs ändern erlaubt, Trimm folgt automatisch, VMG steigt; Pinne in der Ruderanzeige; Smartphone: 🎯 in der Leiste, Zielleiste unter den Messwerten |
| `segelplanDiagnose` | Segelplan, „Was stimmt nicht?“: vor der Diagnose keine Reglerwerte, Tipps oder Ziele sichtbar oder für Vorleser lesbar, Tasten und „Perfekter Trimm“ gesperrt; nur mit der Tastatur gelöst, falsche Antwort kostet einen Stern, Fortschritt gespeichert; anderes Boot beendet die Diagnose; Smartphone: Antworten groß genug, Begründung im Bild, Reff in der Aufgabe |

Optionen: `npm run test:e2e -- --only=demo,maus` (nur diese), `-- --update` (Referenzen neu schreiben).

### Referenzwerte (`scripts/golden/`)

Törn und Demo werden gegen eingecheckte Referenzen verglichen (beim Törn ein Hash je Lauf). Weicht ein Lauf ab,
schreibt der Test den Ist-Stand nach `$TMPDIR/segelplan-e2e/` und schlägt fehl. Ist die Änderung gewollt (etwa
ein geänderter Text oder ein korrigiertes Modell), die Referenz mit `--update` neu schreiben und im Commit
begründen.

Hinweise zu den Läufen:

- Die Demo hat einen eigenen festen Zufall (`Demo.seed`), gewählt so, dass der Steuermann Abweichungen meldet
  und das Boot ankommt. Ändert sich der Ablauf des Szenarios, kann ein anderer Seed nötig werden.
- Funktionen in `page.evaluate` werden von tsx (esbuild) übersetzt und rufen `__name(…)` auf; jede Seite stellt
  dafür eine wirkungslose Funktion bereit.
- Vor Mausklicks auf Kartenpunkte wartet der Test, bis Kamerafahrten (Fokus beim Start) ausgeklungen sind.

## Bekannte Grenzen (vom Test festgehalten)

- **Baltrum und Bensersiel** liegen hinter trockenfallendem Watt; die Wegsuche bildet Wattfahrt über Hochwasser
  nicht ab. Der Test hält die Liste fest und schlägt an, wenn sich daran etwas ändert.
- Der Navigator-Bot in `szenarien` steuert grob (immer direkt auf den nächsten Wegpunkt) und läuft dabei in
  engen Zufahrten mitunter auf Grund. Geprüft wird nur, dass das Szenario sauber bis zur Nachbesprechung kommt.

## Nicht automatisiert

- Aussehen (Layout, Farben, Überdeckungen): Bildschirmfotos mit `scripts/shot.mjs` und von Hand ansehen.
- Der Segelplan (`segelplan/`) hat außer der Physik und der Verlinkung keine Browser-Tests; das Hafenkino nur `hafenStart`, `hafenLeinen` und `hafenSteuerstand` (die Lektionen fährt `test-hafen.ts` in Node).

## Safari auf iPhone und iPad (Simulator)

`npx tsx scripts/textpruefung.ts [--groesse=hoch,quer,tablet,rechner] [--laenger] [--bilder=<Ordner>]` öffnet Seiten, Menüs, Dialoge, Startauswahl und alle Übungen samt Vorführung in vier Bildgrößen und meldet Text, der abgeschnitten ist, herausragt oder verdeckt wird, dazu wie viel vom Bild die Übungskarte verdeckt. `--laenger` verlängert alle Texte um rund 30 %. Rund eine Minute, nicht Teil von `pruefen`.

`npx tsx scripts/safari-simulator.ts [--geraet="iPhone 17e"] [--probe=<kennung>] [--aus=<Ordner>]` öffnet Startseite, Hafenkino, Fahrt, Hilfe, Segelplan und Kartentisch in echtem Safari, macht Bilder und meldet Fehler sowie
Text und Knöpfe, die herausragen oder abgeschnitten sind. Braucht einen Mac mit Xcode, dauert rund eine halbe Minute und läuft nur von Hand, nicht vor dem Push. `safaridriver` findet die Simulatoren von Xcode 27 nicht; darum liefert
das Skript die App mit einem kleinen Botenskript aus. Vorhandene Geräte: `xcrun simctl list devices available`. Nicht neben den Browser-Tests laufen lassen.
