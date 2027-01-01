// Motorklang als vorab gerechnete Schleifen (H12): Jede Zündung ist ein eigener Auspuffstoß plus ein Schlag auf den Block („Nageln“), keine gleichmäßige Schwingung.
// Rechnet nur Zahlenfelder, ohne Web Audio und ohne DOM; abgespielt werden sie in sound.ts.
//
// Zündfolge: Ein Viertakter zündet je Zylinder einmal in zwei Umdrehungen, also Drehzahl/60 × Zylinder/2 je Sekunde.
// Bei 850 U/min sind das 7,1 Hz beim Einzylinder, 21 Hz bei dreien. Verschieden kräftige Zylinder und ungleiche Abstände füllen die halben Ordnungen
// dazwischen; das macht den unrunden Klang. Eine einzige wiederholte Zündung klänge eintönig, darum schwankt jede und eine Schleife hat viele Arbeitsspiele.
// Einzelne Druckstöße im Takt der Zündungen (Arbeitsspiele je Sekunde = Drehzahl/120), durch Resonanzen des Auspuffs geschickt: so auch in arXiv 2603.09391 („pulse train“).
// Alle Resonanzen, Streuungen und Lautstärken sind Schätzungen nach Gehör und Bauart (Modell), nicht an echten Motoren gemessen.

import type { BoatPreset } from '../model/types';

/** Abtastrate der gerechneten Klänge: halbe übliche Rate, reicht bis 11 kHz und halbiert Rechenzeit und Speicher */
export const RATE = 22050;
export type Zufall = () => number;

export interface Motorart {
  /** Kurbelwinkel der Zündungen in einem Arbeitsspiel (0 … 720°), einer je Zylinder */
  winkel: number[];
  /** Leerlauf- und Höchstdrehzahl (U/min), wenn das Boot keine nennt; dieselben runden Werte wie in model/drehzahl.ts, wo nichts dagegen spricht */
  drehzahl: [number, number];
  /** Resonanzen von Auspuff und Wassersammler: Frequenz (Hz), Abklingzeit (s), Stärke */
  rohr: [number, number, number][];
  /** Eigentöne von Block und Fundament */
  block: [number, number, number][];
  /** Dauer eines Auspuffstoßes (s): große Zylinder stoßen länger */
  stoss: number;
  /** Stärke des Nagelns gegenüber dem Auspuff */
  nageln: number;
  /** Streuung im Leerlauf, 0 … 1: Stärke und Zeitpunkt der Zündungen, schwache Zündungen, Pendeln des Reglers */
  unrund: number;
  /** Kühlwasser am Auspuff */
  wasser: number;
  /** Lautstärke im Vergleich */
  laut: number;
}

