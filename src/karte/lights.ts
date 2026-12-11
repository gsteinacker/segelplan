// Leuchtfeuerverzeichnis des Reviers, aus denselben Daten wie die Karte erzeugt (OSM/OpenSeaMap-Tags).
// Aufbau wie ein gedrucktes Verzeichnis (laufende Nummer, Name und Lage, Position, Kennung, Feuerhöhe,
// Tragweite, Bauwerk, Sektoren), aber ausdrücklich als Übungsunterlage gekennzeichnet.
import { colAbbr, fmtLat, fmtLon, lightLabel, type ChartData, type Mark } from './chart';
import { el } from '../ui/controls';

export interface LightEntry { no: number; mark: Mark; title: string }

const D2R = Math.PI / 180;

/** Kimmabstand (sm) bei Augeshöhe h (m) mit normaler Refraktion: 2,075 · √h – Faustformel der Navigationstafeln */
export const kimm = (h: number) => 2.075 * Math.sqrt(h);
/** geografische Sichtweite eines Feuers der Höhe H für ein Auge in Höhe A (sm, eine Nachkommastelle) */
export const geoSicht = (H: number, A: number) => Math.round((kimm(H) + kimm(A)) * 10) / 10;
const TAB_H = [5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 100];
const TAB_A = [1, 2, 2.5, 3, 4, 5];

export function lightEntries(data: ChartData): LightEntry[] {
  const towns = data.places.filter((p) => p.kind === 'town' || p.kind === 'village' || p.kind === 'island');
  const nearest = (m: Mark) => {
    let best: string | null = null, bd = 5;
    for (const p of towns) {
      const d = Math.hypot((p.lat - m.lat) * 111, (p.lon - m.lon) * 111 * Math.cos(m.lat * D2R));
      if (d < bd) { bd = d; best = p.name; }
    }
    return best;
  };
  const list = data.marks.filter((m) => m.light && !m.type.startsWith('buoy'));
  // grob von Nord nach Süd und West nach Ost in Streifen von 3′, wie ein Verzeichnis die Küste abläuft
  list.sort((a, b) => Math.round(b.lat * 20) - Math.round(a.lat * 20) || a.lon - b.lon);
  return list.map((m, i) => {
    const near = nearest(m);
    const kind = structure(m);
    const title = m.name ? m.name : near ? `${near}, ${kind}` : kind;
    return { no: 101 + i, mark: m, title };
  });
}

function structure(m: Mark): string {
  const l = m.light!;
  if (m.type === 'light_major') return 'Leuchtturm';
  if (l.category === 'front' || m.cat === 'leading' && l.category !== 'rear') return 'Richtfeuer, Unterfeuer';
  if (l.category === 'rear') return 'Richtfeuer, Oberfeuer';
  if (l.category === 'directional') return 'Leitfeuer';
  if (m.type === 'landmark') return m.cat === 'tower' ? 'Turm' : m.cat === 'chimney' ? 'Schornstein' : 'Landmarke';
  if (m.type.startsWith('beacon')) return 'Bake';
  return 'Feuer';
}

const sectorsText = (m: Mark) => {
  const sc = (m.light!.sectors ?? []).filter((s) => !(s.start === 0 && s.end === 360) && s.start !== undefined && s.end !== undefined);
  if (!sc.length) return '';
  const d = (v: number) => `${String(Math.round(v * 10) / 10).replace('.', ',').padStart(3, '0')}°`;
  return sc.map((s) => `${(s.colour ?? '').split(';').map(colAbbr).join('')} ${d(s.start!)}–${d(s.end!)}`).join(', ');
};

/** Das aufgeschlagene Heft; onPick zeigt ein Feuer auf der Karte */
export function lightBook(data: ChartData, entries: LightEntry[], onPick: (e: LightEntry) => void): { root: HTMLElement; highlight: (m: Mark) => void } {
  const rows = new Map<Mark, HTMLElement>();
  const tbody = el('tbody');
  for (const e of entries) {
    const l = e.mark.light!;
    const ranges = [...new Set((l.sectors ?? []).map((s) => s.range).filter(Boolean))] as number[];
    const range = ranges.length > 1 ? `${Math.max(...ranges)}–${Math.min(...ranges)}` : l.range ? String(l.range) : '';
    const tr = el('tr', {},
      el('td', { class: 'no' }, String(e.no)),
      el('td', { class: 'name' }, el('b', {}, e.title), el('div', { class: 'pos' }, `${fmtLat(e.mark.lat)}  ${fmtLon(e.mark.lon)}`)),
      el('td', { class: 'char' }, lightLabel(l, false)),
      el('td', { class: 'num' }, l.height ? String(Math.round(l.height)) : ''),
      el('td', { class: 'num' }, range),
      el('td', { class: 'rem' }, structure(e.mark), sectorsText(e.mark) ? el('div', {}, sectorsText(e.mark)) : null),
    );
    tr.addEventListener('click', () => onPick(e));
    rows.set(e.mark, tr);
    tbody.append(tr);
  }
  const root = el('div', { class: 'book' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, 'Leuchtfeuerverzeichnis'),
      el('div', { class: 'book-sub' }, `${data.name} · Kartentisch-Übungsausgabe`),
    ),
    el('div', { class: 'book-note' }, 'Zusammengestellt aus OpenStreetMap/OpenSeaMap. Nicht amtlich, nicht zur Navigation. Sektorgrenzen von See aus gepeilt, rechtweisend. Höhe in m über mittlerem Wasserstand, Tragweite in sm.'),
    el('table', { class: 'lights' },
      el('thead', {}, el('tr', {},
        el('th', {}, 'Nr.'), el('th', {}, 'Name · Position'), el('th', {}, 'Kennung'), el('th', {}, 'Höhe m'), el('th', {}, 'Trw. sm'), el('th', {}, 'Bauwerk · Sektoren'))),
      tbody),
    el('div', { class: 'book-legend' },
      el('b', {}, 'Kennungen'), ' F fest · Fl Blitz · LFl langer Blitz · Q Funkel · VQ schnelles Funkel · Oc unterbrochen · Iso Gleichtakt · Mo Morse · (2) Gruppe · W weiß, R rot, G grün, Y gelb · 5s Wiederkehr'),
    el('div', { class: 'book-legend', id: 'lf-kimm' },
      el('b', {}, 'Geografische Sichtweite (sm)'), ' – ab welchem Abstand ein Feuer über der Kimm auftaucht, nach Feuerhöhe (Zeilen, m) und Augeshöhe (Spalten, m); mit normaler Refraktion, 2,075 · (√H + √A). Zu sehen ist das Feuer erst, wenn es auch hell genug ist: höchstens bis zur Tragweite.',
      el('table', { class: 'lights lf-kimm' },
        el('thead', {}, el('tr', {}, el('th', {}, 'H \\ A'), ...TAB_A.map((a) => el('th', {}, String(a).replace('.', ','))))),
        el('tbody', {}, ...TAB_H.map((h) => el('tr', {}, el('td', { class: 'num' }, el('b', {}, String(h))), ...TAB_A.map((a) => el('td', { class: 'num' }, geoSicht(h, a).toFixed(1).replace('.', ',')))))))),
  );
  const highlight = (m: Mark) => {
    for (const r of rows.values()) r.classList.remove('hl');
    const r = rows.get(m); if (!r) return;
    r.classList.add('hl'); r.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  return { root, highlight };
}
