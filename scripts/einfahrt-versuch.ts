// Versuch zum Seegang (docs/plaene/hafenkino-seegang.md, Stufe 3): Boot läuft vor der See durch die Einfahrt des Übungshafens.
// Vergleicht Gieren, Ruder und Fahrt vor und hinter der Mole. Aufruf: npx tsx scripts/einfahrt-versuch.ts
import { cloneBoat, findBoat, HARBOR_BOATS } from '../src/model/boats';
import { buildManeuverParams, initialState, KN, RUDDER_MAX, step } from '../src/physics/maneuver';
import { molenSchutz, seegang, seeWellen, type Seegang } from '../src/physics/seegang';
import { ENTRANCE_Y, UEBUNG_MOLE } from '../src/hafen/harbor';

export interface Abschnitt { gier: number; kurs: number; ruder: number; fahrt: [number, number]; hub: number }
/** steuert: Rudergänger hält Kurs Nord auf der Mittellinie; sonst bleibt das Ruder mittschiffs. Je Abschnitt größte Werte */
export function einfahrt(bootId: string, hoehe: number, nachDeg: number, kn: number, o: { steuert?: boolean; phase?: number; dt?: number } = {}) {
  const p = buildManeuverParams(cloneBoat(findBoat(bootId, HARBOR_BOATS)!));
  const see: Seegang | null = hoehe ? { hoehe, nach: ((90 - nachDeg) * Math.PI) / 180, mole: UEBUNG_MOLE } : null;
  const s = initialState(0, ENTRANCE_Y - 110, Math.PI / 2), dt = o.dt ?? 1 / 60;
  s.u = kn * KN;
  const neu = (): Abschnitt => ({ gier: 0, kurs: 0, ruder: 0, fahrt: [99, 0], hub: 0 });
  const vor = neu(), innen = neu();
  let quer = 0, schub = 0.3;
  for (let t = 0; t < 130 && s.y < -10; t += dt) {
    const err = Math.PI / 2 - s.psi, ab = s.x;
    // Kurs halten und sachte zur Mittellinie zurück
    const ruder = o.steuert === false ? 0 : Math.max(-RUDDER_MAX, Math.min(RUDDER_MAX, 1.8 * (err + 0.03 * ab) - 2.5 * s.r));
    schub = Math.max(0, Math.min(1, schub + 0.1 * (kn * KN - s.u) * dt));
    const an = see ? seegang(see, t + (o.phase ?? 0)) : undefined;
    step(p, s, { throttle: schub, rudder: ruder }, { windSpeed: 0, windFrom: 0, current: [0, 0], wellen: an }, [], dt, [], []);
    const a = s.y < ENTRANCE_Y - 10 ? vor : s.y > ENTRANCE_Y + 20 ? innen : null;
    if (Math.abs(s.y - ENTRANCE_Y) < 8) quer = Math.max(quer, Math.abs(s.x));
    if (!a || t < 8) continue;
    a.gier = Math.max(a.gier, (Math.abs(s.r) * 180) / Math.PI); a.kurs = Math.max(a.kurs, (Math.abs(err) * 180) / Math.PI);
    a.ruder = Math.max(a.ruder, (Math.abs(s.rudder) * 180) / Math.PI); a.fahrt = [Math.min(a.fahrt[0], s.u / KN), Math.max(a.fahrt[1], s.u / KN)];
    a.hub = Math.max(a.hub, Math.abs(an?.(s.x, s.y, 0).h ?? 0));
  }
  return { vor, innen, quer };
}

const RICHTUNG = +(process.argv[2] ?? 20);
if (process.argv[1]?.endsWith('einfahrt-versuch.ts')) {
  const f = (n: number, d = 1) => n.toFixed(d).padStart(5);
  for (const hoehe of [0.6, 0.9, 1.2]) {
    const s: Seegang = { hoehe, nach: ((90 - RICHTUNG) * Math.PI) / 180, mole: UEBUNG_MOLE }, w = seeWellen(s);
    console.log(`Hs ${hoehe} m: ${w.map((q) => `${((2 * Math.PI) / q.k).toFixed(0)} m/${((2 * Math.PI) / q.omega).toFixed(1)} s/${(2 * q.a).toFixed(2)} m`).join(', ')}`);
    for (const [n, x, y] of [['Einfahrt', 0, -62], ['30 m dahinter', 0, -30], ['Mitte', 0, -5], ['Westbecken', -48, -20], ['Ostbecken', 45, -20], ['Kai-Lücke', 28, 28]] as const) {
      console.log(`   ${n.padEnd(14)} ${(100 * Math.sqrt(w.reduce((a, q) => a + (q.a * molenSchutz(s.mole, q, x, y)) ** 2, 0) / w.reduce((a, q) => a + q.a ** 2, 0))).toFixed(0)} % der Höhe`);
    }
  }
  const mittel = (boot: string, h: number, kn: number, steuert: boolean) => {
    const r = Array.from({ length: 8 }, (_, i) => einfahrt(boot, h, RICHTUNG, kn, { steuert, phase: i * 7.3 }));
    const m = (k: (q: typeof r[0]) => number) => r.reduce((a, q) => a + k(q), 0) / r.length;
    return `Gier ${f(m((q) => q.vor.gier))} → ${f(m((q) => q.innen.gier))} °/s  Kurs ±${f(m((q) => q.vor.kurs))} → ${f(m((q) => q.innen.kurs))}°  Ruder ${f(m((q) => q.vor.ruder), 0)} → ${f(m((q) => q.innen.ruder), 0)}°  Fahrt ${f(m((q) => q.vor.fahrt[0]))}–${f(m((q) => q.vor.fahrt[1]))} kn  quer in der Einfahrt ${f(m((q) => q.quer))} m`;
  };
  for (const boot of ['hr352', 'contessa32', 'cruiser2022', 'motorkreuzer34']) for (const h of [0, 0.6, 0.9, 1.2]) for (const kn of h === 0.9 ? [3, 5] : [5]) console.log(`${boot.padEnd(14)} Hs ${h} ${kn} kn: ${mittel(boot, h, kn, true)}`);
  console.log('Ruder fest mittschiffs:'); for (const boot of ['hr352', 'cruiser2022']) console.log(`${boot} Hs 0.9 5 kn: ${mittel(boot, 0.9, 5, false)}`);
}
