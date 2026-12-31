# Plan: Scherze in den Häfen

Reihenfolge aller offenen Themen: [reihenfolge.md](reihenfolge.md)

Kleine Überraschungen am Rande, wie Annies Kiosk (F11), die Alexandra (F15) und die Lille Svea (F16). Gesammelt am 2026-12-29, am selben Tag alle gebaut; der Eigner sagt, was bleibt (M30).

**Regeln:** einmal je Besuch, höchstens eine halbe Minute, abbrechbar, nie in Lektionen und Aufgaben, kein Eintrag unter „Was ist neu“.
Wer etwas nicht entdeckt, verpasst nichts Wichtiges. Über Orte und Tiere, nicht über einzelne Privatleute.

**Tempo:** Jeder Scherz steht in einer eigenen Datei unter `src/hafen/scherze/`, eingetragen in `src/hafen/scherze.ts` und mit Startplatz in `scherze/vorfuehren.ts`: `?hafen=…&scherz=kennung` führt genau diesen vor. Geladen wird er erst, wenn das Boot
in der Nähe ist; bis dahin kostet er einen Abstandsvergleich je Sekunde, und nur im eigenen Hafen. Modelle erst beim Auftritt bauen.

Beleg: „ja“ = am 2026-12-29 nachgelesen.

## Umgesetzt (2026-12-29)

- **Wedel, Willkomm-Höft** (Wunsch): Mast mit Hamburger Flagge und Fährhaus an der echten Stelle. Beim Vorbeifahren Durchsage mit Bootsname, Länge und Gewicht, die Flagge dippt; elbabwärts „Auf Wiedersehen“. Nicht nachts.
- **Store Okseø** (Wunsch, Fotos des Eigners): Wer davor ankert, sieht für 22 s das gelbe Haus und die Werfthallen als Geist, danach denkt der Skipper an den roten Kutter (Foto). Stelle auf der Insel angenommen.
- **Kneipen des Eigners** (Wunsch): Sobald das Boot fest liegt, erinnert sich der Skipper. Sønderborg Stadthafen: Fox & Hounds mit Foto, Guinness und Schach. Sønderborg Marina: Hafenbistro mit Burger und Fuglsang Black Bird. Lyø: der Obmand im Dorf. Femø: Femø Kro.
- **Ideenliste vom selben Tag:**

| Kennung | Hafen | Was passiert | Beleg |
|---|---|---|---|
| `semaphor` | Cuxhaven | der Skipper liest ihn vor, falsch herum | ja |
| `krane` | Pula | Spruch zu den bunten Werftkranen, nachts; Krane am 2026-12-29 als Fachwerk neu gebaut | ja |
| `almanak` | Medemblik | Wetter aus dem Enkhuizer Almanak, stimmt nie | ja |
| `grill` | Stončica | Konoba am Strand mit Tischen, Grill und Rauch (Lage aus OpenStreetMap, Anordnung angenommen) | ja |
| `veere`, `terschelling` | Veere, Terschelling | Campveerse Toren, Café De Zeevaart | ja |

**Regatten und Klassikertreffen** (Wunsch, je einmal je Sitzung nach dem Festmachen):

| Kennung | Hafen | Anlass | Beleg |
|---|---|---|---|
| `vindoe` | Ærøskøbing | Vindö-Treffen, mit der Auguste ein anderer Spruch | vom Eigner |
| `silverrudder` | Svendborg | Einhandrennen rund Fünen, September | ja |
| `oehavet` | Faaborg | Øhavet på tværs: Klassiker über Ærøskøbing nach Svendborg | ja |
| `rumregatta` | Flensburg, Museumshafen | Himmelfahrt, der Zweite bekommt den guten Rum | ja |
| `nordseewoche` | Helgoland | Pfingsten, Rund Helgoland seit 1925 | ja |
| `klipperrace` | Enkhuizen | Frachtsegler auf dem IJsselmeer | ja |
| `skutsjes` | Stavoren, Lemmer | Skûtsjesilen, 14 Schiffe | ja |
| `viska` | Vis | Viška regata aus Split, Herbst, über 1000 Segler | ja |
| `batana` | Rovinj | Regatta der Batanas, Juni | ja |
| `classicweek` | Dyvig | Classic Week 2024, rund 200 Klassiker | ja |

Femø: nach dem Kro der Hinweis auf das Femø Jazz Festival (Anfang August). Lyø: kein Kro, sondern der Obmand (Eigner).

Vom Eigner aussortiert (2026-12-29, „zu comichaft“): Goldene Gans, Euphemia, Drache, Kegelrobbe, Delfine, Schweinswale, Vrouwtje, Börteboot, Schiffsjungen, Walkiefer, Noten, Huhn, Möwe, Jastožera, Hummer Horst.
Lehre: Worte und echte Orte ja, Trickfilmfiguren nein.

Vom Eigner verworfen: Klabautermann, die Hymne am Willkomm-Höft und alle künstlichen Tierlaute (klangen nach C64). **Töne nur, wenn sie echt klingen, sonst ohne.**

## Essen und Trinken

Regeln des Eigners:

- Von selbst läuft nur zu einer besonderen Bude jemand los (`BUDEN` in `src/hafen/scherze/speisen.ts`), sonst wird es lästig. Einmal je Hafen und Sitzung.
- Auf Klick aufs Bier holt jemand etwas dazu: in Dänemark Hot Dogs, in Deutschland Fischbrötchen, sonst bleibt es beim Bier.
- Ortsübliches: das Bier der Gegend. In Gelting Angeliter Dunkel, angestoßen wird auf Hannes, den Braumeister.
- **Der Skipper hasst Fisch** und sagt das jedes Mal (`fisch: true`). Er bekommt Bockwurst.

Gebaut am 2026-12-29 mit den Häfen (F8):

- **Schleimünde:** vor der Tür der Giftbude sitzen und den Booten zuschauen, daneben der grün-weiße Leuchtturm. Stark beschädigt durch die Sturmflut im Oktober 2023; heute „Lütte Giftbude“ des Fördervereins.
- **Maasholm:** beste Currywurst der Welt direkt am Hafen, mit Spezialsoße, dazu ein Flensburger (Plop!).

Wunsch vom 2026-12-31 (vom Eigner), noch offen:

- **Flensburg, Hafenküche:** Die liebt der Skipper. Teuer, aber großartige Küche und toller Service, nicht so stieselig wie in manch anderem Restaurant. Vielleicht statt der Rumregatta (`rumregatta`) oder im Wechsel mit ihr. Lage am Hafen vor dem Bau nachlesen.

Auf Vorrat, falls dort einmal eine Bude dazukommt (* nachgelesen): Istrien Sardinen und Biska; Dalmatien Fisch vom Grill und Travarica; Rab Rapska torta*; Cres Lamm; Krk Šurlice und Žlahtina*;
Komiža pogača mit Tomate, Vis ohne*; Stari Grad Paprenjok und Prošek; Korčula Tintenfisch und Pošip; Lastovo Hummer*; Ston Austern; Friesland Kibbeling und Beerenburg; Enkhuizen Räucheraal und Jenever;
Zeeland Bolus* und Muscheln*; Terschelling und Vlieland Cranberrykuchen*; Fünen Brunsviger*; Bremen Knipp*; Ostfriesland Krabben und Tee; Glückstadt Matjes*; Helgoland Knieper und Eiergrog*; Marstal Eis.
