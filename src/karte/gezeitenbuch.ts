// Bücherschapp im Gezeitenrevier: Tidenkalender Helgoland, Gezeitenunterschiede der Anschlussorte, Stromatlas
// und ein Spickzettel zur Gezeitenrechnung. Alles aus dem Gezeitenmodell (src/physics/tide.ts) – nicht amtlich.
import { el } from '../ui/controls';
import { s, type ChartData } from './chart';
import {
  admiraltyDiffs, BEZUG, hoeheAmOrt, niveaus, STROM, extremes, gezeitengebiet, heightAtStation, heightDiffs, helgoland, HUB_NEAP, HUB_SPRING, moonElongation, NEAP, springFactor, STATIONS, streamField, type Extreme,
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

/** Rechenbeispiel Anschlussort für Bücher und Aufgaben: HW am Bezugsort 12:28 MEZ, mittlere HW-Höhe */
export function anschlussBeispiel(): { st: string; hwH: number; d: number; dh: number; hw: string; h: number } {
  const G = gezeitengebiet(), x = STATIONS.find((s) => !s.hidden && s.id !== BEZUG.id && s.id === G.bezugsorte[1]) ?? STATIONS[1];
  const hwH = Math.round((G.tiden.z0 + G.hub / 2) * 10) / 10, { dHWH } = heightDiffs(x.hub), t = 12 * 60 + 28 + x.dHW;
  return { st: x.name.split(/[,(]/)[0].trim(), hwH, d: x.dHW, dh: dHWH, hw: `${pad(Math.floor(t / 60))}:${pad(t % 60)}`, h: Math.round((hwH + dHWH) * 10) / 10 };
}
export function anschlussBeispielText(): string {
  if (gezeitengebiet().skaliert) return anschlussBeispielAdmiralty();
  const b = anschlussBeispiel(), t = Number(b.hw.slice(0, 2)) + 1;
  return `Beispiel: HW ${BEZUG.name} 12:28 MEZ, ${fmtH(b.hwH)} m. ${b.st}: Zeit HW ${fmtDiff(b.d)} → ${b.hw} MEZ; Höhe HW ${fmtSignedM(b.dh)} m → ${fmtH(b.h)} m über SKN. Im Sommer: ${pad(t)}:${b.hw.slice(3)} MESZ.`;
}
/** Hoch- und Niedrigwasser Helgoland eines MEZ-Tages */
export function tidesOfDay(y: number, m: number, d: number): Extreme[] {
  const t0 = Date.UTC(y, m, d) - MEZ;
  return extremes(helgoland, t0, t0 + 86400e3);
}

/** Bezugsorte mit eigenem Gezeitenkalender (wie im SKS-Begleitheft) */
export const BEZUGSORTE = (): string[] => gezeitengebiet().bezugsorte;
export type Bezugsort = string;
export const bezugsName = (id: Bezugsort) => STATIONS.find((x) => x.id === id)!.name.split(',')[0];
/** Hoch- und Niedrigwasser eines Bezugsorts an einem MEZ-Tag */
export function tidesOfDayAt(id: Bezugsort, y: number, m: number, d: number): Extreme[] {
  if (id === BEZUG.id) return tidesOfDay(y, m, d);
  const st = STATIONS.find((x) => x.id === id)!, t0 = Date.UTC(y, m, d) - MEZ;
  return extremes((t) => heightAtStation(st, t), t0, t0 + 86400e3);
}

/** Tidenkurven Helgoland (Admiralty-Art): Anteil des Tidenhubs über NW je halbe Stunde von −6 h bis +6 h zu HW,
 *  für einen Spring- und einen Nipptag des Modells; dazu deren Tidenhub. Modell, nicht amtlich. */
export interface Tidenkurven { h: number[]; spring: number[]; nipp: number[]; hubSpring: number; hubNipp: number }
let kurven: Tidenkurven | null = null;
export function tidenkurven(): Tidenkurven {
  if (kurven) return kurven;
  const y = new Date().getFullYear(), days = Array.from({ length: 60 }, (_, i) => Date.UTC(y, 3, 1) + i * 86400e3 + 12 * 3600e3);
  const sp = days.reduce((a, t) => (springFactor(t) > springFactor(a) ? t : a)), np = days.reduce((a, t) => (springFactor(t) < springFactor(a) ? t : a));
  const hs = Array.from({ length: 25 }, (_, i) => -6 + i * 0.5);
  const curve = (t: number) => {
    const ex = extremes(helgoland, t - 18 * 3600e3, t + 18 * 3600e3);
    const i = ex.findIndex((e, j) => e.hw && j > 0 && ex[j - 1] && !ex[j - 1].hw && ex[j + 1] && !ex[j + 1].hw);
    const hw = ex[i], lw = (ex[i - 1].h + ex[i + 1].h) / 2, hub = hw.h - lw;
    return { f: hs.map((h) => Math.max(0, Math.min(1, (helgoland(hw.t + h * 3600e3) - lw) / hub))), hub };
  };
  const a = curve(sp), b = curve(np);
  return (kurven = { h: hs, spring: a.f.map((x) => Math.round(x * 100) / 100), nipp: b.f.map((x) => Math.round(x * 100) / 100), hubSpring: Math.round(a.hub * 10) / 10, hubNipp: Math.round(b.hub * 10) / 10 });
}
/** Faktor der Tidenkurve h Stunden zu HW bei Tidenhub hub (zwischen Spring- und Nippkurve linear) */
export function kurvenFaktor(h: number, hub: number): number {
  const K = tidenkurven(), x = Math.max(0, Math.min(24, (h + 6) * 2)), i = Math.min(23, Math.floor(x)), u = x - i;
  const at = (c: number[]) => c[i] + (c[i + 1] - c[i]) * u;
  const f = Math.max(0, Math.min(1, (hub - K.hubNipp) / (K.hubSpring - K.hubNipp)));
  return at(K.nipp) + (at(K.spring) - at(K.nipp)) * f;
}

/** Tidenkurve als Buch: Spring- (durchgezogen) und Nippkurve (gestrichelt), Faktor über Stunden zu HW */
export function tideCurveBook(): HTMLElement {
  const K = tidenkurven(), W = 460, H = 300, l = 40, r = 12, t = 14, b = 34;
  const X = (h: number) => l + ((h + 6) / 12) * (W - l - r), Y = (f: number) => t + (1 - f) * (H - t - b);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'tc-svg' });
  for (let f = 0; f <= 10; f++) svg.append(s('path', { d: `M${l} ${Y(f / 10)}H${W - r}`, stroke: f % 5 ? '#d9d2bd' : '#9a917a', 'stroke-width': f % 5 ? 0.5 : 0.8 }), ...(f % 2 ? [] : [s('text', { x: l - 4, y: Y(f / 10) + 3, 'font-size': 9, 'text-anchor': 'end' }, (f / 10).toFixed(1).replace('.', ','))]));
  for (let h = -6; h <= 6; h++) svg.append(s('path', { d: `M${X(h)} ${t}V${H - b}`, stroke: h ? '#d9d2bd' : '#9a917a', 'stroke-width': h ? 0.5 : 1 }), s('text', { x: X(h), y: H - b + 13, 'font-size': 9, 'text-anchor': 'middle' }, h === 0 ? 'HW' : `${h > 0 ? '+' : '−'}${Math.abs(h)}`));
  for (let h = -5.5; h <= 5.5; h += 1) svg.append(s('path', { d: `M${X(h)} ${t}V${H - b}`, stroke: '#ebe5d2', 'stroke-width': 0.4 }));
  for (let f = 0.05; f < 1; f += 0.1) svg.append(s('path', { d: `M${l} ${Y(f)}H${W - r}`, stroke: '#ebe5d2', 'stroke-width': 0.4 }));
  const line = (c: number[], dash: string, col: string) => s('path', { d: `M${c.map((f, i) => `${X(K.h[i]).toFixed(1)} ${Y(f).toFixed(1)}`).join('L')}`, fill: 'none', stroke: col, 'stroke-width': 1.6, 'stroke-dasharray': dash });
  svg.append(line(K.spring, '', '#1d4f86'), line(K.nipp, '5 3', '#b0167a'),
    s('text', { x: l, y: H - 6, 'font-size': 9 }, `Stunden vor (−) und nach (+) HW ${BEZUG.name} · Faktor = Anteil des Tidenhubs über NW`));
  const rows = K.h.map((h, i) => el('tr', {}, el('td', {}, h === 0 ? 'HW' : `${h > 0 ? '+' : '−'}${fmtH(Math.abs(h))} h`), el('td', { class: 'num' }, fmtH2(K.spring[i])), el('td', { class: 'num' }, fmtH2(K.nipp[i]))));
  return el('div', { class: 'book tide-book' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, `Tidenkurve ${BEZUG.name}`),
      el('div', { class: 'book-sub' }, `Höhe der Gezeit nach Admiralty-Art (engl. tidal curve) · Bezugsort ${BEZUG.name}`)),
    el('div', { class: 'book-note' }, `Modell aus dem Gezeitenmodell des Kartentischs, nicht amtlich – nicht zur Navigation. Blau: Springzeit (Tidenhub etwa ${fmtH(K.hubSpring)} m), magenta gestrichelt: Nippzeit (etwa ${fmtH(K.hubNipp)} m); dazwischen nach dem Tidenhub des Tages schätzen. Höhe = NW-Höhe + Faktor × Tidenhub. Vor HW gilt das NW davor, nach HW das NW danach.`),
    svg,
    el('table', { class: 'lights tc-table' }, el('thead', {}, el('tr', {}, el('th', {}, 'zu HW'), el('th', {}, 'Faktor Spring'), el('th', {}, 'Faktor Nipp'))), el('tbody', {}, ...rows)));
}
const fmtH2 = (v: number) => v.toFixed(2).replace('.', ',');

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
  const st: { y: number; m: number; ort: Bezugsort } = { y: now.getFullYear(), m: now.getMonth(), ort: BEZUG.id };
  const ortSel = el('select', { class: 'sa-hour tk-ort', title: 'Bezugsort' }, ...BEZUGSORTE().map((id) => el('option', { value: id }, bezugsName(id))));
  ortSel.addEventListener('change', () => { st.ort = ortSel.value as Bezugsort; render(); });
  const body = el('div', {});
  const title = el('b', { class: 'tk-month' }, '');
  const nav = (dm: number) => { st.m += dm; if (st.m < 0) { st.m = 11; st.y--; } if (st.m > 11) { st.m = 0; st.y++; } render(); };
  const prev = el('button', { type: 'button', class: 'chip' }, '‹'), next = el('button', { type: 'button', class: 'chip' }, '›');
  prev.addEventListener('click', () => nav(-1)); next.addEventListener('click', () => nav(1));
  function render() {
    title.textContent = `${MONTHS[st.m]} ${st.y}`;
    bookTitle.textContent = `Gezeitenkalender ${bezugsName(st.ort)}`;
    const phases = moonPhases(st.y, st.m), days = new Date(Date.UTC(st.y, st.m + 1, 0)).getUTCDate();
    const rows: HTMLElement[] = [];
    for (let d = 1; d <= days; d++) {
      const ex = tidesOfDayAt(st.ort, st.y, st.m, d), wd = new Date(Date.UTC(st.y, st.m, d)).getUTCDay();
      const cells = ex.map((e) => el('td', { class: e.hw ? 'tk-hw' : 'tk-nw' }, el('span', { class: 'tk-kind' }, e.hw ? 'HW ' : 'NW '), fmtMez(e.t), el('span', { class: 'tk-h' }, ` ${fmtH(e.h)}`)));
      while (cells.length < 4) cells.push(el('td', {}, ''));
      rows.push(el('tr', { class: wd === 0 ? 'tk-sun' : '' }, el('td', { class: 'tk-d' }, `${d}`), el('td', { class: 'tk-wd' }, DAYS[wd]), el('td', { class: 'tk-moon' }, phases.get(d) ?? ''), ...cells));
    }
    body.replaceChildren(el('table', { class: 'lights tk' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Tag'), el('th', {}, ''), el('th', {}, 'Mond'), el('th', { colspan: '4' }, 'Zeit (MEZ) und Höhe über SKN (m)'))),
      el('tbody', {}, ...rows)));
  }
  const bookTitle = el('div', { class: 'book-title' }, `Gezeitenkalender ${BEZUG.name}`);
  render();
  return el('div', { class: 'book tide-book' },
    el('div', { class: 'book-head' },
      bookTitle,
      el('div', { class: 'book-sub' }, `Bezugsorte ${gezeitengebiet().im} · Hoch- und Niedrigwasser · Kartentisch-Übungsausgabe`)),
    el('div', { class: 'book-note' }, `Modell: aus einer Gezeitenrechnung mit gerundeten Teiltiden, nicht die amtlichen Gezeitentafeln (${gezeitengebiet().amt}) – nicht zur Navigation. Zeiten in MEZ (UT + 1 h, wie die französischen Tafeln): während der Sommerzeit (MESZ) eine Stunde addieren!${gezeitengebiet().id === 'kanalinseln' ? ' Auf den Kanalinseln gilt britische Zeit: Ortszeit = MEZ − 1 h (im Sommer BST = MESZ − 1 h).' : ''} Höhen in m über Seekartennull (SKN). Wetter (Windstau) ist nicht enthalten. ● Neumond ◐ erstes Viertel ○ Vollmond ◑ letztes Viertel – rund zwei Tage danach ist Springzeit, etwa eine Woche später Nippzeit.`),
    el('div', { class: 'tk-nav' }, prev, title, next, el('label', { class: 'tk-ortlbl' }, 'Bezugsort ', ortSel)),
    body);
}

