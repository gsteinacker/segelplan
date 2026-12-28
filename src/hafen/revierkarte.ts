// Hafenwahl auf Revierkarten statt in einer langen Liste (ADR 0034). Je Revier eine Übersichtskarte mit den Häfen als
// Punkten, daneben dieselben Häfen als Liste. Karten und Lagen: src/hafen/reviere.json aus scripts/import-reviere.ts, erst beim Öffnen geladen.
import { el } from '../ui/controls';
import { ERFUNDEN, PLANS } from './plans';

interface Revier { id: string; name: string; land: string; bbox: [number, number, number, number]; breit: number; hoch: number; kueste: string; seen: string; haefen: Record<string, [number, number]> }
const LAND: Record<string, string> = { DK: 'Dänemark', DE: 'Deutschland', NL: 'Niederlande', HR: 'Kroatien' };

export const hafenName = (id: string) => ERFUNDEN.find(([k]) => k === id)?.[1] ?? PLANS.find((p) => p.id === id)?.name ?? id;
export const hafenOrt = (id: string) => { const p = PLANS.find((q) => q.id === id); return p ? LAND[p.land ?? 'DK'] ?? p.land! : 'erfunden, zum Üben'; };
const istBucht = (id: string) => /\(Ankerbucht\)/.test(hafenName(id));

const ladeReviere = async () => (await import('./reviere.json')).default as unknown as Revier[];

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

export function revierkarte(o: { waehle: (id: string) => void; zu: () => void }) {
  const zu = el('button', { type: 'button', class: 'ghost ue-zu', 'aria-label': 'Auswahl schließen' }, '✕');
  zu.addEventListener('click', () => o.zu());
  const reiter = el('div', { class: 'rk-reiter' }), karte = el('div', { class: 'rk-karte' }), liste = el('div', { class: 'rk-liste' });
  const root = el('div', { class: 'panel', id: 'revierkarte', role: 'dialog', 'aria-label': 'Hafen wählen' },
    el('div', { class: 'ue-kopf' }, el('b', {}, 'Wo willst du fahren?'), zu), reiter, el('div', { class: 'rk-inhalt' }, liste, karte),
    el('p', { class: 'rk-quelle' }, 'Küste © OpenStreetMap-Mitwirkende (ODbL), vereinfacht. Nicht zur Navigation.'));
  root.hidden = true;
  let reviere: Revier[] = [], offen = '', gewaehlt = '';

  const knopf = (id: string, cls: string, ...inhalt: (Node | string)[]) => {
    const b = el('button', { type: 'button', class: `${cls}${id === gewaehlt ? ' an' : ''}`, 'data-hafen': id, 'aria-pressed': String(id === gewaehlt) }, ...inhalt);
    b.addEventListener('click', () => o.waehle(id));
    // Punkt und Listeneintrag gehören zusammen: beide leuchten
    const zeige = (an: boolean) => root.querySelectorAll(`[data-hafen="${id}"]`).forEach((x) => x.classList.toggle('zeigt', an));
    for (const e of ['pointerenter', 'focus']) b.addEventListener(e, () => zeige(true));
    for (const e of ['pointerleave', 'blur']) b.addEventListener(e, () => zeige(false));
    return b;
  };

  function zeichne() {
    const r = reviere.find((x) => x.id === offen);
    reiter.replaceChildren(...ERFUNDEN.map(([id, name]) => knopf(id, 'rk-tab rk-uebung', name)), ...reviere.map((x) => {
      const b = el('button', { type: 'button', class: `rk-tab${x === r ? ' offen' : ''}`, 'aria-pressed': String(x === r), title: LAND[x.land] }, x.name, el('span', { class: 'rk-zahl' }, String(Object.keys(x.haefen).length)));
      b.addEventListener('click', () => { offen = x.id; zeichne(); reiter.querySelector<HTMLElement>('.offen')?.focus({ preventScroll: true }); });
      return b;
    }));
    if (!r) { karte.replaceChildren(); return; }
    const ids = Object.keys(r.haefen).sort((a, b) => Number(istBucht(a)) - Number(istBucht(b)) || hafenName(a).localeCompare(hafenName(b), 'de'));
    liste.replaceChildren(...ids.map((id) => knopf(id, `rk-eintrag${istBucht(id) ? ' bucht' : ''}`, hafenName(id).replace(' (Ankerbucht)', ''), ...(istBucht(id) ? [el('span', { class: 'rk-art' }, 'Ankerbucht')] : []))));
    const [s, w, n, e] = r.bbox;
    // Höhe folgt dem Bild: Die Karte wird eingepasst, die Punkte liegen in Prozent darauf
    karte.style.setProperty('--rk-form', `${r.breit} / ${r.hoch}`);
    karte.style.setProperty('--rk-zahl', String(r.breit / r.hoch));
    const blatt = el('div', { class: 'rk-blatt', html: `<svg viewBox="0 0 ${r.breit} ${r.hoch}" aria-hidden="true"><path class="rk-land" d="${r.kueste}"/><path class="rk-see" fill-rule="evenodd" d="${r.seen}"/></svg>` });
    const orte: [number, number][] = [];
    for (const id of ids) {
      const [lon, lat] = r.haefen[id], p = knopf(id, `rk-punkt${istBucht(id) ? ' bucht' : ''}`, el('i'), el('span', {}, hafenName(id).replace(' (Ankerbucht)', '')));
      p.tabIndex = -1; // mit der Tastatur wählt man in der Liste
      // Häfen am selben Ort (alter Hafen und Marina) nebeneinander, sonst deckte ein Punkt den anderen zu
      let x = ((lon - w) / (e - w)) * 100; const y = ((n - lat) / (n - s)) * 100, form = r.hoch / r.breit;
      while (orte.some(([a, b]) => Math.hypot(a - x, (b - y) * form) < 1.3)) x += 0.7;
      orte.push([x, y]); p.style.left = `${x}%`; p.style.top = `${y}%`;
      blatt.append(p);
    }
    karte.replaceChildren(blatt);
    beschrifte(blatt);
  }

  /** Namen so um die Punkte setzen, dass sie weder einander noch fremde Punkte verdecken; geht es nicht, steht der Name nur in der Liste */
  function beschrifte(blatt: HTMLElement) {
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
  new ResizeObserver(() => { const b = karte.querySelector<HTMLElement>('.rk-blatt'); if (b) beschrifte(b); }).observe(karte);

  return {
    root,
    async oeffne(hafen: string) {
      gewaehlt = hafen; root.hidden = false;
      if (!reviere.length) {
        liste.textContent = 'Karten werden geladen …';
        try { reviere = await ladeReviere(); }
        catch { liste.textContent = 'Die Karten ließen sich nicht laden. Bitte prüfe die Verbindung und öffne die Auswahl noch einmal.'; return; }
      }
      offen = reviere.find((r) => r.haefen[hafen])?.id ?? (offen || reviere[0].id);
      zeichne();
      if (!root.hidden) (root.querySelector<HTMLElement>('.rk-eintrag.an, .rk-uebung.an') ?? zu).focus({ preventScroll: true });
    },
  };
}
