import { dran } from './teilen';
import { BOATS, cloneBoat, HARBOR_BOATS } from '../src/model/boats';
import { buildRig, DEFAULT_TRIMS, type SailGeom } from '../src/model/rig';
import { computeAero, KN } from '../src/physics/aero';
import { solveVPP, heuristicTrims, optimizeTrim } from '../src/physics/vpp';
import type { WindState } from '../src/model/types';
import { extremes, hoeheAmOrt, setzeGezeitengebiet, heightAtStation, heightDiffs, helgoland, STATIONS, streamAt, windSetup } from '../src/physics/tide';

// 1) Validierung: ebene Rechteckplatte AR=5, α=5°
const boat = cloneBoat(BOATS.find((b) => b.id === 'vindo50')!);
const plate: SailGeom = { role: 'main', label: 'plate', luffBottom: [0, 50, 0], luffTop: [0, 55, 0], footChord: 1, headChord: 1, roach: 0,
  trim: { sheet: 5, twist: 0, camber: 0.0001, draft: 0.5 }, cloth: 'laminat', furl: 0, onMast: false, mastDiameter: 0, color: '', headsail: false };
const w: WindState = { mode: 'windkanal', tws: 0, twa: 0, aws: 10, awa: 10, crew: 0 }; // Schot 5° + AWA 10° → α = 5° von Luv
const r = computeAero({ boat, rig: { masts: [{ x: 0, base: 0, top: 55, diameter: 0, boomHeight: null, boomLength: 0, role: null }], stays: [], sails: [plate], furledStays: [], bowsprit: null }, wind: w, heel: 0, speed: 0, mesh: { nc: 7, ns: 16 } });
const q = 0.5 * 1.225 * (10 * KN) ** 2;
console.log('Platte AR5 α5°: CL =', (r.sails[0].lift / (q * 5)).toFixed(3), ' (Theorie ≈ 0.37–0.39), CDi =', ((r.sails[0].drag) / (q * 5)).toFixed(4), '(CL²/πAR≈0.0097 + cd0 0.013)');

// 2) Vindö
for (const twa of [40, 50, 70, 90, 120, 150, 175]) {
  if (!dran()) continue;
  const wind: WindState = { mode: 'segeln', tws: 12, twa, aws: 0, awa: 0, crew: 160 };
  let t0 = performance.now();
  let tr = heuristicTrims(boat, DEFAULT_TRIMS, wind);
  const res0 = solveVPP(boat, tr, wind);
  const t1 = performance.now();
  tr = optimizeTrim(boat, tr, wind);
  const t2 = performance.now();
  const res = solveVPP(boat, tr, wind);
  const f = (x: number, d = 1) => x.toFixed(d);
  console.log(`TWA ${twa}: heur ${f(res0.speed / KN, 2)} kn -> opt ${f(res.speed / KN, 2)} kn, heel ${f(res.heel)}°, leeway ${f(res.res!.leeway)}°, helm ${f(res.res!.helm)}°, AWA ${f(res.aero.awa)} AWS ${f(res.aero.aws)}  [solve ${f(t1 - t0, 0)}ms opt ${f(t2 - t1, 0)}ms]`);
  for (const s of res.aero.sails) console.log(`   ${s.geom.label.padEnd(14)} A=${f(s.area)} drive=${f(s.drive, 0)} side=${f(s.side, 0)} sheet=${f(s.geom.trim.sheet)} tw=${f(s.geom.trim.twist)} cam=${f(s.shape.camber, 3)} sep=${f(s.sepMean, 2)} luff=${f(s.luffMean, 2)} tt=${s.strips.map(x => x.telltale[0]).join('')}`);
  // Die Faustregel-Schätzung darf das Boot nicht in den Treibzustand schicken (war bei 40° der Fall: 0,7 kn)
  if (res0.speed < 0.75 * res.speed) { console.log(`   FEHLER: Schätzung nur ${f((100 * res0.speed) / res.speed, 0)} % der optimierten Fahrt`); process.exitCode = 1; }
  console.log(`   R: rf ${f(res.res!.rf, 0)} rr ${f(res.res!.rr, 0)} ri ${f(res.res!.ri, 0)} rud ${f(res.res!.rRudder, 0)}  GM=${f(res.hydro.gm, 2)}`);
}

// 3) Auguste von Orust gegen die Törnberichte (auguste-von-orust.de)
if (dran()) {
  const aug = cloneBoat(BOATS.find((b) => b.id === 'vindo50ketch')!);
  aug.rig.hidden = ['main'];
  aug.rig.headsailOverlap = 1.2;
  const w: WindState = { mode: 'segeln', tws: 25, twa: 55, aws: 0, awa: 0, crew: 0, maxHeel: 40 };
  const r = solveVPP(aug, optimizeTrim(aug, heuristicTrims(aug, DEFAULT_TRIMS, w), w), w);
  const ok = r.heel >= 22 && r.heel <= 34 && r.speed / KN > 6;
  console.log(`Auguste, Genua 2 + Besan, Böe 6 Bft: ${(r.speed / KN).toFixed(1)} kn, ${r.heel.toFixed(0)}° (Bericht: 25–30°, > 6 kn) ${ok ? 'OK' : 'FEHLER'}`);
  if (!ok) process.exitCode = 1;
}

