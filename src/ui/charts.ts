import type { PolarPoint } from '../physics/vpp';

const TWS_COLORS: Record<number, string> = { 6: '#5b8cff', 10: '#33e1ff', 15: '#3dff8b', 20: '#ffd23f', 25: '#ff7a2f' };

function setup(canvas: HTMLCanvasElement): [CanvasRenderingContext2D, number, number] {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
  const c = canvas.getContext('2d')!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  return [c, w, h];
}

export function drawPolar(canvas: HTMLCanvasElement, pts: PolarPoint[], current: { twa: number; speed: number } | null, compare?: PolarPoint[]) {
  const [c, w, h] = setup(canvas);
  const cx = 24, cy = h / 2;
  const R = Math.min(w - 40, h / 2 - 14);
  const maxV = Math.max(4, ...pts.map((p) => p.speed), ...(compare ?? []).map((p) => p.speed), current?.speed ?? 0) * 1.08;
  const step = maxV > 9 ? 2 : 1;
  c.strokeStyle = 'rgba(160,200,240,0.18)';
  c.fillStyle = 'rgba(200,225,255,0.55)';
  c.font = '9px Inter, system-ui, sans-serif';
  c.lineWidth = 1;
  for (let v = step; v <= maxV; v += step) {
    const r = (v / maxV) * R;
    c.beginPath(); c.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2); c.stroke();
    c.fillText(`${v}`, cx + 2, cy - r - 2);
  }
  for (let a = 0; a <= 180; a += 30) {
    const ar = (a * Math.PI) / 180;
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.sin(ar) * R, cy - Math.cos(ar) * R); c.stroke();
    c.fillText(`${a}°`, cx + Math.sin(ar) * (R + 8) - 6, cy - Math.cos(ar) * (R + 8) + 3);
  }
  const draw = (list: PolarPoint[], dashed: boolean) => {
    const byTws = new Map<number, PolarPoint[]>();
    for (const p of list) { if (!byTws.has(p.tws)) byTws.set(p.tws, []); byTws.get(p.tws)!.push(p); }
    for (const [tws, ps] of byTws) {
      ps.sort((a, b) => a.twa - b.twa);
      c.strokeStyle = TWS_COLORS[tws] ?? '#fff';
      c.lineWidth = dashed ? 1.2 : 2;
      c.setLineDash(dashed ? [4, 4] : []);
      c.beginPath();
      ps.forEach((p, i) => {
        const ar = (p.twa * Math.PI) / 180;
        const r = (p.speed / maxV) * R;
        const x = cx + Math.sin(ar) * r, y = cy - Math.cos(ar) * r;
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      });
      c.stroke();
      c.setLineDash([]);
      if (!dashed) {
        // beste VMG am Wind / vor dem Wind
        let bu = ps[0], bd = ps[0];
        for (const p of ps) {
          const v = p.speed * Math.cos((p.twa * Math.PI) / 180);
          if (v > bu.speed * Math.cos((bu.twa * Math.PI) / 180)) bu = p;
          if (v < bd.speed * Math.cos((bd.twa * Math.PI) / 180)) bd = p;
        }
        for (const p of [bu, bd]) {
          const ar = (p.twa * Math.PI) / 180, r = (p.speed / maxV) * R;
          c.fillStyle = TWS_COLORS[tws] ?? '#fff';
          c.beginPath(); c.arc(cx + Math.sin(ar) * r, cy - Math.cos(ar) * r, 3, 0, Math.PI * 2); c.fill();
        }
      }
    }
  };
  if (compare) draw(compare, true);
  draw(pts, false);
  if (current) {
    const ar = (current.twa * Math.PI) / 180, r = (current.speed / maxV) * R;
    c.fillStyle = '#ffffff';
    c.shadowColor = '#33e1ff'; c.shadowBlur = 10;
    c.beginPath(); c.arc(cx + Math.sin(ar) * r, cy - Math.cos(ar) * r, 4.5, 0, Math.PI * 2); c.fill();
    c.shadowBlur = 0;
  }
  // Legende
  let ly = 12;
  c.font = '600 10px Inter, system-ui, sans-serif';
  const present = [...new Set(pts.map((p) => p.tws))].sort((a, b) => a - b);
  for (const t of present) {
    c.fillStyle = TWS_COLORS[t] ?? '#fff';
    c.fillText(`${t} kn`, w - 44, ly);
    ly += 13;
  }
  c.fillStyle = 'rgba(200,225,255,0.55)';
  c.font = '9px Inter, system-ui, sans-serif';
  c.fillText('Fahrt (kn) über wahrem Windwinkel', w - 175, h - 4);
}

