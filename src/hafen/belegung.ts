// Belegung eines echten Hafens (Kennungen im Code, angezeigte Namen siehe BELEGUNGEN): „voll“ und „knallvoll“ legen weitere Boote an Kais, vor die Dalben und an die Stegköpfe.
// Alles erfunden (Modell). Zuerst wird der Weg vom Start zu den Liegeplätzen gesucht und freigehalten, dann kommen die Boote dazu:
// So bleibt jeder Hafen befahrbar, auch wenn es eng aussieht.
import type { BoatPreset } from '../model/types';
import type { Obstacle } from '../physics/maneuver';
import type { Neighbor } from './harbor';

type P = [number, number];
export type Belegung = 'normal' | 'voll' | 'knallvoll';
/** Kennung (Code und Adresse, bleibt wegen geteilter Links) und angezeigter Name. Vorsicht: „normal“ heißt in der App „leer“, „voll“ heißt „normal“ */
export const BELEGUNGEN: [Belegung, string][] = [['normal', 'leer'], ['voll', 'normal'], ['knallvoll', 'voll']];
/** ohne Wahl: „normal“ */
export const BELEGUNG_STANDARD: Belegung = 'voll';
/** Wert in der Adresse; null, wenn die Voreinstellung gilt und nichts dort stehen muss */
export const belegungInAdresse = (b: Belegung) => (b === BELEGUNG_STANDARD ? null : b === 'normal' ? 'leer' : b);
export const belegungAusAdresse = (s: string | null): Belegung => (s === 'leer' ? 'normal' : s === 'voll' || s === 'knallvoll' ? s : BELEGUNG_STANDARD);

