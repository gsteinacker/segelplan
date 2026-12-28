// Straßenlaternen und beleuchtete Wege aus OpenStreetMap: `highway=street_lamp`, dazu `lit=yes` an Straßen, Wegen und Stegen. Schreibt src/hafen/laternen.json; gezeichnet nachts
// in src/hafen/lampen.ts. Je Plan ganze Meter vom Ursprung: { w: [x, y, …], n, l, s, g }: Laternen ohne Angabe zur Farbe, Natrium, weiße LED, Lampen auf Stegen, dazu Lokale am Wasser
// (amenity=restaurant, cafe, bar, pub, ice_cream) als [x, y, Richtung zum Wasser in Grad]: Lage aus der Karte, ihre Lichterkette ist geschätzt.
//   npx tsx scripts/import-laternen.ts --auszug=<Länderauszug.osm.pbf>   sammelt aus einem Auszug (.cache/laternen-<name>.json), je Land einmal
//   npx tsx scripts/import-laternen.ts                                   wählt daraus aus: höchstens 460 je Hafen, die am Wasser zuerst
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { pointIn } from '../src/hafen/kai';
import { buildPlanHarbor } from '../src/hafen/planHarbor';
import { ladePlan, PLANS, type PlanData } from '../src/hafen/plans/index';
import { HARBOR_BOATS } from '../src/model/boats';
import { schneide } from './osm-auszug';

type P = [number, number];
/** g: Laterne; r: Punkt an einem beleuchteten Weg, die Lampe dort ist geschätzt; s: auf einem beleuchteten Steg; a: Lokal */
interface Licht { x: number; y: number; art: 'g' | 'r' | 's' | 'a'; farbe: 'w' | 'n' | 'l' }
const ZIEL = 'src/hafen/laternen.json', HOECHSTENS = 460, LAND_VON: Record<string, string[]> = { croatia: ['HR'], denmark: ['DK'], netherlands: ['NL'] };
const plan = async (p: (typeof PLANS)[number]): Promise<PlanData> => { const m = (await p.laden()) as any; return m.default ?? m; };
/** alle `schritt` m ein Punkt entlang der Linie, vom halben Schritt an */
const entlang = (g: P[], schritt: number): P[] => { const aus: P[] = []; let s = schritt / 2; g.slice(1).forEach(([bx, by], i) => { const [ax, ay] = g[i], l = Math.hypot(bx - ax, by - ay); for (; s < l; s += schritt) aus.push([ax + ((bx - ax) * s) / l, ay + ((by - ay) * s) / l]); s -= l; }); return aus; };
const farbe = (t: Record<string, string>): Licht['farbe'] => {
  const f = `${t['light:colour'] ?? ''} ${t['light:color'] ?? ''}`.toLowerCase(), m = `${t['light:method'] ?? ''} ${t['lamp_type'] ?? ''} ${t['light:source'] ?? ''}`.toLowerCase(), k = parseFloat(t['light:colour'] ?? '');
  if (/orange|yellow|warm/.test(f) || /sodium/.test(m) || k < 3100) return 'n';
  return /white/.test(f) || /led|metal|mercury|fluorescent|discharge/.test(m) || k >= 3100 ? 'l' : 'w';
};