// 4) Manövriermodell (Hafen): Plausibilität für alle Boote
if (dran()) {
  const { buildManeuverParams, initialState, step } = await import('../src/physics/maneuver');
  const calm = { windSpeed: 0, windFrom: 0, current: [0, 0] as [number, number] };
  for (const b of HARBOR_BOATS) {
    const p = buildManeuverParams(b);
    const run = (thr: number, rud: number, T: number, env = calm) => {
      const s = initialState();
      for (let t = 0; t < T; t += 1 / 120) step(p, s, { throttle: thr, rudder: rud }, env, [], 1 / 120);
      return s;
    };
    const full = run(1, 0, 90).u / KN;
    const turn = run(0.6, 0.6, 120);
    const radius = Math.abs(turn.u / turn.r);
    const walk = run(-0.6, 0, 8);   // rechtsgängig: Heck nach Backbord = Bug nach Steuerbord (ψ < 0)
    const wind = run(0, 0, 20, { windSpeed: 20 * KN, windFrom: -Math.PI / 2, current: [0, 0] });
    const checks: [string, boolean][] = [
      [`Vollgas ${full.toFixed(1)} kn (4–${b.motor ? 10 : 8})`, full > 4 && full < (b.motor ? 10 : 8)],
      // Langkieler drehen bewusst weit (Ruder als Klappe am Kiel, Gierdämpfung): bis 2 LüA Radius
      [`Drehkreisradius ${radius.toFixed(1)} m (0,3–${b.hull.keel === 'langkiel' ? '2' : '1,5'} LüA)`, radius > 0.3 * b.hull.loa && radius < (b.hull.keel === 'langkiel' ? 2 : 1.5) * b.hull.loa],
      [`Radeffekt achteraus ${(walk.psi * 180 / Math.PI).toFixed(0)}° (Bug nach Stb${b.hull.saildrive ? ', Saildrive: schwach' : ''})`, b.hull.saildrive ? walk.psi < -0.005 && walk.psi > -0.06 : walk.psi < -0.02],
      [`Wind quer: Bug fällt ab ${(wind.psi * 180 / Math.PI).toFixed(0)}°`, wind.psi > 0.05],
    ];
    // Bugstrahlruder (bei allen Booten zugeschaltet): dreht ohne Fahrt, mit Fahrt kaum noch
    {
      const pb = buildManeuverParams({ ...b, hull: { ...b.hull, bowThruster: true } });
      const s = initialState(); let t = 0;
      for (; t < 60 && s.psi < Math.PI / 2; t += 1 / 120) step(pb, s, { throttle: 0, rudder: 0, bow: 1 }, calm, [], 1 / 120);
      const fast = initialState(); fast.u = 4 * KN; fast.bow = 1;
      const f0 = step(pb, fast, { throttle: 0, rudder: 0, bow: 1 }, calm, [], 1 / 120).bow;
      checks.push([`Bugstrahl 90° in ${t.toFixed(0)} s (6–40), bei 4 kn ${Math.round((100 * f0) / pb.bowThrust)} %`, t > 6 && t < 40 && f0 < 0.3 * pb.bowThrust]);
    }
    const bad = checks.filter(([, ok]) => !ok);
    console.log(`Hafen ${b.name}: ${checks.map(([t]) => t).join(', ')} ${bad.length ? 'FEHLER' : 'OK'}`);
    if (bad.length) process.exitCode = 1;
  }
}

