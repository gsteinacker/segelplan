// Windräder am Horizont aus OpenStreetMap: alle bis 5 km um den Hafen, höchstens 24 je Hafen (die nächsten). Schreibt src/hafen/windraeder.json.
// Häfen mit eigener Angabe im Plan (windraeder) behalten sie. Aufruf: npx tsx scripts/import-windraeder.ts --auszug=<Länderauszug.osm.pbf>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { PLANS } from '../src/hafen/plans/index';
import { schneide } from './osm-auszug';

const ZIEL = 'src/hafen/windraeder.json', WEIT = 5000, MAX = 24;
const datei = process.argv.find((a) => a.startsWith('--auszug='))?.slice(9); if (!datei) throw new Error('--auszug=<datei> fehlt');
const alle: Record<string, number[][]> = existsSync(ZIEL) ? JSON.parse(readFileSync(ZIEL, 'utf8')) : {};
// manche Häfen teilen sich einen Plan (Faaborg, Svendborg …): welche Datei ein Hafen lädt, steht in plans/index.ts
const index = readFileSync('src/hafen/plans/index.ts', 'utf8');
const orte = PLANS.filter((p) => !p.windraeder).map((p) => {
  const ab = index.indexOf(`id: '${p.id}'`), json = /import\('\.\/([\w-]+)\.json'\)/.exec(index.slice(ab))![1], o = JSON.parse(readFileSync(`src/hafen/plans/${json}.json`, 'utf8')).origin;
  return { id: p.id, dk: p.land !== 'DE', lat: o.lat as number, lon: o.lon as number, k: 111320 * Math.cos((o.lat * Math.PI) / 180) };
});
const grad = WEIT / 110540, abfrage = orte.map((o) => { const b = `${o.lat - grad},${o.lon - WEIT / o.k},${o.lat + grad},${o.lon + WEIT / o.k}`; return `[out:json][timeout:60];(node["generator:source"="wind"](${b}););out geom;`; });
const zahl = (s: string | undefined, sonst: number) => { const v = parseFloat(s ?? ''); return v > 0 ? Math.round(v) : sonst; };
schneide(datei, abfrage).forEach((r, i) => {
  const o = orte[i];
  // Ohne Angabe geschätzt: in Dänemark 45 m Nabe und 44 m Rotor wie die Räder mit Angabe rund um Kerteminde und Middelfart, in Deutschland 75 und 80 m.
  // Hausanlagen unter 20 m Nabe zählen nicht, und näher als 800 m nur Räder mit Angabe: So nah fiele eine falsche Größe auf
  const w = (r.elements ?? r).filter((e: any) => !e.tags['generator:type']?.includes('vertical')).map((e: any) => { const bekannt = !!(e.tags['height:hub'] || e.tags.height), rotor = zahl(e.tags['rotor:diameter'], o.dk ? 44 : 80), h = parseFloat(e.tags.height); return [Math.round((e.lon - o.lon) * o.k), Math.round((e.lat - o.lat) * 110540), zahl(e.tags['height:hub'], h > rotor ? Math.round(h - rotor / 2) : o.dk ? 45 : 75), rotor, bekannt ? 1 : 0]; })
    .filter(([x, y, nabe, , bekannt]: number[]) => nabe >= 20 && Math.hypot(x, y) < WEIT && (bekannt || Math.hypot(x, y) > 800)).sort((a: number[], b: number[]) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1])).slice(0, MAX).map((q: number[]) => q.slice(0, 4));
  if (w.length) { alle[o.id] = w; console.log(`${o.id}: ${w.length}, nächstes ${Math.round(Math.hypot(w[0][0], w[0][1]))} m`); }
});
writeFileSync(ZIEL, JSON.stringify(alle));
