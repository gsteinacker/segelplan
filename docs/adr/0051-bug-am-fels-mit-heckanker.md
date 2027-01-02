# 0051 – Hafenkino: mit dem Bug am Fels festmachen, Heckanker und Schärenhaken

- Status: vorgeschlagen
- Datum: 2027-01-01

## Kontext

Für die schwedischen Schären (Q3, zuerst Bohuslän) gehört das typische Festmachen im Naturhafen dazu: Heckanker ein bis
zwei Bootslängen vor dem Ufer fallen lassen, langsam mit dem Bug an den flach abfallenden Granit, ein Crewmitglied steigt
übers Vorschiff auf den Fels, schlägt Schärenhaken (Bergkil) in Spalten und belegt zwei Vorleinen, dann wird der Anker
steifgeholt. Bisher kennt das Hafenkino nur den Buganker, die Muring und feste Punkte an Kai und Steg. Felsen gibt es nur als Bild.

## Entscheidung

- **Heckanker** als zweite Ankerleine vom Heck, mit derselben Physik wie der Buganker (Kette/Leine, Halten, Slippen).
- **Felsufer** als neue Uferart: begehbar, flach bis mittel steil, unter Wasser schnell tiefer. Ein Stoß mit dem Bug zählt
  wie ein Stoß an den Kai; das Boot ist wie überall gefendert, eigene Fender am Fels sind nicht nötig.
- **Schärenhaken** als neue Art Festmachpunkt (`ShorePoint.kind = 'haken'`). Er ist nicht vorab gesetzt: Die Crew steigt
  über den Bug, sobald der Bug nah genug am Fels und der Fels dort niedrig genug ist, sucht selbst je Seite eine
  passende Stelle schräg voraus und belegt dort die Vorleine. Der Spieler muss keine Stelle antippen.
- Zuerst in einer gebauten Übungsbucht in Fördeby hinter einem ausgeschalteten Schalter, danach in echten Orten.
- Senkrechte Felswände zum Längsseitsgehen kommen später (eigener Punkt).

## Alternativen

- Haken fest in die Hafendaten eintragen: einfacher, aber in Natur sucht man die Stelle selbst, und je Ort müsste man sie pflegen.
- Spieler tippt die Stelle an: genauer, aber auf dem Smartphone fummelig; kann später dazukommen.
- Nur Heckboje statt Heckanker: gibt es in Gästehäfen auch, deckt aber den Naturhafen nicht ab.

## Konsequenzen

- Zwei Anker gleichzeitig: Crew, Decksplan und Leinenkasten (ADR 0023) brauchen eine zweite Ankerleine.
- Tiefen am Fels müssen stimmen (steil, Steine knapp unter Wasser); Quellen je Revier vor dem Bau klären.
- Neue Aufgaben „Am Fels festmachen“ und „Vom Fels ablegen“, später mit Wind seitlich oder auflandig.

## Nachtrag 2027-01-02: Felsstellen finden und zeigen

Echte Orte bekommen ihre Felsstellen aus dem Import (`scripts/felsstellen.ts`): steiles Ufer nach Lantmäteriet, blanker Fels nach WorldCover, genug Wasser
davor und achteraus, fern von Häusern und Stegen, geschützt vor West bis Südwest. Von Hand eingetragene Stellen gehen vor. Nur an diesen Stellen gilt das Ufer
als Fels (Schärenhaken, kein Fender). Der Hafenplan zeigt jede Stelle mit Anker achteraus und Pfeil zum Fels, damit man weiß, wo das geht.