// 5) Hafen: Seitenwind bei Fahrt, Leinen und Crew (Vindö 50 Ketsch)
{
  const { buildManeuverParams, initialState, step, RUDDER_MAX } = await import('../src/physics/maneuver');
  const { buildHarbor, STEG_X } = await import('../src/hafen/harbor');
  const { Mooring, linesDone } = await import('../src/hafen/crew');
  const { runTrial } = await import('../src/physics/trials');
  const b = cloneBoat(BOATS.find((x) => x.id === 'vindo50ketch')!);
  const p = buildManeuverParams(b);
  const h = buildHarbor(b);
  const dt = 1 / 120;
  const calm = { windSpeed: 0, windFrom: 0, current: [0, 0] as [number, number] };
  const report = (name: string, ok: boolean, txt: string) => { console.log(`Hafen ${name}: ${txt} ${ok ? 'OK' : 'FEHLER'}`); if (!ok) process.exitCode = 1; };

  // Seitenwind 20 kn querab, Kurs halten: langsam starker Versatz, mit Fahrt wenig
  const cross = (thr: number) => {
    const s = initialState(); s.u = 1;
    const env = { windSpeed: 20 * KN, windFrom: -Math.PI / 2, current: [0, 0] as [number, number] };
    for (let t = 0; t < 90; t += dt) step(p, s, { throttle: thr, rudder: Math.max(-RUDDER_MAX, Math.min(RUDDER_MAX, -2.5 * s.psi - 6 * s.r)) }, env, [], dt);
    return Math.atan2(s.v, s.u) * 180 / Math.PI;
  };
  const slow = cross(0.2), fast = cross(0.7);
  report('Seitenwind', slow > 10 && fast < 4, `Versatz bei 1 kn ${slow.toFixed(0)}°, bei 4 kn ${fast.toFixed(1)}°`);

  // Längsseits: Wind drückt auf den Kai, Crew steigt über und belegt Vor- und Achterleine
  if (dran()) {
    const t = h.tasks.laengsseits, z = t.zone!;
    const s = { ...t.start, x: z.x, y: z.y - 1.5, psi: 0, u: 0, v: 0, r: 0 };
    const m = new Mooring(p, h, 2); m.reset(t, s, 2);
    m.command('vor-bb', 'fest'); m.command('achter-bb', 'fest');
    const env = { windSpeed: 10 * KN, windFrom: -Math.PI / 2, current: [0, 0] as [number, number] };
    for (let T = 0; T < 45; T += dt) { step(p, s, { throttle: 0, rudder: 0 }, env, h.obstacles, dt, [], m.attachments()); m.update(dt); }
    report('Längsseits festmachen', linesDone(m, t).ok && t.done(s), `Leinen ${linesDone(m, t).ok ? 'fest' : 'fehlen'}, Crew an Land: ${m.crew.filter((c) => !c.aboard).length}`);
  }
  // Box: Lasso über beide Dalben im Vorbeifahren, Vorleine am Steg
  if (dran()) {
    const t = h.tasks.box, z = t.zone!;
    const s = { ...t.start, x: z.x - 12, y: z.y, psi: 0, u: 0.5, v: 0, r: 0 };
    const m = new Mooring(p, h, 2); m.reset(t, s, 2);
    m.command('achter-bb', 'fest'); m.command('achter-stb', 'fest');
    let bow = false;
    for (let T = 0; T < 70; T += dt) {
      const gap = STEG_X - (s.x + b.hull.loa / 2);
      const thr = gap < 4 ? (s.u > 0.25 ? -0.4 : gap > 0.4 ? 0.08 : 0) : 0.15;
      step(p, s, { throttle: thr, rudder: -3 * s.psi - 3 * s.r }, calm, h.obstacles, dt, [], m.attachments());
      m.update(dt);
      if (!bow && m.isFast('achter-bb') && m.isFast('achter-stb')) { bow = true; m.command('vor-bb', 'fest'); }
      if (m.isFast('vor-bb')) { m.belay('achter-bb'); m.belay('achter-stb'); }
    }
    report('Box mit Lasso', linesDone(m, t).ok && t.done(s), `Leinen ${linesDone(m, t).ok ? 'fest' : 'fehlen: ' + linesDone(m, t).missing.join(', ')}, Bug ${(STEG_X - s.x - b.hull.loa / 2).toFixed(2)} m vom Steg, quer ${(s.y - z.y).toFixed(2)} m, ψ ${(s.psi * 57.3).toFixed(1)}°`);
  }
  // Ablegen: in die Vorspring eindampfen → Bug zum Kai, Heck schwenkt ab
  if (dran()) {
    const t = h.tasks.ablegen, s = { ...t.start };
    const m = new Mooring(p, h, 2); m.reset(t, s, 2);
    m.command('vor-stb', 'los'); m.command('achter-stb', 'los');
    for (let T = 0; T < 10; T += dt) { step(p, s, { throttle: 0, rudder: 0 }, calm, h.obstacles, dt, [], m.attachments()); m.update(dt); }
    m.command('achterspring', 'los');
    for (let T = 0; T < 30; T += dt) { step(p, s, { throttle: T > 6 ? 0.35 : 0, rudder: -0.5 }, calm, h.obstacles, dt, [], m.attachments()); m.update(dt); }
    const swing = (Math.PI - s.psi) * 180 / Math.PI;
    report('Eindampfen in die Vorspring', swing > 15 && m.isFast('vorspring'), `Heck schwenkt ${swing.toFixed(0)}° ab, Spring ${(m.lines.vorspring.att?.tension ?? 0).toFixed(0)} N`);
  }
  // Dalben trifft das Heck mittig (zwischen zwei Umrisspunkten): das Boot muss abprallen
  if (dran()) {
    const sternX = Math.min(...p.outline.map((o) => o[0]));
    const pile = { pts: [[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]] as [number, number][], closed: true, kind: 'dalbe' as const };
    const s = initialState(-(sternX - 1.2), 0, 0); s.u = -1 * KN;
    for (let t = 0; t < 6; t += 1 / 240) step(p, s, { throttle: 0, rudder: 0 }, calm, [pile], 1 / 240);
    report('Dalben am Heck', s.x - -sternX > -0.1 && s.u > 0, `Heck ${(s.x + sternX).toFixed(2)} m von der Dalbenmitte, danach ${(s.u / KN).toFixed(2)} kn`);
  }
  // Crew-Bedienung wie im Browser geklickt: Boot 0,6 m vom Kai (Land an Bb), ohne Maschine
  if (dran()) {
    const { QUAY_Y } = await import('../src/hafen/harbor');
    const z = h.tasks.laengsseits.zone!;
    const scen = (crew: number, clicks: [number, (m: InstanceType<typeof Mooring>) => unknown][], T: number) => {
      const s = initialState(z.x, QUAY_Y - b.hull.beam / 2 - 0.6, 0);
      const m = new Mooring(p, h, crew); m.reset(h.tasks.laengsseits, s, crew);
      let i = 0;
      for (let t = 0; t < T; t += 1 / 60) {
        while (i < clicks.length && t >= clicks[i][0]) clicks[i++][1](m);
        step(p, s, { throttle: 0, rudder: 0 }, calm, h.obstacles, 1 / 60, [], m.attachments());
        m.update(1 / 60); m.drain();
      }
      return m;
    };
    const m1 = scen(2, [[1, (m) => m.command('vor-bb', 'fest')], [1.2, (m) => m.command('achter-bb', 'fest')], [1.4, (m) => m.command('vorspring', 'fest')]], 40);
    report('Crew: 3 Leinen, 2 Leute', m1.isFast('vor-bb') && m1.isFast('achter-bb') && m1.isFast('vorspring'), 'dritte Leine vorgemerkt und zugeworfen');
    const m2 = scen(1, [[1, (m) => m.command('vor-bb', 'fest')], [3, (m) => m.command('achter-bb', 'fest')]], 40);
    report('Crew: 1 Person', m2.isFast('vor-bb') && m2.isFast('achter-bb'), 'steigt mit der Vorleine über, Skipper wirft die Achterleine');
    const m3 = scen(2, [[1, (m) => m.command('vor-bb', 'fest')], [1.5, (m) => m.command('achter-bb', 'fest')], [30, (m) => m.command('vor-bb', 'los')],
      [30.5, (m) => m.command('achter-bb', 'los')], [40, (m) => m.crewCommand(0)], [40, (m) => m.crewCommand(1)]], 55);
    report('Crew: los und wieder an Bord', !m3.anyFast() && m3.allAboard(), 'Leinen an Land losgeworfen, beide wieder an Bord');
  }
  // Auflaufen: mit Fahrt auf ansteigenden Grund – das Boot bleibt stecken; langsam angetastet kommt es rückwärts frei
  if (dran()) {
    const T = b.hull.draft;
    const env = { ...calm, depthAt: (x: number) => Math.max(0.2, T + 1 - Math.max(0, x) / 20) };
    const run = (kn: number, thr: number) => {
      const s = initialState(-30, 0, 0); s.u = kn * KN;
      let grounded = false;
      // weich: bei der ersten Berührung auskuppeln; hart: Gas stehen lassen
      for (let t = 0; t < 60; t += dt) grounded = step(p, s, { throttle: grounded && kn < 3 ? 0 : thr, rudder: 0 }, env, [], dt).ground > 0 || grounded;
      for (let t = 0; t < 20; t += dt) step(p, s, { throttle: -1, rudder: 0 }, env, [], dt);
      return { grounded, free: s.u < -0.3 };
    };
    const hard = run(5, 1), soft = run(2, 0.35);
    report('Auflaufen', hard.grounded && !hard.free && soft.grounded && soft.free, `mit 5 kn festgefahren: ${!hard.free ? 'ja' : 'nein'}, mit 2 kn rückwärts frei: ${soft.free ? 'ja' : 'nein'}`);
  }
  // Echte Häfen: Box und Kai-Lücke werden erzeugt, Festmachen in der Box klappt
  {
    const { ladeAllePlaene, PLANS } = await import('../src/hafen/plans');
    await ladeAllePlaene();
    const { buildPlanHarbor } = await import('../src/hafen/planHarbor');
    const { wegsuche } = await import('./wegsuche');
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    const { ausRws, depthAt } = await import('../src/hafen/harbor');
    const { istWasser } = await import('../src/hafen/kai');
    const deepest = Math.max(...BOATS.map((x) => x.hull.draft));
    // Weg durch die Einfahrt von Bagenkop, Oudeschild, Vlieland, Terschelling, Enkhuizen und Medemblik bis zur Box, in Lemmer durch Schleuse und Brücken in den Ort: nirgends ein Hindernis im Weg, überall genug Wasser
    for (const id of ['bagenkop', 'oudeschild', 'vlieland', 'terschelling', 'enkhuizen', 'medemblik', 'medemblik-marina', 'lemmer', 'stavoren', 'cadzand', 'cuxhaven', 'borkum', 'helgoland']) {
      if (!dran()) continue;
      const cfg = PLANS.find((p) => p.id === id)!, hh = buildPlanHarbor(HARBOR_BOATS.find((x) => x.id === 'so349')!, cfg);
      const weg = [[cfg.start.x, cfg.start.y], ...cfg.fairways!.filter((f) => !f.luecke).slice(0, id === 'lemmer' ? 3 : id === 'stavoren' ? 1 : undefined).flatMap((f) => f.line)];
      let eng = Infinity, flach = Infinity, daneben = Infinity;
      // auch 25 m neben dem Weg, solange dort freies Wasser ist (> 15 m bis zum Ufer): keine Untiefen, die nur das grobe Raster erfindet.
      // Peilungen von Rijkswaterstaat zeigen echte Ränder der Rinne, dort reichen 1,5 m
      const ufer = (x: number, y: number) => Math.min(...hh.areas.flatMap((a) => a.pts.map(([ax, ay], i) => {
        const [bx, by] = a.pts[(i + 1) % a.pts.length], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(ax + t * dx - x, ay + t * dy - y);
      })));
      for (let i = 1; i < weg.length; i++) for (let k = 0; k <= 10; k++) for (const s of [-25, 25]) {
        const dx = weg[i][0] - weg[i - 1][0], dy = weg[i][1] - weg[i - 1][1], l = Math.hypot(dx, dy); if (l < 1) continue;
        const x = weg[i - 1][0] + (dx * k) / 10 - (dy / l) * s, y = weg[i - 1][1] + (dy * k) / 10 + (dx / l) * s, d = depthAt(hh.depth!, x, y);
        if (d > 0 && d < daneben && istWasser(hh, x, y) && ufer(x, y) > 15) daneben = d;
      }
      for (let i = 1; i < weg.length; i++) for (let k = 0; k <= 20; k++) {
        const x = weg[i - 1][0] + ((weg[i][0] - weg[i - 1][0]) * k) / 20, y = weg[i - 1][1] + ((weg[i][1] - weg[i - 1][1]) * k) / 20;
        flach = Math.min(flach, depthAt(hh.depth!, x, y));
        for (const o of hh.obstacles) for (let q = 0; q < o.pts.length; q++) {
          const [ax, ay] = o.pts[q], [bx, by] = o.pts[(q + 1) % o.pts.length], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
          eng = Math.min(eng, Math.hypot(ax + t * dx - x, ay + t * dy - y));
        }
      }
      report(`${cfg.name}: Weg in die Marina`, eng > 2 && flach >= hh.depth!.harbourDepth - 0.1 && daneben >= (ausRws(hh.depth) ? 1.5 : 2.2), `engste Stelle ${eng.toFixed(1)} m neben der Mittellinie, flachste ${flach.toFixed(1)} m, 25 m daneben ${daneben.toFixed(1)} m`);
    }
    // Dänische Südsee: von jedem Startpunkt führt ein Weg mit genug Wasser bis zu Box und Kai. Suche auf einem 2-m-Raster statt entlang der Rinne:
    // Die Rinnen sind hier zum Teil natürlich schmal, daneben darf es flach sein
    for (const id of ['aeroeskoebing', 'marstal', 'faaborg', 'faaborg-stadt', 'svendborg-stadt', 'soenderborg', 'soenderborg-stadt', 'bagenkop', 'birkholm', 'svendborg', 'lyoe']) {
      if (!dran()) continue;
      const cfg = PLANS.find((p) => p.id === id)!, tief = HARBOR_BOATS.find((x) => x.id === 'hr352')!, hh = buildPlanHarbor(tief, cfg), soll = tief.hull.draft + 0.1, suche = wegsuche(hh, soll);
      const fehlt: string[] = [];
      // Faaborg: keine erfundenen Untiefen vor den Molen
      if (id === 'faaborg') for (const [x, y] of [[-64, -240], [-134, -150], [110, -330]]) if (depthAt(hh.depth!, x, y) < 3) fehlt.push(`Untiefe bei ${x}/${y}`);
      for (const k of ['box', 'laengsseits'] as const) {
        const t = hh.tasks[k]; if (!t?.zone || !hh.available.includes(k)) continue;
        for (const [name, s] of [['frei', cfg.start], ['Aufgabe', t.start]] as const) {
          if (!suche.frei(s)) { fehlt.push(`${k}: Start ${name} unfrei`); continue; }
          if (!suche.weg(s, t.zone)) fehlt.push(`${k} ab Start ${name}`);
        }
      }
      report(`${cfg.name}: genug Wasser bis zum Liegeplatz`, !fehlt.length, fehlt.length ? `kein Weg: ${fehlt.join(', ')}` : `überall mindestens ${soll.toFixed(1)} m`);
    }
    // Birkholm: Start in der gebaggerten Rinne, sie führt mitten zwischen den Pricken hindurch, gleich daneben ist es flach
    if (dran()) {
      const cfg = PLANS.find((p) => p.id === 'birkholm')!, g = buildPlanHarbor(b, cfg).depth!, line = cfg.fairways![0].line;
      const baken = (k: string) => cfg.data.marks.filter((m) => m.kind === k).sort((p, q) => p.y - q.y), rot = baken('bake-rot'), gruen = baken('bake-gruen');
      const zurLinie = (x: number, y: number) => Math.min(...line.slice(1).map(([bx, by], i) => { const [ax, ay] = line[i], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(ax + t * dx - x, ay + t * dy - y); }));
      const mitten = rot.map((r, i) => [(r.x + gruen[i].x) / 2, (r.y + gruen[i].y) / 2]), versatz = Math.max(...mitten.map(([x, y]) => zurLinie(x, y)), zurLinie(cfg.start.x, cfg.start.y));
      let rinne = Infinity, neben = 0;
      for (let k = 0; k <= 20; k++) {
        const x = mitten[0][0] + ((mitten[1][0] - mitten[0][0]) * k) / 20, y = mitten[0][1] + ((mitten[1][1] - mitten[0][1]) * k) / 20, L = Math.hypot(mitten[1][0] - mitten[0][0], mitten[1][1] - mitten[0][1]);
        rinne = Math.min(rinne, depthAt(g, x, y));
        // am äußeren Paar fällt es nach Westen schon zum Mørkedyb ab, darum nur die innere Hälfte
        if (k >= 10) for (const q of [-20, 20]) neben = Math.max(neben, depthAt(g, x + ((mitten[1][1] - mitten[0][1]) / L) * q, y - ((mitten[1][0] - mitten[0][0]) / L) * q));
      }
      report('Birkholm: Rinne zwischen den Pricken', mitten.length === 2 && versatz < 1 && rinne >= 1.9 && neben < 1.5, `Mitte ${rinne.toFixed(1)} m tief, 20 m daneben höchstens ${neben.toFixed(1)} m, Start und Pricken ${versatz.toFixed(1)} m neben der Linie`);
    }
    for (const cfg of PLANS) {
      if (!dran()) continue;
      const hh = buildPlanHarbor(b, cfg);
      const g = hh.depth!;
      const env = { ...calm, depthAt: (x: number, y: number) => depthAt(g, x, y) };
      const spots: [string, number, number][] = [['Start', cfg.start.x, cfg.start.y]];
      for (const [n, id] of [['Box', 'box'], ['Kai', 'laengsseits']] as const) { const z = hh.available.includes(id) ? hh.tasks[id].zone : undefined; if (z) spots.push([n, z.x, z.y]); }
      const need = Math.min(deepest + 0.3, g.harbourDepth);
      const shallow = spots.map(([n, x, y]) => [n, depthAt(g, x, y)] as const).filter(([, d]) => d < need - 0.05);
      report(`${cfg.name}: Tiefe`, !shallow.length, shallow.length ? `zu flach: ${shallow.map(([n, d]) => `${n} ${d.toFixed(1)} m`).join(', ')}` : `Start, Box und Kai ≥ ${need.toFixed(1)} m`);
      if (!hh.available.includes('box')) { report(`${cfg.name}: Liegeplätze`, hh.available.includes('laengsseits') || !!cfg.anker || !!cfg.nurFrei, `keine Boxen, Längsseits ${hh.available.includes('laengsseits') ? 'ja' : 'nein'}`); continue; }
      const t = hh.tasks.box, z = t.zone!, c = Math.cos(z.psi), sn = Math.sin(z.psi);
      if (cfg.liegen === 'muring') {
        // rückwärts an den Steg: aus 6 m Abstand achteraus, erst beide Achterleinen, dann die Muring
        const s = { ...t.start, x: z.x - c * 6, y: z.y - sn * 6, psi: z.psi + Math.PI, u: -0.4, v: 0, r: 0 };
        const m = new Mooring(p, hh, 2); m.reset(t, s, 2);
        m.command('achter-bb', 'fest'); m.command('achter-stb', 'fest');
        let muring = false, ok = false;
        for (let T = 0, held = 0; T < 150 && !ok; T += dt) {
          const gap = 6 - ((s.x - z.x) * c + (s.y - z.y) * sn + 6), lat = -(s.x - z.x) * sn + (s.y - z.y) * c;
          const thr = gap > 0.6 ? (s.u < -0.35 ? 0.1 : -0.25) : s.u < -0.05 ? 0.3 : 0;
          step(p, s, { throttle: thr, rudder: Math.max(-0.5, Math.min(0.5, 3 * wrap(s.psi - z.psi - Math.PI) + 0.2 * lat)) }, env, hh.obstacles, dt, [], m.attachments());
          m.update(dt);
          if (!muring && m.isFast('achter-bb') && m.isFast('achter-stb')) { muring = true; m.command('muring', 'fest'); }
          held = t.done(s) && linesDone(m, t).ok && Math.hypot(s.u, s.v) < 0.12 ? held + dt : 0;
          ok = held > 2;
        }
        // Weg vom Start zum Liegeplatz: überall genug Wasser, auch vorbei an der Untiefe
        // Jeder Fahrweg für sich: Sie verzweigen sich, zwischen Ende und nächstem Anfang kann Land liegen
        const wege = (cfg.fairways ?? []).filter((f) => !f.luecke).map((f) => f.line);
        let flach = Infinity;
        for (const weg of [[[cfg.start.x, cfg.start.y], ...(wege[0] ?? []).slice(1)], ...wege.slice(1)]) for (let i = 1; i < weg.length; i++) for (let k = 0; k <= 40; k++) flach = Math.min(flach, depthAt(g, weg[i - 1][0] + ((weg[i][0] - weg[i - 1][0]) * k) / 40, weg[i - 1][1] + ((weg[i][1] - weg[i - 1][1]) * k) / 40));
        const riff = (cfg.untiefen ?? []).every((u) => depthAt(g, u.x, u.y) < 1.2);
        report(`${cfg.name}: Muring`, ok && hh.available.includes('laengsseits') && !hh.piles.length, `${hh.neighbors.length} Nachbarboote, Heck am Steg, Bug an der Muring ${ok ? 'fest' : `NICHT fest (fehlt: ${linesDone(m, t).missing.join(', ') || 'Lage'})`}`);
        report(`${cfg.name}: Fahrwasser`, flach >= need - 0.05 && riff, `flachste Stelle ${flach.toFixed(1)} m, Untiefe ${riff ? 'flach' : 'FEHLT'}`);
        continue;
      }
      const s = { ...t.start, x: z.x - c * 14, y: z.y - sn * 14, psi: z.psi, u: 0.5, v: 0, r: 0 };
      const m = new Mooring(p, hh, 2); m.reset(t, s, 2);
      // Ausleger statt Dalben (ADR 0045): erst die Mittelleine an den Bügel der Seite, an der er liegt, dann beide Vorleinen
      const quer = (q: { x: number; y: number }) => -(q.x - z.x) * sn + (q.y - z.y) * c, buegel = hh.points.filter((q) => q.kind === 'buegel').sort((a, e) => Math.hypot(a.x - z.x, a.y - z.y) - Math.hypot(e.x - z.x, e.y - z.y))[0];
      const erst = buegel ? [quer(buegel) > 0 ? 'mittel-bb' as const : 'mittel-stb' as const] : ['achter-bb' as const, 'achter-stb' as const];
      for (const l of erst) m.command(l, 'fest');
      let bow = false, ok = false;
      for (let T = 0, held = 0; T < 90 && !ok; T += dt) {
        const along = (s.x - z.x) * c + (s.y - z.y) * sn, lat = -(s.x - z.x) * sn + (s.y - z.y) * c;
        const gap = (z.l - 0.8) / 2 + 0.6 - along;
        const thr = gap < 4 ? (s.u > 0.25 ? -0.4 : gap > 0.5 ? 0.1 : 0) : 0.2;
        step(p, s, { throttle: thr, rudder: Math.max(-0.6, Math.min(0.6, -3 * wrap(s.psi - z.psi) - 3 * s.r - 0.3 * lat)) }, env, hh.obstacles, dt, [], m.attachments());
        m.update(dt);
        if (!bow && erst.every((l) => m.isFast(l))) { bow = true; m.command('vor-bb', 'fest'); if (buegel) m.command('vor-stb', 'fest'); }
        if (m.isFast('vor-bb')) for (const l of erst) m.belay(l);
        held = t.done(s) && linesDone(m, t).ok && Math.hypot(s.u, s.v) < 0.12 ? held + dt : 0;
        ok = held > 2;
      }
      report(`${cfg.name}: Box`, ok && hh.available.includes('laengsseits'), `${hh.neighbors.length} Nachbarboote, ${hh.piles.length} Dalben, Box ${ok ? 'fest' : 'NICHT fest'}`);
    }
  }
}

