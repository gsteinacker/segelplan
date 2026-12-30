// Lektionen des Hafenkinos in Node durchfahren: der Autopilot der Vorführung steuert, Physik, Crew und
// Schritte wie im Browser (ohne Böen, fester Zufall). Für den Selbsttest und zum Abstimmen der Vorführungen.
import { cloneBoat, findBoat, HARBOR_BOATS } from '../src/model/boats';
import { buildManeuverParams, initialState, KN, step, type Contact, type Environment } from '../src/physics/maneuver';
import { shelterFactor } from '../src/physics/shelter';
import { buildHarbor, UEBUNG_MOLE } from '../src/hafen/harbor';
import { istSchleuse, Schleuse, SCHLEUSEN, uebungsschleuse } from '../src/hafen/schleuse';
import { Mooring } from '../src/hafen/crew';
import { HARBOR_LESSONS, lektionsWind, merkeLauf, type Laufwerte, type LessonApi } from '../src/hafen/lessons';
import { PILOTS } from '../src/hafen/pilots';
import { schiffsWellen, seegang, ueberlagert, type Seegang, type WellenAn } from '../src/physics/seegang';
import { Traffic, type TrafficSetup } from '../src/hafen/traffic';

export interface LessonRun { lesson: string; boat: string; step: number; steps: number; done: boolean; fail: string | null; t: number; bumps: number; maxBump: number; fouls: number; /** Sekunden mit drehender Schraube, während eine Leine im Wasser liegt */ nass: number; lauf: Laufwerte[]; log: string[] }

