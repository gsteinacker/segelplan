# 0049 – Hafenkino: Schleuse in Fördeby mit zwei sichtbaren Wasserständen

- Status: angenommen, gilt für alle (Schalter `schleuse-foerdeby` am 2026-12-30 ausgebaut); löst für die Übungsschleuse den Kasten aus [0033](0033-schleusen.md) ab
- Datum: 2026-12-30

## Kontext

Die Übungsschleuse liegt jetzt am Ostrand von Fördeby, mit Kanal und Binnensee oben und dem Übungshafen unten. Mit einem einzigen Wasserspiegel
(ADR 0033) stand der Ort je nach Schleusenstand 2,5 m zu hoch oder zu tief: Molen ragten aus dem Wasser, der Strand lag vor dem Unterhaupt trocken.
Der Eigner wünschte Ober- und Unterwasser sichtbar auf verschiedenen Höhen.

## Entscheidung

- Alle Höhen in Fördeby gelten fürs Unterwasser (`bezug` 0), wie im Übungshafen. Kanal, See und ihre Mauern liegen um den Hub höher.
- Das Bild folgt weiter einem Wasserstand, aber dem **unter dem Boot** (unten, Kammer oder oben), nicht mehr dem der Kammer. Weil man die Bereiche
  nur bei offenem Tor wechselt, also bei gleichem Stand, springt nichts.
- Das Wasser der anderen Bereiche zeichnen bis zu drei weitere Netze mit demselben Material (`setStufen` in `src/view/water.ts`): Je Netz verwirft der
  Shader, was nicht zu seinem Bereich gehört (Grenzen: die Tore, seitlich die Kammerbreite). Nur mit `ortLage` aktiv; sonst gibt es den Zweig im
  Shader nicht, und alle anderen Schleusen bleiben wie in ADR 0033.

## Alternativen

- Eigene Wasserfläche je Bereich mit eigenem Material: doppelte Shader, Uniforms müssten nachgezogen werden.
- Boot und Leinen auf wechselnder Höhe statt verschobener Welt: ändert Kamera, Leinen, Crew und Physik-Höhen überall.

## Konsequenzen

- Spiegelungen der Zusatznetze nutzen die Spiegelebene des Hauptwassers (leicht versetzt, fällt kaum auf).
- Kammerboote bei „knallvoll“ liegen im Bild auf dem Wasser unter dem eigenen Boot; in einem anderen Bereich stimmt ihre Höhe nicht.
- Echte Schleusen könnten später dasselbe bekommen; dafür bräuchten sie Höhen fürs Unterwasser statt `bezug`.
