// Seehafen am Horizont (Bremerhaven): Containerbrücken, Terminalflächen, Kajenkante und große Hallen aus OpenStreetMap, außerhalb des Hafenausschnitts bis 7 km.
// Schreibt src/hafen/seehafen.json; gezeichnet in src/view/seehafen.ts. Aufruf: npx tsx scripts/import-seehafen.ts --auszug=<Länderauszug.osm.pbf>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pointIn } from '../src/hafen/kai';
import { schneide } from './osm-auszug';

type P = [number, number];
const ZIEL = 'src/hafen/seehafen.json';
/** Kajenkante: die Punkte der Uferlinie, zwischen denen Schiffe und Brücken stehen (von, bis, in m um den Ursprung) */
const ORTE = [{ id: 'bremerhaven', box: '53.550,8.480,53.625,8.580', kaje: [[-1831, 2420], [-4384, 6536]] as [P, P], ab: 1050 }];
const datei = process.argv.find((a) => a.startsWith('--auszug='))?.slice(9); if (!datei) throw new Error('--auszug=<datei> fehlt');
const alle = existsSync(ZIEL) ? JSON.parse(readFileSync(ZIEL, 'utf8')) : {};
for (const o of ORTE) {
  const { origin } = JSON.parse(readFileSync(`src/hafen/plans/${o.id}.json`, 'utf8')), kx = Math.cos((origin.lat * Math.PI) / 180) * 111320;
  const r = schneide(datei, ['node["man_made"="crane"]["crane:type"="gantry_crane"]', 'way["industrial"="port"]["landuse"="industrial"]', 'way["natural"="coastline"]', 'way["building"]'].map((t) => `[out:json][timeout:60];(${t}(${o.box}););out geom;`));
  const punkte = (w: any): P[] => (w.geometry ?? [w]).map((p: any) => [Math.round((p.lon - origin.lon) * kx), Math.round((p.lat - origin.lat) * 110540)]);
  const [kraene, flaechen, ufer, haeuser] = r.map((x: any) => (x.elements ?? x) as any[]);
  const nah = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 15;
  let kaje: P[] = [];
  for (const w of ufer) { const g = punkte(w), i = g.findIndex((p) => nah(p, o.kaje[0])), j = g.findIndex((p) => nah(p, o.kaje[1])); if (i >= 0 && j >= 0) kaje = i < j ? g.slice(i, j + 1) : g.slice(j, i + 1).reverse(); }
  if (kaje.length < 2) throw new Error(`${o.id}: Kajenkante nicht gefunden`);
  const terminal = punkte(flaechen.find((w) => w.tags.cargo === 'container'));
  const hallen = haeuser.map((w) => ({ g: punkte(w).slice(0, -1), t: w.tags })).filter(({ g, t }) => {
    let a = 0; g.forEach(([x, y], i) => { const [u, v] = g[(i + 1) % g.length]; a += x * v - u * y; });
    return Math.abs(a / 2) > 5000 && g[0][1] > o.ab && t.building !== 'dock' && t.building !== 'school';
  });
  alle[o.id] = {
    origin, kaje, terminal, flaechen: flaechen.filter((w) => w.tags.cargo !== 'container').map(punkte),
    // Höhe mit hochgeklapptem Ausleger, wo die Karte sie nennt
    kraene: kraene.map((k) => [...punkte(k)[0], parseFloat(k.tags.height) || 0]).filter((k) => pointIn(terminal, k[0], k[1])),
    // Höhe nach Geschossen, sonst 14 m geschätzt
    hallen: hallen.map(({ g, t }) => ({ h: parseFloat(t.height) || (parseFloat(t['building:levels']) || 0) * 4 || 14, pts: g })),
  };
  console.log(`${o.id}: ${alle[o.id].kraene.length} Containerbrücken, ${hallen.length} Hallen, Kaje mit ${kaje.length} Punkten`);
}
writeFileSync(ZIEL, JSON.stringify(alle));
