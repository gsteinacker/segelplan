import type { Seehafen } from '../hafen/harbor';
import { FENSTER, KAJE, KISTEN, zufall, type Netz, type P, type V } from './seehafen';

// Seehafen aus der Nähe (Stromkaje Bremerhaven): einzelne Container, Fenster, Laschbrücken, Fender, Portalhubwagen. Alles steckt im selben Netz, also weiter ein Zeichenaufruf.
// Container: ISO 668, 12,19 × 2,44 × 2,59 m. Geschätzt (Modell): Rumpfform, Staubild, Abstände von Fendern und Pollern, wo die Portalhubwagen gerade fahren.

const L40 = 12.19, B = 2.44, H = 2.59;
const kiste = (a: number, b: number) => KISTEN[Math.floor(zufall(a, b) * KISTEN.length)];
const ort = (o: P, w: number) => { const c = Math.cos(w), s = Math.sin(w); return (u: number, v: number, z: number): V => [o[0] + u * c - v * s, o[1] + u * s + v * c, z]; };

/** Ein Feld Container: Reihen nebeneinander, `hoch` Lagen je Reihe. Gezeichnet wird nur, was man sehen kann; `frei`: Stirnseite steht offen, sonst genügt eine Fläche je Reihe */
function feld(n: Netz, p: (u: number, v: number, z: number) => V, u0: number, v0: number, z0: number, hoch: number[], frei: [boolean, boolean], saat: number) {
  const u1 = u0 + L40, f = (i: number, j: number) => kiste(saat + i * 1.7, j * 5.3 + i);
  hoch.forEach((h, i) => {
    if (!h) return;
    const a = v0 + i * (B + 0.08), b = a + B, oben = z0 + h * H;
    n.viereck(p(u0, a, oben), p(u1, a, oben), p(u1, b, oben), p(u0, b, oben), f(i, h - 1), 0.92);
    for (const [v, nachbar] of [[a, hoch[i - 1] ?? 0], [b, hoch[i + 1] ?? 0]]) for (let j = nachbar; j < h; j++) {
      const z = z0 + j * H; n.viereck(p(u0, v, z), p(u1, v, z), p(u1, v, z + H - 0.12), p(u0, v, z + H - 0.12), f(i, j));
      n.viereck(p(u0, v, z + H - 0.12), p(u1, v, z + H - 0.12), p(u1, v, z + H), p(u0, v, z + H), f(i, j), 0.55); // Fuge zur nächsten Lage
    }
    for (const [k, u] of [[0, u0], [1, u1]] as const) {
      if (!frei[k]) { n.viereck(p(u, a, z0), p(u, b, z0), p(u, b, oben), p(u, a, oben), f(i, h - 1), 0.6); continue; }
      for (let j = 0; j < h; j++) { const z = z0 + j * H; n.viereck(p(u, a, z), p(u, b, z), p(u, b, z + H - 0.12), p(u, a, z + H - 0.12), f(i, j), 0.88); }
    }
  });
}

