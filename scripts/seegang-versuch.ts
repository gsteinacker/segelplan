// Versuch zum Schwell (ADR 0027): Boot längsseits, ein Schiff fährt vorbei.
// Vergleicht Leinenlasten und Bootsbewegung je nach Länge und Lose der Leinen. Aufruf: npx tsx scripts/seegang-versuch.ts
import { cloneBoat, bootsSchalter, findBoat, HARBOR_BOATS } from '../src/model/boats';
import { buildManeuverParams, initialState, KN, LINE_BREAK, step, type LineAttach, type Obstacle } from '../src/physics/maneuver';
import { gespiegelt, keilWelle, schiffsWellen, ueberlagert } from '../src/physics/seegang';

// auch Boote hinter Schaltern prüfen
bootsSchalter(() => true);

/** Poller je Leine: so weit voraus/achteraus (m) von der Klampe, 1 m hinter der Kaikante */
export interface Fall { name: string; leinen: { klampe: 'bug' | 'heck'; voraus: number }[]; lose: number }
const VA = (n: number) => [{ klampe: 'bug' as const, voraus: n }, { klampe: 'heck' as const, voraus: -n }];
const SPRING = (n: number) => [{ klampe: 'bug' as const, voraus: -n }, { klampe: 'heck' as const, voraus: n }];
export const FAELLE: Fall[] = [
  { name: 'kurz (0,5 m voraus), dicht', leinen: VA(0.5), lose: 0 },
  { name: 'kurz (0,5 m voraus), 0,2 m Lose', leinen: VA(0.5), lose: 0.2 },
  { name: 'mittel (3 m), dicht', leinen: VA(3), lose: 0 },
  { name: 'lang (6 m), dicht', leinen: VA(6), lose: 0 },
  { name: 'lang + Springs, dicht', leinen: [...VA(6), ...SPRING(6)], lose: 0 },
  { name: 'lang + Springs, 0,1 m Lose', leinen: [...VA(6), ...SPRING(6)], lose: 0.1 },
  { name: 'lang + Springs, 0,3 m Lose', leinen: [...VA(6), ...SPRING(6)], lose: 0.3 },
  { name: 'lang + Springs, 1 m Lose', leinen: [...VA(6), ...SPRING(6)], lose: 1 },
];

export function versuch(bootId: string, f: Fall, o: { kn: number; hoehe: number; abstand: number; wand: boolean; dt?: number }) {
  const boot = cloneBoat(findBoat(bootId, HARBOR_BOATS)!), p = buildManeuverParams(boot);
  const dt = o.dt ?? 1 / 120, kaiY = Math.max(...p.outline.map(([, y]) => y)) + 0.02;
  const kai: Obstacle[] = [{ pts: [[-60, kaiY + 8], [60, kaiY + 8], [60, kaiY], [-60, kaiY]], closed: true, kind: 'kai' }];
  const L = p.loa, s = initialState(0, 0, 0);
  const lines: LineAttach[] = f.leinen.map((l) => {
    const bx = (l.klampe === 'bug' ? 0.42 : -0.45) * L, by = (l.klampe === 'bug' ? 0.2 : 0.35) * p.beam;
    const ax = bx + l.voraus, ay = kaiY + 1;
    return { bx, by, ax, ay, length: Math.hypot(ax - bx, ay - by) + f.lose, tension: 0 };
  });
  const v = o.kn * KN, schiff = { x: -150, y: -o.abstand, kurs: 0, fahrt: v, hoehe: o.hoehe };
  // Kaimauer wirft die Wellen zurück: gespiegeltes Schiff auf der anderen Seite
  const spiegel = gespiegelt(schiff, kaiY);
  let last = 0, stoss = 0, minX = 0, maxX = 0, minY = 0, gier = 0, ende = 0;
  const lasten = f.leinen.map(() => 0);
  for (let t = 0; t < 110; t += dt) {
    const felder = [schiffsWellen(schiff, t)]; if (o.wand) felder.push(schiffsWellen(spiegel, t));
    const contacts: { speed: number }[] = [];
    step(p, s, { throttle: 0, rudder: 0 }, { windSpeed: 0, windFrom: 0, current: [0, 0], wellen: ueberlagert(felder) }, kai, dt, contacts as never, lines);
    lines.forEach((l, i) => { lasten[i] = Math.max(lasten[i], l.tension); last = Math.max(last, l.tension); });
    for (const c of contacts) stoss = Math.max(stoss, c.speed);
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minY = Math.min(minY, s.y); gier = Math.max(gier, Math.abs(s.psi));
    if (t > 105) ende = Math.max(ende, Math.hypot(s.u, s.v));
  }
  return { last, stoss, weg: maxX - minX, ab: -minY, gier: (gier * 180) / Math.PI, ende };
}

if (process.argv[1]?.endsWith('seegang-versuch.ts')) {
  // Wann die Welle das Boot trifft, ist Zufall: darum je Fall viele Vorbeifahrten in 15 bis 32 m Abstand, Mittel und Höchstwert
  const ABSTAENDE = Array.from({ length: 18 }, (_, i) => 15 + i);
  for (const kn of [6, 8, 10, 12]) { const w = keilWelle(kn * KN); console.log(`Schiff ${kn} kn: Randwellen ${w.laenge.toFixed(1)} m lang, ${w.periode.toFixed(1)} s`); }
  for (const boot of ['hr352', 'contessa32']) for (const wand of [false, true]) for (const [kn, hoehe] of [[8, 0.3], [10, 0.4], [12, 0.6]]) {
    console.log(`\n${boot}, Schiff ${kn} kn, Welle ${hoehe} m${wand ? ', Mauer wirft zurück' : ', offener Steg'} (Bruchlast ${LINE_BREAK / 1000} kN)`);
    for (const f of FAELLE) {
      const r = ABSTAENDE.map((abstand) => versuch(boot, f, { kn, hoehe, abstand, wand }));
      const m = (k: keyof typeof r[0]) => r.reduce((a, q) => a + q[k], 0) / r.length, x = (k: keyof typeof r[0]) => Math.max(...r.map((q) => q[k]));
      console.log(`  ${f.name.padEnd(32)} Last ${(m('last') / 1000).toFixed(1).padStart(5)} / ${(x('last') / 1000).toFixed(1).padStart(5)} kN  Stoß ${x('stoss').toFixed(2)} m/s  längs ${x('weg').toFixed(1)} m  ab ${x('ab').toFixed(1)} m  Gier ${x('gier').toFixed(0)}°  am Ende ${x('ende').toFixed(3)} m/s`);
    }
  }
  console.log('\nFeinere Zeitschritte (HR 352, 10 kn, 0,4 m, Mauer, 20 m):');
  for (const f of [FAELLE[0], FAELLE[4]]) console.log(`  ${f.name}: ${[1 / 120, 1 / 480].map((dt) => (versuch('hr352', f, { kn: 10, hoehe: 0.4, abstand: 20, wand: true, dt }).last / 1000).toFixed(2)).join(' → ')} kN`);
}
