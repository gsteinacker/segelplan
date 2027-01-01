// Übersichtskarten der Reviere für die Hafenwahl (ADR 0034): Küste aus OpenStreetMap (Overpass, zwischengespeichert in
// .cache/reviere/), stark vereinfacht. Ergebnis: src/hafen/reviere.json, je Revier ein SVG-Pfad der Landflächen.
//
// Aufruf: npx tsx scripts/import-reviere.ts   (auch nach jedem neuen Hafen: Die Lagen der Häfen stehen mit in der Datei)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { schneide } from './osm-auszug';
import { ladeAllePlaene, PLANS } from '../src/hafen/plans';

type P = [number, number];
interface Rect { x0: number; y0: number; x1: number; y1: number }
/** bbox S, W, N, E; binnen: Seen, die in OpenStreetMap nicht zur Küste gehören (IJsselmeer, Markermeer, Oosterschelde …), Relationen oder Wege (w…) */
/** fein: Küste weniger vereinfachen (Schären: viele kleine Inseln, sonst werden sie zu Zacken) */
const REVIERE: { id: string; name: string; land: string; bbox: [number, number, number, number]; binnen?: string[]; fein?: true }[] = [
  { id: 'suedsee', name: 'Dänische Südsee', land: 'DK', bbox: [54.68, 9.35, 55.68, 11.05] },
  { id: 'foerde', name: 'Flensburger Förde', land: 'DE', bbox: [54.63, 9.38, 54.96, 10.09], binnen: ['2340930'] },
  { id: 'smaland', name: 'Smålandsfahrwasser', land: 'DK', bbox: [54.6, 11.05, 55.32, 12.35] },
  { id: 'nordsee', name: 'Deutsche Bucht', land: 'DE', bbox: [53.3, 6.3, 54.95, 9.1] },
  { id: 'elbe', name: 'Elbe und Weser', land: 'DE', bbox: [53.05, 8.2, 53.95, 10.1], binnen: ['w12249084', 'w24722210', 'w25312304', 'w25312369', 'w25915288', 'w27035438', 'w27044519', 'w27046798', 'w27046997', 'w27049041', 'w27055110', 'w27715891', 'w57390762', 'w57500590', 'w57500617', 'w349569249', '1648989', '3352832', '3391431', '5207907', '5418960', '6412874', '18720134', 'w4261022', '8177500', '8307013'] },
  { id: 'ijsselmeer', name: 'IJsselmeer und Watten', land: 'NL', bbox: [52.35, 4.3, 53.5, 6.3], binnen: ['945096', '49368', '1321001', '1204456', '1316262'] },
  { id: 'zeeland', name: 'Zeeland', land: 'NL', bbox: [51.25, 3.0, 51.85, 4.3], binnen: ['6846427', '940363', '1188130', '2030', '8115766', 'w575568243', 'w575568245', 'w971601498', '1421834', '1922952', '1408100'] },
  { id: 'bohuslaen', name: 'Bohuslän', land: 'SE', bbox: [57.85, 11.1, 58.45, 11.75] },
  { id: 'adria', name: 'Istrien und Kvarner', land: 'HR', bbox: [44.4, 13.3, 45.4, 15.0] },
  { id: 'dalmatien', name: 'Split und Inseln', land: 'HR', bbox: [42.85, 15.9, 43.65, 17.3] },
  { id: 'dubrovnik', name: 'Dubrovnik, Mljet und Lastovo', land: 'HR', bbox: [42.5, 16.75, 42.89, 18.3] },
];
/** Breite der Zeichnung (Einheiten); die Höhe folgt aus dem Ausschnitt */
const BREIT = 1000;

const auszug = process.argv.find((a) => a.startsWith('--auszug='))?.slice(9);
async function hole(id: string, q: string): Promise<any> {
  const file = `.cache/reviere/${id}.json`;
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  // aus einem Länderauszug statt von Overpass (scripts/osm-auszug.ts)
  if (auszug) { const e = schneide(auszug, [q])[0]; mkdirSync('.cache/reviere', { recursive: true }); writeFileSync(file, JSON.stringify(e)); return e; }
  for (let i = 0; i < 6; i++) {
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'User-Agent': 'harbour-import' } });
    const txt = await r.text();
    if (txt.startsWith('{')) { mkdirSync('.cache/reviere', { recursive: true }); writeFileSync(file, txt); return JSON.parse(txt); }
    console.log(`${id}: Overpass antwortet mit ${r.status}, neuer Versuch in 30 s`);
    await new Promise((f) => setTimeout(f, 30000));
  }
  throw new Error(`${id}: Overpass nicht erreichbar`);
}