// 6) Segeln im Hafenmodell (Phase 0, Autotrimm): Fahrt und Krängung gegen die Polare des Segelplans,
//    Symmetrie der Bugs, Aufschießer und Wende
if (dran()) {
  const { buildManeuverParams, initialState, step, RUDDER_MAX } = await import('../src/physics/maneuver');
  const { buildSailModel } = await import('../src/physics/sailForces');
  const { solveVPP, heuristicTrims } = await import('../src/physics/vpp');
  const { DEFAULT_TRIMS } = await import('../src/model/rig');
  const { MESH_COARSE } = await import('../src/physics/aero');
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  const report = (name: string, ok: boolean, txt: string) => { console.log(`${name}: ${txt} ${ok ? 'OK' : 'FEHLER'}`); if (!ok) process.exitCode = 1; };
  const D = Math.PI / 180, dt = 1 / 60, windFrom = Math.PI / 2;
  const env = { windSpeed: 12 * KN, windFrom, current: [0, 0] as [number, number] };
  for (const id of ['hr352', 'vindo50ketch', 'performance36']) {
    const b = cloneBoat(BOATS.find((x) => x.id === id)!);
    const p = buildManeuverParams(b); p.sails = buildSailModel(b);
    const hold = (s: ReturnType<typeof initialState>, twa: number) => Math.max(-RUDDER_MAX, Math.min(RUDDER_MAX, 2.5 * wrap(windFrom + twa * D - s.psi) - 6 * s.r));
    const settle = (twa: number) => { const s = initialState(0, 0, windFrom + twa * D); s.u = 2.5; for (let t = 0; t < 80; t += dt) step(p, s, { throttle: 0, rudder: hold(s, twa) }, env, [], dt); return s; };
    const devs: string[] = []; let ok = true;
    for (const twa of [50, 90, 140]) {
      const s = settle(twa);
      const w = { mode: 'segeln' as const, tws: 12, twa, aws: 0, awa: 0, crew: 0 };
      const v = solveVPP(b, heuristicTrims(b, DEFAULT_TRIMS, w), w, { mesh: MESH_COARSE });
      const d = s.u / v.speed - 1;
      ok &&= Math.abs(d) < 0.12 && Math.abs((s.heel ?? 0) / D - v.heel) < 5;
      devs.push(`${twa}° ${(s.u / KN).toFixed(1)}/${(v.speed / KN).toFixed(1)} kn`);
    }
    const a = settle(60), bb = settle(-60);
    ok &&= Math.abs(a.u - bb.u) < 0.02 && Math.abs((a.heel ?? 0) + (bb.heel ?? 0)) < 0.01;
    report(`Segeln ${b.name}: Fahrt gegen Polare (Hafen/Polare)`, ok, `${devs.join(', ')}, Bugs symmetrisch`);
    // Aufschießer aus halbem Wind: in den Wind drehen und auslaufen lassen
    const s = settle(90); const x0 = s.x, y0 = s.y; let t = 0;
    for (; t < 90 && s.u > 0.3 * KN; t += dt) { const e = wrap(windFrom - s.psi); step(p, s, { throttle: 0, rudder: Math.abs(e) > 0.3 ? -RUDDER_MAX : Math.max(-RUDDER_MAX, Math.min(RUDDER_MAX, 2.5 * e - 6 * s.r)) }, env, [], dt); }
    const L = Math.hypot(s.x - x0, s.y - y0) / b.hull.loa;
    report(`Segeln ${b.name}: Aufschießer`, L > 1.5 && L < 5, `${L.toFixed(1)} Bootslängen in ${t.toFixed(0)} s (1,5–5)`);
    // Wende am Wind: Die Crew lässt die Fock back stehen, bis der Bug herum ist (Langkiel braucht das)
    {
      const lim = b.hull.keel === 'langkiel' ? 30 : 20;
      const w = settle(50); let tt = 0, through = false;
      for (; tt < 40 && !through; tt += dt) { step(p, w, { throttle: 0, rudder: -RUDDER_MAX }, env, [], dt); through = wrap(w.psi - windFrom) < -40 * D; }
      report(`Segeln ${b.name}: Wende`, through && tt < lim, through ? `durch den Wind in ${tt.toFixed(0)} s (< ${lim} s)` : 'nicht durch den Wind');
    }
    // Wende bei leichtem Wind (7 kn), Ruder hart bis auf dem neuen Bug: Das Boot darf nicht im Wind
    // stehen bleiben oder beigedreht liegen, sondern muss nach 60 s wieder gut die Hälfte der Fahrt machen
    {
      const env7 = { ...env, windSpeed: 7 * KN };
      const w = initialState(0, 0, windFrom + 55 * D); w.u = 2;
      for (let t = 0; t < 60; t += dt) step(p, w, { throttle: 0, rudder: hold(w, 55) }, env7, [], dt);
      const v0 = w.u; let t = 0, through = -1;
      for (; t < 120 && (through < 0 || t < through + 60); t += dt) {
        if (through < 0 && wrap(w.psi - windFrom) < -40 * D) through = t;
        step(p, w, { throttle: 0, rudder: through < 0 ? -RUDDER_MAX : hold(w, -55) }, env7, [], dt);
      }
      const lim7 = b.hull.keel === 'langkiel' ? 25 : b.hull.kielSehne ? 20 : 15; // lange Flosse (HR 352): dazwischen
      report(`Segeln ${b.name}: Wende bei 7 kn`, through >= 0 && through < lim7 && w.u > 0.5 * v0,
        through < 0 ? 'nicht durch den Wind' : `durch nach ${through.toFixed(0)} s (< ${lim7} s), 60 s später ${(w.u / KN).toFixed(1)} von ${(v0 / KN).toFixed(1)} kn`);
    }
    // Schoten von Hand bei halbem Wind: Groß ganz los killt, ohne Fock segelt das Boot weiter, alles los: Stillstand
    {
      const run = (sheets: { head: number | null; main: number | null }) => {
        const s = initialState(0, 0, windFrom + 90 * D); s.u = 2.5; s.sheets = sheets;
        let f = step(p, s, { throttle: 0, rudder: 0 }, env, [], dt);
        for (let t = 0; t < 60; t += dt) f = step(p, s, { throttle: 0, rudder: hold(s, 90) }, env, [], dt);
        return { kn: s.u / KN, mainLuff: f.sail?.main?.luff ?? 0 };
      };
      const auto = settle(90).u / KN, noMain = run({ head: null, main: 88 }), noJib = run({ head: 90, main: null }), none = run({ head: 90, main: 88, mizzen: 88 } as never);
      report(`Segeln ${b.name}: Schoten von Hand`, noMain.mainLuff > 0.8 && noJib.kn > 0.6 * auto && noJib.kn < auto && none.kn < 0.3 * auto,
        `auto ${auto.toFixed(1)} kn, Groß los ${noMain.kn.toFixed(1)} kn (killt ${Math.round(noMain.mainLuff * 100)} %), Fock los ${noJib.kn.toFixed(1)} kn, alles los ${none.kn.toFixed(1)} kn`);
    }
  }
}