const hash = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Raster mit dem Abstand (m) zum nächsten Hindernis */
class Weite {
  private readonly nx: number; private readonly ny: number; private readonly d: Float32Array;
  constructor(hindernisse: Obstacle[], private readonly x0: number, private readonly y0: number, x1: number, y1: number, private readonly z = 2.5) {
    const nx = this.nx = Math.max(2, Math.ceil((x1 - x0) / z)), ny = this.ny = Math.max(2, Math.ceil((y1 - y0) / z)), d = this.d = new Float32Array(nx * ny).fill(1e6);
    for (const o of hindernisse) {
      const p = o.pts as P[];
      // Kanten: je halbe Zelle ein Punkt
      for (let i = 0; i + (o.closed ? 0 : 1) < p.length; i++) {
        const [ax, ay] = p[i], [bx, by] = p[(i + 1) % p.length], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (z / 2)));
        for (let k = 0; k <= n; k++) this.setze(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n);
      }
      if (!o.closed) continue;
      // Flächen: zeilenweise füllen
      let u = Infinity, v = -Infinity; for (const [, y] of p) { u = Math.min(u, y); v = Math.max(v, y); }
      for (let j = Math.max(0, Math.floor((u - y0) / z)); j <= Math.min(ny - 1, Math.ceil((v - y0) / z)); j++) {
        const y = y0 + (j + 0.5) * z, s: number[] = [];
        for (let i = 0; i < p.length; i++) { const [ax, ay] = p[i], [bx, by] = p[(i + 1) % p.length]; if (ay > y !== by > y) s.push(ax + ((y - ay) * (bx - ax)) / (by - ay)); }
        s.sort((a, b) => a - b);
        for (let k = 0; k + 1 < s.length; k += 2) for (let i = Math.max(0, Math.ceil((s[k] - x0) / z - 0.5)); i <= Math.min(nx - 1, Math.floor((s[k + 1] - x0) / z - 0.5)); i++) d[j * nx + i] = 0;
      }
    }
    const diag = z * Math.SQRT2;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (i) d[k] = Math.min(d[k], d[k - 1] + z); if (j) { d[k] = Math.min(d[k], d[k - nx] + z); if (i) d[k] = Math.min(d[k], d[k - nx - 1] + diag); if (i < nx - 1) d[k] = Math.min(d[k], d[k - nx + 1] + diag); } }
    for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; if (i < nx - 1) d[k] = Math.min(d[k], d[k + 1] + z); if (j < ny - 1) { d[k] = Math.min(d[k], d[k + nx] + z); if (i) d[k] = Math.min(d[k], d[k + nx - 1] + diag); if (i < nx - 1) d[k] = Math.min(d[k], d[k + nx + 1] + diag); } }
  }
  private setze(x: number, y: number) { const i = Math.floor((x - this.x0) / this.z), j = Math.floor((y - this.y0) / this.z); if (i >= 0 && j >= 0 && i < this.nx && j < this.ny) this.d[j * this.nx + i] = 0; }
  /** nächste freie Zelle zu einem Ort */
  private zelle([x, y]: P, eng: number): number {
    const { nx, ny, z, d } = this, ci = Math.floor((x - this.x0) / z), cj = Math.floor((y - this.y0) / z);
    for (let r = 0; r < 10; r++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) === r && i >= 0 && j >= 0 && i < nx && j < ny && d[j * nx + i] > eng) return j * nx + i;
    return -1;
  }
  /** Weg mit möglichst viel Abstand zu allem; null, wenn es keinen gibt. nass: genug Wasser? */
  weg(von: P, nach: P, eng: number, nass: (x: number, y: number) => boolean): P[] | null {
    const { nx, ny, z, d } = this, a = this.zelle(nach, eng), b = this.zelle(von, eng);
    if (a < 0 || b < 0) return null;
    const g = new Float64Array(nx * ny).fill(Infinity), vor = new Int32Array(nx * ny).fill(-1), heap: number[] = [a], w: number[] = [0];
    const tausch = (i: number, j: number) => { [heap[i], heap[j]] = [heap[j], heap[i]]; [w[i], w[j]] = [w[j], w[i]]; };
    const rein = (k: number, v: number) => { heap.push(k); w.push(v); let i = heap.length - 1; while (i && w[(i - 1) >> 1] > w[i]) { tausch(i, (i - 1) >> 1); i = (i - 1) >> 1; } };
    const raus = () => { const k = heap[0], n = heap.length - 1; tausch(0, n); heap.pop(); w.pop(); for (let i = 0; ;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && w[c + 1] < w[c]) c++; if (w[i] <= w[c]) break; tausch(i, c); i = c; } return k; };
    g[a] = 0;
    while (heap.length) {
      const v = w[0], k = raus(); if (v > g[k]) continue; if (k === b) break;
      const i = k % nx, j = (k - i) / nx;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj, q = jj * nx + ii;
        if ((!di && !dj) || ii < 0 || jj < 0 || ii >= nx || jj >= ny || d[q] <= eng) continue;
        const neu = v + Math.hypot(di, dj) * z * (1 + 8 / d[q]);
        if (neu < g[q] && nass(this.x0 + (ii + 0.5) * z, this.y0 + (jj + 0.5) * z)) { g[q] = neu; vor[q] = k; rein(q, neu); }
      }
    }
    if (b !== a && vor[b] < 0) return null;
    const r: P[] = []; for (let k = b; k >= 0; k = vor[k]) r.push([this.x0 + ((k % nx) + 0.5) * z, this.y0 + (Math.floor(k / nx) + 0.5) * z]);
    return r;
  }
}

/** Kürzester Weg mit Abstand zu allen Hindernissen, z. B. zum Prüfen, ob ein Hafen befahrbar ist */
export function sucheWeg(hindernisse: Obstacle[], von: P, nach: P, eng: number, nass: (x: number, y: number) => boolean, z = 2.5, rand = 260): P[] | null {
  const xs = [von[0], nach[0]], ys = [von[1], nach[1]];
  return new Weite(hindernisse, Math.min(...xs) - rand, Math.min(...ys) - rand, Math.max(...xs) + rand, Math.max(...ys) + rand, z).weg(von, nach, eng, nass);
}

export interface Platz { x: number; y: number; psi: number }
export interface BelegungAuftrag {
  stufe: 'voll' | 'knallvoll';
  /** höchstens so viele Boote dazu (Bildrate); die Kanten kommen nach Entfernung sortiert */
  mehr: number;
  own: BoatPreset;
  flotte: BoatPreset[];
  /** Kanten, an denen man längsseits liegen kann: a–b, n zeigt zum Wasser */
  kanten: { a: P; b: P; n: P }[];
  /** Boxenreihen mit Dalben: Steg, Richtung n zum Wasser, je Box die Mitte am Steg; l = Abstand der Dalben vom Steg, w = Boxbreite */
  reihen: { n: P; u: P; mitten: P[] }[]; boxL: number; boxW: number;
  /** Stegköpfe: Ort und Richtung aus dem Steg hinaus */
  koepfe: { p: P; u: P }[];
  /** true, wenn an dieser Stelle ein Boot mit diesem Umriss liegen darf (nichts Festes, kein Weg, genug Wasser) */
  frei: (umriss: P[], tiefgang: number) => boolean;
  umriss: (b: BoatPreset, x: number, y: number, psi: number) => P[];
}

