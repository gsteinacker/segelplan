# 0002 – Physik des Segelplans im Web Worker

- Status: angenommen (nachträglich dokumentiert)
- Datum: 2026-12-06

## Kontext

Ein Gleichgewicht (VPP) mit Wirbelgitter für alle Segel dauert spürbar; Trimmoptimierung, Polaren und
Variantenvergleiche rechnen viele davon. Im Hauptthread würde die 3D-Ansicht ruckeln und die Bedienung hängen.

## Entscheidung

- Segelplan rechnet in einem Pool von Web Workern (`src/physics/worker.ts`), auf Touch-Geräten mit weniger
  Workern (Akku, Wärme, Speicher).
- Nachrichten sind als diskriminierte Unions typisiert (`src/physics/protocol.ts`), jede mit `id`; `cancel`
  bricht laufende Polaren ab.
- Ergebnisse gehen als „lite“-Objekte ohne Strömungsfeld zurück; Stromlinien werden nur auf Anfrage als
  eigene Nachricht geschickt.
- Das **Hafenkino** rechnet dagegen im Hauptthread mit festem Zeitschritt (1/120 s): Das Manövriermodell ist
  billig, braucht aber Eingaben (Gas, Ruder, Autopilot) in jedem Schritt ohne Latenz.

## Konsequenzen

- `physics` und `model` dürfen kein DOM und kein three.js verwenden (sie laufen im Worker und in Node).
- Neue Rechenarten brauchen einen Eintrag in `ToWorker`/`FromWorker`.
- Daten über die Worker-Grenze werden kopiert – große Strukturen gezielt weglassen.
