// Verkehrstrennungsgebiete in der Nachbesprechung: Regel 10 KVR (COLREGs), vereinfacht geprüft am wahren Track.
// Ein Einbahnweg gilt als befahren bis 1,5 sm neben seiner Mittellinie (Modell – die Wege der Deutschen Bucht sind
// rund 3 bis 4 sm breit).
import type { Projection, Tss } from './chart';

type V = [number, number];
const adiff = (a: number, b: number) => ((a - b + 540) % 360) - 180;

function inPoly(q: V, poly: V[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > q[1]) !== (yj > q[1]) && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Hinweise zu Regel 10 für den Track (Kartenmillimeter, chronologisch) */
export function checkTss(tss: Tss[], P: Projection, track: V[]): string[] {
  const pts = (t: Tss): V[] => { const o: V[] = []; for (let i = 0; i < t.pts.length; i += 2) o.push([P.x(t.pts[i]), P.y(t.pts[i + 1])]); return o; };
  const zones = tss.filter((t) => t.type === 'zone').map(pts);
  const lanes = tss.filter((t) => t.type === 'lane').map(pts);
  let zone = false, against = false, oblique = false, along = false, crossed = false;
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1], b = track[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.3) continue;
    if (zones.some((z) => inPoly(b, z))) zone = true;
    const head = (Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180) / Math.PI;
    const mm = P.mmPerNm(b[1]);
    for (const l of lanes) {
      // nächster Abschnitt der Mittellinie
      let best = Infinity, dir = 0;
      for (let k = 1; k < l.length; k++) {
        const [px, py] = l[k - 1], [qx, qy] = l[k], dx = qx - px, dy = qy - py, L2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((b[0] - px) * dx + (b[1] - py) * dy) / L2)), d = Math.hypot(px + t * dx - b[0], py + t * dy - b[1]);
        if (d < best) { best = d; dir = (Math.atan2(dx, -dy) * 180) / Math.PI; }
      }
      if (best / mm > 1.5) continue;
      const rel = Math.abs(adiff(head, dir));
      if (rel > 120) against = true;
      else if (rel <= 30) along = true;
      else { crossed = true; if (Math.abs(rel - 90) > 20) oblique = true; }
    }
  }
  const out: string[] = [];
  if (zone) out.push('Regel 10 (Verkehrstrennungsgebiete): Du bist durch eine Trennzone gefahren. Trennzonen sind freizuhalten – außer zum Queren oder im Notfall.');
  if (against) out.push('Regel 10: Du bist in einem Einbahnweg gegen die allgemeine Verkehrsrichtung gefahren – „Geisterfahrer“. Im Einbahnweg nur in Pfeilrichtung, sonst den Weg meiden.');
  if (oblique) out.push('Regel 10: Einen Einbahnweg möglichst nicht queren – wenn doch, mit der Vorausrichtung (Kurs durchs Wasser) möglichst rechtwinklig zur Verkehrsrichtung. Dein Kurs war deutlich schräg.');
  else if (crossed && !against) out.push('Einbahnweg rechtwinklig gequert – so verlangt es Regel 10.');
  if (along && !against && !zone) out.push('Im Einbahnweg in der Verkehrsrichtung gefahren – richtig nach Regel 10. Kleinfahrzeuge unter 20 m nutzen sonst besser die Küstenverkehrszone und behindern keine Maschinenfahrzeuge im Weg.');
  return out;
}
