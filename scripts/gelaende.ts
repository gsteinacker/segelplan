// Geländehöhen aus dem Copernicus-Höhenmodell GLO-30 (rund 30 m, Meter über dem Meeresspiegel; öffentlich, ohne Anmeldung). Es ist ein
// Oberflächenmodell: Wald und Häuser stecken teilweise mit drin. Gelesen werden nur die Kacheln des Ausschnitts (Cloud-Optimized GeoTIFF: Deflate,
// Fließkomma mit Vorhersage 3); sie liegen danach in .cache/glo30.
// Quellenvermerk (Pflicht, in der App): „produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018
// provided under COPERNICUS by the European Union and ESA; all rights reserved“, dazu der Hinweis, dass die Stellen des Programms nicht haften.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const DIENST = 'https://copernicus-dem-30m.s3.amazonaws.com', CACHE = '.cache/glo30';

/** Teil einer Datei; `kopfzeilen` z. B. für eine Anmeldung (Lantmäteriet) */
export async function bytes(url: string, ab: number, n: number, kopfzeilen: Record<string, string> = {}): Promise<Buffer> {
  const r = await fetch(url, { headers: { Range: `bytes=${ab}-${ab + n - 1}`, 'User-Agent': 'harbour-import', ...kopfzeilen } });
  if (r.status !== 206) throw new Error(`GeoTIFF: ${r.status} für ${url}`);
  return Buffer.from(await r.arrayBuffer());
}

export interface Kopf { w: number; h: number; kachel: number; ab: number[]; n: number[] }
/** Ein Blatt von 1° × 1°; null, wenn es keins gibt (nur Meer) */
async function kopf(url: string): Promise<Kopf | null> {
  const da = await fetch(url, { method: 'HEAD', headers: { 'User-Agent': 'harbour-import' } });
  if (da.status === 404) return null;
  return tiffKopf(url);
}
/** Aufbau eines Cloud-Optimized GeoTIFF (Deflate, Fließkomma mit Vorhersage 3, quadratische Kacheln): Größe und wo jede Kachel liegt */
export async function tiffKopf(url: string, kopfzeilen: Record<string, string> = {}): Promise<Kopf> {
  const bytes_ = (ab: number, n: number) => bytes(url, ab, n, kopfzeilen);
  const k = await bytes_(0, 65536), ifd = k.readUInt32LE(4), feld = new Map<number, { zahl: number; wert: number }>();
  if (k.toString('latin1', 0, 2) !== 'II' || k.readUInt16LE(2) !== 42) throw new Error('GLO-30: nur klassisches Little-Endian-TIFF');
  for (let i = 0; i < k.readUInt16LE(ifd); i++) { const o = ifd + 2 + i * 12; feld.set(k.readUInt16LE(o), { zahl: k.readUInt32LE(o + 4), wert: k.readUInt16LE(o + 2) === 3 ? k.readUInt16LE(o + 8) : k.readUInt32LE(o + 8) }); }
  const f = (nr: number) => { const v = feld.get(nr); if (!v) throw new Error(`GLO-30: TIFF ohne Feld ${nr}`); return v; };
  if (f(259).wert !== 8 || f(317).wert !== 3 || f(258).wert !== 32 || f(322).wert !== f(323).wert) throw new Error('GLO-30: unerwarteter Aufbau der Datei');
  const liste = async (nr: number) => { const v = f(nr), b = v.wert + v.zahl * 4 <= k.length ? k.subarray(v.wert) : await bytes_(v.wert, v.zahl * 4); return Array.from({ length: v.zahl }, (_, i) => b.readUInt32LE(i * 4)); };
  return { w: f(256).wert, h: f(257).wert, kachel: f(322).wert, ab: await liste(324), n: await liste(325) };
}

