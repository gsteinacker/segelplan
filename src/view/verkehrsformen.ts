import type { Bau, V } from './schiffsformen';
import { heckflagge } from './schiffsformen';

// Schiffsformen für den Verkehr auf den Fahrwassern (src/hafen/verkehr.ts), gezeichnet über src/view/schiffe.ts: Küstenfrachter und Containerschiff, Binnenschiff,
// Kutter, Seenotretter, Polizeiboot, Ausflugs- und Hafenfähre. Nach dem Gesamteindruck vereinfacht, Aufteilung und Farben geschätzt (Modell).
// x nach vorn, y hoch, z nach Steuerbord; Ursprung in der Mitte auf dem Wasser.

const WEISS = '#eef0ec', GLAS = '#22303a', ROT = '#7a2a26', GRAU = '#8b8f90';
const KISTEN = ['#8e3b2f', '#a8552f', '#2f5577', '#3d6f8e', '#c9c7bf', '#4c6b4f', '#7d8286', '#b98a35', '#5a2f35'];
const zufall = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/** vorn zugespitzt ab `ab`, achtern leicht eingezogen */
const linie = (ab: number, voll = 2.2) => (t: number) => Math.min(1, 0.72 + t * 2.4) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - ab) / (1 - ab)) ** voll));
/** Haus mit dunklem Fensterband und überstehendem Dach */
const haus = (b: Bau, l: number, h: number, br: number, x: number, y: number, hex = WEISS, band = 0.36) => {
  b.kasten(l, h, br, x, y, hex); b.kasten(l + 0.06, h * band, br + 0.06, x, y + h * 0.46, GLAS); b.kasten(l + 0.5, 0.12, br + 0.5, x, y + h, '#cfd2ce');
};
/** einzelne Scheiben statt eines Bands, beidseits */
const scheiben = (b: Bau, von: number, bis: number, n: number, y: number, z: number, br = 0.9, h = 0.7) => { for (const s of [1, -1]) for (let i = 0; i < n; i++) b.kasten(br, h, 0.08, von + ((bis - von) * (i + 0.5)) / n, y, GLAS, s * z); };
const reling = (b: Bau, x0: number, x1: number, y: number, z: number) => { for (const s of [1, -1]) for (const h of [0.55, 1.05]) b.seil([x0, y + h, s * z], [x1, y + h, s * z]); };

