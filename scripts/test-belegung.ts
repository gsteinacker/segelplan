// Selbsttest der Hafenbelegung (Teil von `npm test`): In jedem echten Hafen bleibt der Weg vom Start zu jedem Liegeplatz frei, auch wenn er
// voll oder knallvoll ist, die zusätzlichen Boote liegen im Wasser und nicht ineinander, und es gibt immer eine Aufgabe.
import { dran } from './teilen';
import { spawn } from 'node:child_process';
import { buildManeuverParams } from '../src/physics/maneuver';
import { bootsSchalter, findBoat, HARBOR_BOATS } from '../src/model/boats';
import { punktIn } from '../src/model/umriss';
import { buildPlanHarbor, schwojen } from '../src/hafen/planHarbor';
import { linesDone, Mooring } from '../src/hafen/crew';
import { boatPoly } from '../src/hafen/harbor';
import { belegeSchleuse, Kammerboote, wandAus } from '../src/hafen/schleusenboote';
import { Schleuse } from '../src/hafen/schleuse';
import { Auslaeufer, Auslauf, aufLinie } from '../src/hafen/auslauf';
import { Klappbruecke } from '../src/hafen/klappbruecke';
import { ladePlan, PLANS } from '../src/hafen/plans';
import { wegsuche } from './wegsuche';

// auch Boote hinter Schaltern prüfen
bootsSchalter(() => true);

let fails = 0;
const report = (was: string, ok: boolean, text: string) => { if (!ok) fails++; console.log(`${was}: ${text} ${ok ? 'OK' : 'FEHLER'}`); };
type P = [number, number];
const box = (p: P[]) => [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))];

// Ohne Angabe vier Boote (mittel, klein, groß) und die Schleuse, jedes in einem eigenen Prozess nebeneinander (zusammen sonst gut zwei Minuten)
const wahl = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!wahl.length) {
  const ende = await Promise.all(['hr352', 'contessa32', 'sunbeam40', 'folkeboot', 'schleuse'].map((b) => new Promise<number | null>((f) => spawn(process.execPath, ['--import', 'tsx', process.argv[1], b], { stdio: 'inherit' }).on('exit', f))));
  process.exit(ende.every((c) => c === 0) ? 0 : 1);
}