export const MOTOREN = {
  /** alter Einzylinder: „tock … tock … tock“ mit großer Schwungscheibe */
  einzylinder: { winkel: [0], drehzahl: [850, 3000], rohr: [[92, 0.03, 1], [205, 0.018, 0.7], [430, 0.01, 0.35]], block: [[540, 0.012, 1], [1150, 0.007, 0.8], [2300, 0.004, 0.5]], stoss: 0.006, nageln: 0.75, unrund: 1, wasser: 0.8, laut: 0.8 },
  /** Zweizylinder der siebziger Jahre: Kurbelkröpfung 180°, die Zündungen folgen im Abstand 180° und 540° (für kleine Reihenmotoren üblich, je Boot nicht geprüft) */
  zweizylinder: { winkel: [0, 180], drehzahl: [850, 3000], rohr: [[84, 0.032, 1], [190, 0.018, 0.65], [410, 0.01, 0.35]], block: [[620, 0.01, 1], [1300, 0.006, 0.8], [2500, 0.004, 0.45]], stoss: 0.0055, nageln: 0.65, unrund: 0.8, wasser: 0.9, laut: 0.9 },
  /** Dreizylinder älterer Bauart, etwa 30 PS: brummt, nagelt hörbar */
  dreizylinderAlt: { winkel: [0, 240, 480], drehzahl: [850, 3000], rohr: [[76, 0.034, 1], [168, 0.02, 0.7], [380, 0.011, 0.35]], block: [[580, 0.01, 1], [1250, 0.006, 0.8], [2400, 0.004, 0.5]], stoss: 0.0055, nageln: 0.6, unrund: 0.6, wasser: 1, laut: 1 },
  /** moderner Dreizylinder: runder Lauf, gekapselt, weniger Nageln */
  dreizylinder: { winkel: [0, 240, 480], drehzahl: [850, 3000], rohr: [[88, 0.026, 1], [215, 0.015, 0.5], [520, 0.008, 0.25]], block: [[820, 0.007, 1], [1700, 0.004, 0.7], [3300, 0.003, 0.4]], stoss: 0.0042, nageln: 0.36, unrund: 0.28, wasser: 1, laut: 0.92 },
  /** Vierzylinder um 45 PS */
  vierzylinder: { winkel: [0, 180, 360, 540], drehzahl: [850, 3000], rohr: [[72, 0.032, 1], [175, 0.018, 0.6], [400, 0.01, 0.3]], block: [[680, 0.008, 1], [1450, 0.005, 0.75], [2800, 0.003, 0.4]], stoss: 0.0048, nageln: 0.42, unrund: 0.32, wasser: 1.1, laut: 0.92 },
  /** großer, langsamer Vierzylinder im Schoner: einzelne tiefe Schläge. Eigener Drehzahlbereich, denn 3000 U/min erreicht so eine Maschine nicht (Schätzung) */
  langsamlaeufer: { winkel: [0, 180, 360, 540], drehzahl: [450, 1500], rohr: [[54, 0.05, 1], [118, 0.03, 0.8], [270, 0.016, 0.4]], block: [[390, 0.016, 1], [820, 0.01, 0.8], [1700, 0.005, 0.4]], stoss: 0.01, nageln: 0.5, unrund: 0.7, wasser: 1.2, laut: 1.05 },
  /** Sechszylinder im Motorkreuzer: dichtes, tiefes Grollen, viel Wasser am Auspuff */
  sechszylinder: { winkel: [0, 120, 240, 360, 480, 600], drehzahl: [650, 2600], rohr: [[52, 0.04, 1], [104, 0.022, 0.7], [310, 0.013, 0.5]], block: [[600, 0.009, 1], [1250, 0.005, 0.7], [2600, 0.003, 0.4]], stoss: 0.006, nageln: 0.38, unrund: 0.35, wasser: 1.6, laut: 1.05 },
} satisfies Record<string, Motorart>;
export type Motorname = keyof typeof MOTOREN;

/** Motor je Boot. Wo boats.ts die Maschine nennt, nach ihr; sonst nach Alter und Größe geschätzt */
const JE_BOOT: Record<string, Motorname> = {
  vindo50ketch: 'dreizylinderAlt', // 30 PS, 1979
  vindo40: 'zweizylinder', // rund 25 PS, geschätzt
  folkeboot: 'einzylinder', contessa32: 'zweizylinder', avenir: 'zweizylinder',
  fellowship28: 'zweizylinder', // Volvo MD7 bzw. Yanmar 2GM20
  hr352: 'dreizylinderAlt', // Volvo 2003T
  so349: 'dreizylinder', // Yanmar 3YM20
  sunbeam40: 'vierzylinder', cruiser2005: 'dreizylinder', cruiser2022: 'vierzylinder', performance36: 'dreizylinder',
  schoner: 'langsamlaeufer', motorkreuzer34: 'sechszylinder',
};
export function motorVon(b: BoatPreset): Motorname {
  return JE_BOOT[b.id] ?? (b.motor ? 'sechszylinder' : b.hull.displacement < 2500 ? 'einzylinder' : b.hull.displacement > 10000 ? 'langsamlaeufer' : 'dreizylinder');
}

/** Zündungen je Sekunde */
export const zuendfrequenz = (m: Motorart, drehzahl: number) => (drehzahl / 60) * (m.winkel.length / 2);

/** Arbeitsspiele je Schleife: bei allen Stufen gleich viele, damit sie beim Überblenden im Takt bleiben. Im Leerlauf 850 U/min sind das 5,6 s */
export const SPIELE = 40;
/** Stufen, zwischen denen sound.ts überblendet: Lage im Drehzahlbereich 0 … 1 */
export const STUFEN = [0, 0.4, 1] as const;

const gauss = (z: Zufall) => z() + z() + z() + z() + z() + z() - 3; // Streuung rund 0,7

