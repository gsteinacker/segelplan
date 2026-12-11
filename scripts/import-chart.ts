// Seekarten für den Kartentisch aus OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL; die Seezeichen sind die
// der OpenSeaMap, also seamark:*-Tags in OSM) und EMODnet Bathymetry (DDM). Anders als import-harbors.ts für
// einen großen Ausschnitt (Revier statt Hafen) und in geografischen Koordinaten – projiziert wird erst in der App.
// Schreibt src/karte/charts/<id>.json:
//   land    Landflächen (lon,lat flach hintereinander), aus der Küstenlinie am Ausschnitt geschlossen
//   depth   Tiefenraster (dm, Uint16 base64, 0 = Land), Zeilen von Süd nach Nord
//   marks   Seezeichen mit Feuer (Kennung, Farbe, Wiederkehr, Höhe, Tragweite, Sektoren)
//   places  Orts- und Inselnamen
// Aufruf: npx tsx scripts/import-chart.ts [id …]   (Rohdaten in .cache/chart/)
// Tiefen: Danmarks Dybdemodel 50 m (Geodatastyrelsen). Für die vorhandenen Karten ist der nötige Ausschnitt
// eingecheckt (scripts/data/ddm50-<id>.bin.gz). Nur für einen neuen oder größeren Ausschnitt braucht es die ganze
// Datei: nach Anmeldung bei https://dataforsyningen.dk/data/danmarks-dybdemodel („Hent Data“ → ddm_50m.dybde.tiff)
// als .cache/chart/ddm_50m.dybde.tiff ablegen. Ohne beides bricht der Import ab; nur mit --nur-emodnet entsteht
// bewusst eine Karte mit den groben EMODnet-Tiefen (~115 × 66 m), z. B. zum Testen.
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync, inflateSync } from 'node:zlib';

import { z0At } from '../src/physics/tide';

type P = [number, number];
interface Rect { x0: number; y0: number; x1: number; y1: number }
/** bbox: S, W, N, E; cell: Rasterweite der Tiefen (m); depth: Quelle der Tiefen (Standard Danmarks Dybdemodel) */
interface Def { id: string; name: string; bbox: [number, number, number, number]; cell: number; depth?: 'ddm' | 'easygsh' | 'homonim'; overview?: boolean }

const CHARTS: Def[] = [
  { id: 'suedsee', name: 'Dänische Südsee – Ærø bis Svendborg', bbox: [54.78, 10.03, 55.12, 10.87], cell: 50 },
  { id: 'deutsche-bucht', name: 'Deutsche Bucht – Ems bis Sylt', bbox: [53.40, 6.30, 55.10, 9.20], cell: 200, depth: 'easygsh', overview: true },
  { id: 'kanalinseln', name: 'Kanalinseln – Cap de la Hague bis St-Malo', bbox: [48.60, -2.95, 49.80, -1.35], cell: 100, depth: 'homonim', overview: true },
  { id: 'ostfriesland', name: 'Ostfriesisches Wattenmeer – Norderney bis Langeoog', bbox: [53.58, 7.05, 53.82, 7.80], cell: 40, depth: 'easygsh' },
];
/** Wassertiefen werden mit diesem Versatz (dm) gespeichert, damit auch trockenfallende Flächen (bis −10 m) Platz haben */
const DM_OFFSET = 100;
/** Versatz für HOMONIM (dm): trockenfallende Höhen bis 15 m über SKN (Minquiers, Chausey) */
const HOMONIM_OFFSET = 150;
const MARGIN = 0.02;
const DDM_FILE = '.cache/chart/ddm_50m.dybde.tiff';
const ONLY_EMODNET = process.argv.includes('--nur-emodnet');
const UA = { 'User-Agent': 'segelplan-chart-import' };

async function fetchOsm(d: Def): Promise<any> {
  const file = `.cache/chart/${d.id}-osm.json`;
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const [s, w, n, e] = d.bbox;
  const bb = `${s - MARGIN},${w - MARGIN},${n + MARGIN},${e + MARGIN}`;
  const q = `[out:json][timeout:180];(way["natural"="coastline"](${bb});node["seamark:type"](${bb});node["place"~"^(town|village|island|islet|hamlet)$"](${bb});way["place"~"^(island|islet)$"](${bb});${d.depth === 'easygsh' || d.depth === 'homonim' ? `way["seamark:type"~"^separation_"](${bb});` : ''});out geom;rel["place"~"^(island|islet)$"](${bb});out geom(${bb});`;
  let wait = 20;
  for (let i = 0; i < 6; i++) {
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }), headers: UA });
    const txt = await r.text();
    if (txt.startsWith('{')) { mkdirSync('.cache/chart', { recursive: true }); writeFileSync(file, txt); return JSON.parse(txt); }
    console.log(`${d.id}: Overpass ausgelastet, neuer Versuch in ${wait} s`);
    await new Promise((res) => setTimeout(res, wait * 1000)); wait *= 2;
  }
  throw new Error(`${d.id}: keine OSM-Daten`);
}

/** EMODnet-Tiefenmodell als Raster über den Kartendienst (WCS 2.0, Textausgabe) in voller Auflösung (1/16′).
 *  Lage aus der mitgelieferten Affintransformation (Zellmitten). Früher: depth_profile-Linien – deren 1000 Stützstellen
 *  sind nicht gleichmäßig über die Linie verteilt, das Raster lag dadurch bis über 2 km zu weit westlich. */
interface DepthRaw { s: number; w: number; n: number; e: number; nx: number; ny: number; v: number[] }
async function fetchDepth(d: Def): Promise<DepthRaw> {
  const file = `.cache/chart/${d.id}-wcs.txt`;
  const [s, w, n, e] = d.bbox, pad = 0.003;
  let txt: string;
  if (existsSync(file)) txt = readFileSync(file, 'utf8');
  else {
    const url = `https://ows.emodnet-bathymetry.eu/wcs?service=WCS&version=2.0.1&request=GetCoverage&coverageId=emodnet__mean`
      + `&subset=Lat(${s - pad},${n + pad})&subset=Long(${w - pad},${e + pad})&format=text/plain`;
    console.log(`${d.id}: Tiefenmodell (WCS) …`);
    const r = await fetch(url, { headers: UA });
    txt = await r.text();
    if (!txt.includes('Band 0')) throw new Error(`WCS: ${txt.slice(0, 300)}`);
    mkdirSync('.cache/chart', { recursive: true });
    writeFileSync(file, txt);
  }
  const num = (k: string) => parseFloat(txt.match(new RegExp(`"${k}", (-?[\\d.E-]+)`))![1]);
  const dx = num('elt_0_0'), x0 = num('elt_0_2'), dy = -num('elt_1_1'), y0 = num('elt_1_2');
  const rows = txt.slice(txt.indexOf('Band 0:') + 7).trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number));
  const ny = rows.length, nx = rows[0].length;
  const v: number[] = [];
  for (let j = ny - 1; j >= 0; j--) v.push(...rows[j]);   // Zeile 0 = Süden
  return { s: y0 - (ny - 1) * dy, n: y0, w: x0, e: x0 + (nx - 1) * dx, nx, ny, v };
}

