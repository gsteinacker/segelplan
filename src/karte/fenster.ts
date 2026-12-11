// Fenster an ihrer Kopfzeile verschieben. Delegiert am Dokument, damit auch später erzeugte Fenster
// (Aufgaben, Szenario, Willkommen …) ohne eigene Verdrahtung greifen. Verschoben wird über die
// CSS-Eigenschaft `translate`, so bleibt ein vorhandenes `transform` (Zentrierung) unberührt.

const FENSTER = '.measure-panel, .lesson-panel, .book-win, .pano, .kp, .sz-sketch, .welcome, .demo-bar, .shelf, #hint, #small-notice, .radar';
const GRIFF = '.m-title, .book-head, .pano-head, .kp-head, .demo-head, .shelf-title, .radar-head';
const BEDIENT = 'button, input, select, textarea, a, label, [contenteditable]';

export function fensterVerschiebbar() {
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const t = e.target as Element | null;
    if (!t || t.closest(BEDIENT)) return;
    const griff = t.closest(GRIFF);
    const win = griff?.closest<HTMLElement>(FENSTER);
    if (!griff || !win) return;
    e.preventDefault(); // keine Textauswahl beim Ziehen
    const [ox, oy] = (win.style.translate || '0px 0px').split(' ').map((v) => parseFloat(v) || 0);
    const sx = e.clientX, sy = e.clientY, id = e.pointerId;
    const mv = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      // Kopfzeile bleibt im Bild, damit man das Fenster wieder greifen kann
      let dx = ox + ev.clientX - sx, dy = oy + ev.clientY - sy;
      win.style.translate = `${dx}px ${dy}px`;
      const r = griff.getBoundingClientRect();
      if (r.top < 0) dy -= r.top; else if (r.top > innerHeight - 24) dy -= r.top - (innerHeight - 24);
      if (r.right < 60) dx += 60 - r.right; else if (r.left > innerWidth - 60) dx -= r.left - (innerWidth - 60);
      win.style.translate = `${dx}px ${dy}px`;
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
      document.body.classList.remove('fenster-zieht');
    };
    document.body.classList.add('fenster-zieht');
    document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  });
}