// Gezeitenmodell Deutsche Bucht (Modell): Form der Tidenkurve, Kartennull, Anschlussorte wie die Tabellenrechnung, Strom, Windstau
if (dran()) {
  const report = (name: string, ok: boolean, txt: string) => { console.log(`Gezeiten ${name}: ${txt} ${ok ? 'OK' : 'FEHLER'}`); if (!ok) process.exitCode = 1; };
  const t0 = Date.UTC(2027, 0, 1), t1 = Date.UTC(2028, 0, 1), ex = extremes(helgoland, t0, t1);
  let rise = 0, fall = 0, nr = 0, nf = 0;
  for (let i = 1; i < ex.length; i++) { const d = (ex[i].t - ex[i - 1].t) / 3600e3; if (ex[i].hw) { rise += d; nr++; } else { fall += d; nf++; } }
  const hw = ex.filter((e) => e.hw), nw = ex.filter((e) => !e.hw), mhw = hw.reduce((a, e) => a + e.h, 0) / hw.length, mnw = nw.reduce((a, e) => a + e.h, 0) / nw.length;
  report('Helgoland', ex.length > 1400 && rise / nr < fall / nf && mhw - mnw > 2.1 && mhw - mnw < 2.5,
    `${ex.length} Scheitel im Jahr, Steigdauer ${(rise / nr).toFixed(2)} h < Falldauer ${(fall / nf).toFixed(2)} h, MHW ${mhw.toFixed(2)} m, MNW ${mnw.toFixed(2)} m`);
  const low = Math.min(...nw.map((e) => e.h));
  report('Kartennull', low > -0.15 && low < 0.3, `niedrigstes NW Helgoland ${low.toFixed(2)} m über SKN (≈ LAT)`);
  // Anschlussort: Scheitel des Modells = Helgoland + Unterschiede (so rechnet man mit den Tafeln)
  const cux = STATIONS.find((x) => x.id === 'cuxhaven')!, { dHWH } = heightDiffs(cux.hub);
  const h0 = hw[100], ce = extremes((t) => heightAtStation(cux, t), h0.t, h0.t + 4 * 3600e3).find((e) => e.hw)!;
  const dt = (ce.t - h0.t) / 60e3 - cux.dHW, dh = ce.h - (h0.h + dHWH);
  report('Anschlussort', Math.abs(dt) < 6 && Math.abs(dh) < 0.1, `HW Cuxhaven ${dt.toFixed(1)} min und ${dh.toFixed(2)} m neben der Tabellenrechnung`);
  // Elbe vor Cuxhaven: Flutstrom ostwärts, Ebbstrom westwärts, um 3 kn bei Springzeit
  const rates = Array.from({ length: 25 }, (_, i) => streamAt(8.62, 53.91, h0.t + i * 1800e3));
  const flood = rates.filter((c) => c.set > 60 && c.set < 180), ebb = rates.filter((c) => c.set > 240 && c.set < 360);
  const maxR = Math.max(...rates.map((c) => c.rate));
  report('Strom Elbe', flood.length > 5 && ebb.length > 5 && maxR > 1.8 && maxR < 4, `Flut ${flood.length}, Ebbe ${ebb.length} von 25 halben Stunden, max ${maxR.toFixed(1)} kn`);
  report('Windstau', windSetup(300, 6) > 0.4 && windSetup(120, 6) < -0.4 && Math.abs(windSetup(300, 2)) < 0.05, `NW 6 Bft ${windSetup(300, 6).toFixed(2)} m, SE 6 Bft ${windSetup(120, 6).toFixed(2)} m`);
}

