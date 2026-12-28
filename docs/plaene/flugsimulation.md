# Idee: Reviere aus der Luft – eigene App zum Fliegen

Reihenfolge aller offenen Themen: [reihenfolge.md](reihenfolge.md) (L7)

- Stand: 2026-12-28
- Status: Idee, nichts umgesetzt, nicht eingeplant
- Eigene Seite neben Hafenkino, Segelplan und Kartentisch, **kein** Teil des Hafenkinos

## Ziel

Mit dem Flugzeug über die schönsten Reviere fliegen und sich einen Überblick verschaffen: Wo liegen die Häfen, wie hängen Inseln, Sunde und
Buchten zusammen, wo möchte ich hin? Das Fliegen ist Mittel zum Zweck und soll leicht von der Hand gehen.

## Wünsche

- **Reviere erfliegen,** mit den Landschaften, die es für die Häfen schon gibt.
- **Luftbilder von Häfen und Ortschaften.**
- **Lieblingsorte,** im Idealfall auch solche, die jedermann hinzufügen kann.

## Was schon da ist

- Rund 100 Häfen mit Ufer, Häusern, Stegen, Wegen und Bäumen, dazu Wahrzeichen, Tageszeiten und Leuchtfeuer.
- Import-Skripte für Gelände (Copernicus, 30 m), Bewuchs (ESA WorldCover, 10 m), OpenStreetMap und Meeresboden (EMODnet), siehe [data.md](../data.md).
- Vier Seekarten des Kartentischs für das Gebiet zwischen den Häfen, ein Fotoknopf und Links auf eine Stelle im Hafen.

## Was noch fehlt

- **Das Land zwischen den Häfen.** Die Pläne sind einzelne Ausschnitte rund um den Hafen. Dazwischen braucht es Gelände, Küste, Wald, Felder und Orte in grober Form, neu importiert.
  Das feine Gelände gibt es bisher nur an der Flensburger Förde.
- **Sicht über viele Kilometer.** Das Hafenkino zeichnet rund 2 km weit. Aus der Luft braucht es Kacheln in mehreren Feinheiten: fern grob, nah der ausgearbeitete Hafen.
- **Datenmenge.** Schon die Hafenpläne sind zusammen 43 MB groß (unkomprimiert). Kacheln dürfen nur beim Näherkommen geladen werden.
- **Flugmodell.** Vorschlag: gutmütig, ohne Startcheckliste und ohne Absturz; als „Modell“ kennzeichnen.

## Offene Fragen

- **Luftbilder:** aus der App fotografiert oder echte Fotos? Echte brauchen je Bild Lizenz und Quellenangabe.
- **Orte von jedermann:** Die Seite ist statisch und hat keinen Speicher für Beiträge. Vorschlag in Stufen:
  1. ausgesuchte Lieblingsorte, fest eingebaut
  2. eigene Orte, nur auf dem Gerät gespeichert und per Link teilbar
  3. Vorschlag einsenden, geprüft und von Hand aufgenommen (denkbar über den Feedback-Dienst, ADR 0026)
  4. offen für alle: braucht Server, Prüfung der Beiträge, Schutz vor Missbrauch und eine ergänzte Datenschutzerklärung
- **Vom Flug in den Hafen:** Über einem Hafen ein Knopf „Hier anlegen“, der das Hafenkino öffnet?

## Erster Schritt, wenn es losgeht

Prototyp über **einem** Revier, der Flensburger Förde: Dort ist das Gelände schon fein und die Häfen liegen dicht. Messen, ob es auf Handy und Tablet flüssig läuft, erst dann über weitere Reviere entscheiden.
