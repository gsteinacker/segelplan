// Decksplan: das Boot von oben mit seinen Leinen, Schema wie im Lehrbuch (Vorleine nach vorn, Springs über Kreuz).
// Antippen wählt eine Leine. Nur Darstellung und Eingabe – was eine Leine gerade tut, weiß main.ts.
// Die Festpunkte liegen im Plan immer an derselben Stelle; wohin eine Leine wirklich geht, zeigt das 3D-Bild.
import type { LineId } from './harbor';
import { el } from '../ui/controls';

/** Zeichenfläche: Bug rechts, Backbord oben, Mittschiffslinie auf halber Höhe */
const B = 262, H = 146, MY = H / 2;
/** Rumpf im Bild: Mitte und Länge */
const RUMPF_X = 126, RUMPF_L = 222;
/** Klampe (x, y) und Festpunkt (x) der Leinen, für Backbord gezeichnet; Steuerbord gespiegelt */
const LAGE: Record<LineId, [number, number, number]> = {
  'achter-bb': [34.8, 52.3, 20], 'achter-stb': [34.8, 52.3, 20], achterspring: [46, 51.4, 78], achterspring2: [46, 51.4, 78],
  'mittel-bb': [121.3, 42.9, 131], 'mittel-stb': [121.3, 42.9, 131],
  vorspring: [194.6, 55.1, 184], vorspring2: [194.6, 55.1, 184], 'vor-bb': [204, 58.9, 242], 'vor-stb': [204, 58.9, 242],
  bucht: [34.8, 52.3, 104], bucht2: [34.8, 52.3, 104], buchtvorn: [204, 58.9, 157], buchtvorn2: [204, 58.9, 157], anker: [228, MY, 251], muring: [228, MY, 251], heckanker: [20, MY, 7],
};
const RAND_Y = 13;
const istBucht = (id: LineId) => id.startsWith('bucht');

export type Leinenzustand = 'bord' | 'vorgemerkt' | 'arbeit' | 'laeuft' | 'fest' | 'zug' | 'wasser' | 'schraube';
export interface PlanLeine { da: boolean; seite: 1 | -1; zustand: Leinenzustand; /** hängt durch */ lose: boolean; titel: string }
/** Wo das Land liegt, vom Boot aus */
export type Landlage = 'bb' | 'stb' | 'bug' | 'heck';
/** Person: längs und quer in Bootslängen ab der Mitte (+ = vorn, + = Backbord) */
export interface PlanPerson { farbe: string; x: number; y: number; ort: 'cockpit' | 'deck' | 'land' }

const klampe = (x: number, y: number) => `<path d="M${x - 5} ${y} H${x + 5} M${x - 1.8} ${y} V${y + 2} M${x + 1.8} ${y} V${y + 2}" />`;
const BOOT = `
  <path class="dk-schatten" transform="translate(3 5)" d="M18 57 C62 45 120 42 160 46 C204 51 236 66 251 80 C236 94 204 109 160 114 C120 118 62 115 18 103 C15 88 15 72 18 57 Z" />
  <path fill="#eef3f7" d="M18 57 C62 45 120 42 160 46 C204 51 236 66 251 80 C236 94 204 109 160 114 C120 118 62 115 18 103 C15 88 15 72 18 57 Z" />
  <path fill="#cfae80" d="M23 61 C64 50 120 47 159 51 C199 55 228 68 242 80 C228 92 199 105 159 109 C120 113 64 110 23 99 C21 87 21 73 23 61 Z" />
  <path fill="none" stroke="#a98654" stroke-width="0.7" d="M60 56 C110 50 160 52 206 68 M60 104 C110 110 160 108 206 92 M200 72 L238 80 L200 88" />
  <path fill="#f3f6f9" stroke="#9fb0be" stroke-width="0.8" d="M94 59 C130 55 168 60 192 72 C196 76 196 84 192 88 C168 100 130 105 94 101 Z" />
  <path fill="none" stroke="#24394b" stroke-width="3" stroke-linecap="round" d="M108 62 C130 60 152 63 170 69 M108 98 C130 100 152 97 170 91" />
  <path fill="#3c5568" d="M172 75 h11 v10 h-11 Z M205 76 h9 v8 h-9 Z" />
  <path fill="#22303c" d="M30 66 H88 Q91 66 91 69 V91 Q91 94 88 94 H30 Z" />
  <path fill="#b98f58" d="M34 67 H88 V73 H34 Z M34 87 H88 V93 H34 Z" />
  <ellipse class="dk-rad" cx="41" cy="80" rx="2.6" ry="10" fill="none" stroke="#eef4f8" stroke-width="1.6" />
  <path class="dk-pinne" d="M26 80 H54" stroke="#eef4f8" stroke-width="2.6" stroke-linecap="round" />
  <g class="dk-rigg"><path d="M152 80 H249" stroke="#5f7386" stroke-width="0.8" /><path d="M148 80 H62" stroke="#1d3f78" stroke-width="5" stroke-linecap="round" />
    <circle cx="148" cy="80" r="3.6" fill="#f4f8fb" stroke="#44586a" stroke-width="1.2" /></g>
  <g class="dk-besan"><path d="M50 80 H22" stroke="#1d3f78" stroke-width="4" stroke-linecap="round" /><circle cx="50" cy="80" r="2.8" fill="#f4f8fb" stroke="#44586a" stroke-width="1.2" /></g>
  <g fill="none" stroke="#33475a" stroke-width="2.2" stroke-linecap="round">${[[36, 58], [128, 48], [216, 65], [36, 102], [128, 112], [216, 95]].map(([x, y]) => klampe(x, y)).join('')}</g>`;