/** Containerschiff: ausfallender Bug, Fensterbänder, Laschbrücken zwischen den Feldern */
export function containerschiffNah(n: Netz, q: Seehafen['schiffe'][number]) {
  const { l, b, farbe } = q, w = (q.psiDeg * Math.PI) / 180, o: P = [q.x, q.y], p = ort(o, w), t = (u: P, v: P, h: P, f: string) => n.quader(o, w, u, v, h, f);
  const d = b * 0.3, lang = l > 320, hausU = lang ? l * 0.2 : -l * 0.3, schlot = -l * 0.3, lagen = Math.round((b * 0.42) / H);
  // Halbe Breite über die Länge; je höher, desto weiter vorn läuft der Bug zusammen
  const STATION = [-0.5, -0.47, -0.4, 0.1, 0.22, 0.3, 0.36, 0.41, 0.45, 0.48, 0.5], halb = (s: number, h: number) => { const bug = 0.12 + 0.12 * h, e = Math.max(0, (s - bug) / (0.5 - bug)), heck = s < -0.4 ? 1 - (1 - h) * 0.35 * ((-0.4 - s) / 0.1) : 1; return (b / 2) * heck * (1 - Math.pow(e, 1.7 + 1.3 * h)); };
  const gurt = (h0: number, z0: number, h1: number, z1: number, f: string) => {
    const kurz = (h: number) => (1 - h) * 7, x = (s: number, h: number) => s * l - (s > 0.3 ? kurz(h) * ((s - 0.3) / 0.2) : 0);
    for (let i = 0; i + 1 < STATION.length; i++) for (const v of [1, -1]) {
      const [a, c] = [STATION[i], STATION[i + 1]]; n.viereck(p(x(a, h0), v * halb(a, h0), z0), p(x(c, h0), v * halb(c, h0), z0), p(x(c, h1), v * halb(c, h1), z1), p(x(a, h1), v * halb(a, h1), z1), f);
    }
    n.viereck(p(-l / 2, -halb(-0.5, h0), z0), p(-l / 2, halb(-0.5, h0), z0), p(-l / 2, halb(-0.5, h1), z1), p(-l / 2, -halb(-0.5, h1), z1), f, 0.8);
  };
  gurt(0, -1, 0.15, 1.6, '#6e2a26'); gurt(0.15, 1.6, 0.17, 1.9, '#d9d8d0'); gurt(0.17, 1.9, 0.6, d * 0.6, farbe); gurt(0.6, d * 0.6, 1, d, farbe);
  for (let i = 0; i + 1 < STATION.length; i++) { const [a, c] = [STATION[i], STATION[i + 1]]; n.viereck(p(a * l, -halb(a, 1), d - 0.3), p(c * l, -halb(c, 1), d - 0.3), p(c * l, halb(c, 1), d - 0.3), p(a * l, halb(a, 1), d - 0.3), '#7b5a48'); }
  // Schanzkleid und Mast auf der Back
  for (const v of [1, -1]) for (let i = 6; i + 1 < STATION.length; i++) { const [a, c] = [STATION[i], STATION[i + 1]]; n.viereck(p(a * l, v * halb(a, 1), d), p(c * l, v * halb(c, 1), d), p(c * l, v * halb(c, 1), d + 2.4), p(a * l, v * halb(a, 1), d + 2.4), farbe); }
  t([l * 0.455, l * 0.455 + 0.8], [-0.4, 0.4], [d, d + 13], '#e6e7e3');
  // Deckshaus: helle Decks mit Fensterreihen, oben die Brücke über die ganze Breite
  const oben = d + lagen * H + 9;
  t([hausU - 6, hausU + 6], [-b * 0.44, b * 0.44], [d, oben], '#e9eae6');
  for (let z = d + 1.4; z < oben - 1.6; z += 3) {
    for (let v = -b * 0.4; v < b * 0.4 - 1; v += 3.1) for (const u of [hausU - 6.05, hausU + 6.05]) n.viereck(p(u, v, z), p(u, v + 1, z), p(u, v + 1, z + 1.1), p(u, v, z + 1.1), zufall(v, z + l) < 0.4 ? FENSTER : '#55636c');
    for (let u = hausU - 4.6; u < hausU + 4; u += 3.1) for (const v of [-b * 0.441, b * 0.441]) n.viereck(p(u, v, z), p(u + 1, v, z), p(u + 1, v, z + 1.1), p(u, v, z + 1.1), zufall(u, z) < 0.4 ? FENSTER : '#55636c');
    t([hausU - 6.6, hausU + 6.6], [-b * 0.45, b * 0.45], [z + 1.9, z + 2.05], '#cfd2cf');
  }
  t([hausU - 3.5, hausU + 5.5], [-b / 2, b / 2], [oben, oben + 1.2], '#e9eae6'); t([hausU - 3.3, hausU + 5.3], [-b / 2 + 0.2, b / 2 - 0.2], [oben + 1.2, oben + 2.5], '#2e3a42'); t([hausU - 3.8, hausU + 5.8], [-b / 2, b / 2], [oben + 2.5, oben + 3.1], '#e9eae6');
  t([hausU - 0.5, hausU + 0.5], [-0.5, 0.5], [oben + 3, oben + 12], '#e9eae6'); t([hausU - 0.3, hausU + 0.3], [-2.4, 2.4], [oben + 8, oben + 8.7], '#dadcd8');
  // Schornstein mit dunkler Kappe
  const su: P = lang ? [schlot - 5, schlot + 5] : [schlot - 15, schlot - 8], so = d + lagen * H + 7;
  t(su, [-b * 0.18, b * 0.18], [d, so], lang ? '#e2e3de' : farbe); t([su[0] + 1, su[1] - 1], [-b * 0.1, b * 0.1], [so, so + 3], '#26282b');
  // Felder: 14,8 m Teilung, dazwischen die Laschbrücke
  const reihen = Math.floor((b - 1) / (B + 0.08)), felder: { u: number; hoch: number[]; v0: number }[] = [];
  for (let u = -l * 0.485; u + L40 < l * 0.43; u += 14.8) {
    const m = u + L40 / 2; if (Math.abs(m - hausU) < 14.5 || Math.abs(m - (su[0] + su[1]) / 2) < 12.5) continue;
    const platz = 2 * Math.min(halb(u / l, 1), halb((u + L40) / l, 1)) - 0.6, r = Math.min(reihen, Math.floor(platz / (B + 0.08))); if (r < 4) continue;
    const grund = Math.round(lagen * (0.55 + 0.45 * zufall(u, l)) * (m > l * 0.33 ? 0.7 : 1));
    felder.push({ u, v0: (-r * (B + 0.08)) / 2, hoch: Array.from({ length: r }, (_, i) => Math.max(1, grund - (zufall(Math.floor(i / 3) + u, l) < 0.3 ? 1 : 0) - (zufall(i + u, b) < 0.12 ? 1 : 0))) });
  }
  felder.forEach((f, i) => {
    const vor = felder[i + 1]?.u - f.u < 16, nach = f.u - felder[i - 1]?.u < 16;
    feld(n, p, f.u, f.v0, d + 1.4, f.hoch, [!nach, !vor], f.u + l);
    t([f.u, f.u + L40], [f.v0, -f.v0], [d, d + 1.35], '#6f4a3c'); // Lukendeckel
    if (vor) for (const v of [f.v0, -f.v0 - 0.4]) t([f.u + L40 + 0.7, f.u + L40 + 1.7], [v, v + 0.4], [d, d + 1.4 + Math.min(4, lagen - 2) * H], '#8d9391');
  });
}

