# Plan: Ausbildung im Segelplan – Aufgaben, Szenarien, Fehlerdiagnose, Quiz

Reihenfolge aller offenen Themen: [reihenfolge.md](reihenfolge.md)

- Stand: 2026-12-11
- Geltungsbereich: Segelplan (`src/segelplan`, `src/ui/lessons.ts`, neu `src/ui/aufgaben*.ts`), Physik nur lesend
- Status: Stufen 0 bis 2 umgesetzt (ADR 0020, 0021); weitere Stufen offen
- Prototyp: [`prototypen/segelplan-aufgaben.html`](prototypen/segelplan-aufgaben.html) (eigenständig, im Browser
  öffnen; stark vereinfachtes 2D-Modell, nicht Teil des Builds)

## Geklärt

| Frage | Entscheidung |
|---|---|
| Schwerpunkt | Alle vier Formen: Trimm-Aufgaben mit Ziel, Szenarien mit Verlauf, Fehlerdiagnose, Wissensfragen |
| Zielgruppe | Einsteiger bis SKS – Begriffe werden erklärt, Feintrimm (Mastbiegung, Polaren) nur am Rand |
| Fortschritt | Lokal im Browser (`localStorage`), kein Server |
| Verhältnis zu Experimenten | Eigener Reiter **„Aufgaben“**; die 13 Experimente bleiben zum Entdecken |
| Prototyp | Eigenständige HTML-Seite |
| Grenzen beim Bezugswert | Je Bootstyp (siehe „Grenzen je Boot“): Krängung **und** Ruderlage |
| Quiz | Jede Frage bekommt ein SKS-Thema (siehe „Wissensfragen“) |
| Kurs in Szenarien | Stufe 4 nur Trimm/Reff, Kursänderung ab Stufe 5 |
| Fortschritt über Seiten | Ja, gemeinsames Schema `segelschule.fortschritt.<seite>`; Startseite zeigt Sterne je App |
| Einsteigerboote | Folkeboot (Langkiel, verzeiht viel) und Moderner Fahrtenkreuzer 38 ft (`cruiser2022`); übrige frei wählbar |

## Ziel

Die Experimente zeigen, *was* passiert. Die Aufgaben fragen ab, ob man es **anwenden** kann: Man bekommt eine
Lage (Boot, Kurs, Wind), handelt selbst und wird bewertet. Der Lernweg ist

1. **Verstehen** – Experiment (gibt es schon)
2. **Erkennen** – Fehlerdiagnose und Quiz: „Was stimmt hier nicht?“
3. **Anwenden** – Trimm-Aufgabe mit Ziel
4. **Reagieren** – Szenario, in dem sich der Wind ändert

Jede Aufgabe verweist auf das passende Experiment („Erst ansehen“) und umgekehrt.

## Ausgangslage

- `src/ui/lessons.ts`: 13 Lektionen mit `setup`, `watch`, optional `goal` (Prüfung auf `VppLite`) und `compare`
  (Varianten im Worker vergleichen). Nur „Telltales lesen“ hat ein echtes Ziel.
- `VppLite` liefert alles für die Bewertung: `speed`, `heel`, `vmg`, je Segelstreifen `telltale`
  (`gut`/`luv`/`lee`/`killt`), `sep`, `alphaEff`; dazu `trims`.
- Der Worker kann `optimize` – damit gibt es für jede Lage einen **Bezugswert** (bester Trimm bei
  gegebener Krängungsgrenze). Bewertungen werden relativ dazu gerechnet, nie gegen fest eingetragene Knoten.
- Reffen über `rig.mainReef` (0–2) und `headsailOverlap`; Krängungsgrenze über `wind.maxHeel`.
- Der Segelplan ist **stationär**: Jede Änderung löst eine neue Gleichgewichtsrechnung aus. Es gibt keine
  Zeitachse – Szenarien brauchen also einen kleinen Ablauf darüber (siehe unten), keine neue Physik.
- `zaehle()` (Nutzungszähler) existiert und wird für Start/Geschafft mitgenutzt.

## Grenzen je Boot: Krängung und Ruderdruck

Eine feste Krängungsgrenze passt nicht für alle Boote. Ein schmales Langkielboot (Folkeboot, Vindö) segelt
bei 25–30° noch sauber, ein breiter moderner Fahrtenkreuzer wird schon ab etwa 20° luvgierig, das Ruder
verliert Griff und das Boot wird langsamer. Deshalb zwei Grenzen, beide je Bootstyp voreingestellt und je
Aufgabe überschreibbar:

| Bootstyp (aus `hull.keel`/`hull.stern`) | Krängung | Ruderlage |
|---|---|---|
| Langkiel, schmal (Folkeboot, Vindö, Schoner) | 28° | 6° |
| Kurz-/Flossenkiel, klassisch (Contessa, Fellowship, HR 352) | 24° | 6° |
| Moderner breiter Rumpf (Fahrtenyacht 34, Fahrtenkreuzer 38, Performance 36) | 20° | 6° |

**Nachgerechnet (umgesetzt, ADR 0020):** Die Physik kannte den Einfluss des krängenden Rumpfes nicht; das Ruder
blieb auch bei 30° Krängung unter 6°. Jetzt mit drei Effekten aus der Delfter Serie (Keuning & Verwerft 2009).
Ergebnis: Die Ruderlage steigt mit der Krängung bei *allen* Booten (6–10° bei 25°). Am luvgierigsten sind die
klassischen Boote (HR 352, Fellowship), nicht die modernen breiten – diese treiben vor allem mehr ab. Deshalb ist
die Rudergrenze für alle gleich (6°), nur die Krängungsgrenze hängt vom Typ ab (`model/grenzen.ts`).
Der zunächst vermutete Fehler beim Schoner (Treibzustand bei 18 kn) war ein Messartefakt; echt ist nur, dass
er bei 40° zum wahren Wind nicht mehr läuft – physikalisch plausibel.

Werte sind Faustregeln (Fahrtensegeln, Komfort und Ruderkontrolle; Ruderlage 2–4° gilt als ideal, wie in
`ui/insights.ts`) – im Code mit Herkunft kommentieren und in der App als „Modell“ kennzeichnen.

**Ruderdruck ist die bessere Lerngrenze.** Er ist das, was man an der Pinne fühlt, und er zeigt den
Zusammenhang, den Einsteiger lernen sollen: zu viel Groß oder zu viel Krängung → luvgierig → Groß fieren,
Traveller nach Lee, reffen. Die Physik liefert die Ruderlage schon (`res.helm`, + = luvgierig), der
Optimierer bestraft sie ab 4°. Neu ist nur, dass sie Ziel und Nebenbedingung von Aufgaben werden kann:

- Ziel `{ art: 'ruder', max: 5 }`, live als Ampel; in der Szene eine Pinne/ein Rad mit Ausschlag.
- Bezugswert (`optimize`) mit derselben Ruder- und Krängungsgrenze rechnen, damit „bester Trimm“ und Ziel
  zusammenpassen. Dafür bekommt `WindState` neben `maxHeel` ein `maxHelm` (Standard aus dem Bootstyp); die
  bestehende Strafe in `vpp.ts` nutzt es statt der festen 4°.
- Szenarien bewerten „Sekunden über der Krängung“ **und** „Sekunden mit zu viel Ruder“ (wer in der Bö nicht
  fiert, schießt in der Wirklichkeit in den Wind – im Modell als Strafe).
- Neue Aufgabe „Luvgierig!“ (Starkwind): Boot ist gerade noch unter der Krängungsgrenze, aber mit 9° Ruder;
  Lösung: Groß fieren/Traveller, Reff im Groß statt in der Genua.
- Neue Diagnose „Warum zieht das Boot in den Wind?“ mit Ablenkern „Genua zu dicht“, „Kurs zu hoch“.

## Aufgabenformen

### 1. Trimm-Aufgabe mit Ziel

Lage wird geladen, Trimm bewusst **schlecht** voreingestellt. Man trimmt mit den normalen Reglern.

- Ziele kombinierbar: Telltales (Anteil `gut` je Segel), Fahrt ≥ x % des Bezugswerts, Krängung ≤ y°,
  VMG ≥ x % (Am-Wind/Vorwind), „mit möglichst wenig Änderungen“.
- **Sterne**: ★ Ziel erreicht, ★★ ≥ 95 % des Bezugswerts, ★★★ ≥ 98 % *und* Nebenbedingung (z. B. Krängung
  ≤ 20°). Schwellen je Aufgabe einstellbar.
