// Zugänge für Stege, die im Plan kein Land erreichen: Fußgängerbrücken aus OpenStreetMap, sonst bei kleinen Lücken (bis 4 m, vom Vereinfachen der Umrisse) ein kurzes Stück
// bis ans Ufer; größere Lücken nur nach Luftbild oder Foto (scripts/data/stegzugaenge.json).
// bis ans Ufer. Schreibt src/hafen/bruecken.json; die Pläne selbst bleiben, wie sie sind. Was dann noch lose ist, liegt wirklich frei oder fehlt in der Karte.
//   npx tsx scripts/import-bruecken.ts --auszug=<Länderauszug.osm.pbf>   sammelt die Wege aus einem Auszug (.cache/bruecken-<name>.json), je Land einmal, auch nebeneinander
//   npx tsx scripts/import-bruecken.ts [<hafen> …]                       rechnet daraus die Zugänge
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { ladePlan, PLANS } from '../src/hafen/plans/index';
import { buildPlanHarbor } from '../src/hafen/planHarbor';
import { HARBOR_BOATS } from '../src/model/boats';
import { schneide } from './osm-auszug';

type P = [number, number];
interface Weg { id: number; pts: P[]; w: number }
const ZIEL = 'src/hafen/bruecken.json', NAH = 1.5, LUECKE = 4, LAND_VON: Record<string, string[]> = { croatia: ['HR'], denmark: ['DK'], netherlands: ['NL'] };
// Größere Lücken nur dort, wo ein Luftbild oder Foto den Zugang zeigt: Steg bei x,y bekommt bis `bis` m Brücke zum Ufer oder zum nächsten verbundenen Steg
const HAND: Record<string, { x: number; y: number; bis: number; grund: string }[]> = JSON.parse(readFileSync('scripts/data/stegzugaenge.json', 'utf8'));
const plan = async (p: (typeof PLANS)[number]) => { const m = (await p.laden()) as any; return m.default ?? m; };
const r1 = (v: number) => Math.round(v * 10) / 10;

const datei = process.argv.find((a) => a.startsWith('--auszug='))?.slice(9);
if (datei) {
  const name = basename(datei).replace('.osm.pbf', ''), laender = LAND_VON[name] ?? ['DE'], orte = PLANS.filter((p) => laender.includes(p.land ?? 'DK')), plaene = await Promise.all(orte.map(plan));
  const teile = schneide(datei, plaene.map((d) => {
    const kx = Math.cos((d.origin.lat * Math.PI) / 180) * 111320, b = `${d.origin.lat + d.bounds.y0 / 110540},${d.origin.lon + d.bounds.x0 / kx},${d.origin.lat + d.bounds.y1 / 110540},${d.origin.lon + d.bounds.x1 / kx}`;
    return `[out:json][timeout:60];(way["bridge"](${b});way["man_made"="bridge"](${b});way["man_made"="pier"](${b});way["floating"](${b}););out geom;`;
  }));
  const aus: Record<string, Weg[]> = {};
  teile.forEach((r, i) => {
    const d = plaene[i], kx = Math.cos((d.origin.lat * Math.PI) / 180) * 111320;
    // Straßen- und Eisenbahnbrücken sind keine Stegzugänge
    const w = (r.elements ?? r).filter((e: any) => e.type === 'way' && e.geometry && !e.tags.railway && !/^(motorway|trunk|primary|secondary|tertiary|residential|unclassified)/.test(e.tags.highway ?? ''))
      .map((e: any): Weg => ({ id: e.id, pts: e.geometry.map((q: any) => [r1((q.lon - d.origin.lon) * kx), r1((q.lat - d.origin.lat) * 110540)]), w: Math.min(4, parseFloat(e.tags.width) || 1.8) }));
    if (w.length) aus[orte[i].id] = w;
  });
  mkdirSync('.cache', { recursive: true }); writeFileSync(`.cache/bruecken-${name}.json`, JSON.stringify(aus)); console.log(name, Object.entries(aus).map(([k, v]) => `${k} ${v.length}`).join(', ')); process.exit(0);
}

const wege: Record<string, Weg[]> = {};
for (const f of readdirSync('.cache').filter((f) => f.startsWith('bruecken-'))) for (const [id, l] of Object.entries(JSON.parse(readFileSync(`.cache/${f}`, 'utf8')) as Record<string, Weg[]>)) (wege[id] ??= []).push(...l.filter((w) => !wege[id].some((q) => q.id === w.id)));
const innen = (p: P[], x: number, y: number) => p.reduce((c, [ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !c : c; }, false);
const naechster = (p: P[], x: number, y: number): { d: number; q: P } => {
  if (innen(p, x, y)) return { d: 0, q: [x, y] };
  let best = { d: Infinity, q: [x, y] as P };
  p.forEach(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length], l = (bx - ax) ** 2 + (by - ay) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l)), q: P = [ax + (bx - ax) * t, ay + (by - ay) * t], d = Math.hypot(x - q[0], y - q[1]); if (d < best.d) best = { d, q }; });
  return best;
};
/** alle Meter ein Punkt */
const dicht = (p: P[], zu: boolean): P[] => p.slice(0, zu ? undefined : -1).flatMap(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay))); return Array.from({ length: n }, (_, k): P => [ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]); }).concat(zu ? [] : [p[p.length - 1]]);
const kasten = (p: P[]) => [Math.min(...p.map((v) => v[0])), Math.min(...p.map((v) => v[1])), Math.max(...p.map((v) => v[0])), Math.max(...p.map((v) => v[1]))];
const beieinander = (a: number[], b: number[], r: number) => a[0] < b[2] + r && a[2] > b[0] - r && a[1] < b[3] + r && a[3] > b[1] - r;