// Gezeitenmodell Kanalinseln (Modell): Hub St Helier, Kartennull, Alderney Race
if (dran()) {
  const report = (name: string, ok: boolean, txt: string) => { console.log(`Gezeiten ${name}: ${txt} ${ok ? 'OK' : 'FEHLER'}`); if (!ok) process.exitCode = 1; };
  setzeGezeitengebiet('kanalinseln');
  const t0 = Date.UTC(2027, 0, 1), t1 = Date.UTC(2028, 0, 1), ex = extremes(helgoland, t0, t1);
  const hubs = ex.slice(1).map((e, i) => Math.abs(e.h - ex[i].h)), maxHub = Math.max(...hubs), minHub = Math.min(...hubs);
  const low = Math.min(...ex.filter((e) => !e.hw).map((e) => e.h));
  report('St Helier', maxHub > 9.5 && maxHub < 12.5 && minHub > 1.2 && minHub < 5, `Tidenhub ${minHub.toFixed(1)} … ${maxHub.toFixed(1)} m`);
  report('Kartennull St Helier', low > -0.3 && low < 0.6, `niedrigstes NW ${low.toFixed(2)} m über SKN (≈ LAT)`);
  const hw = ex.filter((e) => e.hw)[200], race = Array.from({ length: 30 * 48 }, (_, i) => streamAt(-2.0, 49.69, hw.t + i * 1800e3));
  const ne = race.filter((c) => c.set > 0 && c.set < 90), sw = race.filter((c) => c.set > 180 && c.set < 270), maxR = Math.max(...race.map((c) => c.rate));
  report('Alderney Race', ne.length > 300 && sw.length > 300 && maxR > 6 && maxR < 9, `NE ${ne.length}, SW ${sw.length} von ${race.length} halben Stunden, max ${maxR.toFixed(1)} kn`);
  // offenes Wasser zwischen Guernsey und Jersey: Drehstrom, im Uhrzeigersinn, ohne volles Stillwasser
  const dreh = Array.from({ length: 25 }, (_, i) => streamAt(-2.35, 49.33, hw.t + i * 1800e3));
  let summe = 0, rechts = 0;
  for (let i = 1; i < dreh.length; i++) { const d = ((dreh[i].set - dreh[i - 1].set + 540) % 360) - 180; summe += d; if (d > 0) rechts++; }
  const minR = Math.min(...dreh.map((c) => c.rate));
  report('Drehstrom', summe > 300 && rechts > 18 && minR > 0.3, `Richtung dreht in 12 h um ${summe.toFixed(0)}°, ${rechts} von 24 Schritten rechtsherum, kleinste Stärke ${minR.toFixed(1)} kn`);
  // Anschlussort nach Admiralty-Art: Scheitel des Modells = Tabellenrechnung mit skaliertem Hub
  const spp = STATIONS.find((x) => x.id === 'stpeterport')!, hw2 = ex.filter((e) => e.hw)[300];
  const se = extremes((t) => heightAtStation(spp, t), hw2.t - 2 * 3600e3, hw2.t + 2 * 3600e3).find((e) => e.hw)!;
  const dt2 = (se.t - hw2.t) / 60e3 - spp.dHW, dh2 = se.h - hoeheAmOrt(spp, hw2.h);
  report('Anschlussort St Peter Port', Math.abs(dt2) < 8 && Math.abs(dh2) < 0.1, `HW ${dt2.toFixed(1)} min und ${dh2.toFixed(2)} m neben der Tabellenrechnung`);
  setzeGezeitengebiet('deutsche-bucht');
}

