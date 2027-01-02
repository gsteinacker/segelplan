import * as THREE from 'three';

// Felsufer der Schären (ADR 0051): Statt an einer 1,3 m hohen Kante endet das Land als Granit, der auf den letzten Metern bis knapp über das Wasser
// abfällt. Ein Band entlang der Uferlinie, innen an das Gelände angeschlossen; wo Hafen, Kai oder Häuser sind, bleibt die Kante (dort ist gemauert).
// Breite und Form nach Augenschein (Modell). Nur Bild: Die Uferlinie, an der das Boot anstößt, ändert sich nicht.

type P = [number, number];
/** so weit (m) fällt der Fels ab, so hoch liegt er am Wasser */
export const BOESCHUNG = 8, AM_WASSER = 0.12;
const REIHEN = [0, 0.6, 1.4, 2.6, 4.2, 6, 8, 10.5], SCHRITT = 1.5;

/** Höhe des Bodens im Band: am Wasser knapp darüber, nach BOESCHUNG m auf dem Gelände; kai (0 … 1): dort gemauert und oben */
export const bandHoehe = (d: number, gelaende: number, kai: number) => {
  const t = Math.max(0, Math.min(1, d / BOESCHUNG)), weich = t * t * (3 - 2 * t);
  return (AM_WASSER + (gelaende - AM_WASSER) * weich) * (1 - kai) + gelaende * kai;
};

/**
 * @param umrisse Landflächen
 * @param gelaende Höhe des Geländes ohne Band (m über dem Wasser)
 * @param wasserAbstand Abstand zum Wasser (m) an einer Stelle auf Land
 * @param kai 0 … 1: wie sehr dort Hafen (Kai, Steg, Häuser) ist
 */
export function buildUferband(umrisse: P[][], gelaende: (x: number, y: number) => number, wasserAbstand: (x: number, y: number) => number, kai: (x: number, y: number) => number, material: THREE.Material): THREE.Group {
  const g = new THREE.Group(), pos: number[] = [], idx: number[] = [], wand: number[] = [], wandIdx: number[] = [];
  for (const pts of umrisse) {
    const flaeche = pts.reduce((s, [x, y], i) => { const q = pts[(i + 1) % pts.length]; return s + x * q[1] - q[0] * y; }, 0), dreh = flaeche > 0 ? 1 : -1;
    const p: P[] = [];
    for (let n = 0; n < pts.length; n++) {
      const [ax, ay] = pts[n], [bx, by] = pts[(n + 1) % pts.length], l = Math.hypot(bx - ax, by - ay), k = Math.max(1, Math.round(l / SCHRITT));
      for (let i = 0; i < k; i++) p.push([ax + ((bx - ax) * i) / k, ay + ((by - ay) * i) / k]);
    }
    if (p.length < 3) continue;
    const start = pos.length / 3, wStart = wand.length / 3;
    p.forEach(([x, y], i) => {
      const v = p[(i + p.length - 1) % p.length], q = p[(i + 1) % p.length], tx = q[0] - v[0], ty = q[1] - v[1], l = Math.hypot(tx, ty) || 1;
      const nx = (-ty / l) * dreh, ny = (tx / l) * dreh; // nach innen
      const k0 = kai(x, y);
      // nach innen, bis das Wasser auf der anderen Seite näher kommt (schmale Landzungen, Ecken): dort bleiben die übrigen Reihen am letzten Punkt
      let lx = x, ly = y, lz = bandHoehe(0, gelaende(x, y), k0) - 0.02;
      for (const r of REIHEN) {
        const px = x + nx * r, py = y + ny * r, d = wasserAbstand(px, py);
        if (!r || d + 1.2 >= r) { lx = px; ly = py; lz = bandHoehe(r ? Math.max(Math.min(r, d), 0.3) : 0, gelaende(px, py), k0) - 0.02; }
        pos.push(lx, lz, -ly);
      }
      // Wand vom Grund bis zur Kante des Bands
      const oben = bandHoehe(0, gelaende(x, y), k0);
      wand.push(x, -1.5, -y, x, oben, -y);
    });
    const R = REIHEN.length, n = p.length;
    /** Dreieck im Grundriss gleich herum wie die Uferlinie und nicht entartet */
    const richtig = (i: number, j: number, k: number) => {
      const ax = pos[i * 3], ay = -pos[i * 3 + 2], bx = pos[j * 3], by = -pos[j * 3 + 2], cx = pos[k * 3], cy = -pos[k * 3 + 2];
      return ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) * dreh > 1e-4;
    };
    for (let i = 0; i < n; i++) {
      const a = start + i * R, b = start + ((i + 1) % n) * R;
      // In engen Buchten kreuzen sich die Reihen benachbarter Punkte: Die umgeklappten Vierecke ragten als dunkle Splitter aus dem Fels
      for (let r = 0; r < R - 1; r++) for (const t of [[a + r, b + r, a + r + 1], [b + r, b + r + 1, a + r + 1]]) if (richtig(t[0], t[1], t[2])) idx.push(...t);
      const wa = wStart + i * 2, wb = wStart + ((i + 1) % n) * 2;
      wandIdx.push(wa, wb, wa + 1, wb, wb + 1, wa + 1);
    }
  }
  const netz = (p: number[], ix: number[]) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setIndex(ix); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, material); m.receiveShadow = true; m.material.side = THREE.DoubleSide; return m; };
  if (idx.length) g.add(netz(pos, idx));
  if (wandIdx.length) g.add(netz(wand, wandIdx));
  g.name = 'uferband';
  return g;
}