await Promise.all(PLANS.map((p) => ladePlan(p.id)));
for (const id of wahl.filter((w) => w !== 'schleuse')) {
  const o = findBoat(id, HARBOR_BOATS)!, mp = buildManeuverParams(o), fehler: string[] = []; let meist = 0, gerechnet = 0;
  for (const p of PLANS) {
    if (!dran()) continue;
    gerechnet++;
    const zahl: number[] = []; let boxen = false;
    for (const s of ['normal', 'voll', 'knallvoll'] as const) {
      const h = buildPlanHarbor(o, p, s), w = wegsuche(h, o.hull.draft + 0.1, 2.2, p.engstelle ? 1 : 2), wo = `${p.id} ${s}`, da = h.available.filter((t) => t !== 'frei' && t !== 'mob'); // „Mensch über Bord“ braucht keinen Platz und geht überall
      zahl.push(h.neighbors.length);
      if (!da.length !== !!p.nurFrei) fehler.push(p.nurFrei ? `${wo}: Aufgabe, obwohl nur freies Fahren` : `${wo}: keine Aufgabe`);
      if (s === 'knallvoll' && da.some((t) => ['box', 'laengsseits', 'ablegen'].includes(t))) fehler.push(`${wo}: freier Platz`);
      if (s === 'normal') boxen = da.includes('box');
      if (s === 'voll' && boxen && !da.includes('box')) fehler.push(`${wo}: keine freie Box`);
      for (const t of da) { const a = h.tasks[t]; if (t !== 'ablegen' && a.zone && !w.weg(a.start, a.zone)) fehler.push(`${wo}: kein Weg zu ${t}`); }
      // bis neben den Kaiplatz, nicht nur in seine Nähe: In Vegesack lag er in einem 2 m breiten Spalt hinter einem Ponton
      if (s === 'normal' && da.includes('laengsseits')) {
        const { start, zone } = h.tasks.laengsseits, z = zone!, q = o.hull.beam / 2 + 2.2, eng = wegsuche(h, o.hull.draft + 0.1, 1.9, 1);
        if (![1, -1].some((v) => eng.weg(start, { x: z.x - Math.sin(z.psi) * v * q, y: z.y + Math.cos(z.psi) * v * q }, 1.6))) fehler.push(`${wo}: Kaiplatz eingeklemmt`);
      }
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
    // Birkholm ist mit einem großen Boot bei „voll“ schon mit einem Nachbarn voll
    if (!p.nurFrei && !((zahl[0] < zahl[1] || (p.id === 'birkholm' && zahl[0] === zahl[1])) && zahl[1] < zahl[2])) fehler.push(`${p.id}: ${zahl.join(' / ')} Boote`);
  }
  report(`Belegung mit ${o.name}`, !fehler.length, fehler.length ? fehler.join('; ') : `${gerechnet} Häfen voll und knallvoll befahrbar, höchstens ${meist} Boote`);
}
// Schleuse in „knallvoll“ (ADR 0038): alle Hafenboote in jeder Kammer, 60 Auslosungen; der Zufall ist gesät, damit der Test immer dasselbe prüft
if (wahl.includes('schleuse')) {
  const saat = (n: number) => () => { n = (n * 1664525 + 1013904223) >>> 0; return n / 4294967296; };
  const typen = ['contessa32', 'hr352', 'folkeboot', 'cruiser2005', 'fellowship28'].map((id) => findBoat(id, HARBOR_BOATS)!), fehler = new Set<string>(); let wand = 0, laengs = 0, leer = 0, fest = 0;
  for (const p of PLANS.filter((q) => q.schleuse)) { const hs = buildPlanHarbor(findBoat('hr352', HARBOR_BOATS)!, p), w0 = wandAus(hs), merk = new Map<string, number>(), wandBei: typeof w0 = (a, q) => { const id = `${a.toFixed(1)}/${q}`; if (!merk.has(id)) merk.set(id, w0(a, q)); return merk.get(id)!; };
  for (const own of HARBOR_BOATS) for (let n = 1; n <= 60; n++) {
    const k = p.schleuse!, s = new Schleuse(k), b = belegeSchleuse(k, own, typen, saat(n * 7919), wandBei), wo = `${p.id} ${own.id} ${n}`;
    if (!b.boote.length) { leer++; continue; }
    if (b.platz) wand++; else laengs++;
    // kein Rumpf in der Mauer, sonst fiele er im Bild auf
    for (const q of b.boote) if (boatPoly(q.boat, q.x, q.y, q.psi).some(([x, y]) => hs.areas.some((ar) => ar.kind !== 'steg' && punktIn(ar.pts as P[], x, y)))) fehler.add(`${wo}: ${q.boat.name} steckt in der Mauer`);
    const lagen = b.boote.map((q) => boatPoly(q.boat, q.x, q.y, q.psi).map(([x, y]) => s.lage(x, y))), bb = lagen.map((q) => box(q));
    if (b.platz) { const [a, q] = s.lage(b.platz.x, b.platz.y); bb.push([a - own.hull.loa / 2 - 1, q - own.hull.beam / 2, a + own.hull.loa / 2 + 1, q + own.hull.beam / 2]); }
    if (bb.some((x, i) => bb.slice(i + 1).some((y) => x[0] < y[2] && x[2] > y[0] && x[1] < y[3] && x[3] > y[1]))) fehler.add(`${wo}: Boote oder Platz überschneiden sich`);
    if (bb.some((x) => x[0] < -k.l / 2 + 5 || x[2] > k.l / 2 - 5)) fehler.add(`${wo}: Boot im Torbereich`);
    // die Mitte bleibt als Fahrgasse offen, mit mindestens 0,5 m Luft je Seite
    for (let a = -k.l / 2 + 7; a < k.l / 2 - 7; a += 1) {
      const hier = bb.filter((x) => x[0] <= a && x[2] >= a), oben = Math.min(wandBei(a, 1), ...hier.filter((x) => x[1] + x[3] > 0).map((x) => x[1])), unten = Math.max(-wandBei(a, -1), ...hier.filter((x) => x[1] + x[3] < 0).map((x) => x[3]));
      if (hier.length && oben - unten < own.hull.beam + 1) { fehler.add(`${wo}: Gasse nur ${(oben - unten).toFixed(1)} m`); break; }
    }
  } }
  // festmachen am freien Platz (Wand) und, wenn keiner frei ist, am Nachbarn; danach ist der Hafen wieder wie vorher
  const own = findBoat('hr352', HARBOR_BOATS)!, p = PLANS.find((q) => q.id === 'lemmer-ort')!, h = buildPlanHarbor(own, p, 'knallvoll'), vorher = [h.points.length, h.land.length].join();
  for (let n = 1; n <= 12; n++) {
    const b = new Kammerboote(h, belegeSchleuse(h.schleuse!, own, typen, saat(n * 7919), wandAus(h))), q = b.belegung.boote.find((x) => x.boat.hull.loa > 9) ?? b.belegung.boote[0], ab = q.boat.hull.beam / 2 + own.hull.beam / 2 + 0.3;
    const z = b.belegung.platz ?? { x: q.x + q.n[0] * ab, y: q.y + q.n[1] * ab, psi: q.psi };
    const sim = { ...h.tasks.frei.start, x: z.x, y: z.y, psi: z.psi, u: 0, v: 0, r: 0 }, m = new Mooring(buildManeuverParams(own), h, 2);
    m.reset(h.tasks.frei, sim, 2);
    const links = (b.belegung.platz ? new Schleuse(h.schleuse!).lage(z.x, z.y)[1] > 0 : -q.n[0] * -Math.sin(z.psi) - q.n[1] * Math.cos(z.psi) > 0) ? 'bb' : 'stb', soll = b.belegung.platz ? 'poller' : 'klampe';
    for (let i = 0; i < 600; i++) { if (i % 20 === 0) for (const l of [`vor-${links}`, `achter-${links}`] as const) if (!m.isFast(l)) m.command(l, 'fest'); m.update(0.1); }
    for (const l of [`vor-${links}`, `achter-${links}`] as const) { const art = m.lines[l].anchor?.kind; if (m.isFast(l) && art === soll) fest++; else fehler.add(`Auslosung ${n}: ${l} ${m.isFast(l) ? `an ${art} statt ${soll}` : 'nicht fest'}`); }
    b.weg();
  }
  if ([h.points.length, h.land.length].join() !== vorher) fehler.add('Boote der Schleuse bleiben im Hafen zurück');
  if (!wand || !laengs) fehler.add('Platz wechselt nicht');
  report('Schleuse knallvoll', !fehler.size, fehler.size ? `${fehler.size}: ${[...fehler].slice(0, 6).join('; ')}` : `${wand}-mal ein Platz an der Wand, ${laengs}-mal nur längsseits, ${leer}-mal leer, weil das eigene Boot zu groß ist; ${fest} von 24 Leinen richtig fest`);
  // Auslaufen: Alle kommen hinaus, ohne ein Boot, die Mauer, ein Tor oder das eigene Boot zu berühren, ob dieses zügig ablegt oder liegen bleibt
  const stoesse = new Set<string>(); let dauer = 0, faelle = 0;
  const schneidet = (a: P[], b: P[]) => { const A = box(a), B = box(b); return A[0] < B[2] && A[2] > B[0] && A[1] < B[3] && A[3] > B[1] && (a.some(([x, y]) => punktIn(b, x, y)) || b.some(([x, y]) => punktIn(a, x, y))); };
  for (const [id, nach] of [['lemmer-ort', 'oben'], ['lemmer', 'unten'], ['stavoren', 'oben'], ['stavoren', 'unten']] as const) { const hh = buildPlanHarbor(own, PLANS.find((q) => q.id === id)!, 'knallvoll'), fest = hh.obstacles.map((o) => ({ pts: o.pts as P[], b: box(o.pts as P[]) })); for (const bleibt of [false, true]) for (let n = 1; n <= 4; n++) {
    const k = hh.schleuse!, bel = belegeSchleuse(k, own, typen, saat(n * 104729), wandAus(hh), nach), a = new Auslauf(k, nach, bel.boote), wo = `${id} ${bleibt ? 'bleibt liegen' : 'legt ab'} ${n}`;
    const bruecken = hh.klapp!.map((q) => { const b = new Klappbruecke(q, 5); if (q.haupt === nach) b.auf = 1; /* über dem Haupt: mit dem Tor offen */ return b; }), z = bel.platz ?? { ...k, psi: k.psi }, ich = new Auslaeufer(own, a.linie, { x: z.x, y: z.y, psi: z.psi + (nach === 'oben' ? 0 : Math.PI) });
    if (!bel.platz && bleibt) continue; // mitten in der Kammer liegen bleiben geht nicht
    faelle++;
    // wer hinter dem liegen gebliebenen eigenen Boot nicht vorbeipasst, darf warten
    const durch = (b: Auslaeufer) => b.fort || b.s > k.l + 150, wartet = (b: Auslaeufer) => bleibt && b.s < ich.s;
    // ein Fall mit dem Zeitschritt des Spiels, sonst gröber, damit es schnell geht
    const dt = n === 1 ? 1 / 120 : 0.2; let t = 0;
    for (; t < 1500 && !a.boote.every(durch) && !(bleibt && t > 600); t += dt) {
      const pts = ich.obstacle.pts as P[];
      a.update(dt, true, { x: ich.x, y: ich.y, pts }, new Set(), bruecken.map((q) => ({ x: q.b.x, y: q.b.y, offen: q.auf === 1 })));
      for (const q of bruecken) q.update(dt, pts, ich.v, a.vor(q.b.x, q.b.y), a.vor(q.b.x, q.b.y));
      if (!bleibt && t > 12) { let frei = ich.freiBis(a.boote.filter((b) => !b.fort).map((b) => b.obstacle.pts as P[]), 26) - 5; for (const q of bruecken) if (q.auf < 1) { const [s, d] = aufLinie(a.linie, q.b.x, q.b.y), rein = s - 20 - ich.s; if (d < 12 && rein > -3) frei = Math.min(frei, rein); } ich.fahre(dt, frei, true); }
      if (Math.floor(t) === Math.floor(t - dt)) continue; // Berührung einmal je Sekunde prüfen
      const r = a.boote.filter((b) => !b.fort).map((b) => ({ b, pts: b.obstacle.pts as P[] }));
      r.forEach((q, i) => {
        if (schneidet(q.pts, pts)) stoesse.add(`${wo}: ${q.b.boot.name} rammt das eigene Boot`);
        for (const o of r.slice(i + 1)) if (schneidet(q.pts, o.pts)) stoesse.add(`${wo}: ${q.b.boot.name} und ${o.b.boot.name}`);
        if (q.b.los) { const B = box(q.pts); for (const o of [...fest, ...bruecken.flatMap((x) => x.hindernisse()).map((x) => ({ pts: x.pts as P[], b: box(x.pts as P[]) }))]) if (B[0] < o.b[2] && B[2] > o.b[0] && B[1] < o.b[3] && B[3] > o.b[1] && q.pts.some(([x, y]) => punktIn(o.pts, x, y))) stoesse.add(`${wo}: ${q.b.boot.name} bei ${q.b.s.toFixed(0)} m an ${o.pts.length} Ecken (${q.b.x.toFixed(0)}, ${q.b.y.toFixed(0)})`); }
      });
    }
    if (!bleibt) dauer = Math.max(dauer, t); const haengt = a.boote.filter((b) => !durch(b) && !wartet(b)); if (haengt.length) stoesse.add(`${wo}: ${haengt.map((b) => `${b.los ? 'fährt' : 'liegt'} bei ${b.s.toFixed(0)}`).join(', ')}`);
  } }
  report('Auslaufen', !stoesse.size, stoesse.size ? `${stoesse.size}: ${[...stoesse].slice(0, 14).join('; ')}` : `${faelle} Schleusungen, alle Boote in höchstens ${Math.round(dauer / 60)} Minuten draußen, keine Berührung`);
  // Kanal: Boote an beiden Ufern, die Gasse bleibt frei (Start im Ort bis vor die Brücken und stadtauswärts)
  const w = wegsuche(h, own.hull.draft + 0.1, own.hull.beam / 2 + 0.5, 1), strecken = [[-95, 449, 140, 389], [253, 379, 376, 275], [-95, 449, -200, 495], [-200, 495, -500, 600]], frei = strecken.filter(([a, b, c, d]) => w.weg({ x: a, y: b }, { x: c, y: d }, 3)).length;
  const imKanal = h.neighbors.filter((q) => q.x > -480 && q.x < 330 && q.y > 340 && q.y < 620).length;
  report('Kanal knallvoll', frei === strecken.length && imKanal >= 50, `Lemmer: ${imKanal} Boote in der Zijlroede, ${frei} von ${strecken.length} Strecken frei`);
}
if (fails) { console.log(`${fails} Abweichung(en)`); process.exit(1); }