/** Danmarks Dybdemodel (Geodatastyrelsen, 50 m, GeoTIFF Float32, Deflate, Kacheln, EPSG:3034 LCC Europe).
 *  Die ganze Datei (134 MB, Download nach Anmeldung) liegt nur lokal in .cache; eingecheckt ist je Karte ein
 *  Ausschnitt im Originalraster (Tiefe in cm, Uint16, 65535 = keine Angabe), gzip, unter scripts/data/.
 *  Liegt die ganze Datei vor, wird der Ausschnitt daraus neu geschnitten; gerechnet wird immer mit dem Ausschnitt,
 *  damit die Karte mit und ohne die große Datei dieselbe ist.
 *  Nutzungsbedingungen (frei, mit Quellenangabe): scripts/data/DDM50-VILKAAR.md */
interface DdmCrop { X0: number; Y0: number; R: number; W: number; H: number; date: string; cm: Uint16Array }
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
function cropFromTiff(file: string, bbox: [number, number, number, number]): DdmCrop {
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

const cropFile = (id: string) => `scripts/data/ddm50-${id}.bin.gz`;
function saveCrop(id: string, c: DdmCrop) {
  const head = Buffer.from(JSON.stringify({ X0: c.X0, Y0: c.Y0, R: c.R, W: c.W, H: c.H, date: c.date, unit: 'cm', nodata: NODATA, crs: 'EPSG:3034' }));
  const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  mkdirSync('scripts/data', { recursive: true });
  writeFileSync(cropFile(id), gzipSync(Buffer.concat([len, head, Buffer.from(c.cm.buffer, c.cm.byteOffset, c.cm.byteLength)]), { level: 9 }));
}
function loadCrop(id: string): DdmCrop | null {
  if (!existsSync(cropFile(id))) return null;
  const b = gunzipSync(readFileSync(cropFile(id))), n = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + n).toString());
  const body = b.subarray(4 + n), cm = new Uint16Array(body.byteLength / 2);
  for (let i = 0; i < cm.length; i++) cm[i] = body.readUInt16LE(i * 2);
  return { X0: h.X0, Y0: h.Y0, R: h.R, W: h.W, H: h.H, date: h.date, cm };
}

