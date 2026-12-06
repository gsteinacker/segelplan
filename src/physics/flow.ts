import type { V3 } from '../model/types';
import type { AeroResult, FlowContext } from './aero';
import { horseshoeVel } from './vlm';

const CORE2 = 0.25 * 0.25;

export function velocityAt(ctx: FlowContext, x: number, y: number, z: number, out: number[]): void {
  ctx.wind(Math.max(0.3, y), out);
  const v = [0, 0, 0];
  const { panels, gamma } = ctx;
  for (let j = 0; j < panels.length; j++) {
    v[0] = 0; v[1] = 0; v[2] = 0;
    horseshoeVel(x, y, z, panels[j], CORE2, true, v);
    out[0] += gamma[j] * v[0]; out[1] += gamma[j] * v[1]; out[2] += gamma[j] * v[2];
  }
}

export interface Streamline {
  pts: Float32Array;   // xyz
  speed: Float32Array; // |V| / V∞
  kind: 'slice' | 'tip';
}

export interface FlowOptions {
  height: number;       // Schnitthöhe über Wasser
  lines: number;
  extent: number;       // halbe Breite des Saatbereichs
  length: number;       // Länge der Stromlinien
  tips: boolean;
  center: V3;
}

/** Stromlinien in einer horizontalen Ebene plus optional Randwirbel an Kopf und Fuß. */
export function traceFlow(aero: AeroResult, ctx: FlowContext, o: FlowOptions): Streamline[] {
  const out: Streamline[] = [];
  const w = aero.windDir;
  const perp: V3 = [-w[2], 0, w[0]];
  const v = [0, 0, 0];
  const ref = [0, 0, 0];
  const step = 0.18;
  const trace = (seed: V3, kind: Streamline['kind'], maxSteps: number) => {
    const pts: number[] = [];
    const sp: number[] = [];
    let [x, y, z] = seed;
    for (let s = 0; s < maxSteps; s++) {
      velocityAt(ctx, x, y, z, v);
      ctx.wind(Math.max(0.3, y), ref);
      const U = Math.hypot(v[0], v[1], v[2]) || 1e-6;
      const U0 = Math.hypot(ref[0], ref[1], ref[2]) || 1e-6;
      pts.push(x, y, z);
      sp.push(U / U0);
      // RK2
      const hx = x + (v[0] / U) * step * 0.5, hy = y + (v[1] / U) * step * 0.5, hz = z + (v[2] / U) * step * 0.5;
      velocityAt(ctx, hx, hy, hz, v);
      const U2 = Math.hypot(v[0], v[1], v[2]) || 1e-6;
      x += (v[0] / U2) * step; y += (v[1] / U2) * step; z += (v[2] / U2) * step;
      if (y < 0.05) y = 0.05;
    }
    out.push({ pts: new Float32Array(pts), speed: new Float32Array(sp), kind });
  };
  const steps = Math.round(o.length / step);
  for (let i = 0; i < o.lines; i++) {
    const u = -1 + (2 * i) / Math.max(1, o.lines - 1);
    const t = Math.sign(u) * Math.pow(Math.abs(u), 1.6); // dichter in der Mitte
    const seed: V3 = [
      o.center[0] - w[0] * o.length * 0.45 + perp[0] * t * o.extent,
      o.height,
      o.center[2] - w[2] * o.length * 0.45 + perp[2] * t * o.extent,
    ];
    trace(seed, 'slice', steps);
  }
  if (o.tips) {
    // Saat um die Hinterkante am Kopf und Fuß jedes Segels
    const bySail = new Map<number, typeof ctx.panels>();
    for (const p of ctx.panels) {
      if (!bySail.has(p.sail)) bySail.set(p.sail, []);
      bySail.get(p.sail)!.push(p);
    }
    for (const ps of bySail.values()) {
      const maxStrip = Math.max(...ps.map((p) => p.strip));
      const maxChord = Math.max(...ps.map((p) => p.chord));
      const head = ps.find((p) => p.strip === maxStrip && p.chord === maxChord)!;
      const foot = ps.find((p) => p.strip === 0 && p.chord === maxChord)!;
      for (const [p, end] of [[head, 'b'], [foot, 'a']] as const) {
        const te = p.legs[p.legs.length - 1];
        const base: V3 = end === 'b' ? [te.ax, te.ay, te.az] : [p.legs[0].bx, p.legs[0].by, p.legs[0].bz];
        for (let k = 0; k < 4; k++) {
          const ang = (k / 4) * Math.PI * 2;
          const r = 0.45;
          trace([base[0] - w[0] * 0.3, base[1] + Math.cos(ang) * r, base[2] + Math.sin(ang) * r * perp[2] + Math.sin(ang) * r * perp[0] * 0], 'tip', Math.round(steps * 0.45));
        }
      }
    }
  }
  return out;
}

export interface SliceField {
  n: number;
  x0: number; z0: number; size: number; height: number;
  ratio: Float32Array; // |V| / V∞ je Gitterpunkt (Zeile = z, Spalte = x)
}

/** Geschwindigkeitsfeld in einer horizontalen Schnittebene (für die Druckfeld-Darstellung). */
export function sliceField(ctx: FlowContext, height: number, size: number, n: number, cx = 0, cz = 0): SliceField {
  const ratio = new Float32Array(n * n);
  const v = [0, 0, 0], ref = [0, 0, 0];
  const x0 = cx - size / 2, z0 = cz - size / 2;
  ctx.wind(Math.max(0.3, height), ref);
  const U0 = Math.hypot(ref[0], ref[1], ref[2]) || 1e-6;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = x0 + (i / (n - 1)) * size, z = z0 + (j / (n - 1)) * size;
      velocityAt(ctx, x, height, z, v);
      ratio[j * n + i] = Math.hypot(v[0], v[1], v[2]) / U0;
    }
  }
  return { n, x0, z0, size, height, ratio };
}