export function differencesBook(): HTMLElement {
  if (gezeitengebiet().skaliert) return admiraltyBook();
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
      el('div', { class: 'book-sub' }, `Anschlussorte ${gezeitengebiet().im} · Bezugsort ${BEZUG.name}`)),
    el('div', { class: 'book-note' }, `Modell mit gerundeten Richtwerten, nicht die amtlichen Unterschiede (Gezeitentafeln Teil II) – nicht zur Navigation. Zeitunterschied zur HW- bzw. NW-Zeit von ${BEZUG.name} addieren, Höhenunterschied zur HW- bzw. NW-Höhe von ${BEZUG.name}.`),
    el('table', { class: 'lights' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Ort'), el('th', {}, 'Zeit HW (h:min)'), el('th', {}, 'Zeit NW'), el('th', {}, 'Höhe HW (m)'), el('th', {}, 'Höhe NW'), el('th', {}, 'mittl. Tidenhub'))),
      el('tbody', {}, el('tr', {}, el('td', { class: 'name' }, el('b', {}, `${BEZUG.name} (Bezugsort)`)), el('td', { class: 'num' }, '0:00'), el('td', { class: 'num' }, '0:00'), el('td', { class: 'num' }, '0,0'), el('td', { class: 'num' }, '0,0'), el('td', { class: 'num' }, fmtH(H.hub))), ...rows)),
    el('div', { class: 'book-legend' }, anschlussBeispielText()));
}

