// Hafenpläne aus OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL) für die Hafen-Simulation.
// Liest die OSM-Rohdaten (Overpass, zwischengespeichert in .cache/osm/), rechnet sie in lokale Meter um
// (x Osten, y Norden, Ursprung in der Mitte des Ausschnitts) und schreibt src/hafen/plans/<id>.json:
//   land     Landflächen aus der Küstenlinie (am Ausschnitt geschlossen)
//   moles    Molen/Wellenbrecher als Flächen mit Höhe
//   piers    Stege als Flächen (Linien bekommen eine Breite) samt Mittellinie
//   buildings Gebäude mit Höhe (nur nahe am Wasser)
//   marks    Seezeichen (Tonnen, Baken), piles: Dalben
// Aufruf: npx tsx scripts/import-harbors.ts [id …]   (lädt fehlende Rohdaten selbst)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

type P = [number, number];
interface Def { id: string; name: string; bbox: [number, number, number, number] } // S, W, N, E

const HARBORS: Def[] = [
  { id: 'aeroeskoebing', name: 'Ærøskøbing', bbox: [54.8889, 10.4069, 54.8955, 10.4184] },
  { id: 'marstal', name: 'Marstal', bbox: [54.8395, 10.5205, 54.8527, 10.5390] },
  { id: 'faaborg', name: 'Faaborg', bbox: [55.0920, 10.2285, 55.0986, 10.2409] },
];
/** Rohdaten-Abfrage: etwas größer als der Ausschnitt, damit Küstenlinien über den Rand reichen */
const FETCH_MARGIN = 0.004;

async function fetchRaw(d: Def): Promise<any> {
  const file = `.cache/osm/${d.id}.json`;
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const [s, w, n, e] = d.bbox;
  const bb = `${s - FETCH_MARGIN},${w - FETCH_MARGIN},${n + FETCH_MARGIN},${e + FETCH_MARGIN}`;
  const q = `[out:json][timeout:90];(way["man_made"~"pier|breakwater|groyne|quay"](${bb});way["natural"="coastline"](${bb});node["seamark:type"](${bb});way["seamark:type"](${bb});way["building"](${bb}););out geom;`;
  let wait = 20;
  for (let i = 0; i < 6; i++) {
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'User-Agent': 'segelplan-harbour-import' } });
    const txt = await r.text();
    if (txt.startsWith('{')) { mkdirSync('.cache/osm', { recursive: true }); writeFileSync(file, txt); return JSON.parse(txt); }
    console.log(`${d.id}: Overpass ausgelastet, neuer Versuch in ${wait} s`);
    await new Promise((res) => setTimeout(res, wait * 1000)); wait *= 2;
  }
  throw new Error(`${d.id}: keine Daten`);
}

// ── Geometrie ──────────────────────────────────────────────────────────
const r1 = (v: number) => Math.round(v * 10) / 10;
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
      const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L;
      if (d > bd) { bd = d; best = i; }
    }
    if (best >= 0) { keep[best] = true; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const area = (pts: P[]) => pts.reduce((s, [x, y], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; return s + x * y2 - x2 * y; }, 0) / 2;
const inRect = ([x, y]: P, R: Rect) => x >= R.x0 && x <= R.x1 && y >= R.y0 && y <= R.y1;
interface Rect { x0: number; y0: number; x1: number; y1: number }

/** Polylinie am Rechteck in Stücke zerlegen (Liang-Barsky je Segment) */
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
/** Lage eines Randpunkts auf dem Rechteckumfang, gegen den Uhrzeigersinn ab unten links */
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
    for (let guard = 0; guard < 1000; guard++) {
      used[i] = true;
      poly.push(...pieces[i]);
      const exit = perim(pieces[i][pieces[i].length - 1], R);
      // nächster Eintrittspunkt gegen den Uhrzeigersinn
      let best = -1, bd = Infinity;
      for (let j = 0; j < pieces.length; j++) {
        if (used[j] && j !== s) continue;
        const d = (perim(pieces[j][0], R) - exit + per) % per;
        if (d < bd) { bd = d; best = j; }
      }
      // Ecken dazwischen
      for (const [cp, pt] of [...corners(R), ...corners(R).map(([c, p]) => [c + per, p] as [number, P])]) {
        const d = cp - exit;
        if (d > 0 && d < bd) poly.push(pt);
      }
      if (best === s || best < 0) break;
      i = best;
    }
    polys.push(poly);
  }
  return polys;
}

