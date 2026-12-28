// Revierkarten (ADR 0034): Namen, Lagen und Beschriftung der Häfen auf der Übersichtskarte ihres Reviers. Karten und Lagen:
// src/hafen/reviere.json aus scripts/import-reviere.ts, erst bei Bedarf geladen.
import { el } from '../ui/controls';
import { ERFUNDEN, PLANS } from './plans';

export interface Revier { id: string; name: string; land: string; bbox: [number, number, number, number]; breit: number; hoch: number; kueste: string; seen: string; haefen: Record<string, [number, number]> }
export const LAND: Record<string, string> = { DK: 'Dänemark', DE: 'Deutschland', NL: 'Niederlande', HR: 'Kroatien' };

export const hafenName = (id: string) => ERFUNDEN.find(([k]) => k === id)?.[1] ?? PLANS.find((p) => p.id === id)?.name ?? id;
export const hafenOrt = (id: string) => { const p = PLANS.find((q) => q.id === id); return p ? LAND[p.land ?? 'DK'] ?? p.land! : 'erfunden, zum Üben'; };
export const istBucht = (id: string) => /\(Ankerbucht\)/.test(hafenName(id));

export const ladeReviere = async () => (await import('./reviere.json')).default as unknown as Revier[];

/** Kleine Karte des Reviers mit nur diesem Hafen (Zwischenbild beim Hafenwechsel); null, wenn er auf keiner Karte liegt */
export async function lagekarte(id: string): Promise<HTMLElement | null> {
  const r = (await ladeReviere()).find((x) => x.haefen[id]); if (!r) return null;
  const [s, w, n, e] = r.bbox, [lon, lat] = r.haefen[id], punkt = el('div', { class: 'rk-punkt an' }, el('i'));
  punkt.style.left = `${((lon - w) / (e - w)) * 100}%`; punkt.style.top = `${((n - lat) / (n - s)) * 100}%`;
  const blatt = el('div', { class: 'rk-blatt', html: `<svg viewBox="0 0 ${r.breit} ${r.hoch}" aria-hidden="true"><path class="rk-land" d="${r.kueste}"/><path class="rk-see" fill-rule="evenodd" d="${r.seen}"/></svg>` });
  blatt.append(punkt);
  const k = el('div', { class: 'wb-lage' }, blatt, el('p', { class: 'wb-quelle' }, `${r.name} · Küste © OpenStreetMap-Mitwirkende (ODbL), vereinfacht. Nicht zur Navigation.`));
  k.style.setProperty('--rk-form', `${r.breit} / ${r.hoch}`); k.style.setProperty('--rk-zahl', String(r.breit / r.hoch));
  return k;
}

/** Namen so um die Punkte setzen, dass sie weder einander noch fremde Punkte verdecken; geht es nicht, steht der Name nur in der Liste */
export function beschrifte(blatt: HTMLElement) {
  const B = blatt.getBoundingClientRect(); if (!B.width) return;
  type K = [number, number, number, number];
  const punkte = [...blatt.querySelectorAll<HTMLElement>('.rk-punkt')].map((el) => { const q = el.querySelector('i')!.getBoundingClientRect(); return { el, x: q.x + q.width / 2 - B.x, y: q.y + q.height / 2 - B.y }; });
  const belegt: K[] = punkte.map(({ x, y }) => [x - 6, y - 6, x + 6, y + 6]);
  // die Wahl zuerst, damit ihr Name sicher steht
  punkte.sort((a, b) => Number(b.el.classList.contains('an')) - Number(a.el.classList.contains('an')));
  for (const { el: p, x, y } of punkte) {
    const t = p.querySelector('span')!, b = t.offsetWidth, h = t.offsetHeight;
    const lagen: [number, number][] = [[10, -h / 2], [-10 - b, -h / 2], [-b / 2, -10 - h], [-b / 2, 10], [8, -h - 3], [8, 3], [-8 - b, -h - 3], [-8 - b, 3], [10, h * 0.6], [10, -h * 1.6], [-10 - b, h * 0.6], [-10 - b, -h * 1.6]];
    const frei = lagen.find(([dx, dy]) => {
      const k: K = [x + dx, y + dy, x + dx + b, y + dy + h];
      return k[0] > 2 && k[1] > 2 && k[2] < B.width - 2 && k[3] < B.height - 2 && !belegt.some((q) => k[0] < q[2] && k[2] > q[0] && k[1] < q[3] && k[3] > q[1]);
    });
    p.classList.toggle('ohne', !frei);
    const [dx, dy] = frei ?? lagen[0];
    t.style.transform = `translate(${dx}px, ${dy}px)`;
    if (frei) belegt.push([x + dx, y + dy, x + dx + b, y + dy + h]);
  }
}
