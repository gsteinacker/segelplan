// Geländehöhen aus der Markhöjdmodell von Lantmäteriet (Schweden): Bodenmodell aus Laserscan im 1-m-Raster, Meter über RH 2000 (≈ Mittelwasser).
// Lizenz CC BY 4.0, Quellenvermerk in der App „© Lantmäteriet“. Abruf über den STAC-Katalog https://api.lantmateriet.se/stac-hojd/v1 (Sammlung dtm-cog);
// die Dateien brauchen eine Anmeldung: Zeile „benutzer:passwort“ in `.lantmateriet` im Projektordner (nie committen, steht in .gitignore).
// Gelesen werden nur die Kacheln des Ausschnitts (Cloud-Optimized GeoTIFF wie bei GLO-30); sie liegen danach in .cache/lantmateriet.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { bytes, entpacke, tiffKopf, type Kopf } from './gelaende';

const KATALOG = 'https://api.lantmateriet.se/stac-hojd/v1', CACHE = '.cache/lantmateriet', LEER = -9999;

function anmeldung(): Record<string, string> {
  if (!existsSync('.lantmateriet')) throw new Error('Lantmäteriet: Datei .lantmateriet mit „benutzer:passwort“ fehlt');
  return { Authorization: `Basic ${Buffer.from(readFileSync('.lantmateriet', 'utf8').split(/\r?\n/)[0].trim()).toString('base64')}` };
}

/** Breite, Länge (ETRS89 ≈ WGS 84) → SWEREF 99 TM (Ost, Nord in m): Gauß-Krüger nach Lantmäteriet, GRS 80, Mittelmeridian 15°, Maßstab 0,9996 */
export function sweref(lat: number, lon: number): [number, number] {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, fe = 500000, l0 = (15 * Math.PI) / 180;
  const e2 = f * (2 - f), n = f / (2 - f), ah = (a / (1 + n)) * (1 + (n * n) / 4 + (n ** 4) / 64);
  const A = e2, B = (5 * e2 * e2 - e2 ** 3) / 6, C = (104 * e2 ** 3 - 45 * e2 ** 4) / 120, D = (1237 * e2 ** 4) / 1260;
  const b1 = n / 2 - (2 * n * n) / 3 + (5 * n ** 3) / 16 + (41 * n ** 4) / 180, b2 = (13 * n * n) / 48 - (3 * n ** 3) / 5 + (557 * n ** 4) / 1440;
  const b3 = (61 * n ** 3) / 240 - (103 * n ** 4) / 140, b4 = (49561 * n ** 4) / 161280;
  const p = (lat * Math.PI) / 180, l = (lon * Math.PI) / 180 - l0, s = Math.sin(p);
  const ps = p - s * Math.cos(p) * (A + B * s * s + C * s ** 4 + D * s ** 6);
  const xi = Math.atan(Math.tan(ps) / Math.cos(l)), eta = Math.atanh(Math.cos(ps) * Math.sin(l));
  const x = k0 * ah * (xi + b1 * Math.sin(2 * xi) * Math.cosh(2 * eta) + b2 * Math.sin(4 * xi) * Math.cosh(4 * eta) + b3 * Math.sin(6 * xi) * Math.cosh(6 * eta) + b4 * Math.sin(8 * xi) * Math.cosh(8 * eta));
  const y = k0 * ah * (eta + b1 * Math.cos(2 * xi) * Math.sinh(2 * eta) + b2 * Math.cos(4 * xi) * Math.sinh(4 * eta) + b3 * Math.cos(6 * xi) * Math.sinh(6 * eta) + b4 * Math.cos(8 * xi) * Math.sinh(8 * eta));
  return [y + fe, x];
}

interface Blatt { id: string; url: string; x0: number; y0: number; kopf: Kopf }