- Hilfe in drei Stufen, jede kostet einen Stern: (1) Hinweis in Worten, (2) welcher Regler, (3) Richtung.
- Nach dem Abschluss: „So hätte der Optimierer getrimmt“ – Gegenüberstellung der Werte (Schotwinkel, Twist,
  Tiefe) als Tabelle, damit man die Abweichung sieht.

### 2. Szenario mit Verlauf

Eine Zeitachse aus Ereignissen, die Wind oder Kurs ändern. Zwischen den Ereignissen rechnet der Segelplan
wie gewohnt stationär (quasistationär – als „Modell“ kennzeichnen).

```
t=0 s   12 kn, TWA 45°          „Ihr kreuzt gegen den Wind.“
t=20 s  Bö 18 kn für 8 s        Aufgabe: Krängung unter 25° halten (fieren / Traveller)
t=40 s  Winddreher +15° (Rauml) Aufgabe: abfallen oder Schoten fieren
t=60 s  Wind frischt auf 22 kn  Aufgabe: reffen (Entscheidung, nicht nur Regler)
```

- Uhr läuft im Hauptthread (Zeitraffer wählbar 1×/2×/Pause); bei jedem Ereignis wird `solve` angestoßen.
- Bewertet wird über die Zeit: zurückgelegte Strecke (Integral der Fahrt bzw. VMG), Sekunden über der
  Krängungsgrenze, Sekunden mit killendem Segel, rechtzeitiges Reffen. Ergebnis als kleine Zeitleiste.
- Böen sind kurz: Wer erst nach 5 s reagiert, verliert. Damit wird „vorausschauend trimmen“ geübt.
- Später: Böen sichtbar auf dem Wasser (dunkle Fläche läuft auf das Boot zu) – nur Darstellung.

### 3. Fehlerdiagnose

Das Boot wird mit **einem** (Stufe 2: zwei) Fehler geladen. Man sieht Segel, Telltales, Krängung, Fahrt – aber
nicht die Reglerwerte (abgedeckt).

1. Diagnose wählen (3–4 Antworten, eine richtig, Ablenker aus typischen Verwechslungen).
2. Danach Regler freigeben und korrigieren; das Ziel aus Form 1 prüft das Ergebnis.

Fehlerbausteine (jeweils als Abweichung vom optimierten Trimm erzeugt, damit sie bei jedem Boot passen):
Genua zu dicht / zu offen, Groß zu dicht (Achterliek stallt), zu viel Twist oben, zu bauchig bei Starkwind,
Holepunkt falsch (Twist Genua), Reff fehlt, zu viel Reff bei Leichtwind, Kurs zu hoch (Genua killt).

**Umgesetzt (2026-12-29):** vier Aufgaben (`d-vorsegel`, `d-gross`, `d-reff`, `d-ruder` in `ui/aufgaben.ts`), jede mit einem Fehler (`mitFehler`: Abweichung
vom besten Trimm). Abweichungen vom Entwurf:

- Die Titel nennen das Symptom statt des Segels („Kaum Fahrt am Wind“ statt „Genua“), sonst verrieten sie die halbe Antwort.
- Aufgabe 8 zeigt das Vorsegel **zu weit offen**; zu dicht ist es schon in „Vorsegel nach Telltales“.
- Jede falsche Antwort kostet einen Stern, wie ein Hinweis. Vor der Diagnose gibt es nur den ersten Hinweis, die anderen verraten den Regler.
- Verdeckt sind auch Tipps, Ziele, Segelfläche im Datenblatt und das vorausgewählte Segel. Fadenbild und Messwerte bleiben, sie sind die Spur.
- Beim Reffen ist der beste **gereffte** Trimm der Bezug: Mit weit offenem Groß wäre das Boot im Modell ungerefft fast gleich schnell.
- Das Reff wählt man nach der Diagnose in der Aufgabe, den Regler am Rigg gibt es nur in „Pro“.

Offen: zwei Fehler zugleich; die Bausteine Twist, Profiltiefe, Holepunkt, zu viel Reff und Kurs zu hoch.

### 4. Wissensfragen (Quiz)

Kurze Fragen nah an SKS/SBF-Theorie, **immer an der Szene**: Die Frage stellt eine Lage in 3D ein, die
Antwort wird danach in der Szene gezeigt („Siehst du: die Leefäden …“).

