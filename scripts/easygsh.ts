// EasyGSH-DB-Bathymetrie der Bundesanstalt für Wasserbau (Deutsche Bucht) für Karten (import-chart.ts) und Hafenpläne (import-harbors.ts).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// ── EasyGSH-DB Bathymetrie (Bundesanstalt für Wasserbau) ─────────────────
// Jahresbathymetrie der Deutschen Bucht, 10-m-Raster, Höhen in m über NHN (DHHN2016), EPSG:25832 (UTM 32N),
// Lizenz CC BY 4.0, „nicht tauglich für Navigation“. Über den Kartendienst (WCS) in der Rasterweite der Karte
// abgerufen und in .cache/chart/ zwischengespeichert – frei zugänglich, darum (anders als DDM50) nicht eingecheckt.
export const EGSH_YEAR = 2016;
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

export interface Egsh { e0: number; n1: number; R: number; W: number; H: number; z: Float32Array }
/** Raster für die bbox in Rasterweite R (m), aus Kacheln des WCS zusammengesetzt; NaN ohne Angabe */
export async function fetchEasyGsh(d: { id: string; bbox: [number, number, number, number]; cell: number }): Promise<Egsh> {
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
          const r = await fetch(url, { headers: { 'User-Agent': 'harbour-import' } }); txt = await r.text();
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
export function egshSampler(g: Egsh) {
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

// ── Ausschnitte für die Hafenpläne ───────────────────────────────────────
// 10-m-Raster je Hafen, Int16 (cm über NHN, −32768 = keine Angabe), gzip, eingecheckt unter scripts/data/egsh-<id>.bin.gz:
// Der Dienst ist nicht von überall erreichbar (aus der Cloud bricht die Verbindung ab), die Pläne sollen trotzdem reproduzierbar sein.
// Neu laden: npx tsx scripts/easygsh.ts [Zielordner] [Hafen …]
const HAEFEN: Record<string, [number, number, number, number]> = {
  norderney: [53.6930, 7.1500, 53.7100, 7.1800], hoernum: [54.7500, 8.2800, 54.7690, 8.3080], cuxhaven: [53.8610, 8.6860, 53.8790, 8.7220],
  borkum: [53.5535, 6.7350, 53.5665, 6.7620], helgoland: [54.1690, 7.8820, 54.1850, 7.9050], hooksiel: [53.6290, 8.0340, 53.6395, 8.0600], greetsiel: [53.4930, 7.0825, 53.5090, 7.1095],
};
const NODATA = -32768;
export const egshDatei = (id: string, ordner = 'scripts/data') => join(ordner, `egsh-${id}.bin.gz`);

export function egshSpeichern(id: string, g: Egsh, ordner?: string) {
  const cm = Buffer.alloc(g.z.length * 2), kopf = Buffer.from(JSON.stringify({ e0: g.e0, n1: g.n1, R: g.R, W: g.W, H: g.H, jahr: EGSH_YEAR, unit: 'cm NHN', nodata: NODATA, crs: 'EPSG:25832' })), len = Buffer.alloc(4);
  g.z.forEach((v, i) => cm.writeInt16LE(Number.isNaN(v) ? NODATA : Math.round(v * 100), i * 2));
  len.writeUInt32LE(kopf.length);
  mkdirSync(ordner ?? 'scripts/data', { recursive: true });
  writeFileSync(egshDatei(id, ordner), gzipSync(Buffer.concat([len, kopf, cm]), { level: 9 }));
}
/** Eingecheckter Ausschnitt eines Hafens */
export function egshAusschnitt(id: string, ordner?: string): Egsh {
  const b = gunzipSync(readFileSync(egshDatei(id, ordner))), n = b.readUInt32LE(0), { e0, n1, R, W, H } = JSON.parse(b.subarray(4, 4 + n).toString());
  const z = Float32Array.from({ length: W * H }, (_, i) => { const v = b.readInt16LE(4 + n + i * 2); return v === NODATA ? NaN : v / 100; });
  return { e0, n1, R, W, H, z };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [ordner = 'scripts/data', ...wahl] = process.argv.slice(2);
  for (const id of wahl.length ? wahl : Object.keys(HAEFEN)) {
    const g = await fetchEasyGsh({ id: `hafen-${id}`, bbox: HAEFEN[id], cell: 10 }), belegt = g.z.filter((v) => !Number.isNaN(v)).length;
    egshSpeichern(id, g, ordner);
    console.log(`${egshDatei(id, ordner)}: ${g.W} × ${g.H}, ${Math.round((100 * belegt) / g.z.length)} % belegt`);
  }
}