/** Zusätzliche Boote; jedes ist gegen alles geprüft, was `frei` kennt, und gegen die schon gelegten */
export function weitereBoote(o: BelegungAuftrag): (Neighbor & { art: 'kai' | 'quer' | 'kopf' })[] {
  const boote: (Neighbor & { art: 'kai' | 'quer' | 'kopf' })[] = [], voll = o.stufe === 'knallvoll';
  const lege = (art: 'kai' | 'quer' | 'kopf', boat: BoatPreset, x: number, y: number, psi: number): boolean => {
    if (boote.length >= o.mehr || !o.frei(o.umriss(boat, x, y, psi), boat.hull.draft)) return false;
    boote.push({ art, boat, x, y, psi }); return true;
  };
  const waehle = (i: number, j: number, laenge = Infinity) => { const f = o.flotte.filter((b) => b.hull.loa <= laenge); return f.length ? f[Math.floor(hash(i, j) * f.length)] : null; };
  /** Päckchen: reihe legt n Boote nebeneinander, Rumpf an Rumpf mit Fendern */
  const reihe = (art: 'kai' | 'kopf', fx: number, fy: number, n: P, psi: number, anzahl: number, i: number, laenge: number): number => {
    let ab = 0.35, breit = 0;
    for (let k = 0; k < anzahl; k++) {
      const b = waehle(i, 51 + k, laenge); if (!b) break;
      const m = ab + b.hull.beam / 2;
      if (!lege(art, b, fx + n[0] * m, fy + n[1] * m, hash(i, 61 + k) < 0.7 ? psi : psi + Math.PI)) break;
      ab += b.hull.beam + 0.3; breit = Math.max(breit, b.hull.loa);
    }
    return breit;
  };
  let nr = 0;
  if (voll) {
    // quer vor den Dalben, längsseits an drei oder mehr Pfählen
    for (const r of o.reihen) for (let k = 0; k + 2 < r.mitten.length;) {
      const i = 3000 + nr++, b = waehle(i, 51, o.boxW * 3 + 1);
      if (!b || hash(i, 5) < 0.3) { k += 1; continue; }
      const felder = Math.max(2, Math.ceil(b.hull.loa / o.boxW)), m = r.mitten[k], e = r.mitten[Math.min(r.mitten.length - 1, k + felder - 1)], q = o.boxL + 0.5 + b.hull.beam / 2;
      const gelegt = Math.hypot(e[0] - m[0], e[1] - m[1]) > o.boxW * (felder - 0.5) - o.boxW / 2 - 0.1 && lege('quer', b, (m[0] + e[0]) / 2 + r.n[0] * q, (m[1] + e[1]) / 2 + r.n[1] * q, Math.atan2(r.u[1], r.u[0]) + (hash(i, 6) < 0.5 ? 0 : Math.PI));
      k += gelegt ? felder + 1 : 1;
    }
  }
  // Traube am Stegkopf
  o.koepfe.forEach(({ p, u }) => { const i = 5000 + nr++; if (voll || hash(i, 7) < 0.4) reihe('kopf', p[0], p[1], u, Math.atan2(u[0], -u[1]), voll ? 2 + Math.floor(hash(i, 8) * 2.9) : 1, i, 13); });
  o.kanten.forEach(({ a, b, n }) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u: P = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], psi = Math.atan2(u[1], u[0]);
    for (let s = 1; s < L - 6;) {
      const i = 1000 + nr++;
      if (!voll && hash(i, 3) < 0.35) { s += 14; continue; } // Lücke, groß genug für die meisten Boote
      const laenge = Math.min(14, L - s - 1), probe = waehle(i, 51, laenge); if (!probe) break;
      const m = s + probe.hull.loa / 2, zahl = voll ? 1 + Math.floor(hash(i, 4) * 2.7) : hash(i, 4) < 0.15 ? 2 : 1;
      const breit = reihe('kai', a[0] + u[0] * m, a[1] + u[1] * m, n, psi, zahl, i, laenge);
      s += breit ? breit + (voll ? 1.2 : 2.5) : 4;
    }
  });
  return boote;
}
