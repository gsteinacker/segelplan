/// <reference lib="webworker" />
import { buildRig } from '../model/rig';
import { computeAero } from './aero';
import { sliceField, traceFlow } from './flow';
import type { FromWorker, ToWorker, VppLite } from './protocol';
import { heuristicTrims, optimizeTrim, polarPoint, solveVPP, type VppResult } from './vpp';

const ctx = self as unknown as DedicatedWorkerGlobalScope;
let cancelPolar = 0;

function lite(r: VppResult): VppLite {
  const { flow: _flow, ...aero } = r.aero;
  return { aero, hydro: r.hydro, res: r.res, speed: r.speed, heel: r.heel, vmg: r.vmg, rightingMoment: r.rightingMoment, heelMomentTotal: r.heelMomentTotal, converged: r.converged, trims: r.trims };
}

const post = (m: FromWorker) => ctx.postMessage(m);

ctx.onmessage = async (ev: MessageEvent<ToWorker>) => {
  const m = ev.data;
  try {
    switch (m.type) {
      case 'solve': {
        const r = solveVPP(m.boat, m.trims, m.wind);
        post({ id: m.id, type: 'solved', result: lite(r) });
        if (m.flow) {
          const rig = buildRig(m.boat, m.trims);
          const a = computeAero({ boat: m.boat, rig, wind: m.wind, heel: r.heel, speed: r.speed, mesh: { nc: 5, ns: 9 } });
          const L = m.boat.hull.loa;
          const lines = traceFlow(a, a.flow, {
            height: m.flow.height, lines: m.flow.lines, extent: L * 0.75, length: L * 2.6, tips: m.flow.tips,
            center: [0, 0, 0],
          });
          const field = m.flow.field ? sliceField(a.flow, m.flow.height, L * 2.4, 72) : null;
          post({ id: m.id, type: 'flow', lines, field });
        }
        break;
      }
      case 'optimize': {
        let t = m.trims;
        // zwei Startpunkte: aktueller Trimm und Faustregel – der bessere gewinnt
        const a = optimizeTrim(m.boat, t, m.wind);
        const b = optimizeTrim(m.boat, heuristicTrims(m.boat, t, m.wind), m.wind);
        const sa = solveVPP(m.boat, a, m.wind), sb = solveVPP(m.boat, b, m.wind);
        const score = (r: VppResult) => (m.wind.mode === 'windkanal' ? r.aero.drive : r.speed - 0.02 * Math.max(0, r.heel - (m.wind.maxHeel ?? 25)) ** 2);
        t = score(sa) >= score(sb) ? a : b;
        post({ id: m.id, type: 'optimized', trims: t });
        break;
      }
      case 'polar': {
        const my = ++cancelPolar;
        const total = m.tws.length * m.twa.length;
        let done = 0;
        for (const tws of m.tws) {
          for (const twa of m.twa) {
            if (my !== cancelPolar) return;
            const p = polarPoint(m.boat, m.trims, tws, twa, m.crew);
            done++;
            post({ id: m.id, type: 'polarPoint', point: p, done, total });
            await new Promise((r) => setTimeout(r, 0));
          }
        }
        post({ id: m.id, type: 'polarDone' });
        break;
      }
      case 'compare': {
        const results = m.variants.map((v) => {
          let t = v.trims;
          if (v.optimize) {
            const keys = v.optimize === true ? undefined : v.optimize;
            const start = heuristicTrims(v.boat, t, v.wind);
            if (keys) for (const role of Object.keys(start) as (keyof typeof start)[]) {
              for (const k of ['sheet', 'twist', 'camber', 'draft'] as const) if (!keys.includes(k)) start[role][k] = t[role][k];
            }
            const a = optimizeTrim(v.boat, start, v.wind, { keys });
            const b = optimizeTrim(v.boat, t, v.wind, { keys });
            const score = (x: VppResult) => (v.wind.mode === 'windkanal' ? x.aero.drive : x.speed - 0.02 * Math.max(0, x.heel - (v.wind.maxHeel ?? 25)) ** 2);
            t = score(solveVPP(v.boat, a, v.wind)) >= score(solveVPP(v.boat, b, v.wind)) ? a : b;
          }
          return { label: v.label, result: lite(solveVPP(v.boat, t, v.wind)), trims: t };
        });
        post({ id: m.id, type: 'compared', results });
        break;
      }
      case 'cancel':
        cancelPolar++;
        break;
    }
  } catch (e) {
    post({ id: (m as { id: number }).id, type: 'error', message: String((e as Error)?.stack ?? e) });
  }
};