const datei = process.argv.find((a) => a.startsWith('--auszug='))?.slice(9);
if (datei) {
  const name = basename(datei).replace('.osm.pbf', ''), laender = LAND_VON[name] ?? ['DE'], orte = PLANS.filter((p) => laender.includes(p.land ?? 'DK')), plaene = await Promise.all(orte.map(plan));
  const teile = schneide(datei, plaene.map(({ origin: o, bounds: b }) => {
    const kx = Math.cos((o.lat * Math.PI) / 180) * 111320, box = `${o.lat + b.y0 / 110540},${o.lon + b.x0 / kx},${o.lat + b.y1 / 110540},${o.lon + b.x1 / kx}`;
    return `[out:json][timeout:60];(node["highway"="street_lamp"](${box});way["lit"="yes"](${box});node["amenity"~"^(restaurant|cafe|bar|pub|ice_cream)$"](${box});way["amenity"~"^(restaurant|cafe|bar|pub|ice_cream)$"](${box}););out geom;`;
  }));
  const aus: Record<string, Licht[]> = {};
  teile.forEach((r, i) => {
    const { origin: o, bounds: b } = plaene[i], kx = Math.cos((o.lat * Math.PI) / 180) * 111320, l: Licht[] = [];
    const ort = (q: { lat: number; lon: number }): P => [Math.round((q.lon - o.lon) * kx), Math.round((q.lat - o.lat) * 110540)];
    for (const e of r.elements as any[]) {
      const t = e.tags ?? {};
      if (t.amenity) { const g = (e.type === 'node' ? [e] : e.geometry.slice(0, -1)).map(ort) as P[]; l.push({ x: Math.round(g.reduce((q, p) => q + p[0], 0) / g.length), y: Math.round(g.reduce((q, p) => q + p[1], 0) / g.length), art: 'a', farbe: 'w' }); continue; }
      if (e.type === 'node') { const [x, y] = ort(e); l.push({ x, y, art: 'g', farbe: farbe(t) }); continue; }
      const steg = t.man_made === 'pier'; if (!steg && !t.highway) continue; // Sportplätze, Brücken, Tunnel ohne Weg
      if (t.tunnel || t.indoor) continue;
      // Abstand geschätzt: Wege 25 m, Straßen 32 m, Stege 14 m
      const g = e.geometry.map(ort) as P[];
      for (const [x, y] of entlang(g, steg ? 14 : /^(footway|path|pedestrian|steps|cycleway|service)$/.test(t.highway) ? 25 : 32)) l.push({ x: Math.round(x), y: Math.round(y), art: steg ? 's' : 'r', farbe: farbe(t) });
    }
    aus[orte[i].id] = l.filter((q) => q.x > b.x0 && q.x < b.x1 && q.y > b.y0 && q.y < b.y1);
  });
  mkdirSync('.cache', { recursive: true }); writeFileSync(`.cache/laternen-${name}.json`, JSON.stringify(aus));
  console.log(name, Object.entries(aus).map(([k, v]) => `${k} ${v.filter((q) => q.art === 'g').length}/${v.filter((q) => q.art === 'r').length}/${v.filter((q) => q.art === 's').length}`).join(', ')); process.exit(0);
}

