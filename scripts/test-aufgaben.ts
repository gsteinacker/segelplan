// Selbsttest der Aufgaben im Segelplan (Teil von `npm test`): Jede Aufgabe muss beim Start ihr Ziel verfehlen
// und mit dem besten Trimm (wie „Perfekter Trimm“ in der App, mit den Grenzen der Aufgabe) erreichen –
// sonst ist sie kaputt oder trivial. Dazu Bewertung und Fortschritt.

import { dran } from './teilen';
import { cloneBoat } from '../src/model/boats';
import { bestTrim, solveVPP, trimScore } from '../src/physics/vpp';
import type { VppLite } from '../src/physics/protocol';
import { AUFGABEN, bestwertWind, bewerte, grenzenFuer, kursStufen, lageZustand, leseFortschritt, pruefeZiel, reffStufen, trageEin } from '../src/ui/aufgaben';
import { LESSONS } from '../src/ui/lessons';

let fails = 0, checks = 0;
const check = (ok: boolean, msg: string) => { checks++; if (!ok) { fails++; console.log('  ✗ ' + msg); } };
const kn = (v: number) => (v / 0.5144).toFixed(2);

for (const a of AUFGABEN) {
  if (!dran()) continue;
  const t0 = Date.now();
  const { boat, wind, trims } = lageZustand(a);
  const g = grenzenFuer(a, boat);
  const start = solveVPP(boat, trims, wind) as unknown as VppLite;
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
