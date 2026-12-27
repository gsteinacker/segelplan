import * as THREE from 'three';
import { beweidet, type Harbor } from '../hafen/harbor';

// Bestellte Felder in Dänemark: Raps in Blüte, grünes und reifendes Getreide, dazwischen wenige Äcker mit jungen Rüben. Wo Acker liegt, steht in
// OpenStreetMap (landuse=farmland); was darauf wächst, ist erfunden (Modell). Jahreszeit: Anfang Juni, da blüht später Raps noch und die
// Wintergerste wird schon hell. Raps ist häufiger als in Wirklichkeit, weil man ihn vom Wasser aus erkennt. Nur Bild, keine Physik.

type P = [number, number];
/** Frucht: 0 keine (Wiese), sonst Kennzahl im Rotkanal der Textur, siehe LAND in mauerwerk.ts */
export const FRUCHT = { raps: 1, gruen: 2, gerste: 3, jung: 4 } as const;
/** Höhe des Bestands in m (geschätzt) */
const HOCH = [0, 1.3, 0.8, 0.9, 0];
/** Ab dieser Größe (m²) ist eine Fläche in der Karte aus mehreren Feldern zusammengefasst und wird geteilt */
const GROSS = 120000, SCHLAG: P = [270, 180];

function hash(x: number, y: number) { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }
const welche = (z: number) => (z < 0.32 ? FRUCHT.raps : z < 0.64 ? FRUCHT.gruen : z < 0.95 ? FRUCHT.gerste : FRUCHT.jung);

export interface Felder { textur: THREE.DataTexture; /** Höhe des Bestands je Zelle, 0 außerhalb */ hoehe: (k: number) => number }

/** Raster wie die Bodenmaske. frei: Zelle ist Ackerland und nicht zu dicht am Wasser */
export function bestelle(h: Harbor, nx: number, ny: number, zelle: number, frei: (k: number) => boolean): Felder {
  const b = h.bounds, daten = new Uint8Array(nx * ny * 4);
  for (const f of h.umgebung?.flaechen ?? []) {
    if (f.art !== 'acker') continue;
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
          daten[k * 4] = welche(z) * 50; daten[k * 4 + 1] = richtung; daten[k * 4 + 3] = 255;
        }
      }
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
  return { textur, hoehe: (k) => (daten[k * 4 + 3] ? HOCH[Math.round(daten[k * 4] / 50)] : 0) };
}
