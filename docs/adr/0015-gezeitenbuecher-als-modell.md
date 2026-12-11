# 0015 – Gezeitenbücher als Modell: Bezugsorte, Tidenkurve, Stromrauten

- Status: angenommen
- Datum: 2026-12-11

## Kontext

SKS, SSS und RYA rechnen Gezeiten mit amtlichen Unterlagen: Gezeitentafeln mehrerer Bezugsorte (SKS-Begleitheft:
Helgoland, Cuxhaven, Büsum, Norderney), Tidenkurven nach dem Admiralty-Verfahren (SSS, RYA) und Gezeitenstromangaben
in der Karte (Stromrauten auf D 49, Tidal Diamonds). Amtliche Daten dürfen und wollen wir nicht nachdrucken
(ADR 0009).

## Entscheidung

- Alle Bücher entstehen aus dem Gezeitenmodell `physics/tide.ts` und sind als „Modell, nicht zur Navigation“
  gekennzeichnet:
  - **Gezeitenkalender** mit Auswahl des Bezugsorts; Cuxhaven, Büsum und Norderney aus den Stationen des Modells
    (eigene Scheitel, nicht Helgoland plus Unterschied).
  - **Tidenkurve Helgoland**: Faktor über Stunden zu HW für einen Spring- und einen Nipptag des Modells; Aufgaben
    lesen denselben Faktor (`kurvenFaktor`), zwischen den Kurven linear nach dem Tidenhub.
  - **Stromrauten**: Lage je Revier in `reviere.ts` (`meta.rauten`), Werte je Stunde zu HW Helgoland aus dem
    Stromfeld, Spring und Nipp (Faktor `NEAP`); Tabelle als Buch statt als Feld am Kartenrand.
- Aufgaben nehmen ihre Wahrheit aus genau diesen Funktionen, so passen Buch und Prüfung immer zusammen.

## Alternativen

- Amtliche Werte abtippen: Lizenz unklar, veraltet jährlich, passt nicht zum Strommodell der Fahrt.
- Spring/Nipp-Unterschiede der Anschlussorte (SSS/RYA Secondary Ports): bräuchte Höhenunterschiede, die mit dem
  Tidenhub skalieren; das Modell hat konstante Unterschiede – zurückgestellt.

## Konsequenzen

- Werte weichen von den amtlichen Tafeln ab; das ist gewollt und überall vermerkt.
- Ändert sich das Gezeitenmodell, ändern sich Bücher und Aufgaben gemeinsam; der Browser-Test `aufgaben` prüft,
  dass jede Aufgabe mit ihren richtigen Werten durchgeht.