/** Gezeitenunterschiede nach Admiralty-Art (Secondary Ports): Höhenunterschiede zu MHWS, MHWN, MLWN, MLWS */
function admiraltyBook(): HTMLElement {
  const N = niveaus(), m = (v: number) => fmtSignedM(v);
  const rows = STATIONS.filter((x) => !x.hidden && !x.fern && x.id !== BEZUG.id).map((x) => {
    const d = admiraltyDiffs(x);
    return el('tr', {}, el('td', { class: 'name' }, el('b', {}, x.name)), el('td', { class: 'num' }, fmtDiff(x.dHW)), el('td', { class: 'num' }, fmtDiff(x.dNW)),
      el('td', { class: 'num' }, m(d.mhws)), el('td', { class: 'num' }, m(d.mhwn)), el('td', { class: 'num' }, m(d.mlwn)), el('td', { class: 'num' }, m(d.mlws)));
  });
  const b = anschlussBeispielAdmiralty();
  return el('div', { class: 'book tide-book' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, 'Gezeitenunterschiede'),
      el('div', { class: 'book-sub' }, `Anschlussorte ${gezeitengebiet().im} nach Admiralty-Art (Secondary Ports) · Bezugsort ${BEZUG.name}`)),
    el('div', { class: 'book-note' }, `Modell mit gerundeten Richtwerten, nicht die amtlichen Werte (${gezeitengebiet().amt}) – nicht zur Navigation. Bei großem Tidenhub hängt der Höhenunterschied vom Tidenhub des Tages ab: Die Tabelle nennt ihn für Spring- (MHWS, MLWS) und Nippzeit (MHWN, MLWN); dazwischen nach dem Tidenhub am Bezugsort linear einschalten. Zeitunterschiede wie gewohnt addieren.`),
    el('table', { class: 'lights' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Ort'), el('th', {}, 'Zeit HW'), el('th', {}, 'Zeit NW'), el('th', {}, 'MHWS'), el('th', {}, 'MHWN'), el('th', {}, 'MLWN'), el('th', {}, 'MLWS'))),
      el('tbody', {}, el('tr', {}, el('td', { class: 'name' }, el('b', {}, `${BEZUG.name} (Bezugsort, Höhen über SKN)`)), el('td', { class: 'num' }, '0:00'), el('td', { class: 'num' }, '0:00'),
        el('td', { class: 'num' }, fmtH(N.mhws)), el('td', { class: 'num' }, fmtH(N.mhwn)), el('td', { class: 'num' }, fmtH(N.mlwn)), el('td', { class: 'num' }, fmtH(N.mlws))), ...rows)),
    el('div', { class: 'book-legend' }, b));
}
/** Rechenbeispiel Admiralty-Art: HW am Bezugsort zwischen Nipp und Spring, Höhenunterschied eingeschaltet */
export function anschlussBeispielAdmiralty(): string {
  const G = gezeitengebiet(), x = STATIONS.find((s) => s.id === G.bezugsorte[1])!, N = niveaus(), d = admiraltyDiffs(x);
  const hw = Math.round(((N.mhws + N.mhwn) / 2) * 10) / 10, f = (hw - N.mhwn) / (N.mhws - N.mhwn), dh = d.mhwn + f * (d.mhws - d.mhwn);
  const name = x.name.split(/[,(]/)[0].trim(), r = (v: number) => Math.round(v * 10) / 10;
  return `Beispiel: HW ${BEZUG.name} ${fmtH(hw)} m – zwischen MHWN ${fmtH(N.mhwn)} und MHWS ${fmtH(N.mhws)} (Anteil ${fmtH2(f)}). ${name}: Unterschied MHWN ${fmtSignedM(d.mhwn)}, MHWS ${fmtSignedM(d.mhws)} → ${fmtSignedM(d.mhwn)} ${f >= 0 ? '+' : '−'} ${fmtH2(f)} × ${fmtH(Math.abs(r(d.mhws - d.mhwn)))} = ${fmtSignedM(r(dh))} m → HW ${name} ${fmtH(r(hw + dh))} m (Modell: ${fmtH(r(hoeheAmOrt(x, hw)))} m).`;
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
    // Punkte am Kartenrand immer behalten, sonst schneidet die ausgedünnte Fläche Ecken ab
    const rand = (i: number) => flat[i] <= W + 1e-4 || flat[i] >= E - 1e-4 || flat[i + 1] <= S + 1e-4 || flat[i + 1] >= N - 1e-4;
    for (let i = 0; i < flat.length; i += 2) if (i % (2 * step) === 0 || rand(i)) pts.push(`${X(flat[i]).toFixed(1)} ${Y(flat[i + 1]).toFixed(1)}`);
    if (pts.length > 2) landD += `M${pts.join('L')}Z`;
  }
  // Pfeilraster: Abstand je nach Kartengröße
  const span = Math.max(E - W, (N - S) / k), gstep = span / 14;
  const grid: [number, number][] = [];
  for (let lat = S + gstep * k * 0.5; lat < N; lat += gstep * k) for (let lon = W + gstep * 0.5; lon < E; lon += gstep) if (water(lon, lat)) grid.push([lon, lat]);
  const body = el('div', {});
  const sel = el('select', { class: 'sa-hour' }, ...Array.from({ length: 13 }, (_, i) => i - 6).map((h) => el('option', { value: String(h) }, h === 0 ? `HW ${STROM.name}` : `${Math.abs(h)} h ${h < 0 ? 'vor' : 'nach'} HW ${STROM.name}`)));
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
      el('div', { class: 'book-sub' }, `${data.name} · Gezeitenströme stündlich, bezogen auf HW ${STROM.name}`)),
    el('div', { class: 'book-note' }, `Modell, nicht der amtliche Gezeitenstromatlas (${gezeitengebiet().amt}) – nicht zur Navigation. Pfeil: wohin der Strom setzt. Zahlen: Geschwindigkeit in kn bei Nipp- und Springzeit, z. B. „1,2–1,9“ = 1,2 kn Nipp, 1,9 kn Spring. Dazwischen nach dem Tidenhub des Tages einschätzen (Gezeitenkalender). Punkt: Stillwasser (Kentern).`),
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
      li(`HW- und NW-Zeit sowie -Höhe für ${BEZUG.name} aus dem Gezeitenkalender (Zeiten in MEZ).`),
      li('Gezeitenunterschiede des Anschlussorts addieren: Zeitunterschied zur Zeit, Höhenunterschied zur Höhe.'),
      li('Sommerzeit: MESZ = MEZ + 1 h. Die Bordzeit im Sommer ist MESZ.')),
    el('h4', { class: 'sb-h' }, 'Höhe zu einer Uhrzeit – Zwölferregel (Faustregel)'),
    el('ol', { class: 'sb-rules' },
      li('Tidenhub = HW-Höhe − NW-Höhe; die Steig- bzw. Falldauer in sechs gleiche „Stunden“ teilen.'),
      li('In der 1. bis 6. Stunde steigt bzw. fällt das Wasser um 1, 2, 3, 3, 2, 1 Zwölftel des Tidenhubs.'),
      li('Höhe = NW-Höhe + Summe der Zwölftel seit NW (steigend) bzw. HW-Höhe − Summe seit HW (fallend).'),
      li('Steig- und Falldauer sind nicht überall gleich (in der Deutschen Bucht steigt das Wasser schneller, als es fällt) – die Faustregel ist eine Näherung; die Tidenkurve ist genauer.')),
    el('h4', { class: 'sb-h' }, 'Wassertiefe'),
    el('ol', { class: 'sb-rules' },
      li('Wassertiefe = Kartentiefe + Höhe der Gezeit (+ Windstau, − bei ablandigem Wind).'),
      li('Trockenfallende Stellen (unterstrichene Zahl, grün): Wassertiefe = Höhe der Gezeit − trockenfallende Höhe.'),
      li('Benötigte Höhe der Gezeit = Tiefgang + Sicherheit − Kartentiefe (bei trockenfallender Höhe: + Höhe).'),
      li('Kartennull (SKN ≈ LAT) ist der niedrigste rein astronomische Wasserstand. Ablandiger Wind und hoher Luftdruck können das Wasser darunter drücken – Wasserstandsvorhersage beachten.')),
    el('h4', { class: 'sb-h' }, 'Strom'),
    el('ol', { class: 'sb-rules' },
      li(`HW ${STROM.name} bestimmen, dann die Stunde davor bzw. danach im Stromatlas aufschlagen.`),
      li(`Stärke zwischen Nipp und Spring nach dem Tidenhub des Tages schätzen: Spring etwa ${fmtH(HUB_SPRING)} m, Nipp etwa ${fmtH(HUB_NEAP)} m (${BEZUG.name}).`),
      li('In Seegats und Flussmündungen kentert der Strom erst nach HW bzw. NW – rechtzeitig vor dem Kentern dort sein, mit dem Strom laufen.')));
}

