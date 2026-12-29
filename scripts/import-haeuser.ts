// Häuser niederländischer Häfen mit gemessenen Dachformen aus 3DBAG (TU Delft und 3DGI, CC BY 4.0) → src/hafen/haeuser/<id>.json
// Nur fürs Bild: Kollision und Windabdeckung rechnen weiter mit den Umrissen aus OpenStreetMap (ADR 0029).
// Aufruf: npx tsx scripts/import-haeuser.ts [id …]   (Rohdaten in .cache/3dbag, werden bei Bedarf geladen)

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const ALLE = ['oudeschild', 'vlieland', 'terschelling', 'enkhuizen', 'enkhuizen-naviduct', 'medemblik', 'lemmer', 'stavoren', 'cadzand', 'veere', 'zierikzee', 'vlissingen', 'vlissingen-sluis', 'brouwershaven', 'goes', 'middelburg', 'hoorn', 'hindeloopen', 'haringvreter', 'workum'];
const QUELLE = '© 3DBAG by tudelft3d and 3DGI (CC BY 4.0)';
/** weiter weg vom Ufer (m) nur größere Häuser: man sieht sie kaum, sie kosten aber Ladezeit */
const NAH = 150, FERN_FLAECHE = 80, SEHR_FERN = 300, SEHR_FERN_FLAECHE = 150;
/** Hafen mit wenigen Häusern, dessen Ort weit vom Ufer liegt: auch dort alle ab dieser Fläche (m²) */
const ORT_AB: Record<string, number> = { workum: 45 };
type P = [number, number];

/** WGS 84 → RD New (EPSG:28992) und zurück, Näherungspolynome nach Schreutelkamp und Strang van Hees, auf besser als 1 m genau */
function rd(lat: number, lon: number): P {
  const a = 0.36 * (lat - 52.1551744), b = 0.36 * (lon - 5.38720621);
  return [155000 + 190094.945 * b - 11832.228 * a * b - 114.221 * a * a * b - 32.391 * b ** 3 - 0.705 * a - 2.34 * a ** 3 * b - 0.608 * a * b ** 3 - 0.008 * b * b + 0.148 * a * a * b ** 3,
    463000 + 309056.544 * a + 3638.893 * b * b + 73.077 * a * a - 157.984 * a * b * b + 59.788 * a ** 3 + 0.433 * b - 6.439 * a * a * b * b - 0.032 * a * b + 0.092 * b ** 4 - 0.054 * a * b ** 4];
}

async function lade(id: string, x0: number, y0: number, x1: number, y1: number): Promise<any[]> {
  const datei = `.cache/3dbag/${id}.json`;
  if (existsSync(datei)) return JSON.parse(readFileSync(datei, 'utf8'));
  const seite = async (url: string) => {
    for (let i = 0; ; i++) {
      const r = await fetch(url, { headers: { 'User-Agent': 'harbour-import' } }).catch(() => null);
      if (r?.ok) return r.json() as Promise<any>;
      if (i > 4) throw new Error(`${id}: 3DBAG antwortet nicht (${r?.status})`);
      await new Promise((f) => setTimeout(f, 3000 * (i + 1)));
    }
  };
  // Kacheln nebeneinander, höchstens vier Abfragen zugleich
  const n = 4, kacheln: string[] = [], out = new Map<string, any>();
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) kacheln.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * j) / n, x0 + ((x1 - x0) * (i + 1)) / n, y0 + ((y1 - y0) * (j + 1)) / n].map(Math.round).join(','));
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let k = kacheln.pop(); k; k = kacheln.pop()) for (let url: string | undefined = `https://api.3dbag.nl/collections/pand/items?bbox=${k}&limit=100`; url;) {
      const d: any = await seite(url);
      if (!d.features?.length) break; // Kachel ohne Häuser, meist Wasser
      const { scale, translate } = d.metadata.transform;
      for (const f of d.features) {
        const v = f.vertices.map((q: number[]) => q.map((w, i) => w * scale[i] + translate[i])), o = Object.values<any>(f.CityObjects), a = o.find((q) => q.type === 'Building')?.attributes ?? {}, flaechen: [number, number[][]][] = [];
        for (const g of o.flatMap((q) => q.geometry ?? [])) {
          if (g.lod !== '2.2') continue;
          const [schale, werte] = g.type === 'Solid' ? [g.boundaries[0], g.semantics.values[0]] : [g.boundaries, g.semantics.values];
          schale.forEach((face: number[][], i: number) => { const art = g.semantics.surfaces[werte[i]]?.type; if (art !== 'GroundSurface') flaechen.push([art === 'RoofSurface' ? 1 : 0, face[0].map((q) => v[q])]); });
        }
        out.set(f.id, { jahr: a.oorspronkelijkbouwjaar ?? 0, boden: a.b3_h_maaiveld ?? 0, flaechen });
      }
      url = d.links.find((l: any) => l.rel === 'next')?.href;
    }
  }));
  mkdirSync('.cache/3dbag', { recursive: true });
  writeFileSync(datei, JSON.stringify([...out.values()]));
  return [...out.values()];
}

