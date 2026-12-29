// Einstellungen im Menü ☰, gemerkt im Browser (Auswahl des Eigners vom 2026-12-29: alles an einem Ort). Jede Zeile ist ein Knopf und schaltet um
import { el } from '../ui/controls';

/** An/aus-Werte mit Voreinstellung „an“; gespeichert wird nur Abweichendes */
const NAMEN = { segelzeit: 'hafen.segelzeit', verkehr: 'hafen.verkehr', scherze: 'hafen.scherze', fluchen: 'hafen.fluchen' } as const;
export type Einstellung = keyof typeof NAMEN;
const lies = (k: string) => { try { return localStorage.getItem(k) !== 'aus'; } catch { return true; } };
const stand = Object.fromEntries((Object.keys(NAMEN) as Einstellung[]).map((k) => [k, lies(NAMEN[k])])) as Record<Einstellung, boolean>;
export const eingestellt = (e: Einstellung): boolean => stand[e];
function setze(e: Einstellung, an: boolean) { stand[e] = an; try { if (an) localStorage.removeItem(NAMEN[e]); else localStorage.setItem(NAMEN[e], 'aus'); } catch { /* gilt dann nur für diesen Besuch */ } }

/** Zeile im Menü: links der Name, rechts der Wert; `wert` neu lesen mit dem zurückgegebenen `zeige` */
export function zeile(name: string, titel: string, wert: () => string, tu: () => void, id = ''): { knopf: HTMLButtonElement; zeige: () => void } {
  const b = el('b', {}), knopf = el('button', { type: 'button', class: 'einst', title: titel }, el('span', {}, name), b); if (id) knopf.id = id;
  const zeige = () => { b.textContent = wert(); };
  knopf.addEventListener('click', () => { tu(); zeige(); }); zeige();
  return { knopf, zeige };
}
/** Zeile für einen der gespeicherten An/aus-Werte */
export const schalterzeile = (e: Einstellung, name: string, titel: string, [an, aus]: [string, string] = ['an', 'aus'], danach = () => {}) =>
  zeile(name, titel, () => (stand[e] ? an : aus), () => { setze(e, !stand[e]); danach(); }, `einst-${e}`).knopf;