/** Gezeitenstromtabelle der Karte: für jede Stromraute Richtung und Stärke je Stunde zu HW Helgoland (wie auf D 49) */
export function streamTableBook(rauten: Raute[]): HTMLElement {
  const blocks = rauten.map((r) => el('div', { class: 'gt-block', id: `raute-${r.id}` },
    el('div', { class: 'gt-head' }, s('svg', { class: 'gt-raute', viewBox: '0 0 20 26', width: 20, height: 26 }, s('path', { d: 'M10 1L19 13L10 25L1 13Z', fill: 'none', stroke: '#b0167a', 'stroke-width': 1.4 }), s('text', { x: 10, y: 17.5, 'font-size': 12, 'font-weight': 700, 'text-anchor': 'middle', fill: '#b0167a' }, r.id)), el('span', { class: 'gt-name' }, `Raute ${r.id}`), el('small', {}, ` ${fmtLatLon(r.lat, r.lon)}`)),
    el('table', { class: 'lights gt-table' },
      el('thead', {}, el('tr', {}, el('th', {}, `Std. zu HW ${STROM.name}`), el('th', {}, 'Richtung'), el('th', {}, 'Spring kn'), el('th', {}, 'Nipp kn'))),
      el('tbody', {}, ...rautenTabelle(r).map((z) => el('tr', { class: z.h === 0 ? 'gt-hw' : '' },
        el('td', {}, stundeText(z.h)), el('td', { class: 'num' }, `${String(z.set).padStart(3, '0')}°`),
        el('td', { class: 'num' }, fmtH(z.spring)), el('td', { class: 'num' }, fmtH(z.nipp))))))));
  return el('div', { class: 'book tide-book' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, 'Gezeitenstromtabelle'),
      el('div', { class: 'book-sub' }, `Gezeitenstromangaben der Karte (Stromrauten) · bezogen auf HW ${STROM.name}`)),
    el('div', { class: 'book-note' }, `Modell mit gerundeten Werten aus dem Gezeitenstrom-Modell des Kartentischs – nicht zur Navigation. Richtung: wohin der Strom setzt. Stunde zu HW ${STROM.name} auf volle Stunden runden; Springzeit bei großem, Nippzeit bei kleinem Tidenhub, dazwischen schätzen.`),
    el('div', { class: 'gt-grid' }, ...blocks));
}
const fmtLatLon = (lat: number, lon: number) => {
  const f = (v: number, p: string, n: string, w: number) => `${String(Math.floor(Math.abs(v))).padStart(w, '0')}°${((Math.abs(v) % 1) * 60).toFixed(1).replace('.', ',')}′ ${v < 0 ? n : p}`;
  return `${f(lat, 'N', 'S', 2)}, ${f(lon, 'E', 'W', 3)}`;
};