- Fragetypen: Auswahl (eine/mehrere), Zuordnung (Begriff → Bauteil antippen, z. B. „Wo ist das Achterliek?“),
  Schätzfrage mit Toleranz („Wie groß ist der scheinbare Wind?“ ± 2 kn).
- Bauteil antippen braucht Raycasting auf die Rigg-Meshes in `view/rigView.ts` (Namen an den Meshes).
- Fragen in Blöcken à 5–8, Wiederholung falsch beantworteter Fragen (einfaches Leitner-Prinzip in
  `localStorage`).
- Keine echten Prüfungsfragen wörtlich übernehmen (Urheberrecht der amtlichen Fragenkataloge prüfen) –
  eigene Formulierungen.
- Jede Frage trägt ein **SKS-Thema** (`thema`), angelehnt an die Gliederung der SKS-Theorie im Fach
  Seemannschaft: *Kurse zum Wind*, *Wind (wahr/scheinbar)*, *Segeltrimm*, *Segel und Rigg (Begriffe)*,
  *Starkwind und Reffen*, *Gewichtstrimm und Stabilität*. Damit lässt sich filtern („nur Reffen üben“), und
  die Auswertung zeigt Schwächen je Thema („Segeltrimm: 9/10, Reffen: 3/6“). Die Themenliste ist eine Konstante
  in `aufgaben.ts`; der Kartentisch kann dieselbe Liste für Navigation erweitern.

## Aufgabenkatalog (Entwurf, Einsteiger bis SKS)

| # | Titel | Form | Kern | Experiment dazu |
|---|---|---|---|---|
| 1 | Kurse zum Wind | Quiz | Am Wind, Halber Wind, Raumschots, Vorwind am Modell zuordnen | – |
| 2 | Wahrer und scheinbarer Wind | Quiz/Schätzen | AWA/AWS bei Fahrt schätzen, Windpfeile in der Szene | Wo entsteht die Kraft? |
| 3 | Bauteile des Segels | Quiz (antippen) | Vorliek, Achterliek, Unterliek, Kopf, Hals, Schothorn | – |
| 4 | Genua nach Telltales | Trimm | Am Wind, Genua zu dicht → fieren | Telltales lesen |
| 5 | Groß nach Telltales am Achterliek | Trimm | Achterliek-Fäden wehen lassen | Twist |
| 6 | Halber Wind | Trimm | Beide Schoten weit fieren; „im Zweifel fieren“ | – |
| 7 | Raumschots: Wie weit auf? | Trimm | Bis kurz vor Killen fieren, dann zurück | – |
| 8 | Was stimmt nicht? (Genua) | Diagnose | Leefäden flattern vs. Luvfäden steigen | Telltales lesen |
| 9 | Was stimmt nicht? (Groß) | Diagnose | Zu dicht, stallt oben | Twist |
| 10 | Zu viel Krängung | Trimm | ≤ 20° bei 18 kn: fieren, flacher, Twist | Reffen oder flach trimmen? |
| 11 | Reffen – ja oder nein? | Diagnose + Trimm | 22 kn, Entscheidung begründen, dann reffen | Reffen oder flach trimmen? |
| 12 | Die Bö | Szenario | Krängung in einer Bö halten | – |
| 13 | Der Winddreher | Szenario | Dreher erkennen (Telltales), nachtrimmen oder Kurs | – |
| 14 | Wind frischt auf | Szenario | Rechtzeitig reffen, Strecke über 90 s | Reffen … |
| 15 | Wind schläft ein | Szenario | Bauchiger trimmen, Crew nach Lee (Modell) | Tuch |
| 16 | Kreuzen: Höhe oder Fahrt? | Trimm (VMG) | Bester Kurs am Wind nach VMG | – |
| 17 | Abschlussfahrt | Szenario | Mehrere Schläge, Bö, Dreher, Reff – Gesamtnote | – |
| 18 | Luvgierig! | Trimm | Krängung ok, aber 9° Ruder: Groß fieren/Traveller, Reff im Groß | Reffen … |
| 19 | Warum zieht das Boot in den Wind? | Diagnose | Ursache Luvgierigkeit erkennen | – |

Gruppiert in **Grundlagen** (1–3), **Trimmen** (4–9), **Starkwind** (10–11, 18–19), **Unterwegs** (12–17). Eine Gruppe
gilt als geschafft, wenn alle Aufgaben mindestens ★ haben; es wird nichts gesperrt, nur empfohlen.

