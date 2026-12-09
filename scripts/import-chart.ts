// Seekarten für den Kartentisch aus OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL; die Seezeichen sind die
// der OpenSeaMap, also seamark:*-Tags in OSM) und EMODnet Bathymetry (DDM). Anders als import-harbors.ts für
// einen großen Ausschnitt (Revier statt Hafen) und in geografischen Koordinaten – projiziert wird erst in der App.
// Schreibt src/karte/charts/<id>.json:
//   land    Landflächen (lon,lat flach hintereinander), aus der Küstenlinie am Ausschnitt geschlossen
//   depth   Tiefenraster (dm, Uint16 base64, 0 = Land), Zeilen von Süd nach Nord
//   marks   Seezeichen mit Feuer (Kennung, Farbe, Wiederkehr, Höhe, Tragweite, Sektoren)
//   places  Orts- und Inselnamen
// Aufruf: npx tsx scripts/import-chart.ts [id …]   (Rohdaten in .cache/chart/)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

type P = [number, number];
interface Rect { x0: number; y0: number; x1: number; y1: number }
/** bbox: S, W, N, E; cell: (nicht mehr benutzt – Tiefen in der Auflösung des Modells) */
interface Def { id: string; name: string; bbox: [number, number, number, number]; cell: number }

const CHARTS: Def[] = [
  { id: 'suedsee', name: 'Dänische Südsee – Ærø bis Svendborg', bbox: [54.78, 10.03, 55.12, 10.87], cell: 150 },
];
const MARGIN = 0.02;
const UA = { 'User-Agent': 'segelplan-chart-import' };