/** Eigentöne anregen: Summe gedämpfter Schwinger, `vor` Werte Anlauf aus dem Ende der Schleife, damit die Naht nicht knackt */
function schwinger(ein: Float32Array, aus: Float32Array, moden: [number, number, number][], pegel: number, vor: number) {
  const n = ein.length;
  for (const [f, tau, a] of moden) {
    const r = Math.exp(-1 / (tau * RATE)), w = (2 * Math.PI * f) / RATE, b1 = 2 * r * Math.cos(w), b2 = -r * r, g = a * pegel * Math.sin(w);
    let y1 = 0, y2 = 0;
    for (let i = n - vor; i < n; i++) { const y = ein[i] * g + b1 * y1 + b2 * y2; y2 = y1; y1 = y; }
    for (let i = 0; i < n; i++) { const y = ein[i] * g + b1 * y1 + b2 * y2; y2 = y1; y1 = y; aus[i] += y; }
  }
}

/** Der Nutzer fand den ersten Wurf zu hell (2026-12-28): Resonanzen tiefer, der Druckstoß selbst als Bass dazu, weniger Nageln. Hier nachstellen */
const TIEFER = { rohr: 0.8, block: 0.75, nageln: 0.6, bass: 0.55, kante: 0.2 };

/** Eine nahtlose Schleife mit SPIELE Arbeitsspielen. x: Lage im Drehzahlbereich 0 … 1, zugleich die Last (der Propeller verlangt mit der Drehzahl mehr) */
export function motorSchleife(m: Motorart, x: number, z: Zufall = Math.random): Float32Array<ArrayBuffer> {
  const u = m.drehzahl[0] + (m.drehzahl[1] - m.drehzahl[0]) * x, n = Math.round((SPIELE * 120 * RATE) / u), spiel = n / SPIELE;
  const auspuff = new Float32Array(n), schlag = new Float32Array(n), aus = new Float32Array(n);
  const zyl = m.winkel.length, streu = m.unrund * (1 - 0.75 * x);
  // jeder Zylinder ist ein wenig anders eingestellt, das bleibt über die ganze Schleife gleich
  const eigen = m.winkel.map(() => ({ a: 1 + 0.16 * m.unrund * gauss(z), t: 0.02 * m.unrund * gauss(z) }));
  // Der Regler pendelt im Leerlauf langsam; ganze Perioden je Schleife, damit sie aufgeht
  const p1 = 6.28 * z(), p2 = 6.28 * z(), pendel = (k: number) => 0.22 * streu * (Math.sin((6.2832 * 5 * k) / SPIELE + p1) + 0.6 * Math.sin((6.2832 * 11 * k) / SPIELE + p2));
  const tau = m.stoss * (1 - 0.35 * x) * RATE, lang = Math.min(n, Math.round(7 * tau)), hauch = (0.1 + 0.5 * x) * 0.8;
  for (let k = 0; k < SPIELE; k++) for (let c = 0; c < zyl; c++) {
    const e = eigen[c], schwach = z() < 0.07 * streu ? 0.4 : 1;
    const a = Math.max(0.15, e.a * schwach * (1 + 0.2 * (0.25 + streu) * gauss(z)));
    const t = Math.round((k + m.winkel[c] / 720) * spiel + (pendel(k) + e.t + 0.012 * (0.3 + streu) * gauss(z)) * (spiel / zyl) + n) % n;
    // Auspuff: steiler Druckstoß, danach Unterdruck; unter Last mehr Zischen und Rauheit
    let rausch = 0;
    for (let i = 0, j = t; i < lang; i++, j = j + 1 === n ? 0 : j + 1) {
      const q = i / tau, huelle = 1.4 * (1 - Math.exp(-9 * q)) * Math.exp(-q); // das Auslassventil öffnet schnell, der Zylinder leert sich langsamer
      rausch += 0.35 * (2 * z() - 1 - rausch);
      auspuff[j] += a * (huelle * (1 - 0.42 * q) + hauch * rausch * 2.2 * huelle);
    }
    // Nageln: harter Druckanstieg im Zylinder, sehr kurz; im Leerlauf sticht er heraus
    const h = m.nageln * (0.6 + 0.7 * z()) * a, kurz = Math.round(0.0016 * RATE);
    for (let i = 0, j = t; i < kurz; i++, j = j + 1 === n ? 0 : j + 1) schlag[j] += h * (2 * z() - 1) * (1 - i / kurz);
    // Ventiltrieb: leises Ticken dazwischen
    schlag[(t + Math.round(spiel * (0.31 + 0.02 * z()))) % n] += 0.25 * h;
  }
  const vor = Math.min(n, Math.round(0.3 * RATE));
  // Bass: der Druckstoß selbst, geglättet (Tiefpass um 110 Hz, zweimal), wie ihn Rumpf und Deck weitertragen
  const tief = new Float32Array(n), kt = 1 - Math.exp((-2 * Math.PI * 110) / RATE); let t1 = 0, t2 = 0;
  for (let i = -vor; i < n; i++) { t1 += kt * (auspuff[(i + n) % n] - t1); t2 += kt * (t1 - t2); if (i >= 0) tief[i] = t2; }
  // Zu hören ist an der Öffnung nicht der Druck, sondern seine Änderung: Das hebt die Mitten, ohne sie bliebe auf kleinen Lautsprechern nichts übrig
  let davor = auspuff[n - 1];
  for (let i = 0; i < n; i++) { const p = auspuff[i]; auspuff[i] = (p - davor) * 6; davor = p; }
  for (let i = 0; i < n; i++) aus[i] = TIEFER.kante * auspuff[i] + TIEFER.bass * Math.min(1, 0.003 / m.stoss * (m.winkel.length > 3 ? 0.6 : 1.8)) * tief[i];
  // Unter Last trägt die Grundresonanz weniger: Sonst trifft die Zündfolge sie bei hoher Drehzahl genau, und es brummt nur noch ein einziger Ton
  schwinger(auspuff, aus, m.rohr.map(([f, tau, a], i) => [Math.max(Math.min(f, 62), f * TIEFER.rohr) /* tiefer gibt kein Lautsprecher am Laptop wieder */, i ? tau : tau * (1 - 0.55 * x), a * (i ? 1 + 0.9 * x : 1 - 0.5 * x)]), 0.45, vor);
  schwinger(schlag, aus, m.block.map(([f, tau, a]) => [f * TIEFER.block, tau, a]), (1.5 - 0.6 * x) * TIEFER.nageln, vor);
  // Gleichanteil weg, auf gleichen Effektivwert bringen und die Spitzen weich begrenzen: unter Last früher, das klingt rauer
  let s = 0, q = 0; for (let i = 0; i < n; i++) s += aus[i]; s /= n;
  for (let i = 0; i < n; i++) { aus[i] -= s; q += aus[i] * aus[i]; }
  const g = (0.42 + 0.25 * x) / Math.sqrt(q / n || 1);
  for (let i = 0; i < n; i++) aus[i] = 0.6 * Math.tanh(g * aus[i]);
  return aus;
}

