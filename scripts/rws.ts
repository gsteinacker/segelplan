// Bodenhöhen von Rijkswaterstaat (Niederlande) für die Hafenpläne (import-harbors.ts).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

/** Drei Raster des Kartendienstes (WCS, EPSG:28992 „RD“, Höhen in m über NAP), in dieser Reihenfolge benutzt:
 *    1mtr    Fahrwasser der Reichsgewässer, 1 m, letzte Peilung (CC0); hier auf 10 m gemittelt
 *    20mtr   Küste und „Vaklodingen“, 20 m, Peilungen bis 2025 (CC0)
 *    zeeland zusammengesetztes Raster aus der Inland-ENC Zeeland, 10 m (ohne Nutzungsbeschränkung)
 *  Alle drei sind laut Anbieter nicht zur Navigation geeignet. Eingecheckt ist je Hafen ein 10-m-Ausschnitt (Int16, cm über NAP), gzip, unter scripts/data/;
 *  fehlt er, wird er neu geladen. Neu laden: Datei löschen */
export interface RwsCrop { X0: number; Y0: number; W: number; H: number; date: string; cm: Int16Array }
const DIENST = 'https://geo.rijkswaterstaat.nl/services/ogc/gdr', R = 10, NODATA = -32768;

/** WGS84 → Rijksdriehoek (Näherungspolynom von Schreutelkamp und Strang van Hees, auf rund 1 m genau) */
export function rd(lon: number, lat: number): [number, number] {
  const p = 0.36 * (lat - 52.1551744), l = 0.36 * (lon - 5.38720621);
  const sum = (k: number[][]) => k.reduce((s, [a, b, c]) => s + c * p ** a * l ** b, 0);
  return [155000 + sum([[0, 1, 190094.945], [1, 1, -11832.228], [2, 1, -114.221], [0, 3, -32.391], [1, 0, -0.705], [3, 1, -2.34], [1, 3, -0.608], [0, 2, -0.008], [2, 3, 0.148]]),
    463000 + sum([[1, 0, 309056.544], [0, 2, 3638.893], [2, 0, 73.077], [1, 2, -157.984], [3, 0, 59.788], [0, 1, 0.433], [2, 2, -6.439], [1, 1, -0.032], [0, 4, 0.092], [1, 4, -0.054]])];
}

interface Raster { w: number; h: number; x0: number; y0: number; zelle: number; z: Float32Array }
/** GeoTIFF des Dienstes: je nach Raster Little- oder Big-Endian, Float32, unkomprimierte Kacheln; keine Angabe wird NaN */
function liesTiff(b: Buffer): Raster {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), le = b.toString('latin1', 0, 2) === 'II';
  const ifd = dv.getUint32(4, le), felder = new Map<number, { typ: number; pos: number }>();
  for (let i = 0; i < dv.getUint16(ifd, le); i++) {
    const p = ifd + 2 + i * 12, typ = dv.getUint16(p + 2, le), len = dv.getUint32(p + 4, le) * (typ === 3 ? 2 : typ === 4 ? 4 : typ === 12 ? 8 : 1);
    felder.set(dv.getUint16(p, le), { typ, pos: len <= 4 ? p + 8 : dv.getUint32(p + 8, le) });
  }
  const wert = (feld: number, i = 0) => {
    const f = felder.get(feld);
    if (!f) throw new Error(`Rijkswaterstaat: TIFF ohne Feld ${feld}`);
    return f.typ === 3 ? dv.getUint16(f.pos + i * 2, le) : f.typ === 12 ? dv.getFloat64(f.pos + i * 8, le) : dv.getUint32(f.pos + i * 4, le);
  };
  if (wert(259) !== 1 || wert(258) !== 32 || wert(339) !== 3) throw new Error('Rijkswaterstaat: erwartet Float32 ohne Kompression');
  const w = wert(256), h = wert(257), tw = wert(322), th = wert(323), quer = Math.ceil(w / tw), z = new Float32Array(w * h);
  for (let ty = 0; ty < h; ty += th) for (let tx = 0; tx < w; tx += tw) {
    const ab = wert(324, (ty / th) * quer + tx / tw);
    for (let y = ty; y < Math.min(h, ty + th); y++) for (let x = tx; x < Math.min(w, tx + tw); x++) {
      const v = dv.getFloat32(ab + ((y - ty) * tw + x - tx) * 4, le);
      z[y * w + x] = Math.abs(v) < 1000 ? v : NaN;
    }
  }
  return { w, h, zelle: wert(34264), x0: wert(34264, 3), y0: wert(34264, 7), z };
}

async function lade(dienst: string, layer: string, [x0, y0, x1, y1]: number[]): Promise<Raster> {
  const url = `${DIENST}/bodemhoogte_${dienst}/ows?service=WCS&version=2.0.1&request=GetCoverage&coverageId=bodemhoogte_${dienst}__${layer}&subset=X(${x0},${x1})&subset=Y(${y0},${y1})&format=image/tiff`;
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'harbour-import' } }), b = Buffer.from(await r.arrayBuffer());
      if (!r.ok || !/^(II|MM)/.test(b.toString('latin1', 0, 2))) throw new Error(`Rijkswaterstaat ${r.status}: ${b.toString('utf8', 0, 300)}`);
      return liesTiff(b);
    } catch (err) { if (i > 3) throw err; await new Promise((res) => setTimeout(res, 3000)); }
  }
}

