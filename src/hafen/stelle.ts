import { boatPoly, type Harbor } from './harbor';
import { istWasser, pointIn } from './kai';
import type { BoatPreset } from '../model/types';
import type { Zeit } from '../view/tageszeit';

// „Stelle merken“: Hafen, Boot, Ort, Kurs, Fahrt, Wind und ein Name stehen in der Adresse und lassen sich als Link teilen.
// Alles steckt im Link selbst; eigene Stellen merkt sich nur der Browser. Leinen, Crew und Gashebel gehören nicht dazu.

export interface Stelle {
  name: string; hafen: string; boot: string;
  /** Ort im Hafenplan (m, x Ost, y Nord), Kurs rechtweisend (°), Fahrt voraus (kn, achteraus negativ) */
  x: number; y: number; kurs: number; kn: number;
  windKn: number; windAus: number;
  segel: boolean;
  /** Belegung des Hafens wie in der Adresse, wenn nicht die Voreinstellung */
  belegung?: string;
  /** Tageszeit, wenn nicht die Voreinstellung */
  zeit?: Zeit;
}

const NAME_MAX = 40, FELDER = ['stelle', 'wind', 'segel', 'name'] as const;
const zahl = (s: string | undefined) => (s === undefined || s.trim() === '' ? NaN : Number(s));
const klemme = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const r1 = (v: number) => Math.round(v * 10) / 10;
export const kursAusPsi = (psi: number) => ((Math.round(90 - (psi * 180) / Math.PI) % 360) + 360) % 360;
export const psiAusKurs = (kurs: number) => ((90 - kurs) * Math.PI) / 180;
export const saubererName = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);

/** Stelle aus der Adresse; unvollständige oder unsinnige Angaben: null. Werte aus fremden Links werden auf Übliches begrenzt */
export function ausAdresse(p: URLSearchParams, hafen: string, boot: string): Stelle | null {
  const [x, y, kurs, kn = 0] = (p.get('stelle') ?? '').split(',').map(zahl);
  if (![x, y, kurs, kn].every(Number.isFinite) || Math.abs(x) > 20000 || Math.abs(y) > 20000) return null;
  const [windKn, windAus] = (p.get('wind') ?? '').split(',').map(zahl), wind = Number.isFinite(windKn) && Number.isFinite(windAus);
  return {
    name: saubererName(p.get('name') ?? ''), hafen, boot, x, y, kurs: ((kurs % 360) + 360) % 360, kn: klemme(kn, -3, 9),
    windKn: wind ? klemme(Math.round(windKn), 0, 30) : 8, windAus: wind ? ((windAus % 360) + 360) % 360 : 270, segel: p.get('segel') === '1',
  };
}

/** Stelle in die Adresse schreiben (null: herausnehmen) */
export function inAdresse(u: URL, s: Stelle | null) {
  for (const f of FELDER) u.searchParams.delete(f);
  if (!s) return;
  u.searchParams.set('stelle', [r1(s.x), r1(s.y), Math.round(s.kurs), r1(s.kn)].join(','));
  u.searchParams.set('wind', [s.windKn, Math.round(s.windAus)].join(','));
  if (s.segel) u.searchParams.set('segel', '1');
  if (s.name) u.searchParams.set('name', s.name);
}

/** Passt das Boot dort hin? Rumpf ringsum im Wasser, genug Tiefe, kein Hindernis im Weg. Sonst der Grund als Text */
export function hindernis(h: Harbor, b: BoatPreset, s: Stelle, tiefe: (x: number, y: number) => number): string | null {
  const g = h.bounds, rumpf = boatPoly(b, s.x, s.y, psiAusKurs(s.kurs));
  const proben = [[s.x, s.y], ...rumpf.flatMap((p, i) => { const q = rumpf[(i + 1) % rumpf.length]; return [0, 0.25, 0.5, 0.75].map((t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); })];
  if (proben.some(([x, y]) => x < g.x0 || x > g.x1 || y < g.y0 || y > g.y1)) return 'liegt außerhalb der Karte';
  if (proben.some(([x, y]) => !istWasser(h, x, y))) return 'ist belegt oder an Land';
  if (h.obstacles.some((o) => o.closed && (o.pts.some(([x, y]) => pointIn(rumpf, x, y)) || proben.some(([x, y]) => pointIn(o.pts, x, y))))) return 'ist belegt';
  if (proben.some(([x, y]) => tiefe(x, y) < b.hull.draft + 0.1)) return 'ist für dieses Boot zu flach';
  return null;
}

const ORT = 'hafen.stellen', HOECHSTENS = 30;
/** gemerkte Stellen dieses Browsers, neueste zuerst; Unlesbares fällt weg */
export function gemerkte(): Stelle[] {
  try {
    const l: unknown = JSON.parse(localStorage.getItem(ORT) ?? '[]');
    return Array.isArray(l) ? l.filter((s): s is Stelle => !!s && typeof s.name === 'string' && typeof s.hafen === 'string' && typeof s.boot === 'string' && [s.x, s.y, s.kurs, s.kn, s.windKn, s.windAus].every(Number.isFinite)) : [];
  } catch { return []; }
}
/** false, wenn der Browser nichts speichert (privater Modus, voll) */
export function speichere(l: Stelle[]): boolean { try { localStorage.setItem(ORT, JSON.stringify(l.slice(0, HOECHSTENS))); return true; } catch { return false; } }
