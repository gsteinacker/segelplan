// Dachform großer Häuser in Deutschland (ab 300 m²) aus OpenStreetMap: Ohne Angabe hielte das Bild jedes hohe Haus ab 400 m² für einen Neubau mit Flachdach, auch Kirchen und
// große Altstadthäuser. Schreibt src/hafen/dachform.json: je Hafen [x, y, Form], x und y ist der gerundete Mittelwert der Ecken im Plan.
// Form: 0 flach, 1 geneigt, 2 Kirche. Es gilt in dieser Reihenfolge: roof:shape, Kirche, dichte Altstadt (Faustregel: ab 14 Häuser im Umkreis von 60 m) geneigt, moderne
// Nutzung (Handel, Schule, Büro …) flach; sonst kein Eintrag, dann entscheidet neubau() in src/view/haeuser.ts.
// Aufruf je Auszug: npx tsx scripts/import-dachform.ts --auszug=<Länderauszug.osm.pbf>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { PLANS } from '../src/hafen/plans/index';
import { schneide } from './osm-auszug';

type P = [number, number];
const ZIEL = 'src/hafen/dachform.json', AB = 300;
const datei = process.argv.find((a) => a.startsWith('--auszug='))?.slice(9); if (!datei) throw new Error('--auszug=<datei> fehlt');
const alle: Record<string, [number, number, number][]> = existsSync(ZIEL) ? JSON.parse(readFileSync(ZIEL, 'utf8')) : {};
const FLACH = /^(retail|supermarket|commercial|office|school|university|college|kindergarten|parking|garages?|carport|industrial|warehouse|hangar|hospital|sports_hall|sports_centre|service|public|roof|transportation)$/;
const KIRCHE = /^(church|cathedral|chapel|monastery)$/, FLACH_FORM = /^(flat|skillion)$/;
const flaeche = (p: P[]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const mitte = (p: P[]): P => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
const innen = (p: P[], x: number, y: number) => p.reduce((c, [ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !c : c; }, false);

const orte = PLANS.filter((p) => p.land === 'DE'), plaene = await Promise.all(orte.map(async (p) => { const m = (await p.laden()) as any; return m.default ?? m; }));
const teile = schneide(datei, plaene.map((d) => {
  const kx = 111320 * Math.cos((d.origin.lat * Math.PI) / 180);
  return `[out:json][timeout:60];(way["building"](${d.origin.lat + d.bounds.y0 / 110540},${d.origin.lon + d.bounds.x0 / kx},${d.origin.lat + d.bounds.y1 / 110540},${d.origin.lon + d.bounds.x1 / kx}););out geom;`;
}));
teile.forEach((r, i) => {
  const d = plaene[i], kx = 111320 * Math.cos((d.origin.lat * Math.PI) / 180);
  const wege = (r.elements ?? r).filter((w: any) => w.geometry?.length > 3).map((w: any) => ({ t: w.tags, pts: w.geometry.slice(0, -1).map((q: any): P => [(q.lon - d.origin.lon) * kx, (q.lat - d.origin.lat) * 110540]) })).map((w: any) => ({ ...w, m: mitte(w.pts), f: flaeche(w.pts) }));
  if (!wege.length) return;
  const aus: [number, number, number][] = [], orteM: P[] = wege.map((w: any) => w.m);
  for (const b of [...d.buildings, ...(d.stadt ?? [])] as { pts: P[] }[]) {
    const f = flaeche(b.pts); if (f < AB) continue;
    const m = mitte(b.pts), w = wege.filter((q: any) => Math.abs(q.f - f) < 0.08 * f && Math.hypot(q.m[0] - m[0], q.m[1] - m[1]) < 12).sort((a: any, c: any) => Math.abs(a.f - f) - Math.abs(c.f - f))[0]; if (!w) continue;
    const { building: art, 'roof:shape': dach } = w.t, dicht = orteM.filter((q) => Math.hypot(q[0] - m[0], q[1] - m[1]) < 60 && !innen(w.pts, q[0], q[1])).length >= 14;
    const form = KIRCHE.test(art) || w.t.amenity === 'place_of_worship' ? 2 : dach ? (FLACH_FORM.test(dach) ? 0 : 1) : dicht ? 1 : FLACH.test(art) ? 0 : null;
    if (form !== null) aus.push([Math.round(m[0]), Math.round(m[1]), form]);
  }
  if (aus.length) { alle[orte[i].id] = aus; console.log(orte[i].id, [0, 1, 2].map((k) => `${['flach', 'geneigt', 'Kirche'][k]} ${aus.filter((q) => q[2] === k).length}`).join(', ')); }
});
writeFileSync(ZIEL, `{\n${Object.entries(alle).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
