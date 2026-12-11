# 0017 – KVR im Rundumblick: Fahrzeuge als Modell

- Status: angenommen
- Datum: 2026-12-11

## Kontext

Kollisionsverhütung (KVR) ist der größte Theorieteil aller Scheine: Lichter, Signalkörper, Schallsignale und
Ausweichregeln. Der Kartentisch hat einen Rundumblick bei Tag, Nacht und Nebel, aber bisher keine anderen Fahrzeuge.
Laufender Verkehr in Törn und Szenario ist bewusst nicht geplant (Plan, Stufe 2).

## Entscheidung

- **Fahrzeugkatalog** `karte/kvr/fahrzeuge.ts` (ohne DOM): Lichter mit Sektor, Höhe und Lage am Schiff, Signalkörper,
  Schallsignal; Sichtbarkeit je Aspekt nach Regel 21 (Seitenlichter überlappen von vorn um 3°).
- **Rundumblick** zeichnet Fahrzeuge (`PanoHost.fahrzeuge`): am Tag Silhouette mit Signalkörpern, nachts die
  Lichter, die aus diesem Aspekt zu sehen sind, im Nebel nichts jenseits der Sichtweite. Modell: Lichtabstände sind
  gespreizt (klein ×3, groß ×1,5), sonst verschmelzen sie im Bild.
- **Schallsignale** mit Web Audio (`kvr/schall.ts`), zum Üben verkürzt (lang 2 s).
- **Aufgaben** mit eigenem Rundumblick (`LessonHost.rundumblick`): Lichter, Signalkörper, Schall, wer weicht aus,
  Kollisionsgefahr an der stehenden Peilung. Antworten, die zum selben Bild führen (z. B. gleiche Signalkörper),
  zählen als richtig.
- **Buch „KVR“** im Bücherschapp mit Tabelle und Ausweichregeln in Kurzform.

## Alternativen

- Bildtafeln mit Lichtersymbolen (wie im Fragenkatalog): einfacher, aber ohne Aspekt, Entfernung und Kimm.
- Laufender Verkehr in Törn und Szenario: realistischer, aber großer Umbau des Fahrkerns – später möglich.

## Konsequenzen

- Neue Fahrzeugarten nur im Katalog eintragen; Buch und Aufgaben nehmen sie mit.
- Der Katalog ist eine Auswahl, kein Ersatz für KVR und SeeSchStrO im Wortlaut (steht im Buch).
