# 0044 – Hafenkino: Reffen, und Segel brauchen Zeit

- Status: angenommen (Schalter `reffen` am 2026-12-29 ausgebaut)
- Datum: 2026-12-28

## Kontext

Rückmeldungen vom 2026-12-27: Bei Starkwind sind die Boote mit vollem Tuch kaum zu halten, reffen kann man nicht; und Bergen geht viel zu schnell.
Die Segelrechnung kennt Reffs im Groß und die eingerollte Fock schon aus dem Segelplan, das Hafenkino nutzte beides nicht.

## Entscheidung

- **Drei Stufen je Segel** (voll, 1., 2. Reff), Knopf im Segelkasten und Tasten 8 und 9. Rollfock 30 und 52 % eingerollt, bei Stagreitern eine kleinere Fock (Annahmen).
  Der Besan wird nicht gerefft, nur geborgen.
- **Eine Arbeit der Crew zur Zeit** (`segelarbeit.ts`). In Wirklichkeit braucht ein Reff
  60 bis 90 s, mit Crew 2 bis 4 Minuten (Yachting Monthly, Cruising World, gelesen 2026-12-28); das war im Spiel zu zäh.
- **Setzen, Bergen und Reffen dauern je 15 s**, bei jedem Boot, die Rollfock 7,5 s; im Menü ☰ auf „sofort“ zu stellen (Vorgaben des Eigners, 2026-12-29, nach Versuchen mit Zeiten je Segelfläche).
- **Die Rollfock bedient der Skipper allein** aus dem Cockpit, auch während die Crew am Groß arbeitet, Leinen bedient oder Bier trinkt, und doppelt so schnell wie das Bergen der anderen Segel.
- **Druck hält auf:** Setzen nur nahe am Wind, Bergen und Reffen nur, solange das Groß mit loser Schot auswehen kann. Sonst klemmt es und geht nach dem Anluven weiter.
- **Halb oben zieht wie doppelt gerefft** (Annahme), damit keine eigenen Zwischenstufen zu rechnen sind.
- **Start bei viel Wind gerefft**, sobald das Modell am Wind mehr als 25° Krängung ergibt. Keine feste Windstärke: Ein Folkeboot refft anders als eine moderne Yacht.
- **Lektionen und Vorführungen bleiben unverändert:** Ihre Wertung und die Piloten sind auf sofortiges Bergen abgestimmt.

## Gemessen

Bei 24 kn über alle 13 Segelboote: je Reff rund 5° weniger Krängung am Wind (voll 23 bis 37°, im 2. Reff 12 bis 27°). Raumschots sinkt der größte Ruderausschlag von 7 bis 27 % auf 2 bis 10 %.

Wende der Auguste bei 30 kn (glattes Wasser): Die Crew wirft die Fock los, sobald sie killt (`LUFF_AWA`); vorher drückte sie den Bug zurück, und auch bei 24 kn ohne Besan ging es nicht. Seither bei 24 kn immer herum,
bei 30 kn nur im 2. Reff mit Anlauf aus 60°. Aus hoch am Wind bleibt der Langkieler stehen; das lassen wir so.

## Offen

- Sollen Anna und Ben während der Segelarbeit an Leinen und Fendern fehlen?
- Zeiten auch in den Lektionen? Dann müssten Piloten und Wertung neu abgestimmt werden.
- Rechtzeitige Warnung unterwegs, wenn der Wind auffrischt.