/** Abfrage „wie hoch ist der Boden bei Breite, Länge?“ für den Ausschnitt [Süd, West, Nord, Ost]; NaN außerhalb der Blätter und auf dem Wasser */
export async function lantmateriet(bbox: [number, number, number, number]): Promise<(lat: number, lon: number) => number> {
  mkdirSync(CACHE, { recursive: true });
  const auth = anmeldung(), merkeKatalog = `${CACHE}/katalog-${bbox.map((v) => v.toFixed(4)).join('_')}.json`;
  if (!existsSync(merkeKatalog)) {
    const r = await fetch(`${KATALOG}/search?collections=dtm-cog&bbox=${bbox[1]},${bbox[0]},${bbox[3]},${bbox[2]}&limit=50`);
    if (!r.ok) throw new Error(`Lantmäteriet: Katalog ${r.status}`);
    writeFileSync(merkeKatalog, JSON.stringify(((await r.json()) as { features: { id: string; assets: Record<string, { href: string }> }[] }).features.map((f) => ({ id: f.id, data: f.assets.data.href, info: f.assets.info.href }))));
  }
  const blaetter: Blatt[] = [];
  for (const e of JSON.parse(readFileSync(merkeKatalog, 'utf8')) as { id: string; data: string; info: string }[]) {
    const merk = `${CACHE}/${e.id}.json`;
    if (!existsSync(merk)) {
      const info = (await (await fetch(e.info)).json()) as { transform: number[] };
      if (info.transform[0] !== 1 || info.transform[4] !== -1) throw new Error(`Lantmäteriet: ${e.id} ist kein 1-m-Raster`);
      writeFileSync(merk, JSON.stringify({ id: e.id, url: e.data, x0: info.transform[2], y0: info.transform[5], kopf: await tiffKopf(e.data, auth) }));
    }
    blaetter.push(JSON.parse(readFileSync(merk, 'utf8')));
  }
  // nur die Kacheln, die der Ausschnitt berührt
  const ecken = [[bbox[0], bbox[1]], [bbox[0], bbox[3]], [bbox[2], bbox[1]], [bbox[2], bbox[3]]].map(([la, lo]) => sweref(la, lo));
  const e0 = Math.min(...ecken.map((c) => c[0])), e1 = Math.max(...ecken.map((c) => c[0])), n0 = Math.min(...ecken.map((c) => c[1])), n1 = Math.max(...ecken.map((c) => c[1]));
  const kacheln = new Map<string, Float32Array>();
  for (const b of blaetter) {
    const k = b.kopf, sp = Math.ceil(k.w / k.kachel), klemme = (v: number, m: number) => Math.max(0, Math.min(m - 1, v));
    const x0 = klemme(Math.floor(e0 - b.x0) - 1, k.w), x1 = klemme(Math.ceil(e1 - b.x0) + 1, k.w), y0 = klemme(Math.floor(b.y0 - n1) - 1, k.h), y1 = klemme(Math.ceil(b.y0 - n0) + 1, k.h);
    if (e1 < b.x0 || e0 > b.x0 + k.w || n1 < b.y0 - k.h || n0 > b.y0) continue;
    for (let v = Math.floor(y0 / k.kachel); v <= Math.floor(y1 / k.kachel); v++) for (let u = Math.floor(x0 / k.kachel); u <= Math.floor(x1 / k.kachel); u++) {
      const nr = v * sp + u, datei = `${CACHE}/${b.id}-${nr}.bin`;
      if (!existsSync(datei)) writeFileSync(datei, await bytes(b.url, k.ab[nr], k.n[nr], auth));
      kacheln.set(`${b.id}-${nr}`, entpacke(inflateSync(readFileSync(datei)), k.kachel));
    }
  }
  const punkt = (b: Blatt, x: number, y: number) => {
    const k = b.kopf; if (x < 0 || y < 0 || x >= k.w || y >= k.h) return NaN;
    const w = kacheln.get(`${b.id}-${Math.floor(y / k.kachel) * Math.ceil(k.w / k.kachel) + Math.floor(x / k.kachel)}`)?.[(y % k.kachel) * k.kachel + (x % k.kachel)];
    return w === undefined || w <= LEER + 1 ? NaN : w;
  };
  return (lat, lon) => {
    const [e, n] = sweref(lat, lon);
    const b = blaetter.find((q) => e >= q.x0 && e < q.x0 + q.kopf.w && n <= q.y0 && n > q.y0 - q.kopf.h); if (!b) return NaN;
    // Rasterpunkte liegen in der Mitte der Zellen
    const fx = e - b.x0 - 0.5, fy = b.y0 - n - 0.5, x = Math.floor(fx), y = Math.floor(fy), u = fx - x, v = fy - y;
    return (punkt(b, x, y) * (1 - u) + punkt(b, x + 1, y) * u) * (1 - v) + (punkt(b, x, y + 1) * (1 - u) + punkt(b, x + 1, y + 1) * u) * v;
  };
}
