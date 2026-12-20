# 0026 – Feedback über den Formulardienst Form.taxi

- Status: angenommen
- Datum: 2026-12-20

## Kontext

Feedback soll aus jeder App heraus leicht möglich sein und per E-Mail ankommen. Eine statische Seite kann selbst keine
Mail verschicken; ein `mailto:`-Link setzt ein eingerichtetes Mailprogramm voraus. Bedingung: Der Dienst verfolgt die
Besucher nicht.

## Entscheidung

- Eigener Dialog (`src/ui/feedback.ts`), der beim Klick auf „Senden“ an ein Formular bei Form.taxi schickt. Kein Skript,
  kein Cookie und kein Aufruf des Anbieters vorher.
- Geprüft am 2026-12-20 anhand von <https://form.taxi/de/privacy> und <https://docs.form.taxi/de/privacy>: Betreiber in
  Österreich, Hosting in Dresden, Mailversand über Mailjet (EU), keine Nutzung für eigene Zwecke. Je Nachricht
  speichert der Dienst aber IP-Adresse und Browserkennung und zeigt uns daraus einen ungefähren Standort. Ein Schalter
  dafür ist nicht dokumentiert. Der Dialog weist darauf hin.
- Aufbewahrung im Konto auf 30 Tage stellen (Vorgabe: 365).
- Schlägt das Senden fehl, bleibt der Text stehen; die E-Mail-Adresse steht im Dialog.

## Alternativen

- Nur `mailto:`: kein Dienst, aber ohne Mailprogramm unbrauchbar.
- Cusdis (Kommentare der Auguste-Webseite): eingestellt.
- Eigener Cloudflare Worker mit GitHub-Issues: mehr Kontrolle, aber Konten, Token und Pflege.

## Konsequenzen

- Gratis sind 40 Nachrichten im Monat; weitere nimmt der Dienst an, zeigt sie aber erst nach einem Upgrade.
- Auftragsverarbeitungsvertrag im Konto abschließen und den Dienst in der Datenschutzerklärung der Webseite nennen.
- Ein anderer Dienst lässt sich in `sende()` einsetzen.
