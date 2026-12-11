// Schallsignale bei verminderter Sicht (Regel 35) mit Web Audio: Typhon (lang, kurz), Glocke, Gong.
// Zum Üben verkürzt: lang 2 s statt 4–6 s, kurz 0,7 s.

let ctx: AudioContext | null = null;

/** Folge abspielen: – lang, · kurz, G Glockenschlag, O Gong; liefert die Dauer in ms */
export function spiele(folge: string): number {
  ctx ??= new AudioContext();
  const a = ctx, t0 = a.currentTime + 0.05;
  let t = t0;
  for (const z of folge) {
    if (z === '–' || z === '·') {
      const d = z === '–' ? 2 : 0.7;
      const o1 = a.createOscillator(), o2 = a.createOscillator(), g = a.createGain();
      o1.type = 'sawtooth'; o2.type = 'sawtooth'; o1.frequency.value = 140; o2.frequency.value = 141.5;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.08); g.gain.setValueAtTime(0.18, t + d - 0.1); g.gain.linearRampToValueAtTime(0, t + d);
      const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(a.destination);
      o1.start(t); o2.start(t); o1.stop(t + d); o2.stop(t + d);
      t += d + 0.6;
    } else {
      // Glocke bzw. Gong: kurzer Anschlag mit Obertönen, schnell abklingend
      const gong = z === 'O', base = gong ? 180 : 1250;
      for (const [mul, vol] of [[1, 0.25], [2.76, 0.1], [5.4, 0.05]] as const) {
        const o = a.createOscillator(), g = a.createGain();
        o.frequency.value = base * mul; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + (gong ? 1.6 : 0.5));
        o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + (gong ? 1.6 : 0.5));
      }
      t += gong ? 0.6 : 0.22;
    }
  }
  return (t - t0) * 1000;
}