/** Tiefe (m, positiv) an lon/lat, bilinear über gültige Nachbarn; NaN außerhalb oder an Land */
function ddmSampler(c: DdmCrop) {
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

/** Ausschnitt für die Karte: aus der ganzen Datei neu schneiden (und speichern), sonst den eingecheckten nehmen */
function ddmFor(d: Def): DdmCrop | null {
  if (existsSync(DDM_FILE)) { const c = cropFromTiff(DDM_FILE, d.bbox); saveCrop(d.id, c); console.log(`DDM-Ausschnitt ${c.W} × ${c.H} aus ${DDM_FILE} → ${cropFile(d.id)}`); return c; }
  const c = loadCrop(d.id);
  if (c) console.log(`DDM-Ausschnitt aus ${cropFile(d.id)} (Stand ${c.date})`);
  return c;
}

// ── EasyGSH-DB Bathymetrie (Bundesanstalt für Wasserbau) ─────────────────
// Jahresbathymetrie der Deutschen Bucht, 10-m-Raster, Höhen in m über NHN (DHHN2016), EPSG:25832 (UTM 32N),
// Lizenz CC BY 4.0, „nicht tauglich für Navigation“. Über den Kartendienst (WCS) in der Rasterweite der Karte
// abgerufen und in .cache/chart/ zwischengespeichert – frei zugänglich, darum (anders als DDM50) nicht eingecheckt.
const EGSH_YEAR = 2016;
const EGSH_COVERAGE = `EasyGSH_Bathymetrie__DGM_${EGSH_YEAR}_10m_DB_Bathymetrie`;
const EGSH_EXTENT = { e0: 313000, n0: 5898000, e1: 528000, n1: 6113000 };

/** UTM Zone 32N (GRS80): lon/lat → Ost/Nord (m), Krüger-Reihe */
const utm32 = (() => {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, n = f / (2 - f), A = (a / (1 + n)) * (1 + n * n / 4 + n ** 4 / 64);
  const al = [n / 2 - (2 / 3) * n * n + (5 / 16) * n ** 3, (13 / 48) * n * n - (3 / 5) * n ** 3, (61 / 240) * n ** 3];
  const e = Math.sqrt(f * (2 - f)), rad = Math.PI / 180;
  return (lon: number, lat: number): [number, number] => {
    const phi = lat * rad, lam = (lon - 9) * rad;
    const t = Math.sinh(Math.atanh(Math.sin(phi)) - e * Math.atanh(e * Math.sin(phi)));
    const xi = Math.atan2(t, Math.cos(lam)), eta = Math.atanh(Math.sin(lam) / Math.sqrt(1 + t * t));
    let E = eta, N = xi;
    for (let j = 1; j <= 3; j++) { E += al[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta); N += al[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta); }
    return [500000 + k0 * A * E, k0 * A * N];
  };
})();

interface Egsh { e0: number; n1: number; R: number; W: number; H: number; z: Float32Array }
/** Raster für die bbox in Rasterweite R (m), aus Kacheln des WCS zusammengesetzt; NaN ohne Angabe */
async function fetchEasyGsh(d: Def): Promise<Egsh> {
  const [s, w, n, e] = d.bbox, R = d.cell, pad = 2 * R;
  let e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
  for (let i = 0; i <= 20; i++) for (const [lon, lat] of [[w + ((e - w) * i) / 20, s], [w + ((e - w) * i) / 20, n], [w, s + ((n - s) * i) / 20], [e, s + ((n - s) * i) / 20]]) {
    const [x, y] = utm32(lon, lat); e0 = Math.min(e0, x); e1 = Math.max(e1, x); n0 = Math.min(n0, y); n1 = Math.max(n1, y);
  }
  // auf das Raster des Dienstes (10 m) ausrichten und auf die Abdeckung beschränken
  e0 = Math.max(EGSH_EXTENT.e0, Math.floor((e0 - pad) / R) * R); n1 = Math.min(EGSH_EXTENT.n1, Math.ceil((n1 + pad) / R) * R);
  e1 = Math.min(EGSH_EXTENT.e1, e1 + pad); n0 = Math.max(EGSH_EXTENT.n0, n0 - pad);
  const W = Math.floor((e1 - e0) / R), H = Math.floor((n1 - n0) / R), z = new Float32Array(W * H).fill(NaN);
  const TILE = 400;
  mkdirSync('.cache/chart', { recursive: true });
  for (let tj = 0; tj < H; tj += TILE) for (let ti = 0; ti < W; ti += TILE) {
    const tw = Math.min(TILE, W - ti), th = Math.min(TILE, H - tj);
    const xa = e0 + ti * R, xb = xa + tw * R, yb = n1 - tj * R, ya = yb - th * R;
    const file = `.cache/chart/${d.id}-egsh${EGSH_YEAR}-${R}m-${ti}-${tj}.txt`;
    let txt: string;
    if (existsSync(file)) txt = readFileSync(file, 'utf8');
    else {
      const url = `https://coast.baw.de/geoserver/EasyGSH_Bathymetrie/wcs?service=WCS&version=2.0.1&request=GetCoverage&coverageId=${EGSH_COVERAGE}`
        + `&subset=E(${xa},${xb})&subset=N(${ya},${yb})&SCALESIZE=i(${tw}),j(${th})&format=text/plain`;
      console.log(`${d.id}: EasyGSH-Kachel ${ti / TILE + 1}/${Math.ceil(W / TILE)}, ${tj / TILE + 1}/${Math.ceil(H / TILE)} …`);
      for (let k = 0; ; k++) {
        try {
          const r = await fetch(url, { headers: UA }); txt = await r.text();
          if (txt.includes('Band 0')) break;
          throw new Error(txt.slice(0, 300));
        } catch (err) { if (k >= 3) throw err; console.log(`  neuer Versuch (${String(err).slice(0, 80)})`); await new Promise((res) => setTimeout(res, 5000)); }
      }
      writeFileSync(file, txt!);
    }
    const num = (k: string) => parseFloat(txt.match(new RegExp(`"${k}", (-?[\\d.E-]+)`))![1]);
    const dx = num('elt_0_0'), gx0 = num('elt_0_2'), gy0 = num('elt_1_2');
    const range = txt.match(/GridEnvelope2D\[(\d+)\.\.(\d+), (\d+)\.\.(\d+)\]/)!;
    const ox = gx0 + Number(range[1]) * dx, oy = gy0 - Number(range[3]) * dx;   // linke obere Ecke der Kachel
    const rows = txt.slice(txt.indexOf('Band 0:') + 7).trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number));
    for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) {
      const v = rows[r][c];
      const gi = Math.round((ox + (c + 0.5) * dx - e0) / R - 0.5), gj = Math.round((n1 - (oy - (r + 0.5) * dx)) / R - 0.5);
      if (gi < 0 || gj < 0 || gi >= W || gj >= H) continue;
      z[gj * W + gi] = Number.isFinite(v) && Math.abs(v) < 1000 ? v : NaN;
    }
  }
  return { e0, n1, R, W, H, z };
}
/** Höhe über NHN (m) an lon/lat, bilinear über gültige Nachbarn; NaN außerhalb */
function egshSampler(g: Egsh) {
  const px = (c: number, r: number) => (c < 0 || r < 0 || c >= g.W || r >= g.H ? NaN : g.z[r * g.W + c]);
  return (lon: number, lat: number) => {
    const [x, y] = utm32(lon, lat);
    const fc = (x - g.e0) / g.R - 0.5, fr = (g.n1 - y) / g.R - 0.5, cc = Math.floor(fc), rr = Math.floor(fr), tx = fc - cc, ty = fr - rr;
    let sum = 0, wsum = 0;
    for (const [dc, dr, w] of [[0, 0, (1 - tx) * (1 - ty)], [1, 0, tx * (1 - ty)], [0, 1, (1 - tx) * ty], [1, 1, tx * ty]] as const) {
      const v = px(cc + dc, rr + dr); if (!Number.isNaN(v) && w > 0) { sum += v * w; wsum += w; }
    }
    return wsum > 0.25 ? sum / wsum : NaN;
  };
}