async function fetchOsm(d: Def): Promise<any> {
  const file = `.cache/chart/${d.id}-osm.json`;
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const [s, w, n, e] = d.bbox;
  const bb = `${s - MARGIN},${w - MARGIN},${n + MARGIN},${e + MARGIN}`;
  const q = `[out:json][timeout:180];(way["natural"="coastline"](${bb});node["seamark:type"](${bb});node["place"~"^(town|village|island|islet|hamlet)$"](${bb});way["place"~"^(island|islet)$"](${bb}););out geom;rel["place"~"^(island|islet)$"](${bb});out geom(${bb});`;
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
    for (const piece of clipLine(c, R)) if (piece.length >= 2) pieces.push(piece);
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

function convert(d: Def, raw: any, depthRaw: DepthRaw) {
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
  const { nx, ny } = depthRaw;
  const grid = new Float32Array(nx * ny).fill(NaN);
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
  // Tonnenstriche: Das Modell (Zellen um 70 × 115 m) verschmiert schmale Rinnen neben Landspitzen zu Flachs.
  // Zwischen benachbarten Tonnenpaaren (Backbord/Steuerbord gegenüber) wird die Rinne darum auf die Tiefe gebracht,
  // die der Tonnenstrich dort sonst hat (oberes Viertel der Tiefen auf der Mittellinie, 2–6 m). Nur vertiefen, nie Land.
  {
    const cellLon = (depthRaw.e - depthRaw.w) / (nx - 1), cellLat = (depthRaw.n - depthRaw.s) / (ny - 1);
    const dAt = (lon: number, lat: number) => {
      const fx = (lon - depthRaw.w) / cellLon, fy = (lat - depthRaw.s) / cellLat;
      const i = Math.max(0, Math.min(nx - 2, Math.floor(fx))), j = Math.max(0, Math.min(ny - 2, Math.floor(fy))), tx = fx - i, ty = fy - j;
      return (grid[j * nx + i] * (1 - tx) + grid[j * nx + i + 1] * tx) * (1 - ty) + (grid[(j + 1) * nx + i] * (1 - tx) + grid[(j + 1) * nx + i + 1] * tx) * ty;
    };
    const onLand = (q: P) => land.some((poly) => inside(poly, q[0], q[1]));
    const lat = marks.filter((m) => m.type === 'buoy_lateral' && (m.cat === 'port' || m.cat === 'starboard')).map((m) => ({ m, q: xy(m) }));
    const port = lat.filter((x) => x.m.cat === 'port'), stb = lat.filter((x) => x.m.cat === 'starboard');
    const gates: { q: P; hw: number }[] = [];
    const seen = new Set<string>();
    for (const [A, B] of [[port, stb], [stb, port]] as const) for (const a of A) {
      let best: (typeof lat)[number] | null = null, bd = 450;
      for (const b of B) { const dd = Math.hypot(a.q[0] - b.q[0], a.q[1] - b.q[1]); if (dd < bd) { bd = dd; best = b; } }
      if (!best) continue;
      const k = [lat.indexOf(a), lat.indexOf(best)].sort().join();
      if (seen.has(k)) continue; seen.add(k);
      gates.push({ q: [(a.q[0] + best.q[0]) / 2, (a.q[1] + best.q[1]) / 2], hw: bd / 2 });
    }
    // jedes Paar nur mit seinen zwei nächsten Nachbarn verbinden – so entsteht der Strich, keine Querverbindungen
    const gd = (a: number, b: number) => Math.hypot(gates[a].q[0] - gates[b].q[0], gates[a].q[1] - gates[b].q[1]);
    const near = gates.map((_, a) => gates.map((__, b) => b).filter((b) => b !== a).sort((x, y) => gd(a, x) - gd(a, y)).slice(0, 2));
    let segs = 0, cells = 0;
    for (let a = 0; a < gates.length; a++) for (let b = a + 1; b < gates.length; b++) {
      if (!near[a].includes(b) && !near[b].includes(a)) continue;
      const A = gates[a].q, B = gates[b].q, L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (L < 20 || L > 1300) continue;
      const pts: P[] = []; for (let k = 0; k <= 24; k++) pts.push([A[0] + ((B[0] - A[0]) * k) / 24, A[1] + ((B[1] - A[1]) * k) / 24]);
      if (pts.some(onLand)) continue;
      const ds = pts.map((q) => { const [lo, la] = ll(q); return dAt(lo, la); }).sort((x, y) => x - y);
      const floor = Math.max(2, Math.min(6, ds[Math.floor(ds.length * 0.75)]));
      if (ds[0] >= floor - 0.05) continue;
      segs++;
      const hw = Math.max(70, Math.min(90, Math.min(gates[a].hw, gates[b].hw)));
      const [lo0, la0] = ll([Math.min(A[0], B[0]) - hw, Math.min(A[1], B[1]) - hw]), [lo1, la1] = ll([Math.max(A[0], B[0]) + hw, Math.max(A[1], B[1]) + hw]);
      for (let j = Math.max(0, Math.floor((la0 - depthRaw.s) / cellLat)); j <= Math.min(ny - 1, Math.ceil((la1 - depthRaw.s) / cellLat)); j++)
        for (let i = Math.max(0, Math.floor((lo0 - depthRaw.w) / cellLon)); i <= Math.min(nx - 1, Math.ceil((lo1 - depthRaw.w) / cellLon)); i++) {
          const k = j * nx + i, c = xy({ lon: depthRaw.w + i * cellLon, lat: depthRaw.s + j * cellLat });
          const ux = B[0] - A[0], uy = B[1] - A[1], tt = Math.max(0, Math.min(1, ((c[0] - A[0]) * ux + (c[1] - A[1]) * uy) / (L * L)));
          if (Math.hypot(c[0] - A[0] - tt * ux, c[1] - A[1] - tt * uy) > hw || grid[k] >= floor || onLand(c)) continue;
          grid[k] = floor; cells++;
        }
    }
    console.log(`Tonnenstriche: ${gates.length} Tonnenpaare, ${segs} Abschnitte vertieft (${cells} Zellen)`);
  }
  // Landhöhen (m, ganze Meter, Wasser 0) – für den Blick vom Boot auf die Küste
  const hm = new Uint8Array(nx * ny);
  for (let k = 0; k < hm.length; k++) { const x = depthRaw.v[k]; hm[k] = Number.isFinite(x) && x > 0 && x < 15000 ? Math.min(255, Math.round(x)) : 0; }
  const dm = new Uint16Array(nx * ny);
  for (let k = 0; k < dm.length; k++) dm[k] = Math.max(0, Math.min(65535, Math.round((grid[k] || 0) * 10)));

  return {
    id: d.id, name: d.name,
    attribution: 'Küste und Seezeichen © OpenStreetMap-Mitwirkende (ODbL), Tiefen und Höhen EMODnet Bathymetry',
    bbox: d.bbox,
    land: land.map((p) => p.map(ll).flat()),
    depth: { nx, ny, s: depthRaw.s, w: depthRaw.w, n: depthRaw.n, e: depthRaw.e, dm: Buffer.from(dm.buffer).toString('base64'), hm: Buffer.from(hm.buffer).toString('base64') },
    marks, places,
  };
}

const want = process.argv.slice(2);
mkdirSync('src/karte/charts', { recursive: true });
for (const d of CHARTS) {
  if (want.length && !want.includes(d.id)) continue;
  const raw = await fetchOsm(d);
  const depth = await fetchDepth(d);
  const chart = convert(d, raw, depth);
  writeFileSync(`src/karte/charts/${d.id}.json`, JSON.stringify(chart));
  const lights = chart.marks.filter((m) => m.light).length;
  console.log(`${d.name}: Land ${chart.land.length} Flächen (${chart.land.reduce((a, p) => a + p.length / 2, 0)} Punkte), Seezeichen ${chart.marks.length} (davon ${lights} mit Feuer), Namen ${chart.places.length}, Tiefen ${chart.depth.nx} × ${chart.depth.ny}`);
}