// Darstellung: Tunnelöffnungen des Bugstrahlruders liegen auf der Rumpfhaut (nicht unter dem Bugüberhang oder daneben)
if (dran()) {
  const THREE = await import('three');
  const { buildHull } = await import('../src/view/hull');
  const { buildHydro } = await import('../src/physics/hydro');
  const report = (name: string, ok: boolean, txt: string) => { console.log(`Rumpf ${name}: ${txt} ${ok ? 'OK' : 'FEHLER'}`); if (!ok) process.exitCode = 1; };
  const ray = new THREE.Raycaster();
  for (const b of HARBOR_BOATS.filter((x) => x.hull.bowThruster)) {
    const g = buildHull(b, buildHydro(b));
    g.updateMatrixWorld(true);
    const hull = g.children[0] as InstanceType<typeof THREE.Mesh>;
    const discs: InstanceType<typeof THREE.Mesh>[] = [];
    g.traverse((o) => { const m = o as InstanceType<typeof THREE.Mesh>; if (m.isMesh && m.geometry.type === 'CircleGeometry') discs.push(m); });
    const abst = discs.map((d) => {
      const p = d.getWorldPosition(new THREE.Vector3());
      let best = Infinity;
      for (const s of [1, -1]) {
        ray.set(p.clone().setZ(p.z - s * 0.5), new THREE.Vector3(0, 0, s));
        for (const h of ray.intersectObject(hull, false)) best = Math.min(best, Math.abs(h.distance - 0.5));
      }
      return best;
    });
    report(`${b.id} Bugstrahlruder`, discs.length === 2 && abst.every((x) => x < 0.02), `${discs.length} Öffnungen, Abstand zur Rumpfhaut ${abst.map((x) => (x * 100).toFixed(1)).join(' / ')} cm`);
  }
}

