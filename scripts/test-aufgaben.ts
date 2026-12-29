// Selbsttest der Aufgaben im Segelplan (Teil von `npm test`): Jede Aufgabe muss beim Start ihr Ziel verfehlen
// und mit dem besten Trimm (wie „Perfekter Trimm“ in der App, mit den Grenzen der Aufgabe) erreichen –
// sonst ist sie kaputt oder trivial. Dazu Bewertung und Fortschritt.

import { dran } from './teilen';
import { cloneBoat } from '../src/model/boats';
import { bestTrim, solveVPP, trimScore } from '../src/physics/vpp';
import type { SailRole, Trims, WindState } from '../src/model/types';
import type { VppLite } from '../src/physics/protocol';
import { AUFGABEN, bestwertWind, bewerte, grenzenFuer, kursStufen, lageZustand, leseFortschritt, mitFehler, pruefeZiel, reffStufen, trageEin, type Aufgabe, type Fehler } from '../src/ui/aufgaben';
import { LESSONS } from '../src/ui/lessons';

let fails = 0, checks = 0;
const check = (ok: boolean, msg: string) => { checks++; if (!ok) { fails++; console.log('  ✗ ' + msg); } };
const kn = (v: number) => (v / 0.5144).toFixed(2);

/** Anteil der Streifen eines Segels in einem dieser Zustände */
const faeden = (r: VppLite, role: SailRole, ...art: string[]) => {
  const st = r.aero.sails.find((s) => s.geom.role === role)!.strips;
  return st.filter((x) => art.includes(x.telltale)).length / st.length;
};
const helm = (r: VppLite) => r.res?.helm ?? 0;

/** Diagnosen: Was die Aufgabe beschreibt, muss die Rechnung zeigen (f mit Fehler, b bester Trimm) */
const WIRKUNG: Record<string, [string, (f: VppLite, b: VppLite, g: { heel: number; helm: number }) => boolean][]> = {
  'd-vorsegel': [
    ['deutlich weniger Fahrt', (f, b) => f.speed < 0.85 * b.speed],
    ['Boot richtet sich auf', (f, b) => f.heel < b.heel - 2],
    ['Vorsegel: Luvfäden steigen, Vorliek killt', (f) => faeden(f, 'jib', 'luv', 'killt') > 0.6 && faeden(f, 'jib', 'killt') > 0.3],
    ['Groß strömt überwiegend glatt und killt nicht', (f) => faeden(f, 'main', 'gut') > 0.6 && faeden(f, 'main', 'luv', 'killt') === 0],
  ],
  'd-gross': [
    ['weniger Fahrt', (f, b) => f.speed < 0.92 * b.speed],
    ['Groß reißt in Lee ab, oben zuerst', (f) => { const st = f.aero.sails.find((s) => s.geom.role === 'main')!.strips; return faeden(f, 'main', 'lee') > 0.5 && st[0].telltale === 'gut' && st[st.length - 1].telltale === 'lee'; }],
    ['nichts killt', (f) => faeden(f, 'main', 'luv', 'killt') + faeden(f, 'jib', 'luv', 'killt') === 0],
    ['Vorsegel strömt fast überall', (f) => faeden(f, 'jib', 'gut') >= 0.7],
  ],
  'd-reff': [
    ['weit über der Krängungsgrenze', (f, _b, g) => f.heel > g.heel + 5],
    ['Ruder weit über der Grenze', (f, _b, g) => helm(f) > g.helm + 2],
    ['trotzdem schnell', (f, b) => f.speed > 0.95 * b.speed],
    ['gerefft fast genauso schnell', (f, b) => b.speed > 0.95 * f.speed],
    ['Segel strömen fast überall gut', (f) => faeden(f, 'main', 'gut') > 0.8 && faeden(f, 'jib', 'gut') > 0.5 && faeden(f, 'jib', 'lee') < 0.2],
  ],
  'd-ruder': [
    ['Ruder weit über der Grenze', (f, _b, g) => helm(f) > g.helm + 2],
    ['mehr Krängung als erlaubt', (f, b, g) => f.heel > g.heel && f.heel > b.heel + 3],
    ['Boot läuft schnell', (f, b) => f.speed > 0.95 * b.speed],
    ['nichts killt am Groß', (f) => faeden(f, 'main', 'luv', 'killt') < 0.2],
  ],
};

/** Ein Schüler, der nur die Leine bedient, um die es geht – mit den Schritten und Nebenwirkungen aus ui/cockpit.ts */
const LEINE: Record<string, (t: Trims) => void> = {
  'd-vorsegel': (t) => { t.jib.sheet -= 1.5; t.jib.twist = Math.max(0, t.jib.twist - 0.8); }, // Vorsegelschot dicht
  'd-gross': (t) => { t.main.sheet += 1.5; t.main.twist += 1.5; }, // Großschot fieren
  'd-ruder': (t) => { t.main.sheet += 2; }, // Traveller nach Lee
};

