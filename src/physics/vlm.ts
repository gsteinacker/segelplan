// Wirbelgitter-Verfahren (Vortex Lattice Method) mit Hufeisenwirbeln.
// Jede Platte trägt einen gebundenen Wirbel auf 1/4 der Plattentiefe; die freien Wirbel laufen
// entlang der Segelfläche zur Hinterkante und von dort mit der Anströmung ins Unendliche.
// Die Wasseroberfläche wird als Spiegelebene (y = 0) berücksichtigt.

export interface Segment { ax: number; ay: number; az: number; bx: number; by: number; bz: number }

export interface Panel {
  sail: number;        // Index des Segels
  strip: number;       // Streifen-Index (in der Höhe) innerhalb des Segels
  chord: number;       // Platten-Index in der Tiefe
  cp: [number, number, number];   // Kontrollpunkt (3/4)
  n: [number, number, number];    // Normale
  area: number;
  bound: Segment;                  // gebundenes Wirbelstück
  legs: Segment[];                 // komplette Kette des Hufeisens (inkl. bound)
  mirrorLegs: Segment[];
}

const FOUR_PI = 4 * Math.PI;

/** Induzierte Geschwindigkeit eines Wirbelsegments mit Zirkulation 1 (mit Kernglättung). */
export function segVel(px: number, py: number, pz: number, s: Segment, core2: number, out: number[]): void {
  const r1x = px - s.ax, r1y = py - s.ay, r1z = pz - s.az;
  const r2x = px - s.bx, r2y = py - s.by, r2z = pz - s.bz;
  const cx = r1y * r2z - r1z * r2y;
  const cy = r1z * r2x - r1x * r2z;
  const cz = r1x * r2y - r1y * r2x;
  const r0x = s.bx - s.ax, r0y = s.by - s.ay, r0z = s.bz - s.az;
  const l2 = r0x * r0x + r0y * r0y + r0z * r0z;
  const c2 = cx * cx + cy * cy + cz * cz + core2 * l2;
  const r1 = Math.sqrt(r1x * r1x + r1y * r1y + r1z * r1z);
  const r2 = Math.sqrt(r2x * r2x + r2y * r2y + r2z * r2z);
  if (r1 < 1e-9 || r2 < 1e-9 || c2 < 1e-12) return;
  const k = (r0x * (r1x / r1 - r2x / r2) + r0y * (r1y / r1 - r2y / r2) + r0z * (r1z / r1 - r2z / r2)) / (FOUR_PI * c2);
  out[0] += k * cx; out[1] += k * cy; out[2] += k * cz;
}

const tmp = [0, 0, 0];

/** Geschwindigkeit eines Hufeisens (Γ = 1) inkl. Spiegelbild an der Wasseroberfläche
 *  (gespiegelte Geometrie mit -Γ). */
export function horseshoeVel(px: number, py: number, pz: number, p: Panel, core2: number, mirror: boolean, out: number[]): void {
  for (const s of p.legs) segVel(px, py, pz, s, core2, out);
  if (mirror) {
    tmp[0] = 0; tmp[1] = 0; tmp[2] = 0;
    for (const s of p.mirrorLegs) segVel(px, py, pz, s, core2, tmp);
    out[0] -= tmp[0]; out[1] -= tmp[1]; out[2] -= tmp[2];
  }
}

export function mirrorSeg(s: Segment): Segment {
  return { ax: s.ax, ay: -s.ay, az: s.az, bx: s.bx, by: -s.by, bz: s.bz };
}

/** Gauss-Elimination mit Pivotsuche, löst A x = b in-place. */
export function solveLinear(A: Float64Array, b: Float64Array, n: number): Float64Array {
  for (let k = 0; k < n; k++) {
    let piv = k, max = Math.abs(A[k * n + k]);
    for (let i = k + 1; i < n; i++) {
      const v = Math.abs(A[i * n + k]);
      if (v > max) { max = v; piv = i; }
    }
    if (piv !== k) {
      for (let j = 0; j < n; j++) { const t = A[k * n + j]; A[k * n + j] = A[piv * n + j]; A[piv * n + j] = t; }
      const t = b[k]; b[k] = b[piv]; b[piv] = t;
    }
    const akk = A[k * n + k] || 1e-12;
    for (let i = k + 1; i < n; i++) {
      const f = A[i * n + k] / akk;
      if (f === 0) continue;
      for (let j = k; j < n; j++) A[i * n + j] -= f * A[k * n + j];
      b[i] -= f * b[k];
    }
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let j = i + 1; j < n; j++) s -= A[i * n + j] * x[j];
    x[i] = s / (A[i * n + i] || 1e-12);
  }
  return x;
}