/** Küstenfrachter mit Lukendeckeln, mit `kisten` als kleines Containerschiff: Haus achtern, Back vorn */
export function frachtschiff(b: Bau) {
  const { s, kasten, rohr, seil, rumpf } = b, L = s.l, B = s.b, k = B / 14, bord = (t: number) => k * (3.4 + 2.6 * Math.min(1, Math.max(0, (t - 0.86) / 0.04)) + 1.6 * Math.max(0, t - 0.9) * 10 + 1.4 * Math.min(1, Math.max(0, (0.2 - t) / 0.03)));
  rumpf(linie(0.84), bord, [[0, 0.24, ROT], [0.24, 0.95, s.farbe], [0.95, 1, WEISS]], '#7b4a3c');
  const D = k * 3, vorn = L * 0.35, achtern = -L * 0.3;
  if (s.kisten) {
    const reihen = Math.floor(B / 2.55), bays = Math.floor((vorn - achtern) / 13.2);
    for (let i = 0; i < bays; i++) for (let r = 0; r < reihen; r++) {
      const hoch = Math.max(1, Math.round((3.2 + 2 * zufall(i, 3)) * k * 0.62 - (i > bays - 2 ? 1 : 0) - (zufall(i * 7, r) < 0.2 ? 1 : 0)));
      for (let e = 0; e < hoch; e++) kasten(12.2, 2.5, 2.4, achtern + 6.6 + i * 13.2, D + 0.6 + e * 2.6, KISTEN[Math.floor(zufall(i * 11 + r, e * 5 + 1) * KISTEN.length)], (r - (reihen - 1) / 2) * 2.55);
    }
  } else {
    kasten(vorn - achtern, 1.5 * k, B * 0.8, (vorn + achtern) / 2, D, '#5f6d66');
    for (let i = 0; i < 9; i++) kasten(0.35, 1.62 * k, B * 0.82, achtern + ((vorn - achtern) * (i + 0.5)) / 9, D, '#4c5852');
  }
  // Haus in Stufen, oben die Brücke mit Nocken bis an die Bordwand
  const xh = -L * 0.39, l = Math.min(L * 0.12, 15 * k), etagen = s.kisten ? 5 : 3, y0 = bord(0.1) * 0.86;
  for (let i = 0; i < etagen; i++) { kasten(l - i * 0.5, 2.6 * k, B * (0.84 - i * 0.03), xh, y0 + i * 2.6 * k, WEISS); scheiben(b, xh - l * 0.42, xh + l * 0.42, 5, y0 + (i * 2.6 + 1.2) * k, B * (0.42 - i * 0.015), 0.7 * k, 0.8 * k); for (let q = 0; q < 6; q++) kasten(0.1, 0.8 * k, 0.8 * k, xh + l / 2 - i * 0.25, y0 + (i * 2.6 + 1.2) * k, GLAS, B * (-0.32 + q * 0.128)); }
  const yb = y0 + etagen * 2.6 * k; kasten(l * 0.7, 0.3 * k, B * 0.99, xh + l * 0.1, yb, WEISS); haus(b, l * 0.62, 2.6 * k, B * 0.7, xh + l * 0.12, yb + 0.2 * k);
  kasten(l * 0.3, 5 * k, B * 0.2, xh - l * 0.42, yb - 1.5 * k, s.schlot ?? s.farbe); kasten(l * 0.31, 0.7 * k, B * 0.21, xh - l * 0.42, yb + 3.1 * k, '#1c1f22');
  const mast: V = [xh, yb + 9 * k, 0]; rohr([xh, yb + 2.8 * k, 0], mast, 0.3 * k, 0.14 * k, WEISS); rohr([xh, yb + 5.6 * k, -2 * k], [xh, yb + 5.6 * k, 2 * k], 0.12 * k, 0.12 * k, WEISS); kasten(0.3, 0.25, 3 * k, xh + 0.5, yb + 4.4 * k, GRAU);
  const xv = L * 0.43; rohr([xv, bord(0.93) * 0.86, 0], [xv, bord(0.93) + 7.5 * k, 0], 0.26 * k, 0.14 * k, WEISS); kasten(2.4 * k, 1 * k, B * 0.32, L * 0.4, bord(0.9) * 0.86, '#3a3f41'); seil([xv, bord(0.93) + 7.3 * k, 0], [L * 0.49, bord(1), 0]);
  reling(b, -L * 0.48, xh - l * 0.6, bord(0.02) * 0.86, B * 0.36); heckflagge(b, -L * 0.485, bord(0) - 0.3, WEISS);
}

/** Binnenschiff: lang und tief im Wasser, durchgehende Luken, Wohnung und Steuerhaus achtern */
export function binnenschiff(b: Bau) {
  const { s, kasten, rohr, rumpf, seil } = b, L = s.l, B = s.b, bord = (t: number) => 1.25 + 1.5 * Math.min(1, Math.max(0, (t - 0.9) / 0.05)) + 0.7 * Math.min(1, Math.max(0, (0.18 - t) / 0.04));
  rumpf(linie(0.9, 2.6), bord, [[0, 0.3, '#3a2523'], [0.3, 0.88, s.farbe], [0.88, 1, WEISS]], '#6b625a');
  const D = 1, x0 = -L * 0.29, x1 = L * 0.38, n = 14;
  kasten(x1 - x0, 1.15, B * 0.84, (x0 + x1) / 2, D, '#5b666d'); for (let i = 0; i < n; i++) kasten((x1 - x0) / n - 0.35, 0.3, B * 0.8, x0 + ((x1 - x0) * (i + 0.5)) / n, D + 1.15, i % 2 ? '#a9b0b0' : '#9da5a6');
  kasten(L * 0.13, 1.9, B * 0.78, -L * 0.375, D + 0.5, WEISS); scheiben(b, -L * 0.43, -L * 0.32, 6, D + 1.2, B * 0.39, 0.9, 0.7); kasten(L * 0.135, 0.12, B * 0.82, -L * 0.375, D + 2.4, '#b8bcb8');
  haus(b, 3.6, 2.3, B * 0.46, -L * 0.325, D + 2.5, WEISS, 0.44); rohr([-L * 0.325, D + 4.9, 0], [-L * 0.325, D + 8, 0], 0.08, 0.05, WEISS); kasten(0.2, 0.18, 1.8, -L * 0.325 + 0.3, D + 5.5, GRAU);
  const auto = -L * 0.415; kasten(4, 0.65, 1.7, auto, D + 2.55, '#9a2f2c'); kasten(2.1, 0.55, 1.5, auto - 0.2, D + 3.2, GLAS); // das Auto des Schiffers auf dem Dach
  rohr([L * 0.44, bord(0.95) * 0.86, 0], [L * 0.44, bord(0.95) + 4.2, 0], 0.1, 0.06, WEISS); kasten(1.4, 0.8, 2, L * 0.445, bord(0.95) * 0.86, '#3a3f41'); seil([L * 0.44, bord(0.95) + 4, 0], [L * 0.49, bord(1), 0]);
  reling(b, x0, x1, D - 0.1, B * 0.47); heckflagge(b, -L * 0.485, bord(0) - 0.3, WEISS);
}