function mulberry(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function runLesson(lessonId: string, boatId: string, maxT = 300, trace = false, /** Beginn im Seegang (s): andere Wellen an derselben Stelle */ phase = 0, propeller?: 'rechts' | 'links', /** kräftiger Strom in der Schleuse (Schalter „schleuse-strom“) */ stark?: boolean): LessonRun {
  const l = HARBOR_LESSONS.find((x) => x.id === lessonId)!;
  const b = cloneBoat(findBoat(boatId, HARBOR_BOATS)!);
  if (propeller) b.hull.propHand = propeller;
  const p = buildManeuverParams(b);
  const ort = l.setup.hafen, h = istSchleuse(ort) ? uebungsschleuse(b, SCHLEUSEN[ort].ab, SCHLEUSEN[ort].hub) : buildHarbor(b, ort === 'schwimmsteg');
  const task = h.tasks[l.setup.task];
  const sim = l.setup.start ? l.setup.start(h, b) : { ...task.start };
  const schleuse = h.schleuse ? new Schleuse(h.schleuse, sim, stark ?? l.schalter === 'schleuse-strom') : null;
  const crew = l.setup.crew ?? 2;
  const m = new Mooring(p, h, crew);
  m.reset(task, sim, crew);
  for (const f of l.setup.fixed ?? []) m.fastNow(f.id, f.side, f.slip, f.kurz);
  const rnd = mulberry(7);
  const verkehr = (tc?: TrafficSetup) => (tc ? new Traffic(cloneBoat(findBoat(tc.boat !== b.id ? tc.boat : 'contessa32', HARBOR_BOATS)!), tc) : null);
  let traffic = verkehr(l.setup.traffic);
  const lauf: Laufwerte[] = [];
  const see: Seegang | null = l.setup.see ? { hoehe: l.setup.see.hoehe, nach: (Math.PI / 180) * (90 - l.setup.see.nachDeg), mole: UEBUNG_MOLE } : null;
  let zeit = phase;
  const wellen = (): WellenAn | undefined => {
    const w = (traffic?.wellen() ?? []).map((x) => schiffsWellen(x, 0));
    if (see) w.push(seegang(see, zeit));
    return w.length ? ueberlagert(w) : undefined;
  };
  const obstacles = () => (traffic ? [...h.obstacles, traffic.obstacle] : schleuse ? [...h.obstacles, ...schleuse.hindernisse()] : h.obstacles);
  const windFrom = (Math.PI / 180) * (90 - l.setup.wind.fromDeg);
  const cur = l.setup.current, cTo = cur ? (Math.PI / 180) * (90 - cur.toDeg) : 0;
  const env = (): Environment => ({
    windSpeed: lektionsWind(l, b) * KN * shelterFactor(h.shelters, sim.x, sim.y, windFrom, p.windH), windFrom,
    current: cur ? [cur.kn * KN * Math.cos(cTo), cur.kn * KN * Math.sin(cTo)] : [0, 0],
    wellen: wellen(), strom: schleuse?.strom,
  });
  const input = { throttle: l.setup.throttle ?? 0, rudder: 0, bow: 0 };
  const mem: Record<string, any> = { windFrom };
  const ls = { step: 0, hold: 0, t: 0, turned: 0, lastPsi: sim.psi, done: false, fail: null as string | null, askT: 0 };
  let nass = 0, fouls = 0, engineDead = false, bumps = 0, maxBump = 0, lastBump = -9;
  const log: string[] = [];
  const DT = 1 / 120;
  const lampe: LessonApi['lampe'] = { an: false, ort: [0, 0] };
  const api = (): LessonApi => {
    const e = env();
    const twa = -(180 / Math.PI) * Math.atan2(Math.sin(e.windFrom - sim.psi), Math.cos(e.windFrom - sim.psi));
    return { sim, boat: b, p, harbor: h, mooring: m, steering: 'rad', turned: ls.turned, sog: Math.hypot(sim.u, sim.v), t: ls.t, twa,
      sheets: { head: null, main: null, mizzen: null }, up: { head: false, main: false, mizzen: false }, gybes: { clean: 0, crash: 0 },
      throttle: input.throttle, jibBack: false, mob: null, wet: m.wetCount(), fouls, engineDead, order: [...m.order], traffic, schleuse, lauf, lampe };
  };
  const pilot = PILOTS[l.id];
  const schleusen = () => {
    if (!schleuse) return;
    const c = Math.cos(sim.psi), n = Math.sin(sim.psi), fest = (x: 'vor' | 'achter') => m.isFast(`${x}-bb`) || m.isFast(`${x}-stb`);
    m.wasser = schleuse.stand;
    const e = schleuse.update(DT, p.outline.map(([x, y]) => [sim.x + x * c - y * n, sim.y + x * n + y * c]), Math.hypot(sim.u, sim.v), fest('vor') && fest('achter'));
    if (e && trace) log.push(`Schleuse: ${e}`);
  };
  for (let t = 0; t < maxT && !ls.done && !ls.fail; t += DT) {
    schleusen();
    zeit = phase + t;
    const a = api();
    const stp = l.steps[ls.step];
    if (stp.ask) {
      // Vorführung: nach einer Sekunde die richtige Antwort
      if ((ls.askT += DT) > 1) { ls.step++; ls.askT = 0; ls.hold = 0; if (ls.step >= l.steps.length) ls.done = true; }
      input.throttle = 0;
      traffic?.update(DT);
      step(p, sim, input, env(), obstacles(), DT, [], m.attachments());
      m.update(DT);
      continue;
    }
    if (pilot) { const o = pilot(a, ls.step, mem, DT); input.throttle = o.throttle; input.rudder = o.rudder; input.bow = o.bow ?? 0; if (o.lampe) { lampe.an = true; lampe.ort = o.lampe; } }
    if (engineDead) input.throttle = 0;
    const contacts: Contact[] = [];
    if (traffic) { traffic.update(DT); traffic.observe(sim.x, sim.y, sim.psi); }
    step(p, sim, input, env(), obstacles(), DT, contacts, m.attachments());
    for (const c of contacts) if (c.kind !== 'grund' && c.speed > 0.12 && t - lastBump > 1.2) { bumps++; lastBump = t; maxBump = Math.max(maxBump, c.speed); if (trace) log.push(`${t.toFixed(1)} s: ${c.kind} ${(c.speed / KN).toFixed(2)} kn`); }
    const e = env();
    m.drift = [e.current[0] - 0.03 * e.windSpeed * Math.cos(e.windFrom), e.current[1] - 0.03 * e.windSpeed * Math.sin(e.windFrom)];
    m.depth = l.setup.depth ?? 4;
    m.update(DT);
    if (m.wetCount() && !engineDead && Math.abs(sim.throttle) > 0.08) nass += DT;
    if (m.checkFoul(!engineDead && Math.abs(sim.throttle) > 0.08, DT, rnd)) { fouls++; engineDead = true; }
    for (const ev of m.drain()) if (trace) log.push(`${t.toFixed(1)} s: ${ev}`);
    // Lektion wie in main.ts
    ls.t += DT;
    ls.turned += Math.atan2(Math.sin(sim.psi - ls.lastPsi), Math.cos(sim.psi - ls.lastPsi));
    ls.lastPsi = sim.psi;
    merkeLauf(lauf, ls.step, sim, wellen());
    const a2 = api();
    const why = l.fail?.(a2) ?? null;
    if (why) { ls.fail = why; break; }
    if (l.steps[ls.step].check(a2)) ls.hold += DT; else ls.hold = 0;
    if (ls.hold >= (l.steps[ls.step].hold ?? 0.4)) {
      ls.step++; ls.hold = 0;
      if (l.steps[ls.step]?.traffic) traffic = verkehr(l.steps[ls.step].traffic);
      if (trace) log.push(`${t.toFixed(1)} s: Schritt ${ls.step} ✓`);
      if (ls.step >= l.steps.length) ls.done = true;
    }
    if (trace && Math.abs(t % 5) < DT) log.push(`${t.toFixed(1)} s: x ${sim.x.toFixed(1)} y ${sim.y.toFixed(1)} ψ ${(sim.psi * 57.3).toFixed(0)}° u ${(sim.u / KN).toFixed(2)} kn thr ${input.throttle.toFixed(2)} rud ${(input.rudder * 57.3).toFixed(0)} · ${Object.values(m.lines).filter((x) => x.att || x.wet).map((x) => `${x.def.id}${x.att ? ':' + Math.round(x.att.tension) + 'N/' + x.att.length.toFixed(1) : ''}${x.wet ? '~' + x.wet.len.toFixed(1) : ''}`).join(' ')} · ${m.crew.map((c) => c.status).join(' | ')}`);
  }
  return { lesson: l.id, boat: b.id, step: ls.step, steps: l.steps.length, done: ls.done, fail: ls.fail, t: ls.t, bumps, maxBump: maxBump / KN, fouls, nass, lauf, log };
}

// direkt aufgerufen: npx tsx scripts/hafen-lektionen.ts <lektion> [boot] [--trace] [--links]
if (import.meta.url === `file://${process.argv[1]}`) {
  const [id, boat = 'hr352'] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
  const r = runLesson(id, boat, 300, process.argv.includes('--trace'), 0, process.argv.includes('--links') ? 'links' : undefined);
  for (const line of r.log) console.log(line);
  console.log(`${r.lesson} / ${r.boat}: Schritt ${r.step}/${r.steps} ${r.done ? 'geschafft' : 'NICHT geschafft'} in ${r.t.toFixed(0)} s, ${r.bumps} Berührungen (max ${r.maxBump.toFixed(2)} kn), Schraube ${r.fouls}${r.fail ? ' – ' + r.fail : ''}`);
}
void initialState;