/** Vorhersage 3: Bytes je Zeile aufsummieren, dann stehen die vier Bytes jeder Zahl ebenenweise, das höchste zuerst */
export function entpacke(roh: Buffer, t: number): Float32Array {
  const z = new Float32Array(t * t), wort = Buffer.alloc(4);
  for (let y = 0; y < t; y++) {
    const r = Buffer.from(roh.subarray(y * t * 4, (y + 1) * t * 4));
    for (let i = 1; i < r.length; i++) r[i] = (r[i] + r[i - 1]) & 255;
    for (let x = 0; x < t; x++) { for (let b = 0; b < 4; b++) wort[b] = r[(3 - b) * t + x]; z[y * t + x] = wort.readFloatLE(0); }
  }
  return z;
}

/** Abfrage „wie hoch ist es bei Breite, Länge?“ für den Ausschnitt [Süd, West, Nord, Ost] */
export async function gelaende(bbox: [number, number, number, number]): Promise<(lat: number, lon: number) => number> {
  mkdirSync(CACHE, { recursive: true });
  const blaetter = new Map<string, Kopf | null>(), kacheln = new Map<string, Float32Array>();
  const zwei = (v: number, n: number) => String(Math.abs(v)).padStart(n, '0');
  for (let la = Math.floor(bbox[0]); la <= Math.floor(bbox[2]); la++) for (let lo = Math.floor(bbox[1]); lo <= Math.floor(bbox[3]); lo++) {
    const name = `Copernicus_DSM_COG_10_${la < 0 ? 'S' : 'N'}${zwei(la, 2)}_00_${lo < 0 ? 'W' : 'E'}${zwei(lo, 3)}_00_DEM`, url = `${DIENST}/${name}/${name}.tif`, key = `${la}_${lo}`, merk = `${CACHE}/${key}.json`;
    if (!existsSync(merk)) writeFileSync(merk, JSON.stringify(await kopf(url)));
    const k: Kopf | null = JSON.parse(readFileSync(merk, 'utf8')); blaetter.set(key, k); if (!k) continue;
    const klemme = (v: number, m: number) => Math.max(0, Math.min(m - 1, v)), sp = Math.ceil(k.w / k.kachel);
    const x0 = klemme(Math.floor((bbox[1] - lo) * k.w) - 1, k.w), x1 = klemme(Math.ceil((bbox[3] - lo) * k.w) + 1, k.w), y0 = klemme(Math.floor((la + 1 - bbox[2]) * k.h) - 1, k.h), y1 = klemme(Math.ceil((la + 1 - bbox[0]) * k.h) + 1, k.h);
    for (let v = Math.floor(y0 / k.kachel); v <= Math.floor(y1 / k.kachel); v++) for (let u = Math.floor(x0 / k.kachel); u <= Math.floor(x1 / k.kachel); u++) {
      const nr = v * sp + u, datei = `${CACHE}/${key}-${nr}.bin`;
      if (!existsSync(datei)) writeFileSync(datei, await bytes(url, k.ab[nr], k.n[nr]));
      kacheln.set(`${key}-${nr}`, entpacke(inflateSync(readFileSync(datei)), k.kachel));
    }
  }
  const punkt = (key: string, k: Kopf, x: number, y: number) => { x = Math.min(k.w - 1, x); y = Math.min(k.h - 1, y); return kacheln.get(`${key}-${Math.floor(y / k.kachel) * Math.ceil(k.w / k.kachel) + Math.floor(x / k.kachel)}`)?.[(y % k.kachel) * k.kachel + (x % k.kachel)] ?? 0; };
  return (lat, lon) => {
    const la = Math.floor(lat), lo = Math.floor(lon), key = `${la}_${lo}`, k = blaetter.get(key); if (!k) return 0;
    const fx = (lon - lo) * k.w, fy = (la + 1 - lat) * k.h, x = Math.floor(fx), y = Math.floor(fy), u = fx - x, v = fy - y;
    return (punkt(key, k, x, y) * (1 - u) + punkt(key, k, x + 1, y) * u) * (1 - v) + (punkt(key, k, x, y + 1) * (1 - u) + punkt(key, k, x + 1, y + 1) * u) * v;
  };
}
