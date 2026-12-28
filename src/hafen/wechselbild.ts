// Zwischenbild beim Hafenwechsel vor dem Start: Sofort nach der Wahl steht das Foto des neuen Hafens da (aus dem Spiel, scripts/startbilder.ts), mit Namen.
// Das kleine liegt meist schon im Browser, weil die Kachel es zeigt; das große ersetzt es, sobald es geladen ist. So sieht man gleich, wohin es geht, während Daten laden und die 3D-Szene entsteht.
import { el } from '../ui/controls';
import { HAFENBILD, VORSCHAU } from './hafenbild';
import { hafenName, hafenOrt } from './revierkarte';

/** Wartet, bis der Browser gezeichnet hat; im verdeckten Reiter gibt es keine Bilder, dort geht es nach einer Viertelsekunde weiter */
export const gezeichnet = () => new Promise<void>((f) => { requestAnimationFrame(() => requestAnimationFrame(() => f())); setTimeout(f, 250); });

export interface Wechselbild {
  root: HTMLElement;
  /** Hafen gewählt: Foto und Namen zeigen */
  zeige(id: string): void;
  /** Daten sind da, die 3D-Szene entsteht */
  baut(): void;
  /** Hafen steht (oder die Wahl gilt nicht mehr) */
  weg(): void;
}

/** bereit: wartet auf die Zeichenprogramme des neuen Hafens */
export function wechselbild(bereit: () => Promise<void>): Wechselbild {
  const name = el('b', {}), stand = el('span', { class: 'wb-stand' }), foto = el('img', { alt: '', decoding: 'async' }) as HTMLImageElement;
  const root = el('div', { id: 'wechselbild', role: 'status', 'aria-live': 'polite', hidden: '' }, foto,
    el('div', { class: 'wb-text' }, name, stand, el('small', {}, 'Vorschau · © OpenStreetMap-Mitwirkende (ODbL) · nicht zur Navigation')));
  let nr = 0;
  return {
    root,
    zeige(id) {
      const n = ++nr;
      name.textContent = hafenName(id); stand.textContent = `${hafenOrt(id)} · wird geladen …`;
      const bild = HAFENBILD[id]; foto.hidden = !bild; if (bild) foto.src = bild;
      if (VORSCHAU[id]) { const gross = new Image(); gross.src = VORSCHAU[id]; gross.decode().then(() => { if (n === nr) foto.src = gross.src; }, () => { /* dann bleibt das kleine */ }); }
      root.classList.remove('weg'); root.hidden = false;
    },
    baut() { stand.textContent = 'Hafen wird aufgebaut …'; },
    weg() {
      const n = ++nr;
      if (root.hidden) return;
      // erst überblenden, wenn das neue 3D-Bild wirklich gezeichnet ist
      void bereit().then(gezeichnet).then(() => { if (n !== nr) return; root.classList.add('weg'); setTimeout(() => { if (n === nr) root.hidden = true; }, 460); });
    },
  };
}
