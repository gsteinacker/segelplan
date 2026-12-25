# 0004 – Geodaten offline importieren und einchecken

- Status: angenommen (nachträglich dokumentiert)
- Datum: 2026-12-06, ergänzt 2026-12-09 (DDM50) und 2026-12-25 (DDM50 im Hafenkino)

## Kontext

Häfen und Seekarte brauchen Küsten, Bauwerke, Seezeichen und Tiefen. Die Quellen (Overpass, EMODnet-WCS,
Dataforsyningen) sind langsam, rate-limitiert oder nur nach Anmeldung erreichbar. Die App ist statisch
und soll offline-fähig und reproduzierbar sein.

## Entscheidung

- Import-Skripte (`scripts/import-harbors.ts`, `scripts/import-chart.ts`) holen die Rohdaten einmalig,
  zwischenspeichern sie in `.cache/` (nicht eingecheckt) und erzeugen kompakte JSON-Dateien, die eingecheckt
  und zur Build-Zeit importiert werden. Zur Laufzeit werden keine Geodaten nachgeladen.
- Tiefen des Kartentischs aus **Danmarks Dybdemodel 50 m** statt EMODnet (~70 × 115 m), weil EMODnet schmale
  Rinnen (Svendborgsund, Faaborg, Sisserodde) verschmiert. Ein früherer Behelf – Rinnen zwischen Tonnenpaaren
  künstlich vertiefen – entfiel damit.
- Der benötigte DDM50-Ausschnitt wird eingecheckt (`scripts/data/ddm50-<id>.bin.gz`, 770 KB), damit der Import
  ohne die 134-MB-Datei mit Login reproduzierbar bleibt. Nutzungsbedingungen liegen daneben.
- Auch die Hafenpläne, die der eingecheckte Ausschnitt abdeckt (`ddm` in `HARBORS`), nehmen DDM50. EMODnet zeigte dort 80-m-Blöcke; von
  Hand geschätzte Fahrwasser glichen das aus und entfielen damit bis auf Birkholm, Ærøskøbing und zwei Lücken in Svendborg.
- Fehlt DDM50, **bricht der Import ab**, statt still auf EMODnet zurückzufallen; grobe Tiefen nur bewusst mit
  `--nur-emodnet`. Ein stiller Fallback hatte unbemerkt eine schlechtere Karte erzeugt.

## Konsequenzen

- Schnelle, verlässliche App; Daten ändern sich nur durch einen bewussten Commit.
- Repository wird größer; Ausschnitte deshalb knapp halten.
- Datenänderungen in OSM kommen erst mit einem neuen Import an.
- Lizenzpflichten (ODbL, DDM50-Quellenangabe mit Datum und „nicht zur Navigation“) müssen in App und Hilfe
  sichtbar bleiben, siehe [data.md](../data.md).
