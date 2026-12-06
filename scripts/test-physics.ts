import { BOATS, cloneBoat } from '../src/model/boats';
import { buildRig, DEFAULT_TRIMS, type SailGeom } from '../src/model/rig';
import { computeAero, KN } from '../src/physics/aero';
import { solveVPP, heuristicTrims, optimizeTrim } from '../src/physics/vpp';
import type { WindState } from '../src/model/types';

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
  if (res0.speed < 0.75 * res.speed) { console.log(`   ABWEICHUNG: Schätzung nur ${f((100 * res0.speed) / res.speed, 0)} % der optimierten Fahrt`); process.exitCode = 1; }
  console.log(`   R: rf ${f(res.res!.rf, 0)} rr ${f(res.res!.rr, 0)} ri ${f(res.res!.ri, 0)} rud ${f(res.res!.rRudder, 0)}  GM=${f(res.hydro.gm, 2)}`);
}

// 3) Auguste von Orust gegen die Törnberichte (auguste-von-orust.de)
{
  const aug = cloneBoat(BOATS.find((b) => b.id === 'vindo50ketch')!);
  aug.rig.hidden = ['main'];
  aug.rig.headsailOverlap = 1.2;
  const w: WindState = { mode: 'segeln', tws: 25, twa: 55, aws: 0, awa: 0, crew: 0, maxHeel: 40 };
  const r = solveVPP(aug, optimizeTrim(aug, heuristicTrims(aug, DEFAULT_TRIMS, w), w), w);
  const ok = r.heel >= 22 && r.heel <= 34 && r.speed / KN > 6;
  console.log(`Auguste, Genua 2 + Besan, Böe 6 Bft: ${(r.speed / KN).toFixed(1)} kn, ${r.heel.toFixed(0)}° (Bericht: 25–30°, > 6 kn) ${ok ? 'OK' : 'ABWEICHUNG'}`);
  if (!ok) process.exitCode = 1;
}

// 4) Manövriermodell (Hafen): Plausibilität für alle Boote
{
  const { buildManeuverParams, initialState, step } = await import('../src/physics/maneuver');
  const calm = { windSpeed: 0, windFrom: 0, current: [0, 0] as [number, number] };
  for (const b of BOATS) {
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
      [`Vollgas ${full.toFixed(1)} kn (4–8)`, full > 4 && full < 8],
      [`Drehkreisradius ${radius.toFixed(1)} m (0,3–1,5 LüA)`, radius > 0.3 * b.hull.loa && radius < 1.5 * b.hull.loa],
      [`Radeffekt achteraus ${(walk.psi * 180 / Math.PI).toFixed(0)}° (Bug nach Stb)`, walk.psi < -0.02],
      [`Wind quer: Bug fällt ab ${(wind.psi * 180 / Math.PI).toFixed(0)}°`, wind.psi > 0.05],
    ];
    const bad = checks.filter(([, ok]) => !ok);
    console.log(`Hafen ${b.name}: ${checks.map(([t]) => t).join(', ')} ${bad.length ? 'ABWEICHUNG' : 'OK'}`);
    if (bad.length) process.exitCode = 1;
  }
}
