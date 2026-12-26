// Danmarks Dybdemodel 50 m lesen: gemeinsam für Kartentisch (import-chart.ts) und Hafenpläne (import-harbors.ts).
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync, inflateSync } from 'node:zlib';

/** Danmarks Dybdemodel (Geodatastyrelsen, 50 m, GeoTIFF Float32, Deflate, Kacheln, EPSG:3034 LCC Europe).
 *  Die ganze Datei (134 MB, Download nach Anmeldung) liegt nur lokal in .cache; eingecheckt ist je Karte ein
 *  Ausschnitt im Originalraster (Tiefe in cm, Uint16, 65535 = keine Angabe), gzip, unter scripts/data/.
 *  Liegt die ganze Datei vor, wird der Ausschnitt daraus neu geschnitten; gerechnet wird immer mit dem Ausschnitt,
 *  damit die Karte mit und ohne die große Datei dieselbe ist.
 *  Nutzungsbedingungen (frei, mit Quellenangabe): scripts/data/DDM50-VILKAAR.md */
export interface DdmCrop { X0: number; Y0: number; R: number; W: number; H: number; date: string; cm: Uint16Array }
const NODATA = 65535;

// EPSG:3034: Lambert konform konisch, Standardparallelen 35° und 65°, Ursprung 52° N 10° E, FE 4000 km, FN 2800 km, GRS80
const lcc = (() => {
  const a = 6378137, fl = 1 / 298.257222101, e = Math.sqrt(2 * fl - fl * fl), rad = Math.PI / 180;
  const mf = (p: number) => Math.cos(p) / Math.sqrt(1 - (e * Math.sin(p)) ** 2);
  const tf = (p: number) => Math.tan(Math.PI / 4 - p / 2) / ((1 - e * Math.sin(p)) / (1 + e * Math.sin(p))) ** (e / 2);
  const p1 = 35 * rad, p2 = 65 * rad, p0 = 52 * rad, l0 = 10 * rad;
  const nn = (Math.log(mf(p1)) - Math.log(mf(p2))) / (Math.log(tf(p1)) - Math.log(tf(p2))), F = mf(p1) / (nn * tf(p1) ** nn), r0 = a * F * tf(p0) ** nn;
  return (lon: number, lat: number): [number, number] => {
    const r = a * F * tf(lat * rad) ** nn, th = nn * (lon * rad - l0);
    return [4000000 + r * Math.sin(th), 2800000 + r0 - r * Math.cos(th)];
  };
})();