const namen = process.argv.slice(2), alle: Record<string, number[][]> = existsSync(ZIEL) ? JSON.parse(readFileSync(ZIEL, 'utf8')) : {}, boot = HARBOR_BOATS.find((b) => b.id === 'hr352')!;
for (const cfg of PLANS.filter((p) => !namen.length || namen.includes(p.id))) {
  await ladePlan(cfg.id);
  const h = buildPlanHarbor(boot, { ...cfg, ohneBruecken: true }, 'normal');
  const fest = h.areas.filter((a) => a.kind !== 'steg').map((a) => a.pts), kf = fest.map(kasten);
  const stege = h.areas.filter((a) => a.kind === 'steg').map((a) => ({ pts: a.pts, rand: dicht(a.pts, true), k: kasten(a.pts) }));
  const zumLand = (l: P[], k: number[], r: number) => { let best = { d: Infinity, q: [0, 0] as P, von: [0, 0] as P }; fest.forEach((f, i) => { if (beieinander(k, kf[i], r)) for (const v of l) { const n = naechster(f, v[0], v[1]); if (n.d < best.d) best = { ...n, von: v }; } }); return best; };
  // zusammenhängende Steggruppen
  const gruppiere = (alle: typeof stege) => {
    const gruppe = alle.map((_, i) => i), wurzel = (i: number): number => (gruppe[i] === i ? i : (gruppe[i] = wurzel(gruppe[i])));
    alle.forEach((a, i) => alle.forEach((b, j) => { if (j > i && beieinander(a.k, b.k, NAH) && wurzel(i) !== wurzel(j) && (a.rand.some(([x, y]) => naechster(b.pts, x, y).d < NAH) || b.rand.some(([x, y]) => naechster(a.pts, x, y).d < NAH))) gruppe[wurzel(i)] = wurzel(j); }));
    return [...new Set(alle.map((_, i) => wurzel(i)))].map((w) => alle.filter((_, i) => wurzel(i) === w)).map((g) => { const rand = g.flatMap((s) => s.rand), k = kasten(rand); return { g, rand, k, land: zumLand(rand, k, 40) }; });
  };
  const gruppen = gruppiere(stege);
  const an = new Set(gruppen.filter((g) => g.land.d < NAH)), lose = gruppen.filter((g) => !an.has(g)); if (!lose.length) { delete alle[cfg.id]; continue; }
  const aus: number[][] = [], vorher = lose.length;
  // Wege der Karte, von Land aus Schritt für Schritt: Ein Weg zählt, wenn er an Land oder an einem verbundenen Steg beginnt und einen losen Steg erreicht, auch über weitere Wege
  const stegNah = (q: P) => stege.some((s) => beieinander(s.k, kasten([q]), 2.5) && naechster(s.pts, q[0], q[1]).d < 2.5);
  const uferNah = (q: P) => zumLand([q], kasten([q]), 4).d < 3;
  const kand = (wege[cfg.id] ?? []).map((w) => ({ w, l: dicht(w.pts, false), k: kasten(w.pts), von: null as any, ok: false })).filter((c) => c.l.length < 220)
    // von Ufer zu Ufer über mehr als 12 m Wasser: eine Brücke über die Fahrrinne (Gehweg einer Straßenbrücke), kein Zugang; sie läge hier auf Steghöhe und versperrte die Durchfahrt
    .filter((c) => !(!stegNah(c.l[0]) && !stegNah(c.l[c.l.length - 1]) && uferNah(c.l[0]) && uferNah(c.l[c.l.length - 1]) && c.l.filter(([x, y]) => !fest.some((f, i) => x > kf[i][0] && x < kf[i][2] && y > kf[i][1] && y < kf[i][3] && innen(f, x, y))).length > 12));
  const beruehrt = (l: P[], k: number[], g: (typeof gruppen)[number]) => beieinander(k, g.k, 2.5) && l.some(([x, y]) => g.g.some((s) => naechster(s.pts, x, y).d < 2.5));
  const genutzt = new Set<(typeof kand)[number]>();
  for (let neu = true; neu;) {
    neu = false;
    for (const c of kand) if (!c.ok) {
      const v = kand.find((o) => o.ok && beieinander(o.k, c.k, 2) && c.l.some(([x, y]) => o.l.some(([a, b]) => Math.hypot(a - x, b - y) < 2)));
      if (zumLand(c.l, c.k, 3).d < 2.5 || [...an].some((g) => beruehrt(c.l, c.k, g)) || v) { c.ok = true; c.von = zumLand(c.l, c.k, 3).d < 2.5 ? null : v ?? null; neu = true; }
    }
    for (const g of lose) if (!an.has(g)) { const c = kand.find((o) => o.ok && beruehrt(o.l, o.k, g)); if (c) { an.add(g); neu = true; for (let q = c; q; q = q.von) genutzt.add(q); } }
  }
  for (const c of genutzt) {
    // Enden, die kurz vor Ufer oder Steg aufhören, 2,5 m verlängern
    for (const [e, n] of [[0, 1], [c.l.length - 1, c.l.length - 2]]) { const [x, y] = c.l[e], [ax, ay] = c.l[n] ?? c.l[e], L = Math.hypot(x - ax, y - ay) || 1, q: P = [x + ((x - ax) / L) * 2.5, y + ((y - ay) / L) * 2.5]; if (e) c.l.push(q); else c.l.unshift(q); }
    // nur, was über Wasser liegt und nicht schon Steg ist; ein Meter Auflage an beiden Enden
    const frei = c.l.map(([x, y]) => !fest.some((f, i) => x > kf[i][0] && x < kf[i][2] && y > kf[i][1] && y < kf[i][3] && innen(f, x, y)) && !stege.some((s) => x > s.k[0] - 1 && x < s.k[2] + 1 && y > s.k[1] - 1 && y < s.k[3] + 1 && naechster(s.pts, x, y).d < 1));
    for (let i = 0; i < c.l.length; i++) if (frei[i]) { let j = i; while (j + 1 < c.l.length && frei[j + 1]) j++;
      // ein einzelner Punkt zwischen zwei Stegen: Die liegen schon aneinander
      if (j === i && i > 0 && j + 1 < c.l.length) continue;
      const a = Math.max(0, i - 1), b = Math.min(c.l.length - 1, j + 1);
      // an Knicken teilen
      let s = a; for (let q = a + 1; q <= b; q++) { const [x0, y0] = c.l[s], [x1, y1] = c.l[q], L = Math.hypot(x1 - x0, y1 - y0) || 1; const krumm = c.l.slice(s, q).some(([x, y]) => Math.abs((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)) / L > 0.3); if (krumm || q === b) { const e = krumm ? q - 1 : q; aus.push([...c.l[s], ...c.l[e], c.w.w].map(r1)); s = e; if (krumm) q = e; } }
      i = j; }
  }
  // Was jetzt noch bis 4 m vor dem Ufer oder einem verbundenen Steg endet, bekommt ein kurzes Stück; Schritt für Schritt nach außen
  let kurz = 0, bleibt = 0;
  const als = ([ax, ay, bx, by, w]: number[]) => { const L = Math.hypot(bx - ax, by - ay) || 1, nx = (-(by - ay) / L) * (w / 2), ny = ((bx - ax) / L) * (w / 2), pts: P[] = [[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]]; return { pts, rand: dicht(pts, true), k: kasten(pts) }; };
  const weit = aus.filter((q) => Math.hypot(q[2] - q[0], q[3] - q[1]) > 0.4); aus.length = 0; aus.push(...weit);
  for (let runde = 0; runde < 12; runde++) {
    const jetzt = gruppiere([...stege, ...aus.map(als)]), da = jetzt.filter((g) => g.land.d < NAH), offen = jetzt.filter((g) => g.land.d >= NAH), vor = aus.length; bleibt = offen.length;
    for (const g of offen) {
      const bis = Math.max(LUECKE, ...(HAND[cfg.id] ?? []).filter((z) => beieinander(g.k, [z.x, z.y, z.x, z.y], 15)).map((z) => z.bis));
      let best = { d: g.land.d, q: g.land.q, von: g.land.von };
      for (const z of da) if (beieinander(z.k, g.k, bis)) for (const s of z.g) if (beieinander(s.k, g.k, bis)) for (const v of g.rand) { const n = naechster(s.pts, v[0], v[1]); if (n.d < best.d) best = { ...n, von: v }; }
      if (best.d > bis) continue;
      const { von, q, d } = best, ux = (q[0] - von[0]) / d, uy = (q[1] - von[1]) / d; aus.push([von[0] - ux, von[1] - uy, q[0] + ux, q[1] + uy, 1.8].map(r1)); kurz++;
    }
    if (aus.length === vor) break;
  }
  if (aus.length) alle[cfg.id] = aus; else delete alle[cfg.id];
  console.log(`${cfg.id}: ${vorher} lose, ${genutzt.size} Brücken aus der Karte, ${kurz} Lücken geschlossen, ${bleibt} bleiben`);
}
writeFileSync(ZIEL, `{\n${Object.entries(alle).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