const roh: Record<string, Licht[]> = {};
for (const f of readdirSync('.cache').filter((q) => /^laternen-/.test(q))) for (const [id, l] of Object.entries(JSON.parse(readFileSync(`.cache/${f}`, 'utf8')) as Record<string, Licht[]>)) (roh[id] ??= []).push(...l);
if (!Object.keys(roh).length) throw new Error('erst je Land mit --auszug=<datei> sammeln');
const abstand = ([ax, ay]: P, [bx, by]: P, x: number, y: number): P => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return [ax + dx * t, ay + dy * t]; };
const aus: Record<string, Record<string, number[]>> = {};
for (const cfg of PLANS) {
  await ladePlan(cfg.id); const D = cfg.data; if (aus[D.id] || !roh[cfg.id]?.length) continue;
  const h = buildPlanHarbor(HARBOR_BOATS[0], cfg), b = D.bounds, stege = h.areas.filter((a) => a.kind === 'steg').map((a) => a.pts), fest = h.areas.filter((a) => a.kind !== 'steg').map((a) => a.pts), haeuser = [...D.buildings, ...(D.stadt ?? [])].map((q) => q.pts);
  // Uferkanten ohne die Schnittkanten am Rand des Ausschnitts
  const rand = ([x, y]: P) => x < b.x0 + 2 || x > b.x1 - 2 || y < b.y0 + 2 || y > b.y1 - 2;
  const ufer = fest.flatMap((p) => p.map((q, i): [P, P] => [q, p[(i + 1) % p.length]])).filter(([p, q]) => !(rand(p) && rand(q)));
  const zumWasser = (x: number, y: number) => { let best = { d: Infinity, q: [x, y] as P }; for (const [p, q] of ufer) { if (Math.min(p[0], q[0]) - x > best.d || x - Math.max(p[0], q[0]) > best.d) continue; const f = abstand(p, q, x, y), d = Math.hypot(f[0] - x, f[1] - y); if (d < best.d) best = { d, q: f }; } return best; };
  const drin = (l: P[][], x: number, y: number) => l.some((p) => pointIn(p, x, y));
  const genommen: (Licht & { d: number })[] = [], platz = (q: Licht, r: number) => genommen.every((g) => Math.hypot(g.x - q.x, g.y - q.y) >= r);
  // Laternen der Karte vor geschätzten Punkten an beleuchteten Wegen; Gehweg und Fahrbahn nebeneinander zählen einmal; im Wasser (Brücken) und in Häusern keine
  const kand = roh[cfg.id].filter((q) => q.art !== 'a').map((q) => { const steg = drin(stege, q.x, q.y); return { ...q, art: steg ? ('s' as const) : q.art === 's' ? ('r' as const) : q.art, echt: q.art === 'g', steg, d: zumWasser(q.x, q.y).d }; })
    .filter((q) => q.steg || (drin(fest, q.x, q.y) && !drin(haeuser, q.x, q.y)));
  // erst die Uferstraße, dann die zweite Reihe; je Streifen gleichmäßig verteilt, damit auch große Häfen überall Licht haben
  const zufall = (q: Licht) => { const v = Math.sin(q.x * 12.9 + q.y * 78.2) * 43758.5; return v - Math.floor(v); };
  const nah = kand.filter((q) => q.d < 60).sort((p, q) => +q.echt - +p.echt || +(p.d >= 25) - +(q.d >= 25) || zufall(p) - zufall(q)), weit = kand.filter((q) => q.d >= 60).sort((p, q) => +q.echt - +p.echt || zufall(p) - zufall(q));
  for (const q of nah) if (genommen.length < HOECHSTENS * 0.7 && platz(q, q.echt ? 9 : 18)) genommen.push(q);
  for (const q of weit) if (genommen.length < HOECHSTENS && platz(q, q.echt ? 14 : 24)) genommen.push(q);
  // Lokale bis 40 m vom Wasser: Punkt vor die Hauswand auf der Wasserseite schieben
  const lokale: number[] = []; let n = 0;
  for (const q of roh[cfg.id].filter((p) => p.art === 'a').map((p) => ({ p, w: zumWasser(p.x, p.y) })).filter((p) => p.w.d < 40 && drin([...fest, ...stege], p.p.x, p.p.y)).sort((p, r) => p.w.d - r.w.d)) {
    if (n >= 30) break;
    const w = Math.atan2(q.w.q[1] - q.p.y, q.w.q[0] - q.p.x); let s = 0; while (s < q.w.d - 1 && drin(haeuser, q.p.x + Math.cos(w) * s, q.p.y + Math.sin(w) * s)) s++;
    const x = Math.round(q.p.x + Math.cos(w) * (s + 1)), y = Math.round(q.p.y + Math.sin(w) * (s + 1)); let eng = false; for (let i = 0; i < lokale.length; i += 3) if (Math.hypot(lokale[i] - x, lokale[i + 1] - y) < 9) eng = true;
    if (eng || drin(haeuser, x, y) || !drin([...fest, ...stege], x, y)) continue; lokale.push(x, y, Math.round((w * 180) / Math.PI)); n++;
  }
  const e: Record<string, number[]> = {}; for (const q of genommen) (e[q.art === 's' ? 's' : q.farbe] ??= []).push(q.x, q.y); if (n) e.g = lokale;
  if (Object.keys(e).length) aus[D.id] = e;
  console.log(`${D.id}: ${genommen.length} von ${kand.length} Laternen (${genommen.filter((q) => q.d < 60).length} am Wasser), ${n} Lokale`);
}
writeFileSync(ZIEL, `{\n${Object.entries(aus).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
