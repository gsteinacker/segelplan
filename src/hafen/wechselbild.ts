// Zwischenbild beim Hafenwechsel vor dem Start: Sofort nach der Wahl stehen Name und Lage des neuen Hafens da (Revierkarte), sobald seine Daten geladen
// sind, der Hafenplan. So bleibt nicht der alte Hafen im Bild, während der neue lädt und die 3D-Szene entsteht.
import { el } from '../ui/controls';
import type { Harbor } from './harbor';
import { hafenplan, type Hafenplan, type PlanOptionen } from './hafenplan';
import { hafenName, hafenOrt, lagekarte } from './revierkarte';

/** Wartet, bis der Browser gezeichnet hat; im verdeckten Reiter gibt es keine Bilder, dort geht es nach einer Viertelsekunde weiter */
export const gezeichnet = () => new Promise<void>((f) => { requestAnimationFrame(() => requestAnimationFrame(() => f())); setTimeout(f, 250); });

export interface Wechselbild {
  root: HTMLElement;
  /** Hafen gewählt: Name und Lage zeigen */
  zeige(id: string): void;
  /** Daten sind da: Hafenplan zeigen */
  plan(h: Harbor, tiefgang: number): void;
  /** Hafen steht (oder die Wahl gilt nicht mehr) */
  weg(): void;
}

/** unten: Höhe, die die Startleiste verdeckt (px) */
export function wechselbild(unten: () => number): Wechselbild {
  const name = el('b', {}), stand = el('span', { class: 'wb-stand' }), karte = el('div', { class: 'wb-karte' });
  const root = el('div', { id: 'wechselbild', role: 'status', 'aria-live': 'polite', hidden: '' }, el('div', { class: 'wb-text' }, name, stand), karte);
  let nr = 0, skizze: Hafenplan | null = null;
  const opt: PlanOptionen = { id: 'wechselplan', male: () => {} };
  /** Höhe, die zwischen Kopfzeile, Namen und Startleiste für die Karte bleibt (px); auf dem Handy oft zu wenig, dann stehen nur Name und Stand da */
  const platz = () => window.innerHeight - unten() - 64 - 24 - 12 - 60;
  return {
    root,
    zeige(id) {
      const n = ++nr;
      name.textContent = hafenName(id); stand.textContent = `${hafenOrt(id)} · wird geladen …`;
      karte.replaceChildren();
      root.style.setProperty('--wb-unten', `${unten()}px`); root.style.setProperty('--wb-hoch', `${platz() - 24}px`);
      karte.hidden = platz() < (document.body.classList.contains('mit-startbild') ? 170 : 90);
      root.classList.remove('weg'); root.hidden = false;
      void lagekarte(id).then((k) => { if (k && n === nr && !karte.firstChild) karte.replaceChildren(k); }, () => { /* ohne Karte bleibt der Name */ });
    },
    plan(h, tiefgang) {
      stand.textContent = 'Hafen wird aufgebaut …';
      if (karte.hidden) return;
      opt.maxHoehe = Math.max(60, platz() - 70) / window.innerHeight; // darunter noch Quelle und „nicht zur Navigation“
      skizze ??= hafenplan(undefined, opt);
      karte.replaceChildren(skizze.root);
      skizze.setHafen(h, tiefgang); skizze.umschalten(true); skizze.male();
    },
    weg() {
      const n = ++nr;
      if (root.hidden) return;
      // erst ausblenden, wenn das neue 3D-Bild wirklich gezeichnet ist
      void gezeichnet().then(() => { if (n !== nr) return; root.classList.add('weg'); setTimeout(() => { if (n === nr) root.hidden = true; }, 260); });
    },
  };
}