/** Krabbenkutter: hoher Bug, Steuerhaus hinter der Mitte, Bäume zu beiden Seiten; mit `fang` ausgeklappt, die Kurrleinen im Wasser */
export function kutter(b: Bau) {
  const { s, kasten, rohr, seil, rumpf } = b, L = s.l, B = s.b, bord = (t: number) => 1.25 + 4.2 * Math.max(0, t - 0.42) ** 1.9 + 1.2 * Math.max(0, 0.25 - t);
  rumpf(linie(0.6, 2), bord, [[0, 0.26, ROT], [0.26, 0.84, s.farbe], [0.84, 1, WEISS]], '#9a8a6c');
  const D = 1.05, xh = -L * 0.2; haus(b, L * 0.19, 2.2, B * 0.5, xh, D, WEISS); kasten(L * 0.1, 1, B * 0.42, xh - L * 0.13, D, WEISS); kasten(1.6, 0.8, B * 0.36, L * 0.02, D, '#8a7a5c');
  for (let i = 0; i < 4; i++) kasten(0.7, 0.4, 0.5, L * (0.07 + (i % 2) * 0.05), D, ['#3f7fae', '#d08a2c'][i % 2], (i < 2 ? 1 : -1) * B * 0.2);
  const xm = L * 0.1, H = 8.5, topp: V = [xm, D + H, 0]; rohr([xm, D, 0], topp, 0.14, 0.08, '#c9a052'); seil(topp, [L * 0.49, bord(1), 0]); seil(topp, [-L * 0.48, bord(0), 0]); rohr([xh, D + 2.3, 0], [xh, D + 5, 0], 0.06, 0.04, WEISS);
  for (const z of [1, -1]) {
    const nock: V = s.fang ? [xm - 0.5, D + 3.2, z * (B * 0.5 + 6)] : [xm - 0.4, D + 7.4, z * 3.1]; rohr([xm - 0.2, D + 0.9, z * 0.5], nock, 0.09, 0.07, '#c9a052'); seil(nock, topp);
    if (s.fang) seil(nock, [xm - 13, -0.3, z * (B * 0.5 + 5.4)]);
    else { seil(nock, [nock[0], D + 1.6, nock[2]]); rohr([xm - 2, D + 1.5, nock[2]], [xm + 2, D + 1.5, nock[2]], 0.09, 0.09, GRAU); for (let i = 0; i < 5; i++) seil([xm - 1.8 + i * 0.9, D + 1.5, nock[2]], [xm - 1 + i * 0.4, D + 5.4, nock[2] - z * 0.3]); }
  }
  if (s.fang) for (const [y, r0, r1] of [[5.1, 0.28, 0], [5.6, 0, 0.28]]) rohr([xm + 1.4, D + y, 0], [xm + 1.4, D + y + 0.5, 0], r0, r1, '#15181a'); // Stundenglas aus zwei Kegeln (KVR Regel 26)
  heckflagge(b, -L * 0.47, bord(0) - 0.2, '#c9a052');
}

/** Seenotrettungskreuzer: weißer Rumpf, leuchtend rotes Haus, Tochterboot in der Heckwanne */
export function seenotretter(b: Bau) {
  const { s, kasten, rohr, seil, rumpf } = b, L = s.l, B = s.b, rot = '#e2502c', bord = (t: number) => 1.9 + 2.6 * Math.max(0, t - 0.4) ** 1.8;
  rumpf(linie(0.56, 2), bord, [[0, 0.2, '#2f6b52'], [0.2, 0.62, s.farbe], [0.62, 0.8, rot], [0.8, 1, s.farbe]], '#8c9a94');
  const D = 1.6; haus(b, L * 0.36, 2.2, B * 0.68, L * 0.06, D, WEISS, 0.3); kasten(L * 0.3, 0.5, B * 0.69, L * 0.04, D + 1.72, rot); haus(b, L * 0.19, 2.1, B * 0.56, L * 0.09, D + 2.35, rot, 0.44); kasten(L * 0.09, 1.1, B * 0.4, L * 0.02, D + 4.5, WEISS);
  rohr([L * 0.02, D + 5.5, 0], [L * 0.005, D + 10, 0], 0.16, 0.07, WEISS); kasten(0.22, 0.2, 2, L * 0.03, D + 6.6, GRAU); kasten(0.25, 0.2, 2.6, L * 0.015, D + 8, WEISS);
  kasten(L * 0.24, 0.9, B * 0.34, -L * 0.33, D + 0.1, WEISS); kasten(L * 0.24, 0.35, B * 0.4, -L * 0.33, D + 0.55, rot); kasten(L * 0.06, 0.9, B * 0.26, -L * 0.3, D + 1, rot);
  reling(b, L * 0.26, L * 0.42, bord(0.85) * 0.86, B * 0.24); reling(b, -L * 0.2, L * 0.02, D + 2.3, B * 0.33); seil([L * 0.005, D + 9.8, 0], [L * 0.48, bord(1), 0]); heckflagge(b, -L * 0.47, bord(0) - 0.2, WEISS);
}

