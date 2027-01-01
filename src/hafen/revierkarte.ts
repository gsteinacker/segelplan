// Revierkarten (ADR 0034): Namen, Lagen und Beschriftung der Häfen auf der Übersichtskarte ihres Reviers. Karten und Lagen:
// src/hafen/reviere.json aus scripts/import-reviere.ts, erst bei Bedarf geladen.
import { ERFUNDEN, PLANS, sichtbar } from './plans';

export interface Revier { id: string; name: string; land: string; bbox: [number, number, number, number]; breit: number; hoch: number; kueste: string; seen: string; haefen: Record<string, [number, number]> }
export const LAND: Record<string, string> = { DK: 'Dänemark', DE: 'Deutschland', NL: 'Niederlande', HR: 'Kroatien', SE: 'Schweden' };

const plan = (id: string) => PLANS.find((p) => p.id === id);
/** Liegeplätze desselben Hafens (Schalter „liegeplaetze“), sonst leer */
export const liegeplaetze = (id: string) => { const h = plan(id)?.liegeplatz?.hafen; return h ? PLANS.filter((p) => p.liegeplatz?.hafen === h) : []; };
/** weiterer Liegeplatz eines Hafens: steht nicht eigens in Listen und Karten */
/** nicht eigens aufführen: Liegeplatz eines anderen Hafens, oder der Hafen steckt hinter einem ausgeschalteten Schalter */
export const nebenplatz = (id: string) => !sichtbar(id) || liegeplaetze(id).some((p) => p.id === id && p.liegeplatz!.hafen !== id);
/** Häfen, deren Liegeplätze man nicht wählt, sondern deren Kais als eigene Aufgaben unter „Üben“ stehen (F9b) */
// Nicht dabei: Lemmer (die Schleuse im Ort) und Bremerhaven (Stromkaje, nur freies Fahren). Diese Plätze erreicht man nur über die Wahl
const KAI_HAEFEN = ['flensburg', 'svendborg', 'faaborg', 'middelfart', 'medemblik'];
export const kaiAufgaben = (id: string) => KAI_HAEFEN.includes(plan(id)?.liegeplatz?.hafen ?? '') && liegeplaetze(id).length > 1;
/** Kai der Aufgaben „längsseits“, „ablegen“ und „Päckchen“ an diesem Liegeplatz, z. B. „an der Schiffbrücke vor der Altstadt“ */
export const kaiText = (id: string) => plan(id)?.quayText ?? '';
export const hafenName = (id: string) => ERFUNDEN.find(([k]) => k === id)?.[1] ?? (liegeplaetze(id).length ? plan(id)!.name.replace(/ \(.*\)$/, '') : plan(id)?.name) ?? id;
export const hafenOrt = (id: string) => { const p = PLANS.find((q) => q.id === id); return p ? LAND[p.land ?? 'DK'] ?? p.land! : 'erfunden, zum Üben'; };
export const istBucht = (id: string) => /\(Ankerbucht\)/.test(hafenName(id));

export const ladeReviere = async () => (await import('./reviere.json')).default as unknown as Revier[];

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
