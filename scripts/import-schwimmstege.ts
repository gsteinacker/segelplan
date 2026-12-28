// Welche Stege schwimmen, wo es keine Tide gibt: `floating=yes` an Stegen in OpenStreetMap. Schreibt src/hafen/schwimmstege.json: je Hafen ein Punkt [x, y] in jedem Steg des Plans,
// über dem mehr schwimmende als feste Wege liegen. Häfen mit `schwimmstege` oder `tide` im Plan brauchen das nicht. Schweigt die Karte, bleibt der Steg auf Pfählen.
// Aufruf je Auszug: npx tsx scripts/import-schwimmstege.ts --auszug=<Länderauszug.osm.pbf>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { HARBOR_BOATS } from '../src/model/boats';
import { pointIn } from '../src/hafen/kai';
import { buildPlanHarbor } from '../src/hafen/planHarbor';
import { ladeAllePlaene, PLANS } from '../src/hafen/plans/index';
import { schneide } from './osm-auszug';

type P = [number, number];
const ZIEL = 'src/hafen/schwimmstege.json';
const datei = process.argv.find((a) => a.startsWith('--auszug='))?.slice(9); if (!datei) throw new Error('--auszug=<datei> fehlt');
const alle: Record<string, P[]> = existsSync(ZIEL) ? JSON.parse(readFileSync(ZIEL, 'utf8')) : {};
await ladeAllePlaene();
const orte = await Promise.all(PLANS.filter((p) => !p.schwimmstege && !p.tide).map(async (p) => { const m = (await p.laden()) as any; return { p, d: m.default ?? m }; }));
const teile = schneide(datei, orte.map(({ d }) => { const kx = 111320 * Math.cos((d.origin.lat * Math.PI) / 180); return `[out:json][timeout:60];(way["man_made"="pier"](${d.origin.lat + d.bounds.y0 / 110540},${d.origin.lon + d.bounds.x0 / kx},${d.origin.lat + d.bounds.y1 / 110540},${d.origin.lon + d.bounds.x1 / kx}););out geom;`; }));
teile.forEach((r, i) => {
  const { p, d } = orte[i], kx = 111320 * Math.cos((d.origin.lat * Math.PI) / 180), wege = (r.elements ?? r) as any[]; if (!wege.some((w) => w.tags.floating === 'yes')) return;
  // alle 2 m ein Punkt entlang der Wege; Flächen zählen mit ihrem Umriss
  const punkte = wege.flatMap((w) => { const g: P[] = w.geometry.map((q: any) => [(q.lon - d.origin.lon) * kx, (q.lat - d.origin.lat) * 110540]), aus: { q: P; auf: boolean }[] = []; g.slice(1).forEach((b, k) => { const a = g[k], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)); for (let j = 0; j < n; j++) aus.push({ q: [a[0] + ((b[0] - a[0]) * (j + 0.5)) / n, a[1] + ((b[1] - a[1]) * (j + 0.5)) / n], auf: w.tags.floating === 'yes' }); }); return aus; });
  const stege = buildPlanHarbor(HARBOR_BOATS[0], p).areas.filter((a) => a.kind === 'steg');
  const aus = stege.flatMap((a) => { const drin = punkte.filter(({ q }) => pointIn(a.pts, q[0], q[1])), auf = drin.filter((q) => q.auf); return auf.length > drin.length / 2 ? [auf[auf.length >> 1].q.map((v) => Math.round(v * 10) / 10) as P] : []; });
  if (aus.length) alle[p.id] = aus; console.log(`${p.id}: ${aus.length} von ${stege.length} Stegen schwimmen`);
});
writeFileSync(ZIEL, `{\n${Object.entries(alle).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