/** Linie mit Breite zu einzelnen Rechtecken je Segment (genügt für Kollision und Darstellung) */
function buffer(line: P[], w: number): P[][] {
  const out: P[][] = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, ay] = line[i], [bx, by] = line[i + 1];
    const L = Math.hypot(bx - ax, by - ay); if (L < 0.2) continue;
    const nx = (-(by - ay) / L) * w / 2, ny = ((bx - ax) / L) * w / 2;
    const ex = ((bx - ax) / L) * w / 2 * (i === line.length - 2 ? 0 : 1), ey = ((by - ay) / L) * w / 2 * (i === line.length - 2 ? 0 : 1);
    out.push([[ax + nx, ay + ny], [ax - nx, ay - ny], [bx + ex - nx, by + ey - ny], [bx + ex + nx, by + ey + ny]]);
  }
  return out;
}

function convert(d: Def, raw: any) {
  const [s, w, n, e] = d.bbox;
  const lat0 = (s + n) / 2, lon0 = (w + e) / 2;
  const kx = Math.cos((lat0 * Math.PI) / 180) * 111320, ky = 110540;
  const xy = (p: { lat: number; lon: number }): P => [(p.lon - lon0) * kx, (p.lat - lat0) * ky];
  const R: Rect = { x0: (w - lon0) * kx, y0: (s - lat0) * ky, x1: (e - lon0) * kx, y1: (n - lat0) * ky };
  const ways = raw.elements.filter((el: any) => el.type === 'way' && el.geometry);

  // Küstenlinien zu Ketten verbinden
  let chains: P[][] = ways.filter((x: any) => x.tags?.natural === 'coastline').map((x: any) => x.geometry.map(xy));
  for (let merged = true; merged;) {
    merged = false;
    outer: for (let i = 0; i < chains.length; i++) for (let j = 0; j < chains.length; j++) {
      if (i === j) continue;
      const a = chains[i], b = chains[j];
      const [ex, ey] = a[a.length - 1];
      if (Math.abs(ex - b[0][0]) < 0.01 && Math.abs(ey - b[0][1]) < 0.01) {
        chains[i] = [...a, ...b.slice(1)]; chains.splice(j, 1); merged = true; break outer;
      }
    }
  }
  const land = landFromCoast(chains, R).map((p) => simplify(p, 0.3)).filter((p) => Math.abs(area(p)) > 4);

  const near = (pts: P[], m = 30) => pts.some(([x, y]) => x > R.x0 - m && x < R.x1 + m && y > R.y0 - m && y < R.y1 + m);
  const widthOf = (t: any, def: number) => { const v = parseFloat(t?.width); return isFinite(v) && v > 0.5 && v < 30 ? v : def; };
  const moles: { pts: P[]; h: number }[] = [];
  const piers: { pts: P[]; line?: P[]; w?: number; h: number }[] = [];
  for (const x of ways) {
    const t = x.tags ?? {}; const pts: P[] = x.geometry.map(xy);
    if (!near(pts)) continue;
    const closed = pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
    if (t.man_made === 'breakwater' || t.man_made === 'groyne') {
      if (closed) moles.push({ pts: simplify(pts.slice(0, -1), 0.2), h: 2.5 });
      else for (const q of buffer(simplify(pts, 0.2), widthOf(t, 5))) moles.push({ pts: q, h: 2.5 });
    } else if (t.man_made === 'pier' || t.man_made === 'quay') {
      if (closed) piers.push({ pts: simplify(pts.slice(0, -1), 0.2), h: 1.0 });
      else {
        const line = simplify(pts, 0.2), wd = widthOf(t, 2.2);
        piers.push({ pts: [], line, w: wd, h: 0.9 });
      }
    }
  }
  // Gebäude: nur nahe am Wasser (≤ 120 m von der Küstenlinie), Höhe aus height/levels
  const coastPts = land.flat();
  const nearWater = (pts: P[]) => pts.some(([x, y]) => coastPts.some(([cx, cy]) => Math.abs(cx - x) < 120 && Math.abs(cy - y) < 120 && Math.hypot(cx - x, cy - y) < 120));
  const buildings: { pts: P[]; h: number; c: number }[] = [];
  for (const x of ways) {
    const t = x.tags ?? {}; if (!t.building) continue;
    const pts: P[] = x.geometry.map(xy);
    if (!pts.every((p) => inRect(p, R)) || !nearWater(pts)) continue;
    const lv = parseFloat(t['building:levels']); const hh = parseFloat(t.height);
    const h = isFinite(hh) ? hh : isFinite(lv) ? lv * 3 + 2 : t.building === 'industrial' || t.building === 'warehouse' ? 9 : 6.5;
    let c = 0; for (const ch of String(x.id)) c = (c * 31 + ch.charCodeAt(0)) % 997;
    buildings.push({ pts: simplify(pts.slice(0, -1), 0.3), h: r1(h), c: c % 6 });
  }
  // Seezeichen und Dalben
  const marks: { x: number; y: number; kind: string }[] = [];
  const piles: P[] = [];
  for (const nd of raw.elements.filter((el: any) => el.type === 'node')) {
    const t = nd.tags ?? {}; const p = xy(nd);
    if (!inRect(p, R)) continue;
    const st = t['seamark:type'];
    if (st === 'pile' || t.mooring === 'pile') { piles.push(p); continue; }
    if (/buoy|beacon/.test(st ?? '')) {
      const col = t[`seamark:${st}:colour`] ?? '';
      const cat = t[`seamark:${st}:category`] ?? '';
      const kind = /red/.test(col) || cat === 'port' ? 'rot' : /green/.test(col) || cat === 'starboard' ? 'gruen' : /yellow/.test(col) ? 'gelb' : 'sonst';
      marks.push({ x: r1(p[0]), y: r1(p[1]), kind: `${st.startsWith('beacon') ? 'bake' : 'tonne'}-${kind}` });
    }
  }
  const rp = (pts: P[]) => pts.map(([x, y]) => [r1(x), r1(y)]);
  return {
    id: d.id, name: d.name,
    attribution: '© OpenStreetMap-Mitwirkende (ODbL)',
    origin: { lat: lat0, lon: lon0 },
    bounds: { x0: r1(R.x0), y0: r1(R.y0), x1: r1(R.x1), y1: r1(R.y1) },
    land: land.map(rp),
    moles: moles.map((m) => ({ pts: rp(m.pts), h: m.h })),
    piers: piers.map((p) => (p.line ? { line: rp(p.line), w: p.w, h: p.h } : { pts: rp(p.pts), h: p.h })),
    buildings: buildings.map((b) => ({ pts: rp(b.pts), h: b.h, c: b.c })),
    marks, piles: piles.map(([x, y]) => [r1(x), r1(y)]),
  };
}

const want = process.argv.slice(2);
for (const d of HARBORS) {
  if (want.length && !want.includes(d.id)) continue;
  const raw = await fetchRaw(d);
  const plan = convert(d, raw);
  writeFileSync(`src/hafen/plans/${d.id}.json`, JSON.stringify(plan));
  const n = (k: keyof typeof plan) => (Array.isArray(plan[k]) ? (plan[k] as unknown[]).length : 0);
  console.log(`${d.name}: ${Math.round(plan.bounds.x1 - plan.bounds.x0)} × ${Math.round(plan.bounds.y1 - plan.bounds.y0)} m, Land ${n('land')}, Molen ${n('moles')}, Stege ${n('piers')}, Gebäude ${n('buildings')}, Seezeichen ${n('marks')}, Dalben ${n('piles')}`);
}