// ── SHOM HOMONIM (MNT bathymétrique de façade Atlantique, 0,001°, Bezug PBMA ≈ LAT, Licence Ouverte 2.0) ──
// Die ganze Datei (7z, 460 MB) liegt nur lokal in .cache/chart; eingecheckt ist je Karte ein Ausschnitt
// (Höhe über PBMA in cm, Int16, −32768 = keine Angabe), gzip, unter scripts/data/homonim-<id>.bin.gz.
const HOMONIM_FILE = '.cache/chart/MNT_FACADE_ATLANTIQUE_HOMONIM_PBMA/DONNEES/MNT_ATL100m_HOMONIM_WGS84_PBMA_ZNEG.asc';
const HOMONIM_URL = 'https://services.data.shom.fr/INSPIRE/telechargement/prepackageGroup/MNT_ATL100m_HOMONIM_PBMA_4326_PACK_DL/prepackage/MNT_FACADE_ATLANTIQUE_HOMONIM_PBMA/file/MNT_FACADE_ATLANTIQUE_HOMONIM_PBMA.7z';
interface Homonim { w: number; n: number; R: number; W: number; H: number; cm: Int16Array }
const homonimFile = (id: string) => `scripts/data/homonim-${id}.bin.gz`;
async function homonimFor(d: Def): Promise<Homonim> {
  if (existsSync(homonimFile(d.id)) && !existsSync(HOMONIM_FILE)) {
    const b = gunzipSync(readFileSync(homonimFile(d.id))), n = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + n).toString());
    const raw = b.subarray(4 + n), cm = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
    console.log(`HOMONIM-Ausschnitt aus ${homonimFile(d.id)}`);
    return { ...h, cm };
  }
  if (!existsSync(HOMONIM_FILE)) throw new Error(`HOMONIM fehlt: weder ${homonimFile(d.id)} noch ${HOMONIM_FILE}.\nHerunterladen: ${HOMONIM_URL}, mit bsdtar -xf in .cache/chart entpacken.`);
  const { createReadStream } = await import('node:fs'), { createInterface } = await import('node:readline');
  const [s, w, n, e] = d.bbox, pad = 0.01, head: Record<string, number> = {};
  let row = -1, c0 = 0, W = 0, r0 = 0, H = 0, R = 0, cm = new Int16Array(0);
  for await (const line of createInterface({ input: createReadStream(HOMONIM_FILE) })) {
    if (row < 0) {
      const m = line.match(/^([A-Z_]+)\s+(-?[\d.]+)/);
      if (m) { head[m[1]] = Number(m[2]); continue; }
      R = head.CELLSIZE; const top = head.YLLCORNER + head.NROWS * R; // Oberkante
      c0 = Math.floor((w - pad - head.XLLCORNER) / R); W = Math.ceil((e + pad - head.XLLCORNER) / R) - c0;
      r0 = Math.floor((top - (n + pad)) / R); H = Math.ceil((top - (s - pad)) / R) - r0;
      cm = new Int16Array(W * H).fill(-32768); row = 0;
    }
    if (row >= r0 && row < r0 + H) {
      const v = line.trim().split(/\s+/);
      for (let c = 0; c < W; c++) { const x = Number(v[c0 + c]); if (x > -9999) cm[(row - r0) * W + c] = Math.max(-32767, Math.min(32767, Math.round(x * 100))); }
    }
    if (++row >= r0 + H) break;
  }
  // Zellmitten: Spalte c bei w0 + (c + 0,5)·R, Zeile r bei n0 − (r + 0,5)·R
  const out: Homonim = { w: head.XLLCORNER + c0 * R, n: head.YLLCORNER + head.NROWS * R - r0 * R, R, W, H, cm };
  const hd = Buffer.from(JSON.stringify({ w: out.w, n: out.n, R, W, H })), len = Buffer.alloc(4); len.writeUInt32LE(hd.length);
  writeFileSync(homonimFile(d.id), gzipSync(Buffer.concat([len, hd, Buffer.from(cm.buffer)]), { level: 9 }));
  console.log(`HOMONIM-Ausschnitt ${W} × ${H} → ${homonimFile(d.id)}`);
  return out;
}
/** Höhe über PBMA (m, Tiefen negativ) bilinear über gültige Nachbarn; NaN außerhalb */
function homonimSampler(g: Homonim) {
  const px = (c: number, r: number) => { if (c < 0 || r < 0 || c >= g.W || r >= g.H) return NaN; const v = g.cm[r * g.W + c]; return v === -32768 ? NaN : v / 100; };
  return (lon: number, lat: number) => {
    const fc = (lon - g.w) / g.R - 0.5, fr = (g.n - lat) / g.R - 0.5, cc = Math.floor(fc), rr = Math.floor(fr), tx = fc - cc, ty = fr - rr;
    let sum = 0, wsum = 0;
    for (const [dc, dr, w] of [[0, 0, (1 - tx) * (1 - ty)], [1, 0, tx * (1 - ty)], [0, 1, (1 - tx) * ty], [1, 1, tx * ty]] as const) {
      const v = px(cc + dc, rr + dr); if (!Number.isNaN(v) && w > 0) { sum += v * w; wsum += w; }
    }
    return wsum > 0.25 ? sum / wsum : NaN;
  };
}

