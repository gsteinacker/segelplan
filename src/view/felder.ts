import * as THREE from 'three';
import { beweidet, type Harbor } from '../hafen/harbor';

// Bestellte Felder je Region. Wo Acker, Weinberg und Hain liegen, steht in OpenStreetMap (landuse=farmland, vineyard, orchard); was auf den
// Äckern wächst, ist erfunden (Modell). Jahreszeit: Anfang Juni, da blüht später Raps noch und die Wintergerste wird schon hell.
//   Dänemark und deutsche Ostseeküste: Raps, Weizen, Gerste, wenige Rüben. Raps ist häufiger als in Wirklichkeit, weil man ihn vom Wasser aus erkennt
//   Niederlande und deutsche Nordseeküste: Kartoffeln und Rüben in Reihen, Weizen, wenig Gerste und Raps (Mischung geschätzt)
//   Adria: Reben in Zeilen, Olivenhaine auf rötlichem Boden, Lavendel nur auf der Insel Hvar
// Nur Bild, keine Physik.

type P = [number, number];
/** Frucht: 0 keine (Wiese), sonst Kennzahl im Rotkanal der Textur, siehe LAND in mauerwerk.ts */
export const FRUCHT = { raps: 1, gruen: 2, gerste: 3, jung: 4, wein: 5, hain: 6, lavendel: 7 } as const;
/** Höhe des Bestands in m (geschätzt) */
const HOCH = [0, 1.3, 0.8, 0.9, 0, 0, 0, 0.4];
/** Ab dieser Größe (m²) ist eine Fläche in der Karte aus mehreren Feldern zusammengefasst und wird geteilt */
const GROSS = 120000, SCHLAG: P = [270, 180];

/** Kennzahl je Frucht im Rotkanal */
const STUFE = 25;
const innen = (p: P[], x: number, y: number) => { let r = false; p.forEach(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) r = !r; }); return r; };
function hash(x: number, y: number) { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }
/** Insel Hvar: Dort wird Lavendel gezogen */
const LAVENDEL = ['hvar', 'starigrad', 'vrboska', 'vinogradisce'];
function welche(h: Harbor, art: string, z: number): number {
  if (art === 'wein') return FRUCHT.wein;
  if (art === 'hain') return LAVENDEL.includes(h.id) && z > 0.8 ? FRUCHT.lavendel : FRUCHT.hain;
  if (h.grund === 'karst') return LAVENDEL.includes(h.id) && z < 0.5 ? FRUCHT.lavendel : z < 0.75 ? FRUCHT.wein : FRUCHT.hain;
  if (h.grund === 'sund') return z < 0.32 ? FRUCHT.raps : z < 0.64 ? FRUCHT.gruen : z < 0.95 ? FRUCHT.gerste : FRUCHT.jung;
  return z < 0.42 ? FRUCHT.jung : z < 0.8 ? FRUCHT.gruen : z < 0.92 ? FRUCHT.gerste : FRUCHT.raps;
}
export const BESTELLT = ['acker', 'wein', 'hain'];

export interface Felder { textur: THREE.DataTexture; /** Höhe des Bestands je Zelle, 0 außerhalb */ hoehe: (k: number) => number;
  /** Frucht je Zelle, 0 keine */ frucht: (k: number) => number; /** Olivenbäume und, nahe am Wasser, Rebstöcke; Lage in m */ pflanzen: { x: number; y: number; wein: boolean }[] }

