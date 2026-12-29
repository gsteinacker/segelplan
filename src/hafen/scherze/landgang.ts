// Jemand holt etwas zu essen: gemeinsamer Ablauf für Annies Kiosk und die übrigen Buden (imbiss.ts). Dazu der Weg an Land, ohne nasse Füße
import type { Spruchbeutel } from '../bier';
import type { Harbor } from '../harbor';
import type { Speise } from './speisen';
import type { Buehne, Scherz } from '../scherze';

export type P = [number, number];
export interface Landgang {
  speise: Pick<Speise, 'form' | 'becher' | 'plop'>;
  /** so lange (s) liegt das Boot fest, bevor jemand losgeht */
  nach: number;
  /** Weg vom Boot zur Bude; null: Von hier geht es nicht */
  weg(b: Buehne): P[] | null;
  /** neu ab der Stelle, an der jemand wirklich an Land gestiegen ist */
  vonHier?(h: Harbor, x: number, y: number): P[] | null;
  los: Spruchbeutel<string>; da: Spruchbeutel<string>; fehlt: Spruchbeutel<(name: string) => string>;
  /** Der Skipper hält dagegen */
  widerspruch?: Spruchbeutel<string>;
  /** losgegangen */
  unterwegs?(): void;
  /** Auf Klick geholt: Klappt es nicht sofort, dann dies statt später noch einmal zu suchen */
  sonst?(): void;
}

export function landgang(g: Landgang): Scherz {
  /** s fest; -1: Das gab es schon */
  let t = 0, ruft = false, uhr = 0, gleich = 0;
  return {
    schritt(b, dt) {
      const m = b.mooring, wer = m.amKiosk;
      if (t >= 0) {
        const bereit = !b.bier && b.festeLeinen >= 2 && b.fahrt < 0.15 && m.crew.length > 0 && m.crew.every((c) => !c.job);
        t = bereit ? t + dt : 0;
        if (t > g.nach) {
          const weg = g.weg(b);
          // Geht es von hier nicht, erst nach einer Weile wieder suchen
          if (!weg) { if (g.sonst) { t = -1; g.sonst(); } else t = g.nach - 5; }
          else if (m.zumKiosk(weg, g.vonHier && ((x, y) => g.vonHier!(m.h, x, y)))) { t = -1; ruft = true; b.traegt(g.speise); }
        }
        if (t >= 0 && g.sonst && (uhr += dt) > 3) { t = -1; g.sonst(); }
      }
      // Erst rufen, wenn der Schritt an Land geklappt hat
      if (ruft && wer && !wer.aboard) { ruft = false; b.crewSagt(wer.name, g.los.zieh()); g.unterwegs?.(); gleich = g.widerspruch ? 2.2 : 0; }
      if (gleich > 0 && (gleich -= dt) <= 0) b.skipperSagt(g.widerspruch!.zieh());
      if (m.hotdogs) { b.crewSagt(m.hotdogs, g.da.zieh()); m.hotdogs = null; b.hotdogs(); }
    },
    haeltFest(b) {
      const weg = b.mooring.amKiosk;
      if (!weg) return false;
      const wer = b.mooring.crew.find((c) => c !== weg), text = g.fehlt.zieh()(weg.name);
      if (wer) b.crewSagt(wer.name, text); else b.skipperSagt(text);
      return true;
    },
  };
}

/** Raster (m), Umkreis (m) und die breiteste Fuge zwischen Steg und Land, über die noch jemand steigt (Zellen) */
const ZELLE = 0.75, UMKREIS = 75, FUGE = 2;
/** So weit (m) soll die Bude mindestens weg sein */
const MINDESTENS = 12;

/** Weg über Stege und Land von x, y (höchstens `nah` m vom Ufer entfernt) zur nächsten Hausecke, sonst so weit wie möglich; oder zu `ziel`.
 *  null: kein Steg in der Nähe oder kein Weg. Breitensuche in einem Raster, einmal je Landgang */