// ── Geometrie (wie in import-harbors.ts) ───────────────────────────────
function simplify(pts: P[], tol: number): P[] {
  if (pts.length < 3) return pts;
  const keep = new Array(pts.length).fill(false); keep[0] = keep[pts.length - 1] = true;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const L = Math.hypot(bx - ax, by - ay) || 1;
    let best = -1, bd = tol;
    for (let i = a + 1; i < b; i++) {
      const dd = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L;
      if (dd > bd) { bd = dd; best = i; }
    }
    if (best >= 0) { keep[best] = true; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const area = (pts: P[]) => pts.reduce((s, [x, y], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; return s + x * y2 - x2 * y; }, 0) / 2;
const inRect = ([x, y]: P, R: Rect) => x >= R.x0 && x <= R.x1 && y >= R.y0 && y <= R.y1;
function clipLine(pts: P[], R: Rect): P[][] {
  const out: P[][] = []; let cur: P[] | null = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    let t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay; let ok = true;
    for (const [p, q] of [[-dx, ax - R.x0], [dx, R.x1 - ax], [-dy, ay - R.y0], [dy, R.y1 - ay]]) {
      if (p === 0) { if (q < 0) ok = false; continue; }
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    }
    if (!ok || t0 > t1) { if (cur) { out.push(cur); cur = null; } continue; }
    const A: P = [ax + t0 * dx, ay + t0 * dy], B: P = [ax + t1 * dx, ay + t1 * dy];
    if (!cur) cur = [A];
    cur.push(B);
    if (t1 < 1) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out;
}
function perim([x, y]: P, R: Rect): number {
  const W = R.x1 - R.x0, H = R.y1 - R.y0, e = 1e-6;
  if (Math.abs(y - R.y0) < e) return x - R.x0;
  if (Math.abs(x - R.x1) < e) return W + (y - R.y0);
  if (Math.abs(y - R.y1) < e) return W + H + (R.x1 - x);
  return 2 * W + H + (R.y1 - y);
}
function corners(R: Rect): [number, P][] {
  const W = R.x1 - R.x0, H = R.y1 - R.y0;
  return [[W, [R.x1, R.y0]], [W + H, [R.x1, R.y1]], [2 * W + H, [R.x0, R.y1]], [2 * W + 2 * H, [R.x0, R.y0]]];
}
/** Küstenlinien (Land links) am Ausschnitt zu Landflächen schließen */
function landFromCoast(chains: P[][], R: Rect): P[][] {
  const polys: P[][] = [];
  const pieces: P[][] = [];
  for (const c of chains) {
    const closed = c.length > 3 && c[0][0] === c[c.length - 1][0] && c[0][1] === c[c.length - 1][1];
    if (closed && c.every((p) => inRect(p, R))) { polys.push(c.slice(0, -1)); continue; }
    // Ring über den Rand: an einem Punkt außerhalb beginnen lassen, sonst entstehen zwei Stücke, die im Inneren
    // aneinanderstoßen, und das Schließen entlang des Rands verliert die Fläche (so fehlte Spiekeroog)
    let line = c;
    if (closed) { const k = c.findIndex((p) => !inRect(p, R)); if (k > 0) line = [...c.slice(k, -1), ...c.slice(0, k + 1)]; }
    for (const piece of clipLine(line, R)) if (piece.length >= 2) pieces.push(piece);
  }
  const per = 2 * (R.x1 - R.x0 + R.y1 - R.y0);
  const used = new Array(pieces.length).fill(false);
  for (let s = 0; s < pieces.length; s++) {
    if (used[s]) continue;
    const poly: P[] = [];
    let i = s;
    for (let guard = 0; guard < 5000; guard++) {
      used[i] = true;
      poly.push(...pieces[i]);
      const exit = perim(pieces[i][pieces[i].length - 1], R);
      let best = -1, bd = Infinity;
      for (let j = 0; j < pieces.length; j++) {
        if (used[j] && j !== s) continue;
        const dd = (perim(pieces[j][0], R) - exit + per) % per;
        if (dd < bd) { bd = dd; best = j; }
      }
      for (const [cp, pt] of [...corners(R), ...corners(R).map(([c, p]) => [c + per, p] as [number, P])]) {
        const dd = cp - exit;
        if (dd > 0 && dd < bd) poly.push(pt);
      }
      if (best === s || best < 0) break;
      i = best;
    }
    polys.push(poly);
  }
  return polys;
}

// ── Umwandlung ─────────────────────────────────────────────────────────
const num = (v: unknown) => { const x = parseFloat(String(v)); return Number.isFinite(x) ? x : undefined; };
const r5 = (v: number) => Math.round(v * 1e5) / 1e5;

interface Sector { start?: number; end?: number; colour?: string; range?: number }
interface Light { char?: string; group?: string; colour?: string; period?: number; height?: number; range?: number; sectors?: Sector[]; category?: string }

function lightOf(t: Record<string, string>): Light | undefined {
  const keys = Object.keys(t).filter((k) => k.startsWith('seamark:light:'));
  if (!keys.length) return undefined;
  const base = (k: string) => t[`seamark:light:${k}`] ?? t[`seamark:light:1:${k}`];
  const sectors: Sector[] = [];
  for (let i = 1; i < 30; i++) {
    const s = num(t[`seamark:light:${i}:sector_start`]), e = num(t[`seamark:light:${i}:sector_end`]);
    if (s === undefined || e === undefined) continue;
    sectors.push({ start: s, end: e, colour: t[`seamark:light:${i}:colour`], range: num(t[`seamark:light:${i}:range`]) });
  }
  const colours = [...new Set([base('colour'), ...sectors.map((s) => s.colour)].filter(Boolean) as string[])];
  return {
    char: base('character'), group: base('group'),
    colour: colours.join(';') || undefined,
    period: num(base('period')), height: num(base('height')),
    range: num(base('range')) ?? (sectors.length ? Math.max(...sectors.map((s) => s.range ?? 0)) || undefined : undefined),
    category: base('category'),
    sectors: sectors.length ? sectors : undefined,
  };
}

function convert(d: Def, raw: any, depthRaw: DepthRaw, egsh: Egsh | null, homo: Homonim | null = null) {
  const [s, w, n, e] = d.bbox;
  const lat0 = (s + n) / 2, lon0 = (w + e) / 2;
  const kx = Math.cos((lat0 * Math.PI) / 180) * 111320, ky = 110540;
  const xy = (p: { lat: number; lon: number }): P => [(p.lon - lon0) * kx, (p.lat - lat0) * ky];
  const ll = ([x, y]: P): P => [r5(x / kx + lon0), r5(y / ky + lat0)];
  const R: Rect = { x0: (w - lon0) * kx, y0: (s - lat0) * ky, x1: (e - lon0) * kx, y1: (n - lat0) * ky };
  const ways = raw.elements.filter((el: any) => el.type === 'way' && el.geometry);

  // Küstenlinien zu Ketten verbinden (Endpunkte über eine Tabelle, das Revier hat viele Stücke)
  const coast: P[][] = ways.filter((x: any) => x.tags?.natural === 'coastline').map((x: any) => x.geometry.map(xy));
  const key = ([x, y]: P) => `${Math.round(x * 10)},${Math.round(y * 10)}`;
  const byStart = new Map<string, number>();
  coast.forEach((c, i) => byStart.set(key(c[0]), i));
  const done = new Array(coast.length).fill(false);
  const chains: P[][] = [];
  // erst Ketten, die nirgends anschließen (Anfang), dann die übrigen (Ringe)
  const ends = new Set(coast.map((c) => key(c[c.length - 1])));
  const order = [...coast.keys()].sort((a, b) => Number(ends.has(key(coast[a][0]))) - Number(ends.has(key(coast[b][0]))));
  for (const i0 of order) {
    if (done[i0]) continue;
    let chain = coast[i0]; done[i0] = true;
    for (;;) {
      const j = byStart.get(key(chain[chain.length - 1]));
      if (j === undefined || done[j]) break;
      chain = [...chain, ...coast[j].slice(1)]; done[j] = true;
    }
    chains.push(chain);
  }
  const land = landFromCoast(chains, R).map((p) => simplify(p, 10)).filter((p) => Math.abs(area(p)) > 400);

  // Seezeichen
  const marks: any[] = [];
  for (const nd of raw.elements.filter((el: any) => el.type === 'node' && el.tags?.['seamark:type'])) {
    const t = nd.tags as Record<string, string>;
    if (!inRect(xy(nd), R)) continue;
    const type = t['seamark:type'];
    if (/^(mooring|pile|harbour|small_craft_facility|berth|anchorage|restricted_area|bridge|cable|pipeline|hulk|building|wreck|rock|obstruction|notice|signal_station|platform|distance_mark|gate|lock|marine_farm)/.test(type)) {
      if (!/^(wreck|rock|obstruction)$/.test(type)) continue;
    }
    const p = (k: string) => t[`seamark:${type}:${k}`];
    // Übersichtskarte (kleiner Maßstab): nur befeuerte Zeichen, Ansteuerungs-, Kardinal- und Einzelgefahrenzeichen,
    // Landmarken und sichtbare Wracks – unbefeuerte Fahrwassertonnen und Pricken gehören in die Spezialkarte
    if (d.overview && !lightOf(t) && !/^buoy_(safe_water|cardinal|isolated_danger)$|^beacon_(safe_water|isolated_danger)$|^landmark$/.test(type) && !(type === 'wreck' && p('category') === 'hull_showing')) continue;
    if (d.overview && type === 'landmark' && p('category') === 'windmotor' && !lightOf(t)) continue;
    marks.push({
      lon: r5(nd.lon), lat: r5(nd.lat), type,
      cat: p('category'), colour: p('colour'), pattern: p('colour_pattern'), shape: p('shape'),
      topmark: t['seamark:topmark:shape'],
      name: t['seamark:name'] ?? t.name,
      light: lightOf(t),
    });
  }
  // Orte und Inseln. Inselnamen an den Punkt im Inneren, der am weitesten von der Küste entfernt ist
  // (große Inseln sind in OSM Relationen; deren Ringe werden den Landflächen zugeordnet).
  const places: any[] = [];
  const byName = new Map<string, any>();
  const rank: Record<string, number> = { island: 5, town: 4, islet: 3, village: 2, hamlet: 1 };
  const add = (pl: any) => {
    const old = byName.get(pl.name);
    if (old && (rank[old.kind] ?? 0) >= (rank[pl.kind] ?? 0) && Math.hypot(old.lon - pl.lon, old.lat - pl.lat) < 0.05) return;
    if (old) places.splice(places.indexOf(old), 1);
    byName.set(pl.name, pl); places.push(pl);
  };
  const edgeDist = (poly: P[], x: number, y: number) => {
    let m = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[j], [bx, by] = poly[i];
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
      const tt = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
      m = Math.min(m, Math.hypot(ax + tt * dx - x, ay + tt * dy - y));
    }
    return m;
  };
  const inside = (poly: P[], x: number, y: number) => {
    let ins = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
    }
    return ins;
  };
  /** Pol der Unzugänglichkeit (Rastersuche mit Verfeinerung) und Radius des Inkreises */
  const poleOf = (poly: P[]): { p: P; r: number } => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    let best: P = [(x0 + x1) / 2, (y0 + y1) / 2], br = -1;
    let cell = Math.max(x1 - x0, y1 - y0) / 24, cx = best[0], cy = best[1], span = 12;
    for (let it = 0; it < 4; it++) {
      for (let j = -span; j <= span; j++) for (let i = -span; i <= span; i++) {
        const x = cx + i * cell, y = cy + j * cell;
        if (x < x0 || x > x1 || y < y0 || y > y1 || !inside(poly, x, y)) continue;
        const r = edgeDist(poly, x, y);
        if (r > br) { br = r; best = [x, y]; }
      }
      cx = best[0]; cy = best[1]; cell /= 4; span = 8;
    }
    return { p: best, r: Math.max(0, br) };
  };
  const landOf = (pts: P[]): number => {
    // Landfläche, an deren Küste die meisten Punkte liegen
    const score = land.map(() => 0);
    const step = Math.max(1, Math.floor(pts.length / 200));
    for (let k = 0; k < pts.length; k += step) {
      let bi = -1, bd = 60;
      land.forEach((poly, i) => { const dd = edgeDist(poly, pts[k][0], pts[k][1]); if (dd < bd) { bd = dd; bi = i; } });
      if (bi >= 0) score[bi]++;
    }
    const m = Math.max(...score);
    return m > 0 ? score.indexOf(m) : -1;
  };
  // je Landfläche nur ein Inselname (Langø hängt z. B. an Langeland); die größte Insel zuerst
  const usedLand = new Set<number>();
  const placeAt = (name: string, kind: string, li: number, fallback?: P) => {
    if (li >= 0 && usedLand.has(li)) li = -1;
    if (li >= 0) {
      usedLand.add(li); const { p, r } = poleOf(land[li]); const [lon, lat] = ll(p); add({ lon, lat, name, kind, r: Math.round(r) }); }
    else if (fallback && inRect(fallback, R)) { const [lon, lat] = ll(fallback); add({ lon, lat, name, kind, r: 0 }); }
  };
  const placeOrder = (x: any) => (x.type === 'relation' ? 0 : x.type === 'way' ? 1 : 2) - (x.members?.length ?? x.geometry?.length ?? 0) / 1e6;
  for (const x of [...raw.elements].sort((a: any, b: any) => placeOrder(a) - placeOrder(b))) {
    const t = x.tags ?? {};
    if (!t.place || !t.name) continue;
    if (d.overview && (t.place === 'hamlet' || (t.place === 'village' && x.type === 'node' && !/^(Sankt|St\.)/.test(t.name) && Number(t.population ?? 0) < 1500))) continue;
    const isl = t.place === 'island' || t.place === 'islet';
    if (x.type === 'relation') {
      const pts: P[] = [];
      for (const m of x.members ?? []) if (m.role !== 'inner') for (const g of m.geometry ?? []) if (g) pts.push(xy(g));
      const inR = pts.filter((q) => inRect(q, R));
      if (inR.length) placeAt(t.name, t.place, landOf(inR), inR.reduce((a, q) => [a[0] + q[0] / inR.length, a[1] + q[1] / inR.length], [0, 0]) as P);
    } else if (x.type === 'way' && x.geometry) {
      const pts: P[] = x.geometry.map(xy);
      if (!pts.some((q) => inRect(q, R))) continue;
      const li = landOf(pts);
      if (li >= 0 && !usedLand.has(li)) placeAt(t.name, t.place, li);
      else { const { p, r } = poleOf(pts); if (inRect(p, R)) { const [lon, lat] = ll(p); add({ lon, lat, name: t.name, kind: t.place, r: Math.round(r) }); } }
    } else if (x.lat != null) {
      const q = xy(x);
      if (!inRect(q, R)) continue;
      if (isl) {
        const li = land.findIndex((poly) => inside(poly, q[0], q[1]));
        placeAt(t.name, t.place, li, q);
      } else add({ lon: r5(x.lon), lat: r5(x.lat), name: t.name, kind: t.place });
    }
  }

  // Tiefenraster: Wasser negativ, Land (≥ 0) als 0, Lücken vom Nachbarn
  let { nx, ny } = depthRaw;
  let grid = new Float32Array(nx * ny).fill(NaN);
  for (let k = 0; k < nx * ny; k++) { const x = depthRaw.v[k]; if (Number.isFinite(x) && Math.abs(x) < 15000) grid[k] = x >= 0 ? 0 : -x; }
  for (let pass = 0; pass < 300; pass++) {
    let open = 0; const next = grid.slice();
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i; if (!Number.isNaN(grid[k])) continue;
      let sum = 0, c = 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const v = grid[jj * nx + ii]; if (!Number.isNaN(v)) { sum += v; c++; }
      }
      if (c) next[k] = sum / c; else open++;
    }
    grid.set(next); if (!open) break;
  }
  // Landhöhen (m) im EMODnet-Raster
  const hmRaw = new Float32Array(nx * ny);
  for (let k = 0; k < hmRaw.length; k++) { const x = depthRaw.v[k]; hmRaw[k] = Number.isFinite(x) && x > 0 && x < 15000 ? x : 0; }
  const B = { s: depthRaw.s, w: depthRaw.w, n: depthRaw.n, e: depthRaw.e };
  const bil = (g: Float32Array, gnx: number, gny: number, lon: number, lat: number) => {
    const fx = ((lon - B.w) / (B.e - B.w)) * (gnx - 1), fy = ((lat - B.s) / (B.n - B.s)) * (gny - 1);
    const i = Math.max(0, Math.min(gnx - 2, Math.floor(fx))), j = Math.max(0, Math.min(gny - 2, Math.floor(fy))), tx = fx - i, ty = fy - j;
    return (g[j * gnx + i] * (1 - tx) + g[j * gnx + i + 1] * tx) * (1 - ty) + (g[(j + 1) * gnx + i] * (1 - tx) + g[(j + 1) * gnx + i + 1] * tx) * ty;
  };
  // Danmarks Dybdemodel (50 m), wo vorhanden: feineres Raster; EMODnet nur noch als Lückenfüller und für Landhöhen
  let hmGrid = hmRaw, ddmDate = '', offset = 0;
  const crop = ONLY_EMODNET || d.depth === 'easygsh' || d.depth === 'homonim' ? null : ddmFor(d), ddm = crop && ddmSampler(crop);
  if (homo) {
    // HOMONIM ist schon auf PBMA (≈ LAT ≈ Seekartennull) bezogen: Tiefe = −Höhe; trockenfallende Flächen negativ
    const sample = homonimSampler(homo);
    const nx2 = Math.round(((B.e - B.w) * kx) / d.cell) + 1, ny2 = Math.round(((B.n - B.s) * ky) / d.cell) + 1;
    const g2 = new Float32Array(nx2 * ny2), h2 = new Float32Array(nx2 * ny2);
    let from = 0;
    for (let j = 0; j < ny2; j++) for (let i = 0; i < nx2; i++) {
      const lon = B.w + ((B.e - B.w) * i) / (nx2 - 1), lat = B.s + ((B.n - B.s) * j) / (ny2 - 1), k = j * nx2 + i;
      const z = sample(lon, lat), h = bil(hmRaw, nx, ny, lon, lat);
      h2[k] = h;
      if (!Number.isNaN(z)) { g2[k] = Math.max(-HOMONIM_OFFSET / 10, -z); from++; }
      else g2[k] = h > 0.5 ? -HOMONIM_OFFSET / 10 : bil(grid, nx, ny, lon, lat);
    }
    console.log(`HOMONIM: ${nx2} × ${ny2}, ${Math.round((100 * from) / (nx2 * ny2))} % der Zellen aus HOMONIM`);
    grid = g2; hmGrid = h2; nx = nx2; ny = ny2; offset = HOMONIM_OFFSET;
  } else if (egsh) {
    // EasyGSH: Höhe über NHN → Tiefe unter SKN mit dem Mittelwasser des Gezeitenmodells (Modell, siehe src/physics/tide.ts);
    // negative Tiefen sind trockenfallende Flächen (Watt). Außerhalb der Abdeckung EMODnet (Tiefen dort etwa auf LAT bezogen).
    const sample = egshSampler(egsh);
    const nx2 = Math.round(((B.e - B.w) * kx) / d.cell) + 1, ny2 = Math.round(((B.n - B.s) * ky) / d.cell) + 1;
    const g2 = new Float32Array(nx2 * ny2), h2 = new Float32Array(nx2 * ny2);
    let fromEgsh = 0;
    for (let j = 0; j < ny2; j++) for (let i = 0; i < nx2; i++) {
      const lon = B.w + ((B.e - B.w) * i) / (nx2 - 1), lat = B.s + ((B.n - B.s) * j) / (ny2 - 1), k = j * nx2 + i;
      const z = sample(lon, lat), h = bil(hmRaw, nx, ny, lon, lat);
      h2[k] = h;
      if (!Number.isNaN(z)) { g2[k] = -z - z0At(lon, lat); fromEgsh++; }
      else g2[k] = h > 0.5 ? -10 : bil(grid, nx, ny, lon, lat);
    }
    console.log(`EasyGSH ${EGSH_YEAR}: ${nx2} × ${ny2}, ${Math.round((100 * fromEgsh) / (nx2 * ny2))} % der Zellen aus EasyGSH`);
    grid = g2; hmGrid = h2; nx = nx2; ny = ny2; offset = DM_OFFSET;
  } else if (ddm) {
    const nx2 = Math.round(((B.e - B.w) * kx) / 50) + 1, ny2 = Math.round(((B.n - B.s) * ky) / 50) + 1;
    const g2 = new Float32Array(nx2 * ny2), h2 = new Float32Array(nx2 * ny2);
    let fromDdm = 0;
    for (let j = 0; j < ny2; j++) for (let i = 0; i < nx2; i++) {
      const lon = B.w + ((B.e - B.w) * i) / (nx2 - 1), lat = B.s + ((B.n - B.s) * j) / (ny2 - 1), k = j * nx2 + i;
      const v = ddm(lon, lat), h = bil(hmRaw, nx, ny, lon, lat);
      h2[k] = h;
      if (!Number.isNaN(v)) { g2[k] = Math.max(0, v); fromDdm++; }
      else g2[k] = h > 0.5 ? 0 : bil(grid, nx, ny, lon, lat);
    }
    console.log(`Danmarks Dybdemodel: ${nx2} × ${ny2}, ${Math.round((100 * fromDdm) / (nx2 * ny2))} % der Zellen aus dem DDM`);
    grid = g2; hmGrid = h2; nx = nx2; ny = ny2; ddmDate = crop.date;
  } else if (ONLY_EMODNET) console.log('Tiefen nur aus EMODnet (--nur-emodnet): grob, nicht zum Einchecken gedacht');
  else throw new Error(`Danmarks Dybdemodel fehlt: weder ${cropFile(d.id)} noch ${DDM_FILE}.\n`
    + 'Für einen neuen Ausschnitt nach Anmeldung herunterladen: https://dataforsyningen.dk/data/danmarks-dybdemodel → „Hent Data“ → ddm_50m.dybde.tiff,\n'
    + `und als ${DDM_FILE} ablegen. Bewusst ohne (grobe Tiefen): --nur-emodnet`);
  // Landhöhen (m, ganze Meter, Wasser 0) – für den Blick vom Boot auf die Küste
  const hm = new Uint8Array(nx * ny);
  for (let k = 0; k < hm.length; k++) hm[k] = Math.min(255, Math.round(hmGrid[k]));
  const dm = new Uint16Array(nx * ny);
  for (let k = 0; k < dm.length; k++) dm[k] = Math.max(0, Math.min(65535, Math.round((grid[k] || 0) * 10) + offset));
  const tss = extractTss(raw, (q) => inRect(q, R), xy);

  return {
    id: d.id, name: d.name,
    attribution: homo
      ? 'Küste und Seezeichen © OpenStreetMap-Mitwirkende (ODbL) · Tiefen: Shom, MNT bathymétrique de façade Atlantique (projet HOMONIM), Bezug PBMA, Licence Ouverte 2.0 – nicht zur Navigation · Landhöhen und Lücken: EMODnet Bathymetry'
      : egsh
      ? `Küste und Seezeichen © OpenStreetMap-Mitwirkende (ODbL) · Tiefen: EasyGSH-DB Bathymetrie ${EGSH_YEAR}, Bundesanstalt für Wasserbau (CC BY 4.0), umgerechnet auf SKN mit einem Gezeitenmodell – nicht zur Navigation · Landhöhen und Lücken: EMODnet Bathymetry`
      : ddmDate
      // Wortlaut nach den Nutzungsbedingungen der Geodatastyrelsen: Quelle, Datum des Bezugs, Hinweis zur Navigation
      ? `Küste und Seezeichen © OpenStreetMap-Mitwirkende (ODbL) · Tiefen: Contains data from the Danish Geodata Agency, Denmark's Depth Model, 50 m resolution, ${ddmDate}. Model and data are not suitable for navigation. · Landhöhen und Lücken: EMODnet Bathymetry`
      : 'Küste und Seezeichen © OpenStreetMap-Mitwirkende (ODbL), Tiefen und Höhen EMODnet Bathymetry',
    bbox: d.bbox,
    land: land.map((p) => p.map(ll).flat()),
    depth: { nx, ny, s: B.s, w: B.w, n: B.n, e: B.e, dm: Buffer.from(dm.buffer).toString('base64'), hm: Buffer.from(hm.buffer).toString('base64'), ...(offset ? { off: offset } : {}) },
    marks, places,
    ...(tss.length ? { tss } : {}),
  };
}

