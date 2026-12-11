// Bücherschapp im Gezeitenrevier: Tidenkalender Helgoland, Gezeitenunterschiede der Anschlussorte, Stromatlas
// und ein Spickzettel zur Gezeitenrechnung. Alles aus dem Gezeitenmodell (src/physics/tide.ts) – nicht amtlich.
import { el } from '../ui/controls';
import { s, type ChartData } from './chart';
import {
  extremes, heightDiffs, helgoland, moonElongation, NEAP, STATIONS, streamField, type Extreme,
} from '../physics/tide';
import { rautenTabelle, stundeText, type Raute } from './stromrauten';

const MEZ = 3600e3;
const pad = (n: number) => String(n).padStart(2, '0');
/** Uhrzeit (MEZ) eines Zeitpunkts (ms UTC) als hh:mm */
export const fmtMez = (t: number) => { const d = new Date(t + MEZ); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
export const fmtH = (h: number) => h.toFixed(1).replace('.', ',');
const fmtDiff = (min: number) => `${min < 0 ? '−' : '+'}${Math.floor(Math.abs(min) / 60)}:${pad(Math.round(Math.abs(min) % 60))}`;
const fmtSignedM = (m: number) => `${m < 0 ? '−' : '+'}${Math.abs(m).toFixed(1).replace('.', ',')}`;
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const DAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

/** Hoch- und Niedrigwasser Helgoland eines MEZ-Tages */
export function tidesOfDay(y: number, m: number, d: number): Extreme[] {
  const t0 = Date.UTC(y, m, d) - MEZ;
  return extremes(helgoland, t0, t0 + 86400e3);
}

/** Mondphasen eines Monats: Tag (1…) → Zeichen */
function moonPhases(y: number, m: number): Map<number, string> {
  const out = new Map<number, string>(), sym = ['●', '◐', '○', '◑'];
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  for (let d = 1; d <= days; d++) {
    const a = moonElongation(Date.UTC(y, m, d) - MEZ), b = moonElongation(Date.UTC(y, m, d + 1) - MEZ);
    for (let q = 0; q < 4; q++) { const tgt = q * 90, da = (a - tgt + 360) % 360, db = (b - tgt + 360) % 360; if (da > 300 && db < 60) out.set(d, sym[q]); }
  }
  return out;
}

export function tideCalendarBook(): HTMLElement {
  const now = new Date();
  const st = { y: now.getFullYear(), m: now.getMonth() };
  const body = el('div', {});
  const title = el('b', { class: 'tk-month' }, '');
  const nav = (dm: number) => { st.m += dm; if (st.m < 0) { st.m = 11; st.y--; } if (st.m > 11) { st.m = 0; st.y++; } render(); };
  const prev = el('button', { type: 'button', class: 'chip' }, '‹'), next = el('button', { type: 'button', class: 'chip' }, '›');
  prev.addEventListener('click', () => nav(-1)); next.addEventListener('click', () => nav(1));
  function render() {
    title.textContent = `${MONTHS[st.m]} ${st.y}`;
    const phases = moonPhases(st.y, st.m), days = new Date(Date.UTC(st.y, st.m + 1, 0)).getUTCDate();
    const rows: HTMLElement[] = [];
    for (let d = 1; d <= days; d++) {
      const ex = tidesOfDay(st.y, st.m, d), wd = new Date(Date.UTC(st.y, st.m, d)).getUTCDay();
      const cells = ex.map((e) => el('td', { class: e.hw ? 'tk-hw' : 'tk-nw' }, el('span', { class: 'tk-kind' }, e.hw ? 'HW ' : 'NW '), fmtMez(e.t), el('span', { class: 'tk-h' }, ` ${fmtH(e.h)}`)));
      while (cells.length < 4) cells.push(el('td', {}, ''));
      rows.push(el('tr', { class: wd === 0 ? 'tk-sun' : '' }, el('td', { class: 'tk-d' }, `${d}`), el('td', { class: 'tk-wd' }, DAYS[wd]), el('td', { class: 'tk-moon' }, phases.get(d) ?? ''), ...cells));
    }
    body.replaceChildren(el('table', { class: 'lights tk' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Tag'), el('th', {}, ''), el('th', {}, 'Mond'), el('th', { colspan: '4' }, 'Zeit (MEZ) und Höhe über SKN (m)'))),
      el('tbody', {}, ...rows)));
  }
  render();
  return el('div', { class: 'book tide-book' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, 'Gezeitenkalender Helgoland'),
      el('div', { class: 'book-sub' }, 'Bezugsort für die Deutsche Bucht · Hoch- und Niedrigwasser · Kartentisch-Übungsausgabe')),
    el('div', { class: 'book-note' }, 'Modell: aus einer Gezeitenrechnung mit gerundeten Teiltiden, nicht die amtlichen Gezeitentafeln des BSH – nicht zur Navigation. Zeiten in MEZ: während der Sommerzeit (MESZ) eine Stunde addieren! Höhen in m über Seekartennull (SKN). Wetter (Windstau) ist nicht enthalten. ● Neumond ◐ erstes Viertel ○ Vollmond ◑ letztes Viertel – rund zwei Tage danach ist Springzeit, etwa eine Woche später Nippzeit.'),
    el('div', { class: 'tk-nav' }, prev, title, next),
    body);
}

export function differencesBook(): HTMLElement {
  const H = STATIONS[0];
  const rows = STATIONS.filter((x) => !x.hidden && x !== H).map((x) => {
    const { dHWH, dNWH } = heightDiffs(x.hub);
    return el('tr', {},
      el('td', { class: 'name' }, el('b', {}, x.name)),
      el('td', { class: 'num' }, fmtDiff(x.dHW)), el('td', { class: 'num' }, fmtDiff(x.dNW)),
      el('td', { class: 'num' }, fmtSignedM(dHWH)), el('td', { class: 'num' }, fmtSignedM(dNWH)),
      el('td', { class: 'num' }, fmtH(x.hub)));
  });
  return el('div', { class: 'book tide-book' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, 'Gezeitenunterschiede'),
      el('div', { class: 'book-sub' }, 'Anschlussorte der Deutschen Bucht · Bezugsort Helgoland')),
    el('div', { class: 'book-note' }, 'Modell mit gerundeten Richtwerten, nicht die amtlichen Unterschiede (Gezeitentafeln Teil II) – nicht zur Navigation. Zeitunterschied zur HW- bzw. NW-Zeit von Helgoland addieren, Höhenunterschied zur HW- bzw. NW-Höhe von Helgoland.'),
    el('table', { class: 'lights' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Ort'), el('th', {}, 'Zeit HW (h:min)'), el('th', {}, 'Zeit NW'), el('th', {}, 'Höhe HW (m)'), el('th', {}, 'Höhe NW'), el('th', {}, 'mittl. Tidenhub'))),
      el('tbody', {}, el('tr', {}, el('td', { class: 'name' }, el('b', {}, 'Helgoland (Bezugsort)')), el('td', { class: 'num' }, '0:00'), el('td', { class: 'num' }, '0:00'), el('td', { class: 'num' }, '0,0'), el('td', { class: 'num' }, '0,0'), el('td', { class: 'num' }, fmtH(H.hub))), ...rows)),
    el('div', { class: 'book-legend' }, 'Beispiel: HW Helgoland 12:28 MEZ, 3,2 m. Cuxhaven: Zeit HW +1:15 → 13:43 MEZ; Höhe HW +0,5 m → 3,7 m über SKN. Im Sommer: 14:43 MESZ.'));
}

/** Stromatlas: je Stunde vor bzw. nach HW Helgoland eine Übersichtskarte mit Strompfeilen */
export function streamAtlasBook(data: ChartData, water: (lon: number, lat: number) => boolean): HTMLElement {
  const [S, W, N, E] = data.bbox, k = Math.cos(((S + N) / 2) * Math.PI / 180);
  const VW = 460, sc = VW / ((E - W) * k), VH = (N - S) * sc;
  const X = (lon: number) => (lon - W) * k * sc, Y = (lat: number) => (N - lat) * sc;
  // Küste ausgedünnt (höchstens etwa 6000 Punkte)
  const total = data.land.reduce((a, p) => a + p.length / 2, 0), step = Math.max(1, Math.ceil(total / 6000));
  let landD = '';
  for (const flat of data.land) {
    const pts: string[] = [];
    for (let i = 0; i < flat.length; i += 2 * step) pts.push(`${X(flat[i]).toFixed(1)} ${Y(flat[i + 1]).toFixed(1)}`);
    if (pts.length > 2) landD += `M${pts.join('L')}Z`;
  }
  // Pfeilraster: Abstand je nach Kartengröße
  const span = Math.max(E - W, (N - S) / k), gstep = span / 14;
  const grid: [number, number][] = [];
  for (let lat = S + gstep * k * 0.5; lat < N; lat += gstep * k) for (let lon = W + gstep * 0.5; lon < E; lon += gstep) if (water(lon, lat)) grid.push([lon, lat]);
  const body = el('div', {});
  const sel = el('select', { class: 'sa-hour' }, ...Array.from({ length: 13 }, (_, i) => i - 6).map((h) => el('option', { value: String(h) }, h === 0 ? 'HW Helgoland' : `${Math.abs(h)} h ${h < 0 ? 'vor' : 'nach'} HW Helgoland`)));
  sel.value = '0';
  const render = () => {
    const h = Number(sel.value);
    const svg = s('svg', { viewBox: `0 0 ${VW} ${VH.toFixed(0)}`, class: 'sa-map' });
    svg.append(s('rect', { x: 0, y: 0, width: VW, height: VH.toFixed(0), fill: '#eef5f8' }), s('path', { d: landD, fill: '#efd998', stroke: '#5e4b26', 'stroke-width': 0.5, 'fill-rule': 'evenodd' }));
    for (const [lon, lat] of grid) {
      const sp = streamField(lon, lat, h, 1), np = sp.rate * NEAP;
      const x = X(lon), y = Y(lat);
      if (sp.rate < 0.15) { svg.append(s('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 1.2, fill: '#1d4f86' })); continue; }
      const L = 6 + Math.min(16, sp.rate * 6);
      svg.append(s('path', { d: `M0 ${L / 2}V${-L / 2 + 4}M-3 ${-L / 2 + 4}L0 ${-L / 2}L3 ${-L / 2 + 4}Z`, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${sp.set.toFixed(0)})`, stroke: '#1d4f86', fill: '#1d4f86', 'stroke-width': 1.1 }));
      svg.append(s('text', { x: (x + 4).toFixed(1), y: (y + 9).toFixed(1), 'font-size': 7, fill: '#1b1b1b' }, `${fmtH(np)}–${fmtH(sp.rate)}`));
    }
    body.replaceChildren(svg);
  };
  sel.addEventListener('change', render);
  const step1 = (d: number) => { sel.value = String(Math.max(-6, Math.min(6, Number(sel.value) + d))); render(); };
  const prev = el('button', { type: 'button', class: 'chip' }, '‹'), next = el('button', { type: 'button', class: 'chip' }, '›');
  prev.addEventListener('click', () => step1(-1)); next.addEventListener('click', () => step1(1));
  render();
  return el('div', { class: 'book tide-book' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, 'Stromatlas'),
      el('div', { class: 'book-sub' }, `${data.name} · Gezeitenströme stündlich, bezogen auf HW Helgoland`)),
    el('div', { class: 'book-note' }, 'Modell, nicht der amtliche Gezeitenstromatlas des BSH – nicht zur Navigation. Pfeil: wohin der Strom setzt. Zahlen: Geschwindigkeit in kn bei Nipp- und Springzeit, z. B. „1,2–1,9“ = 1,2 kn Nipp, 1,9 kn Spring. Dazwischen nach dem Tidenhub des Tages einschätzen (Gezeitenkalender). Punkt: Stillwasser (Kentern).'),
    el('div', { class: 'tk-nav' }, prev, sel, next),
    body);
}

export function tideSchemaBook(): HTMLElement {
  const li = (t: string) => el('li', {}, t);
  return el('div', { class: 'dev-book schema-book' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, 'Gezeiten – Spickzettel'),
      el('div', { class: 'book-sub' }, 'Höhe und Zeit der Gezeit, Wassertiefe, Strom')),
    el('h4', { class: 'sb-h' }, 'Anschlussort'),
    el('ol', { class: 'sb-rules' },
      li('HW- und NW-Zeit sowie -Höhe für Helgoland aus dem Gezeitenkalender (Zeiten in MEZ).'),
      li('Gezeitenunterschiede des Anschlussorts addieren: Zeitunterschied zur Zeit, Höhenunterschied zur Höhe.'),
      li('Sommerzeit: MESZ = MEZ + 1 h. Die Bordzeit im Sommer ist MESZ.')),
    el('h4', { class: 'sb-h' }, 'Höhe zu einer Uhrzeit – Zwölferregel (Faustregel)'),
    el('ol', { class: 'sb-rules' },
      li('Tidenhub = HW-Höhe − NW-Höhe; die Steig- bzw. Falldauer in sechs gleiche „Stunden“ teilen.'),
      li('In der 1. bis 6. Stunde steigt bzw. fällt das Wasser um 1, 2, 3, 3, 2, 1 Zwölftel des Tidenhubs.'),
      li('Höhe = NW-Höhe + Summe der Zwölftel seit NW (steigend) bzw. HW-Höhe − Summe seit HW (fallend).'),
      li('In der Deutschen Bucht steigt das Wasser schneller (gut 5,9 h), als es fällt (gut 6,5 h) – die Faustregel ist eine Näherung.')),
    el('h4', { class: 'sb-h' }, 'Wassertiefe'),
    el('ol', { class: 'sb-rules' },
      li('Wassertiefe = Kartentiefe + Höhe der Gezeit (+ Windstau, − bei ablandigem Wind).'),
      li('Trockenfallende Stellen (unterstrichene Zahl, grün): Wassertiefe = Höhe der Gezeit − trockenfallende Höhe.'),
      li('Benötigte Höhe der Gezeit = Tiefgang + Sicherheit − Kartentiefe (bei trockenfallender Höhe: + Höhe).'),
      li('Kartennull (SKN ≈ LAT) ist der niedrigste rein astronomische Wasserstand. Ostwind kann das Wasser darunter drücken – Wasserstandsvorhersage beachten.')),
    el('h4', { class: 'sb-h' }, 'Strom'),
    el('ol', { class: 'sb-rules' },
      li('HW Helgoland bestimmen, dann die Stunde davor bzw. danach im Stromatlas aufschlagen.'),
      li('Stärke zwischen Nipp und Spring nach dem Tidenhub des Tages schätzen: Spring etwa 2,8 m, Nipp etwa 1,7 m (Helgoland).'),
      li('In Seegats und Flussmündungen kentert der Strom erst nach HW bzw. NW – rechtzeitig vor dem Kentern dort sein, mit dem Strom laufen.')));
}

/** Gezeitenstromtabelle der Karte: für jede Stromraute Richtung und Stärke je Stunde zu HW Helgoland (wie auf D 49) */
export function streamTableBook(rauten: Raute[]): HTMLElement {
  const blocks = rauten.map((r) => el('div', { class: 'gt-block', id: `raute-${r.id}` },
    el('div', { class: 'gt-head' }, s('svg', { class: 'gt-raute', viewBox: '0 0 20 26', width: 20, height: 26 }, s('path', { d: 'M10 1L19 13L10 25L1 13Z', fill: 'none', stroke: '#b0167a', 'stroke-width': 1.4 }), s('text', { x: 10, y: 17.5, 'font-size': 12, 'font-weight': 700, 'text-anchor': 'middle', fill: '#b0167a' }, r.id)), el('span', { class: 'gt-name' }, `Raute ${r.id}`), el('small', {}, ` ${fmtLatLon(r.lat, r.lon)}`)),
    el('table', { class: 'lights gt-table' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Std. zu HW Helgoland'), el('th', {}, 'Richtung'), el('th', {}, 'Spring kn'), el('th', {}, 'Nipp kn'))),
      el('tbody', {}, ...rautenTabelle(r).map((z) => el('tr', { class: z.h === 0 ? 'gt-hw' : '' },
        el('td', {}, stundeText(z.h)), el('td', { class: 'num' }, `${String(z.set).padStart(3, '0')}°`),
        el('td', { class: 'num' }, fmtH(z.spring)), el('td', { class: 'num' }, fmtH(z.nipp))))))));
  return el('div', { class: 'book tide-book' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, 'Gezeitenstromtabelle'),
      el('div', { class: 'book-sub' }, 'Gezeitenstromangaben der Karte (Stromrauten) · bezogen auf HW Helgoland')),
    el('div', { class: 'book-note' }, 'Modell mit gerundeten Werten aus dem Gezeitenstrom-Modell des Kartentischs – nicht zur Navigation. Richtung: wohin der Strom setzt. Stunde zu HW Helgoland auf volle Stunden runden; Springzeit bei großem, Nippzeit bei kleinem Tidenhub, dazwischen schätzen.'),
    el('div', { class: 'gt-grid' }, ...blocks));
}
const fmtLatLon = (lat: number, lon: number) => {
  const f = (v: number, p: string, n: string, w: number) => `${String(Math.floor(Math.abs(v))).padStart(w, '0')}°${((Math.abs(v) % 1) * 60).toFixed(1).replace('.', ',')}′ ${v < 0 ? n : p}`;
  return `${f(lat, 'N', 'S', 2)}, ${f(lon, 'E', 'W', 3)}`;
};