## Datenmodell

Neu `src/ui/aufgaben.ts` (Definitionen, rein deklarativ) und `src/ui/aufgabenLauf.ts` (Ablauf, Bewertung,
Fortschritt). Physik und Modell bleiben unverändert.

```ts
type Ziel =
  | { art: 'telltales'; segel: SailRole; anteil: number }
  | { art: 'fahrt'; prozent: number }            // relativ zum Bezugswert aus optimize
  | { art: 'vmg'; prozent: number }
  | { art: 'kraengung'; max?: number }            // ohne max: Grenze des Bootstyps
  | { art: 'ruder'; max?: number }                // Ruderlage (luvgierig), ohne max: Grenze des Bootstyps
  | { art: 'reff'; min?: number; max?: number };

interface Ereignis { t: number; text?: string; wind?: Partial<WindState>; dauer?: number /* Bö: danach zurück */ }

interface Aufgabe {
  id: string; titel: string; gruppe: 'grundlagen' | 'trimmen' | 'starkwind' | 'unterwegs';
  form: 'trimm' | 'szenario' | 'diagnose' | 'quiz';
  lage: (a: AppApi) => void;                      // wie Lesson.setup
  fehler?: Fehlerbaustein[];                      // Diagnose: Abweichung vom optimierten Trimm
  ziele?: Ziel[]; sterne?: [number, number];      // Schwellen ★★/★★★ in % des Bezugs
  ablauf?: Ereignis[];                            // Szenario
  fragen?: Frage[];                               // Quiz/Diagnose
  hinweise: [string, string, string];
  experiment?: string;                            // Lesson-ID
}

interface Fortschritt { [id: string]: { sterne: 0 | 1 | 2 | 3; beste?: number; versuche: number; zuletzt: string } }
// localStorage 'segelplan.aufgaben' (Version im Objekt, bei Formatwechsel verwerfen)
```

`AppApi` bekommt dafür: `setReadonly(roles | null)` (Regler abdecken bei Diagnose), `onResult(cb)` (statt
`checkLessonGoal` fest zu verdrahten), `optimizeOnce(): Promise<VppLite>` (Bezugswert holen, ohne die
Regler zu verstellen).

## Oberfläche

- Neuer Reiter **„Aufgaben“** im Dock neben „Experimente“. Oben Gruppen mit Sternen, darunter die Liste.
- Laufende Aufgabe: Kopfzeile mit Titel, Ziel(en) als Ampel (rot/gelb/grün, live), Hilfe-Knopf, „Abgeben“.
  Trimm-Aufgaben werden **nicht automatisch** beendet – man gibt ab, damit man nicht durch Zufall fertig ist.
- Szenario: Zeitleiste unter der Szene, aktuelles Ereignis als Sprechblase, Pause/Zeitraffer.
- Ergebnis: Sterne, Vergleich mit dem Optimierer, „Nochmal“, „Nächste Aufgabe“, Link zum Experiment.
- Smartphone: Dock ist dort ohnehin unten; Ziele als schmale Leiste über den Reglern, Quizantworten als
  große Knöpfe. Antippen von Bauteilen funktioniert per Touch.
- Kennzeichnung „Modell“ bei Bezugswert, Quasistationarität und Faustregeln (z. B. „Reffen ab ca. 20° Krängung“
  mit Herkunft im Code).

## Tests

- `npm test`: für jede Trimm-/Diagnoseaufgabe prüfen, dass (a) der voreingestellte Trimm das Ziel **verfehlt**
  und (b) der optimierte Trimm es **erreicht** – sonst ist die Aufgabe kaputt oder trivial. Das läuft in Node,
  weil Physik ohne DOM auskommt. Für jeden Fehlerbaustein: Diagnose-Symptom tritt wirklich auf (z. B. Genua
  zu dicht → überwiegend `lee`).
- Szenarien: Ablauf mit „perfektem Schüler“ (nach jedem Ereignis optimieren) erreicht ★★★, mit „untätigem
  Schüler“ höchstens ★.
- Fortschritt: Lesen/Schreiben, kaputter Inhalt wird verworfen.
- E2E (optional): eine Aufgabe von Start bis Ergebnis im Browser.

## Stufen