/** Kai längsseits (Backbord gezeichnet) bzw. Steg vor dem Bug */
const KAI = '<path fill="#62717e" d="M0 0 H262 V24 H0 Z" /><path stroke="#4f5d69" d="M52 0 V24 M105 0 V24 M157 0 V24 M210 0 V24" /><path fill="#2a3640" d="M0 24 H262 V27 H0 Z" />';
const STEG = '<path fill="#62717e" d="M246 0 H262 V146 H246 Z" /><path stroke="#4f5d69" d="M246 36 H262 M246 73 H262 M246 110 H262" /><path fill="#2a3640" d="M243 0 H246 V146 H243 Z" />';
const LAND: Record<Landlage, string> = {
  bb: KAI, stb: `<g transform="matrix(1 0 0 -1 0 ${H})">${KAI}</g>`, bug: STEG, heck: `<g transform="matrix(-1 0 0 1 ${B - 8} 0)">${STEG}</g>`,
};

function setze(e: Element, k: string, v: string) { if (e.getAttribute(k) !== v) e.setAttribute(k, v); }
const grenze = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function decksplan(ids: LineId[], waehle: (id: LineId) => void) {
  const NS = 'http://www.w3.org/2000/svg';
  const root = el('div', { class: 'dk', role: 'group', 'aria-label': 'Decksplan: Leine wählen' });
  root.innerHTML = `<svg viewBox="0 0 ${B} ${H}" preserveAspectRatio="none" aria-hidden="true"><rect class="dk-wasser" width="${B}" height="${H}" />
    ${Object.entries(LAND).map(([k, s]) => `<g class="dk-land" data-land="${k}">${s}</g>`).join('')}
    <g class="dk-boot" transform="translate(1 -2.2) scale(0.94)">${BOOT}</g><g class="dk-leinen"></g><g class="dk-crew"></g></svg>`;
  const bild = root.querySelector('svg')!, leinenG = root.querySelector('.dk-leinen')!, crewG = root.querySelector('.dk-crew')!;
  const teile = new Map<LineId, { linie: SVGPathElement; punkt: HTMLButtonElement }>();
  for (const id of ids) {
    const linie = document.createElementNS(NS, 'path');
    leinenG.append(linie);
    // die Bucht teilt sich die Klampe mit anderen Leinen: ausgebracht wird sie über einen Knopf neben dem Plan, einen Punkt hat sie erst draußen
    const punkt = el('button', { type: 'button', class: 'dk-punkt', 'data-leine': id }, el('i')) as HTMLButtonElement;
    if (id === 'anker' || id === 'heckanker') punkt.firstElementChild!.innerHTML = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1.4 V8.6 M3.2 3.4 H6.8 M1.6 5.6 C1.9 7.7 3.3 8.6 5 8.6 C6.7 8.6 8.1 7.7 8.4 5.6" /></svg>';
    punkt.addEventListener('click', () => waehle(id));
    root.append(punkt);
    teile.set(id, { linie, punkt });
  }
  /** was das Boot anders aussehen lässt */
  const boot = (o: { motor: boolean; pinne: boolean; besan: boolean }) => {
    bild.classList.toggle('mit-motor', o.motor);
    bild.classList.toggle('mit-pinne', o.pinne);
    bild.classList.toggle('mit-besan', o.besan);
  };
  const update = (leinen: Record<LineId, PlanLeine>, gewaehlt: LineId | null, land: Landlage | null, crew: PlanPerson[]) => {
    setze(bild, 'data-land', land ?? '');
    const beideVorn = leinen.anker.da && leinen.muring.da;
    for (const [id, { linie, punkt }] of teile) {
      const l = leinen[id], an = id === gewaehlt;
      const vorn = id === 'anker' || id === 'muring', mittig = vorn || id === 'heckanker';
      const [kx, ky0, fx] = LAGE[id];
      const spiegel = (y: number) => (l.seite > 0 ? y : H - y);
      const ky = spiegel(ky0), fy = !mittig ? spiegel(RAND_Y) : !vorn ? MY : MY + (beideVorn ? (id === 'anker' ? -17 : 17) : 0);
      // lose Leinen hängen durch, unter Zug sind sie gerade
      const hang = l.lose && !mittig ? 7 : 0;
      let d = `M${kx} ${ky} Q${(kx + fx) / 2 + hang} ${(ky + fy) / 2 + hang * 0.6 * l.seite} ${fx} ${fy}`;
      if (istBucht(id)) d += ` L${LAGE['mittel-bb'][0]} ${spiegel(LAGE['mittel-bb'][1])}`;
      if (l.zustand === 'wasser') d = `M${kx} ${ky} q${vorn ? 12 : 4} ${-6 * l.seite} ${vorn ? 14 : -4} ${-11 * l.seite} t10 ${-7 * l.seite}`;
      setze(linie, 'd', d);
      setze(linie, 'class', `dk-leine z-${l.zustand}${an ? ' an' : ''}`);
      setze(linie, 'display', l.da && (!istBucht(id) || an || l.zustand !== 'bord') ? '' : 'none');
      const da = l.da && (!istBucht(id) || l.zustand !== 'bord');
      if (punkt.hidden === da) punkt.hidden = !da;
      setze(punkt, 'class', `dk-punkt z-${l.zustand}${istBucht(id) ? ' bucht' : ''}`);
      setze(punkt, 'style', `left:${((fx / B) * 100).toFixed(1)}%;top:${((fy / H) * 100).toFixed(1)}%`);
      setze(punkt, 'aria-pressed', String(an));
      setze(punkt, 'aria-label', l.titel);
      setze(punkt, 'title', l.titel);
    }
    while (crewG.childElementCount > crew.length) crewG.lastElementChild!.remove();
    crew.forEach((c, i) => {
      let g = crewG.children[i] as SVGGElement | undefined;
      if (!g) {
        g = document.createElementNS(NS, 'g');
        g.innerHTML = '<circle r="5.5" /><circle class="kopf" r="2.2" />';
        crewG.append(g);
      }
      let x = RUMPF_X + c.x * RUMPF_L, y = MY - c.y * RUMPF_L;
      if (c.ort === 'land') {
        x = land === 'bug' ? 254 : land === 'heck' ? 7 : grenze(x, 8, B - 8);
        y = land === 'bb' ? 13 : land === 'stb' ? H - 13 : grenze(y, 8, H - 8);
      } else {
        // an der Reling: nach vorn läuft der Rumpf zu
        const halb = 27 * (1 - Math.pow(grenze((x - 150) / 88, 0, 1), 1.6)), quer = c.ort === 'cockpit' ? 10 : Math.max(2, halb);
        y = MY - Math.sign(c.y) * quer;
      }
      setze(g, 'style', `fill:${c.farbe};transform:translate(${x.toFixed(0)}px,${y.toFixed(0)}px)`);
    });
  };
  return { root, boot, update };
}