/** Zutaten je Containerbrücke: Fahrwerke, Diagonalen im Portal, Laufstege, Kabine und Seile an der Katze. Maße wie `bruecke` in seehafen.ts */
export function brueckeNah(n: Netz, o: P, w: number, hoch: number, arbeitet: boolean, f: string) {
  const p = ort(o, w), gross = hoch > 0, hh = gross ? 52 : 42, arm = gross ? 74 : 56, z = KAJE, t = (u: P, v: P, h: P, c: string) => n.quader(o, w, u, v, [z + h[0], z + h[1]], c);
  for (const v of [-14.1, 14.1]) for (const u of [-11.1, 11.1]) for (const k of [-3.2, -1.1, 1.1, 3.2]) t([u + k - 0.8, u + k + 0.8], [v - 0.5, v + 0.5], [0, 1.4], '#2c2f31');
  // Portal: Schrägen in beiden Seitenwänden und Leiterturm am landseitigen Bein
  for (const u of [-11.1, 11.1]) { n.stange(p(u, -14, z + 15), p(u, 14, z + hh - 3), 0.8, f); n.stange(p(u, 14, z + 15), p(u, 0, z + hh / 2 + 6), 0.6, f); }
  for (let h = 3; h < hh - 3; h += 5) { n.stange(p(12.4, -15.6, z + h), p(12.4, -11, z + h + 5), 0.35, '#d8c24a'); t([12, 13.4], [-16.4, -15.2], [h, h + 0.2], '#d8c24a'); }
  // Laufsteg mit Geländer an der Katzbahn
  for (const u of [-5.4, 5]) { t([u, u + 0.5], [-36, 15], [hh + 0.2, hh + 0.4], '#c9cbc7'); t([u + 0.2, u + 0.3], [-36, 15], [hh + 1.3, hh + 1.4], '#d8c24a'); }
  if (!arbeitet) return;
  const v = 15 + arm * 0.45 + 3, unten = 30 + 8 * zufall(o[0], o[1]);
  t([3, 5.4], [v - 5, v - 2.4], [hh - 6, hh - 3.2], '#e6e7e3'); t([2.9, 5.5], [v - 2.5, v - 2.35], [hh - 5.6, hh - 3.8], '#33424c'); // Kabine
  for (const u of [-5, 5]) for (const k of [-0.9, 0.9]) n.stange(p(u * 0.4, v + k, z + hh - 4), p(u, v + k, z + unten + H + 0.4), 0.12, '#26282b');
  t([-6.1, 6.1], [v - 1.2, v + 1.2], [unten + H, unten + H + 0.45], '#e0b42c'); t([-6.1, 6.1], [v - B / 2, v + B / 2], [unten, unten + H], kiste(o[0], o[1] + 3));
}