/** Ausschnitt für bbox (mit Rand) aus der ganzen GeoTIFF-Datei schneiden */
export function cropFromTiff(file: string, bbox: [number, number, number, number]): DdmCrop {
  const fd = openSync(file, 'r');
  const rd = (pos: number, len: number) => { const b = Buffer.alloc(len); readSync(fd, b, 0, len, pos); return b; };
  const head = rd(0, 8);
  if (head.toString('latin1', 0, 2) !== 'II' || head.readUInt16LE(2) !== 42) throw new Error('DDM: nur klassisches Little-Endian-TIFF');
  const ifd = head.readUInt32LE(4), n = rd(ifd, 2).readUInt16LE(0), ent = rd(ifd + 2, n * 12);
  const tags = new Map<number, { typ: number; cnt: number; val: number }>();
  for (let i = 0; i < n; i++) tags.set(ent.readUInt16LE(i * 12), { typ: ent.readUInt16LE(i * 12 + 2), cnt: ent.readUInt32LE(i * 12 + 4), val: ent.readUInt32LE(i * 12 + 8) });
  const one = (k: number) => tags.get(k)!.val;
  const longs = (k: number) => { const t = tags.get(k)!; const b = rd(t.val, t.cnt * 4); return Array.from({ length: t.cnt }, (_, i) => b.readUInt32LE(i * 4)); };
  const dbls = (k: number) => { const t = tags.get(k)!; const b = rd(t.val, t.cnt * 8); return Array.from({ length: t.cnt }, (_, i) => b.readDoubleLE(i * 8)); };
  const W = one(256), H = one(257), TW = one(322), TH = one(323);
  if (one(259) !== 8 || one(339) !== 3 || (tags.get(317)?.val ?? 1) !== 1) throw new Error('DDM: erwartet Deflate, Float32, ohne Prädiktor');
  const offs = longs(324), lens = longs(325), [R] = dbls(33550), tie = dbls(33922), X0 = tie[3], Y0 = tie[4], across = Math.ceil(W / TW);
  const tiles = new Map<number, Float32Array>();
  const px = (c: number, r: number) => {
    if (c < 0 || r < 0 || c >= W || r >= H) return NaN;
    const ti = Math.floor(r / TH) * across + Math.floor(c / TW);
    let tl = tiles.get(ti);
    if (!tl) { const raw = inflateSync(rd(offs[ti], lens[ti])); tl = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4); tiles.set(ti, tl); }
    const v = tl[(r % TH) * TW + (c % TW)];
    return v > 1e30 || !Number.isFinite(v) ? NaN : v;
  };
  // Pixelfenster: Rand der bbox ins LCC-Raster projiziert, plus 3 Zellen
  const [s, w, nB, e] = bbox; let c0 = Infinity, c1 = -Infinity, r0 = Infinity, r1 = -Infinity;
  for (let i = 0; i <= 40; i++) for (const [lon, lat] of [[w + ((e - w) * i) / 40, s], [w + ((e - w) * i) / 40, nB], [w, s + ((nB - s) * i) / 40], [e, s + ((nB - s) * i) / 40]]) {
    const [x, y] = lcc(lon, lat), c = (x - X0) / R, r = (Y0 - y) / R;
    c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r);
  }
  const cA = Math.floor(c0) - 3, rA = Math.floor(r0) - 3, CW = Math.ceil(c1) + 3 - cA + 1, CH = Math.ceil(r1) + 3 - rA + 1;
  const cm = new Uint16Array(CW * CH);
  for (let r = 0; r < CH; r++) for (let c = 0; c < CW; c++) {
    const v = px(cA + c, rA + r);
    cm[r * CW + c] = Number.isNaN(v) ? NODATA : Math.max(0, Math.min(NODATA - 1, Math.round(v * 100)));
  }
  closeSync(fd);
  return { X0: X0 + cA * R, Y0: Y0 - rA * R, R, W: CW, H: CH, date: statSync(file).mtime.toISOString().slice(0, 10), cm };
}

export const cropFile = (id: string) => `scripts/data/ddm50-${id}.bin.gz`;
export function saveCrop(id: string, c: DdmCrop) {
  const head = Buffer.from(JSON.stringify({ X0: c.X0, Y0: c.Y0, R: c.R, W: c.W, H: c.H, date: c.date, unit: 'cm', nodata: NODATA, crs: 'EPSG:3034' }));
  const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  mkdirSync('scripts/data', { recursive: true });
  writeFileSync(cropFile(id), gzipSync(Buffer.concat([len, head, Buffer.from(c.cm.buffer, c.cm.byteOffset, c.cm.byteLength)]), { level: 9 }));
}
export function loadCrop(id: string): DdmCrop | null {
  if (!existsSync(cropFile(id))) return null;
  const b = gunzipSync(readFileSync(cropFile(id))), n = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + n).toString());
  const body = b.subarray(4 + n), cm = new Uint16Array(body.byteLength / 2);
  for (let i = 0; i < cm.length; i++) cm[i] = body.readUInt16LE(i * 2);
  return { X0: h.X0, Y0: h.Y0, R: h.R, W: h.W, H: h.H, date: h.date, cm };
}

/** Tiefe (m, positiv) an lon/lat, bilinear über gültige Nachbarn; NaN außerhalb oder an Land */
export function ddmSampler(c: DdmCrop) {
  const px = (cc: number, r: number) => { if (cc < 0 || r < 0 || cc >= c.W || r >= c.H) return NaN; const v = c.cm[r * c.W + cc]; return v === NODATA ? NaN : v / 100; };
  return (lon: number, lat: number) => {
    const [x, y] = lcc(lon, lat);
    const fc = (x - c.X0) / c.R - 0.5, fr = (c.Y0 - y) / c.R - 0.5, cc = Math.floor(fc), rr = Math.floor(fr), tx = fc - cc, ty = fr - rr;
    let sum = 0, wsum = 0;
    for (const [dc, dr, w] of [[0, 0, (1 - tx) * (1 - ty)], [1, 0, tx * (1 - ty)], [0, 1, (1 - tx) * ty], [1, 1, tx * ty]] as const) {
      const v = px(cc + dc, rr + dr); if (!Number.isNaN(v) && w > 0) { sum += v * w; wsum += w; }
    }
    return wsum > 0.25 ? sum / wsum : NaN;
  };
}
