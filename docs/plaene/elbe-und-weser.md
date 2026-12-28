# Elbe und Weser

Wunsch vom 2026-12-27: Hamburg, Stade, Bremen, Bremerhaven und ein paar Inseln als eigenes Revier im Hafenkino. Schritt 21, zuletzt.
**Gebaut am 2026-12-28:** Hamburg (City-Sporthafen), Wedel, Glückstadt, Stade, Bremerhaven (Neuer Hafen mit Schleuse), Vegesack und Fedderwardersiel als eigenes Revier; Cuxhaven gehört jetzt dazu
und fehlt in der Deutschen Bucht, dort bleiben sechs Orte.

Entschieden beim Bau:

- **Bremen, Schlachte: weggelassen.** Dorthin führen feste niedrige Brücken, mit stehendem Mast kommt keine Segelyacht hin. Bremen vertritt Vegesack.
- **Tiefen sind Richtwerte.** EMODnet kennt die Flüsse nicht (0,1 m in der Elbe), der Dienst der BAW (EasyGSH-DB) war nicht erreichbar. `seeTiefe` gibt dem Fluss eine Tiefe, `beckentiefe` begrenzt das Hafenbecken.
- **Stade und Fedderwardersiel zeigen halbe Tide**, ohne Auswahl: Bei Niedrigwasser fällt dort fast alles trocken. **Bremerhaven** ebenso; die Schleuse hebt fest um 1,9 m.
- **Yachten nur, wo welche liegen**: An den Kaimauern der HafenCity gibt es keine (`ohnePlaetze`).

Offen: gemessene Tiefen; Strom, der dem Fluss folgt; große Schiffe und Schwell; Ausleger an den Schwimmstegen (Schalter `schwimmsteg`); Speicherstadt als Backsteinzeile, Atlantic Hotel und
Columbus-Center in Bremerhaven; Ankern an einer Insel (Neuwerk, Pagensand, Harriersand).

Quellen: ADAC Skipper zum City-Sporthafen (Tidenhub, Strom, Einfahrt), hamburg.de zur Cap San Diego, yacht.de zur Rickmer Rickmers und zur Sperrung der Schleuse Neuer Hafen, bremerhaven.de zur Schleuse, boatview.io und
en.wikipedia.org zu Stade und Schwinge, alle gelesen am 2026-12-28. Lagen, Umrisse und viele Höhen aus OpenStreetMap.

Die Liste unten ist der ursprüngliche Plan aus allgemeinem Wissen.

## Was das Revier eigen macht

- **Anlegen im Strom, der umkehrt.** Mehrere Knoten Tide quer zur Boxengasse; man legt gegen den Strom an oder wartet auf Stauwasser. Das übt bisher kein Revier.
- **Schwimmstege** mit Auslegern, die mit rund drei bis vier Metern Tidenhub steigen und fallen. Darum nach Schritt 17.
- **Schleusen und Sperrwerke** vor den ruhigen Häfen, dazu Nebenflüsse, die nur um Hochwasser tief genug sind.
- **Große Schiffe** im Fahrwasser: Schwell am Steg.

## Mögliche Orte (sechs in bester Qualität, der Rest nach Aufwand)

| Fluss | Ort | Reiz |
|---|---|---|
| Elbe | Hamburg, City-Sporthafen | Schwimmstege mitten in der Stadt, Strom und Schwell, Speicherstadt und Michel dahinter |
| Elbe | Stade | Fahrt durch die Schwinge, alter Stadthafen mit Fachwerk |
| Elbe | Glückstadt | Binnenhafen hinter dem Sperrtor, geschlossene Häuserzeile |
| Elbe | Wedel | sehr großer Yachthafen hinter der Mole, Strom vor den Einfahrten |
| Weser | Bremerhaven | Schleuse, Museumshafen, hohe Häuser am Deich |
| Weser | Bremen, Schlachte oder Vegesack | Anleger am Strom vor der Altstadt |
| Weser | Elsfleth oder Fedderwardersiel | kleiner Tidehafen |
| Inseln | Neuwerk, Pagensand, Harriersand | trockenfallen oder ankern neben dem Fahrwasser |

Cuxhaven und Helgoland gibt es schon in der Deutschen Bucht. Zu entscheiden: Cuxhaven dort lassen oder als Tor zur Elbe umziehen.

## Vorher zu klären

- Tiefen: Reicht EasyGSH-DB (im Kartentisch schon in Gebrauch) bis Hamburg und Bremen hinauf, und ist es in den Häfen fein genug?
- Strom in engen Zufahrten: Das Modell kennt Stillwasserbereiche, aber keinen Strom, der dem Flusslauf folgt.
- Tempo: Hamburg und Bremen haben viele und große Häuser. Ausschnitt klein halten und früh messen.