| Stufe | Inhalt | Auslieferbar |
|---|---|---|
| 0 | ✓ ADR 0020/0021, Physik „Rumpf unter Krängung“, `maxHelm` und Grenzen je Bootstyp, Reiter „Aufgaben“, Fortschritt, Bewertung relativ zum besten Trimm | ja |
| 1 | ✓ Trimm-Aufgaben 4–7, 10, 18 mit Sternen und Hilfe; ✓ 16 „Kreuzen“ (Bestwert über Kurs und Trimm, Trimm folgt dem Kurs automatisch, bewertet nach VMG); ✓ Pinne in der Ruderanzeige; Usability-Durchgang (Zielleiste, Smartphone); Node- und Browser-Tests. VMG über Grund mit Abdrift | ja |
| 2 | ✓ Fehlerdiagnose (8, 9, 11, 19), Regler abdecken, Fehlerbausteine, eigene Gruppe „Was stimmt nicht?“ | ja |
| 3 | Quiz mit Auswahl und Schätzfrage (1, 2), SKS-Themen, Wiederholung | ja |
| 4 | Szenario-Ablauf (12–15), Zeitleiste, Bewertung über die Zeit | ja |
| 5 | Bauteile antippen (3), Abschlussfahrt (17), Böen auf dem Wasser | ja |

## ADR-Entwurf (für Stufe 0)

„Aufgaben im Segelplan werden relativ zum Optimierer bewertet“ – Kontext: feste Sollwerte veralten bei jeder
Physikänderung. Entscheidung: Bezugswert je Lage per `optimize` zur Laufzeit; Szenarien quasistationär ohne
neue Dynamik. Folgen: Bewertung bleibt bei Modelländerungen stimmig; Rechenzeit für den Bezug (einmal je
Lage/Ereignis, im Hintergrund vorab); Szenarien zeigen keine Trägheit des Bootes. Grenzen für Krängung und
Ruderlage hängen vom Bootstyp ab (Faustregeln, als „Modell“ gekennzeichnet).

## Erkenntnisse aus dem Prototyp

Der Prototyp nutzt ein **eigenes Spielzeugmodell** (Anstellwinkel → Telltales, Kraft → Krängung, Wirkungsgrad →
Fahrt), nicht die echte Physik. Er soll nur Ablauf und Bedienung prüfen:

- Live-Ampel für Ziele motiviert, verführt aber zum Herumprobieren – deshalb „Abgeben“ statt Automatik.
- Bei Diagnosen ist das Abdecken der Reglerwerte wichtig, sonst liest man die Antwort ab.
- Szenarien brauchen Pause; bei 1× ist die Bö für Einsteiger knapp – Standard eher 0,5× mit Vorwarnung.
- Drei Hilfestufen reichen; die dritte („Richtung“) ist praktisch die Lösung.
- Bootstyp umschalten macht die Grenzen greifbar: Dieselbe Lage (20 kn am Wind) braucht beim Langkieler ein
  Reff, beim modernen Fahrtenkreuzer zwei – dort wird vor allem der Ruderdruck zur Grenze.
- Die Ruderanzeige („° Luv“) erklärt sich nicht von selbst; in der App braucht es eine Pinne oder ein Rad mit
  Ausschlag und den Satz „2–4° sind gut, das Ruder trägt mit“.

## Offene Fragen

- ~~VMG ohne Abdrift?~~ Umgesetzt: VMG über Grund = Fahrt × cos(wahrer Windwinkel + Abdrift) – in Anzeige, Vergleichen, Polardiagramm (Markierung der besten VMG) und Kreuz-Aufgabe. Rund 10 % weniger VMG am Wind; bester Kurs des Cruisers 38 bei 12 kn bleibt 42°, zu hoch kostet weiterhin deutlich mehr als zu tief.

Alle ursprünglichen Fragen sind geklärt (siehe oben). Noch zu prüfen bei der Umsetzung:

1. Liefert `res.helm` bei allen Booten plausible Werte für die Grenzen oben? Vor Stufe 1 je Boot bei 12/18/24 kn
   am Wind mit optimalem Trimm nachrechnen und die Tabelle ggf. anpassen.
2. Gewichtet der Optimierer mit `maxHelm` anders als heute (feste 4°)? Experimente vorher/nachher vergleichen
   (`npm test`), damit sich deren Aussagen nicht unbemerkt ändern.