function bestwert(a: Aufgabe, boat: ReturnType<typeof cloneBoat>, trims: Trims, wind: WindState, stufen: number[]) {
  const bw = bestwertWind(wind, grenzenFuer(a, boat));
  return stufen.map((reff) => {
    const b = cloneBoat(boat); b.rig.mainReef = reff;
    const r = solveVPP(b, bestTrim(b, trims, bw), bw);
    return { r: r as unknown as VppLite, reff, sc: trimScore(r, bw) };
  }).reduce((x, y) => (y.sc > x.sc ? y : x));
}

for (const a of AUFGABEN) {
  if (!dran()) continue;
  const t0 = Date.now();
  const { boat, wind, trims } = lageZustand(a);
  const g = grenzenFuer(a, boat);
  let best: VppLite | null = null, bestReff = 0, bestTwa = wind.twa, bestScore = -Infinity;
  const vmg = a.ziele.some((z) => z.art === 'vmg');
  for (const twa of kursStufen(a, wind)) for (const reff of reffStufen(a, boat)) {
    const bw = bestwertWind({ ...wind, twa }, g);
    const b = cloneBoat(boat); b.rig.mainReef = reff;
    const r = solveVPP(b, bestTrim(b, trims, bw), bw);
    // wie in der App: Maßstab (Fahrt oder VMG) abzüglich der Strafe für überschrittene Grenzen
    const sc = (vmg ? Math.abs(r.vmg) : r.speed) - (r.speed - trimScore(r, bw));
    if (sc > bestScore) { bestScore = sc; best = r as unknown as VppLite; bestReff = reff; bestTwa = twa; }
  }
  // Diagnose: Die Startlage ist der beste Trimm mit Fehler, wie in der App
  const mit = a.diagnose ? mitFehler({ trims: best!.trims, reff: bestReff }, a.diagnose.fehler) : { trims, reff: boat.rig.mainReef ?? 0 };
  const loese = (t: Trims, reff = mit.reff) => { const b = cloneBoat(boat); b.rig.mainReef = reff; return solveVPP(b, t, wind) as unknown as VppLite; };
  const start = loese(mit.trims);
  if (a.diagnose) {
    const d = a.diagnose;
    check(d.antworten.length >= 3 && d.antworten.length <= 4 && d.antworten.filter((x) => x.richtig).length === 1, `${a.id}: 3 bis 4 Antworten, genau eine richtig`);
    check(new Set(d.antworten.map((x) => x.text)).size === d.antworten.length && d.antworten.every((x) => x.warum), `${a.id}: Antworten doppelt oder ohne Begründung`);
    check(!!WIRKUNG[a.id], `${a.id}: beschriebene Wirkung wird nicht nachgerechnet`);
    for (const [was, ok] of WIRKUNG[a.id] ?? []) check(ok(start, best!, g), `${a.id}: Wirkung fehlt – ${was}`);
    // von Hand lösbar: nur mit der einen Leine bzw. nur mit dem Reff
    const fertig = (r: VppLite) => bewerte(a, r, best!, g, 0).sterne;
    let griffe = 0, sterne = 0;
    if (d.fehler.reff !== undefined) {
      check(bestReff > d.fehler.reff, `${a.id}: Reffen ist nicht der beste Trimm`);
      for (const reff of [1, 2]) { const s = fertig(loese(mit.trims, reff)); if (s > sterne) { sterne = s; griffe = reff; } }
    } else {
      const t = JSON.parse(JSON.stringify(mit.trims)) as Trims;
      for (let i = 1; i <= 10 && sterne < 3; i++) { LEINE[a.id](t); const s = fertig(loese(t)); if (s > sterne) { sterne = s; griffe = i; } }
    }
    console.log(`    von Hand: ${sterne} Sterne nach ${griffe} Griffen`);
    check(sterne > 0, `${a.id}: mit der gemeinten Leine nicht lösbar`);
  }
  if (a.kursWahl) {
    console.log(`    bester Kurs ${bestTwa}°`);
    check(bestTwa !== a.kursWahl[0] && bestTwa !== a.kursWahl[a.kursWahl.length - 1], `${a.id}: bester Kurs am Rand der Suchliste (${bestTwa}°)`);
  }
  const zs = (r: VppLite) => a.ziele.map((z) => pruefeZiel(z, r, best, g));
  console.log(`${a.id}: Start ${kn(start.speed)} kn VMG ${kn(Math.abs(start.vmg))} ${start.heel.toFixed(0)}° Ruder ${start.res?.helm.toFixed(1)}° | Bestwert ${kn(best!.speed)} kn ${best!.heel.toFixed(0)}° Ruder ${best!.res?.helm.toFixed(1)}° Reff ${bestReff}  [${((Date.now() - t0) / 1000).toFixed(1)} s]`);
  for (const [i, z] of zs(start).entries()) console.log(`    Start:    ${z.ok ? '✓' : '·'} ${z.text}`), void i;
  for (const z of zs(best!)) console.log(`    Bestwert: ${z.ok ? '✓' : '·'} ${z.text}`);
  check(!zs(start).every((z) => z.ok), `${a.id}: Startlage erfüllt schon alle Ziele`);
  // Startlage soll falsch getrimmt, aber kein Treibzustand sein (Kiel überzogen, Ruder am Anschlag) – das verwirrt
  check(start.speed >= 0.4 * best!.speed && Math.abs(start.res?.helm ?? 0) < 15, `${a.id}: Startlage im Treibzustand`);
  check(zs(best!).every((z) => z.ok), `${a.id}: Bestwert erfüllt nicht alle Ziele`);
  check(bewerte(a, best!, best!, g, 0).sterne === 3, `${a.id}: Bestwert bekommt keine drei Sterne`);
  check(bewerte(a, start, best!, g, 0).sterne === 0, `${a.id}: Startlage bekommt Sterne`);
  check(bewerte(a, best!, best!, g, 2).sterne === 1, `${a.id}: Hinweise kosten keine Sterne`);
  if (a.experiment) check(LESSONS.some((l) => l.id === a.experiment), `${a.id}: Experiment ${a.experiment} fehlt`);
}