/** Stabilitätskurve: aufrichtendes Moment über Krängung, mit aktuellem krängenden Moment. */
export function drawStability(canvas: HTMLCanvasElement, rm: (deg: number) => number, heel: number, heelMoment: number) {
  const [c, w, h] = setup(canvas);
  const pad = 26;
  const xs = Array.from({ length: 91 }, (_, i) => i);
  const vals = xs.map((x) => rm(x));
  const maxM = Math.max(...vals, heelMoment) * 1.1 || 1;
  const X = (d: number) => pad + (d / 90) * (w - pad - 8);
  const Y = (m: number) => h - pad + 4 - (m / maxM) * (h - pad - 10);
  c.strokeStyle = 'rgba(160,200,240,0.2)';
  c.fillStyle = 'rgba(200,225,255,0.6)';
  c.font = '9px Inter, system-ui, sans-serif';
  for (let d = 0; d <= 90; d += 15) {
    c.beginPath(); c.moveTo(X(d), Y(0)); c.lineTo(X(d), Y(maxM)); c.stroke();
    c.fillText(`${d}°`, X(d) - 6, h - 8);
  }
  c.beginPath(); c.moveTo(X(0), Y(0)); c.lineTo(X(90), Y(0)); c.stroke();
  c.strokeStyle = '#3dff8b';
  c.lineWidth = 2;
  c.beginPath();
  xs.forEach((x, i) => (i ? c.lineTo(X(x), Y(vals[i])) : c.moveTo(X(x), Y(vals[i]))));
  c.stroke();
  // krängendes Moment (näherungsweise ∝ cos²)
  c.strokeStyle = '#ff4d6d';
  c.setLineDash([4, 3]);
  c.beginPath();
  const cosH = Math.cos((heel * Math.PI) / 180) ** 2 || 1;
  xs.forEach((x, i) => {
    const m = (heelMoment * Math.cos((x * Math.PI) / 180) ** 2) / cosH;
    if (i) c.lineTo(X(x), Y(m)); else c.moveTo(X(x), Y(m));
  });
  c.stroke();
  c.setLineDash([]);
  c.fillStyle = '#fff';
  c.beginPath(); c.arc(X(heel), Y(rm(heel)), 4, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#3dff8b'; c.fillText('aufrichtend', pad + 4, 12);
  c.fillStyle = '#ff4d6d'; c.fillText('krängend', pad + 70, 12);
  c.fillStyle = 'rgba(200,225,255,0.6)'; c.fillText(`kN·m (max ${(maxM / 1000).toFixed(1)})`, w - 92, 12);
}

export function bars(rows: { label: string; value: number; color: string; note?: string }[], unit = 'N'): string {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return rows.map((r) => {
    const w = (Math.abs(r.value) / max) * 100;
    const neg = r.value < 0;
    return `<div class="bar"><span class="bl">${r.label}</span><span class="bt"><i style="width:${w}%;background:${r.color};${neg ? 'opacity:.55' : ''}"></i></span><span class="bv">${neg ? '−' : ''}${Math.abs(r.value) >= 1000 ? (Math.abs(r.value) / 1000).toFixed(2) + ' k' : Math.round(Math.abs(r.value)) + ' '}${unit}${r.note ? ` <em>${r.note}</em>` : ''}</span></div>`;
  }).join('');
}
