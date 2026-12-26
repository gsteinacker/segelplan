// Welche Häuser eines Hafens bekämen im Bild ein flaches Dach? (docs/haefen-ausbauen.md)
// Aufruf: npx tsx scripts/hafen-daecher.ts <hafen> …
// Gerechnet wird mit der dänischen Dachneigung. Gemessene Häuser (NL) und die Adria haben eigene Regeln, siehe src/view/haeuser.ts.

import { ladePlan, PLANS } from '../src/hafen/plans';
import { satteldach } from '../src/view/mauerwerk';
import { walmdach } from '../src/view/walmdach';

type P = [number, number];
const innen = (p: P[], x: number, y: number) => p.reduce((c, [ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !c : c; }, false);
/** Wie WALM.dk in src/view/haeuser.ts */
const NEIGUNG = 0.85, GRUND = 2500, FIRST = 5.5, ECKEN = 200;

if (process.argv.length < 3) { console.error('Aufruf: npx tsx scripts/hafen-daecher.ts <hafen> …'); process.exit(1); }
for (const id of process.argv.slice(2)) {
  const cfg = PLANS.find((q) => q.id === id);
  if (!cfg) { console.error(`Hafen „${id}“ gibt es nicht.`); process.exitCode = 1; continue; }
  await ladePlan(id);
  const d = cfg.data as any, zahl = { sattel: 0, walm: 0, breit: 0, karte: 0, ohne: 0 }, auffaellig: string[] = [];
  for (const b of [...d.buildings, ...(d.stadt ?? [])] as { pts: P[] }[]) {
    const f = b.pts.reduce((s, a, i) => { const c = b.pts[(i + 1) % b.pts.length]; return s + a[0] * c[1] - c[0] * a[1]; }, 0) / 2, p = f > 0 ? b.pts : [...b.pts].reverse();
    const wo = `${Math.round(p[0][0])},${Math.round(p[0][1])} (${Math.round(Math.abs(f))} m²)`;
    if (d.umgebung?.flach?.some(([x, y]: P) => innen(p, x, y))) { zahl.karte++; continue; }
    if (satteldach(p, 7.8)) { zahl.sattel++; continue; }
    const w = Math.abs(f) > GRUND ? null : walmdach(p, NEIGUNG, 0.3, ECKEN);
    if (!w) { zahl.ohne++; auffaellig.push(`ohne Dachform ${wo}`); } else if (Math.max(...w.flat().map((v) => v[2])) > FIRST) { zahl.breit++; auffaellig.push(`breit ${wo}`); } else zahl.walm++;
  }
  console.log(`${id}: ${zahl.sattel} Satteldächer, ${zahl.walm} gewinkelt, ${zahl.breit} breit, ${zahl.karte} laut Karte flach, ${zahl.ohne} ohne Dachform. Walmdächer ${cfg.walmdach ? 'an' : `AUS – alles außer den Satteldächern bleibt flach (walmdach in plans/index.ts)`}`);
  if (auffaellig.length) console.log(`  ${auffaellig.slice(0, 20).join(', ')}${auffaellig.length > 20 ? ` und ${auffaellig.length - 20} weitere` : ''}`);
}