// Reffen (ADR 0044): weniger Krängung am Wind, weniger Ruder raumschots; Zeiten und Abläufe der Segelarbeit
if (dran()) {
  const { buildSailModel } = await import('../src/physics/sailForces'), { mitReff } = await import('../src/model/reff'), { dauer, Segelarbeit } = await import('../src/hafen/segelarbeit');
  const { buildManeuverParams, KN, kraengungAmWind } = await import('../src/physics/maneuver');
  const report = (name: string, ok: boolean, txt: string) => { console.log(`Reffen ${name}: ${txt} ${ok ? 'OK' : 'FEHLER'}`); if (!ok) process.exitCode = 1; };
  const { buildRig, sailArea, DEFAULT_TRIMS } = await import('../src/model/rig'), schoner = HARBOR_BOATS.find((x) => x.id === 'schoner')!;
  const topp = ([0, 1, 2] as const).map((n) => buildRig(mitReff(schoner, { head: 0, main: n }), DEFAULT_TRIMS).sails.filter((x) => x.topp).reduce((q, x) => q + sailArea(x), 0));
  report('Toppsegel', topp[0] > 6 && topp[0] < 10 && !topp[1] && !topp[2], `Schoner ungerefft ${topp[0].toFixed(1)} m², im Reff geborgen`);
  for (const b of HARBOR_BOATS.filter((x) => !x.motor)) {
    const h = ([0, 1, 2] as const).map((n) => { const p = buildManeuverParams(b); p.sails = buildSailModel(mitReff(b, { head: n, main: n })); return kraengungAmWind(p, 24 * KN); });
    const min = (v: number) => Math.min(2, 0.08 * v); // wer wenig krängt (Gaffelschoner: 19°, im ersten Reff 13°), gewinnt durch ein Reff auch weniger
    report(b.id, h[0] - h[1] > min(h[0]) && h[1] - h[2] > min(h[1]) && h[2] < 29, `Krängung am Wind bei 24 kn ${h.map((v) => v.toFixed(0)).join('° / ')}° (voll / 1. / 2. Reff)`);
  }
  // Starkwind: Der Langkieler kommt im 2. Reff durch den Wind, bei 24 kn auch ohne Besan, bei 30 kn mit Anlauf aus 60° (Rückmeldung 2026-12-29)
  {
    const { initialState, step, RUDDER_MAX } = await import('../src/physics/maneuver'), b = HARBOR_BOATS.find((x) => x.id === 'vindo50ketch')!, D = Math.PI / 180, dt = 1 / 60, wf = Math.PI / 2, wrap = (w: number) => Math.atan2(Math.sin(w), Math.cos(w));
    for (const [kn, am, ohne] of [[24, 50, ['mizzen']], [30, 60, []]] as const) {
      const p = buildManeuverParams(b), q = mitReff(b, { head: 2, main: 2 }), soll = wf + am * D, w = initialState(0, 0, soll), env = { windSpeed: kn * KN, windFrom: wf, current: [0, 0] as [number, number] };
      p.sails = buildSailModel({ ...q, rig: { ...q.rig, hidden: [...(q.rig.hidden ?? []), ...ohne] } }); w.u = 2.5;
      for (let t = 0; t < 50; t += dt) step(p, w, { throttle: 0, rudder: Math.max(-RUDDER_MAX, Math.min(RUDDER_MAX, 2.5 * wrap(soll - w.psi) - 6 * w.r)) }, env, [], dt);
      let t = 0; for (; t < 45 && wrap(w.psi - wf) > -40 * D; t += dt) step(p, w, { throttle: 0, rudder: -RUDDER_MAX }, env, [], dt);
      report(`Wende ${b.id} ${kn} kn`, t < 30, t < 45 ? `durch nach ${t.toFixed(0)} s` : 'nicht durch den Wind');
    }
  }
  const a = new Segelarbeit(); a.beginne('reffen', 'main', 10, 1);
  const tu = (druck: boolean) => a.schritt(1, () => druck)[0]?.[1] ?? null, k1 = tu(true), k2 = tu(true); let f: string | null = null, n = 0; while (!f && n++ < 20) f = tu(false);
  report('Ablauf', k1 === 'klemmt' && k2 === null && f === 'fertig' && n === 10 && a.reff.main === 1 && !a.laeufe.length, `klemmt unter Druck, danach fertig nach ${n} s`);
  a.beginne('setzen', 'main', 10); let halb = 0; for (let i = 1; i <= 10; i++) if (tu(false) === 'halb') halb = i;
  report('Setzen', halb === 5 && a.wirkt().main === 1, 'zur Hälfte zieht es schon, danach mit dem eingestellten Reff');
  a.beginne('bergen', 'main', 10);
  report('Rollfock ohne Crew', !a.imWeg('head', true, true) && !!a.imWeg('head', false, false) && !!a.imWeg('mizzen', false, true) && !!a.imWeg('main', false, true), 'geht neben der Arbeit am Groß, die Fock an Stagreitern nicht');
  report('Zeiten', dauer('main', true) === 15 && dauer('mizzen', true) === 15 && dauer('head', false) === 15 && dauer('head', true) === 7.5, `Groß ${dauer('main', true)} s, Rollfock ${dauer('head', true)} s, zum Setzen, Bergen und Reffen`);
}
