// Neuerungen der Segelschule: Vorlage für „Was ist neu?“ auf der Startseite (gebaut von scripts/seo.ts, ADR 0039).
// Nur Größeres: neue Häfen, Boote, Funktionen und Lektionen, deutlich überarbeitete Optik. Keine Fehlerbehebungen, keine
// Feinarbeit an schon Genanntem. Neueste zuerst; Zusammengehöriges in einen Eintrag, statt je Commit einen zu schreiben.
// Bilder: Szene in scripts/screenshots.ts anlegen, dann `npm run screenshots -- neues/<name>`.

export interface Neuerung {
  /** Tag, an dem es auf main kam (JJJJ-MM-TT) */
  datum: string;
  app: 'Hafenkino' | 'Segelplan' | 'Kartentisch' | 'Hafenkino und Segelplan' | 'Alle Apps';
  titel: string;
  /** ein bis zwei Sätze: Was kann man jetzt tun oder sehen? */
  text: string;
  /** Bild aus segelschule/bilder/neues/ (ohne .webp), nur für die sehenswertesten Neuerungen */
  bild?: { name: string; alt: string };
  link?: { href: string; text: string };
  /** Die drei neuesten so gekennzeichneten stehen offen auf der Startseite; braucht ein Bild. Nur, was zum Losfahren einlädt: Revier, Hafen, Boot, Aufgabe,
   *  große neue Funktion; höchstens zwei zum selben Thema */
  vorn?: true;
}

