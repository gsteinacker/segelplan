// Ladeanzeige: steht im HTML der Seite (#laden, ohne Skript sofort zu sehen) und verschwindet nach dem ersten fertigen Bild.
// Beim ersten Aufruf dauert es auf Smartphones Sekunden, bis Hafen oder Seekarte aufgebaut sind (gemessen 2,3 bis 3,4 s bei
// vierfach gedrosselter CPU); vorher wäre der Bildschirm leer.

/** Ladeanzeige ausblenden, sobald das, was jetzt gezeichnet ist, auf dem Bildschirm steht (zwei Bilder später) */
export function geladen() {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const l = document.getElementById('laden');
    if (!l) return;
    l.classList.add('weg');
    setTimeout(() => l.remove(), 400);
  }));
}

/** Laden fehlgeschlagen: Hinweis statt endloser Animation */
export function ladenFehlgeschlagen() {
  const l = document.getElementById('laden');
  l?.classList.add('fehler');
  const t = l?.querySelector('.ld-text');
  if (t) t.textContent = 'Das Laden hat nicht geklappt. Bitte die Seite neu laden.';
}
