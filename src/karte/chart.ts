// Seekarte als SVG: Mercatorprojektion in Millimetern auf dem Papier, Landflächen, Tiefenstufen und -linien,
// Lotungen, Seezeichen (Auswahl aus INT 1), Feuer mit Sektoren, Namen, Gradnetz mit Randskalen, Kompassrosen.
// Alles in einer Einheit (mm auf dem Kartenblatt), damit Werkzeuge und Karte gemeinsam zoomen.

export interface Sector { start?: number; end?: number; colour?: string; range?: number }
export interface Light { char?: string; group?: string; colour?: string; period?: number; height?: number; range?: number; sectors?: Sector[]; category?: string }
export interface Mark { lon: number; lat: number; type: string; cat?: string; colour?: string; pattern?: string; shape?: string; topmark?: string; name?: string; light?: Light }
/** r: Inkreisradius der Insel (m), wenn der Name auf einer Landfläche sitzt */
export interface Place { lon: number; lat: number; name: string; kind: string; r?: number }
export interface ChartData {
  id: string; name: string; attribution: string;
  bbox: [number, number, number, number];
  land: number[][];
  /** dm: Wassertiefe in dm (uint16); hm: Landhöhe in ganzen Metern (uint8), gleiches Raster */
  depth: { nx: number; ny: number; s: number; w: number; n: number; e: number; dm: string; hm?: string; off?: number };
  marks: Mark[]; places: Place[];
  /** Verkehrstrennungsgebiete: Trennzonen (zone), Trennlinien (line, boundary), Einbahnwege mit Richtung (lane) */
  tss?: Tss[];
}
/** Teil eines Verkehrstrennungsgebiets; pts: lon, lat flach hintereinander */
export interface Tss { type: string; orient?: number; pts: number[] }

/** Revierangaben, die nicht aus den Rohdaten kommen (Richtwerte, nicht amtlich) */
export interface ChartMeta {
  scale: number; variation: number; variationYear: number; annualChange: number; title: string; subtitle: string;
  /** Lage der Kompassrosen (lon, lat); sonst automatisch über Land, bevorzugt oben/rechts */
  roses?: [number, number][];
  /** höchstens so viele automatisch gesetzte Kompassrosen (Standard 2) */
  roseCount?: number;
  /** Gradnetz und Beschriftung der Randskala alle … Minuten (Standard 5; Pläne in großem Maßstab 1) */
  grid?: number;
  /** Pläne in größerem Maßstab: in der Karte als Rahmen mit Buchstaben eingetragen */
  plans?: { id: string; title: string; bbox: [number, number, number, number]; scale: number; rose?: [number, number] }[];
  /** Größe der Seezeichen und ihrer Beschriftung (Standard 1; kleinere Maßstäbe kleiner, sonst verdecken sie Küste und Häfen) */
  markScale?: number;
  /** Bezug der Tiefen für den Kartenrand (Standard: mittlerer Wasserstand) */
  datum?: string;
  /** Gezeitenstromangaben (Stromrauten) mit Buchstabe; Werte in der Gezeitenstromtabelle (stromrauten.ts) */
  rauten?: { id: string; lon: number; lat: number }[];
}

/** CSS-Pixel je Karten-mm in der Welt (vor dem Zoom); Karte und Werkzeuge teilen diesen Maßstab */
export const K = 4;
/** Papierrand um den Kartenrahmen (mm) */
export const MARGIN = { l: 16, r: 16, t: 34, b: 30 };

const D2R = Math.PI / 180;
const EARTH = 6378137;
const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * D2R) / 2));
const imerc = (y: number) => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) / D2R;

/** Mercator auf das Kartenblatt: x nach Osten, y nach Süden (SVG), in mm; Maßstab gilt auf der Mittelbreite */
export class Projection {
  readonly k: number; readonly lon0: number; readonly y0: number;
  readonly width: number; readonly height: number;
  constructor(readonly bbox: [number, number, number, number], readonly scale: number) {
    const [s, w, n, e] = bbox;
    const latRef = (s + n) / 2;
    this.k = (EARTH * Math.cos(latRef * D2R) * 1000) / scale;
    this.lon0 = w; this.y0 = merc(n);
    this.width = (e - w) * D2R * this.k;
    this.height = (this.y0 - merc(s)) * this.k;
  }
  x(lon: number) { return (lon - this.lon0) * D2R * this.k; }
  y(lat: number) { return (this.y0 - merc(lat)) * this.k; }
  lon(x: number) { return this.lon0 + x / this.k / D2R; }
  lat(y: number) { return imerc(this.y0 - y / this.k); }
  /** Papier-mm je Seemeile an einer Stelle (Breitenskala) */
  mmPerNm(y: number) { const lat = this.lat(y); return (1852 * 1000) / this.scale * (Math.cos(((this.bbox[0] + this.bbox[2]) / 2) * D2R) / Math.cos(lat * D2R)); }
}

/** Loxodrome zwischen zwei Punkten in Kartenkoordinaten: rechtweisender Kurs (°) und Distanz (sm) */
export function rhumb(p: Projection, ax: number, ay: number, bx: number, by: number): { course: number; nm: number } {
  const course = ((Math.atan2(bx - ax, -(by - ay)) / D2R) + 360) % 360;
  const la = p.lat(ay), lb = p.lat(by);
  const dLat = (lb - la) * 60;
  const dLon = (p.lon(bx) - p.lon(ax)) * 60 * Math.cos(((la + lb) / 2) * D2R);
  return { course, nm: Math.hypot(dLat, dLon) };
}

export function fmtLat(lat: number, dec = 1) {
  const k = 10 ** dec, tot = Math.round(Math.abs(lat) * 60 * k) / k, d = Math.floor(tot / 60 + 1e-9), m = tot - d * 60;
  return `${d}°${m.toFixed(dec).replace('.', ',').padStart(dec ? 3 + dec : 2, '0')}′ ${lat >= 0 ? 'N' : 'S'}`;
}
export function fmtLon(lon: number, dec = 1) {
  const k = 10 ** dec, tot = Math.round(Math.abs(lon) * 60 * k) / k, d = Math.floor(tot / 60 + 1e-9), m = tot - d * 60;
  return `${String(d).padStart(3, '0')}°${m.toFixed(dec).replace('.', ',').padStart(dec ? 3 + dec : 2, '0')}′ ${lon >= 0 ? 'E' : 'W'}`;
}