/** Verkehrstrennungsgebiete aus OpenSeaMap: Trennzonen (Flächen), Trennlinien, Einbahnwege mit Richtung */
function extractTss(raw: any, inRect: (p: P) => boolean, xy: (p: { lat: number; lon: number }) => P) {
  const out: { type: string; orient?: number; pts: number[] }[] = [];
  for (const x of raw.elements) {
    if (x.type !== 'way' || !x.geometry) continue;
    const type = x.tags?.['seamark:type'];
    if (!/^separation_(zone|line|boundary|lane|roundabout)$/.test(type ?? '')) continue;
    if (!x.geometry.some((g: any) => g && inRect(xy(g)))) continue;
    // Einbahnweg ohne Richtungsangabe: OpenSeaMap zeichnet die Mittellinie in Fahrtrichtung
    const g = x.geometry.filter(Boolean), a = g[0], b = g[g.length - 1];
    const closed = a.lat === b.lat && a.lon === b.lon;
    const orient = num(x.tags[`seamark:${type}:orientation`])
      ?? (type === 'separation_lane' && !closed ? Math.round(((Math.atan2((b.lon - a.lon) * Math.cos((a.lat * Math.PI) / 180), b.lat - a.lat) * 180) / Math.PI + 360) % 360) : undefined);
    out.push({ type: type.replace('separation_', ''), ...(orient !== undefined ? { orient } : {}), pts: x.geometry.filter(Boolean).flatMap((g: any) => [r5(g.lon), r5(g.lat)]) });
  }
  return out;
}

const want = process.argv.slice(2).filter((a) => !a.startsWith('--'));
mkdirSync('src/karte/charts', { recursive: true });
for (const d of CHARTS) {
  if (want.length && !want.includes(d.id)) continue;
  const raw = await fetchOsm(d);
  const depth = await fetchDepth(d);
  const egsh = d.depth === 'easygsh' && !ONLY_EMODNET ? await fetchEasyGsh(d) : null;
  const homo = d.depth === 'homonim' && !ONLY_EMODNET ? await homonimFor(d) : null;
  const chart = convert(d, raw, depth, egsh, homo);
  writeFileSync(`src/karte/charts/${d.id}.json`, JSON.stringify(chart));
  const lights = chart.marks.filter((m) => m.light).length;
  console.log(`${d.name}: Land ${chart.land.length} Flächen (${chart.land.reduce((a, p) => a + p.length / 2, 0)} Punkte), Seezeichen ${chart.marks.length} (davon ${lights} mit Feuer), Namen ${chart.places.length}, Tiefen ${chart.depth.nx} × ${chart.depth.ny}`);
}
