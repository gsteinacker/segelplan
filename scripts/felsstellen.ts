// Felsstellen der Schären (ADR 0051): Wo man mit dem Bug an den Fels gehen und achtern den Anker werfen kann. Gesucht entlang der Uferlinie
// des Hafenplans, bewertet nach Faustregeln (Modell, keine Seglerangaben): Der Fels steigt gleich am Wasser steil an (dann fällt er meist auch
// unter Wasser steil ab), dort ist blanker Fels statt Wald, Acker oder Haus, davor ist es tief genug und achteraus frei für den Heckanker,
// und der Platz liegt im Schutz vor den vorherrschenden Winden aus West bis Südwest. Die besten, gut auseinanderliegenden Stellen kommen in den Plan.

import { BAUM } from './worldcover';

type P = [number, number];
export interface Felsstelle { x: number; y: number; /** Kurs auf den Fels zu (Grad, mathematisch) */ psiDeg: number; /** 0 … 1 */ wert: number; hang: number; tiefe: number; schutz: number }
interface Plan { bounds: { x0: number; y0: number; x1: number; y1: number }; land: P[][]; buildings: { pts: P[] }[]; stadt?: { pts: P[] }[]; piers: { line?: P[]; pts?: P[] }[]; moles?: { pts: P[] }[] }

const SCHRITT = 5;
/** Faustregeln: so steil (m Anstieg auf den ersten 4 m), so tief 15 m vor dem Fels, so weit (m) von Häusern und Stegen, so weit auseinander */
const HANG = 1.2, TIEFE = 3, ABSTAND = 30, AUSEINANDER = 60, ANKERRAUM = 30;

function imPoly(pts: P[], x: number, y: number) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[i][1] > y) !== (pts[j][1] > y) && x < ((pts[j][0] - pts[i][0]) * (y - pts[i][1])) / (pts[j][1] - pts[i][1]) + pts[i][0]) c = !c;
  return c;
}

/**
 * @param hoehe Boden über dem Wasser (m) an einer Stelle in Hafenkoordinaten (Lantmäteriet)
 * @param klasse Bodenklasse nach ESA WorldCover an einer Stelle (60: kahl, 10: Bäume, 40: Acker, 50: bebaut)
 * @param tiefe Wassertiefe (m) aus dem Tiefenraster des Plans
 */
export function sucheFelsstellen(plan: Plan, hoehe: (x: number, y: number) => number, klasse: (x: number, y: number) => number, tiefe: (x: number, y: number) => number, anzahl = 4): Felsstelle[] {
  // Molen zählen als Land: Sonst liegt ein Steinwall im Weg, den die Uferlinie nicht kennt
  const B = plan.bounds, land = [...plan.land, ...(plan.moles ?? []).map((m) => m.pts)], an = (x: number, y: number) => land.some((p) => imPoly(p, x, y));
  const stoerer: P[] = [...plan.buildings, ...(plan.stadt ?? [])].flatMap((b) => b.pts ?? []).concat(plan.piers.flatMap((p) => p.line ?? p.pts ?? []), (plan.moles ?? []).flatMap((m) => m.pts));
  const frei = (x: number, y: number) => stoerer.every(([a, b]) => Math.abs(a - x) > ABSTAND || Math.abs(b - y) > ABSTAND || Math.hypot(a - x, b - y) > ABSTAND);
  // Windrichtungen, aus denen es weht, und ihr Gewicht: West bis Südwest vorherrschend (Faustregel für Bohuslän im Sommer)
  const richtungen = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8), gewicht = (w: number) => 0.35 + 0.65 * Math.max(0, Math.cos(w - (200 * Math.PI) / 180));
  const offen = (x: number, y: number, w: number) => { for (let d = 10; d <= 1500; d += 10) { const px = x + Math.cos(w) * d, py = y + Math.sin(w) * d; if (px < B.x0 || px > B.x1 || py < B.y0 || py > B.y1) return 1; if (an(px, py)) return d / 1500; } return 1; };
  const kandidaten: Felsstelle[] = [];
  for (const pts of plan.land) for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length], l = Math.hypot(bx - ax, by - ay);
    for (let s = SCHRITT / 2; s < l; s += SCHRITT) {
      const x = ax + ((bx - ax) * s) / l, y = ay + ((by - ay) * s) / l;
      if (x < B.x0 + 40 || x > B.x1 - 40 || y < B.y0 + 40 || y > B.y1 - 40) continue;
      // Normale zum Wasser hin
      let nx = (by - ay) / l, ny = -(bx - ax) / l;
      if (an(x + nx * 2, y + ny * 2)) { nx = -nx; ny = -ny; }
      if (an(x + nx * 2, y + ny * 2) || !an(x - nx * 2, y - ny * 2)) continue;
      const hang = hoehe(x - nx * 4, y - ny * 4) - Math.max(0, hoehe(x + nx * 0.5, y + ny * 0.5));
      if (!(hang >= HANG)) continue;
      const k = klasse(x - nx * 5, y - ny * 5);
      if (k === BAUM || k === 40 || k === 50) continue;
      if (!frei(x, y)) continue;
      // achteraus frei für den Heckanker, und tief genug davor
      if (Array.from({ length: ANKERRAUM / 2 }, (_, i) => 2 + i * 2).some((t) => an(x + nx * t, y + ny * t))) continue;
      const t = tiefe(x + nx * 15, y + ny * 15);
      if (t < TIEFE) continue;
      let auf = 0, summe = 0;
      for (const w of richtungen) { const g = gewicht(w); summe += g; auf += g * offen(x + nx * 3, y + ny * 3, w); }
      const schutz = 1 - auf / summe;
      const wert = Math.min(1, hang / 4) * 0.35 + schutz * 0.5 + Math.min(1, (t - TIEFE) / 4) * 0.15;
      kandidaten.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, psiDeg: Math.round((Math.atan2(-ny, -nx) * 180) / Math.PI), wert: Math.round(wert * 100) / 100, hang: Math.round(hang * 10) / 10, tiefe: Math.round(t * 10) / 10, schutz: Math.round(schutz * 100) / 100 });
    }
  }
  kandidaten.sort((a, b) => b.wert - a.wert);
  const aus: Felsstelle[] = [];
  for (const k of kandidaten) if (aus.length < anzahl && aus.every((q) => Math.hypot(q.x - k.x, q.y - k.y) > AUSEINANDER)) aus.push(k);
  return aus;
}
