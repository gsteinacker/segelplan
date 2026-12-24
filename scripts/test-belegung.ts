// Selbsttest der Hafenbelegung (Teil von `npm test`): In jedem echten Hafen bleibt der Weg vom Start zu jedem Liegeplatz frei, auch wenn er
// voll oder knallvoll ist, die zusätzlichen Boote liegen im Wasser und nicht ineinander, und es gibt immer eine Aufgabe.
import { spawn } from 'node:child_process';
import { buildManeuverParams } from '../src/physics/maneuver';
import { findBoat, HARBOR_BOATS } from '../src/model/boats';
import { punktIn } from '../src/model/umriss';
import { buildPlanHarbor, schwojen } from '../src/hafen/planHarbor';
import { linesDone, Mooring } from '../src/hafen/crew';
import { ladePlan, PLANS } from '../src/hafen/plans';
import { wegsuche } from './wegsuche';

let fails = 0;
const report = (was: string, ok: boolean, text: string) => { if (!ok) fails++; console.log(`${was}: ${text} ${ok ? 'OK' : 'ABWEICHUNG'}`); };
type P = [number, number];
const box = (p: P[]) => [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))];

// Ohne Angabe beide Boote, jedes in einem eigenen Prozess nebeneinander (zusammen sonst gut zwei Minuten)
const wahl = process.argv.slice(2);
if (!wahl.length) {
  const ende = await Promise.all(['hr352', 'contessa32'].map((b) => new Promise<number | null>((f) => spawn(process.execPath, ['--import', 'tsx', process.argv[1], b], { stdio: 'inherit' }).on('exit', f))));
  process.exit(ende.every((c) => c === 0) ? 0 : 1);
}

await Promise.all(PLANS.map((p) => ladePlan(p.id)));
for (const id of wahl) {
  const o = findBoat(id, HARBOR_BOATS)!, mp = buildManeuverParams(o), fehler: string[] = []; let meist = 0;
  for (const p of PLANS) {
    const zahl: number[] = []; let boxen = false;
    for (const s of ['normal', 'voll', 'knallvoll'] as const) {
      const h = buildPlanHarbor(o, p, s), w = wegsuche(h, o.hull.draft + 0.1, 2.2, p.engstelle ? 1 : 2), wo = `${p.id} ${s}`, da = h.available.filter((t) => t !== 'frei');
      zahl.push(h.neighbors.length);
      if (!da.length) fehler.push(`${wo}: keine Aufgabe`);
      if (s === 'knallvoll' && da.some((t) => ['box', 'laengsseits', 'ablegen'].includes(t))) fehler.push(`${wo}: freier Platz`);
      if (s === 'normal') boxen = da.includes('box');
      if (s === 'voll' && boxen && !da.includes('box')) fehler.push(`${wo}: keine freie Box`);
      for (const t of da) { const a = h.tasks[t]; if (t !== 'ablegen' && a.zone && !w.weg(a.start, a.zone)) fehler.push(`${wo}: kein Weg zu ${t}`); }
      // an den Ausweichplätzen bekommt die Crew die verlangten Leinen fest (Boot liegt still auf dem Platz)
      if (s === 'knallvoll') for (const t of da) if (['quer', 'paeckchen', 'traube'].includes(t)) {
        // Bug in beide Richtungen, Leinen je Seite (die Springs suchen sich ihre Seite selbst)
        const a = h.tasks[t], z = a.zone!, geht = [0, Math.PI].map((d) => [0, 1].some((seite) => {
          const sim = { ...a.start, x: z.x, y: z.y, psi: z.psi + d, u: 0, v: 0, r: 0 }, m = new Mooring(mp, h, 2);
          m.reset(a, sim, 2);
          const wahl = a.needLines!.map((g) => g.find((l) => l.endsWith('spring')) ?? g[seite]);
          for (let i = 0; i < 400 && !linesDone(m, a).ok; i++) { if (i % 20 === 0) for (const l of wahl) if (!m.isFast(l)) m.command(l, 'fest'); m.update(0.1); }
          return linesDone(m, a).ok && a.done(sim);
        }));
        if (geht.includes(false)) fehler.push(`${wo}: Leinen bei ${t} nicht fest (${geht})`);
      }
      if (s === 'normal') continue;
      // Rümpfe schneiden sich nicht, auch nicht mit Land, Molen und Stegen
      const r = h.obstacles.filter((q) => q.kind === 'boot').map((q) => ({ pts: q.pts as P[], b: box(q.pts as P[]) })), fest = h.areas.map((a) => ({ pts: a.pts as P[], b: box(a.pts as P[]) }));
      const drin = (a: { pts: P[]; b: number[] }, b: { pts: P[]; b: number[] }) => a.b[0] < b.b[2] && a.b[2] > b.b[0] && a.b[1] < b.b[3] && a.b[3] > b.b[1] && (a.pts.some(([x, y]) => punktIn(b.pts, x, y)) || b.pts.some(([x, y]) => punktIn(a.pts, x, y)));
      let ineinander = 0, anLand = 0;
      r.forEach((a, i) => { for (let j = i + 1; j < r.length; j++) if (drin(a, r[j])) ineinander++; if (fest.some((f) => a.b[0] < f.b[2] && a.b[2] > f.b[0] && a.b[1] < f.b[3] && a.b[3] > f.b[1] && a.pts.some(([x, y]) => punktIn(f.pts, x, y)))) anLand++; });
      if (ineinander || anLand) fehler.push(`${wo}: ${ineinander} Boote ineinander, ${anLand} an Land`);
      // Ankerlieger: auch nach dem Schwojen berührt keiner einen anderen, und jedes Hindernis sitzt noch an seinem Boot
      if (p.anker) for (const wind of [0, 90, 180]) {
        schwojen(h, wind);
        const q = h.obstacles.filter((x) => x.kind === 'boot').map((x) => ({ pts: x.pts as P[], b: box(x.pts as P[]) }));
        if (q.some((a, i) => q.slice(i + 1).some((b) => drin(a, b)))) fehler.push(`${wo}: Lieger berühren sich bei Wind aus ${wind}°`);
        if (h.neighbors.some((n) => !q.some((a) => punktIn(a.pts, n.x, n.y)))) fehler.push(`${wo}: Boot ohne Hindernis bei Wind aus ${wind}°`);
      }
      meist = Math.max(meist, h.neighbors.length);
    }
    if (!(zahl[0] < zahl[1] && zahl[1] < zahl[2])) fehler.push(`${p.id}: ${zahl.join(' / ')} Boote`);
  }
  report(`Belegung mit ${o.name}`, !fehler.length, fehler.length ? fehler.join('; ') : `${PLANS.length} Häfen voll und knallvoll befahrbar, höchstens ${meist} Boote`);
}
if (fails) { console.log(`${fails} Abweichung(en)`); process.exit(1); }