/** Zwischenpunkte auf geraden Kanten weglassen (15 cm) */
function schlicht(p: number[][]): number[][] {
  for (let i = 0; i < p.length && p.length > 3;) {
    const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length], u = c.map((v, k) => v - a[k]), w = b.map((v, k) => v - a[k]), l = Math.hypot(...u), t = l ? (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / (l * l) : 0;
    if (Math.hypot(...w.map((v, k) => v - t * u[k])) < 0.15) p = p.filter((_, k) => k !== i); else i++;
  }
  return p;
}
const flaeche = (p: number[][]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;

type Bau = { jahr: number; mx: number; my: number; boden: number; waende: number[][][]; daecher: number[][][] };
/**
 * Trennwände in Häuserzeilen weglassen: Auf ganzer Breite steht außen ein Haus an, dessen Dach mindestens so hoch liegt wie die Wand. Außen heißt, dass
 * dort nicht das eigene Dach liegt: Häuser überlappen sich in den Daten (Türme über einem Sockel oder einer Garage), dann stünde sonst innen ein
 * „Nachbar“, und die Außenwand fiele weg
 */
function ohneTrennwaende(bauten: Bau[]) {
  const Z = 10, gitter = new Map<string, [Bau, number[][]][]>(), zelle = (x: number, y: number) => `${Math.floor(x / Z)},${Math.floor(y / Z)}`;
  for (const b of bauten) for (const d of b.daecher) {
    const x = d.map((q) => q[0]), y = d.map((q) => q[1]);
    for (let i = Math.floor(Math.min(...x) / Z); i <= Math.floor(Math.max(...x) / Z); i++) for (let j = Math.floor(Math.min(...y) / Z); j <= Math.floor(Math.max(...y) / Z); j++) { const k = `${i},${j}`; if (!gitter.has(k)) gitter.set(k, []); gitter.get(k)!.push([b, d]); }
  }
  /** Dachhöhe (m über NAP) an dieser Stelle: vom Haus selbst oder von den anderen */
  const dachhoehe = (selbst: Bau, eigen: boolean, x: number, y: number) => {
    let h = -Infinity;
    for (const [b, d] of gitter.get(zelle(x, y)) ?? []) {
      if ((b === selbst) !== eigen) continue;
      let r = false, nx = 0, ny = 0, nz = 0;
      d.forEach((a, i) => { const e = d[(i + 1) % d.length]; if (a[1] > y !== e[1] > y && x < ((e[0] - a[0]) * (y - a[1])) / (e[1] - a[1]) + a[0]) r = !r; nx += (a[1] - e[1]) * (a[2] + e[2]); ny += (a[2] - e[2]) * (a[0] + e[0]); nz += (a[0] - e[0]) * (a[1] + e[1]); });
      if (r && Math.abs(nz) > 1e-6) h = Math.max(h, b.boden + d[0][2] - (nx * (x - d[0][0]) + ny * (y - d[0][1])) / nz);
    }
    return h;
  };
  for (const b of bauten) b.waende = b.waende.filter((w) => {
    let a = w[0], e = w[0], l = 0;
    for (const p of w) for (const q of w) { const n = Math.hypot(p[0] - q[0], p[1] - q[1]); if (n > l) { l = n; a = p; e = q; } }
    if (l < 0.3) return true;
    const nx = (e[1] - a[1]) / l, ny = (a[0] - e[0]) / l, hoch = b.boden + Math.max(...w.map((q) => q[2]));
    return ![1, -1].some((v) => [0.02, 0.25, 0.5, 0.75, 0.98].every((t) => { const x = a[0] + (e[0] - a[0]) * t + v * 0.1 * nx, y = a[1] + (e[1] - a[1]) * t + v * 0.1 * ny; return dachhoehe(b, false, x, y) > hoch - 0.2 && dachhoehe(b, true, x, y) === -Infinity; }));
  });
}

for (const id of process.argv.slice(2).length ? process.argv.slice(2) : ALLE) {
  const plan = JSON.parse(readFileSync(`src/hafen/plans/${id}.json`, 'utf8')), { lat: lat0, lon: lon0 } = plan.origin, B = plan.bounds;
  // Umrechnung in die Meter des Plans: Drehung des Gitters gegen Nord und Maßstab örtlich angenähert. Der Plan rechnet mit runden Werten je Grad
  // (110540 m Breite, scripts/import-harbors.ts), das macht bis zum Rand des Ausschnitts einige Meter aus
  const [cx, cy] = rd(lat0, lon0), g = 0.005, [ox1, oy1] = rd(lat0, lon0 + g), [nx, ny] = rd(lat0 + g, lon0), ml = g * Math.cos((lat0 * Math.PI) / 180) * 111320, mb = g * 110540;
  const a = (ox1 - cx) / ml, b = (nx - cx) / mb, c = (oy1 - cy) / ml, e = (ny - cy) / mb, det = a * e - b * c;
  const ort = ([x, y]: number[]): P => [(e * (x - cx) - b * (y - cy)) / det, (a * (y - cy) - c * (x - cx)) / det];
  const roh = await lade(id, cx + B.x0 - 10, cy + B.y0 - 10, cx + B.x1 + 10, cy + B.y1 + 10);
  const ufer: P[] = plan.land.flatMap((l: any) => (l.pts ?? l) as P[]).filter(([x, y]: P) => x > B.x0 + 1 && x < B.x1 - 1 && y > B.y0 + 1 && y < B.y1 - 1);
  // Häuser, die schon in der Datei stehen, bleiben auch dann, wenn die Regeln für ferne Häuser inzwischen strenger sind
  const ziel = `src/hafen/haeuser/${id}.json`, schon = new Set<string>(existsSync(ziel) ? JSON.parse(readFileSync(ziel, 'utf8')).haeuser.map((h: number[]) => `${h[1]},${h[2]}`) : []);
  const bauten: Bau[] = [];
  for (const h of roh) {
    const f = h.flaechen.map(([art, p]: [number, number[][]]) => [art, schlicht(p.map((q) => [...ort(q), q[2] - h.boden]))] as const), dach = f.filter(([a]: any) => a).map(([, p]: any) => p as number[][]);
    if (!dach.length) continue;
    const [mx, my] = dach[0][0], grund = dach.reduce((q: number, p: number[][]) => q + flaeche(p), 0);
    if (mx < B.x0 || mx > B.x1 || my < B.y0 || my > B.y1 || grund < 12) continue;
    if (!schon.has(`${Math.round(mx * 10)},${Math.round(my * 10)}`) && grund < (ORT_AB[id] ?? SEHR_FERN_FLAECHE)) { const weit = Math.min(...ufer.map(([x, y]) => Math.hypot(x - mx, y - my))); if (weit > SEHR_FERN || (weit > NAH && grund < FERN_FLAECHE)) continue; }
    // Wände unter 0,5 m Höhe sieht man nicht; schmale (ab 8 cm) bleiben, sonst klaffen Ritzen
    bauten.push({ jahr: h.jahr, mx, my, boden: h.boden, daecher: dach, waende: f.filter(([a, p]: any) => !a && Math.max(...p.map((q: number[]) => q[2])) - Math.min(...p.map((q: number[]) => q[2])) > 0.5 && Math.max(...p.map((q: number[]) => Math.hypot(q[0] - p[0][0], q[1] - p[0][1]))) > 0.08).map(([, p]: any) => p) });
  }
  ohneTrennwaende(bauten);
  const haeuser: [jahr: number, x: number, y: number, ecken: number[], waende: number[][], daecher: number[][]][] = [];
  for (const h of bauten) {
    // ganze Dezimeter; Ecken stehen einmal in einer Liste, relativ zum Haus; Flächen nennen nur ihre Nummern
    const ox = Math.round(h.mx * 10), oy = Math.round(h.my * 10), ecken: number[] = [], nummer = new Map<string, number>();
    const dm = (p: number[][]) => {
      const nr = p.map((q) => { const e = [Math.round(q[0] * 10) - ox, Math.round(q[1] * 10) - oy, Math.round(q[2] * 10)], k = e.join(); if (!nummer.has(k)) { nummer.set(k, ecken.length / 3); ecken.push(...e); } return nummer.get(k)!; });
      return nr.filter((v, i) => v !== nr[(i + 1) % nr.length]);
    };
    const wand = h.waende.map(dm).filter((p) => p.length > 2), d = h.daecher.filter((p) => p.length > 2 && flaeche(p) > 0.5).map(dm).filter((p) => p.length > 2);
    if (d.length) haeuser.push([h.jahr, ox, oy, ecken, wand, d]);
  }
  const txt = JSON.stringify({ quelle: QUELLE, haeuser });
  mkdirSync('src/hafen/haeuser', { recursive: true });
  writeFileSync(ziel, txt);
  console.log(`${id}: ${haeuser.length} von ${roh.length} Häusern, ${Math.round(txt.length / 1024)} KB, gepackt ${Math.round(gzipSync(txt).length / 1024)} KB`);
}