// Fehlerbausteine passen auch zu anderen Booten: gleiche Richtung der Wirkung, nicht dieselbe Stärke
const ANDERE: [string, string[], string, (f: VppLite, b: VppLite) => boolean][] = [
  ['d-vorsegel', ['folkeboot', 'hr352', 'contessa32'], 'langsamer, Vorsegel killt mehr', (f, b) => f.speed < 0.95 * b.speed && faeden(f, 'jib', 'luv', 'killt') > faeden(b, 'jib', 'luv', 'killt')],
  ['d-gross', ['folkeboot', 'fellowship28', 'cruiser2022'], 'langsamer, Groß reißt mehr ab', (f, b) => f.speed < 0.95 * b.speed && faeden(f, 'main', 'lee') > faeden(b, 'main', 'lee') + 0.2],
  ['d-reff', ['hr352', 'contessa32', 'folkeboot'], 'mehr Krängung und Ruder', (f, b) => f.heel > b.heel + 2 && helm(f) > helm(b) + 0.5],
  ['d-ruder', ['hr352', 'fellowship28', 'sunbeam40'], 'mehr Krängung und Ruder', (f, b) => f.heel > b.heel + 2 && helm(f) > helm(b) + 2],
];
for (const [id, boote, was, ok] of ANDERE) for (const boot of boote) {
  if (!dran()) continue;
  const a0 = AUFGABEN.find((x) => x.id === id)!, a: Aufgabe = { ...a0, lage: { ...a0.lage, boot } }, fehler: Fehler = a.diagnose!.fehler;
  const { boat, wind, trims } = lageZustand(a);
  const best = bestwert(a, boat, trims, wind, reffStufen(a, boat));
  const f = mitFehler({ trims: best.r.trims, reff: best.reff }, fehler);
  const b = cloneBoat(boat); b.rig.mainReef = f.reff;
  const r = solveVPP(b, f.trims, wind) as unknown as VppLite;
  console.log(`${id} mit ${boot}: ${kn(best.r.speed)} → ${kn(r.speed)} kn, ${best.r.heel.toFixed(0)} → ${r.heel.toFixed(0)}°, Ruder ${helm(best.r).toFixed(1)} → ${helm(r).toFixed(1)}°`);
  check(ok(r, best.r), `${id} mit ${boot}: ${was}`);
}

check(new Set(AUFGABEN.map((a) => a.id)).size === AUFGABEN.length, 'Aufgaben-IDs doppelt');

// Fortschritt: lesen, kaputten Inhalt verwerfen, Bestes behalten
{
  check(Object.keys(leseFortschritt('{kaputt').aufgaben).length === 0, 'kaputter Fortschritt wird nicht verworfen');
  check(Object.keys(leseFortschritt(null).aufgaben).length === 0, 'leerer Fortschritt');
  check(Object.keys(leseFortschritt('{"v":2,"aufgaben":{"x":{}}}').aufgaben).length === 0, 'fremde Version wird nicht verworfen');
  let f = leseFortschritt(null);
  f = trageEin(f, 'a-genua', { sterne: 3, alleOk: true, prozent: 99.2 }, '2026-12-11');
  f = trageEin(f, 'a-genua', { sterne: 1, alleOk: true, prozent: 93 }, '2026-12-12');
  const e = leseFortschritt(JSON.stringify(f)).aufgaben['a-genua'];
  check(e.sterne === 3 && e.versuche === 2 && e.beste === 99 && e.zuletzt === '2026-12-12', 'Fortschritt behält Bestes nicht');
}

console.log(`Aufgaben: ${checks - fails}/${checks} Prüfungen bestanden`);
if (fails) process.exit(1);