export function wegAnLand(h: Harbor, x: number, y: number, nah: number, ziel?: P): P[] | null {
  const n = Math.ceil((2 * UMKREIS) / ZELLE), x0 = x - UMKREIS, y0 = y - UMKREIS, karte = new Uint8Array(n * n);
  const mitte = (i: number): P => [x0 + ((i % n) + 0.5) * ZELLE, y0 + (Math.floor(i / n) + 0.5) * ZELLE];
  /** Vieleck zeilenweise füllen */
  const fuelle = (pts: P[], wert: number) => {
    for (let r = 0; r < n; r++) {
      const cy = y0 + (r + 0.5) * ZELLE, s: number[] = [];
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [ax, ay] = pts[i], [bx, by] = pts[j]; if (ay > cy !== by > cy) s.push(((bx - ax) * (cy - ay)) / (by - ay) + ax); }
      s.sort((p, q) => p - q);
      for (let k = 0; k + 1 < s.length; k += 2) for (let c = Math.max(0, Math.ceil((s[k] - x0) / ZELLE - 0.5)); c < n && x0 + (c + 0.5) * ZELLE < s[k + 1]; c++) karte[r * n + c] = wert;
    }
  };
  for (const a of h.areas) if (a.kind === 'land') fuelle(a.pts, 1);
  for (const a of h.areas) if (a.kind !== 'land') fuelle(a.pts, 2);
  for (const b of [...h.buildings, ...(h.stadt ?? [])]) if (b.pts && b.x1 > x0 && b.x0 < x + UMKREIS && b.y1 > y0 && b.y0 < y + UMKREIS) fuelle(b.pts, 3);
  const frei = (i: number) => karte[i] === 1 || karte[i] === 2;

  let start = -1, best = nah;
  for (let i = 0; i < n * n; i++) if (frei(i)) { const [cx, cy] = mitte(i), d = Math.hypot(cx - x, cy - y); if (d < best) { best = d; start = i; } }
  if (start < 0) return null;
  const von = new Int32Array(n * n).fill(-1), weit = new Float32Array(n * n), reihe = [start]; von[start] = start;
  let ende = -1, fern = -1, steg = start, naechst = Infinity;
  for (let q = 0; q < reihe.length; q++) {
    const i = reihe[q], c = i % n, r = Math.floor(i / n);
    let haus = false;
    for (let dr = -FUGE; dr <= FUGE; dr++) for (let dc = -FUGE; dc <= FUGE; dc++) {
      const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= n || rr >= n) continue;
      const k = rr * n + cc;
      if (karte[k] === 3) haus = true;
      // Weite Schritte nur über eine Fuge, nicht um eine Hausecke
      if (von[k] >= 0 || !frei(k) || (Math.max(Math.abs(dr), Math.abs(dc)) > 1 && karte[(r + Math.round(dr / 2)) * n + c + Math.round(dc / 2)] === 3)) continue;
      von[k] = i; weit[k] = weit[i] + Math.hypot(dc, dr) * ZELLE; reihe.push(k);
    }
    if (weit[i] > weit[steg]) steg = i;
    if (karte[i] !== 1) continue;
    if (ziel) { const [cx, cy] = mitte(i), d = Math.hypot(cx - ziel[0], cy - ziel[1]); if (d < naechst) { naechst = d; ende = i; } continue; }
    if (weit[i] >= MINDESTENS) { if (haus) { ende = i; break; } if (fern < 0 || weit[i] > weit[fern]) fern = i; }
  }
  // Langer Marinasteg, das Land liegt außerhalb des Rasters: den Steg entlang, bis niemand mehr zu sehen ist
  if (ende < 0) ende = fern >= 0 ? fern : weit[steg] > 30 ? steg : -1;
  if (ende < 0) return null;

  // Rückwärts einsammeln, dann alles weglassen, was auf gerader Strecke über begehbaren Boden liegt
  const kette: number[] = [ende]; while (kette[kette.length - 1] !== start) kette.push(von[kette[kette.length - 1]]);
  kette.reverse();
  const sicht = (a: number, b: number) => {
    const ac = a % n, ar = Math.floor(a / n), dc = (b % n) - ac, dr = Math.floor(b / n) - ar, m = Math.max(Math.abs(dc), Math.abs(dr));
    for (let k = 1; k < m; k++) if (!frei(Math.round(ar + (dr * k) / m) * n + Math.round(ac + (dc * k) / m))) return false;
    return true;
  };
  const weg: P[] = [mitte(start)];
  for (let i = 0; i < kette.length - 1;) { let j = i + 1; for (let k = i + 2; k < kette.length && k - i < 120; k++) if (sicht(kette[i], kette[k])) j = k; weg.push(mitte(kette[j])); i = j; }
  return weg;
}