// ── Tiefen ─────────────────────────────────────────────────────────────
export class DepthGrid {
  readonly v: Float32Array; readonly nx: number; readonly ny: number;
  /** Karte mit trockenfallenden Flächen (Tiefen unter null) */
  readonly dries: boolean;
  constructor(readonly d: ChartData['depth']) {
    const bin = atob(d.dm); const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const u16 = new Uint16Array(u8.buffer);
    this.nx = d.nx; this.ny = d.ny;
    const off = d.off ?? 0;
    this.v = Float32Array.from(u16, (x) => (x - off) / 10);
    this.dries = off > 0;
  }
  /** Tiefe (m) an lon/lat, bilinear; außerhalb NaN */
  at(lon: number, lat: number): number {
    const { s, w, n, e } = this.d;
    const fx = ((lon - w) / (e - w)) * (this.nx - 1), fy = ((lat - s) / (n - s)) * (this.ny - 1);
    if (fx < 0 || fy < 0 || fx > this.nx - 1 || fy > this.ny - 1) return NaN;
    const i = Math.min(this.nx - 2, Math.floor(fx)), j = Math.min(this.ny - 2, Math.floor(fy));
    const tx = fx - i, ty = fy - j, g = this.v, nx = this.nx;
    return (g[j * nx + i] * (1 - tx) + g[j * nx + i + 1] * tx) * (1 - ty) + (g[(j + 1) * nx + i] * (1 - tx) + g[(j + 1) * nx + i + 1] * tx) * ty;
  }
  /** Landhöhe (m) an lon/lat, bilinear; Wasser 0 */
  heightAt(lon: number, lat: number): number {
    if (!this.h) {
      if (!this.d.hm) return 0;
      const bin = atob(this.d.hm); this.h = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) this.h[i] = bin.charCodeAt(i);
    }
    const { s, w, n, e } = this.d;
    const fx = ((lon - w) / (e - w)) * (this.nx - 1), fy = ((lat - s) / (n - s)) * (this.ny - 1);
    if (fx < 0 || fy < 0 || fx > this.nx - 1 || fy > this.ny - 1) return 0;
    const i = Math.min(this.nx - 2, Math.floor(fx)), j = Math.min(this.ny - 2, Math.floor(fy));
    const tx = fx - i, ty = fy - j, g = this.h, nx = this.nx;
    return (g[j * nx + i] * (1 - tx) + g[j * nx + i + 1] * tx) * (1 - ty) + (g[(j + 1) * nx + i] * (1 - tx) + g[(j + 1) * nx + i + 1] * tx) * ty;
  }
  private h: Uint8Array | null = null;
  /** geglättete Kopie für Tiefenlinien */
  smoothed(): Float32Array {
    const { nx, ny } = this; const src = this.v; const out = new Float32Array(src.length);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      let s = 0, c = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const w = di === 0 && dj === 0 ? 2 : 1; s += src[jj * nx + ii] * w; c += w;
      }
      out[j * nx + i] = s / c;
    }
    return out;
  }
}

/** Tiefenlinien per Marching Squares, zu Linienzügen verbunden (Gitterkoordinaten i, j) */
function contours(g: Float32Array, nx: number, ny: number, level: number): [number, number][][] {
  const segs: { a: string; b: string; pa: [number, number]; pb: [number, number] }[] = [];
  const edgePt = (k: string, i: number, j: number, horiz: boolean): [string, [number, number]] => {
    const v0 = g[j * nx + i], v1 = horiz ? g[j * nx + i + 1] : g[(j + 1) * nx + i];
    const t = (level - v0) / (v1 - v0 || 1e-9);
    return [k, horiz ? [i + t, j] : [i, j + t]];
  };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = g[j * nx + i] > level, b = g[j * nx + i + 1] > level, c = g[(j + 1) * nx + i + 1] > level, d = g[(j + 1) * nx + i] > level;
    const code = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
    if (code === 0 || code === 15) continue;
    const S = () => edgePt(`h${i},${j}`, i, j, true), E = () => edgePt(`v${i + 1},${j}`, i + 1, j, false);
    const N = () => edgePt(`h${i},${j + 1}`, i, j + 1, true), W = () => edgePt(`v${i},${j}`, i, j, false);
    const pairs: (() => [string, [number, number]])[][] = {
      1: [[S, W]], 2: [[S, E]], 3: [[W, E]], 4: [[E, N]], 5: [[S, E], [N, W]], 6: [[S, N]], 7: [[W, N]],
      8: [[W, N]], 9: [[S, N]], 10: [[S, W], [E, N]], 11: [[E, N]], 12: [[W, E]], 13: [[S, E]], 14: [[S, W]],
    }[code as 1] ?? [];
    for (const [f1, f2] of pairs) { const [ka, pa] = f1(), [kb, pb] = f2(); segs.push({ a: ka, b: kb, pa, pb }); }
  }
  const at = new Map<string, number[]>();
  segs.forEach((s, n) => { for (const k of [s.a, s.b]) { const l = at.get(k); if (l) l.push(n); else at.set(k, [n]); } });
  const used = new Uint8Array(segs.length);
  const lines: [number, number][][] = [];
  for (let s0 = 0; s0 < segs.length; s0++) {
    if (used[s0]) continue;
    used[s0] = 1;
    const line: [number, number][] = [segs[s0].pa, segs[s0].pb];
    const grow = (endKey: string, push: (p: [number, number]) => void) => {
      let key = endKey;
      for (;;) {
        const nxt = (at.get(key) ?? []).find((n) => !used[n]);
        if (nxt === undefined) break;
        used[nxt] = 1;
        const s = segs[nxt];
        if (s.a === key) { push(s.pb); key = s.b; } else { push(s.pa); key = s.a; }
      }
    };
    grow(segs[s0].b, (p) => line.push(p));
    grow(segs[s0].a, (p) => line.unshift(p));
    if (line.length > 3) lines.push(line);
  }
  return lines;
}
/** Douglas-Peucker: Punkte weglassen, die weniger als tol (mm) von der Verbindungslinie abweichen */
function thin(pts: [number, number][], tol: number): [number, number][] {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9;
    let best = -1, bd = tol;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / L; if (d > bd) { bd = d; best = i; } }
    if (best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

function chaikin(pts: [number, number][], n = 2): [number, number][] {
  let p = pts;
  for (let k = 0; k < n; k++) {
    const q: [number, number][] = [p[0]];
    for (let i = 0; i + 1 < p.length; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1];
      q.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    q.push(p[p.length - 1]); p = q;
  }
  return p;
}

// ── SVG-Helfer ─────────────────────────────────────────────────────────
export const SVGNS = 'http://www.w3.org/2000/svg';
export function s<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, ...kids: (Node | string)[]): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  for (const c of kids) e.append(c);
  return e;
}
const f1 = (v: number) => (Math.round(v * 100) / 100).toString();

// Kartenfarben (angelehnt an Papierseekarten)
export const COL = {
  paper: '#f7f3e6', land: '#efd998', landLine: '#5e4b26',
  d2: '#8fc3df', d5: '#b6d8ea', d10: '#d9ebf3', deep: '#ffffff', dry: '#c2d4a0',
  contour: '#4e7fa0', ink: '#1b1b1b', magenta: '#b0167a', blue: '#1d4f86',
  red: '#d22a1e', green: '#1f8a3a', yellow: '#f2c200', grid: '#8a8a8a',
};

/** Feuerkennung als Kurzform wie auf der Karte, z. B. „Oc.WRG.5s6m7-4M“ */
export function lightLabel(l: Light, withRange = true): string {
  const cols = (l.colour ?? '').split(';').map(colAbbr).filter(Boolean);
  const order = ['W', 'R', 'G', 'Y', 'Bu', 'Vi'];
  const cs = [...new Set(cols)].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  let t = `${l.char ?? 'F'}${l.group ? `(${l.group})` : ''}`;
  if (cs.length && !(cs.length === 1 && cs[0] === 'W')) t += `.${cs.join('')}`;
  if (l.period) t += `.${String(l.period).replace('.', ',')}s`;
  if (!withRange) return t;
  if (l.height) t += `${Math.round(l.height)}m`;
  const ranges = [...new Set((l.sectors ?? []).map((s) => s.range).filter((r): r is number => !!r))].sort((a, b) => b - a);
  if (ranges.length > 1) t += `${ranges[0]}-${ranges[ranges.length - 1]}M`;
  else if (l.range) t += `${l.range}M`;
  return t;
}
export function colAbbr(c: string) {
  return ({ white: 'W', red: 'R', green: 'G', yellow: 'Y', blue: 'Bu', violet: 'Vi', orange: 'Or' } as Record<string, string>)[c.trim()] ?? '';
}
const colHex = (c?: string) => ({ red: COL.red, green: COL.green, yellow: COL.yellow, white: '#ffffff', black: '#111', blue: '#2a5bd7', orange: '#f08c00' } as Record<string, string>)[c ?? ''] ?? '#999';