export const NEUES: Neuerung[] = [
  {
    datum: '2027-01-02', app: 'Hafenkino', titel: 'Mit dem Schärenkreuzer in die Schären', vorn: true,
    text: 'Neues Revier Bohuslän: Käringön, Gullholmen und der Naturhafen Roparen zwischen Granitfelsen. Dort macht man mit dem Bug am Fels fest, mit Heckanker und Schärenhaken. Neu dabei ist die Swede 55, ein 16 m langer Schärenkreuzer von Knud Reimers.',
    bild: { name: 'bohuslaen', alt: 'Ein schlanker weißer Schärenkreuzer liegt mit dem Bug am Granitfels, ein Crewmitglied steht mit der Vorleine auf dem Fels, dahinter Büsche und Schären im Abendlicht' },
    link: { href: '/hafenkino/?boot=swede55&hafen=roparen', text: 'Mit der Swede 55 nach Roparen' },
  },
  {
    datum: '2027-01-02', app: 'Hafenkino', titel: 'Enno zeigt, wohin du tippen musst',
    text: 'In den Übungen leuchtet die Leine oder der Knopf, den du als Nächstes brauchst. Geht etwas schief, machst du ab dem letzten Schritt weiter, statt von vorn zu beginnen. Auf der Startseite wählst du dein Boot jetzt direkt in der Reihe „Dein Boot“.',
  },
  {
    datum: '2027-01-01', app: 'Hafenkino', titel: 'Kielwasser und Bugwelle',
    text: 'Fahrende Boote ziehen jetzt eine Spur aus Schaum hinter sich her, am Bug laufen Wellen schräg auseinander. Je schneller das Boot, desto deutlicher.',
    bild: { name: 'kielwasser', alt: 'Eine Ketsch unter Maschine zieht in einer leichten Kurve eine Schaumspur, vom Bug laufen zwei Wellen schräg nach achtern' },
  },
  {
    datum: '2027-01-01', app: 'Hafenkino und Segelplan', titel: 'Elf Boote nach Fotos neu gebaut', vorn: true,
    text: 'Vom Folkeboot bis zum Motorkreuzer sehen elf Boote jetzt ihren Vorbildern ähnlich: Steven und Heck, Kajüte, Fenster, Plicht und Farben sind nach Fotos und Rissen gebaut. Neu dabei sind eine Vindö 40, eine Hanse 342 und eine X-35. Der Schoner fährt jetzt Gaffelsegel und darüber ein Toppsegel, das vor dem ersten Reff herunterkommt.',
    bild: { name: 'boote', alt: 'Ein weißer Schoner mit Mahagonistreifen und zwei Holzmasten unter Gaffelsegeln vor einem bewaldeten Ufer' },
    link: { href: '/hafenkino/?boot=schoner&hafen=dyvig&zeit=tag', text: 'Mit dem Schoner in die Dyvig' },
  },
  {
    datum: '2027-01-01', app: 'Hafenkino', titel: '46 Häfen nach Fotos überarbeitet', vorn: true,
    text: 'Von Sønderborg bis Dubrovnik sehen 46 Häfen jetzt mehr aus wie in echt: Hausfarben nach Tageslichtfotos an der Adria, Klinker und Fachwerk in Stade, Hanseatic Trade Center in Hamburg, die Braune Flotte in Zierikzee, Stavoren und Lemmer, Werfthalle in Marstal, Kutter auf Omø und vieles mehr. Dazu erreichen Stege in Hamburg, Middelburg und anderswo jetzt das Land.',
    bild: { name: 'fotos', alt: 'Die Stadtmauer von Dubrovnik vom Wasser aus, dahinter helle Häuser unter orangen Ziegeln' },
    link: { href: '/hafenkino/?hafen=dubrovnik&zeit=tag&stelle=-70%2C-420%2C20%2C3', text: 'Vor Dubrovnik' },
  },
  {
    datum: '2026-12-31', app: 'Hafenkino', titel: 'Neue Startseite im Hafenkino', vorn: true,
    text: 'Die Startseite zeigt auf einen Blick, was du tun kannst: mit Segellehrer Enno ein Manöver lernen, es danach in einem echten Hafen üben oder einen Törn fahren. Darüber stehen die Neuigkeiten und der Weg zu den anderen Apps. Aus dem Spiel führt dich das Logo oben links zurück.',
    bild: { name: 'startseite', alt: 'Ein Telefon mit der neuen Startseite des Hafenkinos vor dem Leuchtturm von Schleimünde: Ortssuche und die ersten Übungen mit Segellehrer Enno' },
    link: { href: '/hafenkino/', text: 'Zur Startseite' },
  },
  {
    datum: '2026-12-31', app: 'Hafenkino', titel: 'Ein Hafen, mehrere Kais',
    text: 'In Flensburg, Svendborg, Faaborg, Medemblik und Middelfart übst du jetzt an mehreren Kais: Unter „Üben“ stehen sie nebeneinander, in Flensburg etwa die Schiffbrücke vor der Altstadt und das Bohlwerk hinter den alten Seglern. In Lemmer und Bremerhaven wählst du den Liegeplatz auf der Kachel, auf der Karte oder unten in der Leiste.',
    link: { href: '/hafenkino/?hafen=flensburg', text: 'Nach Flensburg' },
  },
  {
    datum: '2026-12-31', app: 'Hafenkino', titel: 'Natürlicheres Wasser',
    text: 'Das Wasser sieht jetzt natürlicher aus: Statt eines gleichmäßigen Karomusters kräuseln sich kurze Wellen in mehreren Lagen, Böen ziehen als dunklere Flecken übers Wasser, und Schaum zeigt sich nur noch bei frischem Wind auf den Wellenkämmen. Zu sehen in den Darstellungen „Normal“ und „Hoch“.',
    bild: { name: 'wasser', alt: 'Die Auguste unter Segeln in der Geltinger Bucht, im Vordergrund gekräuseltes Wasser mit Sonnenglitzern' },
    link: { href: '/hafenkino/?boot=auguste&hafen=gelting', text: 'In die Geltinger Bucht' },
  },
  {
    datum: '2026-12-30', app: 'Hafenkino', titel: 'Hinnerk und Fiete auf der Bank',
    text: 'Am Liegeplatz sitzen jetzt Hinnerk und Fiete auf der Bank und kommentieren dein Anlegen: wenn du zu schnell reinkommst, ewig brauchst, unschlüssig Kreise drehst oder die Leine baden geht. Legst du sauber oder gar unter Segeln an, gibt es trockene Anerkennung. Und nach einem Rums denkt dein Skipper laut ans Winterlager.',
    bild: { name: 'zuschauer', alt: 'Zwei alte Herren mit Bart, Mütze und Gehstock auf einer Bank am Hafen, darüber ihre Sprechblasen' },
    link: { href: '/hafenkino/?hafen=bagenkop', text: 'Nach Bagenkop' },
  },
  {
    datum: '2026-12-30', app: 'Hafenkino', titel: 'Die Schleuse liegt jetzt in Fördeby',
    text: 'Die Übungsschleuse liegt am Ostrand von Fördeby: unten der Übungshafen, oben ein Kanal zum Binnensee, beide Wasserstände siehst du zugleich. Beim Schleusen strömt es jetzt kräftig, bei viel Hub schießt das Wasser aus dem Obertor. Unter „Schleusen“ übst du auf- und abwärts, mit viel oder wenig Strom von vorn oder achtern. Du startest unter Maschine, und die Lichter zeigen wie in echt Rot über Grün erst kurz vor dem Öffnen.',
    bild: { name: 'schleuse-foerdeby', alt: 'Die Auguste vor der Schleuse am Ostrand von Fördeby, dahinter der Kanal zum Binnensee' },
    link: { href: '/hafenkino/?boot=auguste&hafen=schleuse', text: 'Zur Schleuse in Fördeby' },
  },
  {
    datum: '2026-12-30', app: 'Hafenkino', titel: 'Üben mit Segellehrer Enno', vorn: true,
    text: 'Such dir ein Manöver aus und fahr es gleich in deinem Hafen, oder lern es Schritt für Schritt mit Enno. Er sagt dir in kurzen Sprechblasen, was zu tun ist, macht es auf Wunsch vor und schickt dich danach zum Ausprobieren in deinen Hafen. Geübt wird in Fördeby, einem erfundenen Ort mit eigener Segelschule: Für jedes geschaffte Manöver wird am Mast ein Wimpel bunt. Mensch über Bord übst du jetzt draußen vor fast jedem Hafen, Anker auf in jeder Bucht.',
    bild: { name: 'enno', alt: 'Sprechblase des Segellehrers Enno über einem Boot am Kai' },
    link: { href: '/hafenkino/?hafen=uebung&zeit=tag', text: 'Nach Fördeby' },
  },
  {
    datum: '2026-12-29', app: 'Hafenkino', titel: 'Kongebro, Palmižana und eine Insel in der Weser',
    text: 'In Kongebro steuerst du neben der alten Lillebæltbrücke durch eine elf Meter schmale Einfahrt. In Palmižana legst du zwischen Pinien mit dem Heck an die Schwimmstege, gut geschützt vor den Winden aus Süden. Vor Harriersand ankerst du in der Weser am Strand, während die Frachter vorbeiziehen.',
    bild: { name: 'kongebro', alt: 'Segelboot vor der alten Lillebæltbrücke bei Kongebro' },
    link: { href: '/hafenkino/?hafen=kongebro&zeit=tag', text: 'Nach Kongebro' },
  },
  {
    datum: '2026-12-29', app: 'Hafenkino', titel: 'Segeln unter Containerbrücken', vorn: true,
    text: 'Vor der Stromkaje in Bremerhaven segelst du auf der Weser direkt an den großen Containerschiffen vorbei. In ihrem Windschatten wird es still, dazu kommen der Strom und der Verkehr im Fahrwasser.',
    bild: { name: 'stromkaje', alt: 'Segelboot vor Containerschiff und roten Containerbrücken an der Stromkaje in Bremerhaven' },
    link: { href: '/hafenkino/?hafen=stromkaje&zeit=tag', text: 'An die Stromkaje' },
  },
  {
    datum: '2026-12-29', app: 'Hafenkino', titel: 'Neu an der Förde: Schleimünde, Maasholm und Gråsten',
    text: 'Am grün-weißen Leuchtturm vorbei geht es von der Ostsee in die Schlei. Mach im kleinen Hafen der Lotseninsel fest oder im Fischerdorf Maasholm. Dort gibt es Currywurst, sobald die Leinen fest sind. Hinter der Egernsunder Brücke kommt Gråsten dazu, die Heimat des Gravensteiner Apfels.',
    bild: { name: 'schleimuende', alt: 'Segelboot vor dem grün-weißen Leuchtturm Schleimünde auf der Nordmole' },
    link: { href: '/hafenkino/?hafen=schleimuende&zeit=tag', text: 'Nach Schleimünde' },
  },
  {
    datum: '2026-12-29', app: 'Hafenkino', titel: 'Museumsschiffe an Elbe und Weser',
    text: 'In Cuxhaven liegt das Feuerschiff Elbe 1 an der Alten Liebe, in Stade der Frachter Greundiek und in Bremerhaven das U-Boot Wilhelm Bauer, daneben der alte Haffkahn Emma. In Stade und Flensburg stehen die alten Hafenkräne am Wasser.',
    bild: { name: 'elbe1', alt: 'Das rote Feuerschiff Elbe 1 in Cuxhaven, davor eine Segelyacht' },
    link: { href: '/hafenkino/?hafen=cuxhaven&zeit=tag', text: 'Nach Cuxhaven' },
  },
  {
    datum: '2026-12-29', app: 'Hafenkino', titel: 'Drei neue Schleusen: Hooksiel, Vlissingen und Enkhuizen',
    text: 'In Hooksiel geht es von der Jade durch die Schleuse ins Hooksmeer, vorbei an der Klappbrücke bis an die Stege der Werft. In Vlissingen führt die kleine Kammer von der Westerschelde in den Kanal durch Walcheren und zum Yachthafen Schelde. In Enkhuizen geht es durch das Naviduct vom Markermeer ins IJsselmeer.',
    bild: { name: 'hooksiel', alt: 'Auguste im Vorhafen von Hooksiel, voraus die Schleuse mit Klappbrücke und Schleusenhaus' },
    link: { href: '/hafenkino/?hafen=hooksiel-aussen&zeit=tag', text: 'Nach Hooksiel' },
  },
  {
    datum: '2026-12-29', app: 'Segelplan', titel: 'Was stimmt nicht?',
    text: 'Vier neue Aufgaben zur Fehlersuche: Das Boot läuft schlecht, und die Regler sind verdeckt. Finde an Segeln, Fäden, Krängung und Ruder die Ursache, dann behebst du den Fehler selbst und holst dir bis zu drei Sterne.',
    bild: { name: 'diagnose', alt: 'Boot im Segelplan mit wenig Fahrt, die Regler sind verdeckt, daneben der Knopf „Ursache wählen“' },
    link: { href: '/segelplan/', text: 'Zum Segelplan' },
  },
  {
    datum: '2026-12-29', app: 'Kartentisch', titel: 'Trainer: Flaggen, Lichter, Signalkörper und Schall',
    text: 'Der Trainer fragt jetzt auch, was eine Flagge bedeutet, welches Fahrzeug nachts diese Lichter führt, wer am Tag diese Signalkörper zeigt und was du im Nebel hörst. Die Töne spielst du so oft ab, wie du magst, oder du siehst sie dir als Bildfolge an. Nach jeder Antwort steht dabei, nach welcher Regel sie gilt. Das alles geht gut auf dem Handy.',
    bild: { name: 'trainer', alt: 'Trainer mit der Frage, welches Fahrzeug diese Lichter führt' },
    link: { href: '/kartentisch/', text: 'Zum Kartentisch' },
  },
  {
    datum: '2026-12-29', app: 'Hafenkino', titel: 'Reffen, wenn es aufbrist', vorn: true,
    text: 'Bei viel Wind verkleinerst du jetzt Groß und Vorsegel in zwei Stufen und startest gleich gerefft, wenn es stark weht. Setzen, Bergen und Reffen brauchen ein paar Sekunden, die Rollfock geht auch ohne Crew. Wer nicht warten mag, stellt im Menü ☰ auf „sofort“. Dort liegen jetzt auch Ton, Bildqualität und Schiffsverkehr.',
    bild: { name: 'reffen', alt: 'Zweimaster mit gerefftem Groß und kleiner Fock legt sich bei viel Wind auf die Seite' },
    link: { href: '/hafenkino/?boot=auguste&stelle=0%2C-600%2C45%2C5&wind=24%2C100&segel=1', text: 'Bei 24 Knoten reffen' },
  },
  {
    datum: '2026-12-29', app: 'Hafenkino', titel: 'Hot Dogs bei Annies Kiosk', vorn: true,
    text: 'Vor den Ochseninseln in der Flensburger Förde darfst du jetzt an Annies Kiosk festmachen. Was dann passiert, riecht deine Crew zuerst. Und auch in anderen Häfen lohnt es sich, die Augen offen zu halten.',
    bild: { name: 'annies-kiosk', alt: 'Anna und Ben sitzen mit Hot Dog und Bier im Cockpit, hinter ihnen Steg und Strand vor Annies gelbem Kiosk' },
    link: { href: '/hafenkino/?hafen=ochseninseln&zeit=tag&stelle=-410%2C110%2C0%2C1.5&wind=4%2C240', text: 'Zu Annies Kiosk' },
  },
  {
    datum: '2026-12-29', app: 'Hafenkino', titel: 'Die Alexandra unter Dampf', vorn: true,
    text: 'In Flensburg fährt der Salondampfer Alexandra von 1908 vorbei, mit langer Rauchfahne. Bleib in Luv, sonst hörst du, was der Skipper von Ruß auf dem Teakdeck hält. Und am Ostufer liegt jemand, den er kennt.',
    bild: { name: 'alexandra', alt: 'Schwarz-weißer Dampfer mit gelbem Schornstein zieht eine dunkle Rauchfahne durch den Flensburger Hafen' },
    link: { href: '/hafenkino/?hafen=flensburg', text: 'Nach Flensburg' },
  },
  {
    datum: '2026-12-29', app: 'Hafenkino', titel: 'Schiffe kommen vorbei',
    text: 'Beim freien Fahren bist du nicht mehr allein: Auf der Elbe ziehen Containerschiffe vorbei, auf der Weser pendelt die Fähre, im Svendborgsund kommen Fähren und Kutter, auf dem IJsselmeer Plattbodenschiffe. Ihr Schwell erreicht auch dich. Liegst du im Weg, hupen sie.',
    link: { href: '/hafenkino/?hafen=vegesack', text: 'Nach Vegesack' },
  },
  {
    datum: '2026-12-29', app: 'Hafenkino', titel: 'Schwimmstege mit schmalen Auslegern',
    text: 'In Bockholmwik liegen die Boote jetzt zwischen schmalen Auslegern statt zwischen Pfählen, und die Einfahrt ist frei. Auf den Ausleger steigt niemand: Die Crew nimmt den Bügel an der Spitze vom Boot aus. Üben kannst du das in einer eigenen Lektion.',
    link: { href: '/hafenkino/?hafen=bockholmwik', text: 'Nach Bockholmwik' },
  },
  {
    datum: '2026-12-29', app: 'Hafenkino', titel: 'Die Crew redet mit',
    text: 'Geht etwas nicht, sagen Anna, Ben und Carla dir jetzt in einer Sprechblase, warum: zu viel Zug auf der Leine, zu viel Fahrt, zu weit weg vom Kai. Und die Leine als Bucht geht nun an beiden Seiten, auch vom Bug.',
    link: { href: '/hafenkino/?aufgabe=ablegen', text: 'Ablegen vom Kai' },
  },
  {
    datum: '2026-12-28', app: 'Hafenkino', titel: 'Häfen bei Nacht',
    text: 'Nachts leuchten Laternen, Uferwege und Lokale jetzt dort, wo sie auch in der Karte stehen. Marinas haben Lichter am Steg, Fähren und Frachter helle Fenster, und in den stillen Ankerbuchten bleibt es dunkel. Findest du die Feuer der Einfahrt?',
    link: { href: '/hafenkino/?hafen=dubrovnik&zeit=nacht', text: 'Nachts nach Dubrovnik' },
  },
  {
    datum: '2026-12-28', app: 'Hafenkino', titel: 'Durch die Schleuse in Stavoren',
    text: 'Vom IJsselmeer geht es jetzt durch die Johan Frisosluis in den Kanal nach Friesland und wieder zurück. Über der Kammer liegt eine Klappbrücke: Grün wird es erst, wenn sie ganz offen ist.',
    link: { href: '/hafenkino/?hafen=stavoren&zeit=tag', text: 'Nach Stavoren' },
  },
  {
    datum: '2026-12-28', app: 'Alle Apps', titel: 'Seekarten zum Heranholen',
    text: 'Den Hafenplan (Taste 4) kannst du jetzt vergrößern und verschieben: Untiefen, Tonnen und deine Lage in der Rinne sind viel besser zu erkennen. Auch am Kartentisch gibt es Knöpfe zum Vergrößern, etwa für die Einfahrt von Marstal.',
    link: { href: '/hafenkino/?hafen=dyvig&zeit=tag', text: 'In die Dyvig' },
  },
  {
    datum: '2026-12-28', app: 'Hafenkino', titel: 'Feuerschiffe, Schlepper und Containerriesen',
    text: 'In Bremerhaven liegen Eisbrecher, Bergungsschlepper und Feuerschiff am Kai, am Horizont stehen die Containerbrücken der Stromkaje mit ihren Riesen. Hamburg hat sein Feuerschiff und die Speicherstadt bekommen, Enkhuizen und Hoorn ihre Plattbodenschiffe, Flensburg die alten Segler am Bohlwerk.',
    bild: { name: 'museumsschiffe', alt: 'Die Auguste im Neuen Hafen von Bremerhaven neben dem Eisbrecher Wal' },
    link: { href: '/hafenkino/?hafen=bremerhaven&zeit=tag', text: 'Nach Bremerhaven' },
  },
  {
    datum: '2026-12-28', app: 'Hafenkino', titel: 'So klingt dein Motor',
    text: 'Jedes Boot hat jetzt seinen eigenen Motor: Der alte Einzylinder im Folkeboot tuckert, der Diesel im Schoner grollt, am Auspuff blubbert das Kühlwasser. Rutschst du an der Mauer entlang, hörst du das auch. Den Ton schaltest du mit der Taste T an und aus.',
  },
  {
    datum: '2026-12-28', app: 'Hafenkino', titel: 'Backstein, Fachwerk, steile Dächer',
    text: 'Von Flensburg bis Borkum stehen jetzt norddeutsche Häuser: roter Klinker, heller Putz, weiße Sprossenfenster, in Stade auch Fachwerk. In Marstal, Vordingborg, Sønderborg und vielen anderen Orten sind aus flachen Kästen Häuser mit richtigen Dächern geworden.',
    bild: { name: 'stade', alt: 'Folkeboot in Stade, dahinter Fachwerkhäuser und Backstein mit roten Dächern' },
    link: { href: '/hafenkino/?hafen=stade&zeit=tag', text: 'Nach Stade' },
  },
  {
    datum: '2026-12-28', app: 'Hafenkino', titel: 'Schafe auf dem Deich, Dannebrog im Garten',
    text: 'An der Nordsee weiden Schafe auf Deichen und Salzwiesen, daneben blühen Kartoffelrosen. In Dänemark weht der Dannebrog in vielen Gärten, an der Adria wachsen Oleander und Agaven. Windräder drehen sich nach dem Wind und stehen bei Flaute.',
    bild: { name: 'schafe', alt: 'Schafe auf der Wiese an der Hafeneinfahrt von Vlieland, das Boot läuft gerade ein' },
    link: { href: '/hafenkino/?hafen=vlieland&zeit=tag', text: 'Nach Vlieland' },
  },
  {
    datum: '2026-12-28', app: 'Hafenkino', titel: 'Nach der Aufgabe einfach weitersegeln',
    text: 'Ist eine Aufgabe geschafft oder beendet, fährst du an Ort und Stelle frei weiter. Beendest du eine Übung, bist du wieder in deinem Hafen, dort, wo du vorher warst. Und beim Anlegebier hat der Skipper jetzt einen Trinkspruch parat, Rasmus und Neptun bekommen ihren Schluck.',
    bild: { name: 'anlegebier', alt: 'Crew mit Anlegebier im Cockpit am Kai von Bagenkop, der Skipper bringt einen Trinkspruch aus' },
  },
  {
    datum: '2026-12-28', app: 'Hafenkino', titel: 'Flanieren an der Riva',
    text: 'In Pula, Rovinj, Mali Lošinj, Split, Trogir und Hvar säumen jetzt helle Promenaden mit Laternen, Bänken und Cafés das Ufer. In Hamburg, Bremerhaven, Stade, Vegesack und vielen anderen Stadthäfen reicht das Pflaster bis an die Kaikante, wo vorher Wiese war.',
    bild: { name: 'riva', alt: 'Palmen, Kirchturm und Kastell an der Riva von Trogir, davor die Avenir' },
    link: { href: '/hafenkino/?hafen=trogir', text: 'An die Riva von Trogir' },
  },
  {
    datum: '2026-12-28', app: 'Hafenkino', titel: 'Neuer Startbildschirm',
    text: 'Das Hafenkino beginnt jetzt mit Bildern: Reviere als kleine Seekarten, Fotos aller Häfen, Törnvorschläge zum Neumischen und eine Bootswahl mit Vergleich. „Weiter in …“ bringt dich mit Boot und Wind vom letzten Mal zurück aufs Wasser, und die Suche findet jeden Hafen auch ohne Sonderzeichen.',
    bild: { name: 'startbild', alt: 'Startbildschirm mit Törnvorschlägen und Revieren als kleinen Seekarten' },
    link: { href: '/hafenkino/', text: 'Zum Startbildschirm' },
  },
  {
    datum: '2026-12-28', app: 'Hafenkino', titel: 'Abendlicht',
    text: 'Frei gefahren wird jetzt im Abendlicht: tiefe Sonne, Abendrot, lange Schatten und eine Glitzerbahn auf dem Wasser. Tag und Nacht stellst du unter „Tageszeit“ ein. Mit „Stelle merken“ teilst du das Licht gleich mit. Am Tag steht die Sonne nun dort, wo sie hingehört, im Südwesten.',
    bild: { name: 'abend', alt: 'Ein Schoner im Abendlicht vor der Stadtmauer von Dubrovnik' },
    link: { href: '/hafenkino/?boot=schoner&hafen=dubrovnik&stelle=-70,-420,110,6&wind=16,45&segel=1', text: 'Abend vor Dubrovnik' },
  },
  {
    datum: '2026-12-28', app: 'Hafenkino', titel: 'Weitblick, echte Berge und echte Feuer',
    text: 'In der Dänischen Südsee, im Smålandsfahrwasser, um Middelfart und Sønderborg, an Elbe und Weser, an der deutschen Nordseeküste, in den Niederlanden und an der Adria siehst du jetzt Nachbarinseln und Ufer bis in sieben Kilometer Entfernung. Über Dubrovnik und Komiža stehen die Berge in voller Höhe. Nachts leuchten ringsum die echten Richtfeuer und Leuchttonnen, soweit sie in der Karte stehen.',
    bild: { name: 'weitblick', alt: 'Die Avenir unter Segeln vor Komiža, darüber die Berge der Insel Vis' },
    link: { href: '/hafenkino/?hafen=aeroeskoebing', text: 'Nach Ærøskøbing' },
  },
  {
    datum: '2026-12-28', app: 'Hafenkino', titel: 'Alte Segler in Svendborg und Marstal',
    text: 'In Svendborg liegen Holzschiffe an der Seglerbrücke und vor der Werftinsel, daneben die Fähre nach Ærø und das Ausflugsschiff Helge. Auf der Werftinsel stehen jetzt die Schwimmdocks und die lange Werfthalle, gegenüber ragen die Silos am Nordkai auf, und am langen Steg vor der Altstadt machst du wie in Wirklichkeit längsseits fest. In Marstal hat der Schoner Bonavista am Stadtkai festgemacht.',
    bild: { name: 'svendborg', alt: 'Die Auguste vor den alten Holzschiffen an der Seglerbrücke in Svendborg' },
    link: { href: '/hafenkino/?hafen=svendborg-stadt', text: 'Nach Svendborg' },
  },
  {
    datum: '2026-12-28', app: 'Hafenkino', titel: 'Neues Revier: Elbe und Weser',
    text: 'Mit dem Strom nach Hamburg: In den City-Sporthafen geht es zwischen Cap San Diego und Elbphilharmonie, und die Tide setzt quer zur Einfahrt. Dazu kommen Wedel, Stade, Glückstadt mit seinem Binnenhafen, Vegesack und Fedderwardersiel. In Bremerhaven führt eine Schleuse in den Neuen Hafen zum Schulschiff Deutschland.',
    bild: { name: 'hamburg', alt: 'Die Auguste auf der Norderelbe vor der Elbphilharmonie' },
    vorn: true,
    link: { href: '/hafenkino/?hafen=hamburg', text: 'Nach Hamburg' },
  },
  {
    datum: '2026-12-28', app: 'Hafenkino', titel: 'Neues Revier: Flensburger Förde',
    text: 'Von der Flensburger Hafenspitze und dem Museumshafen bis Gelting: Dazu kommen Glücksburg, Bockholmwik, Langballigau und Wackerballig, auf der dänischen Seite die Ochseninseln, Egernsund mit seiner Klappbrücke, Marina Minde und Høruphav. Am Ufer blüht der Raps, dahinter drehen sich Windräder. Überall siehst du bis ans andere Ufer, und nachts leuchten die echten Feuer von Kielseng über Holnis bis Kegnæs. In Langballigau sitzen die Gäste vor den Fischbuden an der Kaje.',
    bild: { name: 'flensburg', alt: 'Die Auguste vor der Flensburger Altstadt mit dem Dampfer Alexandra und dem Turm von St. Marien' },
    vorn: true,
    link: { href: '/hafenkino/?hafen=flensburg', text: 'Nach Flensburg' },
  },
  {
    datum: '2026-12-28', app: 'Hafenkino', titel: 'Middelfart am Kleinen Belt',
    text: 'Drei neue Häfen: der alte Hafen mit Holzbooten und Kirchturm, Nyhavn rund um das Kulturhaus und die große Marina am Fænøsund. Über dem Belt stehen die alte und die neue Brücke.',
    bild: { name: 'middelfart', alt: 'Die Auguste läuft in den alten Hafen von Middelfart ein' },
    link: { href: '/hafenkino/?hafen=middelfart', text: 'Nach Middelfart' },
  },
  {
    datum: '2026-12-28', app: 'Hafenkino', titel: 'Amtliche Tiefen in allen dänischen Häfen',
    text: 'Auch Sønderborg, Dyvig, Korshavn und die Häfen im Smålandsfahrwasser zeigen draußen jetzt die Tiefen nach dem amtlichen dänischen Modell. In der Dyvig und vor Korshavn liegen die Ankerlieger deshalb an neuen Stellen.',
    bild: { name: 'tiefen', alt: 'Hafenplan der Dyvig mit Tiefenlinien und Tonnen' },
    link: { href: '/hafenkino/?hafen=dyvig', text: 'In die Dyvig' },
  },
  {
    datum: '2026-12-27', app: 'Hafenkino', titel: 'Neues Revier: Dubrovnik, Mljet und Lastovo',
    text: 'Anker unter den Mauern von Dubrovnik oder leg in Gruž, Komolac und Cavtat an. Dazu kommen Šipan, Lopud, Polače, Pomena und Okuklje auf Mljet sowie Skrivena Luka und Zaklopatica auf Lastovo.',
    bild: { name: 'dubrovnik', alt: 'Die Slup Avenir segelt vor dem alten Hafen von Dubrovnik mit Stadtmauer und Festung' },
    vorn: true,
    link: { href: '/hafenkino/?hafen=dubrovnik', text: 'Nach Dubrovnik' },
  },
  {
    datum: '2026-12-27', app: 'Hafenkino', titel: 'Weinberge, Olivenhaine und Lavendel',
    text: 'In Dalmatien stehen Reben in Reihen und silbrige Ölbäume an den Hängen, auf Hvar blüht der Lavendel. In Zeeland und Ostfriesland liegen jetzt Felder hinter dem Deich. Welche Felder Lavendel tragen, ist erfunden.',
    bild: { name: 'wein', alt: 'Olivenhain mit silbrigen Bäumen bei Stari Grad' },
    link: { href: '/hafenkino/?hafen=vis', text: 'Nach Vis' },
  },
  {
    datum: '2026-12-27', app: 'Hafenkino', titel: 'Steuerrad wie an Bord drehen',
    text: 'Fass das Rad am Kranz an und dreh es im Kreis bis zum Anschlag, am Tablet, am Smartphone oder mit der Maus. Seitlich ziehen geht weiterhin.',
    bild: { name: 'steuerrad', alt: 'Steuerrad und Gashebel im Hafenkino, daneben das Boot von achtern' },
  },
  {
    datum: '2026-12-27', app: 'Hafenkino', titel: 'Raps und Korn in Dänemark',
    text: 'Hinter dem Ufer blüht jetzt der Raps, daneben stehen Weizen und Gerste. Besonders schön auf Lyø, Femø und in Korshavn. Was auf welchem Feld wächst, ist erfunden.',
    bild: { name: 'raps', alt: 'Blühendes Rapsfeld mit Fahrspuren auf Lyø' },
    link: { href: '/hafenkino/?hafen=lyoe', text: 'Nach Lyø' },
  },
  {
    datum: '2026-12-27', app: 'Hafenkino', titel: 'Stelle merken und als Link teilen',
    text: 'Mit 📍 merkst du dir, wo das Boot gerade ist, und schickst die Stelle als Link weiter. Wer ihn öffnet, startet dort: gleicher Hafen, gleiches Boot, gleicher Kurs, gleicher Wind.',
    bild: { name: 'stelle', alt: 'Fenster „Stelle merken“ mit Name und Link' },
  },
  {
    datum: '2026-12-27', app: 'Hafenkino', titel: 'Muring am Stadtkai',
    text: 'In Hvar, Korčula und fünf weiteren Orten liegen die Boote jetzt mit dem Heck zur Mauer, den Bug hält die Muringleine. Der freie Platz ist hinten in der Gasse, zum Wenden ist es eng. Die Leitleine wird vom Kai übernommen und an Deck nach vorn geholt: So lange bleibt die Schraube aus.',
    bild: { name: 'muring', alt: 'Die Slup Avenir fährt im alten Hafen von Korčula rückwärts auf einen Muringplatz zu' },
    vorn: true,
    link: { href: '/hafenkino/?hafen=korcula', text: 'Nach Korčula' },
  },
  {
    datum: '2026-12-27', app: 'Hafenkino', titel: 'Vierzehn Orte auf den Inseln vor Split',
    text: 'Acht Häfen von Vis und Komiža über Milna, Bol und Stari Grad bis Korčula, dazu sechs Ankerbuchten: Stiniva zwischen hohen Felswänden, die Blaue Lagune bei Krknjaši, Šešula, Stončica, Vinogradišće und Lučice.',
    bild: { name: 'inseln', alt: 'Folkeboot unter Segeln vor der Altstadt von Korčula' },
    link: { href: '/hafenkino/?hafen=korcula', text: 'Nach Korčula' },
  },
  {
    datum: '2026-12-27', app: 'Hafenkino', titel: 'Neues Revier in Dalmatien: Split, Trogir und Hvar',
    text: 'In Split liegst du vor dem Palast des Diokletian, in Trogir an der Riva unter Palmen, in Hvar unterhalb der Festung, dahinter stehen die Berge in ihrer wirklichen Form. Das Wasser zeigt jetzt den Grund: heller Kalk, tiefes Blau und dunkle Seegrasfelder, auch in Dänemark.',
    bild: { name: 'trogir', alt: 'Die Slup Avenir vor der Riva von Trogir mit Palmen und Steinhäusern' },
    link: { href: '/hafenkino/?boot=avenir&hafen=trogir', text: 'Nach Trogir' },
    vorn: true,
  },
  {
    datum: '2026-12-27', app: 'Hafenkino', titel: 'Wälder, wo wirklich welche stehen',
    text: 'In allen Häfen wachsen die Bäume jetzt nach Satellitenkarte. An der Adria sind es Pinien, Zypressen und Macchia über hellem, schräg geschichtetem Fels. In vielen Häfen kommen Wege, Hecken und Gräben dazu.',
    bild: { name: 'waelder', alt: 'Die Auguste unter Segeln vor dem Wald an der Dyvig' },
  },
  {
    datum: '2026-12-27', app: 'Hafenkino', titel: 'Neues Boot: die Avenir von 1964',
    text: 'Eine klassische Slup nach einem Riss von Van de Stadt, Rumpf aus Aluminium, Deck und Reling aus Holz, 9,16 m lang. Mit kurzem Kiel und freiem Ruder läuft sie auch rückwärts dahin, wo du willst.',
    bild: { name: 'avenir', alt: 'Die Slup Avenir in der Einfahrt von Birkholm, mit blauer Sprayhood, Pinne und hoher Fußreling aus Holz' },
    link: { href: '/hafenkino/?boot=avenir&hafen=birkholm', text: 'Mit der Avenir fahren' },
    vorn: true,
  },
  {
    datum: '2026-12-27', app: 'Hafenkino', titel: 'Die Auguste, wie sie wirklich aussieht',
    text: 'Die Vindö 50 Ketsch ist nach Fotos der Auguste neu gebaut: mit Achterkajüte, runder Mahagonifront, Teakdach, Sprayhood und ihrem Namen am weißen Spiegel.',
    bild: { name: 'auguste', alt: 'Die Ketsch Auguste von Orust von achtern, mit Achterkajüte aus Mahagoni und deutscher Flagge' },
    link: { href: '/hafenkino/?boot=auguste&hafen=dyvig', text: 'An Bord gehen' },
  },
  {
    datum: '2026-12-27', app: 'Hafenkino', titel: 'Bäume mit Laub, Boote schon von weitem schön',
    text: 'Bäume und Sträucher haben jetzt Blätter und Äste statt eckiger Kronen. Die Nachbarboote zeigen Reling, Aufbau und Beschläge jetzt schon auf große Entfernung. Das kurze Haken beim Näherkommen, besonders in vollen Häfen, soll damit verschwinden.',
    bild: { name: 'laub', alt: 'Bootshafen von Thurø Bund mit vielen Masten vor grünen Bäumen' },
  },
  {
    datum: '2026-12-27', app: 'Hafenkino', titel: 'Faaborg mit Altstadt, Fähren und alten Holzschiffen',
    text: 'Hinter dem Kai stehen jetzt die bunten Häuserzeilen mit Fachwerk, roten Dächern und Schornsteinen. Auf der Hafenzunge liegen dunkle Holzschuppen und drei alte Segler, daneben die Inselfähren.',
    bild: { name: 'faaborg', alt: 'Ein Segelboot läuft in den Hafen von Faaborg ein, am Kai liegen alte Holzsegler' },
    link: { href: '/hafenkino/?boot=auguste&hafen=faaborg-stadt', text: 'Nach Faaborg' },
  },
  {
    datum: '2026-12-27', app: 'Hafenkino', titel: 'Ærøskøbing mit seinen bunten Badehäuschen',
    text: 'Auf der Landzunge am Vesterstrand stehen jetzt die kleinen Badehäuschen in Rot, Gelb und Blau. In der Stadt und ringsum kommen Wege, Hecken, Bäume und richtige Dächer dazu.',
    bild: { name: 'aeroeskoebing', alt: 'Bunte Badehäuschen auf der Landzunge von Ærøskøbing, davor ein Segelboot' },
    link: { href: '/hafenkino/?boot=auguste&hafen=aeroeskoebing', text: 'Nach Ærøskøbing' },
  },
  {
    datum: '2026-12-27', app: 'Hafenkino', titel: 'Dyvig, Troense und Thurø Bund liegen jetzt im Grünen',
    text: 'Die Bäume stehen jetzt, wo sie auch in Wirklichkeit stehen, bis hinunter ans Wasser. Dazu kommen Wege, Hecken und richtige Dächer, in Troense die alten Schifferhäuser unter Reet und das weiße Hotel über dem Hafen. Häfen mit Hügeln zeichnet das Hafenkino außerdem sparsamer.',
    bild: { name: 'dyvig-ufer', alt: 'Ein Segelboot in der Dyvig vor dem bewaldeten Ufer' },
    link: { href: '/hafenkino/?boot=auguste&hafen=dyvig', text: 'In die Dyvig' },
  },
  {
    datum: '2026-12-26', app: 'Hafenkino', titel: 'Der Skipper schimpft jetzt laut',
    text: 'Ob Kai, Dalben, Nachbarboot, Patenthalse oder Leine in der Schraube: Der Skipper hat zu jedem Missgeschick etwas zu sagen, und mit Ton hörst du ihn. Stein, Holz und Boot krachen unterschiedlich. Mit 🔊 (Taste T) ist Ruhe.',
    bild: { name: 'skipper', alt: 'Die Auguste am Steg, der Skipper schimpft in einer Sprechblase' },
    link: { href: '/hafenkino/', text: 'Ins Hafenkino' },
  },
  {
    datum: '2026-12-26', app: 'Hafenkino', titel: 'Fünf dänische Häfen, wie sie wirklich aussehen',
    text: 'Die kleine Insel hat jetzt ihr Dorf mit weißen Höfen um den Teich, Kieswege, Hecken und hohes Gras. Am Hafen stehen die schwarzen Holzhäuschen, der gelbe Kran und der Dannebrog. Auch Bagenkop, Korshavn, Lindelse Nor und Lyø haben jetzt ihre Wege, Hecken und Teiche, Lyø dazu seine weiße Dorfkirche.',
    bild: { name: 'birkholm', alt: 'Der kleine Hafen von Birkholm mit schwarzen Holzhäuschen, Kran und dänischer Flagge' },
    link: { href: '/hafenkino/?boot=auguste&hafen=birkholm', text: 'Nach Birkholm' },
  },
  {
    datum: '2026-12-26', app: 'Hafenkino', titel: 'Gemessene Tiefen in den Niederlanden',
    text: '15 Häfen von Cadzand bis Terschelling zeigen draußen die Tiefen nach Peilungen der niederländischen Wasserbehörde. Vor Terschelling und Vlieland siehst du jetzt das Watt neben den Rinnen, am Haringvreter ankerst du auf der Kante neben der Hauptrinne.',
    bild: { name: 'tiefen-nl', alt: 'Hafenplan von Terschelling mit Watt, Rinne und Tiefenzahlen' },
    link: { href: '/hafenkino/?boot=auguste&hafen=terschelling', text: 'Nach Terschelling' },
  },
  {
    datum: '2026-12-26', app: 'Hafenkino', titel: 'Dein Boot und Bagenkop, näher am Original',
    text: 'Das eigene Boot hat jetzt Persenning, Ankerwinsch und Klampen, manche auch eine Sprayhood. Die Sunbeam 40 ist nach Werftunterlagen neu gebaut, und in Bagenkop stehen die roten Giebelhäuser am Hafen.',
    bild: { name: 'bagenkop', alt: 'Die Sunbeam 40 vor den roten Giebelhäusern von Bagenkop' },
    link: { href: '/hafenkino/?boot=sunbeam40&hafen=bagenkop', text: 'Mit der Sunbeam nach Bagenkop' },
  },
  {
    datum: '2026-12-26', app: 'Hafenkino', titel: 'Genauere Tiefen in der Dänischen Südsee',
    text: 'Neun Häfen und Buchten, darunter Svendborg, Marstal und Faaborg, zeigen die Tiefen jetzt nach dem amtlichen dänischen Tiefenmodell. In Birkholm führt die schmale Rinne genau zwischen den Pricken hindurch.',
    bild: { name: 'tiefen-suedsee', alt: 'Hafenplan von Svendborg mit Tiefen im Sund' },
    link: { href: '/hafenkino/?boot=auguste&hafen=svendborg', text: 'Nach Svendborg' },
  },
  {
    datum: '2026-12-26', app: 'Hafenkino', titel: 'Gedränge in Schleuse und Kanal',
    text: 'Volle Häfen gibt es jetzt auch in Lemmer, Middelburg und Goes: Boote an beiden Kanalufern, und in der Lemstersluis ist nur noch ein Platz frei oder gar keiner. Öffnet das Tor, laufen die anderen Boote mit aus.',
    bild: { name: 'gedraenge', alt: 'Boote an beiden Ufern des Kanals in Lemmer, dazwischen die enge Gasse' },
    link: { href: '/hafenkino/?boot=auguste&hafen=lemmer-ort&belegung=knallvoll', text: 'Nach Lemmer' },
  },
  {
    datum: '2026-12-26', app: 'Hafenkino', titel: 'Sønderborg Stadthafen mit Klappbrücke',
    text: 'Von Norden durch den Alssund: Die Brücke öffnet für dich, dahinter machst du am Stadtkai vor der Häuserzeile fest.',
    bild: { name: 'soenderborg', alt: 'Die Auguste fährt durch die geöffnete Klappbrücke von Sønderborg' },
    link: { href: '/hafenkino/?boot=auguste&hafen=soenderborg-stadt', text: 'Nach Sønderborg' },
  },
  {
    datum: '2026-12-26', app: 'Hafenkino', titel: 'Die Dyvig mit Kühen und Badehotel',
    text: 'Auf der Landzunge an der engen Durchfahrt käuen Kühe wieder, und am Nordufer steht das rote Badehotel vor dem Waldhang.',
    bild: { name: 'dyvig', alt: 'Drei Kühe auf der Landzunge der Dyvig, dahinter segelt die Auguste an einer roten Tonne vorbei' },
    link: { href: '/hafenkino/?boot=auguste&hafen=dyvig', text: 'In die Dyvig' },
  },
  {
    datum: '2026-12-26', app: 'Hafenkino', titel: 'Die Crew zeigt, was sie vorhat',
    text: 'Goldene Ringe zeigen schon beim Einlaufen, wohin die Crew die Leinen bringt. Passt es nicht, tipp einfach einen anderen Ring an.',
    bild: { name: 'ringe', alt: 'Boot von oben am Kai, Ringe um die Poller zeigen, wo die Crew festmachen kann' },
  },
  {
    datum: '2026-12-26', app: 'Hafenkino', titel: 'Wahrzeichen und Ufer wie in echt',
    text: 'Seit Heiligabend haben die Häfen nach und nach ihr Gesicht bekommen: Kirchen, Mühlen, Stadttore und Leuchttürme, dazu Schilf und Strand statt Steinkante. In den Niederlanden stehen viele Häuser mit gemessenen Dächern.',
    bild: { name: 'zierikzee', alt: 'Hafen von Zierikzee mit Stadttor, Backsteinhäusern und der Auguste im Hafenbecken' },
    link: { href: '/hafenkino/?boot=auguste&hafen=zierikzee', text: 'Nach Zierikzee' },
  },
  {
    datum: '2026-12-24', app: 'Hafenkino', titel: 'Über 30 neue Häfen und Ankerbuchten',
    text: 'Das ganze Smålandsfahrwasser, Zeeland, der Kvarner und weitere Häfen von Troense bis Greetsiel sind dazugekommen. Am 20. Dezember waren es noch acht Häfen, alle in der Dänischen Südsee.',
    bild: { name: 'haefen', alt: 'Folkeboot unter Segeln vor Hoorn mit Hoofdtoren' },
    link: { href: '/hafenkino/haefen/', text: 'Alle Häfen ansehen' },
  },
  {
    datum: '2026-12-24', app: 'Hafenkino', titel: 'Hafenwahl auf der Karte',
    text: 'Den Hafen suchst du dir jetzt auf der Karte seines Reviers aus statt in einer langen Liste.',
    bild: { name: 'revierkarte', alt: 'Revierkarte der Dänischen Südsee mit allen wählbaren Häfen' },
  },
  {
    datum: '2026-12-24', app: 'Hafenkino', titel: 'Leerer Hafen, voller Hafen',
    text: 'Stell ein, wie viel los ist. Sind alle Plätze belegt, bleiben das Päckchen, der Platz quer vor den Dalben oder die Traube am Stegkopf.',
    bild: { name: 'knallvoll', alt: 'Marstal, voll belegt: Boote dicht an dicht an allen Stegen' },
    link: { href: '/hafenkino/?hafen=marstal&belegung=knallvoll', text: 'In den vollen Hafen' },
  },
  {
    datum: '2026-12-23', app: 'Hafenkino', titel: 'Schleusen und Klappbrücken',
    text: 'In der Übungsschleuse lernst du, die Leinen beim Steigen und Fallen zu führen. In Lemmer geht es dann durch Schleuse und Brücken in den Ort.',
    bild: { name: 'schleuse', alt: 'Die Auguste in der Kammer der Übungsschleuse' },
    link: { href: '/hafenkino/?boot=auguste&hafen=schleuse', text: 'In die Übungsschleuse' },
  },
  {
    datum: '2026-12-23', app: 'Hafenkino', titel: 'Nordsee und IJsselmeer, mit Tide',
    text: 'Helgoland, Cuxhaven, Borkum, die niederländischen Watteninseln und das IJsselmeer. In den Tidenhäfen wählst du Flut, Ebbe, Hoch- oder Niedrigwasser, und vor der Einfahrt setzt der Strom quer.',
    bild: { name: 'helgoland', alt: 'Die Auguste segelt vor der Langen Anna und den roten Felsen von Helgoland' },
    link: { href: '/hafenkino/?boot=auguste&hafen=helgoland', text: 'Nach Helgoland' },
  },
  {
    datum: '2026-12-23', app: 'Hafenkino', titel: 'Ankern in der Bucht',
    text: 'Ankerplatz suchen, genug Kette stecken, einfahren: neue Aufgabe in den Ankerbuchten, mit Nachbarn, die mit dem Wind schwojen.',
    bild: { name: 'ankern', alt: 'Bucht Krivica mit Pinien bis ans Wasser und Booten vor Anker' },
    link: { href: '/hafenkino/?boot=auguste&hafen=krivica', text: 'In die Bucht Krivica' },
  },
  {
    datum: '2026-12-23', app: 'Hafenkino', titel: 'Sterne und Rückblick',
    text: 'Nach jeder geschafften Aufgabe gibt es ein bis drei Sterne mit Begründung. Der Rückblick (Taste 6) zeigt deine Fahrt von oben, mit Zeitleiste, Berührungen und Leinen.',
    bild: { name: 'rueckblick', alt: 'Rückblick mit der gefahrenen Strecke von oben' },
  },
  {
    datum: '2026-12-22', app: 'Hafenkino', titel: 'Adria: Pula, Rovinj und Mali Lošinj',
    text: 'Die ersten Häfen im Mittelmeer, mit Muringleinen statt Dalben. In echten Häfen gibt es beim freien Fahren jetzt einen Zeitraffer.',
    bild: { name: 'pula', alt: 'Die Auguste vor Pula, am Hang das römische Amphitheater' },
    link: { href: '/hafenkino/?boot=auguste&hafen=pula', text: 'Nach Pula' },
  },
  {
    datum: '2026-12-22', app: 'Hafenkino', titel: 'Crew in Bewegung',
    text: 'Anna und Ben gehen, steigen über, werfen und belegen die Leinen jetzt sichtbar. Und wenn alles fest ist, gibt es ein Anlegebier.',
    bild: { name: 'crew-vorn', alt: 'Hallberg-Rassy 352 mit Crew an Bord vor Lyø' },
  },
  {
    datum: '2026-12-22', app: 'Hafenkino und Segelplan', titel: 'Neue Boote: Sun Odyssey 349 und Sunbeam 40',
    text: 'Die Sun Odyssey hat zwei Ruder neben dem Schraubenstrahl und verlangt beim Anfahren andere Manöver als ein Boot mit einem Ruder. Die Sunbeam ist ein Fahrtenkreuzer aus den späten Achtzigern.',
    bild: { name: 'so349', alt: 'Sun Odyssey 349 unter Segeln vor Hvar' },
  },
  {
    datum: '2026-12-21', app: 'Hafenkino', titel: 'Hafenplan mit Tiefen',
    text: 'Taste 4 öffnet eine Skizze des Hafens in Seekartenfarben, mit Tiefenlinien und deinem Boot darin.',
    bild: { name: 'hafenplan', alt: 'Hafenplan von Pula mit Tiefen, Inseln und Feuern' },
  },
  {
    datum: '2026-12-20', app: 'Hafenkino', titel: 'Nachtmodus',
    text: 'Einlaufen im Dunkeln: Feuer mit ihrer Kennung, Positionslichter und eine Handlampe, um die Dalben zu finden. Dazu die Lektion „Einlaufen bei Nacht“.',
    bild: { name: 'nacht', alt: 'Terschelling bei Nacht mit dem Leuchtturm Brandaris und erleuchteten Fenstern' },
    link: { href: '/hafenkino/?boot=auguste&hafen=terschelling', text: 'Nach Terschelling (Tageszeit: Nacht)' },
  },
];