/** Mittel der gültigen Werte im 10-m-Feld um (x, y); beim gröberen Raster das Feld, in dem der Punkt liegt. NaN, wenn weniger als ein Viertel belegt ist */
function feldMittel(r: Raster, x: number, y: number) {
  const n = Math.max(1, Math.round(R / r.zelle)), c0 = Math.floor((x - R / 2) / r.zelle - r.x0 / r.zelle + 1e-6), z0 = Math.floor((r.y0 - y - R / 2) / r.zelle + 1e-6);
  let sum = 0, k = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = c0 + i, z = z0 + j, v = c < 0 || z < 0 || c >= r.w || z >= r.h ? NaN : r.z[z * r.w + c];
    if (!Number.isNaN(v)) { sum += v; k++; }
  }
  return k >= (n * n) / 4 ? sum / k : NaN;
}

export const rwsDatei = (id: string) => `scripts/data/rws-${id}.bin.gz`;
/** Ausschnitt für bbox (S, W, N, O) aus der eingecheckten Datei, sonst vom Dienst; layer1m: Teilgebiete des 1-m-Rasters */
export async function rwsAusschnitt(id: string, bbox: [number, number, number, number], layer1m: string[], zeeland: boolean): Promise<RwsCrop> {
  const datei = rwsDatei(id);
  if (existsSync(datei)) {
    const b = gunzipSync(readFileSync(datei)), n = b.readUInt32LE(0), kopf = JSON.parse(b.subarray(4, 4 + n).toString()), cm = new Int16Array(kopf.W * kopf.H);
    for (let i = 0; i < cm.length; i++) cm[i] = b.readInt16LE(4 + n + i * 2);
    return { X0: kopf.X0, Y0: kopf.Y0, W: kopf.W, H: kopf.H, date: kopf.date, cm };
  }
  const [s, w, n, o] = bbox, ecken = [rd(w, s), rd(o, s), rd(w, n), rd(o, n)], ab = (v: number) => Math.floor(v / 20) * 20 - 40, auf = (v: number) => Math.ceil(v / 20) * 20 + 40;
  const box = [ab(Math.min(...ecken.map((p) => p[0]))), ab(Math.min(...ecken.map((p) => p[1]))), auf(Math.max(...ecken.map((p) => p[0]))), auf(Math.max(...ecken.map((p) => p[1])))];
  const quellen: [string, Raster][] = [];
  for (const l of layer1m) quellen.push([`1 m ${l}`, await lade('1mtr', `${l}_NAP`, box)]);
  quellen.push(['20 m', await lade('20mtr', 'bodemhoogte_20mtr', box)]);
  if (zeeland) quellen.push(['Zeeland 10 m', await lade('zeeland', 'bodemhoogte_zeeland', box)]);
  const W = (box[2] - box[0]) / R, H = (box[3] - box[1]) / R, cm = new Int16Array(W * H).fill(NODATA), anteil = new Map<string, number>();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) for (const [name, r] of quellen) {
    const v = feldMittel(r, box[0] + (i + 0.5) * R, box[3] - (j + 0.5) * R);
    if (Number.isNaN(v)) continue;
    cm[j * W + i] = Math.round(v * 100); anteil.set(name, (anteil.get(name) ?? 0) + 1);
    break;
  }
  const crop: RwsCrop = { X0: box[0], Y0: box[3], W, H, date: new Date().toISOString().slice(0, 10), cm };
  const kopf = Buffer.from(JSON.stringify({ X0: crop.X0, Y0: crop.Y0, R, W, H, date: crop.date, unit: 'cm NAP', nodata: NODATA, crs: 'EPSG:28992', anteile: Object.fromEntries(anteil) })), len = Buffer.alloc(4);
  len.writeUInt32LE(kopf.length);
  mkdirSync('scripts/data', { recursive: true });
  writeFileSync(datei, gzipSync(Buffer.concat([len, kopf, Buffer.from(cm.buffer, cm.byteOffset, cm.byteLength)]), { level: 9 }));
  console.log(`  ${datei}: ${W} × ${H}, ${[...anteil].map(([k, v]) => `${k} ${Math.round((100 * v) / (W * H))} %`).join(', ')}`);
  return crop;
}

/** Bodenhöhe (m über NAP) an lon/lat, bilinear über gültige Nachbarn; NaN ohne Angabe */
export function rwsSampler(c: RwsCrop) {
  const px = (i: number, j: number) => { const v = i < 0 || j < 0 || i >= c.W || j >= c.H ? NODATA : c.cm[j * c.W + i]; return v === NODATA ? NaN : v / 100; };
  return (lon: number, lat: number) => {
    const [x, y] = rd(lon, lat), fi = (x - c.X0) / R - 0.5, fj = (c.Y0 - y) / R - 0.5, i = Math.floor(fi), j = Math.floor(fj), tx = fi - i, ty = fj - j;
    let sum = 0, gew = 0;
    for (const [di, dj, w] of [[0, 0, (1 - tx) * (1 - ty)], [1, 0, tx * (1 - ty)], [0, 1, (1 - tx) * ty], [1, 1, tx * ty]] as const) {
      const v = px(i + di, j + dj); if (!Number.isNaN(v) && w > 0) { sum += v * w; gew += w; }
    }
    return gew > 0.25 ? sum / gew : NaN;
  };
}