/** Raster wie die Bodenmaske. frei: Zelle ist Ackerland und nicht zu dicht am Wasser */
export function bestelle(h: Harbor, nx: number, ny: number, zelle: number, frei: (k: number) => boolean, /** Abstand der Zelle zum Wasser */ ufer: (k: number) => number = () => 1e9): Felder {
  const b = h.bounds, daten = new Uint8Array(nx * ny * 4);
  for (const f of h.umgebung?.flaechen ?? []) {
    if (!BESTELLT.includes(f.art)) continue;
    const p = f.pts;
    // Reihen laufen längs der längsten Kante, wie der Bauer fährt
    let flaeche = 0, lang = 0, w = 0, sx = 0, sy = 0;
    p.forEach(([x, y], i) => { const [u, v] = p[(i + 1) % p.length], l = Math.hypot(u - x, v - y); flaeche += (x * v - u * y) / 2; sx += x; sy += y; if (l > lang) { lang = l; w = Math.atan2(v - y, u - x); } });
    const mx = sx / p.length, my = sy / p.length, geteilt = Math.abs(flaeche) > GROSS, c = Math.cos(w), s = Math.sin(w), richtung = Math.round((((w / Math.PI) % 1) + 1) % 1 * 255);
    const j0 = Math.max(0, Math.floor((Math.min(...p.map((q) => q[1])) - b.y0) / zelle)), j1 = Math.min(ny - 1, Math.ceil((Math.max(...p.map((q) => q[1])) - b.y0) / zelle));
    for (let j = j0; j <= j1; j++) {
      const y = b.y0 + (j + 0.5) * zelle, schnitt: number[] = [];
      p.forEach(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; if (ay > y !== by > y) schnitt.push(((bx - ax) * (y - ay)) / (by - ay) + ax); });
      schnitt.sort((a, d) => a - d);
      for (let n = 0; n + 1 < schnitt.length; n += 2) {
        const i0 = Math.max(0, Math.ceil((schnitt[n] - b.x0) / zelle - 0.5)), i1 = Math.min(nx - 1, Math.floor((schnitt[n + 1] - b.x0) / zelle - 0.5));
        for (let i = i0; i <= i1; i++) {
          const k = j * nx + i, x = b.x0 + (i + 0.5) * zelle;
          if (!frei(k) || beweidet(h, x, y, 130)) continue;
          let z = hash(mx, my);
          if (geteilt) {
            const u = ((x - mx) * c + (y - my) * s) / SCHLAG[0], reihe = Math.floor((-(x - mx) * s + (y - my) * c) / SCHLAG[1]), uu = u + hash(reihe, mx) * 0.8, sp = Math.floor(uu);
            z = hash(sp * 3.7 + mx, reihe * 5.3 + my);
            // Feldrain zwischen den Schlägen: zwei Zellen Gras
            if ((uu - sp) * SCHLAG[0] < zelle * 2 || ((-(x - mx) * s + (y - my) * c) / SCHLAG[1] - reihe) * SCHLAG[1] < zelle * 2) continue;
          }
          daten[k * 4] = welche(h, f.art, z) * STUFE; daten[k * 4 + 1] = richtung; daten[k * 4 + 3] = 255;
        }
      }
    }
  }
  const frucht = (k: number) => (daten[k * 4 + 3] ? Math.round(daten[k * 4] / STUFE) : 0);
  // Ölbäume im Raster von 7,5 m, Reben alle 1,6 m in Zeilen von 2,6 m Abstand; Stöcke nur in Ufernähe, dahinter reicht der Boden
  const pflanzen: Felder['pflanzen'] = [];
  if (h.grund === 'karst') for (const f of h.umgebung?.flaechen ?? []) {
    if (!BESTELLT.includes(f.art)) continue;
    let lang = 0, w = 0; f.pts.forEach(([x, y], i) => { const [u, v] = f.pts[(i + 1) % f.pts.length], l = Math.hypot(u - x, v - y); if (l > lang) { lang = l; w = Math.atan2(v - y, u - x); } });
    const c = Math.cos(w), s = Math.sin(w), us = f.pts.map(([x, y]) => x * c + y * s), vs = f.pts.map(([x, y]) => -x * s + y * c), [mu, nu, mv, nv] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    for (const [wein, du, dv] of [[false, 7.5, 7.5], [true, 1.6, 2.6]] as const) for (let v = Math.ceil(mv / dv) * dv; v < nv; v += dv) for (let u = Math.ceil(mu / du) * du; u < nu; u += du) {
      const x = u * c - v * s, y = u * s + v * c, i = Math.floor((x - b.x0) / zelle), j = Math.floor((y - b.y0) / zelle), k = j * nx + i;
      if (i < 0 || j < 0 || i >= nx || j >= ny || frucht(k) !== (wein ? FRUCHT.wein : FRUCHT.hain) || !innen(f.pts, x, y)) continue;
      if (wein ? ufer(k) < 130 : hash(u, v) < 0.9) pflanzen.push({ x: x + (hash(x, y) - 0.5) * (wein ? 0.3 : 1.4), y: y + (hash(y, x) - 0.5) * (wein ? 0.1 : 1.4), wein });
    }
  }
  // Deckung weich, Frucht hart gelesen: Die Frucht reicht eine Zelle über den Rand hinaus, sonst franste er grün aus
  const deckt = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < ny && daten[(j * nx + i) * 4 + 3] === 255;
  const rand: [number, number][] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (!deckt(i, j)) for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (deckt(i + u, j + v)) { rand.push([j * nx + i, (j + v) * nx + i + u]); break; }
  for (const [k, q] of rand) { daten[k * 4] = daten[q * 4]; daten[k * 4 + 1] = daten[q * 4 + 1]; }
  const textur = new THREE.DataTexture(daten, nx, ny, THREE.RGBAFormat);
  textur.minFilter = textur.magFilter = THREE.NearestFilter;
  textur.needsUpdate = true;
  return { textur, hoehe: (k) => (daten[k * 4 + 3] ? HOCH[Math.round(daten[k * 4] / STUFE)] : 0), frucht, pflanzen };
}
