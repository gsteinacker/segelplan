// Fördeby, der erfundene Ort um den Übungshafen (Bild: view/foerdeby.ts): Gelände, Straßen und zugestellte Flächen, auch für Lampen und Bank.
export const KAI = 1.42;
const weich = (a: number, b: number, v: number) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Uferlinie neben den Molen: Das Land weicht nach beiden Seiten zurück, mit Strand */
export const ufer = (x: number) => { const a = Math.abs(x) - 70; return a < 0 ? 0 : 34 + 0.16 * a + 7 * Math.sin(x * 0.021 + 1) * weich(0, 90, a); };
/** Höhe über Wasser: am Kai eben, dahinter sanft ansteigend wie an der Förde (Formen erfunden) */
export function ortsHoehe(x: number, y: number): number {
  const u = ufer(x), hang = 13 * weich(62, 230, y + 14 * Math.sin(x * 0.013)) + 5 * weich(200, 380, y) + 1.6 * Math.sin(x * 0.03 + 2) * weich(70, 150, y) + 1.2 * Math.sin(x * 0.017 - y * 0.02) * weich(70, 150, y);
  return u ? -1.4 + (KAI - 0.06 + 1.4) * weich(u - 5, u + 13, y) + hang : KAI - 0.06 + hang;
}
type P = [number, number];
/** Mittellinien der Straßen */
export const STRASSEN: P[][] = [
  [[-17.5, 42], [-17.5, 66], [-19, 87], [-16, 110], [-14, 135], [-20, 165], [-34, 200], [-40, 250], [-20, 330], [10, 420]],
  [[-140, 84], [-105, 80], [-72, 68], [-17.5, 66], [48, 66], [76, 71], [110, 82], [145, 90]],
  [[-100, 116], [-60, 109], [-16, 110], [48, 109], [95, 116]],
  [[48, 66], [48, 109], [44, 135], [-14, 135]],
];
/** Punkte alle `schritt` m entlang einer Linie, mit Richtung */
export function entlang(l: P[], schritt: number): { x: number; y: number; w: number }[] {
  const aus: { x: number; y: number; w: number }[] = []; let rest = 0;
  for (let i = 1; i < l.length; i++) {
    const [a, b] = l[i - 1], dx = l[i][0] - a, dy = l[i][1] - b, L = Math.hypot(dx, dy), w = Math.atan2(dy, dx); let s = rest;
    for (; s < L; s += schritt) aus.push({ x: a + (dx * s) / L, y: b + (dy * s) / L, w });
    rest = s - L;
  }
  return aus;
}
/** Laternen am Straßenrand */
export const STRASSENLAMPEN: P[] = STRASSEN.flatMap((l) => entlang(l, 27).filter((p) => p.y < 210).map(({ x, y, w }): P => [x - 3.6 * Math.sin(w), y + 3.6 * Math.cos(w)]));
/** am Kai zugestellt (x0, y0, x1, y1): Terrasse, Tische am Kiosk, Mast, Jollen, Boote an Land */
export const ZUGESTELLT: [number, number, number, number][] = [[-11.5, 31.6, 3.6, 36], [-34.5, 32.4, -29, 35], [12.2, 32.8, 14.6, 35], [14, 35.5, 30.5, 40], [16, 41.5, 35, 53]];

/** Wo Fördeby in einem anderen Hafen liegt (Übungsschleuse am Ostrand des Orts): Ursprung des Orts in Hafenkoordinaten,
 *  Wasserflächen im Ort (x0, y0, x1, y1 in Ortskoordinaten) und die Höhe der Mauerkrone daneben */
export interface OrtLage { dx: number; dy: number; rinne: [number, number, number, number][]; krone: number; /** See am Oberwasser: Mitte und Halbachsen (Ortskoordinaten) */ see?: [number, number, number, number] }
/** Abstand (m) zur nächsten Wasserfläche der Rinne, 0 darin */
export const rinnenAbstand = (r: OrtLage, x: number, y: number) => Math.min(seeAbstand(r, x, y), ...r.rinne.map(([a, b, c, d]) => Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - y, 0, y - d))));
/** ungefährer Abstand (m) zum Ufer des Sees, 0 darin */
const seeAbstand = (r: OrtLage, x: number, y: number) => { if (!r.see) return Infinity; const [cx, cy, rx, ry] = r.see; return Math.max(0, (Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry)); };
/** Gelände mit eingeschnittener Rinne und See: darin und unter den Mauern unter Wasser, daneben auf Kronenhöhe, dann wieder der Hang (Einschnitt oder Damm) */
export function hoeheMit(r?: OrtLage | null): (x: number, y: number) => number {
  if (!r) return ortsHoehe;
  const sued = r.rinne[0][1]; // Unterhaupt: südlich davon nur noch die Fahrrinne zwischen den Leitwerken
  return (x, y) => {
    const z = ortsHoehe(x, y), d = rinnenAbstand(r, x, y); if (d <= 8) return Math.min(z, -4); if (y < sued - 2) return z; // Wasser oder unter der Mauer verdeckt
    // an Kammer und Kanal auf Kronenhöhe, um den See flach und erst weit dahinter wieder der Hang
    const am = d > 30 ? 0 : (1 - weich(8, 30, d)) * weich(sued - 2, sued + 12, y), see = 1 - weich(30, 220, seeAbstand(r, x, y)), w = Math.max(am, see);
    return z + (r.krone + 0.015 * Math.max(0, d - 8) - z) * w;
  };
}
/** Höhe an einer Stelle in Hafenkoordinaten */
export function ortsHoeheIm(lage?: OrtLage | null): (x: number, y: number) => number {
  const f = hoeheMit(lage), dx = lage?.dx ?? 0, dy = lage?.dy ?? 0;
  return (x, y) => f(x - dx, y - dy);
}
/** Laternen ohne die in der Rinne, in Hafenkoordinaten */
export const strassenlampenIm = (lage?: OrtLage | null): P[] => lage ? STRASSENLAMPEN.filter(([x, y]) => rinnenAbstand(lage, x, y) > 9).map(([x, y]) => [x + lage.dx, y + lage.dy]) : STRASSENLAMPEN;