/** Streifenboot der Wasserschutzpolizei: blauer Rumpf, weißes Haus */
export function polizeiboot(b: Bau) {
  const { s, kasten, rohr, seil, rumpf } = b, L = s.l, B = s.b, bord = (t: number) => 1.35 + 2.2 * Math.max(0, t - 0.4) ** 1.8;
  rumpf(linie(0.55, 2), bord, [[0, 0.2, '#1c2430'], [0.2, 0.74, s.farbe], [0.74, 0.84, WEISS], [0.84, 1, s.farbe]], '#a8adab');
  const D = 1.15; haus(b, L * 0.4, 1.5, B * 0.68, L * 0.02, D, WEISS, 0.32); haus(b, L * 0.2, 1.9, B * 0.6, L * 0.06, D + 1.6, WEISS, 0.46); kasten(0.35, 0.25, 1.5, L * 0.06, D + 3.65, '#2a62c8');
  rohr([L * 0.01, D + 3.6, 0], [-L * 0.01, D + 6.6, 0], 0.08, 0.05, WEISS); kasten(0.2, 0.18, 1.5, L * 0.02, D + 4.7, GRAU); reling(b, -L * 0.45, -L * 0.2, bord(0.1) * 0.86, B * 0.4); reling(b, L * 0.24, L * 0.42, bord(0.85) * 0.86, B * 0.22);
  seil([-L * 0.01, D + 6.5, 0], [L * 0.48, bord(1), 0]); heckflagge(b, -L * 0.47, bord(0) - 0.2, WEISS);
}

/** Ausflugsschiff und Hafenfähre: Salon mit großen Scheiben, offenes Oberdeck mit Bänken, Steuerhaus vorn */
export function ausflug(b: Bau) {
  const { s, kasten, rohr, rumpf, seil } = b, L = s.l, B = s.b, bord = (t: number) => 1.4 + 1.6 * Math.max(0, t - 0.6) ** 1.6, auf = s.aufbau ?? WEISS;
  rumpf(linie(0.68, 2.4), bord, [[0, 0.24, ROT], [0.24, 0.86, s.farbe], [0.86, 1, WEISS]], '#a58f6c');
  const D = 1.15; kasten(L * 0.66, 2.2, B * 0.82, -L * 0.06, D, auf); scheiben(b, -L * 0.37, L * 0.25, 9, D + 0.95, B * 0.41, L * 0.05, 0.95); kasten(0.1, 0.9, B * 0.7, L * 0.272, D + 0.98, GLAS);
  kasten(L * 0.7, 0.16, B * 0.92, -L * 0.06, D + 2.2, WEISS); haus(b, L * 0.12, 2, B * 0.5, L * 0.17, D + 2.36, auf, 0.46);
  for (let i = 0; i < 7; i++) for (const z of [1, -1]) kasten(0.45, 0.5, B * 0.28, L * (-0.36 + i * 0.062), D + 2.36, s.schlot ?? '#b9733f', z * B * 0.22);
  reling(b, -L * 0.4, L * 0.1, D + 2.36, B * 0.44); rohr([L * 0.15, D + 4.4, 0], [L * 0.14, D + 7.6, 0], 0.09, 0.05, WEISS); kasten(0.2, 0.18, 1.6, L * 0.155, D + 5.4, GRAU);
  seil([L * 0.14, D + 7.5, 0], [L * 0.48, bord(1), 0]); seil([L * 0.14, D + 7.5, 0], [-L * 0.48, bord(0) + 1, 0]); heckflagge(b, -L * 0.47, bord(0) - 0.2, WEISS);
}