/** Kajenkante: Betonholm, dunkle Wand mit Fendern, Poller */
export function kajeNah(n: Netz, a: P, w: number, l: number) {
  const t = (u: P, v: P, h: P, f: string) => n.quader(a, w, u, v, h, f);
  for (let u = 0; u < l; u += 60) { const e = Math.min(l, u + 60); t([u, e], [-1.2, 0.35], [KAJE - 2.4, KAJE + 0.05], '#b3b0a6'); t([u, e], [-0.5, 0.12], [-3, KAJE - 2.4], '#4c4540'); t([u, e], [0.05, 0.3], [KAJE - 0.02, KAJE + 0.28], '#d2b23c'); }
  for (let u = 9; u < l; u += 18) { t([u - 0.9, u + 0.9], [0.3, 1.5], [0.2, KAJE - 0.6], '#1f2123'); t([u + 8.6, u + 9.4], [-1.1, -0.4], [KAJE, KAJE + 0.7], '#33363a'); }
}

/** Stapel hinter den Brücken, einzelne Container bis drei hoch, wie Portalhubwagen sie stapeln */
export function stapelNah(n: Netz, m: P, w: number) {
  // Reihen längs der Fahrgasse, zwischen je zwei Reihen fährt der Hubwagen mit seinen Beinen
  const p = ort(m, w);
  for (let k = 0; k < 4; k++) for (let v = -12; v < 11; v += 4.2) { const h = Math.floor(zufall(m[0] + k * 3.1, m[1] + v) * 4); if (h) feld(n, p, -25 + k * 12.6, v, KAJE, [h], [true, true], m[0] + v * 3 + k); }
}

/** Portalhubwagen („Van Carrier“): vier Beine, oben Rahmen und Kabine, darunter hängt ein Container */
export function hubwagen(n: Netz, o: P, w: number, voll: boolean) {
  const t = (u: P, v: P, h: P, f: string) => n.quader(o, w, u, v, [KAJE + h[0], KAJE + h[1]], f), GELB = '#d9a520';
  for (const v of [-2.5, 2]) { t([-4.6, 4.6], [v, v + 0.5], [1.2, 2], GELB); for (const u of [-4, 3.4]) t([u, u + 0.6], [v, v + 0.5], [2, 12.4], GELB); for (const u of [-4, -1.4, 1.2, 3.6]) t([u - 0.6, u + 0.6], [v, v + 0.5], [0, 1.3], '#1f2123'); }
  t([-5, 5], [-2.6, 2.6], [12.4, 13.4], GELB); t([4.2, 6], [0.4, 2.4], [10.4, 12.6], '#e6e7e3'); t([5.95, 6.05], [0.5, 2.3], [11, 12.2], '#33424c');
  if (voll) t([-6.1, 6.1], [-B / 2, B / 2], [3.4, 3.4 + H], kiste(o[0], o[1]));
}

/** Lichtmast auf dem Terminal */
export function lichtmast(n: Netz, o: P) {
  n.quader(o, 0, [-0.35, 0.35], [-0.35, 0.35], [KAJE, 38], '#a7abab'); n.quader(o, 0, [-2, 2], [-2, 2], [37.6, 38.6], '#c9ccca');
}