export interface Rendered {
  root: SVGSVGElement;
  /** Feuer mit Lage in mm, für Leuchtfeuerverzeichnis und Hervorhebung */
  lights: { mark: Mark; x: number; y: number }[];
  /** Beschriftungen der Feuer (Kennung) als Rechteck in mm – zum Anklicken */
  lightLabels: { mark: Mark; x0: number; y0: number; x1: number; y1: number }[];
  /** liegt lon/lat an Land? (Landmaske, schnell) */
  onLand(lon: number, lat: number): boolean;
  /** Buchstabenfeld der eingetragenen Pläne in mm – zum Anklicken */
  planBoxes: { id: string; x0: number; y0: number; x1: number; y1: number }[];
  /** Stromrauten: Klickfläche (Karten-mm) */
  rautenBoxes: { id: string; x0: number; y0: number; x1: number; y1: number }[];
}

/** Die ganze Karte samt Rand als eigenes SVG (Einheit mm, Ursprung oben links am Kartenrahmen), K px je mm */
export function renderChart(data: ChartData, meta: ChartMeta, p: Projection, depth: DepthGrid): Rendered {
  const W = p.width, H = p.height;
  const M = MARGIN;
  const vw = W + M.l + M.r, vh = H + M.t + M.b;
  const root = s('svg', { class: 'chart', viewBox: `${-M.l} ${-M.t} ${f1(vw)} ${f1(vh)}`, width: f1(vw * K), height: f1(vh * K) });
  root.style.left = `${-M.l * K}px`; root.style.top = `${-M.t * K}px`;
  // Übersichtskarten (kleiner Maßstab) bekommen kleinere Namen, sonst überlappen sie (CSS: --ks)
  const ks = Math.min(1, Math.max(0.4, 60000 / meta.scale));
  root.style.setProperty('--ks', String(ks));
  const clipId = `clip-${data.id}`;
  root.append(s('defs', {}, s('clipPath', { id: clipId }, s('rect', { x: 0, y: 0, width: f1(W), height: f1(H) }))));

  // Papier mit Rand
  root.append(s('rect', { class: 'sheet', x: -M.l, y: -M.t, width: f1(W + M.l + M.r), height: f1(H + M.t + M.b), fill: COL.paper }));

  const inner = s('g', { 'clip-path': `url(#${clipId})` });
  root.append(inner);

  // Tiefenstufen als Bild (je Pixel: Mercator-y → Breite → Raster)
  {
    const px = 3; // Pixel je mm
    const cw = Math.round(W * px / 2), ch = Math.round(H * px / 2);
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const ctx = cv.getContext('2d')!; const img = ctx.createImageData(cw, ch);
    const hex = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const bands = [hex(COL.d2), hex(COL.d5), hex(COL.d10), hex(COL.deep), hex(COL.dry)];
    for (let yy = 0; yy < ch; yy++) {
      const lat = p.lat((yy + 0.5) * (H / ch));
      for (let xx = 0; xx < cw; xx++) {
        const d = depth.at(p.lon((xx + 0.5) * (W / cw)), lat);
        // trockenfallend (über Kartennull, Watt): grün wie auf Papierseekarten
        const c = bands[d < 0 ? 4 : d < 2 ? 0 : d < 5 ? 1 : d < 10 ? 2 : 3];
        const o = (yy * cw + xx) * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    inner.append(s('image', { href: cv.toDataURL(), x: 0, y: 0, width: f1(W), height: f1(H), preserveAspectRatio: 'none', class: 'tint' }));
  }

  // Tiefenlinien
  {
    const g = depth.smoothed();
    const { s: ds, w: dw, n: dn, e: de } = depth.d;
    const gx = (i: number) => p.x(dw + (i / (depth.nx - 1)) * (de - dw));
    const gy = (j: number) => p.y(ds + (j / (depth.ny - 1)) * (dn - ds));
    const grp = s('g', { class: 'contours', fill: 'none', stroke: COL.contour });
    // Nulllinie (Kartennull) nur, wo es trockenfallende Flächen gibt
    const levels = depth.dries ? [0, 2, 5, 10, 20] : [2, 5, 10, 20];
    for (const level of levels) {
      const lines = contours(g, depth.nx, depth.ny, level);
      let d = '';
      for (const ln of lines) {
        // geglättet, dann ausgedünnt: 0,04 mm bleiben auch bei stärkstem Zoom unter 1,5 Bildschirmpixeln
        const pts = thin(chaikin(ln.map(([i, j]) => [gx(i), gy(j)] as [number, number])), 0.04);
        d += `M${pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L')}`;
      }
      grp.append(s('path', { d, 'stroke-width': level >= 10 ? 0.22 : 0.3, 'stroke-dasharray': level === 20 ? '1.6 0.8' : level === 10 ? '' : '', opacity: 0.85 }));
    }
    inner.append(grp);
  }

  // Land
  const landPolys = data.land.map((flat) => { const pts: [number, number][] = []; for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]); return pts; });
  {
    let d = '';
    for (const poly of landPolys) d += `M${poly.map(([lon, lat]) => `${f1(p.x(lon))} ${f1(p.y(lat))}`).join('L')}Z`;
    inner.append(s('path', { d, fill: COL.land, stroke: COL.landLine, 'stroke-width': 0.28, 'stroke-linejoin': 'round', 'fill-rule': 'evenodd', class: 'land' }));
  }
  // Landmaske: die Landflächen einmal in ein Raster zeichnen (2 Pixel je mm) – ein Punkttest gegen alle
  // Küstenpolygone war bei Rosenplatzierung und Lotungen zu langsam (Sekunden beim Laden)
  const onLand = (() => {
    const k = 2, mw = Math.ceil(W * k), mh = Math.ceil(H * k);
    const cv = document.createElement('canvas'); cv.width = mw; cv.height = mh;
    const ctx = cv.getContext('2d', { willReadFrequently: true })!;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    for (const poly of landPolys) poly.forEach(([lon, lat], i) => { const x = p.x(lon) * k, y = p.y(lat) * k; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.fill('evenodd');
    const a = ctx.getImageData(0, 0, mw, mh).data;
    return (lon: number, lat: number) => {
      const x = Math.floor(p.x(lon) * k), y = Math.floor(p.y(lat) * k);
      return x >= 0 && y >= 0 && x < mw && y < mh && a[(y * mw + x) * 4 + 3] > 127;
    };
  })();

  // Gradnetz (alle 5′, im Plan jede Minute)
  const gridMin = meta.grid ?? 5;
  {
    const [sB, wB, nB, eB] = data.bbox, per = 60 / gridMin;
    let d = '';
    for (let m = Math.ceil(sB * per); m <= nB * per; m++) { const y = p.y(m / per); d += `M0 ${f1(y)}H${f1(W)}`; }
    for (let m = Math.ceil(wB * per); m <= eB * per; m++) { const x = p.x(m / per); d += `M${f1(x)} 0V${f1(H)}`; }
    inner.append(s('path', { d, stroke: COL.grid, 'stroke-width': 0.12, fill: 'none', class: 'graticule' }));
  }

  // Verkehrstrennungsgebiete (INT 1 M 10 ff.): Trennzone magenta getönt, Grenzen gestrichelt, Einbahnwege mit Pfeil
  if (data.tss?.length) {
    const grp = s('g', { class: 'tss', fill: 'none', stroke: COL.magenta });
    const path = (t: { pts: number[] }, close: boolean) => { let d = ''; for (let i = 0; i < t.pts.length; i += 2) d += `${i ? 'L' : 'M'}${f1(p.x(t.pts[i]))} ${f1(p.y(t.pts[i + 1]))}`; return close ? `${d}Z` : d; };
    for (const t of data.tss) {
      if (t.type === 'zone') grp.append(s('path', { d: path(t, true), fill: COL.magenta, 'fill-opacity': 0.16, stroke: 'none' }));
      else if (t.type === 'boundary') grp.append(s('path', { d: path(t, false), 'stroke-width': 0.35, 'stroke-dasharray': '2.4 1.2', opacity: 0.8 }));
      else if (t.type === 'line') grp.append(s('path', { d: path(t, false), 'stroke-width': 0.9, opacity: 0.35 }));
    }
    // Pfeile der Einbahnwege: entlang der Mittellinie etwa alle 50 mm, in Fahrtrichtung
    for (const t of data.tss) {
      if (t.type !== 'lane') continue;
      const xy: [number, number][] = [];
      for (let i = 0; i < t.pts.length; i += 2) xy.push([p.x(t.pts[i]), p.y(t.pts[i + 1])]);
      let next = 20;
      for (let i = 1, run = 0; i < xy.length; i++) {
        const [ax, ay] = xy[i - 1], [bx, by] = xy[i], L = Math.hypot(bx - ax, by - ay);
        const rot = (Math.atan2(bx - ax, -(by - ay)) / D2R + 360) % 360;
        while (next <= run + L) {
          const f = (next - run) / L, x = ax + (bx - ax) * f, y = ay + (by - ay) * f;
          if (x > 0 && y > 0 && x < W && y < H) grp.append(s('path', { d: 'M-1.2 5V-2H-2.6L0 -6L2.6 -2H1.2V5Z', transform: `translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)})`, 'stroke-width': 0.3, fill: COL.paper, 'fill-opacity': 0.6, class: 'tss-arrow' }));
          next += 50;
        }
        run += L;
      }
    }
    inner.append(grp);
  }

  // Lotungen: lockeres Raster mit leichter Verschiebung, nicht an Land und nicht im ganz Flachen.
  // Wo später ein Seezeichen oder eine Beschriftung steht, fallen sie wieder weg (siehe unten).
  const soundings: { el: SVGTextElement; x0: number; y0: number; x1: number; y1: number }[] = [];
  {
    const grp = s('g', { class: 'soundings', fill: COL.ink, 'font-style': 'italic', 'text-anchor': 'middle' });
    const step = 16;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) {
      const xx = x + (rnd() - 0.5) * step * 0.6, yy = y + (rnd() - 0.5) * step * 0.6;
      const lon = p.lon(xx), lat = p.lat(yy);
      const d = depth.at(lon, lat);
      if (onLand(lon, lat)) continue;
      // trockenfallende Höhe über Kartennull: unterstrichen (INT 1 I 15)
      if (d <= -0.3 && d > -6) {
        const hgt = -d, m = Math.floor(hgt), dm = Math.round((hgt - m) * 10);
        const t = s('text', { x: f1(xx), y: f1(yy), 'font-size': 2.3, class: 't-sound', 'text-decoration': 'underline' }, String(m));
        if (dm > 0 && dm < 10) t.append(s('tspan', { 'font-size': '70%', dy: '0.25em' }, String(dm)));
        grp.append(t);
        soundings.push({ el: t, x0: xx - 1.5, y0: yy - 1.9, x1: xx + 1.5, y1: yy + 0.9 });
        continue;
      }
      if (!(d >= 1)) continue;
      const m = Math.floor(d), dm = Math.round((d - m) * 10);
      const t = s('text', { x: f1(xx), y: f1(yy), 'font-size': 2.3, class: 't-sound' }, String(m));
      const sub = d < 21 && dm > 0 && dm < 10;
      if (sub) t.append(s('tspan', { 'font-size': '70%', dy: '0.25em' }, String(dm)));
      grp.append(t);
      const w = (String(m).length + (sub ? 0.7 : 0)) * 1.25;
      soundings.push({ el: t, x0: xx - w / 2, y0: yy - 1.9, x1: xx + w / 2 + (sub ? 0.4 : 0), y1: yy + 0.9 });
    }
    inner.append(grp);
  }

  // Orts- und Inselnamen: Inseln auf ihrem Inneren (r: Inkreis); passt der Name nicht drauf, steht er daneben
  {
    const grp = s('g', { class: 'places', 'text-anchor': 'middle', fill: COL.ink });
    for (const pl of data.places) {
      const size = ks * (pl.kind === 'town' ? 3.2 : pl.kind === 'island' ? 3.6 : pl.kind === 'village' ? 2.4 : pl.kind === 'islet' ? 2 : 0);
      if (!size) continue;
      const x = p.x(pl.lon), y = p.y(pl.lat);
      const isl = pl.kind === 'island' || pl.kind === 'islet';
      const name = pl.kind === 'island' ? pl.name.toUpperCase() : pl.name;
      const attrs: Record<string, string | number> = {
        x: f1(x), y: f1(isl ? y + size * 0.35 : y - 1.4), 'font-size': size, class: `t-${pl.kind}`,
        'font-weight': pl.kind === 'town' || pl.kind === 'island' ? 700 : 400,
        'letter-spacing': pl.kind === 'island' ? f1(0.8 * ks) : 0,
      };
      if (isl) {
        const rmm = ((pl.r ?? 0) * 1000) / meta.scale;
        const width = name.length * size * 0.62;
        if (width > rmm * 3.2 && pl.kind === 'islet') { attrs.x = f1(x + Math.max(rmm, 0.8) + 1); attrs['text-anchor'] = 'start'; }
      } else grp.append(s('circle', { cx: f1(x), cy: f1(y), r: 0.5, fill: COL.ink, class: `p-${pl.kind}` }));
      grp.append(s('text', attrs, name));
    }
    inner.append(grp);
  }

  // Kompassrosen: vorgegeben oder automatisch über Land (verdeckt kein Fahrwasser), bevorzugt oben bzw. oben rechts
  {
    const R = 32;
    if (meta.roses?.length) for (const [lon, lat] of meta.roses) inner.append(compassRose(p.x(lon), p.y(lat), R, meta));
    else {
      const landShare = (x: number, y: number) => {
        let ok = 0, n = 0;
        for (let a = 0; a < 360; a += 30) for (const r of [0, R * 0.5, R * 0.85]) {
          const xx = x + Math.cos(a * D2R) * r, yy = y + Math.sin(a * D2R) * r; n++;
          if (onLand(p.lon(xx), p.lat(yy))) ok++;
        }
        return ok / n;
      };
      const cand: { x: number; y: number; f: number }[] = [];
      for (let y = R + 4; y < H - R - 4; y += 10) for (let x = R + 4; x < W - R - 4; x += 10) {
        const f = landShare(x, y);
        if (f > 0.75) cand.push({ x, y, f: f + 0.35 * (1 - y / H) + 0.1 * (x / W) });
      }
      cand.sort((a, b) => b.f - a.f);
      const picked: typeof cand = [];
      for (const c of cand) {
        if (picked.length >= (meta.roseCount ?? 2)) break;
        if (picked.every((q) => Math.hypot(q.x - c.x, q.y - c.y) > W * 0.4)) picked.push(c);
      }
      for (const c of picked) inner.append(compassRose(c.x, c.y, R, meta));
    }
  }

  // Seezeichen und Feuer
  const lights: Rendered['lights'] = [];
  const lightLabels: Rendered['lightLabels'] = [];
  {
    const sectorG = s('g', { class: 'sectors' });
    const markG = s('g', { class: 'marks' });
    const labelG = s('g', { class: 'mark-labels', fill: COL.ink });
    inner.append(sectorG, markG, labelG);
    const prio = (m: Mark) => (m.type === 'light_major' ? 0 : m.name ? 1 : /^buoy/.test(m.type) ? 3 : 2);
    const placed: [number, number, number, number][] = [];
    // Platz aller Zeichen vorab (Tonnen und Baken stehen über ihrem Fußpunkt, darunter das Farbkürzel):
    // Beschriftungen weichen ihnen aus, Lotungen darunter fallen weg
    const sorted = [...data.marks].sort((a, b) => prio(a) - prio(b)).filter((m) => { const x = p.x(m.lon), y = p.y(m.lat); return x >= 0 && y >= 0 && x <= W && y <= H; });
    const markBox = new Map<Mark, [number, number, number, number]>();
    const k = meta.markScale ?? 1;
    for (const m of sorted) if (m.type !== 'sea_area') { const x = p.x(m.lon), y = p.y(m.lat); markBox.set(m, [x - 2 * k, y - 6.5 * k, x + 2.6 * k, y + 2.3 * k]); }
    const placedMarks = [...markBox.values()];
    const free = (own: Mark, x0: number, y0: number, w: number, h: number, overMarks = false) => {
      const ov = ([a, b, c, d]: [number, number, number, number]) => x0 < c && x0 + w > a && y0 < d && y0 + h > b;
      if (placed.some(ov)) return false;
      if (!overMarks) for (const [mm, bx] of markBox) if (mm !== own && ov(bx)) return false;
      placed.push([x0, y0, x0 + w, y0 + h]); return true;
    };
    for (const m of sorted) {
      const x = p.x(m.lon), y = p.y(m.lat);
      if (m.type === 'sea_area') {
        if (m.name) labelG.append(s('text', { x: f1(x), y: f1(y), 'font-size': 3.4, 'font-style': 'italic', fill: COL.blue, 'text-anchor': 'middle', 'letter-spacing': 0.4, class: 't-sea' }, m.name));
        continue;
      }
      const sym = markSymbol(m, x, y);
      if (k !== 1) sym.setAttribute('transform', `${sym.getAttribute('transform')} scale(${k})`);
      markG.append(sym);
      if (m.light) {
        lights.push({ mark: m, x, y });
        if (m.light.sectors?.some((sc) => !(sc.start === 0 && sc.end === 360))) { const arcs = sectorArcs(m, x, y); if (k !== 1) arcs.setAttribute('transform', `${arcs.getAttribute('transform')} scale(${k})`); sectorG.append(arcs); }
        const big = m.type === 'light_major';
        const txt = lightLabel(m.light, big || !/^buoy/.test(m.type));
        const fs = (big ? 2.4 : 1.8) * k, w = txt.length * fs * 0.5, h = fs * (big && m.name ? 2.4 : 1.1);
        // erste freie Lage: rechts unten (üblich), rechts oben, links unten, links oben, weiter unten; ist keine frei,
        // lieber über einem Nachbarzeichen als gar nicht – nur nie über einer anderen Beschriftung
        const spots = ([[1, 3.2], [1, -5.2], [-1, 3.2], [-1, -5.2], [1, 6.4], [-1, 6.4]] as const).map(([side, dy]) => ({ side, ty: y + dy * k, tx: x + side * 2.6 * k }));
        const fits = (c: (typeof spots)[number], over: boolean) => free(m, c.side > 0 ? c.tx : c.tx - w, c.ty - fs, w, h, over);
        const spot = spots.find((c) => fits(c, false)) ?? (fits(spots[0], true) ? spots[0] : undefined);
        if (!spot) continue;
        const anchor = spot.side > 0 ? 'start' : 'end', lx0 = spot.side > 0 ? spot.tx - 0.2 : spot.tx - txt.length * fs * 0.52;
        labelG.append(s('text', { x: f1(spot.tx), y: f1(spot.ty), 'font-size': fs, fill: COL.ink, 'text-anchor': anchor, class: big ? 't-major' : 't-light' }, txt));
        lightLabels.push({ mark: m, x0: lx0, y0: spot.ty - fs, x1: spot.side > 0 ? spot.tx + txt.length * fs * 0.52 : spot.tx + 0.2, y1: spot.ty + fs * 0.3 });
        if (big && m.name) labelG.append(s('text', { x: f1(spot.tx), y: f1(spot.ty), dy: '1.2em', 'font-size': 2.4 * k, 'font-weight': 700, 'text-anchor': anchor, class: 't-major' }, m.name));
      } else if (m.name && /landmark/.test(m.type)) {
        labelG.append(s('text', { x: f1(x + 1.8 * k), y: f1(y - 1.2 * k), 'font-size': 1.9 * k, class: 't-landmark' }, m.name));
        placed.push([x + 1.8 * k, y - 3 * k, x + (1.8 + m.name.length) * k, y - 0.6 * k]);
      }
    }
    // Lotungen unter Zeichen und Beschriftungen entfernen
    const hit = (a: { x0: number; y0: number; x1: number; y1: number }, b: number[]) => a.x0 < b[2] && a.x1 > b[0] && a.y0 < b[3] && a.y1 > b[1];
    for (const so of soundings) if (placed.some((b) => hit(so, b)) || placedMarks.some((b) => hit(so, b))) so.el.remove();
  }

  // Plangrenzen: Rahmen mit Buchstaben oben links (Klick öffnet den Plan)
  const planBoxes: Rendered['planBoxes'] = [];
  for (const pl of meta.plans ?? []) {
    const [ps, pw, pn, pe] = pl.bbox, x0 = p.x(pw), x1 = p.x(pe), y0 = p.y(pn), y1 = p.y(ps), b = 5.5;
    const g = s('g', { class: 'plan-limit' });
    g.append(s('title', {}, `Plan ${pl.id} – ${pl.title}, 1 : ${pl.scale.toLocaleString('de-DE')} (anklicken)`));
    g.append(s('rect', { x: f1(x0), y: f1(y0), width: f1(x1 - x0), height: f1(y1 - y0), fill: 'none', stroke: COL.ink, 'stroke-width': 0.3 }));
    g.append(s('rect', { x: f1(x0), y: f1(y0), width: b, height: b, fill: COL.paper, stroke: COL.ink, 'stroke-width': 0.3 }));
    g.append(s('text', { x: f1(x0 + b / 2), y: f1(y0 + b * 0.78), 'font-size': 4.4, 'font-weight': 700, 'text-anchor': 'middle', fill: COL.ink }, pl.id));
    inner.append(g);
    planBoxes.push({ id: pl.id, x0, y0, x1: x0 + b, y1: y0 + b });
  }

  // Stromrauten (INT 1 H 46): magentafarbene Raute mit Buchstabe; Klick schlägt die Gezeitenstromtabelle auf
  const rautenBoxes: Rendered['rautenBoxes'] = [];
  {
    const k = Math.max(1.2, meta.markScale ?? 1), hw = 3.2 * k, hh = 4.2 * k;
    for (const r of meta.rauten ?? []) {
      const x = p.x(r.lon), y = p.y(r.lat);
      const g = s('g', { class: 'raute' });
      g.append(s('title', {}, `Gezeitenstromangabe ${r.id} – Werte in der Gezeitenstromtabelle (anklicken)`));
      g.append(s('path', { d: `M${f1(x)} ${f1(y - hh)}L${f1(x + hw)} ${f1(y)}L${f1(x)} ${f1(y + hh)}L${f1(x - hw)} ${f1(y)}Z`, fill: COL.paper, stroke: COL.magenta, 'stroke-width': 0.45 * k }));
      g.append(s('text', { x: f1(x), y: f1(y + 1.35 * k), 'font-size': 3.6 * k, 'font-weight': 700, 'text-anchor': 'middle', fill: COL.magenta }, r.id));
      inner.append(g);
      rautenBoxes.push({ id: r.id, x0: x - hw, y0: y - hh, x1: x + hw, y1: y + hh });
    }
  }

  // Kartenrahmen mit Randskalen
  root.append(frame(data, p, gridMin));

  // Titel und Hinweise
  {
    const t = s('g', { class: 'title', fill: COL.ink });
    t.append(s('text', { x: f1(W / 2), y: -20, 'font-size': 7, 'font-weight': 700, 'text-anchor': 'middle', 'letter-spacing': 0.5 }, meta.title));
    t.append(s('text', { x: f1(W / 2), y: -13, 'font-size': 3.2, 'text-anchor': 'middle' }, meta.subtitle));
    t.append(s('text', { x: f1(W / 2), y: f1(H + 17), 'font-size': 2.8, 'text-anchor': 'middle', 'font-weight': 700, fill: COL.magenta }, 'ÜBUNGSKARTE – NICHT ZUR NAVIGATION'));
    t.append(s('text', { x: f1(W / 2), y: f1(H + 22), 'font-size': 2.2, 'text-anchor': 'middle' },
      `Mercatorprojektion · WGS 84 · Maßstab 1 : ${meta.scale.toLocaleString('de-DE')} (${fmtLat((data.bbox[0] + data.bbox[2]) / 2, 0)}) · ${meta.datum ?? 'Tiefen in Metern unter mittlerem Wasserstand'}`));
    t.append(s('text', { x: f1(W / 2), y: f1(H + 25.5), 'font-size': 2.2, 'text-anchor': 'middle' }, data.attribution));
    root.append(t);
  }
  return { root, lights, lightLabels, onLand, planBoxes, rautenBoxes };
}

/** Randskalen: Breite links/rechts, Länge oben/unten, Minuten abwechselnd schwarz/weiß, Zehntel als Striche */
function frame(data: ChartData, p: Projection, gridMin = 5): SVGGElement {
  const W = p.width, H = p.height;
  const [sB, wB, nB, eB] = data.bbox;
  const g = s('g', { class: 'frame' });
  const B = 4; // Breite des Skalenbands
  g.append(s('rect', { x: -B, y: -B, width: f1(W + 2 * B), height: f1(H + 2 * B), fill: 'none', stroke: COL.ink, 'stroke-width': 0.35 }));
  g.append(s('rect', { x: 0, y: 0, width: f1(W), height: f1(H), fill: 'none', stroke: COL.ink, 'stroke-width': 0.25 }));
  let bars = '', ticks = '';
  const labels = s('g', { 'font-size': 2.4, fill: COL.ink, class: 't-frame' });
  // Breite
  for (let m = Math.floor(sB * 60); m < nB * 60; m++) {
    const y1 = Math.max(0, Math.min(H, p.y(m / 60))), y2 = Math.max(0, Math.min(H, p.y((m + 1) / 60)));
    if (m % 2 === 0) bars += `M${-B} ${f1(y2)}h${B / 2}V${f1(y1)}h${-B / 2}ZM${f1(W + B / 2)} ${f1(y2)}h${B / 2}V${f1(y1)}h${-B / 2}Z`;
    for (let t = 1; t < 10; t++) {
      const lat = (m + t / 10) / 60; if (lat < sB || lat > nB) continue;
      const y = p.y(lat), L = t === 5 ? B * 0.75 : B / 2;
      ticks += `M0 ${f1(y)}h${-L}M${f1(W)} ${f1(y)}h${L}`;
    }
    if (m % gridMin === 0 && m / 60 >= sB) {
      const y = p.y(m / 60), deg = Math.floor(m / 60), min = m % 60;
      const txt = min === 0 ? `${deg}°` : `${String(min).padStart(2, '0')}′`;
      labels.append(s('text', { x: -B - 1, y: f1(y + 0.8), 'text-anchor': 'end' }, txt));
      labels.append(s('text', { x: f1(W + B + 1), y: f1(y + 0.8) }, txt));
    }
  }
  // Länge
  for (let m = Math.floor(wB * 60); m < eB * 60; m++) {
    const x1 = Math.max(0, Math.min(W, p.x(m / 60))), x2 = Math.max(0, Math.min(W, p.x((m + 1) / 60)));
    if (m % 2 === 0) bars += `M${f1(x1)} ${-B}h${f1(x2 - x1)}v${B / 2}h${f1(x1 - x2)}ZM${f1(x1)} ${f1(H + B / 2)}h${f1(x2 - x1)}v${B / 2}h${f1(x1 - x2)}Z`;
    for (let t = 1; t < 10; t++) {
      const lon = (m + t / 10) / 60; if (lon < wB || lon > eB) continue;
      const x = p.x(lon), L = t === 5 ? B * 0.75 : B / 2;
      ticks += `M${f1(x)} 0v${-L}M${f1(x)} ${f1(H)}v${L}`;
    }
    if (m % gridMin === 0 && m / 60 >= wB) {
      const x = p.x(m / 60), deg = Math.floor(m / 60), min = m % 60;
      const txt = min === 0 ? `${deg}°` : `${String(min).padStart(2, '0')}′`;
      labels.append(s('text', { x: f1(x), y: -B - 1, 'text-anchor': 'middle' }, txt));
      labels.append(s('text', { x: f1(x), y: f1(H + B + 3), 'text-anchor': 'middle' }, txt));
    }
  }
  // Teilung zwischen den Halbbändern
  g.append(s('path', { d: `M${-B / 2} 0V${f1(H)}M${f1(W + B / 2)} 0V${f1(H)}M0 ${-B / 2}H${f1(W)}M0 ${f1(H + B / 2)}H${f1(W)}`, stroke: COL.ink, 'stroke-width': 0.12 }));
  g.append(s('path', { d: bars, fill: COL.ink }), s('path', { d: ticks, stroke: COL.ink, 'stroke-width': 0.12 }), labels);
  return g;
}

/** Kompassrose: außen rechtweisend, innen missweisend mit Angabe der Missweisung */
function compassRose(cx: number, cy: number, R: number, meta: ChartMeta): SVGGElement {
  const g = s('g', { class: 'rose', transform: `translate(${f1(cx)} ${f1(cy)})`, stroke: COL.magenta, fill: COL.magenta });
  const ring = (r: number, rot: number, labels: boolean) => {
    let d = '';
    for (let a = 0; a < 360; a++) {
      const L = a % 10 === 0 ? 2.4 : a % 5 === 0 ? 1.6 : 0.9;
      const t = (a + rot) * D2R, sx = Math.sin(t), cy2 = -Math.cos(t);
      d += `M${f1(sx * r)} ${f1(cy2 * r)}L${f1(sx * (r - L))} ${f1(cy2 * (r - L))}`;
    }
    g.append(s('circle', { r: f1(r), fill: 'none', 'stroke-width': 0.2 }));
    g.append(s('path', { d, 'stroke-width': 0.12, fill: 'none' }));
    if (labels) for (let a = 0; a < 360; a += 10) {
      const t = (a + rot) * D2R;
      g.append(s('text', { x: 0, y: f1(-(r - 4.3)), transform: `rotate(${a + rot})`, 'font-size': 1.9, 'text-anchor': 'middle', stroke: 'none' }, String(a).padStart(3, '0')));
      void t;
    }
  };
  ring(R, 0, true);
  ring(R - 7, meta.variation, false);
  // Nordpfeile: rw (Stern) und mw (Pfeil)
  g.append(s('path', { d: `M0 ${-R + 7}L1.4 ${-R + 11}L-1.4 ${-R + 11}Z`, stroke: 'none' }));
  const mv = s('g', { transform: `rotate(${meta.variation})` });
  mv.append(s('path', { d: `M0 ${-(R - 8)}V${R - 8}M0 0`, 'stroke-width': 0.2, fill: 'none' }));
  mv.append(s('path', { d: `M0 ${-(R - 8)}l1.2 3.6h-2.4z`, stroke: 'none' }));
  g.append(mv);
  g.append(s('path', { d: `M${-R} 0H${R}M0 ${-R}V${R}`, 'stroke-width': 0.12 }));
  const v = Math.abs(meta.variation), vd = Math.floor(v), vm = Math.round((v - vd) * 60);
  const ch = Math.round(meta.annualChange * 60);
  g.append(s('text', { y: -3.5, 'font-size': 2.1, 'text-anchor': 'middle', stroke: 'none' }, `${vd}°${String(vm).padStart(2, '0')}′${meta.variation >= 0 ? 'E' : 'W'} ${meta.variationYear}`));
  g.append(s('text', { y: 5.5, 'font-size': 1.9, 'text-anchor': 'middle', stroke: 'none' }, `(${Math.abs(ch)}′${ch >= 0 ? 'E' : 'W'} jährlich)`));
  return g;
}

/** Feuersektoren: farbige Bögen um das Feuer, Grenzen gestrichelt; Sektoren sind von See aus gepeilt */
export function sectorArcs(m: Mark, x: number, y: number): SVGGElement {
  const g = s('g', { transform: `translate(${f1(x)} ${f1(y)})` });
  const r = m.type === 'light_major' ? 16 : 10;
  const pt = (a: number, rr: number) => [Math.sin(a * D2R) * rr, -Math.cos(a * D2R) * rr];
  const limits = new Set<number>();
  for (const sc of m.light!.sectors ?? []) {
    if (sc.start === undefined || sc.end === undefined) continue;
    let span = (sc.end - sc.start + 360) % 360; if (span === 0) span = 360;
    if (span >= 359) continue;   // Rundumfeuer: kein Sektor, keine Grenzen
    // Sektorgrenzen sind Peilungen von See zum Feuer; vom Feuer aus gesehen um 180° gedreht
    const a0 = (sc.start + 180) % 360;
    const [sx, sy] = pt(a0, r), [ex, ey] = pt(a0 + span, r);
    const col = sc.colour === 'white' ? '#c9a400' : colHex(sc.colour);
    g.append(s('path', { d: `M${f1(sx)} ${f1(sy)}A${r} ${r} 0 ${span > 180 ? 1 : 0} 1 ${f1(ex)} ${f1(ey)}`, fill: 'none', stroke: col, 'stroke-width': 0.9, opacity: 0.8 }));
    if (span > 8) { const [tx, ty] = pt(a0 + span / 2, r + 1.8); g.append(s('text', { x: f1(tx), y: f1(ty), 'font-size': 2, 'text-anchor': 'middle', 'dominant-baseline': 'middle', fill: COL.ink, 'font-style': 'italic' }, colAbbr(sc.colour ?? ''))); }
    limits.add(Math.round(a0 * 10) / 10); limits.add(Math.round(((a0 + span) % 360) * 10) / 10);
  }
  for (const a of limits) { const [lx, ly] = pt(a, r + 3); g.append(s('path', { d: `M0 0L${f1(lx)} ${f1(ly)}`, stroke: COL.ink, 'stroke-width': 0.1 })); }
  return g;
}

/** Seezeichen-Symbol (vereinfacht nach INT 1): Lagepunkt unten, Form darüber leicht geneigt */
export function markSymbol(m: Mark, x: number, y: number): SVGGElement {
  const g = s('g', { transform: `translate(${f1(x)} ${f1(y)})`, class: `mark ${m.type}` });
  const cols = (m.colour ?? '').split(/[;:]/);
  const c0 = colHex(cols[0]);
  const t = m.type, cat = m.cat ?? '';
  const flare = () => g.append(s('path', { d: 'M0 0 C1.2 -0.4 3.6 -3.2 3.4 -4 C3.1 -4.7 1.4 -3 0 0Z', fill: COL.magenta, opacity: 0.9 }));
  const pos = () => g.append(s('circle', { r: 0.35, fill: 'none', stroke: COL.ink, 'stroke-width': 0.15 }));
  // Farben als Abkürzung unter dem Zeichen, z. B. BY, RW (INT 1 Q 2–5)
  const colourTag = () => {
    const ab = cols.filter((c) => c && c !== 'grey').map((c) => (c.trim() === 'black' ? 'B' : colAbbr(c))).join('');
    if (ab) g.append(s('text', { y: 1.8, 'font-size': 1.3, 'text-anchor': 'middle', 'font-style': 'italic', fill: COL.ink, class: 'm-col' }, ab));
  };
  if (t.startsWith('buoy')) {
    if (m.light) flare();
    const tilt = s('g', { transform: 'rotate(-20)' });
    const shape = m.shape ?? (t === 'buoy_lateral' ? (/port/.test(cat) || cols[0] === 'red' ? 'can' : 'conical') : t === 'buoy_safe_water' ? 'spherical' : 'pillar');
    // Umriss je Form (INT 1 Q 20 ff.), oberes Ende für das Toppzeichen
    const BODY: Record<string, [string, number]> = {
      can: ['M-0.9 -0.3H0.9V-2.4H-0.9Z', -2.4],
      conical: ['M-1 -0.3L1 -0.3L0 -2.6Z', -2.6],
      spherical: ['M-1 -0.3A1.1 1.1 0 1 1 1 -0.3Z', -1.86],
      spar: ['M-0.3 -0.3H0.3V-3H-0.3Z', -3],
      pillar: ['M-0.9 -0.3L0.9 -0.3L0.4 -3.2L-0.4 -3.2Z', -3.2],
    };
    const [d, top] = BODY[shape] ?? BODY.pillar;
    // Farben: waagerechte Bänder von oben nach unten, senkrechte Streifen bei „vertical“ (Ansteuerungstonne rot-weiß)
    const cl = (cols.filter(Boolean).length ? cols : ['']).map(colHex);
    const vertical = m.pattern === 'vertical' || (t === 'buoy_safe_water' && cl.length > 1);
    if (cl.length > 1) {
      const id = `bc${++clipNo}`;
      tilt.append(s('clipPath', { id }, s('path', { d })));
      const band = s('g', { 'clip-path': `url(#${id})` });
      if (vertical) { const hw = shape === 'spar' ? 0.3 : 1, k = 4; for (let i = 0; i < k; i++) band.append(s('rect', { x: -hw + ((2 * hw) / k) * i, y: top - 0.1, width: (2 * hw) / k + 0.01, height: -top + 0.2, fill: cl[i % cl.length] })); }
      else { const h = (-0.3 - top) / cl.length; cl.forEach((c, i) => band.append(s('rect', { x: -1.2, y: top + h * i, width: 2.4, height: h + 0.01, fill: c }))); }
      tilt.append(band, s('path', { d, fill: 'none', stroke: COL.ink, 'stroke-width': 0.15 }));
    } else tilt.append(s('path', { d, fill: cl[0], stroke: COL.ink, 'stroke-width': 0.15 }));
    tilt.append(topmarkSym(m, top - 0.25, cl[0]));
    g.append(tilt); pos(); colourTag();  } else if (t.startsWith('beacon')) {
    if (m.light) flare();
    g.append(s('path', { d: 'M0 0V-3.4', stroke: c0 === '#999' ? COL.ink : c0, 'stroke-width': 0.45 }));
    if (/broom/.test(m.topmark ?? '')) g.append(s('path', { d: 'M0 -3.4L-0.8 -4.6M0 -3.4L0 -4.8M0 -3.4L0.8 -4.6', stroke: COL.ink, 'stroke-width': 0.2 }));
    else g.append(topmarkSym(m, -3.5, c0 === '#999' ? COL.ink : c0));
    pos(); colourTag();
  } else if (t === 'light_major' || t === 'light_minor' || t === 'landmark') {
    if (m.light) flare();
    if (t === 'light_major') g.append(s('path', { d: star(1.9, 0.75), fill: COL.ink }));
    else if (t === 'landmark') g.append(landmarkSym(m));
    else g.append(s('path', { d: star(1.2, 0.48), fill: COL.ink }));
  } else if (t === 'wreck') {
    // INT 1 K 24 (Rumpf sichtbar), K 28 (gefährlich, gepunkteter Kreis), K 29 (ungefährlich)
    if (m.cat === 'hull_showing') g.append(s('path', { d: 'M-2 0.3H1.2L2 -0.9M-0.6 0.3L-0.2 -1.2', fill: 'none', stroke: COL.ink, 'stroke-width': 0.3, 'stroke-linecap': 'round' }));
    else {
      if (m.cat !== 'non-dangerous') g.append(s('ellipse', { rx: 2.6, ry: 1.7, fill: '#c9e2f0', stroke: COL.ink, 'stroke-width': 0.15, 'stroke-dasharray': '0.15 0.35', 'stroke-linecap': 'round' }));
      g.append(s('path', { d: 'M-2 0H2M-1 -0.7V0.7M0 -1V1M1 -0.7V0.7', stroke: COL.ink, 'stroke-width': 0.22 }));
    }
  } else if (t === 'rock') {
    g.append(s('path', { d: 'M-1 0H1M0 -1V1', stroke: COL.ink, 'stroke-width': 0.22 }));
    for (const [dx, dy] of [[0.6, 0.6], [-0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]]) g.append(s('circle', { cx: dx, cy: dy, r: 0.18, fill: COL.ink }));
  } else if (t === 'obstruction') {
    if (m.cat === 'foul_ground') g.append(s('path', { d: 'M-0.5 -1.1L-0.9 1.1M0.6 -1.1L0.2 1.1M-1.2 -0.4H1M-1.3 0.4H0.9', stroke: COL.ink, 'stroke-width': 0.18 }));
    else g.append(s('circle', { r: 1.6, fill: '#c9e2f0', stroke: COL.ink, 'stroke-width': 0.15, 'stroke-dasharray': '0.15 0.35', 'stroke-linecap': 'round' }));
  } else {
    g.append(s('circle', { r: 0.5, fill: COL.ink }));
  }
  g.dataset.name = m.name ?? '';
  return g;
}
let clipNo = 0;
/** Toppzeichen über einem Zeichen (y0: Unterkante), Farbe nach Art des Zeichens */
function topmarkSym(m: Mark, y0: number, colour: string): SVGGElement {
  const g = s('g', {}), t = m.type, tm = m.topmark ?? '';
  const ink = COL.ink, st = { stroke: ink, 'stroke-width': 0.1 };
  const cone = (y: number, up: boolean, c = ink) => s('path', { d: up ? `M-0.6 ${y}L0.6 ${y}L0 ${y - 1}Z` : `M-0.6 ${y - 1}L0.6 ${y - 1}L0 ${y}Z`, fill: c, ...st });
  const ball = (y: number, c: string) => s('circle', { cy: y - 0.4, r: 0.4, fill: c, ...st });
  if (t.endsWith('cardinal')) {
    const c = m.cat ?? (/up/.test(tm) ? 'north' : /down/.test(tm) ? 'south' : /base/.test(tm) ? 'east' : 'west');
    g.append(cardinalTop(c, y0));
  } else if (t.endsWith('isolated_danger') || tm === '2 spheres') g.append(ball(y0, ink), ball(y0 - 0.95, ink));
  else if (t.endsWith('safe_water')) g.append(ball(y0, COL.red));
  else if (tm.includes('rhombus')) g.append(s('path', { d: `M0 ${y0}L0.5 ${y0 - 0.6}L0 ${y0 - 1.2}L-0.5 ${y0 - 0.6}Z`, fill: colour, ...st }), ball(y0 - 1.25, colour));
  else if (tm.includes('sphere')) g.append(ball(y0, colour));
  else if (tm.includes('triangle')) g.append(cone(y0, !tm.includes('down'), colour));
  else if (t.endsWith('special_purpose') || tm.includes('x-shape')) g.append(s('path', { d: `M-0.45 ${y0 - 0.9}L0.45 ${y0}M0.45 ${y0 - 0.9}L-0.45 ${y0}`, stroke: ink, 'stroke-width': 0.22 }));
  else if (tm.includes('cone')) g.append(cone(y0, !tm.includes('down'), colour));
  else if (tm.includes('cylinder') || tm.includes('can') || tm.includes('square')) g.append(s('rect', { x: -0.5, y: y0 - 1, width: 1, height: 1, fill: colour, ...st }));
  else if (tm.includes('flag')) g.append(s('path', { d: `M0 ${y0}V${y0 - 1.2}L0.9 ${y0 - 0.9}L0 ${y0 - 0.6}`, fill: colour, stroke: ink, 'stroke-width': 0.1 }));
  return g;
}
/** Landmarken nach INT 1 (Abschnitt E): Lagekreis mit Zeichen für Kirche, Turm, Windrad, Schornstein */
function landmarkSym(m: Mark): SVGGElement {
  const g = s('g', { fill: 'none', stroke: COL.ink, 'stroke-width': 0.22 });
  const foot = s('circle', { r: 0.35, 'stroke-width': 0.15 });   // Lage: kleiner Kreis am Fuß des Bildzeichens (INT 1 E 20 ff.)
  if (m.cat === 'windmotor') {
    // E 26.1: Mast mit drei Flügeln
    g.append(s('path', { d: 'M0 -0.35V-3.2M0 -3.2V-4.8M0 -3.2L1.35 -2.4M0 -3.2L-1.35 -2.4' }), foot);
  } else if (m.cat === 'chimney') {
    // E 22: Schornstein mit Rauchfahne
    g.append(s('path', { d: 'M-0.45 -0.35L-0.25 -3.2H0.25L0.45 -0.35', fill: COL.paper }), s('path', { d: 'M0.1 -3.4C0.3 -4.2 1.1 -3.9 1.6 -4.6' }), foot);
  } else if (m.cat === 'tower') {
    // E 20: schlanker Turm
    g.append(s('path', { d: 'M-0.6 -0.35L-0.35 -2.8H0.35L0.6 -0.35M-0.5 -2.8V-3.4H0.5V-2.8', fill: COL.paper }), foot);
  } else {
    // E 10.1: Kirche – Kreuz, in der Mitte der Lagekreis
    g.append(s('path', { d: 'M0 -1.6V-0.35M0 0.35V1.6M-1.6 0H-0.35M0.35 0H1.6', 'stroke-width': 0.28 }), s('circle', { r: 0.35, 'stroke-width': 0.18 }));
  }
  return g;
}
function cardinalTop(cat: string, y0: number): SVGGElement {
  const g = s('g', { fill: COL.ink });
  const up = (y: number) => s('path', { d: `M-0.6 ${y}L0.6 ${y}L0 ${y - 1}Z` });
  const dn = (y: number) => s('path', { d: `M-0.6 ${y - 1}L0.6 ${y - 1}L0 ${y}Z` });
  if (cat === 'north') g.append(up(y0), up(y0 - 1.1));
  else if (cat === 'south') g.append(dn(y0), dn(y0 - 1.1));
  else if (cat === 'east') g.append(dn(y0), up(y0 - 1.1));
  else if (cat === 'west') g.append(up(y0), dn(y0 - 1.1));
  return g;
}
function star(R: number, r: number) {
  let d = '';
  for (let i = 0; i < 10; i++) { const a = (i * 36) * D2R, rr = i % 2 ? r : R; d += `${i ? 'L' : 'M'}${f1(Math.sin(a) * rr)} ${f1(-Math.cos(a) * rr)}`; }
  return `${d}Z`;
}