/** Kühlwasser am Auspuff, 6 s: Der Wassersammler gibt es schubweise ab, dazwischen tropft es. Blasen klingen als kurze, leicht steigende Töne (Minnaert) */
export function plaetschern(z: Zufall = Math.random): Float32Array<ArrayBuffer> {
  const n = 6 * RATE, aus = new Float32Array(n), huelle = new Float32Array(n).fill(0.12);
  for (let t = 0; t < 5.75; t += 0.34 + 0.38 * z()) {
    const a = 0.5 + 0.5 * z(), i0 = Math.round(t * RATE), an = 0.05 * RATE, ab = (0.09 + 0.1 * z()) * RATE;
    for (let i = 0; i < 0.7 * RATE; i++) huelle[(i0 + i) % n] += a * (i < an ? i / an : Math.exp(-(i - an) / ab));
  }
  let l1 = 0, l2 = 0;
  for (let i = 0; i < n; i++) { const w = 2 * z() - 1; l1 += 0.16 * (w - l1); l2 += 0.03 * (l1 - l2); aus[i] = 0.75 * huelle[i] * (l1 - l2); }
  for (let b = 0; b < 420; b++) {
    const i0 = Math.floor(z() * n); if (z() > huelle[i0] + 0.1) continue;
    const f = 150 * Math.pow(5, z()), tau = (5 / f + 0.004) * RATE, a = (0.1 + 0.25 * z()) * Math.min(1, 350 / f), dauer = Math.round(5 * tau); let ph = 0;
    for (let i = 0; i < dauer; i++) { ph += (6.2832 * f * (1 + (0.12 * i) / tau)) / RATE; aus[(i0 + i) % n] += a * Math.sin(ph) * Math.exp(-i / tau) * Math.min(1, i / 12); }
  }
  // Naht: Das Rauschen ist ohne Gedächtnis über die Schleife hinweg, ein kurzes Überblenden genügt
  for (let i = 0; i < 64; i++) aus[n - 1 - i] *= i / 64, aus[i] *= i / 64;
  return aus;
}