const area = (p: P[]) => p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0) / 2;
function simplify(pts: P[], tol: number): P[] {
  const keep = new Array(pts.length).fill(false), stack: P[] = [[0, pts.length - 1]]; keep[0] = keep[pts.length - 1] = true;
  while (stack.length) {
    const [a, b] = stack.pop()!, [ax, ay] = pts[a], [bx, by] = pts[b], L = Math.hypot(bx - ax, by - ay);
    let best = -1, bd = tol;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = pts[i], d = L < 1e-9 ? Math.hypot(x - ax, y - ay) : Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / L;
      if (d > bd) { bd = d; best = i; }
    }
    if (best >= 0) { keep[best] = true; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
/** Wege an gemeinsamen Endpunkten verketten (Richtung bleibt: Land links); frei: Wege dürfen auch umgedreht werden */
function verkette(wege: P[][], frei = false): P[][] {
  const k = (p: P) => p.join(), offen = wege.map((w) => [...w]), out: P[][] = [];
  while (offen.length) {
    const c = offen.pop()!;
    for (let weiter = true; weiter && k(c[0]) !== k(c[c.length - 1]);) {
      weiter = false;
      for (let i = 0; i < offen.length; i++) {
        let w = offen[i];
        if (frei && (k(w[w.length - 1]) === k(c[c.length - 1]) || k(w[0]) === k(c[0]))) w = [...w].reverse();
        if (k(w[0]) === k(c[c.length - 1])) c.push(...w.slice(1)); else if (k(w[w.length - 1]) === k(c[0])) c.unshift(...w.slice(0, -1)); else continue;
        offen.splice(i, 1); weiter = true; break;
      }
    }
    out.push(c);
  }
  return out;
}
const drin = ([x, y]: P, R: Rect) => x >= R.x0 && x <= R.x1 && y >= R.y0 && y <= R.y1;
function clipLine(pts: P[], R: Rect): P[][] {
  const out: P[][] = []; let cur: P[] | null = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay; let t0 = 0, t1 = 1, ok = true;
    for (const [p, q] of [[-dx, ax - R.x0], [dx, R.x1 - ax], [-dy, ay - R.y0], [dy, R.y1 - ay]]) {
      if (p === 0) { if (q < 0) ok = false; } else if (p < 0) t0 = Math.max(t0, q / p); else t1 = Math.min(t1, q / p);
    }
    if (!ok || t0 > t1) { if (cur) out.push(cur); cur = null; continue; }
    cur ??= [[ax + t0 * dx, ay + t0 * dy]];
    cur.push([ax + t1 * dx, ay + t1 * dy]);
    if (t1 < 1) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out;
}
/** Küste (Land links, y nach Norden) am Rand gegen den Uhrzeigersinn zu Flächen schließen */
function landFlaechen(ketten: P[][], R: Rect): P[][] {
  const W = R.x1 - R.x0, H = R.y1 - R.y0, per = 2 * (W + H), polys: P[][] = [], stuecke: P[][] = [];
  const umfang = ([x, y]: P) => { const e = 1e-6; return Math.abs(y - R.y0) < e ? x - R.x0 : Math.abs(x - R.x1) < e ? W + y - R.y0 : Math.abs(y - R.y1) < e ? W + H + R.x1 - x : 2 * W + H + R.y1 - y; };
  const ecken: [number, P][] = [[W, [R.x1, R.y0]], [W + H, [R.x1, R.y1]], [2 * W + H, [R.x0, R.y1]], [per, [R.x0, R.y0]]];
  for (const c of ketten) {
    const zu = c.length > 3 && c[0].join() === c[c.length - 1].join();
    if (zu && c.every((p) => drin(p, R))) { polys.push(c.slice(0, -1)); continue; }
    const k = zu ? c.findIndex((p) => !drin(p, R)) : 0;
    stuecke.push(...clipLine(k > 0 ? [...c.slice(k, -1), ...c.slice(0, k + 1)] : c, R).filter((s) => s.length > 1));
  }
  const weg = new Set<number>();
  stuecke.forEach((_, s) => {
    if (weg.has(s)) return;
    const poly: P[] = [];
    for (let i = s; ;) {
      weg.add(i); poly.push(...stuecke[i]);
      const raus = umfang(stuecke[i][stuecke[i].length - 1]); let best = -1, bd = Infinity;
      stuecke.forEach((q, j) => { if (weg.has(j) && j !== s) return; const d = (umfang(q[0]) - raus + per) % per; if (d < bd) { bd = d; best = j; } });
      for (const [c, p] of [...ecken, ...ecken.map(([c, p]) => [c + per, p] as [number, P])]) if (c > raus && c - raus < bd) poly.push(p);
      if (best === s) break;
      i = best;
    }
    polys.push(poly);
  });
  return polys;
}

await ladeAllePlaene();
const out: { haefen: Record<string, P> }[] = [];
for (const r of REVIERE) {
  const [s, w, n, e] = r.bbox, bb = r.bbox.join(), cos = Math.cos((((s + n) / 2) * Math.PI) / 180), f = BREIT / (e - w), hoch = Math.round(((n - s) * f) / cos);
  const xy = (p: { lat: number; lon: number }): P => [(p.lon - w) * f, ((p.lat - s) * f) / cos], R = { x0: 0, y0: 0, x1: BREIT, y1: ((n - s) * f) / cos };
  const raw = await hole(r.id, `[out:json][timeout:180];way["natural"="coastline"](${bb});out geom;`);
  const ketten = verkette(raw.elements.filter((x: any) => x.geometry).map((x: any) => x.geometry.map(xy)));
  const lose = ketten.filter((c) => c[0].join() !== c[c.length - 1].join() && (drin(c[0], R) || drin(c[c.length - 1], R))).length;
  // Seen: Außenränder als Wasser, Inseln darin (innere Ränder) wieder als Land; evenodd erledigt beides, solange sie im Land liegen
  const seen: P[][] = [];
  if (r.binnen) {
    const ist = (weg: boolean) => r.binnen!.filter((x) => x.startsWith('w') === weg).map((x) => x.replace('w', '')).join();
    const q = await hole(`${r.id}-seen`, `[out:json][timeout:120];(relation(id:${ist(false)});${ist(true) ? `way(id:${ist(true)});` : ''});out geom;`);
    for (const e of q.elements) seen.push(...verkette((e.members ?? [e]).filter((m: any) => m.geometry).map((m: any) => m.geometry.map(xy)), true));
  }
  const g = 2, pfad = (p: P[]) => { const q = simplify(p, r.fein ? 0.5 : 0.7); return q.length < 3 || Math.abs(area(q)) < (r.fein ? 1.5 : 3) ? '' : `M${q.map(([x, y]) => `${Math.round(x * g) / g} ${Math.round((R.y1 - y) * g) / g}`).join('L')}Z`; };
  const teil = { land: landFlaechen(ketten, R).map(pfad).join(''), seen: seen.map(pfad).join('') };
  // Reviere dürfen sich überlappen (Förde und Südsee): Ein Hafen gehört zum kleinsten Ausschnitt, in dem er liegt
  const haefen = Object.fromEntries(PLANS.map((p) => [p, p.data.origin] as const).filter(([, q]) => REVIERE.filter((x) => q.lat > x.bbox[0] && q.lat < x.bbox[2] && q.lon > x.bbox[1] && q.lon < x.bbox[3]).sort((x, y) => (x.bbox[2] - x.bbox[0]) * (x.bbox[3] - x.bbox[1]) - (y.bbox[2] - y.bbox[0]) * (y.bbox[3] - y.bbox[1]))[0] === r).map(([p, q]) => {
    // Teilen sich zwei Häfen einen Ausschnitt, zählt die Lage des Liegeplatzes
    const [x, y] = PLANS.some((o) => o !== p && o.data.origin.lat === q.lat && o.data.origin.lon === q.lon) && p.quayText ? p.quay : [0, 0];
    return [p.id, [+(q.lon + x / (111320 * Math.cos((q.lat * Math.PI) / 180))).toFixed(4), +(q.lat + y / 110540).toFixed(4)] as P];
  }));
  const teile = { id: r.id, name: r.name, land: r.land, bbox: r.bbox, breit: BREIT, hoch, kueste: teil.land, seen: teil.seen, haefen };
  out.push(teile);
  console.log(`${r.id}: ${raw.elements.length} Wege, ${lose} lose Enden, ${BREIT}×${hoch}, ${Math.round((teil.land.length + teil.seen.length) / 1024)} KB`);
}
const ohne = PLANS.filter((p) => out.filter((r) => r.haefen[p.id]).length !== 1).map((p) => p.id);
if (ohne.length) throw new Error(`nicht in genau einem Revier: ${ohne.join(', ')}`);
writeFileSync('src/hafen/reviere.json', JSON.stringify(out));
