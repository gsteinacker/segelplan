// Baumflächen aus ESA WorldCover 2021 v200 (10 m, aus Sentinel-1 und -2; CC BY 4.0, esa-worldcover.org). Für Gehölze am Ufer und an
// Feldrändern, die in OpenStreetMap fehlen. Gelesen werden nur die Kacheln des Ausschnitts (Cloud-Optimized GeoTIFF: Deflate, Byte je
// Bildpunkt, EPSG:4326); sie liegen danach in .cache/worldcover.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const DIENST = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map', CACHE = '.cache/worldcover';
/** 12 000 Bildpunkte je Grad, Blätter zu 3°, Kacheln zu 1024 */
const JE_GRAD = 12000, BLATT = 3, KACHEL = 1024, SPALTEN = Math.ceil((JE_GRAD * BLATT) / KACHEL);
/** Klassen der Karte: Bäume und Buschland */
export const BAUM = 10, BUSCH = 20;

async function bytes(url: string, ab: number, n: number): Promise<Buffer> {
  const r = await fetch(url, { headers: { Range: `bytes=${ab}-${ab + n - 1}`, 'User-Agent': 'harbour-import' } });
  if (r.status !== 206) throw new Error(`WorldCover: ${r.status} für ${url}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length !== n) throw new Error(`WorldCover: ${b.length} statt ${n} Byte`);
  return b;
}

/** Lage der Kacheln in der Datei (Felder 324 und 325 im Kopf) */
async function verzeichnis(url: string): Promise<{ ab: number[]; n: number[] }> {
  const kopf = await bytes(url, 0, 65536);
  if (kopf.toString('latin1', 0, 2) !== 'II' || kopf.readUInt16LE(2) !== 42) throw new Error('WorldCover: nur klassisches Little-Endian-TIFF');
  const ifd = kopf.readUInt32LE(4), feld = (nr: number) => { for (let i = 0; i < kopf.readUInt16LE(ifd); i++) { const o = ifd + 2 + i * 12; if (kopf.readUInt16LE(o) === nr) return { zahl: kopf.readUInt32LE(o + 4), wert: kopf.readUInt32LE(o + 8), kurz: kopf.readUInt16LE(o + 8) }; } throw new Error(`WorldCover: TIFF ohne Feld ${nr}`); };
  if (feld(322).kurz !== KACHEL || feld(259).kurz !== 8 || feld(317).kurz !== 1) throw new Error('WorldCover: unerwarteter Aufbau der Datei');
  const liste = async (nr: number) => { const f = feld(nr), b = f.wert + f.zahl * 4 <= kopf.length ? kopf.subarray(f.wert, f.wert + f.zahl * 4) : await bytes(url, f.wert, f.zahl * 4); return Array.from({ length: f.zahl }, (_, i) => b.readUInt32LE(i * 4)); };
  return { ab: await liste(324), n: await liste(325) };
}

/** Abfrage „welche Klasse hat Breite, Länge?“ für den Ausschnitt [Süd, West, Nord, Ost] */
export async function bodenklassen(bbox: [number, number, number, number]): Promise<(lat: number, lon: number) => number> {
  mkdirSync(CACHE, { recursive: true });
  const kacheln = new Map<string, Buffer>(), koepfe = new Map<string, { ab: number[]; n: number[] }>();
  const ort = (lat: number, lon: number) => {
    const s = Math.floor(lat / BLATT) * BLATT, w = Math.floor(lon / BLATT) * BLATT, blatt = `${s < 0 ? 'S' : 'N'}${String(Math.abs(s)).padStart(2, '0')}${w < 0 ? 'W' : 'E'}${String(Math.abs(w)).padStart(3, '0')}`;
    const px = Math.min(JE_GRAD * BLATT - 1, Math.floor((lon - w) * JE_GRAD)), py = Math.min(JE_GRAD * BLATT - 1, Math.floor((s + BLATT - lat) * JE_GRAD));
    return { blatt, nr: Math.floor(py / KACHEL) * SPALTEN + Math.floor(px / KACHEL), i: (py % KACHEL) * KACHEL + (px % KACHEL) };
  };
  const schritt = KACHEL / JE_GRAD / 2, breiten: number[] = [bbox[2]], laengen: number[] = [bbox[3]];
  for (let v = bbox[0]; v < bbox[2]; v += schritt) breiten.push(v);
  for (let v = bbox[1]; v < bbox[3]; v += schritt) laengen.push(v);
  for (const lat of breiten) for (const lon of laengen) {
    const { blatt, nr } = ort(lat, lon), key = `${blatt}-${nr}`, datei = `${CACHE}/${key}.bin`;
    if (kacheln.has(key)) continue;
    if (!existsSync(datei)) {
      const url = `${DIENST}/ESA_WorldCover_10m_2021_v200_${blatt}_Map.tif`;
      if (!koepfe.has(blatt)) koepfe.set(blatt, await verzeichnis(url));
      const k = koepfe.get(blatt)!;
      writeFileSync(datei, k.n[nr] ? await bytes(url, k.ab[nr], k.n[nr]) : Buffer.alloc(0));
    }
    const roh = readFileSync(datei);
    kacheln.set(key, roh.length ? inflateSync(roh) : Buffer.alloc(KACHEL * KACHEL));
  }
  return (lat, lon) => { const { blatt, nr, i } = ort(lat, lon); return kacheln.get(`${blatt}-${nr}`)?.[i] ?? 0; };
}
